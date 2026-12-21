// 1인칭(실내·산책)도 필요할 때만 그린다: 키를 누르고 있거나, 조이스틱을 기울였거나, 미니맵에서 이동을 요청한 동안만
// 다음 프레임을 요청한다. 가만히 서 있으면 그리지 않아 배터리·발열을 줄인다. (드래그로 둘러보기는 입력 쪽에서 요청)
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

export function useDemandWhileMoving(active: () => boolean, deps: unknown[] = []) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate(); // 들어온 순간·시작 위치가 바뀐 순간 한 번 그림
    let raf = 0;
    const tick = () => {
      if (active()) invalidate();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [invalidate, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}
