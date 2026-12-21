// 사이트 첫 화면(js/unit-query.js)과 3D 트윈(splitUnitQuery)이 같은 입력을 같게 나누는지
import { describe, expect, it } from 'vitest';
import siteSrc from '../../../js/unit-query.js?raw';
import { parseUnitQuery, splitUnitQuery } from './model';

const CASES: [string, { dong: number; ho: number } | null][] = [
  ['3201-1501', { dong: 3201, ho: 1501 }],
  ['3201 - 1501', { dong: 3201, ho: 1501 }],
  ['3219동 204호', { dong: 3219, ho: 204 }],
  ['3201동1501호', { dong: 3201, ho: 1501 }],
  ['101동 1501호', { dong: 101, ho: 1501 }],
  ['117 106', { dong: 117, ho: 106 }],
  ['  3205-803 ', { dong: 3205, ho: 803 }],
  ['1011501', { dong: 101, ho: 1501 }],
  ['101803', { dong: 101, ho: 803 }],
  ['32011501', { dong: 3201, ho: 1501 }],
  ['3205803', { dong: 3205, ho: 803 }],
  ['320-1501', { dong: 320, ho: 1501 }], // 동 번호 오타는 그대로 두어 부르는 쪽이 '없는 동'으로 거름 (예전 첫 화면은 3201-501로 바꿨음)
  ['abc', null],
  ['3201-1501 abc', null],
  ['동 1501', null],
];

const siteSplit = (() => {
  const window: { splitUnitQuery?: (s: string) => unknown } = {};
  new Function('window', siteSrc)(window);
  return window.splitUnitQuery!;
})();

describe('호수 입력 나누기 — 첫 화면과 3D 트윈이 같은 규칙', () => {
  it.each(CASES)('%s', (q, want) => {
    expect(splitUnitQuery(q)).toEqual(want);
    expect(siteSplit(q)).toEqual(want);
  });
  it('3D 트윈: 없는 동은 null, 붙여 쓴 입력도 찾음', () => {
    expect(parseUnitQuery('320-1501')).toBeNull();
    expect(parseUnitQuery('1011501')).toEqual({ dong: 101, ho: 1501 });
    expect(parseUnitQuery('32011501')).toEqual({ dong: 101, ho: 1501 });
  });
});
