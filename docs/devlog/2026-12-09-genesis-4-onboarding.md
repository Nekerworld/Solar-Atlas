# 개발 기록 2026-12-09: 제네시스 4차, 팀 온보딩 문서

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `cf3be3c` | 15:47 | 제네시스 4차 개선 | 38개 파일, +3,159/−354 |
| `a0b5aec` | 17:51 | 온보딩 가이드라인 추가 | 29개 파일, +1,147 |

## cf3be3c: 제네시스 4차 개선

- 먼 미래 이야기를 추가했다.
  - `data/genesis/farFuture.js`: 제목, 철 한계, 먼 미래 나이, 챕터 생성
  - `scene/genesisFar.js`: 핵자 셰이더와 핵자 배치
  - `components/genesis/GenesisFarViz.vue`
  - 테스트 `genesisFarFuture.test.js`
- 미시 장면을 추가했다.
  - `scene/genesisMicro.js`
  - `scene/genesisNeutronMicro.js`: 중성자별 미시
  - `scene/genesisSupernova.js`: 초신성 모드
- 쌍성 시각화 카드 `GenesisBinaryViz.vue`를 추가했다. 주석에 적힌 이야기는 다음과 같다.
  - 시리우스 ①~④: 수명, 부풀어 오른 B, 잃은 질량, 지구만 한 백색왜성
  - 알골: 질량 변화, 로슈 엽과 L1 점
  - Ia형: 80년마다 되풀이되는 신성 폭발, 1.4배 한계
  - 중력파 파형(처프)
- `genesisEffects.js`에 `createWind`를 추가했다. `stories.js`에 별 그룹 `STAR_GROUPS`를 추가했다.
- `GenesisDocViz.vue`(+219/−19), `GenesisView.vue`(+193/−37), `documentary.js`, `binaries.js`를 수정했다.

## a0b5aec: 온보딩 가이드라인 추가

- 팀 온보딩 문서 `docs/team-onboarding/index.html`(1,090줄)을 추가했다.
  - 제목: "Solar Atlas 팀 온보딩"
  - 절: 한눈에 보기, 일곱 모드 이해하기, 첫날 실행, 따라 하기: 두 흐름, 제품 원칙과 일하는 방식, 코드 지도와 구조, 자주 하는 작업 레시피, 두 사람이 함께 바꿔야 할 접점, 알아 둘 함정, 현재 상태와 넘겨받는 일, 테스트
- 구조도 `architecture.mmd`(Mermaid)와 `architecture.svg`, 이미지 jpg 26개를 추가했다.
