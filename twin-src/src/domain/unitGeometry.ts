// 호수(라인×층) 셀 형상. 렌더링과 분석(일조·조망) 모듈이 공통으로 쓴다.
//
// - 라인 영역: 동 외곽선(OSM)을 라인 앵커(단지 배치도의 라인 번호 위치를 OSM에 정합한 점)로
//   보로노이 분할한 다각형. 코어·계단실도 가까운 라인에 포함되므로 실제 세대 경계가 아니다 → 추정.
// - 층 높이: 대장 높이 ÷ 지상층수의 균등 층고 → 추정 (옥상 파라펫 등이 섞여 실제 층고보다 약간 큼).
// - 향: 라인 영역의 외벽(원래 외곽선 위에 놓인 변)을 같은 방향으로 이어진 줄기로 묶고, 가장 긴 줄기의
//   절반 이상인 줄기 중 가장 남쪽을 향한 것의 바깥 법선 (국내 공동주택의 남향 우선 관례). → 추정
//   끝 세대는 측벽이 정면만큼 길어 '가장 긴 벽' 규칙만으로는 측벽이 잡히기 때문.
import anchors from '../data/line_anchors.json';
import type { Field } from '../data/provenance';
import { polygonArea } from '../geo/projection';
import type { XZ } from './model';

export interface LineCell {
  line: number;
  polygon: XZ[]; // 로컬 [x, z]
  area: number;
  anchor: XZ;
  center: XZ;
  /** 외벽 방향(바깥 법선) 방위각, 북=0 시계방향 */
  aspect: Field<number>;
  /** 향을 정한 주 외벽 줄기: 양 끝점·바깥 단위법선 (창 기준점 추정에 사용) */
  facade: Facade | null;
}

export interface Facade {
  a: XZ;
  b: XZ;
  normal: XZ;
  length: number;
}

/** 주 외벽 후보: 가장 긴 외벽 줄기 대비 길이 비율 */
const MAIN_WALL_RATIO = 0.5;

const ANCHORS = anchors.dongs as Record<string, { rule: string; lines: { line: number; local: number[] }[] }>;
export const LINE_ANCHOR_INFO = { affineRms: anchors.affine.rmsMeters, failures: anchors.failures };

/** 다각형을 반평면 a·p ≤ b 로 자른다 (Sutherland–Hodgman, 반평면 하나) */
function clipHalfPlane(poly: XZ[], a: XZ, b: number): XZ[] {
  const out: XZ[] = [];
  const f = (p: XZ) => a[0] * p[0] + a[1] * p[1] - b;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const fp = f(p);
    const fq = f(q);
    if (fp <= 0) out.push(p);
    if (fp * fq < 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

function centroidOfPolygon(pts: XZ[]): XZ {
  let a = 0;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    const c = x1 * z2 - x2 * z1;
    a += c;
    cx += (x1 + x2) * c;
    cz += (z1 + z2) * c;
  }
  if (Math.abs(a) < 1e-9) return pts[0];
  return [cx / (3 * a), cz / (3 * a)];
}

function signedArea(pts: XZ[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    s += x1 * z2 - x2 * z1;
  }
  return s / 2;
}

/** 점 p가 선분 ab 위(허용 오차 tol)에 있는가 */
function onSegment(p: XZ, a: XZ, b: XZ, tol = 0.05): boolean {
  const abx = b[0] - a[0];
  const abz = b[1] - a[1];
  const len2 = abx * abx + abz * abz;
  if (len2 < 1e-12) return false;
  const t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * abz) / len2;
  if (t < -1e-6 || t > 1 + 1e-6) return false;
  const dx = a[0] + t * abx - p[0];
  const dz = a[1] + t * abz - p[1];
  return dx * dx + dz * dz < tol * tol;
}

/** 로컬 [x(동), z(남)] 방향 벡터 → 방위각(북=0 시계방향) */
export function azimuthOf(dx: number, dz: number): number {
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

function aspectOf(cell: XZ[], footprint: XZ[]): { aspect: Field<number>; facade: Facade | null } {
  // 원래 외곽선 위에 놓인 셀의 변 = 외벽
  const ccw = signedArea(cell) > 0; // x-z 평면에서 부호 (z가 남쪽이라 화면상 방향과 반대)
  const walls: { len: number; az: number; contiguous: boolean; p: XZ; q: XZ }[] = [];
  let prevIdx = -2;
  for (let i = 0; i < cell.length; i++) {
    const p = cell[i];
    const q = cell[(i + 1) % cell.length];
    const mid: XZ = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const exterior = footprint.some((a, j) => onSegment(mid, a, footprint[(j + 1) % footprint.length]));
    if (!exterior) continue;
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    // 바깥 법선: 반시계(양의 면적) 다각형이면 (dz, −dx)
    const nx = ccw ? dz : -dz;
    const nz = ccw ? -dx : dx;
    walls.push({ len, az: azimuthOf(nx, nz), contiguous: prevIdx === i - 1, p, q });
    prevIdx = i;
  }
  if (!walls.length) return { aspect: { value: null, status: 'unknown', source: '외벽 변을 찾지 못함' }, facade: null };
  // 연속한 같은 방향(10° 이내) 외벽은 한 줄기로 합친다. 방향별 합산은 코어 돌출부의 홈 벽까지 더해져 쓰지 않는다.
  const runs: { len: number; az: number; a: XZ; b: XZ }[] = [];
  const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  for (const w of walls) {
    const last = runs[runs.length - 1];
    if (last && w.contiguous && angDiff(last.az, w.az) < 10) {
      last.len += w.len;
      last.b = w.q;
    } else runs.push({ len: w.len, az: w.az, a: w.p, b: w.q });
  }
  const longest = Math.max(...runs.map((r) => r.len));
  const southness = (az: number) => Math.cos(((az - 180) * Math.PI) / 180);
  const best = runs
    .filter((r) => r.len >= longest * MAIN_WALL_RATIO)
    .reduce((a, b) => (southness(b.az) > southness(a.az) ? b : a));
  const rad = (best.az * Math.PI) / 180;
  return {
    aspect: {
      value: Math.round(best.az),
      status: 'estimated',
      source: `라인 영역 외벽 중 가장 긴 줄기의 ${MAIN_WALL_RATIO * 100}% 이상인 것에서 가장 남쪽을 향한 방향 (남향 우선 관례 가정) — 창 위치 미확인`,
    },
    facade: { a: best.a, b: best.b, normal: [Math.sin(rad), -Math.cos(rad)], length: best.len },
  };
}

export function lineCellsFor(dongId: number, footprint: XZ[]): LineCell[] | null {
  const a = ANCHORS[String(dongId)];
  if (!a) return null;
  const sites = a.lines.map((l) => l.local as unknown as XZ);
  return a.lines.map((l, i) => {
    let poly = footprint.slice();
    const s = sites[i];
    for (let j = 0; j < sites.length; j++) {
      if (j === i) continue;
      const o = sites[j];
      // |p−s|² ≤ |p−o|²  ⇔  2(o−s)·p ≤ |o|² − |s|²
      const n: XZ = [2 * (o[0] - s[0]), 2 * (o[1] - s[1])];
      const b = o[0] * o[0] + o[1] * o[1] - s[0] * s[0] - s[1] * s[1];
      poly = clipHalfPlane(poly, n, b);
      if (poly.length < 3) break;
    }
    return {
      line: l.line,
      polygon: poly,
      area: poly.length >= 3 ? polygonArea(poly) : 0,
      anchor: s,
      center: poly.length >= 3 ? centroidOfPolygon(poly) : s,
      ...(poly.length >= 3
        ? aspectOf(poly, footprint)
        : { aspect: { value: null, status: 'unknown' as const, source: '셀 없음' }, facade: null }),
    };
  });
}

export const DIRECTION_8 = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
export const dir8 = (az: number) => DIRECTION_8[Math.round(az / 45) % 8];
