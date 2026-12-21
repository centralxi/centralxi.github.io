import { describe, expect, it } from 'vitest';
import facilities from '../data/facilities.json';
import { DONGS } from './model';
import { canWalk, WALK_PLACES } from './walk';

describe('단지 산책', () => {
  it('출발 장소는 모두 걸을 수 있는 자리이고 이름이 겹치지 않음', () => {
    expect(WALK_PLACES.length).toBe(12);
    for (const p of WALK_PLACES) expect(canWalk(p.at[0], p.at[1]), p.label).toBe(true);
    expect(new Set(WALK_PLACES.map((p) => p.label)).size).toBe(WALK_PLACES.length);
  });

  it('동 안·연못 안·멀리 바깥은 못 감', () => {
    // 외곽선 변의 가운데(벽 위) — ㄱ자 동은 중심점이 바깥일 수 있어 변을 씀
    for (const d of DONGS)
      d.footprint.forEach((a, i) => {
        const b = d.footprint[(i + 1) % d.footprint.length];
        expect(canWalk((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), d.name).toBe(false);
      });
    const pond = facilities.areas.find((a) => a.kind === 'pond')!;
    const c = pond.ring.reduce((s, p) => [s[0] + p[0] / pond.ring.length, s[1] + p[1] / pond.ring.length], [0, 0]);
    expect(canWalk(c[0], c[1])).toBe(false);
    expect(canWalk(2000, 0)).toBe(false);
  });

  it('시설 쪽을 바라보고 섬', () => {
    const spot = facilities.spots[0];
    const p = WALK_PLACES.find((w) => w.label.startsWith(spot.label))!;
    const want = Math.atan2(spot.center[0] - p.at[0], -(spot.center[1] - p.at[1]));
    expect(Math.abs(Math.atan2(Math.sin(p.heading - want), Math.cos(p.heading - want)))).toBeLessThan(1e-6);
  });
});
