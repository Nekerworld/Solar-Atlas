import uuid

from django.conf import settings
from django.db import models
from rag.identifiers import ITEM_ID_LIMIT


class Conversation(models.Model):
    class Mode(models.TextChoices):
        GLOBAL = "global", "Global"
        ITEM = "item", "Item"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    item_id = models.CharField(max_length=ITEM_ID_LIMIT, db_index=True)
    mode = models.CharField(max_length=8, choices=Mode.choices, default=Mode.GLOBAL, db_index=True)
    # 로그인한 계정의 대화만 그 계정에 보인다. 로그인하지 않은 대화는 비어 있다.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                              related_name="atlas_conversations")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]


class ChatTurn(models.Model):
    class Status(models.TextChoices):
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="turns")
    request_id = models.UUIDField(unique=True)
    # NULL identifies legacy turns whose context lived on Conversation.
    observed_item_id = models.CharField(max_length=ITEM_ID_LIMIT, blank=True, null=True, default=None)
    question = models.TextField()
    allow_external = models.BooleanField(default=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PROCESSING)
    result = models.JSONField(default=dict)
    error_code = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.UniqueConstraint(
            fields=["conversation"], condition=models.Q(status="processing"),
            name="one_processing_turn_per_chat",
        )]

class AtlasSeedVersion(models.Model):
    kind = models.CharField(max_length=16, primary_key=True)
    digest = models.CharField(max_length=64)


class AtlasCatalogRow(models.Model):
    kind = models.CharField(max_length=16)
    group = models.CharField(max_length=200)
    position = models.PositiveIntegerField()
    payload = models.JSONField()

    class Meta:
        indexes = [models.Index(fields=["kind", "group", "position"])]
        constraints = [models.UniqueConstraint(fields=["kind", "position"], name="atlas_catalog_kind_position")]


class AtlasObjectRecord(models.Model):
    profile = models.UUIDField()
    object_id = models.CharField(max_length=255)
    favorite = models.BooleanField(default=False)
    discovered_at = models.DateTimeField(null=True)
    last_visited_at = models.DateTimeField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["profile", "object_id"], name="atlas_profile_object")]
        indexes = [models.Index(fields=["profile", "-last_visited_at"])]


class SandboxSlot(models.Model):
    profile = models.UUIDField()
    name = models.CharField(max_length=80)
    snapshot = models.JSONField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["profile", "name"], name="atlas_profile_slot")]


class ChronicleMission(models.Model):
    id = models.SlugField(primary_key=True, max_length=160)
    timeline_date = models.DateField(db_index=True)
    position = models.PositiveIntegerField()
    metadata = models.JSONField()
    stage = models.JSONField(null=True)

    class Meta:
        ordering = ["timeline_date", "position"]


class ChronicleChapter(models.Model):
    mission = models.ForeignKey(ChronicleMission, on_delete=models.CASCADE, related_name="chapters")
    chapter_id = models.SlugField(max_length=160)
    position = models.PositiveIntegerField()
    data = models.JSONField()

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["mission", "chapter_id"], name="chronicle_chapter_id"),
            models.UniqueConstraint(fields=["mission", "position"], name="chronicle_chapter_position"),
        ]


class ChronicleCatalogVersion(models.Model):
    key = models.CharField(max_length=16, primary_key=True)
    digest = models.CharField(max_length=64)
    countries = models.JSONField()
