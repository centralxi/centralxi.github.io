// 분양 정보 사이트(같은 저장소의 정적 쪽)로 가는 주소. 트윈은 /twin/에, 사이트는 / 에 배포됨.
// 개발 서버(npm run dev)에서는 사이트 쪽이 없으므로 이 링크들이 열리지 않는다(배포본·site 정적 서버에서 확인).
import type { UnitType } from '../data/dongs';

export const SITE_HOME = '/';
export const GONGGO_PAGE = '/sales/gonggo.html';
export const SUPPLY_PAGE = '/sales/supply.html';
export const OVERVIEW_PAGE = '/business/overview.html';
export const ARRANGE_PAGE = '/complex/arrange.html';
export const EYEVIEW_PAGE = '/complex/eyeview.html';
/** 분양 당시 중앙광장 그림 (조감도/투시도 쪽 넷째 탭) */
export const SQUARE_PAGE = '/complex/eyeview.html#tabcon4';

/** 주택형 → 분양 당시 세대정보(평면도) 쪽 */
export const TYPE_PAGE: Record<UnitType, string> = {
  '51': '/household/type.html',
  '59A': '/household/type2.html',
  '59B': '/household/type3.html',
  '74': '/household/type4.html',
  '84': '/household/type5.html',
};

/** 주택형 대표 세대 (#type=으로 열 때 들어가는 세대. 특정 세대를 드러내지 않는 중립 예시) */
export const TYPE_REPRESENTATIVE: Record<UnitType, string> = {
  '51': '3202-901',
  '59A': '3207-905',
  '59B': '3202-704',
  '74': '3214-402',
  '84': '3201-1501',
};

/** 동호수 배치도의 동별 호수표 탭 (분양 당시 101~119동 → 탭 1~6) */
const ARRANGE_TABS: [number, number][] = [
  [101, 103],
  [104, 106],
  [107, 109],
  [110, 112],
  [113, 116],
  [117, 119],
];

/** 동 id(101~119) → 동호수 배치도 쪽의 그 동 호수표 탭 */
export function arrangePage(dongId: number): string {
  const i = ARRANGE_TABS.findIndex(([a, b]) => dongId >= a && dongId <= b);
  return i >= 0 ? `/complex/arrange.html#tabcon${i + 1}` : '/complex/arrange.html';
}

/** 출처의 location 칸("/complex/arrange.html (images/…)")에서 사이트 쪽 경로(쪽·PDF·그림)만 */
export function sitePath(location: string): string | null {
  const m = location.match(/^(\/[\w/.-]+\.(?:html|pdf|jpe?g|png|gif))/);
  return m ? m[1] : null;
}
