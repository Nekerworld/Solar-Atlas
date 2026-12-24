from pathlib import Path

from django.core import serializers
from django.core.management.base import BaseCommand

from api.models import ChronicleCatalogVersion, ChronicleChapter, ChronicleMission

FIXTURE = Path(__file__).resolve().parents[2] / "fixtures" / "chronicle_missions.json"


class Command(BaseCommand):
    """크로니클 임무·챕터를 loaddata용 fixture로 내보낸다. seed_chronicle로 DB를 갱신한 뒤 실행한다.

    불러오기: python manage.py loaddata chronicle_missions
    """
    help = "Export Chronicle missions and chapters to api/fixtures/chronicle_missions.json"

    def handle(self, *args, **options):
        rows = [*ChronicleCatalogVersion.objects.all(),
                *ChronicleMission.objects.order_by("position"),
                *ChronicleChapter.objects.order_by("mission_id", "position")]
        FIXTURE.parent.mkdir(exist_ok=True)
        FIXTURE.write_text(serializers.serialize("json", rows, indent=1, ensure_ascii=False), encoding="utf-8")
        self.stdout.write(f"Wrote {len(rows)} objects to {FIXTURE.name}")
