// OSM 주변 환경 추출본(data/raw/osm_env_*.json) → 뷰어용 src/data/env.json
// 하천·수면·녹지·공원·도로. 좌표는 osm.json과 같은 원점의 로컬 미터(동 x, 남 z)를 10 cm 정수 차분으로 적는다.
// 폭: OSM width·lanes가 있으면 그것으로, 없으면 종류별 일반값(추정). 지하(tunnel·culvert·layer<0) 구간은 뺀다.
// 사용: npm run data (build-data.mjs 다음)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW_NAME = 'data/raw/osm_env_2026-12-21.json';
const raw = JSON.parse(readFileSync(join(root, RAW_NAME), 'utf8'));
const { origin } = JSON.parse(readFileSync(join(root, 'src/data/osm.json'), 'utf8'));
const R = 6378137;
const DEG = Math.PI / 180;
const kx = R * DEG * Math.cos(origin.lat * DEG);
const ky = R * DEG;

function encode(geom, closed) {
  const pts = closed ? geom.slice(0, -1) : geom;
  const flat = [];
  let px = 0;
  let pz = 0;
  for (const { lon, lat } of pts) {
    const x = Math.round((lon - origin.lon) * kx * 10);
    const z = Math.round(-(lat - origin.lat) * ky * 10);
    flat.push(x - px, z - pz);
    px = x;
    pz = z;
  }
  return flat;
}

// 종류별 폭(m) 일반값 — 추정
const WATER_W = { river: 15, stream: 6, canal: 6, ditch: 2, drain: 2 };
const ROAD_W = {
  motorway: 22, trunk: 20, primary: 22, secondary: 16, tertiary: 11, unclassified: 7, residential: 7, living_street: 6,
  pedestrian: 5, motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 7, tertiary_link: 6,
};
const underground = (t) => t.tunnel === 'yes' || t.tunnel === 'culvert' || Number(t.layer ?? 0) < 0 || t.location === 'underground';
const num = (s) => {
  const v = parseFloat(String(s ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(v) && v > 0 ? v : null;
};

const areas = [];
const lines = [];
const stats = {};
const bump = (k) => (stats[k] = (stats[k] ?? 0) + 1);
for (const e of raw.elements) {
  if (e.type !== 'way' || !e.geometry?.length) continue; // relation(지하 하천 1건)은 쓰지 않음
  const t = e.tags ?? {};
  if (underground(t)) {
    bump('지하 제외');
    continue;
  }
  const closed = e.geometry.length >= 4 && e.geometry[0].lat === e.geometry.at(-1).lat && e.geometry[0].lon === e.geometry.at(-1).lon;
  if (t.waterway) {
    const w = num(t.width) ?? WATER_W[t.waterway] ?? 3;
    lines.push({ k: 'water', w, ws: num(t.width) ? 'o' : 'e', p: encode(e.geometry, false), ...(t.name ? { n: t.name } : {}) });
    bump(`하천선 ${t.waterway}`);
  } else if (t.natural === 'water' && closed) {
    areas.push({ k: 'water', p: encode(e.geometry, true), ...(t.name ? { n: t.name } : {}) });
    bump('수면');
  } else if (t.highway) {
    if (closed && t.area === 'yes') continue;
    const lanes = num(t.lanes);
    const w = num(t.width) ?? (lanes ? lanes * 3.3 + 2 : ROAD_W[t.highway] ?? 6);
    lines.push({ k: 'road', w: Math.round(w * 10) / 10, ws: num(t.width) || lanes ? 'o' : 'e', b: t.bridge === 'yes' ? 1 : 0, p: encode(e.geometry, false) });
    bump(`도로 ${t.highway}`);
  } else if (closed) {
    const k = t.leisure === 'pitch' ? 'pitch' : t.leisure === 'playground' ? 'playground' : t.natural === 'wood' || t.landuse === 'forest' ? 'wood' : 'green';
    areas.push({ k, p: encode(e.geometry, true) });
    bump(`면 ${k}`);
  }
}
const out = {
  generatedFrom: RAW_NAME,
  osmTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
  license: 'ODbL 1.0 — © OpenStreetMap contributors',
  widthNote: 'ws: o = OSM width·lanes 기준, e = 종류별 일반값(추정)',
  areas,
  lines,
};
writeFileSync(join(root, 'src/data/env.json'), JSON.stringify(out) + '\n');
console.log(Object.entries(stats).map(([k, v]) => `${k} ${v}`).join(', '));
