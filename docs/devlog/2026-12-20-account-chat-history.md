# 2026-12-20 새 컴퓨터 준비 점검과 챗봇 기록의 계정별 분리

## 1. 새 컴퓨터에서 클론만으로 개발 서버를 띄울 때 빠지는 것

`node scripts/dev.mjs`가 해 주는 일:
- venv를 만들고 `pip install`을 실행한다.
- `npm ci`를 실행한다.
- `migrate`, `seed_atlas`, `seed_chronicle`을 실행한다.

git에 없어서 이 컴퓨터에만 있는 것:

| 항목 | 위치 | 없을 때 | 대처 |
|---|---|---|---|
| 서버 키 | `.env` (GMS_KEY, JEV_KEY, GOOGLE_MAPS_API_KEY, OPENAI_EMBEDDING_KEY 등) | 아틀라스·아스테리아·장소 검색이 막힌다 | `.env.example`을 복사해 채우거나, 앱 설정 → 서비스 연결에 키를 넣는다(탭 한정) |
| 프런트 키 | `frontend/.env` (VITE_GOOGLE_MAPS_JS_KEY, VITE_GOOGLE_MAPS_EMBED_KEY, MAP_ID) | 플래너 지도가 표시되지 않는다 | `frontend/.env.example`을 복사한다. 지도 JS 키는 설정창에서도 넣을 수 있다. Embed 키는 아직 설정창에 없다 |
| RAG 검색 색인 | `backend/chroma_db/` (593MB) | 아틀라스가 `index_unavailable`(503)을 낸다 | `node scripts/dev.mjs`의 스냅샷 내보내기·복원으로 옮기거나 `scripts/build-rag-index.py`로 다시 만든다(임베딩 비용이 든다) |
| 로컬 DB | `backend/db.sqlite3` | 계정·커뮤니티 글·대화 기록이 없는 빈 DB로 시작한다 | 정상 동작이다. migrate와 seed가 자동으로 실행된다 |
| 업로드 사진 | `backend/media/` | 커뮤니티 글의 사진이 깨진다 | DB와 같이 옮길 때만 필요하다 |
| 도감 참조 원본 | `catalog/codex/local/` (74MB) | 실행에는 영향이 없다 | `build-namu-codex-reference.py`만 쓴다 |

정리 대상(git에는 없지만 디스크를 차지함): `backend/chroma_db_backup_20261214`, `_before_quality_20261214`, `_broken_20261214`.

`backend/rag_runtime/documents`·`wiki_cache`는 git에 있다. 위키에서 받아 둔 문서 캐시라 사용자 대화는 들어 있지 않다. `last_request.txt`는 시각만 적힌 파일이라 매번 바뀐다.

## 2. 챗봇 기록을 계정별로 분리

- **서버**
  - `config/request_owner.py`(새 파일): `Authorization: Bearer` 접근 토큰에서 계정 id를 읽는다. 토큰이 없으면 비로그인이고, 틀리거나 만료됐으면 401 `token_not_valid`를 낸다.
  - `api.Conversation.owner`, `planner.PlannerBatch.owner`를 추가했다(마이그레이션 `api/0007`, `planner/0002`).
  - 아틀라스
    - 새 대화에 주인을 기록한다.
    - 다른 계정의 대화는 이어 쓰기·조회·턴 목록 모두 404로 숨긴다.
    - `/api/conversations/` 목록은 로그인한 계정 것만 준다. 비로그인이면 빈 목록이다.
  - 아스테리아
    - turns·batches·batch 상세·삭제가 모두 주인을 확인한다.
    - 목록은 로그인한 계정 것만 준다.
  - 비로그인 대화는 지금처럼 대화 id를 아는 브라우저만 이어 본다.
- **프런트**
  - `communityApi.js`
    - `accountKey()`는 "user-<id>" 또는 "guest"를 돌려준다.
    - `authHeaders()`는 만료 30초 전에 토큰을 갱신해서 헤더를 만든다.
  - `api/chat.js`, `planner/api.js`는 모든 요청에 로그인 헤더를 붙이고, 401이 오면 한 번 갱신해서 다시 보낸다.
  - `planner/api.js`의 기본 요청에도 설정창 키 헤더가 붙는다. 이전에는 메시지 요청에만 붙었다.
  - 대화 목록 localStorage 키를 계정별로 나눴다: `solar-atlas:chat:v1:<API>:user-<id>`. 비로그인은 예전 키를 그대로 쓴다.
  - 아스테리아의 열린 대화 sessionStorage 키도 계정별로 나눴다.
  - `App.vue`는 계정이 바뀌면 대화창을 새로 만든다(`:key="accountKey()"`).
- **원격에 올리지 않음**
  - 대화는 각 서버의 `db.sqlite3`(gitignore)와 브라우저 저장소에만 있다.
  - `rag_runtime/conversations`도 gitignore 대상이다.
  - 계정 동기화(`accountSync.js`의 SYNCED)에는 대화 목록을 넣지 않는다.
  - 따라서 대화 기록은 git 원격에도, 계정 데이터 동기화에도 올라가지 않는다.
- **확인**
  - backend api 175 OK(새 `test_history_owner.py` 4개), planner pytest 75 passed, vitest 488 passed, vite build OK.
  - 브라우저
    - 임시 계정 A로 로그인해 "설정은 어디서 열어?"를 보냈다. 대화의 주인이 A로 저장됐다.
    - 계정 B로 조회하면 목록은 비어 있고 상세는 404였다.
    - localStorage에는 `…:user-20` 키로 따로 저장됐다.
  - 임시 계정 두 개와 대화는 지웠다.
