import { useEffect, useRef, useState } from 'react';
import { ALL_UNITS, unitKey, type UnitRef } from '../domain/model';
import type { SunBatch, ViewBatch } from './unitAnalysis';

export const UNIT_INDEX = new Map(ALL_UNITS.map((u, i) => [unitKey(u), i]));
export const unitIndex = (r: UnitRef) => UNIT_INDEX.get(unitKey(r)) ?? -1;

export interface AnalysisState {
  sun: SunBatch | null;
  view: ViewBatch | null;
  /** 요청한 날짜의 일조 결과를 기다리는 중 */
  pending: boolean;
}

/** enabled가 처음 true가 될 때 Worker를 띄우고, 날짜가 바뀌면 일조를 다시 계산한다 */
export function useAnalysis(ymd: string, enabled: boolean): AnalysisState {
  const worker = useRef<Worker | null>(null);
  const [sun, setSun] = useState<SunBatch | null>(null);
  const [view, setView] = useState<ViewBatch | null>(null);
  const [requested, setRequested] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (!worker.current) {
      const w = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ kind: 'sun'; sun: SunBatch } | { kind: 'view'; view: ViewBatch }>) => {
        if (e.data.kind === 'sun') setSun(e.data.sun);
        else setView(e.data.view);
      };
      worker.current = w;
    }
    if (requested !== ymd) {
      worker.current.postMessage({ ymd });
      setRequested(ymd);
    }
  }, [enabled, ymd, requested]);

  useEffect(() => () => worker.current?.terminate(), []);

  return { sun, view, pending: enabled && sun?.ymd !== ymd };
}
