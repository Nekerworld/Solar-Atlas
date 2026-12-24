# 2026-12-22 루트 .env 하나로 개발 환경 준비 · 로컬 키 저장 API 보호

## 배경
다른 컴퓨터에서 아틀라스가 503(`index_unavailable`)으로 실패했다. `.env`에 `DATA_S3_*`가 없어 dev 스크립트가 검색 색인을 받지 못했기 때문이다(`2026-12-21-atlas-index-unavailable.md`). 그 컴퓨터에서 올린 `b3fa4f1`을 검토하고 남은 문제를 고쳤다.

## 1. 루트 .env 하나로 동작 (`scripts/dev.mjs`)
- `.env`를 새로 만들거나 이름을 보충할 때 서비스 키 4개 외에 `DATA_S3_*` 4개와 프런트 지도 키 3개(`VITE_GOOGLE_MAPS_JS_KEY`, `VITE_GOOGLE_MAPS_EMBED_KEY`, `VITE_GOOGLE_MAPS_MAP_ID`)도 넣는다.
- 루트 `.env`의 `VITE_GOOGLE_MAPS_*` 값을 Vite 프로세스에 넘긴다. `frontend/.env`는 없어도 된다(있으면 루트 값이 비었을 때 그대로 쓰인다).
- 운영(Railway) 전용 값은 개발 서버에서 무시한다(`DEV_OVERRIDES`): `DATABASE_URL`, `SOLAR_DATA_DIR`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CORS_ORIGINS`, `DJANGO_COOKIE_SAMESITE`, `DJANGO_NUM_PROXIES`는 빈 값, `DJANGO_DEBUG=1`.
  - 서버뿐 아니라 migrate와 seed에도 적용한다. 운영 값이 채워진 `.env`로 dev를 돌려도 운영 DB를 건드리지 않는다.
  - 무시한 항목은 시작할 때 이름만 알려 준다.
- 색인을 받지 못하면 노란 경고로 "아틀라스 챗봇은 503으로 실패한다"와 해결 방법(DATA_S3_* 채우기)을 보여 준다. 이전에는 일반 로그라 묻혔다.

## 2. .env.embedding 통합 (`backend/rag/embeddings.py`)
- `OPENAI_EMBEDDING_KEY`는 이제 루트 `.env`에서만 읽는다. `.env.embedding`은 더 이상 읽지 않는다.
- `.env.test-account`의 `TEST_ACCOUNT_USERNAME`/`PASSWORD`도 루트 `.env`로 옮길 이름을 넣었다(코드에서 읽는 곳은 없다).
- `.env.example`: 단일 `.env` 기준으로 설명을 고치고, 임베딩·프런트 지도 키를 추가했다.

## 3. 로컬 키 저장 API 보호 (`backend/config/env_file.py`)
- 문제: `POST /api/dev/env-key/`는 DEBUG와 127.0.0.1만 확인했다. 같은 컴퓨터 브라우저에 열린 다른 웹사이트가 폼 POST로 `.env` 키를 덮어쓸 수 있었다.
- 수정: Origin이 `http://localhost|127.0.0.1|[::1]:포트`이고 본문이 JSON일 때만 받는다. 그 밖에는 403이다. JSON 요청은 CORS 사전 요청을 거치므로 허용하지 않은 사이트는 보낼 수 없다.
- 테스트 3개 추가(다른 Origin, Origin 없음, 폼 POST).

## 4. 루트 .env에 넣은 키 이름 (값은 사용자가 입력)
- 서비스: `OPENAI_EMBEDDING_KEY`
- 프런트 지도: `VITE_GOOGLE_MAPS_JS_KEY`, `VITE_GOOGLE_MAPS_EMBED_KEY`, `VITE_GOOGLE_MAPS_MAP_ID`
- 운영 전용: `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CORS_ORIGINS`, `DJANGO_COOKIE_SAMESITE`, `DJANGO_NUM_PROXIES`, `DATABASE_URL`, `SOLAR_DATA_DIR`
- 선택: `KASI_DATA_GO_KR_KEY`(천문연구원 공공데이터), `WIKI_CONTACT`(위키 API 요청 연락처)
- 테스트 계정: `TEST_ACCOUNT_USERNAME`, `TEST_ACCOUNT_PASSWORD`
- 코드에는 있지만 넣지 않은 것: `GMS_API_KEY`, `GOOGLE_PLACES_API_KEY`, `GOOGLE_ROUTES_API_KEY`, `OPENAI_API_KEY` 계열(기본 키의 예비 이름), `DATA_S3_REGION`·`DATA_S3_PREFIX`(기본값 auto, deploy-data/), `DJANGO_DEBUG`·`DJANGO_LOG_LEVEL`·`DJANGO_HSTS_SECONDS`·`DJANGO_MEDIA_ROOT`·`CODEX_DB_PATH`(기본값으로 충분), `RAILWAY_*`(Railway가 넣음), `PLANNER_*`(기본값).

## 확인
- backend api 188 OK.
- 새 클론 재현: `git archive HEAD`로 저장소를 임시 폴더에 풀고, 수정한 파일과 루트 `.env` 하나만 넣었다. `frontend/.env`는 없고, 운영 값(가짜 `DATABASE_URL`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_COOKIE_SAMESITE=None`)도 넣었다.
  - `node scripts/dev.mjs`가 venv(Python 3.14), pip, npm ci를 준비했다. migrate와 seed는 로컬 SQLite로 돌았다(가짜 DB 주소에 접속하지 않음).
  - R2에서 색인(374MB)을 받고 두 서버가 떴다.
  - 아틀라스에 "토성 고리는 무엇으로 이루어져 있어?"를 보내 위키 근거와 함께 정상 답을 받았다.
  - `/api/dev/env-key/`: 다른 Origin과 폼 POST는 403이었다.
  - 확인 후 임시 서버를 끄고 임시 폴더를 지웠다.
- 첫 재현에서 R2가 403을 냈다. 원인은 스크립트가 아니었다. 시험용 `.env`를 만들 때 줄바꿈 없이 이어 붙여 비밀 키 값이 망가졌다.
- 프런트 지도 키를 루트 `.env`에서 넘기는 경로는 이 컴퓨터의 루트 `.env` 값이 비어 있어 실제 지도 표시로는 확인하지 못했다.

## 사용자가 할 일
- 루트 `.env`의 빈 값을 채운다. 특히 `VITE_GOOGLE_MAPS_*`는 지금 `frontend/.env`에 있는 값을 옮기면 된다.
- 옮긴 뒤 `.env.embedding`, `.env.test-account`, `frontend/.env`는 지워도 된다.

## 5. 프런트도 루트 .env를 직접 읽게 함 (같은 날)
- `frontend/vite.config.js`에 `envDir`(저장소 루트)를 줬다. Vite가 `frontend/.env` 대신 루트 `.env`를 읽는다.
  - Vite는 `VITE_`로 시작하는 값만 번들에 넣으므로 같은 파일의 서버 키(GMS_KEY 등)는 브라우저로 나가지 않는다.
- 그래서 1절의 "dev가 VITE_ 값을 Vite에 넘기는" 처리는 지웠다. `.env`에 이름을 채우는 처리는 남겼다.
- `.env.example`에 프런트 항목(`VITE_ENABLE_ATLAS`, `VITE_API_BASE_URL`, `VITE_BASE_PATH`)과 기본값 설명을 합쳤다. 셋 다 비워 두면 코드 기본값을 쓴다.
- 확인
  - `loadEnv`로 읽힌 이름만 출력: envDir가 저장소 루트이고 `VITE_GOOGLE_MAPS_*` 3개가 루트 `.env`에서 읽혔다.
  - vite build OK, vitest 515 passed.
- `frontend/.env`의 값은 사용자가 이미 루트로 옮겼다. 파일 삭제는 사용자 확인이 필요해 남겨 두었다.
- `frontend/.env.example`은 git이 추적하는 파일이라 그대로 두었다. 지우려면 사용자가 커밋할 때 함께 지우면 된다.

## 6. .env.example 정리와 새 환경 전체 검증 (같은 날)
- `.env.example`을 사용자가 정리한 `.env`와 같은 구성(서비스 키 → R2 → 임베딩 → 프런트 지도 → 운영 전용 → 선택 → 테스트 계정)으로 바꿨다.
  - 뺀 항목: `DJANGO_DEBUG`, `PLANNER_*`, `VITE_ENABLE_ATLAS`·`VITE_API_BASE_URL`·`VITE_BASE_PATH`. 모두 코드 기본값과 같아 비워 두는 것과 차이가 없다.
- 검증 방법: 이 컴퓨터의 데이터를 쓰지 않도록 GitHub 원격 저장소를 임시 폴더에 새로 클론했다(`05a4d35`). 커밋 전 변경분만 패치로 얹고, 루트 `.env` 하나만 복사했다.
  - venv, node_modules, 색인, DB, 미디어, `frontend/.env`는 모두 없는 상태에서 시작했다.
  - 브라우저 저장소(이 주소의 localStorage·sessionStorage·IndexedDB)도 비어 있음을 확인했다.
- 결과
  - `node scripts/dev.mjs`(기본 포트 8000/5173) 한 번으로 venv(Python 3.14), pip, npm ci, migrate, seed, R2 색인(374MB) 받기, 두 서버 실행까지 끝났다.
  - 모드 화면
    - 유니버스, 플라네타리움, 오디세이, 제네시스, 샌드박스: 정상
    - 플래너: 구글 지도가 정상이다. 루트 `.env`의 VITE 지도 키가 쓰였다.
    - 크로니클: fixture로 seed한 데이터가 보인다.
    - 코덱스: 도감 이미지가 보인다.
    - 컨스텔레이션: 화면은 열리지만 새 DB라 게시물이 없다(정상).
  - 아틀라스: "보이저 1호는 지금 지구에서 얼마나 떨어져 있어?" → 웹 검색과 출처를 붙여 약 259억 km로 답했다.
  - 아스테리아: "이번 주 토요일 밤에 서울에서 토성 보고 싶어" → 12월 26일 서울 관측 계획(추천 시간대, 고도 그래프)을 만들었다.
  - 모드를 옮기는 동안 새 JS 오류는 없었다. 백엔드 로그에 4xx/5xx와 Traceback도 없었다.
  - 유니버스 첫 화면의 NASA GIBS 지구 타일 요청은 CORS로 막힌다. 외부 서버 문제이고, 이번 변경과 무관하게 원래 있던 현상이다.
- 검증 후 임시 서버를 끄고 임시 클론을 지웠다.
