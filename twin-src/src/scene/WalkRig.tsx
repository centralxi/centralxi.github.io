// 단지 산책: 사람 눈높이(1.6 m)로 단지 안을 걷는다. 동 외곽선·연못은 지나갈 수 없음.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { canStep, canWalk, walkGround, WALK_EYE, type WalkPose } from '../domain/walk';
import type { XZ } from '../domain/model';
import { useFirstPersonInput } from './useFirstPersonInput';
import { useWalkCamera } from './useWalkCamera';
import { useDemandWhileMoving } from './useDemandWhileMoving';

const WALK = 1.4; // m/s (보통 걸음)
const RUN = 5.0; // Shift: 단지가 넓어 실내보다 빠르게

export function WalkRig({ start, pose, speed }: { start: { at: XZ; heading: number }; pose: WalkPose; speed: number }) {
  const { camera } = useThree();
  const { yaw, pitch, step, move, keysDown } = useFirstPersonInput();
  useDemandWhileMoving(() => keysDown() || !!pose.teleport || !!(pose.stick && (pose.stick[0] || pose.stick[1])), [start]);
  const pos = useRef<XZ>(start.at);
  useWalkCamera(0.1);

  useEffect(() => {
    pos.current = start.at;
    yaw.current = start.heading; // yaw 0 = −z(북), 앞 = (sin yaw, −cos yaw) → heading과 같은 기준
    pitch.current = 0.05; // 살짝 위 (동이 높아서)
  }, [start, yaw, pitch]);

  useFrame((_, dt) => {
    if (pose.teleport) {
      const t = pose.teleport;
      if (canWalk(t.at[0], t.at[1])) {
        pos.current = t.at;
        if (t.heading !== undefined) yaw.current = t.heading;
      }
      pose.teleport = null;
    }
    const { f, s, run } = step(dt, pose.stick);
    if (f || s) {
      const [dx, dz] = move(f, s, (run ? RUN : WALK) * speed * Math.min(dt, 0.05));
      const [x, z] = pos.current;
      if (canStep(x, z, x + dx, z + dz)) pos.current = [x + dx, z + dz];
      else if (canStep(x, z, x + dx, z)) pos.current = [x + dx, z];
      else if (canStep(x, z, x, z + dz)) pos.current = [x, z + dz];
    }
    const [x, z] = pos.current;
    camera.position.set(x, walkGround(x, z) + WALK_EYE, z);
    camera.rotation.set(pitch.current, -yaw.current, 0, 'YXZ');
    pose.x = x;
    pose.z = z;
    pose.heading = yaw.current;
  });

  return null;
}
