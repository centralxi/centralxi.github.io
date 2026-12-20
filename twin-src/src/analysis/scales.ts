// 분석 색 구간. 일조는 참고 기준(연속 2시간)을 경계로 차가운 색 ↔ 따뜻한 색이 바뀐다.
export interface Bin {
  max: number; // 이 값 미만
  color: string;
  label: string;
}

export const SUN_BINS: Bin[] = [
  { max: 60, color: '#3f4d66', label: '1시간 미만' },
  { max: 120, color: '#8e9ab0', label: '1~2시간' },
  { max: 180, color: '#f4d27a', label: '2~3시간' },
  { max: 240, color: '#f2a93b', label: '3~4시간' },
  { max: Infinity, color: '#e2701b', label: '4시간 이상' },
];

export const VIEW_BINS: Bin[] = [
  { max: 50, color: '#2c3e57', label: '50 m 미만' },
  { max: 100, color: '#3f6a8f', label: '50~100 m' },
  { max: 150, color: '#5c97bf', label: '100~150 m' },
  { max: 200, color: '#8cc3e0', label: '150~200 m' },
  { max: Infinity, color: '#cfe8f5', label: '200 m 이상' },
];

export const binColor = (bins: Bin[], v: number) => (bins.find((b) => v < b.max) ?? bins[bins.length - 1]).color;
