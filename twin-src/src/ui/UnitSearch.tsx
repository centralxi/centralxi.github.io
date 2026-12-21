import { useState } from 'react';
import { DONG_BY_ID, findUnit, parseUnitQuery, type UnitRef } from '../domain/model';

/** 호수 검색: "3201-1501", "3201동 1501호", "101동 1501호" */
export function UnitSearch({ onFound, autoFocus }: { onFound: (u: UnitRef) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseUnitQuery(q);
    if (!r) {
      setMsg('형식: 3201-1501 또는 101동 1501호');
      return;
    }
    if (!findUnit(r)) {
      const d = DONG_BY_ID.get(r.dong)!;
      setMsg(`${d.registerName.value ?? d.name} ${r.ho}호는 없습니다`);
      return;
    }
    setMsg(null);
    onFound(r);
  };

  return (
    <form className="unit-search" onSubmit={submit} role="search">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="호수 검색 (예: 3201-1501)"
        aria-label="호수 검색"
        autoFocus={autoFocus}
        inputMode="text"
      />
      <button type="submit">찾기</button>
      {msg && <span className="search-msg small">{msg}</span>}
    </form>
  );
}
