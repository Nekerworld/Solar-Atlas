# Solar Atlas 인수인계 문서 (2026-12-13 기준)

다른 에이전트가 이어서 작업할 수 있도록 프로젝트 위치, 구조, 개발 이력, 분석 요령을 정리했다.

---

## 0. 먼저 지켜야 할 규칙

| 규칙 | 내용 |
|---|---|
| 언어 | 사용자에게는 **항상 한국어**로 답한다 (wrap-up·계획 단계명 포함) |
| Git | **commit / push 금지.** 사용자가 직접 한다. 변경은 작업 트리에만 남긴다 |
| 사용자 수정 | 사용자가 파일을 손으로 고치는 일이 잦다. 디스크의 변경은 의도된 것이니 되돌리지 않는다 |
| 서버 | 사용자가 띄운 개발 서버(5173, 8000)가 보통 이미 돌고 있다. **내가 띄운 프로세스만** 끈다. uvicorn은 자동 리로드된다 |
| README | 루트 `README.md` 맨 위에 "수정 금지"라고 적혀 있다. 개발이 끝난 뒤 한꺼번에 고칠 예정이다 |
| 성능 목표 | 품질 프리셋: low = 팀원 노트북 60fps, balanced = 사용자 PC 100fps, high = 사용자 PC 60fps. ultra-low 모드는 만들지 않는다 |
| 오디세이 범위 | 비행은 Cruise(No Man's Sky식) 하나뿐이다. Principia(KSP식 뉴턴 비행)는 만들었다가 **삭제했으니 되살리지 않는다**. 천체는 자전만 하고 공전하지 않는다. 착륙 고도화와 심우주 확장은 나중 일 |
| 일정 | 릴리스 목표는 **2026-12-24**. 사용자의 Notion 계획 페이지: 공정표 `4297d05632fb81ec95a3f40e03a9165a`, 개선안 `4217d05632fb809ebb21d03b74353c90` |
| 제출 | SSAFY 최종 프로젝트다. 제출은 GitLab이지만 작업은 GitHub(`nekerworld/Solar-Atlas`)에서 한다. 사용자가 개발을 끝낸 뒤 SSAFY 규격(문서·ERD·API 명세)에 맞출 예정이다. 협업 규칙(브랜치·커밋 컨벤션)은 지키지 않아도 된다고 했다 |

---

## 1. 경로와 실행

- **프로젝트 루트**: `C:\YS\Projects\solar-atlas-the-next`
- **배포 주소**: https://nekerworld.github.io/Solar-Atlas/ (base path `/Solar-Atlas/`)
- **SSAFY 설계 강의 자료**(참고용, 이미지 PDF): `C:\YS\업무\2026_SSAFY\SSAFY_Repo\SSAFY\lecture.pdf`

| 서버 | 폴더 | 포트 | 역할 |
|---|---|---:|---|
| 프론트엔드 | `frontend` | 5173 | Vue 3.5 + Three.js 0.140 + Vite 8 |
| 지식 검색 백엔드 | `backend` | 8000 | FastAPI(`fastapi_app.py`) 안에 Django/DRF를 얹은 구조. RAG, 아틀라스 API, 커뮤니티 |
| 플래너 백엔드 | `planner_backend` | 8001 | LangGraph 관측 계획 Agent와 Tool, 천구 계산 |

```powershell
node scripts/dev.mjs          # 8000 → 8001 → 5173 순서로 모두 띄운다 (첫 실행 때 venv 준비)
```

- 접속: `http://127.0.0.1:5173/Solar-Atlas/`
- Python 가상환경은 루트의 `venv`다. Django 명령은 `backend` 폴더에서 `..\venv\Scripts\python.exe manage.py …`로 실행한다.
- 키는 루트 `.env`(`.env.example` 참고)에 둔다. 커밋하지 않는다.

### 검증 명령

```powershell
cd frontend; npx vite build                 # 빌드
cd frontend; npx vitest run                 # 단위 테스트 (현재 400개 통과)
cd backend; ..\venv\Scripts\python.exe manage.py test community   # 커뮤니티 테스트 (현재 14개 통과)
cd backend; ..\venv\Scripts\python.exe manage.py test api         # RAG·아틀라스 API 테스트
cd planner_backend; ..\venv\Scripts\python.exe -m pytest          # 플래너 테스트
```

---

## 2. 저장소 지도: 어디를 보면 되는가

### 프론트엔드 `frontend/src`

| 경로 | 내용 | 분석 우선순위 |
|---|---|---|
| `bootstrap.js`, `main.js`, `App.vue` | 시작 흐름이다. 로그인 게이트(checking/login/open), 로딩 화면, 모드 전환 버튼, 유틸 버튼 | ★★★ 가장 먼저 |
| `router.js`, `data/appRoute.js`, `data/viewMode.js` | 모드별 주소(`MODE_PATHS`), 현재 모드, 모드 전환 | ★★★ |
| `views/*View.vue` | 모드 화면: Solar(Universe), Ground(Planetarium), Planner, Odyssey, Genesis, Sandbox, Chronicle | ★★★ |
| `scene/` | Three.js 장면 코드. `solarScene.js`(유니버스), `odyssey/`, `sandbox/`(물리는 `engine.worker.js`, `physics.js`), `chronicle/`, `genesis*.js`, `nebula*.js` | ★★ 해당 모드 작업 때 |
| `components/` | 공용 UI: `AppSettings.vue`(설정), `AtlasCodex.vue`(코덱스), `CommunityPanel.vue`(3D 앱 안의 촬영·게시 창), `LoginScreen.vue`, `LoadingScreen.vue`, `DebugPanel.vue`, `MusicPlayer.vue` | ★★ |
| `data/` | 카탈로그·상태·유틸. `store.js`, `sceneShare.js`(게시물 장면 복원), `odysseyProgress.js`, `accountSync.js`(계정 동기화), `confirmDialog.js`(앱 공용 확인 창), `preferences.js`(품질 프리셋) | ★★ |
| `constellation/` | **커뮤니티(Constellation)**. 3D 앱 위에 z-index 1000으로 겹치는 중첩 라우트다. `routes.js`, `ConstellationLayout.vue`, `shared.js`, `atlasBridge.js`(3D 앱과 연결), `views/`, `components/` | ★★★ 최근 작업 |
| `api/communityApi.js`, `api/atlas.js` | 백엔드 호출. JWT 세션 관리와 친절한 오류 문구도 여기에 있다 | ★★ |
| `planner/` | 플래너 화면 하위 모듈 | ★ |

### 백엔드 `backend`

| 경로 | 내용 |
|---|---|
| `fastapi_app.py` | FastAPI 진입점. Django를 마운트한다 |
| `config/` | Django 설정 (simplejwt: access 5분, refresh 1일, rotation과 blacklist 사용) |
| `api/` | RAG 채팅(`chat_*.py`), 아틀라스 API(`atlas_views.py`), 크로니클(`chronicle_views.py`). 테스트가 많다 |
| `community/` | **커뮤니티 앱**. `models.py`, `views.py`(게시물·계정), `interactions.py`(댓글·좋아요·신고), `constellation.py`(피드 추천·컬렉션·이벤트·천체 추천), `social.py`(저장·팔로우·알림·관측 인증·챌린지), `account_data.py`(계정별 기록 동기화), `tests.py` |
| `rag/`, `rag_runtime/`, `chroma_db/` | RAG 색인과 검색 |
| `db.sqlite3`, `media/` | 로컬 DB와 업로드 파일 |

### 기타

| 경로 | 내용 |
|---|---|
| `planner_backend/app/` | LangGraph Agent: `engine.py`(그래프), `fsm.py`, `evaluator.py`, `llm.py`, `tools/`. 설계는 `docs/AGENT_WORKFLOW.md`, `docs/TOOL_SPEC.md` |
| `catalog/` | 코덱스 SQLite(`catalog/sqlite`)와 천체 목록. 추천 API가 `entry` 테이블을 쓴다 |
| `crawling/` | 위키 등 이중 언어 수집기 |
| `scripts/` | `dev.mjs`(실행), 성운·궤적 베이크 스크립트(Blender 포함), 코덱스 DB와 RAG 색인 생성 스크립트 |
| `data/` | chronicle·genesis·sandbox 원본 데이터, README 미디어 |
| `docs/` | `API.md`, `openapi.json`, `REQUIREMENT_TRACEABILITY.md`(요구사항 추적), `TEST_REPORT.md`, `performance-report.md`, `LOW_SPEC_TEST_*.md`, `team-onboarding/index.html`(팀 온보딩 페이지와 아키텍처 다이어그램) |

**분석 요령**
- 처음이라면 `docs/team-onboarding/index.html`과 `architecture.mmd`로 전체 그림을 먼저 잡는다. 그다음 `App.vue` → `router.js` → 맡은 모드의 `views/*View.vue` → `scene/` 순서로 내려간다.
- 파일이 매우 크다. `SandboxView.vue`는 1600줄이 넘는다. 통째로 읽지 말고 grep으로 함수 위치를 찾아 그 부분만 읽는다.
- 코드 주석은 한국어로 "왜"를 설명한다. 새 코드도 같은 문체를 따른다.
- 모드 사이를 잇는 코드는 `data/modeLinks.js`, `data/handoff.js`, `data/sceneShare.js`, `constellation/atlasBridge.js`에 있다.

---

## 3. 개발 이력 (커밋 114개, 2026-11-23 ~ 12-11, 그 뒤 미커밋 작업)

### 3-1. 기반 (11/23 ~ 11/25)
- `a8d960c` 처음 커밋. 오픈소스 Vue 태양계 모델에서 출발했다 (package.json의 author가 그 흔적).
- 의존성 문제를 정리했다. 지상 천구(플라네타리움) 번들을 저장소 안에 포함시켰다.
- 모드 스위치 버튼과 전환 애니메이션, 게임패드 입력, 설정 버튼을 만들었다.
- **유니버스 스케일 확장**: 국부 은하군, 우리은하, 성단, 성간 우주 스코프의 바디피커, 별자리 천체를 넣었다.
- **성운**: 게·말머리·개미·나선 성운을 넣고, 오리온자리 분자운 복합체를 계층 구조로 만들었다.

### 3-2. 모드 확장과 데이터 (11/26 ~ 11/29)
- `f1c19eb`~`8c9f92c`: **Genesis**(별의 일생), **Sandbox**(N체 중력 실험), **Chronicle**(우주 탐사 임무 재현) 모드의 첫 구현.
- 외계 행성, 특수 천체, 목성·천왕성·해왕성 고리, 음악 플레이어를 추가했다.
- 오리온 B와 분자운 전체를 **Blender로 모델링해 베이크**하는 방식으로 바꿨다 (`scripts/bake_*.py`).
- `54ba00f` 데이터 관리를 DB로 옮겼다. 코덱스(도감)를 SQLite로 만들고 이미지와 레이아웃을 붙였다.
- 플라네타리움을 1~6차에 걸쳐 개선했다. 플래너 1~3차, 크로니클의 아폴로 11, 화면 전환 연출, 아틀라스·아스테리아(마스코트) 애니메이션도 이 시기다.
- RAG용 DB를 추가했다.

### 3-3. 심화 (11/30 ~ 12/04)
- 성운 모델링 1~6차, 밀도 조정, 용골자리 분자운 복합체를 만들었다.
- 로딩 화면과 코덱스 1~2차를 개선했다. 디버그 모드는 코나미 커맨드로 연다. 알려진 모든 위성과 가이아 천체를 넣었다.
- **Odyssey** 1~8차: 우주선 비행 모드다. Principia 모드를 추가했다가 삭제하고 Cruise 하나로 합쳤다. 최적화도 했다.
- 효과음, 이스터에그(커볼계 등), 제네시스·샌드박스·크로니클 1~7차 개선, `86c084f` 모드 간 연계 강화.

### 3-4. 완성도와 최적화 (12/07 ~ 12/10)
- 크로니클 8~10차, 샌드박스 2~4차, 최적화 1~2차를 진행했다.
- `118d3ab` 종합적인 완성도 개선을 했다 (파일 114개 수정).
- 제네시스 2~4차: 다큐멘터리 형식으로 크게 고쳤다.
- `a0b5aec` 팀 온보딩 가이드를 만들었다 (`docs/team-onboarding`).
- low 프리셋을 여러 차례 다듬고, 실행 스크립트의 버전 문제를 고쳤다. 결과는 `docs/LOW_SPEC_TEST_RESULT_2026-12-10.md`에 있다.

### 3-5. 커뮤니티 1차 (12/11, `2cab2c4`)
- 제네시스 5차 개선과 함께 **커뮤니티 기능**을 넣었다 (파일 103개, +6848줄).
- 계정(가입·로그인·JWT), 리뷰, 하늘 사진(SkyShot) 게시, 댓글, 좋아요, 신고, 추천.

### 3-6. 최근 미커밋 작업 (12/11 ~ 12/13)

`git status`에 보이는 변경이다. 크게 네 갈래다.

**① Constellation(인스타그램형 커뮤니티)과 계정**
- **로그인 게이트**: 앱을 시작하면 `LoginScreen.vue`가 뜬다. 가입하기 화면 구성:
  - 왼쪽에 혜택 목록이 있다.
  - 아이디·비밀번호 규칙은 충족하지 못했을 때만 보인다.
  - 비밀번호 보기 버튼이 있다.
  - 로그인 화면 뒤에서 로딩이 끝나면 완료 애니메이션과 소리 없이 넘어간다.
- **계정 동기화**: `data/accountSync.js`와 `community/account_data.py`(UserData 모델, 마이그레이션 0004)가 탐사 기록 같은 개인 데이터를 계정에 묶는다.
- **Constellation 홈**은 미니멀한 디자인을 따르고, 가장 높은 위계는 게시물이다.
  - 맨 위 "다가오는 하늘" 한 줄에 천문 이벤트를 보여 준다.
  - 오늘 밤 하늘과 탐사 기념일은 테두리 없이 오른쪽 레일에 둔다.
  - 게스트 안내는 왼쪽 패널에 있다.
  - "좋아할 만한 천체" 추천 API는 `objects/recommended/`다.
- 설정 창이 Constellation 위에서도 열린다 (z-index 1040/1046/1050). 유틸 버튼은 화면에 따라 "Constellation" ↔ "Solar Atlas"로 바뀐다.
- **UI/UX 수정** (SSAFY 강의 자료 기준으로 점검한 결과):
  - 게시물을 보고 뒤로 오면 피드의 스크롤 위치와 불러 둔 목록을 되살린다 (`FeedView.vue`).
  - 오류 문구를 친절하게 바꿨다 (`communityApi.js`). 브라우저 `confirm()`은 앱 디자인의 `askConfirm()`으로 바꿨다 (`data/confirmDialog.js`).
  - 게스트가 좋아요를 누르면 로그인 화면으로 보내지 않고 그 자리에 안내를 띄운다.
- **사회 기능** (`community/social.py`, 마이그레이션 `0005_social.py`, `SocialTests`):
  - 알림: 좋아요·댓글·리믹스·팔로우를 `post_save` 시그널로 만든다. 메뉴에 뱃지가 있고 화면은 `/constellation/activity`다.
  - 저장(북마크): 프로필의 "저장됨" 탭에서 본다. 추천 가중치는 3이다.
  - 팔로우: 홈의 "추천 / 팔로잉" 탭. 추천 피드에서 팔로우한 사람의 장면에 +2.5점과 `following` 이유가 붙는다.
  - "나도 봤어요" 이벤트 관측 인증: 이벤트 밤 앞뒤로만 열린다. 위치는 0.5° 격자로만 저장한다.
  - 주간 챌린지: 주제 8개가 ISO 주차마다 돌아간다 (`/constellation/challenge`). 3D 앱의 게시 창에 참여 체크박스가 있다.
  - 탐사 기록 공유: 오디세이·샌드박스 기록을 canvas 카드로 그려 올린다 (`/constellation/share`, `SkyShot.achievement`).

**② 3D 앱 쪽**
- `PlannerView.vue`, `SandboxView.vue`의 확인 창을 `askConfirm`으로 바꿨다.
- `TimelineSky.vue`, `AtlasCodex.vue`, `AppSettings.vue`를 조정했다. `NebulaSky.vue`는 Constellation 배경이다.

**③ 정리**
- `constellation/main.js`(단독 페이지 진입점)를 삭제했다. 이제 Constellation은 앱 라우터 안에서만 돈다.

**④ 마이그레이션**
- 다른 환경에서는 `python manage.py migrate community`가 필요하다 (0004, 0005).

---

## 4. 알아 둘 기술 포인트

- **Constellation 라우팅**: `createWebHistory`에 `scrollBehavior: () => false`를 쓴다. 스크롤 영역은 `.c-shell`이다. 뒤로 가기는 `history.state.forward`로 판단한다.
- **3D 앱 안인지 판별**: `inAtlas(router)`(`mode-solar` 라우트가 있으면 true). 3D 동작은 `atlasCall`로 부르고, `atlasBridge.js`는 동적 import로 불러온다.
- **scoped CSS로 body 상태에 따라 스타일 바꾸기**: `:global(body.x .sel)` 전체 형식만 동작한다. `:global(body.x) .sel` 형식은 동작하지 않았다.
- **게시물(SkyShot) 상태**:
  - `ground` 모드는 `sky`가 필수이고, 나머지 모드는 `scene`이 필수다 (DB 제약).
  - `subject`는 코덱스 object_id다 (예: `sol:Mars`).
  - 플라네타리움 사진은 촬영 시각으로 `event`가 자동 분류된다.
- **피드 추천** (`constellation.py` Feed):
  - 점수 = 관심도 × (오늘 밤 보이면 가산) + 인기 + 최신 + 팔로잉.
  - 같은 천체나 같은 작성자가 이어지면 0.75배씩 깎아 다양성을 맞춘다.
- **비밀번호와 토큰**:
  - 비밀번호는 Django PBKDF2-SHA256으로 해시한다.
  - refresh 토큰은 localStorage에 둔다. XSS 위험이 있어 HttpOnly 쿠키로 옮기는 안을 검토할 수 있다.
- **브라우저 검증**: 에이전트 앱의 브라우저 창에서 `localhost:5173/Solar-Atlas/...`로 확인한다.
  - 로그인이 필요한 화면은 로컬 DB에 임시 테스트 계정을 만들어 확인하고, 끝나면 **계정과 데이터를 지웠다**. 같은 방식을 권장한다.
  - 브라우저의 원래 상태는 게스트("로그인 없이 사용")다.

---

## 5. 남은 일과 다음 단계 후보

- **커뮤니티 3순위** (사용자가 "다음 단계"라고 함):
  - 커스텀 이미지 업로드: 사진 크롭도 이때 함께 한다. EXIF의 촬영 시각·위치로 하늘을 자동 연결하는 아이디어가 있다.
  - 검색: 사용자·천체·태그.
  - DM: 운영 부담 때문에 보류를 권했다.
- "나도 봤어요" 지도에 대륙 윤곽이 없다. 오디세이 기록 카드의 천체 이름이 영문 ID다.
- **SSAFY 규격 맞추기** (개발 완료 뒤): README, ERD, API 명세, 요구사항 추적표 갱신. `docs/REQUIREMENT_TRACEABILITY.md`, `docs/API.md`, `docs/openapi.json`이 출발점이다.
- RAG는 OpenAI 서버 문제로 동작하지 않을 수 있다 (README 참고).
- 오디세이: 착륙 고도화(대기 재진입·충돌), 심우주 확장 (`deepSpace.js`, `INCLUDE_DEEP_SPACE=false`).
