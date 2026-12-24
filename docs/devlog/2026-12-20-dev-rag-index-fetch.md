# 2026-12-20 dev 스크립트가 RAG 색인을 저장소에서 자동으로 받기

## 배경
- 검색 색인 `backend/chroma_db`는 약 600MB다(압축하면 약 370MB). 파일 하나가 100MB를 넘어 GitHub에 올릴 수 없다.
- 앱을 쓰는 동안 위키 문서가 추가되며 계속 바뀌므로 git으로 관리하기에도 맞지 않는다.
- 배포용으로 이미 있던 `deploy_data`(S3 호환 비공개 저장소, R2)를 개발 환경에서도 쓰게 했다.

## 바뀐 것
- `scripts/dev.mjs`: 의존성 준비 뒤에 `fetchRagIndex()`를 실행한다.
  - 색인(확장·Gemini·기본 `chroma_db`)이 하나라도 있거나 `RAG_UNIVERSE_INDEX_DIR`가 있으면 아무것도 하지 않는다.
  - 없으면 `deploy/data-manifest.json`에 적힌 chroma_db 버전을 `manage.py deploy_data fetch --only chroma_db --data-dir backend`로 받는다.
  - 접속 정보는 `.env`의 DATA_S3_ENDPOINT, DATA_S3_BUCKET, DATA_S3_ACCESS_KEY_ID, DATA_S3_SECRET_ACCESS_KEY다. 없으면 무엇을 넣어야 하는지만 알려 주고 넘어간다.
  - boto3는 배포용 requirements에만 있다. 필요할 때만 venv에 설치한다.
  - `SOLAR_ATLAS_DATA_SOURCE=<폴더>`를 주면 R2 대신 로컬 폴더에서 받는다(USB 전달이나 시험용).
  - 받다가 실패해도 경고만 하고 서버는 계속 띄운다.
- `deploy_data fetch`도 `--only`를 받는다. 이전에는 upload만 받았다. fetch가 쓰는 `backend/.deploy-data.json`(받은 버전 기록)을 gitignore에 넣었다.

## 사용법
1. 원래 컴퓨터의 `backend`에서 `..\venv\Scripts\python.exe manage.py deploy_data upload --only chroma_db`를 실행한다. 바뀐 `deploy/data-manifest.json`을 커밋하고 push한다.
2. 다른 컴퓨터에서 클론하고 `.env`(DATA_S3_* 포함)를 둔 뒤 `node scripts/dev.mjs`를 실행한다.
3. 색인을 다시 맞추려면 1번을 반복하고, 받는 쪽에서는 `backend/chroma_db`를 지운 뒤 dev를 다시 실행한다. 이미 색인이 있으면 덮어쓰지 않는다.

## 주의
- 지금 커밋된 manifest의 chroma_db는 12월 14일 버전이다. 최신 색인을 쓰려면 먼저 upload해야 한다.
- 두 컴퓨터에서 동시에 쓰면 각자 다른 위키 문서가 쌓인다. 한쪽을 기준으로 정한다.

## 업로드
- 2026-12-20에 이 컴퓨터의 색인을 R2에 올렸다(`chroma_db-f7ac23c65802fa3b.tar.gz`, 373.6MB).
- `deploy/data-manifest.json`이 갱신됐다.
- 임시 폴더로 다시 받아 해시 검증과 압축 해제가 되는 것을 확인했다.
