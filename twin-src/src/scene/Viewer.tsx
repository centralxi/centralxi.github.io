import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { COMPLEX_BOUNDARY, DONGS, DONG_BY_ID, findUnit, placeUnit, type UnitRef } from '../domain/model';
import type { SunState } from '../sun/sun';
import { DongMesh } from './DongMesh';
import { DongFacades } from './DongFacades';
import { useOutlineGeometry } from './Extruded';
import { LAYERS } from './layers';
import { fogColor, SunLight } from './SunLight';
import { UnitCells, type UnitColorFn } from './UnitCells';
import { Suspense } from 'react';
import { CEILING_HEIGHT, type InteriorFrame, type UnitPlan } from '../domain/unitInterior';
import { FirstPersonRig, type PoseStore } from './FirstPersonRig';
import { UnitInterior } from './UnitInterior';
import { WalkRig } from './WalkRig';
import type { WalkPose } from '../domain/walk';
import type { XZ } from '../domain/model';

/** 단지 산책 (사람 눈높이로 걷기) */
export interface WalkView {
  start: { at: XZ; heading: number };
  pose: WalkPose;
  speed: number;
}

/** 화면 밖 도구 단추가 부르는 기능 */
export interface ViewerTools {
  /** 지금 화면을 PNG 데이터 주소로 */
  capture: () => string;
  /** 단지 보기 처음 시점으로 */
  resetView: () => void;
}

const START_CAMERA: [number, number, number] = [260, 280, 420];

export interface InteriorView {
  dongId: number;
  plan: UnitPlan;
  frame: InteriorFrame;
  mirrored: boolean;
  start: [number, number];
  pose: PoseStore;
}

export type ViewMode = 'mass' | 'units' | 'sun' | 'view';

/** 화질: high = 화면 배율 최대 2·그림자 지도 4096, low = 배율 1·그림자 2048 (Phase 8) */
export type Quality = 'high' | 'low';

const UNIT_VIEW_DISTANCE = 140; // m

interface Props {
  sun: SunState;
  selectedDong: number | null;
  onSelect: (id: number | null) => void;
  selectedUnit: UnitRef | null;
  onSelectUnit: (u: UnitRef) => void;
  viewMode: ViewMode;
  unitColor: UnitColorFn | null;
  layersOn: Record<string, boolean>;
  /** 세대 내부 1인칭 보기 (켜지면 그 동은 숨기고 궤도 조작을 끈다) */
  interior: InteriorView | null;
  walk: WalkView | null;
  quality: Quality;
  tools: React.MutableRefObject<ViewerTools | null>;
}

/** 캔버스 안에서 화면 저장·시점 초기화 기능을 바깥에 건넨다 */
function ToolsBridge({ tools }: { tools: React.MutableRefObject<ViewerTools | null> }) {
  const { gl, scene, camera, invalidate } = useThree();
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    tools.current = {
      capture: () => {
        gl.render(scene, camera); // 그린 직후에 읽어야 빈 화면이 아님 (preserveDrawingBuffer 없이)
        return gl.domElement.toDataURL('image/png');
      },
      resetView: () => {
        if (!controls) return;
        controls.target.set(0, 0, 0);
        camera.position.set(...START_CAMERA);
        controls.update();
        invalidate();
      },
    };
    return () => {
      tools.current = null;
    };
  }, [gl, scene, camera, controls, invalidate, tools]);
  return null;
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
        <planeGeometry args={[8000, 8000]} />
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

const REDUCED_MOTION = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 선택한 동(또는 호수)으로 회전 중심을 부드럽게 이동 */
function FocusRig({ selectedDong, selectedUnit }: { selectedDong: number | null; selectedUnit: UnitRef | null }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const goal = useRef(new THREE.Vector3());
  const moving = useRef(false);
  const desiredDistance = useRef<number | null>(null);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const d = selectedDong ? DONG_BY_ID.get(selectedDong) : null;
    const u = selectedUnit ? findUnit(selectedUnit) : undefined;
    const p = u && d ? placeUnit(d, u.floor, u.line) : null;
    desiredDistance.current = p ? UNIT_VIEW_DISTANCE : null;
    if (p) goal.current.set(...p.center);
    else goal.current.set(d ? d.center[0] : 0, d ? (d.height.value ?? 0) / 2 : 0, d ? d.center[1] : 0);
    moving.current = true;
    invalidate(); // 필요할 때만 그리는 모드: 이동 시작 프레임 요청
  }, [selectedDong, selectedUnit, invalidate]);

  useFrame((state, dt) => {
    const c = controls.current;
    if (!c || !moving.current) return;
    // 움직임 줄이기 설정이면 한 번에 이동
    const k = REDUCED_MOTION ? 1 : 1 - Math.exp(-dt * 5);
    const delta = goal.current.clone().sub(c.target);
    const step = delta.multiplyScalar(k);
    c.target.add(step);
    state.camera.position.add(step);
    // 호수 선택 시 너무 멀면 다가간다
    let zoomDone = true;
    const want = desiredDistance.current;
    if (want !== null) {
      const off = state.camera.position.clone().sub(c.target);
      const dist = off.length();
      if (dist > want + 0.5) {
        off.setLength(dist + (want - dist) * k);
        state.camera.position.copy(c.target).add(off);
        zoomDone = false;
      }
    }
    c.update();
    if (goal.current.distanceTo(c.target) < 0.05 && zoomDone) moving.current = false;
    else state.invalidate(); // 도착할 때까지 다음 프레임 요청
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={false} // 드래그를 멈추면 바로 멈춤 (관성 없음)
      maxPolarAngle={Math.PI / 2 - 0.05}
      minDistance={30}
      maxDistance={1500}
      onStart={() => (moving.current = false)}
    />
  );
}

export function Viewer({ sun, selectedDong, onSelect, selectedUnit, onSelectUnit, viewMode, unitColor, layersOn, interior, walk, quality, tools }: Props) {
  const hidden = interior?.dongId ?? null;
  const firstPerson = !!interior || !!walk;
  return (
    <Canvas
      shadows
      // 필요할 때만 그린다(Phase 8): 단지 보기는 조작·상태 변화가 있을 때만, 세대 내부는 걷기·둘러보기 때문에 매 프레임
      frameloop={firstPerson ? 'always' : 'demand'}
      dpr={quality === 'low' ? 1 : [1, 2]}
      onCreated={({ gl, scene }) => {
        if (import.meta.env.DEV) Object.assign(window, { __twin: { gl, scene } }); // 개발 중 성능 확인용
      }}
      camera={{ position: START_CAMERA, fov: 40, near: 1, far: 6000 }}
      onPointerMissed={() => !firstPerson && onSelect(null)}
      gl={{ antialias: true }}
      aria-label="단지 3D 모형. 끌어서 회전, 휠·두 손가락으로 확대. 동·세대는 호수 검색이나 정보 패널의 세대 표로도 고를 수 있음"
    >
      <SunLight
        sun={sun}
        shadowMapSize={quality === 'low' ? 2048 : 4096}
        focus={
          interior
            ? { center: [interior.frame.origin[0], interior.frame.floorY + CEILING_HEIGHT / 2, interior.frame.origin[1]], extent: 30 }
            : null
        }
      />
      <Ground />
      <NorthArrow />
      <ToolsBridge tools={tools} />
      {firstPerson ? (
        // 창밖·산책 풍경: 분석 색 대신 외벽 배색(조감도 참고·추정)과 옅은 대기 원근
        <>
          <DongFacades hiddenDong={hidden} />
          <fog attach="fog" args={['#d3dde6', 400, 4500]} color={fogColor(sun.altitude)} />
        </>
      ) : viewMode !== 'mass' ? (
        <UnitCells
          hiddenDong={hidden}
          colorFor={viewMode === 'units' ? null : unitColor}
          selectedDong={selectedDong}
          selectedUnit={selectedUnit}
          onSelectUnit={onSelectUnit}
          onSelectDong={(id) => onSelect(id)}
        />
      ) : (
        DONGS.filter((d) => d.id !== hidden).map((d) => (
          <DongMesh key={d.id} dong={d} selected={selectedDong === d.id} onSelect={onSelect} />
        ))
      )}
      {LAYERS.filter((l) => layersOn[l.id]).map(({ id, Component }) => (
        <Component key={id} selectedDong={selectedDong} inInterior={firstPerson} />
      ))}
      {interior ? (
        <>
          <Suspense fallback={null}>
            <UnitInterior plan={interior.plan} frame={interior.frame} mirrored={interior.mirrored} />
          </Suspense>
          <FirstPersonRig plan={interior.plan} frame={interior.frame} start={interior.start} pose={interior.pose} />
        </>
      ) : walk ? (
        <WalkRig start={walk.start} pose={walk.pose} speed={walk.speed} />
      ) : (
        <FocusRig selectedDong={selectedDong} selectedUnit={selectedUnit} />
      )}
    </Canvas>
  );
}
