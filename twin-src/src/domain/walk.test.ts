import type { XZ } from './model';
import { describe, expect, it } from 'vitest';
import facilities from '../data/facilities.json';
import { DONGS } from './model';
import { COMMUNITY_CENTER } from './communityCenter';
import { NORTH_RAMP, RAMP, stepLineX, TERRACE_STEP } from './terrace';
import { canStep, canWalk, NORTH_RAMP_LENGTH, PLAZA_VIEW, walkGround, WALK_PLACES } from './walk';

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
  const follow = (r: XZ[], stepSize = 0.1) => {
    for (let i = 1; i < r.length; i++) {
      const [ax, az] = r[i - 1];
      const [bx, bz] = r[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / stepSize));
      for (let k = 0; k < n; k++) {
        const p0: XZ = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n];
        const p1: XZ = [ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n];
        if (!canStep(p0[0], p0[1], p1[0], p1[1])) return `막힘 (${p1[0].toFixed(1)}, ${p1[1].toFixed(1)})`;
      }
    }
    return 'ok';
  };
  it('북쪽 경사로: 낮은 단 보행로 → 105동·104동 사이 굽은 경사로 → 높은 단, 휠체어 기울기, 거꾸로·빠른 걸음도', () => {
    const route: XZ[] = [[-26, -66], ...NORTH_RAMP.path, [12, -117.5]];
    expect(walkGround(...route[0])).toBe(0);
    expect(walkGround(...route[route.length - 1])).toBe(TERRACE_STEP);
    expect(follow(route)).toBe('ok');
    expect(follow([...route].reverse())).toBe('ok');
    expect(follow(route, 1.2)).toBe('ok'); // 빠른 걸음(4×·Shift)
    expect(NORTH_RAMP_LENGTH / TERRACE_STEP).toBeGreaterThanOrEqual(12);
    // 높은 중간 구간에서 옆(낮은 단)으로 뛰어내릴 수 없음
    expect(follow([[-7.5, -93], [-12, -93]])).not.toBe('ok');
  });
  it('남쪽 경사로: 낮은 단 보행로 → 서쪽 경사로 → 참 → 동쪽 경사로 → 높은 단, 휠체어 기울기, 거꾸로도', () => {
    const route: XZ[] = [
      [-9.5, 66], // 경사로 북쪽 낮은 단
      [-9.5, 105.5], // 서쪽 경사로 올라 참
      [-6, 105.5], // 참에서 동쪽 경사로로
      [-6, 72.5], // 동쪽 경사로 올라 북쪽 끝
      [-1, 72.5], // 동쪽 높은 단으로
    ];
    expect(walkGround(...route[0])).toBe(0);
    expect(walkGround(...route[4])).toBe(TERRACE_STEP);
    expect(follow(route)).toBe('ok');
    expect(follow([...route].reverse())).toBe('ok');
    // 기울기: 한 경사로가 단차 절반을 오르는 길이 ≥ 12배
    expect((RAMP.zL - RAMP.z0) / (TERRACE_STEP / 2)).toBeGreaterThanOrEqual(12);
    // 칸막이·옆면으로는 못 건넘: 서쪽 경사로 중간에서 동쪽 경사로로, 서쪽 경사로에서 서쪽 낮은 단으로
    expect(follow([[-9.5, 85], [-6, 85]])).not.toBe('ok');
    expect(follow([[-9.5, 95], [-14, 95]])).not.toBe('ok');
  });

  it('경사로 밖 옹벽은 넘을 수 없음 (북쪽·남쪽 모두)', () => {
    expect(walkAcross(-85, stepLineX(-85) - 5, stepLineX(-85) + 5)).toBe(false);
    const z = 120; // 남쪽 띠 (중학교 쪽)
    expect(walkAcross(z, stepLineX(z) - 15, stepLineX(z) + 20)).toBe(false);
  });
  it('출발 장소의 눈높이는 그 자리 지면 위', () => {
    for (const p of WALK_PLACES) expect([0, TERRACE_STEP]).toContain(walkGround(p.at[0], p.at[1]));
    expect(walkGround(PLAZA_VIEW.at[0], PLAZA_VIEW.at[1])).toBe(0);
  });
});
