// 단지 산책 (사람 눈높이로 단지 안 걷기): 출발 장소, 걸을 수 있는 자리
import facilities from '../data/facilities.json';
import { COMPLEX_BOUNDARY, DONGS, type XZ } from './model';

export const WALK_EYE = 1.6; // m, 바닥(단지 지면 0 m 가정) 위 눈높이
export const WALK_MARGIN = 60; // m, 단지 경계 바깥으로 더 걸을 수 있는 폭 (주변 보도)

/** 화면 밖 UI(산책 지도)와 주고받는 현재 위치 */
export interface WalkPose {
  x: number;
  z: number;
  /** 장면 기준 방향각: 0 = 북(−z), 시계방향(동 = +x)이 양 */
  heading: number;
  teleport: { at: XZ; heading?: number } | null;
  stick?: [number, number];
}

export interface WalkPlace {
  label: string;
  at: XZ;
  /** 처음 바라보는 방향 (heading과 같은 기준) */
  heading: number;
}

function inPoly(x: number, z: number, ring: XZ[]) {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) r = !r;
  }
  return r;
}

function distToRing(x: number, z: number, ring: XZ[]) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

const BX = COMPLEX_BOUNDARY.map((p) => p[0]);
const BZ = COMPLEX_BOUNDARY.map((p) => p[1]);
const BOX = [Math.min(...BX) - WALK_MARGIN, Math.max(...BX) + WALK_MARGIN, Math.min(...BZ) - WALK_MARGIN, Math.max(...BZ) + WALK_MARGIN];
const PONDS = (facilities.areas as unknown as { kind: string; ring: XZ[] }[]).filter((a) => a.kind === 'pond').map((a) => a.ring);
const BODY = 0.4; // m, 몸 반지름 (벽에서 띄우는 거리)

/** 서 있을 수 있는 자리: 단지(+주변 보도) 범위 안, 동 외곽선·연못 밖 */
export function canWalk(x: number, z: number): boolean {
  if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return false;
  for (const d of DONGS) if (inPoly(x, z, d.footprint) || distToRing(x, z, d.footprint) < BODY) return false;
  for (const p of PONDS) if (inPoly(x, z, p)) return false;
  return true;
}

const centroid = (r: XZ[]): XZ => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const headingTo = (from: XZ, to: XZ) => Math.atan2(to[0] - from[0], -(to[1] - from[1]));

/** 가장 가까운 동 이름 (같은 이름 시설 구별용) */
function nearDong(p: XZ) {
  let best = DONGS[0];
  let bd = Infinity;
  for (const d of DONGS) {
    const dd = distToRing(p[0], p[1], d.footprint);
    if (dd < bd) {
      bd = dd;
      best = d;
    }
  }
  return best.registerName.value ?? best.name;
}

/** 시설을 바라보며 그 앞(단지 가운데 쪽)에 선 자리, 막혀 있으면 둘레를 돌며 찾음 */
function standBefore(target: XZ, dist: number): { at: XZ; heading: number } {
  const c = centroid(COMPLEX_BOUNDARY);
  const base = Math.atan2(c[1] - target[1], c[0] - target[0]);
  for (let k = 0; k < 16; k++) {
    const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
    const at: XZ = [target[0] + Math.cos(a) * dist, target[1] + Math.sin(a) * dist];
    if (canWalk(at[0], at[1])) return { at, heading: headingTo(at, target) };
  }
  return { at: target, heading: 0 };
}

const spots = facilities.spots as unknown as { kind: string; label: string; center: XZ; size: [number, number] }[];
const areas = facilities.areas as unknown as { kind: string; label: string; ring: XZ[] }[];

/** 출발 장소: 중앙광장·주출입구·놀이터·운동시설·휴게소 (배치도 판독 위치, 참고) */
export const WALK_PLACES: WalkPlace[] = (() => {
  const out: WalkPlace[] = [];
  const plaza = areas.find((a) => a.kind === 'lawn');
  if (plaza) out.push({ label: '중앙광장', ...standBefore(centroid(plaza.ring), 30) });
  const gate = areas.find((a) => a.kind === 'paved');
  if (gate) {
    const g = centroid(gate.ring);
    const at: XZ = [g[0] + 20, g[1]];
    out.push({ label: '주출입구', at, heading: headingTo(at, g) });
  }
  for (const s of spots) {
    const c = s.center;
    out.push({ label: `${s.label} · ${nearDong(c)} 옆`, ...standBefore(c, Math.max(...s.size) / 2 + 5) });
  }
  return out;
})();
