// 현관 철제문 (평면도 판독 자리, 닫힌 상태). 문틀·문짝·손잡이·도어록·문 위 벽·현관 경계석을 단순한 상자로.
// 문 높이 2.1 m·문짝 폭 최대 1.0 m는 일반값 가정, 도어록·손잡이 모양은 표현용.
// 좌표: 세대 내부 그룹의 로컬 (x = u, y = 위, z = −v)
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isFree, type PlanDoor, type UnitPlan } from '../domain/unitInterior';

export const DOOR_HEIGHT = 2.1;
const LEAF_MAX = 1.0;
const FRAME = 0.05;
const LEAF_T = 0.05;

type Mat = 'wall' | 'frame' | 'leaf' | 'metal' | 'lock' | 'stone';
const MATS: Mat[] = ['wall', 'frame', 'leaf', 'metal', 'lock', 'stone'];
const MAT_PROPS: Record<Mat, THREE.MeshStandardMaterialParameters> = {
  wall: { color: '#f1eee8', roughness: 0.9 },
  frame: { color: '#3d4044', roughness: 0.5, metalness: 0.3 },
  leaf: { color: '#55595e', roughness: 0.45, metalness: 0.35 },
  metal: { color: '#d5d9dc', roughness: 0.25, metalness: 0.4 },
  lock: { color: '#1f2124', roughness: 0.3 },
  stone: { color: '#5b5a58', roughness: 0.6 },
};

/** 문 하나의 부품: 기준 자세(a = 문 축 방향, c = 벽 두께 방향, +c = 집 안쪽)로 만든 뒤 평면 좌표로 옮긴다 */
function doorParts(plan: UnitPlan, door: PlanDoor, ceiling: number): { g: THREE.BufferGeometry; mat: Mat }[] {
  const [u0, v0, u1, v1] = door.box;
  const alongU = u1 - u0 >= v1 - v0;
  const L = alongU ? u1 - u0 : v1 - v0;
  const T = Math.max(alongU ? v1 - v0 : u1 - u0, 0.12);
  const cu = (u0 + u1) / 2;
  const cv = (v0 + v1) / 2;
  // 집 안쪽 방향: 문 양쪽 중 이동 가능한 쪽
  const probe = T / 2 + 0.35;
  const insidePlus = alongU ? isFree(plan, cu, cv + probe) || !isFree(plan, cu, cv - probe) : isFree(plan, cu + probe, cv) || !isFree(plan, cu - probe, cv);
  const s = insidePlus ? 1 : -1;
  const hingeAtPlus = door.hinge === (alongU ? '+u' : '+v');

  const parts: { g: THREE.BufferGeometry; mat: Mat }[] = [];
  const add = (a0: number, a1: number, y0: number, y1: number, c0: number, c1: number, mat: Mat) => {
    // 기준 자세 상자 → 로컬 좌표 상자
    const ca0 = Math.min(c0 * s, c1 * s);
    const ca1 = Math.max(c0 * s, c1 * s);
    let x0, x1, z0, z1;
    if (alongU) {
      [x0, x1] = [cu + a0, cu + a1];
      [z0, z1] = [-(cv + ca1), -(cv + ca0)];
    } else {
      [x0, x1] = [cu + ca0, cu + ca1];
      [z0, z1] = [-(cv + a1), -(cv + a0)];
    }
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    parts.push({ g, mat });
  };

  const half = L / 2;
  const leafW = Math.min(L - 2 * FRAME, LEAF_MAX);
  // 문짝 구간: 경첩 쪽 끝에서 시작. 남는 폭은 벽으로 막음 (평면도 문 자리가 문틀·벽 일부를 포함해 넓게 잡힌 경우)
  const hingeEnd = hingeAtPlus ? half : -half;
  const dir = hingeAtPlus ? -1 : 1; // 경첩 → 손잡이 방향
  const aH = hingeEnd; // 경첩 쪽 문틀 바깥
  const aF = hingeEnd + dir * (2 * FRAME + leafW); // 손잡이 쪽 문틀 바깥
  const lo = (x: number, y: number) => [Math.min(x, y), Math.max(x, y)] as const;

  // 문 위 벽 (인방)
  add(-half, half, DOOR_HEIGHT, ceiling, -T / 2, T / 2, 'wall');
  // 남는 폭 벽
  if (Math.abs(aF - (hingeAtPlus ? -half : half)) > 0.02) {
    const [r0, r1] = lo(aF, hingeAtPlus ? -half : half);
    add(r0, r1, 0, DOOR_HEIGHT, -T / 2, T / 2, 'wall');
  }
  // 문틀: 양쪽 기둥 + 머리
  const [j0a, j0b] = lo(aH, aH + dir * FRAME);
  const [j1a, j1b] = lo(aF, aF - dir * FRAME);
  add(j0a, j0b, 0, DOOR_HEIGHT, -T / 2, T / 2, 'frame');
  add(j1a, j1b, 0, DOOR_HEIGHT, -T / 2, T / 2, 'frame');
  const [fa, fb] = lo(aH, aF);
  add(fa, fb, DOOR_HEIGHT - FRAME, DOOR_HEIGHT, -T / 2, T / 2, 'frame');
  // 문짝 (닫힘) — 벽 두께 가운데
  const [la, lb] = lo(aH + dir * FRAME, aF - dir * FRAME);
  add(la, lb, 0.02, DOOR_HEIGHT - FRAME, -LEAF_T / 2, LEAF_T / 2, 'leaf');
  // 안쪽 면 장식 판 (살짝 밝은 금속 띠 두 줄)
  for (const y of [0.45, 1.65]) add(la + 0.08, lb - 0.08, y, y + 0.015, LEAF_T / 2, LEAF_T / 2 + 0.004, 'metal');
  // 손잡이(레버)·도어록: 안쪽 면, 손잡이 쪽 문 끝에서 8 cm
  const aHandle = aF - dir * (FRAME + 0.09);
  add(aHandle - 0.015, aHandle + 0.015, 0.97, 1.03, LEAF_T / 2, LEAF_T / 2 + 0.06, 'metal'); // 받침
  const [ha, hb] = lo(aHandle, aHandle - dir * 0.14);
  add(ha, hb, 0.99, 1.02, LEAF_T / 2 + 0.05, LEAF_T / 2 + 0.07, 'metal'); // 레버
  add(aHandle - 0.035, aHandle + 0.035, 1.12, 1.32, LEAF_T / 2, LEAF_T / 2 + 0.035, 'lock'); // 도어록 (표현용)
  // 문 바깥쪽 면에도 손잡이
  add(aHandle - 0.015, aHandle + 0.015, 0.97, 1.03, -LEAF_T / 2 - 0.06, -LEAF_T / 2, 'metal');
  // 현관 경계석(문턱)
  add(-half, half, 0, 0.02, -T / 2, T / 2, 'stone');
  return parts;
}

export function FrontDoors({ plan, ceiling }: { plan: UnitPlan; ceiling: number }) {
  const geo = useMemo(() => {
    const by = Object.fromEntries(MATS.map((m) => [m, [] as THREE.BufferGeometry[]])) as Record<Mat, THREE.BufferGeometry[]>;
    for (const d of plan.doors) for (const p of doorParts(plan, d, ceiling)) by[p.mat].push(p.g);
    const out = Object.fromEntries(MATS.map((m) => [m, by[m].length ? mergeGeometries(by[m]) : null])) as Record<Mat, THREE.BufferGeometry | null>;
    MATS.forEach((m) => by[m].forEach((g) => g.dispose()));
    return out;
  }, [plan, ceiling]);
  useEffect(() => () => Object.values(geo).forEach((g) => g?.dispose()), [geo]);
  return (
    <group>
      {MATS.map((m) =>
        geo[m] ? (
          <mesh key={m} geometry={geo[m]!} castShadow receiveShadow>
            <meshStandardMaterial {...MAT_PROPS[m]} />
          </mesh>
        ) : null,
      )}
    </group>
  );
}
