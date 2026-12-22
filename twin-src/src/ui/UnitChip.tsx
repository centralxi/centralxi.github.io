// 3D 화면 왼쪽 위에 떠 있는 세대 칩: 고른 세대(주택형·동·호)를 보여 주고, 누르면 호수 검색이 펼쳐짐
import { useEffect, useState } from 'react';
import { UNIT_TYPES } from '../data/dongs';
import { DONG_BY_ID, findUnit, type UnitRef } from '../domain/model';
import { Icon } from './Icon';
import { UnitSearch } from './UnitSearch';

export function UnitChip({
  dong,
  unit,
  onFound,
  openSignal = 0,
  hint = null,
  onClearHint,
}: {
  dong: number | null;
  unit: UnitRef | null;
  onFound: (u: UnitRef) => void;
  /** 값이 늘어나면 검색창을 펼침 (예: 세대 미선택 상태에서 '실내' 탭을 누름) */
  openSignal?: number;
  hint?: string | null;
  onClearHint?: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (openSignal > 0) setOpen(true);
  }, [openSignal]);
  useEffect(() => {
    if (!open) return;
    // 캡처 단계에서 막아 실내·산책의 Esc(나가기)까지 같이 눌리지 않게
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      onClearHint?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClearHint]);
  const u = unit ? findUnit(unit) : undefined;
  const d = dong !== null ? DONG_BY_ID.get(dong) : undefined;
  const dongName = d ? (d.registerName.value ?? d.name) : null;
  return (
    <div className={`float-chip unit-chip${open ? ' open' : ''}`}>
      <button
        className="chip-btn"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          onClearHint?.();
        }}
        title="호수 검색"
      >
        {u ? (
          <span className="type-pill" style={{ background: UNIT_TYPES[u.type].color }}>
            {UNIT_TYPES[u.type].label}
          </span>
        ) : (
          <Icon name="search" size={18} />
        )}
        <span className="chip-text">{unit && dongName ? `${dongName} ${unit.ho}호` : dongName ?? '호수 검색'}</span>
        <Icon name="down" size={16} />
      </button>
      {open && (
        <>
          {hint && <p className="chip-hint small">{hint}</p>}
          <UnitSearch
            autoFocus
            onFound={(r) => {
              setOpen(false);
              onClearHint?.();
              onFound(r);
            }}
          />
        </>
      )}
    </div>
  );
}
