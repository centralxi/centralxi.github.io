// 선 아이콘 (24×24, currentColor). 글자 아이콘(📷 ⛶ ⟲)은 기기마다 모양이 달라 SVG로 통일
const PATHS = {
  share: 'M12 15V3 M7 8l5-5 5 5 M5 13v7h14v-7',
  info: 'M12 11v6 M12 7.5v.5 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  sliders: 'M4 7h9 M19 7h1 M4 17h3 M13 17h7 M16 4.5v5 M10 14.5v5',
  full: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  unfull: 'M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5',
  camera: 'M3 9a2 2 0 0 1 2-2h2.5l2-3h5l2 3H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M15.5 13.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  reset: 'M4.5 13a7.5 7.5 0 1 0 2.2-6.3 M4 4v5h5',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  search: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M20 20l-4.6-4.6',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
} as const;

export type IconName = keyof typeof PATHS | 'play' | 'pause';

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  if (name === 'play' || name === 'pause')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="currentColor">
        {name === 'play' ? <path d="M8 5.5v13l11-6.5z" /> : <path d="M7 5h3.5v14H7z M13.5 5H17v14h-3.5z" />}
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
