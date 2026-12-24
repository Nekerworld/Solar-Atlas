import os
from unittest import mock

from django.test import SimpleTestCase, override_settings
from django.test.client import RequestFactory

from config.request_keys import RequestKeysMiddleware, key, status
from planner import asteria_batch
from planner.asteria_turn import choose_question, clean_summary


class RequestKeyTests(SimpleTestCase):
    def run_with(self, headers, read):
        seen = {}
        request = RequestFactory().get("/", **headers)
        RequestKeysMiddleware(lambda req: seen.setdefault("value", read()))(request)
        return seen["value"]

    @mock.patch.dict(os.environ, {"GMS_KEY": "server-gms"}, clear=False)
    def test_header_key_wins_only_during_request(self):
        self.assertEqual(self.run_with({"HTTP_X_SOLAR_LLM_KEY": "browser-gms"}, lambda: key("gms")), "browser-gms")
        self.assertEqual(key("gms"), "server-gms")

    @mock.patch.dict(os.environ, {"GMS_KEY": "server-gms"}, clear=False)
    def test_invalid_header_is_ignored(self):
        self.assertEqual(self.run_with({"HTTP_X_SOLAR_LLM_KEY": "bad key\n"}, lambda: key("gms")), "server-gms")

    @mock.patch.dict(os.environ, {"GMS_KEY": "", "GMS_API_KEY": "", "GOOGLE_MAPS_API_KEY": "m", "JEV_KEY": ""}, clear=False)
    def test_status_reports_presence_without_values(self):
        self.assertEqual(status(), {"gms": {"server": False}, "maps": {"server": True}, "jev": {"server": False}})

    @mock.patch.dict(os.environ, {"GMS_KEY": "server-gms"}, clear=False)
    def test_asteria_uses_gms_endpoint(self):
        self.assertEqual(asteria_batch.configured_key(), "server-gms")
        self.assertIn("gms.ssafy.io", asteria_batch.base_url())


class AsteriaReplyTests(SimpleTestCase):
    def test_summary_drops_trailing_garbage_and_semicolons(self):
        self.assertEqual(clean_summary("확인했어요.}"), "확인했어요.")
        self.assertEqual(clean_summary("천체 하나를 정했어요.}ETwitter"), "천체 하나를 정했어요.")
        self.assertEqual(clean_summary("오늘이군요; 반영했어요."), "오늘이군요. 반영했어요.")

    def test_missing_target_is_asked_first(self):
        self.assertEqual(choose_question(["target", "site", "date"], "안드로메다 보고 싶어", "site"), "target")


class QualityGuardTests(SimpleTestCase):
    def test_english_big_units_become_korean(self):
        from rag.presentation import korean_units
        self.assertEqual(korean_units("약 25.9 billion kilometers"), "약 259억 km")
        self.assertEqual(korean_units("225 million km"), "2억 2500만 km")

    def test_vague_home_place_is_not_a_place(self):
        from planner.asteria_turn import VAGUE_PLACE
        for text in ("우리집", "집 근처", "우리 집 앞", "근처"):
            self.assertTrue(VAGUE_PLACE.fullmatch(text), text)
        self.assertFalse(VAGUE_PLACE.fullmatch("천문대"))


class DiscoveryScopeTests(SimpleTestCase):
    def test_star_search_explains_catalog_has_no_stars(self):
        from unittest import mock
        from rag import discovery
        catalog = {"Q525": {"name": "태양", "type": "star"}, "Q2": {"name": "지구", "type": "planet"}}
        plan = {"search_question": "무거운 별", "target_ids": [], "discovery": {
            "conditions": ["질량이 태양의 10배 이상"], "scope_types": ["star"], "narrow_previous": False}}
        with mock.patch.object(discovery, "metadata_candidates", return_value=([], False, False)):
            result = discovery.run_discovery(store=None, embeddings=None, model=mock.Mock(answer_language="ko"),
                catalog=catalog, item_id="Q2", question="무거운 별 찾아줘", plan=plan)
        self.assertIn("별이 거의 없어서", result["display_answer"])
