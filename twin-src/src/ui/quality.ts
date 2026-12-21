// 화질 자동 선택 (Phase 8). 사용자가 '가벼운 화면'을 직접 바꾸면 이 기기 브라우저에 기억한다(localStorage, 서버로 보내지 않음).
import type { Quality } from '../scene/Viewer';

const KEY = 'twin-quality';

/** 터치 위주 기기이거나 CPU 코어·메모리가 적으면 저사양으로 본다 */
export function autoQuality(): Quality {
  if (typeof window === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const fewCores = (nav.hardwareConcurrency ?? 8) <= 4;
  const lowMem = (nav.deviceMemory ?? 8) <= 4;
  return coarse || fewCores || lowMem ? 'low' : 'high';
}

export function initialQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'high' || v === 'low') return v;
  } catch {
    // 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)
  }
  return autoQuality();
}

export function saveQuality(q: Quality) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    // 무시
  }
}
