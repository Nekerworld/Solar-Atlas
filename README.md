<div align="center">

<h1>
  <a href="https://solar-atlas.pages.dev">🪐 Solar Atlas ↗</a>
</h1>

<h3>
  <strong>관심을 이해로, 체험형 종합 우주 플랫폼</strong>
</h3>

<p>
  SSAFY 16기 서울 2반 1팀 관통 프로젝트 (2026.11.23 ~ 2026.12.24)
</p>

<p>
  <a href="https://solar-atlas.pages.dev">https://solar-atlas.pages.dev</a>
</p>

<br />

![Solar Atlas 로고](./data/readme_media/logo.png)

</div>

<br />

---

<br />

## 📖 목차

- [서비스 소개](#introduction)

- [핵심 기능별 사용 가이드](#features)

- [추천 알고리즘 기술](#recommendation)

- [생성형 AI 활용 (Atlas & Asteria)](#ai)

- [시스템 아키텍처](#architecture)

- [ERD](#erd)

- [기술 스택](#stack)

- [실행 방법](#usage)

- [데이터 및 출처](#data)

- [Git 협업 원칙 및 커밋 관리](#git)

- [팀원 정보 · 업무 분담 및 회고](#team)

<br />

---

<br />

<a id="introduction"></a>
## 🌌 서비스 소개

> ### **우주에 대한 관심을 이해로 바꾸는 체험형 종합 우주 플랫폼**

**Solar Atlas**는 읽고 외우는 대신 **직접 보고, 해 보고, 이어가며** 우주를 배우는 플랫폼입니다. 설치 없이 웹 브라우저에서 바로 체험할 수 있습니다.

<br />

### 왜 만들었나요?

| 관심은 높은데 | 배우는 사람은 줄어듭니다 |
| :---: | :---: |
| <h3>85%</h3>우주탐사를 긍정적으로 보는 한국인<br />(조사한 20개국 중 1위) | <h3>-30%</h3>우주 · 항공 · 천문 학과 입학생<br />(2019년 2,925명 → 2023년 2,052명) |
| <sub>퓨리서치센터 2019~2020</sub> | <sub>뉴스1 2024.10 · 뉴데일리 2024.11</sub> |

우주 산업은 10년마다 약 2배씩 커지고 있지만, 관심이 배움으로 이어지지 않고 있습니다. 저희는 그 까닭을 **직접 보고, 해 보며 이해할 기회가 부족하기 때문**이라고 보았습니다.

<br />

### 어떻게 해결하나요?

| 단계 | 무엇을 하나요? | 모드 |
| :---: | :--- | :--- |
| **본다** | 태양계부터 은하까지, 그리고 밤하늘을 둘러봅니다 | Universe · Planetarium |
| **이해한다** | 우주의 탄생부터 탐사의 역사까지 따라갑니다 | Genesis · Chronicle |
| **해 본다** | 우주선을 조종하고 중력을 실험합니다 | Odyssey · Sandbox |
| **이어간다** | 진짜 별을 보러 갈 계획을 세우고 기록을 나눕니다 | Planner · Constellation |

궁금한 것은 언제든 천체 도감 **Codex**에서 찾거나 **Atlas AI**에게 물어볼 수 있습니다.

<br />

---

<br />

<a id="features"></a>
## 🧭 핵심 기능별 사용 가이드

왼쪽 아래 모드 메뉴로 모드를 바꿀 수 있습니다. **모드 이름이나 사진**을 누르면 자세한 사용 가이드로 이동합니다.

<br />

### 본다 — 태양계부터 은하까지

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/modes/universe.md"><img src="./data/readme_media/modes/universe.jpg" width="100%" alt="빛이 휘어 보이는 블랙홀" /></a>
      <h4><a href="./docs/modes/universe.md">Universe ↗</a></h4>
      <code>/universe</code><br /><br />
      태양계부터 성간우주, 은하까지 3D로 탐색합니다. 보던 천체를 <strong>Atlas AI</strong>에게 바로 물어볼 수 있습니다.
    </td>
    <td width="50%" valign="top">
      <a href="./docs/modes/planetarium.md"><img src="./data/readme_media/modes/planetarium.jpg" width="100%" alt="이오의 땅 위로 떠오른 목성" /></a>
      <h4><a href="./docs/modes/planetarium.md">Planetarium ↗</a></h4>
      <code>/planetarium</code><br /><br />
      지구 · 달 · 화성 등 원하는 곳에서 올려다본 하늘을 봅니다. 시각과 위치를 바꾸며 별자리 88개를 찾습니다.
    </td>
  </tr>
</table>

<br />

### 이해한다 — 우주의 탄생부터 탐사까지

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/modes/genesis.md"><img src="./data/readme_media/modes/genesis.jpg" width="100%" alt="태양계가 태어나는 원반" /></a>
      <h4><a href="./docs/modes/genesis.md">Genesis ↗</a></h4>
      <code>/genesis</code><br /><br />
      우주의 시작부터 별의 일생, 태양계의 탄생까지 <strong>3D 다큐멘터리</strong>로 봅니다.
    </td>
    <td width="50%" valign="top">
      <a href="./docs/modes/chronicle.md"><img src="./data/readme_media/modes/chronicle.jpg" width="100%" alt="달에 내린 아폴로 11호 착륙선" /></a>
      <h4><a href="./docs/modes/chronicle.md">Chronicle ↗</a></h4>
      <code>/chronicle</code><br /><br />
      <strong>탐사 임무 135개</strong>를 연대기로 보고, 주요 장면을 3D로 다시 봅니다. 오디세이로 이어서 직접 비행할 수도 있습니다.
    </td>
  </tr>
</table>

<br />

### 해 본다 — 우주선 조종부터 중력 실험까지

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/modes/odyssey.md"><img src="./data/readme_media/modes/odyssey.jpg" width="100%" alt="조종석에서 본 토성" /></a>
      <h4><a href="./docs/modes/odyssey.md">Odyssey ↗</a></h4>
      <code>/odyssey</code><br /><br />
      우주선을 직접 조종해 태양계를 비행하고 착륙합니다. 튜토리얼과 사진 모드를 지원합니다.
    </td>
    <td width="50%" valign="top">
      <a href="./docs/modes/sandbox.md"><img src="./data/readme_media/modes/sandbox.jpg" width="100%" alt="서로 다가가는 두 은하" /></a>
      <h4><a href="./docs/modes/sandbox.md">Sandbox ↗</a></h4>
      <code>/sandbox</code><br /><br />
      <strong>프리셋 17종</strong>으로 시작하거나 천체를 직접 놓아 중력을 실험합니다. 만든 장면은 저장할 수 있습니다.
    </td>
  </tr>
</table>

<br />

### 이어간다 — 별 보러 가기부터 기록 나누기까지

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/modes/planner.md"><img src="./data/readme_media/modes/planner.jpg" width="100%" alt="서울에서 별마로천문대까지 가는 길" /></a>
      <h4><a href="./docs/modes/planner.md">Planner · Asteria AI ↗</a></h4>
      <code>/planner</code><br /><br />
      "이번 주말에 토성 보고 싶어"처럼 말하면 천체 위치 · 날씨 · 장소를 확인해 <strong>관측 계획</strong>을 세우고 캘린더 파일(<code>.ics</code>)로 내보냅니다.
    </td>
    <td width="50%" valign="top">
      <a href="./docs/modes/community.md"><img src="./data/readme_media/modes/constellation.jpg" width="100%" alt="다가오는 천문 이벤트" /></a>
      <h4><a href="./docs/modes/community.md">Constellation · Codex ↗</a></h4>
      <code>/constellation</code> <code>/codex</code><br /><br />
      3D 장면을 사진으로 나누고, 다른 사람이 본 <strong>그 장면에 그대로 들어가</strong> 봅니다. Codex는 천체 도감입니다.
    </td>
  </tr>
</table>

<br />

### 누구나 쓸 수 있게

- **초저사양(`super-low`) 모드** : 메모리가 적은 PC를 자동으로 감지해 1K WebP 텍스처 20종과 가벼운 효과로 바꿉니다. 무거운 계산은 Web Worker 6개로 나눠 처리합니다.

- **느린 화면 안내** : 24fps 아래로 떨어지면 브라우저별 하드웨어 가속 설정 방법을 알려 줍니다.

- **로그인 없이 체험** : 바로 써 보고, 로그인하면 기록이 계정에 동기화됩니다.

<br />

---

<br />

<a id="recommendation"></a>
## 🎯 추천 알고리즘 기술

| 추천 | 한 줄 설명 | API · 구현 |
| :--- | :--- | :--- |
| **맞춤 홈 피드** | 관심 천체, 오늘 밤 보이는 천체, 인기와 최신을 함께 반영합니다 | `GET /api/v1/feed/`<br />[constellation.py](backend/community/constellation.py) |
| **좋아할 만한 천체** | 관심 천체의 위성, 같은 종류, 모천체를 따라가며 고릅니다 | `GET /api/v1/objects/recommended/`<br />[constellation.py](backend/community/constellation.py) |
| **다음에 볼 천체** | 이 천체를 기록한 사람들이 함께 기록한 천체를 보여 줍니다 | `GET /api/v1/objects/<id>/`<br />[hub.py](backend/community/hub.py) |
| **비슷한 탐사 임무** | 분류 · 국가 · 기관이 많이 겹치는 임무를 고릅니다 | `GET /api/v1/recommendations/?mission=<id>`<br />[views.py](backend/community/views.py) |
| **내 리뷰 기반 추천** | 높은 별점을 준 임무 · 천체와 비슷한 것을 고릅니다 | `GET /api/v1/recommendations/mine/`<br />[interactions.py](backend/community/interactions.py) |
| **관측 장소 · 시간** | 천체 고도 · 날씨 · 이동 시간을 따져 관측할 수 있는 시간을 고릅니다 | `POST /api/planner/v2/runs/`<br />[evaluator.py](backend/planner/evaluator.py) |

추천마다 **왜 추천했는지 이유**를 함께 보여 줍니다.

<details>
<summary><strong>점수 계산 방법 자세히 보기</strong></summary>

<br />

**맞춤 홈 피드**

- 점수 = 인기 `ln(1 + 좋아요 + 2·댓글 + 2·리믹스)` + 최신 `2.5·e^(-일수/5)` + 관심도 `3·I` + 모드 취향 `최대 1` + 오늘 밤 보이면 `3 + 2·I` + 팔로우 `2.5`
- 관심도 `I`(0~1)는 내가 올린 장면(3) = 저장(3) > 좋아요(2) > 댓글(1)과 최근에 본 천체로 계산합니다.
- 같은 천체나 작성자가 반복되면 `0.75ⁿ`씩 깎아 다양하게 섞습니다.

**좋아할 만한 천체**

- 관심 천체의 위성(`2`) > 같은 종류의 형제 천체(`1.2`) > 모천체(`1`)에 관심도를 곱하고, 오늘 밤 보이는 천체(`1.5`)도 후보에 넣습니다.
- 같은 이유는 2개까지만 골라 5개를 추천합니다.

**다음에 볼 천체** (아이템 기반 협업 필터링)

- 점수 = 함께 기록한 사람 수 `× 2` + 도감 관계(위성 `1.5` > 모천체 `1.2` > 같은 종류 `1`)

**비슷한 탐사 임무 · 내 리뷰 기반 추천**

- 비슷한 임무는 겹치는 항목이 많은 순, 같으면 시기가 가까운 순으로 5개를 고릅니다.
- 리뷰 기반은 별점 4점 이상에 `별점 - 3`만큼 가중치를 주고, 아직 평가하지 않은 것 중에서 고릅니다.

**관측 장소 · 시간**

- 먼저 꼭 필요한 조건을 봅니다. 천체 고도 `5~25°` 이상, 태양 고도 `-3~-12°` 이하, 연속 `30~60분` 이상([천체별 기준표](docs/modes/planner.md)), 구름 `50%` 이하, 강수 확률 `30%` 이하, 장비 한계
- 통과한 후보의 순위 = `0.35·지속시간 + 0.25·(100 - 구름) + 0.20·평균 고도 + 0.10·이동 여유`
- 맞는 후보가 없으면 조건을 하나씩 바꿔 **최대 3번** 다시 계획합니다.

</details>

<br />

---

<br />

<a id="ai"></a>
## 🤖 생성형 AI 활용 (Atlas & Asteria)

**교육 서비스라면 내용이 사실이어야 합니다.** 그래서 AI가 바로 답하지 않고, 먼저 근거를 찾거나 코드로 계산하게 만들었습니다.

| | Atlas AI | Asteria AI |
| :--- | :--- | :--- |
| **하는 일** | 우주에 대한 질문에 **출처와 함께** 답합니다 | 말로 한 조건을 **관측 계획**으로 바꿉니다 |
| **흐름** | 문서 검색 → 근거 확인 → 답변 | 조건 이해 → 부족하면 되묻기 → 확인 → 재계획 → 안내 |
| **사용 도구** | 웹 검색, 사용법 안내, 오늘 밤 하늘, 우주 일정, NASA 이미지, 코드 계산 | NASA JPL Horizons, Open-Meteo, Google Places · Routes, Atlas 지식 검색 |
| **결과의 신뢰성** | 문서가 부족하면 위키백과에서 더 찾고, 숫자 계산은 코드가 합니다 | 관측할 수 있는지는 AI가 아니라 **정해진 규칙과 코드**가 판정합니다 |
| **구현** | LangGraph · ChromaDB(RAG) · SSE 스트리밍 | LangGraph · Pydantic 구조화 출력 |

- **개발 과정** : 코드 작성과 검토, 3D 모델 제작, 문서 정리에 AI 코딩 도구(Claude Code · Codex · Gemini)를 활용했습니다.

- **API 키 보안** : 서버 키는 루트 `.env`에서만 읽습니다. 앱 설정에서 넣은 키는 브라우저 탭을 닫으면 사라지고, 서버는 그 요청에만 쓰고 저장하지 않습니다.

<br />

---

<br />

<a id="architecture"></a>
## 🛠 시스템 아키텍처

<br />

![Solar Atlas 시스템 아키텍처](./data/readme_media/Architecture.png)


<br />

---

<br />

<a id="erd"></a>
## 🔑 ERD

<br />

![Solar Atlas ERD](./data/readme_media/ERD.png)

<br />

---

<br />

<a id="stack"></a>
## 💻 기술 스택

<br />

| 영역 | 기술 스택 |
|:---|:---|
| **Frontend** | ![Vue.js](https://img.shields.io/badge/Vue%203-42b883?style=for-the-badge&logo=vuedotjs&logoColor=white) ![Vue Router](https://img.shields.io/badge/Vue%20Router-42b883?style=for-the-badge&logo=vuedotjs&logoColor=white) ![Vite](https://img.shields.io/badge/Vite%208-646CFF?style=for-the-badge&logo=vite&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black) ![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white) ![astronomy-engine](https://img.shields.io/badge/astronomy--engine-2.1-5C6BC0?style=for-the-badge) |
| **Backend** | ![Python](https://img.shields.io/badge/Python-3.11~3.14-3776AB?style=for-the-badge&logo=python&logoColor=white) ![Django](https://img.shields.io/badge/Django-5.2-092E20?style=for-the-badge&logo=django&logoColor=white) ![Django REST](https://img.shields.io/badge/Django%20REST-A30000?style=for-the-badge&logo=django&logoColor=white) ![JWT](https://img.shields.io/badge/SimpleJWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white) ![Gunicorn](https://img.shields.io/badge/Gunicorn-499848?style=for-the-badge&logo=gunicorn&logoColor=white) ![Pillow](https://img.shields.io/badge/Pillow-3776AB?style=for-the-badge) |
| **AI · RAG · Agent** | ![SSAFY GMS](https://img.shields.io/badge/SSAFY-GMS-2E7D32?style=for-the-badge) ![GPT 6 Luna](https://img.shields.io/badge/GPT%206-Luna-412991?style=for-the-badge&logo=openai&logoColor=white) ![Claude Haiku](https://img.shields.io/badge/Claude-Haiku%205.5-CC785C?style=for-the-badge&logo=anthropic&logoColor=white) ![Text Embedding 3](https://img.shields.io/badge/Text%20Embedding-3%20Large-412991?style=for-the-badge&logo=openai&logoColor=white) ![LangChain](https://img.shields.io/badge/LangChain-1C7C54?style=for-the-badge&logo=langchain&logoColor=white) ![LangGraph](https://img.shields.io/badge/LangGraph-3D5A80?style=for-the-badge) ![Pydantic](https://img.shields.io/badge/Pydantic%20v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white) |
| **Database & Storage** | ![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white) ![ChromaDB](https://img.shields.io/badge/ChromaDB-FF6F00?style=for-the-badge) ![Cloudflare R2](https://img.shields.io/badge/Cloudflare%20R2-F38020?style=for-the-badge&logo=cloudflare&logoColor=white) |
| **External APIs** | ![NASA JPL](https://img.shields.io/badge/NASA%20JPL-Horizons-0B3D91?style=for-the-badge&logo=nasa&logoColor=white) ![Open-Meteo](https://img.shields.io/badge/Open--Meteo-0284C7?style=for-the-badge) ![Google Maps](https://img.shields.io/badge/Google-Places%20%2F%20Maps%20JS-4285F4?style=for-the-badge&logo=googlemaps&logoColor=white) ![KASI](https://img.shields.io/badge/KASI-한국천문연구원-003876?style=for-the-badge) ![Wikipedia](https://img.shields.io/badge/Wikipedia-000000?style=for-the-badge&logo=wikipedia&logoColor=white) |
| **Infra** | ![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-F38020?style=for-the-badge&logo=cloudflarepages&logoColor=white) ![Railway](https://img.shields.io/badge/Railway-0B0D0E?style=for-the-badge&logo=railway&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white) |
| **Tools** | ![Figma](https://img.shields.io/badge/Figma-F24E1E?style=for-the-badge&logo=figma&logoColor=white) ![Blender](https://img.shields.io/badge/Blender-E87D0D?style=for-the-badge&logo=blender&logoColor=white) ![VS Code](https://img.shields.io/badge/VS%20Code-007ACC?style=for-the-badge&logo=visualstudiocode&logoColor=white) ![Claude Code](https://img.shields.io/badge/Claude%20Code-D97757?style=for-the-badge&logo=claude&logoColor=white) ![Codex](https://img.shields.io/badge/OpenAI-Codex-412991?style=for-the-badge&logo=openai&logoColor=white) ![Gemini](https://img.shields.io/badge/Google-Gemini-1A73E8?style=for-the-badge&logo=googlegemini&logoColor=white) |

<br />

---

<br />

<a id="usage"></a>
## 🚀 실행 방법

> **배포 사이트 링크** : [https://solar-atlas.pages.dev](https://solar-atlas.pages.dev)

### 내 컴퓨터에서 실행하기

**준비물** : Python `3.11 ~ 3.14` · Node.js `22.12` 이상

**1. 저장소 받기**

```bash
git clone https://github.com/Nekerworld/Solar-Atlas.git
cd Solar-Atlas
```

**2. 키 넣기** — `.env.example`을 `.env`로 복사하고 값을 채웁니다.

```bash
cp .env.example .env
```

| 키 | 변수 | 쓰는 곳 |
| :--- | :--- | :--- |
| **AI** | `GMS_KEY` | Atlas · Asteria 답변 |
| **임베딩 (선택)** | `OPENAI_EMBEDDING_KEY` | Atlas 문서 검색. 없으면 GMS를 씁니다 |
| **장소** | `GOOGLE_MAPS_API_KEY` | 관측지 검색 · 경로 |
| **지도 화면** | `VITE_GOOGLE_MAPS_JS_KEY`, `VITE_GOOGLE_MAPS_EMBED_KEY`, `VITE_GOOGLE_MAPS_MAP_ID` | 플래너 지도 |
| **AI 검색 색인 (R2)** | `DATA_S3_ENDPOINT`, `DATA_S3_BUCKET`, `DATA_S3_ACCESS_KEY_ID`, `DATA_S3_SECRET_ACCESS_KEY` | 첫 실행 때 색인을 자동으로 받습니다. 색인이 없으면 Atlas만 답하지 못합니다 |

**3. 실행하기** — 가상환경, 패키지, DB, 기본 데이터까지 한 번에 준비합니다.

```bash
node scripts/dev.mjs
```

준비가 끝나면 브라우저가 열립니다. (화면 `http://127.0.0.1:5173/Solar-Atlas/`, 서버 `http://127.0.0.1:8000`)

<details>
<summary><strong>다른 실행 옵션과 테스트</strong></summary>

<br />

| 목적 | 명령어 |
| :--- | :--- |
| **메모리가 적은 PC** | `node scripts/dev.mjs --low-mem` |
| **커뮤니티를 로컬 DB로 쓰기** | `node scripts/dev.mjs --local-community` (옵션이 없으면 배포 서버의 글을 읽고 씁니다) |
| **준비만 하고 서버는 켜지 않기** | `node scripts/dev.mjs --setup-only` |
| **AI 데이터 내보내기 / 복원** | `node scripts/dev.mjs --export-snapshot="../snapshot"` / `--snapshot="../snapshot"` |
| **프론트엔드 테스트** | `npm --prefix frontend test` |
| **백엔드 테스트 (Windows)** | `./venv/Scripts/python.exe backend/manage.py test api community` |

</details>

<br />

---

<br />

<a id="data"></a>
## 📚 데이터 및 출처

<br />

### 실제 데이터를 바탕으로

| 데이터 | 규모 | 출처 |
| :--- | ---: | :--- |
| **천체** | 1,500개 이상 | NASA JPL, ESA 가이아, OGLE |
| **탐사 임무** | 135개 · 챕터 1,068개 | [크로니클 자료 설명](data/chronicle/README.md) |
| **AI 문서** | 174개 (한국어 164 · 영어 10) | 위키백과. 주요 천체 100개를 다룹니다 |
| **AI가 쓰는 사실 정보** | 2,342개 | 위키데이터 |

<sub>AI 문서는 최대 1,000자, 150자씩 겹치게 나눠 ChromaDB(`celestial_metadata`, `external_documents`)에 저장합니다. 임베딩은 `text-embedding-3-large`(3,072차원)입니다.</sub>

<br />

### 출처 · 이용 조건

| 자료 | 출처·이용 조건 |
|---|---|
| 설명 문서 | 한국어·영어 위키백과. 문서별 출처·라이선스 URL은 `documents.json`에 기록 |
| 항목 속성 | Wikidata. 속성별 원본 진술·출처 정보 보존 |
| 궤도·위치 | NASA/JPL Horizons. 천구의 소천체 위치와 궤도 요소 포함. 서버에서만 호출 |
| 별 위치·거리 | 유럽우주국(ESA) 가이아 DR3 · DR4 (ESA/Gaia/DPAC) |
| 먼 별(세페이드) | OGLE, Skowron et al. (2019) |
| 예보 | Open-Meteo (CC BY 4.0) |
| 장소 | Google Places API (New). 지도 없이 쓸 때 출처 표시 |
| 보이는 일정·탐색 위치 | astronomy-engine. 최종 판정은 Horizons |
| 별자리 경계 | d3-celestial 자료, BSD-3-Clause (`frontend/sky/constellationBounds.json`) |
| 별자리 그림 | Stellarium `modern` 문화권, Free Art License. [`frontend/public/constellation-art/NOTICE.md`](frontend/public/constellation-art/NOTICE.md) |
| 보도블록 텍스처 | Dreamstime 사진(작가 JaCrispy)을 이음매 없는 타일로 가공. 상업적 이용은 라이선스를 따로 확인 |
| 3D 모델·텍스처 | NASA, ESA, Sketchfab, Wikimedia 등. 자산별 저작자·라이선스·수정 내역 개별 기록 |
| 시각화 원본 | React 프로젝트 [nbetts/model-solar-system](https://github.com/nbetts/model-solar-system)을 Vue로 옮겨 발전시킴 |
| 천구 엔진 | 직접 만든 Canvas 렌더러와 astronomy-engine |

<br />

데이터별 자세한 조건은 아래 문서와 앱의 정보 버튼에서 확인할 수 있습니다.

- [인공물 모델 출처](frontend/public/assets/models/CREDITS.html)
- [자연 천체 모델 출처](frontend/public/assets/models/natural/CREDITS.html)
- [텍스처 출처](frontend/public/assets/planet-texture-maps/CREDITS.html)
- [외부 API·라이선스](docs/SOURCES_AND_LICENSES.md)
- [기존 상세 기록·저작권 고지](./data/readme_media/README_legacy.md)

<br />

---

<br />

<a id="git"></a>
## 🌿 Git 협업 원칙 및 커밋 관리

| 구분 | 운영 방식 |
| :--- | :--- |
| **브랜치** | `master`는 배포와 제출 기준입니다(Cloudflare Pages · Railway). 평소에는 기능 단위로 `master`에 커밋하고, 영향이 큰 작업은 `feature/*`에서 나눠 개발한 뒤 합칩니다 (예: `feature/super-low-mode`) |
| **커밋** | 모드나 기능 단위로 나눠 커밋합니다. 자세한 이유와 확인 결과는 [개발 일지](docs/devlog/)에 날짜별로 남깁니다 |
| **충돌 방지** | 백엔드 핵심 기능과 프론트 최적화 · 문서로 맡은 범위를 나누고, 합치기 전에 테스트와 빌드를 확인합니다 |

![Git 커밋 내역](./data/readme_media/git_commits.png)

<br />

---

<br />

<a id="team"></a>
## 👩‍💻 팀원 정보 · 업무 분담 및 회고

<br />

<table width="100%">
  <thead>
    <tr>
      <th width="22%">프로필 / 역할</th>
      <th width="64%">주요 담당 업무 · 회고</th>
      <th width="14%">GitHub</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td rowspan="2" align="center" valign="middle">
        <br />
        <img src="./data/readme_media/member_kim.png" width="130" alt="김윤성" />
        <h4><strong>김윤성</strong></h4>
        <strong>팀장 / PM</strong><br />
        Full-Stack · AI · Infra · QA/QC · DevOps · UI/UX
        <br /><br />
      </td>
      <td valign="middle">
        <strong>[주요 담당 업무]</strong><br /><br />
        • <strong>서비스 기획 총괄</strong>, 통합 ERD · 보안 설계<br /><br />
        • <strong>단일 통합 Django + DRF 백엔드</strong>(인증 · 커뮤니티 · 도감 · Atlas RAG · Asteria 플래너) 구현<br /><br />
        • <strong>3D 시뮬레이션</strong>(유니버스 · 천구 · 제네시스 · 샌드박스 · 크로니클 · 오디세이) 코어 개발<br /><br />
        • <strong>Cloudflare Pages · Railway · R2 배포</strong> 및 단일 <code>.env</code> 실행 환경 구축
      </td>
      <td rowspan="2" align="center" valign="middle">
        <strong><a href="https://github.com/Nekerworld">@Nekerworld</a></strong>
      </td>
    </tr>
    <tr>
      <td valign="top">
        <strong>[회고 및 느낀 점]</strong><br /><br />
        한 달 동안 기획부터 3D 화면, 백엔드, AI, 배포까지 맡으며 우주를 직접 보고 체험하는 서비스를 만들었습니다. 만들수록 욕심이 커져 모드가 일곱 개까지 늘었고, 기능을 더하는 것보다 하나의 서비스로 자연스럽게 이어지게 하는 일이 더 어렵다는 것을 배웠습니다.

가장 많이 고민한 것은 '정확함'과 '쉬움' 사이의 균형이었습니다. 실제 자료를 바탕으로 만들어도 처음 보는 사람이 이해하지 못하면 소용이 없었습니다. 그래서 아폴로 11호의 교신과 화면 시각을 맞추고, 긴 설명 대신 궤도의 변화를 보여 주는 식으로 여러 번 고쳤습니다. 만든 기능도 서비스에 맞지 않으면 가차없이 삭제했습니다.

백엔드를 Django로 통합하고 직접 배포하면서, 내 컴퓨터에서 잘 되는 것과 누구나 쓸 수 있는 것은 다르다는 것도 실감했습니다. 아쉬운 부분은 남아 있지만, 좋아하는 주제를 끝까지 다듬어 실제로 접속할 수 있는 서비스로 만든 경험이 가장 큰 보람입니다.
      </td>
    </tr>
    <tr>
      <td rowspan="2" align="center" valign="middle">
        <br />
        <img src="./data/readme_media/member_so.png" width="130" alt="소준호" />
        <h4><strong>소준호</strong></h4>
        <strong>팀원 / 엔지니어</strong><br />
        Full-Stack · QA · Optimization
        <br /><br />
      </td>
      <td valign="middle">
        <strong>[주요 담당 업무]</strong><br /><br />
        • <strong>화면 구조 · 모드 연동 동선</strong> 및 REST API 명세 설계<br /><br />
        • 천체 카탈로그 · 크로니클 시드 및 <strong>플래너 · 오디세이 · 샌드박스 QA 및 검증</strong><br /><br />
        • <strong>초저사양(<code>super-low</code>) PC 최적화</strong>(1K WebP · <code>low-fx</code> · VRAM 회수 · <code>--low-mem</code>)<br /><br />
        • <strong>유니버스 극한 환경 · 오디세이 하이브리드 3D/CSS 콕핏</strong> · 8개 모드 가이드 문서화
      </td>
      <td rowspan="2" align="center" valign="middle">
        <strong><a href="https://github.com/sojunho3427">@sojunho3427</a></strong>
      </td>
    </tr>
    <tr>
      <td valign="top">
        <strong>[회고 및 느낀 점]</strong><br /><br />
        프로젝트가 고도화되면서 하드웨어 부담이 커졌고, 이를 줄이는 최적화와 사용자 입장의 QA를 주로 맡았습니다.<br /><br />
        개인 노트북의 사양이 좋지 않아 임베디드 기기처럼 여기고 테스트하며, 다른 프로그램과 함께 켜도 쓸 수 있는 초저사양 모드를 구현했습니다. 이 과정에서 유니버스의 극한 환경을 테스트하고, 오디세이 콕핏 일부를 CSS로 바꾸는 경험도 했습니다.<br /><br />
        ERD와 아키텍처 개선, 문서와 자료 작업을 함께하며 IT 프로젝트의 실무를 배웠습니다. 짧은 기간이었지만 개발자에 한 걸음 더 가까워질 수 있었습니다.
      </td>
    </tr>
  </tbody>
</table>
