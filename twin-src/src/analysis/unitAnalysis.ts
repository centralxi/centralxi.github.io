// 호수별 일조·조망 분석. 모든 결과는 추정치다 (가정은 ASSUMPTIONS에 정리, 화면·문서에 같이 표시).
import { TERRACE_STEP, UPPER_RING } from '../domain/terrace';
import { CONTEXT_BUILDINGS, DONGS, ORIGIN, placeUnit, type Dong, type Unit } from '../domain/model';
import { kstToDate, sunState } from '../sun/sun';
import { firstHit, makePrism, type Prism, type V3 } from './raycast';
import { azEl, horizonAngle } from './terrain';

/** 창 기준점: 주 외벽 줄기 중앙, 바닥에서 이 높이 */
export const WINDOW_HEIGHT = 1.2; // m
/** 창 기준점을 외벽에서 바깥으로 띄우는 거리 (자기 벽과의 수치 오차 방지) */
export const WALL_OFFSET = 0.3; // m
/** 높이를 알 수 없는 주변 건물은 렌더링과 같게 3 m 상자로 본다 */
export const UNKNOWN_CONTEXT_HEIGHT = 3;

/** 일조 계산 구간: 08:00~16:00, 5분 간격 (구간 중앙 시각의 태양으로 판정) */
export const SUN_START_MIN = 8 * 60;
export const SUN_END_MIN = 16 * 60;
export const SUN_STEP_MIN = 5;
export const SUN_SLOTS = (SUN_END_MIN - SUN_START_MIN) / SUN_STEP_MIN; // 96

/** 조망 계산 범위 */
export const VIEW_RANGE = 300; // m
export const VIEW_HALF_ANGLE = 60; // 정면 ±60°
export const VIEW_STEP = 2; // °

/**
 * 참고 기준: 동지일 09~15시 연속 2시간 이상 또는 08~16시 총 4시간 이상 일조.
 * 법령 기준이 아니라 일조 침해 소송에서 법원이 수인한도 판단에 주로 쓰는 기준이다.
 */
export const REFERENCE = {
  continuousFrom: 9 * 60,
  continuousTo: 15 * 60,
  continuousMin: 120,
  totalFrom: 8 * 60,
  totalTo: 16 * 60,
  totalMin: 240,
  label: '동지 09~15시 연속 2시간 이상 또는 08~16시 총 4시간 이상 (판례상 수인한도 참고 기준, 법령 기준 아님)',
};

export const ASSUMPTIONS = [
  '창 위치: 세대 평면 영역(추정)의 주 외벽 중앙, 바닥 + 1.2 m 한 점 (실제 창 위치·크기 미확인)',
  '건물: 외곽선(OSM) × 높이의 평지붕 상자. 단지 동은 대장 높이, 주변 건물은 대장 높이(주소·동으로 맞춘 경우) → OSM 높이 → 층수×3 m → 3 m 순',
  '지형: 1.5 km 밖 산·언덕은 Copernicus DEM 능선 각도로 반영(추정), 단지 안과 가까운 곳은 평지 가정. 수목·옥탑·발코니 돌출·난간 미반영',
  '주변 건물: 단지 중심 약 1 km 안 (450 m 밖은 단지에 영향을 줄 수 있는 높이만)',
  '대기·구름 미반영 (태양이 지평선 위면 일조로 계산)',
];

export interface WindowPoint {
  origin: V3;
  normal: [number, number]; // 수평 바깥 법선 [x, z]
}

export function windowPoint(dong: Dong, unit: Unit): WindowPoint | null {
  const p = placeUnit(dong, unit.floor, unit.line);
  const f = p?.cell.facade;
  if (!p || !f) return null;
  const mx = (f.a[0] + f.b[0]) / 2 + f.normal[0] * WALL_OFFSET;
  const mz = (f.a[1] + f.b[1]) / 2 + f.normal[1] * WALL_OFFSET;
  return { origin: [mx, p.yBottom + WINDOW_HEIGHT, mz], normal: f.normal };
}

export function buildObstacles(): Prism[] {
  // 동은 1층 바닥(높은 단이면 단차만큼 위)부터 옥상까지. 아래 부분은 지면(높은 단)이 막으므로 바닥부터 세운 기둥으로 충분
  const out: Prism[] = DONGS.map((d) => makePrism(`dong-${d.id}`, d.footprint, (d.baseY.value ?? 0) + (d.height.value ?? 0)));
  // 높은 단 자체 (옹벽): 낮은 단 동의 저층 창에서 동쪽을 볼 때 가림
  out.push(makePrism('terrace', UPPER_RING, TERRACE_STEP));
  for (const c of CONTEXT_BUILDINGS) out.push(makePrism(`osm-${c.osmId}`, c.footprint, c.height.value ?? UNKNOWN_CONTEXT_HEIGHT));
  return out;
}

/** 하루치 태양 방향 (구간 중앙 시각). 지평선 아래면 null */
export function sunDirections(ymd: string): (V3 | null)[] {
  const out: (V3 | null)[] = [];
  for (let i = 0; i < SUN_SLOTS; i++) {
    const s = sunState(kstToDate(ymd, SUN_START_MIN + (i + 0.5) * SUN_STEP_MIN), ORIGIN);
    out.push(s.isUp ? (s.direction as V3) : null);
  }
  return out;
}

// 단지(19개 동) 외접원 — 슬롯별 장애물 거르기에 쓴다
const COMPLEX_CIRCLE = (() => {
  const pts = DONGS.flatMap((d) => d.footprint);
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return { cx, cz, r: Math.max(...pts.map(([x, z]) => Math.hypot(x - cx, z - cz))) + 1 };
})();

/**
 * 하루치 일조 계산 준비: 태양 방향, 방위·고도, 그리고 슬롯마다 단지에 그림자를 드리울 수 있는 장애물만 거른 목록.
 * 건물 p가 단지 안(높이 0 이상) 한 점을 가리려면 태양 쪽 띠(폭 = 단지 반지름 + p 반지름) 안에 있고,
 * 단지에서 수평 거리 s만큼 떨어졌을 때 s·tan(고도) < p 높이여야 한다.
 */
export interface SunSetup {
  dirs: (V3 | null)[];
  az: Float32Array;
  el: Float32Array;
  obstacles: Prism[][];
}

export function prepareSun(ymd: string, obstacles: Prism[]): SunSetup {
  const dirs = sunDirections(ymd);
  const az = new Float32Array(dirs.length);
  const el = new Float32Array(dirs.length);
  const C = COMPLEX_CIRCLE;
  const lists = dirs.map((d, i) => {
    if (!d) return [];
    ({ az: az[i], el: el[i] } = azEl(d));
    const hl = Math.hypot(d[0], d[2]);
    const ux = d[0] / hl;
    const uz = d[2] / hl;
    const tanEl = d[1] / hl;
    return obstacles.filter((p) => {
      const vx = p.cx - C.cx;
      const vz = p.cz - C.cz;
      const along = vx * ux + vz * uz;
      const perp = Math.abs(vx * uz - vz * ux);
      const reach = C.r + p.r;
      if (perp > reach || along < -reach) return false;
      return Math.max(0, along - reach) * tanEl < p.h;
    });
  });
  return { dirs, az, el, obstacles: lists };
}

/** 슬롯별 일조 여부 (1 = 햇빛이 창 기준점에 닿음) */
export function sunlightSlots(w: WindowPoint, sun: SunSetup): Uint8Array {
  const slots = new Uint8Array(sun.dirs.length);
  sun.dirs.forEach((d, i) => {
    if (!d) return;
    // 태양이 외벽 앞쪽(수평 성분이 법선과 같은 쪽)에 있어야 창에 빛이 든다
    if (d[0] * w.normal[0] + d[2] * w.normal[1] <= 0) return;
    if (sun.el[i] < horizonAngle(sun.az[i], w.origin[1])) return; // 산 능선 아래
    if (firstHit(w.origin, d, sun.obstacles[i]) === Infinity) slots[i] = 1;
  });
  return slots;
}

export interface SunSummary {
  /** 09~15시 중 가장 긴 연속 일조 (분) */
  continuous: number;
  /** 08~16시 총 일조 (분) */
  total: number;
  meets: boolean;
}

export function summarizeSun(slots: ArrayLike<number>): SunSummary {
  let total = 0;
  let run = 0;
  let continuous = 0;
  for (let i = 0; i < SUN_SLOTS; i++) {
    const t = SUN_START_MIN + i * SUN_STEP_MIN;
    const lit = slots[i] === 1;
    if (lit && t >= REFERENCE.totalFrom && t < REFERENCE.totalTo) total += SUN_STEP_MIN;
    if (t >= REFERENCE.continuousFrom && t < REFERENCE.continuousTo) {
      run = lit ? run + SUN_STEP_MIN : 0;
      continuous = Math.max(continuous, run);
    }
  }
  return { continuous, total, meets: continuous >= REFERENCE.continuousMin || total >= REFERENCE.totalMin };
}

export interface ViewSummary {
  /** 정면 ±60° 수평 방향 중 VIEW_RANGE 안에 막힘이 없는 비율 (0~1) */
  openness: number;
  /** 정면 ±60° 수평 방향의 평균 시야 거리 (m, 각 방향 최대 VIEW_RANGE) */
  meanSight: number;
  /** 정면(법선) 방향 첫 장애물까지 거리 (m), 없으면 null (= VIEW_RANGE 초과) */
  frontDistance: number | null;
  /** 창면 천공률: 막히지 않은 하늘의 코사인 가중 비율, 장애물이 없을 때 = 1 */
  sky: number;
}

const DEG = Math.PI / 180;

function dirFrom(normal: [number, number], relAzDeg: number, elevDeg: number): V3 {
  const base = Math.atan2(normal[0], -normal[1]); // 방위각(북=0, 시계)
  const az = base + relAzDeg * DEG;
  const el = elevDeg * DEG;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

// 천공률 적분 격자 (상대방위 −85..85, 고도 5..85, 10° 간격). 가중치 = cos(법선과의 각) × cos(고도)(입체각)
const SKY_GRID: { rel: number; el: number; w: number }[] = [];
for (let rel = -85; rel <= 85; rel += 10)
  for (let el = 5; el <= 85; el += 10) SKY_GRID.push({ rel, el, w: Math.cos(rel * DEG) * Math.cos(el * DEG) * Math.cos(el * DEG) });
const SKY_TOTAL = SKY_GRID.reduce((s, g) => s + g.w, 0);

export function viewSummary(w: WindowPoint, obstacles: Prism[]): ViewSummary {
  let open = 0;
  let n = 0;
  let sight = 0;
  for (let rel = -VIEW_HALF_ANGLE; rel <= VIEW_HALF_ANGLE; rel += VIEW_STEP) {
    n++;
    const t = firstHit(w.origin, dirFrom(w.normal, rel, 0), obstacles, VIEW_RANGE);
    if (t === Infinity) open++;
    sight += Math.min(t, VIEW_RANGE);
  }
  const front = firstHit(w.origin, dirFrom(w.normal, 0, 0), obstacles, VIEW_RANGE);
  let sky = 0;
  for (const g of SKY_GRID) {
    const d = dirFrom(w.normal, g.rel, g.el);
    if (g.el < horizonAngle(azEl(d).az, w.origin[1])) continue; // 산 능선 아래
    if (firstHit(w.origin, d, obstacles) === Infinity) sky += g.w;
  }
  return { openness: open / n, meanSight: sight / n, frontDistance: front === Infinity ? null : front, sky: sky / SKY_TOTAL };
}

// ── 단지 전체 일괄 계산 (Worker·테스트 공용) ─────────────────────────────
export interface SunBatch {
  ymd: string;
  /** ALL_UNITS 순서 × SUN_SLOTS 비트 (0/1) */
  slots: Uint8Array;
  continuous: Uint16Array;
  total: Uint16Array;
  /** 창 기준점을 만들지 못한 세대 = 0 */
  valid: Uint8Array;
}

export interface ViewBatch {
  openness: Float32Array;
  meanSight: Float32Array;
  frontDistance: Float32Array; // NaN = 범위 밖
  sky: Float32Array;
  valid: Uint8Array;
}

export function computeSunBatch(units: Unit[], ymd: string, obstacles = buildObstacles(), sunSetup = prepareSun(ymd, obstacles)): SunBatch {
  const byId = new Map(DONGS.map((d) => [d.id, d]));
  const out: SunBatch = {
    ymd,
    slots: new Uint8Array(units.length * SUN_SLOTS),
    continuous: new Uint16Array(units.length),
    total: new Uint16Array(units.length),
    valid: new Uint8Array(units.length),
  };
  units.forEach((u, i) => {
    const w = windowPoint(byId.get(u.dong)!, u);
    if (!w) return;
    const s = sunlightSlots(w, sunSetup);
    out.slots.set(s, i * SUN_SLOTS);
    const sum = summarizeSun(s);
    out.continuous[i] = sum.continuous;
    out.total[i] = sum.total;
    out.valid[i] = 1;
  });
  return out;
}

export function computeViewBatch(units: Unit[], obstacles = buildObstacles()): ViewBatch {
  const byId = new Map(DONGS.map((d) => [d.id, d]));
  const out: ViewBatch = {
    openness: new Float32Array(units.length),
    meanSight: new Float32Array(units.length),
    frontDistance: new Float32Array(units.length).fill(NaN),
    sky: new Float32Array(units.length),
    valid: new Uint8Array(units.length),
  };
  units.forEach((u, i) => {
    const w = windowPoint(byId.get(u.dong)!, u);
    if (!w) return;
    const v = viewSummary(w, obstacles);
    out.openness[i] = v.openness;
    out.meanSight[i] = v.meanSight;
    out.frontDistance[i] = v.frontDistance ?? NaN;
    out.sky[i] = v.sky;
    out.valid[i] = 1;
  });
  return out;
}
