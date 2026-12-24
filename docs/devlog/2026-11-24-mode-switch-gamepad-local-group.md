# 개발 기록 2026-11-24: 모드 스위치, 게임패드 비행, 국부 은하군·우리은하

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드 주석에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `51b0cf3` | 01:31 | 모드 스위치 버튼 추가 | 15개 파일, +545/−72 |
| `c27cd86` | 07:30 | 게임패드 추가 (테스트 필요) | 11개 파일, +899/−5 |
| `687bef8` | 22:27 | 국부 은하군 추가 | 23개 파일, +3,625/−59 |
| `4bee0d9` | 23:23 | 우리은하 구현 | 11개 파일, +778/−55 |

## 51b0cf3: 모드 스위치 버튼 추가

- 새 컴포넌트를 추가했다.
  - `ModeSwitch.vue`: 모드 전환 버튼
  - `ModePreparationNotice.vue`: 모드를 준비하는 동안의 안내
- `data/modePreparation.js`를 추가했다. 함수는 `prepareMode`, `modeIsReady`, `modeStatus`, `backgroundModes`다.
- `views/OdysseyView.vue`를 처음 추가했다(12줄). `viewMode.js`에 `openOdyssey`를 추가했다.
- `viewTransitions.js`에 `enterMode`, `leaveOdyssey`, `modeTransitionMs`를 추가했다.
- 주석에 적힌 천구 준비 방식
  - Universe가 열린 뒤 뒤쪽 레이어에서 천구를 준비한다. 첫 프레임이 그려지면 iframe을 숨긴다.
  - 준비하는 동안에도 실제 크기로 그린다. 그래야 브라우저가 구름 준비에 필요한 프레임을 건너뛰지 않는다.
  - 구름은 진입한 뒤 렌더링할 때 준비한다.
- 수정한 파일: `App.vue`(+91/−8), `SolarView.vue`, `GroundView.vue`, `atlasSky.js`, `sky/entry.js`.

## c27cd86: 게임패드 추가 (테스트 필요)

- 오디세이 비행 장면 모듈 6개를 `scene/odyssey/`에 추가했다.

  | 파일 | 담은 것 |
  |---|---|
  | `odysseyScene.js` | 장면 시작 `startOdysseyScene` |
  | `arcadeFlight.js` | 비행 조작. 순항·부스트 속도, 워프 누름 시간 상수 |
  | `flightGamepad.js` | 게임패드 입력 `readFlightGamepad` |
  | `flightSpace.js` | 비행 공간. 지구 반경, 저궤도 고도 상수 |
  | `cockpit.js` | 조종석 |
  | `warpNavigation.js` | 목표 워프 `planTargetWarp` |

- `OdysseyView.vue`를 175줄 늘렸다. `solarScene.js`, `SolarCanvas.vue`도 연결했다.
- 커밋 메시지에 "테스트 필요"라고 적혀 있다.

## 687bef8: 국부 은하군 추가

- **데이터**
  - `galacticStars.json`, `nearbySystems.json`, `stellarMembers.json`
  - `universeCatalog.js`: 태양계·근처 우주 ID, 근처 항성계 검색, 적도 좌표 변환, 관측 거리 표시
- **장면**
  - `milkyWay.js`: 은하 반경, 태양의 은하 중심 거리, 나선팔 추정, 은하 성운 구름
  - `galacticLandmarks.js`: 안드로메다 등 은하 표지
  - `nearbyLayer.js`: `NearbyLayer`
  - `stellarSystemLayer.js`: 항성계 진입 거리, `StellarSystemLayer`
- **이동**
  - `viewTransitions.js`에 `playSpaceZoom`을 추가했다.
  - `viewMode.js`에 `universeNavigationLocked`, `finishUniverseReturn`을 추가했다.
  - `solarScene.js`를 +256줄 수정했다. `BodyPicker`, `ZoomControl`, `zoomScale`도 수정했다.
- **테스트**: `tests/unit/universeNavigation.test.js`를 추가했다(315줄).
- 주석에 적힌 이름 규칙: 고유 이름 뒤에 "계"를 붙이지 않는다. 태양계만 "태양계"로 둔다.

## 4bee0d9: 우리은하 구현

- 추가한 파일
  - `data/observedStellarOrbits.js`: 관측된 쌍성 궤도
  - `data/stellarNames.js`: 항성·항성계의 한국어 이름과 별칭
  - `scene/stellarOrbits.js`: 항성 궤도를 만들고 갱신
- `nearbyLayer.js`(+140/−23), `stellarSystemLayer.js`, `stellarMembers.json`을 수정했다.
- `universeNavigation.test.js`에 150줄을 추가했다.
