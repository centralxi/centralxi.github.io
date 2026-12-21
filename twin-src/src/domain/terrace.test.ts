import { describe, expect, it } from 'vitest';
import { DONGS } from './model';
import { groundAt, onUpper, STEP_LINE, TERRACE_STEP, UPPER_RING } from './terrace';

describe('지면 두 단', () => {
  it('배치도로 그은 단차선이 건축물대장과 맞음: 지하 1개 층 동(3205~3210)은 낮은 단, 지하 2개 층 동은 높은 단', () => {
    for (const d of DONGS) {
      const low = d.basementFloors.value === 1;
      // 외곽선의 모든 꼭짓점이 같은 단에 있어야 함 (동이 단차선에 걸치지 않음)
      for (const [x, z] of d.footprint) expect(onUpper(x, z), `${d.registerName.value} (${x.toFixed(0)}, ${z.toFixed(0)})`).toBe(!low);
    }
    expect(DONGS.filter((d) => d.basementFloors.value === 1).map((d) => d.id)).toEqual([105, 106, 107, 108, 109, 110]);
  });

  it('단차선은 북→남으로 이어지고, 높은 단 외곽선은 닫힌 하나의 다각형', () => {
    for (let i = 1; i < STEP_LINE.length; i++) expect(STEP_LINE[i][1]).toBeGreaterThan(STEP_LINE[i - 1][1]);
    expect(UPPER_RING.length).toBeGreaterThan(20);
    expect(groundAt(40, 0)).toBe(TERRACE_STEP); // 3218동 근처
    expect(groundAt(-35, 8)).toBe(0); // 중앙광장
    expect(groundAt(2000, 0)).toBe(0); // 단지 밖
  });
});
