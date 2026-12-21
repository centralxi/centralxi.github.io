import { describe, expect, it } from 'vitest';
import facilities from '../data/facilities.json';
import { COMPLEX_BOUNDARY, DONGS, type XZ } from '../domain/model';
import { inside } from './Environment';

describe('단지 시설 (배치도 판독)', () => {
  const spots = facilities.spots as unknown as { kind: string; label: string; center: XZ; size: [number, number] }[];
  it('놀이터 3·운동시설 4·휴게소 3, 모두 단지 경계 안이고 동 외곽선 밖', () => {
    const count = (k: string) => spots.filter((s) => s.kind === k).length;
    expect([count('playground'), count('fitness'), count('rest')]).toEqual([3, 4, 3]);
    for (const s of spots) {
      expect(inside(s.center[0], s.center[1], COMPLEX_BOUNDARY), s.label).toBe(true);
      for (const d of DONGS) expect(inside(s.center[0], s.center[1], d.footprint), `${s.label} ↔ ${d.name}`).toBe(false);
      expect(Math.max(...s.size)).toBeLessThan(35);
    }
  });
  it('연못·중앙광장은 단지 안 (108·110동 서쪽 사이)', () => {
    for (const a of facilities.areas.filter((a) => a.kind !== 'paved')) {
      const c = a.ring.reduce((s, p) => [s[0] + p[0] / a.ring.length, s[1] + p[1] / a.ring.length], [0, 0]);
      expect(inside(c[0], c[1], COMPLEX_BOUNDARY), a.label).toBe(true);
    }
  });
});
