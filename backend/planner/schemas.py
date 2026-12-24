"""플래너 HTTP 요청·응답 모델. OpenAPI 문서와 입출력 검증이 같은 정의를 쓴다."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta
from typing import Any, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator

RunState = Literal["COMPLETED", "WAITING_USER", "FAILED"]
CandidateStatus = Literal["SUITABLE", "UNSUITABLE", "UNVERIFIED"]


class MessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    request_id: str = Field(default_factory=lambda: str(uuid.uuid4()), description="같은 값으로 다시 보내면 다시 실행하지 않고 저장된 응답을 돌려준다.")
    selected_target_id: str | None = None


class SkyIn(BaseModel):
    time: datetime
    latitude: float | None = None
    longitude: float | None = None
    elevation_m: float = 0
    until: datetime | None = None
    place_query: str | None = None
    target_id: str | None = None
    purpose: str = "sky"


class PlanIn(BaseModel):
    target_id: str
    place_name: str
    place_id: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    start_at: datetime
    end_at: datetime
    status: str = "SUITABLE"
    summary: str = ""


class OpenModel(BaseModel):
    """판정 근거처럼 항목이 늘어날 수 있는 객체. 정의한 필드 외의 값도 그대로 내보낸다."""
    model_config = ConfigDict(extra="allow")


class ErrorInfo(BaseModel):
    code: str = Field(description="오류 코드. 예: MISSING_API_KEY, NO_RESULT, FORECAST_UNAVAILABLE")
    message: str = ""


class HealthOut(BaseModel):
    status: str
    service: str
    places_configured: bool = False


class TargetOut(BaseModel):
    target_id: str
    display_name: str
    frontend_name: str | None = None
    wikidata_id: str | None = None
    supported: bool
    unsupported_reason: str = ""
    kind: str


class TargetListOut(BaseModel):
    items: list[TargetOut]


class SkyOut(OpenModel):
    ok: bool
    error: ErrorInfo | None = None
    source: str | None = None
    bodies: list[dict[str, Any]] | None = None
    places: list[dict[str, Any]] = Field(default_factory=list)


class SkyBodiesOut(OpenModel):
    ok: bool
    error: ErrorInfo | None = None
    source: str | None = None
    reference: str | None = None
    start: str | None = None
    step_minutes: int | None = None
    count: int | None = None
    bodies: list[dict[str, Any]] = Field(default_factory=list)
    unavailable: list[dict[str, Any]] = Field(default_factory=list)


class SkyOrbitOut(OpenModel):
    ok: bool
    error: ErrorInfo | None = None
    source: str | None = None
    id: str | None = None
    center: str | None = None
    epoch: str | None = None
    elements: dict[str, Any] | None = None
    points: list[float] = Field(default_factory=list)


class ConversationOut(BaseModel):
    id: str


class ToolSummary(BaseModel):
    tool: str | None
    ok: bool
    error: ErrorInfo | None = None


class ConditionCheck(OpenModel):
    field: str
    value: Any = None
    unit: str | None = None
    threshold: Any = None
    status: Literal["MET", "UNMET", "UNKNOWN"]


class Candidate(OpenModel):
    candidate_id: str | None = None
    name: str | None = None
    address: str | None = None
    maps_url: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    status: CandidateStatus
    observation_start: str | None = None
    observation_end: str | None = None
    duration_minutes: int | None = None
    checks: list[ConditionCheck] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    score: float | None = None
    source_refs: list[dict[str, Any]] = Field(default_factory=list)


class GroupedConstraints(BaseModel):
    baseline: dict[str, Any] = Field(default_factory=dict, description="천체, 날짜, 시간대")
    preference: dict[str, Any] = Field(default_factory=dict, description="지역, 장소 유형")
    constraint: dict[str, Any] = Field(default_factory=dict, description="고도, 구름량, 이동시간 같은 제한")
    empty: list[str] = Field(default_factory=list, description="아직 비어 있는 항목")


class KnowledgeSource(OpenModel):
    rank: int
    item_id: str | None = None
    item_name: str | None = None
    title: str | None = None
    section: str | None = None
    source_url: str | None = None
    snippet: str = ""


class EventOut(BaseModel):
    sequence: int | None = Field(default=None, description="세션 안의 순번. 저장 전 응답 본문에서는 비어 있다.")
    type: str
    stage: str
    tool_name: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    duration_ms: int | None = None
    created_at: str | None = None


class MessageOut(BaseModel):
    request_id: str
    conversation_id: str
    state: RunState
    message: str
    intent: str | None = None
    constraints: GroupedConstraints | None = None
    tasks: list[str] = Field(default_factory=list, description="실행한 Tool 이름 순서")
    tool_summaries: list[ToolSummary] = Field(default_factory=list)
    candidates: list[Candidate] = Field(default_factory=list)
    final_plan: Candidate | None = None
    replan_count: int = 0
    replanned: bool = False
    errors: list[ErrorInfo] = Field(default_factory=list)
    sources: list[KnowledgeSource] = Field(default_factory=list)
    graph_path: list[str] = Field(default_factory=list, description="이번 요청이 지나간 LangGraph 노드 순서")
    events: list[EventOut] = Field(default_factory=list)


class EventListOut(BaseModel):
    session_id: str
    events: list[EventOut]


class PlanOut(BaseModel):
    id: str
    target_id: str
    target_name: str
    place_id: str | None = None
    place_name: str
    latitude: float | None = None
    longitude: float | None = None
    start_at: str
    end_at: str
    status: str
    created_at: str
    updated_at: str


class PlanWarning(BaseModel):
    code: Literal["OVERLAP"]
    plan_ids: list[str]


class PlanSaveOut(BaseModel):
    plan: PlanOut
    warnings: list[PlanWarning] = Field(default_factory=list)


class PlanListOut(BaseModel):
    items: list[PlanOut]


class DeletedOut(BaseModel):
    deleted: str


class LogSessionsOut(BaseModel):
    sessions: list[str]


class SkyBodiesQuery(BaseModel):
    start: datetime
    hours: float = 720
    step_minutes: int = 120


class SkyOrbitQuery(BaseModel):
    body: str
    epoch: datetime


# 관측 대시보드(/v2) 요청·응답

class Site(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class SiteRouteRequest(BaseModel):
    origin: Site
    destination: Site
    transport: Literal["driving", "walking", "transit"]


class SiteRoute(BaseModel):
    duration_minutes: float
    encoded_polyline: str


class RecommendedRoute(BaseModel):
    duration_minutes: float
    duration_seconds: float
    transport_mode: str
    encoded_polyline: str | None = None
    candidate: dict


class Recommendation(BaseModel):
    item: RecommendedRoute | None


class Evaluation(BaseModel):
    site: Site
    target_ids: list[str] = Field(default_factory=list, max_length=8)
    start: AwareDatetime
    end: AwareDatetime
    equipment: Literal["naked_eye", "binocular", "telescope", "camera"] = "naked_eye"
    transport: Literal["driving", "walking", "transit"] | None = None

    @model_validator(mode="after")
    def window(self):
        if not timedelta(minutes=30) <= self.end - self.start <= timedelta(days=3):
            raise ValueError("관측 범위는 30분 이상 3일 이하여야 합니다.")
        return self


class CourseRequest(Evaluation):
    """하룻밤에 여러 천체를 차례로 보는 코스"""
    target_ids: list[str] = Field(min_length=2, max_length=6)
    minutes: Literal[30, 45, 60] = 30


class CourseOut(BaseModel):
    items: list[dict]
    skipped: list[dict]


class SiteComparison(BaseModel):
    sites: list[Site] = Field(min_length=2, max_length=3)
    target_id: str = Field(max_length=40)
    start: AwareDatetime
    end: AwareDatetime
    equipment: Literal["naked_eye", "binocular", "telescope", "camera"] = "naked_eye"
    transport: Literal["driving", "walking", "transit"] = "driving"
    origin: Site | None = None


class SiteComparisonOut(BaseModel):
    items: list[dict]
    recommended: int | None


class Turn(BaseModel):
    id: UUID
    message: str = Field(min_length=1, max_length=2000)
    target_id: str | None = Field(default=None, max_length=40)
    date: str | None = Field(default=None, max_length=10)


class LiveTurn(Turn):
    previous_id: UUID | None = None
    # 이 질문이 속한 대화. 새 대화면 브라우저가 새로 만든 id를 보낸다.
    chat_id: UUID | None = None
    has_site: bool = False
    selected_on_map: bool = False
    place_query: str | None = Field(default=None, max_length=120)
    start: str | None = Field(default=None, max_length=5)
    end: str | None = Field(default=None, max_length=5)
    equipment: Literal["naked_eye", "binocular", "telescope", "camera"] = "naked_eye"
    transport: Literal["driving", "walking", "transit"] | None = None
    date_confirmed: bool = False
    date_flexible: bool = False
    site_flexible: bool = False


class Slot(BaseModel):
    candidate_id: UUID
    start: AwareDatetime
    end: AwareDatetime


class ScheduleInput(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    candidate_ids: list[UUID] = Field(min_length=1, max_length=8)
    # 관측 코스처럼 추천 시간대 전체가 아니라 그 안의 한 구간만 저장할 때 쓴다.
    slots: list[Slot] = Field(default_factory=list, max_length=8)


class ObservationRecord(BaseModel):
    """관측을 마치고 남기는 기록. results의 키는 계획에 있는 대상 id다."""
    model_config = ConfigDict(str_strip_whitespace=True)
    results: dict[str, Literal["seen", "faint", "missed"]] = Field(default_factory=dict, max_length=8)
    note: str = Field(default="", max_length=500)
    # Constellation에 공유한 게시물 번호
    shot_id: int | None = Field(default=None, ge=1)


class ScheduleUpdate(BaseModel):
    """계획 이름이나 관측 기록을 고친다. 보내지 않은 항목은 그대로 두고, record를 null로 보내면 기록을 지운다."""
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(default="", max_length=160)
    record: ObservationRecord | None = None

    @model_validator(mode="after")
    def something(self):
        if not self.model_fields_set & {"title", "record"} or ("title" in self.model_fields_set and not self.title):
            raise ValueError("고칠 이름이나 관측 기록을 보내 주세요.")
        return self


class WeatherOut(BaseModel):
    available: bool
    hours: list[dict] = []


class BatchOutput(BaseModel):
    id: str
    created_at: str | None = None
    state: str
    model: str
    result: dict | None = None
    poll_warning: str | None = None


class BatchList(BaseModel):
    items: list[BatchOutput]


class ChatSite(BaseModel):
    """대화에 남기는 장소. 집 위치가 계정에 그대로 쌓이지 않게 좌표는 소수 둘째 자리(약 1km)까지만 둔다."""
    name: str = Field(default="", max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("latitude", "longitude")
    @classmethod
    def rounded(cls, value):
        return None if value is None else round(value, 2)


class ChatConditions(BaseModel):
    """대화마다 따로 기억하는 관측 조건. 화면의 조건 칸과 같은 값이다."""
    target_id: str = Field(default="", max_length=40)
    site: ChatSite = Field(default_factory=ChatSite)
    place_query: str = Field(default="", max_length=120)
    date: str = Field(default="", max_length=10)
    end_date: str = Field(default="", max_length=10)
    start: str = Field(default="", max_length=5)
    end: str = Field(default="", max_length=5)
    equipment: Literal["naked_eye", "binocular", "telescope", "camera"] = "naked_eye"
    transport: Literal["", "driving", "walking", "transit"] = ""
    date_confirmed: bool = False
    date_flexible: bool = False
    site_flexible: bool = False


class ChatUpdate(BaseModel):
    """대화 이름·고정·관측 조건을 고친다. 보내지 않은 항목은 그대로 둔다."""
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(default="", max_length=80)
    pinned: bool = False
    conditions: ChatConditions | None = None

    @model_validator(mode="after")
    def something(self):
        if not self.model_fields_set or ("title" in self.model_fields_set and not self.title):
            raise ValueError("고칠 이름, 고정 여부나 관측 조건을 보내 주세요.")
        return self


class ChatSummary(BaseModel):
    id: str
    title: str
    pinned: bool
    created_at: datetime
    updated_at: datetime


class ChatList(BaseModel):
    items: list[ChatSummary]
    has_more: bool = False


class ChatOutput(ChatSummary):
    conditions: ChatConditions | None = None
    # 오래된 질문부터
    turns: list[BatchOutput]


class PlaceList(BaseModel):
    items: list[dict]


class RunOutput(BaseModel):
    id: str
    items: list[dict]


class ScheduleOutput(BaseModel):
    id: str
    title: str
    legacy: bool = False
    record: dict | None = None
    items: list[dict]


class ScheduleList(BaseModel):
    items: list[ScheduleOutput]
