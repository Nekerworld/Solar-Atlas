"""Shared entry point for management commands and the Django chat API."""
from .timing import timed

from .config import IndexConfig


class RAGService:
    @timed('service.initialize')
    def __init__(self, config=None):
        from .store import ChromaStore
        self.config = config or IndexConfig.from_django()
        self.store = ChromaStore(self.config, create=False)

    @timed('item.validate')
    def require_item(self, item_id):
        profile = self.store.profiles.get(ids=[item_id], include=["metadatas"])
        if not profile["ids"]:
            raise ValueError("Selected item has not been indexed.")
        return profile["metadatas"][0]

    @timed('rag.total')
    def answer(self, item_id, question, *, allow_external=True, history=None,
               candidates=12, max_evidence=8, progress=None, answer_language="ko", ui_mode="", skills=()):
        from .skills import Trace, clean_skills
        trace = Trace(progress)
        result = self._answer(item_id, question, allow_external=allow_external, history=history,
                              candidates=candidates, max_evidence=max_evidence, progress=trace,
                              answer_language=answer_language, ui_mode=ui_mode, skills=clean_skills(skills), trace=trace)
        return trace.attach(result)

    def _answer(self, item_id, question, *, allow_external, history, candidates, max_evidence,
                progress, answer_language, ui_mode, skills, trace):
        from .collection import WikipediaCollector
        from .embeddings import GMSEmbeddings
        from .model_routing import RoutedModel
        from .unified_graph import run_unified_graph
        from .scoped_retrieval import catalog_for
        from .agent_policy import plan_request, conversational_result
        from .source_routing import choose_route, archive_evidence
        from .domain_evidence import atlas_evidence, rise_set_evidence

        if not question.strip() or not 1 <= candidates <= 20 or not 1 <= max_evidence <= 12:
            raise ValueError("Invalid question or retrieval limits")
        config = self.config

        class Embeddings:
            client = None

            def __init__(self):
                # Request-local only: no cross-user state or stale document cache.
                self.query_vectors = {}

            def _client(self):
                if self.client is None:
                    self.client = GMSEmbeddings(config)
                return self.client

            @timed('query_embedding.total')
            def embed_query(self, text):
                if text not in self.query_vectors:
                    self.query_vectors[text] = self._client().embed_query(text)
                return list(self.query_vectors[text])

            @timed('document_embedding.total')
            def embed_documents(self, texts):
                return self._client().embed_documents(texts)

        embeddings, model = Embeddings(), RoutedModel(config.env_file)
        model.answer_language = answer_language
        if progress:
            progress("NODE: conversation")
        catalog = catalog_for(self.config, self.store)
        from .app_guide import load_guide, answer_usage
        guide = load_guide()
        plan = plan_request(model, catalog, item_id, question, history, guide=guide, ui_mode=ui_mode, pinned=skills)
        from .answer_depth import answer_depth
        trace.note("conversation", {"retrieve": "자료를 찾아 답하기로 함 · " + ("개요형" if answer_depth(question) == "overview" else "핵심형"),
                                    "discover": "조건에 맞는 천체를 찾기로 함", "app_usage": "사용법 질문으로 판단",
                                    "conversation": "가벼운 대화로 판단", "clarify": "대상을 되묻기로 함"}.get(plan["action"], ""))
        if plan["action"] == "app_usage":
            progress("NODE: app_guide")
            trace.use("app_guide", "pinned" if "app_guide" in skills else "auto")
            trace.note("app_guide", " · ".join(guide[key]["title"] for key in plan.get("guide_sections", []) if key in guide) or "맞는 안내 없음")
            return answer_usage(model, plan, guide, item_id, question, ui_mode)
        if plan["action"] == "discover":
            from .discovery import run_discovery
            return run_discovery(store=self.store, embeddings=embeddings, model=model,
                catalog=catalog, item_id=item_id, question=question, plan=plan,
                history=history, progress=progress)
        if plan["action"] != "retrieve":
            return conversational_result(plan, item_id, question)
        if plan.get("requires_comparison") or plan.get("reasoning_complexity") == "high":
            model.escalate("complex_plan")
        route, names = choose_route(config.env_file, question, plan, item_id, catalog,
                                    allow_external=allow_external)
        if names and progress:
            progress("NODE: retrieve_exoplanet_archive")
        api_chunks = archive_evidence(names)
        atlas_chunks = atlas_evidence(item_id, question, plan)
        if atlas_chunks and progress:
            progress("NODE: retrieve_atlas_content")
        times = rise_set_evidence(question, plan["search_question"], config.env_file) if allow_external else []
        if times and progress:
            progress("NODE: retrieve_kasi_rise_set")
        evidence = [*times, *api_chunks, *atlas_chunks]
        chosen = {*skills, *plan.get("auto_skills", [])}
        how = lambda skill: "pinned" if skill in skills else "auto"
        if "tonight_sky" in chosen:
            from .sky_tonight import tonight
            progress("NODE: tonight_sky")
            sky_chunks, detail = tonight(question)
            trace.use("tonight_sky", how("tonight_sky")); trace.note("tonight_sky", detail)
            evidence = [*sky_chunks, *evidence]
        if allow_external and "space_events" in chosen:
            from datetime import datetime
            from zoneinfo import ZoneInfo
            from .web_search import EVENTS, web_search
            progress("NODE: space_events")
            event_chunks, queries = web_search(question, item_id, instructions=EVENTS.format(
                today=datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()))
            trace.use("space_events", how("space_events"))
            trace.note("space_events", (" · ".join(queries[:3]) or "검색") + f" → 일정 {len(event_chunks)}건")
            evidence = [*event_chunks, *evidence]
        images = []
        if allow_external and "nasa_images" in chosen:
            from .nasa_images import nasa_images
            progress("NODE: nasa_images")
            query = plan.get("image_query") or plan.get("search_question") or question
            images = nasa_images(query)
            plan["attached_images"] = len(images)
            trace.use("nasa_images", how("nasa_images")); trace.note("nasa_images", f"{query} → {len(images)}장")
        # 오늘 밤 하늘·우주 일정이 이미 최신 자료를 가져오면 자동 웹 검색은 겹치므로 건너뛴다(고정했으면 한다).
        auto_web = plan.get("needs_web") and not chosen & {"tonight_sky", "space_events"}
        if allow_external and ("web_search" in skills or auto_web):
            from .web_search import web_search
            progress("NODE: web_search")
            web_chunks, queries = web_search(question, item_id, observed=(catalog.get(item_id) or {}).get("name", ""))
            trace.use("web_search", "pinned" if "web_search" in skills else "auto")
            hosts = list(dict.fromkeys(chunk["metadata"]["document_id"].removeprefix("web:") for chunk in web_chunks))
            trace.note("web_search", (" · ".join(queries[:3]) or "검색") + (f" → {', '.join(hosts[:4])}" if hosts else " → 쓸 만한 결과 없음"))
            evidence = [*web_chunks, *evidence]
        collector = WikipediaCollector(config, self.store, embeddings, model) if allow_external else None
        result = run_unified_graph(self.store, embeddings, model, catalog, item_id, question,
                                candidates=candidates, max_evidence=max_evidence, history=history,
                                progress=progress, collector=collector, plan=plan,
                                api_chunks=evidence, archive_first=bool(times) or route == "archive")
        if images:
            result["images"] = images
            # 근거 없이 답이 나가면 사진을 붙였다는 걸 모른 채 "표시할 수 없다"고 답한다.
            note = f"NASA 이미지 라이브러리에서 찾은 사진 {len(images)}장을 아래에 붙였어요."
            if not result.get("statements"):
                result["answer"] = result["display_answer"] = note
            elif note not in result.get("display_answer", ""):
                result["display_answer"] = f"{result.get('display_answer') or result['answer']}\n\n{note}"
        if result.get("calculations"):
            trace.use("calculator", "auto")
            trace.note("calculate", " · ".join(row["result"] for row in result["calculations"]))
        return result
