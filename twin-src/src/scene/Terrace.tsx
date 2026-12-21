// 높은 단 (지면 두 단, 추정 — domain/terraceStep.ts): 윗면과 옹벽.
// 단지 밖 도로·주변 지형은 평평한 0 m로 두므로 동쪽 단지 경계도 옹벽으로 보인다 (실제 경계 높이 미확인).
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { XZ } from '../domain/model';
import { groundAt, TERRACE_STEP, UPPER_RING } from '../domain/terrace';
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
 * 삼각형을 변 길이 MAX 이하로 쪼갠 뒤, 삼각형마다 가운데 점의 지면 높이만큼 올린다 (단차선에서 세로로 늘어나지 않게).
 */
export function drapeOnGround(g: THREE.BufferGeometry, max = 2.5): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const p = src.getAttribute('position');
  const out: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => {
    const l = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(b[0] - c[0], b[2] - c[2]), Math.hypot(c[0] - a[0], c[2] - a[2]));
    if (l > max) {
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

export function Terrace() {
  const parts = useMemo(() => ({ top: areaGeometry(UPPER_RING, TERRACE_STEP + 0.05), wall: ringWall(UPPER_RING, 0, TERRACE_STEP + 0.05) }), []);
  useEffect(() => () => { parts.top.dispose(); parts.wall.dispose(); }, [parts]);
  return (
    <group>
      <mesh geometry={parts.top} receiveShadow>
        <meshStandardMaterial color={UPPER_GROUND_COLOR} roughness={1} />
      </mesh>
      <mesh geometry={parts.wall} castShadow receiveShadow>
        <meshStandardMaterial color={WALL_COLOR} roughness={1} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
