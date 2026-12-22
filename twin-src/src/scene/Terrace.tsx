// 높은 단 (지면 두 단, 추정 — domain/terraceStep.ts): 윗면과 옹벽.
// 단지 밖 도로·주변 지형은 평평한 0 m로 두므로 동쪽 단지 경계도 옹벽으로 보인다 (실제 경계 높이 미확인).
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { XZ } from '../domain/model';
import { groundAt, NORTH_RAMP, RAMP, RAMP_MID, stepLineX, TERRACE_STEP, UPPER_RING } from '../domain/terrace';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { areaGeometry } from './Environment';

export const UPPER_GROUND_COLOR = '#9fbd7c';
const WALL_COLOR = '#b9b3a6';

/** 닫힌 외곽선을 따라 y0~y1 세로 벽 */
function ringWall(ring: XZ[], y0: number, y1: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * 바닥에 깐 얇은 면(길·잔디·놀이터 바닥)을 두 단 지면에 얹는다.
 * 단차선 가까이(가장 긴 변 길이 안)에 걸친 삼각형만 변 길이 MAX 이하로 쪼갠 뒤, 삼각형마다 가운데 점의 지면 높이만큼 올린다
 * (단차선에서 세로로 늘어나지 않게). 단차선에서 먼 삼각형은 그대로 한 높이로.
 */
export function drapeOnGround(g: THREE.BufferGeometry, max = 2.5): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const p = src.getAttribute('position');
  const out: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => {
    const l = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(b[0] - c[0], b[2] - c[2]), Math.hypot(c[0] - a[0], c[2] - a[2]));
    const da = a[0] - stepLineX(a[2]);
    const db = b[0] - stepLineX(b[2]);
    const dc = c[0] - stepLineX(c[2]);
    const far = Math.sign(da) === Math.sign(db) && Math.sign(db) === Math.sign(dc) && Math.min(Math.abs(da), Math.abs(db), Math.abs(dc)) > l;
    if (l > max && !far) {
      // 가장 긴 변을 반으로
      const m = (u: number[], v: number[]) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
      const ab = Math.hypot(a[0] - b[0], a[2] - b[2]);
      const bc = Math.hypot(b[0] - c[0], b[2] - c[2]);
      if (ab === l) { const d = m(a, b); tri(a, d, c); tri(d, b, c); }
      else if (bc === l) { const d = m(b, c); tri(a, b, d); tri(a, d, c); }
      else { const d = m(c, a); tri(a, b, d); tri(d, b, c); }
      return;
    }
    const y = groundAt((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3);
    out.push(a[0], a[1] + y, a[2], b[0], b[1] + y, b[2], c[0], c[1] + y, c[2]);
  };
  for (let i = 0; i + 2 < p.count; i += 3)
    tri([p.getX(i), p.getY(i), p.getZ(i)], [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)], [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)]);
  if (src !== g) src.dispose();
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  r.computeVertexNormals();
  return r;
}

/** 북쪽 굽은 경사로 (domain/terrace.ts NORTH_RAMP): 완만한 윗면 바닥 + 양옆 옹벽·난간 턱 */
function northRampGeometry(): { floor: THREE.BufferGeometry; wall: THREE.BufferGeometry } {
  const pts = NORTH_RAMP.path;
  const half = NORTH_RAMP.width / 2;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  const left: XZ[] = [];
  const right: XZ[] = [];
  const hs: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const norm = (x: number, z: number): XZ => {
      const l = Math.hypot(x, z) || 1;
      return [x / l, z / l];
    };
    const d0 = i > 0 ? norm(p[0] - a[0], p[1] - a[1]) : norm(b[0] - p[0], b[1] - p[1]);
    const d1 = i < pts.length - 1 ? norm(b[0] - p[0], b[1] - p[1]) : d0;
    const [nx, nz] = norm(-(d0[1] + d1[1]), d0[0] + d1[0]);
    const cos = Math.max(0.5, nx * -d0[1] + nz * d0[0]);
    const m = half / cos;
    left.push([p[0] + nx * m, p[1] + nz * m]);
    right.push([p[0] - nx * m, p[1] - nz * m]);
    hs.push(0.06 + (cum[i] / total) * (TERRACE_STEP - 0.01)); // 0.06 m(낮은 단 위) → TERRACE_STEP + 0.05 m(높은 단과 같은 높이)
  }
  const fPos: number[] = [];
  const wPos: number[] = [];
  const pushQuad = (arr: number[], a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) => {
    arr.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const [l0, l1, r0, r1] = [left[i], left[i + 1], right[i], right[i + 1]];
    const [h0, h1] = [hs[i], hs[i + 1]];
    // 윗면 (+y 법선)
    pushQuad(fPos, [l0[0], h0, l0[1]], [l1[0], h1, l1[1]], [r1[0], h1, r1[1]], [r0[0], h0, r0[1]]);
    // 양옆 옹벽 + 낮은 턱(0.35 m) — 경사로가 공중에 떠 보이지 않게 바닥(0 m)까지 채움
    const c0 = h0 + (h0 > 0.4 ? 0.35 : 0);
    const c1 = h1 + (h1 > 0.4 ? 0.35 : 0);
    pushQuad(wPos, [l0[0], 0, l0[1]], [l1[0], 0, l1[1]], [l1[0], c1, l1[1]], [l0[0], c0, l0[1]]);
    pushQuad(wPos, [r1[0], 0, r1[1]], [r0[0], 0, r0[1]], [r0[0], c0, r0[1]], [r1[0], c1, r1[1]]);
  }
  const make = (pos: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };
  return { floor: make(fPos), wall: make(wPos) };
}

/** x xa~xb, z za~zb 상자. 밑면 0, 윗면은 za에서 ha → zb에서 hb로 기움 */
function slab(xa: number, xb: number, za: number, zb: number, ha: number, hb: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const zHi = p.getZ(i) > 0;
    p.setXYZ(i, p.getX(i) < 0 ? xa : xb, p.getY(i) < 0 ? 0 : zHi ? hb : ha, zHi ? zb : za);
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

/** 남쪽 경사로 (domain/terrace.ts RAMP): 두 경사로·참은 바닥, 칸막이·난간은 벽 */
function rampGeometry(): { floor: THREE.BufferGeometry; wall: THREE.BufferGeometry } {
  const R = RAMP;
  const half = TERRACE_STEP / 2;
  const d = R.divider / 2;
  const RAIL = 1.0;
  const floor = mergeGeometries([
    slab(R.x0, RAMP_MID - d, R.z0, R.zL, 0.02, half), // 서쪽: 낮은 단에서 남쪽으로 오름
    slab(RAMP_MID + d, R.x1, R.z0, R.zL, TERRACE_STEP, half), // 동쪽: 참에서 북쪽으로 오름
    slab(R.x0, R.x1, R.zL, R.z1, half, half), // 참
  ]);
  const wall = mergeGeometries([
    slab(RAMP_MID - d, RAMP_MID + d, R.z0, R.zL, TERRACE_STEP + RAIL, half + RAIL), // 칸막이 (동쪽 경사로 난간 높이)
    slab(R.x0 - 0.25, R.x0, R.z0 + 1.5, R.z1, RAIL + (1.5 / (R.zL - R.z0)) * half, half + RAIL), // 서쪽 난간 (북쪽 입구 쪽은 열림)
    slab(RAMP_MID + d, R.x1, R.z0 - 0.25, R.z0, TERRACE_STEP + RAIL, TERRACE_STEP + RAIL), // 동쪽 경사로 북쪽 끝 난간
    slab(R.x0 - 0.25, R.x1, R.z1, R.z1 + 0.25, half + RAIL, half + RAIL), // 참 남쪽 난간
  ]);
  return { floor, wall };
}

export function Terrace() {
  const parts = useMemo(
    () => ({ top: areaGeometry(UPPER_RING, TERRACE_STEP + 0.05), wall: ringWall(UPPER_RING, 0, TERRACE_STEP + 0.05), northRamp: northRampGeometry(), ramp: rampGeometry() }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [parts.top, parts.wall, parts.northRamp.floor, parts.northRamp.wall, parts.ramp.floor, parts.ramp.wall]) g.dispose();
    },
    [parts],
  );
  return (
    <group>
      <mesh geometry={parts.top} receiveShadow>
        <meshStandardMaterial color={UPPER_GROUND_COLOR} roughness={1} />
      </mesh>
      <mesh geometry={parts.wall} castShadow receiveShadow>
        <meshStandardMaterial color={WALL_COLOR} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.northRamp.floor} castShadow receiveShadow>
        <meshStandardMaterial color="#d9d2c3" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.northRamp.wall} castShadow receiveShadow>
        <meshStandardMaterial color={WALL_COLOR} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.ramp.floor} castShadow receiveShadow>
        <meshStandardMaterial color="#d3cfc6" roughness={1} />
      </mesh>
      <mesh geometry={parts.ramp.wall} castShadow receiveShadow>
        <meshStandardMaterial color={WALL_COLOR} roughness={1} />
      </mesh>
    </group>
  );
}
