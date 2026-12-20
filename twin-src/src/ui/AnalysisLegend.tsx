import { ASSUMPTIONS, REFERENCE } from '../analysis/unitAnalysis';
import { SUN_BINS, VIEW_BINS } from '../analysis/scales';
import type { AnalysisState } from '../analysis/useAnalysis';

export function AnalysisLegend({ mode, date, analysis }: { mode: 'sun' | 'view'; date: string; analysis: AnalysisState }) {
  const bins = mode === 'sun' ? SUN_BINS : VIEW_BINS;
  const sun = analysis.sun;
  const ready = mode === 'sun' ? sun && !analysis.pending : analysis.view;
  let meets = 0;
  if (sun) for (let i = 0; i < sun.valid.length; i++) if (sun.continuous[i] >= REFERENCE.continuousMin || sun.total[i] >= REFERENCE.totalMin) meets++;
  return (
    <section className="panel legend" aria-label="분석 범례">
      <h3>
        {mode === 'sun' ? `일조 · ${date}` : '조망 · 정면 ±60° 평균 시야 거리'} <span className="badge estimated">추정</span>
      </h3>
      {mode === 'sun' && <div className="small muted">09~15시 중 가장 긴 연속 일조</div>}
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
      {!ready && <div className="small">계산 중…</div>}
      {mode === 'sun' && sun && !analysis.pending && (
        <div className="small">
          참고 기준 충족 {meets.toLocaleString()} / {sun.valid.length.toLocaleString()}세대
          <div className="muted">{REFERENCE.label}</div>
        </div>
      )}
      <details className="small">
        <summary>계산 가정</summary>
        <ul className="assumptions">
          {ASSUMPTIONS.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
