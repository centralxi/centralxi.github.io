// 터치 화면용 이동 버튼 (누르고 있는 동안 걷기). 둘러보기는 화면 드래그.
import type { PoseStore } from '../scene/FirstPersonRig';

const BUTTONS: { label: string; aria: string; stick: [number, number]; cls: string }[] = [
  { label: '▲', aria: '앞으로', stick: [1, 0], cls: 'up' },
  { label: '◀', aria: '왼쪽으로', stick: [0, -1], cls: 'left' },
  { label: '▶', aria: '오른쪽으로', stick: [0, 1], cls: 'right' },
  { label: '▼', aria: '뒤로', stick: [-1, 0], cls: 'down' },
];

export function WalkPad({ pose }: { pose: PoseStore }) {
  const stop = () => (pose.stick = [0, 0]);
  return (
    <div className="walkpad" role="group" aria-label="이동">
      {BUTTONS.map((b) => (
        <button
          key={b.cls}
          className={b.cls}
          aria-label={b.aria}
          onPointerDown={(e) => {
            pose.stick = b.stick;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* 캡처 실패해도 이동은 유지 */
            }
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
        >
          {b.label}
        </button>
      ))}
    </div>
  );
}
