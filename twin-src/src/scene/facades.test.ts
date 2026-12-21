import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BAY_SPAN, roofGeometry, wallGeometry } from './facades';
import { ribbon } from './Environment';
import type { XZ } from '../domain/model';

const SQUARE: XZ[] = [[0, 0], [10, 0], [10, 6], [0, 6]];

function outwardOk(g: THREE.BufferGeometry, center: [number, number]) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i);
    const b = new THREE.Vector3().fromBufferAttribute(p, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const mid = a.add(b).add(c).divideScalar(3);
    if (n.x * (mid.x - center[0]) + n.z * (mid.z - center[1]) <= 0) return false;
  }
  return true;
}

describe('외벽 형상', () => {
  it('어느 방향으로 돈 외곽선이든 바깥을 보고, u는 둘레 길이 / BAY_SPAN, v는 높이 × vScale', () => {
    for (const fp of [SQUARE, [...SQUARE].reverse()]) {
      const g = wallGeometry(fp, 30, 1 / 30);
      expect(outwardOk(g, [5, 3])).toBe(true);
      const uv = g.attributes.uv.array as Float32Array;
      const us = [...uv].filter((_, i) => i % 2 === 0);
      const vs = [...uv].filter((_, i) => i % 2 === 1);
      expect(Math.max(...us)).toBeCloseTo(32 / BAY_SPAN);
      expect(Math.min(...vs)).toBe(0);
      expect(Math.max(...vs)).toBeCloseTo(1);
    }
  });

  it('지붕은 위를 본다', () => {
    const g = roofGeometry(SQUARE, 12);
    g.computeVertexNormals();
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeCloseTo(1);
  });

  it('바닥 띠: 폭이 맞고 위를 본다', () => {
    const g = ribbon([[0, 0], [100, 0], [100, 50]], 6, 0.1)!;
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0.99);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.z).toBeCloseTo(-3);
  });
});
