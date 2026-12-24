"""GMS 접속 상수. 엔드포인트와 모델은 코드에 고정하고, 키만 환경변수(GMS_KEY, 없으면 GMS_API_KEY)로 받는다.

- 답변 생성(LLM): OpenAI 경로의 Responses API(`/v1/responses`), 모델 gpt-6-luna
  (`Authorization: Bearer` 헤더)
- 임베딩(색인·질문): Gemini 경로의 `gemini-embedding-2`(`batchEmbedContents`, 헤더 `x-goog-api-key`), 기본 3072차원.
  임베딩 모델을 바꾸면 기존 Chroma 색인과 섞을 수 없어 새로 색인해야 한다(`rag/store.py`가 서명을 비교해 거부한다).
"""
from contextlib import contextmanager
from contextvars import ContextVar
import os

GMS_LLM_BASE_URL = "https://gms.ssafy.io/gmsapi/api.openai.com/v1"
GMS_CHAT_URL = f"{GMS_LLM_BASE_URL}/responses"
GMS_MODEL = "gpt-6-luna"
GMS_MAX_TOKENS = 4096

GMS_EMBEDDING_MODEL = "gemini-embedding-2"
GMS_EMBEDDING_URL = f"https://gms.ssafy.io/gmsapi/generativelanguage.googleapis.com/v1beta/models/{GMS_EMBEDDING_MODEL}"


_request_key = ContextVar("atlas_gms_request_key", default=None)


@contextmanager
def use_gms_key(key):
    token = _request_key.set(key)
    try:
        yield
    finally:
        _request_key.reset(token)


def gms_api_key():
    """GMS 키. GMS_KEY를 먼저 보고, 없으면 GMS 안내의 GMS_API_KEY를 쓴다."""
    from config.request_keys import key
    return (_request_key.get() or key("gms")).strip()
