# 색인 DB의 git 추적 상태와 새 클론 실행 점검

날짜: 2026-12-14. 코드 변경은 없다. 읽기 전용 git 명령으로만 확인했다.

## 색인(backend/chroma_db)의 git 상태

| 항목 | HEAD(커밋됨) | 지금 작업 폴더 | git 추적 |
|---|---|---|---|
| chroma.sqlite3 | 65.6MB(옛 색인, 외부 문서 4,946개) | 276.6MB(스테이징됨) | 추적 중 |
| 벡터 폴더(HNSW) | `2a90653d…`(data_level0.bin 50MB) 등 | 삭제가 스테이징됨. 새 폴더 `df330695…`(333MB), `60ad3dd0…` | 새 폴더는 무시됨 |
| namu_catalog.json | 없음 | 388KB | 무시됨 |
| namu_quality.json | 없음 | 2.5MB | 무시됨 |

- `.gitignore`에 `/backend/chroma_db/`가 있어 새 파일은 무시된다.
  - 무시 규칙의 주석은 "색인은 생성물이라 `scripts/build-rag-index.py`로 다시 만든다"고 적고 있다.
  - 그런데 chroma.sqlite3와 옛 벡터 폴더는 예전에 이미 추적되고 있었다.
- 지금 상태로 커밋하면 생기는 일:
  1. 스테이징된 chroma.sqlite3가 276.6MB라 GitHub 파일 한도(100MB)에 걸려 push가 거부된다.
  2. 올라가더라도 벡터 폴더와 namu_catalog.json이 없다. 그래서 새 클론에서 색인이 열리지 않거나 나무위키 조각이 검색에서 빠진다.
- 저장소에서 git LFS로 관리하는 파일은 `catalog/codex/codex.sqlite3`(176.7MB) 하나다.

## 새 클론에서 동작하지 않거나 빠지는 것

1. 아틀라스 RAG 색인
   - 위 이유로 쓸 수 없다.
   - `build-rag-index.py`는 기본 색인(`chroma_db_gemini`, GMS 임베딩)만 만든다.
   - 나무위키 부분을 다시 만들려면 다음이 필요하다.
     - 저장소 밖의 덤프(`Downloads/namuwiki-data-dump-20260829/namu-astro-v3.sqlite`)
     - `OPENAI_EMBEDDING_KEY`
     - `JEV_KEY`
2. 키
   - `.env.example`에 없는 키: `KASI_DATA_GO_KR_KEY`, `GOOGLE_PLACES_API_KEY`, `GOOGLE_ROUTES_API_KEY`, `WIKI_CONTACT`.
   - `.env.embedding`(`OPENAI_EMBEDDING_KEY`)은 템플릿이 없다.
   - KASI 키가 없으면 출몰시각 근거가 오류 없이 빠진다.
3. git LFS
   - git-lfs가 없으면 codex.sqlite3가 포인터 파일로 받아져 코덱스가 열리지 않는다.
4. 무시되는 로컬 자료(새 클론에는 없음)
   - `backend/db.sqlite3`: 계정·커뮤니티·대화. `migrate`로 빈 DB를 만들어야 한다.
   - `backend/media`: 업로드 파일.
   - `frontend/.env`
   - `planner_backend/data/planner.sqlite`: 실행 때 자동으로 생긴다.
   - `catalog/codex/local/namu-reference.sqlite3`: 빌드 스크립트 출력이라 실행에는 필요 없다.
5. 설치: venv와 `requirements.txt`, `npm install`, git-lfs.

실제로 빈 폴더에 클론해 실행해 보지는 않았다.
