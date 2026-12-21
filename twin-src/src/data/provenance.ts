// 모든 수치는 값과 함께 확인 상태·출처를 가진다.
// verified  : 1차 자료(공고문·분양 자료 등)에서 직접 확인
// reference : 2차 자료(OSM 기여자 입력 등). 출처가 검증되지 않아 참고용
// estimated : 가정에 근거한 추정치(근거를 source에 적는다)
// unknown   : 확인하지 못함. 값을 임의로 채우지 않는다
export type Status = 'verified' | 'reference' | 'estimated' | 'unknown';

export interface Field<T> {
  value: T | null;
  status: Status;
  source: string; // SOURCES의 키 또는 추정 근거 설명
}

export const STATUS_LABEL: Record<Status, string> = {
  verified: '확인',
  reference: '참고(미검증)',
  estimated: '추정',
  unknown: '미확인',
};

export interface Source {
  title: string;
  publisher: string;
  date: string;
  location: string;
  terms: string;
}

export const SOURCES = {
  gonggo: {
    title: '위례신도시 A2-2블록 자연& 공공분양주택 입주자모집공고',
    publisher: '한국토지주택공사(LH)',
    date: '2014-11-06',
    location: '/download/wj_gonggo.pdf',
    terms: '공공기관 공고문. 사실 정보(규모·세대수)만 인용',
  },
  arrange: {
    title: '동호수 배치도 (101동~119동)',
    publisher: '분양 홍보 사이트(centralxi.github.io)',
    date: '2014',
    location: '/complex/arrange.html (images/wj_arrange_tab_img*.jpg)',
    terms: '이미지에서 층수·라인·주택형 사실 정보만 전사. "광고용 이미지로 실제와 차이가 있을 수 있음" 단서 있음',
  },
  siteplan: {
    title: '단지 배치도',
    publisher: '분양 홍보 사이트(centralxi.github.io)',
    date: '2014',
    location: '/complex/arrange.html (images/wj_arrange_img.jpg)',
    terms: '동 번호와 위치 대조, 단지 안 시설 위치 판독(참고)에 사용',
  },
  bldreg: {
    title: '건축물대장 표제부·총괄표제부 (창곡동 504번지, 위례센트럴자이)',
    publisher: '국토교통부 건축HUB — 공공데이터포털 건축물대장정보 서비스(15134735)',
    date: '2026-12-20 조회',
    location: 'https://www.data.go.kr/data/15134735/openapi.do',
    terms: '공공데이터포털 이용허락범위 제한 없음, 무료',
  },
  bldarea: {
    title: '건축물대장 표제부 — 주변 법정동(성남 창곡동·송파 장지동·하남 학암동), 주변 건물 높이',
    publisher: '국토교통부 건축HUB — 공공데이터포털 건축물대장정보 서비스(15134735)',
    date: '2026-12-21 조회',
    location: 'https://www.data.go.kr/data/15134735/openapi.do',
    terms: '공공데이터포털 이용허락범위 제한 없음, 무료. 단독주택(건물명에 소유자 이름)은 저장하지 않음',
  },
  dem: {
    title: 'Copernicus DEM GLO-30 (수치표면모델, 30 m) — 산 능선 각도 계산',
    publisher: 'European Union, ESA (Copernicus) — DLR e.V., Airbus Defence and Space',
    date: '2011~2015 촬영, 2022 배포본',
    location: 'https://registry.opendata.aws/copernicus-dem/',
    terms:
      'Copernicus DEM 라이선스: 무료·파생물 배포 허용. "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved"',
  },
  osm: {
    title: 'OpenStreetMap (Overpass API 추출, 단지 중심 약 1 km, 기준시각 2026-12-21T03:46Z)',
    publisher: 'OpenStreetMap contributors',
    date: '2026-12-21',
    location: 'https://www.openstreetmap.org/way/930531290',
    terms: 'ODbL 1.0 — 저작자 표시(© OpenStreetMap contributors) 및 파생 DB 동일조건 공개 의무',
  },
  osmenv: {
    title: 'OpenStreetMap 주변 환경 (하천 창곡천·장지천, 수면, 녹지·공원, 도로 — Overpass 추출, 기준시각 2026-12-21T04:52Z)',
    publisher: 'OpenStreetMap contributors',
    date: '2026-12-21',
    location: 'https://www.openstreetmap.org/way/857494929',
    terms: 'ODbL 1.0 — 저작자 표시(© OpenStreetMap contributors) 및 파생 DB 동일조건 공개 의무',
  },
  facilities: {
    title: '분양 단지 배치도 — 단지 안 어린이놀이터·주민운동시설·휴게소·중앙광장·연못·보행로 위치 판독',
    publisher: '분양 홍보 사이트(centralxi.github.io)',
    date: '2014',
    location: '/complex/arrange.html',
    terms: '분양 홍보 자료 — 동 표기 9곳 기준 아핀 정합(오차 약 4 m). 준공 후 실제 배치·시설 형태와 다를 수 있음',
  },
  eyeview: {
    title: '분양 홍보 조감도 (단지 외벽 배색 참고: 흰색·밝은 회색 벽, 주황 포인트, 짙은 갈색 저층부)',
    publisher: '분양 사이트 (images/wj_eyeview_img.jpg)',
    date: '2014',
    location: '/images/wj_eyeview_img.jpg',
    terms: '분양 홍보 렌더링 — 준공 후 실제 도색과 다를 수 있음',
  },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
