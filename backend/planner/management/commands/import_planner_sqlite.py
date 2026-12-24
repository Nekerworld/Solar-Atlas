"""예전 8001 플래너 서버의 sqlite(planner_backend/data/planner.sqlite)를 Django DB로 옮긴다.

사용: backend 폴더에서 `python manage.py import_planner_sqlite [경로]`
- 원본은 읽기 전용으로 열고 바꾸지 않는다.
- 같은 id가 이미 있으면 건너뛴다. 여러 번 실행해도 된다.
- 예전 서버는 sqlite에 시간대 없는 시각을 저장하고 UTC로 해석했다. 여기서도 UTC로 읽는다.
"""
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from planner import models

DEFAULT = Path(settings.BASE_DIR).parent / "planner_backend" / "data" / "planner.sqlite"

# (예전 테이블, 모델, 날짜 칼럼, JSON 칼럼)
TABLES = [
    ("conversations", models.Conversation, ("created_at", "updated_at"), ()),
    ("messages", models.Message, ("created_at",), ()),
    ("observation_plans", models.ObservationPlan, ("start_at", "end_at", "created_at", "updated_at"), ()),
    ("execution_events", models.ExecutionEvent, ("created_at",), ()),
    ("processed_requests", models.ProcessedRequest, ("created_at",), ()),
    ("planner_batches", models.PlannerBatch, (), ("result",)),
    ("planner_runs", models.PlannerRun, (), ("input",)),
    ("planner_candidates", models.PlannerCandidate, (), ("evaluation", "series")),
    ("planner_schedules", models.PlannerSchedule, (), ()),
    ("planner_schedule_items", models.PlannerScheduleItem, (), ("snapshot",)),
]


def as_utc(value):
    if value in (None, ""):
        return None
    moment = datetime.fromisoformat(str(value).replace(" ", "T"))
    return moment.replace(tzinfo=timezone.utc) if moment.tzinfo is None else moment.astimezone(timezone.utc)


class Command(BaseCommand):
    help = "예전 플래너 sqlite의 대화·계획·로그·대시보드 기록을 Django DB로 옮긴다."

    def add_arguments(self, parser):
        parser.add_argument("path", nargs="?", default=str(DEFAULT))

    def handle(self, *args, **options):
        path = Path(options["path"])
        if not path.is_file():
            raise CommandError(f"파일이 없습니다: {path}")
        source = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
        source.row_factory = sqlite3.Row
        existing = {name for (name,) in source.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        with transaction.atomic():
            for table, model, dates, json_columns in TABLES:
                if table not in existing:
                    continue
                fields = {field.attname for field in model._meta.concrete_fields}
                key = model._meta.pk.attname
                known = set(model.objects.values_list(key, flat=True))
                rows = []
                for raw in source.execute(f"SELECT * FROM {table}"):
                    row = {column: raw[column] for column in raw.keys() if column in fields}
                    if row.get(key) in known:
                        continue
                    for column in dates:
                        if column in row:
                            row[column] = as_utc(row[column])
                    for column in json_columns:
                        if isinstance(row.get(column), str):
                            row[column] = json.loads(row[column])
                    rows.append(model(**row))
                model.objects.bulk_create(rows)
                self.stdout.write(f"{table}: {len(rows)}개 옮김")
        source.close()
