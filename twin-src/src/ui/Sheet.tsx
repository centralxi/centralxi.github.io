// 좁은 화면(≤ 820 px)에서 아래쪽 시트로 바뀌는 패널. 접기 버튼은 좁은 화면에서만 보임.
import { useEffect, useState, type ReactNode } from 'react';

export const NARROW_QUERY = '(max-width: 820px)';
export const isNarrow = () => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches;

export function Sheet({
  className,
  label,
  children,
  collapsedByDefault = false,
  resetKey,
}: {
  className: string;
  label: string;
  children: ReactNode;
  /** 좁은 화면에서 처음에 접어 둘지 */
  collapsedByDefault?: boolean;
  /** 바뀌면 다시 펼침 (예: 다른 세대를 고름) */
  resetKey?: unknown;
}) {
  const [collapsed, setCollapsed] = useState(() => collapsedByDefault && isNarrow());
  useEffect(() => {
    setCollapsed(collapsedByDefault && isNarrow());
  }, [resetKey, collapsedByDefault]);
  return (
    <aside className={`panel sheet ${className}${collapsed ? ' collapsed' : ''}`} aria-label={label}>
      <button className="sheet-toggle" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
        {collapsed ? `▴ ${label}` : '▾ 숨기기'}
      </button>
      {children}
    </aside>
  );
}
