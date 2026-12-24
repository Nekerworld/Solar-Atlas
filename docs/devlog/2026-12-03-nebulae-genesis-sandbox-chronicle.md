# 개발 기록 2026-12-03: 성운 4~6차, 오디세이 지형 최적화, 제네시스·샌드박스 1차, 크로니클 확장

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `eca7e56` | 00:21 | 용골자리 분자운 복합체 전체 모델링 추가 | 24개 파일, +509/−248 |
| `47eccc3` | 09:31 | 성운 모델링 4차 추가 | 8개 파일, +82/−14 |
| `cd68d15` | 09:34 | 오디세이 8차 개선: 최적화 | 9개 파일, +843/−226 |
| `635439f` | 09:34 | 성운 모델링 5차 추가 | 12개 파일, +306/−7 |
| `c63f398` | 09:56 | 디버그패널 강화 및 오디세이 최적화 | 9개 파일, +354/−29 |
| `1c28108` | 12:22 | 제네시스 1차 개선 | 7개 파일, +1,596/−245 |
| `27c875c` | 12:54 | 성운 모델링 6차 추가 | 13개 파일, +929/−11 |
| `a57af31` | 13:31 | 샌드박스 1차 개선 | 9개 파일, +1,232/−295 |
| `af61592` | 14:20 | 가이아 천체 추가 | 44개 파일, +2,011/−41 |
| `91b0cb3` | 15:30 | 코덱스 2차 개선 | 28개 파일, +234/−69 |
| `90c9201` | 15:52 | 크로니클 2차 개선 | 31개 파일, +2,897/−2,295 |

## eca7e56: 용골자리 분자운 복합체 전체 모델링 추가

- 스크립트 `scripts/bake_carina_complex.py`를 추가했다.
- 새 영역 3개(carina-cosmic-cliffs, carina-homunculus, carina-south)를 추가했다. 영역마다 `layout.json`과 PNG가 있다.
- 기존 용골자리 영역 4개(carina, carina-finger, carina-keyhole, mystic-mountain)의 결과를 다시 만들었다.
- `universeCatalog.js`(+48/−4), `nearbyLayer.js`, `bake_nebula_volumes.py`를 수정했다.

## 47eccc3: 성운 모델링 4차 추가

- 성운에 속한 별 데이터 `data/nebulaStars.js`를 추가했다.
- `universeCatalog.js`에 `boundNebulaStars`를 추가했다.
- `nearbyLayer.js`와 `BodyPicker.vue`를 수정했다.

## cd68d15: 오디세이 8차 개선: 최적화

- 지형 생성을 `scene/odyssey/terrain/` 아래 모듈 4개로 나눴다.
  - `cubeSphere.js`: 큐브스피어. 주석에 따르면 정육면체 6면을 구로 부풀린다. 패치마다 지형 메시 자료를 만드는 순수 함수이며 워커와 메인이 함께 쓴다. 패치 사이 틈은 치마(skirt) 정점으로 가린다.
  - `planetNoise.js`: simplex 잡음, 높이장 `createHeightField`
  - `terrainPresets.js`: 천체별 지형 프리셋
  - `terrain.worker.js`: 지형 워커
- `terrainTile.js`를 +342/−221 고쳤다.

## 635439f: 성운 모델링 5차 추가

- 지역 성운 스크립트 `scripts/bake_regional_nebulae.py`를 추가했다.
- 성운 4개(monoceros-loop, ngc2264, rho-ophiuchi, rosette)의 결과를 추가했다.

## c63f398: 디버그패널 강화 및 오디세이 최적화

- `debugMetrics.js`에 모드별 디버그 도구(`registerModeTools`, `readModeTools`)를 추가했다. 주석: 켜고 끄는 항목과 버튼으로 이루어진다.
- `odysseyScene.js`에 디버그 기능을 추가했다(+195). 주석에 적힌 기능은 다음과 같다.
  - 단계별 시간, 끄고 켜기, 순간이동, 벤치마크
  - 벤치마크는 정해진 경로를 자동으로 날며 구간마다 프레임 시간을 모은다.
  - 25 ms가 넘은 프레임을 기록한다.
- 주석에 적힌 최적화
  - `cockpit.js`: 조종석 조명을 주변광 하나와 방향광 하나로 줄였다.
  - `arcadeFlight.js`: 속도 한계를 몇 초에 걸쳐 고른 지면 높이로 잰다. 바로 아래 지면을 쓰면 속도가 오르내리기 때문이다.
- `terrainTile.js`에 `terrainDebug`를 추가했다.

## 1c28108: 제네시스 1차 개선

- 항성 진화 엔진 `utils/stellarTrack.js`(342줄)를 추가했다.
  - 태양 기준 상수, 단계 정보, 프리셋
  - ZAMS 광도·반경, 주계열 수명
  - 진화 트랙 생성, 샘플링, 잔해 판정
  - 흑체 색, 연도·물리량 표시
- 시각 효과 `scene/genesisEffects.js`(328줄)를 추가했다. 주석에 적힌 효과는 다음과 같다.
  - 별 표면: 쌀알무늬, 맥동, 흑점
  - 먼지·항성풍 껍질
  - 껍질형 성운(행성상 성운, 초신성 잔해)
  - 펄서 빔, 블랙홀(강착원반, 광자 고리)
  - 별의 탄생: 분자운 붕괴 → 회전 원반 → 고리와 미행성. GPU 입자로 그린다.
  - 원시별 먼지 껍질과 쌍극 제트
- 화면 `components/genesis/GenesisHrChart.vue`(HR도)와 `GenesisTimeline.vue`를 추가했다.
- `GenesisView.vue`(+443/−158)와 `genesisScene.js`(+281/−85)를 수정했다.

## 27c875c: 성운 모델링 6차 추가

- 복합체 스크립트 `scripts/bake_complexes.py`를 추가했다.
- 성운 4개(cygnus-loop, eagle, w3-w4-w5, w4-heart)의 결과를 추가했다.

## a57af31: 샌드박스 1차 개선

- 궤도 계산 `scene/sandbox/orbit.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 주천체는 자신보다 무겁고 가속도 기여가 가장 큰 천체다.
  - 접촉 궤도 요소(AU, 년)를 구한다. 장반경이 음수면 쌍곡선(탈출)이다.
  - 힐 반경
- Genesis와 Sandbox를 서로 연결했다.
  - `viewMode.js`에 `genesisTarget`과 `sandboxStarTarget`을 추가했다.
  - 주석: Sandbox → Genesis는 "이 별의 일생 보기", Genesis → Sandbox는 "이 별로 중력 실험"이다. 둘 다 질량, 금속량, 나이를 넘긴다.
- `presets.js`에 실험실 별(`setLabStar`, `labStarFrame`)과 시나리오별 질문 카드(`guides`)를 추가했다.
- `scene.js` 주석에 적힌 표시 요소
  - 이름이 알려진 천체에는 실제 지도 텍스처를 입힌다.
  - 중력 우물 격자
  - 선택 천체의 궤도 타원, 힐 구, 로슈 한계, 항성 생명가능지대
- `SandboxView.vue`를 +698/−259 수정했다.

## af61592: 가이아 천체 추가

- 커밋 메시지는 가이아 천체 추가다.
  - `catalog/sqlite/compact.json`(+55/−3)과 SQLite 파일 2개를 수정했다.
  - `codexDescriptions.js`와 `export-codex-catalog.mjs`를 수정했다.
- 같은 커밋에 크로니클 임무 확장이 대부분 들어 있다.
  - 임무 궤적 JSON 23개(`public/data/chronicle/missions/`). 예: artemis-1, cassini-huygens, jwst, new-horizons-pluto, danuri
  - 궤적 스크립트 `scripts/bake_chronicle_trajectories.py`
  - 임무 데이터 `chronicle/expansion.js`. 주석: 추가 임무 35개의 개요, 계보, 3D 무대.
  - 무대 정의 `chronicle/stages.js`. 주석에 따르면 임무 하나가 그래프 노드 하나이자 3D 무대 하나다. 챕터 엔진은 `deep`, `launch`, `cislunar`, `experience`가 있다.
  - 우주선 모형 `scene/chronicle/models.js`: 절차적 로켓·캡슐·정거장과 GLB 탐사선
  - 합성 궤적 `scene/chronicle/synthetic.js`
  - 그래프 배치 `utils/chronicleGraph.js`, 임무 시계 `utils/missionClock.js`
  - 테스트 4개: 카탈로그, 그래프, 임무 시계, 합성 궤적

## 91b0cb3: 코덱스 2차 개선

- 도감 이미지 webp 26개를 추가했다.
- `codexImages.json`(+214/−65)과 `AtlasCodex.vue`를 수정했다.

## 90c9201: 크로니클 2차 개선

- 크로니클 구조를 바꿨다.
  - 삭제한 것: 아폴로 11 전용 체험(`MissionExperience.vue`, `apolloMissionScene.js`, `apollo11.js`, `apolloState.js`, `missionExperiences.js`), `chronicleScene.js`, `chronicleTrajectory.js`, `missionTimeline.js`, `groups.js`, 해당 테스트, glb 2개와 라이선스 txt
  - `ChronicleView.vue`를 −624줄 줄였다.
- 추가한 것
  - `components/chronicle/ChronicleGraph.vue`: 주석 "임무를 시간순 git graph로 가로 배치한다"
  - `components/chronicle/MissionStage.vue`: 임무 하나의 전체 화면 3D 재현. 챕터 가중 타임라인, 자동·자유 카메라
  - `scene/chronicle/stageScene.js`(1,224줄)
  - `scene/chronicle/paths.js`: 발사·지구–달 경로 계획
  - `chronicle/events.js`: 사건 중심 챕터 도우미 `ev`, `skip`
  - `chronicle/prelude.js`: 주석 "발사 장면이 없던 임무에 발사대 → 지구 궤도 진입 구간을 붙인다"
  - 테스트 2개: 사건, 경로
- `events.js` 주석: 기본 사건 창 길이의 2배를 넘으면 데이터 검사에서 실패한다.
- `models.js`에 발사 단지 `buildLaunchComplex`를 추가했다. `viewMode.js`에 `chromeHidden`을 추가했다.
