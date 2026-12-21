// 욕실·주방 설비 간이 입체 (변기·세면대·욕조·샤워 유리 / 조리대·개수대·인덕션·아일랜드 식탁).
// 평면도 그림 자리(PlanFixture)에 맞춰 단순한 상자·원기둥으로 만든다.
// 표현용이며 제품 형태·치수가 아니다 (평면 크기는 그림 그대로, 높이는 일반값 가정).
// 좌표: 세대 내부 그룹의 로컬 (x = u, y = 위, z = −v)
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FixtureWall, PlanFixture, Rect } from '../domain/unitInterior';

/** 높이 가정 (m) */
export const FIXTURE_HEIGHTS = { toiletSeat: 0.4, toiletTank: 0.78, basinTop: 0.85, tubRim: 0.55, glass: 1.9, counterTop: 0.85 };

const MATS = ['porcelain', 'chrome', 'dark', 'cabinet', 'kitchenCabinet', 'stone', 'steel', 'cooktop', 'burner'] as const;
type Mat = (typeof MATS)[number];
type Part = { g: THREE.BufferGeometry; mat: Mat };
const BATHROOM_KINDS = new Set(['toilet', 'basin', 'bathtub']);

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

// --- 주방 ---
const TOP_T = 0.04; // 상판 두께
const PLINTH = 0.1; // 걸레받이(발 들어가는 자리) 높이

/** 조리대: 하부장 + 석재 상판 */
function counter(W: number, D: number): Part[] {
  const h = FIXTURE_HEIGHTS.counterTop;
  return [
    { g: box(W, PLINTH, D - 0.08, 0, PLINTH / 2, -0.04), mat: 'dark' },
    { g: box(W, h - TOP_T - PLINTH, D - 0.03, 0, PLINTH + (h - TOP_T - PLINTH) / 2, -0.015), mat: 'kitchenCabinet' },
    { g: box(W, TOP_T, D, 0, h - TOP_T / 2, 0), mat: 'stone' },
  ];
}

/** 아일랜드·반도형 식탁: 상판이 몸통보다 사방으로 조금 나옴 */
function island(W: number, D: number): Part[] {
  const h = FIXTURE_HEIGHTS.counterTop;
  const inset = Math.min(0.06, W * 0.1, D * 0.1);
  return [
    { g: box(W - 2 * inset, h - TOP_T, D - 2 * inset, 0, (h - TOP_T) / 2, 0), mat: 'kitchenCabinet' },
    { g: box(W, TOP_T, D, 0, h - TOP_T / 2, 0), mat: 'stone' },
  ];
}

/** 개수대: 조리대 위 스테인리스 볼 + 벽 쪽 수전 */
function sink(W: number, D: number): Part[] {
  const h = FIXTURE_HEIGHTS.counterTop;
  const fz = -D / 2 - 0.04; // 수전은 볼 뒤(벽 쪽)
  return [
    { g: box(W, 0.006, D, 0, h + 0.003, 0), mat: 'steel' },
    { g: box(W - 0.06, 0.004, D - 0.05, 0, h + 0.008, 0.005), mat: 'dark' }, // 볼 안쪽(오목한 자리)
    { g: cyl(0.018, 0.3, 0.018, 0, h + 0.15, fz, 12), mat: 'chrome' },
    { g: box(0.025, 0.022, 0.22, 0, h + 0.29, fz + 0.11), mat: 'chrome' },
  ];
}

/** 인덕션: 검은 유리판 + 화구 원 (평면도 기호는 가스레인지 모양 — 기기 종류 미확인) */
function cooktop(W: number, D: number): Part[] {
  const h = FIXTURE_HEIGHTS.counterTop;
  const r = Math.min(W / 4, D / 2.6) * 0.85;
  const rings = [-W / 4, W / 4].map((x) => {
    const g = new THREE.RingGeometry(r * 0.82, r, 32);
    g.rotateX(-Math.PI / 2);
    g.translate(x, h + 0.0095, 0.02);
    return { g, mat: 'burner' as Mat };
  });
  return [{ g: box(W, 0.008, D, 0, h + 0.004, 0), mat: 'cooktop' }, ...rings];
}

const BUILD: Record<PlanFixture['kind'], (W: number, D: number) => Part[]> = {
  toilet,
  basin,
  bathtub,
  counter,
  island,
  sink,
  cooktop,
};

const ROT: Record<FixtureWall, number> = { '+v': 0, '-v': Math.PI, '+u': -Math.PI / 2, '-u': Math.PI / 2 };

function fixtureParts(f: PlanFixture): Part[] {
  const [u0, v0, u1, v1] = f.box;
  const alongU = f.wall === '+v' || f.wall === '-v';
  const W = alongU ? u1 - u0 : v1 - v0;
  const D = alongU ? v1 - v0 : u1 - u0;
  const parts = BUILD[f.kind](W, D);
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

// 환경 지도가 없어 금속도를 높이면 검게 보임 → 금속은 밝은 회색 반광택으로 느낌만
const MAT_PROPS: Record<Mat, THREE.MeshStandardMaterialParameters> = {
  porcelain: { color: '#f6f6f3', roughness: 0.25 },
  cabinet: { color: '#d9d4cb', roughness: 0.6 },
  dark: { color: '#c9d3d8', roughness: 0.2 },
  chrome: { color: '#e4e8eb', metalness: 0.35, roughness: 0.25 },
  kitchenCabinet: { color: '#e4e0d8', roughness: 0.55 },
  stone: { color: '#bfb19c', roughness: 0.4 },
  steel: { color: '#c3c8cc', metalness: 0.3, roughness: 0.3 },
  cooktop: { color: '#1c1e21', roughness: 0.15 },
  burner: { color: '#6b7076', roughness: 0.4 },
};

export function Fixtures({ fixtures, glass, ceiling }: { fixtures: PlanFixture[]; glass: Rect[]; ceiling: number }) {
  const lights = useMemo(() => bathroomCenters(fixtures.filter((f) => BATHROOM_KINDS.has(f.kind))), [fixtures]);
  const { geo, glassGeo } = useMemo(() => {
    const by = Object.fromEntries(MATS.map((m) => [m, [] as THREE.BufferGeometry[]])) as Record<Mat, THREE.BufferGeometry[]>;
    for (const f of fixtures)
      for (const p of fixtureParts(f)) {
        by[p.mat].push(p.g.toNonIndexed());
        p.g.dispose();
      }
    const geo = Object.fromEntries(MATS.map((m) => [m, by[m].length ? mergeGeometries(by[m]) : null])) as Record<Mat, THREE.BufferGeometry | null>;
    MATS.forEach((m) => by[m].forEach((g) => g.dispose()));
    const glassGeo = glass.length ? mergeGeometries(glass.map((g) => glassPanel(g).toNonIndexed())) : null;
    return { geo, glassGeo };
  }, [fixtures, glass]);

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g?.dispose());
      glassGeo?.dispose();
    },
    [geo, glassGeo],
  );

  return (
    <group>
      {/* 욕실 천장등 (표현용) — 거실 보조광이 닿지 않아 설비가 어둡게 보이는 것을 막음 */}
      {lights.map(([u, v], i) => (
        <pointLight key={i} position={[u, ceiling - 0.2, -v]} intensity={2.2} distance={3.5} decay={1.5} />
      ))}
      {MATS.map((m) => {
        const g = geo[m];
        if (!g) return null;
        const solid = m !== 'burner' && m !== 'dark';
        return (
          <mesh key={m} geometry={g} castShadow={solid} receiveShadow>
            <meshStandardMaterial {...MAT_PROPS[m]} />
          </mesh>
        );
      })}
      {glassGeo && (
        <mesh geometry={glassGeo}>
          <meshStandardMaterial color="#d8edf2" transparent opacity={0.28} roughness={0.05} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
