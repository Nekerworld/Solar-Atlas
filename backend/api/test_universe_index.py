from unittest.mock import patch

from django.test import SimpleTestCase

from rag.universe_index import find_article, surface_article_matches


class UniverseArticleTests(SimpleTestCase):
    @patch("rag.universe_index.wikipedia")
    def test_linked_korean_article_precedes_english(self, fetch):
        article = {"extract": "천문학 " * 30}
        fetch.side_effect = [None, {"extract": "Astronomy " * 30,
                                  "langlinks": [{"lang": "ko", "title": "다른 표제어"}]}, article]
        self.assertEqual(find_article({"id": "concept:test", "kind": "concept", "name": "Astronomy",
                                       "displayName": "천문학"}), ("ko", article))

    @patch("rag.universe_index.wikidata_links", return_value={"fr": "Astronomie"})
    @patch("rag.universe_index.wikipedia")
    def test_third_language_after_missing_korean_and_english(self, fetch, _):
        article = {"extract": "Astronomie " * 30}
        fetch.side_effect = [None, None, article]
        self.assertEqual(find_article({"id": "concept:test", "kind": "concept", "name": "Astronomy",
                                       "displayName": "천문학"}), ("fr", article))

    def test_crater_does_not_match_its_namesake(self):
        item = {"body": "Moon", "featureType": "crater"}
        self.assertFalse(surface_article_matches(item, ("ko", {"extract": "코페르니쿠스는 폴란드의 천문학자이다."})))
        self.assertTrue(surface_article_matches(item, ("ko", {"extract": "코페르니쿠스는 달의 충돌구이다."})))
