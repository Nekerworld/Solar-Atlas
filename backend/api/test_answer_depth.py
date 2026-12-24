import unittest
from unittest.mock import Mock

from rag.answer_depth import answer_depth
from rag.answering import generate_answer, select_evidence
from api.test_answering import retrieval, selected


class AnswerDepthTests(unittest.TestCase):
    def test_overview_and_focused_questions(self):
        for question in ["화성의 위성 포보스는 어떤 천체야?", "목성 소개해 줘", "타이탄에 대해 알려줘"]:
            self.assertEqual(answer_depth(question), "overview", question)
        for question in ["화성의 하늘은 왜 붉게 보여?", "목성과 토성의 차이", "가장 큰 행성은?"]:
            self.assertEqual(answer_depth(question), "focused", question)
        self.assertEqual(answer_depth("〔유니버스 · 화성〕 지금 화성을 보고 있습니다.\n\n화성은 왜 붉어?"), "focused")

    def test_overview_keeps_sections_and_validated_facts(self):
        data = {**retrieval(), "answer_depth": "overview"}
        selection = select_evidence(data, Mock(json=Mock(return_value=selected())), 8)
        model = Mock(json=Mock(return_value={"coverage": "sufficient", "missing_information": [],
            "statements": [{"text": "달의 크레이터는 충돌로 생겼어요.", "evidence_ids": ["C1"], "section": "표면과 구조"}],
            "facts": [{"label": "형성", "value": "충돌", "evidence_ids": ["C1"]},
                      {"label": "지어낸 값", "value": "42", "evidence_ids": ["C9"]}]}))
        result = generate_answer(data, selection, model)
        self.assertEqual(result["statements"][0]["section"], "표면과 구조")
        self.assertEqual(result["facts"], [{"label": "형성", "value": "충돌", "evidence_ids": ["C1"]}])
        self.assertEqual(model.json.call_args.args[1]["answer_depth"], "overview")

    def test_focused_answers_drop_sections_and_facts(self):
        selection = select_evidence(retrieval(), Mock(json=Mock(return_value=selected())), 8)
        model = Mock(json=Mock(return_value={"coverage": "sufficient", "missing_information": [],
            "statements": [{"text": "달의 크레이터는 충돌로 생겼어요.", "evidence_ids": ["C1"], "section": "표면"}],
            "facts": [{"label": "형성", "value": "충돌", "evidence_ids": ["C1"]}]}))
        result = generate_answer(retrieval(), selection, model)
        self.assertNotIn("section", result["statements"][0])
        self.assertEqual(result["facts"], [])
