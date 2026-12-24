# 2026-12-20 크로니클 국가 이동 · 두꺼운 대기 별자리 선 · 국부 은하군 → 우주 전환

## 1. 크로니클: 왼쪽 국가 클릭 → 첫 사건으로 스크롤
- `components/chronicle/ChronicleGraph.vue`
  - 레인 라벨에 `@click="scrollToLane(lane.index)"`를 붙이고 `pointer-events: auto`, `cursor: pointer`를 줌.
  - `scrollToLane`: 그 레인의 임무 노드(`lane`·`extraLanes`)와 우주사 사건 마름모(`milestones`, 같은 y) 중 가장 이른 x를 화면 가운데로 부드럽게 스크롤.
  - 라벨 위에서도 휠로 가로 스크롤되도록 `.lane-labels`에 `@wheel="wheel"`을 추가.
- 확인: 대한민국 클릭 → '항우연 설립'(1989)이 가운데로 옴.

## 2. 금성·타이탄 하늘의 별자리 선이 과하게 빛나던 문제
- 원인: 태양 고도가 높으면 별자리 선이 '푸른 낮하늘용' 스타일(굵고 거의 불투명한 라벤더)로 바뀌는데, 두꺼운 대기 막(veil) 위에서는 이게 하얗게 튀어 보였음.
- 수정 `scene/atlasSky.js`: 선 렌더 훅에서 `thickAtmosphereVeiled()`이면 낮 가중치(`atlasDaylight`) 목표를 0으로 둬 밤 스타일 유지.
- 확인: 금성 낮 하늘에서 선이 얇고 차분하게 보임.

## 3. 유니버스: 국부 은하군 '우주로' 버튼 삭제, 태양계 → 은하와 같은 전환
- `components/ZoomControl.vue`: '우주로' 버튼 삭제. 국부은하군 눈금 라벨을 "국부은하군 최대 축소 · 관측 가능한 우주로 이동"으로.
- `scene/solarScene.js`
  - 줌 조절 위치 1(국부은하군 눈금)을 누르면 바로 `transitionCosmic(true)` (태양계 눈금 1 → 성간우주와 같은 방식).
  - 휠: 최대 축소에서 더 굴리면 곧바로 전환(쉬었다 다시 굴려야 하던 `freshBoundaryGesture` 제거). 관측 가능한 우주 최소 거리에서 확대할 때도 같은 방식으로 복귀.
- `SolarCanvas.vue`의 `cosmicRequest` 감시, `store.universe.cosmicRequest`, `style.css`의 `.zoom-cosmic` 삭제.
- 확인: 국부은하군 눈금 클릭 → 관측 가능한 우주 단계 진입, 버튼 없음.

## 테스트
- vitest 488 통과.
