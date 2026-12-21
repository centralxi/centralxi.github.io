// 방별 일조 (Phase 5): 평면도의 실제 창 위치·방향을 세대 위치에 놓고, 방의 창 중 하나라도 햇빛이 닿으면 그 방은 일조.
// 결과는 추정이다 — 평면 축척·배치·좌우 반전(미확인, 기본 방향으로 계산)·창 높이 가정이 모두 들어간다.
import { DONGS, type Dong, type Unit, type XZ } from '../domain/model';
import {
  interiorFrame,
  mirrorPlan,
  PLANS,
  planDirToWorld,
  planToWorld,
  WINDOW_HEAD,
  WINDOW_SILL,
  type PlanRoom,
} from '../domain/unitInterior';
import { firstHit, type Prism, type V3 } from './raycast';
import { horizonAngle } from './terrain';
import { buildObstacles, prepareSun, summarizeSun, SUN_SLOTS, type SunSetup } from './unitAnalysis';

/** 창 기준점: 창 띠 바깥 면에서 이만큼 더 밖, 높이 = 창 가운데 */
export const ROOM_WINDOW_OFFSET = 0.3; // m
export const ROOM_WINDOW_HEIGHT = (WINDOW_SILL + WINDOW_HEAD) / 2;

export interface RoomWindow {
  room: number;
  origin: V3;
  normal: XZ;
}

/** 일조를 계산하는 방: 거실·방 (발코니·욕실·현관·수납 제외) */
export function analyzedRooms(type: Unit['type'], mirrored = false): PlanRoom[] {
  const plan = mirrored ? mirrorPlan(PLANS[type]) : PLANS[type];
  // 거실 먼저, 그다음 방1, 방2 … (넓은 순으로 붙인 번호)
  return plan.rooms
    .filter((r) => r.kind === '거실' || r.kind === '방')
    .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'ko', { numeric: true }) : a.kind === '거실' ? -1 : 1));
}

export function roomWindows(dong: Dong, unit: Unit, mirrored = false): RoomWindow[] {
  const plan = mirrored ? mirrorPlan(PLANS[unit.type]) : PLANS[unit.type];
  const fr = interiorFrame(dong, unit);
  if (!fr) return [];
  const ids = new Set(analyzedRooms(unit.type, mirrored).map((r) => r.id));
  const out: RoomWindow[] = [];
  plan.windows.forEach(([u0, v0, u1, v1], i) => {
    const info = plan.windowInfo[i];
    if (!info.normal || !ids.has(info.room)) return;
    const [nu, nv] = info.normal;
    // 창 띠 두께의 절반 + 여유만큼 바깥으로
    const half = nu !== 0 ? (u1 - u0) / 2 : (v1 - v0) / 2;
    const cu = (u0 + u1) / 2 + nu * (half + ROOM_WINDOW_OFFSET);
    const cv = (v0 + v1) / 2 + nv * (half + ROOM_WINDOW_OFFSET);
    const w = planToWorld(fr, cu, cv);
    out.push({ room: info.room, origin: [w[0], fr.floorY + ROOM_WINDOW_HEIGHT, w[1]], normal: planDirToWorld(fr, nu, nv) });
  });
  return out;
}

/** 방 id → 슬롯별 일조(0/1). 방의 창 하나라도 햇빛이 닿으면 1 */
export function roomSunSlots(wins: RoomWindow[], sun: SunSetup): Map<number, Uint8Array> {
  const out = new Map<number, Uint8Array>();
  for (const w of wins) {
    const slots = out.get(w.room) ?? new Uint8Array(sun.dirs.length);
    sun.dirs.forEach((d, i) => {
      if (!d || slots[i]) return;
      if (d[0] * w.normal[0] + d[2] * w.normal[1] <= 0) return;
      if (sun.el[i] < horizonAngle(sun.az[i], w.origin[1])) return; // 산 능선 아래
      if (firstHit(w.origin, d, sun.obstacles[i]) === Infinity) slots[i] = 1;
    });
    out.set(w.room, slots);
  }
  return out;
}

export interface RoomSunBatch {
  ymd: string;
  /** 세대 i의 방 결과는 offsets[i] .. offsets[i+1]-1 */
  offsets: Uint32Array;
  roomId: Uint8Array;
  slots: Uint8Array; // (방 결과 수) × SUN_SLOTS
  continuous: Uint16Array;
  total: Uint16Array;
  /** 세대별 거실 결과 위치 (없으면 −1) */
  living: Int32Array;
}

export function computeRoomSunBatch(
  units: Unit[],
  ymd: string,
  obstacles: Prism[] = buildObstacles(),
  sunSetup: SunSetup = prepareSun(ymd, obstacles),
): RoomSunBatch {
  const byId = new Map(DONGS.map((d) => [d.id, d]));
  const offsets = new Uint32Array(units.length + 1);
  const ids: number[] = [];
  const slotList: Uint8Array[] = [];
  const living = new Int32Array(units.length).fill(-1);
  units.forEach((u, i) => {
    offsets[i] = ids.length;
    const rooms = analyzedRooms(u.type);
    const res = roomSunSlots(roomWindows(byId.get(u.dong)!, u), sunSetup);
    for (const r of rooms) {
      if (r.kind === '거실') living[i] = ids.length;
      ids.push(r.id);
      slotList.push(res.get(r.id) ?? new Uint8Array(SUN_SLOTS));
    }
  });
  offsets[units.length] = ids.length;
  const out: RoomSunBatch = {
    ymd,
    offsets,
    roomId: Uint8Array.from(ids),
    slots: new Uint8Array(ids.length * SUN_SLOTS),
    continuous: new Uint16Array(ids.length),
    total: new Uint16Array(ids.length),
    living,
  };
  slotList.forEach((s, k) => {
    out.slots.set(s, k * SUN_SLOTS);
    const sum = summarizeSun(s);
    out.continuous[k] = sum.continuous;
    out.total[k] = sum.total;
  });
  return out;
}
