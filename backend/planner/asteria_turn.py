"""Interactive interpretation and constrained follow-up selection."""
import os
import re
from datetime import date, timedelta

import requests

from planner import asteria_batch
from planner.targets import TARGETS, resolve_target

QUESTIONS = {
    "target": "무엇을 관측할까요? 천체나 별자리를 하나 골라 주세요.",
    "site": "어디에서 관측하거나 출발하시나요? 장소 이름을 입력하거나 지도에서 지점을 선택해 주세요.",
    "date": "어느 날짜에 관측할까요?",
    "transport": "어떤 이동 수단을 이용하시나요? 자동차, 도보, 대중교통 중에서 알려주세요.",
}
TRANSPORT = {"자동차": "driving", "차": "driving", "도보": "walking", "대중교통": "transit"}


KNOWLEDGE_GUIDANCE = "천체의 크기나 과학 정보는 아틀라스가 더 자세히 안내해 드릴 수 있어요. 아래 버튼을 눌러 아틀라스에서 질문해 보시겠어요?"


def is_celestial_comparison(message):
    return (
        re.search(r"수성|금성|지구|화성|목성|토성|천왕성|해왕성|태양|달", message)
        and re.search(r"몇\s*배|얼마나\s*(?:커|크|작|무거|가벼)|(?:크기|질량|지름|반지름|부피)\s*(?:비교|차이)", message)
        and not re.search(r"관측\s*(?:계획|시간|날짜|장소)|언제\s*(?:볼|보)|보고\s*싶", message)
    )


def choose_question(missing, message, luna_choice=None):
    # 대상이 없으면 장소·날짜보다 먼저 묻는다(미지원 천체를 말한 경우 포함).
    if "target" in missing:
        return "target"
    fallback = luna_choice if luna_choice in missing else next(iter(missing), None)
    from config.request_keys import key as service_key
    key = service_key("jev")
    if len(missing) < 2 or not key:
        return fallback
    try:
        response = requests.post(
            "https://openrouter.ai/api/alpha/decisions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": "typesafe/jev-1.14",
                  "state": message,
                  "questions": {"follow_up": {
                      "type": "choice",
                      "instructions": "Choose the most useful next clarification for this Korean astronomy planning request.",
                      "criteria": {item: QUESTIONS[item] for item in missing},
                  }}},
            timeout=5,
        )
        response.raise_for_status()
        selected = response.json()["answers"]["follow_up"]["choice"]
        if selected in missing:
            return selected
    except (requests.RequestException, KeyError, TypeError, ValueError):
        pass
    return fallback


def clean_summary(text):
    """모델 요약의 끝에 붙는 깨진 토큰을 잘라 내고, 세미콜론을 문장 구분으로 바꾼다."""
    text = re.sub(r"\s*;\s*", ". ", str(text or "").strip())
    endings = list(re.finditer(r"[요죠다][.!?]", text))
    return text[:endings[-1].end()] if endings else text


VAGUE_PLACE = re.compile(r"(우리\s?)?(집|내\s?집|자취방|회사|학교)(\s?(근처|앞|주변|쪽))?|여기|이 근처|근처")


def interpret(body, follow_up, today):
    field = (follow_up or {}).get("field")
    message = body.message.strip()
    if is_celestial_comparison(message):
        return {"mode": "standard", "intent": "knowledge", "summary": KNOWLEDGE_GUIDANCE, "follow_up": None}
    simple = {"summary": "답변을 관측 조건에 반영했어요."}
    if body.has_site and body.selected_on_map:
        result = {"summary": "지도에서 선택한 지점을 관측 조건에 반영했어요."}
    elif message in {"오늘", "내일", "모레"}:
        offset = {"오늘": 0, "내일": 1, "모레": 2}[message]
        selected_date = (date.fromisoformat(today) + timedelta(days=offset)).isoformat()
        result = {"summary": f"{selected_date}의 관측 조건을 확인할게요.", "date": selected_date}
    elif body.target_id and re.fullmatch(
        r"(?:관측\s*)?(?:계획\s*(?:좀|짜\s*줘|세워\s*줘)?|짜\s*달라고|(?:가시성\s*)?그래프\s*(?:좀|줘|줘야지|보여\s*줘)?)",
        message.rstrip("?.! "),
    ):
        result = {"summary": "현재 조건으로 관측 가능 시간대를 확인할게요."}
    elif field == "transport" and message in TRANSPORT:
        result = {**simple, "transport": TRANSPORT[message]}
    elif field == "site" and re.fullmatch(r"[가-힣a-zA-Z0-9]{1,24}(?:역|공원|천문대)", message):
        result = {**simple, "place_query": message}
    else:
        context = {
            "target_id": body.target_id, "date": body.date, "start": body.start, "end": body.end,
            "place_query": body.place_query, "transport": body.transport, "equipment": body.equipment,
            "has_site": body.has_site, "date_confirmed": body.date_confirmed,
            "supported_targets": {target.target_id: target.display_name for target in TARGETS.values()
                                  if target.supported and target.kind != "meteor"},
            "date_flexible": body.date_flexible, "site_flexible": body.site_flexible,
            "previous_question": (follow_up or {}).get("question"),
        }
        request = asteria_batch.interpretation_request(message, context, today)
        try:
            result = asteria_batch.parse_interpretation(
                asteria_batch.remote("POST", "/responses", json=request)
            )
        except asteria_batch.BatchFailure as error:
            if str(error) != "INCOMPLETE_INTERPRETATION_MAX_OUTPUT_TOKENS":
                raise
            result = asteria_batch.parse_interpretation(
                asteria_batch.remote("POST", "/responses", json={**request, "max_output_tokens": 2048})
            )
    # An ISO date must not be interpreted as a clock time.
    without_dates = re.sub(r"\d{4}[-./]\d{1,2}[-./]\d{1,2}", "", message)
    if not re.search(r"\d\s*(?:시|:\s*\d)|오전|오후|새벽|저녁|한밤|자정|정오", without_dates):
        result["start"] = result["end"] = None
    intent = result.get("intent", "plan")
    if intent != "plan":
        if intent == "knowledge":
            summary = KNOWLEDGE_GUIDANCE
        elif intent == "planner_guide":
            summary = ("대화에 보고 싶은 천체를 하나 입력해 주세요. 지도에서 관측지를 선택하거나 장소를 알려주고 날짜를 정하면 "
                       "관측 가능한 시간대를 계산해요. 시간대를 고르면 계획을 저장하거나 플라네타리움에서 미리 볼 수 있어요.")
        elif intent in {"plan_explanation", "departure_summary"}:
            summary = "계획 설명과 출발 정보는 이 대화에서 완성된 관측 계획을 기준으로 알려드려요."
        elif intent == "assistant_help":
            summary = clean_summary(result.get("summary")) or "저는 관측 계획을 도와주는 아스테리아예요."
        else:
            summary = "저는 관측 준비와 플래너 사용을 도와주는 아스테리아예요."
        return {"mode": "standard", "intent": intent, "summary": summary, "follow_up": None}
    if result.get("target_id"):
        target = resolve_target(result["target_id"])
        result["target_id"] = target.target_id if target and target.supported else None
    notes = []
    # 지난 날짜로는 관측 계획을 세울 수 없다: 받지 않고 다시 묻는다.
    if result.get("date") and result["date"] < today:
        result["date"] = result["end_date"] = None
        notes.append("지난 날짜로는 관측 계획을 만들 수 없어요.")
    # "우리집", "집 근처" 같은 말은 지도에서 찾을 수 없다: 지도 선택이나 내 위치를 권한다.
    if result.get("place_query") and VAGUE_PLACE.fullmatch(result["place_query"].strip()):
        result["place_query"] = None
        notes.append("집 위치는 지도에서 직접 고르거나 내 위치 버튼으로 알려 주세요.")
    has_site = body.has_site or result.get("place_query") or body.place_query
    if result.get("date") and result.get("date_flexible") is not True:
        result["date_flexible"] = False
    if (result.get("place_query") or body.selected_on_map) and result.get("site_flexible") is not True:
        result["site_flexible"] = False
    date_flexible = result.get("date_flexible")
    site_flexible = result.get("site_flexible")
    has_date = body.date_confirmed or result.get("date") or (date_flexible if date_flexible is not None else body.date_flexible)
    missing = []
    selected_target = resolve_target(result.get("target_id") or body.target_id)
    if result.get("multiple_targets") or not selected_target or not selected_target.supported:
        missing.append("target")
    if not has_site:
        missing.append("site")
    if not has_date:
        missing.append("date")
    wants_route = (follow_up or {}).get("wants_route", False) or any(word in message for word in
        ("길찾기", "가는 길", "가장 가까", "가까운 관측", "근처", "경로", "출발"))
    if (wants_route or (site_flexible if site_flexible is not None else body.site_flexible)) and not (result.get("transport") or body.transport):
        missing.append("transport")
    result["summary"] = " ".join(notes) if notes else clean_summary(result.get("summary"))
    # 방금 거절한 날짜·장소는 안내 문장과 같은 항목을 바로 다시 묻는다.
    rejected = [name for name, note in (("date", "지난 날짜"), ("site", "집 위치")) if any(note in n for n in notes) and name in missing]
    preferred = result.pop("preferred_question", None)
    choice = "target" if result.get("multiple_targets") else (
        "target" if "target" in missing else rejected[0] if rejected else choose_question(missing, message, preferred))
    return {**result, "mode": "standard", "wants_route": wants_route,
            "follow_up": {"field": choice, "question": QUESTIONS[choice], "wants_route": wants_route} if choice else None}

