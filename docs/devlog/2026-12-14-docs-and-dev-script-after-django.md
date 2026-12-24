# 순수 Django 통일 뒤 문서 정리와 dev 스크립트 검증

`2026-12-14-pure-django-backend.md`의 후속 작업이다. 예전 구조를 설명하던 문서를 지금 구조에 맞게 고쳤다. 예전 구조는 FastAPI 8000, 플래너 8001, `planner_backend`다. 그다음 `node scripts/dev.mjs`가 실제로 도는지 확인했다.

## 고친 문서

- `docs/API.md`
  - 머리말: 서버는 Django 하나(8000)다. 경로 접두어별로 앱을 표로 정리했다(`/api/planner/`, `/api/knowledge/search/`, `/api/chat/`, `/api/atlas/`, `/api/v1/`, `/admin/`).
  - 플래너 경로를 모두 `/api/planner/…`로 바꿨다.
  - 오류 본문 설명: 플래너는 `{"detail": …}`다. 지식 검색의 형식 오류는 DRF 400이다(예전 FastAPI는 422).
  - 관측 대시보드(v2) 경로 표를 새로 넣었다.
  - `docs/openapi.json`과 `openapi-docs.png`는 8001 시절 기록이라고 적었다. 파일은 그대로 두었다.
- `docs/AGENT_WORKFLOW.md`, `docs/TOOL_SPEC.md`: 코드 경로를 `backend/planner/…`로 바꿨다.
  - `search_knowledge` 설명: HTTP 클라이언트가 아니라 `api.knowledge.search`를 직접 호출한다. `PLANNER_KNOWLEDGE_URL`은 없앴다. 실패 코드 목록에서 `API_TIMEOUT`과 `PARSE_ERROR`를 뺐다.
  - 임베딩 설명: GMS Gemini에서 OpenAI `text-embedding-3-large`와 `.env.embedding`으로 바꿨다. 지금 색인과 맞춘 것이다.
- `docs/REQUIREMENT_TRACEABILITY.md`의 F3017 행
  - 예전 이름은 "FastAPI"였다. 처음에는 FastAPI(8001)였고, 2026-12-14에 Django 앱으로 옮겼다는 이력을 적었다.
  - 확인 근거를 바꿨다. OpenAPI/`/docs` 대신 planner pytest다.
- `docs/TEST_REPORT.md`
  - 2026-11-20 기록은 손대지 않았다.
  - 맨 위에 "2026-12-14 구조 변경 뒤" 절을 넣었다: 지금 명령과 결과(planner pytest 75, manage.py test 167, vitest 477).
  - NF3006의 "HTTP로만 연결" 기록이 더 이상 맞지 않는다고 적었다.
  - 시나리오 실행(`run_planner_scenarios`)은 이번에 다시 돌리지 않았다고 적었다.
- `docs/API_VALIDATION.md`: 스크립트 경로를 `backend/planner/scripts/`로 바꿨다. 검증 당시 경로도 함께 적었다.
- `docs/SKY_GROUND.md`: `sky_bodies.py` 경로를 바꿨다.
- `docs/SOURCES_AND_LICENSES.md`: 키를 읽는 파일을 바꿨다. 예전은 `planner_backend/.env`, 지금은 `.env.embedding`이다.
- `docs/team-onboarding/`
  - `index.html`: 포트 표(8000 하나), 헬스 체크 주소, 코드 위치, DB 설명(`db.sqlite3` 하나), 테스트 명령, 아키텍처 설명 문단을 고쳤다.
  - `architecture.mmd`와 `index.html` 안의 mermaid 원본: Planner 노드를 `:8000 /api/planner/`로, 플래너 저장소를 `db.sqlite3 planner_*`로 바꿨다.
  - `architecture.svg`
    - 로컬에 mermaid가 없어서 다시 렌더링하지 않았다.
    - 라벨 글자만 비슷한 길이로 바꿨다. 상자 크기와 화살표는 예전 그대로다. 그래서 "Planner → 별도 DB" 화살표가 아직 따로 그려져 있다.
  - 1080행의 캡처 당시 실행 방법(8001 포함)은 과거 기록이라 두었다.
- 고치지 않은 것
  - 루트 `README.md`와 `docs/HANDOFF.md`: 수정 금지다.
  - `docs/LOW_SPEC_TEST_RESULT_2026-12-10.md`와 `docs/evidence/*`: 날짜가 박힌 실행 기록이다.

## dev 스크립트

- migrate 단계 이름을 바꿨다. "지식 검색 데이터베이스 준비"에서 "데이터베이스 준비 (migrate: 아틀라스·커뮤니티·플래너)"로.
- 실행 명령: `node scripts/dev.mjs --no-open --api-port=8010 --front-port=5174`. 사용자 서버(8000, 8001, 5173)가 떠 있어서 다른 포트를 썼다.
  - 첫 실행은 "포트 5174에서 이미 다른 서버가 응답" 오류로 멈췄다. 원인은 앞 작업에서 띄운 확인용 Vite(pid 39880)였다. TaskStop이 셸만 끄고 node 자식을 남겼다. 그 프로세스만 끄고 다시 실행했다.
  - 두 번째 실행 순서:
    1. RAG 색인 확인
    2. pip install: `requirements.txt`가 바뀌어 다시 실행됐고, 모두 이미 설치돼 있었다.
    3. migrate
    4. seed_atlas
    5. seed_chronicle
    6. Django 8010 준비
    7. Vite 5174 준비
    8. "모든 서버가 떴습니다"
  - 확인한 경로(모두 200): `/api/health/`, `/api/planner/health`, `targets`, `plans`, `v2/schedules`, `/api/atlas/catalog/`, `/api/celestial-objects/`, `/admin/login/`.
  - 브라우저 플래너 화면: 8010의 `/api/planner/targets`, `v2/schedules`, `v2/asteria/batches`, `sky/bodies`를 불렀고 화면이 정상으로 떴다.
  - 끝낼 때는 `taskkill /T`로 dev.mjs 프로세스 트리를 종료했다. 8010과 5174가 비었다. 사용자 서버(8000, 8001, 5173)는 그대로 두었다.
- 기본 포트(8000, 5173)로 띄우려면 먼저 예전 uvicorn 8000·8001과 기존 Vite 5173을 꺼야 한다. 켜져 있으면 dev.mjs가 시작 전에 포트 충돌을 알리고 멈춘다.
