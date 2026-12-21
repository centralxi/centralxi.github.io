// 1인칭 이동: 드래그로 둘러보기, WASD·방향키로 걷기(Shift = 빠르게). 이동 가능 격자로 벽 충돌.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  canStand,
  EYE_HEIGHT,
  planToWorld,
  worldToPlan,
  type InteriorFrame,
  type UnitPlan,
} from '../domain/unitInterior';

/** 미니맵 등 화면 밖 UI가 읽는 현재 위치 (평면 좌표 u, v와 평면 기준 바라보는 각) */
export interface PoseStore {
  u: number;
  v: number;
  /** 평면 기준 방향각: 0 = +v(건물 안쪽, 평면도 위), 시계방향(+u 쪽)이 양 */
  heading: number;
  /** 미니맵 클릭으로 순간이동 요청 */
  teleport: [number, number] | null;
  /** 화면 이동 버튼(터치): [앞(+)/뒤(−), 오른쪽(+)/왼쪽(−)] */
  stick?: [number, number];
}

const WALK = 1.4; // m/s
const RUN = 3.0;
const LOOK_SPEED = 0.004; // rad/px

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
  const { camera, gl } = useThree();
  const keys = useRef(new Set<string>());
  // 장면 기준 yaw (0 = −z 방향을 봄), pitch
  const yaw = useRef(0);
  const pitch = useRef(-0.05);
  const pos = useRef<[number, number]>(start);

  // 시작: 바깥(평면도 아래쪽 = 거실 창) 쪽을 바라봄
  useEffect(() => {
    pos.current = start;
    const out: [number, number] = [-frame.vDir[0], -frame.vDir[1]];
    yaw.current = Math.atan2(out[0], -out[1]); // 앞 = (sin yaw, −cos yaw)
    pitch.current = -0.05;
  }, [start, frame]);

  // 카메라 근거리 평면·시야각을 실내용으로, 나갈 때 복원
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const saved = { near: cam.near, fov: cam.fov, pos: cam.position.clone(), quat: cam.quaternion.clone() };
    cam.near = 0.05;
    cam.fov = 70;
    cam.updateProjectionMatrix();
    return () => {
      cam.near = saved.near;
      cam.fov = saved.fov;
      cam.position.copy(saved.pos);
      cam.quaternion.copy(saved.quat);
      cam.updateProjectionMatrix();
    };
  }, [camera]);

  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lx = 0;
    let ly = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      // 장면을 잡아 끄는 방식 (거리뷰처럼): 오른쪽으로 끌면 왼쪽을 보게 됨
      yaw.current -= (e.clientX - lx) * LOOK_SPEED;
      pitch.current = THREE.MathUtils.clamp(pitch.current + (e.clientY - ly) * LOOK_SPEED, -1.3, 1.3);
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = (e: PointerEvent) => {
      dragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const isTyping = (e: KeyboardEvent) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const kd = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      keys.current.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    el.style.cursor = 'grab';
    // 터치 드래그가 페이지 스크롤·확대로 가지 않도록
    const savedTouch = el.style.touchAction;
    el.style.touchAction = 'none';
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      el.style.cursor = '';
      el.style.touchAction = savedTouch;
    };
  }, [gl]);

  useFrame((_, dt) => {
    if (pose.teleport) {
      if (canStand(plan, pose.teleport[0], pose.teleport[1])) pos.current = pose.teleport;
      pose.teleport = null;
    }
    const k = keys.current;
    const st = pose.stick ?? [0, 0];
    const f = Math.sign((k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + st[0]);
    const s = Math.sign((k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + st[1]);
    const turn = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    yaw.current += turn * 1.8 * Math.min(dt, 0.05);
    if (f || s) {
      const speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK) * Math.min(dt, 0.05);
      // 장면 방향 (yaw 0 = −z)
      const fx = Math.sin(yaw.current);
      const fz = -Math.cos(yaw.current);
      const len = Math.hypot(f, s);
      const dx = ((f * fx - s * fz) / len) * speed;
      const dz = ((f * fz + s * fx) / len) * speed;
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
