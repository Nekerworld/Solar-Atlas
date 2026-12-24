import uuid
from datetime import datetime, timedelta, timezone

import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models

GAP = timedelta(minutes=30)


def _time(value):
    try:
        time = datetime.fromisoformat(value)
    except (TypeError, ValueError):
        return datetime(1970, 1, 1, tzinfo=timezone.utc)
    return time if time.tzinfo else time.replace(tzinfo=timezone.utc)


def group_batches(apps, schema_editor):
    """계정에 남아 있는 질문을 대화로 묶는다. 화면이 쓰던 기준과 같이 30분 넘게 쉬었으면 다른 대화로 본다."""
    Batch = apps.get_model("planner", "PlannerBatch")
    Chat = apps.get_model("planner", "PlannerChat")
    rows = Batch.objects.filter(owner__isnull=False, chat__isnull=True).only("id", "owner_id", "created_at", "result")
    chat = None
    for time, row in sorted(((_time(row.created_at), row) for row in rows), key=lambda pair: (pair[1].owner_id, pair[0])):
        if chat is None or chat.owner_id != row.owner_id or time - chat.updated_at > GAP:
            chat = Chat.objects.create(id=str(uuid.uuid4()), owner_id=row.owner_id, created_at=time, updated_at=time)
        chat.updated_at = time
        if not chat.title:
            chat.title = " ".join(str((row.result or {}).get("message") or "").split())[:80]
        chat.save()
        Batch.objects.filter(id=row.id).update(chat=chat)


class Migration(migrations.Migration):

    dependencies = [
        ("planner", "0004_observation_record"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="PlannerChat",
            fields=[
                ("id", models.CharField(max_length=36, primary_key=True, serialize=False)),
                ("title", models.CharField(blank=True, default="", max_length=80)),
                ("pinned", models.BooleanField(default=False)),
                ("conditions", models.JSONField(blank=True, null=True)),
                ("created_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("updated_at", models.DateTimeField(db_index=True, default=django.utils.timezone.now)),
                ("owner", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="asteria_chats",
                                            to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.AddField(
            model_name="plannerbatch",
            name="chat",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE,
                                    related_name="batches", to="planner.plannerchat"),
        ),
        migrations.RunPython(group_batches, migrations.RunPython.noop),
    ]
