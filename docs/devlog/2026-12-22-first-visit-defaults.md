# 첫 진입 기본값: 아틀라스 접힘, 지구 관찰 (2026-12-22)

## 바꾼 것
- `frontend/src/components/ChatDock.vue`: 저장된 대화창 상태(`solarAtlas.atlasDock`)가 없으면 대화창을 접은 채로 시작한다.
  - 한 번이라도 펼치거나 접으면 그 상태를 저장하고, 다음 방문부터는 저장한 상태를 따른다.
- `frontend/src/data/store.js`: `focusedBody` 기본값을 화성에서 지구로 바꿨다.
  - 이미 저장된 값이 있으면 그 값을 쓴다. 설정 초기화를 누르면 지구로 돌아간다.
- `frontend/tests/unit/simulationControls.test.js`: 초기화 기본값 기대를 지구로 바꿨다.

## 확인
- vitest 515개 통과.
- 브라우저 저장소를 비우고 "로그인 없이 사용"으로 들어갔다.
  - 유니버스가 지구를 관찰하는 화면으로 열렸다.
  - 대화창 핸들의 `aria-expanded`가 false였다(접힘).
