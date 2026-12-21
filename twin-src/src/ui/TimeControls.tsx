import { useMemo } from 'react';
import { ORIGIN } from '../domain/model';
import { dayTimes, formatMinutes, type SunState } from '../sun/sun';
import { TERRAIN_CHECK_HEIGHT, terrainBlocks } from '../analysis/terrain';
import { SUN_SLOTS, SUN_START_MIN, SUN_STEP_MIN } from '../analysis/unitAnalysis';

/** 고른 세대 창의 그날 직사광 (08~16시, 5분 칸) */
export interface SunTrack {
  label: string;
  slots: Uint8Array;
  /** 총 직사광 (분) */
  total: number;
}

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}` : `${min}분`);

/** 시각 막대 밑 하루 띠: 밤(남색)·낮(옅은 금색), 고른 세대 창에 직사광이 드는 칸(진한 주황) */
function DayBand({ sunrise, sunset, track }: { sunrise: number | null; sunset: number | null; track: SunTrack | null }) {
  const x = (m: number) => (m / 1440) * 1000;
  return (
    <svg className="day-band" viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden>
      <rect x={0} y={0} width={1000} height={10} fill="#3b4763" />
      {sunrise !== null && sunset !== null && <rect x={x(sunrise)} y={0} width={x(sunset) - x(sunrise)} height={10} fill="#d9c58f" />}
      {track &&
        Array.from(track.slots, (v, i) =>
          v ? <rect key={i} x={x(SUN_START_MIN + i * SUN_STEP_MIN)} y={0} width={x(SUN_STEP_MIN) + 0.3} height={10} fill="#f08a1c" /> : null,
        )}
    </svg>
  );
}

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
  return (
    <section className="panel time">
      <div className="row">
        <input type="date" value={date} onChange={(e) => e.target.value && onDate(e.target.value)} aria-label="날짜" />
        {PRESETS.map((p) => (
          <button key={p.label} className={date === p.date ? 'active' : ''} onClick={() => onDate(p.date)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="row">
        <button className="play" onClick={() => onPlaying(!playing)} aria-label={playing ? '일시정지' : '재생'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <span className="seg speed" role="group" aria-label="재생 속도">
          {[1, 2, 4].map((v) => (
            <button key={v} className={playSpeed === v ? 'active' : ''} aria-pressed={playSpeed === v} onClick={() => onPlaySpeed(v)}>
              {v}×
            </button>
          ))}
        </span>
        <span className="clock">{formatMinutes(minutes)}</span>
        <div className="slider">
          <input
            type="range"
            min={0}
            max={1439}
            step={1}
            value={minutes}
            onChange={(e) => onMinutes(Number(e.target.value))}
            aria-label="시각 (KST)"
          />
          <DayBand sunrise={times.sunrise} sunset={times.sunset} track={sunTrack} />
        </div>
      </div>
      {sunTrack && (
        <div className="row small sun-track">
          <span>
            <span className="swatch" /> {sunTrack.label} 직사광 <b>{hm(sunTrack.total)}</b> (08~16시)
          </span>
          <span>
            지금:{' '}
            {(() => {
              if (!sun.isUp) return '해 짐';
              const i = Math.floor((minutes - SUN_START_MIN) / SUN_STEP_MIN);
              if (i < 0 || i >= SUN_SLOTS) return '계산 범위(08~16시) 밖';
              return sunTrack.slots[i] ? '☀ 직사광' : '그늘';
            })()}{' '}
            <span className="badge estimated">추정</span>
          </span>
        </div>
      )}
      <div className="row small muted">
        <span>
          일출 {times.sunrise !== null ? formatMinutes(times.sunrise) : '—'} · 남중 {formatMinutes(times.solarNoon)} · 일몰{' '}
          {times.sunset !== null ? formatMinutes(times.sunset) : '—'}
        </span>
        <span>
          태양 고도 {sun.altitude.toFixed(1)}° · 방위 {sun.azimuth.toFixed(0)}° ({dirName(sun.azimuth)})
          {!sun.isUp && ' · 해 짐'}
          {sun.isUp && terrainBlocks(sun.direction, TERRAIN_CHECK_HEIGHT) && ' · 산 능선에 가려짐(추정)'}
        </span>
      </div>
    </section>
  );
}
