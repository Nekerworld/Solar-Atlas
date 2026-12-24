# 2026-12-14 백엔드 Railway 배포 준비

## 한 일

- `backend/config/settings.py`
  - `DATABASE_URL`이 있으면 `dj-database-url`로 그 DB를 쓴다. 없으면 기존 SQLite 그대로다.
  - `SOLAR_DATA_DIR`(Railway Volume)을 두었다. 값이 있으면 다음 항목이 그 아래를 쓴다.
    - Chroma 색인 `chroma_db`(text-embedding-3-large)
    - 도감 DB `codex.sqlite3`(새 설정 `CODEX_DB_PATH`)
    - 업로드 `media`
    - RAG 캐시 `rag_runtime`
  - Railway 환경이면 `RAILWAY_PUBLIC_DOMAIN`과 `healthcheck.railway.app`을 `ALLOWED_HOSTS`에 더한다.
  - whitenoise가 설치돼 있으면 미들웨어를 켠다. 운영(DEBUG 꺼짐)에서는 `CompressedManifestStaticFilesStorage`를 쓴다.
  - `DJANGO_NUM_PROXIES` 환경 변수(DRF `NUM_PROXIES`)를 두었다.
  - 표준 출력 `LOGGING`을 두었다.
- `backend/community/catalog.py`: 도감 DB 경로를 `settings.CODEX_DB_PATH`로 바꿨다.
- 새 명령 `backend/api/management/commands/deploy_data.py`
  - `upload`: `chroma_db`는 tar.gz, `codex.sqlite3`는 gz로 묶는다. S3 호환 저장소(R2)에 해시를 붙인 이름으로 올리고 `deploy/data-manifest.json`을 쓴다.
  - `fetch`: manifest 버전이 데이터 폴더에 없을 때만 받는다. 해시를 확인하고, 다 푼 뒤에 바꿔 끼운다. 실패하면 기존 데이터가 남는다.
  - Git LFS 포인터 파일은 올리지 않는다.
- 새 테스트 `backend/api/test_deploy_data.py`(4개): 왕복, 새 버전 교체, 해시 불일치 때 기존 데이터 유지, LFS 포인터 거부.
- 새 배포 파일
  - `Dockerfile`: python:3.11-slim. seed_chronicle용 nodejs를 설치하고, 빌드 때 collectstatic을 한다.
  - `.dockerignore`: 큰 데이터, 로컬 DB, 프런트 대부분을 뺐다. `frontend/src`, `docs/guide`는 남긴다.
  - `deploy/start.sh`: fetch → rag_runtime 첫 복사 → migrate → seed_atlas → seed_chronicle → gunicorn.
    - gunicorn은 gthread, 워커 1, 스레드 16, 타임아웃 180초다.
  - `railway.json`: Dockerfile 빌드, 헬스체크 `/api/health/`(600초), 실패 시 재시작.
  - `requirements-deploy.txt`: gunicorn, whitenoise, psycopg[binary], dj-database-url, boto3.
  - `.github/workflows/backend-ci.yml`
    - test 작업(sqlite·postgres 행렬): LFS 캐시, check, makemigrations --check, manage.py test.
    - sqlite 쪽만: planner pytest, collectstatic + `check --deploy`.
    - docker 작업: 이미지 빌드.
  - `.gitattributes`에 `*.sh text eol=lf`를 더했다.
  - `.env.example`에 배포 변수를 더했다.
- 문서 `docs/DEPLOY_RAILWAY.md`: 구성, 로컬에서 할 일(R2, upload), Railway에서 할 일, 주의 사항.

## 확인

- `manage.py test` 171개 통과. planner pytest 75개 통과.
- 키와 색인 없이(GMS·JEV·OpenAI 키 비움, 색인 경로 없음) 돌려도 171개가 통과했다.
  - 도감 DB까지 없으면 커뮤니티 테스트 11개가 실패한다. 그래서 CI는 LFS를 받는다.
- 실제 데이터로 `deploy_data`를 왕복했다(로컬 폴더를 저장소로 사용).
  - upload는 29초 걸렸고, `chroma_db` 372MB와 `codex.sqlite3` 26MB가 나왔다.
  - fetch는 10초 걸렸다.
- 받은 데이터 폴더를 `SOLAR_DATA_DIR`로 둔 운영 설정(DEBUG 꺼짐, runserver 8011)을 확인했다.
  - `/api/health/`, `/api/v1/objects/system:alpha-centauri/`(도감 DB), `/api/v1/objects/records/`, `/api/atlas/catalog/`, `/api/planner/health`가 모두 200이었다.
  - `POST /api/knowledge/search/`는 200이었고, 받은 색인에서 목성(나무위키) 문단을 찾았다.
- `check --deploy --fail-level ERROR`에서는 오류가 없었고 경고는 W004(HSTS), W008(SSL 리다이렉트) 2건이었다.
- 시험용 서버(8011)는 끝냈고, 시험 데이터 폴더도 지웠다.

## 확인하지 못한 것

- 배포 패키지(gunicorn, whitenoise, psycopg, dj-database-url, boto3)를 로컬 venv에 설치하지 못했다. 다음 세 가지는 실행해 보지 않았다.
  - Postgres 경로
  - whitenoise 정적 파일
  - R2 실제 업로드
- Postgres 테스트는 CI 행렬에서 처음 돈다.
- 이 컴퓨터에 Docker가 없어 이미지 빌드도 CI에서 처음 돈다. gunicorn은 Windows에서 돌지 않는다.

## 후속: 배포 패키지 설치와 R2 업로드 (같은 날)

- `requirements-deploy.txt`의 첫 줄 주석을 영어로 바꿨다.
  - 원인: pip 24.0이 Windows에서 요구 사항 파일을 cp949로 읽다 한국어 주석(UTF-8)에서 `UnicodeDecodeError`로 멈췄다.
  - 지금은 `requirements.txt`와 함께 ASCII만 들어 있다.
- 사용자가 배포 패키지를 venv에 설치했다. 설치된 버전과 설정 결과는 다음과 같다.
  - 패키지: psycopg, gunicorn, boto3, whitenoise, dj-database-url
  - whitenoise 미들웨어가 켜졌다. 운영 설정의 정적 파일 저장소는 `CompressedManifestStaticFilesStorage`다.
  - `DATABASE_URL=postgres://…`를 주면 엔진이 `django.db.backends.postgresql`로 바뀐다. `CONN_MAX_AGE`는 600, health check는 켜져 있다.
  - Railway 환경변수를 흉내 내면 `ALLOWED_HOSTS`에 공개 도메인과 `healthcheck.railway.app`이 더해졌다.
- 패키지 설치 뒤에도 테스트가 그대로 통과했다: `manage.py test` 171개, planner pytest 75개.
- 운영 설정 점검 결과
  - collectstatic: 154개 복사, 444개 후처리.
  - `check --deploy`: 경고 W004, W008 2건.
  - 테스트 클라이언트로 요청한 결과
    - `/static/admin/css/base.css`: 200
    - 해시가 붙은 주소: 200, `max-age=315360000, immutable`
    - `/admin/login/`: 200
    - `/api/health/`: 200
  - 만든 `backend/staticfiles`는 지웠다.
- R2 버킷 `solar-atlas-deploy-data`에 접속했다(읽기·쓰기 토큰). head_bucket은 성공했고 처음에는 객체가 0개였다.
- `deploy_data upload`는 40초 걸렸다. `deploy/data-manifest.json`이 생겼다.
  - `chroma_db-a5bff0b892c1223e.tar.gz`(389,460,732바이트)
  - `codex.sqlite3-7850d7af030d09d8.gz`(27,080,634바이트)
- R2에서 임시 폴더로 `deploy_data fetch`를 했다.
  - 19초 걸렸고, 풀린 크기는 `chroma_db` 588MB, `codex.sqlite3` 169MB였다.
  - 두 번째 실행은 두 항목 모두 "최신"으로 건너뛰었다.
  - 받은 폴더를 `SOLAR_DATA_DIR`로 두고 확인했다.
    - `codex_entry('system:alpha-centauri')`가 알파 센타우리 행을 돌려줬다.
    - 지식 검색은 200이었고, 첫 결과는 "목성 (나무위키)"였다.
  - 확인 뒤 임시 폴더를 지웠다.
- 아직 확인하지 못한 것
  - 실제 Postgres 접속: 로컬에 Postgres가 없다. CI 행렬과 Railway에서 처음 돈다.
  - gunicorn 실행: Windows에서는 돌지 않는다.
  - Docker 빌드: 이 컴퓨터에 Docker가 없다.

## 후속: Railway 첫 배포 (같은 날)

- 커밋 정리 (사용자 요청으로 이번 한 번만 Claude가 git 작업을 했다)
  - 첫 푸시가 거부됐다. `backend/chroma_db/chroma.sqlite3`(264MB)가 GitHub 100MB 제한을 넘었다.
  - 푸시 안 된 커밋 3개(`2ccb9a7`, `f5cce5b`, `05f1cdf`)를 `git reset --soft origin/master`로 되돌렸다.
  - `git rm -r --cached backend/chroma_db`로 색인 폴더를 Git 추적에서 뺐다. 디스크의 파일은 그대로 있다.
  - 커밋 하나(`0c57365`)로 다시 만들어 푸시했다. 원격 기록에는 62MB짜리 옛 색인이 남아 있다.
- GitHub Actions `backend-ci` #1: test(sqlite), test(postgres), docker 모두 성공했다(2분 31초).
  - Node 20 지원 종료 경고 3건이 나왔다.
- Railway 첫 컨테이너
  - R2 받기: `chroma_db` 약 20초, `codex.sqlite3`는 금방 끝났다.
  - Postgres migrate가 모두 OK였다.
  - seed_atlas: clusters 126, exoplanets 4866, compact 6352, surface 8422.
  - seed_chronicle: 미션 135개, 챕터 1060개.
  - gunicorn 23.0.0이 `0.0.0.0:8080`에서 gthread로 떴다.
- 공개 도메인 `backend-production-2b7b8047.up.railway.app`이 처음에는 400(DisallowedHost)이었다.
  - 원인: 도메인을 컨테이너 시작 뒤에 만들어서, 실행 중인 컨테이너에 `RAILWAY_PUBLIC_DOMAIN`이 없었다.
  - 해결: `DJANGO_ALLOWED_HOSTS`에 도메인을 넣고 다시 배포했다. 바뀌는 동안 잠시 502가 났다.
- 다시 배포한 뒤 외부에서 호출한 결과
  - 200: `/api/health/`, `/api/planner/health`, `/api/atlas/catalog/`(7.6초), `/api/celestial-objects/`, `/api/v1/objects/records/`, `/api/v1/objects/system:alpha-centauri/`, `/admin/login/`, `/static/admin/css/base.css`
  - `POST /api/knowledge/search/`: 200, 10.6초. 첫 결과는 "목성 (나무위키)"였다.
  - 허용하지 않은 Origin에는 CORS 허용 헤더가 붙지 않았다.
