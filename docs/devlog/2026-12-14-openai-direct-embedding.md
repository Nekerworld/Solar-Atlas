# 임베딩을 OpenAI API로 직접 보내는 경로 추가

날짜: 2026-12-14

## 배경

- 아틀라스 임베딩은 모두 GMS(`gms.ssafy.io/gmsapi/...`)를 거쳐 GMS 크레딧을 썼다.
- 나무위키 문서를 색인에 넣으려면 많은 양을 임베딩해야 한다. 그래서 OpenAI 키로 직접 호출하는 경로를 만들었다.

## 변경

- 루트에 `.env.embedding`을 새로 만들었다.
  - 내용은 `OPENAI_EMBEDDING_KEY=` 한 줄이고, 값은 비워 두었다.
  - `.gitignore`의 `.env.*` 규칙에 걸려 커밋되지 않는다(`git check-ignore`로 확인).
- `backend/rag/embeddings.py`
  - `openai_embedding_key(env_file)`를 추가했다.
    - 기본 env 파일과 같은 폴더의 `.env.embedding`을 읽는다.
    - 값은 `OPENAI_EMBEDDING_KEY`에서 가져온다.
    - 플래너가 `OPENAI_API_KEY`를 쓰고 있어서, 섞이지 않게 이름을 따로 정했다.
  - 이 키가 있으면 `text-embedding-3-large` 요청을 `https://api.openai.com/v1/embeddings`로 직접 보낸다.
    - `GMSEmbeddings.direct`가 `True`가 된다.
  - 키가 없거나 모델이 `gemini-embedding-2`이면 예전처럼 GMS를 쓴다.
  - 실패 메시지는 "OpenAI"와 "GMS" 중 실제로 호출한 곳을 밝힌다. 키와 응답 본문은 여전히 출력하지 않는다.
- GMS와 OpenAI 직접 호출은 같은 모델이라 벡터가 호환된다. 기존 `chroma_db` 색인을 그대로 함께 쓸 수 있다.
- 서버가 이 키를 읽으면 질문 검색용 임베딩도 OpenAI로 직접 간다.
  - 사용자가 `X-Solar-LLM-Key` 헤더로 보낸 GMS 키보다 이 키가 먼저 쓰인다(임베딩만 해당).

## 확인

- `api/test_embeddings.py`에 테스트를 더했다.
  - 키가 있으면 OpenAI 주소로, 그 키로 보내는지 확인한다.
  - Gemini 모델은 GMS 키를 쓰는지 확인한다.
  - 기존 테스트에는 GMS 주소로 보내는지 확인하는 단언을 추가했다.
- `manage.py test api`: 126개 통과.
- 키를 비운 상태에서 실제 설정으로 만든 임베딩 객체는 `direct=False`였다(GMS 사용).
