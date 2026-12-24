"""관측 플래너 저장소(Django ORM). 예전 8001 서버의 SQLAlchemy 테이블과 같은 필드를 쓴다.

id는 예전처럼 UUID 문자열이다. 프런트와 저장된 계획 id가 그대로 이어지게 하려는 것이다.
"""
import uuid

from django.conf import settings
from django.db import models
from django.utils.timezone import now as utcnow


def new_id():
    return str(uuid.uuid4())


class Conversation(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    created_at = models.DateTimeField(default=utcnow)
    updated_at = models.DateTimeField(default=utcnow)
    current_state = models.CharField(max_length=40, default="IDLE")
    context_json = models.TextField(default="{}")
    # 주인 계정. 로그인하지 않고 만든 기록은 비어 있고, 만든 브라우저가 기억하는 id로만 다시 연다.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                              related_name="planner_conversations")


class Message(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    role = models.CharField(max_length=16)
    content = models.TextField()
    structured_data_json = models.TextField(default="{}")
    created_at = models.DateTimeField(default=utcnow)


class ObservationPlan(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    conversation_id = models.CharField(max_length=36, null=True, blank=True, db_index=True)
    target_id = models.CharField(max_length=40)
    target_name = models.CharField(max_length=80)
    title = models.CharField(max_length=160, blank=True, default="")
    place_id = models.CharField(max_length=200, null=True, blank=True)
    place_name = models.CharField(max_length=200)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    timezone = models.CharField(max_length=64, default="Asia/Seoul")
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    status = models.CharField(max_length=32)
    constraints_json = models.TextField(default="{}")
    evaluation_json = models.TextField(default="{}")
    sources_json = models.TextField(default="[]")
    warnings_json = models.TextField(default="[]")
    created_at = models.DateTimeField(default=utcnow)
    updated_at = models.DateTimeField(default=utcnow)
    # 관측을 마치고 남긴 기록(schemas.py ObservationRecord). 아직 남기지 않았으면 비어 있다.
    record = models.JSONField(null=True, blank=True)
    # 주인 계정. 로그인하지 않고 만든 기록은 비어 있고, 만든 브라우저가 기억하는 id로만 다시 연다.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                              related_name="observation_plans")


class ExecutionEvent(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    session_id = models.CharField(max_length=36, db_index=True)
    sequence = models.IntegerField()
    event_type = models.CharField(max_length=64)
    stage = models.CharField(max_length=64)
    tool_name = models.CharField(max_length=64, null=True, blank=True)
    payload_json = models.TextField(default="{}")
    duration_ms = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(default=utcnow)


class ProcessedRequest(models.Model):
    """같은 request_id로 다시 보낸 메시지는 다시 실행하지 않고 저장한 응답을 돌려준다."""
    request_id = models.CharField(max_length=64, primary_key=True)
    conversation_id = models.CharField(max_length=36)
    response_json = models.TextField()
    created_at = models.DateTimeField(default=utcnow)


# 관측 대시보드(/v2). 시각은 예전처럼 ISO 문자열로 둔다(응답과 일정 정렬이 이 문자열을 그대로 쓴다).

class PlannerChat(models.Model):
    """아스테리아 대화 하나. 로그인한 계정의 대화만 남긴다(비로그인 대화는 브라우저만 기억한다)."""
    id = models.CharField(max_length=36, primary_key=True)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="asteria_chats")
    title = models.CharField(max_length=80, blank=True, default="")
    pinned = models.BooleanField(default=False)
    # 이 대화에서 정한 관측 조건(schemas.py ChatConditions). 아직 저장하지 않았으면 비어 있다.
    conditions = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(default=utcnow)
    updated_at = models.DateTimeField(default=utcnow, db_index=True)


class PlannerBatch(models.Model):
    id = models.CharField(max_length=36, primary_key=True)
    remote_id = models.CharField(max_length=96, unique=True, null=True, blank=True)
    state = models.CharField(max_length=24, db_index=True)
    result = models.JSONField(null=True, blank=True)
    created_at = models.CharField(max_length=40)
    # 아스테리아 대화의 주인 계정. 로그인하지 않은 대화는 비어 있다.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                              related_name="asteria_batches")
    chat = models.ForeignKey(PlannerChat, null=True, blank=True, on_delete=models.CASCADE, related_name="batches")


class PlannerRun(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    input = models.JSONField()
    created_at = models.CharField(max_length=40, db_index=True)


class PlannerCandidate(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    run = models.ForeignKey(PlannerRun, on_delete=models.CASCADE, related_name="candidates")
    target_id = models.CharField(max_length=40)
    rank = models.IntegerField()
    evaluation = models.JSONField()
    series = models.JSONField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["run", "target_id"], name="planner_candidate_run_target")]


class PlannerSchedule(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    title = models.CharField(max_length=160)
    created_at = models.CharField(max_length=40, db_index=True)
    # 관측을 마치고 남긴 기록(schemas.py ObservationRecord). 아직 남기지 않았으면 비어 있다.
    record = models.JSONField(null=True, blank=True)
    # 주인 계정. 로그인하지 않고 만든 기록은 비어 있고, 만든 브라우저가 기억하는 id로만 다시 연다.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                              related_name="planner_schedules")


class PlannerScheduleItem(models.Model):
    id = models.CharField(max_length=36, primary_key=True, default=new_id)
    schedule = models.ForeignKey(PlannerSchedule, on_delete=models.CASCADE, related_name="items")
    candidate = models.ForeignKey(PlannerCandidate, on_delete=models.PROTECT, related_name="+")
    starts_at = models.CharField(max_length=40)
    ends_at = models.CharField(max_length=40)
    snapshot = models.JSONField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["schedule", "candidate"], name="planner_schedule_candidate")]
