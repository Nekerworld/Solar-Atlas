# 2026-12-15 API 경로 일관성 정리 (planner 끝 슬래시)

## 배경
PJT 13 명세 점검에서 RESTful 경로가 일관되지 않다는 지적이 있었다. `/api/`(atlas)와 `/api/v1/`(community)는 모두 끝 슬래시를 쓰는데, `/api/planner/`만 FastAPI 시절 모양을 따라 슬래시가 없었다(`/api/planner/plans`).

## 변경
- `backend/planner/urls.py`: 끝 슬래시가 붙은 경로를 정식 경로로 삼았다. 슬래시가 없는 예전 경로도 같은 뷰로 계속 받는다.
  - 이미 배포된 프론트가 예전 경로를 부르기 때문이다.
  - 리다이렉트(APPEND_SLASH)로 처리하면 POST 본문이 사라져서 쓰지 않았다.
- `frontend/src/api/planner.js`, `frontend/src/planner/api.js`: `slashed()` 함수를 두어 모든 요청 경로 끝에 슬래시를 붙인다. 쿼리 문자열이 있으면 그 앞에 넣는다. `postSky`와 ICS 링크도 슬래시 경로로 바꿨다.
- `frontend/src/components/AppSettings.vue`: 서버 상태 확인 주소를 `/api/planner/health/`로 바꿨다.

## 바꾸지 않은 것
- 접두사 3종(`/api/`, `/api/v1/`, `/api/planner/`)은 그대로 두었다. 이유는 README 초안(`docs/submission/README_ADDITIONS_DRAFT.md`)에 적었다.
- `v2/` 경로와 `like/`, `save/`, `follow/` 같은 하위 동작 경로도 그대로다.

## 검증
- Django `test planner api community`: 172 OK.
- 슬래시 있는 경로와 없는 경로 모두 200을 돌려준다.
- vitest 480 passed, vite build OK.
- 로컬 Vite 개발 서버(5173)는 종료했다.
