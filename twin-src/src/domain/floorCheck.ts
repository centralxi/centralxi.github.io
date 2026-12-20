// 건축물대장 층별개요로 동호수 배치도 전사를 층 단위로 검증한다.
//
// 원리: 아파트 동의 층별 면적(대장)은 그 층 세대들의 공급면적(전용+주거공용) 합에
// 동마다 일정한 차이(계단·승강기 홀 배분 등)만큼 더해진 값이다. 따라서
//   residual(층) = 대장 층면적 − Σ 그 층 세대 공급면적
// 은 세대 구성이 같은 층끼리 같아야 하고, 배치도 전사가 한 칸이라도 틀리면
// 그 층에서 최소 세대 하나 면적(≥ 75㎡)만큼 어긋난다.
// 1층은 출입구·로비 면적이 더해져 면적만으로는 판정하지 않는다
// (1층 세대 수는 동 전체 세대수 = 대장 세대수로 확인된다).
import { UNIT_TYPES, type DongLayout } from '../data/dongs';

/** 같은 구성의 층끼리 허용하는 면적 차이(㎡) — 대장 면적 반올림 여유 */
export const SAME_FLOOR_TOLERANCE = 1;

export type FloorVerdict =
  | 'match' // 세대 구성이 기준층과 같고 면적도 일치
  | 'partial' // 빈 칸이 있고, 남는 면적이 빠진 세대 하나보다 작음 → 빈 칸 수 일치
  | 'ground' // 1층: 면적 판정 제외
  | 'mismatch'
  | 'unknown'; // 대장 층 자료 없음

export interface FloorCheck {
  floor: number;
  registerArea: number | null;
  unitSupplyArea: number;
  /** 기준층(최상층) 대비 추가 면적 */
  extra: number | null;
  unitCount: number;
  missingLines: number;
  verdict: FloorVerdict;
}

export function checkFloors(layout: DongLayout, floorsAbove: { no: number; area: number }[] | undefined): FloorCheck[] {
  const areaOf = new Map((floorsAbove ?? []).map((f) => [f.no, f.area]));
  const supplyAt = (floor: number) => {
    let sum = 0;
    let count = 0;
    let minMissing = Infinity;
    for (const l of layout.lines) {
      const a = UNIT_TYPES[l.type].supplyArea;
      if (floor >= l.from) {
        sum += a;
        count++;
      } else minMissing = Math.min(minMissing, a);
    }
    return { sum, count, minMissing };
  };

  const top = layout.topFloor;
  const topArea = areaOf.get(top);
  const baseline = topArea === undefined ? null : topArea - supplyAt(top).sum;

  const checks: FloorCheck[] = [];
  for (let f = 1; f <= top; f++) {
    const { sum, count, minMissing } = supplyAt(f);
    const area = areaOf.get(f) ?? null;
    const missingLines = layout.lines.length - count;
    const extra = area === null || baseline === null ? null : Math.round((area - sum - baseline) * 100) / 100;
    let verdict: FloorVerdict;
    if (extra === null) verdict = 'unknown';
    else if (f === 1) verdict = 'ground';
    else if (missingLines === 0) verdict = Math.abs(extra) <= SAME_FLOOR_TOLERANCE ? 'match' : 'mismatch';
    else verdict = extra >= -SAME_FLOOR_TOLERANCE && extra < minMissing ? 'partial' : 'mismatch';
    checks.push({ floor: f, registerArea: area, unitSupplyArea: Math.round(sum * 100) / 100, extra, unitCount: count, missingLines, verdict });
  }
  return checks;
}

export const VERDICT_LABEL: Record<FloorVerdict, string> = {
  match: '일치',
  partial: '빈 칸 수 일치',
  ground: '1층(로비 포함, 면적 판정 제외)',
  mismatch: '불일치',
  unknown: '대장 자료 없음',
};
