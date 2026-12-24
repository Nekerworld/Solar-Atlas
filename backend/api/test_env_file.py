import os
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient

from config import env_file


class WriteKeyTests(SimpleTestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.path = Path(self.dir.name) / ".env"

    def tearDown(self):
        self.dir.cleanup()

    @patch.dict(os.environ, {}, clear=False)
    def test_replaces_existing_line_and_keeps_others(self):
        self.path.write_text("DATA_S3_BUCKET=b\nGMS_KEY=\n# note\n", encoding="utf-8")
        env_file.write_key("GMS_KEY", "abc", self.path)
        self.assertEqual(self.path.read_text(encoding="utf-8"), "DATA_S3_BUCKET=b\nGMS_KEY=abc\n# note\n")
        self.assertEqual(os.environ["GMS_KEY"], "abc")

    @patch.dict(os.environ, {"JEV_KEY": "old"}, clear=False)
    def test_appends_missing_and_clears(self):
        env_file.write_key("JEV_KEY", "", self.path)
        self.assertEqual(self.path.read_text(encoding="utf-8"), "JEV_KEY=\n")
        self.assertNotIn("JEV_KEY", os.environ)


class SaveEnvKeyViewTests(SimpleTestCase):
    def setUp(self):
        self.client = APIClient(HTTP_ORIGIN="http://127.0.0.1:5173")

    @override_settings(DEBUG=False)
    def test_hidden_when_not_debug(self):
        response = self.client.post("/api/dev/env-key/", {"key": "gms", "value": "x"}, format="json")
        self.assertEqual(response.status_code, 404)

    @override_settings(DEBUG=True)
    def test_hidden_for_remote_address(self):
        response = self.client.post("/api/dev/env-key/", {"key": "gms", "value": "x"}, format="json",
                                    REMOTE_ADDR="10.0.0.5")
        self.assertEqual(response.status_code, 404)

    @override_settings(DEBUG=True)
    def test_rejects_unknown_key(self):
        response = self.client.post("/api/dev/env-key/", {"key": "secret", "value": "x"}, format="json")
        self.assertEqual(response.status_code, 400)

    @override_settings(DEBUG=True)
    @patch("config.env_file.write_key")
    def test_writes_mapped_name(self, write_key):
        response = self.client.post("/api/dev/env-key/", {"key": "embedding", "value": " k "}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("k", response.json().get("value", ""))
        write_key.assert_called_once_with("OPENAI_EMBEDDING_KEY", "k")

    @override_settings(DEBUG=True)
    @patch("config.env_file.write_key")
    def test_rejects_other_site_origin(self, write_key):
        response = self.client.post("/api/dev/env-key/", {"key": "gms", "value": "x"}, format="json",
                                    HTTP_ORIGIN="https://evil.example")
        self.assertEqual(response.status_code, 403)
        write_key.assert_not_called()

    @override_settings(DEBUG=True)
    @patch("config.env_file.write_key")
    def test_rejects_missing_origin(self, write_key):
        client = APIClient()
        response = client.post("/api/dev/env-key/", {"key": "gms", "value": "x"}, format="json")
        self.assertEqual(response.status_code, 403)
        write_key.assert_not_called()

    @override_settings(DEBUG=True)
    @patch("config.env_file.write_key")
    def test_rejects_form_post(self, write_key):
        response = self.client.post("/api/dev/env-key/", {"key": "gms", "value": "x"})
        self.assertEqual(response.status_code, 403)
        write_key.assert_not_called()
