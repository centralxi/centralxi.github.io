// 단지 지면 두 단 (추정, 높이 차 근거는 terraceStep.ts): 낮은 단 = 0 m (서쪽 6개 동·중앙광장·중학교 부지·단지 밖),
// 높은 단 = TERRACE_STEP (단지 경계 안, 단차선 동쪽).
// 단차선: 분양 배치도(images/wj_arrange_img.jpg) 판독 — 북쪽은 104동·어린이놀이터 서쪽 옹벽(배치도의 짙은 경계선),
// 가운데는 중앙광장 동쪽 주민공동시설 외벽, 남쪽은 중학교 부지 동쪽 보행로를 따른 주민공동시설 띠(보행로는 낮은 단 = 길 높이).
// 단 사이 연결: 북쪽은 105동·104동 사이 굽은 경사로(NORTH_RAMP), 남쪽(10m 보행자도로 끝)은 꺾인 경사로(RAMP).
// 사이 구간은 곧게 이음(추정).
import { CENTER_STEP_LINES } from './communityCenter';
import { COMPLEX_BOUNDARY, type XZ } from './model';
import { TERRACE_STEP } from './terraceStep';

export { TERRACE_STEP };

/** 배치도 화소 → 장면 좌표로 옮긴 북쪽 옹벽 선 (104동·어린이놀이터 서쪽, 북→남) */
const NORTH_SLOPE: XZ[] = [
  [8.0, -140],
  [8.0, -115],
  [3.5, -104],
  [3.0, -76],
  [1.5, -58],
];

/**
 * 북쪽 경사로 (배치도 판독, 위치·폭 추정): 105동 동쪽 벚나무 보행로(낮은 단)에서 북동쪽으로 완만하게 올라
 * 104동 북서쪽을 돌아 동쪽 높은 단(x = 8.0)으로 이어지는 굽은 경사로.
 * 총 길이 약 62 m에 5 m → 약 1:12.4 (휠체어 경사로 기준 1:12보다 완만).
 */
export const NORTH_RAMP: { path: XZ[]; width: number } = {
  path: [
    [-24.5, -67.5],
    [-14.5, -79.5],
    [-7.5, -93.0],
    [-4.5, -106.0],
    [1.5, -117.5],
    [8.0, -117.5],
  ],
  width: 4.0,
};

/**
 * 남쪽 경사로 (배치도 판독, 위치·폭 추정): 남북으로 나란한 두 경사로가 남쪽 끝 참(landing)에서 꺾임.
 * 서쪽 경사로: 북쪽 끝(z0)에서 낮은 단 보행로와 만나 남쪽으로 오름 → 참(높이 절반) → 동쪽 경사로로 북쪽으로 오름 → 북쪽 끝에서 동쪽 높은 단으로 나감.
 * 한 경사로 33 m에 2.5 m → 약 1:13 (휠체어 경사로 기준 1:12보다 완만).
 */
export const RAMP = { x0: -11, x1: -4.5, z0: 71, zL: 104, z1: 107, divider: 0.5 };
export const RAMP_MID = (RAMP.x0 + RAMP.x1) / 2;

/** 단차선 (북→남, z가 커지는 순) */
export const STEP_LINE: XZ[] = (() => {
  // 경사로 자리는 낮은 단으로 (단차선이 경사로 동쪽 가장자리를 따라 남쪽 끝까지 들어갔다 나옴)
  const pts = [...NORTH_SLOPE, ...CENTER_STEP_LINES[0], [RAMP.x1, RAMP.z0] as XZ, [RAMP.x1, RAMP.z1] as XZ, ...CENTER_STEP_LINES[1]];
  const last = pts[pts.length - 1];
  pts.push([last[0], 260]);
  for (let i = 1; i < pts.length; i++) if (!(pts[i][1] > pts[i - 1][1])) throw new Error('단차선은 z가 커지는 순이어야 함');
  return pts;
})();

/** z에서 단차선의 x */
export function stepLineX(z: number): number {
  const L = STEP_LINE;
  if (z <= L[0][1]) return L[0][0];
  for (let i = 1; i < L.length; i++)
    if (z <= L[i][1]) {
      const [x0, z0] = L[i - 1];
      const [x1, z1] = L[i];
      return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
    }
  return L[L.length - 1][0];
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

export function onUpper(x: number, z: number): boolean {
  return x > stepLineX(z) && inPoly(x, z, COMPLEX_BOUNDARY);
}

/** 지면 높이 (m) */
export function groundAt(x: number, z: number): number {
  return onUpper(x, z) ? TERRACE_STEP : 0;
}

/** 높은 단 외곽선: 단지 경계를 1 m 간격으로 따라가며 단차선 동쪽만 남기고, 벗어난 구간은 단차선으로 잇는다 */
export const UPPER_RING: XZ[] = (() => {
  const dense: { p: XZ; up: boolean }[] = [];
  const B = COMPLEX_BOUNDARY;
  for (let i = 0; i < B.length; i++) {
    const a = B[i];
    const b = B[(i + 1) % B.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k < n; k++) {
      const p: XZ = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      dense.push({ p, up: p[0] > stepLineX(p[1]) });
    }
  }
  // 높은 단으로 들어가는 곳에서 시작하도록 돌림
  const start = dense.findIndex((d, i) => d.up && !dense[(i - 1 + dense.length) % dense.length].up);
  if (start < 0) throw new Error('단차선이 단지 경계를 가로지르지 않음');
  const seq = [...dense.slice(start), ...dense.slice(0, start)];
  const out: XZ[] = [];
  let i = 0;
  while (i < seq.length && seq[i].up) out.push(seq[i++].p);
  const exitZ = out[out.length - 1][1];
  const entryZ = out[0][1];
  // 남은 구간에 다시 높은 단이 있으면(경계가 단차선을 네 번 이상 가로지름) 이 단순한 방식은 맞지 않음
  if (seq.slice(i).some((d) => d.up)) throw new Error('단차선이 단지 경계를 두 번보다 많이 가로지름');
  // 나간 곳(exitZ)에서 들어온 곳(entryZ)까지 단차선을 따라 돌아옴
  const lo = Math.min(exitZ, entryZ);
  const hi = Math.max(exitZ, entryZ);
  const mid = STEP_LINE.filter(([, z]) => z > lo && z < hi);
  const back = exitZ < entryZ ? mid : [...mid].reverse();
  out.push([stepLineX(exitZ), exitZ], ...back, [stepLineX(entryZ), entryZ]);
  return dropCollinear(out);
})();

/** 한 직선 위에 놓인 가운데 점을 지운다 (경계를 1 m 간격으로 따라가며 생긴 점들; 일조·조망 광선 검사가 변 수만큼 느려지므로) */
function dropCollinear(ring: XZ[], tol = 0.02): XZ[] {
  let pts = ring;
  for (let changed = true; changed; ) {
    changed = false;
    const keep: XZ[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = keep.length ? keep[keep.length - 1] : pts[(i - 1 + pts.length) % pts.length];
      const p = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dist = len ? Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / len : 0;
      if (dist < tol) changed = true;
      else keep.push(p);
    }
    pts = keep;
  }
  return pts;
}
