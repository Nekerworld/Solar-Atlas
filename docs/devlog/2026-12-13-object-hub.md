# 개발 기록 2026-12-13: 천체 허브 (커뮤니티를 천체 중심으로)

> 작업 중에 남기는 원본 기록이다. README·API 명세·ERD 같은 최종 문서는 이 기록들을 모아 나중에 정리한다.

## 1. 배경과 목표

- 진단: Constellation은 피드·게시물·프로필 위주라 3D 앱과 떨어진 일반 SNS처럼 보였다. 천체 연결(`subject`)은 게시물에 붙은 속성일 뿐이었다.
- 정한 컨셉: 커뮤니티의 단위를 **게시물이 아니라 천체**로 둔다.
  - SSAFY 명세의 "도서"에 해당하는 핵심 대상을 천체로 본다.
  - 대응 관계: 도서 상세·리뷰 → 천체 허브의 감상, 도서 추천 → 다음에 볼 천체.
- 이번 작업은 그 1단계인 **천체 허브 페이지**다.
  - 흩어져 있던 부품을 한 화면에 모았다: 도감 문서, 감상(Review), 장면(SkyShot), 추천.
  - 3D 앱의 그 천체로 바로 이어지게 했다.
- 다음 단계로 남긴 것: 입구 통합(하늘 앨범 패널과 `/constellation`), 3D 화면의 기록 표시 레이어, 별자리 프로필.

## 2. 백엔드: `GET /api/v1/objects/<object_id>/`

새 파일 `backend/community/hub.py`의 `ObjectHub`가 맡는다. `urls.py`에서 `objects/recommended/` 다음 줄에 등록했다.

- 경로 변환기는 `<path:object_id>`다.
  - `compact:black-hole:1H 1659-487`처럼 공백·콜론이 든 id도 받는다.
  - 코덱스 DB에 `/`가 든 object_id는 없음을 확인했다.
- 인증은 선택이다(JWT가 있으면 읽고, 없어도 공개 응답).
- 응답 헤더: `Cache-Control: private, no-store`.

### 응답 필드

| 필드 | 내용 | 출처 |
|---|---|---|
| `id`, `title`, `type`, `description` | 대표 항목 | 코덱스 `entry` |
| `category` | `{code, label}` | `entry` + `category` |
| `parent` | 모천체 `{id, title, type}` 또는 null | `entry.parent_key` |
| `article` | `{sections, facts}` 또는 null (한국어 문서 우선) | `article`, `section`, `fact` |
| `moons` | 이 항목을 `parent_key`로 가진 항목(최대 24) | `entry` |
| `places`, `place_count` | 표면 지명 앞 12개와 전체 수 | `places:<천체>` 묶음 |
| `stats` | `scenes`, `modes`(모드별 장면 수), `reviews`, `rating`(평균), `recorders`(기록한 사람 수), `events` | SkyShot, Review |
| `observers` | 기록한 사람 상위 6명 `{username, scenes, reviews}` | SkyShot, Review |
| `next` | 다음에 볼 천체 최대 6개 `{id, title, type, reason, scenes}` | 아래 3절 |

- 대표 항목을 고르는 규칙
  - 같은 object_id의 항목 중 `key = object_id`인 것을 먼저 고른다.
  - 이스터에그(`eggs`)는 대상이 아니다.
  - `places:Mars` 같은 지명 묶음 key는 object_id가 아니므로 404다.
- 도감에 없는 id는 404다.
- 사진은 응답에 넣지 않는다.
  - 코덱스 DB `media` 표의 경로(예: `/assets/codex/image/mars.jpg`)는 실제 파일이 없었다.
  - 프론트엔드가 3D 코덱스와 같은 표에서 고른다(4절).

## 3. 추천: 다음에 볼 천체 (`next_objects`)

두 신호를 더해 점수를 매긴다.

1. **함께 기록됨**(아이템 기반 협업 필터링)
   - 이 천체를 기록한 사람들이 기록한 다른 천체를 모은다. 기록은 장면의 `subject`와 감상의 `target` 둘 다 센다.
   - 점수 = 함께 기록한 **사람 수 × 2**.
   - 이유 문구: "이 천체를 기록한 N명이 함께 기록".
2. **도감 관계**
   - 이 천체를 도는 천체: 1.5, "이 천체를 도는 천체"
   - 같은 모천체를 도는 같은 종류: 1.0, "같은 <종류>"
   - 모천체(태양 제외): 1.2, "이 천체가 도는 천체"

- 한 천체가 여러 신호를 받으면 점수는 더한다. 이유는 가장 큰 신호 하나만 보여 준다.
- 점수순(동점이면 id순)으로 최대 6개를 고른다. 각 항목에 그 천체의 장면 수를 붙인다.
- 기존 `objects/recommended/`(사용자 기준 추천)와의 차이: 이것은 **천체 기준** 추천이다. 같은 천체를 본 사람들의 행동을 쓴다.

## 4. 프론트엔드: 천체 허브 페이지

- 주소: `/constellation/o/:objectId(.*)`, 라우트 이름 `object`. 파일: `frontend/src/constellation/views/ObjectView.vue`.
- 화면 구성
  - **머리**
    - 사진, 분류·종류·모천체 링크("태양을 도는 천체", 받침에 따라 을/를), 이름, 개요
    - 통계 칩: 기록한 사람·장면·감상·평균 별점
  - **오늘 밤 표시**
    - `sol:` 천체이고 `tonightSky()`에 들면 "오늘 밤 <장소>에서 보여요 · 시각, 고도"를 보여 준다.
  - **동작 버튼**
    - 우주에서 보기 / 관측 계획 세우기 / 도감 문서: 3D 앱 안에서 열렸을 때만 보인다.
    - 사진 올리기: 항상 보인다.
  - **본문(왼쪽)**
    - 장면 격자 9개: 인기·최신 정렬, 모드별 수, "장면 모두 보기"는 탐색으로 이동
    - 감상 목록과 작성 폼: 별점 1~5와 본문. 내 감상이 있으면 고치기·삭제(확인 창). 게스트에게는 "로그인하고 감상 남기기" 링크를 보여 준다.
    - 나머지 문서 절은 접어서 보여 준다.
  - **옆(오른쪽)**: 기본 정보(사실 표), 다음에 볼 천체, 기록한 관측가, 함께 본 밤(이벤트), 이 천체를 도는 천체, 표면 지명
- 사진 고르기: 3D 코덱스 썸네일과 같은 순서다. 먼저 `codexImages.json[id]`를, 없으면 `solarArticleImage`(태양계 문서 사진)를 쓴다. 둘 다 동적 import다.
- 허브를 열면 `noteInterest(id)`로 관심 기록에 남긴다. 이 기록은 피드 추천과 `objects/recommended/`에 쓰인다.

### 3D 앱과 잇기 (`atlasBridge.js`)

- `canFocus(id)`: 다음 경우 유니버스에서 초점을 맞출 수 있다.
  - `sol:` 천체
  - `universeCatalog`에 있는 천체
  - 은하 랜드마크
- `focusObject(router, id)`: 유니버스 모드로 바꾸고 `store.universe.focusRequest`를 건다. 코덱스의 "유니버스 모드에서 보기"와 같은 요청이다.

### 기존 화면에서 허브로 가는 링크

- `#천체` 칩과 천체 링크의 목적지를 탐색(`explore?subject=`)에서 허브로 바꿨다. 바꾼 곳은 다음과 같다.
  - PostCard 칩
  - PostView의 "주인공"
  - SuggestionRail의 "좋아할 만한 천체"
  - TonightCard
  - SearchView의 천체 결과
- 코덱스 항목 아래 `CodexScenes`
  - 장면이 없어도 칸을 보여 준다("아직 이 천체를 기록한 장면이 없어요").
  - 끝에 **"천체 허브에서 장면·감상·관측가 보기 ›"** 버튼을 달았다.
  - 서버에 닿지 못하면 이전처럼 칸을 숨긴다.
- 사진 올리기(`UploadPhotoView`): `?subject=&subjectTitle=`로 들어오면 그 천체를 주인공으로 미리 고른다.

## 5. 검증

- 백엔드: `manage.py test community api` → 144개 통과.
  - 새 테스트: `ConstellationTests.test_object_hub_gathers_article_records_and_next_objects`
  - 확인한 것
    - 화성의 문서·위성(포보스·데이모스)·지명 수
    - 통계(장면 2, 모드별, 감상 1, 평균 4.0, 기록자 2), 이벤트, 관측가 순서
    - 함께 기록된 토성·목성의 이유 문구, 포보스의 도감 관계 이유
    - `places:Mars`와 없는 id는 404, 달의 모천체는 지구
- 프론트엔드: `vite build` 성공, vitest 403개 통과.
- 브라우저(5173, 게스트)
  - `/constellation/o/sol:Mars` 화면이 뜨고 사진·사실·다음에 볼 천체·지명(2,063)이 보인다.
  - "우주에서 보기"를 누르면 유니버스 모드에서 화성에 초점이 맞는다.
  - 코덱스 토성 항목의 허브 버튼을 누르면 `/constellation/o/sol:Saturn`으로 간다. "오늘 밤 서울에서 보여요" 표시가 나온다.
- 브라우저(로그인): 로컬 DB에 임시 계정을 만들어 확인했다.
  - 감상 남기기를 하니 통계가 2명·감상 1·★4.0으로 바뀌었다. 고치기 → 삭제(확인 창)도 됐다.
  - 사진 올리기 링크로 가니 `#토성`이 미리 골라져 있었다.
  - 확인 후 로그아웃했다. 임시 계정과 이번 로그인에서 생긴 토큰 기록(OutstandingToken 5개, Blacklisted 1개)을 지웠다.
- 작업 중 고친 것
  - `form` ref가 즉시 실행 watch보다 뒤에 선언돼 첫 화면에서 ReferenceError가 났다. 선언을 위로 옮겼다.
  - 코덱스 DB의 사진 경로가 깨져 있었다. 프론트엔드 사진 표를 쓰도록 바꿨다.

## 6. 관찰한 문제 (뒤이어 고침)

> 원인과 수정은 [2026-12-13-auth-loopback-sqlite-lock.md](2026-12-13-auth-loopback-sqlite-lock.md)에 있다.

- 내장 브라우저의 `localhost:5173`에서 로그인하면 곧바로 로그아웃 상태가 됐다.
  - `storage` 이벤트를 기록해 보니, 다른 문맥(`http://localhost:5173/Solar-Atlas/login`)이 `solarAtlas.communityAuth`를 지우고 있었다.
  - 그 문맥은 탭 목록에 보이지 않았다. 원인(다른 탭에서 로그인할 때의 갱신·토큰 회전 처리인지)은 확인하지 못했다.
  - `127.0.0.1:5173`(저장소가 따로임)에서는 로그인이 유지됐고, 로그인 검증은 그쪽에서 했다.
  - 허브와 무관하게 피드에서도 같은 현상이 났다.
