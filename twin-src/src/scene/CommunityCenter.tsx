// 중앙광장 동쪽 주민공동시설 (배치도 위치 + 중앙광장 투시도 모양, 참고·추정): 광장 쪽은 목재 패널·유리창 외벽,
// 위는 흰 띠와 유리 난간, 지붕은 관목을 심은 조경 데크. 표현용 형태이며 창 개수·위치는 실제와 다르다.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CC_HEIGHT, COMMUNITY_CENTERS, type CenterStrip } from '../domain/communityCenter';
import { UPPER_GROUND_COLOR } from './Terrace';
import type { XZ } from '../domain/model';
import { areaGeometry } from './Environment';

const PANEL = 8; // m, 외벽 무늬 한 장의 가로 길이
const RAIL = 1.1; // m, 유리 난간 높이

/** 선을 따라 세운 띠 벽 (u = 누적 길이 / uSpan, v = 0..1) */
function strip(line: XZ[], y0: number, y1: number, uSpan: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  let run = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [x0, z0] = line[i];
    const [x1, z1] = line[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const u0 = run / uSpan;
    const u1 = (run + len) / uSpan;
    run += len;
    pos.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** 광장 쪽 외벽 무늬: 아래는 목재 패널과 큰 유리창, 위는 흰 띠 */
function facadeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d')!;
  const top = 256 * (1 - 3.6 / CC_HEIGHT); // 3.6 m 위는 흰 띠
  x.fillStyle = '#e8e8e4';
  x.fillRect(0, 0, 512, top);
  x.fillStyle = 'rgba(0,0,0,0.12)';
  x.fillRect(0, top - 4, 512, 4);
  x.fillStyle = '#9b6a40'; // 목재 패널
  x.fillRect(0, top, 512, 256 - top);
  for (let i = 0; i < 512; i += 16) {
    x.fillStyle = i % 32 ? 'rgba(60,35,15,0.10)' : 'rgba(255,230,200,0.08)';
    x.fillRect(i, top, 8, 256 - top);
  }
  // 큰 유리창 2개 (한 장 = 8 m)
  for (const wx of [40, 300]) {
    const wy = top + 22;
    const ww = 170;
    const wh = 256 - wy - 14;
    x.fillStyle = '#4a4b4c';
    x.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
    const g = x.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, '#b9c9d3');
    g.addColorStop(0.4, '#5d7180');
    g.addColorStop(1, '#3a4650');
    x.fillStyle = g;
    x.fillRect(wx, wy, ww, wh);
    x.fillStyle = '#4a4b4c';
    for (const k of [1, 2, 3]) x.fillRect(wx + (ww * k) / 4 - 2, wy, 4, wh);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function CommunityCenter() {
  return (
    <group>
      {COMMUNITY_CENTERS.map((c, i) => (
        <CenterBlock key={i} c={c} seed={7 + i} />
      ))}
    </group>
  );
}

/** 낮은 단(광장) 쪽으로 낸 외벽 + 지붕(= 높은 단 지면) 가장자리 유리 난간·관목. 뒤쪽은 높은 단 흙 속이라 그리지 않음 */
function CenterBlock({ c, seed }: { c: CenterStrip; seed: number }) {
  const parts = useMemo(() => {
    const { front, back, ring } = c;
    const rail = strip(front, CC_HEIGHT, CC_HEIGHT + RAIL, 1);
    // 지붕 관목: 지붕 가운데 줄을 따라 (표현용)
    const shrubs: { at: XZ; r: number; c: number }[] = [];
    let s = seed;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    front.forEach((f, i) => {
      const b = back[i];
      for (const t of [0.25, 0.55, 0.8]) if (rnd() < 0.8) shrubs.push({ at: [f[0] + (b[0] - f[0]) * t, f[1] + (b[1] - f[1]) * t], r: 0.7 + rnd() * 1.3, c: Math.floor(rnd() * 3) });
    });
    const shrub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), shrubs.length);
    const m = new THREE.Matrix4();
    const colors = ['#5f8f3e', '#7aa64b', '#8a9a3a'].map((h) => new THREE.Color(h));
    shrubs.forEach((sh, i) => {
      m.compose(new THREE.Vector3(sh.at[0], CC_HEIGHT + sh.r * 0.6, sh.at[1]), new THREE.Quaternion(), new THREE.Vector3(sh.r, sh.r * 0.8, sh.r));
      shrub.setMatrixAt(i, m);
      shrub.setColorAt(i, colors[sh.c]);
    });
    shrub.computeBoundingSphere();
    return {
      facade: strip(front, 0, CC_HEIGHT, PANEL),
      backWall: strip(back, 0, CC_HEIGHT, PANEL),
      ends: strip([front[0], back[0]], 0, CC_HEIGHT, PANEL),
      ends2: strip([front[front.length - 1], back[back.length - 1]], 0, CC_HEIGHT, PANEL),
      roof: areaGeometry(ring, CC_HEIGHT + 0.05), // 높은 단 윗면과 같은 높이·색 (단차선이 외벽보다 0.3 m 안쪽이라 그 틈을 덮음)
      rail,
      shrub,
      map: facadeTexture(),
    };
  }, [c, seed]);
  useEffect(
    () => () => {
      for (const g of [parts.facade, parts.backWall, parts.ends, parts.ends2, parts.roof, parts.rail]) g.dispose();
      parts.shrub.geometry.dispose();
      (parts.shrub.material as THREE.Material).dispose();
      parts.shrub.dispose();
      parts.map.dispose();
    },
    [parts],
  );
  return (
    <group>
      <mesh geometry={parts.facade} castShadow receiveShadow>
        <meshStandardMaterial map={parts.map} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {[parts.backWall, parts.ends, parts.ends2].map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial color="#b8b5ae" roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={parts.roof} receiveShadow>
        <meshStandardMaterial color={UPPER_GROUND_COLOR} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.rail}>
        <meshStandardMaterial color="#d8ecef" transparent opacity={0.35} roughness={0.1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <primitive object={parts.shrub} castShadow />
    </group>
  );
}
