// 실내 1인칭 이동: 드래그로 둘러보기, WASD·방향키·조이스틱으로 걷기(Shift = 빠르게). 이동 가능 격자로 벽 충돌.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  canStand,
  EYE_HEIGHT,
  planToWorld,
  worldToPlan,
  type InteriorFrame,
  type UnitPlan,
} from '../domain/unitInterior';
import { useFirstPersonInput } from './useFirstPersonInput';
import { useWalkCamera } from './useWalkCamera';
import { useDemandWhileMoving } from './useDemandWhileMoving';

/** 미니맵 등 화면 밖 UI가 읽는 현재 위치 (평면 좌표 u, v와 평면 기준 바라보는 각) */
export interface PoseStore {
  u: number;
  v: number;
  /** 평면 기준 방향각: 0 = +v(건물 안쪽, 평면도 위), 시계방향(+u 쪽)이 양 */
  heading: number;
  /** 미니맵 클릭으로 순간이동 요청 */
  teleport: [number, number] | null;
  /** 화면 조이스틱(터치): [앞(+)/뒤(−), 오른쪽(+)/왼쪽(−)], 각 −1~1 */
  stick?: [number, number];
}

const WALK = 1.4; // m/s
const RUN = 3.0;

export function FirstPersonRig({
  plan,
  frame,
  start,
  pose,
}: {
  plan: UnitPlan;
  frame: InteriorFrame;
  start: [number, number];
  pose: PoseStore;
}) {
  const { camera } = useThree();
  const { yaw, pitch, step, move, keysDown } = useFirstPersonInput();
  useDemandWhileMoving(() => keysDown() || !!pose.teleport || !!(pose.stick && (pose.stick[0] || pose.stick[1])), [start]);
  const pos = useRef<[number, number]>(start);
  useWalkCamera(0.05);

  // 시작: 바깥(평면도 아래쪽 = 거실 창) 쪽을 바라봄
  useEffect(() => {
    pos.current = start;
    const out: [number, number] = [-frame.vDir[0], -frame.vDir[1]];
    yaw.current = Math.atan2(out[0], -out[1]); // 앞 = (sin yaw, −cos yaw)
    pitch.current = -0.05;
  }, [start, frame, yaw, pitch]);

  useFrame((_, dt) => {
    if (pose.teleport) {
      if (canStand(plan, pose.teleport[0], pose.teleport[1])) pos.current = pose.teleport;
      pose.teleport = null;
    }
    const { f, s, run } = step(dt, pose.stick);
    if (f || s) {
      const [dx, dz] = move(f, s, (run ? RUN : WALK) * Math.min(dt, 0.05));
      const [u, v] = pos.current;
      const w = planToWorld(frame, u, v);
      const [nu, nv] = worldToPlan(frame, w[0] + dx, w[1] + dz);
      // 벽에 막히면 축별로 미끄러지기
      if (canStand(plan, nu, nv)) pos.current = [nu, nv];
      else if (canStand(plan, nu, v)) pos.current = [nu, v];
      else if (canStand(plan, u, nv)) pos.current = [u, nv];
    }
    const [u, v] = pos.current;
    const w = planToWorld(frame, u, v);
    camera.position.set(w[0], frame.floorY + EYE_HEIGHT, w[1]);
    camera.rotation.set(pitch.current, -yaw.current, 0, 'YXZ');
    // 미니맵용: 장면 방향을 평면 기준 각으로
    const fx = Math.sin(yaw.current);
    const fz = -Math.cos(yaw.current);
    const pu = fx * frame.uDir[0] + fz * frame.uDir[1];
    const pv = fx * frame.vDir[0] + fz * frame.vDir[1];
    pose.u = u;
    pose.v = v;
    pose.heading = Math.atan2(pu, pv);
  });

  return null;
}
