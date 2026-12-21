// 세대 내부 간이 3D: 평면도 이미지를 바닥에 깔고, 벽은 반자 높이로 세우고, 창 자리는 창대·인방 + 유리.
import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Fixtures } from './Fixtures';
import { FrontDoors } from './FrontDoor';
import {
  CEILING_HEIGHT,
  WINDOW_HEAD,
  WINDOW_SILL,
  type InteriorFrame,
  type Rect,
  type UnitPlan,
} from '../domain/unitInterior';

function boxes(rects: Rect[], y0: number, y1: number): THREE.BufferGeometry | null {
  const gs = rects
    .filter((r) => r[2] - r[0] > 0.005 && r[3] - r[1] > 0.005)
    .map(([u0, v0, u1, v1]) => {
      const g = new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0);
      // 로컬 좌표: x = u, z = −v
      g.translate((u0 + u1) / 2, (y0 + y1) / 2, -(v0 + v1) / 2);
      return g;
    });
  if (!gs.length) return null;
  const m = mergeGeometries(gs);
  gs.forEach((g) => g.dispose());
  return m;
}

export function UnitInterior({ plan, frame, mirrored }: { plan: UnitPlan; frame: InteriorFrame; mirrored: boolean }) {
  const tex = useLoader(THREE.TextureLoader, `${import.meta.env.BASE_URL}${plan.image}`);

  const floorTex = useMemo(() => {
    const t = tex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = mirrored ? -1 : 1;
    t.offset.x = mirrored ? 1 : 0;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }, [tex, mirrored]);

  const geo = useMemo(
    () => ({
      walls: boxes(plan.walls, 0, CEILING_HEIGHT),
      sills: boxes(plan.windows, 0, WINDOW_SILL),
      heads: boxes(plan.windows, WINDOW_HEAD, CEILING_HEIGHT),
      glass: boxes(
        plan.windows.map(([u0, v0, u1, v1]) => {
          // 유리는 창 띠 가운데 얇은 판
          const thin = 0.02;
          return u1 - u0 >= v1 - v0
            ? ([u0, (v0 + v1) / 2 - thin, u1, (v0 + v1) / 2 + thin] as Rect)
            : ([(u0 + u1) / 2 - thin, v0, (u0 + u1) / 2 + thin, v1] as Rect);
        }),
        WINDOW_SILL,
        WINDOW_HEAD,
      ),
    }),
    [plan],
  );

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g?.dispose());
      floorTex.dispose();
    },
    [geo, floorTex],
  );

  const rotY = Math.atan2(-frame.uDir[1], frame.uDir[0]);

  return (
    <group position={[frame.origin[0], frame.floorY, frame.origin[1]]} rotation-y={rotY}>
      {/* 실내 보조광 (표현용 — 조명 계획이 아님). 햇빛은 창으로 드는 평행광 그림자로 따로 보인다 */}
      <ambientLight intensity={0.55} />
      <pointLight position={[0, CEILING_HEIGHT - 0.3, -plan.depth * 0.35]} intensity={6} distance={14} decay={1.5} />
      <pointLight position={[0, CEILING_HEIGHT - 0.3, -plan.depth * 0.75]} intensity={4} distance={12} decay={1.5} />
      {/* 바닥: 평면도 이미지 (욕실 설비 그림은 지우고 아래에서 입체로, 그 밖의 가구는 그림으로만) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -plan.depth / 2]} receiveShadow>
        <planeGeometry args={[plan.width, plan.depth]} />
        <meshStandardMaterial map={floorTex} roughness={0.85} />
      </mesh>
      {/* 아래층이 비쳐 보이지 않게 슬래브 */}
      <mesh position={[0, -0.1, -plan.depth / 2]}>
        <boxGeometry args={[plan.width, 0.2, plan.depth]} />
        <meshStandardMaterial color="#b9b4aa" />
      </mesh>
      {geo.walls && (
        <mesh geometry={geo.walls} castShadow receiveShadow>
          <meshStandardMaterial color="#f1eee8" roughness={0.9} />
        </mesh>
      )}
      {geo.sills && (
        <mesh geometry={geo.sills} castShadow receiveShadow>
          <meshStandardMaterial color="#e6e1d8" roughness={0.9} />
        </mesh>
      )}
      {geo.heads && (
        <mesh geometry={geo.heads} castShadow receiveShadow>
          <meshStandardMaterial color="#e6e1d8" roughness={0.9} />
        </mesh>
      )}
      {geo.glass && (
        <mesh geometry={geo.glass}>
          <meshStandardMaterial color="#cfe6f2" transparent opacity={0.18} roughness={0.05} depthWrite={false} />
        </mesh>
      )}
      <Fixtures fixtures={plan.fixtures} glass={plan.glass} ceiling={CEILING_HEIGHT} />
      <FrontDoors plan={plan} ceiling={CEILING_HEIGHT} />
      {/* 천장: 위에서 드는 햇빛을 막아 창으로만 빛이 들게 */}
      <mesh rotation-x={Math.PI / 2} position={[0, CEILING_HEIGHT, -plan.depth / 2]} castShadow receiveShadow>
        <planeGeometry args={[plan.width, plan.depth]} />
        <meshStandardMaterial color="#f7f5f0" side={THREE.DoubleSide} roughness={0.95} />
      </mesh>
      <mesh position={[0, CEILING_HEIGHT + 0.15, -plan.depth / 2]} castShadow>
        <boxGeometry args={[plan.width, 0.3, plan.depth]} />
        <meshStandardMaterial color="#b9b4aa" />
      </mesh>
    </group>
  );
}
