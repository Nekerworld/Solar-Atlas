import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock

from django.test import SimpleTestCase

from rag.config import IndexConfig
from rag.namu_clean import clean_markdown
from rag.namu_index import build_records, deduplicate, redact
from rag.scoped_retrieval import _load_catalog

SAMPLE = """---
title: "남중 고도"
source: "https://namu.wiki/w/x"
---

# 남중 고도

편집 권한이 부족합니다. 가입한지 15일 지난 사용자(이)여야 합니다.

분류

-   [천문학](%EB%B6%84%EB%A5%98_%EC%B2%9C%EB%AC%B8%ED%95%99.md)

<table><tbody><tr><td>천문학 [ 펼치기 · 접기 ] 천체 · 별자리</td></tr></tbody></table>

<details open=""><summary></summary><div>1. 개요</div></details>

## 1\\. 개요

**남중 고도**는 [천구](%EC%B2%9C%EA%B5%AC.md "천구")상에서 천체가 [자오선](x.md "자오선")을 지날 때의 고도다.[^1]

![그림](//i.namu.wiki/i/a.svg)

S8ED++hT

[라식라섹 최저가는 모두닥!](#s-38)

[가입이벤트](#s-38)[치아보험](#s-38)

S8ED++hT

## 2\\. 각주

각주 본문은 빠져야 한다.

---

[^1]: 각주 정의
"""


class NamuCleanTests(SimpleTestCase):
    def test_keeps_body_and_drops_notices_navigation_ads_and_footnotes(self):
        paragraphs = clean_markdown(SAMPLE)
        self.assertEqual([p["section"] for p in paragraphs], ["개요"])
        text = paragraphs[0]["text"]
        self.assertEqual(text, "남중 고도는 천구상에서 천체가 자오선을 지날 때의 고도다.")
        joined = " ".join(p["text"] for p in paragraphs)
        for noise in ("편집 권한", "펼치기", "모두닥", "치아보험", "각주", "i.namu.wiki", "[^1]"):
            self.assertNotIn(noise, joined)


def document(title, texts, qid=None, doc_id=1):
    paragraphs = [{"section": "개요", "text": text, "kind": "text"} for text in texts]
    return {"doc_id": doc_id, "title": title, "paragraphs": paragraphs, "chars": sum(map(len, texts)),
            "source_url": f"https://namu.wiki/w/{title}", "modified": "2026-07-01", "qid": qid, "aliases": []}


class NamuIndexTests(SimpleTestCase):
    def test_near_duplicate_documents_become_aliases(self):
        body = ["우주배경복사는 빅뱅 이후 남은 마이크로파 복사이며 하늘 전체에서 거의 고르게 관측된다. " * 2,
                "1965년 펜지어스와 윌슨이 처음 발견했고 이 공로로 노벨 물리학상을 받았다. " * 2]
        kept = deduplicate([document("우주배경복사", body, doc_id=1),
                            document("우주 마이크로파 배경", body[:1], doc_id=2),
                            document("국부 은하군", ["국부 은하군은 우리은하와 안드로메다를 포함하는 은하군이다. " * 3], doc_id=3)])
        self.assertEqual([d["title"] for d in kept], ["우주배경복사", "국부 은하군"])
        self.assertIn("우주 마이크로파 배경", kept[0]["aliases"])

    def test_app_body_documents_use_their_item_id_and_others_get_catalog_entries(self):
        config = IndexConfig(Path("."), Path("."), Path("no.env"), model="text-embedding-3-large")
        records, catalog = build_records([
            document("토성", ["토성은 태양계의 여섯 번째 행성이다."], qid="Q193", doc_id=10),
            document("포보스(위성)", ["포보스는 화성의 위성이다."], doc_id=11),
        ], config)
        self.assertEqual({r.metadata["item_id"] for r in records}, {"Q193", "namu:11"})
        self.assertEqual(catalog, [{"id": "namu:11", "name": "포보스(위성)", "type": "namu_document",
                                    "aliases": ["포보스"]}])
        meta = records[0].metadata
        self.assertEqual(meta["title"], "토성 (나무위키)")
        self.assertIn("by-nc-sa/2.0/kr", meta["license_url"])
        self.assertEqual(meta["origin"], "namuwiki")

    def test_catalog_includes_namu_entries_from_index_folder(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "celestial_objects.json").write_text(json.dumps(
                [{"id": "Q193", "name_ko": "토성", "type": "planet"}]), encoding="utf-8")
            (root / "namu_catalog.json").write_text(json.dumps(
                [{"id": "namu:11", "name": "포보스(위성)", "type": "namu_document", "aliases": ["포보스"]}]),
                encoding="utf-8")
            store = Mock()
            store.profiles.get.return_value = {"ids": [], "metadatas": []}
            catalog = _load_catalog(IndexConfig(root, root, root / "no.env"), store)
        self.assertEqual(catalog["namu:11"]["aliases"], ["포보스"])
        self.assertTrue(catalog["namu:11"]["indexed"])
        self.assertIn("Q193", catalog)
        self.assertIn("topic:general", catalog)

    def test_redact_drops_marked_sentences_only(self):
        paragraphs = [{"section": "개요", "kind": "text",
                       "text": "아마추어 로켓 연료다. 두 재료를 섞어 채우는 방법으로 제조한다. 이름은 설탕에서 왔다."},
                      {"section": "용도", "kind": "text", "text": "제조도중에 틀을 만들어 굳힌다."}]
        kept = redact(paragraphs, ["제조한다", "제조도중"])
        self.assertEqual([row["text"] for row in kept], ["아마추어 로켓 연료다. 이름은 설탕에서 왔다."])


class NamuSeedReindexTests(SimpleTestCase):
    def test_seed_reindex_keeps_question_and_namuwiki_chunks(self):
        from rag.dataset import Record
        from rag.store import ChromaStore

        collection = Mock()
        existing = {"Q193:seed:0001": {"origin": None}, "Q193:live:0001": {"origin": "question"},
                    "Q193:namuwiki:5:0000": {"origin": "namuwiki"}, "Q193:seed:0000": {}}
        deleted = ChromaStore.delete_obsolete(collection, existing, [Record("Q193:seed:0000", "t", {})], 10)
        self.assertEqual(deleted, 1)
        collection.delete.assert_called_once_with(ids=["Q193:seed:0001"])


class ExoplanetRouteTests(SimpleTestCase):
    def route(self, targets, question="TRAPPIST-1 e의 공전 주기는?"):
        from unittest.mock import patch
        from rag import source_routing
        plan = {"target_ids": targets, "search_question": question, "requires_comparison": False}
        with patch.object(source_routing, "planet_catalog", return_value={"TRAPPIST-1 e"}), \
                patch.dict("os.environ", {"JEV_KEY": ""}):
            return source_routing.choose_route("no.env", question, plan, "", {}, allow_external=True)

    def test_general_and_namu_targets_do_not_make_the_question_mixed(self):
        self.assertEqual(self.route(["topic:general", "namu:1"]), ("archive", ["TRAPPIST-1 e"]))

    def test_another_body_makes_the_question_hybrid(self):
        self.assertEqual(self.route(["Q2"]), ("hybrid", ["TRAPPIST-1 e"]))


class NamuQualityTests(SimpleTestCase):
    @staticmethod
    def document(title, sections):
        return {"title": title, "paragraphs": [{"section": name, "kind": "text", "text": text}
                                               for name, text in sections]}

    @staticmethod
    def cache_for(document, labels):
        from rag import namu_quality
        cache = {}
        for section, texts in namu_quality.sections_of(document).items():
            cache[namu_quality.section_key(document["title"], section, texts)] = labels[section]
        return cache

    def test_drops_confident_pop_culture_but_keeps_short_astronomy_section(self):
        from rag import namu_quality
        document = self.document("테베", [("그리스의 도시", "보이오티아의 도시."), ("목성의 위성", "목성의 위성이다.")])
        cache = self.cache_for(document, {"그리스의 도시": {"choice": "unrelated", "probability": 0.94},
                                          "목성의 위성": {"choice": "fact", "probability": 1.0}})
        kept, removed_sections, removed_documents = namu_quality.apply([document], cache)
        self.assertEqual([p["section"] for p in kept[0]["paragraphs"]], ["목성의 위성"])
        self.assertEqual(removed_sections, [("테베", "그리스의 도시")])
        self.assertEqual(removed_documents, [])

    def test_low_confidence_leftovers_do_not_keep_a_document(self):
        from rag import namu_quality
        document = self.document("럭키데이", [("개요", "운세 서비스다."), ("웹사이트", "공식 사이트")])
        cache = self.cache_for(document, {
            "개요": {"choice": "pseudoscience", "probability": 0.95, "stance": "promotes", "stance_probability": 0.9},
            "웹사이트": {"choice": "unrelated", "probability": 0.52}})
        kept, _, removed_documents = namu_quality.apply([document], cache)
        self.assertEqual(kept, [])
        self.assertEqual(removed_documents, ["럭키데이"])

    def test_debunking_pseudoscience_is_kept(self):
        from rag import namu_quality
        document = self.document("달 공동설", [("개요", "달 내부가 비어 있다는 유사과학적 주장이다.")])
        cache = self.cache_for(document, {"개요": {"choice": "pseudoscience", "probability": 0.92,
                                                  "stance": "critical", "stance_probability": 0.9}})
        kept, _, _ = namu_quality.apply([document], cache)
        self.assertEqual(len(kept), 1)

    def test_unclassified_sections_are_kept(self):
        from rag import namu_quality
        document = self.document("성운", [("개요", "가스 구름이다.")])
        kept, _, _ = namu_quality.apply([document], {})
        self.assertEqual(len(kept), 1)
