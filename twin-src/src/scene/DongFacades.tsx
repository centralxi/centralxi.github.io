// 세대 내부 창밖용 단지 동 외벽: 분양 조감도 배색(참고)으로 층·창 무늬를 입힌다. 동별 배색 배정은 추정.
import { useEffect, useMemo } from 'react';
import { DONGS } from '../domain/model';
import { COMPLEX_SCHEMES, complexFacadeTexture, roofGeometry, wallGeometry } from './facades';

export function DongFacades({ hiddenDong }: { hiddenDong: number | null }) {
  const items = useMemo(
    () =>
      DONGS.filter((d) => d.height.value).map((d) => {
        const h = d.height.value!;
        const floors = d.topFloor.value ?? Math.round(h / 2.9);
        return {
          id: d.id,
          wall: wallGeometry(d.footprint, h, 1 / h),
          roof: roofGeometry(d.footprint, h),
          map: complexFacadeTexture(d.id % COMPLEX_SCHEMES.length, floors),
          // 형상은 한 번만 만들고, 들어가 있는 동만 숨긴다
        };
      }),
    [],
  );
  useEffect(
    () => () =>
      items.forEach((i) => {
        i.wall.dispose();
        i.roof.dispose();
        i.map.dispose();
      }),
    [items],
  );
  return (
    <group>
      {items.map((i) => (
        <group key={i.id} visible={i.id !== hiddenDong}>
          <mesh geometry={i.wall} castShadow receiveShadow>
            <meshStandardMaterial map={i.map} roughness={0.85} />
          </mesh>
          <mesh geometry={i.roof} castShadow receiveShadow>
            <meshStandardMaterial color="#8f8c86" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
