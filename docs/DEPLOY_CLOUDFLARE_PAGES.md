# 프런트 Cloudflare Pages 배포

Vue 프런트(`frontend/`)를 Cloudflare Pages에 올리는 절차다. 백엔드는 [DEPLOY_RAILWAY.md](DEPLOY_RAILWAY.md)를 따른다.

## 구성

- **빌드와 배포:** GitHub Actions `.github/workflows/frontend-deploy.yml`
  - 단위 테스트(vitest) → 운영 빌드 → `wrangler pages deploy`
  - master에 push한 커밋 중 `frontend/`가 바뀐 것만 배포한다. PR에서는 테스트와 빌드만 한다. Actions 화면에서 직접 실행(workflow_dispatch)할 수도 있다.
- **빌드 경로:** 로컬 개발과 GitHub Pages는 `/Solar-Atlas/` 아래에서 돈다. Pages 빌드는 `VITE_BASE_PATH=/`로 루트에서 서빙한다(`frontend/vite.config.js`).
- **빌드 결과 위치:** JS·CSS는 `_app/` 아래에 둔다.
  - `frontend/public/_headers`가 `_app/*`를 1년 동안 캐시한다(immutable).
  - 미디어(`assets/`, `sky/`, `data/`, `audio/`)는 파일을 바꿔도 이름이 같아서, 브라우저가 매번 바뀌었는지 확인한다.
- **SPA 라우팅:** `404.html`이 없으면 Pages는 모르는 경로에 `index.html`을 준다. 그래서 `/chronicle` 같은 직접 링크도 열린다.
- **용량:** 빌드 결과는 약 5,640개 파일, 1.1GB이고, 25MiB를 넘는 파일은 없다. 무료 플랜 한도는 배포당 20,000개, 파일당 25MiB다.
  - 워크플로가 25MiB를 넘는 파일을 찾으면 배포를 멈춘다.
- **재배포:** Pages는 이미 올라간 파일을 다시 보내지 않는다. 첫 배포만 오래 걸리고, 이후에는 바뀐 파일만 올라간다.

## 1. Cloudflare에서 할 일

1. **Pages 프로젝트 만들기:** 로컬 터미널에서 한 번만 실행한다.

   ```powershell
   cd frontend; npx wrangler login
   ```

   ```powershell
   npx wrangler pages project create solar-atlas --production-branch master
   ```

   - 주소는 `https://solar-atlas.pages.dev`가 된다. 이름이 이미 쓰였으면 다른 이름으로 만들고, 아래 `CF_PAGES_PROJECT` 변수에 그 이름을 넣는다.
   - 대시보드에서 만들 때는 Workers & Pages → Create → Pages → **Upload assets**(Direct Upload)를 고른다. Git 연결로 만든 프로젝트에는 wrangler로 올릴 수 없다.
2. **API 토큰 만들기:** My Profile → API Tokens → Create Token → Custom token.
   - 권한: Account → **Cloudflare Pages → Edit**
   - 범위: 이 계정
3. **계정 ID 확인:** Workers & Pages 화면 오른쪽에 있다.

## 2. GitHub 저장소에서 할 일

Settings → Secrets and variables → Actions에 넣는다.

| 종류 | 이름 | 값 |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | 1-2의 토큰 |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | 1-3의 계정 ID |
| Variable | `VITE_API_BASE_URL` | `https://backend-production-2b7b8047.up.railway.app` |
| Variable | `CF_PAGES_PROJECT` | (선택) 프로젝트 이름이 `solar-atlas`가 아닐 때 |
| Variable | `VITE_GOOGLE_MAPS_EMBED_KEY`, `VITE_GOOGLE_MAPS_JS_KEY`, `VITE_GOOGLE_MAPS_MAP_ID` | 브라우저용 지도 키와 지도 ID. 키는 4번에서 만든 브라우저 전용 키를 쓴다 |

- `VITE_API_BASE_URL`이 비어 있으면 운영 배포를 멈춘다. 그대로 빌드하면 로컬 주소(127.0.0.1:8000)로 요청하기 때문이다.
- `VITE_*` 값은 빌드 결과(JS)에 그대로 들어가 누구나 볼 수 있다. 서버 키를 넣으면 안 된다.
- 지도 키가 비어 있어도 배포는 되지만 플래너 지도가 "지도를 불러올 수 없습니다"로 나온다. Actions 실행 결과에 "지도 키 없음" 경고가 뜬다.
- 루트 `.env`는 GitHub에 올라가지 않으므로, 로컬에서 지도가 나와도 여기에 따로 넣어야 한다. 값을 넣거나 바꾼 뒤에는 다시 빌드해야(Actions → frontend-deploy → Run workflow) 사이트에 반영된다.

## 3. Railway에서 할 일

`backend` 서비스 Variables에 다음을 넣는다.

```
DJANGO_CORS_ORIGINS=https://solar-atlas.pages.dev
```

- 이 값이 없으면 브라우저가 CORS 오류로 API 응답을 막는다. 그러면 첫 화면이 "입자를 불러오지 못했어요"에서 멈춘다.
- 커스텀 도메인을 붙이면 쉼표로 이어서 넣는다.
- `DJANGO_COOKIE_SAMESITE=None`은 이미 넣어 두었다. 프런트와 API의 도메인이 다르기 때문이다.

## 4. Google Cloud (지도 키를 쓸 때)

배포 사이트에 넣는 키는 누구나 볼 수 있으므로 서버용 `GOOGLE_MAPS_API_KEY`와 **다른 키**를 만든다. 서버용 키는 서버에서 부르기 때문에 리퍼러로 제한할 수 없다.

1. Google Cloud → API 및 서비스 → 사용자 인증 정보 → API 키 만들기
2. 애플리케이션 제한사항: 웹사이트(HTTP 리퍼러)에 `https://solar-atlas.pages.dev/*`와 `http://localhost:5173/*`를 넣는다.
3. API 제한사항: Maps JavaScript API, Maps Embed API, Places API (New), Geocoding API만 고른다.

## 5. 첫 배포

1. 프런트 파일이 바뀐 커밋을 master에 push하거나, Actions → frontend-deploy → **Run workflow**를 누른다.
2. 첫 배포는 1.1GB를 올리느라 오래 걸린다.
3. 끝나면 확인한다.
   - `https://solar-atlas.pages.dev/`가 열린다.
   - 직접 링크(`/chronicle`)가 열린다.
   - 브라우저 개발자 도구 콘솔에 CORS 오류가 없다.

## 주의

- **Railway CI 대기와의 관계:** 이 워크플로는 프런트가 바뀐 커밋에서만 돈다. 그 커밋에서는 Railway "Wait for CI"가 이 워크플로도 기다린다. 그래서 프런트 테스트가 실패하면 백엔드 배포도 건너뛴다.
- **Windows에서 직접 빌드할 때:** Git Bash에서 `VITE_BASE_PATH=/`를 주면 `/`가 `C:/Program Files/Git/`로 바뀐다. `MSYS2_ENV_CONV_EXCL=VITE_BASE_PATH`를 함께 주거나 PowerShell에서 빌드한다. CI(Linux)에는 이 문제가 없다.
