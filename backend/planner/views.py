"""관측 플래너 HTTP API(Django). 예전 8001 FastAPI 서버의 경로를 /api/planner/ 아래에 그대로 옮겼다.

- 요청·응답 형식은 planner.schemas(pydantic)로 검증해 예전과 같은 JSON을 낸다.
- 오류 본문은 예전처럼 {"detail": …}이다. 프런트(planner.js, planner/api.js)가 detail을 읽는다.
- 상태가 없는 JSON API라 세션 인증을 쓰지 않는다(쿠키 없음 → CSRF 대상 아님).
"""
from __future__ import annotations

import functools
import json
import logging
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import HttpResponse, StreamingHttpResponse
from django.utils import timezone as django_timezone
from pydantic import ValidationError
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

import planner.engine as planner_engine
from config.request_owner import InvalidOwner, owner_id
from planner import asteria_batch, asteria_turn
from planner.tools.places import maps_key as places_maps_key
from planner.config import settings
from planner.engine import default_task_plan, invoke_graph
from planner.evaluator import evaluate_candidate, rank_suitable
from planner.logging_agent import EventBus, LoggingAgent
from planner.models import (Conversation, ExecutionEvent, Message, ObservationPlan, PlannerBatch, PlannerCandidate, PlannerChat,
                            PlannerRun, PlannerSchedule, PlannerScheduleItem, ProcessedRequest)
from planner.schemas import (BatchList, BatchOutput, ChatList, ChatOutput, ChatUpdate, ConversationOut, CourseOut, CourseRequest, DeletedOut, Evaluation, EventListOut, HealthOut,
                             LiveTurn, LogSessionsOut, MessageIn, MessageOut, PlaceList, PlanIn, PlanListOut, PlanOut,
                             PlanSaveOut, Recommendation, RunOutput, ScheduleInput, ScheduleList, ScheduleOutput, Site,
                             SiteComparison, SiteComparisonOut, ScheduleUpdate, SiteRoute, SiteRouteRequest, SkyBodiesOut, SkyBodiesQuery, SkyIn,
                             SkyOrbitOut, SkyOrbitQuery, SkyOut, TargetListOut, Turn, WeatherOut)
from planner.course import plan_course, slot_evaluation
from planner.rules import equipment_check, policy_for, rule_for, with_moonlight
from planner.sky import build_sky
from planner.sky_bodies import build_sky_bodies, build_sky_orbit
from planner.targets import PRIORITY_DISCOVERY, public_targets, resolve_target
from planner.tools.horizons import get_ephemeris
from planner.tools.night_lights import get_night_lights
from planner.tools.places import get_place_details, search_places
from planner.tools.routes import get_route
from planner.tools.weather import get_weather

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------- 공통

class ApiError(Exception):
    def __init__(self, status: int, detail):
        super().__init__(str(detail))
        self.status = status
        self.detail = detail


def endpoint(*methods):
    """DRF 함수 뷰. ApiError는 {"detail": …} 응답으로 바꾼다."""
    def wrap(function):
        @functools.wraps(function)
        def view(request, *args, **kwargs):
            try:
                return function(request, *args, **kwargs)
            except ApiError as error:
                return Response({"detail": error.detail}, status=error.status)
            except InvalidOwner:
                return Response({"detail": "로그인이 만료됐어요. 다시 시도해 주세요.", "code": "token_not_valid"}, status=401)
        return api_view(methods)(authentication_classes([])(permission_classes([AllowAny])(view)))
    return wrap


def parse(model, data):
    """pydantic 검증. 실패하면 예전 FastAPI처럼 422와 오류 목록을 낸다."""
    try:
        return model.model_validate(data if data is not None else {})
    except ValidationError as error:
        raise ApiError(422, json.loads(error.json(include_url=False))) from None


def out(model, data, status=200):
    return Response(model.model_validate(data).model_dump(mode="json"), status=status)


def utc(value):
    return value.astimezone(timezone.utc).isoformat()


def now():
    return utc(datetime.now(timezone.utc))


MAX_KNOWN_IDS = 100


def known_ids(request) -> list[str]:
    """비로그인 브라우저가 기억하는 기록 id(?ids=a,b). 추측할 수 없는 UUID만 받는다."""
    ids = []
    for value in (request.query_params.get("ids") or "").split(",")[:MAX_KNOWN_IDS]:
        try:
            ids.append(str(uuid.UUID(value.strip())))
        except ValueError:
            continue
    return ids


def owned(queryset, request):
    """목록에 보여 줄 기록. 로그인한 계정은 자기 것만, 비로그인 브라우저는 자기가 기억하는 id만 본다."""
    owner = owner_id(request)
    if owner:
        return queryset.filter(owner_id=owner)
    return queryset.filter(owner__isnull=True, id__in=known_ids(request))


def reachable(queryset, request, identifier):
    """id로 한 건을 연다. 주인이 다르면 없는 것과 같다."""
    return queryset.filter(id=str(identifier), owner_id=owner_id(request)).first()


# ---------------------------------------------------------------- 대화형 플래너(/conversations)

# GMS restoration reference. The transport is retained in planner/llm.py.
# from planner.llm import gms_analyze, gms_api_key, gms_plan, use_gms_key
# with use_gms_key(request.headers.get("X-Solar-LLM-Key")):
#     analysis = gms_analyze(message, constraints)
#     planned = gms_plan(values, axis) if gms_api_key() else default_task_plan(values, axis)


def _analyzer(message: str, constraints: dict) -> dict:
    return _scripted(message)


def _planner(values: dict, axis: str | None) -> dict:
    return default_task_plan(values, axis)


def _named_target(message: str) -> dict:
    for target in public_targets():
        if any(name and name in message for name in (target["display_name"], target["frontend_name"])):
            return {"target_id": target["target_id"]}
    return {}


def _scripted(message: str) -> dict:
    if any(word in message for word in ("사용법", "어떻게", "안녕")):
        return {"ok": True, "data": {"intent": "help", "reason": "도구가 필요 없는 안내 요청"}}
    knowledge_words = ("얼마나", "왜 ", "무엇", "뭐야", "설명", "원인", "크기", "질량", "온도", "위성이")
    planning_words = ("보고 싶", "관측", "계획", "봐 줘", "보러")
    if any(word in message for word in knowledge_words) and not any(word in message for word in planning_words):
        data = {"intent": "ask_knowledge", "reason": "외부 API로 확인할 수 없는 천체 지식 질문"}
        data.update(_named_target(message))
        return {"ok": True, "data": data}
    data = {"intent": "plan_observation", "reason": "관측 계획 요청"}
    data.update(_named_target(message))
    for region in ("서울숲", "남산", "서울", "강남", "집"):
        if region in message:
            data["search_region"] = region
            data["place_query"] = region
            break
    if "80도" in message or "80도" in message.replace(" ", ""):
        data["min_altitude_deg"] = 80
    if "구름 0" in message:
        data["max_cloud_cover_pct"] = 0
    if "이동 10분" in message:
        data["max_travel_minutes"] = 10
        data["origin_name"] = "집"
    if "다른 날짜" in message:
        data["allow_other_date"] = True
    return {"ok": True, "data": data}


@endpoint("GET")
def health(request):
    return out(HealthOut, {"status": "ok", "service": "planner", "places_configured": bool(places_maps_key())})


@endpoint("GET")
def targets(request):
    return out(TargetListOut, {"items": public_targets()})


@endpoint("POST")
def sky(request):
    body = parse(SkyIn, request.data)
    result = build_sky(body.time, body.latitude, body.longitude, body.elevation_m, body.until, body.place_query, body.target_id, body.purpose)
    if not result["ok"] and result.get("error", {}).get("code") == "INVALID_INPUT":
        raise ApiError(422, result["error"]["message"])
    return out(SkyOut, result)


@endpoint("GET")
def sky_bodies(request):
    """천구에 올릴 태양계 천체(위성·왜소행성·소행성·혜성·탐사선)의 적경·적위 표(JPL Horizons)."""
    query = parse(SkyBodiesQuery, request.query_params.dict())
    result = build_sky_bodies(query.start, query.hours, query.step_minutes)
    if not result["ok"] and result["error"]["code"] == "INVALID_INPUT":
        raise ApiError(422, result["error"]["message"])
    return out(SkyBodiesOut, result)


@endpoint("GET")
def sky_orbit(request):
    """한 천체의 궤도선(타원, xyz AU). 위성은 모행성, 나머지는 태양 중심."""
    query = parse(SkyOrbitQuery, request.query_params.dict())
    result = build_sky_orbit(query.body, query.epoch)
    if not result["ok"]:
        code = result["error"]["code"]
        if code == "INVALID_INPUT":
            raise ApiError(422, result["error"]["message"])
        if code == "TARGET_NOT_FOUND":
            raise ApiError(404, result["error"]["message"])
    return out(SkyOrbitOut, result)


@endpoint("POST")
def create_conversation(request):
    return out(ConversationOut, {"id": Conversation.objects.create(owner_id=owner_id(request)).id})


@endpoint("POST")
def post_message(request, conversation_id):
    body = parse(MessageIn, request.data)
    conversation = reachable(Conversation.objects, request, conversation_id)
    if conversation is None:
        raise ApiError(404, "대화를 찾을 수 없습니다.")
    existing = ProcessedRequest.objects.filter(request_id=body.request_id).first()
    if existing:
        if existing.conversation_id != conversation_id:
            raise ApiError(409, "같은 요청 ID를 다른 대화에 사용할 수 없습니다.")
        return out(MessageOut, json.loads(existing.response_json))
    context = json.loads(conversation.context_json or "{}")
    bus = EventBus()
    bus.subscribe(LoggingAgent(conversation_id).handle)
    Message.objects.create(conversation=conversation, role="user", content=body.text)
    outcome = invoke_graph(body.text, context, bus, _analyzer, _planner, body.selected_target_id)
    conversation.context_json = json.dumps(outcome["context"], ensure_ascii=False, default=str)
    conversation.current_state = outcome["state"]
    conversation.updated_at = django_timezone.now()
    conversation.save(update_fields=["context_json", "current_state", "updated_at"])
    Message.objects.create(conversation=conversation, role="assistant", content=outcome["message"], structured_data_json=json.dumps({
        "intent": outcome.get("intent"),
        "candidates": outcome.get("candidates"),
        "replan_count": outcome.get("replan_count"),
    }, ensure_ascii=False, default=str))
    response = {
        "request_id": body.request_id,
        "conversation_id": conversation_id,
        "state": outcome["state"],
        "message": outcome["message"],
        "intent": outcome.get("intent"),
        "constraints": outcome.get("constraints"),
        "tasks": outcome.get("tasks"),
        "tool_summaries": outcome.get("tool_summaries"),
        "candidates": outcome.get("candidates"),
        "final_plan": outcome.get("final_plan"),
        "replan_count": outcome.get("replan_count"),
        "replanned": outcome.get("replanned"),
        "errors": outcome.get("errors"),
        "sources": outcome.get("sources") or [],
        "graph_path": outcome.get("graph_path") or [],
        "events": bus.events,
    }
    ProcessedRequest.objects.create(request_id=body.request_id, conversation_id=conversation_id,
                                    response_json=json.dumps(response, ensure_ascii=False, default=str))
    return out(MessageOut, response)


def _event(row: ExecutionEvent) -> dict:
    return {
        "sequence": row.sequence,
        "type": row.event_type,
        "stage": row.stage,
        "tool_name": row.tool_name,
        "payload": json.loads(row.payload_json or "{}"),
        "duration_ms": row.duration_ms,
        "created_at": row.created_at.isoformat(),
    }


def _events(session_id: str) -> list[dict]:
    return [_event(row) for row in ExecutionEvent.objects.filter(session_id=session_id).order_by("sequence")]


@endpoint("GET")
def list_events(request, conversation_id):
    if reachable(Conversation.objects, request, conversation_id) is None:
        raise ApiError(404, "대화를 찾을 수 없습니다.")
    return out(EventListOut, {"session_id": conversation_id, "events": _events(conversation_id)})


def stream_events(request, conversation_id):
    """저장된 실행 이벤트를 `event: log` SSE로 보낸다. data는 EventOut과 같은 JSON이다."""
    if request.method != "GET":
        return HttpResponse(status=405)
    try:
        if reachable(Conversation.objects, request, conversation_id) is None:
            return HttpResponse(status=404)
    except InvalidOwner:
        return HttpResponse(status=401)
    payload = _events(conversation_id)

    def generate():
        for event in payload:
            yield "event: log\ndata: " + json.dumps(event, ensure_ascii=False) + "\n\n"

    return StreamingHttpResponse(generate(), content_type="text/event-stream")


# ---------------------------------------------------------------- 저장한 계획(/plans)

def _plan_dict(row: ObservationPlan) -> dict:
    return {
        "id": row.id,
        "target_id": row.target_id,
        "target_name": row.target_name,
        "place_id": row.place_id,
        "place_name": row.place_name,
        "latitude": row.latitude,
        "longitude": row.longitude,
        "start_at": row.start_at.isoformat(),
        "end_at": row.end_at.isoformat(),
        "status": row.status,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _overlaps(row: ObservationPlan, others) -> list[str]:
    start = _as_utc(row.start_at)
    end = _as_utc(row.end_at)
    hits = []
    for other in others.exclude(id=row.id):
        other_start = _as_utc(other.start_at)
        other_end = _as_utc(other.end_at)
        if other_start.astimezone(timezone.utc).date() != start.date() and other_start.date() != start.date():
            continue
        if start < other_end and other_start < end:
            hits.append(other.id)
    return hits


def _resolve_place(name: str) -> dict | None:
    """장소 이름으로 Places(search_places → get_place_details)에서 장소 ID와 좌표를 찾는다. 못 찾으면 None(추정하지 않는다)."""
    if not name or not name.strip():
        return None
    found = planner_engine.run_tool("search_places", {"region": "대한민국", "query": name.strip(), "limit": 1})
    places = (found.get("data") or {}).get("places") if found.get("ok") else None
    if not places:
        return None
    detail = planner_engine.run_tool("get_place_details", {"place_id": places[0]["place_id"]})
    data = detail.get("data") if detail.get("ok") else None
    if not data or data.get("latitude") is None or data.get("longitude") is None:
        return None
    return {"place_id": data.get("place_id") or places[0]["place_id"], "latitude": data["latitude"], "longitude": data["longitude"]}


def _with_coordinates(body: PlanIn) -> PlanIn:
    """좌표 없이 장소 이름만 온 계획(직접 저장 등)에 장소의 좌표를 채운다. 이미 좌표가 있으면 그대로 둔다."""
    if body.latitude is not None and body.longitude is not None:
        return body
    place = _resolve_place(body.place_name)
    if place is None:
        return body
    return body.model_copy(update={"place_id": body.place_id or place["place_id"], "latitude": place["latitude"], "longitude": place["longitude"]})


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _saved(row: ObservationPlan, request):
    hits = _overlaps(row, owned(ObservationPlan.objects, request))
    warnings = [{"code": "OVERLAP", "plan_ids": hits}] if hits else []
    return out(PlanSaveOut, {"plan": _plan_dict(row), "warnings": warnings})


@endpoint("GET", "POST")
def plans(request):
    if request.method == "GET":
        return out(PlanListOut, {"items": [_plan_dict(row) for row in owned(ObservationPlan.objects, request).order_by("-created_at")]})
    body = _with_coordinates(parse(PlanIn, request.data))
    target = resolve_target(body.target_id)
    if target is None:
        raise ApiError(422, "지원 목록에 없는 천체입니다.")
    if body.end_at <= body.start_at:
        raise ApiError(422, "종료 시각은 시작 시각보다 뒤여야 합니다.")
    row = ObservationPlan.objects.create(
        target_id=target.target_id,
        target_name=target.display_name,
        place_id=body.place_id,
        place_name=body.place_name,
        latitude=body.latitude,
        longitude=body.longitude,
        start_at=_aware(body.start_at),
        end_at=_aware(body.end_at),
        status=body.status,
        evaluation_json=json.dumps({"summary": body.summary}, ensure_ascii=False),
        owner_id=owner_id(request),
    )
    return _saved(row, request)


@endpoint("GET", "PATCH", "DELETE")
def plan_detail(request, plan_id):
    row = reachable(ObservationPlan.objects, request, plan_id)
    if request.method == "PATCH":
        body = _with_coordinates(parse(PlanIn, request.data))
    if row is None:
        raise ApiError(404, "계획을 찾을 수 없습니다.")
    if request.method == "GET":
        return out(PlanOut, _plan_dict(row))
    if request.method == "DELETE":
        row.delete()
        return out(DeletedOut, {"deleted": plan_id})
    target = resolve_target(body.target_id)
    if target is None:
        raise ApiError(422, "지원 목록에 없는 천체입니다.")
    row.target_id = target.target_id
    row.target_name = target.display_name
    row.place_name = body.place_name
    row.place_id = body.place_id
    row.latitude = body.latitude
    row.longitude = body.longitude
    row.start_at = _aware(body.start_at)
    row.end_at = _aware(body.end_at)
    row.status = body.status
    row.updated_at = django_timezone.now()
    row.save()
    return _saved(row, request)


@endpoint("GET")
def log_sessions(request):
    mine = owned(Conversation.objects, request).values("id")
    sessions = list(ExecutionEvent.objects.filter(session_id__in=mine).order_by().values_list("session_id", flat=True).distinct())
    return out(LogSessionsOut, {"sessions": sessions})


@endpoint("GET", "DELETE")
def log_detail(request, session_id):
    if reachable(Conversation.objects, request, session_id) is None:
        raise ApiError(404, "로그를 찾을 수 없습니다.")
    if request.method == "DELETE":
        ExecutionEvent.objects.filter(session_id=session_id).delete()
        return out(DeletedOut, {"deleted": session_id})
    return out(EventListOut, {"session_id": session_id, "events": _events(session_id)})


# ---------------------------------------------------------------- 관측 대시보드(/v2)

def serialize_candidate(row):
    return {**row.evaluation, "id": row.id, "target_id": row.target_id, "series": row.series, "rank": row.rank}


def read_batch(row):
    return {"id": row.id, "created_at": row.created_at, "state": row.state, "result": row.result, "model": asteria_batch.MODEL}


def schedule_payload(row):
    """저장한 계획 한 건. 결과에서 저장한 계획과 직접 추가한 계획(legacy)을 같은 모양으로 낸다."""
    if isinstance(row, ObservationPlan):
        return {"id": row.id, "title": row.title or f"{row.target_name} · {row.place_name}", "legacy": True, "record": row.record, "items": [{
            "target_id": row.target_id, "target_name": row.target_name, "status": row.status,
            "observation_start": utc(_aware(row.start_at)), "observation_end": utc(_aware(row.end_at)),
            "site": {"name": row.place_name, "latitude": row.latitude, "longitude": row.longitude},
        }]}
    items = PlannerScheduleItem.objects.filter(schedule=row).order_by("starts_at")
    return {"id": row.id, "title": row.title, "record": row.record, "items": [item.snapshot for item in items]}


def find_schedule(request, schedule_id):
    row = (reachable(PlannerSchedule.objects, request, schedule_id)
           or reachable(ObservationPlan.objects, request, schedule_id))
    if row is None:
        raise ApiError(404, "일정을 찾을 수 없습니다.")
    return row


CHAT_GAP = timedelta(minutes=30)
CHAT_PAGE = 30


def chat_for_turn(body, previous, owner):
    """질문이 들어갈 대화를 찾거나 만든다. chat_id를 보내지 않는 예전 화면은 30분 안에 이어 물으면 같은 대화로 본다."""
    moment = django_timezone.now()
    mine = PlannerChat.objects.filter(owner_id=owner)
    if body.chat_id:
        chat = mine.filter(id=str(body.chat_id)).first()
    else:
        chat = (previous.chat if previous else None) or mine.filter(updated_at__gte=moment - CHAT_GAP).order_by("-updated_at").first()
    if chat is None:
        return PlannerChat.objects.create(id=str(body.chat_id or uuid.uuid4()), owner_id=owner,
                                          title=" ".join(body.message.split())[:80], created_at=moment, updated_at=moment)
    chat.updated_at = moment
    chat.save(update_fields=["updated_at"])
    return chat


def chat_summary(chat):
    return {field: getattr(chat, field) for field in ("id", "title", "pinned", "created_at", "updated_at")}


@endpoint("GET")
def asteria_chats(request):
    """로그인한 계정의 대화 목록. 고정한 대화가 먼저, 그다음 최근에 쓴 대화 순서다. q를 주면 제목·질문·답에서 찾는다."""
    owner = owner_id(request)
    if not owner:
        return out(ChatList, {"items": []})
    try:
        offset = max(0, int(request.query_params.get("offset") or 0))
    except ValueError:
        raise ApiError(422, "offset은 숫자여야 합니다.") from None
    rows = PlannerChat.objects.filter(owner_id=owner)
    query = (request.query_params.get("q") or "").strip()[:100]
    if query:
        turns = PlannerBatch.objects.filter(owner_id=owner).filter(
            Q(result__message__icontains=query) | Q(result__summary__icontains=query))
        rows = rows.filter(Q(title__icontains=query) | Q(id__in=turns.values("chat_id")))
    page = list(rows.order_by("-pinned", "-updated_at", "id")[offset:offset + CHAT_PAGE + 1])
    return out(ChatList, {"items": [chat_summary(chat) for chat in page[:CHAT_PAGE]], "has_more": len(page) > CHAT_PAGE})


@endpoint("GET", "PATCH", "DELETE")
def asteria_chat_detail(request, chat_id):
    owner = owner_id(request)
    chat = PlannerChat.objects.filter(id=str(chat_id), owner_id=owner).first() if owner else None
    if chat is None:
        raise ApiError(404, "대화를 찾을 수 없습니다.")
    if request.method == "DELETE":
        chat.delete()
        return Response(status=204)
    if request.method == "PATCH":
        body = parse(ChatUpdate, request.data)
        changed = body.model_dump(mode="json", include=body.model_fields_set)
        for field, value in changed.items():
            setattr(chat, field, value)
        chat.save(update_fields=list(changed))
    turns = chat.batches.order_by("created_at")
    return out(ChatOutput, {**chat_summary(chat), "conditions": chat.conditions, "turns": [read_batch(row) for row in turns]})


@endpoint("POST")
def asteria_turns(request):
    body = parse(LiveTurn, request.data)
    key = str(body.id)
    owner = owner_id(request)
    existing = PlannerBatch.objects.filter(id=key).first()
    if existing:
        if existing.owner_id != owner:
            raise ApiError(404, "배치 요청을 찾을 수 없습니다.")
        return out(BatchOutput, read_batch(existing))
    if body.chat_id and PlannerChat.objects.filter(id=str(body.chat_id)).exclude(owner_id=owner).exists():
        raise ApiError(404, "대화를 찾을 수 없습니다.")
    previous = PlannerBatch.objects.filter(id=str(body.previous_id), owner_id=owner).first() if body.previous_id else None
    follow_up = (previous.result or {}).get("follow_up") if previous else None
    today = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
    try:
        result = asteria_turn.interpret(body, follow_up, today)
        if owner:
            # 로그인한 계정의 "이전 대화"에서 다시 열 수 있게 보낸 말을 함께 남긴다. 비로그인 대화는 브라우저만 기억한다.
            result = {**result, "message": body.message}
    except asteria_batch.BatchFailure as error:
        logger.warning("Asteria turn interpretation failed: %s", error)
        raise ApiError(503, "아스테리아의 자연어 해석을 완료하지 못했습니다. 입력을 유지했으니 다시 시도해 주세요.") from None
    try:
        with transaction.atomic():
            chat = chat_for_turn(body, previous, owner) if owner else None
            row = PlannerBatch.objects.create(id=key, state="completed", created_at=now(), result=result, owner_id=owner, chat=chat)
    except IntegrityError:
        row = PlannerBatch.objects.get(id=key)
    return out(BatchOutput, read_batch(row))


@endpoint("GET", "POST")
def asteria_batches(request):
    owner = owner_id(request)
    if request.method == "GET":
        # 로그인한 계정의 대화만 돌려준다. 비로그인 브라우저는 이 탭이 기억하는 id로만 다시 연다.
        rows = PlannerBatch.objects.filter(owner_id=owner).order_by("-created_at")[:15] if owner else []
        return out(BatchList, {"items": [read_batch(row) for row in rows]})
    body = parse(Turn, request.data)
    # Commit the request ID before the external mutation so resubmissions do not enqueue duplicates.
    key = str(body.id)
    old = PlannerBatch.objects.filter(id=key).first()
    if old:
        if old.owner_id != owner:
            raise ApiError(404, "배치 요청을 찾을 수 없습니다.")
        return out(BatchOutput, read_batch(old), status=202)
    try:
        with transaction.atomic():
            row = PlannerBatch.objects.create(id=key, state="submitting", created_at=now(), owner_id=owner)
    except IntegrityError:
        return out(BatchOutput, read_batch(PlannerBatch.objects.get(id=key)), status=202)
    try:
        row.remote_id = asteria_batch.submit(key, body.message, {"target_id": body.target_id, "date": body.date},
            datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat())
        row.state = "queued"
    except asteria_batch.BatchFailure as error:
        row.state = "failed"
        row.result = {"error": str(error)}
    row.save()
    return out(BatchOutput, read_batch(row), status=202)


@endpoint("GET", "DELETE")
def asteria_batch_detail(request, job_id):
    key = str(job_id)
    owner = owner_id(request)
    if request.method == "DELETE":
        row = PlannerBatch.objects.filter(id=key, owner_id=owner).first()
        if row is None:
            raise ApiError(404, "배치 요청을 찾을 수 없습니다.")
        chat = row.chat
        row.delete()
        if chat and not chat.batches.exists():
            chat.delete()
        return Response(status=204)
    row = PlannerBatch.objects.filter(id=key, owner_id=owner).first()
    if not row:
        raise ApiError(404, "배치 요청을 찾을 수 없습니다.")
    if row.state == "submitting" and datetime.now(timezone.utc) - datetime.fromisoformat(row.created_at) > timedelta(minutes=2):
        row.state = "failed"
        row.result = {"error": "SUBMISSION_INTERRUPTED"}
        row.save()
    if row.remote_id and row.state not in {"completed", "failed", "expired", "cancelled"}:
        try:
            row.state, row.result = asteria_batch.check(row.remote_id, row.id)
            row.save()
        except asteria_batch.BatchFailure as error:
            if str(error) in {"OPENAI_UNAVAILABLE", "OPENAI_HTTP_429"} or str(error).startswith("OPENAI_HTTP_5"):
                return out(BatchOutput, {**read_batch(row), "poll_warning": "배치 조회 지연"})
            row.state = "failed"
            row.result = {"error": str(error)}
            row.save()
    return out(BatchOutput, read_batch(row))


@endpoint("GET")
def places(request):
    query = (request.query_params.get("query") or "").strip()
    if not query or len(query) > 120:
        raise ApiError(422, "장소 검색어를 확인해 주세요.")
    near = {}
    if "latitude" in request.query_params or "longitude" in request.query_params:
        try:
            point = parse(Site, {"name": query, **{key: request.query_params.get(key) for key in ("latitude", "longitude")}})
        except ApiError:
            raise ApiError(422, "장소를 찾을 기준 위치를 확인해 주세요.") from None
        near = {"location_bias": {"circle": {"center": {"latitude": point.latitude, "longitude": point.longitude}, "radius": 50000.0}}}
    result = search_places("대한민국" if near else query, query, limit=3, **near)
    if not result["ok"]:
        raise ApiError(503, result["error"]["message"])
    with ThreadPoolExecutor(max_workers=3) as pool:
        details = list(pool.map(lambda row: get_place_details(row["place_id"]), result["data"]["places"]))
    items = []
    seen_ids: set[str] = set()
    seen_labels: set[tuple[str, str]] = set()
    for row in details:
        if not row["ok"]:
            continue
        place = row["data"]
        place_id = place["place_id"]
        name = " ".join(place["name"].casefold().split())
        address = " ".join((place.get("address") or "").casefold().split())
        label = (name, address)
        if place_id in seen_ids:
            continue
        seen_ids.add(place_id)
        if address and label in seen_labels:
            continue
        if address:
            seen_labels.add(label)
        items.append(place)
    return out(PlaceList, {"items": items})


def run_evaluation(body: Evaluation) -> dict:
    """후보 천체를 평가하고 실행 기록을 저장한다. 추천·일정 재확인도 이 함수를 쓴다."""
    targets = [resolve_target(item) for item in dict.fromkeys(body.target_ids or PRIORITY_DISCOVERY)]
    if any(target is None or not target.supported for target in targets):
        raise ApiError(422, "플래너가 지원하는 천체나 별자리를 선택해 주세요.")
    targets = list({target.target_id: target for target in targets}.values())
    site = body.site.model_dump()
    lat, lon = site["latitude"], site["longitude"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        # 예보는 1시간 간격이라, 짧은 관측 시간대에도 가장 가까운 정시 예보가 들어오게 앞뒤로 1시간씩 넓혀 받는다.
        weather_future = pool.submit(get_weather, lat, lon, body.start - timedelta(hours=1), body.end + timedelta(hours=1))
        futures = [pool.submit(get_ephemeris, target.target_id, lat, lon, 0, body.start, body.end,
                               policy_for(target.target_id)["step_minutes"]) for target in targets]
        weather = weather_future.result()
        records = [future.result() for future in futures]
    rows = []
    series = {}
    for target, record in zip(targets, records):
        samples = with_moonlight(record["data"]["samples"] if record["ok"] else [], target.target_id, lat, lon)
        result = evaluate_candidate(
            site, samples, weather["data"]["hours"] if weather["ok"] else [], None, {},
            policy_for(target.target_id), moon_photo=target.target_id == "moon" and body.equipment == "camera",
        )
        check = equipment_check(target.target_id, body.equipment)
        if check["status"] == "no":
            # 시간이 맞아도 그 장비로는 보이지 않으므로 추천 시간대를 내지 않는다.
            result.update(status="UNSUITABLE", score=None, observation_start=None, observation_end=None, duration_minutes=0,
                          best_observation=None, alternative_window=None, visible_windows=[])
        result.update(site=site, target_id=target.target_id, target_name=target.display_name,
                      equipment=body.equipment, transport=body.transport,
                      sources=[{"kind": "calculated", "provider": "JPL Horizons" if target.horizons_command else "Astronomy Engine", "available": record["ok"]},
                               {"kind": "forecast", "provider": "Open-Meteo", "available": weather["ok"]}],
                      equipment_check=check,
                      unverified_metrics=["light_pollution", "horizon_obstruction", "access"])
        series[target.target_id] = samples
        rows.append(result)
    ranked = rank_suitable(rows)
    with transaction.atomic():
        run = PlannerRun.objects.create(input=body.model_dump(mode="json"), created_at=now())
        candidates = [PlannerCandidate.objects.create(run=run, target_id=result["target_id"], rank=rank,
                                                      evaluation=result, series=series[result["target_id"]])
                      for rank, result in enumerate(ranked, 1)]
    return {"id": run.id, "items": [serialize_candidate(row) for row in candidates]}


@endpoint("GET")
def weather(request):
    """한 지점의 시간별 구름·강수 예보. 예보가 없으면 available=False(오류가 아니다)."""
    try:
        lat, lon = (round(float(request.query_params[name]), 2) for name in ("latitude", "longitude"))
        start, end = (datetime.fromisoformat(request.query_params[name].replace("Z", "+00:00")) for name in ("start", "end"))
        valid = abs(lat) <= 90 and abs(lon) <= 180 and timedelta(0) < end - start <= timedelta(days=3)
    except (KeyError, ValueError, TypeError):
        valid = False
    if not valid:
        raise ApiError(422, "예보를 확인할 장소와 시간을 확인해 주세요.")
    key = f"planner-weather:{lat}:{lon}:{start.isoformat()}:{end.isoformat()}".replace(" ", "")
    hours = cache.get(key)
    if hours is None:
        result = get_weather(lat, lon, start, end)
        hours = result["data"]["hours"] if result["ok"] else []
        # 못 받은 결과는 짧게만 기억해, 잠깐의 장애가 오래 남지 않게 한다.
        cache.set(key, hours, 600 if hours else 60)
    return out(WeatherOut, {"available": bool(hours), "hours": hours})


@endpoint("POST")
def runs(request):
    return out(RunOutput, run_evaluation(parse(Evaluation, request.data)))


@endpoint("GET")
def run_detail(request, run_id):
    key = str(run_id)
    if not PlannerRun.objects.filter(id=key).exists():
        raise ApiError(404, "평가 결과를 찾을 수 없습니다.")
    rows = PlannerCandidate.objects.filter(run_id=key).order_by("rank")
    return out(RunOutput, {"id": key, "items": [serialize_candidate(row) for row in rows]})


TRANSPORT_MODES = {"driving": "DRIVE", "walking": "WALK", "transit": "TRANSIT"}


@endpoint("POST")
def site_route(request):
    body = parse(SiteRouteRequest, request.data)
    route = get_route(body.origin.latitude, body.origin.longitude,
                      body.destination.latitude, body.destination.longitude,
                      TRANSPORT_MODES[body.transport], include_polyline=True)
    if not route["ok"]:
        raise ApiError(503, route["error"]["message"])
    if not route["data"].get("encoded_polyline"):
        raise ApiError(503, "지도에 표시할 이동 경로를 확인하지 못했습니다.")
    return out(SiteRoute, route["data"])


@endpoint("POST")
def recommendation(request):
    body = parse(Evaluation, request.data)
    if body.transport not in TRANSPORT_MODES:
        raise ApiError(422, "이동 수단을 선택해 주세요.")
    blocked = [check for item in body.target_ids if (target := resolve_target(item)) and
               (check := equipment_check(target.target_id, body.equipment))["status"] == "no"]
    if blocked and len(blocked) == len(body.target_ids):
        raise ApiError(422, blocked[0]["message"])
    origin = body.site
    found = search_places("대한민국", "천문대 별 관측", limit=3, location_bias={"circle": {
        "center": {"latitude": origin.latitude, "longitude": origin.longitude}, "radius": 30000.0,
    }})
    if not found["ok"]:
        raise ApiError(503, found["error"]["message"])

    def check_place(place):
        detail = get_place_details(place["place_id"])
        if not detail["ok"]:
            return None
        try:
            destination = Site.model_validate(detail["data"])
        except ValueError:
            return None
        rows = run_evaluation(body.model_copy(update={"site": destination}))["items"]
        candidate = next((row for row in rows if row["status"] == "SUITABLE"), None)
        if candidate is None:
            return None
        route = get_route(origin.latitude, origin.longitude, destination.latitude,
                          destination.longitude, TRANSPORT_MODES[body.transport], include_polyline=True)
        return {**route["data"], "candidate": candidate} if route["ok"] else None

    with ThreadPoolExecutor(max_workers=3) as pool:
        ranked = [item for item in pool.map(check_place, found["data"]["places"]) if item]
    return out(Recommendation, {"item": min(ranked, key=lambda item: item["duration_seconds"], default=None)})


def _missing_reason(item: dict) -> str:
    """코스에 넣지 못한 이유를 사실대로 짧게 쓴다."""
    if item["equipment_check"]["status"] == "no":
        return item["equipment_check"]["message"]
    if not item["suitability_timeline"]:
        return "천체 위치를 불러오지 못했어요."
    if item.get("weather_difficult"):
        return "구름이나 강수 예보 때문에 보기 어려워요."
    if not item["visible_windows"]:
        return "이 밤에는 볼 수 있는 시간이 충분하지 않아요."
    return "다른 천체와 시간이 겹쳐서 넣지 못했어요."


@endpoint("POST")
def courses(request):
    """고른 천체들을 겹치지 않는 시간에 나눠 담는다. 저장은 schedules의 slots로 한다."""
    body = parse(CourseRequest, request.data)
    items = run_evaluation(body)["items"]
    if len(items) < 2:
        raise ApiError(422, "서로 다른 천체를 두 개 이상 골라 주세요.")
    course = plan_course(items, body.minutes)
    placed = {index for index, _, _ in course}
    return out(CourseOut, {
        "items": [slot_evaluation(items[index], start, end) for index, start, end in course],
        "skipped": [{"target_id": item["target_id"], "target_name": item["target_name"], "reason": _missing_reason(item)}
                    for index, item in enumerate(items) if index not in placed],
    })


# 도심의 불빛(0.5 이상)이면 보름달이 높이 뜬 밤만큼 하늘이 밝다고 본다. 어두운 대상일수록 영향이 크다.
CITY_GLOW = .5


@endpoint("POST")
def site_comparisons(request):
    """관측지 2~3곳을 같은 밤, 같은 천체로 견준다: 적합도, 구름, 주변 불빛, 이동 시간."""
    body = parse(SiteComparison, request.data)

    def check(site):
        # 지금 있는 곳(약 100m 안)은 경로를 묻지 않는다.
        here = body.origin and abs(body.origin.latitude - site.latitude) < .001 and abs(body.origin.longitude - site.longitude) < .001
        with ThreadPoolExecutor(max_workers=2) as pool:
            lights = pool.submit(get_night_lights, site.latitude, site.longitude)
            route = pool.submit(get_route, body.origin.latitude, body.origin.longitude, site.latitude, site.longitude,
                                TRANSPORT_MODES[body.transport]) if body.origin and not here else None
            # 평가 결과는 데이터베이스에 저장하므로 요청을 받은 스레드에서 돌린다.
            candidate = run_evaluation(parse(Evaluation, {
                "site": site.model_dump(), "target_ids": [body.target_id], "start": body.start, "end": body.end,
                "equipment": body.equipment, "transport": body.transport}))["items"][0]
            light = lights.result()
            travel = route.result() if route else None
        clouds = [point["cloud_cover_pct"] for point in candidate["suitability_timeline"]
                  if point["cloud_cover_pct"] is not None and (point["sun_altitude_deg"] or 0) <= -6]
        best = candidate["best_observation"]
        glow = min(1, light["data"]["brightness"] / CITY_GLOW) if light["ok"] else None
        sensitivity = rule_for(candidate["target_id"])["moon_sensitivity"]
        return {
            "site": site.model_dump(), "candidate": candidate, "light": light["data"],
            "cloud_cover_pct": round(sum(clouds) / len(clouds)) if clouds else None,
            "travel_minutes": 0 if here else travel["data"]["duration_minutes"] if travel and travel["ok"] else None,
            "score": round(best["score"] * (1 - sensitivity * (glow or 0))) if best and best["score"] is not None else None,
        }

    items = [check(site) for site in body.sites]
    scored = [index for index, item in enumerate(items) if item["score"] is not None]
    # 불빛을 모르는 곳이 섞이면 점수를 견줄 수 없어서 추천하지 않는다.
    fair = len({item["light"] is None for item in items}) == 1
    recommended = max(scored, key=lambda index: (items[index]["score"], -(items[index]["travel_minutes"] or 0)), default=None) if fair else None
    return out(SiteComparisonOut, {"items": items, "recommended": recommended})


@endpoint("GET", "POST")
def schedules(request):
    if request.method == "GET":
        items = [schedule_payload(row) for row in owned(PlannerSchedule.objects, request).order_by("-created_at")]
        items += [schedule_payload(row) for row in owned(ObservationPlan.objects, request).order_by("start_at")]
        return out(ScheduleList, {"items": items})
    body = parse(ScheduleInput, request.data)
    with transaction.atomic():
        snapshots = []
        slots = {slot.candidate_id: slot for slot in body.slots}
        for identifier in dict.fromkeys(body.candidate_ids):
            row = PlannerCandidate.objects.filter(id=str(identifier)).first()
            if not row or not row.evaluation.get("observation_start") or not row.evaluation.get("observation_end"):
                raise ApiError(422, "유효한 관측 시간대가 있는 후보를 선택해 주세요.")
            snapshot = {**row.evaluation, "candidate_id": row.id}
            if slot := slots.get(identifier):
                snapshot = slot_evaluation(snapshot, slot.start, slot.end)
                if slot.end <= slot.start or snapshot["status"] == "UNSUITABLE":
                    raise ApiError(422, "관측할 수 있는 시간대 안에서 골라 주세요.")
            for field in ("observation_start", "observation_end"):
                snapshot[field] = utc(datetime.fromisoformat(snapshot[field]))
            snapshots.append(snapshot)
        snapshots.sort(key=lambda item: item["observation_start"])
        for left, right in zip(snapshots, snapshots[1:]):
            if left["observation_end"] > right["observation_start"]:
                raise ApiError(409, "선택한 관측 일정의 시간이 겹칩니다.")
            if left["site"] != right["site"]:
                raise ApiError(422, "한 일정에는 같은 관측지의 후보를 선택해 주세요.")
        plan = PlannerSchedule.objects.create(title=body.title, created_at=now(), owner_id=owner_id(request))
        for item in snapshots:
            PlannerScheduleItem.objects.create(schedule=plan, candidate_id=item["candidate_id"],
                                               starts_at=item["observation_start"], ends_at=item["observation_end"], snapshot=item)
    return out(ScheduleOutput, {"id": plan.id, "title": plan.title, "items": snapshots}, status=201)


@endpoint("PATCH", "DELETE")
def schedule_detail(request, schedule_id):
    row = find_schedule(request, schedule_id)
    if request.method == "DELETE":
        row.delete()
        return Response(status=204)
    body = parse(ScheduleUpdate, request.data)
    if "title" in body.model_fields_set:
        row.title = body.title
    if "record" in body.model_fields_set:
        known = {item["target_id"] for item in schedule_payload(row)["items"]}
        if body.record and not set(body.record.results) <= known:
            raise ApiError(422, "계획에 있는 천체의 결과만 남길 수 있어요.")
        row.record = body.record and {**body.record.model_dump(), "recorded_at": now()}
    row.save(update_fields=sorted(body.model_fields_set))
    return out(ScheduleOutput, schedule_payload(row))


@endpoint("POST")
def schedule_recheck(request, schedule_id):
    items = schedule_payload(find_schedule(request, schedule_id))["items"]
    if items[0]["site"]["latitude"] is None or items[0]["site"]["longitude"] is None:
        raise ApiError(422, "장소의 좌표가 없어 예보를 확인할 수 없습니다.")
    start = min(datetime.fromisoformat(item["observation_start"]) for item in items)
    end = max(datetime.fromisoformat(item["observation_end"]) for item in items)
    if end - start < timedelta(minutes=30):
        end = start + timedelta(minutes=30)
    if end <= datetime.now(timezone.utc):
        raise ApiError(422, "지난 관측 일정은 예보를 다시 확인할 수 없습니다.")
    several = len(items) > 1
    # 코스의 한 구간은 짧아서, 앞뒤 한 시간을 더 보고 그 구간이 여전히 볼 수 있는 시간인지 확인한다.
    margin = timedelta(hours=1) if several else timedelta(0)
    result = run_evaluation(Evaluation(site=items[0]["site"], target_ids=[item["target_id"] for item in items],
                                       start=start - margin, end=end + margin, equipment=items[0].get("equipment", "naked_eye"),
                                       transport=items[0].get("transport")))
    if several:
        found = {item["target_id"]: item for item in result["items"]}
        result["items"] = [slot_evaluation(found[item["target_id"]], *(datetime.fromisoformat(item[key])
                           for key in ("observation_start", "observation_end"))) for item in items]
    return out(RunOutput, result)


def _fold(line):
    part = ""
    size = 0
    pieces = []
    for char in line:
        width = len(char.encode("utf-8"))
        if size + width > 75:
            pieces.append(part)
            part, size = " ", 1
        part += char
        size += width
    return "\r\n".join([*pieces, part])


@endpoint("GET")
def schedule_calendar(request, schedule_id):
    plan = find_schedule(request, schedule_id)
    created = plan.created_at if isinstance(plan.created_at, str) else plan.created_at.isoformat()
    escape = lambda value: value.replace("\\", "\\\\").replace("\r", "").replace("\n", "\\n").replace(",", "\\,").replace(";", "\\;")
    stamp = lambda value: datetime.fromisoformat(value).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Solar Atlas//Planner//KO"]
    for item in schedule_payload(plan)["items"]:
        lines.extend(["BEGIN:VEVENT", f"UID:{plan.id}-{item.get('candidate_id') or item['target_id']}@solar-atlas",
                      f"DTSTAMP:{stamp(created)}", f"DTSTART:{stamp(item['observation_start'])}",
                      f"DTEND:{stamp(item['observation_end'])}", f"SUMMARY:{escape(item['target_name'])}",
                      f"LOCATION:{escape(item['site']['name'])}", "END:VEVENT"])
    response = HttpResponse("\r\n".join(map(_fold, [*lines, "END:VCALENDAR", ""])), content_type="text/calendar; charset=utf-8")
    response["Content-Disposition"] = 'attachment; filename="solar-atlas.ics"'
    return response
