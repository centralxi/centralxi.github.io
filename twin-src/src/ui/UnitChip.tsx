// 3D 화면 왼쪽 위에 떠 있는 세대 칩: 고른 세대(주택형·동·호)를 보여 주고, 누르면 호수 검색이 펼쳐짐
import { useState } from 'react';
import { UNIT_TYPES } from '../data/dongs';
import { DONG_BY_ID, findUnit, type UnitRef } from '../domain/model';
import { Icon } from './Icon';
import { UnitSearch } from './UnitSearch';

export function UnitChip({ dong, unit, onFound }: { dong: number | null; unit: UnitRef | null; onFound: (u: UnitRef) => void }) {
  const [open, setOpen] = useState(false);
  const u = unit ? findUnit(unit) : undefined;
  const d = dong !== null ? DONG_BY_ID.get(dong) : undefined;
  const dongName = d ? (d.registerName.value ?? d.name) : null;
  return (
    <div className={`float-chip unit-chip${open ? ' open' : ''}`}>
      <button className="chip-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="호수 검색">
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
        <UnitSearch
          autoFocus
          onFound={(r) => {
            setOpen(false);
            onFound(r);
          }}
        />
      )}
    </div>
  );
}
