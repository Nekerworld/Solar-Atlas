# 개발 기록 2026-11-29: 플라네타리움 4~6차, 도감 DB·이미지, 아폴로 11, 플래너 1~3차

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `280e4a1` | 00:41 | 플라네타리움 4차 개선 | 26개 파일, +871/−350 |
| `b991f94` | 02:13 | 플라네타리움 5차 개선 | 17개 파일, +2,975/−2,739 |
| `dd870df` | 11:52 | 플라네타리움 6차 개선 | 55개 파일, +8,991/−110 |
| `9c7ebd2` | 12:40 | 도감용 DB 추가 | 10개 파일, +328/−19 |
| `65731a8` | 15:24 | 도감 이미지 추가 | 262개 파일, +3,474/−44 |
| `8c37672` | 15:25 | 도감 이미지 추가 2 | 40개 파일, +497/−48 |
| `2d79983` | 16:14 | 도감 레이아웃 수정 | 11개 파일, +135/−73 |
| `81347a4` | 16:39 | 화면 전환 연출 향상 | 2개 파일, +260/−22 |
| `ff988f0` | 19:31 | 크로니클 - 아폴로 11 1차 개선 | 12개 파일, +1,211/−5 |
| `de7abf4` | 21:52 | 플래너 1차 개선 | 19개 파일, +1,833/−445 |
| `af5e1c8` | 23:09 | 플래너 2차 개선 | 10개 파일, +536/−75 |
| `3ee5f25` | 23:31 | 아틀라스 및 아스테리아 애니메이션 추가 | 53개 파일, +93/−15 |
| `849bc97` | 23:53 | 플래너 3차 개선 | 14개 파일, +302/−91 |

## 280e4a1: 플라네타리움 4차 개선

- 다른 천체 표면에서 관측하는 기능을 추가했다.
  - `data/surfaceObservers.js`: 관측 천체 그룹, 관측자, 대상
  - `data/surfaceTextures.js`: 금성 표면 텍스처와 텍스처 덮어쓰기
  - 금성 레이더 지도 이미지와 출처 문서 `VENUS_MAGELLAN.md`("Venus Magellan radar map")
  - 천구 엔진 `sky/extendSurfaceCatalog.mjs`
- `ground.js`에 `setObserverSite`를 추가했다. 주석에 따르면 다음과 같다.
  - 하늘 밝기(태양 고도)는 지금 서 있는 천체를 기준으로 한다.
  - 금성처럼 자전이 느린 천체에서도 지구의 낮밤이 아니라, 그 천체에서 태양이 떠 있는지로 밝기를 정한다.
- `atlasSky.js`에 `atlasSurfacePosition`과 `pauseVisibleAtlas`를 추가했다.
- `skyBodies.js` 주석: Horizons 응답이 오기 전에도, 실패해도 성운·은하 라벨을 먼저 올린다.
- `public/sky/data/earth/places.json`을 수정했다(+179/−179).

## b991f94: 플라네타리움 5차 개선

- `atlasSky.js`에 `atlasObjectScreenPosition`과 `setAtlasZoomTarget`을 추가했다.
- 천구 `entry.js` 주석에 적힌 내용
  - 월별 blue-marble 텍스처가 없으면 엔진이 지구 평균색 1×1 대체 텍스처를 쓴다. 이 상태가 고착되면 달·화성에서 본 지구에 대륙이 보이지 않는다.
  - 그래서 관측용 지구 객체에 알베도를 직접 붙인다.
- 금성·수성 `places.json`을 수정했다(+1,991/−1,991, +608/−608).
- 천구 번들 `sky/bundle.mjs`, `ModeSwitch.vue`, `astronomicalBody.js`를 수정했다.
- mp3 2개를 추가하고 2개를 삭제했다.

## dd870df: 플라네타리움 6차 개선

- 천구 엔진의 표면 지명을 가져오는 `scripts/import-sky-surface-places.py`(336줄)를 추가했다. 음절 단위 음역 함수가 있다.
- `catalog/sqlite/surface.json`을 +8,248줄 수정했다. SQLite 파일도 수정했다.
- `surfacePlaces.js`에 `loadUniverseSurfacePlaces`를 추가했다.
- `skyCatalog.js`에 `constellationCenter`를 추가했다.
- `atlasSky.js`에 `atlasObjectWorldPosition`을 추가했다.
- 음원을 정리했다. m4a 16개를 추가하고 mp3 16개를 삭제했으며, 5개는 이름을 바꿨다.
- 별자리 그림 PNG 2개와 `NOTICE.md`를 수정했다.

## 9c7ebd2: 도감용 DB 추가

- 도감 DB 파일 `catalog/codex/*.sqlite3`를 추가했다. `.gitattributes`도 새로 추가했다.
- 나무위키 참조를 만드는 `scripts/build-namu-codex-reference.py`(230줄)를 추가했다. `build-codex-db.py`에 `add_namu_references`를 추가했다.
- `planetaryRings.js`를 +48/−8 수정했다.

## 65731a8: 도감 이미지 추가

- 도감 이미지 jpg 244개와 png 2개를 추가했다.
- ALLWISE 이미지 속성 `codex/image/allwise/properties.txt`를 추가했다.
- 도감 데이터를 추가했다.
  - `codexContent.json`(2,521줄), `codexImages.json`
  - `codexDescriptions.js`: `describeCodexEntry`
  - `codexSurvey.js`: 표면 이미지, 서베이 이미지, ALLWISE 출처 표기
- 화면 `components/CodexMedia.vue`를 추가했다.
- 스크립트 `scripts/export-codex-content.py`와 출처 목록 `catalog/codex/article-sources.json`을 추가했다.

## 8c37672: 도감 이미지 추가 2

- jpg 26개를 추가했다. `codexImages.json`을 +217줄 수정했다.
- 태양계 천체 설명창 `components/SolarBodyCallout.vue`를 추가했다.
- `viewMode.js`에 `chronicleTarget`을 추가했다.

## 2d79983: 도감 레이아웃 수정

- `planetaryRings.js`에 고리 그림자를 추가했다(`ringShadowGLSL`, `applyPlanetaryRingShadow`).
- `solarScene.js`, `AtlasCodex.vue`, `SolarCanvas.vue`, `SolarBodyCallout.vue`, `asteroidBelt.js`를 수정했다.

## 81347a4: 화면 전환 연출 향상

- 모드 쌍별 모션을 정의하는 `scene/modeMotion.js`를 추가했다.
- `viewTransitions.js`를 +196/−22 수정했다. 주석에 적힌 원칙은 다음과 같다.
  - 떠나는 화면은 새 화면의 연출이 끝날 때까지 남겨 둔다.
  - Universe로 돌아갈 때는 떠나는 화면이 직접 전환을 재생한다.
  - Planetarium의 천구는 별도 렌더러에서 같은 타이밍으로 유지하거나 숨긴다.

## ff988f0: 크로니클 - 아폴로 11 1차 개선

- 아폴로 11 장면 `scene/apolloMissionScene.js`(622줄)를 추가했다.
- 데이터를 추가했다.
  - `chronicle/apollo11.js`
  - `chronicle/apolloState.js`: 새턴 V 장면 높이, 발사 단계 단위, 지구 비행·아폴로 상태 샘플링
  - `chronicle/missionExperiences.js`
- 체험 화면 `components/MissionExperience.vue`와 타임라인 `utils/missionTimeline.js`를 추가했다. 테스트도 추가했다.
- glb 모델 2개와 라이선스 파일 `apollo11-devpilot-license.txt`를 추가했다.

## de7abf4: 플래너 1차 개선

- 플래너 백엔드에 대시보드를 추가했다.
  - `dashboard.py`(385줄): 배치, 실행, 일정 API, `build_router`
  - `dashboard_models.py`: `PlannerBatch`, `PlannerRun`, `PlannerCandidate`, `PlannerSchedule`, `PlannerScheduleItem`, `migrate_dashboard`
- 아스테리아 관련 모듈을 추가했다.
  - `asteria_batch.py`: 원격 배치 해석 요청, 제출, 확인
  - `asteria_turn.py`: 질문 선택, 해석
- 프론트에 `PlannerObservationSummary.vue`와 `PlannerSiteMap.vue`를 추가했다. `PlannerView.vue`를 +737/−411 수정했다.
- 테스트 `test_dashboard.py`를 추가했다.
- `.env.example` 두 곳을 수정했다.
- `PlannerView.vue` 주석: 서버가 상세 경로를 모르는 옛 버전이어도, 이미 받은 목록 항목으로 같은 정보를 보여 준다.

## af5e1c8: 플래너 2차 개선

- `PlannerView.vue`를 +420/−59 수정했다.
- `asteria_turn.py`에 천체 비교 질문 판정 `is_celestial_comparison`을 추가했다.
- `viewMode.js`에 `atlasOpenRequested`를 추가했다.
- `evaluator.py`, `PlannerSiteMap.vue`, `ChatDock.vue`를 수정했다.

## 3ee5f25: 아틀라스 및 아스테리아 애니메이션 추가

- 스프라이트 PNG 48개를 추가했다.
- `components/AsteriaSprite.vue`를 추가했다.
- `PlannerView.vue`, `ChatTurn.vue`, `ChatDock.vue`에 연결했다.

## 849bc97: 플래너 3차 개선

- `evaluator.py`에 달 사진 점수 `_moon_photo_score`와 연속 시간 구간 `_contiguous_windows`를 추가했다.
- 테스트 이름에 드러난 규칙
  - 예보가 없어도 박명 시간의 달 사진 후보를 유지한다.
  - 구름이 많은 경우는 점수와 별도로 표시한다.
- `PlannerView.vue`, `AsteriaSprite.vue`, `GroundView.vue`를 수정했다. PNG 2개를 추가했다.
