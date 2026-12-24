import hashlib
import json
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from api.models import AtlasCatalogRow, AtlasSeedVersion

ROOT = Path(__file__).resolve().parents[4]
SEED = ROOT / "catalog" / "sqlite"
SNAPSHOT = SEED / "atlas.sqlite3"
KINDS = ("clusters", "exoplanets", "compact", "surface")


class Command(BaseCommand):
    help = "Import the versioned catalog database. Use --rebuild-snapshot after editing catalog JSON."

    def add_arguments(self, parser):
        parser.add_argument("--rebuild-snapshot", action="store_true")

    def handle(self, *args, **options):
        if options["rebuild_snapshot"]:
            self.rebuild_snapshot()
            return
        self.import_snapshot()

    def rebuild_snapshot(self):
        with tempfile.TemporaryDirectory(dir=SEED) as directory:
            output = Path(directory) / SNAPSHOT.name
            with closing(sqlite3.connect(output)) as db, db:
                db.executescript("""
                    CREATE TABLE versions (kind TEXT PRIMARY KEY, digest TEXT NOT NULL);
                    CREATE TABLE rows (
                        kind TEXT NOT NULL,
                        group_name TEXT NOT NULL,
                        position INTEGER NOT NULL,
                        payload TEXT NOT NULL,
                        PRIMARY KEY (kind, position)
                    );
                """)
                for kind in KINDS:
                    content = (SEED / f"{kind}.json").read_bytes()
                    records = json.loads(content)
                    db.execute("INSERT INTO versions VALUES (?, ?)", (kind, hashlib.sha256(content).hexdigest()))
                    db.executemany("INSERT INTO rows VALUES (?, ?, ?, ?)", (
                        (kind, group, index, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
                        for index, (group, payload) in enumerate(records)
                    ))
            output.replace(SNAPSHOT)
        self.stdout.write(f"Built {SNAPSHOT.relative_to(ROOT)}")

    @transaction.atomic
    def import_snapshot(self):
        if not SNAPSHOT.is_file():
            raise CommandError(f"Missing catalog database: {SNAPSHOT.relative_to(ROOT)}")
        with closing(sqlite3.connect(f"{SNAPSHOT.as_uri()}?mode=ro", uri=True)) as db:
            versions = dict(db.execute("SELECT kind, digest FROM versions"))
            for kind in KINDS:
                digest = versions[kind]
                if AtlasSeedVersion.objects.filter(kind=kind, digest=digest).exists():
                    continue
                rows = db.execute(
                    "SELECT group_name, position, payload FROM rows WHERE kind = ? ORDER BY position", (kind,)
                )
                AtlasCatalogRow.objects.filter(kind=kind).delete()
                records = [
                    AtlasCatalogRow(kind=kind, group=group, position=position, payload=json.loads(payload))
                    for group, position, payload in rows
                ]
                AtlasCatalogRow.objects.bulk_create(records, batch_size=250)
                AtlasSeedVersion.objects.update_or_create(kind=kind, defaults={"digest": digest})
                self.stdout.write(f"{kind}: {len(records)} records")
