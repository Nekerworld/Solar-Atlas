from django.test import SimpleTestCase

from api.serializers import ChatRequestSerializer
from rag.skills import Trace, clean_skills
from rag.web_search import parse_web_response


class SkillTests(SimpleTestCase):
    def test_web_response_keeps_only_cited_paragraphs(self):
        text = "보이저 1호는 태양에서 약 172 AU 떨어져 있어요. ([science.nasa.gov](https://science.nasa.gov/x?utm_source=openai))\n\n출처 없는 문단은 버려요."
        data = {"output": [
            {"type": "web_search_call", "action": {"type": "search", "queries": ["Voyager 1 distance"]}},
            {"type": "message", "content": [{"type": "output_text", "text": text, "annotations": [
                {"type": "url_citation", "start_index": 30, "end_index": 60, "url": "https://science.nasa.gov/x?utm_source=openai", "title": "Voyager"}]}]}]}
        chunks, queries = parse_web_response(data, "Voyager1")
        self.assertEqual(queries, ["Voyager 1 distance"])
        self.assertEqual(len(chunks), 1)
        self.assertEqual(chunks[0]["text"], "보이저 1호는 태양에서 약 172 AU 떨어져 있어요.")
        self.assertEqual(chunks[0]["metadata"]["source_url"], "https://science.nasa.gov/x")
        self.assertEqual(chunks[0]["metadata"]["document_id"], "web:science.nasa.gov")

    def test_trace_records_steps_once_and_skills(self):
        seen, ticks = [], iter([0, 1.0, 1.5, 4.2])
        trace = Trace(seen.append, clock=lambda: next(ticks))
        trace("NODE: conversation"); trace("NODE: retrieve_global"); trace("NODE: retrieve_global")
        trace.note("web_search", "Voyager → nasa.gov")
        trace.use("web_search", "auto"); trace.use("web_search", "auto")
        result = trace.attach({})
        self.assertEqual([step["stage"] for step in result["steps"]], ["conversation", "retrieve_global", "web_search"])
        self.assertEqual(result["skills_used"], [{"id": "web_search", "label": "웹 검색", "how": "auto"}])
        self.assertEqual(len(seen), 3)

    def test_skills_are_validated(self):
        self.assertEqual(clean_skills(["web_search", "x", "web_search"]), ["web_search"])
        ok = ChatRequestSerializer(data={"question": "q", "skills": ["web_search", "app_guide"]})
        self.assertTrue(ok.is_valid(), ok.errors)
        self.assertFalse(ChatRequestSerializer(data={"question": "q", "skills": ["shell"]}).is_valid())


class WebPromptTests(SimpleTestCase):
    def _prompt(self, question):
        from unittest.mock import patch
        with patch("rag.web_search.requests.post") as post:
            post.return_value.json.return_value = {"output": []}
            from rag.web_search import web_search
            web_search(question, "Mars", observed="화성")
            return post.call_args.kwargs["json"]["input"]

    def test_observed_body_only_when_question_points_at_it(self):
        self.assertNotIn("화성", self._prompt("보이저 1호는 지금 어디쯤 있어?"))
        self.assertIn("화성", self._prompt("이 행성에 지금 탐사선이 있어?"))


class CalculatorTests(SimpleTestCase):
    def test_evaluates_with_constants_and_rejects_code(self):
        from rag.calculator import CalcError, evaluate, fmt
        self.assertAlmostEqual(evaluate("60 * mars_g / earth_g"), 22.698, places=2)
        self.assertAlmostEqual(evaluate("172.66 * au_km / c_km_s / 3600"), 23.93, places=1)
        for bad in ["__import__('os')", "open('x')", "(1).real", "2 ** 1000", "lambda: 1", "x"]:
            with self.assertRaises((CalcError, SyntaxError)):
                evaluate(bad)
        self.assertEqual(fmt(25829000000), "258.3억")
        self.assertEqual(fmt(22.698), "22.7")

    def test_plan_and_run_keeps_only_valid_expressions(self):
        from rag.calculator import plan_and_run

        class Model:
            def json(self, prompt, payload):
                return {"calculations": [{"label": "화성 몸무게", "expression": "60*mars_g/earth_g", "unit": "kg", "inputs": []},
                                         {"label": "나쁜 식", "expression": "os.system('x')", "unit": ""}]}
        rows = plan_and_run(Model(), "60kg이면 화성에서?", [])
        self.assertEqual([row["text"] for row in rows], ["화성 몸무게 = 22.7 kg"])

    def test_uncomputed_numbers_are_detected(self):
        from rag.answering import unverified_numbers
        quotes = ["태양에서 172.66 AU, 약 258억 2,900만 km 떨어져 있다", "2026년 기준"]
        self.assertEqual(unverified_numbers("2026년 기준 약 258억 2,900만 km예요", quotes), [])
        self.assertEqual(unverified_numbers("빛으로 약 24시간 걸려요", quotes), [24.0])
        self.assertEqual(unverified_numbers("보이저 1호와 2호", quotes), [])


class SkyAndImageTests(SimpleTestCase):
    def test_tonight_sky_is_computed(self):
        from datetime import date
        from rag.sky_tonight import tonight
        chunks, detail = tonight("오늘 밤 행성", today=date(2026, 12, 16))
        self.assertIn("2026-12-16 밤 9시", chunks[0]["text"])
        self.assertIn("토성: 고도", chunks[0]["text"])
        self.assertIn("2026-12-17", tonight("내일 밤", today=date(2026, 12, 16))[1])

    def test_nasa_images_parse(self):
        from unittest.mock import patch
        from rag.nasa_images import nasa_images
        payload = {"collection": {"items": [
            {"data": [{"nasa_id": "PIA1", "title": "Rings", "date_created": "2018-03-19T00:00:00Z", "center": "JPL"}],
             "links": [{"href": "https://images-assets.nasa.gov/image/PIA1/PIA1~small.jpg", "render": "image"}]},
            {"data": [{"nasa_id": "bad"}], "links": [{"href": "http://x/y.jpg", "render": "image"}]}]}}
        with patch("rag.nasa_images.requests.get") as get:
            get.return_value.json.return_value = payload
            images = nasa_images("Saturn rings")
        self.assertEqual(images, [{"title": "Rings", "thumb": "https://images-assets.nasa.gov/image/PIA1/PIA1~small.jpg",
                                   "url": "https://images.nasa.gov/details/PIA1", "date": "2018-03-19", "credit": "JPL"}])
