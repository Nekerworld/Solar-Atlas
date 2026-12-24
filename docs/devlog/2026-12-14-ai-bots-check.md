# AI 봇 동작 점검(아틀라스·아스테리아)

날짜: 2026-12-14

코드 변경 없이 점검만 했다.

## 대상

- 아틀라스 챗봇: 유니버스·플라네타리움·크로니클의 질문 답변. FastAPI(8000) `POST /api/chat/`, `/api/chat/stream/`. RAG(`backend/rag`).
- 아스테리아: 관측 플래너.
  - `POST /api/v2/asteria/turns`: 지금 플래너 화면이 쓰는 자연어 해석.
  - `POST /api/conversations/{id}/messages`: 대화형 계획 그래프.
  - 둘 다 플래너 백엔드(8001)다.
- 커뮤니티 코드(`backend/community`)에는 LLM 호출이 없다.

## 결과

| 대상 | 결과 |
|---|---|
| 서버 상태 | 8000 `/api/health/` ok, 8001 `/health` ok |
| 아스테리아 `asteria/turns` | 200, 6.6초 |
| 아스테리아 대화형 | 200, 12.2초 |
| 아틀라스 `POST /api/chat/` | **502** |

- 아스테리아 `asteria/turns`
  - 모델 `gpt-6-luna`.
  - "이번 주말에 토성 보기 좋은 시간 알려줘"를 토성, 12-19~12-20로 해석하고 출발지를 되물었다.
  - 테스트 배치는 삭제했다(204).
- 아스테리아 대화형
  - 그래프가 analyze → validate → plan → execute → evaluate → replan → execute → evaluate → generate 순으로 끝났다(`COMPLETED`).
  - errors는 없었다.
  - "오늘 밤 서울에서 목성…" 요청에 "날짜는 추정값"이라며 12월 16일 04:00~05:30 KST를 답했다.
- 아틀라스
  - 4.6초 만에 502가 났다. `status: failed`, `error.code: rag_failed`.

## 아틀라스 실패 원인

- 서버 로그에는 예외 이름만 남긴다. 그래서 같은 `RAGService().answer(...)`를 직접 불러 확인했다.
  - 결과: `ValueError: Chroma index is missing. Run index_solar first.`
- `config/settings.py`의 `RAG_INDEX`는 색인 폴더를 다음 순서로 정한다.
  - 기본: `backend/chroma_db_gemini`(gemini-embedding-2)
  - `backend/chroma_db_universe_openai_v1/ready.json`이 있거나 `RAG_UNIVERSE_INDEX_DIR`이 설정되어 있으면: 그 폴더(text-embedding-3-large)
- 이 컴퓨터에는 두 폴더가 다 없다.
  - 두 폴더는 `.gitignore`(`/backend/chroma_db_*/`)로 저장소에 없고, 각 컴퓨터에서 만들어야 한다.
- 있는 색인은 `backend/chroma_db` 하나다.
  - 메타데이터: `text-embedding-3-large`, 3072차원, `solar-v1`.
  - `celestial_metadata` 100개, `external_documents` 4,859개.
- `RAG_UNIVERSE_INDEX_DIR`을 `backend/chroma_db`로 주고 같은 질문을 직접 불렀더니 정상 답변이 나왔다.
  - 답: "토성 고리의 입자는 거의 대부분이 얼음…".
  - 즉 키·임베딩·답변 모델은 동작하고, 색인 폴더 설정만 맞지 않는다.

## 남은 일

- 아틀라스를 살리려면 다음 중 하나가 필요하다.
  - 실행 환경에 `RAG_UNIVERSE_INDEX_DIR`을 `backend/chroma_db`로 지정하기
  - 설정에서 기본 폴더가 없을 때 `chroma_db`로 돌아가게 하기
  - `index_solar`로 `chroma_db_gemini` 만들기(임베딩 호출 비용·시간이 든다)
- 어느 쪽이든 8000 서버를 다시 띄워야 적용된다.
