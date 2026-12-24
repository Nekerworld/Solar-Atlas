# 2026-12-14 프런트 Cloudflare Pages 배포 준비

## 정한 것

- 프런트 호스팅을 Cloudflare Pages로 정했다. Netlify 무료 플랜은 크레딧제라서다.
  - Netlify: 운영 배포 1회에 15크레딧, 월 300크레딧. 다 쓰면 사이트가 멈춘다.
  - Cloudflare Pages: 배포 횟수 과금이 없다. 정적 전송량도 무제한이다.
- 미디어를 R2로 따로 빼지 않았다. Pages 자체가 Cloudflare CDN에서 서빙되고, 파일 수(5,640개)와 최대 파일 크기(25MiB 미만)가 무료 한도 안에 든다.
- 도메인은 사지 않았다. `*.pages.dev`를 쓴다.

## 한 일

- `frontend/vite.config.js`
  - `base`를 `VITE_BASE_PATH` 환경 변수로 바꿀 수 있게 했다. 기본값은 기존과 같은 `/Solar-Atlas/`다.
  - 빌드 산출물 폴더(`build.assetsDir`)를 `_app`으로 바꿨다. `public/assets` 미디어와 섞이지 않게 하려는 것이다.
- `frontend/public/_headers`(새 파일): `/_app/*`는 1년 immutable 캐시. 모든 경로에 `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`을 붙인다.
- `.github/workflows/frontend-deploy.yml`(새 파일)
  - master push와 PR에서 돈다. `frontend/**`나 이 워크플로 파일이 바뀐 경우에만 돈다. 직접 실행도 된다.
  - 순서: npm ci → vitest → `VITE_BASE_PATH=/`로 빌드 → 25MiB 초과 파일 검사 → `cloudflare/wrangler-action@v3`로 `pages deploy`.
  - 운영 배포에서 `VITE_API_BASE_URL` 저장소 변수가 비면 멈춘다.
  - 1.1GB 빌드 결과를 작업 사이 아티팩트로 넘기지 않으려고 한 작업 안에서 빌드하고 배포한다.
- `scripts/dev.mjs`: 출력하는 프런트 주소가 `VITE_BASE_PATH`를 따르게 했다(기본은 기존과 같다).
- `frontend/.env.example`에 `VITE_BASE_PATH`와 Windows Git Bash 주의를 적었다.
- 문서 `docs/DEPLOY_CLOUDFLARE_PAGES.md`(새 파일).

## 확인

- vitest: 72개 파일, 480개 테스트 통과.
- `VITE_BASE_PATH=/`, `VITE_API_BASE_URL=https://backend-production-2b7b8047.up.railway.app`로 빌드했다.
  - 빌드 결과는 5,644개 파일, 1.1GB다. 25MiB를 넘는 파일은 없다.
  - `index.html`의 스크립트 경로는 `/_app/index-….js`다.
  - 빌드된 JS에 `127.0.0.1:8000`이 남아 있지 않다.
  - Windows Git Bash가 처음에 `VITE_BASE_PATH=/`를 `/Program Files/Git/`로 바꿨다. `MSYS2_ENV_CONV_EXCL=VITE_BASE_PATH`로 다시 빌드했다.
- `vite preview`(4180)로 빌드 결과를 확인했다.
  - `/`, `/chronicle`, `/universe`: 모두 200 text/html(SPA 폴백).
  - `/assets/favicon.svg`, `/assets/music/CREDITS.txt`: 200.
- 브라우저 확인
  - 로그인 화면이 떴고, "로그인 없이 사용"이 동작했다.
  - Railway API 호출은 CORS로 막혔다. `127.0.0.1:4180`은 `DJANGO_CORS_ORIGINS`에 없어서다. 예상한 결과다.
- 시험용 빌드 폴더와 preview 서버(pid 43032)를 정리했다.

## 확인하지 못한 것

- 실제 Cloudflare Pages 배포와, Pages 주소에서 Railway API로 보내는 CORS 요청과 쿠키. Pages 프로젝트, 토큰, GitHub 변수를 넣은 뒤 처음 돈다.

## 후속: 첫 배포 확인 (같은 날)

- 사용자가 설정한 것
  - Pages 프로젝트 `solar-atlas`(`solar-atlas.pages.dev`, Git 연결 없음).
  - GitHub 저장소 Secrets: `CLOUDFLARE_API_TOKEN`(Account · Cloudflare Pages · Edit), `CLOUDFLARE_ACCOUNT_ID`.
  - GitHub 저장소 Variable: `VITE_API_BASE_URL`. 처음에는 Secrets 탭에 넣었다가 Variables로 옮겼다.
  - Railway: `DJANGO_CORS_ORIGINS=https://solar-atlas.pages.dev`.
- 커밋 `015cdfa`를 push하자 `frontend-deploy` #1과 `backend-ci` #2가 돌았다. Pages 주소는 23:55:18에 처음 200을 돌려줬다.
- 외부에서 호출한 결과
  - `/`, `/chronicle`, `/universe`: 200 text/html(SPA 폴백).
  - `/assets/favicon.svg`, `/assets/music/CREDITS.txt`, `/assets/music/sb-discovery.mp3`: 200.
  - `/_app/index-….js`: `Cache-Control: public, max-age=31536000, immutable`.
  - `/assets/favicon.svg`: `max-age=0, must-revalidate`에 ETag가 붙고, `x-content-type-options: nosniff`도 붙는다.
- Railway CORS 확인
  - `Origin: https://solar-atlas.pages.dev`로 보낸 GET과 preflight(OPTIONS, authorization·content-type) 모두 200.
  - 응답에 `access-control-allow-origin: https://solar-atlas.pages.dev`와 `access-control-allow-credentials: true`가 붙었다.
- 브라우저 확인(Pages 주소)
  - "로그인 없이 사용"을 누르면 크로니클 화면이 뜬다.
  - Railway 호출 결과
    - `/api/atlas/catalog/clusters/`: 200, 6.8초
    - `/api/v1/objects/records/`: 200, 0.8초
    - `/api/atlas/catalog/extended/`: 200, 5.0초
  - 400 이상으로 실패한 리소스는 없었다.
  - 콘솔에는 NASA GIBS 일별 지구 영상 타일 CORS 오류가 있었다. 해당 날짜 타일이 404라서 생기는 기존 동작이다. 로컬 Origin에서도 404가 나오므로 배포와 관계없다.
