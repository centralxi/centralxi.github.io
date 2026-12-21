// 광선–건물 교차. 건물은 "외곽선 × 높이"의 수직 각기둥(지면 0 ~ 높이 h)으로 본다.
// 렌더링(Three.js)과 무관한 순수 계산이라 Web Worker와 테스트에서 그대로 쓴다.
import type { XZ } from '../domain/model';

export type V3 = [number, number, number]; // [x(동), y(위), z(남)]

export interface Prism {
  id: string;
  poly: XZ[];
  h: number;
  cx: number;
  cz: number;
  r: number; // 외접원 반지름 (빠른 제외용)
}

export function makePrism(id: string, poly: XZ[], h: number): Prism {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  let r = 0;
  for (const [x, z] of poly) r = Math.max(r, Math.hypot(x - cx, z - cz));
  return { id, poly, h, cx, cz, r: r + 1e-6 };
}

const EPS = 1e-6;

function insidePoly(x: number, z: number, poly: XZ[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/**
 * 원점 o에서 방향 d(정규화, d.y ≥ 0)로 나가는 광선이 처음 닿는 벽까지의 거리. 없으면 Infinity.
 * d.y ≥ 0 이면 바깥에서 출발한 광선은 지붕면으로 들어갈 수 없으므로 옆벽만 검사하면 된다.
 * 원점이 어떤 건물 외곽선 안(그 높이 아래)에 있으면 — 평면도 창 위치가 OSM 외곽선 안쪽에 놓이는 경우 —
 * 그 건물에서 처음 나가는 벽은 무시하고, 다시 들어가는 벽(ㄱ자 동의 다른 날개 등)부터 막힘으로 본다.
 */
export function firstHit(o: V3, d: V3, prisms: Prism[], maxDist = Infinity): number {
  const dx = d[0];
  const dz = d[2];
  const h2 = dx * dx + dz * dz;
  if (h2 < 1e-12) return Infinity; // 수직 위
  let best = maxDist;
  let hit = false;
  for (const p of prisms) {
    // 외접원으로 먼저 거른다
    const ox = p.cx - o[0];
    const oz = p.cz - o[2];
    const tc = (ox * dx + oz * dz) / h2; // 원 중심에 가장 가까운 광선 매개변수
    const px = o[0] + tc * dx - p.cx;
    const pz = o[2] + tc * dz - p.cz;
    const dist2 = px * px + pz * pz;
    if (dist2 > p.r * p.r) continue;
    const tEnter = Math.max(0, tc - Math.sqrt((p.r * p.r - dist2) / h2));
    if (tEnter >= best) continue;
    if (o[1] + tEnter * d[1] > p.h) continue; // 원에 들어설 때 이미 지붕보다 높음 (광선은 위로만 감)
    const poly = p.poly;
    const fromInside = o[1] < p.h && insidePoly(o[0], o[2], poly);
    let ts: number[] | null = fromInside ? [] : null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) continue;
      const ax = a[0] - o[0];
      const az = a[1] - o[2];
      const t = (ax * ez - az * ex) / den;
      if (t <= EPS || t >= best) continue;
      const s = (ax * dz - az * dx) / den;
      if (s < 0 || s > 1) continue;
      const y = o[1] + t * d[1];
      if (y < 0 || y > p.h) continue;
      if (ts) {
        ts.push(t);
        continue;
      }
      best = t;
      hit = true;
    }
    if (ts && ts.length >= 2) {
      // 정렬했을 때 0번 = 나감, 1번 = 다시 들어감
      ts.sort((a, b) => a - b);
      if (ts[1] < best) {
        best = ts[1];
        hit = true;
      }
    }
    ts = null;
  }
  return hit ? best : Infinity;
}
