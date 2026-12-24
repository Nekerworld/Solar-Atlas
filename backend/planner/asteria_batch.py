"""OpenAI Batch transport for the Planner's fixed Luna model."""
import json
import logging
import os
from typing import Literal

import requests
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from planner.config import settings

MODEL = "gpt-6-luna"
OPENAI_BASE = "https://api.openai.com/v1"
ENDPOINT = "/v1/responses"
logger = logging.getLogger(__name__)


class BatchFailure(Exception):
    pass


class Interpretation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target_id: str | None
    date: str | None
    end_date: str | None = None
    date_flexible: bool | None = None
    site_flexible: bool | None = None
    multiple_targets: bool = False
    intent: Literal["plan", "assistant_help", "planner_guide", "plan_explanation", "departure_summary", "knowledge", "other"] = "plan"
    preferred_question: Literal["target", "site", "date", "transport"] | None = None
    start: str | None
    end: str | None
    place_query: str | None
    equipment: str | None
    transport: str | None
    summary: str = Field(max_length=500)


def configured_key():
    # 아틀라스와 같은 GMS 키(설정창 입력 → .env 순)를 쓴다. GMS 키가 없을 때만 OpenAI 직접 키를 본다.
    from rag.gms import gms_api_key
    return gms_api_key() or os.getenv("OPENAI_API_KEY") or os.getenv("OPENAI_KEY") or os.getenv("OPENAI_TOKEN") or ""


def base_url():
    from rag.gms import GMS_LLM_BASE_URL, gms_api_key
    return GMS_LLM_BASE_URL if gms_api_key() else OPENAI_BASE


def remote(method, path, **options):
    key = configured_key()
    if not key:
        raise BatchFailure("MISSING_API_KEY")
    try:
        response = requests.request(method, base_url() + path, headers={"Authorization": f"Bearer {key}"}, timeout=15, **options)
        if not response.ok:
            raise BatchFailure(f"OPENAI_HTTP_{response.status_code}")
    except requests.Timeout:
        raise BatchFailure("OPENAI_TIMEOUT") from None
    except requests.RequestException:
        raise BatchFailure("OPENAI_UNAVAILABLE") from None
    try:
        return response.text if path.endswith("/content") else response.json()
    except ValueError:
        raise BatchFailure("OPENAI_RESPONSE_INVALID_JSON") from None


def interpretation_request(message, context, today):
    instruction = (
        "요청 의도를 먼저 분류한다. 관측 일정·가시성·관측지 또는 경로 요청과 관련 후속 답변은 plan이다. "
        "인사, 자기소개, 할 수 있는 일은 assistant_help이고 해당 질문에만 짧게 답한다. "
        "플래너 사용법, 저장이나 미리보기 방법은 planner_guide다. 이미 만든 계획의 추천 이유는 plan_explanation이다. "
        "완성된 계획을 출발 전에 요약하거나 준비물을 정리해 달라는 요청은 departure_summary다. "
        "천체 일반 지식, 역사, 과학 정보, 자료 검색은 knowledge다. 예를 들어 '목성은 어떤 행성이야?'는 knowledge, "
        "'목성을 언제 볼 수 있어?'는 plan이다. 나머지는 other로 분류한다. 진행 중인 계획이 있어도 별개의 질문은 해당 의도로 답한다. "
        "plan 이외에는 관측 조건과 preferred_question을 모두 null로 두고 multiple_targets는 false로 둔다. "
        "knowledge에는 검색하거나 지식 답변을 생성하지 않는다. "
        "너는 Solar Atlas Planner의 아스테리아다. 관측 요청에 명시된 조건만 추출한다. 대화에서는 한 번에 한 천체나 한 별자리만 관측 계획을 만들 수 있다. 사용자가 여러 대상을 한 계획에 요청하면 multiple_targets=true와 target_id=null을 반환하고 summary에서 이 제한과, 여러 대상은 '오늘 밤' 탭의 관측 코스에서 함께 볼 수 있다는 것만 알린다. 별 이름이나 북두칠성처럼 별자리에 속한 대상을 말하면 그 별자리를 고른다. "
        "상대 날짜는 한국 표준시 기준으로 해석한다. date와 end_date는 YYYY-MM-DD, start/end는 HH:MM. 여러 날짜에 걸친 요청에만 end_date를 채운다. 시간을 명시하지 않으면 start와 end는 null로 둔다. 날짜만 지정된 경우 관측 가능 시간대는 앱이 먼저 계산하므로 임의 시간을 권하거나 묻지 않는다. "
        "대상 미지정은 target_id=null이다. 제공된 대상 목록의 ID만 사용한다. 이전 질문과 입력값을 참고해 이번 답변이 새로 제공하거나 변경한 조건만 반환한다. 출발지를 묻는 질문에 대한 짧은 답은 place_query에 넣는다. 좌표, 날씨, 관측 가능 시각을 만들어내지 않는다. "
        "날짜가 아무 때나면 date_flexible=true, 관측지가 어디든 괜찮으면 site_flexible=true로 설정한다. 둘은 독립적이다. "
        "날짜나 장소를 명시해 다시 고정하면 해당 플래그를 false로, 변경이 없으면 null로 둔다. "
        "날짜가 자유로우면 date/end_date는 null로, 장소가 자유로우면 기존 출발지를 유지하고 place_query는 null로 둔다. "
        "equipment는 naked_eye/binocular/telescope/camera, transport는 driving/walking/transit만 사용한다. "
        "preferred_question에는 현재 조건과 이번 답변을 합쳐도 빠진 항목 중 다음에 물을 항목(target, site, date, transport) 하나를 반환한다. 빠진 항목이 없다면 null을 반환한다. 나머지 값은 null로 두고 summary에는 이번 답에서 확인하거나 바꾼 내용만 한국어 해요체로 한 문장 쓴다. summary에는 질문이나 요청(알려주세요, 골라주세요 등)을 넣지 않는다. 다음 질문은 앱이 따로 묻는다. 지원 목록에 없는 천체를 말하면 그 천체는 계획할 수 없다는 사실만 말한다. 모든 사용자 응답은 공손한 해요체로 끝낸다. 예: 반영했어요, 확인해 볼게요. 합니다체, 반말, 세미콜론은 쓰지 않는다."
    )
    schema = Interpretation.model_json_schema()
    schema["properties"]["summary"].pop("maxLength", None)
    schema["properties"]["end_date"].pop("default", None)
    schema["required"].append("end_date")
    schema["properties"]["multiple_targets"].pop("default", None)
    schema["required"].append("multiple_targets")
    schema["properties"]["preferred_question"].pop("default", None)
    schema["required"].append("preferred_question")
    schema["properties"]["intent"].pop("default", None)
    schema["required"].append("intent")
    for name in ("date_flexible", "site_flexible"):
        schema["properties"][name].pop("default", None)
        schema["required"].append(name)
    return {
        "model": MODEL, "input": json.dumps({"today": today, "message": message, "context": context}, ensure_ascii=False),
        "instructions": instruction, "max_output_tokens": 512, "store": False,
        "text": {"format": {"type": "json_schema", "name": "planner_interpretation", "strict": True, "schema": schema}},
    }


def parse_interpretation(body):
    if not isinstance(body, dict):
        raise BatchFailure("INVALID_INTERPRETATION_RESPONSE_SHAPE")
    status = body.get("status")
    if status != "completed":
        details = body.get("incomplete_details")
        reason = details.get("reason") if isinstance(details, dict) else None
        reason = reason if reason in ("max_output_tokens", "content_filter") else "unknown"
        usage = body.get("usage")
        output_tokens = usage.get("output_tokens") if isinstance(usage, dict) else None
        token_limit = body.get("max_output_tokens")
        logger.warning(
            "Asteria OpenAI response incomplete: status=%s reason=%s output_tokens=%s max_output_tokens=%s",
            status if status in ("incomplete", "failed", "cancelled", "queued", "in_progress") else "unknown",
            reason,
            output_tokens if type(output_tokens) is int else "unknown",
            token_limit if type(token_limit) is int else "unknown",
        )
        if reason != "unknown":
            raise BatchFailure("INCOMPLETE_INTERPRETATION_" + reason.upper())
        raise BatchFailure("INCOMPLETE_INTERPRETATION")

    try:
        answer = next(part["text"] for item in body["output"] if item["type"] == "message"
                      for part in item["content"] if part["type"] == "output_text")
    except StopIteration:
        raise BatchFailure("INVALID_INTERPRETATION_NO_OUTPUT_TEXT") from None
    except (KeyError, TypeError):
        raise BatchFailure("INVALID_INTERPRETATION_RESPONSE_SHAPE") from None

    try:
        return Interpretation.model_validate_json(answer).model_dump()
    except ValidationError as error:
        kinds = {entry["type"] for entry in error.errors(include_input=False, include_context=False)}
        if "json_invalid" in kinds:
            raise BatchFailure("INVALID_INTERPRETATION_OUTPUT_JSON") from None
        raise BatchFailure("INVALID_INTERPRETATION_OUTPUT_SCHEMA") from None


def submit(job_id, message, context, today):
    request = {"custom_id": job_id, "method": "POST", "url": ENDPOINT,
               "body": interpretation_request(message, context, today)}
    uploaded = remote("POST", "/files", data={"purpose": "batch"},
        files={"file": ("asteria.jsonl", (json.dumps(request, ensure_ascii=False) + "\n").encode(), "application/jsonl")})
    batch = remote("POST", "/batches", json={"input_file_id": uploaded["id"], "endpoint": ENDPOINT,
                                           "completion_window": "24h"})
    return batch["id"]


def check(remote_id, job_id):
    batch = remote("GET", f"/batches/{remote_id}")
    state = batch["status"]
    if state != "completed":
        return state, None
    file_id = batch.get("output_file_id")
    if not file_id:
        raise BatchFailure("EMPTY_BATCH_RESULT")
    try:
        rows = (json.loads(line) for line in remote("GET", f"/files/{file_id}/content").splitlines() if line)
        row = next(row for row in rows if row["custom_id"] == job_id)
        response = row["response"]
        if response["status_code"] != 200:
            raise BatchFailure(f"OPENAI_HTTP_{response['status_code']}")
        return state, parse_interpretation(response["body"])
    except (KeyError, StopIteration, TypeError, ValueError):
        raise BatchFailure("INVALID_BATCH_RESULT") from None
