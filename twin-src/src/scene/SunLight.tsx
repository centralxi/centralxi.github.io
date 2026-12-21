import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { TERRAIN_CHECK_HEIGHT, terrainBlocks } from '../analysis/terrain';
import type { V3 } from '../analysis/raycast';
import type { SunState } from '../sun/sun';

// 광원 거리: 1 km 밖 주변 건물도 그림자 지도에 들어오도록 (그림자 카메라 깊이 = DIST × 2.2)
const DIST = 1500;

const SHADOW_EXTENT = 550;

/** 태양 고도(도)에 따른 하늘색: 밤 → 노을 → 낮 */
export function skyColor(altitude: number): THREE.Color {
  const k = THREE.MathUtils.smoothstep(altitude, -2, 12);
  const t = THREE.MathUtils.smoothstep(Math.max(0, altitude), 0, 25);
  const night = new THREE.Color('#1c2433');
  const dusk = new THREE.Color('#e9b38a');
  const day = new THREE.Color('#bcd6ee');
  return k < 1 ? night.lerp(dusk, k) : dusk.lerp(day, t);
}

/** 1인칭 풍경의 대기 원근(안개) 색: 낮에는 옅은 회청색, 해가 지면 하늘색을 따라 어두워짐 */
export function fogColor(altitude: number): string {
  const k = THREE.MathUtils.smoothstep(altitude, -2, 12);
  return skyColor(altitude).lerp(new THREE.Color('#d3dde6'), k).getStyle();
}

/** 태양 방향에 맞춘 평행광 + 하늘색/주변광. 태양이 지평선 아래면 그림자를 끈다. */
/** focus: 실내 보기에서 그림자 범위를 세대 주변으로 좁혀 해상도를 높인다 */
export function SunLight({
  sun,
  focus,
  shadowMapSize = 4096,
}: {
  sun: SunState;
  focus?: { center: [number, number, number]; extent: number } | null;
  shadowMapSize?: number;
}) {
  const light = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const [dx, dy, dz] = sun.direction;
  const elev = Math.max(0, sun.altitude);
  // 산 능선 아래(지형 그림자): 하늘빛은 그대로 두고 직사광·그림자만 끈다
  const behindTerrain = sun.isUp && terrainBlocks(sun.direction as V3, focus ? focus.center[1] : TERRAIN_CHECK_HEIGHT);

  // 지평선 근처에서 부드럽게 어두워지도록
  const k = THREE.MathUtils.smoothstep(sun.altitude, -2, 12);
  const sky = useMemo(() => skyColor(sun.altitude), [sun.altitude]);

  const invalidate = useThree((s) => s.invalidate);
  // 필요할 때만 그리는 모드: 효과에서 바꾼 값은 다음 프레임을 직접 요청해야 화면에 나옴
  useEffect(() => {
    scene.background = sky;
    invalidate();
  }, [scene, sky, invalidate]);

  const center = focus?.center ?? [0, 0, 0];
  const extent = focus?.extent ?? SHADOW_EXTENT;
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(center[0], center[1], center[2]);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera;
    cam.left = cam.bottom = -extent;
    cam.right = cam.top = extent;
    cam.near = 1;
    cam.far = DIST * 2.2;
    cam.updateProjectionMatrix();
    l.shadow.normalBias = focus ? 0.03 : 0.6;
    l.shadow.bias = focus ? -0.0002 : -0.0004;
    l.shadow.needsUpdate = true;
    invalidate();
  }, [center[0], center[1], center[2], extent, focus, shadowMapSize]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <hemisphereLight args={['#dfeaf5', '#6b6455', 0.25 + 0.45 * k]} />
      <directionalLight
        ref={light}
        position={[center[0] + dx * DIST, center[1] + Math.max(dy, 0.02) * DIST, center[2] + dz * DIST]}
        intensity={behindTerrain ? 0 : 2.6 * k}
        color={elev < 10 ? '#ffd2a1' : '#fffaf0'}
        castShadow={sun.isUp && !behindTerrain}
        key={shadowMapSize} // 그림자 지도 크기는 만든 뒤 바꾸면 반영되지 않아 광원을 새로 만든다
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
      />
    </>
  );
}

/**
 * 그림자 지도는 장면이 바뀔 때만 다시 그린다. 건물·나무는 움직이지 않으므로 카메라만 돌리거나 걸을 때는
 * 지난 그림자 지도를 그대로 쓴다. 그림자를 드리우는 메시 구성(보이는 것·바뀐 것)이나 해 위치·그림자 범위가
 * 달라지면 다음 프레임에 한 번 다시 그린다.
 */
export function ShadowUpdater() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const last = useRef('');
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  useFrame(() => {
    let n = 0;
    let ids = 0;
    let lights = '';
    scene.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh && o.castShadow) {
        n++;
        ids = (ids + o.id * 2654435761) % 4294967296;
      } else if ((o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) {
        const l = o as THREE.DirectionalLight;
        const c = l.shadow.camera;
        lights += `${l.position.toArray().map((v) => v.toFixed(2))}|${l.target.position.toArray().map((v) => v.toFixed(2))}|${c.right}|${l.shadow.mapSize.x};`;
      }
    });
    const sig = `${n}:${ids}:${lights}`;
    if (sig !== last.current) {
      last.current = sig;
      gl.shadowMap.needsUpdate = true;
    }
  });
  return null;
}

/** 1인칭용 하늘: 지평선은 옅고 머리 위로 갈수록 짙은 파랑 (낮). 해가 낮으면 skyColor를 따라 노을·밤색으로 */
export function SkyDome({ altitude }: { altitude: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
        vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform vec3 top;\nuniform vec3 bottom;\nvarying float h;\nvoid main() {\n  float t = pow(clamp(h, 0.0, 1.0), 0.55);\n  gl_FragColor = vec4(mix(bottom, top, t), 1.0);\n  #include <colorspace_fragment>\n}',
      }),
    [],
  );
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => {
    const base = skyColor(altitude);
    const day = THREE.MathUtils.smoothstep(altitude, 5, 30);
    mat.uniforms.bottom.value.copy(base).lerp(new THREE.Color('#d6e6f3'), day);
    mat.uniforms.top.value.copy(base).lerp(new THREE.Color('#1f5fc4'), day * 0.95);
    invalidate();
  }, [altitude, mat, invalidate]);
  const camera = useThree((s) => s.camera);
  const ref = useRef<THREE.Mesh>(null);
  // 카메라를 따라다녀 끝이 보이지 않게
  useFrame(() => ref.current?.position.copy(camera.position));
  return (
    <mesh ref={ref} material={mat} renderOrder={-2} frustumCulled={false}>
      <sphereGeometry args={[5000, 32, 16]} />
    </mesh>
  );
}
