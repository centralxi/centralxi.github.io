// 국토교통부 건축HUB 건축물대장정보 서비스 → data/raw/bld_*.json
// 인증키는 twin-src/.env.local 의 DATA_GO_KR_KEY (git 제외). 저장 파일에는 키를 남기지 않는다.
// 사용: npm run fetch:bld · npm run fetch:flr · npm run fetch:area
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const KEY = env.DATA_GO_KR_KEY;
const ENDPOINT = env.BLD_ENDPOINT ?? 'https://apis.data.go.kr/1613000/BldRgstHubService';
if (!KEY) throw new Error('.env.local에 DATA_GO_KR_KEY가 없습니다');

// 경기도 성남시 수정구(41131) 창곡동(10800) 504번지 — 총괄표제부 bldNm "위례센트럴자이"
const SITE = { sigunguCd: '41131', bjdongCd: '10800', platGbCd: '0', bun: '0504', ji: '0000' };
const ROWS = 100;

// 포털 게이트웨이가 간헐적으로 503(SERVICETIMEOUT)을 내므로 지수 백오프로 재시도
async function getBody(url, label, tries = 5) {
  for (let i = 0; ; i++) {
    const res = await fetch(url);
    const text = await res.text();
    try {
      return JSON.parse(text).response.body;
    } catch {
      if (i + 1 >= tries) throw new Error(`${label}: HTTP ${res.status} ${text.slice(0, 200)}`);
      await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
    }
  }
}

async function fetchAll(op, query = SITE, rows = ROWS) {
  const items = [];
  for (let page = 1; ; page++) {
    const u = new URL(`${ENDPOINT}/${op}`);
    u.searchParams.set('serviceKey', KEY);
    u.searchParams.set('_type', 'json');
    u.searchParams.set('numOfRows', String(rows));
    u.searchParams.set('pageNo', String(page));
    for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
    const body = await getBody(u, `${op} p${page}`);
    const it = body.items?.item ?? [];
    items.push(...(Array.isArray(it) ? it : [it]));
    if (items.length >= Number(body.totalCount) || it.length === 0) break;
  }
  return items;
}

const fetchedAt = new Date().toISOString();
const day = fetchedAt.slice(0, 10);
const meta = {
  source: '국토교통부_건축HUB_건축물대장정보 서비스 (data.go.kr 15134735)',
  endpoint: ENDPOINT,
  query: SITE,
  fetchedAt,
};
// 인자: title(기본) = 총괄표제부+표제부, flr = 층별개요, area = 주변 법정동 표제부(주변 건물 높이)
const kind = process.argv[2] ?? 'title';
let out, file;
if (kind === 'area') {
  // 단지 주변(약 1 km)이 걸친 법정동 전체의 표제부. 높이·층수 확인용.
  // 원본 전체는 data/cache(git 제외)에 두고, 저장소에는 3층 이상 또는 높이 10 m 이상 주건축물의 필요한 항목만 남긴다.
  // 단독주택은 건물명에 소유자 이름이 들어간 경우가 많아 빼고, 다른 건물명에서도 괄호 속 사람 이름 꼴(한글 2~4자)은 지운다.
  const AREAS = [
    { name: '성남시 수정구 창곡동', sigunguCd: '41131', bjdongCd: '10800' },
    { name: '서울 송파구 장지동', sigunguCd: '11710', bjdongCd: '10900' },
    { name: '하남시 학암동', sigunguCd: '41450', bjdongCd: '11600' },
  ];
  const all = [];
  for (const a of AREAS) {
    const rows = await fetchAll('getBrTitleInfo', { sigunguCd: a.sigunguCd, bjdongCd: a.bjdongCd }, 500);
    console.log(`${a.name}: 표제부 ${rows.length}건`);
    all.push(...rows);
  }
  mkdirSync(join(root, 'data/cache'), { recursive: true });
  writeFileSync(join(root, `data/cache/bld_area_full_${day}.json`), JSON.stringify({ ...meta, query: AREAS, title: all }) + '\n');
  const keep = all
    .filter((t) => t.mainAtchGbCdNm === '주건축물' && t.mainPurpsCdNm !== '단독주택' && (Number(t.grndFlrCnt) >= 3 || Number(t.heit) >= 10))
    .map((t) => ({
      mgmBldrgstPk: String(t.mgmBldrgstPk),
      platPlc: t.platPlc.trim(),
      newPlatPlc: String(t.newPlatPlc ?? '').trim(),
      bldNm: String(t.bldNm ?? '').replace(/\s*\([가-힣]{2,4}\)/g, '').trim(),
      dongNm: String(t.dongNm ?? '').trim(),
      mainPurpsCdNm: t.mainPurpsCdNm,
      grndFlrCnt: Number(t.grndFlrCnt),
      heit: Number(t.heit),
      useAprDay: String(t.useAprDay ?? '').trim(),
    }));
  out = { ...meta, query: AREAS, filter: '주건축물(단독주택 제외), 지상 3층 이상 또는 높이 10 m 이상. 건물명 괄호 속 사람 이름 꼴 삭제', title: keep };
  file = join(root, `data/raw/bld_area_${day}.json`);
  console.log(`저장 ${keep.length}건 / 전체 ${all.length}건`);
} else if (kind === 'flr') {
  out = { ...meta, floors: await fetchAll('getBrFlrOulnInfo') };
  file = join(root, `data/raw/bld_flr_changgok504_${day}.json`);
  console.log(`층별개요 ${out.floors.length}건`);
} else {
  out = { ...meta, recapTitle: await fetchAll('getBrRecapTitleInfo'), title: await fetchAll('getBrTitleInfo') };
  file = join(root, `data/raw/bld_changgok504_${day}.json`);
  console.log(`총괄표제부 ${out.recapTitle.length}건, 표제부 ${out.title.length}건`);
}
writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
console.log(`→ ${file}`);
