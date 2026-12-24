# 개발 기록 2026-11-25: 성단, 별자리 천체, 대표 성운, 설정 창

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `5c2f728` | 07:26 | 은하 성계 수정 | 3개 파일, +100/−11 |
| `c95e3e1` | 11:57 | 성단 추가 | 17개 파일, +148,895/−186 |
| `ad492f7` | 12:04 | 성간우주 스코프 바디피커 추가 | 2개 파일, +118/−12 |
| `4ac590f` | 14:14 | 조작감 개선, 별자리 천체 추가 | 16개 파일, +1,333/−112 |
| `f5e0d2f` | 15:40 | 대표 성운 추가 (게 성운, 말머리 성운, 개미 성운, 나선 성운) | 20개 파일, +949/−138 |
| `0c78884` | 17:49 | 성운 계층 구조 구현 (오리온자리 분자운 복합체) | 4개 파일, +334/−64 |
| `84be554` | 20:54 | 플라네타리움 별자리 디자인 개선 | 2개 파일, +281/−30 |
| `ea2c369` | 22:46 | 설정 버튼 추가 | 37개 파일, +754/−147 |
| `154cb11` | 23:55 | 모드 스위치 버튼에 애니메이션 추가 | 4개 파일, +232/−18 |

## 5c2f728: 은하 성계 수정

- `stellarSystemLayer.js`를 수정했다(+86/−7).
- 내비게이션 테스트에 11줄을 추가했다.

## c95e3e1: 성단 추가

- 성단 구성원 데이터 `data/clusterMembers.json`을 추가했다(147,724줄).
- `scene/clusterMotion.js`를 추가했다. 성단 운동을 만들고 갱신하며, 구성원을 회전시킨다.
- `scene/stellarCaption.js`를 추가했다. 항성 캡션을 만들고 바꾼다.
- `universeCatalog.js`에 `clusters`, `clusterById`를 추가했다.
- `galacticLandmarks.js`에 `createClusterModels`를 추가했다.
- `milkyWay.js`에 나선팔 강조 형상 `createArmHighlightGeometry`를 추가했다.
- `detailVisibility.js`에 `fadeLabelOpacity`를 추가했다.
- `nearbyLayer.js`를 크게 고쳤다(+497/−116). 내비게이션 테스트도 +285줄 늘었다.

## ad492f7: 성간우주 스코프 바디피커 추가

- 천체 선택기 `BodyPicker.vue`를 +116/−11 수정했다. 커밋 메시지에 따르면 성간 우주 범위의 선택을 추가한 것이다.

## 4ac590f: 조작감 개선, 별자리 천체 추가

- 별자리 천체 데이터 `data/constellationStars.json`(746줄)을 추가했다. `universeCatalog.js`에 `constellationStars`를 노출했다.
- `galacticLandmarks.js`에 이중 성단 처리를 추가했다.
  - 상수 `DOUBLE_CLUSTER_ID`
  - 두 성단 사이 거리, 갈라지는 거리 계산
  - 이중 성단 중 어느 쪽을 골랐는지 판단하는 `resolveDoubleClusterSelection`
  - 성단 전체를 볼 때의 최소 거리
- `nearbyLayer.js`(+245/−42), `BodyPicker.vue`, `skyCatalog.js`, `SolarCanvas.vue`를 수정했다.
- `public/sky`의 `.dat` 파일 2개를 수정했다.
- 내비게이션 테스트에 157줄을 추가했다.

## f5e0d2f: 대표 성운 추가

- 성운 목록 `data/nebulaCatalog.js`를 추가했다.
- 성운 볼륨 렌더링 `scene/nebulaVolume.js`(428줄)를 추가했다. 볼륨을 만드는 `createNebulaVolume`과 정리하는 `disposeNebulaVolume`이 있다.
- `skyCatalog.js`에 별자리 구성원 `skyConstellationMembers`와 `constellationFrame`을 추가했다.
- `atlasSky.js`에 `aimAtlas`를 추가했다.
- `ChatDock.vue`(+100/−69), `GroundView.vue`(+70/−31), `nearbyLayer.js`, `stellarSystemLayer.js`를 수정했다.
- `skyCatalog.test.js`를 수정했다.

## 0c78884: 성운 계층 구조 구현 (오리온자리 분자운 복합체)

- `nebulaCatalog.js`를 +67줄 수정했다.
- `nebulaVolume.js`를 +124줄 수정했다.
- `nearbyLayer.js`를 +110/−53 수정했다.
- `BodyPicker.vue`를 +33줄 수정했다.

## 84be554: 플라네타리움 별자리 디자인 개선

- `atlasSky.js`에 두 함수를 추가했다(+136).
  - `atlasStarScreenPosition`: 별의 화면 위치
  - `setAtlasConstellationStyle`: 별자리 스타일 설정
- `GroundView.vue`를 +145/−30 수정했다.

## ea2c369: 설정 버튼 추가

- 설정 창 `components/AppSettings.vue`(337줄)를 추가했다.
- 설정 데이터 `data/preferences.js`를 추가했다. 담긴 것은 다음과 같다.
  - 품질 프리셋 `qualityPresets`, `setQualityPreset`
  - 기본 키 배치 `defaultBindings`, `resetControls`
  - 렌더 픽셀 비율 `renderPixelRatio`
  - 사용자 LLM 키 `llmKey`와 요청 헤더 `llmRequestHeaders`
- 백엔드에서 LLM 키를 요청마다 받도록 했다.
  - `backend/rag/gms.py`와 `planner_backend/app/llm.py`에 `use_gms_key`를 추가했다.
  - `fastapi_app.py`의 `chat`, `chat_stream`과 플래너 `main.py`의 `post_message`를 수정했다.
- 그 밖의 수정: `App.vue`, `milkyWay.js`(별 텍스처, 은하 구름), `odysseyScene.js`, `solarScene.js`, `atlasSky.js`, `flightGamepad.js`.

## 154cb11: 모드 스위치 버튼에 애니메이션 추가

- `ModeSwitch.vue`를 +206/−15 수정했다.
- `solarScene.js`를 +24/−2 수정했다.
