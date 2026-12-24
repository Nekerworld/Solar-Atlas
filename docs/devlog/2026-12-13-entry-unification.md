# 개발 기록 2026-12-13: 입구 통합 (3D 앱 커뮤니티 창 → Constellation)

> 작업 중에 남기는 원본 기록이다. README·API 명세·ERD 같은 최종 문서는 이 기록들을 모아 나중에 정리한다.

## 1. 배경과 목표

- 천체 중심 커뮤니티 컨셉의 2단계다. 1단계는 [천체 허브](2026-12-13-object-hub.md).
- 작업 전 상태
  - 3D 앱 아래쪽의 커뮤니티 버튼은 이미 `router.push({ name: 'feed' })`로 Constellation을 열고 있었다.
  - 그런데 `frontend/src/components/CommunityPanel.vue`(594줄)에 Constellation 페이지와 겹치는 화면이 한 벌 더 있었다.
    - 겹치던 화면(kind): `home`, `feed`(하늘 앨범), `shot`(게시물 상세·댓글, `ShotDiscussion.vue` 사용), `account`(내 사진·내 리뷰·추천), `edit`, `delete`
  - 공유 링크 `/universe?sky-shot=ID`(`constellation/shared.js`의 `skyAppUrl`)는 이 패널의 `shot` 화면을 열었다.
- 목표: 둘러보기(피드·게시물·프로필)는 Constellation 하나로 모은다. 3D 화면 위의 창은 3D 화면을 떠나지 않고 끝내야 하는 짧은 일만 맡는다.

## 2. CommunityPanel 정리

`frontend/src/components/CommunityPanel.vue`: 594줄 → 261줄.

- 남긴 화면
  - `compose`: 촬영한 장면 게시. 게시가 끝나면 창을 닫고 Constellation 게시물 페이지(`{ name: 'post' }`)로 간다.
  - `login`, `signup`
  - `report`
  - `moderate`: 삭제 확인
- 지운 화면: `home`, `feed`, `shot`, `account`, `edit`, `delete`
  - 그 화면에만 쓰이던 상태·함수·CSS도 함께 지웠다(앨범 필터, 페이지 넘김, 공유 링크 칸, 계정 탭, 소유 목록 등).
- 안전장치: 남아 있는 호출이 예전 kind로 창을 열면 같은 내용의 페이지로 보낸다.
  - `feed`, `home` → `{ name: 'feed' }`
  - `shot` → `{ name: 'post', params: { id } }`
  - `account` → `{ name: 'profile' }`
  - 처리 위치: 패널의 `watch(panel, ...)` 첫머리.
  - 작업 시점에 이 kind들로 여는 호출은 코드에 없음을 grep으로 확인했다. `communityApi.js`의 `openCommunity()` 기본 인자만 `{ kind: "feed" }`로 남아 있다.
- 크기: 확인·신고·로그인·가입 창은 내용 높이만큼만 연다.
  - CSS: `.modal-moderate, .modal-report, .modal-login, .modal-signup { height: fit-content; max-height: calc(100dvh - 32px); }`
  - 처음에 `height: auto`로 두었더니 `<dialog>`가 위아래에 붙어 화면 높이만큼 늘어났다(측정 1249px). `fit-content`로 바꾼 뒤 로그인 창이 346px로 가운데에 떴다.
  - `compose`는 사진 미리보기 때문에 기존 크기(최대 720px)를 그대로 둔다.
- `frontend/src/components/ShotDiscussion.vue`는 패널 `shot` 화면에서만 쓰였으므로 지웠다. 테스트에서 참조하는 곳은 없었다.

## 3. 공유 링크 `?sky-shot=ID`

패널의 `onMounted`에서 처리하는 방식을 바꿨다.

1. 주소에서 `sky-shot` 파라미터를 지운다(`router.replace`).
2. `sky-shots/<id>/`로 게시물을 받아 온다.
3. 열 장면이 있으면 `constellation/atlasBridge.js`의 `openScene(router, post)`로 3D 앱에서 그 장면을 바로 연다.
4. 다음 경우에는 Constellation 게시물 페이지(`/constellation/p/<id>`)로 보낸다.
   - 받아 오기 실패(삭제된 글 포함)
   - `mode === 'photo'`이면서 `sky`가 없는 사진(이을 장면이 없음)
   - `openScene`이 실패한 경우
- `atlasBridge.js`는 동적 import로 불러온다.

## 4. 게시물 페이지(PostView) 보강

패널 `edit`·`delete` 화면에만 있던 기능을 옮겼다. 파일: `frontend/src/constellation/views/PostView.vue`.

- 내 게시물 수정
  - 게시물 메뉴에 "수정"을 추가했다.
  - 제목(최대 80자)과 설명(최대 2000자)을 고칠 수 있다. 사진과 장면 상태는 바꿀 수 없다.
  - 요청: `PATCH sky-shots/<id>/`. 응답의 `title`, `body`, `tags`로 화면을 바로 갱신한다.
- 관리자 삭제
  - `user.is_staff`이면 남의 게시물과 댓글에도 "삭제"가 보인다. 서버 권한(OwnerOrStaff)과 같은 규칙이다.
  - 남의 게시물을 지운 뒤에는 피드로, 내 게시물을 지운 뒤에는 프로필로 간다.

## 5. 프로필 리뷰 탭(ProfileView) 보강

파일: `frontend/src/constellation/views/ProfileView.vue`.

- 리뷰 대상을 링크로 만들었다.
  - 천체 리뷰 → 천체 허브(`{ name: 'object' }`)
  - 임무 리뷰 → 3D 앱 안이면 `atlasCall(router, 'openMission', id)`로 Chronicle 임무를 연다. 3D 앱 밖이면 링크 없이 이름만 보인다.
- "내 별점으로 고른 추천" 칸을 추가했다(패널 `account`에만 있던 기능).
  - `GET recommendations/mine/`의 `objects`, `missions`와 각각의 `reason`을 보여 준다.
  - 리뷰 목록과 함께 불러온다. 추천 요청이 실패해도 리뷰 목록은 보인다.

## 6. 확인

- 테스트
  - 백엔드 `manage.py test community api`: 144개 통과
  - vitest: 54개 파일, 405개 통과
  - `npx vite build`: 성공
- 브라우저(`localhost:5173`)
  - `/Solar-Atlas/universe?sky-shot=4`: 주소에서 파라미터가 빠지고 화성 플라네타리움 장면(`/planetarium`)이 열렸다.
  - `/Solar-Atlas/universe?sky-shot=99999`: `/constellation/p/99999`로 가서 "게시물을 찾을 수 없어요"가 보였다.
  - 임시 계정으로 확인한 것
    - 게시물 수정: 설명에 `#입구통합`을 넣고 저장하자 설명과 태그가 바로 바뀌었다.
    - 프로필 리뷰 탭: 추천 칸(천체 5개)이 보였다. 화성 리뷰는 허브 링크로, 아디티야-L1 리뷰는 Chronicle 임무로 열렸다.
    - 도감 화성 문서의 "리뷰 삭제" → 3D 화면 위 `moderate` 창 → "삭제 확인"으로 리뷰가 지워졌다.
  - 게스트로 확인한 것: 도감 리뷰 폼의 "로그인하고 계속" → 3D 화면 위 로그인 창이 내용 크기로 떴다.
- 정리
  - 임시 계정, 그 게시물(이미지 파일 포함), 리뷰, OutstandingToken 12개를 지웠다.
  - 브라우저는 로그아웃 뒤 "로그인 없이 사용"을 골라 게스트 상태로 두었다.

## 7. 남은 것

- 컨셉의 3단계(3D 화면의 기록 표시 레이어)와 4단계(별자리 프로필)는 하지 않았다.
- `communityApi.js`의 `openCommunity()` 기본 인자 `{ kind: "feed" }`는 그대로 두었다. 이 값으로 열면 2절의 안전장치가 피드 페이지로 보낸다.
