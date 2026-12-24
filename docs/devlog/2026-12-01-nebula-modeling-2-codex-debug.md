# 개발 기록 2026-12-01: 성운 모델링 2차, 로딩 화면, 플래너 4차, 코덱스, 디버그 모드

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `0acb2f8` | 02:14 | 성운 모델링 2차 추가 | 77개 파일, +2,160/−8 |
| `d6dea85` | 09:45 | 성운 밀도 조정 | 7개 파일, +154/−22 |
| `a9158c3` | 10:15 | 플라네타리움 7차 개선 | 1개 파일, +168/−153 |
| `9f11d7a` | 12:52 | 로딩화면 개선 | 4개 파일, +265/−29 |
| `52cec45` | 14:13 | 플래너 4차 개선 | 9개 파일, +707/−208 |
| `e7b9bdb` | 16:46 | 코덱스 1차 개선 | 258개 파일, +3,638/−1,012 |
| `9e625e5` | 18:00 | 코덱스 이미지 경로 개선 및 이스터에그 시험 추가 | 340개 파일, +589/−365 |
| `b52211d` | 18:48 | 디버그 모드 추가 (코나미 커맨드로 열기) | 19개 파일, +534/−9 |

## 0acb2f8: 성운 모델링 2차 추가

- 성운 볼륨 일괄 베이크 스크립트 `scripts/bake_nebula_volumes.py`(311줄)를 추가했다.
  - 볼륨 레이어 평가
  - 메시 점유율 계산
  - 레이아웃 보정(`calibrate_layout`)
- 성운 24개의 결과(`layout.json` 24개, PNG 24개, `.blend` 26개)를 추가했다.
  - abell21, abell39, ic3568, ic418, ic4593, m2-9, m76, m97, necklace, ngc1514
  - ngc2392, ngc246, ngc40, ngc5189, ngc6210, ngc6369, ngc6751, ngc6826
  - ngc6881, ngc6891, ngc7009, ngc7027, ngc7662, vdb141
- 측정값 `data/nebulaBakeMeasurements.json`을 추가했다.

## d6dea85: 성운 밀도 조정

- 성운 분류 `data/nebulaTypes.js`를 추가했다. 분류 라벨, 분류 판정, 주요 성운 판정이 있다.
- 우주 천체 표시 여부 `data/universeVisibility.js`를 추가했다. `store.js`에 `setUniverseObjectVisibility`를 추가했다.
- `BodyPicker.vue`(+48/−9), `nearbyLayer.js`, `solarScene.js`를 수정했다.

## a9158c3: 플라네타리움 7차 개선

- `GroundView.vue`만 수정했다(+168/−153).
- 주석: 박명은 낯선 용어라서, 박명 단계에서만 물음표에 마우스를 올리면 세 단계 풀이를 보여 준다.

## 9f11d7a: 로딩화면 개선

- 로딩 로고를 그리는 워커 `components/loadingLogo.worker.js`를 추가했다.
- `LoadingScreen.vue`를 +146/−10 수정했다. 로고 SVG도 수정했다.

## 52cec45: 플래너 4차 개선

- 관측지까지의 경로 기능을 추가했다.
  - `dashboard.py`: `SiteRouteRequest`, `SiteRoute`
  - `tools/routes.py`: `get_route`
- `PlannerView.vue`(+447/−138), `PlannerSiteMap.vue`(+97/−28)를 수정했다.
- `asteria_batch.py`, `asteria_turn.py`를 수정했다.

## e7b9bdb: 코덱스 1차 개선

- 도감 이미지 webp 245개를 추가했다.
- 도감 3D 모델 보기 `components/CodexModel.vue`를 추가했다.
- 데이터를 수정했다.
  - `codexImages.json`(+1,669)
  - `codexContent.json`(+696/−948)
  - `article-sources.json`(+1,030)
  - 도감 SQLite
- `codexArticles.js`에 `solarArticleImage`를 추가했다.

## 9e625e5: 코덱스 이미지 경로 개선 및 이스터에그 시험 추가

- 도감 이미지 322개를 분류별 하위 폴더(예: `codex/image/cluster/`)로 옮겼다. `codexImages.json`도 같이 고쳤다.
- 표면 이스터에그를 추가했다.
  - `data/surfaceEasterEggs.js`: 달 모노리스(`lunarMonolith`), 발견 판정, 발견 알림
  - `objectRecords.js`에 `discoverObject`, `resetObjectDiscoveries`를 추가했다. `api/atlas.js`에 `clearObjectDiscoveries`를 추가했다.
  - `atlas_views.py`를 수정했다.
- 확인 대화상자 `components/AtlasConfirmDialog.vue`를 추가했다.

## b52211d: 디버그 모드 추가 (코나미 커맨드로 열기)

- 디버그 패널 `components/DebugPanel.vue`(315줄)를 추가했다.
- 지표 수집 `data/debugMetrics.js`를 추가했다.
  - 렌더 지표: 켜고 끄기, 렌더러 추적, 지표 읽기, 컨텍스트 손실 읽기
  - 모드별 진단: 등록과 읽기
  - 단축키 `createDebugShortcut`
- 각 모드 장면(Solar, Odyssey, Genesis, Sandbox, Chronicle, Apollo 등)과 화면에 렌더러 추적을 연결했다.
- `modePreparation.js`에 `modePreparationMs`를 추가했다.
