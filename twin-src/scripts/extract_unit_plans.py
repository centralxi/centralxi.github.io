"""주택형 평면도 → 간이 3D 내부 모델용 데이터.

입력: 분양 사이트 세대정보 이미지 images/wj_unit_plan_img*.jpg (확장형·기본형 평면, 치수·실명 없음)
출력:
  - src/data/unit_plans.json : 주택형·평면 종류별 벽 사각형, 창 사각형, 크기 (m)
  - public/plans/<type>_ext.jpg : 바닥 텍스처용 평면 이미지 자르기 (확장형만 — 전 세대 확장형, 사용자 확인)
    욕실 설비 그림(plan_fixtures.py)은 주변 바닥 색으로 덮는다 — 화면에서는 3D 설비로 따로 그린다

좌표: 평면 아래쪽 가장자리 중앙이 원점. u = 오른쪽(m), v = 이미지 위쪽(건물 안쪽, m).
축척: unit_plan_scale.py 결과(다섯 주택형 전용면적 맞춤 축척의 평균)를 공통으로 쓴다.

사용: python -I scripts/extract_unit_plans.py <repo 루트>
"""
import json, os, sys

sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(__file__))
from unit_plan_scale import TYPES, panel_masks  # noqa: E402
from plan_rooms import analyze, to_grid  # noqa: E402
import plan_fixtures  # noqa: E402

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
SRC = ROOT + "/twin-src"
WINDOW_MAX_THICK = 12  # px — 창 기호는 벽 두께 안에 그려진 얇은 밝은 띠
WINDOW_MIN_LEN = 15  # px
GRID = 0.1  # m — 이동 가능 격자 해상도


def common_scale():
    s = json.load(open(SRC + "/data/raw/unit_plan_scale.json", encoding="utf-8"))
    vals = [v.get("pxPerMIfAmbiguousExcluded", v["pxPerM"]) for v in s.values()]
    return float(np.mean(vals)), float((max(vals) - min(vals)) / 2 / np.mean(vals))


def rects_from_mask(m):
    """행 단위 연속 구간을 세로로 같은 구간끼리 합쳐 사각형 목록 (x0, y0, x1, y1), 끝 배타."""
    out, open_ = [], {}
    for y in range(m.shape[0] + 1):
        runs = set()
        if y < m.shape[0]:
            d = np.diff(np.concatenate([[0], m[y].astype(int), [0]]))
            runs = set(zip(np.nonzero(d == 1)[0].tolist(), np.nonzero(d == -1)[0].tolist()))
        for r in list(open_):
            if r not in runs:
                out.append((r[0], open_.pop(r), r[1], y))
        for r in runs:
            open_.setdefault(r, y)
    return out


def windows(a, dark, plan):
    """창 = 한 줄로 이어진 벽 사이의 밝은(흰·연회색) 틈. 문 틈은 바닥 무늬가 보여 제외된다.
    틈 띠의 두께가 벽 두께 정도(≤ WINDOW_MAX_THICK)인 것만 남겨 주방 상판 등을 거른다."""
    g = a.mean(2)
    sat = a.max(2) - a.min(2)
    light = ((g > 150) & (sat < 22)) | (g > 235)
    # 두께 검사용: 평면 외곽 안쪽의 밝은 픽셀만 (바깥 흰 배경은 세지 않음)
    sil = ndi.binary_fill_holes(ndi.binary_closing(plan, iterations=3))
    inner_light = ((g > 150) & (sat < 22)) & sil & ~dark
    found = []
    for transpose in (False, True):
        D = dark.T if transpose else dark
        L = light.T if transpose else light
        IL = inner_light.T if transpose else inner_light
        gap = np.zeros_like(D)
        for y in range(D.shape[0]):
            d = np.diff(np.concatenate([[0], D[y].astype(int), [0]]))
            starts, ends = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
            for e, s2 in zip(ends[:-1], starts[1:]):
                if WINDOW_MIN_LEN <= s2 - e <= 220 and L[y, e:s2].mean() >= 0.9:
                    gap[y, e:s2] = True
        lab, n = ndi.label(gap)
        for sl in ndi.find_objects(lab):
            y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
            if not (3 <= y1 - y0 <= WINDOW_MAX_THICK + 4) or x1 - x0 < WINDOW_MIN_LEN:
                continue
            # 밝은 영역이 띠 위아래로 더 이어지면 욕조·상판·타일 바닥이다
            t0, t1 = y0, y1
            while t0 > 0 and IL[t0 - 1, x0:x1].mean() > 0.7:
                t0 -= 1
            while t1 < IL.shape[0] and IL[t1, x0:x1].mean() > 0.7:
                t1 += 1
            if t1 - t0 > WINDOW_MAX_THICK + 6:
                continue

            # 양 끝이 모두 '가로지르는 벽'(틈 줄의 위·아래 양쪽에 벽)이면 욕조·세면대 옆 틈이다.
            # 진짜 창의 끝은 같은 줄로 이어지는 벽기둥이거나 모서리(한쪽만 벽)다.
            def crossing(c0, c1):
                c0, c1 = max(0, c0), min(D.shape[1], c1)
                above = D[max(0, y0 - 7) : max(0, y0 - 1), c0:c1]
                below = D[y1 + 1 : y1 + 7, c0:c1]
                return above.size > 0 and below.size > 0 and above.mean() > 0.5 and below.mean() > 0.5

            if crossing(x0 - 6, x0 - 1) and crossing(x1 + 1, x1 + 6):
                continue
            found.append((y0, x0, y1, x1) if transpose else (x0, y0, x1, y1))
    return found


SCALE_INFO = json.load(open(SRC + "/data/raw/unit_plan_scale.json", encoding="utf-8"))


def main():
    scale, spread = common_scale()
    os.makedirs(SRC + "/public/plans", exist_ok=True)
    out = {
        "source": "분양 사이트 세대정보 평면도 images/wj_unit_plan_img*.jpg (치수 없음)",
        "method": "기본형 전용 영역 픽셀 면적 ÷ 공고문 전용면적으로 주택형별 축척 산출 → 평균을 공통 축척으로 사용. "
        "벽 = 어두운 픽셀, 창 = 벽 사이의 얇은 밝은 띠",
        "variant": "확장형 (전 세대 확장형 — 사용자 확인, 2026-12-21)",
        "pxPerM": round(scale, 3),
        "scaleSpread": round(spread, 4),
        "types": {},
    }
    for t, (path, ext_top, base_top, area) in TYPES.items():
        img = Image.open(ROOT + "/" + path)
        out["types"][t] = {}
        # 단지 전 세대가 확장형이다(사용자 확인). 기본형 평면은 축척 산출(unit_plan_scale.py)에만 쓴다.
        for variant, top in (("ext", ext_top),):
            full, plan, dark, grey, (ox, oy) = panel_masks(img, top)
            a = full[oy : oy + plan.shape[0], ox : ox + plan.shape[1]]  # 마스크와 같은 패널 좌표
            ys, xs = np.nonzero(plan)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            # 벽: 잡티(현관 바닥 무늬·아이콘)를 지우고 벽 두께 이상만
            walls = ndi.binary_opening(dark, structure=np.ones((3, 3)), iterations=1)
            lab, n = ndi.label(walls)
            sizes = ndi.sum(walls, lab, range(1, n + 1))
            walls = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 40])
            # 벽 두께는 축척 산출 때 기본형에서 잰 값 (확장형은 실외기실·가구 윤곽이 섞여 최빈값이 흔들림)
            wt = SCALE_INFO[t]["wallPx"]
            W, H = (x1 - x0) / scale, (y1 - y0) / scale

            def to_uv(r):
                rx0, ry0, rx1, ry1 = r
                # 이미지 (x 오른쪽, y 아래) → (u 오른쪽, v 위), 원점 = 아래 가장자리 중앙
                return [
                    round((rx0 - x0) / scale - W / 2, 3),
                    round((y1 - ry1) / scale, 3),
                    round((rx1 - x0) / scale - W / 2, 3),
                    round((y1 - ry0) / scale, 3),
                ]

            # rects_from_mask는 자른 좌표 → 패널 좌표로
            wall_rects = [
                to_uv((r[0] + x0, r[1] + y0, r[2] + x0, r[3] + y0)) for r in rects_from_mask(walls[y0:y1, x0:x1])
            ]
            win_px = windows(a, walls, plan)
            # 현관문: 문 자리와 겹치는 창은 문으로 (창 목록·방별 일조에서 빠짐)
            doors = []
            side_of = {"top": "+v", "bottom": "-v", "left": "-u", "right": "+u"}
            for (dx0, dy0, dx1, dy1), hinge in plan_fixtures.DOORS.get(t, []):
                box = (dx0 + x0, dy0 + y0, dx1 + x0, dy1 + y0)
                hit = [r for r in win_px if r[0] < box[2] and r[2] > box[0] and r[1] < box[3] and r[3] > box[1]]
                win_px = [r for r in win_px if r not in hit]
                door = (min(r[0] for r in hit), min(r[1] for r in hit), max(r[2] for r in hit), max(r[3] for r in hit)) if hit else box
                walls[door[1] : door[3], door[0] : door[2]] = False
                doors.append({"box": to_uv(door), "hinge": side_of[hinge], "_px": door})
            win = [to_uv(r) for r in win_px]
            # 이동 가능 격자: 평면 외곽 안 & 벽·창 아님. 행 = v(아래→위), 열 = u(왼→오), '1' = 이동 가능
            sil = ndi.binary_fill_holes(ndi.binary_closing(plan, iterations=3))
            block = walls.copy()
            for wx0, wy0, wx1, wy1 in win_px + [d.pop("_px") for d in doors]:
                block[wy0:wy1, wx0:wx1] = True
            free_px = (sil & ~block)[y0:y1, x0:x1]
            cell = scale * GRID
            free = to_grid(free_px, cell, "all") > 0.5
            # 욕실 설비 (평면도 판독): 자리 다듬기 → 텍스처에서 지우기, 이동 격자에서 막기. 방 나누기(analyze)는 설비 전 격자로
            crop = a[y0:y1, x0:x1].astype(np.float64).copy()
            fixture_block = np.zeros(free_px.shape, bool)
            fixtures = []
            side = {"top": "+v", "bottom": "-v", "left": "-u", "right": "+u"}
            for kind, box, wall in plan_fixtures.FIXTURES.get(t, []):
                r = plan_fixtures.refine(crop, box)
                fixture_block[r[1] : r[3], r[0] : r[2]] = True
                fixtures.append({"kind": kind, "box": to_uv((r[0] + x0, r[1] + y0, r[2] + x0, r[3] + y0)), "wall": side[wall]})
            for kind, (kx0, ky0, kx1, ky1), wall in plan_fixtures.KITCHEN.get(t, []):
                if kind in ("counter", "island"):  # 그림 가장자리가 남지 않게 1화소 넓힘
                    kx0, ky0, kx1, ky1 = kx0 - 1, ky0 - 1, kx1 + 1, ky1 + 1
                    fixture_block[max(ky0, 0) : ky1, max(kx0, 0) : kx1] = True
                fixtures.append({"kind": kind, "box": to_uv((kx0 + x0, ky0 + y0, kx1 + x0, ky1 + y0)), "wall": side[wall]})
            glass = []
            for gx0, gy0, gx1, gy1 in plan_fixtures.GLASS.get(t, []):
                fixture_block[min(gy0, gy1) - 1 : max(gy0, gy1) + 2, min(gx0, gx1) - 1 : max(gx0, gx1) + 2] = True
                gu = to_uv((gx0 + x0, gy0 + y0, gx1 + x0, gy1 + y0))
                glass.append(gu)
                plan_fixtures.paint_out(crop, (min(gx0, gx1) - 1, min(gy0, gy1) - 1, max(gx0, gx1) + 2, max(gy0, gy1) + 2), pad=0)
            for kind, box, wall in plan_fixtures.FIXTURES.get(t, []):
                plan_fixtures.paint_out(crop, plan_fixtures.refine(a[y0:y1, x0:x1].astype(np.float64), box))
            for m in plan_fixtures.SMALL_MARKS.get(t, []):
                plan_fixtures.paint_out(crop, m)
            walk = to_grid(free_px & ~fixture_block, cell, "all") > 0.5
            rows = ["".join("1" if c else "0" for c in row) for row in walk]
            sil_g = to_grid(sil[y0:y1, x0:x1], cell, "mean") > 0.5
            ca = a[y0:y1, x0:x1]
            wood_px = (ca[..., 0] - ca[..., 2] > 35) & (ca[..., 0] > ca[..., 1]) & (ca[..., 1] > ca[..., 2]) & (ca.mean(2) > 110)
            wood = to_grid(wood_px, cell, "mean")
            rooms, win_info, poly, room_rows = analyze(free, sil_g, wood, win, W, GRID)
            # 현관문 바로 안쪽 공간(창 없는 '기타')은 이름을 '현관'으로
            for d in doors:
                du0, dv0, du1, dv1 = d["box"]
                cu, cv = (du0 + du1) / 2, (dv0 + dv1) / 2
                ids = []
                for j in range(len(room_rows)):
                    for i, ch in enumerate(room_rows[j]):
                        if ch != "0" and abs((i + 0.5) * GRID - W / 2 - cu) < 0.8 and abs((j + 0.5) * GRID - cv) < 0.8:
                            ids.append(int(ch))
                if ids:
                    rid = max(set(ids), key=ids.count)
                    for r in rooms:
                        if r["id"] == rid and r["kind"] == "기타" and not r["windows"]:
                            r["name"] = "현관"

            fname = f"plans/{t}_{variant}.jpg"
            Image.fromarray(crop.astype(np.uint8)).save(SRC + "/public/" + fname, quality=88)
            out["types"][t][variant] = {
                "image": fname,
                "imageBox": [int(x0 + ox), int(y0 + oy), int(x1 + ox), int(y1 + oy)],
                "width": round(W, 3),
                "depth": round(H, 3),
                "wallThickness": round(wt / scale, 3),
                "walls": wall_rects,
                "windows": win,
                "grid": {"cell": GRID, "rows": rows},
                "rooms": rooms,
                "windowInfo": [{"room": w["room"], "normal": w["normal"]} for w in win_info],
                "outline": poly,
                "roomGrid": room_rows,
                "fixtures": fixtures,
                "doors": doors,
                "glass": glass,
            }
            print(f"{t} {variant}: {W:.2f} x {H:.2f} m, 벽 {len(wall_rects)}개 사각형, 창 {len(win)}개")
            for r in rooms:
                print(f"   {r['name']}: {r['area']}㎡, 창 {len(r['windows'])}개")
    json.dump(out, open(SRC + "/src/data/unit_plans.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(f"공통 축척 {scale:.2f} px/m (주택형별 ±{spread * 100:.1f}%)")


if __name__ == "__main__":
    main()
