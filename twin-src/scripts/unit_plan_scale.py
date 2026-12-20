"""주택형 평면도 축척 추정.

평면도(분양 사이트 세대정보 이미지)에는 치수가 없다. 기본형 평면에서 전용 영역(외벽 중심선 안, 발코니·실외기실 제외)의
픽셀 면적을 구해 공고문 전용면적과 맞추면 px/m 축척이 나온다. 발코니 사각형은 이미지를 보고 판독한 값(BALCONIES).
다섯 주택형이 같은 축척으로 그려졌다면 값이 서로 비슷해야 한다 → 판독 검증.

사용: python -I scripts/unit_plan_scale.py <repo 루트>
"""
import json, sys

sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

TYPES = {
    # type: (이미지, 확장형 패널 위쪽, 기본형 패널 위쪽, 전용면적㎡)
    "51": ("images/wj_unit_plan_img.jpg", 143, 723, 51.89),
    "59A": ("images/wj_unit_plan_img2.jpg", 143, 724, 59.83),
    "59B": ("images/wj_unit_plan_img3.jpg", 203, 784, 59.95),
    "74": ("images/wj_unit_plan_img4.jpg", 143, 724, 74.99),
    "84": ("images/wj_unit_plan_img5.jpg", 143, 724, 84.94),
}
PANEL_H = 566

# 기본형 발코니(전용 제외) — 이미지 좌표 사각형 (x0, y0, x1, y1). 실내 쪽 경계는 사이 벽의 중심선.
BALCONIES = {
    "51": [(200, 1181, 550, 1250), (200, 820, 326, 871)],
    "59A": [(150, 790, 580, 877), (160, 1144, 425, 1210), (430, 1180, 580, 1245)],
    "59B": [(105, 1152, 330, 1205), (340, 1192, 455, 1260), (455, 1185, 582, 1260), (581, 895, 645, 1200)],
    "74": [(246, 780, 409, 846), (251, 841, 274, 870), (409, 780, 592, 869), (125, 1138, 440, 1205), (440, 1168, 600, 1240)],
    "84": [(70, 1159, 680, 1230), (205, 810, 525, 882), (75, 810, 215, 866)],
}
# 판독이 애매한 영역: 포함/제외 두 경우를 모두 계산해 보고한다
AMBIGUOUS = {"51": [(318, 770, 425, 832)]}


def panel_masks(img, top):
    a = np.asarray(img.convert("RGB")).astype(int)
    sub = a[top + 3 : top + PANEL_H, 3:735]
    g = sub.mean(2)
    sat = sub.max(2) - sub.min(2)
    plan = (g < 235) | (sat > 25)
    plan[:45, :80] = False  # 패널 제목 상자
    plan = ndi.binary_opening(plan, iterations=1)
    dark = g < 70
    grey = (g > 70) & (g < 140) & (sat < 20)  # 실외기실·덕트 (짙은 회색 상자)
    return a, plan, dark, grey, (3, top + 3)


def wall_thickness(dark):
    # 수평·수직 어두운 연속 길이의 최빈값(4~20 px) ≈ 벽 두께
    runs = []
    for m in (dark, dark.T):
        for row in m:
            d = np.diff(np.concatenate([[0], row.astype(int), [0]]))
            s, e = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
            runs += [x for x in (e - s) if 4 <= x <= 20]
    return int(np.bincount(runs).argmax())


def exclusive_px(t, extra_excl=()):
    path, _, base_top, _ = TYPES[t]
    img = Image.open(ROOT + "/" + path)
    a, plan, dark, grey, (ox, oy) = panel_masks(img, base_top)
    sil = ndi.binary_fill_holes(ndi.binary_closing(plan, iterations=3))
    wt = wall_thickness(dark)
    inner = ndi.binary_erosion(sil, iterations=max(1, wt // 2))  # 외벽 중심선
    excl = np.zeros_like(sil)
    for x0, y0, x1, y1 in list(BALCONIES[t]) + list(extra_excl):
        excl[max(0, y0 - oy) : max(0, y1 - oy), max(0, x0 - ox) : max(0, x1 - ox)] = True
    lab, n = ndi.label(grey)
    sizes = ndi.sum(grey, lab, range(1, n + 1))
    big = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 150])
    excl |= ndi.binary_dilation(big, iterations=max(1, wt // 2))
    return int((inner & ~excl).sum()), wt


ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
if __name__ == "__main__":
    res = {}
    for t, (_, _, _, area) in TYPES.items():
        px, wt = exclusive_px(t)
        s = (px / area) ** 0.5
        res[t] = {"exclusivePx": px, "wallPx": wt, "pxPerM": round(s, 3)}
        line = f"{t}: 전용 {px} px → {s:.2f} px/m (벽 {wt}px = 약 {wt / s * 1000:.0f} mm)"
        if t in AMBIGUOUS:
            px2, _ = exclusive_px(t, AMBIGUOUS[t])
            line += f" | 애매 영역 제외 시 {(px2 / area) ** 0.5:.2f} px/m"
            res[t]["pxPerMIfAmbiguousExcluded"] = round((px2 / area) ** 0.5, 3)
        print(line)
    vals = [r["pxPerM"] for r in res.values()]
    print(f"평균 {np.mean(vals):.2f} px/m, 편차 ±{(max(vals) - min(vals)) / 2 / np.mean(vals) * 100:.1f}%")
    json.dump(res, open(ROOT + "/twin-src/data/raw/unit_plan_scale.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
