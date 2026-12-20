"""단지 배치도 이미지에서 라인 번호(흰 숫자)의 위치와 바탕색(주택형)을 찾는다.

입력: images/wj_arrange_img.jpg (분양 사이트 단지 배치도, 740x665)
출력: twin-src/data/raw/siteplan_digits.json  — [{x, y, type, n}] (이미지 픽셀 좌표)

원리: 배치도의 각 세대 라인 칸은 주택형 색으로 칠해지고 가운데에 숫자가 있다.
      주택형 색 영역 안에 갇힌 작은 구멍(숫자 글자)을 찾아 그 중심을 라인 칸 중심으로 본다.
사용: python -I scripts/extract_siteplan_digits.py <이미지> <출력 json>
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

# 범례 견본 색 (이미지 하단 범례에서 측정)
TYPE_COLORS = {
    "51": (253, 185, 52),
    "59A": (157, 133, 191),
    "59B": (243, 135, 161),
    "74": (188, 216, 95),
    "84": (0, 156, 217),
}
TYPE_TOL = 55  # RGB 거리 허용치 (음영 반영)
MODE = "rgb"  # rgb | hue
HUE_TOL = 14  # 도
SAT_MIN = 0.35
VAL_MIN = 0.30
LEGEND_TOP = 595  # 이 아래는 범례
CLOSING = 1  # 칸 경계에 닿은 숫자도 갇히도록 메움
MERGE_PX = 6  # 한 숫자의 여러 구멍(6·4·8의 고리)을 하나로


def main(src: str, dst: str) -> None:
    img = np.asarray(Image.open(src).convert("RGB")).astype(float)
    h, w, _ = img.shape
    names = list(TYPE_COLORS)
    ref = np.array([TYPE_COLORS[k] for k in names], dtype=float)
    if MODE == "hue":
        # 색상 기준: 같은 색 계열의 어두운 칸 테두리도 칸에 포함된다
        hsv = np.asarray(Image.open(src).convert("RGB").convert("HSV")).astype(float)
        hue, sat, val = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
        ref_hsv = np.asarray(Image.fromarray(ref.astype(np.uint8)[None]).convert("HSV")).astype(float)[0]
        ref_h = ref_hsv[:, 0] * 360 / 255
        dh = np.abs(hue[..., None] - ref_h[None, None])
        dh = np.minimum(dh, 360 - dh)
        nearest = dh.argmin(axis=2)
        typed = (dh.min(axis=2) < HUE_TOL) & (sat > SAT_MIN) & (val > VAL_MIN)
    else:
        dist = np.linalg.norm(img[:, :, None, :] - ref[None, None], axis=3)  # h,w,5
        nearest = dist.argmin(axis=2)
        typed = dist.min(axis=2) < TYPE_TOL
    out = []
    for ti, t in enumerate(names):
        mask = typed & (nearest == ti)
        mask = ndimage.binary_closing(mask, iterations=CLOSING)
        holes = ndimage.binary_fill_holes(mask) & ~mask
        labels, n = ndimage.label(holes)
        for i in range(1, n + 1):
            comp = labels == i
            size = int(comp.sum())
            if not (4 <= size <= 80):
                continue
            ys, xs = np.nonzero(comp)
            if ys.mean() > LEGEND_TOP:
                continue
            bh, bw = ys.max() - ys.min() + 1, xs.max() - xs.min() + 1
            if bh > 12 or bw > 10 or bh < 3:
                continue
            out.append({"x": round(float(xs.mean()), 1), "y": round(float(ys.mean()), 1), "type": t, "px": size})

    # 같은 주택형, MERGE_PX 이내 검출은 한 숫자로 합친다 (면적 가중 평균)
    merged = []
    for d in sorted(out, key=lambda d: -d["px"]):
        for m in merged:
            if m["type"] == d["type"] and abs(m["x"] - d["x"]) <= MERGE_PX and abs(m["y"] - d["y"]) <= MERGE_PX:
                tot = m["px"] + d["px"]
                m["x"] = round((m["x"] * m["px"] + d["x"] * d["px"]) / tot, 1)
                m["y"] = round((m["y"] * m["px"] + d["y"] * d["px"]) / tot, 1)
                m["px"] = tot
                break
        else:
            merged.append(dict(d))
    out = merged
    out.sort(key=lambda d: (d["y"], d["x"]))
    json.dump({"source": src.replace("\\", "/").split("/")[-1], "size": [w, h], "digits": out}, open(dst, "w"), indent=1)
    print(f"{len(out)} digits")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
