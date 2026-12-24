# 개발 기록 2026-12-08: 종합 완성도 개선 1차, 제네시스 2·3차(다큐멘터리 형식)

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `118d3ab` | 12:47 | 종합적 완성도 개선 제 1차 | 114개 파일, +1,962/−404 |
| `da41168` | 17:09 | 제네시스 2차 개선 | 22개 파일, +2,693/−267 |
| `4b868b0` | 21:16 | 제네시스 3차 개선: 다큐멘터리 형식 오버홀 | 40개 파일, +3,867/−138 |

## 118d3ab: 종합적 완성도 개선 제 1차

- **크로니클**
  - 계획 문서 `docs/chronicle-plan.md`("크로니클 보강 계획")를 추가했다. 절은 현재 상태, 목표, 단계별 계획(0~4단계)이다.
  - 이야기 투어 `chronicle/tours.js`와 테스트를 추가했다. 주석: 낱개 임무를 하나의 흐름으로 엮는다. 임무가 끝나면 다음 임무로 넘어가며 한 줄을 보여 준다.
  - 발사 순간 녹음 2차 `chronicle/launchClipsArchive.js`와 mp3 42개를 추가했다. 녹음 파일 3개는 이름을 바꿨다.
  - `history.js`를 +567/−224, `stageAudio.js`를 +109/−9 수정했다. `audio/chronicle/NOTICE.md`에 113줄을 추가했다.
  - 상태 점검 스크립트 `scripts/chronicle-status.mjs`를 추가했다.
- **텍스처 디코딩 워커**
  - `scene/textureBitmaps.js`와 `scene/textureWorker.js`를 추가했다.
  - 주석에 적힌 이유: 8K 원본을 그대로 올리면 첫 프레임이 수백 ms 멈췄다(오디세이 `8k_earth_daymap` 약 530ms). 메인 스레드 `createImageBitmap`도 Chrome에서는 동기로 막는다(8K 한 장에 약 570ms).
- **그 밖**
  - `astronomicalBody.js`에 `BodyGroup`을 추가했다(+88/−28).
  - `viewMode.js`에 `groundCoversUniverse`를 추가했다.
  - 플래너 `dashboard.py`에 추천 경로(`RecommendedRoute`, `Recommendation`)를 추가했다.
  - 테스트: `tests/ui/buildFixture.js`를 추가하고 `zz.test.js`를 삭제했다. e2e `atlasModes.spec.js`를 수정했다.
  - `frontend/test-results-deployment/` 아래의 테스트 결과 파일이 커밋에 들어갔다.

## da41168: 제네시스 2차 개선

- 데이터와 계산을 추가했다.
  - `genesis/binaries.js`: 쌍성 진화 시나리오
  - `genesis/lessons.js`: 단계 설명과 용어집
  - `genesis/nucleosynthesis.js`: 원소 기원과 원소표
  - `utils/stellarExtras.js`: 에너지 흐름, 중성미자, 맥동, 광도 곡선, 생명가능지대
  - `utils/stellarInterior.js`
  - `scene/genesisCutaway.js`: 별 내부 단면
- 화면 컴포넌트 8개를 추가했다(`components/genesis/`). 주석에 적힌 역할은 다음과 같다.

  | 컴포넌트 | 역할 |
  |---|---|
  | `GenesisBinary` | 쌍성 진화 시나리오 카드 |
  | `GenesisDestiny` | 초기 질량에 따라 최후가 갈라지는 분기도 |
  | `GenesisElementsMini` | 지금 단계에서 만드는 원소를 켜는 미니 주기율표 |
  | `GenesisFuel` | 중심핵 연료 도넛과 일생 동안의 변화 띠 |
  | `GenesisInterior` | 단면 설명 카드: 버티는 힘, 에너지 흐름, 조성, 핵반응 |
  | `GenesisLifeBars` | 단계별 실제 시간 비율 막대 |
  | `GenesisRow` | 사이드패널의 접히는 줄 |
  | `GenesisTerm` | 용어 툴팁 |

- 테스트 3개를 추가했다: 부가 계산, 핵합성, 내부 구조.

## 4b868b0: 제네시스 3차 개선: 다큐멘터리 형식 오버홀

- 첫 화면 `GenesisAtlas.vue`를 추가했다. 주석에 따르면 다음과 같다.
  - 볼 이야기를 고르는 화면이다.
  - 배경은 왼쪽 위(우주의 시작)에서 오른쪽 아래(우주의 끝)로 팽창하는 우주다.
  - 좁은 화면에서는 위에서 아래로 지그재그로 바뀐다.
- 다큐멘터리 구성 데이터를 추가했다(`data/genesis/`).
  - `documentary.js`: 챕터 구성, 박자 길이
  - `stories.js`: 이야기, 구간, 투어 순서
  - `panels.js`: 행성·잔해 탭과 패널
  - `atlas.js`: 첫 화면 노드
  - 장면별 데이터: `cosmicDawn.js`, `cosmicEnd.js`, `galaxies.js`, `remnants.js`, `solarSystem.js`
- 장면 모듈을 추가했다: `genesisCosmos.js`, `genesisDisk.js`, `genesisFate.js`, `genesisGalaxy.js`, `genesisRemnant.js`.
- 컴포넌트 14개를 추가했다: Atlas, AtlasNode, AtlasThumb, Cosmos, DarkEnergy, DocViz, Fate, Galaxy, IdCard, PulsarSound, Remnant, RotationCurve, Solar, StoryPanels.
- 테스트 4개를 추가했다: 아틀라스, 다큐멘터리, 패널, 이야기.
