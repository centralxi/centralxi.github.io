// 주변 환경 레이어: OSM 하천(창곡천·장지천 등)·수면·녹지·공원·도로를 바닥에 깔고, 공원·하천변에 단순한 나무를 세운다.
// 폭이 없는 하천·도로는 종류별 일반값(추정). 하천변 녹지 띠와 나무는 표현용(위치·수량 실제와 다름).
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ENV_AREAS, ENV_LINES, type AreaKind } from '../domain/env';
import type { XZ } from '../domain/model';

/** 폴리라인 → 폭 w의 바닥 띠 (꺾이는 곳은 마이터, 너무 뾰족하면 제한) */
export function ribbon(path: XZ[], w: number, y: number): THREE.BufferGeometry | null {
  if (path.length < 2) return null;
  const half = w / 2;
  const left: number[][] = [];
  const right: number[][] = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    const d0 = norm(i > 0 ? [p[0] - a[0], p[1] - a[1]] : [b[0] - p[0], b[1] - p[1]]);
    const d1 = norm(i < path.length - 1 ? [b[0] - p[0], b[1] - p[1]] : d0);
    let n = norm([-(d0[1] + d1[1]), d0[0] + d1[0]]);
    if (!Number.isFinite(n[0])) n = [-d0[1], d0[0]];
    const cos = n[0] * -d0[1] + n[1] * d0[0];
    const m = half / Math.max(cos, 0.5);
    left.push([p[0] + n[0] * m, p[1] + n[1] * m]);
    right.push([p[0] - n[0] * m, p[1] - n[1] * m]);
  }
  const pos: number[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const [l0, l1, r0, r1] = [left[i], left[i + 1], right[i], right[i + 1]];
    // 위(+y)를 보는 면
    pos.push(l0[0], y, l0[1], r0[0], y, r0[1], l1[0], y, l1[1]);
    pos.push(l1[0], y, l1[1], r0[0], y, r0[1], r1[0], y, r1[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fixUp(g);
  return g;
}

function norm([x, z]: number[]): [number, number] {
  const l = Math.hypot(x, z);
  return [x / l, z / l];
}

/** 삼각형이 아래를 보면 뒤집는다 (바닥 띠·면은 모두 위를 봐야 그림자·빛이 맞음) */
function fixUp(g: THREE.BufferGeometry) {
  const p = g.attributes.position.array as Float32Array;
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i], uz = p[i + 5] - p[i + 2];
    const vx = p[i + 6] - p[i], vz = p[i + 8] - p[i + 2];
    if (uz * vx - ux * vz < 0) {
      for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
    }
  }
  g.computeVertexNormals();
}

export function areaGeometry(ring: XZ[], y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  g.deleteAttribute('uv'); // 띠(ribbon)와 합칠 수 있게 속성을 맞춤
  return g.toNonIndexed();
}

function mergeAll(list: (THREE.BufferGeometry | null)[]): THREE.BufferGeometry | null {
  const gs = list.filter((g): g is THREE.BufferGeometry => !!g);
  if (!gs.length) return null;
  const m = mergeGeometries(gs);
  gs.forEach((g) => g.dispose());
  return m;
}

// 그리는 순서(아래 → 위)와 색. 바닥 위 얇은 면끼리 깜빡이지 않게 깊이는 쓰지 않고 순서로 덮는다
const LAYER_STYLE: { key: string; color: string; order: number; roughness?: number }[] = [
  { key: 'bank', color: '#9db57f', order: 1 },
  { key: 'green', color: '#a9c08a', order: 2 },
  { key: 'wood', color: '#7f9e66', order: 2 },
  { key: 'pitch', color: '#8fb67a', order: 3 },
  { key: 'playground', color: '#d6c7a6', order: 3 },
  { key: 'water', color: '#6f9cb6', order: 4, roughness: 0.25 },
  { key: 'road', color: '#8e8d89', order: 5 },
];

const TREE_SPACING_STREAM = 9; // m, 하천변 나무 간격 (표현용)
const TREE_AREA_PER = 150; // ㎡당 1그루 (공원·숲, 표현용)
const MAX_TREES = 2500;

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function inside(x: number, z: number, ring: XZ[]) {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) r = !r;
  }
  return r;
}

function treePositions(): XZ[] {
  const out: XZ[] = [];
  const rnd = rand(97);
  // 하천 양쪽
  for (const l of ENV_LINES) {
    if (l.kind !== 'water' || !l.name) continue;
    const off = l.width / 2 + 3.5;
    for (let i = 0; i + 1 < l.path.length; i++) {
      const [ax, az] = l.path[i];
      const [bx, bz] = l.path[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const [nx, nz] = [-(bz - az) / len, (bx - ax) / len];
      for (let s = rnd() * TREE_SPACING_STREAM; s < len; s += TREE_SPACING_STREAM) {
        const t = s / len;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        out.push([x + nx * off, z + nz * off], [x - nx * off, z - nz * off]);
      }
    }
  }
  // 공원·숲 (운동장·놀이터 제외)
  for (const a of ENV_AREAS) {
    if (a.kind !== 'green' && a.kind !== 'wood') continue;
    const xs = a.ring.map((p) => p[0]);
    const zs = a.ring.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const area = Math.abs(a.ring.reduce((s, [x, z], i) => { const [x2, z2] = a.ring[(i + 1) % a.ring.length]; return s + x * z2 - x2 * z; }, 0)) / 2;
    const n = Math.min(400, Math.floor(area / (a.kind === 'wood' ? TREE_AREA_PER / 3 : TREE_AREA_PER)));
    for (let k = 0, tries = 0; k < n && tries < n * 4; tries++) {
      const x = x0 + rnd() * (x1 - x0);
      const z = z0 + rnd() * (z1 - z0);
      if (inside(x, z, a.ring)) {
        out.push([x, z]);
        k++;
      }
    }
  }
  return out.slice(0, MAX_TREES);
}

function Trees() {
  const { crown, trunk, count } = useMemo(() => {
    const pts = treePositions();
    const crownG = new THREE.IcosahedronGeometry(1, 0);
    const trunkG = new THREE.CylinderGeometry(0.15, 0.2, 1, 5);
    const crownM = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: '#6f8f55', roughness: 0.9, flatShading: true }), pts.length);
    const trunkM = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#6b5643', roughness: 1 }), pts.length);
    const rnd = rand(5);
    const m = new THREE.Matrix4();
    pts.forEach(([x, z], i) => {
      const h = 5 + rnd() * 4; // 나무 높이 5~9 m (표현용)
      const r = h * 0.3;
      m.compose(new THREE.Vector3(x, h - r, z), new THREE.Quaternion(), new THREE.Vector3(r, r * 1.15, r));
      crownM.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(x, (h - r) / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h - r, 1));
      trunkM.setMatrixAt(i, m);
    });
    crownM.computeBoundingSphere();
    trunkM.computeBoundingSphere();
    return { crown: crownM, trunk: trunkM, count: pts.length };
  }, []);
  useEffect(
    () => () => {
      for (const im of [crown, trunk]) {
        im.geometry.dispose();
        (im.material as THREE.Material).dispose();
        im.dispose();
      }
    },
    [crown, trunk],
  );
  if (!count) return null;
  return (
    <group>
      <primitive object={crown} />
      <primitive object={trunk} />
    </group>
  );
}

export function EnvironmentLayer() {
  const geo = useMemo(() => {
    const by: Record<string, (THREE.BufferGeometry | null)[]> = {};
    const add = (k: string, g: THREE.BufferGeometry | null) => (by[k] ??= []).push(g);
    for (const a of ENV_AREAS) add(a.kind as AreaKind, areaGeometry(a.ring, 0.1));
    for (const l of ENV_LINES) {
      if (l.kind === 'water') {
        add('water', ribbon(l.path, l.width, 0.1));
        if (l.name) add('bank', ribbon(l.path, l.width + 14, 0.1)); // 하천변 녹지 띠 (표현용)
      } else add('road', ribbon(l.path, l.width, 0.1));
    }
    return Object.fromEntries(Object.entries(by).map(([k, list]) => [k, mergeAll(list)]));
  }, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g?.dispose()), [geo]);

  return (
    <group>
      {LAYER_STYLE.map(({ key, color, order, roughness }) =>
        geo[key] ? (
          <mesh key={key} geometry={geo[key]!} renderOrder={order} receiveShadow>
            <meshStandardMaterial
              color={color}
              roughness={roughness ?? 1}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-4 - order}
            />
          </mesh>
        ) : null,
      )}
      <Trees />
    </group>
  );
}
