// OpenStreetMap Overpass 추출 → data/raw/osm_overpass_<날짜>.json
// 범위: 단지 중심에서 남북 약 ±1.0 km, 동서 약 ±1.0 km (Phase 7에서 ±450 m → 확대)
// 사용: npm run fetch:osm   (ODbL 1.0 — © OpenStreetMap contributors)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BBOX = [37.4639, 127.1279, 37.4820, 127.1505]; // 남, 서, 북, 동
const b = BBOX.join(',');
const query = `[out:json][timeout:120];(way["building"](${b});way["landuse"](${b}););out body geom;`;
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

let json;
for (const url of MIRRORS) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'User-Agent': 'centralxi-twin/0.1', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ data: query }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    json = await res.json();
    json.fetchedFrom = url;
    break;
  } catch (e) {
    console.warn(`${url}: ${e.message}`);
  }
}
if (!json) throw new Error('Overpass 미러 모두 실패');
json.query = query;
const day = new Date().toISOString().slice(0, 10);
const file = join(root, `data/raw/osm_overpass_${day}.json`);
writeFileSync(file, JSON.stringify(json) + '\n');
console.log(`요소 ${json.elements.length}개, 기준시각 ${json.osm3s?.timestamp_osm_base} → ${file}`);
