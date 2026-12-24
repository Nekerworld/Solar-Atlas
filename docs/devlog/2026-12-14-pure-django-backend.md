# 백엔드를 순수 Django 단일 서버(8000)로 통일

명세가 백엔드를 순수 Django로 요구하기 때문에 FastAPI 두 곳을 걷어냈다.
- 8000: FastAPI가 Django를 감싸던 구조
- 8001: 플래너 FastAPI 서버

## 바꾼 구조

| 전 | 후 |
|---|---|
| 8000 `uvicorn fastapi_app:app` (FastAPI 경로 일부, 나머지 Django 마운트) | 8000 `python manage.py runserver` (Django만) |
| 8001 `uvicorn app.main:app` (플래너, SQLAlchemy+sqlite) | 8000 `/api/planner/…` (Django 앱 `planner`, Django ORM) |
| 프런트 `VITE_PLANNER_BASE_URL` | 없앰. `${VITE_API_BASE_URL}/api/planner` 사용 |

### 8000 쪽

- FastAPI 경로 대부분은 Django에 같은 경로가 이미 있었다(`api/views.py`).
  - 대상: chat, chat/stream(SSE), health, celestial-objects, conversations
  - 프런트도 이미 Django 형식(`page.next`, DRF 오류 본문)을 기대하고 있었다.
- Django에 없던 `/api/knowledge/search/`만 추가했다.
  - 검색 로직은 `api/knowledge.py`로 분리했다. Django 뷰와 플래너 Tool이 함께 쓴다.
  - 입력 검증은 `KnowledgeSearchSerializer`가 한다.
  - 잘못된 입력은 400을 낸다(예전 FastAPI는 422). 다른 DRF 경로와 같다.
- 참고: 지난 작업에서 추가한 `ui_mode`는 FastAPI 쪽 `ChatIn`에 없어서 예전 8000에서는 버려지고 있었다. Django 시리얼라이저에는 있으므로 이번 전환으로 실제로 전달된다.
- `backend/fastapi_app.py`를 지웠다.

### 플래너 → Django 앱 `backend/planner/`

- 순수 로직 모듈은 그대로 옮기고 import만 `app.` → `planner.`로 바꿨다.
  - engine, evaluator, fsm, llm, sky, sky_bodies, targets, asteria_*, tools/
- `models.py`: SQLAlchemy 테이블 10개를 같은 필드의 Django 모델로 옮겼다. id는 예전처럼 UUID 문자열이다. 마이그레이션은 `0001_initial`이다.
- `views.py`: `main.py`와 `dashboard.py`의 경로 25개를 DRF 함수 뷰로 옮겼다.
  - 요청과 응답은 기존 pydantic 스키마(`planner/schemas.py`)로 검증하고 직렬화한다. 그래서 응답 JSON 모양은 예전과 같다. pydantic은 검증 라이브러리로만 쓰고, 웹 프레임워크는 Django/DRF다.
  - 오류 본문은 예전처럼 `{"detail": …}`이다. 프런트가 `detail`을 읽는다.
  - 세션 인증은 끄고 AllowAny다. 쿠키를 쓰지 않는 JSON API다.
- 경로는 `/api/planner/` 아래로 옮겼다. 예전 경로에서 앞의 `/api`만 빠진 모양이다(`/api/plans` → `/api/planner/plans`, `/api/v2/runs` → `/api/planner/v2/runs`).
  - 이렇게 한 이유: 아틀라스 대화의 `/api/conversations/`와 경로가 겹친다.
- `logging_agent.py`: 실행 이벤트 저장을 Django ORM으로 바꿨다.
- `tools/knowledge.py`: 8000에 HTTP로 보내던 요청을 같은 프로세스 함수 호출(`api.knowledge.search`)로 바꿨다.
  - 서버가 자기 자신에게 HTTP를 보내지 않는다.
  - `PLANNER_KNOWLEDGE_URL`은 없앴다.
- `config.py`: 서버 전용 설정을 없앴다. 대상: host, port, db_path, knowledge_url, cors_origins. CORS는 Django 설정 하나만 쓴다.
- 관리 명령
  - `import_planner_sqlite [경로]`
    - 예전 `planner_backend/data/planner.sqlite`를 읽기 전용으로 열어 Django DB로 옮긴다.
    - 시간대 없는 시각은 UTC로 읽는다(예전 코드의 해석과 같음).
    - 같은 id는 건너뛰므로 여러 번 실행해도 된다.
  - `run_planner_scenarios`: 예전 `scripts/run_scenarios.py`다. 트랜잭션 안에서 실행하고 되돌린다.
- `planner/scripts/verify_external_apis.py`는 경로만 고쳤다.
- 시각 처리 차이
  - 예전 SQLAlchemy+sqlite는 시간대를 떼고 저장해서, 목록 응답의 시각이 시간대 없는 문자열이었다.
  - 이제 Django `USE_TZ`로 UTC를 저장하고 `+00:00`이 붙은 문자열로 응답한다.

### 그 밖

- 지운 것
  - `planner_backend/app`, `tests`, `scripts`, `pytest.ini`, `.env.example`
  - `planner_backend/data/planner.sqlite`는 gitignore 대상인 원본 데이터라 남겼다.
- `requirements.txt`에서 fastapi, uvicorn, sqlalchemy, httpx를 뺐다.
- 루트 `.env.example`에 플래너 선택 설정(`PLANNER_ROUTES_ENABLED`, `PLANNER_INITIAL_LAT`, `PLANNER_INITIAL_LON`)을 옮겼다.
- `scripts/dev.mjs`
  - Django `runserver`(8000)와 Vite(5173) 두 개만 띄운다.
  - `--planner-port`를 없앴다.
  - 의존성 확인 import 목록에서 fastapi, sqlalchemy, uvicorn을 뺐다.
- 프런트
  - `src/api/planner.js`, `src/planner/api.js`: base는 `${VITE_API_BASE_URL}/api/planner`이고, 경로에서 `/api`를 뺐다.
  - `AppSettings.vue`: 플래너 상태 확인을 `/api/planner/health`로 바꿨다.
  - `.env`·`.env.example`에서 `VITE_PLANNER_BASE_URL`을 지웠다.
  - e2e `planner.spec.js`의 가로채는 주소를 바꿨다.

## 테스트

- 플래너 테스트
  - `backend/planner/tests/`에서 pytest로 돌린다. 설정은 `backend/pytest.ini`다.
  - `conftest.py`가 Django 테스트 DB를 만들고 테스트마다 되돌린다. TestClient와 같은 모양의 클라이언트도 제공한다.
  - pytest-django 설치는 승인되지 않아서 쓰지 않았다.
  - 테스트 수는 77개에서 75개가 되었다.
    - 뺀 것: FastAPI `/openapi.json`을 검사하던 테스트 1개.
    - 합친 것: HTTP timeout·connection 오류를 나누던 parametrize 2개를 "검색 예외 → KNOWLEDGE_UNAVAILABLE" 1개로 합쳤다.
- `api/test_knowledge_search.py`의 엔드포인트 테스트를 Django 테스트 클라이언트로 바꿨다.

## 검증

- `manage.py check` 이상 없음. `makemigrations --check` 변경 없음.
- `manage.py test` 167개 통과. `pytest`(planner) 75개 통과. `vitest run` 477개 통과.
- 실제 DB
  - `db.sqlite3`를 스크래치패드에 백업한 뒤 `migrate planner`를 적용했다.
  - `import_planner_sqlite` 결과: conversations 1, messages 2, execution_events 44, processed_requests 1, planner_batches 54, planner_runs 99, planner_candidates 99. 두 번째 실행에서는 0개였다.
- 임시 포트에서 확인(8010 runserver와 5174 Vite, 확인 후 둘 다 종료)
  - curl:
    - health 2종, targets, conversations, plans, v2/asteria/batches
    - 422 `{"detail":[…]}`, 404 `{"detail":"…"}`
    - CORS preflight(x-solar-llm-key 포함)
    - celestial-objects, atlas/catalog, v1/tags, admin, static
    - planner/sky(JPL Horizons 실호출)
    - chat/stream SSE: GMS 1회. status 이벤트 3개 뒤 result가 왔고, `ui_mode=solar`로 app_guide 경로를 탔다.
  - 브라우저 플래너 화면: targets, v2/schedules, v2/asteria/batches, sky/bodies(513KB)가 모두 200이었다.
  - 테스트 중에 만든 플래너 대화 1개와 아틀라스 대화 1개는 지웠다.

## 남은 것

- 사용자가 띄운 8000·8001 uvicorn 프로세스(`--reload`)는 끄지 않았다.
  - 이제 8000은 `backend`에서 `python manage.py runserver 127.0.0.1:8000`(또는 `node scripts/dev.mjs`)으로 띄운다.
  - 8001은 필요 없다.
- 예전 구조(8001, uvicorn, planner_backend)를 설명하는 문서는 고치지 않았다: README, HANDOFF(수정 금지), docs/API.md, TOOL_SPEC.md 등.
- `planner_backend/data/planner.sqlite`는 가져오기가 끝났으므로 지워도 된다.
- 운영 배포에서는 runserver 대신 gunicorn이나 uvicorn 같은 서버로 Django의 WSGI/ASGI 진입점을 띄워야 한다. 이건 배포 계획 2단계에서 정한다.
