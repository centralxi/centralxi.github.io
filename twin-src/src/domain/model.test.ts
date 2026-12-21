import { describe, expect, it } from 'vitest';
import { GONGGO_TOTAL_UNITS, GONGGO_UNIT_COUNTS } from '../data/dongs';
import rawOsm from '../../data/raw/osm_overpass_2026-12-21.json?raw';
import { ALL_UNITS, COMPLEX_BOUNDARY, COMPLEX_REGISTER, CONTEXT_BUILDINGS, DONGS, countByType, decodeRing, projection } from './model';

const inside = ([x, z]: [number, number], poly: [number, number][]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

describe('동호 데이터 ↔ 입주자모집공고 대조', () => {
  it('19개 동 (101~119)', () => {
    expect(DONGS.map((d) => d.id)).toEqual(Array.from({ length: 19 }, (_, i) => 101 + i));
  });

  it('총 세대수 1,413', () => {
    expect(ALL_UNITS.length).toBe(GONGGO_TOTAL_UNITS);
  });

  it('주택형별 세대수가 공고문과 일치', () => {
    expect(countByType(ALL_UNITS)).toEqual(GONGGO_UNIT_COUNTS);
  });

  it('층수 범위 14~15층 (공고문 "아파트 14~15층")', () => {
    const floors = DONGS.map((d) => d.topFloor.value!);
    expect(Math.min(...floors)).toBe(14);
    expect(Math.max(...floors)).toBe(15);
  });

  it('호수 중복 없음', () => {
    const keys = new Set(ALL_UNITS.map((u) => `${u.dong}-${u.ho}`));
    expect(keys.size).toBe(ALL_UNITS.length);
  });
});

describe('건축물대장 ↔ 배치도 대조', () => {
  it('19개 동 모두 대장 표제부가 있고 동명이 32xx동', () => {
    for (const d of DONGS) expect(d.registerName.value, d.name).toBe(`32${String(d.id - 100).padStart(2, '0')}동`);
  });

  it('동별 세대수가 배치도 전사와 일치', () => {
    for (const d of DONGS) expect(d.registerUnitCount.value, d.name).toBe(d.units.length);
  });

  it('동별 지상층수가 배치도 최고층과 일치', () => {
    for (const d of DONGS) expect(d.notes.filter((n) => n.startsWith('건축물대장'))).toEqual([]);
  });

  it('높이는 대장값(verified): 15층 43.25 m, 111동 40.45 m', () => {
    for (const d of DONGS) {
      expect(d.height.status).toBe('verified');
      expect(d.height.value).toBe(d.id === 111 ? 40.45 : 43.25);
    }
  });

  it('총괄표제부 세대수 1,413', () => {
    expect(COMPLEX_REGISTER.hhldCnt).toBe(GONGGO_TOTAL_UNITS);
  });
});

describe('OSM 외곽선', () => {
  it('모든 동 중심이 단지 경계 안에 있다', () => {
    for (const d of DONGS) expect(inside(d.center, COMPLEX_BOUNDARY), d.name).toBe(true);
  });

  it('배치도 상대 위치: 103동은 북동, 106동은 북서, 111동은 남쪽', () => {
    const c = (id: number) => DONGS.find((d) => d.id === id)!.center;
    expect(c(103)[0]).toBeGreaterThan(c(106)[0]); // 동쪽
    expect(c(103)[1]).toBeLessThan(c(111)[1]); // 북쪽 (Z = 남)
    expect(c(106)[1]).toBeLessThan(c(111)[1]);
  });

  it('외곽선 면적이 아파트 동 규모(200~2,500㎡)', () => {
    for (const d of DONGS) {
      expect(d.footprintArea, d.name).toBeGreaterThan(200);
      expect(d.footprintArea, d.name).toBeLessThan(2500);
    }
  });

  it('111동 OSM 층수 불일치를 기록', () => {
    expect(DONGS.find((d) => d.id === 111)!.notes.length).toBe(1);
  });
});

describe('건축물대장 층별개요 ↔ 배치도 층별 구성', () => {
  it('2층 이상 모든 층이 일치 또는 빈 칸 수 일치 (불일치 0)', () => {
    for (const d of DONGS) {
      const bad = d.floorChecks.filter((c) => c.verdict === 'mismatch' || c.verdict === 'unknown');
      expect(bad, d.registerName.value!).toEqual([]);
    }
  });

  it('세대가 꽉 찬 층은 기준층과 면적 차이 1㎡ 이내', () => {
    const full = DONGS.flatMap((d) => d.floorChecks.filter((c) => c.verdict === 'match'));
    expect(full.length).toBeGreaterThan(250);
    for (const c of full) expect(Math.abs(c.extra!)).toBeLessThanOrEqual(1);
  });

  it('부분층: 3208동 2층(2세대), 3218동 2층(3세대)', () => {
    const at = (id: number, f: number) => DONGS.find((d) => d.id === id)!.floorChecks[f - 1];
    expect(at(108, 2)).toMatchObject({ verdict: 'partial', unitCount: 2 });
    expect(at(118, 2)).toMatchObject({ verdict: 'partial', unitCount: 3 });
  });

  it('전사가 틀리면 잡아낸다 (3201동 5층에 가상 빈 칸)', async () => {
    const { checkFloors } = await import('./floorCheck');
    const { DONG_LAYOUTS } = await import('../data/dongs');
    const bld = (await import('../data/bld.json')).default as { dongs: Record<string, { floorsAbove: { no: number; area: number }[] }> };
    const l = DONG_LAYOUTS.find((x) => x.dong === 101)!;
    const broken = { ...l, lines: [{ ...l.lines[0], from: 6 }, ...l.lines.slice(1)] };
    const v = checkFloors(broken, bld.dongs['101'].floorsAbove);
    expect(v.filter((c) => c.verdict === 'mismatch').map((c) => c.floor)).toEqual([2, 3, 4, 5]);
  });

  it('지하층 수가 표제부 지하층수와 일치', () => {
    for (const d of DONGS) expect(d.registerFloorsBelow.length, d.name).toBe(d.basementFloors.value);
  });
});

describe('주변 건물 외곽선 압축 (Phase 8)', () => {
  it('10 cm 차분 배열 풀기', () => {
    expect(decodeRing([10, 20, 5, -5, -15, -15])).toEqual([
      [1, 2],
      [1.5, 1.5],
      [0, 0],
    ]);
  });
  it('풀어낸 외곽선이 OSM 원본 위경도와 10 cm 안에서 일치', () => {
    const raw = JSON.parse(rawOsm);
    const byId = new Map<number, { geometry: { lat: number; lon: number }[] }>(raw.elements.map((e: { id: number }) => [e.id, e]));
    let n = 0;
    for (const b of CONTEXT_BUILDINGS.filter((_, i) => i % 9 === 0)) {
      const g = byId.get(Number(b.osmId.slice(4)))!.geometry;
      b.footprint.forEach(([x, z], k) => {
        const [ex, ez] = projection.toLocal(g[k].lon, g[k].lat);
        expect(Math.hypot(x - ex, z - ez)).toBeLessThan(0.1);
        n++;
      });
    }
    expect(n).toBeGreaterThan(100);
  });
  it('높이 근거 코드는 모두 풀이가 있음', () => {
    for (const b of CONTEXT_BUILDINGS) expect(b.height.source, b.osmId).toBeTruthy();
  });
});
