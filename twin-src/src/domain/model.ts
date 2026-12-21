// 도메인 모델: 렌더링과 무관한 동·호수 데이터. 분석 모듈(일조·조망 등)은 이 모델을 입력으로 쓴다.
import { TERRACE_STEP } from './terraceStep';
import osm from '../data/osm.json';
import bld from '../data/bld.json';
import { DONG_LAYOUTS, type DongLayout, type UnitType } from '../data/dongs';
import type { Field } from '../data/provenance';
import { checkFloors, type FloorCheck } from './floorCheck';
import { lineCellsFor, type LineCell } from './unitGeometry';
import { centroid, createProjection, openRing, polygonArea, type LatLon } from '../geo/projection';

/** 건축물대장 높이가 없을 때만 쓰는 층고 가정(m) */
export const ASSUMED_FLOOR_HEIGHT = 2.9;

type BldDong = (typeof bld.dongs)['101'];
const BLD_DONGS = bld.dongs as Record<string, BldDong>;
export const COMPLEX_REGISTER = bld.recap;

/** 동 밖에 따로 등록된 지상 부대·복리시설 (대장 층별개요). 어느 동 저층에 있는지는 대장에 없다. */
export const REGISTER_FACILITIES_GROUND = bld.facilityFloors.filter(
  (f) => f.floor === '1층' && f.area >= 50 && f.building !== '상가동',
);

export type XZ = [number, number];

export interface Unit {
  dong: number;
  line: number;
  floor: number;
  ho: number; // 호수 (예: 1503)
  type: UnitType;
}

export interface NonResidentialCell {
  dong: number;
  line: number;
  floor: number;
  label: string | null; // null = 세대 없음(용도 미표기)
}

export interface Dong {
  id: number; // 분양 당시 동 번호 (101~119)
  name: string; // 분양 당시 동 이름 (예: 101동)
  registerName: Field<string>; // 건축물대장 동 명칭 (예: 3201동)
  basementFloors: Field<number>;
  registerUnitCount: Field<number>;
  registerArchArea: Field<number>; // 건축면적(㎡)
  registerPk: string | null; // 건축물대장 관리번호
  /** 층별개요 대조 결과 (지상층) */
  floorChecks: FloorCheck[];
  /** 지하층 면적(대장, 지하계단실) */
  registerFloorsBelow: { no: number; area: number }[];
  /** 라인별 평면 영역 (단지 배치도 라인 위치 기반 추정) */
  cells: LineCell[] | null;
  /** 균등 층고 = 높이 ÷ 지상층수 (추정) */
  floorHeight: Field<number>;
  osmId: string;
  footprintLonLat: XZ[]; // [lon, lat], 닫힘점 제외
  footprint: XZ[]; // 로컬 [x, z] m
  /** 1층 바닥 높이 (m, 낮은 단 지면 = 0). 단지 지면 두 단 (terraceStep.ts) */
  baseY: Field<number>;
  center: XZ;
  footprintArea: number; // ㎡ (OSM 외곽선 기준 계산값)
  topFloor: Field<number>;
  height: Field<number>;
  osmReference: { levels: number | null; height: number | null };
  lineCount: number;
  lines: DongLayout['lines'];
  units: Unit[];
  nonResidential: NonResidentialCell[];
  unitCounts: Partial<Record<UnitType, number>>;
  notes: string[];
}

export interface ContextBuilding {
  osmId: string;
  name: string | null;
  kind: string;
  footprint: XZ[];
  height: Field<number>;
}

export const ORIGIN: LatLon = osm.origin;
export const projection = createProjection(ORIGIN);

const toLocal = (ring: number[][]): XZ[] =>
  openRing(ring as XZ[]).map(([lon, lat]) => projection.toLocal(lon, lat));

function expandUnits(layout: DongLayout): { units: Unit[]; nonResidential: NonResidentialCell[] } {
  const units: Unit[] = [];
  const nonResidential: NonResidentialCell[] = [];
  layout.lines.forEach((spec, i) => {
    const line = i + 1;
    for (let f = 1; f < spec.from; f++) {
      nonResidential.push({ dong: layout.dong, line, floor: f, label: spec.below?.[f - 1] ?? null });
    }
    for (let f = spec.from; f <= layout.topFloor; f++) {
      units.push({ dong: layout.dong, line, floor: f, ho: f * 100 + line, type: spec.type });
    }
  });
  return { units, nonResidential };
}

function buildDong(layout: DongLayout): Dong {
  const o = (osm.dongs as Record<string, (typeof osm.dongs)['101']>)[String(layout.dong)];
  if (!o) throw new Error(`${layout.dong}동 OSM 외곽선 없음`);
  const footprint = toLocal(o.ring);
  const { units, nonResidential } = expandUnits(layout);
  const unitCounts: Partial<Record<UnitType, number>> = {};
  for (const u of units) unitCounts[u.type] = (unitCounts[u.type] ?? 0) + 1;

  const r = BLD_DONGS[String(layout.dong)];
  const notes: string[] = [];
  if (o.osmTags.levels !== null && o.osmTags.levels !== layout.topFloor) {
    notes.push(
      `OSM building:levels(${o.osmTags.levels})가 동호수배치도·건축물대장 최고층(${layout.topFloor}층)과 다름 → OSM 값 미사용`,
    );
  }
  if (r && r.grndFlrCnt !== layout.topFloor) {
    notes.push(`건축물대장 지상층수(${r.grndFlrCnt})와 배치도 최고층(${layout.topFloor})이 다름`);
  }
  const floorChecks = checkFloors(layout, r?.floorsAbove);
  const bad = floorChecks.filter((c) => c.verdict === 'mismatch').map((c) => `${c.floor}층`);
  if (bad.length) notes.push(`건축물대장 층별 면적과 배치도 세대 구성이 맞지 않는 층: ${bad.join(', ')}`);
  if (r && r.hhldCnt !== units.length) {
    notes.push(`건축물대장 세대수(${r.hhldCnt})와 배치도 세대수(${units.length})가 다름`);
  }

  const height: Field<number> = r?.heit
    ? { value: r.heit, status: 'verified', source: 'bldreg' }
    : {
        value: Math.round(layout.topFloor * ASSUMED_FLOOR_HEIGHT * 10) / 10,
        status: 'estimated',
        source: `최고층수 × 층고 ${ASSUMED_FLOOR_HEIGHT} m 가정 (옥탑·파라펫 미반영)`,
      };
  const fromReg = <T,>(v: T | undefined): Field<T> =>
    v === undefined || v === null
      ? { value: null, status: 'unknown', source: '건축물대장 미확인' }
      : { value: v, status: 'verified', source: 'bldreg' };

  return {
    id: layout.dong,
    name: `${layout.dong}동`,
    registerName: fromReg(r?.dongNm),
    basementFloors: fromReg(r?.ugrndFlrCnt),
    registerUnitCount: fromReg(r?.hhldCnt),
    registerArchArea: fromReg(r?.archArea),
    registerPk: r?.mgmBldrgstPk ?? null,
    floorChecks,
    registerFloorsBelow: r?.floorsBelow ?? [],
    cells: lineCellsFor(layout.dong, footprint),
    baseY:
      r?.ugrndFlrCnt === 1
        ? { value: 0, status: 'estimated', source: '건축물대장 지하층수 1 (지하층 번호 지2층뿐) → 낮은 단' }
        : { value: TERRACE_STEP, status: 'estimated', source: `건축물대장 지하층수 2 → 높은 단, 단차 ${TERRACE_STEP} m 가정` },
    floorHeight: {
      value: Math.round(((height.value ?? 0) / layout.topFloor) * 1000) / 1000,
      status: 'estimated',
      source: '건축물대장 높이 ÷ 지상층수 (균등 층고 가정, 옥상 파라펫 포함)',
    },
    osmId: o.osmId,
    footprintLonLat: openRing(o.ring as XZ[]),
    footprint,
    center: centroid(footprint),
    footprintArea: polygonArea(footprint),
    topFloor: { value: layout.topFloor, status: 'verified', source: 'arrange' },
    height,
    osmReference: { levels: o.osmTags.levels, height: o.osmTags.height },
    lineCount: layout.lines.length,
    lines: layout.lines,
    units,
    nonResidential,
    unitCounts,
    notes,
  };
}

export const DONGS: Dong[] = DONG_LAYOUTS.map(buildDong);
export const DONG_BY_ID = new Map(DONGS.map((d) => [d.id, d]));

export const COMPLEX_BOUNDARY: XZ[] = toLocal(osm.complex.ring);

/** 주변 건물 높이 근거 코드 (scripts/build-data.mjs가 적는다) */
export const CONTEXT_SOURCE: Record<string, string> = {
  bld: '건축물대장 표제부 높이 (도로명주소·동 번호로 OSM 건물과 맞춤)',
  osm: 'osm:height',
  bldlv: '건축물대장 지상층수 × 3 m',
  osmlv: 'osm:building:levels × 3 m',
  none: 'OSM에 높이·층수 없음, 대장과도 못 맞춤',
};
const STATUS_CODE: Record<string, Field<number>['status']> = { v: 'verified', r: 'reference', e: 'estimated', u: 'unknown' };

/** 10 cm 단위 차분 배열 → 로컬 [x, z] (m) */
export function decodeRing(p: number[]): XZ[] {
  const out: XZ[] = [];
  let x = 0;
  let z = 0;
  for (let i = 0; i + 1 < p.length; i += 2) {
    x += p[i];
    z += p[i + 1];
    out.push([x / 10, z / 10]);
  }
  return out;
}

export const CONTEXT_BUILDINGS: ContextBuilding[] = osm.context.map((c) => ({
  osmId: `way/${c.i}`,
  name: (c as { n?: string }).n ?? null,
  kind: c.k,
  footprint: decodeRing(c.p),
  height: { value: c.h, status: STATUS_CODE[c.s], source: CONTEXT_SOURCE[c.c] },
}));

export const ALL_UNITS: Unit[] = DONGS.flatMap((d) => d.units);

export function countByType(units: Unit[]): Record<UnitType, number> {
  const r = { '51': 0, '59A': 0, '59B': 0, '74': 0, '84': 0 } as Record<UnitType, number>;
  for (const u of units) r[u.type]++;
  return r;
}

// ── 호수 조회 ─────────────────────────────────────────────────────────────
export interface UnitRef {
  dong: number;
  ho: number;
}

export const unitKey = (u: UnitRef) => `${u.dong}-${u.ho}`;
const UNIT_INDEX = new Map(ALL_UNITS.map((u) => [unitKey(u), u]));
export const findUnit = (r: UnitRef): Unit | undefined => UNIT_INDEX.get(unitKey(r));

/**
 * 호수 입력 → 동·호 숫자 (동 번호가 맞는지는 보지 않음). 사이트 첫 화면 js/unit-query.js와 같은 규칙 — unitQuery.test.ts가 함께 시험.
 * 숫자만 6~8자리로 붙여 쓴 경우만 나누고("1011501" → 101·1501, "32011501" → 3201·1501), 그 밖에는 "3201-1501", "3201동 1501호", "101 1501" 꼴.
 */
export function splitUnitQuery(q: string): { dong: number; ho: number } | null {
  const t = q.trim();
  if (/^\d{6,8}$/.test(t)) {
    const n = t.startsWith('32') && t.length >= 7 ? 4 : 3;
    return { dong: Number(t.slice(0, n)), ho: Number(t.slice(n)) };
  }
  const m = /^(\d{3,4})\s*(?:동)?\s*[-\s]?\s*(\d{3,4})\s*(?:호)?$/.exec(t);
  return m ? { dong: Number(m[1]), ho: Number(m[2]) } : null;
}

/** 호수 문자열 → 단지 안 동·호. 동 번호는 대장 명칭(3201~3219)과 분양 당시 번호(101~119) 모두 받는다. */
export function parseUnitQuery(q: string): UnitRef | null {
  const m = splitUnitQuery(q);
  if (!m) return null;
  let dong = m.dong;
  if (dong >= 3201 && dong <= 3219) dong = 100 + (dong - 3200);
  return DONG_BY_ID.has(dong) ? { dong, ho: m.ho } : null;
}

export interface UnitPlacement {
  cell: LineCell;
  yBottom: number;
  yTop: number;
  /** 세대 중심 (로컬 x, 높이 y, z) — 조망·일조 분석의 기준점 후보 */
  center: [number, number, number];
}

export function placeUnit(dong: Dong, floor: number, line: number): UnitPlacement | null {
  const cell = dong.cells?.find((c) => c.line === line);
  const h = dong.floorHeight.value;
  if (!cell || !h || cell.polygon.length < 3) return null;
  const yBottom = (dong.baseY.value ?? 0) + (floor - 1) * h;
  return { cell, yBottom, yTop: yBottom + h, center: [cell.center[0], yBottom + h / 2, cell.center[1]] };
}
