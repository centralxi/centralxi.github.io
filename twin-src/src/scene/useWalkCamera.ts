// 걷기 보기(실내·단지 산책) 동안 카메라 근거리 평면·시야각을 사람 눈높이용으로 바꾸고, 나갈 때 위치·방향과 함께 되돌린다.
// 확대·축소는 걸어서 다가가는 대신 시야각을 좁히고 넓힌다 (화면 도구 +/−, 마우스 휠·트랙패드 집기)
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

// 시작 시야각(세로, °): 예전 70°보다 넓게 (사용자 요청). 세로로 긴 휴대폰 화면은 가로 시야가 특히 좁아 더 넓힘
// (세로 95° → 9:19.5 화면 가로 약 53°, 가로 80° → 16:9 화면 가로 약 112°)
export const walkStartFov = (aspect: number) => (aspect < 1 ? 95 : 80);
export const WALK_FOV_MIN = 25; // 가장 크게 확대
export const WALK_FOV_MAX = 110; // 가장 넓게

/** 시야각에 factor를 곱한다 (<1 확대, >1 축소). 1인칭 카메라에서만 씀 */
export function zoomFov(cam: THREE.PerspectiveCamera, factor: number) {
  const f = THREE.MathUtils.clamp(cam.fov * factor, WALK_FOV_MIN, WALK_FOV_MAX);
  if (f === cam.fov) return false;
  cam.fov = f;
  cam.updateProjectionMatrix();
  return true;
}

export function useWalkCamera(near: number) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const lastPortrait = useRef<boolean | null>(null);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const saved = { near: cam.near, fov: cam.fov, pos: cam.position.clone(), quat: cam.quaternion.clone() };
    cam.near = near;
    cam.fov = walkStartFov(cam.aspect);
    lastPortrait.current = cam.aspect < 1;
    cam.updateProjectionMatrix();
    return () => {
      cam.near = saved.near;
      cam.fov = saved.fov;
      cam.position.copy(saved.pos);
      cam.quaternion.copy(saved.quat);
      cam.updateProjectionMatrix();
    };
  }, [camera, near]);
  // 휴대폰 가로·세로 회전 시 시작 시야각을 방향에 맞게 다시 맞춤 (주소창 숨김 등 미세 높이 변화는 무시)
  useEffect(() => {
    const portrait = size.width < size.height;
    if (lastPortrait.current === null || lastPortrait.current === portrait) return;
    lastPortrait.current = portrait;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = walkStartFov(size.width / size.height);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);
  // 휠: 위로 굴리면 확대
  useEffect(() => {
    const el = gl.domElement;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = Math.max(-200, Math.min(200, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY));
      if (zoomFov(camera as THREE.PerspectiveCamera, Math.exp(step * 0.0015))) invalidate();
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [gl, camera, invalidate]);
}
