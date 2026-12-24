# 오디세이: 패드를 쓴 뒤 키보드로 돌아와도 "X 워프"가 나오던 문제

## 원인
| 위치 | 내용 |
|---|---|
| `OdysseyView.vue` | 워프 표시·이륙·착륙 안내가 `telemetry.gamepad`를 보고 패드 키를 고른다 |
| `odysseyScene.js` | `gamepad`는 `pad.connected`(연결 여부)라 패드가 켜져 있는 한 계속 true다. 마지막 입력 장치를 뜻하는 `padActive`는 따로 있었지만, 마우스를 움직일 때만 꺼지고 키보드 입력으로는 꺼지지 않았다 |

## 변경
| 파일 | 내용 |
|---|---|
| `odysseyScene.js` | 키를 누르면 `padActive`를 끈다(마우스 이동과 같게). 텔레메트리에 `padInput: padActive` 추가 |
| `OdysseyView.vue` | 워프 표시("X 워프" / "Q 워프"), 이륙 안내, 수직 착륙 안내가 `padInput`을 따른다. 설정의 "게임패드 연결됨"은 그대로 `gamepad`(연결 여부)를 쓴다 |

## 검증
- vitest 79 파일 / 527 테스트 통과
- 확인 못 함: 실제 패드 ↔ 키보드 전환 화면
