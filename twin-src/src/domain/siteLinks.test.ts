import { describe, expect, it } from 'vitest';
import { UNIT_TYPES, type UnitType } from '../data/dongs';
import { findUnit, parseUnitQuery } from './model';
import { arrangePage, sitePath, TYPE_REPRESENTATIVE } from './siteLinks';
import { parseHash } from '../ui/urlState';

describe('사이트 연동 주소', () => {
  it('주택형 대표 세대는 실제로 그 주택형', () => {
    for (const t of Object.keys(UNIT_TYPES) as UnitType[]) {
      const ref = parseUnitQuery(TYPE_REPRESENTATIVE[t]);
      expect(ref && findUnit(ref)?.type, t).toBe(t);
    }
  });
  it('배치도 탭: 101~103 → 1, 113~116 → 5, 119 → 6', () => {
    expect(arrangePage(101)).toBe('/complex/arrange.html#tabcon1');
    expect(arrangePage(116)).toBe('/complex/arrange.html#tabcon5');
    expect(arrangePage(119)).toBe('/complex/arrange.html#tabcon6');
  });
  it('출처 location에서 경로만', () => {
    expect(sitePath('/complex/arrange.html (images/wj_arrange_img.jpg)')).toBe('/complex/arrange.html');
    expect(sitePath('https://example.org')).toBeNull();
    expect(sitePath('/download/wj_gonggo.pdf')).toBe('/download/wj_gonggo.pdf');
    expect(sitePath('/images/wj_eyeview_img.jpg (투시도)')).toBe('/images/wj_eyeview_img.jpg');
  });
  it('#type=84 → 대표 세대 안으로, u가 있으면 u 우선', () => {
    const s = parseHash('#type=84');
    expect(s.inside).toBe(true);
    expect(s.unit && findUnit(s.unit)?.type).toBe('84');
    expect(parseHash('#type=99').unit).toBeUndefined();
    expect(parseHash('#type=84&u=3214-402').inside).toBeUndefined();
  });
});
