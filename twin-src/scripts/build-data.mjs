// 원본 Overpass 추출본(data/raw) → 뷰어용 가공 데이터(src/data/osm.json)
// 사용: npm run data
// 원본 재추출(선택): scripts/README.md 참고
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(root, 'data/raw/osm_overpass_2026-12-20.json');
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

const dongs = {};
const context = [];
for (const w of ways) {
  const t = w.tags ?? {};
  if (!t.building || t.building === 'roof') continue;
  const m = DONG_NAME.exec(t.name ?? '');
  if (m && t.building === 'apartments') {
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
  let height;
  if (t.height) height = { value: Number(t.height), status: 'reference', source: 'osm:height' };
  else if (t['building:levels'])
    height = {
      value: Number(t['building:levels']) * FLOOR_HEIGHT_CONTEXT,
      status: 'estimated',
      source: `osm:building:levels × ${FLOOR_HEIGHT_CONTEXT} m`,
    };
  else height = { value: null, status: 'unknown', source: 'OSM에 높이·층수 없음' };
  context.push({ osmId: `way/${w.id}`, name: t.name ?? null, kind: t.building, ring: ring(w), height });
}

const count = Object.keys(dongs).length;
if (count !== 19) throw new Error(`19개 동이 필요하지만 ${count}개를 찾았습니다`);

const out = {
  generatedFrom: 'data/raw/osm_overpass_2026-12-20.json',
  osmTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
  license: 'ODbL 1.0 — © OpenStreetMap contributors',
  origin,
  complex: { osmId: `way/${COMPLEX_WAY_ID}`, name: complex.tags.name, ring: ring(complex) },
  dongs,
  context,
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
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
