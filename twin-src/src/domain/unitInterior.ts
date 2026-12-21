// 세대 내부 모델: 주택형 평면도(확장형)에서 뽑은 벽·창·이동 가능 격자와, 그 평면을 단지 3D에 놓는 변환.
// 렌더링과 무관한 순수 계산. 모든 치수는 평면도 축척 추정에 근거한다(SOURCES, ASSUMPTIONS 참고).
import plans from '../data/unit_plans.json';
import type { UnitType } from '../data/dongs';
import { placeUnit, type Dong, type Unit, type XZ } from './model';

/** 평면 좌표 사각형 [u0, v0, u1, v1] (m). u = 오른쪽, v = 건물 안쪽(평면도 위쪽), 원점 = 평면 아래 가장자리 중앙 */
export type Rect = [number, number, number, number];

export interface UnitPlan {
  type: UnitType;
  image: string; // public/ 기준 경로
  width: number;
  depth: number;
  wallThickness: number;
  walls: Rect[];
  windows: Rect[];
  grid: { cell: number; rows: string[] };
  /** 방 나누기 결과 (추정): 거실 = 창 있는 가장 큰 나무 바닥 공간, 방 = 나머지 창 있는 나무 바닥 공간 */
  rooms: PlanRoom[];
  /** windows와 같은 순서: 그 창이 속한 방(0 = 없음)과 바깥 방향 단위벡터 [u, v] */
  windowInfo: { room: number; normal: [number, number] | null }[];
  /** 평면 외곽선 (u, v) */
  outline: [number, number][];
  /** 방 번호 격자 ('0' = 없음, '1'.. = 방 id) */
  roomGrid: string[];
  /** 욕실·주방 설비 (평면도 그림 판독, 크기는 그림 그대로라 추정). wall = 설비 등(수전·조작부)이 붙은 벽 쪽 */
  fixtures: PlanFixture[];
  /** 샤워 칸 유리 칸막이 선분 [u0, v0, u1, v1] */
  glass: Rect[];
  /** 현관문 자리(벽 두께 × 문 폭, 평면도 판독·추정). hinge = 문짝이 매달린 쪽 */
  doors: PlanDoor[];
}

export interface PlanDoor {
  box: Rect;
  hinge: FixtureWall;
}

export type FixtureKind = 'toilet' | 'basin' | 'bathtub' | 'counter' | 'island' | 'sink' | 'cooktop';
export type FixtureWall = '+u' | '-u' | '+v' | '-v';
export interface PlanFixture {
  kind: FixtureKind;
  box: Rect;
  wall: FixtureWall;
}

export type RoomKind = '거실' | '방' | '발코니' | '기타';
export interface PlanRoom {
  id: number;
  kind: RoomKind;
  name: string;
  area: number;
  center: [number, number];
  windows: number[];
}

/** 반자 높이(바닥~천장) — 추정 (2010년대 국내 아파트 일반값) */
export const CEILING_HEIGHT = 2.3;
/** 창대·창 머리 높이 — 추정 (평면도에 입면 정보 없음) */
export const WINDOW_SILL = 0.6;
export const WINDOW_HEAD = 2.1;
/** 1인칭 눈높이 */
export const EYE_HEIGHT = 1.55;
export const PLAYER_RADIUS = 0.2;

export const PLAN_INFO = {
  pxPerM: plans.pxPerM,
  scaleSpread: plans.scaleSpread,
  variant: plans.variant,
  source: plans.source,
};

export const INTERIOR_ASSUMPTIONS = [
  `평면: 분양 사이트 세대정보 확장형 평면도 (전 세대 확장형 — 사용자 확인). 치수 표기 없음`,
  `축척: 기본형 평면의 전용 영역을 공고문 전용면적에 맞춰 주택형별로 구한 값의 평균 ${plans.pxPerM.toFixed(1)} px/m (주택형 간 ±${(plans.scaleSpread * 100).toFixed(1)}%)`,
  '벽·창: 평면도의 검은 벽, 벽 사이의 밝은 틈을 자동 추출 — 일부 창 누락·오검출 가능. 방문은 열린 틈으로, 현관은 닫힌 철제 현관문(평면도 판독, 높이 2.1 m 가정)으로 표현',
  '방 이름(거실·방1…): 평면도에 실 이름이 없어 문 자리로 공간을 나누고 바닥 재질·창·넓이로 추정',
  '욕실 설비(변기·세면대·욕조·샤워 유리)·주방(조리대·개수대·인덕션·아일랜드 식탁): 평면도 그림 자리를 판독해 간단한 입체로 표시. 크기·높이(조리대 0.85 m)는 그림 크기와 일반값 기준 추정, 제품 형태 아님. 쿡탑 종류(인덕션·가스)는 미확인',
  `높이: 반자 ${CEILING_HEIGHT} m, 창 ${WINDOW_SILL}~${WINDOW_HEAD} m 가정 (평면도에 입면 정보 없음)`,
  '배치: 평면도 아래쪽(거실 쪽 창)을 세대 향(추정) 쪽 외벽 중앙에 맞춤. 좌우 대칭(반전) 여부는 미확인',
];

export const PLANS: Record<UnitType, UnitPlan> = Object.fromEntries(
  Object.entries(plans.types).map(([t, v]) => [t, { type: t as UnitType, ...(v.ext as unknown as Omit<UnitPlan, "type">) }]),
) as Record<UnitType, UnitPlan>;

/** 좌우 반전한 평면 (u → −u) */
export function mirrorPlan(p: UnitPlan): UnitPlan {
  const m = (r: Rect): Rect => [-r[2], r[1], -r[0], r[3]];
  return {
    ...p,
    walls: p.walls.map(m),
    windows: p.windows.map(m),
    grid: { cell: p.grid.cell, rows: p.grid.rows.map((r) => [...r].reverse().join('')) },
    windowInfo: p.windowInfo.map((w) => ({ room: w.room, normal: w.normal && [-w.normal[0], w.normal[1]] })),
    rooms: p.rooms.map((r) => ({ ...r, center: [-r.center[0], r.center[1]] })),
    outline: p.outline.map(([u, v]) => [-u, v] as [number, number]).reverse(),
    roomGrid: p.roomGrid.map((r) => [...r].reverse().join('')),
    fixtures: p.fixtures.map((f) => ({ ...f, box: m(f.box), wall: f.wall === '+u' ? '-u' : f.wall === '-u' ? '+u' : f.wall })),
    glass: p.glass.map(m),
    doors: p.doors.map((d) => ({ box: m(d.box), hinge: d.hinge === '+u' ? '-u' : d.hinge === '-u' ? '+u' : d.hinge })),
  };
}

export function isFree(p: UnitPlan, u: number, v: number): boolean {
  const i = Math.floor((u + p.width / 2) / p.grid.cell);
  const j = Math.floor(v / p.grid.cell);
  const row = p.grid.rows[j];
  return !!row && i >= 0 && i < row.length && row[i] === '1';
}

/** 반지름 r 원이 들어갈 수 있는가. 얇은 벽(약 0.2 m)을 건너뛰지 않도록 0.1 m 간격 동심원마다 검사 */
export function canStand(p: UnitPlan, u: number, v: number, r = PLAYER_RADIUS): boolean {
  if (!isFree(p, u, v)) return false;
  for (let rr = r; rr > 1e-6; rr -= 0.1) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * rr) / 0.1));
    for (let k = 0; k < n; k++) {
      const a = (k * 2 * Math.PI) / n;
      if (!isFree(p, u + rr * Math.cos(a), v + rr * Math.sin(a))) return false;
    }
  }
  return true;
}

/** 시작 위치: 평면 아래쪽(거실 창) 가까운 곳 중 서 있을 수 있는 가장 넓은 자리 */
export function spawnPoint(p: UnitPlan): [number, number] {
  let best: [number, number] = [0, p.depth / 2];
  let bestScore = -Infinity;
  for (let v = 0.5; v < p.depth * 0.6; v += 0.1)
    for (let u = -p.width / 2 + 0.5; u < p.width / 2 - 0.5; u += 0.1) {
      if (!canStand(p, u, v, 0.6)) continue;
      // 여유 공간(반지름 1.2 m 안 서 있을 수 있는 점 비율) − 중앙에서 먼 정도
      let room = 0;
      for (let k = 0; k < 12; k++) if (isFree(p, u + 1.2 * Math.cos((k * Math.PI) / 6), v + 1.2 * Math.sin((k * Math.PI) / 6))) room++;
      const score = room - Math.abs(u) * 0.15 - v * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = [u, v];
      }
    }
  return best;
}

export interface InteriorFrame {
  /** 평면 원점(아래 가장자리 중앙)의 장면 좌표와 바닥 높이 */
  origin: XZ;
  floorY: number;
  /** 평면 u·v 축의 장면 수평 방향 */
  uDir: XZ;
  vDir: XZ;
}

/** 평면을 세대 위치에 놓는 변환. 세대 영역의 주 외벽(향) 중앙 = 평면 아래 가장자리 중앙 */
export function interiorFrame(dong: Dong, unit: Unit): InteriorFrame | null {
  const p = placeUnit(dong, unit.floor, unit.line);
  const f = p?.cell.facade;
  if (!p || !f) return null;
  const vDir: XZ = [-f.normal[0], -f.normal[1]]; // 건물 안쪽
  const uDir: XZ = [-vDir[1], vDir[0]]; // 밖에서 건물을 볼 때 오른쪽
  return { origin: [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], floorY: p.yBottom, uDir, vDir };
}

export function planToWorld(fr: InteriorFrame, u: number, v: number): XZ {
  return [fr.origin[0] + u * fr.uDir[0] + v * fr.vDir[0], fr.origin[1] + u * fr.uDir[1] + v * fr.vDir[1]];
}

export function worldToPlan(fr: InteriorFrame, x: number, z: number): [number, number] {
  const dx = x - fr.origin[0];
  const dz = z - fr.origin[1];
  return [dx * fr.uDir[0] + dz * fr.uDir[1], dx * fr.vDir[0] + dz * fr.vDir[1]];
}

/** 평면 방향 벡터 → 장면 수평 방향 */
export function planDirToWorld(fr: InteriorFrame, du: number, dv: number): XZ {
  return [du * fr.uDir[0] + dv * fr.vDir[0], du * fr.uDir[1] + dv * fr.vDir[1]];
}
