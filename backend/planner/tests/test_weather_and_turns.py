"""예보 엔드포인트와 '이전 대화'에 남기는 질문."""
from datetime import datetime, timedelta, timezone
from importlib import import_module
from uuid import uuid4

from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework_simplejwt.tokens import AccessToken

from planner import views
from planner.models import PlannerBatch, PlannerChat
from planner.tests.conftest import PlannerClient

RANGE = {"start": "2026-12-23T09:00:00Z", "end": "2026-12-23T22:00:00Z"}


def test_weather_rounds_place_and_caches(monkeypatch):
    cache.clear()
    calls = []
    hours = [{"time": "2026-12-23T19:00:00+09:00", "cloud_cover_pct": 10, "precipitation_probability_pct": 0, "precipitation_mm": 0}]
    monkeypatch.setattr(views, "get_weather", lambda *args: calls.append(args) or {"ok": True, "data": {"hours": hours}})
    client = PlannerClient()
    for latitude in (37.5665, 37.5702):
        body = client.get("/v2/weather", params={"latitude": latitude, "longitude": 126.978, **RANGE}).json()
        assert body == {"available": True, "hours": hours}
    assert len(calls) == 1
    assert calls[0][:2] == (37.57, 126.98)


def test_weather_without_forecast_is_not_an_error(monkeypatch):
    cache.clear()
    monkeypatch.setattr(views, "get_weather", lambda *_: {"ok": False, "error": {"code": "FORECAST_UNAVAILABLE"}})
    response = PlannerClient().get("/v2/weather", params={"latitude": 10, "longitude": 10, **RANGE})
    assert response.status_code == 200
    assert response.json() == {"available": False, "hours": []}


def test_weather_rejects_bad_input():
    client = PlannerClient()
    good = {"latitude": 10, "longitude": 10, **RANGE}
    for bad in ({"latitude": 91}, {"latitude": "nan"}, {"longitude": "x"}, {"start": RANGE["end"], "end": RANGE["start"]},
                {"start": "2026-12-23T09:00:00"}, {"end": "2027-01-23T09:00:00Z"}):
        assert client.get("/v2/weather", params={**good, **bad}).status_code == 422, bad


def test_question_is_kept_only_for_accounts(monkeypatch):
    monkeypatch.setattr(views.asteria_turn, "interpret", lambda *_: {"mode": "standard", "summary": "네"})
    guest, member = PlannerClient(), PlannerClient()
    user = get_user_model().objects.create_user("night-owl", password="pw-not-real-123")
    member.client.defaults["HTTP_AUTHORIZATION"] = f"Bearer {AccessToken.for_user(user)}"
    for client, kept in ((guest, None), (member, "목성 보고 싶어")):
        key = str(uuid4())
        response = client.post("/v2/asteria/turns", json={"id": key, "message": "목성 보고 싶어"})
        assert response.status_code == 200, response.text
        assert response.json()["created_at"]
        assert PlannerBatch.objects.get(id=key).result.get("message") == kept


def signed_in(name):
    client = PlannerClient()
    user = get_user_model().objects.create_user(name, password="pw-not-real-123")
    client.client.defaults["HTTP_AUTHORIZATION"] = f"Bearer {AccessToken.for_user(user)}"
    return client, user


def ask(client, message, **extra):
    response = client.post("/v2/asteria/turns", json={"id": str(uuid4()), "message": message, **extra})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_chats_keep_turns_apart_and_belong_to_one_account(monkeypatch):
    monkeypatch.setattr(views.asteria_turn, "interpret", lambda *_: {"mode": "standard", "summary": "확인했어요."})
    (alice, _), (bob, _) = signed_in("alice"), signed_in("bob")
    first, second = str(uuid4()), str(uuid4())
    # 두 대화를 번갈아 써도 30분 안에 있다고 섞이지 않는다.
    a1, b1, a2 = (ask(alice, "목성  보고 싶어", chat_id=first), ask(alice, "토성은 어때", chat_id=second),
                  ask(alice, "내일", chat_id=first))
    listed = alice.get("/v2/asteria/chats").json()
    assert [(item["id"], item["title"]) for item in listed["items"]] == [(first, "목성 보고 싶어"), (second, "토성은 어때")]
    assert listed["has_more"] is False
    opened = alice.get(f"/v2/asteria/chats/{first}").json()
    assert [turn["id"] for turn in opened["turns"]] == [a1, a2] and opened["conditions"] is None
    # 고정한 대화가 먼저 오고, 질문과 답에서도 찾는다.
    assert alice.patch(f"/v2/asteria/chats/{second}", json={"pinned": True, "title": " 고리 "}).json()["title"] == "고리"
    assert [item["id"] for item in alice.get("/v2/asteria/chats").json()["items"]] == [second, first]
    for query, found in (("토성", [second]), ("내일", [first]), ("확인", [second, first]), ("화성", [])):
        assert [item["id"] for item in alice.get("/v2/asteria/chats", params={"q": query}).json()["items"]] == found, query
    # 다른 계정과 비로그인 브라우저에는 없는 대화다.
    guest = PlannerClient()
    for other in (bob, guest):
        assert other.get("/v2/asteria/chats").json()["items"] == []
        assert other.get(f"/v2/asteria/chats/{first}").status_code == 404
        assert other.patch(f"/v2/asteria/chats/{first}", json={"pinned": True}).status_code == 404
        assert other.delete(f"/v2/asteria/chats/{first}").status_code == 404
        assert other.post("/v2/asteria/turns", json={"id": str(uuid4()), "message": "끼어들기", "chat_id": first}).status_code == 404
    assert alice.delete(f"/v2/asteria/chats/{first}").status_code == 204
    assert set(PlannerBatch.objects.values_list("id", flat=True)) == {b1}
    # 마지막 질문을 지우면 빈 대화도 남기지 않는다.
    assert alice.delete(f"/v2/asteria/batches/{b1}").status_code == 204
    assert alice.get("/v2/asteria/chats").json()["items"] == []


def test_chat_conditions_are_saved_with_coarse_location(monkeypatch):
    monkeypatch.setattr(views.asteria_turn, "interpret", lambda *_: {"mode": "standard", "summary": "네"})
    client, _ = signed_in("alice")
    chat = str(uuid4())
    ask(client, "목성", chat_id=chat)
    conditions = {"target_id": "jupiter", "site": {"name": "집", "latitude": 37.56789, "longitude": 126.98765},
                  "date": "2026-12-24", "equipment": "telescope", "date_confirmed": True}
    saved = client.patch(f"/v2/asteria/chats/{chat}", json={"conditions": conditions})
    assert saved.status_code == 200, saved.text
    opened = client.get(f"/v2/asteria/chats/{chat}").json()
    assert opened["conditions"]["site"] == {"name": "집", "latitude": 37.57, "longitude": 126.99}
    assert opened["conditions"]["equipment"] == "telescope" and opened["title"] == "목성"
    for bad in ({}, {"title": "  "}, {"conditions": {"equipment": "눈"}}, {"title": "가" * 81}):
        assert client.patch(f"/v2/asteria/chats/{chat}", json=bad).status_code == 422, bad


def test_turns_without_chat_id_still_work(monkeypatch):
    monkeypatch.setattr(views.asteria_turn, "interpret", lambda *_: {"mode": "standard", "summary": "네"})
    client, _ = signed_in("alice")
    ask(client, "목성")
    ask(client, "내일")
    PlannerChat.objects.update(updated_at=datetime.now(timezone.utc) - timedelta(minutes=31))
    ask(client, "토성")
    assert [item["title"] for item in client.get("/v2/asteria/chats").json()["items"]] == ["토성", "목성"]
    ask(PlannerClient(), "비로그인", chat_id=str(uuid4()))
    assert PlannerChat.objects.count() == 2


def test_old_questions_are_grouped_into_chats():
    (_, alice), (_, bob) = signed_in("alice"), signed_in("bob")
    def old(owner, minute, message=None):
        return PlannerBatch.objects.create(id=str(uuid4()), state="completed", owner=owner, result={"message": message} if message else None,
                                           created_at=f"2026-12-20T{10 + minute // 60}:{minute % 60:02}:00+00:00")
    rows = [old(alice, 0), old(alice, 29, "목성"), old(alice, 60, "토성"), old(bob, 5, "화성"), old(None, 6)]
    import_module("planner.migrations.0005_planner_chat").group_batches(apps, None)
    for row in rows:
        row.refresh_from_db()
    assert rows[0].chat_id == rows[1].chat_id != rows[2].chat_id
    assert [row.chat and row.chat.title for row in rows] == ["목성", "목성", "토성", "화성", None]
