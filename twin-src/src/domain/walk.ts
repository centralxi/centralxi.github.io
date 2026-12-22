// 단지 산책 (사람 눈높이로 단지 안 걷기): 출발 장소, 걸을 수 있는 자리
import facilities from '../data/facilities.json';
import { COMMUNITY_CENTERS } from './communityCenter';
import { groundAt, NORTH_RAMP, RAMP, RAMP_MID, stepLineX, TERRACE_STEP } from './terrace';
import { COMPLEX_BOUNDARY, DONGS, type XZ } from './model';

export const WALK_EYE = 1.6; // m, 발 딛은 지면(walkGround) 위 눈높이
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
  /** 주소 #walk=이름 (번호보다 오래감: 시설이 늘거나 줄어도 바뀌지 않음) */
  slug: string;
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

// 북쪽 경사로 누적 거리 (시작 = 0 m, 끝 = TERRACE_STEP)
const NORTH_CUM: number[] = (() => {
  const out = [0];
  for (let i = 1; i < NORTH_RAMP.path.length; i++) {
    const [ax, az] = NORTH_RAMP.path[i - 1];
    const [bx, bz] = NORTH_RAMP.path[i];
    out.push(out[i - 1] + Math.hypot(bx - ax, bz - az));
  }
  return out;
})();
export const NORTH_RAMP_LENGTH = NORTH_CUM[NORTH_CUM.length - 1];

/** 북쪽 경사로 위 높이. 경사로 밖이면 null */
export function northRampGround(x: number, z: number): number | null {
  if (x > stepLineX(z) + 0.05) return null;
  const pts = NORTH_RAMP.path;
  let bestD = Infinity;
  let bestS = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < bestD) {
      bestD = d;
      bestS = NORTH_CUM[i] + Math.sqrt(l2) * t;
    }
  }
  if (bestD > NORTH_RAMP.width / 2) return null;
  return (bestS / NORTH_RAMP_LENGTH) * TERRACE_STEP;
}

/** 남쪽 경사로 위 높이. 경사로 밖이면 null. 가운데 칸막이 자리는 NaN (설 수 없음) */
export function rampGround(x: number, z: number): number | null {
  const R = RAMP;
  if (x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1) return null;
  const half = TERRACE_STEP / 2;
  if (z >= R.zL) return half; // 참
  if (Math.abs(x - RAMP_MID) < R.divider / 2) return NaN;
  const t = (z - R.z0) / (R.zL - R.z0);
  return x < RAMP_MID ? t * half : TERRACE_STEP - t * half;
}

/** 걷는 지면 높이: 북·남 경사로 안에서는 경사를 따라 0 → 단차로 이어지고, 밖에서는 두 단 중 하나 */
export function walkGround(x: number, z: number): number {
  const r = rampGround(x, z);
  if (r !== null) return r;
  const nr = northRampGround(x, z);
  if (nr !== null) return nr;
  return groundAt(x, z);
}

const SUB_STEP = 0.25; // m
const MAX_RISE = 0.5; // m, 한 번(SUB_STEP)에 오를 수 있는 높이

/**
 * 한 걸음 이동이 가능한지: 갈 자리에 설 수 있고, 지면이 갑자기 바뀌지 않음(옹벽에서 뛰어내리거나 기어오르지 않음).
 * 빠른 걸음(4×·Shift)·낮은 프레임에서 한 걸음이 길어도 경사에 걸리지 않게 SUB_STEP 간격으로 나눠 본다.
 */
export function canStep(x0: number, z0: number, x1: number, z1: number): boolean {
  if (!canWalk(x1, z1)) return false;
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / SUB_STEP));
  let prev = walkGround(x0, z0);
  for (let i = 1; i <= n; i++) {
    const g = walkGround(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n);
    if (Number.isNaN(g) || Math.abs(g - prev) >= MAX_RISE) return false;
    prev = g;
  }
  return true;
}

/** 서 있을 수 있는 자리: 단지(+주변 보도) 범위 안, 동 외곽선·연못·주민공동시설 밖 */
export function canWalk(x: number, z: number): boolean {
  if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return false;
  for (const d of DONGS) if (inPoly(x, z, d.footprint) || distToRing(x, z, d.footprint) < BODY) return false;
  for (const p of PONDS) if (inPoly(x, z, p)) return false;
  for (const c of COMMUNITY_CENTERS) if (inPoly(x, z, c.ring) || distToRing(x, z, c.ring) < BODY) return false;
  if (Number.isNaN(rampGround(x, z))) return false; // 경사로 가운데 칸막이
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

/** 중앙광장 투시도 자리 (분양 사이트 단지안내 → 중앙광장 그림을 누르면 여기로) */
// 방향은 오른쪽 산책 패널에 가려도 주민공동시설이 보이도록 투시도보다 조금 오른쪽(동쪽)으로
export const PLAZA_VIEW: { at: XZ; heading: number } = { at: [-21, 79], heading: (14 * Math.PI) / 180 };

/** 분양 투시도(images/wj_eyeview_img.jpg) 자리: 단지 북서쪽 모퉁이 밖 큰길에서 남쪽(동들이 왼쪽에 늘어선 방향)을 봄. 화면을 맞춰 보며 고른 값(추정) */
export const PERSPECTIVE_VIEW: { at: XZ; heading: number } = { at: [-192, -150], heading: (158 * Math.PI) / 180 };

/** 출발 장소: 중앙광장·주출입구·놀이터·운동시설·휴게소 (배치도 판독 위치, 참고) */
export const WALK_PLACES: WalkPlace[] = (() => {
  const out: WalkPlace[] = [];
  // 중앙광장: 분양 중앙광장 투시도(images/wj_eyeview_img4.jpg)와 비슷하게 보이는 자리 — 광장 남동쪽 둥근 보행로 끝에서 북쪽을 봄.
  // 화면을 맞춰 보며 고른 값(추정). 투시도는 눈높이보다 높은 곳에서 그린 그림이라 완전히 같지는 않다.
  out.push({ label: '중앙광장', slug: 'plaza', at: PLAZA_VIEW.at, heading: PLAZA_VIEW.heading });
  const gate = areas.find((a) => a.kind === 'paved');
  if (gate) {
    const g = centroid(gate.ring);
    const at: XZ = [g[0] + 20, g[1]];
    out.push({ label: '주출입구', slug: 'gate', at, heading: headingTo(at, g) });
  }
  const perKind = new Map<string, number>();
  for (const s of spots) {
    const c = s.center;
    const n = (perKind.get(s.kind) ?? 0) + 1;
    perKind.set(s.kind, n);
    out.push({ label: `${s.label} · ${nearDong(c)} 옆`, slug: `${s.kind}-${n}`, ...standBefore(c, Math.max(...s.size) / 2 + 5) });
  }
  // 맨 뒤에 붙여 기존 #walk= 번호가 바뀌지 않게
  out.push({ label: '단지 서쪽 길 (분양 투시도 자리)', slug: 'perspective', ...PERSPECTIVE_VIEW });
  return out;
})();
