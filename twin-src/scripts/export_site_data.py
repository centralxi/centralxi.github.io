"""트윈 자료 → 분양 정보 사이트용 js/twin-data.js (사이트 쪽에서 3D 링크를 만들 때 쓰는 작은 표)

- UNITS: 대장 동 번호 → [최고층, 라인별 시작 층]  (호수 찾기 검사용)
- DONGS: 대장 동 번호 → 분양 당시 이름, 라인별 주택형
- ARRANGE: 대장 동 번호 → 단지 배치도 그림(images/wj_arrange_img.jpg, 740×665) 위 동 외곽선, 그림 크기 대비 %
  (OSM 동 외곽선을 동 표기 기준 아핀 변환(line_anchors.json, 오차 약 4 m)의 역변환으로 그림 좌표에 옮김)

사용: python -I scripts/export_site_data.py   (npm run site-data)
"""
import json
import math
import os

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "..", "js", "twin-data.js")
IMG_W, IMG_H = 740, 665
R = 6378137.0


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


layout = load("src/data/dongs_layout.json")
osm = load("src/data/osm.json")
A = np.array(load("src/data/line_anchors.json")["affine"]["matrix"])  # [px, py, 1] @ A = [x, z]
M = A[:2].T  # 2×2
t = A[2]
Minv = np.linalg.inv(M)

o = osm["origin"]
kx = R * math.pi / 180 * math.cos(math.radians(o["lat"]))
ky = R * math.pi / 180


def to_px(lon, lat):
    x, z = (lon - o["lon"]) * kx, -(lat - o["lat"]) * ky
    px, py = Minv @ (np.array([x, z]) - t)
    return round(px / IMG_W * 100, 2), round(py / IMG_H * 100, 2)


units, dongs, arrange = {}, {}, {}
for d in layout:
    code = str(d["dong"] + 3100)
    units[code] = [d["topFloor"], [ln["from"] for ln in d["lines"]]]
    dongs[code] = {"name": f"{d['dong']}동", "types": [ln["type"] for ln in d["lines"]]}
    ring = osm["dongs"][str(d["dong"])]["ring"][:-1]
    arrange[code] = [to_px(lon, lat) for lon, lat in ring]

js = (
    "/* 자동 생성: twin-src/scripts/export_site_data.py — 손으로 고치지 말 것 */\n"
    "/* 동별 호수·주택형과 단지 배치도 위 동 외곽선(그림 대비 %, 추정). 출처: 3D 트윈 자료 */\n"
    f"window.TWIN_DATA = {json.dumps({'UNITS': units, 'DONGS': dongs, 'ARRANGE': arrange}, ensure_ascii=False, separators=(',', ':'))};\n"
)
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(js)
print(f"{os.path.relpath(OUT, ROOT)}: 동 {len(units)}개, {len(js)} bytes")
