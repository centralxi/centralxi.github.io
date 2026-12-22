import { useMemo } from 'react';
import { ORIGIN } from '../domain/model';
import { dayTimes, formatMinutes, type SunState } from '../sun/sun';
import { TERRAIN_CHECK_HEIGHT, terrainBlocks } from '../analysis/terrain';
import { SUN_SLOTS, SUN_START_MIN, SUN_STEP_MIN } from '../analysis/unitAnalysis';
import { Icon } from './Icon';

/** 고른 세대 창의 그날 직사광 (08~16시, 5분 칸) */
export interface SunTrack {
  label: string;
  slots: Uint8Array;
  /** 총 직사광 (분) */
  total: number;
}

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}` : `${min}분`);

/** 시각 막대의 바탕 띠: 밤(남색)·낮(옅은 금색), 고른 세대 창에 직사광이 드는 칸(진한 주황) */
function DayBand({ sunrise, sunset, track }: { sunrise: number | null; sunset: number | null; track: SunTrack | null }) {
  const x = (m: number) => (m / 1440) * 1000;
  return (
    <svg className="day-band" viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="dawn">
          <stop offset="0" stopColor="#56658a" />
          <stop offset="1" stopColor="#e3d3a2" />
        </linearGradient>
        <linearGradient id="dusk">
          <stop offset="0" stopColor="#e3d3a2" />
          <stop offset="1" stopColor="#56658a" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={1000} height={10} fill="#56658a" />
      {sunrise !== null && sunset !== null && (
        <>
          <rect x={x(sunrise)} y={0} width={x(sunset) - x(sunrise)} height={10} fill="#e3d3a2" />
          <rect x={x(sunrise - 60)} y={0} width={x(60)} height={10} fill="url(#dawn)" />
          <rect x={x(sunset)} y={0} width={x(60)} height={10} fill="url(#dusk)" />
        </>
      )}
      {track &&
        Array.from(track.slots, (v, i) =>
          v ? <rect key={i} x={x(SUN_START_MIN + i * SUN_STEP_MIN)} y={0} width={x(SUN_STEP_MIN) + 0.3} height={10} fill="#f08a1c" /> : null,
        )}
    </svg>
  );
}

const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

interface Props {
  date: string;
  minutes: number;
  playing: boolean;
  playSpeed: number;
  onPlaySpeed: (s: number) => void;
  sunTrack: SunTrack | null;
  sun: SunState;
  onDate: (d: string) => void;
  onMinutes: (m: number) => void;
  onPlaying: (p: boolean) => void;
}

const year = new Date().getFullYear();
const PRESETS = [
  { label: '동지', date: `${year}-12-21` },
  { label: '춘분', date: `${year}-03-20` },
  { label: '하지', date: `${year}-06-21` },
  { label: '추분', date: `${year}-09-23` },
];

const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const dirName = (az: number) => DIRS[Math.round(az / 45) % 8];

export function TimeControls({ date, minutes, playing, playSpeed, onPlaySpeed, sunTrack, sun, onDate, onMinutes, onPlaying }: Props) {
  const times = useMemo(() => dayTimes(date, ORIGIN), [date]);
  const preset = PRESETS.find((p) => p.date === date)?.date ?? '';
  const now = (() => {
    if (!sunTrack) return null;
    if (!sun.isUp) return '해 짐';
    const i = Math.floor((minutes - SUN_START_MIN) / SUN_STEP_MIN);
    if (i < 0 || i >= SUN_SLOTS) return '계산 범위(08~16시) 밖';
    return sunTrack.slots[i] ? '☀ 직사광' : '그늘';
  })();
  return (
    <section className="panel time" aria-label="날짜·시각">
      <div className="time-head">
        <button className="play" onClick={() => onPlaying(!playing)} aria-label={playing ? '일시정지' : '하루 재생'} title={playing ? '일시정지' : '하루 재생'}>
          <Icon name={playing ? 'pause' : 'play'} size={26} />
        </button>
        <div className="when">
          <span className="clock">{formatMinutes(minutes)}</span>
          <span className="date-line">
            <input type="date" value={date} onChange={(e) => e.target.value && onDate(e.target.value)} aria-label="날짜" />
            <select value={preset} onChange={(e) => e.target.value && onDate(e.target.value)} aria-label="절기로 날짜 고르기">
              <option value="">절기</option>
              {PRESETS.map((p) => (
                <option key={p.label} value={p.date}>
                  {p.label}
                </option>
              ))}
            </select>
          </span>
        </div>
        <div className="sun-sum">
          {sunTrack ? (
            <>
              <span className="sum-label" title={`${sunTrack.label} 직사광`}>
                {/* 세대는 왼쪽 위 칩에 있으니 창 이름만 */}
                {sunTrack.label.replace(/^.*?호\s*/, '')} 직사광
              </span>
              <b>{hm(sunTrack.total)}</b>
              <span className="sum-note">08~16시 <span className="badge estimated">추정</span></span>
            </>
          ) : (
            <>
              <span className="sum-label">태양 고도</span>
              <b>{sun.altitude.toFixed(1)}°</b>
              <span className="sum-note">
                방위 {sun.azimuth.toFixed(0)}° ({dirName(sun.azimuth)})
              </span>
            </>
          )}
        </div>
      </div>
      <div className="time-now small">
        <span className="time-status">
          {now !== null && (
            <>
              지금 <b>{now}</b> ·{' '}
            </>
          )}
          {sunTrack && <>고도 {sun.altitude.toFixed(0)}° · </>}
          일출 {times.sunrise !== null ? formatMinutes(times.sunrise) : '—'} · 일몰 {times.sunset !== null ? formatMinutes(times.sunset) : '—'}
          {!sun.isUp && !sunTrack && ' · 해 짐'}
          {sun.isUp && terrainBlocks(sun.direction, TERRAIN_CHECK_HEIGHT) && ' · 산 능선에 가려짐(추정)'}
        </span>
        <span className="seg speed" role="group" aria-label="재생 속도">
          {[1, 2, 4].map((v) => (
            <button key={v} className={playSpeed === v ? 'active' : ''} aria-pressed={playSpeed === v} onClick={() => onPlaySpeed(v)}>
              {v}×
            </button>
          ))}
        </span>
      </div>
      <div className="slider">
        <DayBand sunrise={times.sunrise} sunset={times.sunset} track={sunTrack} />
        <input
          type="range"
          min={0}
          max={1439}
          step={1}
          value={minutes}
          onChange={(e) => onMinutes(Number(e.target.value))}
          aria-label="시각 (KST)"
          aria-valuetext={formatMinutes(minutes)}
        />
      </div>
      <div className="ticks" aria-hidden>
        {TICKS.map((h) => (
          <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
            {String(h).padStart(2, '0')}
          </span>
        ))}
      </div>
    </section>
  );
}
