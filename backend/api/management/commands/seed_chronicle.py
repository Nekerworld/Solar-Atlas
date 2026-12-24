import hashlib
import json
from pathlib import Path
import subprocess

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from api.models import ChronicleCatalogVersion, ChronicleChapter, ChronicleMission


SOURCE = Path(__file__).resolve().parents[4] / "frontend/src/data/chronicle/history.js"


class Command(BaseCommand):
    help = "Import the Chronicle authoring catalog into the application database."

    def add_arguments(self, parser):
        parser.add_argument("--node", default="node")

    def handle(self, *args, **options):
        try:
            result = subprocess.run(
                [options["node"], "--input-type=module", "-e",
                 "const source = await import(process.argv[1]); process.stdout.write(JSON.stringify(source));",
                 SOURCE.as_uri()],
                capture_output=True, check=True, timeout=30,
            )
            catalog = json.loads(result.stdout)
        except (OSError, subprocess.SubprocessError, ValueError) as error:
            raise CommandError(f"Could not read Chronicle source: {error}") from error

        digest = hashlib.sha256(result.stdout).hexdigest()
        records = catalog["missions"]
        if not records:
            raise CommandError("Chronicle source contains no missions.")

        with transaction.atomic():
            if ChronicleCatalogVersion.objects.filter(key="missions", digest=digest).exists():
                self.stdout.write("Chronicle catalog is up to date.")
                return

            missions, chapters = [], []
            for position, record in enumerate(records):
                mission_id = record["id"]
                stage = record.get("stage")
                missions.append(ChronicleMission(
                    id=mission_id, timeline_date=record["timelineDate"], position=position,
                    metadata={key: value for key, value in record.items() if key != "stage"},
                    stage=None if stage is None else {key: value for key, value in stage.items() if key != "chapters"},
                ))
                for chapter_position, chapter in enumerate((stage or {}).get("chapters", [])):
                    chapters.append(ChronicleChapter(
                        mission_id=mission_id, chapter_id=chapter["id"], position=chapter_position, data=chapter,
                    ))

            ChronicleMission.objects.all().delete()
            ChronicleMission.objects.bulk_create(missions)
            ChronicleChapter.objects.bulk_create(chapters)
            ChronicleCatalogVersion.objects.update_or_create(key="missions", defaults={
                "digest": digest, "countries": catalog["missionCountries"],
            })
        self.stdout.write(self.style.SUCCESS(f"Imported {len(missions)} missions and {len(chapters)} chapters."))
