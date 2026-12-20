import { describe, expect, it } from 'vitest';
import { UNIT_TYPES, type UnitType } from '../data/dongs';
import { ALL_UNITS, DONGS, findUnit } from '../domain/model';
import { PLANS } from '../domain/unitInterior';
import { firstHit, makePrism } from './raycast';
import { analyzedRooms, computeRoomSunBatch, roomWindows } from './roomSun';
import { buildObstacles } from './unitAnalysis';

const TYPES = Object.keys(UNIT_TYPES) as UnitType[];

describe('건물 안에서 출발한 광선', () => {
  // ㄱ자: 가로 날개 x 0~30, z 0~10 / 세로 날개 x 20~30, z −20~0 (높이 40)
  const wingA = makePrism('a', [[0, 0], [30, 0], [30, 10], [0, 10]], 40);
  const lShape = makePrism('l', [[0, 0], [20, 0], [20, -20], [30, -20], [30, 10], [0, 10]], 40);
  it('자기 건물에서 처음 나가는 벽은 무시', () => {
    expect(firstHit([5, 3, 1], [0, 0, -1], [wingA])).toBe(Infinity);
  });
  it('ㄱ자 동의 다른 날개로 다시 들어가면 막힘', () => {
    // 가로 날개 북쪽 면 바로 안 (x 5, z 0.5)에서 북동쪽으로: z=0 면으로 나갔다가 세로 날개(x 20~30, z<0)에 다시 들어감
    const d = Math.SQRT1_2;
    const t = firstHit([5, 3, 0.5], [d, 0, -d], [lShape]);
    expect(t).toBeLessThan(Infinity);
    expect(t).toBeGreaterThan(10);
  });
  it('밖에서 출발하면 예전과 같음', () => {
    expect(firstHit([-5, 3, 5], [1, 0, 0], [wingA])).toBeCloseTo(5, 6);
  });
});

describe('평면 방 나누기 (추정)', () => {
  it.each(TYPES)('%s: 거실 하나, 방 하나 이상, 모두 바깥 창이 있음', (t) => {
    const rooms = analyzedRooms(t);
    expect(rooms.filter((r) => r.kind === '거실')).toHaveLength(1);
    expect(rooms.filter((r) => r.kind === '방').length).toBeGreaterThanOrEqual(2);
    const p = PLANS[t];
    for (const r of rooms) expect(r.windows.some((w) => p.windowInfo[w].normal), `${t} ${r.name}`).toBe(true);
    // 거실·방 합: 확장형은 확장한 발코니(서비스 면적, 전용 미포함)가 더해지므로 전용면적의 60~130%
    const sum = rooms.reduce((s, r) => s + r.area, 0);
    expect(sum).toBeLessThan(UNIT_TYPES[t].exclusiveArea * 1.3);
    expect(sum).toBeGreaterThan(UNIT_TYPES[t].exclusiveArea * 0.6);
  });

  it.each(TYPES)('%s: 창 바깥 방향 0.6 m 앞은 그 방이 아님', (t) => {
    const p = PLANS[t];
    p.windows.forEach(([u0, v0, u1, v1], i) => {
      const info = p.windowInfo[i];
      if (!info.normal) return;
      const u = (u0 + u1) / 2 + info.normal[0] * 0.6;
      const v = (v0 + v1) / 2 + info.normal[1] * 0.6;
      const row = p.roomGrid[Math.floor(v / p.grid.cell)];
      const id = row ? row.charCodeAt(Math.floor((u + p.width / 2) / p.grid.cell)) - 48 : 0;
      expect(id, `${t} 창 ${i}`).not.toBe(info.room);
    });
  });
});

describe('방별 일조 (2026-12-21)', () => {
  const ob = buildObstacles();
  const r = computeRoomSunBatch(ALL_UNITS, '2026-12-21', ob);

  it('모든 세대에 거실 결과가 있음', () => {
    expect(r.living.every((k) => k >= 0)).toBe(true);
  });

  it('창이 북쪽(북서~북동)으로만 난 방은 동지에 직사광이 거의 없음 (95% 이상 0분)', () => {
    const by = new Map(DONGS.map((d) => [d.id, d]));
    let n = 0;
    let zero = 0;
    ALL_UNITS.forEach((u, i) => {
      const ws = roomWindows(by.get(u.dong)!, u);
      for (let k = r.offsets[i]; k < r.offsets[i + 1]; k++) {
        const mine = ws.filter((w) => w.room === r.roomId[k]);
        if (!mine.length || !mine.every((w) => w.normal[1] < -0.7)) continue;
        n++;
        if (r.total[k] === 0) zero++;
      }
    });
    expect(n).toBeGreaterThan(100);
    expect(zero / n).toBeGreaterThan(0.95);
  });

  it('101동 최고층 남향 거실은 연속 4시간 이상', () => {
    for (const line of [1, 2, 3, 4]) {
      const i = ALL_UNITS.indexOf(findUnit({ dong: 101, ho: 1500 + line })!);
      expect(r.continuous[r.living[i]], `101동 15${line}`).toBeGreaterThanOrEqual(240);
    }
  });
});
