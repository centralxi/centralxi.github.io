// 위경도 → 로컬 평면 좌표(미터). 단지 규모(수백 m)에서는 등장방형 근사 오차가 cm 수준이다.
// 장면 좌표계: X = 동(東), Y = 위, Z = 남(南)  (Three.js 오른손 좌표계, 북쪽 = -Z)
export interface LatLon {
  lat: number;
  lon: number;
}

const R = 6378137; // WGS84 장반경
const DEG = Math.PI / 180;

export interface Projection {
  origin: LatLon;
  /** [lon, lat] → [x(동), z(남)] */
  toLocal(lon: number, lat: number): [number, number];
  toLatLon(x: number, z: number): LatLon;
}

export function createProjection(origin: LatLon): Projection {
  const kx = R * DEG * Math.cos(origin.lat * DEG);
  const ky = R * DEG;
  return {
    origin,
    toLocal: (lon, lat) => [(lon - origin.lon) * kx, -(lat - origin.lat) * ky],
    toLatLon: (x, z) => ({ lat: origin.lat - z / ky, lon: origin.lon + x / kx }),
  };
}

/** 다각형 면적(㎡), 부호 없음 */
export function polygonArea(pts: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function centroid(pts: [number, number][]): [number, number] {
  const n = pts.length;
  return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
}

/** 닫힘점(첫 점과 같은 마지막 점) 제거 */
export function openRing<T extends [number, number]>(ring: T[]): T[] {
  const a = ring[0];
  const b = ring[ring.length - 1];
  return a[0] === b[0] && a[1] === b[1] ? ring.slice(0, -1) : ring;
}
