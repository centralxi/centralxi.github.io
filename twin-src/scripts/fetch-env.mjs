// OpenStreetMap Overpass 추출 (주변 환경) → data/raw/osm_env_<날짜>.json
// 하천(창곡천 등)·수면·녹지·공원·도로. 건물 추출(fetch-osm.mjs)과 따로 두어 건물 대조 결과가 바뀌지 않게 한다.
// 범위는 fetch-osm.mjs와 같음. 사용: npm run fetch:env   (ODbL 1.0 — © OpenStreetMap contributors)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { BBOX } from './fetch-osm-bbox.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = BBOX.join(',');
const query = `[out:json][timeout:120];(
way["waterway"~"^(river|stream|canal|ditch|drain)$"](${b});
way["natural"="water"](${b});relation["natural"="water"](${b});
way["leisure"~"^(park|garden|playground|pitch|nature_reserve)$"](${b});
way["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|orchard)$"](${b});
way["natural"~"^(wood|scrub|grassland)$"](${b});
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](${b});
);out body geom;`;
const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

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
const file = join(root, `data/raw/osm_env_${day}.json`);
writeFileSync(file, JSON.stringify(json) + '\n');
console.log(`요소 ${json.elements.length}개, 기준시각 ${json.osm3s?.timestamp_osm_base} → ${file}`);
