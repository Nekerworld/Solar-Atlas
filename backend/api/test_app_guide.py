from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock

from django.test import SimpleTestCase

from rag.agent_policy import plan_request
from rag.app_guide import GUIDE_DIR, answer_usage, guide_toc, load_guide, parse_guide

SAMPLE = """---
mode: solar
title: 유니버스 모드
---
<!-- 주석은 읽지 않는다 {#hidden.id} -->

## 단축키 모음 {#universe.shortcuts}
키워드: 단축키, 스페이스

| 키 | 동작 |
|---|---|
| Space | 일시정지 |

## 라벨 {#universe.display}
키워드: 라벨
라벨 버튼으로 이름표를 켜고 꺼요.
"""


class AppGuideParseTests(SimpleTestCase):
    def test_sections_keywords_and_comments(self):
        meta, sections = parse_guide(SAMPLE)
        self.assertEqual(meta, {"mode": "solar", "title": "유니버스 모드"})
        self.assertEqual([s["id"] for s in sections], ["universe.shortcuts", "universe.display"])
        self.assertEqual(sections[0]["keywords"], ["단축키", "스페이스"])
        self.assertIn("| Space | 일시정지 |", sections[0]["text"])
        self.assertNotIn("키워드", sections[1]["text"])

    def test_duplicate_ids_are_rejected(self):
        with TemporaryDirectory() as folder:
            Path(folder, "a.md").write_text(SAMPLE, encoding="utf-8")
            Path(folder, "b.md").write_text(SAMPLE.replace("solar", "ground"), encoding="utf-8")
            with self.assertRaises(ValueError):
                load_guide(folder)

    def test_toc_puts_current_mode_first(self):
        guide = {"a": {"id": "a", "mode": "ground", "mode_title": "플라네타리움", "title": "A", "keywords": [], "text": ""},
                 "b": {"id": "b", "mode": "solar", "mode_title": "유니버스", "title": "B", "keywords": [], "text": ""}}
        self.assertEqual([row["id"] for row in guide_toc(guide, "solar")], ["b", "a"])

    def test_repository_guide_is_well_formed(self):
        guide = load_guide(GUIDE_DIR)
        universe = [s for s in guide.values() if s["mode"] == "solar"]
        self.assertGreaterEqual(len(universe), 10)
        for section in universe:
            self.assertTrue(section["id"].startswith("universe."), section["id"])
            self.assertTrue(section["keywords"], section["id"])
            self.assertTrue(section["text"], section["id"])


class AppUsageFlowTests(SimpleTestCase):
    guide = {"universe.display": {"id": "universe.display", "mode": "solar", "mode_title": "유니버스 모드",
                                  "title": "라벨", "keywords": ["라벨"], "text": "라벨 버튼으로 이름표를 켜고 꺼요."}}

    def test_plan_keeps_only_known_sections(self):
        model = Mock()
        model.json.return_value = {"action": "app_usage", "guide_sections": ["universe.display", "made.up", 3]}
        plan = plan_request(model, {}, "", "이름표 숨기려면?", [], guide=self.guide, ui_mode="solar")
        self.assertEqual(plan["action"], "app_usage")
        self.assertEqual(plan["guide_sections"], ["universe.display"])
        sent = model.json.call_args[0][1]
        self.assertEqual(sent["current_screen"], "유니버스 모드")
        self.assertEqual(sent["app_guide"][0]["id"], "universe.display")

    def test_answer_reads_only_chosen_sections_and_cites_them(self):
        model = Mock()
        model.json.return_value = {"answer": "오른쪽 위 \"라벨\" 버튼을 누르세요."}
        result = answer_usage(model, {"guide_sections": ["universe.display"]}, self.guide, "", "이름표 숨기려면?", "solar")
        sent = model.json.call_args[0][1]
        self.assertEqual([s["id"] for s in sent["guide_sections"]], ["universe.display"])
        self.assertEqual(result["response_mode"], "app_guide")
        self.assertTrue(result["display_answer"].endswith("사용법 안내: 유니버스 모드 › 라벨"))
        self.assertEqual(result["guide_sections"][0]["id"], "universe.display")

    def test_no_section_answers_without_model(self):
        model = Mock()
        result = answer_usage(model, {"guide_sections": []}, self.guide, "", "샌드박스에서 행성 만드는 법?", "sandbox")
        model.json.assert_not_called()
        self.assertEqual(result["coverage"], "insufficient")
        self.assertIn("유니버스 모드", result["answer"])

    def test_bad_model_answer_falls_back(self):
        model = Mock()
        model.json.return_value = {"answer": "자세한 건 https://example.com 참고"}
        result = answer_usage(model, {"guide_sections": ["universe.display"]}, self.guide, "", "라벨?", "solar")
        self.assertEqual(result["guide_sections"], [])
        self.assertIn("찾지 못했어요", result["answer"])
