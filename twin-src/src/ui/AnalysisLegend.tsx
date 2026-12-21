import { ASSUMPTIONS, REFERENCE } from '../analysis/unitAnalysis';
import { INTERIOR_ASSUMPTIONS } from '../domain/unitInterior';
import { SUN_BINS, VIEW_BINS } from '../analysis/scales';
import type { AnalysisState } from '../analysis/useAnalysis';
import { useState } from 'react';
import { isNarrow } from './Sheet';

export function AnalysisLegend({ mode, date, analysis }: { mode: 'sun' | 'view'; date: string; analysis: AnalysisState }) {
  const bins = mode === 'sun' ? SUN_BINS : VIEW_BINS;
  const [open, setOpen] = useState(() => !isNarrow());
  const rooms = analysis.rooms;
  const ready = mode === 'sun' ? rooms && !analysis.pending : analysis.view;
  let meets = 0;
  const n = rooms ? rooms.living.length : 0;
  if (rooms)
    for (let i = 0; i < n; i++) {
      const k = rooms.living[i];
      if (k >= 0 && (rooms.continuous[k] >= REFERENCE.continuousMin || rooms.total[k] >= REFERENCE.totalMin)) meets++;
    }
  return (
    <section className={`panel legend${open ? '' : ' closed'}`} aria-label="분석 범례">
      <h3>
        <button className="legend-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={open ? '범례 접기' : '범례 펼치기'}>
          {open ? '▾' : '▸'}
        </button>
        {mode === 'sun' ? `일조 · ${date}` : '조망 · 정면 ±60° 평균 시야 거리'} <span className="badge estimated">추정</span>
      </h3>
      {!open && (
        <div className="legend-bar" aria-hidden>
          {bins.map((b) => (
            <i key={b.label} style={{ background: b.color }} title={b.label} />
          ))}
        </div>
      )}
      {mode === 'sun' && <div className="small muted">거실 창(평면도 위치) 기준, 09~15시 중 가장 긴 연속 일조</div>}
      <ul>
        {bins.map((b) => (
          <li key={b.label}>
            <i style={{ background: b.color }} />
            {b.label}
          </li>
        ))}
        <li>
          <i style={{ background: '#d9d4cb' }} />
          세대 아님(저층 시설 등)
        </li>
      </ul>
      {analysis.error ? (
        <div className="small warn" role="alert">
          {analysis.error} <button onClick={() => location.reload()}>새로고침</button>
        </div>
      ) : (
        !ready && <div className="small">계산 중…</div>
      )}
      {mode === 'sun' && rooms && !analysis.pending && (
        <div className="small">
          거실 참고 기준 충족 {meets.toLocaleString()} / {n.toLocaleString()}세대
          <div className="muted">{REFERENCE.label}</div>
        </div>
      )}
      <details className="small">
        <summary>계산 가정</summary>
        <ul className="assumptions">
          {ASSUMPTIONS.filter((a) => !a.startsWith('창 위치')).map((a) => (
            <li key={a}>{a}</li>
          ))}
          <li>창 위치: 주택형 평면도의 창을 세대 위치·향에 놓은 것, 창 가운데 높이(바닥 + 1.35 m). 좌우 반전은 미확인이라 평면도 방향 그대로 계산</li>
          {INTERIOR_ASSUMPTIONS.filter((a) => a.startsWith('축척') || a.startsWith('방 이름')).map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
