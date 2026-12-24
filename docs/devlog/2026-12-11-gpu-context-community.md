# 개발 기록 2026-12-11: 제네시스 5차(GPU 문맥 끊김 처리), 커뮤니티 기능

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `ae46e23` | 04:59 | 제네시스 5차 개선 | 20개 파일, +429/−154 |
| `2cab2c4` | 10:45 | 커뮤니티 기능 추가 | 103개 파일, +6,848/−36 |

## ae46e23: 제네시스 5차 개선

- WebGL 문맥 끊김을 한곳에서 처리하는 `data/gpuContext.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 끊김은 대개 VRAM 부족 때문이다.
  - VRAM이 넘쳐 끊긴 경우 같은 자원을 다시 올리면 또 끊긴다. 짧은 시간에 여러 번 끊기면 Chrome이 그 페이지의 WebGL을 막는다.
  - 그래서 끊기면 GPU 부담을 낮춘 뒤 복구를 기다리고, 복구되지 않거나 반복되면 새로고침을 안내한다.
  - 상태는 ok, lost(복구 대기), failed(새로고침 필요)다.
  - 세션 동안만 켜지는 절약 모드가 텍스처 상한과 렌더 해상도를 한 단계 더 낮춘다. 설정 값은 바꾸지 않는다.
- 안내 화면 `components/GpuContextNotice.vue`와 테스트 `gpuContext.test.js`를 추가했다.
- `debugMetrics.js` 주석: 끊김 복구 처리는 디버그 패널과 상관없이 항상 켠다.
- 천구 `bundle.mjs` 주석: 낮음 품질(`ground.html?lite=1`)에서는 대표 별 이름만 그린다. 이름표 시트가 수백 MB를 차지하기 때문이다.
- `atlasSky.js`에 `onAtlasRelease`를 추가했다(+65).
- `GenesisPulsarSound.vue`를 삭제했다.
- `scripts/dev.mjs`(+30/−10), `preferences.js`, `modePreparation.js`, `documentary.js`를 수정했다.

## 2cab2c4: 커뮤니티 기능 추가

- 백엔드 Django 앱 `backend/community/`를 추가했다.
  - 모델: `Review`, `SkyShot`, `ShotComment`, `ShotLike`, `Report`
  - 마이그레이션: `0001_initial`, `0002_community_integrity`, `0003_scenes`
  - 모듈: `views.py`, `urls.py`, `admin.py`, `catalog.py`(코덱스 조회), `constellation.py`, `images.py`, `interactions.py`(댓글)
  - 샘플 데이터 명령 `load_constellation_sample`과 `tests.py`
- `constellation.py` 주석에 적힌 기능
  - 천문 이벤트: 해마다 돌아오는 유성우(극대일 ±1일)와 날짜가 정해진 식. 플라네타리움 사진은 촬영 시각으로 자동 분류한다.
  - 추천 피드: 같은 천체나 같은 작성자가 이미 나왔으면 점수를 깎아 다시 정렬한다.
  - 관측 컬렉션(도감 채우기)
- `models.py` 주석에 적힌 `SkyShot` 필드
  - 장면의 주인공 천체(코덱스 `object_id`)
  - 리믹스의 원본("이 장면에서 출발")
  - 플래너 관측 계획에서 출발한 관측 인증
  - 같은 천문 이벤트를 함께 본 장면 묶음 키
- 백엔드 설정 `settings.py`를 바꿨다.
  - `INSTALLED_APPS`에 `rest_framework_simplejwt.token_blacklist`와 `community`를 추가했다.
  - `SIMPLE_JWT`: access 5분, refresh 1일, 회전과 블랙리스트
  - 요청 제한: 로그인 10/minute, 가입 5/hour, 업로드 20/hour, 신고 20/hour
  - `STATIC_ROOT`, `MEDIA_ROOT`(env `DJANGO_MEDIA_ROOT`), `MEDIA_URL`
- `fastapi_app.py`를 +27줄 수정했다.
- 프론트 커뮤니티 화면 `frontend/src/constellation/`을 추가했다.
  - 진입 `main.js`, 라우트 `routes.js`, 레이아웃 `ConstellationLayout.vue`, 스타일 `constellation.css`
  - 화면: Create, Event, Explore, Feed, Login, Post, Profile
  - 컴포넌트: CAvatar, CIcon, ModeBadge, PostCard, PostGrid, SceneLinks, SuggestionRail, TonightCard
  - 3D 앱과의 연결 `atlasBridge.js`. 주석: 3D 앱 안에서 열렸으면 Solar Atlas로 돌아갈 때 페이지 이동 없이 그 모드로 돌아간다.
  - `shared.js`, `tonight.js`
- 3D 앱 쪽에 추가한 것
  - API: `api/communityApi.js`
  - 컴포넌트: `CommunityPanel.vue`, `CommunityReviews.vue`, `ShotDiscussion.vue`, `CodexScenes.vue`. `CodexScenes.vue` 주석: 코덱스 항목 아래에 이 천체의 모든 모드 장면을 보여 준다.
  - 라우팅: `router.js`, `data/appRoute.js`, `data/codexRoute.js`
  - 데이터: `data/sceneShare.js`, `data/interestTrail.js`
- `frontend/package.json`에 `vue-router` ^4.6.5를 추가했다.
- `scripts/dem/` 폴더 이름을 `scripts/heightmaps/`로 바꿨다.
- 샘플 이미지 jpg 28개를 추가했다.
