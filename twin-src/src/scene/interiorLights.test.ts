import { describe, expect, it } from 'vitest';
import { mirrorPlan, PLANS } from '../domain/unitInterior';
import { bathLightSpots, MAX_BATH_LIGHTS } from './UnitInterior';

describe('실내 보조광', () => {
  it('어느 평면(좌우 반전 포함)도 욕실 천장등이 늘 두는 개수를 넘지 않음', () => {
    for (const plan of Object.values(PLANS)) {
      expect(bathLightSpots(plan).length).toBeGreaterThan(0);
      expect(bathLightSpots(plan).length).toBeLessThanOrEqual(MAX_BATH_LIGHTS);
      expect(bathLightSpots(mirrorPlan(plan)).length).toBeLessThanOrEqual(MAX_BATH_LIGHTS);
    }
  });
});
