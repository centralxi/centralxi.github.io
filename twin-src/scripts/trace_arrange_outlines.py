"""단지 배치도 그림(images/wj_arrange_img_web.jpg, 740×665) 위 각 동의 외곽선을 그림에서 직접 따낸다.

예전에는 OSM 동 외곽선을 아핀 변환(오차 약 4 m)으로 그림에 옮겼는데, 배치도는 손으로 그린 그림이라 동마다
위치·기울기가 조금씩 달라 점선이 동을 벗어났다. 그래서 그림 속 세대 칸(주택형 색 칸)을 직접 찾는다.

방법:
1. 동마다 라인 번호 글자 자리(line_anchors.json의 px, 배치도에서 읽은 값)를 씨앗으로 둔다.
2. 씨앗 둘레에서 채도 높은 칸 색을 뽑아, 그 색과 가까운 화소로 번져 나간다(칸 사이 흰 줄에서 멈춤).
3. 한 동의 칸들을 합치고 살짝 부풀려(칸 사이 흰 줄 메움) 구멍을 메운 뒤 바깥 경계를 따라 다각형으로 줄인다.

결과: src/data/arrange_outlines.json — 동 번호(분양 당시 101~119) → 그림 화소 [x, y] 다각형.
사용: python -I scripts/trace_arrange_outlines.py [미리보기.png]
"""
import json
import os
import sys
from collections import deque

import contourpy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
IMG = os.path.join(ROOT, "..", "images", "wj_arrange_img_web.jpg")
OUT = os.path.join(ROOT, "src", "data", "arrange_outlines.json")

COLOR_TOL = 60  # 씨앗 칸 색과의 거리 (RGB)
MAX_FILL = 2500  # 칸 하나 화소 수 상한 (번짐 방지)


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


rgb = np.asarray(Image.open(IMG).convert("RGB")).astype(int)
H, W, _ = rgb.shape
sat = rgb.max(axis=2) - rgb.min(axis=2)


def tile_color(px, py):
    """글자 둘레(반지름 4~8) 화소 중 채도가 높은 것들의 중앙값 = 칸 색"""
    ys, xs = np.mgrid[-8:9, -8:9]
    r = np.hypot(xs, ys)
    ring = (r >= 4) & (r <= 8)
    pts = [(py + y, px + x) for y, x in zip(ys[ring], xs[ring]) if 0 <= py + y < H and 0 <= px + x < W]
    cols = np.array([rgb[p] for p in pts if sat[p] > 70])
    return np.median(cols, axis=0) if len(cols) else None


def fill(px, py, col):
    """씨앗에서 칸 색과 가까운 화소로 번짐. 글자(흰·검은 화소)는 칸 색이 아니어서, 씨앗 둘레 칸 색 화소들에서 시작"""
    seen = np.zeros((H, W), bool)
    close = np.linalg.norm(rgb - col, axis=2) < COLOR_TOL
    q = deque()
    for y in range(py - 8, py + 9):
        for x in range(px - 8, px + 9):
            if 0 <= y < H and 0 <= x < W and close[y, x] and np.hypot(x - px, y - py) <= 8:
                seen[y, x] = True
                q.append((y, x))
    n = 0
    while q and n < MAX_FILL:
        y, x = q.popleft()
        n += 1
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < H and 0 <= xx < W and not seen[yy, xx] and close[yy, xx]:
                seen[yy, xx] = True
                q.append((yy, xx))
    return seen


def trace(mask):
    """이진 그림의 바깥 경계 (contourpy, 0.5 등고선) → [x, y] 점들 중 가장 긴 선"""
    z = np.pad(mask.astype(float), 1)
    lines = contourpy.contour_generator(z=z).lines(0.5)
    ring = max(lines, key=len)
    return [(float(x) - 1, float(y) - 1) for x, y in ring[:-1]]


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a
    L = np.hypot(*ab)
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L if L else np.hypot(p[0] - a[0], p[1] - a[1]) for p in pts]
    i = int(np.argmax(d))
    if d[i] > eps:
        return rdp(pts[: i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


def simplify_ring(pts, eps=1.6):
    # 가장 먼 두 점으로 나눠 각각 줄임 (닫힌 선)
    P = np.array(pts)
    i = 0
    j = int(np.argmax(np.hypot(*(P - P[0]).T)))
    a = rdp(pts[i : j + 1], eps)
    b = rdp(pts[j:] + [pts[0]], eps)
    return a[:-1] + b[:-1]


anchors = load("src/data/line_anchors.json")["dongs"]
result, report = {}, []
for dong, info in sorted(anchors.items(), key=lambda kv: int(kv[0])):
    union = np.zeros((H, W), bool)
    bad = []
    for ln in info["lines"]:
        px, py = (int(round(v)) for v in ln["px"])
        col = tile_color(px, py)
        if col is None:
            bad.append(ln["line"])
            continue
        f = fill(px, py, col)
        if f.sum() < 60 or f.sum() >= MAX_FILL:
            bad.append(ln["line"])
        union |= f
    # 칸 사이 흰 줄(2~3 px)을 메우고 글자 구멍을 채움. 꺾인 동은 두 날개 사이 코어(회색)로 갈라져 있어
    # 한 덩어리가 될 때까지 메우는 크기를 키움 (가장 작은 크기만 써서 오목한 모양을 살림)
    n = 0
    for k in range(5, 31, 2):
        m = ndimage.binary_closing(np.pad(union, k), structure=np.ones((k, k)))[k:-k, k:-k]
        m = ndimage.binary_fill_holes(ndimage.binary_dilation(m, iterations=1))
        _, n = ndimage.label(m)
        if n == 1:
            break
    if n != 1:
        raise SystemExit(f"{dong}동: 칸들을 한 덩어리로 잇지 못함")
    ring = simplify_ring(trace(m))
    result[dong] = [[round(x, 1), round(y, 1)] for x, y in ring]
    report.append(f"{dong}: 칸 {len(info['lines']) - len(bad)}/{len(info['lines'])}, 꼭짓점 {len(ring)}, 메움 {k} px" + (f", 못 찾은 라인 {bad}" if bad else ""))

with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    json.dump(
        {
            "source": "images/wj_arrange_img_web.jpg (단지 배치도, 740×665)",
            "method": "scripts/trace_arrange_outlines.py — 라인 번호 자리에서 세대 칸 색으로 번져 동마다 합친 바깥 경계",
            "dongs": result,
        },
        f,
        ensure_ascii=False,
        indent=1,
    )
print("\n".join(report))

if len(sys.argv) > 1:  # 미리보기 (작업 폴더 밖 경로로)
    im = Image.open(IMG).convert("RGB")
    dr = ImageDraw.Draw(im)
    for ring in result.values():
        dr.polygon([tuple(p) for p in ring], outline=(255, 0, 0))
    im.resize((W * 2, H * 2)).save(sys.argv[1])
