"""단지 배치도(분양 사이트 images/wj_arrange_img.jpg)의 단지 안 시설 → src/data/facilities.json

배치도 글자(어린이놀이터·주민운동시설·휴게소·중앙광장)와 그 둘레 그림(놀이터 바닥 무늬, 연못, 산책로)을 눈으로 읽어
화소 좌표로 적고, 동 표기 위치로 맞춘 아핀 변환(src/data/line_anchors.json, 오차 약 4 m)으로 장면 좌표(m)로 옮긴다.
위치·크기는 분양 배치도 판독이라 참고·추정(준공 후 실제 배치와 다를 수 있음). 시설 형태는 표현용.

사용: python -I scripts/siteplan_facilities.py
"""
import json, math, os, sys

ROOT = os.path.join(os.path.dirname(__file__), "..")
A = json.load(open(os.path.join(ROOT, "src/data/line_anchors.json"), encoding="utf-8"))["affine"]["matrix"]


def to_local(x, y):
    return [round(x * A[0][0] + y * A[1][0] + A[2][0], 2), round(x * A[0][1] + y * A[1][1] + A[2][1], 2)]


PX_M = math.hypot(A[0][0], A[0][1])  # 화소당 m (가로)
ROT = math.atan2(A[0][1], A[0][0])  # 배치도 가로축의 장면 회전(라디안, 거의 0)

# (종류, 배치도 글자, 중심 화소, 크기 화소 [가로, 세로])
SPOTS = [
    ("playground", "어린이놀이터", (200, 262), (38, 18)),
    ("playground", "어린이놀이터", (435, 118), (48, 22)),
    ("playground", "어린이놀이터", (430, 495), (44, 28)),
    ("fitness", "주민운동시설", (235, 121), (26, 14)),
    ("fitness", "주민운동시설", (247, 346), (19, 26)),
    ("fitness", "주민운동시설", (517, 118), (26, 14)),
    ("fitness", "주민운동시설", (445, 305), (26, 14)),
    ("rest", "휴게소", (155, 148), (14, 14)),
    ("rest", "휴게소", (517, 300), (14, 14)),
    ("rest", "휴게소", (512, 495), (14, 14)),
]
# 면: 연못, 중앙광장 잔디, 주출입구 광장
POND = [(218, 248), (232, 236), (250, 232), (258, 225), (266, 230), (262, 240), (278, 248), (272, 258), (260, 262), (246, 256), (232, 258)]


def ellipse(cx, cy, rx, ry, n=28):
    return [(cx + rx * math.cos(2 * math.pi * k / n), cy + ry * math.sin(2 * math.pi * k / n)) for k in range(n)]


AREAS = [
    ("pond", "연못", POND),
    ("lawn", "중앙광장", ellipse(322, 258, 44, 22)),
    ("paved", "주출입구", [(478, 197), (600, 197), (600, 216), (478, 216)]),
]
# 선: 산책로(단지 가운데를 휘어 지나는 보행로), 공공보행통로
PATHS = [
    ("promenade", "보행로", 12, [(205, 140), (240, 133), (280, 128), (320, 132), (350, 142), (372, 160), (383, 185), (388, 215), (388, 260), (384, 300), (378, 340), (366, 370), (360, 420), (358, 470), (358, 520), (360, 560)]),
    ("promenade", "공공보행통로", 14, [(385, 390), (600, 390)]),
    ("promenade", "중앙광장 둘레길", 5, ellipse(322, 258, 46, 24) + [ellipse(322, 258, 46, 24)[0]]),
]

out = {
    "source": "분양 사이트 단지 배치도 images/wj_arrange_img.jpg (판독, 참고·추정)",
    "transform": "src/data/line_anchors.json affine (동 표기 9곳 기준, 오차 약 4 m)",
    "spots": [
        {"kind": k, "label": lab, "center": to_local(*c), "size": [round(s[0] * PX_M, 1), round(s[1] * PX_M, 1)], "rot": round(ROT, 4)}
        for k, lab, c, s in SPOTS
    ],
    "areas": [{"kind": k, "label": lab, "ring": [to_local(x, y) for x, y in ring]} for k, lab, ring in AREAS],
    "paths": [{"kind": k, "label": lab, "width": round(w * PX_M, 1), "path": [to_local(x, y) for x, y in pts]} for k, lab, w, pts in PATHS],
}
json.dump(out, open(os.path.join(ROOT, "src/data/facilities.json"), "w", encoding="utf-8"), ensure_ascii=False)
sys.stdout.reconfigure(encoding="utf-8")
print(f"시설 {len(out['spots'])}, 면 {len(out['areas'])}, 길 {len(out['paths'])}, 화소당 {PX_M:.2f} m, 회전 {math.degrees(ROT):.1f}°")
