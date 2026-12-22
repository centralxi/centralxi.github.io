import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { binColor, SUN_BINS, VIEW_BINS } from './analysis/scales';
import { unitIndex, useAnalysis } from './analysis/useAnalysis';
import { DONG_BY_ID, findUnit, ORIGIN, type UnitRef } from './domain/model';
import { interiorFrame, mirrorPlan, PLANS, spawnPoint } from './domain/unitInterior';
import type { PoseStore } from './scene/FirstPersonRig';
import type { InteriorView } from './scene/Viewer';
import { Joystick } from './ui/Joystick';
import { WalkPanel } from './ui/WalkPanel';
import { ViewerToolbar } from './ui/ViewerToolbar';
import { WALK_PLACES, type WalkPose } from './domain/walk';
import { SUN_SLOTS } from './analysis/unitAnalysis';
import { InteriorPanel } from './ui/InteriorPanel';
import type { UnitColorFn } from './scene/UnitCells';
import { AnalysisLegend } from './ui/AnalysisLegend';
import { LAYERS } from './scene/layers';
import { Viewer, type ViewerTools, type ViewMode, type WalkView } from './scene/Viewer';
import { dateToKstMinutes, dayTimes, KST_OFFSET_MIN, kstToDate, sunState } from './sun/sun';
import { InfoPanel } from './ui/InfoPanel';
import { SourcesDialog } from './ui/SourcesDialog';
import { TimeControls } from './ui/TimeControls';
import { UnitChip } from './ui/UnitChip';
import { Icon } from './ui/Icon';
import { formatHash, parseHash, type CameraShot } from './ui/urlState';
import { initialQuality, saveQuality } from './ui/quality';


// 처음 열 때 주소 해시의 상태 (공유 링크)
const INITIAL = parseHash(window.location.hash);

function todayKst(): string {
  return new Date(Date.now() + KST_OFFSET_MIN * 60000).toISOString().slice(0, 10);
}

const PLAY_MINUTES_PER_SECOND = 40;

// 위쪽 보기 탭: 단지 보기 방식 4가지 + 산책 + 세대 내부
const TABS: { id: ViewMode | 'walk' | 'inside'; label: string; title: string }[] = [
  { id: 'mass', label: '단지', title: '동 덩어리로 단지 보기' },
  { id: 'units', label: '세대', title: '세대 칸을 주택형 색으로' },
  { id: 'sun', label: '일조', title: '세대별 일조 시간 (그 날짜, 추정)' },
  { id: 'view', label: '조망', title: '세대별 열린 조망 (추정)' },
  { id: 'walk', label: '산책', title: '사람 눈높이로 단지 안 걷기' },
  { id: 'inside', label: '실내', title: '고른 세대 내부 둘러보기' },
];

export default function App() {
  const [date, setDate] = useState(() => INITIAL.date ?? todayKst());
  const [minutes, setMinutes] = useState(() => {
    if (INITIAL.minutes !== undefined) return INITIAL.minutes;
    // 지금이 낮이면 현재 시각, 아니면 오전 10시로 시작
    const m = dateToKstMinutes(new Date());
    const t = dayTimes(todayKst(), ORIGIN);
    const day = t.sunrise !== null && t.sunset !== null && m > t.sunrise + 30 && m < t.sunset - 30;
    return day ? m : 10 * 60;
  });
  const [playing, setPlaying] = useState(false);
  const [showOpts, setShowOpts] = useState(false); // 표시 설정 펼침
  const [chipOpenSignal, setChipOpenSignal] = useState(0);
  const [chipHint, setChipHint] = useState<string | null>(null);
  const clearChipHint = useCallback(() => setChipHint(null), []);
  const [playSpeed, setPlaySpeed] = useState(1);
  const tools = useRef<ViewerTools | null>(null);
  const [selected, setSelected] = useState<number | null>(INITIAL.dong ?? null);
  const [selectedUnit, setSelectedUnit] = useState<UnitRef | null>(INITIAL.unit ?? null);
  const [viewMode, setViewMode] = useState<ViewMode>(INITIAL.view ?? (INITIAL.unit ? 'units' : 'mass'));
  // 주소의 cam= 시점 (한 번만 적용; n이 바뀌면 다시 적용)
  const [shot, setShot] = useState<(CameraShot & { n: number }) | null>(INITIAL.cam ? { ...INITIAL.cam, n: 0 } : null);
  const clearShot = useCallback(() => setShot(null), []);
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
  const [inside, setInside] = useState<{
    unit: UnitRef;
    mirrored: boolean;
  } | null>(INITIAL.inside && INITIAL.unit ? { unit: INITIAL.unit, mirrored: !!INITIAL.mirrored } : null);
  const interior = useMemo<InteriorView | null>(() => {
    if (!inside) return null;
    const u = findUnit(inside.unit);
    const d = DONG_BY_ID.get(inside.unit.dong);
    const frame = u && d ? interiorFrame(d, u) : null;
    if (!u || !d || !frame) return null;
    const plan = inside.mirrored ? mirrorPlan(PLANS[u.type]) : PLANS[u.type];
    const start = spawnPoint(plan);
    const pose: PoseStore = {
      u: start[0],
      v: start[1],
      heading: Math.PI,
      teleport: null,
    };
    return {
      dongId: d.id,
      plan,
      frame,
      mirrored: inside.mirrored,
      start,
      pose,
    };
  }, [inside]);
  // 단지 산책 (사람 눈높이로 단지 안 걷기). 세대 내부 보기와 함께 켜지지 않음
  // walkPlace: 출발 장소 번호(1부터), null = 산책 아님. 주소 #walk=번호로 바로 열 수 있음
  const [walkPlace, setWalkPlace] = useState<number | null>(INITIAL.walk && !INITIAL.inside ? INITIAL.walk : null);
  const [walkSpeed, setWalkSpeed] = useState(4); // 단지가 넓어 4×로 시작 (사용자 결정)
  const walkBase = useMemo(() => {
    if (walkPlace === null) return null;
    const p = WALK_PLACES[walkPlace - 1] ?? WALK_PLACES[0];
    const pose: WalkPose = { x: p.at[0], z: p.at[1], heading: p.heading, teleport: null };
    return { start: { at: p.at, heading: p.heading }, pose };
  }, [walkPlace]);
  const walk = useMemo<WalkView | null>(() => (walkBase ? { ...walkBase, speed: walkSpeed } : null), [walkBase, walkSpeed]);
  // 호수 검색: 세대 내부를 둘러보는 중이면 찾은 세대 안으로 바로 옮기고, 산책 중이면 산책을 끝내고 그 세대를 고른다
  const searchUnit = (u: UnitRef) => {
    selectUnit(u);
    setWalkPlace(null);
    setInside((s) => (s ? { unit: u, mirrored: false } : s));
  };
  const startWalk = () => {
    setInside(null);
    setWalkPlace(1);
  };
  const [layersOn, setLayersOn] = useState(() => Object.fromEntries(LAYERS.map((l) => [l.id, l.defaultOn])));
  const [quality, setQuality] = useState(initialQuality);

  const sun = useMemo(() => sunState(kstToDate(date, minutes), ORIGIN), [date, minutes]);

  // 상태 → 주소 (기록을 쌓지 않고 바꿔 씀). 재생 중에는 시각을 쓰지 않음
  const hashMinutes = playing ? null : Math.floor(minutes);
  const hash = formatHash({
    view: viewMode,
    date,
    minutes: hashMinutes ?? undefined,
    dong: selected ?? undefined,
    unit: selectedUnit ?? undefined,
    inside: !!inside,
    mirrored: inside?.mirrored,
    walk: walkPlace ?? undefined,
  });
  useEffect(() => {
    if (playing) return;
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash || window.location.pathname + window.location.search);
  }, [hash, playing]);
  // 주소 → 상태 (같은 탭에 다른 링크를 붙여 넣은 경우)
  useEffect(() => {
    const onHash = () => {
      const s = parseHash(window.location.hash);
      if (s.date) setDate(s.date);
      if (s.minutes !== undefined) setMinutes(s.minutes);
      setViewMode(s.view ?? (s.unit ? 'units' : 'mass'));
      setSelected(s.dong ?? null);
      setSelectedUnit(s.unit ?? null);
      setInside(s.inside && s.unit ? { unit: s.unit, mirrored: !!s.mirrored } : null);
      setWalkPlace(s.walk && !s.inside ? s.walk : null);
      if (s.cam) setShot({ ...s.cam, n: performance.now() });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    // 화면 전체를 매 프레임(60회/초) 다시 그리지 않도록 시각은 초당 약 15번만 올린다 (그림자 이동은 그대로 매끄럽게 보임)
    const tick = (now: number) => {
      if (now - last >= 66) {
        const dm = ((now - last) / 1000) * PLAY_MINUTES_PER_SECOND * playSpeed;
        last = now;
        setMinutes((m) => (m + dm) % 1440);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playSpeed]);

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

  // 시각 막대 아래 일조 띠: 고른(또는 들어가 있는) 세대의 거실 창 직사광 (평면도 창 기준 추정)
  const trackUnit = inside?.unit ?? selectedUnit;
  const sunTrack = useMemo(() => {
    const r = analysis.rooms;
    const i = trackUnit ? unitIndex(trackUnit) : -1;
    if (!r || analysis.pending || i < 0 || r.living[i] < 0) return null;
    const k = r.living[i];
    return { label: `${DONG_BY_ID.get(trackUnit!.dong)?.registerName.value ?? ''} ${trackUnit!.ho}호 거실 창`, slots: r.slots.subarray(k * SUN_SLOTS, (k + 1) * SUN_SLOTS), total: r.total[k] };
  }, [analysis, trackUnit]);

  // 좁은 화면 배치용: 제목·시각 패널 높이를 CSS 변수로
  const appRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const app = appRef.current;
    if (!app) return;
    const head = app.querySelector<HTMLElement>('.topbar');
    const time = app.querySelector<HTMLElement>('.time');
    const ro = new ResizeObserver(() => {
      if (head) app.style.setProperty('--header-h', `${head.offsetTop + head.offsetHeight}px`);
      if (time) app.style.setProperty('--time-h', `${app.clientHeight - time.offsetTop + 8}px`);
    });
    if (head) ro.observe(head);
    if (time) ro.observe(time);
    ro.observe(app);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="app" ref={appRef}>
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
        walk={walk}
        quality={quality}
        tools={tools}
        shot={shot}
        onShotApplied={clearShot}
      />
      <header className={`panel topbar${showOpts ? ' opts-open' : ''}`}>
        <div className="topbar-row">
          <a className="home-link" href="/" title="위례센트럴자이 첫 화면(분양 당시 자료)으로">
            ← 홈
          </a>
          <h1>
            위례센트럴자이<span className="h1-sub"> 3D 단지</span>
          </h1>
          <span className="muted small addr">경기도 성남시 수정구 위례광장로 97 · 값마다 확인 상태 표기</span>
          <span className="top-icons">
            <CopyLink />
            <button className="icon-btn" onClick={() => setShowSources(true)} title="데이터 출처·확인 상태" aria-label="데이터 출처">
              <Icon name="info" size={22} />
            </button>
            <button
              className={`icon-btn${showOpts ? ' on' : ''}`}
              aria-expanded={showOpts}
              aria-controls="view-opts"
              onClick={() => setShowOpts((o) => !o)}
              title="표시 설정 (주변 건물·하천·단지 시설·산 능선·가벼운 화면)"
              aria-label="표시 설정"
            >
              <Icon name="sliders" size={22} />
            </button>
          </span>
        </div>
        <nav className="tabs" aria-label="보기">
          {TABS.map((t) => {
            const on = t.id === 'walk' ? !!walk : t.id === 'inside' ? !!interior : !walk && !interior && viewMode === t.id;
            const needsUnit = t.id === 'inside' && !selectedUnit && !interior;
            return (
              <button
                key={t.id}
                className={on ? 'active' : needsUnit ? 'needs-unit' : ''}
                aria-pressed={on}
                title={needsUnit ? '세대를 먼저 고르세요 (호수 검색 또는 세대 칸 누르기)' : t.title}
                onClick={() => {
                  setShowOpts(false);
                  if (t.id === 'walk') {
                    if (!walk) startWalk();
                  } else if (t.id === 'inside') {
                    if (!interior && selectedUnit) {
                      setWalkPlace(null);
                      setInside({ unit: selectedUnit, mirrored: false });
                    } else if (needsUnit) {
                      setChipHint('실내를 보려면 먼저 호수를 검색하거나 세대를 고르세요.');
                      setChipOpenSignal((n) => n + 1);
                    }
                  } else {
                    setWalkPlace(null);
                    setInside(null);
                    setViewMode(t.id);
                  }
                }}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
        {showOpts && (
          <div className="opts" id="view-opts">
            {LAYERS.map((l) => (
              <label key={l.id}>
                <input type="checkbox" checked={layersOn[l.id]} onChange={(e) => setLayersOn((s) => ({ ...s, [l.id]: e.target.checked }))} />
                {l.label}
              </label>
            ))}
            <label title="화면 배율 1·그림자 해상도 절반. 저사양·휴대 기기에서는 처음부터 켜짐">
              <input
                type="checkbox"
                checked={quality === 'low'}
                onChange={(e) => {
                  const q = e.target.checked ? 'low' : 'high';
                  setQuality(q);
                  saveQuality(q);
                }}
              />
              가벼운 화면
            </label>
          </div>
        )}
      </header>
      <UnitChip
        dong={selected}
        unit={selectedUnit}
        onFound={searchUnit}
        openSignal={chipOpenSignal}
        hint={chipHint}
        onClearHint={clearChipHint}
      />
      <ViewerToolbar tools={tools} orbit={!interior && !walk} />
      {walk ? (
        <WalkPanel pose={walk.pose} speed={walkSpeed} onSpeed={setWalkSpeed} onExit={() => setWalkPlace(null)} />
      ) : interior && inside ? (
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
          onEnter={(u) => {
            setWalkPlace(null);
            setInside({ unit: u, mirrored: false });
          }}
          dong={dong}
          unit={selectedUnit}
          onSelectUnit={selectUnit}
          onClose={() => selectDong(null)}
          analysis={analysis}
          date={date}
          minutes={minutes}
        />
      )}
      {interior && <Joystick pose={interior.pose} />}
      {walk && <Joystick pose={walk.pose} />}
      {analysisMode && !interior && !walk && <AnalysisLegend mode={viewMode} date={date} analysis={analysis} />}
      <TimeControls
        date={date}
        minutes={Math.floor(minutes)}
        playing={playing}
        playSpeed={playSpeed}
        onPlaySpeed={setPlaySpeed}
        sunTrack={sunTrack}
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
        · 건축물대장(국토교통부) · 지형 Copernicus DEM © DLR, Airbus (EU·ESA) · <a href="/">분양 정보 사이트</a>
      </footer>
      {showSources && <SourcesDialog onClose={() => setShowSources(false)} />}
    </div>
  );
}

/** 지금 보기(세대·날짜·시각·보기 방식)를 담은 주소 복사 */
function CopyLink() {
  const [done, setDone] = useState<null | 'ok' | 'fail'>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 2000);
    return () => clearTimeout(t);
  }, [done]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setDone('ok');
    } catch {
      setDone('fail');
    }
  };
  return (
    <>
      <button className="icon-btn" onClick={copy} title="세대·날짜·시각·보기 방식을 담은 주소를 복사" aria-label="링크 복사">
        <Icon name="share" size={22} />
      </button>
      <span role="status" className="copy-status small">
        {done === 'ok' ? '복사됨' : done === 'fail' ? '복사 실패 — 주소창의 주소를 쓰세요' : ''}
      </span>
    </>
  );
}
