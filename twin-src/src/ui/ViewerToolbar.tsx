// 화면 도구: 화면 저장(PNG, 이 기기에 내려받기), 전체 화면, 처음 시점
import { useEffect, useState } from 'react';
import type { ViewerTools } from '../scene/Viewer';

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function ViewerToolbar({ tools, canReset }: { tools: React.MutableRefObject<ViewerTools | null>; canReset: boolean }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const save = () => {
    const url = tools.current?.capture();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `centralxi-twin-${stamp()}.png`;
    a.click();
  };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const canFull = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  return (
    <div className="viewer-toolbar" role="toolbar" aria-label="화면 도구">
      <button onClick={save} title="지금 화면을 그림 파일(PNG)로 저장" aria-label="화면 저장">
        📷
      </button>
      {canFull && (
        <button onClick={toggleFull} title={full ? '전체 화면 끝내기' : '전체 화면'} aria-label={full ? '전체 화면 끝내기' : '전체 화면'} aria-pressed={full}>
          ⛶
        </button>
      )}
      {canReset && (
        <button onClick={() => tools.current?.resetView()} title="처음 시점으로" aria-label="처음 시점으로">
          ⟲
        </button>
      )}
    </div>
  );
}
