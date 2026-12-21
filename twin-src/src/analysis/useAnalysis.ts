import { useEffect, useRef, useState } from 'react';
import { ALL_UNITS, unitKey, type UnitRef } from '../domain/model';
import type { RoomSunBatch } from './roomSun';
import type { SunBatch, ViewBatch } from './unitAnalysis';

export const UNIT_INDEX = new Map(ALL_UNITS.map((u, i) => [unitKey(u), i]));
export const unitIndex = (r: UnitRef) => UNIT_INDEX.get(unitKey(r)) ?? -1;

export interface AnalysisState {
  sun: SunBatch | null;
  /** 방별 일조 (평면도 창 기준, Phase 5) — sun과 같은 날짜 */
  rooms: RoomSunBatch | null;
  view: ViewBatch | null;
  /** 요청한 날짜의 일조 결과를 기다리는 중 */
  pending: boolean;
  /** Worker를 띄우지 못함 (예: 새 버전 배포 뒤 열려 있던 탭이 지워진 옛 Worker 파일을 찾음) */
  error: string | null;
}

export const ANALYSIS_LOAD_ERROR = '분석 계산 파일을 불러오지 못했습니다. 새 버전이 배포됐을 수 있으니 새로고침해 주세요.';

/** enabled가 처음 true가 될 때 Worker를 띄우고, 날짜가 바뀌면 일조를 다시 계산한다 */
export function useAnalysis(ymd: string, enabled: boolean): AnalysisState {
  const worker = useRef<Worker | null>(null);
  const [sun, setSun] = useState<SunBatch | null>(null);
  const [rooms, setRooms] = useState<RoomSunBatch | null>(null);
  const [view, setView] = useState<ViewBatch | null>(null);
  const [requested, setRequested] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (!worker.current) {
      const w = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ kind: 'sun'; sun: SunBatch; rooms: RoomSunBatch } | { kind: 'view'; view: ViewBatch }>) => {
        if (e.data.kind === 'sun') {
          setSun(e.data.sun);
          setRooms(e.data.rooms);
        } else setView(e.data.view);
      };
      // 파일을 못 받거나 Worker 안에서 예외가 나면 화면이 '계산 중'에 멈추지 않도록 알린다
      w.onerror = (e) => {
        e.preventDefault();
        setError(ANALYSIS_LOAD_ERROR);
      };
      worker.current = w;
    }
    if (requested !== ymd) {
      worker.current.postMessage({ ymd });
      setRequested(ymd);
    }
  }, [enabled, ymd, requested]);

  useEffect(() => () => worker.current?.terminate(), []);

  return { sun, rooms, view, pending: enabled && !error && sun?.ymd !== ymd, error };
}
