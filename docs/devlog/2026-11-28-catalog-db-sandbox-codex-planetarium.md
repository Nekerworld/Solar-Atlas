# 개발 기록 2026-11-28: 데이터 DB 이전, 샌드박스 구체화, 도감, 행성 고리, 플라네타리움 1~3차

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `54ba00f` | 08:21 | 데이터 관리 DB로 변경 | 33개 파일, +12,167/−159,053 |
| `df7db8e` | 10:20 | 샌드박스 모드 구체화 | 20개 파일, +1,684/−124 |
| `2be12fe` | 17:39 | 도감 및 음악 추가 | 49개 파일, +1,016/−82 |
| `1ab931f` | 18:29 | 목성, 천왕성, 해왕성 고리 추가 | 19개 파일, +1,126/−72 |
| `6ea814b` | 20:03 | 도감 DB로 추가 | 8개 파일, +378/−23 |
| `0c35a14` | 20:22 | 플라네타리움 1차 개선 | 15개 파일, +487/−94 |
| `044f099` | 21:43 | 플라네타리움 2차 개선 | 26개 파일, +1,334/−358 |
| `9804f48` | 22:37 | 플라네타리움 3차 개선 | 14개 파일, +698/−193 |

## 54ba00f: 데이터 관리 DB로 변경

- **프론트에 있던 대형 데이터를 옮겼다.**
  - `compactObjectsData.js`, `exoplanets.js`, `orionClusters.json`을 삭제했다.
  - `catalog/sqlite/`에 `compact.json`, `exoplanets.json`, `surface.json`을 추가했다. `clusterMembers.json`은 `catalog/sqlite/clusters.json`으로 옮겼다.
  - SQLite 파일 1개를 추가했다.
- **백엔드에 아틀라스 API를 추가했다.**
  - 모델: `AtlasSeedVersion`, `AtlasCatalogRow`, `AtlasObjectRecord`, `SandboxSlot`. 마이그레이션은 `api/0005`다.
  - `api/atlas_views.py`: 카탈로그, 표면 지명, 천체 기록, 샌드박스 슬롯. 입력 검증(`valid_body`, `valid_snapshot`)도 이 파일에 있다.
  - 관리 명령: `seed_atlas`
  - `fastapi_app.py`에 `atlas_api` 마운트를 추가했다.
- **프론트를 연결했다.**
  - `api/atlas.js`: 카탈로그 로드, 표면 지명, 천체 기록 조회·수정, 샌드박스 슬롯 조회·저장·삭제
  - `data/objectRecords.js`: 천체 방문 기록과 즐겨찾기
  - `components/ObjectRecordButton.vue`
  - 시작 흐름 `bootstrap.js`와 `data/startup.js`(`startup`, `restartStartup`, `completeStartup`)
- **크게 바뀐 파일**: `surfacePlaces.js`(+7/−97), `SandboxView.vue`(+74), `BodyPicker.vue`(+49).

## df7db8e: 샌드박스 모드 구체화

- `scene/sandbox/`에 모듈 7개를 추가했다.

  | 파일 | 담은 것 |
  |---|---|
  | `engine.worker.js` | 물리 계산 워커 |
  | `treeGravity.js` | 트리 기반 중력 가속도 `treeAcceleration` |
  | `prediction.js` | 배치할 천체의 궤도 예측 `predictPlacement` |
  | `snapshot.js` | 충돌 모드, 스냅샷 읽기 |
  | `stellar.js` | Genesis 항성 진화 트랙 샘플링, 항성 갱신 |
  | `thermal.js` | 평형 온도, 조성, 물질 반경, 열 상태 갱신 |
  | `gpuProbe.js` | GPU 가속 비교 `compareGpuAcceleration` |

- `physics.js`에 조석 진단 `tidalDiagnostics`를 추가했다.
- `presets.js`에 카탈로그 천체 템플릿을 추가했다.
- `viewMode.js`에 `sandboxCatalogTarget`을 추가했다.
- `atlas_views.py`의 스냅샷 검증을 수정했다.
- `SandboxView.vue`를 +552/−60 수정했다.
- 테스트 5개를 추가했다: 충돌, 예측, 스케일, 스냅샷, 열.

## 2be12fe: 도감 및 음악 추가

- 도감(코덱스)을 추가했다.
  - 화면: `components/AtlasCodex.vue`(390줄), `components/CodexArticle.vue`
  - 데이터: `data/atlasCodex.js`(분류, 검색어 정규화, 검색, 표시 여부), `data/codexArticles.js`
  - 이미지: jpg 6개
- 음악을 바꿀 때의 페이드를 추가했다. `utils/musicFade.js`와 mp3 23개.
- `modePreparation.js`에 `prepareStartupModes`를 추가했다.
- 테스트 3개를 추가했다: 코덱스, 모드 준비, 음악 페이드.
- `atlasSky.js` 주석에 적힌 내용: 플라네타리움을 요청하면 뒤쪽 레이어에서 천구의 첫 프레임을 준비한다. 첫 렌더는 유지하되, 요청 중 유니버스와 경쟁하는 픽셀 수를 줄인다.

## 1ab931f: 목성, 천왕성, 해왕성 고리 추가

- 행성 고리 `scene/planetaryRings.js`를 추가했다. 생성과 갱신 함수가 있다.
- 탐사 배율에서의 고리 반경 계산 `data/ringScale.js`를 추가했다.
- 도감용 위키백과 발췌를 추가했다.
  - 스크립트 `scripts/export-codex-wikipedia.py`
  - 결과 `data/codexWikipedia.json`(709줄)
- `AtlasCodex.vue`, `CodexArticle.vue`, `catalogExpansion.js`를 수정했다.

## 6ea814b: 도감 DB로 추가

- 도감 DB를 만드는 스크립트 `scripts/build-codex-db.py`(185줄)를 추가했다. 출처 인용, 본문 절 삽입, 나무위키 참조 같은 함수가 있다.
- 스키마 `catalog/codex/*.sql`을 추가했다.
- 프론트 카탈로그를 내보내는 `frontend/scripts/export-codex-catalog.mjs`를 추가했다.

## 0c35a14: 플라네타리움 1차 개선

- 추가한 것
  - `components/HorizontalSkyGrid.vue`: 지평 좌표 격자
  - `components/ObservationMap.vue`
  - `data/observationTimeline.js`: 하늘 단계별 색, 낮 그라데이션, 하루 하늘 이벤트
- `atlasSky.js`에 격자 모드 전환(`skyGridMode`, `cycleSkyGrid`)과 시야각 `atlasFieldOfView`를 추가했다.
- 도감 이미지를 `codex/image/` 아래로 옮겼다.
- `GroundView.vue`를 +297/−85 수정했다.

## 044f099: 플라네타리움 2차 개선

- 3D 지구본으로 관측지를 고르는 `components/ObservationGlobe.vue`(392줄)를 추가했다. `ObservationMap.vue`는 삭제했다.
- 시작 단계 정의 `data/startupStages.js`를 추가했다.
  - 유니버스 단계, 모드 로드 단계, 시작 모드 순서
  - `startup.js`에 `continueStartupAfterUniverse`를 추가했다.
- `store.js`에 `openObservation`과 `openSurfacePlanetarium`을 추가했다.
- 천구 엔진 쪽 수정(`sky/entry.js` 주석)
  - 부모 로딩 화면이 가린 동안 풀해상도 버퍼와 셰이더를 데운다(`atlas:warm`/`atlas:warmed` 메시지). 이후 진입 때 프리즈를 줄이기 위해서다.
  - 장소를 바꾸기 전에 시선을 기억해 다른 방향으로 튀지 않게 한다.
- `ground.js` 주석: 대기·지면 색을 달(대기 없음, 회색), 화성(얇은 대기, 적갈색), 그 밖으로 나눈다.
- `horizon.js` 주석: 숲, 바위, 원경 색을 관측 천체별로 덮어쓸 수 있다.
- 별자리 그림 PNG 4개를 추가했다.
- 플래너 `sky_bodies.py`를 +15줄 수정했다.

## 9804f48: 플라네타리움 3차 개선

- 관측지 저장 `data/observationSites.js`를 추가했다. 불러오기, 저장, 삭제가 있다.
- `ObservationGlobe.vue`를 +318/−157 수정했다. 주석에 적힌 동작은 다음과 같다.
  - 선택한 관측점이 화면 중앙에 오게 맞춘다.
  - 드래그로 돌린 각은 유지한다. 클릭한 지점으로 점프하지 않고 드래그로만 연속으로 돈다.
- `viewMode.js`에 `groundChromeReady`를 추가했다. 주석: 지상 진입 직후에는 천구가 열린 뒤에야 크롬과 채팅을 켠다.
- `modePreparation.js` 주석: 진입 직후 위성·혜성이 늦게 뜨지 않게 소천체 표를 미리 받는다.
- `LoadingScreen.vue` 주석: 테두리 선은 SVG stroke로만 그린다.
