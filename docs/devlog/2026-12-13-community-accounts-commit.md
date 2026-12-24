# 개발 기록 2026-12-13: 커뮤니티 2차(계정 시스템) 커밋

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.
>
> 범위: 이 문서는 커밋 `c95ef75`에 들어간 내용만 다룬다. 같은 날 그 뒤에 한 작업(사진 업로드, 검색, 쿠키 기반 인증)은 아직 커밋되지 않았으며 [2026-12-13-community-photo-search-security.md](2026-12-13-community-photo-search-security.md)에 따로 적었다.

## 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `c95ef75` | 06:06 | 커뮤니티 2차 개선: 계정 시스템 추가 | 46개 파일, +2,237/−160 |

## 백엔드 (`backend/community/`)

- 모델을 추가했다(`models.py` +106): `UserData`, `ShotSave`, `Follow`, `Notification`, `EventCheckIn`, 알림 함수 `notify`.
- 마이그레이션 2개를 추가했다: `0004_account_data`, `0005_social`.
- 계정 데이터 `account_data.py`(`AccountData`)를 추가했다. 주석: 계정으로 옮기는 브라우저 기록의 키를 정해 두고, 그 밖의 키는 받지 않는다.
- 소셜 기능 `social.py`를 추가했다. 주석의 절 제목은 다음과 같다.
  - 저장(북마크): `Save`, `MySaved`
  - 팔로우·사용자 요약: `FollowUser`, `FollowList`, `UserSummary`
  - 알림: `Notifications`, `UnreadCount`
  - 같은 하늘 아래 "나도 봤어요": `CheckIns`
  - 주간 챌린지: `Challenges`. 주석: 주마다 주제가 바뀐다. 3D 앱에서 장면을 찍고 "이번 주 챌린지 참여"를 고르면 모인다.
- `constellation.py`에 `RecommendedObjects`를 추가했다(+93).
- `views.py`, `urls.py`, `tests.py`(+92)를 수정했다.

## 프론트엔드

- 첫 화면 로그인 `components/LoginScreen.vue`를 추가했다. 주석에 따르면 다음과 같다.
  - 로딩 화면과 같은 배경·로고 아래에 간단한 로그인 창을 둔다. 로그인 없이(게스트) 시작할 수 있다.
  - 가입할 때 보이는 비밀번호 규칙은 서버의 Django 비밀번호 검사와 같은 기준이다.
- 계정 동기화 `data/accountSync.js`를 추가했다: `accountReady`, `hydrateAccount`, `forgetAccount`, `isGuest`, `enterAsGuest`.
- 확인 대화상자 `data/confirmDialog.js`(`askConfirm`)를 추가했다.
- 커뮤니티 화면(`constellation/`)을 바꿨다.
  - 새 화면: `ChallengeView.vue`, `NotificationsView.vue`, `ShareRecordView.vue`
  - 새 컴포넌트: `NebulaSky.vue`. 주석: 스크롤을 따라 천천히 움직이는 옅은 성운 배경이다.
  - `useMediaQuery.js`를 추가했다.
  - `constellation/main.js`를 삭제했다.
  - `FeedView.vue`(+148/−43), `ConstellationLayout.vue`, `EventView.vue`, `ProfileView.vue`를 수정했다.
- `bootstrap.js`(+97/−9), `App.vue`, `api/communityApi.js`, `api/atlas.js`, `AtlasCodex.vue`, `odysseyProgress.js`, `PlannerView.vue`, `SandboxView.vue`를 수정했다.

## 문서

- 인수인계 문서 `docs/HANDOFF.md`("Solar Atlas 인수인계 문서 (2026-12-13 기준)")를 추가했다. 절은 다음과 같다.
  - 먼저 지켜야 할 규칙
  - 경로와 실행
  - 저장소 지도
  - 개발 이력(커밋 114개, 2026-11-23 ~ 12-11)
  - 알아 둘 기술 포인트
  - 남은 일
