# 개발 기록 2026-12-13: 3D 화면의 기록 표시 레이어

> 작업 중에 남기는 원본 기록이다. README·API 명세·ERD 같은 최종 문서는 이 기록들을 모아 나중에 정리한다.

## 1. 배경과 목표

- 천체 중심 커뮤니티 컨셉의 3단계다.
  - 앞 단계: [천체 허브](2026-12-13-object-hub.md), [입구 통합](2026-12-13-entry-unification.md)
- 목표: 3D 태양계 화면에서, Constellation에 기록(장면·감상)이 남은 천체를 바로 알아보게 한다.
  - 방법: 천체 이름표 옆에 기록 수 배지를 단다.
  - 배지를 누르면 그 천체의 허브(`/constellation/o/<id>`)로 간다.

## 2. 백엔드: `GET /api/v1/objects/records/`

`backend/community/hub.py`에 `ObjectRecords`를 추가했다.

- 등록 위치: `urls.py`에서 `objects/recommended/` 바로 다음, `objects/<path:object_id>/`보다 앞.
  - 순서를 지켜야 `records`가 object_id로 잡히지 않는다.
- 인증은 선택이다. 응답 헤더는 `Cache-Control: private, no-store`.
- 응답: `{ "records": [...] }`. 기록이 하나라도 있는 천체만 넣고, id 순으로 정렬한다.

| 필드 | 내용 |
|---|---|
| `id` | 천체 id(`SkyShot.subject` 또는 `Review.target`) |
| `scenes` | 그 천체를 주인공으로 한 장면(SkyShot) 수 |
| `reviews` | 그 천체의 감상(`Review`, kind=object, archived=False) 수 |
| `rating` | 감상 평균 별점(소수 첫째 자리). 감상이 없으면 `null` |
| `recorders` | 장면이나 감상을 남긴 서로 다른 사용자 수 |
| `mine` | 로그인했을 때만 들어간다. 내가 장면이나 감상을 남겼는지 |

- 도감에 있는 id인지는 확인하지 않는다. 프론트는 3D 장면에 있는 천체 id만 찾아 쓴다.
- 장면 수는 천체 허브(`ObjectHub`)와 같은 기준(`SkyShot.objects.filter(subject=...)`)으로 센다.
- 테스트: `ConstellationTests.test_object_records_count_scenes_reviews_and_mine`
  - 게스트 응답의 숫자를 확인한다.
  - 로그인한 사용자의 `mine` 값을 확인한다.
  - 캐시 헤더를 확인한다.

## 3. 프론트엔드

### 데이터: `frontend/src/data/communityRecords.js` (새 파일)

- `recordLayer = { version, byId }`
  - 장면 코드가 매 프레임 읽으므로 Vue 반응형으로 두지 않았다.
  - 대신 새로 받을 때마다 `version`을 1씩 올린다.
- 다시 불러오는 때
  - `store.userSettings.showRecords`가 켜질 때
  - 로그인한 사용자가 바뀔 때(`communitySession`의 user id)
  - 켜져 있는 동안 5분마다. 탭이 보일 때만.
  - 게시하거나 감상을 쓰고 지운 뒤. 호출한 곳:
    - `CommunityPanel.vue`(장면 게시)
    - `UploadPhotoView.vue`, `ShareRecordView.vue`(게시)
    - `ObjectView.vue`(감상 저장·삭제)
    - `CommunityReviews.vue`(kind=object 감상 저장·삭제)
- 요청이 실패해도 오류를 내지 않는다. 서버가 꺼져 있으면 배지만 없다.
- `renderRecordBadge(badge, title, record)`
  - 숫자: 장면 수 + 감상 수
  - 툴팁과 `aria-label`: "화성 · 장면 2 · 감상 1 (★4.0) · 2명이 기록 · 내 기록 있음"
  - 내 기록이 있으면 `mine` 클래스를 붙인다.
- `openRecordHub(id)`: `{ name: 'object' }` 라우트로 간다.
  - `router.js`를 동적 import로 불러온다. 장면 모듈에서 정적으로 가져오면 import가 순환하기 때문이다.

### 3D 이름표: `frontend/src/scene/astronomicalBody.js`

- 생성자: 이름표(`labelText`) 옆에 `<button class="canvas-record-badge" hidden>`을 붙인다.
  - 클릭하면 `event.stopPropagation()` 뒤 `openRecordHub('sol:<이름>')`를 부른다.
- `updateLabels`: 이름표를 보여야 할 때만 배지를 갱신한다.
  - 기준: `recordLayer.version`(레이어가 꺼져 있으면 -1)이 이 천체가 마지막으로 그린 값과 다를 때.
  - 갱신은 `display`를 정하기 전에 한다. 숨어 있던 이름표가 다시 나타나는 프레임에 최신 배지가 함께 보인다.
- 대상: `AstronomicalBody`로 그리는 태양계 천체(행성, 위성, 왜소행성, 인공물 등).
  - 이번에 붙이지 않은 것: 소행성대(`AsteroidBelt`), 표면 지명, 유니버스·지상 모드의 천체

### 스타일: `frontend/src/style.css`

- `.canvas-record-badge`: 이름표 오른쪽에 `position: absolute; left: 100%`로 띄운다.
  - 그래서 이름표 글자는 앵커 가운데에 그대로 있다.
- 기본: 파란 점과 숫자. 내 기록(`.mine`)이 있으면 주황.

### 켜고 끄기

- `store.js`: `userSettings.showRecords`를 추가했다.
  - 기본값 `true`. localStorage 키는 `showRecords`.
  - "리셋"을 누르면 기본값으로 돌아간다.
- `SettingsPanel.vue`: 화면 표시 줄에 "기록" 버튼(별 아이콘)을 추가했다.
  - 버튼 5개가 되어 격자를 `repeat(5, …)`로 바꿨다.
  - 라벨이 꺼져 있으면 이름표와 함께 배지도 보이지 않는다.

## 4. 확인

- 테스트
  - 백엔드 `manage.py test community api`: 145개 통과
  - vitest: 55개 파일, 407개 통과
    - 새 파일 `frontend/tests/unit/communityRecords.test.js`(2개): 배지 표시와 숨김, 레이어가 꺼져 있을 때는 요청하지 않는 것, 요청 실패를 견디는 것
  - `npx vite build`: 성공
- 브라우저(`localhost:5173/Solar-Atlas/universe`, 게스트)
  - 로컬 DB 기록: 목성·화성·달·토성·금성에 장면 각 1개
  - 화면에 보이는 이름표 가운데 금성·달·화성·토성에 배지 "1"이 붙었다.
    - 목성은 그 시점에 이름표가 보일 차례가 아니어서 배지를 그리지 않았다.
  - 화성 배지를 누르자 `/constellation/o/sol:Mars`(화성 허브)가 열렸다.
  - "기록" 버튼
    - 끄면 보이는 이름표의 배지가 사라지고 localStorage `showRecords`가 `false`가 됐다.
    - 다시 켜면 배지 4개가 돌아왔다.
  - 버튼 5개는 각각 52px 너비이고 글자가 넘치지 않았다.
  - 콘솔에 이 기능 관련 오류는 없었다. 지구 위성 사진(NASA GIBS)의 CORS 오류가 보였는데, 이번 작업과 무관하다.
- 브라우저에서 확인하지 못한 것
  - 로그인한 상태의 "내 기록" 주황 표시
  - 이 부분은 백엔드 테스트(`mine`)와 vitest(`mine` 클래스)로만 확인했다.

## 5. 남은 것

- 컨셉의 4단계(별자리 프로필)는 하지 않았다.
- 유니버스·지상 모드와 표면 지명에는 배지를 달지 않았다.
