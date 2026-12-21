"""평면 격자에서 방 나누기·방 종류 추정·창 방향·외곽선 추출 (extract_unit_plans.py에서 사용).

격자는 행 0 = 평면 아래 가장자리(v=0), 열 0 = 왼쪽(u=−W/2), 한 칸 = cell m.
- 방: 이동 가능 격자를 DOOR_R만큼 깎아 문틀(폭 ≤ 2×DOOR_R)에서 끊어진 덩어리 = 방 핵심 → 다시 키워 모든 칸 배정
- 종류(추정): 발코니 = 좁고(내접 반지름 ≤ BALCONY_R) 바깥으로 난 창이 있음, 거주실 = 나무 바닥 비율 높음,
  거실 = 창 있는 거주실 중 가장 큼, 방 = 창 있는 나머지 거주실(넓은 순), 기타 = 욕실·현관·수납 등
- 창 방향: 창 띠 양쪽을 살펴 평면 밖(또는 발코니) 쪽이 바깥
"""
import numpy as np
from scipy import ndimage as ndi

DOOR_R = 0.6  # m — 폭 1.2 m 이하 개구부(평면도의 문 자리, 문틀 포함)에서 방을 나눔. 0.45·0.75와 비교해 정함
BALCONY_R = 0.85  # m — 이보다 좁은(내접원 반지름) 창 있는 공간은 발코니로 봄
MIN_ROOM = 1.0  # ㎡
WOOD_MIN = 0.5


def to_grid(mask, cell_px, mode):
    """이미지 좌표 마스크(위가 0행) → 격자(아래가 0행). mode: all | mean"""
    H, W = mask.shape
    nu, nv = int(np.ceil(W / cell_px)), int(np.ceil(H / cell_px))
    g = np.zeros((nv, nu), dtype=float)
    for j in range(nv):
        py1 = H - int(round(j * cell_px))
        py0 = max(0, H - int(round((j + 1) * cell_px)))
        for i in range(nu):
            px0, px1 = int(round(i * cell_px)), min(W, int(round((i + 1) * cell_px)))
            blk = mask[py0:py1, px0:px1]
            if blk.size == 0:
                continue
            g[j, i] = blk.all() if mode == "all" else blk.mean()
    return g


def disk(r):
    y, x = np.mgrid[-r : r + 1, -r : r + 1]
    return x * x + y * y <= r * r


def segment_rooms(free, cell):
    r = max(1, int(round(DOOR_R / cell)))
    core = ndi.binary_erosion(free, structure=disk(r))
    lab, n = ndi.label(core)
    sizes = ndi.sum(core, lab, range(1, n + 1))
    keep = [i + 1 for i, s in enumerate(sizes) if s * cell * cell >= MIN_ROOM * 0.3]
    lab = np.where(np.isin(lab, keep), lab, 0)
    # 이동 가능 칸 안에서만 라벨을 키운다 (벽 너머로 번지지 않게)
    for _ in range(200):
        grown = ndi.grey_dilation(lab, size=(3, 3))
        add = (lab == 0) & free & (grown > 0)
        if not add.any():
            break
        lab = np.where(add, grown, lab)
    # 1번부터 다시 번호
    ids = [i for i in np.unique(lab) if i > 0 and (lab == i).sum() * cell * cell >= MIN_ROOM]
    out = np.zeros_like(lab)
    for k, i in enumerate(ids, 1):
        out[lab == i] = k
    return out


def outline(sil):
    """격자 외곽선(가장 큰 고리) — 칸 경계를 이어 직교 다각형, 꼭짓점 (i, j) 격자 좌표, 반시계"""
    nv, nu = sil.shape
    nxt = {}
    inside = lambda i, j: 0 <= i < nu and 0 <= j < nv and sil[j, i]
    for j in range(nv):
        for i in range(nu):
            if not sil[j, i]:
                continue
            # 반시계 방향(안쪽이 왼쪽)으로 경계 변
            if not inside(i, j - 1):
                nxt.setdefault((i, j), []).append((i + 1, j))
            if not inside(i + 1, j):
                nxt.setdefault((i + 1, j), []).append((i + 1, j + 1))
            if not inside(i, j + 1):
                nxt.setdefault((i + 1, j + 1), []).append((i, j + 1))
            if not inside(i - 1, j):
                nxt.setdefault((i, j + 1), []).append((i, j))
    loops = []
    while nxt:
        start = next(iter(nxt))
        loop = [start]
        cur = start
        while True:
            cand = nxt[cur]
            n = cand.pop()
            if not cand:
                del nxt[cur]
            if n == start:
                break
            loop.append(n)
            cur = n
            if cur not in nxt:
                break
        loops.append(loop)

    def area(lp):
        return 0.5 * sum(lp[k][0] * lp[(k + 1) % len(lp)][1] - lp[(k + 1) % len(lp)][0] * lp[k][1] for k in range(len(lp)))

    best = max(loops, key=area)
    # 같은 직선 위 꼭짓점 제거
    simp = []
    for k, p in enumerate(best):
        a, b = best[k - 1], best[(k + 1) % len(best)]
        if (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) != 0:
            simp.append(p)
    return simp


def analyze(free, sil, wood, windows_uv, W, cell):
    """free·sil: bool 격자, wood: 나무 바닥 비율 격자, windows_uv: [[u0,v0,u1,v1]]"""
    rooms = segment_rooms(free, cell)
    nv, nu = free.shape
    to_ij = lambda u, v: (int(np.floor((u + W / 2) / cell)), int(np.floor(v / cell)))

    def look(u, v):
        """(방 번호 or 0, 평면 안인가). 바로 그 칸이 벽이면 주변 1칸까지 찾아본다"""
        i, j = to_ij(u, v)
        best = None
        for dj in (0, -1, 1):
            for di in (0, -1, 1):
                ii, jj = i + di, j + dj
                if 0 <= ii < nu and 0 <= jj < nv and rooms[jj, ii] > 0:
                    best = int(rooms[jj, ii])
                    break
            if best:
                break
        ins = 0 <= i < nu and 0 <= j < nv and bool(sil[j, i])
        return best or 0, ins

    dist = ndi.distance_transform_edt(free) * cell
    nroom = int(rooms.max())
    info = []
    for k in range(1, nroom + 1):
        m = rooms == k
        jj, ii = np.nonzero(m)
        info.append(
            {
                "id": k,
                "area": round(float(m.sum() * cell * cell), 2),
                "center": [round(float((ii.mean() + 0.5) * cell - W / 2), 2), round(float((jj.mean() + 0.5) * cell), 2)],
                "wood": float(wood[m].mean()),
                "radius": float(dist[m].max()),
                "windows": [],
                "outer": False,
            }
        )

    wins = []
    for idx, (u0, v0, u1, v1) in enumerate(windows_uv):
        cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
        horiz = (u1 - u0) >= (v1 - v0)
        half = ((v1 - v0) if horiz else (u1 - u0)) / 2 + 0.25
        sides = []
        for s in (1, -1):
            n = (0.0, float(s)) if horiz else (float(s), 0.0)
            room, ins = look(cu + n[0] * half, cv + n[1] * half)
            sides.append((n, room, ins))
        wins.append({"rect": [u0, v0, u1, v1], "sides": sides})
        for n, room, ins in sides:
            other = [x for x in sides if x[0] != n][0]
            if room and not other[1]:  # 반대편이 평면 밖·발코니 → 이 방의 바깥 창
                info[room - 1]["outer"] = True

    for r in info:
        r["balcony"] = r["outer"] and r["radius"] <= BALCONY_R

    out_w = []
    for w in wins:
        (n1, r1, in1), (n2, r2, in2) = w["sides"]
        room, normal = 0, None
        # 반대편이 평면 밖이거나 방으로 잡히지 않은 좁은 공간(발코니) → 그쪽이 바깥
        if r1 and not r2:
            room, normal = r1, n2
        elif r2 and not r1:
            room, normal = r2, n1
        elif r1 and r2 and r1 != r2:
            b1, b2 = info[r1 - 1]["balcony"], info[r2 - 1]["balcony"]
            if b2 and not b1:
                room, normal = r1, n2
            elif b1 and not b2:
                room, normal = r2, n1
        if room:
            info[room - 1]["windows"].append(len(out_w))
        out_w.append({"rect": w["rect"], "room": room, "normal": list(normal) if normal else None})

    habitable = [r for r in info if not r["balcony"] and r["wood"] >= WOOD_MIN and r["windows"]]
    habitable.sort(key=lambda r: -r["area"])
    for r in info:
        r["kind"] = "발코니" if r["balcony"] else "기타"
        r["name"] = r["kind"]
    for n, r in enumerate(habitable):
        if n == 0:
            r["kind"], r["name"] = "거실", "거실·주방"
        else:
            r["kind"], r["name"] = "방", f"방{n}"
    rooms_out = [
        {k: r[k] for k in ("id", "kind", "name", "area", "center", "windows")} for r in info
    ]
    poly = outline(sil)
    poly_uv = [[round(i * cell - W / 2, 3), round(j * cell, 3)] for i, j in poly]
    grid_rows = ["".join(chr(48 + min(int(v), 74)) for v in row) for row in rooms]  # '0' = 없음, '1'.. = 방 번호
    return rooms_out, out_w, poly_uv, grid_rows
