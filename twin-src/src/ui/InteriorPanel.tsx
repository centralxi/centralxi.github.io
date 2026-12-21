import { Sheet } from './Sheet';
import { useEffect, useRef } from 'react';
import { UNIT_TYPES } from '../data/dongs';
import { INTERIOR_ASSUMPTIONS, PLAN_INFO } from '../domain/unitInterior';
import type { InteriorView } from '../scene/Viewer';
import { TYPE_PAGE } from '../domain/siteLinks';

/** 실내 보기 패널: 미니맵(클릭 = 이동), 좌우 반전, 나가기, 가정 */
export function InteriorPanel({
  view,
  title,
  onMirror,
  onExit,
  roomSun,
}: {
  view: InteriorView;
  title: string;
  /** 방 id → 연속 일조(분), 아직 계산 전이면 null */
  roomSun: Map<number, number> | null;
  onMirror: () => void;
  onExit: () => void;
}) {
  const { plan, pose, mirrored } = view;
  const W = 260;
  const s = W / plan.width; // px/m
  const H = plan.depth * s;
  const marker = useRef<SVGGElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const g = marker.current;
      if (g) {
        const x = (pose.u + plan.width / 2) * s;
        const y = H - pose.v * s;
        const t = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((pose.heading * 180) / Math.PI).toFixed(1)})`;
        if (t !== last) g.setAttribute('transform', (last = t)); // 바뀔 때만 DOM 쓰기
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pose, plan, s, H]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.code === 'Escape' && onExit();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onExit]);

  const teleport = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    pose.teleport = [x / s - plan.width / 2, (H - y) / s];
  };

  return (
    <Sheet className="interior-panel" label="세대 내부 둘러보기" collapsedByDefault>
      <div className="row">
        <h2>{title}</h2>
        <button onClick={onExit}>나가기 (Esc)</button>
      </div>
      <div className="small">
        <span className="chip" style={{ background: UNIT_TYPES[plan.type].color }}>
          {UNIT_TYPES[plan.type].label}
        </span>{' '}
        확장형 · {plan.width.toFixed(1)} × {plan.depth.toFixed(1)} m <span className="badge estimated">추정</span> ·{' '}
        <a href={TYPE_PAGE[plan.type]}>분양 당시 평면도</a>
      </div>
      <svg className="minimap" viewBox={`0 0 ${W} ${H}`} width={W} height={H} onClick={teleport} role="img" aria-label="평면도 미니맵 (클릭하면 그 자리로 이동)">
        <image
          href={`${import.meta.env.BASE_URL}${plan.image}`}
          width={W}
          height={H}
          preserveAspectRatio="none"
          transform={mirrored ? `translate(${W} 0) scale(-1 1)` : undefined}
        />
        {plan.rooms
          .filter((r) => r.kind === '거실' || r.kind === '방')
          .map((r) => {
            const m = roomSun?.get(r.id);
            return (
              <text key={r.id} className="room-label" x={(r.center[0] + plan.width / 2) * s} y={H - r.center[1] * s} textAnchor="middle">
                <tspan x={(r.center[0] + plan.width / 2) * s}>{r.name}</tspan>
                {m !== undefined && (
                  <tspan x={(r.center[0] + plan.width / 2) * s} dy="1.1em" fill={m >= 120 ? '#b8590f' : '#4a5568'}>
                    ☀ {Math.floor(m / 60)}:{String(m % 60).padStart(2, '0')}
                  </tspan>
                )}
              </text>
            );
          })}
        <g ref={marker}>
          <path d="M0,-11 L6,4 L0,1 L-6,4 Z" fill="#e8441f" stroke="#fff" strokeWidth={1.2} />
        </g>
      </svg>
      {roomSun && (
        <p className="small muted">
          ☀ = 그 날짜 09~15시 연속 일조 (평면도 창 기준 추정{mirrored ? ', 좌우 반전 전 방향으로 계산한 값' : ''})
        </p>
      )}
      <p className="small">드래그: 둘러보기 · 두 손가락 집기·마우스 휠: 확대·축소 · W A S D / ↑↓: 이동 · ←→: 돌기 · Shift: 빠르게 · 미니맵 클릭: 그 자리로</p>
      <label className="small">
        <input type="checkbox" checked={mirrored} onChange={onMirror} /> 좌우 반전 <span className="badge unknown">미확인</span>
      </label>
      <p className="small muted">시간을 바꾸면 창으로 드는 햇빛·그림자가 함께 바뀝니다.</p>
      <details className="small">
        <summary>모델 가정</summary>
        <ul className="assumptions">
          {INTERIOR_ASSUMPTIONS.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <div className="muted">
          출처: {PLAN_INFO.source}
        </div>
      </details>
    </Sheet>
  );
}
