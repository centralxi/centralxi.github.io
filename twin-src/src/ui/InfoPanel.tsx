import { UNIT_TYPES, type UnitType } from '../data/dongs';
import { findUnit, placeUnit, type Dong, type UnitRef } from '../domain/model';
import { dir8 } from '../domain/unitGeometry';
import { ALL_UNITS, COMPLEX_REGISTER as R, DONGS, REGISTER_FACILITIES_GROUND } from '../domain/model';
import { VERDICT_LABEL, type FloorVerdict } from '../domain/floorCheck';

const VERDICT_MARK: Record<FloorVerdict, string> = { match: '✓', partial: '✓', ground: '–', mismatch: '✗', unknown: '?' };
import { FieldValue, sourceText } from './FieldValue';

function UnitGrid({ dong, selectedHo, onPick }: { dong: Dong; selectedHo: number | null; onPick: (ho: number) => void }) {
  const top = dong.topFloor.value ?? 0;
  const floors = Array.from({ length: top }, (_, i) => top - i);
  const unitAt = new Map(dong.units.map((u) => [`${u.floor}-${u.line}`, u]));
  const nonRes = new Map(dong.nonResidential.map((n) => [`${n.floor}-${n.line}`, n]));
  const check = new Map(dong.floorChecks.map((c) => [c.floor, c]));
  return (
    <table className="unit-grid">
      <thead>
        <tr>
          <th />
          <th colSpan={dong.lines.length} className="grid-head">
            호수 (배치도)
          </th>
          <th className="grid-head reg" title="건축물대장 층별개요 지상층 면적(㎡)과 세대 구성 대조">
            대장㎡
          </th>
        </tr>
      </thead>
      <tbody>
        {floors.map((f) => (
          <tr key={f}>
            <th>{f}F</th>
            {dong.lines.map((_, i) => {
              const key = `${f}-${i + 1}`;
              const u = unitAt.get(key);
              if (u)
                return (
                  <td
                    key={key}
                    className={`unit${u.ho === selectedHo ? ' sel' : ''}`}
                    style={{ background: u.ho === selectedHo ? undefined : UNIT_TYPES[u.type].color }}
                    title={`${u.ho}호 · ${UNIT_TYPES[u.type].label}`}
                    onClick={() => onPick(u.ho)}
                  >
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
            {(() => {
              const c = check.get(f);
              if (!c) return <td className="reg" />;
              const tip =
                `${VERDICT_LABEL[c.verdict]} · 대장 ${c.registerArea ?? '—'}㎡ / 세대 공급면적 합 ${c.unitSupplyArea}㎡` +
                (c.extra !== null && f !== dong.topFloor.value ? ` / 기준층 대비 ${c.extra >= 0 ? '+' : ''}${c.extra}㎡` : '');
              return (
                <td className={`reg ${c.verdict}`} title={tip}>
                  {c.registerArea !== null ? Math.round(c.registerArea) : '—'} {VERDICT_MARK[c.verdict]}
                </td>
              );
            })()}
          </tr>
        ))}
        <tr className="types">
          <th />
          {dong.lines.map((l, i) => (
            <td key={i} style={{ background: UNIT_TYPES[l.type].color }}>
              {l.type}
            </td>
          ))}
          <td className="reg" />
        </tr>
      </tbody>
    </table>
  );
}

function FloorCheckSummary({ dong }: { dong: Dong }) {
  const cs = dong.floorChecks;
  if (!cs.length || cs.every((c) => c.verdict === 'unknown')) return null;
  const bad = cs.filter((c) => c.verdict === 'mismatch');
  const partial = cs.filter((c) => c.verdict === 'partial');
  return (
    <p className={`small ${bad.length ? 'note' : 'check-ok'}`}>
      {bad.length ? (
        <>⚠ 건축물대장 층별 면적과 맞지 않는 층: {bad.map((c) => `${c.floor}층`).join(', ')}</>
      ) : (
        <>
          ✓ 2~{dong.topFloor.value}층 세대 구성이 건축물대장 층별 면적과 일치
          {partial.length > 0 && <> (빈 칸이 있는 {partial.map((c) => `${c.floor}층`).join('·')} 포함)</>}. 1층은 동 세대수로 확인.
        </>
      )}
    </p>
  );
}

const ymd = (s: string) => (s.trim().length === 8 ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6)}` : '—');
const VB = () => <span className="badge verified">확인</span>;

function UnitCard({ dong, unit }: { dong: Dong; unit: UnitRef }) {
  const u = findUnit(unit);
  if (!u) return null;
  const t = UNIT_TYPES[u.type];
  const p = placeUnit(dong, u.floor, u.line);
  const cell = p?.cell;
  return (
    <section className="unit-card">
      <h3>
        {dong.registerName.value ?? dong.name} {u.ho}호
      </h3>
      <dl>
        <dt>주택형</dt>
        <dd>
          <span className="chip" style={{ background: t.color }}>
            {t.label}
          </span>{' '}
          <VB />
        </dd>
        <dt>면적</dt>
        <dd>
          전용 {t.exclusiveArea}㎡ · 공급 {t.supplyArea}㎡ <VB />
          <div className="small muted">입주자모집공고 공급내역표</div>
        </dd>
        <dt>층·라인</dt>
        <dd>
          {u.floor}층 / {dong.topFloor.value}층 · {u.line}라인 <VB />
        </dd>
        <dt>바닥 높이</dt>
        <dd>
          {p ? `${p.yBottom.toFixed(1)}~${p.yTop.toFixed(1)} m` : '—'} <span className="badge estimated">추정</span>
          <div className="small muted">{dong.floorHeight.source}</div>
        </dd>
        <dt>향</dt>
        <dd>
          {cell?.aspect.value != null ? `${dir8(cell.aspect.value)} (${cell.aspect.value}°)` : '—'}{' '}
          <span className={`badge ${cell?.aspect.status ?? 'unknown'}`}>{cell?.aspect.status === 'estimated' ? '추정' : '미확인'}</span>
          {cell && <div className="small muted">{cell.aspect.source}</div>}
        </dd>
      </dl>
      <p className="small muted">
        3D의 세대 위치는 단지 배치도의 라인 번호 위치로 동 외곽선을 나눈 추정 영역입니다(코어·계단실 포함, 실제 세대 경계 아님).
      </p>
    </section>
  );
}

export function InfoPanel({
  dong,
  unit,
  onSelectUnit,
  onClose,
}: {
  dong: Dong | null;
  unit: UnitRef | null;
  onSelectUnit: (u: UnitRef) => void;
  onClose: () => void;
}) {
  if (!dong) {
    return (
      <aside className="panel info">
        <h2>위례자연앤센트럴자이</h2>
        <p className="muted">
          {R.newPlatPlc} · {R.platPlc.replace('경기도 성남시 수정구 ', '')} · 위례지구 A2-2블록
        </p>
        <dl>
          <dt>아파트</dt>
          <dd>
            {DONGS.length}개 동 · {ALL_UNITS.length.toLocaleString()}세대 · 지상 14~15층 <VB />
          </dd>
          <dt>대지면적</dt>
          <dd>{R.platArea.toLocaleString()} ㎡</dd>
          <dt>건폐율·용적률</dt>
          <dd>
            {R.bcRat}% · {R.vlRat}%
          </dd>
          <dt>연면적</dt>
          <dd>{R.totArea.toLocaleString()} ㎡</dd>
          <dt>주차</dt>
          <dd>{R.totPkngCnt.toLocaleString()}대</dd>
          <dt>사용승인</dt>
          <dd>{ymd(R.useAprDay)}</dd>
        </dl>
        <p className="small muted">출처: 건축물대장 총괄표제부. 단지명은 대장상 "{R.bldNm}".</p>
        <h3>지상 부대·복리시설 (대장 층별개요)</h3>
        <ul className="small facility-list">
          {REGISTER_FACILITIES_GROUND.map((f) => (
            <li key={f.building + f.purpose}>
              {f.purpose} <span className="muted">{Math.round(f.area)}㎡</span>
            </li>
          ))}
        </ul>
        <p className="small muted">
          별도 건축물로 등록되어 있으며, 어느 동 저층에 있는지는 대장에 없습니다(배치도의 보육시설·게스트하우스 표기와 명칭만 대응).
        </p>
        <p className="muted small">건물을 클릭하면 동별 정보를 볼 수 있습니다.</p>
      </aside>
    );
  }
  return (
    <aside className="panel info">
      <button className="close" onClick={onClose} aria-label="닫기">
        ×
      </button>
      <h2>
        {dong.registerName.value ?? dong.name} <span className="muted small">분양 당시 {dong.name}</span>
      </h2>
      {unit && unit.dong === dong.id && <UnitCard dong={dong} unit={unit} />}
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
        <dt>지하</dt>
        <dd>
          <FieldValue field={dong.basementFloors} unit="층" />
        </dd>
        <dt>건축면적</dt>
        <dd>
          <FieldValue field={dong.registerArchArea} unit=" ㎡" format={(v) => v.toLocaleString()} />
        </dd>
        <dt>OSM 참고값</dt>
        <dd className="small">
          층수 {dong.osmReference.levels ?? '—'} · 높이 {dong.osmReference.height ?? '—'} m{' '}
          <span className="badge reference">참고(미검증)</span>
        </dd>
        <dt>라인·세대</dt>
        <dd>
          {dong.lineCount}개 라인 · {dong.units.length}세대
          {dong.registerUnitCount.value === dong.units.length && (
            <span className="small muted"> (대장 세대수와 일치)</span>
          )}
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
      <FloorCheckSummary dong={dong} />
      <UnitGrid
        dong={dong}
        selectedHo={unit?.dong === dong.id ? unit.ho : null}
        onPick={(ho) => onSelectUnit({ dong: dong.id, ho })}
      />
      <p className="small muted">
        출처: 층수·높이 건축물대장 표제부, 층별 면적 건축물대장 층별개요, 라인·주택형 동호수 배치도(분양 자료). 라인 번호는 호수 끝자리이며, 건물 내 실제 라인 위치는 아직 3D에 반영하지 않았습니다.{' '}
        <a href={`https://www.openstreetmap.org/${dong.osmId}`} target="_blank" rel="noreferrer">
          OSM {dong.osmId}
        </a>
      </p>
    </aside>
  );
}
