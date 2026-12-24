# API 명세

서버는 Django 하나다(`backend`, `http://127.0.0.1:8000`). 실행은 `backend` 폴더에서 `python manage.py runserver 127.0.0.1:8000`이고, `node scripts/dev.mjs`는 이 서버와 프런트(5173)를 함께 띄운다. 웹 계층은 Django REST framework다.

| 경로 접두어 | 앱 | 내용 |
| --- | --- | --- |
| `/api/planner/` | `planner` | 관측 플래너: 대화, 계획, 로그, 천구, 관측 대시보드. 이 문서의 1~3, 5 |
| `/api/knowledge/search/` | `api` | 근거 검색. 플래너의 `search_knowledge` Tool이 같은 함수를 직접 부른다. 이 문서의 4 |
| `/api/chat/`, `/api/chat/stream/`, `/api/planner/conversations/` | `api` | 아틀라스 채팅(SSE 포함)과 대화 기록 |
| `/api/atlas/`, `/api/celestial-objects/`, `/api/health/` | `api` | 도감·크로니클·표면 등 데이터, 천체 목록, 상태 |
| `/api/v1/` | `community` | 계정과 Constellation |
| `/admin/` | Django 관리자 | |

플래너 경로의 요청과 응답은 Pydantic 모델(`backend/planner/schemas.py`)로 검증하고 직렬화한다. 응답 모델 이름은 아래 표에 적었다. 플래너 오류 본문은 `{"detail": …}`이다. 입력 검증 실패는 422와 오류 목록, 그 밖의 오류는 문자열이다. 이벤트 스트림만 `text/event-stream`이다.

(`docs/openapi.json`과 `docs/openapi-docs.png`는 플래너가 FastAPI 서버(8001)였던 때의 스키마 기록이다. 경로 앞부분이 지금과 다르다: 예전 `/api/plans`는 지금 `/api/planner/plans`.)

## 1. 대화

| 메서드 | 경로 | 설명 | 응답 모델 |
| --- | --- | --- | --- |
| GET | `/api/planner/health` | 상태 확인 | `HealthOut` |
| GET | `/api/planner/targets` | 관측 대상 목록 | `TargetListOut` |
| POST | `/api/planner/sky` | 지상 천구 계산 요청(Horizons 기준) | `SkyOut` |
| GET | `/api/planner/sky/bodies` | 천구에 올릴 소천체의 적경·적위 표. `start`(필수), `hours`(기본 720), `step_minutes`(기본 120) | `SkyBodiesOut` |
| GET | `/api/planner/sky/orbit` | 소천체 하나의 궤도 타원. `body`, `epoch`(필수). 없는 천체는 404, 잘못된 입력은 422 | `SkyOrbitOut` |
| POST | `/api/planner/conversations` | 대화 생성. `{"id": "..."}` | `ConversationOut` |
| POST | `/api/planner/conversations/{id}/messages` | 메시지 전송과 Agent 실행 | `MessageOut` |
| GET | `/api/planner/conversations/{id}/events` | 저장된 실행 이벤트 | `EventListOut` |
| GET | `/api/planner/conversations/{id}/events/stream` | 같은 이벤트의 스트림(`event: log`) | SSE |

### 메시지 요청

```json
{ "text": "모레 새벽 서울숲에서 목성을 보고 싶어.", "request_id": "uuid", "selected_target_id": "jupiter" }
```

`text`는 필수, `request_id`는 같은 요청을 다시 보내도 한 번만 실행하는 키다. 같은 `request_id`는 저장된 응답을 그대로 돌려주고, 다른 대화에 쓰면 409다.

### 메시지 응답

| 필드 | 설명 |
| --- | --- |
| `state` | `COMPLETED`, `WAITING_USER`(되묻는 중), `FAILED` |
| `message` | 사용자에게 보일 응답 |
| `intent` | `plan_observation`, `help`, `ask_knowledge` 등 |
| `constraints` | 기준·선호·제약과 비어 있는 칸(`empty`) |
| `tasks` | 실행한 Tool 이름의 순서 |
| `tool_summaries` | Tool별 `{tool, ok, error}` |
| `candidates` | 후보별 상태(`SUITABLE`, `UNVERIFIED`, `UNSUITABLE`), 관측 구간, 판정 근거(`checks`), 제외 사유(`unmet_summary`) |
| `final_plan` | 선택된 후보. 없으면 `null` |
| `replan_count`, `replanned` | 재계획 횟수와 여부 |
| `errors` | 실패 단계의 `{code, message}`. 다시 시도해도 결과가 같은 Tool 오류(키 없음, 예보 범위 밖 등)도 여기에 담는다. 상세 원인은 담지 않는다 |
| `sources` | 지식 질문의 근거 문서 목록. 관측 계획 요청이면 빈 배열 |
| `graph_path` | 이번 요청이 지나간 LangGraph 노드 순서. 재계획이 있었으면 `replan_tasks`와 그 뒤의 `execute_tools`가 다시 나온다 |
| `events` | 이번 실행의 이벤트 |

`sources` 항목은 `rank`, `item_id`, `item_name`, `title`, `section`, `source_url`, `revision_id`, `distance`, `snippet`이다.

## 2. 계획

계획·일정·로그·대화는 주인만 본다. 로그인 토큰이 있으면 그 계정 것만 나온다. 토큰이 없으면 목록(`/plans`, `/v2/schedules`, `/logs/sessions`)은 `?ids=<id>,<id>`(최대 100개)로 준 것 가운데 주인 없는 기록만 나온다. 남의 id는 404다.

| 메서드 | 경로 | 설명 | 응답 모델 |
| --- | --- | --- | --- |
| GET | `/api/planner/plans` | 목록 | `PlanListOut` |
| GET | `/api/planner/plans/{id}` | 저장한 계획 한 건. 천체, 장소, 좌표, 시작, 종료, 상태, 생성 시각 | `PlanOut` |
| POST | `/api/planner/plans` | 저장. 천체, 장소, 시작, 종료, 생성 시각을 담는다 | `PlanSaveOut` |
| PATCH | `/api/planner/plans/{id}` | 수정 | `PlanSaveOut` |
| DELETE | `/api/planner/plans/{id}` | 삭제 | `DeletedOut` |

계획이 겹치거나 미검증이어도 저장하고 경고만 반환한다. 지원 목록에 없는 천체이거나 종료가 시작보다 앞서면 422다. 없는 계획은 404다.

## 3. 로그

| 메서드 | 경로 | 설명 | 응답 모델 |
| --- | --- | --- | --- |
| GET | `/api/planner/logs/sessions` | 세션 목록 | `LogSessionsOut` |
| GET | `/api/planner/logs/sessions/{id}` | 한 세션의 이벤트를 순서대로 | `EventListOut` |
| DELETE | `/api/planner/logs/sessions/{id}` | 삭제 | `DeletedOut` |

로그 수정은 405다.

## 4. 지식 검색

`POST /api/knowledge/search/` — 색인된 문서에서 근거를 찾는다. 답변 문장은 만들지 않는다.

요청:

```json
{ "question": "목성은 얼마나 큰 행성이야?", "item_id": "Q319", "top_k": 5 }
```

`question`은 1~500자, `item_id`(Wikidata ID, 예: `Q319`)는 선택이고 없으면 전체 색인에서 찾는다, `top_k`는 1~10이다.

성공(200): `{"ok": true, "data": {"question": "...", "item_id": "Q319", "sources": [...]}}`. 항목 형식은 위 `sources`와 같다.

실패: `{"ok": false, "error": {"code": "...", "message": "..."}}`

| 코드 | HTTP | 의미 |
| --- | --- | --- |
| `INVALID_INPUT` | 422 | 질문이 비었거나 `top_k`가 범위 밖임. 요청 본문 형식 자체가 틀리면(예: `item_id` 형식) DRF 검증 오류(필드별 메시지)가 400으로 온다 |
| `NO_INDEX` | 503 | 색인이 없거나 해당 천체가 색인되지 않음 |
| `NO_RESULT` | 404 | 관련 문서 없음 |
| `EXTERNAL_API_ERROR` | 502 | 질문 임베딩 등 하위 호출 실패. 상세는 숨긴다 |

## 5. 관측 대시보드

| 메서드 | 경로 | 설명 | 응답 모델 |
| --- | --- | --- | --- |
| POST | `/api/planner/v2/asteria/turns` | 아스테리아 자연어 입력 한 턴 해석. 같은 `id`는 저장된 결과를 돌려준다. 로그인한 사용자의 질문(`message`)은 결과와 함께 저장되고 `chat_id`(선택)의 대화에 묶인다. 없는 `chat_id`면 새 대화를 만들고, 남의 대화면 404. `chat_id`를 빼면 이전 질문의 대화나 30분 안의 최근 대화에 이어진다 | `BatchOutput`(`created_at` 포함) |
| GET | `/api/planner/v2/asteria/chats` | 내 대화 목록 30개씩. 고정한 대화가 먼저, 그다음 최근 순. `q`(제목·질문·답 검색), `offset`. 로그인하지 않으면 빈 목록 | `ChatList` |
| GET, PATCH, DELETE | `/api/planner/v2/asteria/chats/{id}` | 대화 조회(조건과 질문·답, 오래된 순) / `title`·`pinned`·`conditions` 수정 / 질문까지 함께 삭제(204). 조건의 좌표는 0.01°로 반올림해 저장한다. 내 대화가 아니면 404 | `ChatOutput` / `ChatSummary` |
| GET, POST | `/api/planner/v2/asteria/batches` | 최근 배치 15개 / 배치 해석 요청(202) | `BatchList` / `BatchOutput` |
| GET, DELETE | `/api/planner/v2/asteria/batches/{id}` | 배치 상태 조회 / 삭제(204) | `BatchOutput` |
| GET | `/api/planner/v2/weather` | 시간별 예보. `latitude`, `longitude`, `start`, `end`(모두 필수, 최대 3일). 좌표는 0.01°로 반올림하고 10분 동안 캐시한다. 예보가 없으면 오류가 아니라 `available: false`, 잘못된 입력은 422 | `WeatherOut` |
| GET | `/api/planner/v2/places?query=` | 장소 검색(최대 3곳, 상세 포함). `latitude`, `longitude`를 함께 주면 그 근처를 먼저 찾는다 | `PlaceList` |
| POST | `/api/planner/v2/courses` | 한 밤의 관측 코스. `target_ids`(2~6개), `minutes`(30·45·60), `site`, `start`, `end`, `equipment`. `items`는 시각순 배치, `skipped`는 넣지 못한 대상과 이유 | `CourseOut` |
| POST | `/api/planner/v2/site-comparisons` | 관측지 비교. `sites`(2~3곳), `target_id`, `start`, `end`, `equipment`, `transport`, `origin`(선택). `recommended`는 추천할 곳의 순번이거나 `null` | `SiteComparisonOut` |
| POST | `/api/planner/v2/runs` | 관측지·기간·대상으로 후보 평가 | `RunOutput` |
| GET | `/api/planner/v2/runs/{id}` | 저장된 평가 결과 | `RunOutput` |
| POST | `/api/planner/v2/site-route` | 두 지점 사이 이동 경로 | `SiteRoute` |
| POST | `/api/planner/v2/recommendation` | 근처 관측지 추천 | `Recommendation` |
| GET, POST | `/api/planner/v2/schedules` | 일정 목록(직접 추가한 계획 포함) / 일정 저장(201). `slots`(`candidate_id`, `start`, `end`)를 주면 후보마다 그 시간대로 저장한다 | `ScheduleList` / `ScheduleOutput` |
| PATCH, DELETE | `/api/planner/v2/schedules/{id}` | 이름 수정(`title`), 관측 기록(`record`: `results`는 천체 id마다 `seen`·`faint`·`missed`, `note` 500자, `shot_id`는 Constellation 게시물 번호) / 삭제(204). 기록은 통째로 바뀌고, `null`을 보내면 지워지고, `recorded_at`은 서버가 붙인다. 직접 추가한 계획의 id도 받는다 | `ScheduleOutput` |
| POST | `/api/planner/v2/schedules/{id}/recheck` | 일정의 예보 다시 확인. 항목이 여럿이면 계획 순서대로 하나씩 돌려준다 | `RunOutput` |
| GET | `/api/planner/v2/schedules/{id}/ics` | 일정 캘린더 파일 | `text/calendar` |

## 오류 응답

Tool 실패는 HTTP 오류가 아니라 `200`과 `tool_summaries`, `errors`로 돌려준다. 서비스 전체가 멈추지 않게 하기 위해서다. 요청 자체가 잘못된 경우(대화 없음 404, 요청 ID 충돌 409, 입력 검증 422)만 HTTP 오류다. 오류 본문에는 스택이나 외부 서버 응답, 키 이름을 담지 않는다.
