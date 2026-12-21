import { describe, expect, it } from 'vitest';
import { ALL_UNITS, CONTEXT_BUILDINGS, DONGS, ORIGIN } from '../domain/model';
import { kstToDate, sunState } from '../sun/sun';
import { roomSunSlots, roomWindows } from './roomSun';
import type { V3 } from './raycast';
import { azEl, horizonAngle, terrainBlocks, TERRAIN } from './terrain';
import { buildObstacles, prepareSun } from './unitAnalysis';

describe('지형 지평선 (Copernicus DEM)', () => {
  it('동쪽 남한산성 능선이 북쪽보다 높음', () => {
    expect(horizonAngle(77, 0)).toBeGreaterThan(6);
    expect(horizonAngle(0, 0)).toBeLessThan(2.5);
  });
  it('높이 올라갈수록 능선 각도는 낮아짐', () => {
    for (const az of [60, 77, 120, 180]) expect(horizonAngle(az, 45)).toBeLessThan(horizonAngle(az, 0));
  });
  it('방위 0°/360° 이어짐, 높이 범위 밖은 끝값', () => {
    expect(horizonAngle(360, 10)).toBeCloseTo(horizonAngle(0, 10), 6);
    expect(horizonAngle(90, 100)).toBeCloseTo(horizonAngle(90, 45), 6);
  });
  it('방향 벡터 → 방위·고도', () => {
    const r = azEl([1, 0, 0]);
    expect(r.az).toBeCloseTo(90, 6);
    expect(azEl([0, 1, 0]).el).toBeCloseTo(90, 6);
    expect(azEl([0, 0, 1]).az).toBeCloseTo(180, 6);
  });
  it('동지 08:05에는 해가 능선 아래, 정오에는 위', () => {
    const at = (min: number) => sunState(kstToDate('2026-12-21', min), ORIGIN).direction as V3;
    expect(terrainBlocks(at(8 * 60 + 5), 0)).toBe(true);
    expect(terrainBlocks(at(12 * 60), 0)).toBe(false);
  });
  it('지반고는 추정값으로 표시', () => {
    expect(TERRAIN.ground.status).toBe('estimated');
  });
});

describe('슬롯별 장애물 거르기', () => {
  it('거른 목록과 전체 목록의 방별 일조 결과가 같음', () => {
    const ob = buildObstacles();
    for (const ymd of ['2026-12-21', '2027-06-21']) {
      const pruned = prepareSun(ymd, ob);
      const full = { ...pruned, obstacles: pruned.obstacles.map(() => ob) };
      const by = new Map(DONGS.map((d) => [d.id, d]));
      for (const u of ALL_UNITS.filter((_, i) => i % 11 === 0)) {
        const w = roomWindows(by.get(u.dong)!, u);
        const a = roomSunSlots(w, pruned);
        const b = roomSunSlots(w, full);
        for (const [room, s] of a) expect([...s], `${ymd} ${u.dong}-${u.ho} 방 ${room}`).toEqual([...b.get(room)!]);
      }
      // 실제로 걸러지는지
      const avg = pruned.obstacles.reduce((s, l) => s + l.length, 0) / pruned.obstacles.length;
      expect(avg).toBeLessThan(ob.length / 2);
    }
  });
});

describe('주변 건물 높이 (건축물대장 대조)', () => {
  it('대장 높이로 확인된 주변 건물이 200개 이상', () => {
    expect(CONTEXT_BUILDINGS.filter((b) => b.height.status === 'verified').length).toBeGreaterThan(200);
  });
  it('위례31단지 3101동 = 대장 높이 44.85 m', () => {
    const b = CONTEXT_BUILDINGS.find((c) => c.name === '3101');
    expect(b?.height).toMatchObject({ value: 44.85, status: 'verified' });
  });
  it('19개 동은 주변 건물 목록에 섞이지 않음', () => {
    expect(CONTEXT_BUILDINGS.some((c) => /^32(0\d|1\d)$/.test(c.name ?? '') && Number(c.name) <= 3219)).toBe(false);
  });
});
