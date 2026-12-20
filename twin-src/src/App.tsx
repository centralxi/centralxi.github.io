import { useEffect, useMemo, useState } from 'react';
import { binColor, SUN_BINS, VIEW_BINS } from './analysis/scales';
import { unitIndex, useAnalysis } from './analysis/useAnalysis';
import { DONG_BY_ID, findUnit, ORIGIN, type UnitRef } from './domain/model';
import { interiorFrame, mirrorPlan, PLANS, spawnPoint } from './domain/unitInterior';
import type { PoseStore } from './scene/FirstPersonRig';
import type { InteriorView } from './scene/Viewer';
import { InteriorPanel } from './ui/InteriorPanel';
import type { UnitColorFn } from './scene/UnitCells';
import { AnalysisLegend } from './ui/AnalysisLegend';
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
    setViewMode((m) => (m === 'mass' ? 'units' : m));
  };
  const [showSources, setShowSources] = useState(false);
  // 세대 내부 1인칭 보기
  const [inside, setInside] = useState<{ unit: UnitRef; mirrored: boolean } | null>(null);
  const interior = useMemo<InteriorView | null>(() => {
    if (!inside) return null;
    const u = findUnit(inside.unit);
    const d = DONG_BY_ID.get(inside.unit.dong);
    const frame = u && d ? interiorFrame(d, u) : null;
    if (!u || !d || !frame) return null;
    const plan = inside.mirrored ? mirrorPlan(PLANS[u.type]) : PLANS[u.type];
    const start = spawnPoint(plan);
    const pose: PoseStore = { u: start[0], v: start[1], heading: Math.PI, teleport: null };
    return { dongId: d.id, plan, frame, mirrored: inside.mirrored, start, pose };
  }, [inside]);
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

  // 분석 보기를 켜거나 세대를 고르면 Worker에서 일조·조망 계산
  const analysisMode = viewMode === 'sun' || viewMode === 'view';
  const analysis = useAnalysis(date, analysisMode || selectedUnit !== null);
  const unitColor = useMemo<UnitColorFn | null>(() => {
    if (viewMode === 'sun' && analysis.rooms && !analysis.pending) {
      // 거실 창 기준 연속 일조 (평면도 창 위치, Phase 5)
      const r = analysis.rooms;
      return (d, ho) => {
        const i = unitIndex({ dong: d, ho });
        const k = i >= 0 ? r.living[i] : -1;
        return k >= 0 ? binColor(SUN_BINS, r.continuous[k]) : null;
      };
    }
    if (viewMode === 'view' && analysis.view) {
      const v = analysis.view;
      return (d, ho) => {
        const i = unitIndex({ dong: d, ho });
        return i >= 0 && v.valid[i] ? binColor(VIEW_BINS, v.meanSight[i]) : null;
      };
    }
    // 계산 전에는 회색으로 (주택형 색과 혼동 방지)
    return analysisMode ? () => '#cfcac2' : null;
  }, [viewMode, analysis, analysisMode]);

  return (
    <div className="app">
      <Viewer
        sun={sun}
        selectedDong={selected}
        onSelect={selectDong}
        selectedUnit={selectedUnit}
        onSelectUnit={selectUnit}
        viewMode={viewMode}
        unitColor={unitColor}
        layersOn={layersOn}
        interior={interior}
      />
      <header className="panel title">
        <h1>위례자연앤센트럴자이 3D 디지털 트윈</h1>
        <span className="muted small">Phase 5 · 데이터 확인 상태 표기</span>
        <div className="layers">
          <span className="seg" role="radiogroup" aria-label="보기">
            <button className={viewMode === 'mass' ? 'active' : ''} onClick={() => setViewMode('mass')} role="radio" aria-checked={viewMode === 'mass'}>
              동
            </button>
            <button className={viewMode === 'units' ? 'active' : ''} onClick={() => setViewMode('units')} role="radio" aria-checked={viewMode === 'units'}>
              세대
            </button>
            <button className={viewMode === 'sun' ? 'active' : ''} onClick={() => setViewMode('sun')} role="radio" aria-checked={viewMode === 'sun'}>
              일조
            </button>
            <button className={viewMode === 'view' ? 'active' : ''} onClick={() => setViewMode('view')} role="radio" aria-checked={viewMode === 'view'}>
              조망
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
      {interior && inside ? (
        <InteriorPanel
          view={interior}
          title={`${DONG_BY_ID.get(inside.unit.dong)!.registerName.value ?? ''} ${inside.unit.ho}호 내부`}
          onMirror={() => setInside((s) => s && { ...s, mirrored: !s.mirrored })}
          onExit={() => setInside(null)}
          roomSun={(() => {
            const r = analysis.rooms;
            const i = unitIndex(inside.unit);
            if (!r || analysis.pending || i < 0) return null;
            const m = new Map<number, number>();
            for (let k = r.offsets[i]; k < r.offsets[i + 1]; k++) m.set(r.roomId[k], r.continuous[k]);
            return m;
          })()}
        />
      ) : (
      <InfoPanel
        onEnter={(u) => setInside({ unit: u, mirrored: false })}
        dong={dong}
        unit={selectedUnit}
        onSelectUnit={selectUnit}
        onClose={() => selectDong(null)}
        analysis={analysis}
        date={date}
        minutes={minutes}
      />
      )}
      {analysisMode && !interior && <AnalysisLegend mode={viewMode} date={date} analysis={analysis} />}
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
