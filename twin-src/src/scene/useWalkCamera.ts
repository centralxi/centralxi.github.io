// 걷기 보기(실내·단지 산책) 동안 카메라 근거리 평면·시야각을 사람 눈높이용으로 바꾸고, 나갈 때 위치·방향과 함께 되돌린다
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

export function useWalkCamera(near: number) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const saved = { near: cam.near, fov: cam.fov, pos: cam.position.clone(), quat: cam.quaternion.clone() };
    cam.near = near;
    cam.fov = 70;
    cam.updateProjectionMatrix();
    return () => {
      cam.near = saved.near;
      cam.fov = saved.fov;
      cam.position.copy(saved.pos);
      cam.quaternion.copy(saved.quat);
      cam.updateProjectionMatrix();
    };
  }, [camera, near]);
}
