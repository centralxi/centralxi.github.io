// 장면 레이어: 켜고 끌 수 있는 독립 구성 요소. 향후 일조 히트맵·조망 분석 결과 등도
// 같은 형태(LayerDef)로 추가한다.
import type { ComponentType } from 'react';
import { Html } from '@react-three/drei';
import { CONTEXT_BUILDINGS, DONGS, type ContextBuilding } from '../domain/model';
import { useExtrudedGeometry } from './Extruded';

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

function ContextMesh({ b }: { b: ContextBuilding }) {
  const unknown = b.height.value === null;
  const geometry = useExtrudedGeometry(b.footprint, b.height.value ?? UNKNOWN_HEIGHT_PLACEHOLDER);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial
        color={unknown ? '#c9c2d6' : '#b9bcc2'}
        roughness={0.95}
        transparent={unknown}
        opacity={unknown ? 0.6 : 1}
      />
    </mesh>
  );
}

function ContextBuildings() {
  return (
    <group>
      {CONTEXT_BUILDINGS.map((b) => (
        <ContextMesh key={b.osmId} b={b} />
      ))}
    </group>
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
          position={[d.center[0], (d.height.value ?? 0) + 4, d.center[1]]}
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
  { id: 'context', label: '주변 건물 (OSM)', defaultOn: true, Component: ContextBuildings },
];
