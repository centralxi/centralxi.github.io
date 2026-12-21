import { describe, expect, it } from 'vitest';
import { formatHash, parseHash } from './urlState';

describe('주소 해시', () => {
  it('왕복', () => {
    const s = { view: 'sun' as const, date: '2026-12-21', minutes: 600, unit: { dong: 101, ho: 1003 }, dong: 101, inside: true, mirrored: true };
    expect(formatHash(s)).toBe('#v=sun&d=2026-12-21&t=600&u=3201-1003&in=1&m=1');
    expect(parseHash(formatHash(s))).toEqual(s);
  });
  it('동만 고른 상태', () => {
    expect(formatHash({ dong: 105 })).toBe('#dong=3205');
    expect(parseHash('#dong=3205')).toEqual({ dong: 105 });
    expect(parseHash('#dong=105')).toEqual({ dong: 105 });
  });
  it('기본 상태는 빈 해시', () => {
    expect(formatHash({ view: 'mass' })).toBe('');
  });
  it('잘못된 값은 무시', () => {
    expect(parseHash('#v=xx&d=2026-13-45&t=9999&u=3299-101&dong=999')).toEqual({});
    expect(parseHash('#u=3201-9999')).toEqual({}); // 없는 호
    expect(parseHash('#in=1')).toEqual({}); // 세대 없이 내부 불가
  });
});

describe('단지 산책 주소', () => {
  it('#walk=번호 읽고 쓰기, 범위 밖은 무시', () => {
    expect(parseHash('#walk=1').walk).toBe(1);
    expect(parseHash('#walk=3').walk).toBe(3);
    expect(parseHash('#walk=0').walk).toBeUndefined();
    expect(parseHash('#walk=99').walk).toBeUndefined();
    expect(parseHash('#walk=abc').walk).toBeUndefined();
    expect(formatHash({ walk: 2 })).toBe('#walk=2');
    expect(parseHash(formatHash({ walk: 5, date: '2026-12-21' }))).toMatchObject({ walk: 5, date: '2026-12-21' });
  });
});
