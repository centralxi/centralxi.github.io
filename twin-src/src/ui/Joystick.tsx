// 터치 화면용 조이스틱 (실내 걷기·단지 산책): 가운데 손잡이를 끄는 방향·거리만큼 걷는다. 둘러보기는 화면 드래그.
import { useRef } from 'react';

const R = 44; // px, 손잡이가 움직이는 반지름

export function Joystick({ pose }: { pose: { stick?: [number, number] } }) {
  const knob = useRef<HTMLDivElement>(null);
  const origin = useRef<[number, number] | null>(null);
  const set = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const k = len > R ? R / len : 1;
    const x = dx * k;
    const y = dy * k;
    if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
    // 위로 끌면 앞으로, 오른쪽으로 끌면 오른쪽 옆걸음
    pose.stick = [-y / R, x / R];
  };
  const stop = () => {
    origin.current = null;
    set(0, 0);
    pose.stick = [0, 0];
  };
  return (
    <div
      className="joystick"
      role="group"
      aria-label="이동 조이스틱 (끄는 방향으로 걷기)"
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = [r.left + r.width / 2, r.top + r.height / 2];
        set(e.clientX - origin.current[0], e.clientY - origin.current[1]);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* 캡처 실패해도 이동은 유지 */
        }
      }}
      onPointerMove={(e) => origin.current && set(e.clientX - origin.current[0], e.clientY - origin.current[1])}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="joystick-knob" ref={knob} />
    </div>
  );
}
