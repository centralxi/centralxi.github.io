"""욕실·주방 설비(변기·세면대·욕조·샤워 유리 / 조리대·개수대·쿡탑·아일랜드 식탁) 위치 — 평면도 이미지 판독

분양 평면도에는 설비가 위에서 본 그림으로만 그려져 있어, 바닥 텍스처에 그대로 두면 바닥에 붙은 그림처럼 보인다.
여기서 설비 자리를 적어 두고(extract_unit_plans.py가 사용):
  - 3D 설비 배치용 사각형·벽 방향을 unit_plans.json에 넣고
  - 바닥 텍스처의 그 자리를 주변 바닥 타일 색으로 덮고
  - 이동 격자에서 막는다

좌표: 바닥 텍스처(public/plans/<type>_ext.jpg)의 화소 (x 오른쪽, y 아래). 대략 자리를 눈으로 읽어 적고,
그 안의 흰 화소(설비 그림) 범위로 다듬는다. wall = 설비 등이 붙은 벽 쪽 (이미지 기준 top/bottom/left/right).
치수는 평면도 그림 크기 그대로라 추정이다.
"""
import numpy as np
from scipy import ndimage as ndi

# (kind, (x0, y0, x1, y1), wall)
FIXTURES = {
    "51": [
        ("toilet", (187, 242, 208, 272), "bottom"),
        ("basin", (215, 247, 238, 270), "bottom"),
        ("bathtub", (240, 214, 270, 272), "right"),
    ],
    "59A": [
        ("bathtub", (95, 119, 152, 149), "top"),
        ("basin", (128, 150, 150, 172), "right"),
        ("toilet", (124, 176, 150, 199), "right"),
        ("toilet", (330, 156, 360, 179), "left"),
        ("basin", (330, 181, 352, 209), "left"),
    ],
    "59B": [
        ("bathtub", (96, 89, 125, 146), "left"),
        ("basin", (127, 91, 148, 110), "top"),
        ("toilet", (150, 89, 178, 118), "top"),
        ("toilet", (317, 116, 338, 140), "bottom"),
        ("basin", (291, 120, 315, 143), "bottom"),
    ],
    "74": [
        ("bathtub", (9, 156, 68, 186), "top"),
        ("basin", (10, 190, 30, 213), "left"),
        ("toilet", (10, 216, 38, 239), "left"),
        ("basin", (440, 142, 459, 161), "right"),
        ("toilet", (435, 165, 459, 188), "right"),
    ],
    "84": [
        ("basin", (77, 156, 98, 174), "bottom"),
        ("toilet", (110, 152, 129, 175), "bottom"),
        ("bathtub", (520, 145, 580, 172), "top"),
        ("basin", (555, 177, 572, 197), "right"),
        ("toilet", (550, 205, 572, 228), "right"),
    ],
}

# 샤워 칸 유리 칸막이: 선분 (x0, y0, x1, y1)
GLASS = {
    "59A": [(378, 155, 378, 180)],
    "59B": [(287, 85, 287, 110)],
    "74": [(405, 135, 430, 135)],
    "84": [(90, 122, 132, 122)],
}

# 설비 그림 옆의 작은 수전·배수구 그림 (텍스처에서만 지운다)
SMALL_MARKS = {
    "59A": [(388, 188, 398, 200)],
    "59B": [(265, 117, 276, 128)],
    "74": [(434, 112, 446, 126)],
    "84": [(85, 102, 97, 112)],
}


# 주방 (평면도 판독, 추정): 조리대 줄(흰 상판·석재 상판을 합친 범위), 개수대, 쿡탑(평면도 기호는 가스레인지 모양 —
# 화면에서는 인덕션으로 표현, 실제 기기 종류 미확인), 아일랜드·반도형 식탁(석재 상판 덩어리).
# 개수대·쿡탑은 조리대 위에 놓이고 wall = 수전·조작부가 있는 벽 쪽. 59A는 아일랜드 없음.
# 조리대는 3D 상자가 그림을 덮으므로 텍스처는 지우지 않는다 (가장자리 틈을 막으려 1화소 넓혀 씀)
KITCHEN = {
    "51": [
        ("counter", (10, 210, 130, 240), "top"),
        ("counter", (10, 240, 37, 312), "left"),
        ("island", (37, 281, 82, 316), "left"),
        ("sink", (40, 222, 71, 233), "top"),
        ("cooktop", (12, 251, 31, 277), "left"),
    ],
    "59A": [
        ("counter", (205, 14, 252, 42), "top"),
        ("counter", (252, 14, 279, 205), "right"),
        ("sink", (218, 27, 249, 40), "top"),
        ("cooktop", (256, 66, 275, 90), "right"),
    ],
    "59B": [
        ("counter", (238, 195, 264, 331), "left"),
        ("counter", (238, 331, 336, 357), "bottom"),
        ("island", (312, 255, 343, 331), "bottom"),
        ("sink", (277, 333, 309, 344), "bottom"),
        ("cooktop", (240, 306, 257, 329), "left"),
    ],
    "74": [
        ("counter", (196, 16, 252, 42), "top"),
        ("counter", (252, 16, 279, 140), "right"),
        ("island", (227, 111, 252, 140), "right"),
        ("sink", (218, 29, 249, 39), "top"),
        ("cooktop", (256, 64, 276, 87), "right"),
    ],
    "84": [
        ("counter", (171, 32, 255, 60), "top"),
        ("counter", (144, 32, 171, 180), "left"),
        ("island", (215, 104, 294, 135), "top"),
        ("sink", (196, 45, 226, 56), "top"),
        ("cooktop", (148, 70, 169, 92), "left"),
    ],
}


# 현관문 (평면도 판독, 추정): 현관(밝은 타일 + 짙은 경계석) 바깥쪽 벽의 문 자리. 평면도에는 열린 문짝이 선으로 그려져 있고
# 벽 사이 밝은 틈이라 창으로 잘못 뽑히던 자리다. 상자와 겹치는 창은 문으로 바꾸고(창 목록에서 뺌), 겹치는 창이 없으면(51) 상자를 문으로 쓴다.
# hinge = 문짝이 매달린 쪽 (평면도의 열린 문짝 선이 붙은 끝, 이미지 기준 left/right/top/bottom)
DOORS = {
    "51": [((212, 84, 221, 126), "bottom")],
    "59A": [((28, 185, 72, 198), "right")],
    "59B": [((185, 66, 248, 88), "right")],
    "74": [((70, 86, 118, 100), "right")],
    "84": [((450, 100, 500, 112), "left")],
}


def refine(img, box, pad=3):
    """대략 사각형 안의 밝은(흰) 화소 덩어리 범위로 다듬는다. 너무 작으면 원래 사각형"""
    x0, y0, x1, y1 = box
    H, W = img.shape[:2]
    X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
    sub = img[Y0:Y1, X0:X1].astype(int)
    bright = sub.min(axis=2) > 200
    bright = ndi.binary_closing(bright, iterations=1)
    lab, n = ndi.label(bright)
    if n == 0:
        return box
    sizes = ndi.sum(bright, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    ys, xs = np.nonzero(lab == k)
    r = (int(xs.min()) + X0, int(ys.min()) + Y0, int(xs.max()) + 1 + X0, int(ys.max()) + 1 + Y0)
    if (r[2] - r[0]) * (r[3] - r[1]) < 0.4 * (x1 - x0) * (y1 - y0):
        return box
    return r


def floor_color(img, box, pad=6):
    """사각형 둘레의 바닥(타일) 색: 너무 밝거나(설비) 어두운(벽) 화소를 뺀 중앙값"""
    x0, y0, x1, y1 = box
    H, W = img.shape[:2]
    X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
    ring = img[Y0:Y1, X0:X1].reshape(-1, 3).astype(int)
    m = ring.mean(1)
    ok = ring[(m > 70) & (ring.min(1) < 195)]
    return np.median(ok, axis=0) if len(ok) else np.array([150, 150, 150])


def paint_out(img, box, pad=1):
    """텍스처에서 설비 그림을 주변 바닥 색(약간의 잡음 포함)으로 덮는다"""
    x0, y0, x1, y1 = box
    c = floor_color(img, box)
    H, W = img.shape[:2]
    X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
    rng = np.random.default_rng(x0 * 1000 + y0)
    noise = rng.normal(0, 3, (Y1 - Y0, X1 - X0, 1))
    img[Y0:Y1, X0:X1] = np.clip(c + noise, 0, 255)
