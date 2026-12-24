"""배포용 큰 데이터(Chroma 색인, 도감 DB)를 비공개 저장소(S3 호환: Cloudflare R2 등)에 올리고 서버에서 받는다.

Git에 넣지 않는(또는 Git LFS라 Railway가 받지 못하는) 파일만 다룬다.

  # 로컬: 묶어서 올리고 deploy/data-manifest.json을 갱신한다(이 파일만 커밋한다)
  python manage.py deploy_data upload
  # 서버(Railway 시작 시): manifest에 적힌 버전이 데이터 폴더에 없을 때만 받아서 푼다
  python manage.py deploy_data fetch

저장소 접속 정보는 환경 변수로만 받는다.
  DATA_S3_ENDPOINT        예: https://<account-id>.r2.cloudflarestorage.com
  DATA_S3_BUCKET          비공개 버킷 이름
  DATA_S3_ACCESS_KEY_ID / DATA_S3_SECRET_ACCESS_KEY
  DATA_S3_PREFIX          (선택) 버킷 안 경로, 기본 deploy-data/
받을 위치는 SOLAR_DATA_DIR(Railway Volume)이다. --source <폴더>를 주면 S3 대신 로컬 폴더에서 읽는다(시험용).
"""
import gzip
import hashlib
import json
import os
import shutil
import tarfile
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

REPO = Path(settings.BASE_DIR).parent
MANIFEST = REPO / "deploy" / "data-manifest.json"
STATE_FILE = ".deploy-data.json"
# name: (로컬 원본, 형식). dir은 tar.gz, file은 gz로 묶는다. 데이터 폴더 안의 이름은 name 그대로다.
ITEMS = {
    "chroma_db": (Path(settings.BASE_DIR) / "chroma_db", "dir"),
    "codex.sqlite3": (REPO / "catalog" / "codex" / "codex.sqlite3", "file"),
}
CHUNK = 1024 * 1024


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as file:
        while block := file.read(CHUNK):
            digest.update(block)
    return digest.hexdigest()


class Store:
    """S3 호환 저장소 또는 시험용 로컬 폴더."""

    def __init__(self, source=None):
        self.source = Path(source) if source else None
        if self.source:
            return
        names = ("DATA_S3_ENDPOINT", "DATA_S3_BUCKET", "DATA_S3_ACCESS_KEY_ID", "DATA_S3_SECRET_ACCESS_KEY")
        missing = [name for name in names if not os.getenv(name)]
        if missing:
            raise CommandError("저장소 환경 변수가 없습니다: " + ", ".join(missing))
        import boto3

        self.bucket = os.environ["DATA_S3_BUCKET"]
        self.prefix = os.getenv("DATA_S3_PREFIX", "deploy-data/").lstrip("/")
        self.client = boto3.client(
            "s3", endpoint_url=os.environ["DATA_S3_ENDPOINT"], region_name=os.getenv("DATA_S3_REGION", "auto"),
            aws_access_key_id=os.environ["DATA_S3_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["DATA_S3_SECRET_ACCESS_KEY"],
        )

    def put(self, local, key):
        if self.source:
            self.source.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(local, self.source / key)
        else:
            self.client.upload_file(str(local), self.bucket, self.prefix + key)

    def get(self, key, local):
        if self.source:
            shutil.copyfile(self.source / key, local)
        else:
            self.client.download_file(self.bucket, self.prefix + key, str(local))


class Command(BaseCommand):
    help = "Upload large deploy data to private object storage, or fetch it into SOLAR_DATA_DIR."

    def add_arguments(self, parser):
        parser.add_argument("action", choices=["upload", "fetch"])
        parser.add_argument("--source", help="S3 대신 쓸 로컬 폴더(시험용)")
        parser.add_argument("--data-dir", help="받을 폴더. 기본은 SOLAR_DATA_DIR")
        parser.add_argument("--only", action="append", choices=sorted(ITEMS), help="일부 항목만 올리거나 받는다")
        parser.add_argument("--manifest", default=str(MANIFEST), help="manifest 경로(시험용)")

    def handle(self, *args, **options):
        self.manifest = Path(options["manifest"])
        store = Store(options["source"])
        if options["action"] == "upload":
            self.upload(store, options["only"] or list(ITEMS))
        else:
            target = options["data_dir"] or settings.SOLAR_DATA_DIR
            if not target:
                raise CommandError("SOLAR_DATA_DIR(또는 --data-dir)가 필요합니다.")
            self.fetch(store, Path(target), options["only"])

    def upload(self, store, names):
        manifest = json.loads(self.manifest.read_text(encoding="utf-8")) if self.manifest.is_file() else {"items": {}}
        with tempfile.TemporaryDirectory() as tmp:
            for name in names:
                source, kind = ITEMS[name]
                if not source.exists():
                    raise CommandError(f"원본이 없습니다: {source}")
                if kind == "file" and source.stat().st_size < 1024 and source.read_bytes().startswith(b"version https://git-lfs"):
                    raise CommandError(f"{source}가 Git LFS 포인터입니다. git lfs pull 후 다시 실행하세요.")
                extension = "tar.gz" if kind == "dir" else "gz"
                archive = Path(tmp) / f"{name}.{extension}"
                self.stdout.write(f"{name}: 묶는 중…")
                if kind == "dir":
                    with tarfile.open(archive, "w:gz", compresslevel=6) as tar:
                        tar.add(source, arcname=name)
                else:
                    with open(source, "rb") as src, gzip.open(archive, "wb", compresslevel=6) as dst:
                        shutil.copyfileobj(src, dst, CHUNK)
                digest = sha256(archive)
                key = f"{name}-{digest[:16]}.{extension}"
                self.stdout.write(f"{name}: {archive.stat().st_size / 1048576:.1f}MB 올리는 중 -> {key}")
                store.put(archive, key)
                manifest["items"][name] = {"key": key, "sha256": digest, "kind": kind, "bytes": archive.stat().st_size}
        manifest["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        self.manifest.parent.mkdir(parents=True, exist_ok=True)
        self.manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(f"완료. {self.manifest}를 커밋하세요."))

    def fetch(self, store, target, only=None):
        if not self.manifest.is_file():
            raise CommandError(f"{self.manifest}가 없습니다. 먼저 deploy_data upload를 실행하세요.")
        manifest = json.loads(self.manifest.read_text(encoding="utf-8"))
        target.mkdir(parents=True, exist_ok=True)
        (target / "media").mkdir(exist_ok=True)
        state_path = target / STATE_FILE
        state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.is_file() else {}
        for name, item in manifest["items"].items():
            if only and name not in only:
                continue
            final = target / name
            if state.get(name) == item["sha256"] and final.exists():
                self.stdout.write(f"{name}: 최신({item['sha256'][:12]})")
                continue
            self.stdout.write(f"{name}: {item['bytes'] / 1048576:.1f}MB 받는 중…")
            with tempfile.TemporaryDirectory(dir=target) as tmp:
                archive = Path(tmp) / item["key"]
                store.get(item["key"], archive)
                if sha256(archive) != item["sha256"]:
                    raise CommandError(f"{name}: 받은 파일의 해시가 manifest와 다릅니다.")
                staged = Path(tmp) / "out"
                staged.mkdir()
                if item["kind"] == "dir":
                    with tarfile.open(archive, "r:gz") as tar:
                        tar.extractall(staged, filter="data")
                    unpacked = staged / name
                else:
                    unpacked = staged / name
                    with gzip.open(archive, "rb") as src, open(unpacked, "wb") as dst:
                        shutil.copyfileobj(src, dst, CHUNK)
                # 새 파일을 다 푼 뒤에 바꿔 끼운다. 도중에 실패하면 기존 데이터가 그대로 남는다.
                old = Path(tmp) / "old"
                if final.exists():
                    final.rename(old)
                unpacked.rename(final)
            state[name] = item["sha256"]
            state_path.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
            self.stdout.write(self.style.SUCCESS(f"{name}: 준비 완료"))
