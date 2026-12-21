// 1인칭 입력 (실내 걷기·단지 산책 공용): 드래그로 둘러보기, 두 손가락 집기로 확대·축소, 키 상태, 터치 조이스틱 값 → 한 프레임의 이동·회전량
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { zoomFov } from './useWalkCamera';

const LOOK_SPEED = 0.004; // rad/px
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

export function useFirstPersonInput() {
  const { gl, camera, invalidate } = useThree();
  const dragging = useRef(false);
  const keys = useRef(new Set<string>());
  // 장면 기준 yaw (0 = −z 방향을 봄), pitch
  const yaw = useRef(0);
  const pitch = useRef(-0.05);

  useEffect(() => {
    const el = gl.domElement;
    let lx = 0;
    let ly = 0;
    // 화면에 닿은 손가락(포인터)들: 한 손가락 = 둘러보기, 두 손가락 = 집기(핀치) 확대·축소
    const pts = new Map<number, [number, number]>();
    let pinch = 0; // 직전 두 손가락 사이 거리 (px)
    const gap = () => {
      const [a, b] = [...pts.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* 캡처 실패해도 둘러보기·집기는 계속 */
      }
      if (pts.size === 2) {
        dragging.current = false; // 집는 동안은 둘러보지 않음
        pinch = gap();
        return;
      }
      dragging.current = pts.size === 1;
      lx = e.clientX;
      ly = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const d = gap();
        // 벌리면 확대(시야각 좁힘), 오므리면 축소
        if (pinch > 0 && d > 0 && zoomFov(camera as THREE.PerspectiveCamera, pinch / d)) invalidate();
        pinch = d;
        return;
      }
      if (!dragging.current) return;
      // 장면을 잡아 끄는 방식 (거리뷰처럼): 오른쪽으로 끌면 왼쪽을 보게 됨. 확대했으면 그만큼 천천히
      const k = LOOK_SPEED * ((camera as THREE.PerspectiveCamera).fov / 80);
      yaw.current -= (e.clientX - lx) * k;
      pitch.current = THREE.MathUtils.clamp(pitch.current + (e.clientY - ly) * k, -1.3, 1.3);
      lx = e.clientX;
      ly = e.clientY;
      invalidate(); // 필요할 때만 그리는 모드: 둘러볼 때 프레임 요청
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      // 두 손가락에서 한 손가락이 남으면 그 손가락으로 이어서 둘러보기 (튀지 않게 기준점을 새로)
      const rest = [...pts.values()];
      dragging.current = rest.length === 1;
      if (rest.length === 1) [lx, ly] = rest[0];
    };
    const isTyping = (e: KeyboardEvent) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const kd = (e: KeyboardEvent) => {
      // 걷기·돌기 키만 기억 (Meta·Alt처럼 OS가 keyup을 가로채는 키가 남아 계속 그리는 일이 없게)
      if (isTyping(e) || !MOVE_KEYS.has(e.code)) return;
      keys.current.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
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
      el.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      el.style.cursor = '';
      el.style.touchAction = savedTouch;
    };
  }, [gl, camera, invalidate]);

  /** 걷기·돌기 키를 누르고 있는지 (누르는 동안 매 프레임 그린다) */
  const keysDown = () => keys.current.size > 0;

  /** 이번 프레임 입력: f = 앞(+)/뒤, s = 오른쪽(+)/왼쪽 (각 −1~1), 빠르게 여부. 방향키 ←→ 회전도 여기서 반영 */
  const step = (dt: number, stick: [number, number] = [0, 0]) => {
    const k = keys.current;
    const f = clamp1((k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + stick[0]);
    const s = clamp1((k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + stick[1]);
    const turn = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    yaw.current += turn * 1.8 * Math.min(dt, 0.05);
    return { f, s, run: k.has('ShiftLeft') || k.has('ShiftRight') };
  };

  /** 앞·옆 입력을 장면 xz 이동량으로 (길이 = 입력 세기(최대 1) × dist) */
  const move = (f: number, s: number, dist: number): [number, number] => {
    const len = Math.hypot(f, s);
    if (!len) return [0, 0];
    const mag = Math.min(1, len) * dist;
    const fx = Math.sin(yaw.current);
    const fz = -Math.cos(yaw.current);
    return [((f * fx - s * fz) / len) * mag, ((f * fz + s * fx) / len) * mag];
  };

  return { yaw, pitch, step, move, keysDown };
}
