import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SunState } from '../sun/sun';

const DIST = 600;
const SHADOW_EXTENT = 550;

/** 태양 방향에 맞춘 평행광 + 하늘색/주변광. 태양이 지평선 아래면 그림자를 끈다. */
export function SunLight({ sun }: { sun: SunState }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const [dx, dy, dz] = sun.direction;
  const elev = Math.max(0, sun.altitude);

  // 지평선 근처에서 부드럽게 어두워지도록
  const k = THREE.MathUtils.smoothstep(sun.altitude, -2, 12);
  const sky = useMemo(() => {
    const night = new THREE.Color('#1c2433');
    const dusk = new THREE.Color('#e9b38a');
    const day = new THREE.Color('#bcd6ee');
    const t = THREE.MathUtils.smoothstep(elev, 0, 25);
    return k < 1 ? night.clone().lerp(dusk, k) : dusk.clone().lerp(day, t);
  }, [k, elev]);

  useEffect(() => {
    scene.background = sky;
  }, [scene, sky]);

  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(0, 0, 0);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera;
    cam.left = cam.bottom = -SHADOW_EXTENT;
    cam.right = cam.top = SHADOW_EXTENT;
    cam.near = 1;
    cam.far = DIST * 2.2;
    cam.updateProjectionMatrix();
  }, []);

  return (
    <>
      <hemisphereLight args={['#dfeaf5', '#6b6455', 0.25 + 0.45 * k]} />
      <directionalLight
        ref={light}
        position={[dx * DIST, Math.max(dy, 0.02) * DIST, dz * DIST]}
        intensity={2.6 * k}
        color={elev < 10 ? '#ffd2a1' : '#fffaf0'}
        castShadow={sun.isUp}
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
      />
    </>
  );
}
