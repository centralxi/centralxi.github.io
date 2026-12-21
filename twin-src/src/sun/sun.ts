// SunCalc v2 래퍼. SunCalc v2: 각도 단위 = 도, 방위각 = 북쪽 기준 시계방향.
import { getPosition, getTimes } from 'suncalc';
import type { LatLon } from '../geo/projection';

export const KST_OFFSET_MIN = 9 * 60;

/** 'YYYY-MM-DD' + 자정 이후 분(KST) → UTC 시각 */
export function kstToDate(ymd: string, minutes: number): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, minutes - KST_OFFSET_MIN));
}

/** UTC 시각 → KST 자정 이후 분 */
export function dateToKstMinutes(date: Date): number {
  return (((date.getUTCHours() * 60 + date.getUTCMinutes() + KST_OFFSET_MIN) % 1440) + 1440) % 1440;
}

export interface SunState {
  altitude: number; // 도
  azimuth: number; // 도, 북=0 시계방향
  /** 장면 좌표계(X=동, Y=위, Z=남)에서 태양을 향하는 단위 벡터 */
  direction: [number, number, number];
  isUp: boolean;
}

export function sunState(date: Date, at: LatLon): SunState {
  const { altitude, azimuth } = getPosition(date, at.lat, at.lon);
  const alt = (altitude * Math.PI) / 180;
  const az = (azimuth * Math.PI) / 180;
  const east = Math.sin(az) * Math.cos(alt);
  const north = Math.cos(az) * Math.cos(alt);
  return { altitude, azimuth, direction: [east, Math.sin(alt), -north], isUp: altitude > 0 };
}

export interface DayTimes {
  sunrise: number | null; // KST 분
  sunset: number | null;
  solarNoon: number;
}

export function dayTimes(ymd: string, at: LatLon): DayTimes {
  const t = getTimes(kstToDate(ymd, 12 * 60), at.lat, at.lon, 0, KST_OFFSET_MIN);
  return {
    sunrise: t.sunrise ? dateToKstMinutes(t.sunrise) : null,
    sunset: t.sunset ? dateToKstMinutes(t.sunset) : null,
    solarNoon: dateToKstMinutes(t.solarNoon),
  };
}

export function formatMinutes(min: number): string {
  // 먼저 분 단위로 반올림해야 59.6분이 "00:60"이 아니라 "01:00"이 된다
  const total = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
