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
    terms: '동 번호와 위치 대조에만 사용',
  },
  bldreg: {
    title: '건축물대장 표제부·총괄표제부 (창곡동 504번지, 위례센트럴자이)',
    publisher: '국토교통부 건축HUB — 공공데이터포털 건축물대장정보 서비스(15134735)',
    date: '2026-12-20 조회',
    location: 'https://www.data.go.kr/data/15134735/openapi.do',
    terms: '공공데이터포털 이용허락범위 제한 없음, 무료',
  },
  osm: {
    title: 'OpenStreetMap (Overpass API 추출, 기준시각 2026-12-20T22:28Z)',
    publisher: 'OpenStreetMap contributors',
    date: '2026-12-20',
    location: 'https://www.openstreetmap.org/way/930531290',
    terms: 'ODbL 1.0 — 저작자 표시(© OpenStreetMap contributors) 및 파생 DB 동일조건 공개 의무',
  },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
