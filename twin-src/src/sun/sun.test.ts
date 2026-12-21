import { describe, expect, it } from 'vitest';
import { createProjection } from '../geo/projection';
import { dayTimes, formatMinutes, kstToDate, sunState } from './sun';

const AT = { lat: 37.4729, lon: 127.1392 };

describe('태양 위치', () => {
  it('KST 변환', () => {
    expect(kstToDate('2026-06-21', 9 * 60).toISOString()).toBe('2026-06-21T00:00:00.000Z');
  });

  it('하지 남중고도 ≈ 90 − 위도 + 23.44', () => {
    const t = dayTimes('2026-06-21', AT);
    const s = sunState(kstToDate('2026-06-21', t.solarNoon), AT);
    expect(s.altitude).toBeCloseTo(90 - AT.lat + 23.44, 0);
    expect(s.azimuth).toBeCloseTo(180, -1);
  });

  it('동지 남중고도 ≈ 90 − 위도 − 23.44, 남쪽(+Z)을 향함', () => {
    const t = dayTimes('2026-12-21', AT);
    const s = sunState(kstToDate('2026-12-21', t.solarNoon), AT);
    expect(s.altitude).toBeCloseTo(90 - AT.lat - 23.44, 0);
    expect(s.direction[2]).toBeGreaterThan(0.8);
    expect(t.solarNoon).toBeGreaterThan(12 * 60 + 20); // 동경 135° 표준시 → 남중 12시 30분 무렵
  });

  it('오전엔 동쪽(+X), 오후엔 서쪽(−X)', () => {
    expect(sunState(kstToDate('2026-03-20', 9 * 60), AT).direction[0]).toBeGreaterThan(0);
    expect(sunState(kstToDate('2026-03-20', 16 * 60), AT).direction[0]).toBeLessThan(0);
  });
});

describe('좌표 변환', () => {
  it('왕복 변환과 축 방향', () => {
    const p = createProjection(AT);
    const [x, z] = p.toLocal(AT.lon + 0.001, AT.lat + 0.001);
    expect(x).toBeCloseTo(88.3, 0); // 동쪽 0.001° ≈ 88 m
    expect(z).toBeCloseTo(-111.3, 0); // 북쪽 = −Z
    const back = p.toLatLon(x, z);
    expect(back.lat).toBeCloseTo(AT.lat + 0.001, 9);
    expect(back.lon).toBeCloseTo(AT.lon + 0.001, 9);
  });
});

describe('시각 표시', () => {
  it('분을 먼저 반올림해 "HH:60"이 나오지 않음', () => {
    expect(formatMinutes(59.6)).toBe('01:00');
    expect(formatMinutes(892)).toBe('14:52');
    expect(formatMinutes(1439.7)).toBe('00:00');
    expect(formatMinutes(0)).toBe('00:00');
  });
});
