// 세대(호수) 셀 레이어: 동마다 라인 영역을 층 수만큼 쌓는다. 라인 하나 = InstancedMesh 하나(인스턴스 = 층).
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useDisposeOnChange } from './Extruded';
import { UNIT_TYPES } from '../data/dongs';
import type { Dong, UnitRef, XZ } from '../domain/model';
import { DONGS } from '../domain/model';

const SHRINK = 0.94; // 셀 사이 틈 (평면 축소율)
const FLOOR_GAP = 0.35; // m
const COLOR_NONRES = new THREE.Color('#d9d4cb');
const COLOR_SELECTED = new THREE.Color('#e8441f');

/** 세대 색을 바꾸는 함수 (분석 보기). null을 돌려주면 주택형 색 */
export type UnitColorFn = (dong: number, ho: number) => string | null;

interface Props {
  colorFor?: UnitColorFn | null;
  hiddenDong?: number | null;
  selectedDong: number | null;
  selectedUnit: UnitRef | null;
  onSelectUnit: (u: UnitRef) => void;
  onSelectDong: (id: number) => void;
}

function shrink(poly: XZ[], center: XZ, k: number): XZ[] {
  return poly.map(([x, z]) => [center[0] + (x - center[0]) * k, center[1] + (z - center[1]) * k]);
}

function LineStack({
  dong,
  line,
  selectedHo,
  colorFor,
  onPick,
}: {
  dong: Dong;
  line: number;
  selectedHo: number | null;
  colorFor: UnitColorFn | null;
  onPick: (floor: number) => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const cell = dong.cells!.find((c) => c.line === line)!;
  const h = dong.floorHeight.value!;
  const top = dong.topFloor.value!;
  const spec = dong.lines[line - 1];

  const geometry = useMemo(() => {
    const poly = shrink(cell.polygon, cell.center, SHRINK);
    const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: h - FLOOR_GAP, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }, [cell, h]);
  useDisposeOnChange(geometry);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    const base = new THREE.Color(UNIT_TYPES[spec.type].color);
    const c = new THREE.Color();
    for (let f = 1; f <= top; f++) {
      mat.makeTranslation(0, (f - 1) * h, 0);
      m.setMatrixAt(f - 1, mat);
      const ho = f * 100 + line;
      const residential = f >= spec.from;
      const custom = residential && colorFor ? colorFor(dong.id, ho) : null;
      m.setColorAt(
        f - 1,
        ho === selectedHo && residential ? COLOR_SELECTED : !residential ? COLOR_NONRES : custom ? c.set(custom) : base,
      );
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [top, h, line, spec, selectedHo, colorFor, dong.id]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, top]}
      castShadow
      receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.instanceId !== undefined) onPick(e.instanceId + 1);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <meshStandardMaterial roughness={0.8} />
    </instancedMesh>
  );
}

export function UnitCells({ selectedUnit, onSelectUnit, onSelectDong, colorFor = null, hiddenDong = null }: Props) {
  return (
    <group>
      {DONGS.filter((d) => d.cells && d.floorHeight.value && d.id !== hiddenDong).map((d) =>
        <group key={d.id} position-y={d.baseY.value ?? 0}>
          {d.cells!.map((c) => (
          <LineStack
            key={`${d.id}-${c.line}`}
            dong={d}
            line={c.line}
            selectedHo={selectedUnit?.dong === d.id ? selectedUnit.ho : null}
            colorFor={colorFor}
            onPick={(floor) => {
              const spec = d.lines[c.line - 1];
              if (floor >= spec.from) onSelectUnit({ dong: d.id, ho: floor * 100 + c.line });
              else onSelectDong(d.id);
            }}
          />
          ))}
        </group>,
      )}
    </group>
  );
}
