# 아틀라스 챗봇: 색인 폴더가 없을 때 기존 색인으로 대체

날짜: 2026-12-14

앞선 점검(`2026-12-14-ai-bots-check.md`)의 2번 안을 적용했다.

## 문제

- 아틀라스는 모든 질문에 `rag_failed`(502)로 실패했다.
- 원인: 설정의 기본 색인 폴더 `backend/chroma_db_gemini`가 이 컴퓨터에 없었다(`.gitignore`라 컴퓨터마다 만들어야 한다).

## 수정

- `backend/config/settings.py`의 `RAG_INDEX` 폴더 선택 규칙에 대체 단계를 하나 더했다.
  1. `RAG_UNIVERSE_INDEX_DIR`이 있거나 `chroma_db_universe_openai_v1/ready.json`이 있으면 그 폴더를 쓴다(text-embedding-3-large). 기존과 같다.
  2. 아니면서 기본 폴더(`chroma_db_gemini`)에 `chroma.sqlite3`가 없고 `backend/chroma_db/chroma.sqlite3`가 있으면, `chroma_db`를 쓴다. 모델은 `text-embedding-3-large`다. 이 단계가 새로 더해졌다.
  3. 그 밖에는 기존처럼 `chroma_db_gemini`(gemini-embedding-2)를 쓴다.
- gemini 색인을 만든 컴퓨터에서는 동작이 바뀌지 않는다.

## 확인

- Django 설정 값: `chroma_dir = backend\chroma_db`, `model = text-embedding-3-large`.
- `RAGService().answer`를 직접 불렀다. "토성의 고리는 무엇으로 이루어져 있나요?"에 "거의 대부분 얼음…소량은 암석 물질"로 정상 답변했다.
- `manage.py test api`: 125개 통과.
- 실행 중인 8000 서버는 자동으로 다시 불러오지 않는다. 수정 뒤에도 `/api/chat/`이 502였다. 서버를 다시 띄워야 적용된다(서버는 사용자가 관리).
