// 중앙광장 동쪽 주민공동시설 (분양 배치도 '주민공동시설' 표기 + 중앙광장 투시도 images/wj_eyeview_img4.jpg, 참고·추정)
// 배치도의 둥근 보행로(중앙광장 둘레의 큰 호)를 따라 광장 쪽으로 유리·목재 외벽을 낸 낮은 건물이 있고, 지붕은 조경 데크다.
// 위치: 보행로 중심선을 동쪽(광장 반대쪽)으로 띄운 선. 깊이는 가정값(실측 아님).
// 건축물대장에서 이 시설들은 '지1층' 건물 → 낮은 단(광장) 높이에 있고, 지붕이 높은 단(동쪽 동들의 1층) 지면과 같다 (terraceStep.ts).
// 남쪽 띠: 배치도에서 같은 보행로가 중학교 부지 동쪽을 따라 주차장 출입구까지 이어지며 '주민공동시설' 표기가 있는 좁은 띠 → 보행로(낮은 단, 길 높이) 동쪽에서
// 서쪽(보행로·중학교 쪽)을 보는 낮은 건물로. 그 북쪽(남쪽 경사로 자리)은 띠가 없음.
import facilities from '../data/facilities.json';
import type { XZ } from './model';
import { TERRACE_STEP } from './terraceStep';

export const CC_HEIGHT = TERRACE_STEP; // m, 외벽 높이 = 단차 (지붕이 높은 단 지면)
export const CC_DEPTH = 10; // m, 광장 쪽 외벽에서 안쪽까지 (가정; 동과 겹치는 부분은 동 안에 묻힘)
// m, 보행로 동쪽 가장자리에서 외벽까지 (음수 = 가장자리보다 안쪽). 3201동 남서 모서리가 높은 단에 오도록 2 m 안쪽으로 (배치도 판독 오차 약 4 m 안)
const GAP = -2.0;
const FROM_Z = -45; // 투시도에서 건물이 이어지는 구간 (보행로 남북 범위, 추정)
const TO_Z = 62;

const path = (facilities.paths as unknown as { label: string; width: number; path: XZ[] }[]).find((p) => p.label === '보행로')!;

function resample(pts: XZ[], step: number): XZ[] {
  const out: XZ[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

export interface CenterStrip {
  /** 낮은 단 쪽 외벽선 (북→남) */
  front: XZ[];
  /** 높은 단 쪽 안쪽 선 */
  back: XZ[];
  ring: XZ[];
}

/** 보행로 중심선의 z 구간을 동쪽(+x)으로 offset(외벽)·offset+depth(안쪽)만큼 띄운 띠 */
function strip(fromZ: number, toZ: number, offset: number, depth: number): CenterStrip {
  const pts = resample(path.path, 3).filter(([, z]) => z >= fromZ && z <= toZ);
  const front: XZ[] = [];
  const back: XZ[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b[0] - a[0];
    const tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    // 진행 방향(북→남 또는 남→북)과 상관없이 동쪽(+x)을 향하는 법선
    let nx = -tz / l;
    let nz = tx / l;
    if (nx < 0) {
      nx = -nx;
      nz = -nz;
    }
    front.push([p[0] + nx * offset, p[1] + nz * offset]);
    back.push([p[0] + nx * (offset + depth), p[1] + nz * (offset + depth)]);
  });
  return { front, back, ring: [...front, ...[...back].reverse()] as XZ[] };
}

/** 중앙광장 동쪽 (광장 쪽 외벽은 보행로 동쪽 가장자리 밖) */
export const COMMUNITY_CENTER = strip(FROM_Z, TO_Z, path.width / 2 + GAP, CC_DEPTH);
/** 남쪽 띠: 경사로 남쪽부터 주차장 출입구 쪽까지, 외벽은 보행로 동쪽 가장자리 (깊이 8 m 가정) */
export const SOUTH_FROM_Z = 109;
export const COMMUNITY_CENTER_SOUTH = strip(SOUTH_FROM_Z, 200, path.width / 2, 8);
export const COMMUNITY_CENTERS = [COMMUNITY_CENTER, COMMUNITY_CENTER_SOUTH];

/** 단차선에 쓰는 외벽선: 외벽보다 0.3 m 안쪽 (옹벽 면과 외벽 면이 겹쳐 깜빡이지 않게) */
export const CENTER_STEP_LINES: XZ[][] = [
  strip(FROM_Z, TO_Z, path.width / 2 + GAP + 0.3, 0).front,
  strip(SOUTH_FROM_Z, 200, path.width / 2 + 0.3, 0).front,
];
