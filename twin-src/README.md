# 위례자연앤센트럴자이 3D 디지털 트윈 (소스)

배포 주소: https://centralxi.github.io/twin/

React + TypeScript + three.js(React Three Fiber) + SunCalc. 빌드 결과는 저장소 루트의 `twin/`에 생성되며, GitHub Pages가 그대로 게시한다. 이 폴더(`twin-src/`)는 `_config.yml`의 `exclude`로 사이트에서 제외된다.

```
npm install
npm run dev      # http://localhost:5173/twin/
npm test         # 데이터 검증(공고문 세대수 대조 등) + 태양 계산 테스트
npm run build    # ../twin 에 배포물 생성 → 커밋
npm run data       # data/raw 원본 → src/data/osm.json, bld.json 재생성
npm run fetch:bld  # 건축물대장 총괄표제부·표제부 재조회 (twin-src/.env.local 에 DATA_GO_KR_KEY 필요, git 제외)
npm run fetch:flr  # 건축물대장 층별개요 재조회
npm run fetch:env  # OSM 하천·녹지·도로 재추출(선택) → npm run data
npm run plans      # 주택형 평면도 → 내부 모델 데이터(src/data/unit_plans.json, public/plans) 재생성
npm run lines      # 단지 배치도 → 라인 위치(src/data/line_anchors.json) 재생성 (Python 3 + numpy·scipy·Pillow)
```

- 계획: [docs/PLAN.md](docs/PLAN.md)
- 링크 공유: 주소 해시에 보기 상태가 담김. 예 `/twin/#v=sun&d=2026-12-21&t=780&u=3205-803` (`in=1` = 세대 내부)
- 가벼운 화면: 화면 배율 1·그림자 해상도 절반. 휴대·저사양 기기에서는 처음부터 켜지고, 바꾸면 그 브라우저에 기억됨
- 데이터 출처·이용조건·확인 상태: [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)

## 구조
| 경로 | 역할 |
|---|---|
| `src/data/dongs.ts` | 동호수 배치도 전사(동별 최고층·라인·주택형·비주거 칸) |
| `src/data/osm.json` | OSM 외곽선(가공본, ODbL) |
| `src/data/bld.json` | 건축물대장 총괄표제부·표제부(가공본) |
| `src/data/provenance.ts` | 확인 상태 타입·출처 목록 |
| `src/domain/floorCheck.ts` | 건축물대장 층별 면적으로 층별 세대 구성 검증 |
| `src/data/line_anchors.json` | 단지 배치도에서 뽑은 라인 위치(로컬 좌표) |
| `src/domain/unitGeometry.ts` | 라인 영역 분할·향 추정 |
| `src/analysis/` | 일조·조망 분석 (광선–건물 교차, 방별 일조 `roomSun.ts`, Web Worker) — 렌더링과 무관 |
| `src/domain/unitInterior.ts` | 세대 내부: 평면 데이터·배치 변환·충돌 |
| `src/domain/model.ts` | 동·호수 도메인 모델 (렌더링과 무관, 분석 모듈의 입력) |
| `src/geo/projection.ts` | 위경도 ↔ 로컬 미터 좌표 |
| `src/sun/sun.ts` | SunCalc v2 래퍼 (KST, 장면 좌표 방향 벡터) |
| `src/scene/` | 3D 장면. `layers.tsx`에 레이어를 추가하는 방식으로 기능 확장 |
| `src/ui/` | 정보 패널, 시각 조절, 출처 대화상자 |

## 원본 재추출 (Phase 7)
- OSM: `npm run fetch:osm` → `data/raw/osm_overpass_<날짜>.json` (단지 중심 약 ±1 km)
- 주변 건물 높이: `npm run fetch:area` → `data/raw/bld_area_<날짜>.json` (건축물대장 표제부, `.env.local`의 인증키 필요)
- 지형: Copernicus DEM 타일을 `data/cache/`(git 제외)에 받은 뒤 `npm run terrain` → `src/data/terrain_horizon.json`
  - `https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N37_00_E127_00_DEM/Copernicus_DSM_COG_10_N37_00_E127_00_DEM.tif` (49 MB), Python `tifffile` 필요

새 날짜로 받았으면 `scripts/build-data.mjs`의 원본 경로와 `src/data/provenance.ts`의 기준시각을 바꾸고 `npm run data`.

## 라이선스
- OSM 파생 데이터(`data/raw/osm_*`, `src/data/osm.json`): ODbL 1.0, © OpenStreetMap contributors
- 지형 능선(`src/data/terrain_horizon.json`): produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
