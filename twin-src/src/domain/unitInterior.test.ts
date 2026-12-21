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

describe('욕실 설비 (평면도 판독)', () => {
  it('주택형마다 변기·세면대·욕조가 있고 크기가 그럴듯함', () => {
    for (const t of TYPES) {
      const p = PLANS[t];
      const kinds = p.fixtures.map((f) => f.kind);
      expect(kinds, t).toContain('toilet');
      expect(kinds, t).toContain('basin');
      expect(kinds, t).toContain('bathtub');
      for (const f of p.fixtures.filter((f) => ['toilet', 'basin', 'bathtub'].includes(f.kind))) {
        const [u0, v0, u1, v1] = f.box;
        const w = u1 - u0;
        const d = v1 - v0;
        expect(Math.min(w, d), `${t} ${f.kind}`).toBeGreaterThan(0.3);
        expect(Math.max(w, d), `${t} ${f.kind}`).toBeLessThan(f.kind === 'bathtub' ? 1.8 : 0.85);
        // 설비 자리는 걸어 들어갈 수 없음
        expect(isFree(p, (u0 + u1) / 2, (v0 + v1) / 2), `${t} ${f.kind}`).toBe(false);
      }
    }
  });

  it('주방: 조리대·개수대·쿡탑이 있고, 개수대·쿡탑은 조리대 위', () => {
    const inside = (a: number[], b: number[]) => a[0] >= b[0] - 0.05 && a[1] >= b[1] - 0.05 && a[2] <= b[2] + 0.05 && a[3] <= b[3] + 0.05;
    for (const t of TYPES) {
      const p = PLANS[t];
      const counters = p.fixtures.filter((f) => f.kind === 'counter');
      expect(counters.length, t).toBeGreaterThan(0);
      for (const kind of ['sink', 'cooktop'] as const) {
        const f = p.fixtures.filter((x) => x.kind === kind);
        expect(f.length, `${t} ${kind}`).toBe(1);
        expect(counters.some((c) => inside(f[0].box, c.box)), `${t} ${kind}`).toBe(true);
      }
      for (const c of counters) {
        const [u0, v0, u1, v1] = c.box;
        expect(Math.min(u1 - u0, v1 - v0), `${t} 조리대 깊이`).toBeGreaterThan(0.55);
        expect(Math.min(u1 - u0, v1 - v0), `${t} 조리대 깊이`).toBeLessThan(0.8);
        expect(isFree(p, (u0 + u1) / 2, (v0 + v1) / 2), `${t} 조리대`).toBe(false);
      }
      // 59A 외에는 아일랜드·반도형 식탁
      expect(p.fixtures.some((f) => f.kind === 'island'), t).toBe(t !== '59A');
    }
  });

  it('좌우 반전 시 설비 위치·붙은 벽도 반전', () => {
    const p = PLANS['84'];
    const m = mirrorPlan(p);
    p.fixtures.forEach((f, i) => {
      const g = m.fixtures[i];
      expect(g.box[0]).toBeCloseTo(-f.box[2]);
      expect(g.box[2]).toBeCloseTo(-f.box[0]);
      expect(g.wall).toBe(f.wall === '+u' ? '-u' : f.wall === '-u' ? '+u' : f.wall);
    });
    expect(mirrorPlan(m).fixtures).toEqual(p.fixtures);
  });
});

describe('현관문 (평면도 판독)', () => {
  it('주택형마다 문 하나, 폭 0.8~1.5 m, 창과 겹치지 않고, 안쪽 공간과 맞닿음', () => {
    for (const t of TYPES) {
      const p = PLANS[t];
      expect(p.doors.length, t).toBe(1);
      const [u0, v0, u1, v1] = p.doors[0].box;
      const len = Math.max(u1 - u0, v1 - v0);
      expect(len, t).toBeGreaterThan(0.8);
      expect(len, t).toBeLessThan(1.5);
      for (const w of p.windows) expect(w[0] < u1 && w[2] > u0 && w[1] < v1 && w[3] > v0, `${t} 창과 겹침`).toBe(false);
      const alongU = u1 - u0 >= v1 - v0;
      const cu = (u0 + u1) / 2;
      const cv = (v0 + v1) / 2;
      const d = 0.45;
      const sides = alongU ? [isFree(p, cu, cv + d), isFree(p, cu, cv - d)] : [isFree(p, cu + d, cv), isFree(p, cu - d, cv)];
      expect(sides.filter(Boolean).length, `${t} 한쪽만 집 안`).toBe(1);
    }
  });

  it('현관 공간 이름', () => {
    for (const t of ['59B', '74', '84'] as const) expect(PLANS[t].rooms.some((r) => r.name === '현관'), t).toBe(true);
  });

  it('좌우 반전 시 문 위치·경첩도 반전', () => {
    const p = PLANS['84'];
    const m = mirrorPlan(p);
    expect(m.doors[0].box[0]).toBeCloseTo(-p.doors[0].box[2]);
    expect(m.doors[0].hinge).toBe(p.doors[0].hinge === '-u' ? '+u' : '-u');
  });
});

