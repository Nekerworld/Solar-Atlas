# 개발 기록 2026-12-02: 위성 확장, 커볼계 이스터에그, 오디세이 1~7차, 성운 3차, 효과음

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `6f267ad` | 03:05 | 모든 알려진 위성 추가 | 28개 파일, +735/−28 |
| `548338c` | 03:17 | 코덱스 위성 업데이트 | 4개 파일, +30/−24 |
| `14fb5e5` | 08:09 | 커볼계 이스터에그 추가 | 22개 파일, +403/−55 |
| `fadfdee` | 10:37 | 오디세이 1차 개선 | 16개 파일, +1,419/−133 |
| `275cec4` | 11:13 | 오디세이 2차 개선 | 8개 파일, +580/−75 |
| `1f68f14` | 11:53 | 오디세이 3차 개선 (프린키피아 모드 추가) | 13개 파일, +1,491/−74 |
| `b9a5a57` | 14:37 | 오디세이 4차 개선 (프린키피아 모드 삭제 및 크루즈로의 통합) | 15개 파일, +774/−1,050 |
| `09c015d` | 16:24 | 오디세이 5차 개선 | 21개 파일, +44,507/−90 |
| `c1c6ac9` | 16:45 | 오디세이 6차 개선 | 10개 파일, +658/−32 |
| `2a91436` | 17:28 | 성운 모델링 3차 추가 | 46개 파일, +1,652 |
| `9685343` | 19:24 | 효과음 추가 | 41개 파일, +1,263/−28 |
| `6f80099` | 21:36 | 오디세이 7차 개선 | 55개 파일, +1,379/−15 |

## 6f267ad: 모든 알려진 위성 추가

- 외곽 위성 목록 `data/outerMoonCatalog.json`(434줄)을 추가했다.
- `bodyCatalog.js`에 `isNewGiantMoon`과 표시 프리셋 `VISIBILITY_PRESETS`를 추가했다. `store.js`에 `applyVisibilityPreset`을 추가했다.
- 위성 이미지 jpg 16개와 png 2개를 추가했다. `codexImages.json`을 +154줄 수정했다.
- `catalogExpansion.js`, `BodyPicker.vue`, `astronomicalBody.js`를 수정했다.

## 548338c: 코덱스 위성 업데이트

- `store.js`에 `canPlanObservation`과 `openPlannerFor`를 추가했다.
- `AtlasCodex.vue`, `atlasCodex.js`, `SolarBodyCallout.vue`를 수정했다.

## 14fb5e5: 커볼계 이스터에그 추가

- 커볼계 데이터 `data/kerbolSystem.js`를 추가했다. ID, 반경, 렌더 크기, 텍스처, 천체 목록이 있다.
- 연결한 곳
  - `universeCatalog.js`: `kerbolSystem`
  - `solarScene.js`: 커볼계 시간 배율 `kerbolTimeRate`
  - `stellarOrbits.js`: 기준 궤도 `buildReferenceOrbit`
- `stellarSystemLayer.js`(+195/−18)와 `AtlasCodex.vue`(+58/−13)를 수정했다.
- 이미지 9개를 추가하고 1개를 삭제했다.

## fadfdee: 오디세이 1차 개선

- 조종석 모델을 만드는 Blender 스크립트 `scripts/blender/build_atlas_v.py`(519줄)를 추가했다. glb 모델 1개도 추가했다.
- 조종석 콘셉트 문서 `docs/odyssey/cockpit-concept.html`과 PNG를 추가했다. 주석에 적힌 모니터 배치는 다음과 같다.
  - 1번 천체 정보: 왼쪽 바깥
  - 2번 속도·워프: 중앙 왼쪽
  - 4번 거리·고도: 중앙 오른쪽
  - 5번 음악: 오른쪽 바깥
  - 그 밖에 중앙 모니터 앞의 홀로그램
- `cockpit.js`를 +369/−47 수정했다.
- 현재 재생 정보 `data/nowPlaying.js`를 추가했다. 주석: 음악 플레이어 밖(조종석 화면 등)에서 읽는다.
- `preferences.js`에 `settingsRequests`를 추가했다.
- `.claude/launch.json`을 추가했다.

## 275cec4: 오디세이 2차 개선

- 유니버스 모드의 태양계 밖 천체를 비행 공간으로 옮기는 `scene/odyssey/deepSpace.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 커볼계는 발견하기 전까지 이름을 숨긴다.
  - 늘 띄우는 라벨은 이름 있는 무리뿐이다. 밀집 천체, Gaia, 외계행성계, 세페이드는 조준할 때만 이름이 보인다.
- `arcadeFlight.js`에 상수 `BOOST_SECONDS`와 `ORBIT_PERIOD_SECONDS`를 추가했다. 주석에 적힌 동작은 다음과 같다.
  - 부스터는 0%에서 시작해 `BOOST_SECONDS` 동안 점점 빨라진다.
  - 궤도 워프는 현재 고도에서 45초에 한 바퀴 도는 원궤도다.
  - 락온 중 조향을 놓으면 기수가 대상 쪽으로 돌아온다.
  - 행성·위성 표면 5 km 위에서 멈춘다.
- `cockpit.js` 주석: 조종석 안에서 고개를 돌린 만큼 카메라도 돈다.

## 1f68f14: 오디세이 3차 개선 (프린키피아 모드 추가)

- 추가한 파일

  | 파일 | 담은 것 |
  |---|---|
  | `flightMap.js` | 지도 뷰(M). 유니버스와 같은 궤도선 생성기, 부동 원점, 예측 궤도와 매뉴버 노드 |
  | `navball.js` | 내비볼 |
  | `orbitMechanics.js` | 궤도 전파, 궤도 요약, 궤적 예측 |
  | `principiaFlight.js` | 시간 워프 단계, 물리 워프 한도, SAS 모드 |
  | `warpStreaks.js` | 워프 줄무늬 |

- `odysseyScene.js`(+168)와 `cockpit.js`(+160)를 수정했다.

## b9a5a57: 오디세이 4차 개선 (프린키피아 모드 삭제 및 크루즈로의 통합)

- `navball.js`, `orbitMechanics.js`, `principiaFlight.js`를 삭제했다. `flightMap.js`를 −192줄 줄였다.
- 추가한 파일과 주석에 적힌 내용
  - `bodyAppearance.js`: 비행 화면과 지도가 함께 쓰는 천체 겉모습. 유니버스와 같은 표면 텍스처와 고리, 구형이 아닌 천체의 실제 모형, 실제 주기의 자전.
  - `reentryFlames.js`: 대기 재진입 불꽃. 열 정도(0~1)에 따라 세진다.
  - `terrainTile.js`: 가까워진 천체 표면을 높이 있는 지형 타일로 그린다. 실제 고도 자료가 없으면 텍스처 밝기와 잡음으로 가짜 지형을 만든다.
- `flightSpace.js`에 `WELL_MIN_SPEED`를 추가했다.

## 09c015d: 오디세이 5차 개선

- 고도 자료를 추가했다.
  - 변환 스크립트 `scripts/dem/convert_heightmaps.py`와 문서 `scripts/dem/README.md`("오디세이 지형 고도 자료")
  - 결과: `heightmaps.json`과 `.bin` 3개
  - 주석에 적힌 원본: 달(CGI Moon Kit ldem_4_uint), 화성(MGS MOLA MEGDR 4ppd), 지구(ETOPO 2022 60s)
- 구름층 `scene/odyssey/cloudLayer.js`를 추가했다. 주석: 대기 있는 천체로 내려갈 때 지나는 구름층이며, 층 안에서는 화면이 뿌옇게 덮인다.
- `arcadeFlight.js`에 `LANDING_RANGE`를 추가했다(+200/−3).
- `cockpit.js`(+202/−38)와 `odysseyScene.js`(+164)를 수정했다.

## c1c6ac9: 오디세이 6차 개선

- 탐사 기록부 `data/odysseyProgress.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 천체별 발견·근접·착륙·스캔과 완료한 미션을 이 브라우저에만 저장한다.
  - 착륙하면 근접과 발견도 한 것으로 친다.
- 탐사 콘텐츠 `scene/odyssey/odysseyMissions.js`를 추가했다.
  - 명소 착륙 미션: `LAND_RADIUS_KM` 안에 착륙하면 완료. 위경도는 `catalog/sqlite/surface.json`과 같은 값이다.
  - 현상 관측 지점
  - 천체 스캔 자료: 표면 중력, 온도, 대기 주성분, 하루 길이, 특징
- `odysseyScene.js`(+195)와 `OdysseyView.vue`(+181)를 수정했다.

## 2a91436: 성운 모델링 3차 추가

- 성운 22개의 결과(`layout.json`과 PNG 각 22개)를 추가했다.
  - 3c58, ag-carinae, cotton-candy, ctb1, egg, g292, kepler-snr, m1-67, mira-tail, n49, pa30
  - pistol, rcw58, rcw86, rotten-egg, sh2-308, sn1006, snr0509, soap-bubble, tycho, w49b, westbrook
- `nebulaBakeMeasurements.json`(+225)과 `bake_nebula_volumes.py`(+22)를 수정했다.

## 9685343: 효과음 추가

- 공용 효과음 엔진 `data/sound.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 파일 없이 Web Audio로 합성한다.
  - 모드마다 `registerSounds`로 등록하고 `playSound`로 낸다.
  - 버스 구성: 효과음·환경음 → 먹먹하게 하는 필터 → 출력
  - 브라우저 정책 때문에 사용자가 처음 누르거나 클릭한 뒤에야 소리가 난다.
  - UI 소리는 "UI 효과음"을 끄면 나지 않는다.
- 모드별 효과음을 추가했다.

  | 파일 | 주석에 적힌 내용 |
  |---|---|
  | `genesisSounds.js` | 별 상태에 따른 드론과 진화 단계 전환음 |
  | `missionSounds.js` | Chronicle·아폴로의 사건 종류별 소리 |
  | `sandboxSounds.js` | 질량에 따른 충돌음, 반발·파편화·포획 소리 |
  | `universeSounds.js` | 블랙홀 근접(`setBlackHoleNear`) |
  | `scene/odyssey/odysseyAudio.js` | 오디세이 오디오 |

- 같은 커밋에 성운 5개(carina, carina-finger, carina-keyhole, cygnus-x, mystic-mountain)의 `layout.json`과 `overview.png`가 들어갔다.

## 6f80099: 오디세이 7차 개선

- 함선 세 종(sparrow, tundra, orbiter)을 추가했다.
  - 형태 정의 `scene/odyssey/shipDesigns.js`. 주석: 아틀라스 5호 함선 세 종의 형태 정의(단위 m). 이 데이터로 격납고 미리보기와 Blender용 삼면도를 함께 만든다.
  - `shipModel.js`, `shipExterior.js`, `shipPreview.js`
  - 삼면도 생성기 `frontend/scripts/shipBlueprints.mjs`와 결과 `design/ships/`(SVG, JSON, PNG, `render_png.py`)
  - Blender 스크립트 `scripts/blender/build_ships.py`(502줄)
  - 모델: 함선별 `.glb`, `.blend`와 4방향 PNG(`public/assets/models/odyssey/ships/`)
- `build_atlas_v.py`를 +100줄 수정했다. `atlas-v.glb`도 수정했다.
- `OdysseyView.vue`(+86/−9)를 수정했다.
