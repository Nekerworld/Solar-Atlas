# 개발 기록 2026-12-07: 크로니클 8~10차, 샌드박스 2~4차, 최적화 1·2차

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `9ddde47` | 01:56 | 크로니클 8차 개선 | 192개 파일, +4,011/−565 |
| `237b6db` | 06:55 | 크로니클 9차 개선 | 82개 파일, +13,986/−296 |
| `0e346e3` | 07:12 | 최적화 1차 개선 | 6개 파일, +227/−46 |
| `5fb5d77` | 11:29 | 샌드박스 2차 개선 | 20개 파일, +2,022/−477 |
| `3901fba` | 13:40 | 크로니클 10차 개선 | 17개 파일, +857/−134 |
| `4ad9b3d` | 15:20 | 샌드박스 3차 개선 | 10개 파일, +1,495/−155 |
| `60be2eb` | 16:33 | 최적화 2차 개선 | 14개 파일, +202/−66 |
| `f79984f` | 19:41 | 샌드박스 4차 개선 | 30개 파일, +1,051/−270 |

## 9ddde47: 크로니클 8차 개선

- 크로니클 임무를 백엔드 DB로 옮겼다.
  - `api/chronicle_views.py`: `missions`, `mission`
  - 관리 명령 `seed_chronicle`
  - 마이그레이션 `api/0006_chroniclecatalogversion_chroniclemission_and_more`
- 프론트 `chronicle/missionRuntime.js`를 추가했다. 주석: 무대 챕터를 사건 목록으로도 써서 검색과 상세 패널에 쓴다.
- 장면 모듈을 추가했다.

  | 파일 | 주석·식별자에 드러난 내용 |
  |---|---|
  | `hangarSeparation.js` | 격납고 "단 분리 보기". 부스터 → 1단 → 페어링·탈출탑 → 위 단 순서로 떨어진다 |
  | `launchEffects.js` | 상승 비행운과 음속 돌파 응결 원뿔 |
  | `launchPayloadModels.js` | 발사 탑재체 모형. MER 진입 외피 포함 |
  | `falconRecoveryRig.js`, `recoveryOcean.js` | 팰컨 회수 장비와 회수 해역 |
  | `surfaceRegions.js` | 표면 영역 판정(GLSL과 JS). 테스트 포함 |

- 교신 녹음을 추가했다. mp3 30개와 `public/audio/chronicle/NOTICE.md`("교신 녹음 출처")다. 문서 절은 다음과 같다.
  - 무인 임무 관제실 음성(NASA 중계 영상 발췌)
  - 유인 임무 기록 음성(유튜브 아카이브 발췌, 원본은 NASA 기록)
  - 발사 순간 녹음(유튜브 발췌, 원본은 NASA·JPL·ULA 중계)
- `stageAudio.js`를 +697/−50 수정했다.
- `views/useGroundTime.js`를 추가하고 `GroundView.vue`를 −135줄 줄였다.
- 공통 UI 처리를 바꿨다.
  - `App.vue` 주석: Esc로 꺼내 보인 동안(chromePeek)은 숨은 화면 위에 공통 UI를 띄운다.
  - `AppSettings.vue` 주석: 설정 창을 일반 dialog로 열어, 공통 UI(모드 전환·음악·도감)를 같은 층에서 쓸 수 있게 한다.
- jpg 88개와 glb 6개를 추가했다.

## 237b6db: 크로니클 9차 개선

- 귀환 착륙 장면을 추가했다.
  - `chronicle/touchdowns.js`. 주석에 따르면 착륙 종류는 runway(왕복선 활공 착륙), chute(낙하산 강하), ship(스타십 플립 착수)이고, 바다 착수와 역추진 여부도 담는다.
  - `scene/chronicle/landingScene.js`. 주석: 실제 모형을 착륙지에 실제 크기로 놓고 접지 시각 기준으로 움직인다. 물보라, 역추진 연기, 불빛 입자가 있다.
  - 기상 구름 `scene/chronicle/weatherClouds.js`
- 교신 아카이브 `chronicle/radioArchive.js`를 추가했다. mp3 8개와 `public/audio/chronicle/LICENSE.md`도 추가했다.
- 모형 작업 지시 문서 `docs/codex/chronicle-landing-models.md`("Codex 작업 지시: 크로니클 '지구 귀환·착륙' 애니메이션용 3D 모델 보강")를 추가했다.
- 모형 출처 `SOURCE.json` 여러 개를 크게 늘렸다. 예: `columbia_sts1`(+1,328), `shuttle-atlantis`(+1,327).
- 백엔드 RAG에 모듈 2개를 추가했다.
  - `rag/domain_evidence.py`: 근거, 아틀라스 근거, 뜨고 지는 시각 근거
  - `rag/source_routing.py`: 행성 카탈로그, 아카이브 대상, 경로 선택
- `modeLinks.js`에 `skyPickRequest`를 추가했다.

## 0e346e3: 최적화 1차 개선

- `spacecraftModel.js`에 화면 크기 LOD를 추가했다(+114). 주석: 모델이 작게 보일 때는 정점을 격자 칸에 모아 합친 단일 메시(드로우콜 1회)로 그린다.
- `MissionStage.vue` 주석: 화면 UI는 초당 약 15번만 갱신한다. 매 프레임 갱신하면 컴포넌트 전체가 다시 그려져 쓰레기가 쌓이고, 주기적인 GC로 프레임이 끊겼다.
- `asteroidBelt.js` 주석: 소행성 입자를 정이십면체(20면)로 그린다. 구 8×6은 80면이다.
- `stageGeo.js` 주석: 모형 크기는 구성이 바뀔 때만 잰다. 전에는 잴 수 없는 모형이면 매 프레임 다시 쟀다.

## 5fb5d77: 샌드박스 2차 개선

- 작업 지시 문서 `docs/codex/sandbox-ux-overhaul.md`("Codex 작업 지시: Sandbox 모드 UX 개편")를 추가했다.
- `SandboxView.vue`(+965/−440)를 컴포넌트 11개로 나눴다(`components/sandbox/`): AddDrawer, Dialog, HistoryGraphs, Inspector, Report, ScenarioPicker, SettingsDialog, Shelf, TimeBar, TopBar, ViewMenu.
- 카드 선반 카탈로그 `data/sandbox/cards.js`를 추가했다.
  - 주석에 적힌 원자료: NASA 행성 팩트시트, JPL 위성 물리량
  - "위성 추가"에 쓰는 행성별 실제 주요 위성 목록
- `presets.js` 주석에 적힌 내용
  - 태양계 프리셋은 JPL "Keplerian Elements for Approximate Positions"의 J2000 평균 궤도 요소로 만든다.
  - 입자끼리만 큰 완화 길이를 쓰고, 실제 천체 사이는 15 km 수준으로 둔다.
- `viewMode.js`에 `escapeInterceptors`를 추가했다. `AppSettings.vue` 주석: 화면 쪽에 취소할 것이 남아 있으면 그쪽이 먼저 Esc를 쓴다.

## 3901fba: 크로니클 10차 개선

- `scene/chronicle/shuttleVisuals.js`를 추가했다. 화물칸 열림, 왕복선 표식, 허블 태양전지판이 있다.
- 방문선 처리를 늘렸다.
  - `visits.js`에 `visitLaunchOf`를 추가했다. 주석: 방문선의 실제 지상 발사를 그린다. 단 구성은 셔틀, 소유즈, 프로톤, 새턴 IB, 아틀라스-아제나, 창정 5B다.
  - `touchdowns.js`에 `VISIT_TOUCHDOWNS`를 추가했다. 방문선마다 귀환 착륙 챕터를 접지 시각에 맞춰 넣는다.
- `stageAudio.js` 주석에 적힌 내용
  - 무선 관제가 없던 시대의 임무(1926 고다드)는 카운트다운·교신 연출을 하지 않는다.
  - 관제 음성이 나오는 동안 배경음악을 35%로 낮춘다.
- `MissionStage.vue` 주석: 방문선 카운트다운 언어는 발사장 기준(미국 동부, 중국, 그 밖은 러시아)이다.
- `stageGeo.js`를 +325/−55 수정했다.

## 4ad9b3d: 샌드박스 3차 개선

- 연출 모듈 3개를 추가했다.
  - `gasStream.js`: 가스 행성의 로슈 엽 넘침. 주석에 따르면 강착 원반, L1에서 나오는 가스 줄기, L2 유출로 이루어진다.
  - `impactEffects.js`: 충돌 효과와 충돌 표면 패치
  - `ringEffects.js`: 고리
- `orbit.js`에 라그랑주점 `lagrangePoints`를 추가했다. `physics.js`에 `isGasGiant`를 추가했다.
- `scene.js`(+332/−26), `SandboxView.vue`, `physics.js`(+135/−22)를 수정했다.

## 60be2eb: 최적화 2차 개선

- `scene/modeReady.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 셰이더를 컴파일하는 3D 화면이 첫 프레임을 그렸는지 알리는 신호다.
  - 전환 연출은 이 신호를 기다렸다가 시작한다.
  - 함께 돌리면 연출이 통째로 씹혔다(샌드박스 진입 시 약 1초).
- `impactEffects.js` 주석
  - 충돌 섬광 조명은 처음부터 2개를 두고 돌려 쓴다.
  - 전에는 충돌마다 PointLight를 더하고 빼서, 셰이더를 다시 컴파일하느라 1~2초씩 멈췄다.
- 샌드박스 `scene.js` 주석: 행성 텍스처를 별도 스레드(`createImageBitmap`)에서 2K로 줄여 디코딩하고 모듈에 보관한다. 전에는 진입할 때마다 합계 약 1.1초 멈췄다.

## f79984f: 샌드박스 4차 개선

- 샌드박스 모듈 5개를 추가했다.
  - `collisionTheater.js`: 충돌 연출. 주석에 따르면 실제 SPH가 아니라, 충돌 종류별로 알려진 모습을 따라 그린다. 종류는 암석↔암석, 가스↔가스, 가스↔암석, 항성↔행성, 항성↔항성이다.
  - `extrapolate.js`: 케플러 궤도 외삽
  - `format.js`: 질량·주기·반경 표시
  - `placementMath.js`: 배치 계산. 힐 범위, 궤도 속도, 발사 속도, 라그랑주점 맞춤
  - `planetTextures.js`
- 테스트 쪽을 바꿨다.
  - `tests/setup/atlasCatalog.js`, `sandboxStaging.test.js`, `zz.test.js`를 추가했다.
  - `vitest.config.js`와 `universeNavigation.test.js`를 수정했다.
- RAG 색인 스크립트 `scripts/build-rag-index.py`를 추가했다.
- `backend/config/settings.py`(+35/−9)와 `backend/fastapi_app.py`를 수정했다.
- `SandboxView.vue`를 −141줄 줄였다.
