// 지형 지평선 (Phase 7): 단지 중심에서 본 방위별 산 능선 고도각. scripts/terrain_horizon.py가 Copernicus DEM으로 만든다.
// 1.5 km 밖 지형만 담는다 (가까운 곳은 건물로 따로 모델링). 단지 안 지형은 여전히 평지로 본다.
// 단지 규모(수백 m)에서 위치에 따른 능선 각도 차이는 무시하고, 관측 높이(지반 위 m)만 보간한다.
import horizon from '../data/terrain_horizon.json';
import type { V3 } from './raycast';

export const TERRAIN = horizon;
/** 장면 조명·시각 표시의 산 능선 판정 높이: 단지 지반 위 이 높이(중간층)에서 해가 능선 아래면 직사광을 끈다 */
export const TERRAIN_CHECK_HEIGHT = 20;
const STEP = horizon.azStep;
const N = horizon.horizon[0].length;
const HEIGHTS = horizon.heights;

/** 방위각(° 북=0 시계)·관측 높이(단지 지반 위 m)의 지형 고도각(°) */
export function horizonAngle(azDeg: number, y: number): number {
  const a = (((azDeg % 360) + 360) % 360) / STEP;
  const i0 = Math.floor(a) % N;
  const i1 = (i0 + 1) % N;
  const fa = a - Math.floor(a);
  const yc = Math.min(Math.max(y, HEIGHTS[0]), HEIGHTS[HEIGHTS.length - 1]);
  let k = 0;
  while (k < HEIGHTS.length - 2 && yc > HEIGHTS[k + 1]) k++;
  const fh = (yc - HEIGHTS[k]) / (HEIGHTS[k + 1] - HEIGHTS[k]);
  const at = (row: number[]) => row[i0] * (1 - fa) + row[i1] * fa;
  return at(horizon.horizon[k]) * (1 - fh) + at(horizon.horizon[k + 1]) * fh;
}

/** 장면 방향 벡터 [x(동), y(위), z(남)] → 방위각·고도각(°) */
export function azEl(d: V3): { az: number; el: number } {
  const az = (Math.atan2(d[0], -d[2]) * 180) / Math.PI;
  const el = (Math.asin(Math.max(-1, Math.min(1, d[1]))) * 180) / Math.PI;
  return { az: (az + 360) % 360, el };
}

/** 이 방향이 높이 y에서 산 능선 아래인가 */
export function terrainBlocks(d: V3, y: number): boolean {
  const { az, el } = azEl(d);
  return el < horizonAngle(az, y);
}
