import json
import tempfile
from io import StringIO
from pathlib import Path
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase

from api.management.commands import deploy_data


class DeployDataTests(SimpleTestCase):
    """큰 배포 데이터를 저장소(여기서는 로컬 폴더)에 올리고 데이터 폴더로 받는 왕복."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        index = self.tmp / "src" / "chroma_db"
        (index / "segment").mkdir(parents=True)
        (index / "chroma.sqlite3").write_bytes(b"index-v1")
        (index / "segment" / "data.bin").write_bytes(b"\0" * 2048)
        codex = self.tmp / "src" / "codex.sqlite3"
        codex.write_bytes(b"SQLite format 3\0" + b"x" * 4096)
        items = {"chroma_db": (index, "dir"), "codex.sqlite3": (codex, "file")}
        patcher = mock.patch.object(deploy_data, "ITEMS", items)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.store = self.tmp / "store"
        self.manifest = self.tmp / "manifest.json"
        self.data = self.tmp / "data"

    def run_command(self, *args):
        out = StringIO()
        call_command("deploy_data", *args, "--source", str(self.store), "--manifest", str(self.manifest), stdout=out)
        return out.getvalue()

    def test_upload_then_fetch_restores_files_and_skips_when_current(self):
        self.run_command("upload")
        manifest = json.loads(self.manifest.read_text(encoding="utf-8"))
        self.assertEqual(set(manifest["items"]), {"chroma_db", "codex.sqlite3"})

        self.run_command("fetch", "--data-dir", str(self.data))
        self.assertEqual((self.data / "chroma_db" / "chroma.sqlite3").read_bytes(), b"index-v1")
        self.assertEqual((self.data / "chroma_db" / "segment" / "data.bin").stat().st_size, 2048)
        self.assertTrue((self.data / "codex.sqlite3").read_bytes().startswith(b"SQLite format 3"))
        self.assertTrue((self.data / "media").is_dir())

        self.assertIn("최신", self.run_command("fetch", "--data-dir", str(self.data)))

    def test_new_version_replaces_old_data(self):
        self.run_command("upload")
        self.run_command("fetch", "--data-dir", str(self.data))
        (deploy_data.ITEMS["chroma_db"][0] / "chroma.sqlite3").write_bytes(b"index-v2")
        self.run_command("upload", "--only", "chroma_db")
        self.run_command("fetch", "--data-dir", str(self.data))
        self.assertEqual((self.data / "chroma_db" / "chroma.sqlite3").read_bytes(), b"index-v2")

    def test_corrupted_download_keeps_existing_data(self):
        self.run_command("upload")
        self.run_command("fetch", "--data-dir", str(self.data))
        manifest = json.loads(self.manifest.read_text(encoding="utf-8"))
        manifest["items"]["chroma_db"]["sha256"] = "0" * 64
        self.manifest.write_text(json.dumps(manifest), encoding="utf-8")
        with self.assertRaises(CommandError):
            self.run_command("fetch", "--data-dir", str(self.data))
        self.assertEqual((self.data / "chroma_db" / "chroma.sqlite3").read_bytes(), b"index-v1")

    def test_refuses_git_lfs_pointer(self):
        deploy_data.ITEMS["codex.sqlite3"][0].write_text("version https://git-lfs.github.com/spec/v1\noid sha256:x\n")
        with self.assertRaises(CommandError):
            self.run_command("upload", "--only", "codex.sqlite3")
