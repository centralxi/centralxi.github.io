import { TERRACE_STEP } from './terraceStep';
import { describe, expect, it } from 'vitest';
import { DONGS, findUnit, parseUnitQuery, placeUnit } from './model';
import { dir8 } from './unitGeometry';

describe('라인 영역 (배치도 라인 위치 → 외곽선 분할)', () => {
  it('19개 동 모두 라인 수만큼 영역이 있고, 각 영역은 30㎡ 이상', () => {
    for (const d of DONGS) {
      expect(d.cells, d.name).not.toBeNull();
      expect(d.cells!.length, d.name).toBe(d.lineCount);
      for (const c of d.cells!) expect(c.area, `${d.name} ${c.line}라인`).toBeGreaterThan(30);
    }
  });

  it('라인 영역 합 = 외곽선 면적 (빈틈·겹침 없음, ±1%)', () => {
    for (const d of DONGS) {
      const sum = d.cells!.reduce((s, c) => s + c.area, 0);
      expect(Math.abs(sum - d.footprintArea) / d.footprintArea, d.name).toBeLessThan(0.01);
    }
  });

  it('남향 판상동(101·104·116동) 라인은 남쪽 계열(135~225°)', () => {
    for (const id of [101, 104, 116]) {
      for (const c of DONGS.find((d) => d.id === id)!.cells!) {
        expect(c.aspect.value!, `${id}동 ${c.line}라인`).toBeGreaterThan(135);
        expect(c.aspect.value!, `${id}동 ${c.line}라인`).toBeLessThan(225);
      }
    }
  });

  it('113동(남북으로 긴 동) 가운데 라인(2·3)은 동·서 계열', () => {
    for (const c of DONGS.find((d) => d.id === 113)!.cells!.filter((c) => c.line === 2 || c.line === 3))
      expect(['동', '서']).toContain(dir8(c.aspect.value!));
  });

  it('끝 세대도 남쪽 정면이 있으면 남향 (103동 1·4라인, 101동 1·4라인)', () => {
    for (const id of [101, 103])
      for (const c of DONGS.find((d) => d.id === id)!.cells!.filter((c) => c.line === 1 || c.line === 4))
        expect(dir8(c.aspect.value!), `${id}동 ${c.line}라인`).toBe('남');
  });
});

describe('호수 검색', () => {
  it('대장 명칭·분양 번호 모두 해석', () => {
    expect(parseUnitQuery('3201-1501')).toEqual({ dong: 101, ho: 1501 });
    expect(parseUnitQuery('3219동 204호')).toEqual({ dong: 119, ho: 204 });
    expect(parseUnitQuery('101동 1501호')).toEqual({ dong: 101, ho: 1501 });
    expect(parseUnitQuery('117 106')).toEqual({ dong: 117, ho: 106 });
  });

  it('없는 동·형식 오류는 null, 없는 호수는 findUnit undefined', () => {
    expect(parseUnitQuery('3220-101')).toBeNull();
    expect(parseUnitQuery('abc')).toBeNull();
    expect(findUnit({ dong: 111, ho: 1501 })).toBeUndefined(); // 111동은 14층
    expect(findUnit({ dong: 102, ho: 101 })).toBeUndefined(); // 1층 부대시설
  });

  it('배치: 층 높이 구간과 중심 (높은 단 동은 단차만큼 위에서 시작)', () => {
    const d = DONGS.find((x) => x.id === 101)!;
    const p = placeUnit(d, 15, 1)!;
    expect(d.baseY.value).toBe(TERRACE_STEP);
    expect(p.yTop).toBeCloseTo(TERRACE_STEP + 43.25, 2);
    expect(p.yBottom).toBeCloseTo(TERRACE_STEP + 43.25 - 43.25 / 15, 2);
    const w = DONGS.find((x) => x.id === 108)!;
    expect(w.baseY.value).toBe(0);
    expect(placeUnit(w, 1, 1)!.yBottom).toBe(0);
  });
});
