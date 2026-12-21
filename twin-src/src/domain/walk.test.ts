import { describe, expect, it } from 'vitest';
import facilities from '../data/facilities.json';
import { DONGS } from './model';
import { COMMUNITY_CENTER } from './communityCenter';
import { stepLineX, TERRACE_STEP } from './terrace';
import { canStep, canWalk, PLAZA_VIEW, STAIR_RUN, STAIRS, walkGround, WALK_PLACES } from './walk';

describe('단지 산책', () => {
  it('출발 장소는 모두 걸을 수 있는 자리이고 이름이 겹치지 않음', () => {
    expect(WALK_PLACES.length).toBe(13);
    expect(WALK_PLACES[12].label).toContain('투시도');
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

  it('중앙광장 투시도 자리는 첫 출발 장소이고, 주민공동시설은 지나갈 수 없음', () => {
    expect(WALK_PLACES[0].label).toBe('중앙광장');
    expect(WALK_PLACES[0].at).toEqual(PLAZA_VIEW.at);
    const { front, back } = COMMUNITY_CENTER;
    expect(front.length).toBeGreaterThan(10);
    const i = Math.floor(front.length / 2);
    const mid = [(front[i][0] + back[i][0]) / 2, (front[i][1] + back[i][1]) / 2];
    expect(canWalk(mid[0], mid[1])).toBe(false);
    // 외벽은 광장(서쪽) 쪽에, 안쪽 선은 동쪽에
    expect(back[i][0]).toBeGreaterThan(front[i][0]);
  });
});

describe('두 단 걷기', () => {
  const walkAcross = (z: number, from: number, to: number) => {
    // z 고정, x를 from → to로 0.1 m씩: 한 걸음이라도 막히면 false
    const step = Math.sign(to - from) * 0.1;
    for (let x = from; Math.abs(x - to) > 0.1; x += step) if (!canStep(x, z, x + step, z)) return false;
    return true;
  };
  it('계단 세 곳 모두 낮은 단 ↔ 높은 단을 오갈 수 있고, 계단 끝에 턱이 없음', () => {
    for (const s of STAIRS) {
      const lx = stepLineX(s.z);
      expect(walkGround(lx - STAIR_RUN - 1, s.z)).toBe(0);
      expect(walkGround(lx + 1, s.z)).toBe(TERRACE_STEP);
      expect(walkAcross(s.z, lx - STAIR_RUN - 2, lx + 3), `z ${s.z} 오르기`).toBe(true);
      expect(walkAcross(s.z, lx + 3, lx - STAIR_RUN - 2), `z ${s.z} 내려가기`).toBe(true);
    }
  });
  it('빠른 걸음(한 번에 1 m 넘게)으로도 계단에 걸리지 않음', () => {
    for (const s of STAIRS) {
      const lx = stepLineX(s.z);
      for (let x = lx - STAIR_RUN - 2; x < lx + 1; x += 1.2) expect(canStep(x, s.z, x + 1.2, s.z), `z ${s.z} x ${x.toFixed(1)}`).toBe(true);
    }
  });
  it('계단 밖 옹벽은 넘을 수 없음', () => {
    const z = 120; // 남쪽 띠 (중학교 쪽)
    expect(walkAcross(z, stepLineX(z) - 15, stepLineX(z) + 20)).toBe(false);
  });
  it('출발 장소의 눈높이는 그 자리 지면 위', () => {
    for (const p of WALK_PLACES) expect([0, TERRACE_STEP]).toContain(walkGround(p.at[0], p.at[1]));
    expect(walkGround(PLAZA_VIEW.at[0], PLAZA_VIEW.at[1])).toBe(0);
  });
});
