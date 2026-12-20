// 도메인 모델: 렌더링과 무관한 동·호수 데이터. 분석 모듈(일조·조망 등)은 이 모델을 입력으로 쓴다.
import osm from '../data/osm.json';
import { DONG_LAYOUTS, type DongLayout, type UnitType } from '../data/dongs';
import type { Field } from '../data/provenance';
import { centroid, createProjection, openRing, polygonArea, type LatLon } from '../geo/projection';

/** 높이 추정에 쓰는 층고 가정(m). 건축물대장 높이 확보 시 대체한다. */
export const ASSUMED_FLOOR_HEIGHT = 2.9;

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
  id: number;
  name: string;
  osmId: string;
  footprintLonLat: XZ[]; // [lon, lat], 닫힘점 제외
  footprint: XZ[]; // 로컬 [x, z] m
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

  const notes: string[] = [];
  if (o.osmTags.levels !== null && o.osmTags.levels !== layout.topFloor) {
    notes.push(
      `OSM building:levels(${o.osmTags.levels})와 동호수배치도 최고층(${layout.topFloor}층)이 다름 → 배치도 값 채택`,
    );
  }

  return {
    id: layout.dong,
    name: `${layout.dong}동`,
    osmId: o.osmId,
    footprintLonLat: openRing(o.ring as XZ[]),
    footprint,
    center: centroid(footprint),
    footprintArea: polygonArea(footprint),
    topFloor: { value: layout.topFloor, status: 'verified', source: 'arrange' },
    height: {
      value: Math.round(layout.topFloor * ASSUMED_FLOOR_HEIGHT * 10) / 10,
      status: 'estimated',
      source: `최고층수 × 층고 ${ASSUMED_FLOOR_HEIGHT} m 가정 (옥탑·파라펫 미반영)`,
    },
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

export const CONTEXT_BUILDINGS: ContextBuilding[] = osm.context.map((c) => ({
  osmId: c.osmId,
  name: c.name,
  kind: c.kind,
  footprint: toLocal(c.ring),
  height: c.height as Field<number>,
}));

export const ALL_UNITS: Unit[] = DONGS.flatMap((d) => d.units);

export function countByType(units: Unit[]): Record<UnitType, number> {
  const r = { '51': 0, '59A': 0, '59B': 0, '74': 0, '84': 0 } as Record<UnitType, number>;
  for (const u of units) r[u.type]++;
  return r;
}
