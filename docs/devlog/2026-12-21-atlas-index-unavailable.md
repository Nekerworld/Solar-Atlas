# 2026-12-21 아틀라스 "검색 저장소를 열 수 없습니다" 원인 분석

## 증상
새 컴퓨터에서 아틀라스에 메시지를 보내면 503 `index_unavailable`("검색 저장소를 열 수 없습니다. 색인 및 설정을 확인하세요.")가 뜬다.

## 원인
- `api/chat_service.py`의 `RAGService()` 생성 실패.
- `backend/`에 색인 폴더(`chroma_db`, `chroma_db_gemini`, `chroma_db_universe_openai_v1`)가 하나도 없다.
- 루트 `.env`가 없어서 `DATA_S3_*`가 비었고, `scripts/dev.mjs`의 `fetchRagIndex()`가 R2 다운로드를 건너뛰었다.
- 배포 서버(`/api/health/`)는 키 3종이 모두 있고 정상. 로컬만 문제다.

## 조치
- 루트 `.env`에 `DATA_S3_ENDPOINT`, `DATA_S3_BUCKET`, `DATA_S3_ACCESS_KEY_ID`, `DATA_S3_SECRET_ACCESS_KEY` 이름만 넣었다(값은 사용자가 채운다).
- 값을 채운 뒤 `node scripts/dev.mjs`를 다시 실행하면 색인(약 374MB)을 받는다.
- 참고: `OPENAI_EMBEDDING_KEY`는 `.env`가 아니라 `.env.embedding`에 둔다. 없으면 채팅 임베딩은 GMS로 대신 보낸다.

## 추가: .env 자동 생성과 설정창 → .env 기록
- `scripts/dev.mjs`: `ensureEnvFile()`가 `.env`가 없으면 만들고, `GMS_KEY`, `JEV_KEY`, `GOOGLE_MAPS_API_KEY`, `OPENAI_EMBEDDING_KEY` 중 없는 이름만 빈 값으로 붙인다. 값이 빈 키는 시작할 때 경고한다.
- `backend/config/env_file.py`: `POST /api/dev/env-key/` `{key, value}`. DEBUG이고 요청이 127.0.0.1/::1일 때만 동작(그 밖에는 404). 해당 줄만 바꾸거나 붙이고 `os.environ`에도 바로 반영. 값은 응답·로그에 남기지 않는다.
- `/api/health/`에 `env_writable`과 `keys.embedding` 추가.
- 설정창(`AppSettings.vue`): 로컬 서버면 저장 시 `.env`에 기록하고 탭 저장은 하지 않는다. 삭제하면 `.env` 값을 비운다. 임베딩 키 행은 로컬 서버일 때만 보인다. 지도(JS) 키는 프런트 빌드 키라 제외.
- 배포 서버 키 값은 가져오지 못했다: Railway CLI가 없고 `/api/health/`는 유무만 알려 준다.
- 테스트: backend api 182 OK(+6), vitest 488 passed, vite build OK.
