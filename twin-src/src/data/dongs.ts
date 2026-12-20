// 동호수 배치도(images/wj_arrange_tab_img*.jpg)에서 전사한 동별 구성.
// - lines[i]는 i+1호 라인 (예: 3라인 → x03호)
// - from: 그 라인의 첫 주거층. from 미만 층은 below에 표기(라벨이 없으면 null = 세대 없음, 용도 미표기)
// - 모든 라인의 최상층은 동의 topFloor (배치도상 확인)
// 합계 검증: src/domain/model.test.ts (공고문 주택형별 세대수와 대조)

export type UnitType = '51' | '59A' | '59B' | '74' | '84';

export const UNIT_TYPES: Record<UnitType, { exclusiveArea: number; supplyArea: number; label: string; color: string }> = {
  // 전용면적·공급면적(전용+주거공용, ㎡): 입주자모집공고 공급내역표
  '51': { exclusiveArea: 51.89, supplyArea: 75.22, label: '51㎡', color: '#f5a623' },
  '59A': { exclusiveArea: 59.83, supplyArea: 83.92, label: '59㎡A', color: '#9b7fc8' },
  '59B': { exclusiveArea: 59.95, supplyArea: 84.49, label: '59㎡B', color: '#e9709a' },
  '74': { exclusiveArea: 74.99, supplyArea: 98.79, label: '74㎡', color: '#9ccc4a' },
  '84': { exclusiveArea: 84.94, supplyArea: 112.17, label: '84㎡', color: '#2b9bd8' },
};

/** 공고문 공급내역표의 주택형별 공급세대수 (검증 기준값) */
export const GONGGO_UNIT_COUNTS: Record<UnitType, number> = {
  '51': 492,
  '59A': 465,
  '59B': 130,
  '74': 116,
  '84': 210,
};
export const GONGGO_TOTAL_UNITS = 1413;

export interface LineSpec {
  type: UnitType;
  from: number;
  below?: (string | null)[]; // index 0 = 1층
}

export interface DongLayout {
  dong: number;
  topFloor: number;
  lines: LineSpec[];
}

const L = (type: UnitType, from = 1, below?: (string | null)[]): LineSpec => ({ type, from, below });
const X = null; // 배치도의 ⊠ 칸 (세대 없음)

export const DONG_LAYOUTS: DongLayout[] = [
  { dong: 101, topFloor: 15, lines: [L('84'), L('84'), L('84'), L('84')] },
  {
    dong: 102,
    topFloor: 15,
    lines: [
      L('51', 2, ['부대시설']),
      L('51', 2, ['부대시설']),
      L('59A', 2, [X]),
      L('59B', 2, ['부대시설']),
      L('59A', 2, [X]),
      L('51', 2, [X]),
      L('51', 2, [X]),
    ],
  },
  { dong: 103, topFloor: 15, lines: [L('51'), L('51'), L('51'), L('51')] },
  { dong: 104, topFloor: 15, lines: [L('84'), L('84'), L('84'), L('84')] },
  {
    dong: 105,
    topFloor: 15,
    lines: [L('51'), L('51'), L('59A', 2, [X]), L('59B'), L('59A'), L('59A')],
  },
  {
    dong: 106,
    topFloor: 15,
    lines: [L('59A'), L('59A'), L('59B'), L('59A', 2, [X]), L('59A'), L('59A', 2, [X])],
  },
  {
    dong: 107,
    topFloor: 15,
    lines: [L('59A'), L('59A'), L('59B'), L('59A', 2, [X]), L('59A'), L('59A', 2, [X])],
  },
  {
    dong: 108,
    topFloor: 15,
    lines: [
      L('51', 3, ['보육시설', X]),
      L('51', 3, ['보육시설', X]),
      L('59A', 3, [X, X]),
      L('59B', 3, ['부대시설', X]),
      L('59A'),
      L('59A'),
    ],
  },
  {
    dong: 109,
    topFloor: 15,
    lines: [
      L('59A'),
      L('59A'),
      L('59B', 2, ['게스트하우스']),
      L('59A', 2, [X]),
      L('59A', 2, ['게스트하우스']),
      L('59A', 2, ['게스트하우스']),
    ],
  },
  {
    dong: 110,
    topFloor: 15,
    lines: [L('59A'), L('59A'), L('59A', 2, [X]), L('59B'), L('59A'), L('59A')],
  },
  { dong: 111, topFloor: 14, lines: [L('51'), L('51'), L('51'), L('51'), L('74'), L('74')] },
  {
    dong: 112,
    topFloor: 15,
    lines: [L('59A', 2, [X]), L('59B', 2, [X]), L('59A'), L('51'), L('51')],
  },
  { dong: 113, topFloor: 15, lines: [L('51'), L('51'), L('51'), L('51')] },
  { dong: 114, topFloor: 15, lines: [L('74'), L('74'), L('84'), L('84')] },
  { dong: 115, topFloor: 15, lines: [L('51'), L('51'), L('51'), L('51', 2, [X])] },
  { dong: 116, topFloor: 15, lines: [L('84'), L('84'), L('84'), L('84')] },
  {
    dong: 117,
    topFloor: 15,
    lines: [
      L('51', 2, ['부대시설']),
      L('51', 2, ['부대시설']),
      L('59A', 2, [X]),
      L('59B'),
      L('59A'),
      L('51'),
      L('51', 2, [X]),
    ],
  },
  { dong: 118, topFloor: 15, lines: [L('74'), L('74'), L('74'), L('74', 3, [X, X])] },
  { dong: 119, topFloor: 15, lines: [L('51', 2, [X]), L('51'), L('51'), L('51', 2, [X])] },
];
