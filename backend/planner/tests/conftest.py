"""플래너 테스트용 Django 환경. pytest 픽스처(monkeypatch 등)를 그대로 쓰려고 Django 테스트 러너 대신 pytest로 돌린다.

- 세션 시작 때 테스트 DB를 만들고(마이그레이션 적용), 끝나면 지운다.
- 테스트마다 트랜잭션을 열고 끝나면 되돌린다.
- client는 예전 FastAPI TestClient처럼 post(json=…)를 받는다. 경로는 /api/planner 뒤만 적는다.
"""
import json as jsonlib
import os

import django
import pytest

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.db import connection, transaction  # noqa: E402
from django.test import Client  # noqa: E402
from django.test.utils import setup_test_environment, teardown_test_environment  # noqa: E402

PREFIX = "/api/planner"


@pytest.fixture(scope="session", autouse=True)
def django_test_database():
    setup_test_environment()
    old_name = connection.settings_dict["NAME"]
    connection.creation.create_test_db(verbosity=0, autoclobber=True, serialize=False)
    yield
    connection.creation.destroy_test_db(old_name, verbosity=0)
    teardown_test_environment()


@pytest.fixture(autouse=True)
def rollback_each_test(django_test_database):
    with transaction.atomic():
        yield
        transaction.set_rollback(True)


class PlannerClient:
    def __init__(self):
        self.client = Client()

    def _send(self, method, path, json=None, **params):
        url = PREFIX + path
        if json is None:
            response = getattr(self.client, method)(url, **params)
        else:
            response = getattr(self.client, method)(url, jsonlib.dumps(json), content_type="application/json")
        response.text = response.content.decode("utf-8") if not response.streaming else ""
        return response

    def get(self, path, params=None):
        return self._send("get", path, data=params) if params else self._send("get", path)

    def post(self, path, json=None):
        return self._send("post", path, json=json)

    def patch(self, path, json=None):
        return self._send("patch", path, json=json)

    def delete(self, path):
        return self._send("delete", path)


@pytest.fixture()
def planner_client():
    return PlannerClient()
