import { useEffect, useMemo, useState } from 'react';
import { DONG_BY_ID, ORIGIN, type UnitRef } from './domain/model';
import { LAYERS } from './scene/layers';
import { Viewer, type ViewMode } from './scene/Viewer';
import { dateToKstMinutes, dayTimes, KST_OFFSET_MIN, kstToDate, sunState } from './sun/sun';
import { InfoPanel } from './ui/InfoPanel';
import { SourcesDialog } from './ui/SourcesDialog';
import { TimeControls } from './ui/TimeControls';
import { UnitSearch } from './ui/UnitSearch';

function todayKst(): string {
  return new Date(Date.now() + KST_OFFSET_MIN * 60000).toISOString().slice(0, 10);
}

const PLAY_MINUTES_PER_SECOND = 40;

export default function App() {
  const [date, setDate] = useState(todayKst);
  const [minutes, setMinutes] = useState(() => {
    // 지금이 낮이면 현재 시각, 아니면 오전 10시로 시작
    const m = dateToKstMinutes(new Date());
    const t = dayTimes(todayKst(), ORIGIN);
    const day = t.sunrise !== null && t.sunset !== null && m > t.sunrise + 30 && m < t.sunset - 30;
    return day ? m : 10 * 60;
  });
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<UnitRef | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('mass');
  const selectDong = (id: number | null) => {
    setSelected(id);
    setSelectedUnit(null);
  };
  const selectUnit = (u: UnitRef) => {
    setSelected(u.dong);
    setSelectedUnit(u);
    setViewMode('units');
  };
  const [showSources, setShowSources] = useState(false);
  const [layersOn, setLayersOn] = useState(() => Object.fromEntries(LAYERS.map((l) => [l.id, l.defaultOn])));

  const sun = useMemo(() => sunState(kstToDate(date, minutes), ORIGIN), [date, minutes]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dm = ((now - last) / 1000) * PLAY_MINUTES_PER_SECOND;
      last = now;
      setMinutes((m) => (m + dm) % 1440);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const dong = selected ? (DONG_BY_ID.get(selected) ?? null) : null;

  return (
    <div className="app">
      <Viewer
        sun={sun}
        selectedDong={selected}
        onSelect={selectDong}
        selectedUnit={selectedUnit}
        onSelectUnit={selectUnit}
        viewMode={viewMode}
        layersOn={layersOn}
      />
      <header className="panel title">
        <h1>위례자연앤센트럴자이 3D 디지털 트윈</h1>
        <span className="muted small">Phase 2 · 데이터 확인 상태 표기</span>
        <div className="layers">
          <span className="seg" role="radiogroup" aria-label="보기">
            <button className={viewMode === 'mass' ? 'active' : ''} onClick={() => setViewMode('mass')} role="radio" aria-checked={viewMode === 'mass'}>
              동
            </button>
            <button className={viewMode === 'units' ? 'active' : ''} onClick={() => setViewMode('units')} role="radio" aria-checked={viewMode === 'units'}>
              세대
            </button>
          </span>
          {LAYERS.map((l) => (
            <label key={l.id}>
              <input
                type="checkbox"
                checked={layersOn[l.id]}
                onChange={(e) => setLayersOn((s) => ({ ...s, [l.id]: e.target.checked }))}
              />
              {l.label}
            </label>
          ))}
          <button className="link" onClick={() => setShowSources(true)}>
            데이터 출처
          </button>
        </div>
        <UnitSearch onFound={selectUnit} />
      </header>
      <InfoPanel dong={dong} unit={selectedUnit} onSelectUnit={selectUnit} onClose={() => selectDong(null)} />
      <TimeControls
        date={date}
        minutes={Math.floor(minutes)}
        playing={playing}
        sun={sun}
        onDate={setDate}
        onMinutes={setMinutes}
        onPlaying={setPlaying}
      />
      <footer className="attribution">
        지도 데이터 ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>{' '}
        · 건축물대장(국토교통부) · <a href="/">분양 정보 사이트</a>
      </footer>
      {showSources && <SourcesDialog onClose={() => setShowSources(false)} />}
    </div>
  );
}
