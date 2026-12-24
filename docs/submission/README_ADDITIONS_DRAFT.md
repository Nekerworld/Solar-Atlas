# README 보강 초안 (13회차 명세 대응)

README는 "수정 금지"라 직접 고치지 않았다. 아래 절을 README에 옮겨 붙여 쓴다. `TODO`는 사용자가 채운다.

---

## 서비스 URL

- 서비스: https://solar-atlas.pages.dev (프런트: Cloudflare Pages, 백엔드: Railway)

## 팀원 및 업무 분담

| 이름 | 역할 | 맡은 일 |
|---|---|---|
| TODO | TODO | TODO |
| TODO | TODO | TODO |

## 핵심 기능

| 기능 | 설명 |
|---|---|
| Universe | 태양계부터 국부 은하군까지 실제 데이터 기반 3D 우주. 천체를 고르면 코덱스(도감)와 연결된다 |
| Planetarium | 내 위치·시각의 하늘. 별·행성·별자리를 보고 시간을 흘려 볼 수 있다 |
| Planner | LangGraph Agent가 장소·천문력·날씨 Tool로 관측 계획을 세운다. 조건이 안 맞으면 기준을 하나씩 바꿔 최대 3번 다시 계획한다 |
| Odyssey | 우주선을 타고 태양계 천체로 비행한다. 발견·근접·착륙 기록이 남는다 |
| Genesis | 별의 탄생부터 죽음까지 다큐멘터리처럼 보여 준다 |
| Sandbox | N체 중력 시뮬레이션으로 나만의 항성계를 만든다 |
| Chronicle | 우주 탐사 임무 135개를 실제 궤적으로 재현한다 |
| Codex | 천체 도감. 위키백과·위키데이터 기반 설명과 이미지 |
| Constellation | 커뮤니티. 3D 앱에서 찍은 장면을 올리고, 다른 사람이 그 장면에 그대로 들어가 볼 수 있다. 좋아요·댓글·저장·팔로우·알림·챌린지·이벤트 관측 인증 |

## 추천 알고리즘

| 추천 | API | 방식 |
|---|---|---|
| 홈 피드 | `GET /api/v1/feed/` | 점수 = 관심 천체 일치도 + 오늘 밤 보이는 천체 가산 + 인기(좋아요·댓글·리믹스, log) + 최신(5일 시간상수의 지수 감소) + 팔로잉 가산. 같은 천체·같은 작성자가 연달아 나오면 0.75배씩 깎아 다양성을 맞춘다. 관심도는 내가 올린 장면·저장(3) > 좋아요(2) > 댓글(1) 가중치로 계산한다 |
| 좋아할 만한 천체 | `GET /api/v1/objects/recommended/` | 관심 천체·오늘 밤 보이는 천체·내 취향에서 출발해 코덱스 관계(위성, 같은 계의 형제 천체, 모천체)를 따라 후보를 모은다. 천체마다 가장 강한 관계 하나를 이유로 붙이고, 이유 하나에 2개까지만 고른다. 신호가 없으면 장면이 많은 천체 순 |
| 비슷한 탐사 임무 | `GET /api/v1/recommendations/?mission=` | 크로니클 임무의 분류·국가·기관 일치 수가 많은 순, 같으면 시기가 가까운 순 |
| 내 리뷰 기반 | `GET /api/v1/recommendations/mine/` | 평점 4 이상 준 임무의 분류·기관·국가에 (평점−3)만큼 가중치를 주고, 아직 평가하지 않은 임무를 가중치 합 순으로 추천. 천체는 높게 평가한 천체의 분류를 같은 방식으로 센다 |
| 관측지 추천 | `POST /api/planner/v2/recommendation` | 출발지 30km 안의 천문대·관측지를 찾아 천문력·날씨로 관측 적합 여부를 판정하고, 적합한 곳의 경로를 함께 준다 |

## 생성형 AI 활용

- **아틀라스 대화**: 천체 지식 질문에 RAG(Chroma 색인 + 임베딩 검색)로 근거를 찾아 답하고 출처 링크를 보여 준다.
- **관측 플래너 Agent**: LangGraph `StateGraph`. 의도 분석 → 정보 확인(부족하면 되묻기) → Tool 계획 → 실행 → 판정 → 재계획 → 응답. LLM이 식별자·좌표를 지어내면 계획을 거부한다. 설계는 `docs/AGENT_WORKFLOW.md`.
- LLM 호출은 SSAFY GMS를 쓰고, 키는 `.env`로만 관리한다.
- 개발 과정에서 AI 코딩 도구를 썼다. TODO: 어떤 작업에 어떻게 썼는지 한두 줄.

## 데이터 fixture

| fixture | 내용 | 불러오기 |
|---|---|---|
| `backend/api/fixtures/chronicle_missions.json` | 크로니클 탐사 임무 135개 + 챕터 1,060개 + 카탈로그 버전 1개 (객체 1,196개) | `python manage.py loaddata chronicle_missions` |
| `backend/community/fixtures/constellation_sample.json`, `constellation_sample_2.json` | 커뮤니티 예시 데이터: 사용자 20, 장면 41, 댓글 124, 좋아요 331, 팔로우 74 | `python manage.py load_constellation_sample` |

- 크로니클 원본을 고친 뒤에는 `seed_chronicle` → `export_chronicle_fixture`로 fixture를 다시 만든다.
- 천체 카탈로그(외계행성 4,866개 등 19,766행)는 25MB가 넘어 fixture 대신 `seed_atlas`가 `catalog/sqlite/atlas.sqlite3`에서 읽는다.

## Git 활용 원칙

TODO: 앞으로 적용할 규칙으로 다듬는다. 예시:

- **브랜치**: `master`(배포) ← `dev`(통합) ← `feature/<기능>`. 기능 단위로 브랜치를 만들고 병합한다.
- **커밋 메시지**: `<유형>: <무엇을 왜>`. 유형은 `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `chore`.
  - 예: `perf: low 프리셋에서 성운 볼륨 해상도를 절반으로 낮춰 60fps 확보`
- **지금까지의 기록**: 초기에는 혼자 `master`에서 모드별로 "N차 개선" 단위로 커밋했다. 커밋 메시지만으로는 목적이 드러나지 않는 것이 있어, 그 내용은 `docs/devlog/`의 날짜별 개발 일지에 적었다.
- GitLab 커밋 화면 스크린샷: TODO

## 기술 선택 메모

- **Bootstrap, Axios를 쓰지 않은 이유**: 3D 화면 위에 겹치는 UI라 디자인을 화면마다 직접 맞춰야 해서, 공용 CSS 변수와 컴포넌트 단위 scoped CSS로 만들었다. HTTP는 브라우저 `fetch`를 감싼 모듈(`api/communityApi.js`, `api/atlas.js`)이 JWT 갱신과 오류 문구를 함께 처리한다.
- **API 접두사가 셋인 이유**:
  - `/api/` 아래: 천체 지식·아틀라스 데이터(공개 읽기 위주). 예: `/api/atlas/chronicle/`.
  - `/api/v1/` 아래: 계정·커뮤니티 REST API(DRF).
  - `/api/planner/` 아래: 예전 별도 서버(8001)였던 관측 플래너를 Django로 합친 것. 기존 클라이언트 경로를 유지하려고 슬래시 없는 경로와 `v2/` 접두사를 그대로 두었다.
