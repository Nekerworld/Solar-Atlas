"""아틀라스 스킬 목록과 처리 과정 기록.

스킬은 기본적으로 아틀라스(계획 단계)가 고르고, 사용자가 + 메뉴로 고정하면 그 질문에는 반드시 쓴다.
처리 과정(steps)은 답변과 함께 저장되어, 답변 위의 "N초 동안 처리함" 토글에 그대로 보인다.
"""
from time import monotonic

SKILLS = {
    "web_search": "웹 검색",
    "app_guide": "사용법 안내",
    "tonight_sky": "오늘 밤 하늘",
    "space_events": "우주 일정",
    "nasa_images": "NASA 이미지",
    "calculator": "코드 계산",  # 항상 켜져 있다(메뉴에 없음): 수치 계산은 모델이 아니라 코드가 한다
}

# progress 단계 이름 → 처리 과정에 보일 말(끝난 일 기준)
STEP_LABELS = {
    "conversation": "질문 분석",
    "app_guide": "솔라 아틀라스 사용법 문서 읽기",
    "web_search": "웹 검색",
    "retrieve_exoplanet_archive": "NASA 외계행성 아카이브 조회",
    "retrieve_atlas_content": "솔라 아틀라스 천체 자료 확인",
    "retrieve_kasi_rise_set": "한국천문연구원 출몰 시각 조회",
    "retrieve_priority": "관찰 중인 천체 자료 찾기",
    "retrieve_global": "관련 자료 찾기",
    "select_evidence": "근거 고르기",
    "collect_wikipedia": "위키백과 추가 수집",
    "retrieve_again": "새로 모은 자료 다시 찾기",
    "compare_evidence": "대상별 비교",
    "answer_with_evidence": "답변 작성",
    "generate_answer": "답변 작성",
    "discover": "조건에 맞는 천체 찾기",
    "calculate": "코드로 계산",
    "tonight_sky": "오늘 밤 하늘 계산",
    "space_events": "다가오는 우주 일정 찾기",
    "nasa_images": "NASA 이미지 찾기",
}


def clean_skills(values):
    return [value for value in dict.fromkeys(values or []) if value in SKILLS]


class Trace:
    """progress 호출을 가로채 단계·시각·세부 내용을 모은다. 같은 단계가 이어지면 한 줄로 합친다."""

    def __init__(self, progress=None, clock=monotonic):
        self.progress, self.clock, self.started = progress, clock, clock()
        self.steps, self.skills = [], []

    def __call__(self, line):
        stage = str(line).removeprefix("NODE: ").strip()
        if stage in STEP_LABELS and not (self.steps and self.steps[-1]["stage"] == stage):
            self.steps.append({"stage": stage, "label": STEP_LABELS[stage], "detail": "",
                               "at": round(self.clock() - self.started, 1)})
        if self.progress:
            self.progress(line)

    def note(self, stage, detail):
        for step in reversed(self.steps):
            if step["stage"] == stage:
                step["detail"] = str(detail)[:240]
                return
        self.steps.append({"stage": stage, "label": STEP_LABELS.get(stage, stage), "detail": str(detail)[:240],
                           "at": round(self.clock() - self.started, 1)})

    def use(self, skill, how):
        if skill in SKILLS and skill not in {entry["id"] for entry in self.skills}:
            self.skills.append({"id": skill, "label": SKILLS[skill], "how": how})

    def attach(self, result):
        if isinstance(result, dict):
            result["steps"] = self.steps[:24]
            result["skills_used"] = self.skills
        return result
