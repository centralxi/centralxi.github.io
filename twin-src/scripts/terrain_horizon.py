"""지형 지평선(산 능선) 고도각 계산 → src/data/terrain_horizon.json

입력: Copernicus DEM GLO-30 (DSM) 타일 N37 E127 — data/cache/ (git 제외, 49 MB)
  https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N37_00_E127_00_DEM/Copernicus_DSM_COG_10_N37_00_E127_00_DEM.tif
출력: 단지 중심에서 본 방위각 0.5° 간격의 지형 고도각(°), 관측 높이(지반 위 0·15·30·45 m)별

- DSM(수목·건물 포함 표면)이고 촬영 2011~2015년이라 위례 신도시 건물은 거의 없다. 그래서 가까운 곳(1.5 km 안)은
  쓰지 않고(건물은 OSM·건축물대장으로 따로 모델링), 1.5~30 km의 산·언덕만 지평선으로 본다.
- 지구 곡률·대기 굴절: 하강량 = r² / (2 R_eff), R_eff = R / (1 − 0.13)
- 단지 지반고(추정): 단지 경계 안 DSM 값의 10번째 백분위수 (촬영 당시 공사 전 지면·수목이 섞여 있음)
- TIFF 압축(deflate + 부동소수 예측자 3)은 직접 푼다 — tifffile만 필요 (imagecodecs 불필요)

사용: python -I scripts/terrain_horizon.py
"""
import json
import math
import sys
import zlib
from pathlib import Path

import numpy as np
import tifffile

ROOT = Path(__file__).resolve().parent.parent
DEM = ROOT / 'data/cache/Copernicus_DSM_COG_10_N37_00_E127_00_DEM.tif'
OSM = ROOT / 'src/data/osm.json'
OUT = ROOT / 'src/data/terrain_horizon.json'

AZ_STEP = 0.5
HEIGHTS = [0, 15, 30, 45]
MIN_DIST = 1500.0
MAX_DIST = 30000.0
R_EARTH = 6371000.0
R_EFF = R_EARTH / (1 - 0.13)


def read_dem(path):
    with tifffile.TiffFile(path) as t:
        p = t.pages[0]
        H, W = p.shape
        tw, th = p.tilewidth, p.tilelength
        tie = p.tags['ModelTiepointTag'].value
        scale = p.tags['ModelPixelScaleTag'].value
        assert p.predictor == 3 and p.compression == 8, (p.predictor, p.compression)
        out = np.zeros((H, W), np.float32)
        fh = t.filehandle
        nx = (W + tw - 1) // tw
        for k, (off, n) in enumerate(zip(p.dataoffsets, p.databytecounts)):
            fh.seek(off)
            raw = np.frombuffer(zlib.decompress(fh.read(n)), np.uint8).reshape(th, tw * 4)
            raw = np.cumsum(raw, axis=1, dtype=np.uint8)  # 바이트 차분 복원 (mod 256)
            v = raw.reshape(th, 4, tw).transpose(0, 2, 1).copy().view('>f4').reshape(th, tw)  # 바이트 평면 → 빅엔디언 float
            ty, tx = divmod(k, nx)
            y0, x0 = ty * th, tx * tw
            out[y0:y0 + th, x0:x0 + tw] = v[:min(th, H - y0), :min(tw, W - x0)]
    # 화소 중심 기준: GDAL 관례상 tiepoint는 화소 모서리(PixelIsArea)
    lon0, lat0 = tie[3], tie[4]
    return out, lon0, lat0, scale[0], scale[1]


def main():
    dem, lon0, lat0, sx, sy = read_dem(DEM)
    H, W = dem.shape
    osm = json.loads(OSM.read_text(encoding='utf8'))
    olat, olon = osm['origin']['lat'], osm['origin']['lon']
    kx = 6378137 * math.pi / 180 * math.cos(math.radians(olat))
    ky = 6378137 * math.pi / 180

    def sample(lon, lat):
        """쌍선형 보간. 타일 밖이면 nan"""
        c = (lon - lon0) / sx - 0.5
        r = (lat0 - lat) / sy - 0.5
        c0 = np.floor(c).astype(int)
        r0 = np.floor(r).astype(int)
        ok = (c0 >= 0) & (r0 >= 0) & (c0 < W - 1) & (r0 < H - 1)
        c0c = np.clip(c0, 0, W - 2)
        r0c = np.clip(r0, 0, H - 2)
        fc = c - c0
        fr = r - r0
        v = (dem[r0c, c0c] * (1 - fc) * (1 - fr) + dem[r0c, c0c + 1] * fc * (1 - fr)
             + dem[r0c + 1, c0c] * (1 - fc) * fr + dem[r0c + 1, c0c + 1] * fc * fr)
        return np.where(ok, v, np.nan)

    # 단지 지반고 추정: 경계 다각형 안 화소
    ring = np.array(osm['complex']['ring'])
    lons = np.arange(ring[:, 0].min(), ring[:, 0].max(), sx / 2)
    lats = np.arange(ring[:, 1].min(), ring[:, 1].max(), sy / 2)
    LO, LA = np.meshgrid(lons, lats)
    inside = np.zeros(LO.shape, bool)
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        cond = ((yi > LA) != (yj > LA)) & (LO < (xj - xi) * (LA - yi) / (yj - yi + 1e-15) + xi)
        inside ^= cond
        j = i
    vals = sample(LO[inside], LA[inside])
    ground = float(np.nanpercentile(vals, 10))
    print(f'단지 안 DSM: 10%={ground:.1f} m, 중앙값={np.nanmedian(vals):.1f} m, 최소={np.nanmin(vals):.1f} m, 최대={np.nanmax(vals):.1f} m')

    # 거리 표본: 1.5~3 km는 15 m 간격, 그 뒤 0.5 % 비율로 늘림
    ds = []
    d = MIN_DIST
    while d <= MAX_DIST:
        ds.append(d)
        d += max(15.0, d * 0.005)
    ds = np.array(ds)
    drop = ds ** 2 / (2 * R_EFF)

    azs = np.arange(0, 360, AZ_STEP)
    horizon = {h: [] for h in HEIGHTS}
    where = []  # h=0일 때 가장 높은 지점 (방위별)
    for az in azs:
        a = math.radians(az)
        x = ds * math.sin(a)  # 동
        n = ds * math.cos(a)  # 북
        z = sample(olon + x / kx, olat + n / ky)
        for h in HEIGHTS:
            ang = np.degrees(np.arctan2(z - drop - (ground + h), ds))
            m = np.nanmax(ang) if np.isfinite(ang).any() else -90.0
            horizon[h].append(round(float(m), 2))
        ang0 = np.degrees(np.arctan2(z - drop - ground, ds))
        k = int(np.nanargmax(ang0)) if np.isfinite(ang0).any() else 0
        where.append((float(ds[k]), float(z[k]) if np.isfinite(z[k]) else None))

    # 문서용: 방위 구간별 최고 능선
    peaks = []
    for lo in range(0, 360, 30):
        idx = [i for i, az in enumerate(azs) if lo <= az < lo + 30]
        i = max(idx, key=lambda i: horizon[0][i])
        peaks.append({'azimuth': float(azs[i]), 'angle': horizon[0][i], 'distance': round(where[i][0]), 'elevation': round(where[i][1] or 0)})
        print(f"  {lo:3d}~{lo + 30:3d}°: 최고 {horizon[0][i]:5.2f}° (방위 {azs[i]:.1f}°, {where[i][0] / 1000:.1f} km, 표고 {where[i][1] or 0:.0f} m)")

    out = {
        'generatedBy': 'scripts/terrain_horizon.py',
        'source': 'Copernicus DEM GLO-30 (DSM), 타일 Copernicus_DSM_COG_10_N37_00_E127_00_DEM',
        'sourceUrl': 'https://registry.opendata.aws/copernicus-dem/',
        'attribution': 'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
        'license': 'Copernicus DEM 라이선스 (무료, 파생물 배포 허용, 위 저작자 표시)',
        'origin': osm['origin'],
        'ground': {
            'value': round(ground, 1),
            'status': 'estimated',
            'source': '단지 경계 안 DSM 10번째 백분위수 (촬영 2011~2015, 공사 전 지면·수목 섞임)',
        },
        'azStep': AZ_STEP,
        'minDist': MIN_DIST,
        'maxDist': MAX_DIST,
        'refraction': 0.13,
        'heights': HEIGHTS,
        'horizon': [horizon[h] for h in HEIGHTS],
        'peaks': peaks,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
    print(f'→ {OUT}')


if __name__ == '__main__':
    sys.exit(main())
