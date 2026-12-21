import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { XZ } from '../domain/model';

/** 로컬 [x, z] 외곽선 → 높이 h의 돌출 형상 (밑면 y = base) */
/** 형상이 바뀌거나 구성 요소가 내려갈 때 GPU 메모리를 돌려준다 */
export function useDisposeOnChange(g: THREE.BufferGeometry | null | undefined) {
  useEffect(() => () => g?.dispose(), [g]);
}

export function useExtrudedGeometry(footprint: XZ[], height: number, base = 0) {
  const g = useMemo(() => {
    // Shape는 XY 평면. X축 −90° 회전 후 (sx, sy, d) → (sx, d, −sy) 이므로 sy = −z 로 둔다.
    const shape = new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, base, 0);
    g.computeVertexNormals();
    return g;
  }, [footprint, height, base]);
  useDisposeOnChange(g);
  return g;
}

export function useOutlineGeometry(footprint: XZ[], y: number) {
  const g = useMemo(() => {
    const pts = footprint.map(([x, z]) => new THREE.Vector3(x, y, z));
    pts.push(pts[0].clone());
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [footprint, y]);
  useDisposeOnChange(g);
  return g;
}
