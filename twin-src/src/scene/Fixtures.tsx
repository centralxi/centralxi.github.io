// 욕실 설비 간이 입체 (변기·세면대·욕조·샤워 유리). 평면도 그림 자리(PlanFixture)에 맞춰 단순한 상자·원기둥으로 만든다.
// 표현용이며 제품 형태·치수가 아니다 (평면 크기는 그림 그대로, 높이는 일반값 가정).
// 좌표: 세대 내부 그룹의 로컬 (x = u, y = 위, z = −v)
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FixtureWall, PlanFixture, Rect } from '../domain/unitInterior';

/** 높이 가정 (m) */
export const FIXTURE_HEIGHTS = { toiletSeat: 0.4, toiletTank: 0.78, basinTop: 0.85, tubRim: 0.55, glass: 1.9 };

type Part = { g: THREE.BufferGeometry; mat: 'porcelain' | 'chrome' | 'dark' | 'cabinet' };

function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}
function cyl(rx: number, h: number, rz: number, x: number, y: number, z: number, seg = 24) {
  const g = new THREE.CylinderGeometry(1, 1, h, seg);
  g.scale(rx, 1, rz);
  g.translate(x, y, z);
  return g;
}

// 표준 자세: 등(벽 쪽) = −Z, 앞 = +Z. W = 벽을 따라 잰 폭, D = 벽에서 앞으로 잰 깊이
function toilet(W: number, D: number): Part[] {
  const { toiletSeat: hs, toiletTank: ht } = FIXTURE_HEIGHTS;
  const tankD = Math.min(0.2, D * 0.3);
  const tankW = Math.min(W * 0.9, 0.46);
  const bowlD = D - tankD;
  const bowlW = Math.min(W * 0.85, 0.38);
  const zBowl = -D / 2 + tankD + bowlD / 2;
  return [
    { g: box(tankW, ht - hs + 0.02, tankD, 0, (hs + ht) / 2, -D / 2 + tankD / 2), mat: 'porcelain' },
    { g: cyl(bowlW / 2, hs - 0.04, bowlD / 2, 0, (hs - 0.04) / 2, zBowl), mat: 'porcelain' },
    { g: cyl(bowlW / 2, 0.04, bowlD / 2, 0, hs - 0.02, zBowl), mat: 'porcelain' },
    { g: cyl(bowlW * 0.3, 0.005, bowlD * 0.3, 0, hs + 0.002, zBowl), mat: 'dark' }, // 물 고인 자리
  ];
}

function basin(W: number, D: number): Part[] {
  const h = FIXTURE_HEIGHTS.basinTop;
  return [
    { g: box(W * 0.92, h - 0.12, D * 0.85, 0, (h - 0.12) / 2 + 0.05, -D * 0.075), mat: 'cabinet' }, // 하부장
    { g: box(W, 0.07, D, 0, h - 0.035, 0), mat: 'porcelain' }, // 상판
    { g: cyl(W * 0.3, 0.005, D * 0.28, 0, h + 0.002, D * 0.05), mat: 'dark' }, // 세면 볼(오목한 자리)
    { g: cyl(0.02, 0.18, 0.02, 0, h + 0.09, -D / 2 + 0.06, 12), mat: 'chrome' }, // 수전 기둥
    { g: box(0.03, 0.025, 0.12, 0, h + 0.17, -D / 2 + 0.12), mat: 'chrome' }, // 토수구
  ];
}

function bathtub(W: number, D: number): Part[] {
  const h = FIXTURE_HEIGHTS.tubRim;
  const t = 0.07;
  return [
    { g: box(W, 0.12, D, 0, 0.06, 0), mat: 'porcelain' }, // 바닥
    { g: box(W, h, t, 0, h / 2, -D / 2 + t / 2), mat: 'porcelain' },
    { g: box(W, h, t, 0, h / 2, D / 2 - t / 2), mat: 'porcelain' },
    { g: box(t, h, D - 2 * t, -W / 2 + t / 2, h / 2, 0), mat: 'porcelain' },
    { g: box(t, h, D - 2 * t, W / 2 - t / 2, h / 2, 0), mat: 'porcelain' },
    { g: cyl(0.02, 0.2, 0.02, W / 2 - t - 0.06, h + 0.1, -D / 2 + t / 2, 12), mat: 'chrome' }, // 수전
    { g: box(0.12, 0.025, 0.03, W / 2 - t - 0.12, h + 0.19, -D / 2 + t / 2 + 0.02), mat: 'chrome' },
  ];
}

const ROT: Record<FixtureWall, number> = { '+v': 0, '-v': Math.PI, '+u': -Math.PI / 2, '-u': Math.PI / 2 };

function fixtureParts(f: PlanFixture): Part[] {
  const [u0, v0, u1, v1] = f.box;
  const alongU = f.wall === '+v' || f.wall === '-v';
  const W = alongU ? u1 - u0 : v1 - v0;
  const D = alongU ? v1 - v0 : u1 - u0;
  const parts = f.kind === 'toilet' ? toilet(W, D) : f.kind === 'basin' ? basin(W, D) : bathtub(W, D);
  const m = new THREE.Matrix4().makeRotationY(ROT[f.wall]).setPosition((u0 + u1) / 2, 0, -(v0 + v1) / 2);
  for (const p of parts) p.g.applyMatrix4(m);
  return parts;
}

function glassPanel([u0, v0, u1, v1]: Rect): THREE.BufferGeometry {
  const len = Math.hypot(u1 - u0, v1 - v0);
  const g = new THREE.BoxGeometry(len, FIXTURE_HEIGHTS.glass, 0.012);
  g.rotateY(-Math.atan2(-(v1 - v0), u1 - u0));
  g.translate((u0 + u1) / 2, FIXTURE_HEIGHTS.glass / 2, -(v0 + v1) / 2);
  return g;
}

/** 가까운 설비끼리(2.5 m 안) 묶은 욕실별 중심 — 욕실 천장 조명 자리 */
export function bathroomCenters(fixtures: PlanFixture[]): [number, number][] {
  const groups: { u: number; v: number; n: number }[] = [];
  for (const f of fixtures) {
    const u = (f.box[0] + f.box[2]) / 2;
    const v = (f.box[1] + f.box[3]) / 2;
    const g = groups.find((g) => Math.hypot(g.u / g.n - u, g.v / g.n - v) < 2.5);
    if (g) {
      g.u += u;
      g.v += v;
      g.n++;
    } else groups.push({ u, v, n: 1 });
  }
  return groups.map((g) => [g.u / g.n, g.v / g.n]);
}

export function Fixtures({ fixtures, glass, ceiling }: { fixtures: PlanFixture[]; glass: Rect[]; ceiling: number }) {
  const lights = useMemo(() => bathroomCenters(fixtures), [fixtures]);
  const geo = useMemo(() => {
    const by: Record<Part['mat'], THREE.BufferGeometry[]> = { porcelain: [], chrome: [], dark: [], cabinet: [] };
    for (const f of fixtures) for (const p of fixtureParts(f)) by[p.mat].push(p.g.toNonIndexed());
    const merge = (list: THREE.BufferGeometry[]) => (list.length ? mergeGeometries(list) : null);
    const glassGeo = glass.length ? mergeGeometries(glass.map((g) => glassPanel(g).toNonIndexed())) : null;
    return { porcelain: merge(by.porcelain), chrome: merge(by.chrome), dark: merge(by.dark), cabinet: merge(by.cabinet), glass: glassGeo };
  }, [fixtures, glass]);

  useEffect(() => () => Object.values(geo).forEach((g) => g?.dispose()), [geo]);

  return (
    <group>
      {/* 욕실 천장등 (표현용) — 거실 보조광이 닿지 않아 설비가 어둡게 보이는 것을 막음 */}
      {lights.map(([u, v], i) => (
        <pointLight key={i} position={[u, ceiling - 0.2, -v]} intensity={2.2} distance={3.5} decay={1.5} />
      ))}
      {geo.porcelain && (
        <mesh geometry={geo.porcelain} castShadow receiveShadow>
          <meshStandardMaterial color="#f6f6f3" roughness={0.25} />
        </mesh>
      )}
      {geo.cabinet && (
        <mesh geometry={geo.cabinet} castShadow receiveShadow>
          <meshStandardMaterial color="#d9d4cb" roughness={0.6} />
        </mesh>
      )}
      {geo.dark && (
        <mesh geometry={geo.dark}>
          <meshStandardMaterial color="#c9d3d8" roughness={0.2} />
        </mesh>
      )}
      {geo.chrome && (
        <mesh geometry={geo.chrome}>
          {/* 환경 지도가 없어 금속도를 높이면 검게 보임 → 밝은 회색 반광택으로 크롬 느낌만 */}
          <meshStandardMaterial color="#e4e8eb" metalness={0.35} roughness={0.25} />
        </mesh>
      )}
      {geo.glass && (
        <mesh geometry={geo.glass}>
          <meshStandardMaterial color="#d8edf2" transparent opacity={0.28} roughness={0.05} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
