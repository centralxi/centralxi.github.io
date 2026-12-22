// 단지 안 시설 (분양 배치도 판독, 참고·추정): 어린이놀이터·주민운동시설·휴게소(정자)·중앙광장·연못·보행로.
// 위치는 배치도 → 장면 아핀 변환(오차 약 4 m), 형태(놀이기구·운동기구·정자)는 표현용 단순 입체. 단지 안 나무도 표현용.
import { groundAt, NORTH_RAMP, RAMP, stepLineX } from '../domain/terrace';
import { drapeOnGround } from './Terrace';
import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import facilities from '../data/facilities.json';
import { COMPLEX_BOUNDARY, DONGS, type XZ } from '../domain/model';
import { COMMUNITY_CENTERS } from '../domain/communityCenter';
import { CommunityCenter } from './CommunityCenter';
import { areaGeometry, inside, ribbon } from './Environment';
import type { LayerProps } from './layers';

export type SpotKind = 'playground' | 'fitness' | 'rest';
export interface Spot {
  kind: SpotKind;
  label: string;
  center: XZ;
  size: [number, number];
  rot: number;
}
export const SPOTS = facilities.spots as Spot[];
const AREAS = facilities.areas as { kind: 'pond' | 'lawn' | 'paved'; label: string; ring: XZ[] }[];
const PATHS = facilities.paths as { kind: string; label: string; width: number; path: XZ[] }[];
/** 중앙광장 넓은 잔디 (표현용·추정): 배치도에서 '중앙 광장' 글자가 있는 초록 공간(108동 남쪽·110동 북동쪽·둥근 보행로 서쪽)을
 *  중앙광장 투시도(images/wj_eyeview_img4.jpg)처럼 나무 없는 잔디로. 경계는 배치도를 보고 손으로 잡은 값 */
export const OPEN_LAWN: XZ[] = [
  [-58, 2], [-45, -3], [-20, -3], [1, -3], [2, 10], [0, 30], [-5, 52], [-11, 68], [-17, 77], [-26, 80], [-19, 66], [-18, 29], [-40, 29], [-58, 22],
];

type Mat = 'post' | 'roof' | 'deck' | 'red' | 'yellow' | 'blue' | 'steel' | 'wood';
const MAT_COLOR: Record<Mat, string> = {
  post: '#e8e4dc',
  roof: '#6d5848',
  deck: '#a07a55',
  red: '#d65a3f',
  yellow: '#e8b23a',
  blue: '#3f7fb5',
  steel: '#b9c0c6',
  wood: '#8a6a4a',
};

function box(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g.toNonIndexed();
}

/** 놀이터: 기둥 4개 + 1.2 m 단 + 지붕, 미끄럼틀, 그네 틀 */
function playground(w: number): [THREE.BufferGeometry, Mat][] {
  const out: [THREE.BufferGeometry, Mat][] = [];
  const tx = -w * 0.18;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push([box(0.12, 2.6, 0.12, tx + sx * 0.9, 1.3, sz * 0.9), 'yellow']);
  out.push([box(2, 0.1, 2, tx, 1.2, 0), 'blue']);
  const roof = new THREE.ConeGeometry(1.6, 0.9, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(tx, 3.05, 0);
  out.push([roof.toNonIndexed(), 'red']);
  const slide = new THREE.BoxGeometry(0.6, 0.06, 2.6);
  slide.rotateX(Math.atan2(1.2, 2.3));
  slide.translate(tx, 0.62, 2.1);
  out.push([slide.toNonIndexed(), 'red']);
  // 그네
  const sx = w * 0.25;
  for (const z of [-1.2, 1.2]) {
    const a = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6);
    a.rotateX(0.25);
    a.translate(sx, 1.15, z);
    out.push([a.toNonIndexed(), 'steel']);
  }
  out.push([box(0.08, 0.08, 2.5, sx, 2.3, 0), 'steel']);
  for (const z of [-0.5, 0.5]) out.push([box(0.45, 0.05, 0.2, sx, 0.45, z), 'red']);
  return out;
}

/** 운동시설: 철봉·평행봉·스트레칭 기구 같은 기둥과 가로대 */
function fitness(w: number): [THREE.BufferGeometry, Mat][] {
  const out: [THREE.BufferGeometry, Mat][] = [];
  const xs = [-w * 0.3, 0, w * 0.3];
  xs.forEach((x, i) => {
    const h = [2.1, 1.2, 1.5][i];
    out.push([box(0.08, h, 0.08, x - 0.6, h / 2, 0), 'blue']);
    out.push([box(0.08, h, 0.08, x + 0.6, h / 2, 0), 'blue']);
    out.push([box(1.28, 0.06, 0.06, x, h, 0), 'steel']);
  });
  return out;
}

/** 휴게소(정자): 나무 데크 + 기둥 4개 + 모임지붕 + 벤치 */
function rest(w: number): [THREE.BufferGeometry, Mat][] {
  const out: [THREE.BufferGeometry, Mat][] = [];
  const s = Math.min(w, 5) / 2;
  out.push([box(2 * s, 0.35, 2 * s, 0, 0.175, 0), 'deck']);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push([box(0.2, 2.4, 0.2, sx * (s - 0.2), 1.55, sz * (s - 0.2)), 'wood']);
  const roof = new THREE.ConeGeometry(s * 1.55, 1.1, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 3.3, 0);
  out.push([roof.toNonIndexed(), 'roof']);
  for (const z of [-(s - 0.45), s - 0.45]) out.push([box(2 * s - 0.8, 0.08, 0.35, 0, 0.8, z), 'wood']);
  return out;
}

function nearPath(x: number, z: number, path: XZ[], r: number) {
  return path.some((p, i) => {
    const q = path[i + 1];
    if (!q) return Math.hypot(x - p[0], z - p[1]) < r;
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < r;
  });
}

/** 벚나무 줄 (표현용): 배치도에서 분홍 나무가 그려진 중앙광장 북쪽 둥근 보행로 양쪽 */
function cherryTrees(): XZ[] {
  const p = PATHS.find((x) => x.label === '보행로');
  if (!p) return [];
  const out: XZ[] = [];
  const pts = p.path.filter(([, z]) => z < -45);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    for (let d = 0; d < len; d += 7)
      for (const side of [-1, 1]) {
        const off = side * (p.width / 2 + 2.2);
        const x = ax + ((bx - ax) * d) / len + nx * off;
        const z = az + ((bz - az) * d) / len + nz * off;
        if (DONGS.some((f) => inside(x, z, f.footprint))) continue;
        if (nearPath(x, z, NORTH_RAMP.path, NORTH_RAMP.width / 2 + 1.5)) continue;
        out.push([x, z]);
      }
  }
  return out;
}

/** 단지 안 나무 자리 (표현용): 동·시설·길·연못을 피해 격자 + 흔들기 */
function complexTrees(): XZ[] {
  const out: XZ[] = [];
  let s = 12345;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const xs = COMPLEX_BOUNDARY.map((p) => p[0]);
  const zs = COMPLEX_BOUNDARY.map((p) => p[1]);
  const near = (x: number, z: number, path: XZ[], r: number) =>
    path.some((p, i) => {
      const q = path[i + 1];
      if (!q) return Math.hypot(x - p[0], z - p[1]) < r;
      const dx = q[0] - p[0];
      const dz = q[1] - p[1];
      const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < r;
    });
  const dongBuf = DONGS.map((d) => d.footprint);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 11)
    for (let z = Math.min(...zs); z < Math.max(...zs); z += 11) {
      const px = x + (rnd() - 0.5) * 7;
      const pz = z + (rnd() - 0.5) * 7;
      if (!inside(px, pz, COMPLEX_BOUNDARY)) continue;
      if (near(px, pz, COMPLEX_BOUNDARY, 3)) continue;
      if (dongBuf.some((f) => inside(px, pz, f) || near(px, pz, [...f, f[0]], 7))) continue;
      if (PATHS.some((p) => near(px, pz, p.path, p.width / 2 + 2.5))) continue;
      if (AREAS.some((a) => inside(px, pz, a.ring) || near(px, pz, [...a.ring, a.ring[0]], 2.5))) continue;
      if (inside(px, pz, OPEN_LAWN)) continue;
      if (COMMUNITY_CENTERS.some((c) => inside(px, pz, c.ring) || near(px, pz, c.front, 4))) continue;
      // 옹벽 가장자리·북/남 경사로 위에는 심지 않음
      if (px > RAMP.x0 - 2 && px < RAMP.x1 + 2 && pz > RAMP.z0 - 2 && pz < RAMP.z1 + 2) continue;
      if (Math.abs(px - stepLineX(pz)) < 3) continue;
      if (near(px, pz, NORTH_RAMP.path, NORTH_RAMP.width / 2 + 2)) continue;
      if (SPOTS.some((sp) => Math.hypot(px - sp.center[0], pz - sp.center[1]) < Math.max(...sp.size) / 2 + 3)) continue;
      out.push([px, pz]);
    }
  return out;
}

const GROUND: { key: string; color: string; order: number }[] = [
  { key: 'lawn', color: '#74ad3f', order: 6 },
  { key: 'promenade', color: '#d9d8d3', order: 7 },
  { key: 'paved', color: '#cfcdc7', order: 7 },
  { key: 'playground', color: '#cf8a62', order: 8 },
  { key: 'fitness', color: '#6e9f86', order: 8 },
  { key: 'rest', color: '#c8b79c', order: 8 },
  { key: 'pondEdge', color: '#9a958c', order: 8 },
  { key: 'pond', color: '#5f9bbd', order: 9 },
];

// 시설 이름은 높은 곳에서 내려다볼 때만 (낮은 시점에서는 HTML 이름표가 앞 건물 위로 떠 보여 헷갈림)
const LABEL_MIN_HEIGHT = 260; // m

export function ComplexFacilities({ inInterior }: LayerProps) {
  const [high, setHigh] = useState(false);
  useFrame(({ camera }) => {
    const h = camera.position.y > LABEL_MIN_HEIGHT;
    if (h !== high) setHigh(h);
  });
  const { ground, props, trees } = useMemo(() => {
    const g: Record<string, THREE.BufferGeometry[]> = {};
    const add = (k: string, x: THREE.BufferGeometry | null) => x && (g[k] ??= []).push(x);
    add('lawn', areaGeometry(OPEN_LAWN, 0.1));
    for (const a of AREAS) {
      add(a.kind, areaGeometry(a.ring, 0.1));
      if (a.kind === 'pond') add('pondEdge', ribbon([...a.ring, a.ring[0]], 1.2, 0.1));
    }
    for (const p of PATHS) add('promenade', ribbon(p.path, p.width, 0.1));
    const pm: Record<Mat, THREE.BufferGeometry[]> = { post: [], roof: [], deck: [], red: [], yellow: [], blue: [], steel: [], wood: [] };
    for (const sp of SPOTS) {
      const [w, d] = sp.size;
      const [cx, cz] = sp.center;
      const ring: XZ[] = [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [w / 2, d / 2],
        [-w / 2, d / 2],
      ].map(([x, z]) => [cx + x * Math.cos(sp.rot) - z * Math.sin(sp.rot), cz + x * Math.sin(sp.rot) + z * Math.cos(sp.rot)]);
      add(sp.kind, areaGeometry(ring, 0.1));
      const parts = sp.kind === 'playground' ? playground(w) : sp.kind === 'fitness' ? fitness(w) : rest(w);
      const m = new THREE.Matrix4().makeRotationY(-sp.rot).setPosition(cx, groundAt(cx, cz), cz);
      for (const [geo, mat] of parts) {
        geo.applyMatrix4(m);
        pm[mat].push(geo);
      }
    }
    const merge = (list: THREE.BufferGeometry[]) => {
      if (!list.length) return null;
      const merged = mergeGeometries(list);
      list.forEach((x) => x.dispose());
      return merged;
    };
    // 나무
    const cherry = cherryTrees();
    const pts = [...complexTrees(), ...cherry];
    const firstCherry = pts.length - cherry.length;
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), pts.length);
    const greens = ['#5d8a3c', '#6f9a45', '#4f7d39', '#7fa64f'].map((h) => new THREE.Color(h));
    const pink = new THREE.Color('#efc3d2');
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 1, 5), new THREE.MeshStandardMaterial({ color: '#6b5643', roughness: 1 }), pts.length);
    const mm = new THREE.Matrix4();
    pts.forEach(([x, z], i) => {
      const h = 5 + ((i * 7919) % 100) / 25; // 5~9 m
      const r = h * 0.3;
      const y0 = groundAt(x, z);
      mm.compose(new THREE.Vector3(x, y0 + h - r, z), new THREE.Quaternion(), new THREE.Vector3(r, r * 1.15, r));
      crown.setMatrixAt(i, mm);
      crown.setColorAt(i, i >= firstCherry ? pink : greens[(i * 2654435761) % greens.length]);
      mm.compose(new THREE.Vector3(x, y0 + (h - r) / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h - r, 1));
      trunk.setMatrixAt(i, mm);
    });
    crown.computeBoundingSphere();
    trunk.computeBoundingSphere();
    return {
      ground: Object.fromEntries(
        Object.entries(g).map(([k, v]) => {
          const m = merge(v);
          if (!m) return [k, null];
          const d = drapeOnGround(m);
          m.dispose();
          return [k, d];
        }),
      ),
      props: Object.fromEntries(Object.entries(pm).map(([k, v]) => [k, merge(v)])) as Record<Mat, THREE.BufferGeometry | null>,
      trees: { crown, trunk },
    };
  }, []);
  useEffect(
    () => () => {
      Object.values(ground).forEach((x) => x?.dispose());
      Object.values(props).forEach((x) => x?.dispose());
      for (const im of [trees.crown, trees.trunk]) {
        im.geometry.dispose();
        (im.material as THREE.Material).dispose();
        im.dispose();
      }
    },
    [ground, props, trees],
  );

  return (
    <group>
      {GROUND.map(({ key, color, order }) =>
        ground[key] ? (
          <mesh key={key} geometry={ground[key]!} renderOrder={order} receiveShadow>
            <meshStandardMaterial color={color} roughness={key === 'pond' ? 0.2 : 1} depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4 - order} />
          </mesh>
        ) : null,
      )}
      {(Object.keys(MAT_COLOR) as Mat[]).map((m) =>
        props[m] ? (
          <mesh key={m} geometry={props[m]!} castShadow receiveShadow>
            <meshStandardMaterial color={MAT_COLOR[m]} roughness={m === 'steel' ? 0.4 : 0.8} metalness={m === 'steel' ? 0.3 : 0} />
          </mesh>
        ) : null,
      )}
      <CommunityCenter />
      <primitive object={trees.crown} castShadow />
      <primitive object={trees.trunk} />
      {/* 시설 이름 (단지 보기에서 높이 내려다볼 때만; 내리지 않고 숨기는 이유는 DongLabels와 같음) */}
      {[...SPOTS.map((s) => ({ label: s.label, at: s.center })), ...AREAS.filter((a) => a.kind !== 'paved').map((a) => ({ label: a.label, at: centroid(a.ring) }))].map((l, i) => (
        <Html key={i} position={[l.at[0], groundAt(l.at[0], l.at[1]) + 6, l.at[1]]} center zIndexRange={[9, 0]} style={{ pointerEvents: 'none', display: inInterior || !high ? 'none' : undefined }}>
          <div className="facility-label">{l.label}</div>
        </Html>
      ))}
    </group>
  );
}

function centroid(r: XZ[]): XZ {
  return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
}
