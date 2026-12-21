import { WALK_PLACES } from '../domain/walk';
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
  it('#walk=이름 읽기: 장소마다 이름이 하나씩, 예전 번호와 같은 자리', () => {
    const slugs = WALK_PLACES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z]+(-\d+)?$/);
    expect(parseHash('#walk=plaza').walk).toBe(1);
    expect(parseHash('#walk=perspective').walk).toBe(13); // 분양 투시도 링크가 예전에 쓰던 번호
    expect(parseHash('#walk=nowhere').walk).toBeUndefined();
    WALK_PLACES.forEach((_, i) => expect(parseHash(formatHash({ walk: i + 1 })).walk).toBe(i + 1));
  });

  it('#walk=번호 읽고 쓰기, 범위 밖은 무시', () => {
    expect(parseHash('#walk=1').walk).toBe(1);
    expect(parseHash('#walk=3').walk).toBe(3);
    expect(parseHash('#walk=0').walk).toBeUndefined();
    expect(parseHash('#walk=99').walk).toBeUndefined();
    expect(parseHash('#walk=abc').walk).toBeUndefined();
    expect(formatHash({ walk: 2 })).toBe('#walk=gate');
    expect(formatHash({ walk: 1 })).toBe('#walk=plaza');
    expect(parseHash(formatHash({ walk: 5, date: '2026-12-21' }))).toMatchObject({ walk: 5, date: '2026-12-21' });
  });
});

describe('카메라 시점 주소', () => {
  it('#cam=x,y,z,tx,ty,tz 읽기, 형식이 틀리거나 너무 멀면 무시, 주소에는 다시 쓰지 않음', () => {
    const s = parseHash('#cam=-600,450,700,-20,0,10&d=2026-04-15');
    expect(s.cam).toEqual({ pos: [-600, 450, 700], target: [-20, 0, 10] });
    expect(formatHash(s)).toBe('#d=2026-04-15');
    expect(parseHash('#cam=1,2,3').cam).toBeUndefined();
    expect(parseHash('#cam=1,2,3,4,5,x').cam).toBeUndefined();
    expect(parseHash('#cam=9000,0,0,0,0,0').cam).toBeUndefined();
  });
});
