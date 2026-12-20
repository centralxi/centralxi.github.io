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
