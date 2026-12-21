import { useState } from 'react';
import { Edges } from '@react-three/drei';
import type { Dong } from '../domain/model';
import { useExtrudedGeometry } from './Extruded';

interface Props {
  dong: Dong;
  selected: boolean;
  onSelect: (id: number) => void;
}

const COLOR = { base: '#e9e4da', hover: '#f4d9a6', selected: '#f0a830' };

export function DongMesh({ dong, selected, onSelect }: Props) {
  const [hover, setHover] = useState(false);
  const geometry = useExtrudedGeometry(dong.footprint, dong.height.value ?? 0, dong.baseY.value ?? 0);
  const color = selected ? COLOR.selected : hover ? COLOR.hover : COLOR.base;

  return (
    <mesh
      geometry={geometry}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect(dong.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = '';
      }}
      userData={{ dongId: dong.id }}
    >
      <meshStandardMaterial color={color} roughness={0.85} metalness={0} />
      <Edges threshold={30} color={selected ? '#8a5200' : '#9a9384'} />
    </mesh>
  );
}
