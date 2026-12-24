"""F3022 지식 검색 Tool. 같은 Django 서버의 근거 검색(api.knowledge.search)을 직접 부른다.

색인이 없거나 검색이 실패해도 예외 대신 실패 응답을 돌려준다.
"""
from __future__ import annotations

from planner.targets import resolve_target
from planner.tools.responses import fail, ok

TOOL = "search_knowledge"
PROVIDER = "solar_atlas_rag"
PATH = "/api/knowledge/search/"
KNOWN_CODES = {"NO_INDEX", "NO_RESULT", "EXTERNAL_API_ERROR", "INVALID_INPUT"}


def search_knowledge(question: str, target_id: str | None = None, top_k: int = 5) -> dict:
    question = (question or "").strip()
    if not question:
        return fail(TOOL, "INVALID_INPUT", "검색할 질문이 없습니다.")
    body: dict = {"question": question[:500], "top_k": max(1, min(int(top_k or 5), 10))}
    target = resolve_target(target_id) if target_id else None
    if target is not None and target.wikidata_id:
        body["item_id"] = target.wikidata_id
    # 관측 대상 목록에 없는 천체(예: 명왕성)도 색인에는 있을 수 있으므로, 범위를 못 정하면 전체 색인에서 찾는다.
    try:
        payload, status = _search(body)
    except Exception:
        return fail(TOOL, "KNOWLEDGE_UNAVAILABLE", "지식 검색을 하지 못했습니다.")
    if status == 200 and isinstance(payload, dict) and payload.get("ok"):
        data = payload.get("data") or {}
        if not data.get("sources"):
            return fail(TOOL, "NO_RESULT", "질문과 관련된 근거 문서를 찾지 못했습니다.")
        return ok(TOOL, data, PROVIDER, PATH)
    error = payload.get("error") if isinstance(payload, dict) else None
    code = (error or {}).get("code")
    if code in KNOWN_CODES:
        return fail(TOOL, code, str((error or {}).get("message") or "지식 검색에 실패했습니다."))
    return fail(TOOL, "EXTERNAL_API_ERROR", "지식 검색에 실패했습니다.")


def _search(body: dict):
    from api.knowledge import search
    return search(body["question"], body.get("item_id", ""), body["top_k"])
