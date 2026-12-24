"""근거 검색(답변 없이 문서 조각만). 플래너의 search_knowledge Tool과 /api/knowledge/search/가 함께 쓴다."""


def search(question, item_id="", top_k=5):
    """(응답 본문, HTTP 상태). 실패도 예외 대신 {"ok": False, "error": …}로 돌려준다."""
    from rag.config import IndexConfig
    from rag.knowledge_search import KnowledgeSearchError, LazyQueryEmbeddings, no_index_error, search_knowledge
    from rag.scoped_retrieval import catalog_for
    from rag.store import ChromaStore

    try:
        try:
            config = IndexConfig.from_django()
            store = ChromaStore(config, create=False)
            catalog = catalog_for(config, store)
        except (ValueError, OSError, RuntimeError, ImportError):
            raise no_index_error() from None
        data = search_knowledge(store, LazyQueryEmbeddings(config), catalog, question, item_id or None, top_k)
    except KnowledgeSearchError as error:
        return {"ok": False, "error": {"code": error.code, "message": error.message}}, error.status
    return {"ok": True, "data": data}, 200
