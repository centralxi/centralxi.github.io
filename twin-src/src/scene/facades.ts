// 건물 외벽 표현 (세대 내부 창밖 풍경용): 외벽 사각면에 층·창 무늬 텍스처를 입힌다.
// - 단지 동: 분양 홍보 조감도·중앙광장 투시도(images/wj_eyeview_img.jpg, wj_eyeview_img4.jpg)의 배색 — 참고.
//   밝은 회색 몸체, 동 양 끝 주황·노랑 마감, 짙은 회색 석재 저층부. 어느 동이 어떤 색인지는 확인하지 못해 동마다 돌려 가며 배정(추정)
// - 주변 아파트·건물: 실제 도색 자료가 없어 흔한 아파트 배색 몇 가지를 건물마다 돌려 씀 — 추정
// 표현용이며 창 개수·위치는 실제와 다르다.
import * as THREE from 'three';
import type { XZ } from '../domain/model';

/** 텍스처 한 장이 덮는 가로 길이(m): 창 4칸 */
export const BAY_SPAN = 12;
/** 주변 건물 층고 가정(m) — 텍스처 반복 단위 */
export const CONTEXT_FLOOR = 3;

/** 외벽 사각면. uv: u = 둘레를 따라 잰 길이 / BAY_SPAN, v = 높이 × vScale. pick: 이 면만 만들기 (가운데 점, 길이) */
export function wallGeometry(footprint: XZ[], h: number, vScale: number, pick?: (mid: XZ, len: number) => boolean): THREE.BufferGeometry {
  const n = footprint.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = footprint[i];
    const [x1, z1] = footprint[(i + 1) % n];
    area += x0 * z1 - x1 * z0;
  }
  const pos: number[] = [];
  const uv: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = footprint[i];
    const [x1, z1] = footprint[(i + 1) % n];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-3) continue;
    const u0 = run / BAY_SPAN;
    const u1 = (run + len) / BAY_SPAN;
    run += len;
    if (pick && !pick([(x0 + x1) / 2, (z0 + z1) / 2], len)) continue;
    const a = [x0, 0, z0, u0, 0];
    const b = [x1, 0, z1, u1, 0];
    const c = [x1, h, z1, u1, h * vScale];
    const d = [x0, h, z0, u0, h * vScale];
    // 바깥을 보게: (x, z) 평면 부호 면적이 양이면 a→b→c 순서가 바깥 면 (오른손 좌표, y 위)
    const tris = area > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    for (const t of tris) {
      pos.push(t[0], t[1], t[2]);
      uv.push(t[3], t[4]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** 평지붕 */
export function roofGeometry(footprint: XZ[], h: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, h, 0);
  return g.toNonIndexed();
}

// ── 텍스처 ────────────────────────────────────────────────────────────────
const W = 512; // 텍스처 가로 화소 = BAY_SPAN
const FLOOR_PX = 64;

function windowRow(ctx: CanvasRenderingContext2D, y: number, hpx: number, glass: string, frame: string, skip: number[] = []) {
  const bay = W / 4;
  for (let i = 0; i < 4; i++) {
    if (skip.includes(i)) continue;
    const x = i * bay + bay * 0.17;
    const w = bay * 0.66;
    const top = y + hpx * 0.2;
    const wh = hpx * 0.58;
    ctx.fillStyle = frame;
    ctx.fillRect(x - 2, top - 2, w + 4, wh + 4);
    const g = ctx.createLinearGradient(0, top, 0, top + wh);
    g.addColorStop(0, '#9fb3c2');
    g.addColorStop(0.35, glass);
    g.addColorStop(1, glass);
    ctx.fillStyle = g;
    ctx.fillRect(x, top, w, wh);
    ctx.fillStyle = frame; // 창 가운데 문설주
    ctx.fillRect(x + w / 2 - 1.5, top, 3, wh);
    // 발코니 난간 줄
    ctx.fillStyle = 'rgba(70,75,80,0.35)';
    ctx.fillRect(x - 4, top + wh * 0.62, w + 8, 2);
  }
}

function canvasTexture(c: HTMLCanvasElement, repeatT: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

export interface ComplexScheme {
  body: string; // 몸체 벽
  accent: string; // 동 양 끝 마감색
  base: string; // 저층부 석재
}

/** 투시도 배색 (참고): 밝은 회색 몸체 + 주황 / 노랑 / 짙은 주황 끝 마감, 짙은 회색 저층부 */
export const COMPLEX_SCHEMES: ComplexScheme[] = [
  { body: '#d5d6d4', accent: '#d27a2e', base: '#56534f' },
  { body: '#dcdcd9', accent: '#d9b24e', base: '#56534f' },
  { body: '#cfd1d1', accent: '#e19a3c', base: '#4f4c49' },
];
/** 저층부(석재) 층 수 */
const BASE_FLOORS = 3;
/** 동 긴 축 양 끝에서 이 거리 안의 외벽을 끝 마감색으로 (m) */
export const ACCENT_END = 9;

const complexCache = new Map<string, THREE.CanvasTexture>();
/** 단지 동 외벽: 건물 전체 높이를 한 장으로 (v 0 = 바닥, 1 = 옥상). 저층 몇 개 층은 석재 느낌의 짙은 색 */
export function complexFacadeTexture(wall: string, base: string, floors: number): THREE.CanvasTexture {
  const key = `${wall}:${base}:${floors}`;
  const hit = complexCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = floors * FLOOR_PX;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, c.height);
  for (let f = 0; f < floors; f++) {
    const y = c.height - (f + 1) * FLOOR_PX; // 캔버스는 위가 0 → 아래층부터
    const low = f < BASE_FLOORS;
    if (low) {
      ctx.fillStyle = base;
      ctx.fillRect(0, y, W, FLOOR_PX);
    }
    windowRow(ctx, y, FLOOR_PX, '#3f4a55', low ? '#3a3734' : '#5d6266');
    ctx.fillStyle = 'rgba(0,0,0,0.06)'; // 층 줄눈
    ctx.fillRect(0, y + FLOOR_PX - 2, W, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; // 옥상 난간
  ctx.fillRect(0, 0, W, 6);
  const t = canvasTexture(c, false);
  complexCache.set(key, t);
  return t;
}

/** 캐시한 단지 동 외벽 무늬를 모두 GPU에서 내리고 캐시도 비운다 (같은 무늬를 여러 동이 나눠 쓰므로 동마다 dispose하지 않음) */
export function releaseComplexFacadeTextures() {
  complexCache.forEach((t) => t.dispose());
  complexCache.clear();
}

/** 주변 건물 배색 (추정): [벽, 포인트] */
export const CONTEXT_APT_PALETTES: [string, string][] = [
  ['#e7e3d9', '#b7a287'],
  ['#e2e4e5', '#8e9ba7'],
  ['#ede6d8', '#c68e5b'],
  ['#dedbd3', '#7f8b79'],
  ['#e9e7e2', '#a7a39b'],
];
export const CONTEXT_OTHER_PALETTES: string[] = ['#c9c6bf', '#bdb7ad', '#d2cfc8'];

const contextCache = new Map<string, THREE.CanvasTexture>();
/** 주변 아파트: 한 개 층(CONTEXT_FLOOR m) × BAY_SPAN 무늬를 반복 */
export function contextAptTexture(i: number): THREE.CanvasTexture {
  const key = `apt${i}`;
  const hit = contextCache.get(key);
  if (hit) return hit;
  const [wall, accent] = CONTEXT_APT_PALETTES[i % CONTEXT_APT_PALETTES.length];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = FLOOR_PX;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, FLOOR_PX);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W / 4, FLOOR_PX);
  windowRow(ctx, 0, FLOOR_PX, '#55616c', '#d6d4ce');
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(0, FLOOR_PX - 2, W, 2);
  const t = canvasTexture(c, true);
  contextCache.set(key, t);
  return t;
}

/** 그 밖의 주변 건물(상가·학교 등): 벽 + 가로 유리 띠 */
export function contextOtherTexture(i: number): THREE.CanvasTexture {
  const key = `oth${i}`;
  const hit = contextCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = FLOOR_PX;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = CONTEXT_OTHER_PALETTES[i % CONTEXT_OTHER_PALETTES.length];
  ctx.fillRect(0, 0, W, FLOOR_PX);
  const g = ctx.createLinearGradient(0, FLOOR_PX * 0.25, 0, FLOOR_PX * 0.75);
  g.addColorStop(0, '#8fa3b1');
  g.addColorStop(1, '#4f5c66');
  ctx.fillStyle = g;
  ctx.fillRect(0, FLOOR_PX * 0.25, W, FLOOR_PX * 0.5);
  for (let x = 0; x < W; x += W / 8) {
    ctx.fillStyle = 'rgba(60,60,60,0.5)';
    ctx.fillRect(x, FLOOR_PX * 0.25, 3, FLOOR_PX * 0.5);
  }
  const t = canvasTexture(c, true);
  contextCache.set(key, t);
  return t;
}

/** 문자열·숫자 id → 작은 정수 (배색 돌려 쓰기용) */
export function hashIndex(id: string | number, n: number): number {
  const s = String(id);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h) % n;
}
