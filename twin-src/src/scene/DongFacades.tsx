// 1인칭(세대 내부 창밖·단지 산책)용 단지 동 외벽: 분양 투시도 배색(참고)으로 층·창 무늬를 입힌다. 동별 배색 배정은 추정.
// 동의 긴 축 양 끝 외벽은 끝 마감색(주황·노랑), 나머지는 밝은 회색.
import { useEffect, useMemo } from 'react';
import { DONGS } from '../domain/model';
import type { XZ } from '../domain/model';
import { ACCENT_END, COMPLEX_SCHEMES, complexFacadeTexture, releaseComplexFacadeTextures, roofGeometry, wallGeometry } from './facades';

/** 동 긴 축 양 끝 구간: 끝 마감 경계에서 외벽 변을 잘라(점 추가) 한 변이 몸체·끝 마감에 걸치지 않게 하고, 끝 부분 판정 함수를 준다 */
export function splitEnds(fp: XZ[]) {
  const xs = fp.map((p) => p[0]);
  const zs = fp.map((p) => p[1]);
  const alongX = Math.max(...xs) - Math.min(...xs) >= Math.max(...zs) - Math.min(...zs);
  const k = alongX ? 0 : 1;
  const vs = alongX ? xs : zs;
  const lo = Math.min(...vs) + ACCENT_END;
  const hi = Math.max(...vs) - ACCENT_END;
  const out: XZ[] = [];
  fp.forEach((a, i) => {
    const b = fp[(i + 1) % fp.length];
    out.push(a);
    const cuts = [lo, hi]
      .filter((c) => (a[k] - c) * (b[k] - c) < 0)
      .map((c) => (c - a[k]) / (b[k] - a[k]))
      .sort((x, y) => x - y);
    for (const t of cuts) out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  });
  return { footprint: out, isEnd: (mid: XZ) => mid[k] < lo || mid[k] > hi };
}

export function DongFacades({ hiddenDong }: { hiddenDong: number | null }) {
  const items = useMemo(
    () =>
      DONGS.filter((d) => d.height.value).map((d) => {
        const h = d.height.value!;
        const floors = d.topFloor.value ?? Math.round(h / 2.9);
        const sc = COMPLEX_SCHEMES[d.id % COMPLEX_SCHEMES.length];
        const { footprint, isEnd } = splitEnds(d.footprint);
        // 형상은 한 번만 만들고, 들어가 있는 동만 숨긴다
        return {
          id: d.id,
          baseY: d.baseY.value ?? 0,
          wall: wallGeometry(footprint, h, 1 / h, (m) => !isEnd(m)),
          end: wallGeometry(footprint, h, 1 / h, isEnd),
          roof: roofGeometry(d.footprint, h),
          map: complexFacadeTexture(sc.body, sc.base, floors),
          endMap: complexFacadeTexture(sc.accent, sc.base, floors),
        };
      }),
    [],
  );
  useEffect(
    () => () => {
      items.forEach((i) => {
        i.wall.dispose();
        i.end.dispose();
        i.roof.dispose();
      });
      // 무늬는 캐시에서 나눠 쓰는 것이라 캐시째 비운다 (다시 마운트되면 새로 만듦)
      releaseComplexFacadeTextures();
    },
    [items],
  );
  return (
    <group>
      {items.map((i) => (
        <group key={i.id} visible={i.id !== hiddenDong} position-y={i.baseY}>
          <mesh geometry={i.wall} castShadow receiveShadow>
            <meshStandardMaterial map={i.map} roughness={0.85} />
          </mesh>
          <mesh geometry={i.end} castShadow receiveShadow>
            <meshStandardMaterial map={i.endMap} roughness={0.85} />
          </mesh>
          <mesh geometry={i.roof} castShadow receiveShadow>
            <meshStandardMaterial color="#8f8c86" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
