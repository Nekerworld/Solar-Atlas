# 제네시스: 직접 만들기·플라네타리움 연결 삭제, 노드 재배치

## 삭제
| 대상 | 파일 |
|---|---|
| "직접 만들기" 이야기(`custom`)와 다음 이야기 연결 | `data/genesis/stories.js` |
| 선택기 노드와 "실험" 분류 | `data/genesis/atlas.js` |
| 질량 슬라이더·금속함량 편집기, `toggleCustom`, `pickerOpen`, `.gx-custom` 스타일 | `views/GenesisView.vue` |
| 썸네일 `maker` | `GenesisAtlasThumb.vue`, `GenesisAtlas.vue` |
| 플라네타리움 "이 별의 일생" 버튼과 `openStarLife` | `GroundView.vue`, `data/modeLinks.js` |
| 다른 모드에서 넘긴 별을 제네시스에 넣던 handoff 어댑터 | `data/handoff.js` |

## 남긴 것
| 대상 | 이유 |
|---|---|
| 샌드박스 "제네시스에서 보기", 공유 장면 열기(`openGenesis(target)`) | 요청 범위 밖이다. 이제 넘겨받은 별은 질량이 가장 가까운 별 갈래 이야기(적색왜성·태양형·무거운 별·극대질량)로 열린다 |
| 운명 그래프에서 질량을 눌러 바꾸기(`pickMass`) | 별 이야기 안의 기능이다 |

## 재배치
시작과 끝 사이 일곱 이야기를 시간 축(s) 0.22~0.85에 고르게 놓았다. 축 위에는 별 갈래(적색왜성 → 무거운 별 → 극대질량 별 → 은하), 아래에는 태양형 별 → 태양계 → 쌍성을 번갈아 둔다.

## 검증
- vitest 79 파일 / 528 테스트 통과(테스트의 custom 기대값 갱신), vite build 성공
- 브라우저: 선택기에 노드 9개가 겹치지 않고 놓인 것을 확인
