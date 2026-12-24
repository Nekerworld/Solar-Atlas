# 개발 기록 2026-12-04: 크로니클 3~7차, 발사체 격납고, 모드 간 연계, 이스터에그 1차

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `a3eee66` | 04:14 | 크로니클 3차 개선 | 877개 파일, +12,250/−1,136 |
| `f6bded2` | 04:58 | 크로니클 4차 개선 | 137개 파일, +1,449/−65 |
| `1c28c16` | 08:42 | 크로니클 5차 개선 | 174개 파일, +1,812/−188 |
| `47ba2c8` | 09:47 | 크로니클 6차 개선 | 26개 파일, +144/−35 |
| `07b2c31` | 10:23 | 음악 파일 용량 감소 | 104개 파일, +65/−65 |
| `a1e4566` | 17:57 | 크로니클 7차 개선 | 225개 파일, +6,183/−1,942 |
| `86c084f` | 20:17 | 모드 간 연계 강화 | 20개 파일, +708/−18 |
| `a751f6d` | 23:26 | 이스터에그 1차 추가 | 69개 파일, +2,296/−342 |

## a3eee66: 크로니클 3차 개선

- 임무 데이터를 다시 짰다.
  - 삭제: `expansion.js`(−655), `stages.js`(−270)
  - `history.js`를 +4,346/−68 수정했다.
- 추가한 데이터
  - `chronicle/flightHardware.js`: 비행 하드웨어
  - `chronicle/milestones.js`: 우주사 사건. 주석에 따르면 임무는 아니지만 흐름을 바꾼 사건들이며, 첫 화면에 툴팁으로만 보여 준다(3D 재현 없음). 사건은 이 파일 하나에서 관리하고, 임무는 `history.js`에서 관리한다.
- 추가한 모형 로더: `bakedMissionAssets.js`, `bakedModelViews.js`(미르 조립 포함), `modelAssets.js`(ISS 연대기 포함)
- 에셋을 추가했다: glb 133개, 모형 출처 `*.SOURCE.json` 등 json 136개, 사진 jpg 569개, svg 18개, png 4개.
- `ChronicleGraph.vue`를 +436/−46 수정했다. 주석에 적힌 첫 화면 구성은 다음과 같다.
  - 국가 스윔레인 위에 시대 구간과 우주 경쟁의 "최초" 기록을 겹친다.
  - 임무와 발사체는 레인이 아니라 노드 색과 필터로 구분한다.
  - 합동 임무는 참여국 레인을 세로로 잇는 막대로 보여 준다.
- `App.vue` 주석: 아틀라스 챗봇은 유니버스, 플라네타리움, 크로니클 첫 화면에만 둔다. 플래너는 아스테리아 챗봇을 쓴다.

## f6bded2: 크로니클 4차 개선

- 궤도 방문 장면 `chronicle/visits.js`를 추가했다. 주석: 다른 우주선이 다가와 도킹하거나, 모듈을 싣고 와 정거장에 붙이는 챕터. 방문선 종류는 shuttle, soyuz, progress, dragon, csm, agena다.
- 궤도 예측 `scene/chronicle/conic.js`를 추가했다. 주석: "KSP식 궤도 예측". 현재 위치와 속도만으로 케플러 원뿔곡선 전체를 구하며, 탈출과 충돌을 판정한다.
- `bakedMissionAssets.js`에 `launcherLayout`을 추가했다.
- glb 64개와 json 64개를 추가했다. 테스트 `chronicleLaunchers.test.js`를 추가했다.

## 1c28c16: 크로니클 5차 개선

- 발사체 격납고 `components/chronicle/LauncherHangar.vue`를 추가했다. 주석에 따르면 다음과 같다.
  - 타임라인 대신 실제 발사체 모형을 돌려 본다. 발사체마다 계열, 계획, 임무, 발사 기록, 링크를 모은다.
  - 유튜브 영상은 검증된 목록(공식·기록 채널)을 먼저 찾고, 그다음 임무 데이터의 링크를 찾는다.
  - 민간 발사체는 "회사 (나라)"로 적는다.
- 데이터를 추가했다.
  - `blurbs.js`: 임무 소개
  - `exploration.js`: 천체·장소별 임무
  - `stageAudio.js`: 녹음 목록. mp3 5개도 추가했다.
  - `videos.js`: 임무 영상
  - `scene/chronicle/hangarLauncherAssets.js`
- glb 28개를 추가했다.
- `atlasCodex.js`에 `createCodexInSlices`를 추가했다.
- `chronicleGraph.js`에 `NATIONAL_FIRSTS`를 추가했다.

## 47ba2c8: 크로니클 6차 개선

- `exploration.js`에 `firstMission`을 추가했다. 주석: 콜아웃의 "최초 탐사 순간"은 지구는 첫 유인 비행, 달은 첫 유인 착륙, 나머지는 가장 이른 탐사 임무다.
- `paths.js` 주석에 적힌 발사 궤적
  - 연소 구간: 높이 ∝ t², 거리 ∝ t³
  - 연소가 끝나면 탄도 비행
- `stageScene.js` 주석: 전용 비행 모형이 없으면 격납고 전시 모형으로 난다. 절차 생성 로켓은 마지막 대안이다.

## 07b2c31: 음악 파일 용량 감소

- mp3 39개와 m4a 25개를 삭제하고 m4a 39개를 추가했다. 4개는 이름을 바꿨다.
- `MusicPlayer.vue`의 경로 65줄을 바꿨다.

## a1e4566: 크로니클 7차 개선

- 크로니클 무대 코드를 나눴다. `stageScene.js`가 +51/−1,566으로 줄었고, 다음 모듈이 새로 생겼다.

  | 파일 | 담은 것 |
  |---|---|
  | `stageData.js`, `stageShared.js` | 무대 데이터와 공용 부분 |
  | `stageGeo.js`, `stageHelio.js`, `stageWindow.js` | 장면 종류별 무대 |
  | `stageLabels.js` | 라벨 |
  | `plumeStyles.js` | 추진제별 배기 화염, 고도에 따른 변화 |
  | `launchClouds.js` | 비행운, 증기 원뿔 |
  | `groundShadows.js` | 지면 그림자 |
  | `payloadDeployment.js` | 탑재체 분리 |
  | `satellites.js` | 위성 |

- 표면 지명과 임무를 연결했다.
  - `components/PlaceMissionCallout.vue`와 `data/placeCallout.js`를 추가했다.
  - 주석: 지구 기지는 "N개 임무"(타임라인에서 강조), 그 밖의 지명은 임무마다 "보러가기"(임무 무대 열기)로 간다.
- 타임라인 배경 `components/chronicle/TimelineSky.vue`를 추가했다. 주석: 패럴랙스 별과 가끔 지나가는 별똥별. 동작 줄이기 설정이면 별똥별을 끈다.
- 성능 보고서 `docs/performance-report.md`("Solar Atlas 성능 최적화 보고서")를 추가했다. 우선순위 요약, 빌드·번들 측정값, 크로니클 임무 무대 항목이 있다.
- `MissionStage.vue`(+474), `LoadingScreen.vue`(+183), `loadingLogo.worker.js`를 수정했다.
- glb 128개, json 39개, jpg 14개, mp3 2개를 추가했다.

## 86c084f: 모드 간 연계 강화

- 모드 사이 이동 규격 `data/handoff.js`를 추가했다. 주석에 따르면 다음과 같다.
  - `openMode(mode, handoff)`로 다음 모드에 값을 맡기고, 그 모드가 `consumeHandoff(mode)`로 한 번 꺼내 쓴다.
  - 출발 모드 정보가 있으면 도착 모드에 "← 이전 모드로" 칩이 뜬다.
- 모드 연결 `data/modeLinks.js`를 추가했다: 발사 순간의 하늘, 별의 일생, 임무 비행, 장소의 역사.
- `data/missionRoutes.js`를 추가했다. 주석: 크로니클 → 오디세이 "이 임무 직접 날아보기"로, 임무가 실제로 지난 경유지를 따라간다.
- `data/stellarLives.js`를 추가했다.
- 라이카 이스터에그를 추가했다.
  - `data/laikaEgg.js`, `components/LaikaAnimation.vue`
  - 주석: 로딩 끝 연출에서 2% 확률로, 우주 헬멧을 쓴 도트 라이카가 무지개 꼬리를 남기며 화면을 가로지른다. 주소에 `?egg=laika`를 붙이면 항상 나온다.

## a751f6d: 이스터에그 1차 추가

- 이스터에그를 `data/easterEggs.js` 하나로 모았다. `laikaEgg.js`와 `surfaceEasterEggs.js`는 삭제했다.
- `easterEggs.js`의 식별자에 드러난 이스터에그: lunarMonolith, laika, claude, codex, ares, borg, deathStar, enterprise, heartOfGold, hermes, lGate, massRelay, sandworm, spaceCore, teapot, tyanki
- 추가한 화면과 장면
  - `MultivacConsole.vue`: 주석에 따르면 질문을 고를 때마다 컴퓨터가 다음 세대로 바뀌고, 모든 질문을 마치면 화면이 하얘지며 "빛이 있으라"가 나온다.
  - `TardisModel.vue`
  - `DebugEggMenu.vue`: 디버그 모드 전용. 바디피커에 "이스터에그" 분류를 두고, 발견 여부와 발견·되돌리기 버튼을 보여 준다.
  - `scene/odyssey/eggAnchors.js`, `scene/eggModelResources.js`
  - `data/musicDuck.js`
- 효과음 `public/audio/eggs/`(flac, wav, `NOTICE.md` "이스터에그 효과음")를 추가했다.
- glb 16개, webp 17개, jpg 1개를 추가했다.
- `LoadingScreen.vue`를 −120줄 줄였다. `AtlasCodex.vue`(+82)와 `GroundView.vue`(+59)를 수정했다.
