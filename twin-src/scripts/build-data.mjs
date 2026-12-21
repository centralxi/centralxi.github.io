// 원본 Overpass 추출본(data/raw) → 뷰어용 가공 데이터(src/data/osm.json)
// 사용: npm run data
// 원본 재추출(선택): scripts/README.md 참고
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW_NAME = 'data/raw/osm_overpass_2026-12-21.json';
const RAW = join(root, RAW_NAME);
const BLD_AREA = join(root, 'data/raw/bld_area_2026-12-21.json');
const OUT = join(root, 'src/data/osm.json');

const COMPLEX_WAY_ID = 930531290; // landuse=residential, name=위례자연앤센트럴자이, addr 위례광장로 97
const DONG_NAME = /^32(\d\d)$/;   // OSM 건물 이름 3201~3219 → 101~119동
const FLOOR_HEIGHT_CONTEXT = 3.0; // 주변 건물: 층수만 있을 때 층당 3 m 추정

const raw = JSON.parse(readFileSync(RAW, 'utf8'));
const ways = raw.elements.filter((e) => e.type === 'way' && e.geometry?.length >= 4);

const ring = (w) => w.geometry.map((p) => [round(p.lon), round(p.lat)]);
const round = (x) => Math.round(x * 1e7) / 1e7;

const complex = ways.find((w) => w.id === COMPLEX_WAY_ID);
if (!complex) throw new Error('단지 경계 way를 원본에서 찾을 수 없습니다');

// 원점: 단지 경계 꼭짓점 평균(닫힘점 제외)
const pts = complex.geometry.slice(0, -1);
const origin = {
  lat: round(pts.reduce((s, p) => s + p.lat, 0) / pts.length),
  lon: round(pts.reduce((s, p) => s + p.lon, 0) / pts.length),
};

// ── 주변 건물 높이: 건축물대장 표제부(주변 법정동) 대조 ─────────────────
// OSM 건물의 도로명주소(건물 자체 addr:* 또는 그 건물을 품은 landuse 영역의 addr:*) + 동 이름(예: 3104 ↔ "3104동")으로
// 대장 표제부 한 건에 맞춘다. 맞으면 높이 = 대장 heit (확인). 못 맞추면 OSM 값(참고·추정)을 그대로 쓴다.
const bldArea = JSON.parse(readFileSync(BLD_AREA, 'utf8')).title;
const norm = (s) => String(s ?? '').replace(/동$/, '').replace(/\s+/g, '');
const cityOf = (addr) => (/송파구/.test(addr) ? '송파' : /성남시/.test(addr) ? '성남' : /하남시/.test(addr) ? '하남' : null);
const osmCity = (t) =>
  t['addr:district'] === '송파구' || /서울/.test(t['addr:city'] ?? '') ? '송파' : /성남/.test(t['addr:city'] ?? '') ? '성남' : /하남/.test(t['addr:city'] ?? '') ? '하남' : null;
const byRoad = new Map(); // "위례순환로 17" → 대장 행들
for (const r of bldArea) {
  const m = /([가-힣0-9]+(?:로|길)(?:\d+번?길)?) (\d+(?:-\d+)?)/.exec(r.newPlatPlc);
  if (!m) continue;
  const k = `${m[1]} ${m[2]}`;
  if (!byRoad.has(k)) byRoad.set(k, []);
  byRoad.get(k).push(r);
}
const byDong = new Map();
for (const r of bldArea) if (/^\d{4}$/.test(norm(r.dongNm))) byDong.set(norm(r.dongNm), [...(byDong.get(norm(r.dongNm)) ?? []), r]);

function insideRing(x, y, rg) {
  let c = false;
  for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
    const [xi, yi] = rg[i];
    const [xj, yj] = rg[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const addrAreas = ways
  .filter((w) => w.tags?.landuse && w.tags['addr:street'] && w.tags['addr:housenumber'])
  .map((w) => ({ ring: ring(w), road: `${w.tags['addr:street']} ${w.tags['addr:housenumber']}`, city: osmCity(w.tags) }));
const centerOf = (rg) => [rg.reduce((s, p) => s + p[0], 0) / rg.length, rg.reduce((s, p) => s + p[1], 0) / rg.length];
function addressOf(w) {
  const t = w.tags;
  if (t['addr:street'] && t['addr:housenumber']) return { road: `${t['addr:street']} ${t['addr:housenumber']}`, city: osmCity(t) };
  const [x, y] = centerOf(ring(w));
  const a = addrAreas.find((a) => insideRing(x, y, a.ring));
  return a ? { road: a.road, city: a.city } : null;
}

const dongs = {};
const candidates = [];
for (const w of ways) {
  const t = w.tags ?? {};
  if (!t.building || t.building === 'roof') continue;
  const m = DONG_NAME.exec(t.name ?? '');
  if (m && t.building === 'apartments' && w.tags.landuse === undefined) {
    const inComplex = insideRing(...centerOf(ring(w)), ring(complex));
    if (inComplex) {
      const dong = 100 + Number(m[1]);
      dongs[dong] = {
        osmId: `way/${w.id}`,
        ring: ring(w),
        osmTags: {
          name: t.name,
          levels: t['building:levels'] ? Number(t['building:levels']) : null,
          height: t.height ? Number(t.height) : null,
        },
      };
      continue;
    }
  }
  candidates.push(w);
}
// 주소별 OSM 건물 수 (주소에 대장 건물이 하나뿐일 때, OSM 건물도 하나여야 그 둘을 맞춘다)
const osmPerRoad = new Map();
for (const w of candidates) {
  const a = addressOf(w);
  if (a) osmPerRoad.set(`${a.city}|${a.road}`, (osmPerRoad.get(`${a.city}|${a.road}`) ?? 0) + 1);
}
function matchRegister(w) {
  const t = w.tags;
  const name = norm(t.name);
  const a = addressOf(w);
  if (a) {
    const rows = (byRoad.get(a.road) ?? []).filter((r) => !a.city || cityOf(r.newPlatPlc) === a.city);
    if (name) {
      const d = rows.filter((r) => norm(r.dongNm) === name);
      if (d.length === 1) return { row: d[0], how: '주소+동' };
      const n = rows.filter((r) => r.bldNm && norm(r.bldNm).includes(name));
      if (n.length === 1) return { row: n[0], how: '주소+건물명' };
    }
    if (rows.length === 1 && osmPerRoad.get(`${a.city}|${a.road}`) === 1) return { row: rows[0], how: '주소(단일 건물)' };
  }
  // 블록 번호식 동 이름(예: 2418)은 세 법정동 안에서 하나뿐이면 맞춘다
  if (/^\d{4}$/.test(name) && byDong.get(name)?.length === 1) return { row: byDong.get(name)[0], how: '동(유일)' };
  return null;
}

// 범위 축소: 단지에 그림자·시야 영향을 줄 수 없는 낮고 먼 건물은 뺀다.
// 단지 외접원(반지름 COMPLEX_R) 밖 거리 d에서 높이 h가 d·tan(2°)보다 낮으면 제외 (단지 450 m 안은 모두 유지).
const COMPLEX_R = 260;
const KEEP_NEAR = 450;
const MIN_ANGLE = Math.tan((2 * Math.PI) / 180);
const kx = 6378137 * (Math.PI / 180) * Math.cos((origin.lat * Math.PI) / 180);
const ky = 6378137 * (Math.PI / 180);

const context = [];
const stats = { matched: 0, osmHeight: 0, levels: 0, unknown: 0, dropped: 0, how: {} };
const mismatch = [];
for (const w of candidates) {
  const t = w.tags;
  let reg = matchRegister(w);
  // 층수 대조: OSM 층수와 대장 지상층수가 크게 다르면(저층 상가동 ↔ 같은 주소의 탑동 등) 맞춤을 버린다
  const lv = Number(t['building:levels']);
  if (reg && lv > 0 && reg.row.grndFlrCnt > 0 && Math.abs(lv - reg.row.grndFlrCnt) > Math.max(2, 0.3 * reg.row.grndFlrCnt)) {
    mismatch.push(`way/${w.id} 층수 OSM ${lv} ↔ 대장 ${reg.row.grndFlrCnt} (${reg.row.bldNm} ${reg.row.dongNm}) → 맞춤 버림`);
    reg = null;
  }
  let height;
  if (reg && reg.row.heit > 0) {
    height = { value: reg.row.heit, status: 'verified', source: 'bld' };
    stats.matched++;
    stats.how[reg.how] = (stats.how[reg.how] ?? 0) + 1;
    if (t.height && Math.abs(Number(t.height) - reg.row.heit) > 5) mismatch.push(`way/${w.id} OSM ${t.height} m ↔ 대장 ${reg.row.heit} m`);
  } else if (t.height) {
    height = { value: Number(t.height), status: 'reference', source: 'osm' };
    stats.osmHeight++;
  } else if (reg && reg.row.grndFlrCnt > 0) {
    height = { value: reg.row.grndFlrCnt * FLOOR_HEIGHT_CONTEXT, status: 'estimated', source: 'bldlv' };
    stats.levels++;
  } else if (t['building:levels']) {
    height = { value: Number(t['building:levels']) * FLOOR_HEIGHT_CONTEXT, status: 'estimated', source: 'osmlv' };
    stats.levels++;
  } else {
    height = { value: null, status: 'unknown', source: 'none' };
    stats.unknown++;
  }
  const rg = ring(w);
  const [cx, cy] = centerOf(rg);
  const dist = Math.hypot((cx - origin.lon) * kx, (cy - origin.lat) * ky);
  const d = Math.max(0, dist - COMPLEX_R);
  if (dist > KEEP_NEAR && (height.value ?? 3) < d * MIN_ANGLE) {
    stats.dropped++;
    continue;
  }
  // 용량 절약(Phase 8): 외곽선은 단지 원점 기준 로컬 좌표(동·남)를 10 cm 정수로, 첫 점 다음부터는 앞 점과의 차이로 적는다
  // (닫는 점 제외). 원점·투영식은 뷰어(src/geo/projection.ts)와 같다. 높이 근거는 짧은 코드(뷰어의 CONTEXT_SOURCE가 풀이).
  const flat = [];
  let px = 0;
  let pz = 0;
  for (const [lon, lat] of rg.slice(0, rg.length - 1)) {
    const x = Math.round((lon - origin.lon) * kx * 10);
    const z = Math.round(-(lat - origin.lat) * ky * 10);
    flat.push(x - px, z - pz);
    px = x;
    pz = z;
  }
  const c = { i: w.id, k: t.building, h: height.value, s: height.status[0], c: height.source, p: flat };
  if (t.name) c.n = t.name;
  context.push(c);
}
console.log(
  `주변 건물: 대장 높이 ${stats.matched} (${Object.entries(stats.how)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ')}), OSM 높이 ${stats.osmHeight}, 층수 추정 ${stats.levels}, 미확인 ${stats.unknown}, 낮고 멀어 제외 ${stats.dropped}`,
);
if (mismatch.length) console.log(`OSM·대장 불일치 ${mismatch.length}건:\n  ` + mismatch.join('\n  '));

const count = Object.keys(dongs).length;
if (count !== 19) throw new Error(`19개 동이 필요하지만 ${count}개를 찾았습니다`);

const out = {
  generatedFrom: [RAW_NAME, 'data/raw/bld_area_2026-12-21.json'],
  osmTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
  license: 'ODbL 1.0 — © OpenStreetMap contributors',
  origin,
  complex: { osmId: `way/${COMPLEX_WAY_ID}`, name: complex.tags.name, ring: ring(complex) },
  dongs,
  context,
};
writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`동 ${count}개, 주변 건물 ${context.length}개 → ${OUT}`);

// ── 건축물대장(표제부·총괄표제부) → src/data/bld.json ─────────────────────
const BLD_RAW = join(root, 'data/raw/bld_changgok504_2026-12-20.json');
const BLD_OUT = join(root, 'src/data/bld.json');
const bld = JSON.parse(readFileSync(BLD_RAW, 'utf8'));
const recap = bld.recapTitle[0];
const pickRecap = (r) => ({
  bldNm: r.bldNm,
  platPlc: r.platPlc,
  newPlatPlc: r.newPlatPlc.trim(),
  platArea: r.platArea,
  archArea: r.archArea,
  bcRat: r.bcRat,
  totArea: r.totArea,
  vlRat: r.vlRat,
  hhldCnt: r.hhldCnt,
  mainBldCnt: r.mainBldCnt,
  atchBldCnt: r.atchBldCnt,
  totPkngCnt: r.totPkngCnt,
  pmsDay: r.pmsDay,
  stcnsDay: r.stcnsDay,
  useAprDay: r.useAprDay,
  crtnDay: r.crtnDay,
});
const dongTitles = {};
for (const t of bld.title) {
  const m = /^32(\d\d)동$/.exec(t.dongNm.trim());
  if (!m || t.mainAtchGbCdNm !== '주건축물') continue;
  dongTitles[100 + Number(m[1])] = {
    dongNm: t.dongNm.trim(),
    mgmBldrgstPk: String(t.mgmBldrgstPk),
    mainPurpsCdNm: t.mainPurpsCdNm,
    strctCdNm: t.strctCdNm,
    roofCdNm: t.roofCdNm,
    grndFlrCnt: t.grndFlrCnt,
    ugrndFlrCnt: t.ugrndFlrCnt,
    heit: t.heit,
    hhldCnt: t.hhldCnt,
    archArea: t.archArea,
    totArea: t.totArea,
    useAprDay: t.useAprDay,
    crtnDay: t.crtnDay,
  };
}
if (Object.keys(dongTitles).length !== 19) throw new Error('건축물대장 표제부에서 19개 동을 찾지 못했습니다');

// 층별개요: 아파트 동의 지상·지하 층별 면적, 그 밖의 건축물(부속시설) 층별 용도
const flr = JSON.parse(readFileSync(join(root, 'data/raw/bld_flr_changgok504_2026-12-20.json'), 'utf8'));
for (const [id, t] of Object.entries(dongTitles)) {
  const rows = flr.floors.filter((f) => f.dongNm.trim() === t.dongNm);
  const sum = (gb) => {
    const m = new Map();
    for (const r of rows.filter((r) => r.flrGbCdNm === gb)) m.set(r.flrNo, (m.get(r.flrNo) ?? 0) + r.area);
    return [...m].sort((a, b) => a[0] - b[0]).map(([no, area]) => ({ no, area: Math.round(area * 100) / 100 }));
  };
  dongTitles[id].floorsAbove = sum('지상');
  dongTitles[id].floorsBelow = sum('지하');
  dongTitles[id].floorPurposes = [...new Set(rows.map((r) => `${r.flrGbCdNm}:${r.etcPurps.trim()}`))];
}
const facilityFloors = flr.floors
  .filter((f) => !/^32\d\d동$/.test(f.dongNm.trim()))
  .map((f) => ({ building: f.dongNm.trim(), floor: f.flrNoNm.trim(), purpose: f.etcPurps.trim(), area: f.area }));
const others = bld.title
  .filter((t) => !/^32\d\d동$/.test(t.dongNm.trim()))
  .map((t) => ({ dongNm: t.dongNm.trim(), mainAtch: t.mainAtchGbCdNm, grndFlrCnt: t.grndFlrCnt, ugrndFlrCnt: t.ugrndFlrCnt, heit: t.heit }));
writeFileSync(
  BLD_OUT,
  JSON.stringify(
    {
      generatedFrom: ['data/raw/bld_changgok504_2026-12-20.json', 'data/raw/bld_flr_changgok504_2026-12-20.json'],
      source: bld.source,
      fetchedAt: bld.fetchedAt,
      license: '공공데이터포털 이용허락범위 제한 없음',
      recap: pickRecap(recap),
      dongs: dongTitles,
      others,
      facilityFloors,
    },
    null,
    1,
  ) + '\n',
);
console.log(`건축물대장: 동 19개, 기타 ${others.length}건 → ${BLD_OUT}`);
