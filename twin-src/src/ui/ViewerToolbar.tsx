// 화면 도구 묶음 (3D 화면 위에 떠 있음): 전체 화면, 화면 저장(PNG, 이 기기에 내려받기), 처음 시점, 확대·축소
import { useEffect, useState } from 'react';
import type { ViewerTools } from '../scene/Viewer';
import { Icon } from './Icon';

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** orbit: 단지 보기(회전·확대 가능). 세대 내부·산책에서는 false → 처음 시점·확대 단추를 숨김 */
export function ViewerToolbar({ tools, orbit }: { tools: React.MutableRefObject<ViewerTools | null>; orbit: boolean }) {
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
    <div className="float-chip viewer-toolbar" role="toolbar" aria-label="화면 도구">
      {canFull && (
        <button onClick={toggleFull} title={full ? '전체 화면 끝내기' : '전체 화면'} aria-label={full ? '전체 화면 끝내기' : '전체 화면'} aria-pressed={full}>
          <Icon name={full ? 'unfull' : 'full'} />
        </button>
      )}
      <button className="accent" onClick={save} title="지금 화면을 그림 파일(PNG)로 저장" aria-label="화면 저장">
        <Icon name="camera" />
      </button>
      {orbit && (
        <>
          <button onClick={() => tools.current?.resetView()} title="처음 시점으로" aria-label="처음 시점으로">
            <Icon name="reset" />
          </button>
          <button onClick={() => tools.current?.zoom(0.75)} title="확대" aria-label="확대">
            <Icon name="plus" />
          </button>
          <button onClick={() => tools.current?.zoom(1 / 0.75)} title="축소" aria-label="축소">
            <Icon name="minus" />
          </button>
        </>
      )}
    </div>
  );
}
