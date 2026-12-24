# 오디세이: 패드 오른쪽 스틱 누르기 = 1인칭·3인칭 전환

## 변경
| 파일 | 내용 |
|---|---|
| `flightGamepad.js` | 표준 매핑 버튼 11(오른쪽 스틱 누르기)을 `view`로 읽는다 |
| `odysseyScene.js` | `view`를 누르는 순간 한 번 `thirdPerson`을 뒤집는다(키보드 B와 같은 조건: 조종 중, 지도·사진 모드가 아닐 때). 비활성일 때는 `view`를 끈다 |
| `OdysseyView.vue` | 비행 메뉴 게임패드 안내에 "1인칭 · 3인칭 전환 — 오른쪽 스틱 누르기" 추가 |
| `tests/unit/flightGamepad.test.js` | 버튼 11 = 시점 전환, 버튼 10 = 락온 확인 |

## 검증
- vitest 78 파일 / 525 테스트 통과, vite build 성공
- 실제 패드로는 확인하지 못함
