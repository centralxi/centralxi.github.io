// 중앙광장 동쪽 주민공동시설 (분양 배치도 '주민공동시설' 표기 + 중앙광장 투시도 images/wj_eyeview_img4.jpg, 참고·추정)
// 배치도의 둥근 보행로(중앙광장 둘레의 큰 호)를 따라 광장 쪽으로 유리·목재 외벽을 낸 낮은 건물이 있고, 지붕은 조경 데크다.
// 위치: 보행로 중심선을 동쪽(광장 반대쪽)으로 띄운 선. 높이·깊이는 투시도를 보고 정한 가정값(실측 아님).
// 실제로는 동쪽 지면이 데크 높이만큼 높아 보이지만, 이 모형은 지면을 평평하다고 가정한다.
import facilities from '../data/facilities.json';
import type { XZ } from './model';

export const CC_HEIGHT = 4.6; // m, 외벽 높이 (가정)
export const CC_DEPTH = 10; // m, 광장 쪽 외벽에서 안쪽까지 (가정; 동과 겹치는 부분은 동 안에 묻힘)
const GAP = 0.6; // m, 보행로 가장자리에서 외벽까지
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

/** 광장 쪽 외벽선(front)과 안쪽 선(back), 같은 개수의 점 */
export const COMMUNITY_CENTER = (() => {
  const pts = resample(path.path, 3).filter(([, z]) => z >= FROM_Z && z <= TO_Z);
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
    const f = path.width / 2 + GAP;
    front.push([p[0] + nx * f, p[1] + nz * f]);
    back.push([p[0] + nx * (f + CC_DEPTH), p[1] + nz * (f + CC_DEPTH)]);
  });
  return { front, back, ring: [...front, ...[...back].reverse()] as XZ[] };
})();
