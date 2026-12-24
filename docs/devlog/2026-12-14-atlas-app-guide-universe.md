# 아틀라스 사용법 안내 — 유니버스 모드 시범

## 한 일

- 사용법 안내 원본 문서 `docs/guide/universe.md`를 새로 썼다(15개 절).
  - 각 절은 `## 제목 {#universe.…}` 형태의 고정 id와 `키워드:` 줄을 가진다. 이 id는 이후 튜토리얼도 함께 쓴다.
  - 내용은 코드(`SettingsPanel`, `ZoomControl`, `BodyPicker`, `SolarBodyCallout`, `AppSettings`, `solarScene` 등)와 브라우저 화면에서 확인한 것만 적었다.
  - 화면에서 확인한 사실: Esc는 설정 창을 연다(오디세이·스크린샷 모드 제외). 키 바인딩에서 유니버스에 해당하는 키는 "공통 · 시간 재생·일시정지"(Space) 하나다.
- 백엔드 `backend/rag/app_guide.py`를 새로 만들었다.
  - `parse_guide`·`load_guide`: 문서를 절 단위로 읽는다. 파일 수정 시각이 바뀌면 다시 읽고, 절 id가 겹치면 오류를 낸다.
  - `guide_toc`: 계획 모델에 줄 목차(id·모드·제목·키워드)를 만든다. 지금 화면의 절을 앞에 둔다.
  - `answer_usage`: 고른 절 원문만 답변 모델(GMS haiku)에 주고 답을 받는다. 답 끝에 `사용법 안내: 유니버스 모드 › 절 제목`을 붙인다. 고른 절이 없거나 답이 비었거나 URL이 섞이면 모델을 다시 부르지 않고 "사용법 안내에서 답을 찾지 못했어요"라는 고정 문장을 돌려준다.
  - `MODE_TITLES`: viewMode id(solar 등)를 화면 이름(유니버스 모드 등)으로 바꾼다.
- 임베딩 검색은 쓰지 않는다. 목차를 보고 절을 고른 뒤 그 절을 읽고 답하는, 문서 스킬과 같은 방식이다.
- `agent_policy.py`
  - PLAN_PROMPT에 `app_usage` 행동과 `guide_sections`(최대 3개)를 추가했다.
  - 계획 입력에 `current_screen`과 `app_guide` 목차를 넣었다.
  - 모델이 고른 절 id는 `guide_choice`가 실제 있는 id만 남긴다.
- `service.py`: `answer(..., ui_mode="")`를 받는다. 계획 결과가 `app_usage`이면 `answer_usage`로 답한다(진행 단계 `app_guide`).
- API 쪽
  - `ChatRequestSerializer`에 `ui_mode` 필드를 추가했다(`^[a-z]{0,20}$`, 선택 입력).
  - `chat_service.py`가 이 값을 `service.answer`에 넘긴다.
  - `chat_stream.py`에 진행 문구 "솔라 아틀라스 사용법을 찾아보고 있어요…"를 추가했다.
- 프런트
  - `frontend/src/api/chat.js`가 요청에 `ui_mode: viewMode.value`를 붙인다.
  - `answerPresentation.js`: `response_mode`가 `app_guide`인 답에는 "출처 없음" 경고를 띄우지 않는다.
- 테스트 `backend/api/test_app_guide.py`(8개)
  - 문서 해석, 겹치는 id 거부, 목차 순서, 저장소 문서 형식 검사
  - 계획 단계의 절 id 거르기
  - 답변이 고른 절만 읽는지와 출처 꼬리 문구
  - 절이 없을 때 모델을 부르지 않는지
  - URL이 섞인 답의 대체 처리

## 실제 질문 확인 (GMS, ui_mode=solar)

| 질문 | 경로 | 고른 절 |
|---|---|---|
| 궤도선 숨기려면 어떻게 해? | app_usage | display, visibility |
| 성간우주로 어떻게 가? | app_usage | interstellar, other-modes |
| 시간 멈추는 법 | app_usage | speed, shortcuts |
| 화면에 위성이 너무 많아서 복잡해 | app_usage | visibility, display |
| 유로파로 날아가 보고 싶어 | app_usage | select, callout |
| F8 누르니까 버튼이 다 사라졌어 | app_usage | screenshot, shortcuts |
| 도감은 어디서 열어? | app_usage | other-modes, overview |
| 적도 좌표 격자는 어떻게 켜? | app_usage | 없음 → 대체 문장(유니버스 안내만 있음) |
| 목성 대기는 뭘로 이루어져 있어? / 궤도 이심률이 뭐야? / 실제 크기로 보면 지구랑 달 거리가 얼마나 돼? | 기존 검색 경로 | — |
| 안녕 아틀라스 / 너는 뭘 할 수 있어? | conversation | — |

- 사용법 답변은 약 4–11초가 걸렸다.

## 고친 문제

- 처음에는 `ui_mode="solar"`를 그대로 넘겼다. 그러자 모델이 solar를 유니버스 모드로 알아보지 못해 "지금은 태양계 모드라 안내가 없다"고 답했다. 모드 이름(`current_screen`)을 넘기도록 바꿨다.
- 계획 단계에서 모델이 JSON 앞에 답변 문장을 먼저 쓰는 바람에 JSON 파싱 재시도가 나고, 한 번은 두 번 다 실패했다.
  - PLAN_PROMPT에 두 가지를 넣었다: `app_usage`의 reply는 비워 둔다, JSON만 출력한다.
  - 고친 뒤 8번 연속 재시도가 없었다.

## 검증

- 백엔드 `manage.py test api` 146개 통과
- 프런트 `vitest run` 477개 통과
- 브라우저(5173)에서 `sendChat` 요청 본문에 `ui_mode: "solar"`가 들어가는 것을 확인했다.
- 8000 백엔드 서버는 재시작하지 않았다. 재시작해야 새 경로가 적용된다.

## 남은 것 / 한계

- 지금은 유니버스 모드 안내만 있다. 다른 모드 질문(예: 적도 좌표 격자)에는 "안내 없음"이라고만 답한다. 다른 모드 문서는 `docs/guide/<모드>.md`로 추가하면 된다. id 접두어는 모드별로 다르게 둔다.
- 꼬리 문구 "사용법 안내:"와 대체 문장은 답변 언어 설정과 상관없이 한국어다.
- 안내 문서와 실제 UI가 어긋났는지는 아직 자동으로 검사하지 않는다. 지금은 형식만 테스트한다.
