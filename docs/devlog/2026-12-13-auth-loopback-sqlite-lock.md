# 개발 기록 2026-12-13: localhost 로그인 풀림과 계정 기록 동시 저장 500

> 작업 중에 남기는 원본 기록이다. README·API 명세·ERD 같은 최종 문서는 이 기록들을 모아 나중에 정리한다.

천체 허브 검증 중에 발견한 문제다([2026-12-13-object-hub.md](2026-12-13-object-hub.md) 6절). 두 가지 원인을 찾아 고쳤다.

## 1. 문제 1: `localhost:5173`에서 로그인하면 곧 로그아웃된다

### 증상

- 내장 브라우저에서 `http://localhost:5173`으로 로그인하면 바로 게스트 상태로 돌아갔다.
- `storage` 이벤트를 기록해 보니, `http://localhost:5173/Solar-Atlas/login` 문맥이 `solarAtlas.communityAuth`를 지우고 있었다.
- `127.0.0.1:5173`에서는 로그인이 유지됐다.

### 원인

- `frontend/.env`의 `VITE_API_BASE_URL`은 `http://127.0.0.1:8000`이다.
- 브라우저는 `localhost`와 `127.0.0.1`을 **서로 다른 사이트**로 본다.
  - 그래서 `localhost:5173` 페이지가 `127.0.0.1:8000`에 보내는 요청은 사이트 간 요청이다.
  - 갱신 토큰 쿠키는 `SameSite=Lax`다(`DJANGO_COOKIE_SAMESITE` 기본값). 사이트 간 요청에서는 이 쿠키가 저장되지도 보내지지도 않는다.
- 이 때문에 `localhost`에서는 `accounts/refresh/`가 언제나 401이다.
  - 401이 나면 `communityApi.js`의 `refresh()`가 `saveState(null)`로 로그인 표시를 지운다.
  - localStorage는 같은 출처의 모든 탭이 함께 쓰므로, 갱신에 실패한 탭 하나가 모든 탭을 로그아웃시킨다.
  - 그래서 로그인한 탭은 새로고침하거나 5분짜리 접근 토큰이 만료되면 로그아웃된다.
- 확인한 방법: 임시 계정으로 같은 요청(login → refresh)을 직접 보냈다.

  | 페이지 출처 | login | refresh |
  |---|---|---|
  | `localhost:5173` | 200 | **401** |
  | `127.0.0.1:5173` | 200 | 200 |

- 지운 문맥이 정확히 어느 문서였는지는 확인하지 못했다.
  - 로그아웃하면 앱이 `/Solar-Atlas/login`으로 다시 열린다(bootstrap의 로그아웃 감시). 이때 남아 있던 문서였을 수 있다.
  - 원인은 이와 상관없다. `localhost`에서 보낸 갱신 요청이 모두 실패한 것이 원인이다.

### 수정

- 새 파일 `frontend/src/api/loopbackOrigin.js`에 `sameSiteApiOrigin(apiUrl, pageHostname)`을 만들었다.
  - API 주소와 페이지가 둘 다 루프백 이름(`localhost`, `127.0.0.1`, `[::1]`)이고 서로 다르면, API 쪽 이름을 페이지 이름으로 바꾼다. 포트는 그대로 둔다.
  - 운영 도메인처럼 루프백이 아닌 주소는 바꾸지 않는다.
- `communityApi.js`의 `origin`이 이 함수를 거친다.
  - 다른 API 모듈(챗봇·atlas 기록)은 쿠키를 쓰지 않아 그대로 두었다.
- 백엔드 CORS 허용 목록에는 이미 `localhost:5173`과 `127.0.0.1:5173`이 둘 다 있다.

### 검증

- 단위 테스트 `frontend/tests/unit/loopbackOrigin.test.js`를 추가했다.
- `localhost:5173`에서 로그인한 뒤 새로고침했다.
  - 요청이 `localhost:8000`으로 가고 `accounts/refresh/`가 200이었다.
  - 로그인 상태가 유지됐다.

## 2. 문제 2: 로그인 직후 `PUT accounts/me/data/`가 500

### 증상

- 문제 1을 고친 뒤 로그인하니 계정 기록 동기화 요청 일부가 500이었다.
- 계정 기록 동기화(`accountSync.js`의 `hydrateAccount`)는 키 여러 개를 `Promise.all`로 한꺼번에 올린다.

### 원인

- 키 6개를 동시에 PUT하면 대부분 500이 났고, 오류는 `OperationalError: database is locked`였다.
- 이유는 SQLite의 기본(DEFERRED) 트랜잭션이다.
  - `update_or_create`는 먼저 읽고 나서 쓴다. 그래서 읽기 잠금을 쓰기 잠금으로 올려야 한다.
  - 다른 연결이 이미 쓰고 있으면 SQLite는 기다리지 않고 곧바로 실패한다.

### 수정

- `backend/config/settings.py`의 `DATABASES['default']['OPTIONS']`에 두 값을 넣었다(Django 5.1부터 지원).
  - `transaction_mode: 'IMMEDIATE'`: 트랜잭션을 시작할 때 바로 쓰기 잠금을 잡는다.
  - `timeout: 20`: 잠겨 있으면 최대 20초 기다린다.

### 검증

- 사용자가 띄운 8000 서버가 자동으로 다시 불러온 뒤, 키 6개 동시 PUT을 5번 반복했다. 30번 모두 204였다.
- 백엔드 테스트 `manage.py test community api`는 144개 모두 통과했다.

## 3. 정리

- 확인에 쓴 임시 계정과 그 계정의 데이터를 모두 지웠다. 계정 기록 7개, 토큰 기록 9개(블랙리스트 5개)였다.
- 내장 브라우저는 게스트 상태로 되돌렸다.
- 프론트엔드 테스트는 405개 모두 통과했다.
