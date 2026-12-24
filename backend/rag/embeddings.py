from .timing import timed
import math
import os
from pathlib import Path
import time

import requests

from .gms import GMS_EMBEDDING_MODEL, GMS_EMBEDDING_URL, gms_api_key

OPENAI_EMBEDDING_URL = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/embeddings"
# 루트 .env에 OPENAI_EMBEDDING_KEY가 있으면 text-embedding-3-large는 GMS 대신 OpenAI API로 직접 보낸다.
# GMS 크레딧을 아끼려고 둔 경로다. 같은 모델이라 GMS로 만든 기존 색인과 벡터가 호환된다.
OPENAI_DIRECT_EMBEDDING_URL = "https://api.openai.com/v1/embeddings"


def openai_embedding_key(env_file):
    """임베딩 전용 OpenAI 키. 플래너가 쓰는 OPENAI_API_KEY와 섞이지 않게 이름을 따로 둔다.

    예전에는 .env.embedding에 따로 두었지만 지금은 루트 .env 하나로 통합했다(env_file은 호출 전에 이미 읽힌다).
    """
    return os.getenv("OPENAI_EMBEDDING_KEY", "").strip()

class GMSEmbeddings:
    """LangChain 임베딩 인터페이스(embed_documents/embed_query). 색인과 질문 검색이 함께 쓴다.

    GMS의 Gemini 경로(`gemini-embedding-2`)를 `batchEmbedContents`로 호출한다. 색인 문서는
    RETRIEVAL_DOCUMENT, 질문은 RETRIEVAL_QUERY로 보낸다. 키는 헤더(`x-goog-api-key`)로만 보낸다.
    """

    @timed('embedding.initialize')
    def __init__(self, config, *, timeout=90, max_retries=3):
        from dotenv import load_dotenv

        load_dotenv(config.env_file, override=False)
        self.model = config.model
        direct = openai_embedding_key(config.env_file) if self.model == "text-embedding-3-large" else ""
        self.direct = bool(direct)
        key = direct or gms_api_key()
        if not key:
            raise ValueError(f"GMS_KEY is missing. Check {config.env_file.name}.")
        self.key = key
        self.dimensions = config.dimensions
        self.batch_size = config.batch_size
        self.timeout = timeout
        self.max_retries = max(0, max_retries)

    def _post(self, texts, task_type):
        body = {"requests": [{
            "model": f"models/{GMS_EMBEDDING_MODEL}",
            "content": {"parts": [{"text": text}]},
            "taskType": task_type,
            "outputDimensionality": self.dimensions,
        } for text in texts]}
        headers = {"Content-Type": "application/json", "x-goog-api-key": self.key}
        url = f"{GMS_EMBEDDING_URL}:batchEmbedContents"
        if self.model == "text-embedding-3-large":
            url = OPENAI_DIRECT_EMBEDDING_URL if self.direct else OPENAI_EMBEDDING_URL
            headers = {"Content-Type": "application/json", "Authorization": f"Bearer {self.key}"}
            body = {"model": self.model, "input": texts, "dimensions": self.dimensions}
        label = "unknown"
        for attempt in range(self.max_retries + 1):
            try:
                response = requests.post(url, headers=headers, json=body, timeout=self.timeout)
            except requests.RequestException as error:
                label = type(error).__name__
            else:
                if response.status_code == 200:
                    try:
                        return response.json()
                    except ValueError:
                        label = "unreadable response"
                        break
                label = f"HTTP {response.status_code}"
                # 전송 오류·5xx·일시적 429만 다시 시도한다. 그 밖의 4xx(인증·요청 오류)는 바로 멈춘다.
                if response.status_code < 500 and response.status_code != 429:
                    break
            if attempt < self.max_retries:
                time.sleep(min(2 ** (attempt + 1), 8))
        # 응답 본문, 요청 헤더, API 키는 출력하지 않는다.
        source = "OpenAI" if self.direct else "GMS"
        raise RuntimeError(f"{source} embedding request failed ({label}). Re-run to resume.") from None

    def _embed(self, texts, task_type):
        if not texts or any(not text.strip() for text in texts):
            raise ValueError("Embedding input must contain nonempty strings.")
        # One token cannot consume less than one UTF-8 byte. This conservative
        # upper bound avoids a tokenizer download and oversized GMS requests.
        if any(len(text.encode("utf-8")) > 8191 for text in texts):
            raise ValueError(
                "Embedding text exceeds the conservative 8191-byte limit. "
                "Reduce --chunk-size or shorten the item's search_text."
            )
        vectors = []
        for start in range(0, len(texts), self.batch_size):
            batch = texts[start:start + self.batch_size]
            payload = self._post(batch, task_type)
            if self.model == "text-embedding-3-large":
                rows = payload.get("data") if isinstance(payload, dict) else None
                if (not isinstance(rows, list) or len(rows) != len(batch) or payload.get("model") != self.model
                        or any(not isinstance(row, dict) or type(row.get("index")) is not int for row in rows)
                        or sorted(row["index"] for row in rows) != list(range(len(batch)))):
                    raise ValueError("GMS returned an unexpected model or embedding indices.")
                vectors.extend(row.get("embedding") for row in sorted(rows, key=lambda row: row["index"]))
                continue
            embeddings = payload.get("embeddings") if isinstance(payload, dict) else None
            if not isinstance(embeddings, list) or len(embeddings) != len(batch):
                raise ValueError("GMS returned an unexpected number of vectors.")
            vectors.extend(item.get("values") if isinstance(item, dict) else None for item in embeddings)
        for vector in vectors:
            if not isinstance(vector, list) or len(vector) != self.dimensions or not all(
                isinstance(value, (int, float)) and math.isfinite(value) for value in vector
            ) or not any(vector):
                raise ValueError("GMS returned an invalid embedding vector/dimension.")
        return vectors

    @timed('embedding.request_and_validate')
    def embed_documents(self, texts):
        return self._embed(texts, "RETRIEVAL_DOCUMENT")

    def embed_query(self, text):
        return self._embed([text], "RETRIEVAL_QUERY")[0]
