# 2026-12-15 13회차 명세 충족 여부 점검

명세: `(26_1211) 관통템플릿_Python_16기_13회차.pdf`(자율 주제: 천체). 코드는 바꾸지 않았다.

## 충족

- **개발 환경**
  - venv: Python 3.11.13, Django 5.2.19, DRF.
  - Vue 3.5.44 SPA.
  - Node 24(CI).
  - FastAPI 사용 없음.
- **NF1302 API 키**
  - Django는 python-dotenv(루트 `.env`)를 쓰고, Vue는 Vite `VITE_*`를 쓴다.
  - Git에 추적되는 env 파일은 `.env.example` 2개뿐이다.
  - 키 패턴(AIza…, sk-…)이 2건 걸렸다. 둘 다 크롤 캐시의 암호화된 문자열 안에서 우연히 맞은 부분이라 실제 키가 아니다.
- **F1301 추천**
  - `/api/v1/recommendations/`: 크로니클 임무. 분류·국가·기관 일치 수 → 시기 차이 순.
  - `/api/v1/objects/recommended/`: 관심 천체와의 관계, 오늘 밤 보임, 장면 수로 점수를 낸다.
  - `/api/v1/recommendations/mine/`: 내 평점 4 이상 리뷰를 기반으로 한다.
  - 플래너 `v2/recommendation`.
- **F1302 외부 API**: Google Places·Maps, NASA/JPL Horizons, Open-Meteo, Wikipedia·Wikidata, NASA GIBS, SSAFY GMS(LLM).
- **F1303/NF1304 커뮤니티**
  - 프런트 `/constellation` 아래 경로 15개(피드, 탐색, 글, 프로필, 사용자, 천체, 이벤트, 알림, 챌린지, 작성, 업로드, 검색 등).
  - loaddata fixture: `community/fixtures/constellation_sample.json`(사용자 8, 장면 14, 좋아요 67, 댓글 24).
- **F1304 RESTful**
  - 커뮤니티 API는 자원 중심 URL이다(`sky-shots/<pk>/comments/` 등).
  - 상태 코드 400, 401, 404, 405, 413, 503, 204, 202를 상황별로 쓴다.
- **F1305 배포(선택)**: Railway(백엔드), Cloudflare Pages(프런트). 도메인 없음.
- **심화(생성형 AI)**: GMS로 아틀라스 대화, 플래너 Agent.

## 미충족 또는 보완 필요

- **NF1303 데이터 fixture**
  - 데이터 양은 충분하다: `AtlasCatalogRow` 19,766행(exoplanets 4,866 등, 실제 공개 데이터), 크로니클 임무 135개, 천체 기록 396개.
  - 하지만 핵심 데이터는 `seed_atlas`(SQLite 스냅샷)와 `seed_chronicle`(JS 원본)로 넣는다. "load 가능한 fixture" 형태로 핵심 데이터가 500개 이상 든 파일은 없다.
- **NF1301 Git**
  - 원격은 GitHub(`Nekerworld/solar-atlas-the-next`)이고 GitLab `13-pjt`가 없다.
  - 브랜치는 master 하나(로컬에 `claude/clever-matsumoto-c1816b` 1개).
  - 커밋 121개의 작성자가 모두 Nekerworld다.
  - "low 수정 3"처럼 목적이 드러나지 않는 커밋 메시지가 있다.
  - README에 브랜치·커밋 원칙과 GitLab 커밋 스크린샷이 없다.
- **산출물 README**
  - 없는 항목: 팀원·업무 분담, 추천 알고리즘 설명, 생성형 AI 활용, 서비스 URL, Git 원칙.
  - 맞지 않는 항목: FastAPI 배지, 링크 `nekerworld.github.io/Solar-Atlas`, 권장 Python 3.11~3.14.
  - README 첫 줄이 "수정 금지, 개발 완료 후 한꺼번에 수정 예정"이다.
- **사용 라이브러리 목록**: Bootstrap 5.3과 Axios를 쓰지 않는다(fetch, 자체 CSS). 명세의 "사용 라이브러리 / 오픈소스" 목록에 있다.
- **RESTful 일관성**
  - 플래너만 끝 슬래시가 없고 `v2/` 접두사가 붙는다.
  - 접두사가 `api/`, `api/v1/`, `api/planner/`로 나뉜다.
