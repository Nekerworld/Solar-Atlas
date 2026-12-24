# 배포·CI/CD 계획 (플래너 통합 → CDN·RAG 분리 → 배포)

이번 작업에서는 코드를 바꾸지 않았다. 구조를 조사하고 계획만 세웠다.

## 조사한 현재 구조

- 8000 `backend/fastapi_app.py`
  - FastAPI가 Django를 감싸는 구조다.
  - FastAPI 경로: `/api/chat`, `/api/chat/stream`, `/api/health`, `/api/celestial-objects`, `/api/knowledge/search`
  - Django 마운트: `/api/atlas`, `/api/v1`(커뮤니티), `/admin`, static
- 8001 `planner_backend/app/main.py`
  - 별도 FastAPI 앱이다(파이썬 약 4,400줄).
  - DB는 SQLAlchemy와 sqlite(`planner_backend/data/planner.sqlite`)다.
  - 모듈을 불러올 때 엔진 생성, 테이블 생성, 마이그레이션이 실행된다. lifespan은 쓰지 않는다.
  - 경로: `/health`, `/api/targets`, `/api/sky*`, `/api/conversations*`, `/api/plans*`, `/api/logs*`, `/api/v2/asteria/*`
  - 8000과 겹치는 경로는 없다. 패키지 이름이 `app`이라는 일반적인 이름이다.
  - CORS 미들웨어를 따로 가진다. 루트 `.env`와 `planner_backend/.env`를 읽는다.
- 프런트
  - `VITE_API_BASE_URL`(8000)과 `VITE_PLANNER_BASE_URL`(8001)을 따로 쓴다.
  - Vite `base`는 `/Solar-Atlas/`다(GitHub Pages 기준).
  - `assetUrl()` 도우미가 있지만, 이를 거치지 않는 에셋 경로 문자열이 약 169곳 있다.
- 크기
  - `frontend/public`·`dist` 1.1GB: assets 777MB(glb 400개, bin 576개, jpg 3,100장 등), sky 137MB, data 75MB, audio 41MB
  - `backend/chroma_db` 588MB(압축하면 약 390MB)
  - `catalog/codex/codex.sqlite3` 177MB: Git LFS, 커뮤니티 카탈로그가 런타임에 읽는다
  - `catalog/sqlite` 34MB
  - `backend/db.sqlite3` 22MB
  - `backend/media` 5.2MB
- Django DB는 sqlite다(`transaction_mode IMMEDIATE`). 운영 설정에는 `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_MEDIA_ROOT` 환경변수가 이미 있다.
- `.github/workflows`는 없다.

## 단계별 계획

### 1. 플래너를 8000으로 통합

- `planner_backend/app`을 `planner` 패키지로 이름을 바꾼다. `app`은 이름이 겹칠 위험이 있다.
- `fastapi_app.py`에서 `app.mount("/api/planner", planner_app)`로 붙인다. CORS는 8000 쪽 하나만 남긴다.
- 프런트는 `VITE_PLANNER_BASE_URL`를 없애고 `${VITE_API_BASE_URL}/api/planner`를 쓴다.
- `scripts/dev.mjs`는 서버 두 개(8000, 5173)만 띄우게 바꾼다.
- 플래너 DB는 SQLAlchemy를 그대로 두고 `PLANNER_DATABASE_URL`로 받게 한다. 운영에서는 Postgres를 쓴다.
- Django ORM으로 옮기는 작업은 배포 뒤에 필요하면 한다.
- 플래너 pytest와 `manage.py test api`를 같은 CI 작업에서 돌린다.

### 2. 운영 준비

- Django와 플래너 DB를 sqlite에서 Postgres로 옮긴다. 데이터 이전에는 dumpdata/loaddata를 쓴다.
- 쿠키와 보안 설정: `CSRF_TRUSTED_ORIGINS`, Secure, SameSite.
- API용 Dockerfile을 만든다(uvicorn). SSE 응답은 프록시에서 버퍼링하지 않도록 설정한다.
- 업로드 미디어는 django-storages로 R2(S3 호환)에 저장한다. 컨테이너 디스크는 재배포하면 사라지기 때문이다.
- `codex.sqlite3`와 `catalog/sqlite`는 LFS에서 빼고, RAG 인덱스처럼 Release asset으로 내려받게 한다. CI가 체크아웃할 때마다 LFS 전송량(무료 월 1GB)을 쓰지 않게 하려는 것이다.

### 3. 정적 에셋 CDN 분리

- `frontend/public`의 무거운 폴더(assets, sky, data, audio)를 Cloudflare R2(전송료 없음)와 연결 도메인으로 옮긴다.
- `VITE_ASSET_BASE_URL`을 추가하고, `assetUrl()`이 그것을 쓰게 한다. 직접 쓴 경로 약 169곳은 `assetUrl()`로 모은다.
- 버킷에 CORS를 설정한다. 다른 출처의 WebGL 텍스처와 glTF는 CORS 응답이 없으면 로드에 실패한다.
- 경로에 버전을 붙이고(`/v<해시>/…`) 긴 캐시를 건다.
- Netlify에는 JS 번들만 올린다. 그래서 `base`도 환경변수로 받게 바꾼다(Netlify는 `/`, GitHub Pages는 `/Solar-Atlas/`). SPA 리다이렉트도 설정한다.

### 4. RAG DB 별도 서버

- Chroma 서버 컨테이너를 쓴다(`chromadb/chroma`, 로컬과 같은 1.5.x로 고정). 볼륨을 붙이고 내부 네트워크에서만 접근하게 한다.
- `store.py`: `CHROMA_HOST`가 있으면 HttpClient를 쓰고, 없으면 지금처럼 PersistentClient를 쓴다. 그러면 로컬 개발은 바뀌지 않는다.
- 인덱스는 manifest(버전, 임베딩 모델과 차원, sha256)와 Release asset으로 관리한다. 배포 때 버전이 바뀌었을 때만 내려받는다.
- 메모리: 3072차원 float32 벡터 23.6k개만 약 290MB다. 그래서 1GB를 넘는 RAM이 필요하다.

### 5. 배포 대상 (권장)

| 구성 | 권장 | 이유 |
|---|---|---|
| 프런트 번들 | Netlify | SSAFY 자료 기준. 에셋을 빼면 작다. |
| 에셋·업로드 미디어 | Cloudflare R2 | 1.1GB 에셋을 방문자마다 내려받으므로 전송료가 없는 곳이 맞다. |
| API·Chroma·Postgres | VM 1대(2GB 이상) + docker compose + Caddy(HTTPS) | 무료 PaaS는 RAM이 적고 디스크가 유지되지 않아 Chroma를 올릴 수 없다. 단일 VM이 가장 단순하다. |

- 도메인은 하나로 맞춘다(`app.<도메인>`, `api.<도메인>`). 커뮤니티 갱신 토큰이 HttpOnly 쿠키다. 프런트가 netlify.app이고 API가 다른 도메인이면 브라우저가 서드파티 쿠키로 막을 수 있다.

### 6. CI/CD (GitHub Actions)

- PR: 백엔드 `manage.py test api`, 플래너 pytest, `vitest run`, `vite build`. LFS는 받지 않는다.
- master 푸시:
  1. Netlify 배포(CLI와 토큰 시크릿).
  2. 에셋이 바뀌었으면 R2에 동기화한다.
  3. API 이미지를 GHCR에 올린다.
  4. VM에 SSH로 접속해 `docker compose pull && up -d`와 `migrate`를 실행한다.
  5. RAG·codex manifest 버전이 바뀌었으면 데이터를 내려받는다.
- 키는 GitHub Secrets와 서버 `.env`에만 둔다.
- git 스테이징·커밋·푸시와 Secrets 등록은 사용자가 한다.

## 권장 순서

1 → 2 → 3 → 4 → 5 → 6.

- 1과 3은 서로 영향이 없어 따로 진행할 수 있다.
- 6의 PR 검사 부분은 1이 끝나면 먼저 붙일 수 있다.
