# 개발 기록 2026-12-13: 별자리 프로필

> 작업 중에 남기는 원본 기록이다. README·API 명세·ERD 같은 최종 문서는 이 기록들을 모아 나중에 정리한다.

## 1. 배경과 목표

- 천체 중심 커뮤니티 컨셉의 4단계(마지막)다.
  - 앞 단계: [천체 허브](2026-12-13-object-hub.md), [입구 통합](2026-12-13-entry-unification.md), [기록 표시 레이어](2026-12-13-record-layer.md)
- 목표: 프로필이 "올린 사진 격자"만이 아니라 그 사람이 탐사한 천체를 보여 주게 한다.
  - 사용자가 기록(장면·감상)을 남긴 천체 하나하나가 별이 된다.
  - 그 별들을 처음 기록한 순서대로 이어 그 사람만의 별자리를 그린다.

## 2. 백엔드: `GET /api/v1/users/<username>/constellation/`

`backend/community/hub.py`에 `UserConstellation`을 추가했다.

- 등록 위치: `urls.py`에서 `users/<str:username>/follow/` 다음, `users/<str:username>/<str:relation>/`보다 앞.
  - 순서를 지켜야 `constellation`이 팔로우 목록의 relation으로 잡히지 않는다.
- 인증은 선택이고 누구나 볼 수 있다.
  - 근거: 장면은 공개 게시물이고, 천체 감상도 천체별 감상 목록(`reviews/?kind=object&target=`)에 작성자 이름과 함께 이미 공개되어 있다.
- 응답 헤더: `Cache-Control: private, no-store`
- 없는 사용자는 404를 낸다.
- 별이 되는 기록
  - `SkyShot`: 작성자가 그 사람이고 `subject`가 비어 있지 않은 것
  - `Review`: kind=object, archived=False
- 응답

| 필드 | 내용 |
|---|---|
| `username` | 사용자 이름 |
| `total` | 별(기록한 천체) 수 |
| `stars` | 처음 기록한 시각 순서. 앞에서 최대 80개(`CONSTELLATION_LIMIT`) |
| `categories` | 도감 분류 이름별 별 수, 많은 순 |

- `stars`의 각 항목
  - `id`, `title`, `type`, `category{code,label}`
  - `first_at`: 그 천체에 처음 장면이나 감상을 남긴 시각
  - `scenes`, `reviews`
  - `rating`: 그 사람의 별점
- 도감에서 대표 항목을 찾지 못하는 id(`hub_entry`가 None)는 별로 넣지 않는다.
- 테스트: `ConstellationTests.test_user_constellation_orders_stars_by_first_record`
  - 처음 기록한 순서
  - 장면·감상 수와 별점
  - 분류 집계
  - 다른 사용자의 기록이 섞이지 않는 것
  - 없는 사용자의 404

## 3. 프론트엔드

### 배치: `frontend/src/constellation/starMap.js` (새 파일)

- 난수를 쓰지 않는다. 같은 입력이면 언제나 같은 그림이 나오도록 FNV-1a 해시(`hashUnit`)를 쓴다.
- `layoutStars(stars, { width: 640, height: 200, pad: 26 })`가 정하는 값
  - x: 처음 기록한 순서대로 왼쪽에서 오른쪽. 칸 너비의 ±30% 안에서 id 해시로 흔든다.
  - y: 천체 id 해시. 같은 천체는 누구의 별자리에서나 같은 높이에 놓인다.
  - 크기: `1.8 + log2(1 + 장면 + 감상) × 1.2`, 상한 5.5
  - 색: 도감 분류별 `CATEGORY_COLORS`
- `fieldStars(username)`: 장식용 희미한 배경 별 46개. 사용자 이름으로 위치가 정해진다.

### 화면: `frontend/src/constellation/components/ProfileConstellation.vue` (새 파일)

- 위치: `ProfileView.vue`의 프로필 머리말과 탭 사이. 내 프로필과 남의 프로필에 모두 보인다.
- 제목은 "<사용자 이름>자리"이고, 옆에 "별 14개 · 태양계 5 · 항성 3 …"을 붙인다.
- SVG 구성
  - 배경 별
  - 별을 순서대로 잇는 선. 처음 열 때 1.6초 동안 그려진다. `prefers-reduced-motion`이면 애니메이션 없이 바로 보인다.
  - 별: 빛무리, 본체, 누르기 쉽게 반지름 12의 투명 영역
- 별 조작
  - 마우스를 올리거나 키보드로 고르면(`tabindex=0`) 아래 줄에 정보가 보인다: "가니메데 · 위성 · 감상 ★3 · 처음 기록 2026년 12월 13일"
  - 아무것도 고르지 않으면 가장 최근 별을 보인다.
  - 누르거나 Enter를 치면 천체 허브(`{ name: 'object' }`)로 간다.
  - 각 별의 `aria-label`: "N번째 별, <설명>. 천체 허브 열기"
- 빈 상태: "아직 별이 없어요."
  - 내 프로필이면 기록하는 방법과 탐색 링크를 덧붙인다.
- 별이 80개를 넘으면 "처음 기록한 80개까지 그렸어요."를 보인다.
- 없는 사용자(404)이면 아무것도 보이지 않는다. 프로필이 이미 "사용자를 찾을 수 없어요."를 보인다. 그 밖의 실패에는 "별자리를 불러오지 못했어요."를 보인다.

## 4. 확인

- 테스트
  - 백엔드 `manage.py test community api`: 146개 통과
  - vitest: 56개 파일, 410개 통과
    - 새 파일 `frontend/tests/unit/starMap.test.js`(3개): 결정적 배치, 순서대로 오른쪽으로 가는 것, 그림 범위, 크기 상한, 분류별 색
  - `npx vite build`: 성공
- 브라우저(`localhost:5173`, 게스트)
  - `saturn_ring`(로컬 DB의 기존 사용자): 별 2개(금성, 토성)가 선으로 이어졌다.
  - 임시 계정 `sky_tmp`
    - 도감 천체 14개(태양계 5, 항성 3, 성운 2, 성단 2, 은하 2)에 감상을 남겼다.
    - 별 14개가 분류 색으로 이어졌다.
    - "가니메데" 별에 마우스를 올리자 정보 줄이 바뀌었고, 누르자 `/constellation/o/sol:Ganymede`가 열렸다.
  - 모바일 너비(375px)에서도 그림이 칸 너비에 맞게 줄었다.
  - `orion_night`(기록 없음)에서는 "아직 별이 없어요."가 보였다.
- 정리
  - 임시 계정, 그 감상 14개, OutstandingToken 2개를 지웠다.
  - 뷰포트는 원래대로 되돌렸다.

## 5. 컨셉 4단계 정리

| 단계 | 내용 | 기록 |
|---|---|---|
| 1 | 천체 허브 `/constellation/o/<id>` | [object-hub](2026-12-13-object-hub.md) |
| 2 | 입구 통합: 3D 화면 위 창은 짧은 일만, 둘러보기는 Constellation | [entry-unification](2026-12-13-entry-unification.md) |
| 3 | 3D 이름표 옆 기록 배지 | [record-layer](2026-12-13-record-layer.md) |
| 4 | 별자리 프로필 | 이 문서 |
