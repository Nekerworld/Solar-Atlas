# 개발 기록 2026-12-13: 커뮤니티 3순위(사진 업로드·검색)와 인증 보안 강화

> 작업 중에 남기는 원본 기록이다. README·API 명세·ERD 같은 최종 문서는 이 기록들을 모아 나중에 정리한다.

## 1. 배경과 목표

- HANDOFF 문서에서 커뮤니티의 "다음 단계"로 정한 항목을 구현했다.
  - 커스텀 이미지 업로드와 크롭
  - EXIF 촬영 시각·위치로 하늘을 자동 연결
  - 사용자·천체·태그 검색
- 보안 검토 과제였던 "refresh 토큰을 localStorage에 두는 XSS 위험"을 해소했다. 인증 경로도 함께 강화했다.
- DM은 운영 부담 때문에 이번 범위에서 뺐다.

## 2. 기능 1: 직접 찍은 사진 올리기

### 사용자 흐름

1. 진입 경로는 두 가지다. Constellation "만들기"(`/constellation/new`)의 **내 사진 올리기** 버튼, 또는 `/constellation/upload`로 바로 들어온다.
2. 사진을 고르거나 끌어다 놓는다.
   - 형식은 JPEG·PNG·WebP이고, 원본은 25MB까지 받는다.
3. 자를 비율을 고른다(원본·1:1·4:5·16:9).
   - 끌기와 화살표 키로 위치를, 슬라이더와 휠로 확대(1~4배)를 맞춘다.
4. JPEG에 EXIF가 있으면 "사진에서 찾은 촬영 정보"가 나온다.
   - 촬영 시각은 수정할 수 있다. 시간대가 기록되지 않은 사진이면 브라우저 시간대로 읽었다고 알린다.
   - 촬영 위치는 0.1° 단위로 반올림해 보여 준다.
   - **"이 사진에 그날 밤 하늘 연결하기"** 체크박스가 있다. 기본값은 꺼짐이고, 사용자가 직접 켜야 한다.
5. 제목(필수)과 설명을 적는다. `#태그`를 쓰면 화면에 미리 보여 준다.
6. 찍은 천체(선택)는 검색 API로 코덱스 천체를 찾아 고른다.
7. 올리면 게시물 상세 화면으로 이동한다.

### 연결된 하늘

- 체크했을 때 저장하는 하늘(`sky`)은 다음과 같다.
  - 관측지와 시각: `body: earth`, EXIF 위치, 촬영 시각
  - 시선 기본값: 남쪽(방위 180°), 고도 45°, 시야 70°
- 게시물의 **"그날 밤 하늘 열기"**를 누르면 플라네타리움이 그 시각, 그 위치의 하늘로 열린다.
- 촬영 시각이 천문 이벤트 밤에 들면 이벤트가 자동으로 분류된다. 예: 12/14 촬영이면 `2026-geminids`.
- 게시물 연결의 "같은 밤"에 플라네타리움 장면과 하늘을 연결한 실제 사진이 함께 묶인다.
- 하늘이 없는 사진에는 "장면 열기"와 "이 장면에서 출발" 버튼을 숨긴다.

### 개인정보 처리

| 항목 | 처리 |
|---|---|
| 원본 EXIF(GPS 포함) | 브라우저에서 canvas로 다시 그려 업로드하므로 1차로 제거된다. 서버가 JPEG로 다시 인코딩하면서 2차로 제거된다. 테스트로 확인했다 |
| 촬영 위치 | 사용자가 체크했을 때만 저장한다. 서버가 0.1°(약 10km) 단위로 반올림해 저장한다 |
| 하늘 연결 | 지구(`earth`)만 허용한다. 직접 찍은 사진이 다른 천체의 하늘일 수는 없다 |

### 업로드 크기 처리

- 브라우저: 자른 결과가 5MB를 넘으면 품질과 크기를 단계적으로 낮춰 다시 만든다.
  - 순서: 2048px·0.9 → 2048px·0.8 → 1600px·0.8 → 1280px·0.75
- 서버: `Content-Length`가 6MB를 넘으면 본문을 읽기 전에 **413**으로 거절한다.
- 기존 5MB·1,600만 픽셀 검증은 그대로 둔다.

## 3. 기능 2: 검색과 해시태그

### 해시태그

- 제목과 설명에 쓴 `#태그`를 게시할 때 자동으로 모은다. 수정해도 다시 모은다.
  - 규칙: 글자·숫자·밑줄로 1~30자, 소문자로 통일, NFC 정규화, 최대 10개
- 저장 형식은 `SkyShot.tags = "|태그1|태그2|"`다.
  - SQLite에서는 JSONField 포함 검색(`contains`)을 쓸 수 없어서 구분자로 감싼 문자열로 정했다.
  - `|태그|`를 찾으면 **정확히 일치하는 태그**만 고를 수 있다. '유성'으로 찾아도 '유성우' 게시물은 나오지 않는다.
- 기존 게시물의 태그는 마이그레이션(RunPython)에서 채웠다.
- 게시물 카드와 상세 화면에 태그 칩을 표시한다. 칩을 누르면 `/constellation/search?tag=...`로 간다.

### 검색 화면 (`/constellation/search`, 왼쪽 메뉴 "검색")

- 검색어 입력은 350ms 디바운스한다. 검색어는 주소(`?q=` 또는 `?tag=`)에 둔다. `#`으로 시작하면 태그 검색이 된다.
- 결과는 사용자·천체·태그 묶음과 그 아래 게시물 그리드로 보여 준다. 게시물은 "더 보기"로 다음 페이지를 불러온다.
- 검색어가 없으면 "많이 쓰는 태그"를 보여 준다.
- 천체를 누르면 `탐색?subject=` 필터로, 사용자를 누르면 프로필로 간다.

### 검색 순위

| 대상 | 순위 기준 |
|---|---|
| 사용자 | 아이디 정확 일치 → 앞부분 일치 → 게시물 수 |
| 천체 | 코덱스 `entry` 테이블(약 17.7만 행)에서 찾는다. 제목 정확 일치 → 앞부분 일치 → 짧은 제목 순으로 정렬한 뒤, 게시물이 있는 천체를 앞에 둔다. `eggs` 분류는 뺀다. LIKE 특수문자는 이스케이프한다 |
| 태그 | 정확 일치 → 앞부분 일치 → 게시물 수 |

## 4. 기능 3: 인증 보안 강화

### 변경 전후

| 항목 | 이전 | 이후 |
|---|---|---|
| refresh 토큰 | localStorage(자바스크립트로 읽을 수 있음) | **HttpOnly 쿠키** `atlas_refresh`. 경로 `/api/v1/accounts/`, 수명 1일 |
| access 토큰(5분) | sessionStorage | **메모리에만** 보관. 새로고침하면 쿠키로 다시 발급받는다 |
| localStorage | 토큰 저장 | 비밀이 아닌 로그인 상태 표시(`solarAtlas.communityAuth = {epoch}`)만. 탭 사이의 로그인·로그아웃 동기화에 쓴다 |
| CSRF | 해당 없음(헤더 인증) | 쿠키를 쓰는 로그인·갱신·로그아웃 요청에 `X-Atlas-Client: 1` 헤더를 요구한다. 다른 출처는 CORS 사전 요청 단계에서 막힌다 |
| 로그아웃 | access 토큰이 필요하고 본문으로 refresh를 보냄 | 쿠키만으로 블랙리스트에 올리고 쿠키를 지운다. access가 만료돼도 로그아웃된다 |
| 로그인 시도 제한 | IP당 10회/분 | 여기에 더해 **아이디당 실패 20회/시간**. 대소문자 구분 없이 세고, 성공한 로그인은 세지 않는다 |
| 토큰 갱신 제한 | 없음 | 60회/분 |

### 그 밖의 결정

- **이전 버전 사용자**: localStorage에 남아 있던 refresh 토큰을 처음 한 번만 본문으로 보내 쿠키로 옮기고, 즉시 지운다. 사용자는 다시 로그인하지 않아도 된다.
- **사용자 정의 헤더의 범위**: `accounts/` 요청에만 붙인다. 모든 요청에 붙이면 게스트의 조회 요청까지 CORS 사전 요청이 생긴다.
- **여러 탭**: 갱신은 `navigator.locks`로 탭 사이에서 한 번에 하나만 돈다. 회전된 토큰을 탭끼리 서로 무효로 만드는 일을 막는다.
- **운영 HSTS**: `DJANGO_HSTS_SECONDS` 환경 변수로만 켠다. 기본값은 0이다.

### 배포 설정

- 로컬(`127.0.0.1:5173` → `:8000`)은 같은 사이트라 `SameSite=Lax`로 동작한다.
- 프론트(github.io)와 API가 다른 도메인이면 `DJANGO_COOKIE_SAMESITE=None`과 HTTPS가 필요하다. `None`이면 쿠키에 `Secure`가 자동으로 붙는다.
- 쿠키를 주고받도록 FastAPI의 `CORSMiddleware`와 Django의 `CORS_ALLOW_CREDENTIALS`를 모두 `True`로 바꿨다.

## 5. API 변경 (`/api/v1/`)

| 메서드 | 경로 | 변경 | 설명 |
|---|---|---|---|
| POST | `accounts/login/` | 변경 | 응답 본문은 `{access}`뿐이다. refresh는 `Set-Cookie`로 준다. `X-Atlas-Client` 헤더가 필요하다 |
| POST | `accounts/refresh/` | 변경 | 쿠키로 갱신한다. 응답 `{access}`와 함께 회전된 쿠키를 준다. 실패하면 401을 주고 쿠키를 지운다 |
| POST | `accounts/logout/` | 변경 | 쿠키의 토큰을 블랙리스트에 올리고 쿠키를 지운다(204). 인증은 필요 없고 헤더만 필요하다 |
| GET | `search/?q=` | 신규 | `{q, users[], objects[], tags[], posts}`. q는 1~40자 |
| GET | `tags/` | 신규 | 최근 게시물 500개에서 많이 쓴 태그 12개 `[{tag, posts}]` |
| GET | `sky-shots/?tag=&q=` | 파라미터 추가 | `tag`는 정확 일치. `q`는 제목·설명·태그 검색이고 단어 최대 5개를 AND로 묶는다 |
| POST | `sky-shots/` | 변경 | `mode=photo`를 받는다. 이때 `sky`는 선택이다. 6MB를 넘으면 413 |
| GET | `sky-shots/*` | 필드 추가 | 응답에 `tags: string[]`를 더했다 |

## 6. DB 변경 (마이그레이션 `community/0006_photo_tags`)

- `SkyShot.mode`에 `photo`(Photo)를 추가했다.
- `SkyShot.tags`를 추가했다. `CharField(340)`, 기본값은 빈 문자열이다.
- 제약 `community_shot_has_state`를 바꿨다.
  - ground: `sky`가 필수
  - photo: 제약 없음
  - 나머지 모드: `scene`이 필수
- RunPython으로 기존 게시물의 태그를 채운다.
- 다른 환경에서는 `python manage.py migrate community`가 필요하다. 로컬 DB에는 이미 적용했다.

## 7. 파일

### 새 파일

| 파일 | 역할 |
|---|---|
| `backend/community/auth.py` | 쿠키 기반 Login·Refresh·Logout, 아이디별 로그인 제한, CSRF 헤더 검사 |
| `backend/community/search.py` | 통합 검색과 인기 태그 API |
| `backend/community/tags.py` | 해시태그 추출과 정규화 |
| `backend/community/migrations/0006_photo_tags.py` | 위 DB 변경 |
| `frontend/src/constellation/exif.js` | JPEG EXIF 파서(촬영 시각·시간대·GPS). 리틀·빅 엔디언을 모두 읽는다 |
| `frontend/src/constellation/components/PhotoCropper.vue` | 사진 자르기(비율·끌기·확대·키보드), JPEG 출력 |
| `frontend/src/constellation/views/UploadPhotoView.vue` | 사진 올리기 화면 |
| `frontend/src/constellation/views/SearchView.vue` | 검색 화면 |
| `frontend/tests/unit/photoExif.test.js` | EXIF 파서 테스트 3개 |

### 수정한 파일

| 파일 | 수정 내용 |
|---|---|
| `backend/community/views.py` | photo 모드 검증(위치 반올림, 지구만 허용, 이벤트 매칭), 태그 수집, `tag`·`q` 필터, 업로드 크기 사전 검사. 예전 Login·Logout 클래스는 `auth.py`로 옮겼다 |
| `backend/community/models.py` | `Mode.PHOTO`, `tags` 필드, 제약 변경 |
| `backend/community/urls.py` | auth와 search 라우트 |
| `backend/community/constellation.py` | "같은 밤" 연결에 하늘을 연결한 photo 포함 |
| `backend/community/tests.py` | 쿠키 인증에 맞춰 기존 테스트를 고쳤다. 아이디별 로그인 제한, 사진·검색 테스트를 추가했다 |
| `backend/config/settings.py` | 쿠키 SameSite·Secure 설정, `CORS_ALLOW_CREDENTIALS`, `x-atlas-client` 허용, 업로드 상한, 요청 제한(login_user·refresh·search), HSTS |
| `backend/fastapi_app.py` | `allow_credentials=True` |
| `frontend/src/api/communityApi.js` | 토큰 저장 방식 전면 교체(쿠키와 메모리), 이전 토큰 이전, 탭 동기화 |
| `frontend/src/constellation/shared.js` | `photo` 라벨, `canOpenScene`, 사진 장면 요약 |
| `frontend/src/data/sceneShare.js` | 하늘을 연결한 photo는 플라네타리움으로 연다 |
| `PostCard.vue`, `PostView.vue` | 태그 칩, 하늘 없는 사진의 열기·리믹스 버튼 숨김 |
| `ModeBadge.vue`, `routes.js`, `ConstellationLayout.vue`, `CreateView.vue` | 배지 색, 라우트(`upload`, `search`), 메뉴 "검색", 업로드 진입 버튼 |

## 8. 검증

- **백엔드**
  - `manage.py test community`: 18개 통과(기존 14개 + 새로 4개)
  - `manage.py test api`: 125개 통과
  - 플래너 `pytest`: 77개 통과
- **프론트**
  - `vitest run`: 53개 파일, 403개 통과(EXIF 3개 추가)
  - `vite build`: 성공
- **브라우저** (로컬 임시 계정으로 확인한 뒤 계정·게시물·사진 파일을 모두 지웠다)
  - 로그인한 뒤 localStorage에는 epoch만 있었다. `document.cookie`로는 토큰이 보이지 않았다.
  - 전체 새로고침 뒤에도 쿠키로 세션이 복원됐다.
  - 빅엔디언 EXIF JPEG를 올려 시각과 위치를 인식했다. 1:1로 잘라 게시했다.
    - 서버에 저장된 파일은 200×200이었고 EXIF가 없었다.
    - 위치는 37.6/127.0으로 저장됐고, 이벤트 `2026-geminids`와 태그가 자동으로 붙었다.
  - 검색(천체·태그·게시물)과 태그 링크가 동작했다. "그날 밤 하늘 열기"를 누르면 플라네타리움이 2026-12-14 01:30 하늘로 열렸다.
  - 로그아웃 뒤 쿠키로 갱신하면 401이 났다. 로그인 상태 표시도 지워졌다.
- **브라우저로 확인하지 못한 것**: 이전 localStorage 토큰을 쿠키로 옮기는 경로(서버 쪽은 테스트로 확인), 여러 탭 동기화.

## 9. 남은 일과 주의점

- 다른 도메인에 배포할 때는 `DJANGO_COOKIE_SAMESITE=None`과 HTTPS가 필요하다. 서드파티 쿠키를 막는 브라우저에서는 로그인 유지가 깨질 수 있다. 같은 사이트의 하위 도메인(예: `api.` + 프론트 도메인)으로 API를 두는 편이 가장 안전하다.
- HEIC 사진은 받지 않는다. PNG·WebP는 EXIF를 읽지 않는다. 그래서 하늘을 연결하려면 JPEG여야 한다.
- 위치 정보가 없는 사진에 현재 위치나 지도로 하늘을 연결하는 기능은 아직 없다.
- CSP(Content-Security-Policy) 헤더는 아직 없다. Three.js 워커와 외부 지도·타일 사용을 점검한 뒤에 넣어야 한다.
- 관련 문서를 갱신해야 한다: `docs/API.md`, `docs/openapi.json`, `docs/REQUIREMENT_TRACEABILITY.md`, ERD.
