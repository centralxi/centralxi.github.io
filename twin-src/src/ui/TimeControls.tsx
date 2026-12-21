import { useMemo } from 'react';
import { ORIGIN } from '../domain/model';
import { dayTimes, formatMinutes, type SunState } from '../sun/sun';
import { TERRAIN_CHECK_HEIGHT, terrainBlocks } from '../analysis/terrain';

interface Props {
  date: string;
  minutes: number;
  playing: boolean;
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

export function TimeControls({ date, minutes, playing, sun, onDate, onMinutes, onPlaying }: Props) {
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
        <span className="clock">{formatMinutes(minutes)}</span>
        <input
          type="range"
          min={0}
          max={1439}
          step={1}
          value={minutes}
          onChange={(e) => onMinutes(Number(e.target.value))}
          aria-label="시각 (KST)"
        />
      </div>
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
