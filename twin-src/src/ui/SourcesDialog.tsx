import { useEffect, useRef } from 'react';
import { sitePath } from '../domain/siteLinks';
import { SOURCES, STATUS_LABEL, type Status } from '../data/provenance';

const STATUS_DESC: Record<Status, string> = {
  verified: '1차 자료(공고문·분양 자료)에서 직접 확인',
  reference: '2차 자료(OSM 기여자 입력). 출처가 검증되지 않아 참고용',
  estimated: '명시한 가정으로 계산한 값',
  unknown: '확인하지 못함. 값을 채우지 않음',
};

export function SourcesDialog({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  // 열면 닫기 버튼으로 초점, Esc로 닫기, 닫으면 원래 초점으로
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    // 캡처 단계에서 받아 막음: 세대 내부 보기의 Esc(나가기)까지 같이 눌리지 않게
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="데이터 출처">
        <button className="close" onClick={onClose} aria-label="닫기" ref={closeBtn}>
          ×
        </button>
        <h2>데이터 출처와 확인 상태</h2>
        <ul className="status-list">
          {(Object.keys(STATUS_DESC) as Status[]).map((s) => (
            <li key={s}>
              <span className={`badge ${s}`}>{STATUS_LABEL[s]}</span> {STATUS_DESC[s]}
            </li>
          ))}
        </ul>
        <h3>자료</h3>
        <ul className="sources">
          {Object.entries(SOURCES).map(([id, s]) => (
            <li key={id}>
              <strong>{s.title}</strong>
              <div className="small">
                {s.publisher} · {s.date} · {s.location.startsWith('http') ? (
                  <a href={s.location} target="_blank" rel="noreferrer">
                    {s.location}
                  </a>
                ) : sitePath(s.location) ? (
                  <a href={sitePath(s.location)!}>{s.location}</a>
                ) : (
                  s.location
                )}
              </div>
              <div className="small muted">{s.terms}</div>
            </li>
          ))}
        </ul>
        <h3>주요 가정·미확인 항목</h3>
        <ul className="small">
          <li>건물 높이·층수는 건축물대장 표제부 값입니다(15층 동 43.25 m, 3211동 40.45 m). 형상은 외곽선을 그 높이로 돌출한 상자이며 옥탑·지붕 형태는 반영하지 않았습니다.</li>
          <li>동 이름은 건축물대장 명칭(3201~3219동)이며, 분양 당시 101~119동과 동별 세대수 일치로 대응을 확인했습니다.</li>
          <li>
            단지 지면 두 단(추정): 건축물대장에서 서쪽 6개 동(3205~3210)만 지하 1개 층이고 그 층 번호가 지2층뿐이며, 중앙광장 쪽
            주민공동시설·작은도서관·관리사무소가 지1층 건물(높이 5.2~5.7 m)입니다. 그래서 서쪽 6개 동·중앙광장은 낮은 단, 나머지 13개 동은
            한 층 높은 단에 두었습니다. 높이 차 5 m는 가정, 단차선은 분양 배치도의 경계(104동·어린이놀이터 서쪽 옹벽·주민공동시설 띠)를 판독한 선(추정)이고 단 사이
            북쪽 105동·104동 사이 굽은 경사로(약 62 m에 5 m, 약 1:12)와 남쪽 경계(10m 보행자도로 끝)의 꺾인 경사로(한 경사로 33 m에 2.5 m, 약 1:13 — 휠체어 통행 가능)도 배치도를 보고 놓은 자리입니다. 중학교 쪽 보행로는 길 높이(낮은 단)로 두었습니다. 단지 밖은 평평한 0 m로 두어 동쪽 경계도 옹벽으로 보입니다.
            지형: 단지 안과 가까운 곳(1.5 km 안)은 위 두 단 말고는 평지로 가정했습니다. 그 밖의 산·언덕(남한산성 등)은 Copernicus DEM으로 방위별 능선
            각도를 계산해 일조·천공률에 반영했습니다(추정, 표면모델이라 수목 포함).
          </li>
          <li>동 외곽선은 OSM 기준이며 측량 자료가 아닙니다.</li>
          <li>
            단지 시설(어린이놀이터 3·주민운동시설 4·휴게소 3·중앙광장·연못·보행로): 분양 배치도 글자·그림 자리를 판독한 위치(참고·추정)이며,
            놀이기구·운동기구·정자 모양과 단지 안 나무는 표현용입니다.
          </li>
          <li>
            세대 내부 창밖·단지 산책 풍경: 단지 동 외벽은 분양 조감도·중앙광장 투시도 배색(밝은 회색 몸체, 양 끝 주황·노랑, 짙은 회색 저층부, 참고)을 동마다 돌려 배정(추정), 주변 건물 도색은 자료가 없어 흔한
            아파트 배색(추정)입니다. 창 무늬는 실제 창 개수·위치와 다릅니다. 하천·도로 폭은 OSM 값이 없으면 종류별 일반값(추정), 하천변
            녹지 띠와 나무는 표현용입니다.
          </li>
          <li>3211동(111동): OSM은 15층, 배치도·건축물대장은 14층 → OSM 값은 쓰지 않습니다.</li>
          <li>주차대수: 공고문 1,557대, 건축물대장 1,635대 — 화면에는 대장값을 표시합니다.</li>
          <li>
            주변 건물 높이: 도로명주소·동 번호로 건축물대장 표제부와 맞춘 건물은 대장 높이(확인), 못 맞춘 건물은 OSM 태그(참고) 또는
            층수 × 3 m(추정), 모두 없으면 반투명 3 m 상자입니다. 외곽선은 모두 OSM입니다.
          </li>
        </ul>
        <p className="small">
          지도 데이터 ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>{' '}
          (ODbL 1.0). 이 뷰어의 OSM 파생 데이터도 ODbL로 제공됩니다.
        </p>
        <p className="small">
          지형: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under
          COPERNICUS by the European Union and ESA; all rights reserved.
        </p>
      </div>
    </div>
  );
}
