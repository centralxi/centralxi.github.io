import { describe, expect, it } from 'vitest';
import { UNIT_TYPES, type UnitType } from '../data/dongs';
import { DONGS, findUnit } from './model';
import {
  canStand,
  interiorFrame,
  isFree,
  mirrorPlan,
  PLAN_INFO,
  PLANS,
  planToWorld,
  spawnPoint,
  worldToPlan,
  type UnitPlan,
} from './unitInterior';

const TYPES = Object.keys(UNIT_TYPES) as UnitType[];

/** 시작점에서 격자로 이어진 이동 가능 면적 (㎡) */
function reachableArea(p: UnitPlan, start: [number, number]): number {
  const c = p.grid.cell;
  const rows = p.grid.rows;
  const seen = new Set<string>();
  const q: [number, number][] = [[Math.floor((start[0] + p.width / 2) / c), Math.floor(start[1] / c)]];
  while (q.length) {
    const [i, j] = q.pop()!;
    const k = `${i},${j}`;
    if (seen.has(k) || rows[j]?.[i] !== '1') continue;
    seen.add(k);
    q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return seen.size * c * c;
}

describe('주택형 평면 (확장형)', () => {
  it('다섯 주택형의 축척이 서로 ±3% 안에서 일치 (같은 축척 도면 → 발코니 판독 검증)', () => {
    expect(PLAN_INFO.scaleSpread).toBeLessThan(0.03);
  });

  it.each(TYPES)('%s: 벽·창·격자가 있고 시작점에 설 수 있음', (t) => {
    const p = PLANS[t];
    expect(p.walls.length).toBeGreaterThan(20);
    expect(p.windows.length).toBeGreaterThanOrEqual(5);
    const s = spawnPoint(p);
    expect(canStand(p, s[0], s[1])).toBe(true);
    // 벽 두께 15~25 cm (철근콘크리트 벽으로 그럴듯한 범위 → 축척 교차 확인)
    expect(p.wallThickness).toBeGreaterThan(0.15);
    expect(p.wallThickness).toBeLessThan(0.25);
  });

  it.each(TYPES)('%s: 시작점에서 걸어서 닿는 면적이 전용면적의 55~110%', (t) => {
    const p = PLANS[t];
    const a = reachableArea(p, spawnPoint(p));
    const ex = UNIT_TYPES[t].exclusiveArea;
    expect(a / ex).toBeGreaterThan(0.55);
    expect(a / ex).toBeLessThan(1.1);
  });

  it('좌우 반전 두 번 = 원래', () => {
    const p = PLANS['84'];
    const m = mirrorPlan(mirrorPlan(p));
    expect(m.walls).toEqual(p.walls);
    expect(m.grid.rows).toEqual(p.grid.rows);
    const s = spawnPoint(p);
    expect(isFree(mirrorPlan(p), -s[0], s[1])).toBe(isFree(p, s[0], s[1]));
  });
});

describe('세대 내부 배치', () => {
  const d = DONGS.find((x) => x.id === 101)!;
  const u = findUnit({ dong: 101, ho: 1003 })!;
  const fr = interiorFrame(d, u)!;

  it('u·v 축은 수직 단위벡터, v = 건물 안쪽(향의 반대)', () => {
    expect(Math.hypot(...fr.uDir)).toBeCloseTo(1, 6);
    expect(fr.uDir[0] * fr.vDir[0] + fr.uDir[1] * fr.vDir[1]).toBeCloseTo(0, 6);
    expect(fr.vDir[1]).toBeLessThan(-0.9); // 101동은 남향 → 안쪽은 북(−z)
  });

  it('평면 ↔ 장면 좌표 왕복', () => {
    const w = planToWorld(fr, 2.5, 4);
    const [pu, pv] = worldToPlan(fr, w[0], w[1]);
    expect(pu).toBeCloseTo(2.5, 6);
    expect(pv).toBeCloseTo(4, 6);
  });

  it('84㎡ 평면 폭(축척 추정)이 101동(84㎡ 4개 라인) 외곽선 길이의 1/4과 ±15% 안', () => {
    const xs = d.footprint.map((p) => p[0]);
    const perLine = (Math.max(...xs) - Math.min(...xs)) / 4;
    expect(Math.abs(PLANS['84'].width / perLine - 1)).toBeLessThan(0.15);
  });

  it('모든 세대에 내부 배치가 만들어짐', () => {
    for (const dd of DONGS) for (const uu of dd.units) expect(interiorFrame(dd, uu), `${dd.id}-${uu.ho}`).not.toBeNull();
  });
});
