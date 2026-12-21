// 장면 레이어: 켜고 끌 수 있는 독립 구성 요소. 향후 일조 히트맵·조망 분석 결과 등도
// 같은 형태(LayerDef)로 추가한다.
import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TERRAIN } from '../analysis/terrain';
import { CONTEXT_BUILDINGS, DONGS } from '../domain/model';
import { EnvironmentLayer } from './Environment';
import { ComplexFacilities } from './ComplexFacilities';
import {
  CONTEXT_APT_PALETTES,
  CONTEXT_FLOOR,
  CONTEXT_OTHER_PALETTES,
  contextAptTexture,
  contextOtherTexture,
  hashIndex,
  roofGeometry,
  wallGeometry,
} from './facades';

export interface LayerProps {
  selectedDong: number | null;
  /** 세대 내부 보기 중: 레이어를 내리지 않고 숨김 */
  inInterior?: boolean;
}

export interface LayerDef {
  id: string;
  label: string;
  defaultOn: boolean;
  Component: ComponentType<LayerProps>;
}

const UNKNOWN_HEIGHT_PLACEHOLDER = 3; // 높이 미확인 주변 건물 표시용 (값이 아니라 표시 방식)

function extrude(footprint: [number, number][], h: number) {
  // Shape는 XY 평면. X축 −90° 회전 후 (sx, sy, d) → (sx, d, −sy) 이므로 sy = −z 로 둔다.
  const shape = new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

const merge = (list: THREE.BufferGeometry[]) => {
  if (!list.length) return null;
  const g = mergeGeometries(list);
  list.forEach((x) => x.dispose());
  g?.computeVertexNormals();
  return g;
};

// 주변 건물 수백 개를 메시 하나씩 그리면 그리기 호출이 많아 느리다 → 높이 확인 상태별로 형상을 합친다
// 1인칭(세대 안·산책)에 들어가고 나올 때마다 형상을 다시 만들면 화면이 멈칫한다 →
// 한 번 만든 형상은 그대로 두고 보이기만 바꾼다. 외벽 무늬 형상은 처음 1인칭에 들어갈 때 한 번 만든다.
function ContextBuildings({ inInterior }: LayerProps) {
  const { known, unknown } = useMemo(() => {
    const k: THREE.BufferGeometry[] = [];
    const u: THREE.BufferGeometry[] = [];
    for (const b of CONTEXT_BUILDINGS) {
      if (b.height.value === null) u.push(extrude(b.footprint, UNKNOWN_HEIGHT_PLACEHOLDER));
      else k.push(extrude(b.footprint, b.height.value));
    }
    return { known: merge(k), unknown: merge(u) };
  }, []);
  const [facadesBuilt, setFacadesBuilt] = useState(false);
  useEffect(() => {
    if (inInterior) setFacadesBuilt(true);
  }, [inInterior]);
  useEffect(
    () => () => {
      known?.dispose();
      unknown?.dispose();
    },
    [known, unknown],
  );
  return (
    <group>
      {known && (
        <mesh geometry={known} castShadow receiveShadow visible={!inInterior}>
          <meshStandardMaterial color="#b9bcc2" roughness={0.95} />
        </mesh>
      )}
      {(inInterior || facadesBuilt) && (
        <group visible={!!inInterior}>
          <ContextFacades />
        </group>
      )}
      {unknown && (
        <mesh geometry={unknown} castShadow receiveShadow>
          <meshStandardMaterial color="#c9c2d6" roughness={0.95} transparent opacity={0.6} />
        </mesh>
      )}
    </group>
  );
}

/** 세대 내부 창밖용: 주변 건물 외벽에 층·창 무늬 (배색은 추정). 아파트 = 대장·OSM 종류가 apartments이거나 20 m 이상 */
function ContextFacades() {
  const groups = useMemo(() => {
    const walls = new Map<string, THREE.BufferGeometry[]>();
    const roofs: THREE.BufferGeometry[] = [];
    for (const b of CONTEXT_BUILDINGS) {
      const h = b.height.value;
      if (h === null) continue;
      const apt = b.kind === 'apartments' || h >= 20;
      const key = apt ? `a${hashIndex(b.osmId, CONTEXT_APT_PALETTES.length)}` : `o${hashIndex(b.osmId, CONTEXT_OTHER_PALETTES.length)}`;
      if (!walls.has(key)) walls.set(key, []);
      walls.get(key)!.push(wallGeometry(b.footprint, h, 1 / CONTEXT_FLOOR));
      roofs.push(roofGeometry(b.footprint, h));
    }
    return {
      walls: [...walls.entries()].map(([key, list]) => ({
        key,
        geometry: merge(list)!,
        map: key[0] === 'a' ? contextAptTexture(Number(key.slice(1))) : contextOtherTexture(Number(key.slice(1))),
      })),
      roof: merge(roofs),
    };
  }, []);
  useEffect(
    () => () => {
      groups.walls.forEach((w) => w.geometry.dispose());
      groups.roof?.dispose();
    },
    [groups],
  );
  return (
    <group>
      {groups.walls.map((w) => (
        <mesh key={w.key} geometry={w.geometry} castShadow receiveShadow>
          <meshStandardMaterial map={w.map} roughness={0.9} />
        </mesh>
      ))}
      {groups.roof && (
        <mesh geometry={groups.roof} castShadow receiveShadow>
          <meshStandardMaterial color="#9d9a94" roughness={1} />
        </mesh>
      )}
    </group>
  );
}

// 산 능선 (Phase 7): 단지 중심에서 본 방위별 지형 고도각을 반지름 R의 띠로 세운다.
// 단지 안에서 볼 때 실제 능선과 같은 각도로 보이도록 한 표시용 배경이며, 그 자리에 실제 지형이 있는 것은 아니다.
const SKYLINE_R = 4000;
function TerrainSkyline() {
  const geometry = useMemo(() => {
    const ang = TERRAIN.horizon[0];
    const n = ang.length;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const az = ((i % n) * TERRAIN.azStep * Math.PI) / 180;
      const x = Math.sin(az) * SKYLINE_R;
      const z = -Math.cos(az) * SKYLINE_R;
      const top = Math.tan((Math.max(ang[i % n], 0.05) * Math.PI) / 180) * SKYLINE_R;
      pos.push(x, -5, z, x, top, z);
      if (i < n) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} renderOrder={-1}>
      <meshBasicMaterial color="#8e9c8a" side={THREE.DoubleSide} transparent opacity={0.85} depthWrite={false} fog={false} />
    </mesh>
  );
}

// 세대 내부에서는 라벨을 언마운트하지 않고 숨긴다. 들어가는 순간 <Html> 라벨을 한꺼번에 내리면
// 프로덕션 빌드 첫 진입 때 removeChild NotFoundError가 났음(Phase 6에서 재현·확인).
function DongLabels({ selectedDong, inInterior }: LayerProps) {
  return (
    <group>
      {DONGS.map((d) => (
        <Html
          key={d.id}
          position={[d.center[0], (d.baseY.value ?? 0) + (d.height.value ?? 0) + 4, d.center[1]]}
          center
          zIndexRange={[10, 0]}
          style={{ pointerEvents: 'none', display: inInterior ? 'none' : undefined }}
        >
          <div className={`dong-label${selectedDong === d.id ? ' selected' : ''}`}>
            {d.registerName.value?.replace('동', '') ?? d.id}
          </div>
        </Html>
      ))}
    </group>
  );
}

export const LAYERS: LayerDef[] = [
  { id: 'labels', label: '동 번호', defaultOn: true, Component: DongLabels },
  { id: 'context', label: '주변 건물 (OSM·건축물대장)', defaultOn: true, Component: ContextBuildings },
  { id: 'env', label: '하천·녹지·도로 (OSM)', defaultOn: true, Component: EnvironmentLayer },
  { id: 'facilities', label: '단지 시설 (배치도, 참고)', defaultOn: true, Component: ComplexFacilities },
  { id: 'terrain', label: '산 능선 (지형, 추정)', defaultOn: true, Component: TerrainSkyline },
];
