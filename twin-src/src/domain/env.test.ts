import { describe, expect, it } from 'vitest';
import { ENV_AREAS, ENV_LINES, STREAM_NAMES } from './env';

describe('주변 환경 (OSM)', () => {
  it('창곡천·장지천이 있고 단지 남쪽(약 0.3~0.7 km)을 지난다', () => {
    expect(STREAM_NAMES).toContain('창곡천');
    expect(STREAM_NAMES).toContain('장지천');
    const zs = ENV_LINES.filter((l) => l.name === '창곡천').flatMap((l) => l.path.map((p) => p[1]));
    expect(Math.min(...zs)).toBeGreaterThan(250);
    expect(Math.max(...zs)).toBeLessThan(800);
  });

  it('폭·좌표가 그럴듯함', () => {
    for (const l of ENV_LINES) {
      expect(l.path.length).toBeGreaterThanOrEqual(2);
      expect(l.width).toBeGreaterThan(0.5);
      expect(l.width).toBeLessThan(60);
      for (const [x, z] of l.path) expect(Math.hypot(x, z)).toBeLessThan(2500);
    }
    for (const a of ENV_AREAS) expect(a.ring.length).toBeGreaterThanOrEqual(3);
    expect(ENV_LINES.filter((l) => l.kind === 'road').length).toBeGreaterThan(100);
  });
});
