# 백엔드 Railway 배포

Django 백엔드(단일 서버)를 Railway에 올리는 절차다. 프런트(Netlify 등)와 공개 미디어(CDN)는 이 문서의 범위가 아니다.

## 구성

| 무엇 | 어디에 | 비고 |
|---|---|---|
| Django + gunicorn | Railway 서비스(저장소 루트 `Dockerfile`) | 시작 스크립트 `deploy/start.sh` |
| 회원·커뮤니티·플래너 DB | Railway Postgres | `DATABASE_URL`. 비어 있으면 SQLite |
| Chroma 색인(`chroma_db`, 약 590MB) | Railway Volume(`/data/chroma_db`) | 비공개 R2에서 받는다 |
| 도감 DB(`codex.sqlite3`, 177MB, Git LFS) | Railway Volume(`/data/codex.sqlite3`) | Railway는 Git LFS를 받지 않는다 |
| 업로드 사진, RAG 캐시 | Railway Volume(`/data/media`, `/data/rag_runtime`) | 재배포 뒤에도 남는다 |
| 테스트 | GitHub Actions(`.github/workflows/backend-ci.yml`) | Railway "Wait for CI"와 연결 |

컨테이너 시작 순서(`deploy/start.sh`):

1. `deploy_data fetch`: `deploy/data-manifest.json`의 버전이 Volume에 없을 때만 받는다.
2. `migrate`
3. `seed_atlas`, `seed_chronicle`: 이미 같은 버전이면 바꾸지 않는다. 이어서 게시물이 없으면 Constellation 예시 글을 넣는다.
4. gunicorn: 워커 1개, 스레드 16개, 타임아웃 180초.

Chroma 색인은 여러 프로세스가 함께 쓰기에 안전하지 않아 워커를 1개로 둔다.

## A. 로컬에서 한 번 하는 일

### 1. Cloudflare R2 비공개 버킷

1. Cloudflare 대시보드 → R2 → 버킷을 만든다(예: `solar-atlas-deploy-data`). 공개 접근(Public access)은 켜지 않는다.
   - 색인에 나무위키(CC BY-NC-SA) 문단이 들어 있어 공개 URL로 두면 안 된다.
2. R2 → API 토큰을 2개 만든다. 둘 다 이 버킷 하나로 범위를 제한한다.
   - 올리기용: Object Read & Write. 로컬 `.env`에만 둔다.
   - 받기용: Object Read only. Railway Variables에 넣는다.
3. 계정의 S3 엔드포인트(`https://<account-id>.r2.cloudflarestorage.com`)를 적어 둔다.

### 2. 큰 데이터 올리기

```powershell
venv\Scripts\python.exe -m pip install -r requirements-deploy.txt
```

1. 루트 `.env`에 `DATA_S3_ENDPOINT`, `DATA_S3_BUCKET`, `DATA_S3_ACCESS_KEY_ID`, `DATA_S3_SECRET_ACCESS_KEY`(올리기용)를 넣는다.
2. `git lfs pull`로 `catalog/codex/codex.sqlite3`가 실제 파일인지 확인한다. 포인터 파일이면 명령이 멈춘다.
3. 올린다.

```powershell
cd backend; ..\venv\Scripts\python.exe manage.py deploy_data upload
```

- 압축 크기는 `chroma_db` 약 372MB, `codex.sqlite3` 약 26MB다(2026-12-14 기준).
- 끝나면 `deploy/data-manifest.json`이 생긴다. 이 파일과 배포 파일을 커밋하고 푸시한다.
  - 배포 파일: `Dockerfile`, `.dockerignore`, `railway.json`, `deploy/`, `requirements-deploy.txt`, `.github/workflows/`

색인이나 도감 DB를 바꾼 뒤에도 같은 명령을 실행하고 manifest를 커밋하면 된다. 다음 배포 때 서버가 새 버전만 받는다. 바뀐 항목만 올리려면 `--only chroma_db`를 쓴다.

## B. Railway에서 할 일

1. **계정과 플랜**
   - 무료 체험은 Volume이 0.5GB까지라 부족하다. Hobby 플랜($5/월 + 사용량)이 필요하다.
   - Workspace → Usage에서 사용량 상한(hard limit)을 건다.
2. **프로젝트 만들기**
   - New Project → Deploy from GitHub repo → 이 저장소를 고른다.
   - 비공개 저장소이므로 Railway GitHub 앱에 이 저장소 접근을 허락한다.
   - 루트의 `railway.json` 때문에 Dockerfile로 빌드한다.
3. **Postgres 추가:** 프로젝트 화면에서 New → Database → PostgreSQL.
4. **Volume 추가:** 백엔드 서비스 → Settings → Volume → 마운트 경로 `/data`.
   - 크기는 5GB 이상을 권한다. 받는 동안 압축 파일, 푼 폴더, 기존 폴더가 잠시 함께 있어서 최대 약 2GB를 쓴다.
5. **Variables(백엔드 서비스)**

   | 이름 | 값 |
   |---|---|
   | `DJANGO_SECRET_KEY` | `python -c "import secrets; print(secrets.token_urlsafe(50))"`로 만든 값 |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (참조 변수) |
   | `SOLAR_DATA_DIR` | `/data` |
   | `DATA_S3_ENDPOINT`, `DATA_S3_BUCKET` | A-1의 값 |
   | `DATA_S3_ACCESS_KEY_ID`, `DATA_S3_SECRET_ACCESS_KEY` | 받기용(읽기 전용) 토큰 |
   | `DJANGO_CORS_ORIGINS` | 프런트 주소. 예: `https://solar-atlas.netlify.app`. 프런트 배포 전에는 비워 둔다 |
   | `DJANGO_COOKIE_SAMESITE` | `None`. 프런트와 API 도메인이 다르기 때문 |
   | `DJANGO_NUM_PROXIES` | `1`. 요청 제한이 사용자 IP를 구분하도록 |
   | `GMS_KEY`, `JEV_KEY`, `GOOGLE_MAPS_API_KEY` | 로컬 `.env`와 같은 값 |
   | `OPENAI_EMBEDDING_KEY` | 질문 임베딩용. 없으면 GMS로 임베딩한다 |
   | `PLANNER_ROUTES_ENABLED` 등 | 선택. `.env.example` 참고 |

   - `DJANGO_ALLOWED_HOSTS`는 비워 둬도 된다. Railway 공개 도메인과 헬스체크 호스트는 자동으로 허용한다(`config/settings.py`). 커스텀 도메인을 붙이면 그 도메인을 넣는다.
6. **공개 도메인:** 서비스 → Settings → Networking → Generate Domain. 포트는 Railway가 주는 `PORT`를 쓴다.
7. **CI 연결:** 서비스 → Settings → Source에서 다음을 설정한다.
   - 배포 브랜치: `master`
   - **Wait for CI**: 켠다. `backend-ci`가 통과한 커밋만 배포된다.
8. **첫 배포 확인**
   - Deployments → 로그에서 `chroma_db: 준비 완료`, `codex.sqlite3: 준비 완료`, migrate, gunicorn 시작 순서를 본다.
   - 첫 배포는 데이터 받기 때문에 몇 분 걸린다. 헬스체크 대기는 600초로 잡혀 있다(`railway.json`).
   - `https://<도메인>/api/health/`가 200인지 본다.
9. **관리자 계정:** Railway CLI로 컨테이너에 접속해 만든다.

   ```powershell
   railway ssh
   ```

   접속한 뒤 `cd /app/backend && python manage.py createsuperuser`를 실행한다.
10. **프런트 배포 뒤:**
    - `DJANGO_CORS_ORIGINS`에 프런트 주소를 넣으면 Railway가 다시 배포한다.
    - 프런트의 API 주소는 Railway 도메인으로 둔다.

## 운영 데이터

- 운영 DB는 빈 상태로 시작한다. 로컬 SQLite의 회원·게시물(테스트 데이터)은 옮기지 않는다.
- **Constellation 예시 글:** `deploy/start.sh`가 게시물이 하나도 없을 때만 넣는다(`load_constellation_sample --if-empty`). 예시 사진은 `/data/media`로 복사된다.
  - 운영의 예시 계정은 비밀번호가 없어 로그인할 수 없다. 같은 아이디를 쓰는 실제 사용자가 있으면 아무것도 넣지 않는다.
- **개발 서버도 운영의 글과 계정을 쓴다:** Vite가 `/__constellation/api/v1/`을 운영 서버로 넘긴다(`frontend/communityProxy.js`). 개발 서버에서 쓴 글, 댓글, 가입은 운영에 바로 남는다.
  - 로컬 DB로 시험하려면 `node scripts/dev.mjs --local-community`로 띄운다. Railway 도메인이 바뀌면 `communityProxy.js`의 `PRODUCTION_API`를 고친다.

## 주의

- **서로 다른 도메인의 쿠키:** 프런트(`*.netlify.app`)와 API(`*.up.railway.app`)는 서로 다른 사이트라 갱신 토큰 쿠키가 서드파티 쿠키가 된다. Safari처럼 서드파티 쿠키를 막는 브라우저에서는 새로고침 뒤 로그인이 풀릴 수 있다. 같은 도메인 아래 하위 도메인(`atlas.example.com` + `api.example.com`)을 쓰면 해결된다.
- **Wait for CI:** Railway 포럼에 배포가 "Waiting for CI"에서 멈춘다는 보고와 Redeploy 뒤 설정이 풀린다는 보고가 있다. 배포가 안 되면 이 설정부터 본다.
- **GitHub LFS 대역폭:** CI는 LFS 객체를 Actions 캐시에 두므로 `codex.sqlite3`가 바뀔 때만 다시 받는다.
- **HTTPS:** Railway 앞단이 처리한다. `SECURE_SSL_REDIRECT`와 HSTS는 켜지 않았다(`check --deploy` 경고 2건). 커스텀 도메인이 HTTPS로 확실히 동작한 뒤 `DJANGO_HSTS_SECONDS`로 켤 수 있다.
