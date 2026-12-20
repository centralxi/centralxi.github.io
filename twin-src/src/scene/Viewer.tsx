import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { COMPLEX_BOUNDARY, DONGS, DONG_BY_ID } from '../domain/model';
import type { SunState } from '../sun/sun';
import { DongMesh } from './DongMesh';
import { useOutlineGeometry } from './Extruded';
import { LAYERS } from './layers';
import { SunLight } from './SunLight';

interface Props {
  sun: SunState;
  selectedDong: number | null;
  onSelect: (id: number | null) => void;
  layersOn: Record<string, boolean>;
}

function Ground() {
  const outline = useOutlineGeometry(COMPLEX_BOUNDARY, 0.15);
  const boundaryShape = useMemo(
    () => new THREE.Shape(COMPLEX_BOUNDARY.map(([x, z]) => new THREE.Vector2(x, -z))),
    [],
  );
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[3000, 3000]} />
        <meshStandardMaterial color="#d7d3c8" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.05} receiveShadow>
        <shapeGeometry args={[boundaryShape]} />
        <meshStandardMaterial color="#c3d4a9" roughness={1} />
      </mesh>
      <lineLoop geometry={outline}>
        <lineBasicMaterial color="#5f7a3a" />
      </lineLoop>
    </group>
  );
}

function NorthArrow() {
  // 단지 북쪽 바깥, 바닥에 놓인 북향 화살표 (북 = −Z)
  const z = Math.min(...COMPLEX_BOUNDARY.map((p) => p[1])) - 40;
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 14);
    s.lineTo(6, -6);
    s.lineTo(0, -2);
    s.lineTo(-6, -6);
    s.closePath();
    return s;
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.3, z]}>
      <shapeGeometry args={[shape]} />
      <meshBasicMaterial color="#b03a2e" />
    </mesh>
  );
}

/** 선택한 동으로 회전 중심을 부드럽게 이동 */
function FocusRig({ selectedDong }: { selectedDong: number | null }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const goal = useRef(new THREE.Vector3());
  const moving = useRef(false);

  useEffect(() => {
    const d = selectedDong ? DONG_BY_ID.get(selectedDong) : null;
    goal.current.set(d ? d.center[0] : 0, d ? (d.height.value ?? 0) / 2 : 0, d ? d.center[1] : 0);
    moving.current = true;
  }, [selectedDong]);

  useFrame((state, dt) => {
    const c = controls.current;
    if (!c || !moving.current) return;
    const delta = goal.current.clone().sub(c.target);
    if (delta.length() < 0.05) {
      moving.current = false;
      return;
    }
    const step = delta.multiplyScalar(1 - Math.exp(-dt * 5));
    c.target.add(step);
    state.camera.position.add(step);
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      maxPolarAngle={Math.PI / 2 - 0.05}
      minDistance={30}
      maxDistance={1500}
      onStart={() => (moving.current = false)}
    />
  );
}

export function Viewer({ sun, selectedDong, onSelect, layersOn }: Props) {
  return (
    <Canvas
      shadows
      camera={{ position: [260, 280, 420], fov: 40, near: 1, far: 6000 }}
      onPointerMissed={() => onSelect(null)}
      gl={{ antialias: true }}
    >
      <SunLight sun={sun} />
      <Ground />
      <NorthArrow />
      {DONGS.map((d) => (
        <DongMesh key={d.id} dong={d} selected={selectedDong === d.id} onSelect={onSelect} />
      ))}
      {LAYERS.filter((l) => layersOn[l.id]).map(({ id, Component }) => (
        <Component key={id} selectedDong={selectedDong} />
      ))}
      <FocusRig selectedDong={selectedDong} />
    </Canvas>
  );
}
