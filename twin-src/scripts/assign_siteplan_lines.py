"""배치도 숫자 검출 결과를 OSM 좌표에 정합하고 동·라인에 배정한다.

입력: data/raw/siteplan_digits.json, src/data/osm.json, src/data/dongs_layout.json
출력: src/data/line_anchors.json

1) 정합: 배치도에서 눈으로 읽은 동 중심 픽셀(CONTROL)과 OSM 외곽선 중심을 최소제곱 아핀 변환으로 맞춘다.
2) 숫자 검출점을 로컬 좌표로 옮겨, 동 외곽선(BUFFER m 여유) 안에 든 것만 그 동에 배정한다.
3) 동 안의 검출점을 외곽선을 따라 늘어선 순서로 정렬하고, 배치도 전사(dongs.ts)의 라인별 주택형 순서와
   맞는 방향을 고른다. 양방향 모두 맞으면(주택형이 대칭) 배치도 표기 관례(1라인이 동쪽/북쪽 끝)를 쓴다.
4) 검출 수·주택형이 전사와 다르면 그 동은 실패로 기록한다(값을 지어내지 않음).
5) 동마다 앵커 전체를 같은 양만큼 평행이동(최대 SHIFT_MAX m)해 외곽선 안에 들인다(정합 오차 보정).
사용: python -I scripts/assign_siteplan_lines.py
"""
import json
import math
import os

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
R = 6378137.0
BUFFER = 3.0  # m

# 배치도(740x665)에서 읽은 동 중심 픽셀 → 정합 기준점
CONTROL = {
    104: (428, 72),
    103: (523, 72),
    116: (438, 350),
    111: (447, 553),
    106: (187, 83),
    109: (187, 310),
    113: (570, 490),
    101: (438, 170),
    118: (438, 262),
}


# 자동 검출이 실패한 동: 배치도 확대 격자에서 눈으로 읽은 숫자 중심 픽셀 (라인 번호 순, 1라인부터)
# 칸 색으로 읽은 주택형을 함께 적고, 전사(dongs.ts)와 대조한다.
# 참고: 판상동 숫자 중심으로 정합을 다시 맞추면 동쪽은 맞지만 서쪽 ㄱ자 동의 숫자가 외곽선 밖으로 밀린다
# (홍보용 배치도의 축척이 단지 전체에 균일하지 않음). 그래서 1차 정합만 쓰고, 라인 위치는
# 외곽선을 나누는 기준점으로만 사용한다(뷰어에서 외곽선 안으로 붙임).

MANUAL = {
    101: [("84", 476, 173), ("84", 450, 173), ("84", 425.6, 173), ("84", 399, 173)],
    104: [("84", 466, 73), ("84", 440, 73), ("84", 415, 73), ("84", 389, 73)],
    116: [("84", 475.6, 360), ("84", 450, 360), ("84", 425, 360), ("84", 399, 360)],
    102: [("51", 570.6, 117.6), ("51", 570.6, 133.4), ("59A", 571, 150), ("59B", 569.6, 171.6),
          ("59A", 546.6, 171.6), ("51", 530.4, 171.6), ("51", 515.8, 171.6)],
    117: [("51", 570, 305.4), ("51", 570.4, 321.6), ("59A", 570, 336.6), ("59B", 569.2, 358.6),
          ("59A", 546.6, 358.6), ("51", 530.6, 358.6), ("51", 515.8, 358.6)],
    107: [("59A", 222.6, 191), ("59A", 208, 207), ("59B", 192.2, 223.6), ("59A", 174, 208.6),
          ("59A", 162, 196.6), ("59A", 148, 183.2)],
    109: [("59A", 222.8, 301), ("59A", 208.2, 315.2), ("59B", 194, 331.4), ("59A", 175.2, 319),
          ("59A", 162, 305.8), ("59A", 149, 293)],
}


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


def project(origin):
    kx = R * math.pi / 180 * math.cos(math.radians(origin["lat"]))
    ky = R * math.pi / 180
    return lambda lon, lat: ((lon - origin["lon"]) * kx, -(lat - origin["lat"]) * ky)


def inside(pt, poly):
    x, z = pt
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            c = not c
        j = i
    return c


def dist_to_poly(pt, poly):
    best = float("inf")
    for i in range(len(poly)):
        a = np.array(poly[i - 1])
        b = np.array(poly[i])
        p = np.array(pt)
        t = np.clip(np.dot(p - a, b - a) / max(np.dot(b - a, b - a), 1e-9), 0, 1)
        best = min(best, float(np.linalg.norm(p - (a + t * (b - a)))))
    return best


def signed_depth(pt, poly):
    d = dist_to_poly(pt, poly)
    return d if inside(pt, poly) else -d


SHIFT_MAX = 6.0  # m
SHIFT_STEP = 0.25
TARGET_DEPTH = 2.5  # 앵커를 외곽선 안쪽으로 이만큼 들인다


def best_shift(points, poly):
    """정합 오차 보정: 앵커 전체를 같은 양만큼 옮겨 모두 외곽선 안(TARGET_DEPTH)에 들게 하는 가장 작은 평행이동."""
    def score(dx, dz):
        moved = [(x + dx, z + dz) for x, z in points]
        return sum(min(signed_depth(p, poly), TARGET_DEPTH) for p in moved) - 0.05 * math.hypot(dx, dz)

    steps = np.arange(-SHIFT_MAX, SHIFT_MAX + 1e-9, SHIFT_STEP)
    best = max(((score(dx, dz), dx, dz) for dx in steps for dz in steps))
    return float(best[1]), float(best[2])


def order_chain(points):
    """점들을 한 줄로 잇는 순서(가장 먼 두 끝점 중 하나에서 최근접 이웃으로)."""
    n = len(points)
    if n <= 2:
        return list(range(n))
    P = np.array(points)
    D = np.linalg.norm(P[:, None] - P[None], axis=2)
    a, _ = np.unravel_index(D.argmax(), D.shape)
    order = [int(a)]
    left = set(range(n)) - {a}
    while left:
        last = order[-1]
        nxt = min(left, key=lambda k: D[last, k])
        order.append(nxt)
        left.remove(nxt)
    return order


def main():
    osm = load("src/data/osm.json")
    layouts = load("src/data/dongs_layout.json")
    digits = load("data/raw/siteplan_digits.json")["digits"]
    proj = project(osm["origin"])

    foot = {}
    for k, d in osm["dongs"].items():
        ring = [proj(lon, lat) for lon, lat in d["ring"][:-1]]
        foot[int(k)] = ring

    # 아핀 정합 (픽셀 → 로컬 m)
    src, dst = [], []
    for dong, (px, py) in CONTROL.items():
        ring = foot[dong]
        cx = sum(p[0] for p in ring) / len(ring)
        cz = sum(p[1] for p in ring) / len(ring)
        src.append([px, py, 1.0])
        dst.append([cx, cz])
    A, res, *_ = np.linalg.lstsq(np.array(src), np.array(dst), rcond=None)
    pred = np.array(src) @ A
    rms = float(np.sqrt(((pred - np.array(dst)) ** 2).sum(axis=1).mean()))
    to_local = lambda x, y: tuple((np.array([x, y, 1.0]) @ A).tolist())

    by_dong = {k: [] for k in foot}
    for d in digits:
        p = to_local(d["x"], d["y"])
        for k, ring in foot.items():
            if inside(p, ring) or dist_to_poly(p, ring) < BUFFER:
                by_dong[k].append({**d, "local": [round(p[0], 2), round(p[1], 2)]})
                break

    result, failures = {}, {}
    for lay in layouts:
        k = lay["dong"]
        types = [l["type"] for l in lay["lines"]]
        if k in MANUAL:
            seq = MANUAL[k]
            if [t for t, _, _ in seq] != types:
                failures[k] = f"수동 입력 주택형 불일치: {[t for t, _, _ in seq]} / 전사 {types}"
                continue
            result[str(k)] = {
                "rule": "manual-reading",
                "lines": [
                    {"line": i + 1, "type": t, "px": [x, y], "local": [round(v, 2) for v in to_local(x, y)]}
                    for i, (t, x, y) in enumerate(seq)
                ],
            }
            continue
        pts = by_dong[k]
        if len(pts) != len(types):
            failures[k] = f"검출 {len(pts)}개 / 라인 {len(types)}개 ({[p['type'] for p in pts]})"
            continue
        order = order_chain([p["local"] for p in pts])
        fwd = [pts[i] for i in order]
        rev = fwd[::-1]
        ok = [seq for seq in (fwd, rev) if [p["type"] for p in seq] == types]
        if not ok:
            failures[k] = f"주택형 순서 불일치: 검출 {[p['type'] for p in fwd]} / 전사 {types}"
            continue
        if len(ok) == 2:
            # 대칭: 1라인이 더 동쪽(+x), 동서 차이가 작으면 더 북쪽(−z)인 쪽
            def score(seq):
                a, b = seq[0]["local"], seq[-1]["local"]
                return (b[0] - a[0]) * -1 if abs(a[0] - b[0]) > 5 else (a[1] - b[1]) * -1
            chosen, rule = max(ok, key=score), "symmetric-convention"
        else:
            chosen, rule = ok[0], "type-sequence"
        result[str(k)] = {
            "rule": rule,
            "lines": [{"line": i + 1, "type": p["type"], "px": [p["x"], p["y"]], "local": p["local"]} for i, p in enumerate(chosen)],
        }

    # 동 단위 정합 오차 보정 (평행이동)
    for k, v in result.items():
        pts = [tuple(l["local"]) for l in v["lines"]]
        dx, dz = best_shift(pts, foot[int(k)])
        v["shift"] = [round(dx, 2), round(dz, 2)]
        for l in v["lines"]:
            l["raw"] = l["local"]
            l["local"] = [round(l["local"][0] + dx, 2), round(l["local"][1] + dz, 2)]
            l["depth"] = round(signed_depth(tuple(l["local"]), foot[int(k)]), 2)

    out = {
        "source": "images/wj_arrange_img.jpg (단지 배치도)",
        "method": "scripts/extract_siteplan_digits.py → scripts/assign_siteplan_lines.py",
        "affine": {"matrix": A.tolist(), "controlPoints": {str(k): v for k, v in CONTROL.items()}, "rmsMeters": round(rms, 2)},
        "dongs": result,
        "failures": {str(k): v for k, v in failures.items()},
    }
    with open(os.path.join(ROOT, "src/data/line_anchors.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"정합 RMS {rms:.2f} m, 성공 {len(result)}개 동, 실패 {len(failures)}개 동")
    for k, v in failures.items():
        print(" ", k, v)


if __name__ == "__main__":
    main()
