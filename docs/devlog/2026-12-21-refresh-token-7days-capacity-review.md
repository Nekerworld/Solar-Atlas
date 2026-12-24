# 2026-12-21 refresh 토큰 7일 · 동접 1000명 수용 검토

## 변경
- `backend/config/settings.py`: `SIMPLE_JWT['REFRESH_TOKEN_LIFETIME']`을 1일에서 7일로 늘렸다(강의 권장 1–2주).
- refresh 쿠키 `max_age`는 이 설정값을 읽으므로(`community/auth.py`) 쿠키 수명도 함께 7일이 된다. access 5분, 회전과 블랙리스트는 그대로다.

## 동시 접속 검토 (코드 기준, 부하 테스트는 하지 않음)
- 구성: Railway 컨테이너 1개, gunicorn gthread 워커 1개 × 스레드 16(`deploy/start.sh`), Postgres(DATABASE_URL), 미디어와 Chroma는 Volume, 캐시는 LocMem.
- 동시 처리 가능한 요청은 16개다. 채팅 SSE는 요청 하나가 수십 초 동안 스레드를 잡으므로, 동시에 16명만 채팅하면 다른 API가 모두 대기한다.
- 정적 화면(Cloudflare Pages)과 3D 렌더링은 클라이언트 몫이라, 탐색 위주 사용자 1000명은 대부분 서버를 거의 부르지 않는다.
- 결론: "접속만 해 둔 1000명"은 버틸 수 있지만, 그중 수십 명이 동시에 채팅·업로드하면 응답 지연과 타임아웃이 생긴다. GMS 요청 한도가 먼저 막힐 가능성도 크다.
- 개선 후보: 스레드 증설(32–64, 메모리 확인), 채팅을 ASGI/비동기로 분리, 캐시를 Redis로 바꿔 워커 다중화, 사진을 R2로 서빙, k6로 실측.
