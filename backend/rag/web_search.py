"""웹 검색 스킬: GMS Responses API의 web_search 도구로 찾고, 인용 URL이 붙은 문단만 근거로 쓴다.

검색 결과 문장은 위키·색인 자료와 똑같이 근거(evidence)로 들어가 답변 검증을 거친다.
URL 인용이 없는 문단은 버린다(출처 없는 웹 문장은 근거가 될 수 없다).
"""
import hashlib
import logging
import re
from urllib.parse import urlparse

import requests

from .gms import GMS_CHAT_URL, GMS_MODEL, gms_api_key

INSTRUCTIONS = """Search the web for the user's astronomy question and report what reliable
sources say. Prefer official/scientific sources (NASA, ESA, JPL, KASI, observatories,
peer-reviewed or encyclopedic pages). Write 3-8 short factual paragraphs in Korean, each
with an inline citation to the page it came from. Include dates for time-sensitive values.
Always include the concrete numbers the question asks for (distance, speed,
date, count) with units and the date the value refers to.
Copy numbers exactly as the sources state them; never convert units, round to a
new unit or compute anything yourself.
Do not answer beyond what the sources say. No advice, no follow-up questions."""


def _clean(text):
    text = re.sub(r"\(\[[^\]]*\]\([^)]*\)\)", "", text)          # ([site](url)) 인용 표기
    text = re.sub(r"\[([^\]]*)\]\(https?://[^)]*\)", r"\1", text)  # [글자](url) → 글자
    text = re.sub(r"https?://\S+", "", text)
    return re.sub(r"[*_#`]+", "", re.sub(r"\s+", " ", text)).strip(" -·")


def parse_web_response(data, item_id=""):
    """Responses API 출력 → (근거 조각 목록, 검색어 목록)."""
    queries, chunks = [], []
    for output in data.get("output", []) if isinstance(data, dict) else []:
        if output.get("type") == "web_search_call":
            action = output.get("action") or {}
            for query in action.get("queries") or ([action["query"]] if action.get("query") else []):
                if isinstance(query, str) and query not in queries:
                    queries.append(query)
        if output.get("type") != "message":
            continue
        for content in output.get("content", []):
            text = content.get("text") or ""
            notes = [note for note in content.get("annotations", []) if note.get("type") == "url_citation" and note.get("url")]
            offset = 0
            for paragraph in re.split(r"\n\s*\n", text):
                start = text.find(paragraph, offset)
                end = start + len(paragraph)
                offset = end
                cited = [note for note in notes if start <= note.get("start_index", -1) < end]
                body = _clean(paragraph)
                if not cited or len(body) < 12:
                    continue
                url = cited[0]["url"].replace("?utm_source=openai", "").replace("&utm_source=openai", "")
                host = urlparse(url).netloc.removeprefix("www.")
                key = hashlib.sha1((url + body).encode()).hexdigest()[:12]
                chunks.append({"id": f"web:{key}", "text": body, "distance": 0.0,
                               "metadata": {"item_id": item_id or "", "document_id": f"web:{host}",
                                            "title": cited[0].get("title") or host, "source_url": url,
                                            "section": "웹 검색", "role": "own",
                                            "source_language": "ko", "index_language": "ko"}})
    return chunks[:8], queries[:6]


EVENTS = """Today is {today} (Korea Standard Time). Search the web for UPCOMING space and sky
events relevant to the user's question: rocket launches and missions, meteor showers, eclipses,
planetary conjunctions/oppositions, comet appearances. Cover roughly the next three months
unless the question names another period. Prefer official sources (NASA, ESA, KASI 한국천문연구원,
space agencies, launch providers, observatories). Write 3-8 short Korean paragraphs, one event each,
with the exact date (and KST time when known) and an inline citation. Copy numbers and dates
exactly as the sources state them; never compute anything yourself. Skip past events."""


def web_search(question, item_id="", *, observed="", timeout=90, instructions=INSTRUCTIONS):
    """실패해도 답변 전체를 막지 않는다: 빈 목록을 돌려준다."""
    # 보고 있는 천체는 질문이 그것을 가리킬 때("이 행성", "여기")만 붙인다. 아니면 검색이 엉뚱한 대상과 섞인다.
    refers = re.search(r"(이|그|저)\s?(천체|행성|위성|별|곳)|여기|이거|얘", question)
    prompt = f"{question}\n(지금 보고 있는 천체: {observed})" if observed and refers else question
    try:
        response = requests.post(GMS_CHAT_URL, timeout=timeout, json={
            "model": GMS_MODEL, "tools": [{"type": "web_search"}], "instructions": instructions,
            "input": prompt, "max_output_tokens": 2500},
            headers={"Authorization": f"Bearer {gms_api_key()}", "Content-Type": "application/json"})
        response.raise_for_status()
        return parse_web_response(response.json(), item_id)
    except (requests.RequestException, ValueError, KeyError, TypeError):
        logging.getLogger(__name__).info("Web search unavailable")
        return [], []
