import { UNIT_TYPES, type UnitType } from '../data/dongs';
import type { Dong } from '../domain/model';
import { ALL_UNITS, DONGS } from '../domain/model';
import { FieldValue, sourceText } from './FieldValue';

function UnitGrid({ dong }: { dong: Dong }) {
  const top = dong.topFloor.value ?? 0;
  const floors = Array.from({ length: top }, (_, i) => top - i);
  const unitAt = new Map(dong.units.map((u) => [`${u.floor}-${u.line}`, u]));
  const nonRes = new Map(dong.nonResidential.map((n) => [`${n.floor}-${n.line}`, n]));
  return (
    <table className="unit-grid">
      <tbody>
        {floors.map((f) => (
          <tr key={f}>
            <th>{f}F</th>
            {dong.lines.map((_, i) => {
              const key = `${f}-${i + 1}`;
              const u = unitAt.get(key);
              if (u)
                return (
                  <td key={key} style={{ background: UNIT_TYPES[u.type].color }} title={`${u.ho}호 · ${UNIT_TYPES[u.type].label}`}>
                    {u.ho}
                  </td>
                );
              const n = nonRes.get(key);
              return (
                <td key={key} className="nonres" title={n?.label ?? '세대 없음'}>
                  {n?.label ? n.label.slice(0, 2) : '×'}
                </td>
              );
            })}
          </tr>
        ))}
        <tr className="types">
          <th />
          {dong.lines.map((l, i) => (
            <td key={i} style={{ background: UNIT_TYPES[l.type].color }}>
              {l.type}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function InfoPanel({ dong, onClose }: { dong: Dong | null; onClose: () => void }) {
  if (!dong) {
    return (
      <aside className="panel info">
        <h2>위례자연앤센트럴자이</h2>
        <p className="muted">성남시 수정구 위례광장로 97 · 위례지구 A2-2블록</p>
        <dl>
          <dt>동 수</dt>
          <dd>{DONGS.length}개 동</dd>
          <dt>세대수</dt>
          <dd>{ALL_UNITS.length.toLocaleString()}세대</dd>
          <dt>층수</dt>
          <dd>14~15층</dd>
        </dl>
        <p className="muted small">건물을 클릭하면 동별 정보를 볼 수 있습니다.</p>
      </aside>
    );
  }
  return (
    <aside className="panel info">
      <button className="close" onClick={onClose} aria-label="닫기">
        ×
      </button>
      <h2>{dong.name}</h2>
      <dl>
        <dt>최고층</dt>
        <dd>
          <FieldValue field={dong.topFloor} unit="층" />
        </dd>
        <dt>높이</dt>
        <dd>
          <FieldValue field={dong.height} unit=" m" />
          <div className="small muted">{sourceText(dong.height.source)}</div>
        </dd>
        <dt>OSM 참고값</dt>
        <dd className="small">
          층수 {dong.osmReference.levels ?? '—'} · 높이 {dong.osmReference.height ?? '—'} m{' '}
          <span className="badge reference">참고(미검증)</span>
        </dd>
        <dt>라인·세대</dt>
        <dd>
          {dong.lineCount}개 라인 · {dong.units.length}세대
        </dd>
        <dt>주택형</dt>
        <dd>
          {(Object.keys(UNIT_TYPES) as UnitType[])
            .filter((t) => dong.unitCounts[t])
            .map((t) => (
              <span key={t} className="chip" style={{ background: UNIT_TYPES[t].color }}>
                {UNIT_TYPES[t].label} {dong.unitCounts[t]}
              </span>
            ))}
        </dd>
        <dt>외곽선 면적</dt>
        <dd>
          {Math.round(dong.footprintArea).toLocaleString()} ㎡ <span className="badge reference">OSM 기준</span>
        </dd>
      </dl>
      {dong.notes.map((n) => (
        <p key={n} className="note">
          ⚠ {n}
        </p>
      ))}
      <h3>동호수 구성</h3>
      <UnitGrid dong={dong} />
      <p className="small muted">
        출처: 동호수 배치도(분양 자료). 라인 번호는 호수 끝자리이며, 건물 내 실제 라인 위치는 아직 3D에 반영하지 않았습니다.{' '}
        <a href={`https://www.openstreetmap.org/${dong.osmId}`} target="_blank" rel="noreferrer">
          OSM {dong.osmId}
        </a>
      </p>
    </aside>
  );
}
