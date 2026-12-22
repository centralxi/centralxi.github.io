// 단지 산책 패널: 산책 지도(클릭 = 그 자리로 이동), 장소 바로가기, 걷는 속도, 나가기
import { useEffect, useMemo, useRef } from 'react';
import facilities from '../data/facilities.json';
import { COMPLEX_BOUNDARY, DONGS, type XZ } from '../domain/model';
import { NORTH_RAMP } from '../domain/terrace';
import { WALK_PLACES, type WalkPose } from '../domain/walk';
import { ARRANGE_PAGE, SQUARE_PAGE } from '../domain/siteLinks';
import { Sheet } from './Sheet';

const SPOT_COLOR: Record<string, string> = { playground: '#cf8a62', fitness: '#6e9f86', rest: '#a07a55' };
const W = 260;
const PAD = 12; // m

export function WalkPanel({
  pose,
  speed,
  onSpeed,
  onExit,
}: {
  pose: WalkPose;
  speed: number;
  onSpeed: (s: number) => void;
  onExit: () => void;
}) {
  const marker = useRef<SVGGElement>(null);
  const box = useMemo(() => {
    const xs = COMPLEX_BOUNDARY.map((p) => p[0]);
    const zs = COMPLEX_BOUNDARY.map((p) => p[1]);
    return { x0: Math.min(...xs) - PAD, z0: Math.min(...zs) - PAD, w: Math.max(...xs) - Math.min(...xs) + 2 * PAD, d: Math.max(...zs) - Math.min(...zs) + 2 * PAD };
  }, []);
  const s = W / box.w;
  const H = box.d * s;
  const px = (p: XZ) => `${((p[0] - box.x0) * s).toFixed(1)},${((p[1] - box.z0) * s).toFixed(1)}`;
  const poly = (r: XZ[]) => r.map(px).join(' ');

  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const g = marker.current;
      const t = `translate(${((pose.x - box.x0) * s).toFixed(1)} ${((pose.z - box.z0) * s).toFixed(1)}) rotate(${((pose.heading * 180) / Math.PI).toFixed(1)})`;
      if (g && t !== last) g.setAttribute('transform', (last = t)); // 바뀔 때만 DOM 쓰기
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pose, box, s]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.code === 'Escape' && onExit();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onExit]);

  const teleport = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    pose.teleport = { at: [x / s + box.x0, y / s + box.z0] };
  };

  return (
    <Sheet className="interior-panel walk-panel" label="단지 산책" collapsedByDefault>
      <div className="row">
        <h2>단지 산책</h2>
        <button onClick={onExit}>나가기 (Esc)</button>
      </div>
      <div className="row small">
        걷는 속도
        <span className="seg" role="group" aria-label="걷는 속도">
          {[1, 2, 4].map((v) => (
            <button key={v} className={speed === v ? 'active' : ''} aria-pressed={speed === v} onClick={() => onSpeed(v)}>
              {v}×
            </button>
          ))}
        </span>
      </div>
      <svg className="minimap" viewBox={`0 0 ${W} ${H}`} width={W} height={H} onClick={teleport} role="img" aria-label="산책 지도 (클릭하면 그 자리로 이동, 위 = 북)">
        <polygon points={poly(COMPLEX_BOUNDARY)} fill="#dfe9cf" stroke="#5f7a3a" strokeWidth={1} />
        {(facilities.paths as unknown as { width: number; path: XZ[] }[]).map((p, i) => (
          <polyline key={i} points={p.path.map(px).join(' ')} fill="none" stroke="#d3cab9" strokeWidth={Math.max(1.5, p.width * s)} strokeLinejoin="round" />
        ))}
        <polyline points={NORTH_RAMP.path.map(px).join(' ')} fill="none" stroke="#d9d2c3" strokeWidth={Math.max(1.5, NORTH_RAMP.width * s)} strokeLinejoin="round" />
        {(facilities.areas as unknown as { kind: string; ring: XZ[] }[]).map((a, i) => (
          <polygon key={i} points={poly(a.ring)} fill={a.kind === 'pond' ? '#5f9bbd' : a.kind === 'lawn' ? '#9cc27a' : '#c9c3b8'} />
        ))}
        {(facilities.spots as unknown as { kind: string; center: XZ; size: [number, number] }[]).map((p, i) => (
          <rect
            key={i}
            x={(p.center[0] - p.size[0] / 2 - box.x0) * s}
            y={(p.center[1] - p.size[1] / 2 - box.z0) * s}
            width={p.size[0] * s}
            height={p.size[1] * s}
            fill={SPOT_COLOR[p.kind]}
          />
        ))}
        {DONGS.map((d) => (
          <g key={d.id}>
            <polygon points={poly(d.footprint)} fill="#b9bec6" stroke="#7d848f" strokeWidth={0.6} />
            <text className="room-label" x={(d.center[0] - box.x0) * s} y={(d.center[1] - box.z0) * s + 3} textAnchor="middle">
              {(d.registerName.value ?? d.name).replace('동', '')}
            </text>
          </g>
        ))}
        <g ref={marker}>
          <path d="M0,-9 L5,4 L0,1 L-5,4 Z" fill="#e8441f" stroke="#fff" strokeWidth={1.2} />
        </g>
      </svg>
      <div className="walk-places" role="group" aria-label="장소 바로가기">
        {WALK_PLACES.map((p) => (
          <button key={p.label} onClick={() => (pose.teleport = { at: p.at, heading: p.heading })}>
            {p.label}
          </button>
        ))}
      </div>
      <p className="small">드래그: 둘러보기 · 두 손가락 집기·마우스 휠: 확대·축소 · W A S D / ↑↓: 걷기 · ←→: 돌기 · Shift: 빠르게 · 지도 클릭: 이동</p>
      <p className="small muted">
        시설 위치는 분양 배치도를 판독한 값(참고·추정)이고 놀이기구·정자·나무 모양은 표현용입니다. 중앙광장 동쪽 주민공동시설(목재·유리 외벽, 지붕 정원)은 배치도 위치에 중앙광장 투시도 모양을 본뜬 것으로 높이·깊이는 가정입니다. 지면은 서쪽 6개 동·중앙광장이 한 층(5 m 가정) 낮은 두 단으로 두었고, 단 사이는 배치도의 북쪽 굽은 경사로(105동·104동 사이)와 남쪽 꺾인 경사로로만 오갈 수 있습니다(추정).
      </p>
      <p className="small">
        분양 당시 그림과 비교: <a href={SQUARE_PAGE}>중앙광장</a> · <a href={ARRANGE_PAGE}>단지 배치도</a>
      </p>
    </Sheet>
  );
}
