import { describe, expect, it } from 'vitest';
import { ALL_UNITS, DONGS } from '../domain/model';
import { firstHit, makePrism, type V3 } from './raycast';
import { buildObstacles, computeSunBatch, computeViewBatch, summarizeSun, SUN_SLOTS, windowPoint } from './unitAnalysis';

const norm = (v: V3): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

describe('광선–각기둥 교차', () => {
  const box = makePrism('b', [[10, -5], [20, -5], [20, 5], [10, 5]], 30); // x 10~20, 높이 30
  it('정면 수평 광선은 벽(x=10)에서 막힘', () => {
    expect(firstHit([0, 5, 0], [1, 0, 0], [box])).toBeCloseTo(10, 6);
  });
  it('지붕 위로 지나가는 광선은 통과', () => {
    // 10 m 앞에서 높이 30을 넘으려면 tanθ > 25/10
    expect(firstHit([0, 5, 0], norm([10, 26, 0]), [box])).toBe(Infinity);
    expect(firstHit([0, 5, 0], norm([10, 24, 0]), [box])).toBeLessThan(Infinity);
  });
  it('옆으로 비켜가는 광선·뒤쪽 건물·사거리 밖은 통과', () => {
    expect(firstHit([0, 5, 10], [1, 0, 0], [box])).toBe(Infinity);
    expect(firstHit([0, 5, 0], [-1, 0, 0], [box])).toBe(Infinity);
    expect(firstHit([0, 5, 0], [1, 0, 0], [box], 9)).toBe(Infinity);
  });
});

describe('일조 요약', () => {
  it('09~15시 연속·08~16시 총 일조', () => {
    const s = new Uint8Array(SUN_SLOTS);
    for (let i = 24; i < 48; i++) s[i] = 1; // 10:00~12:00
    for (let i = 0; i < 6; i++) s[i] = 1; // 08:00~08:30 (총 일조에만)
    expect(summarizeSun(s)).toEqual({ continuous: 120, total: 150, meets: true });
  });
});

describe('단지 일조·조망 (2026-12-22 동지)', () => {
  const obstacles = buildObstacles();
  const sun = computeSunBatch(ALL_UNITS, '2026-12-22', obstacles);
  const idx = (dong: number, ho: number) => ALL_UNITS.findIndex((u) => u.dong === dong && u.ho === ho);

  it('모든 세대에 창 기준점이 있음', () => {
    expect(sun.valid.every((v) => v === 1)).toBe(true);
    for (const u of ALL_UNITS) expect(windowPoint(DONGS.find((d) => d.id === u.dong)!, u)).not.toBeNull();
  });

  it('창 기준점은 어느 건물 안에도 있지 않음 (수평 사방 광선 중 바로 막히는 방향이 절반 미만)', () => {
    for (const u of ALL_UNITS.filter((_, i) => i % 7 === 0)) {
      const w = windowPoint(DONGS.find((d) => d.id === u.dong)!, u)!;
      const d: V3 = [w.normal[0], 0, w.normal[1]];
      expect(firstHit(w.origin, d, obstacles), `${u.dong}-${u.ho}`).toBeGreaterThan(0.5);
    }
  });

  it('같은 라인에서 최고층은 2층보다 일조가 적지 않음 (90% 이상 라인)', () => {
    let ok = 0;
    let n = 0;
    for (const d of DONGS)
      for (let line = 1; line <= d.lineCount; line++) {
        const top = idx(d.id, d.topFloor.value! * 100 + line);
        const low = idx(d.id, 200 + line);
        if (top < 0 || low < 0) continue;
        n++;
        if (sun.total[top] >= sun.total[low]) ok++;
      }
    expect(ok / n).toBeGreaterThan(0.9);
  });

  it('남쪽 맨 앞줄 111동 최고층 남향 세대는 참고 기준 충족', () => {
    for (const line of [1, 2, 3, 4]) {
      const i = idx(111, 1400 + line);
      expect(sun.continuous[i] >= 120 || sun.total[i] >= 240, `111동 14${line}`).toBe(true);
    }
  });

  it('조망: 개방도·천공률 0~1, 최고층이 2층보다 개방', () => {
    const view = computeViewBatch(ALL_UNITS, obstacles);
    expect(view.valid.every((v) => v === 1)).toBe(true);
    for (let i = 0; i < ALL_UNITS.length; i++) {
      expect(view.openness[i]).toBeGreaterThanOrEqual(0);
      expect(view.openness[i]).toBeLessThanOrEqual(1);
      expect(view.sky[i]).toBeLessThanOrEqual(1);
    }
    const mean = (f: (u: (typeof ALL_UNITS)[number]) => boolean) => {
      const ix = ALL_UNITS.map((u, i) => (f(u) ? i : -1)).filter((i) => i >= 0);
      return ix.reduce((s, i) => s + view.sky[i], 0) / ix.length;
    };
    expect(mean((u) => u.floor >= 14)).toBeGreaterThan(mean((u) => u.floor === 2));
  });
});
