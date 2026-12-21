"""트윈 자료 → 분양 정보 사이트용 js/twin-data.js (사이트 쪽에서 3D 링크를 만들 때 쓰는 작은 표)

- UNITS: 대장 동 번호 → [최고층, 라인별 시작 층]  (호수 찾기 검사용)
- DONGS: 대장 동 번호 → 분양 당시 이름, 라인별 주택형
- ARRANGE: 대장 동 번호 → 단지 배치도 그림(images/wj_arrange_img_web.jpg, 740×665) 위 동 외곽선, 그림 크기 대비 %
  그림 속 세대 칸에서 직접 따낸 외곽선(src/data/arrange_outlines.json, scripts/trace_arrange_outlines.py).
  예전에는 OSM 외곽선을 아핀 변환으로 옮겼으나 손으로 그린 배치도와 동마다 어긋났음.

사용: python -I scripts/export_site_data.py   (npm run site-data)
"""
import json
import os


ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "..", "js", "twin-data.js")
IMG_W, IMG_H = 740, 665


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


layout = load("src/data/dongs_layout.json")
traced = load("src/data/arrange_outlines.json")["dongs"]
units, dongs, arrange = {}, {}, {}
for d in layout:
    code = str(d["dong"] + 3100)
    units[code] = [d["topFloor"], [ln["from"] for ln in d["lines"]]]
    dongs[code] = {"name": f"{d['dong']}동", "types": [ln["type"] for ln in d["lines"]]}
    arrange[code] = [[round(x / IMG_W * 100, 2), round(y / IMG_H * 100, 2)] for x, y in traced[str(d["dong"])]]

js = (
    "/* 자동 생성: twin-src/scripts/export_site_data.py — 손으로 고치지 말 것 */\n"
    "/* 동별 호수·주택형(3D 트윈 자료)과 단지 배치도 위 동 외곽선(그림 속 세대 칸에서 따냄, 그림 대비 %) */\n"
    f"window.TWIN_DATA = {json.dumps({'UNITS': units, 'DONGS': dongs, 'ARRANGE': arrange}, ensure_ascii=False, separators=(',', ':'))};\n"
)
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(js)
print(f"{os.path.relpath(OUT, ROOT)}: 동 {len(units)}개, {len(js)} bytes")
