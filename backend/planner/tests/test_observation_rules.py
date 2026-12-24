"""천체별 판정 기준, 장비 한계, 달빛, 그리고 계획의 주인을 확인한다."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import astronomy
import pytest
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken

from planner import views as dashboard
from planner.evaluator import evaluate_candidate
from planner.rules import RULES, equipment_check, moonlight, policy_for, rule_for, with_moonlight
from planner.targets import TARGETS

SITE = {"name": "서울", "latitude": 37.5665, "longitude": 126.978}
START = datetime(2027, 1, 20, 9, tzinfo=timezone.utc)
CLEAR = {"cloud_cover_pct": 5, "precipitation_probability_pct": 0}


def rows(target_id, altitude, sun, count=12, start=START, **extra):
    step = RULES[target_id]["step_minutes"]
    return [{"time": (start + timedelta(minutes=index * step)).isoformat(), "altitude_deg": altitude,
             "sun_altitude_deg": sun, "azimuth_deg": 180, **extra} for index in range(count)]


def hours(start=START, cloud=5):
    return [{"time": (start + timedelta(hours=index - 1)).isoformat(), **CLEAR, "cloud_cover_pct": cloud} for index in range(8)]


def real_samples(target_id, start, days):
    """astronomy-engine으로 계산한 서울의 실제 위치. 외부 API를 부르지 않는다."""
    body = astronomy.Body[target_id.capitalize()]
    observer = astronomy.Observer(SITE["latitude"], SITE["longitude"], 0)

    def altitude(which, time):
        equator = astronomy.Equator(which, time, observer, True, True)
        return astronomy.Horizon(time, observer, equator.ra, equator.dec, astronomy.Refraction.Airless)

    samples = []
    step = RULES[target_id]["step_minutes"]
    for index in range(days * 1440 // step):
        moment = start + timedelta(minutes=index * step)
        time = astronomy.Time.Parse(moment.strftime("%Y-%m-%dT%H:%M:%SZ"))
        point = altitude(body, time)
        samples.append({"time": moment.isoformat(), "altitude_deg": point.altitude, "azimuth_deg": point.azimuth,
                        "sun_altitude_deg": altitude(astronomy.Body.Sun, time).altitude})
    return samples


def test_every_supported_target_has_rules():
    supported = [target for target in TARGETS.values() if target.supported]
    assert set(RULES) == {target.target_id for target in supported if target.horizons_command}
    keys = set(RULES["moon"])
    assert all(set(rule_for(target.target_id)) == keys for target in supported)


@pytest.mark.parametrize("target_id,start", [
    ("mercury", datetime(2027, 2, 2, 3, tzinfo=timezone.utc)),   # 2027-02-03 저녁 최대이각 무렵
    ("venus", datetime(2027, 1, 3, 3, tzinfo=timezone.utc)),     # 2027-01-03 새벽 최대이각 무렵
])
def test_inner_planets_are_suitable_in_twilight(target_id, start):
    samples = real_samples(target_id, start, 1)
    assert evaluate_candidate({}, samples, None, None, {}, policy_for(target_id))["status"] == "SUITABLE"


def test_neptune_with_naked_eye_is_never_recommended():
    assert equipment_check("neptune", "naked_eye")["status"] == "no"
    assert equipment_check("neptune", "telescope") == {"status": "ok", "message": None}
    assert equipment_check("uranus", "naked_eye")["status"] == "hard"


def test_moonlight_lowers_faint_targets_more_than_bright_ones():
    bright_moon = {"moon_altitude_deg": 60, "moon_fraction": 1.0, "moon_separation_deg": 80}
    assert moonlight({**bright_moon, "moon_altitude_deg": -5}) == 0
    assert moonlight(bright_moon) > moonlight({**bright_moon, "moon_fraction": 0.5}) * 3
    drop = {}
    for target_id in ("jupiter", "neptune"):
        dark, lit = (evaluate_candidate({}, rows(target_id, 50, -30, **extra), hours(), None, {}, policy_for(target_id))
                     for extra in ({}, bright_moon))
        drop[target_id] = dark["best_observation"]["score"] - lit["best_observation"]["score"]
    assert 0 < drop["jupiter"] < 10 < drop["neptune"]


def test_moon_position_is_attached_to_samples():
    full_moon = datetime(2027, 1, 22, 15, tzinfo=timezone.utc)
    sample = with_moonlight(rows("jupiter", 40, -40, 1, full_moon), "jupiter", SITE["latitude"], SITE["longitude"])[0]
    assert sample["moon_fraction"] > 0.98 and sample["moon_altitude_deg"] > 50
    assert "moon_fraction" not in with_moonlight(rows("moon", 40, -40, 1), "moon", 37, 127)[0]


def test_cloudy_night_says_weather_is_the_reason():
    result = evaluate_candidate({}, rows("jupiter", 50, -30), hours(cloud=95), None, {}, policy_for("jupiter"))
    assert result["status"] == "UNSUITABLE" and result["weather_difficult"] is True
    low = evaluate_candidate({}, rows("jupiter", 3, -30), hours(cloud=95), None, {}, policy_for("jupiter"))
    assert "weather_difficult" not in low


def evaluate(client, monkeypatch, target_id="jupiter", equipment="naked_eye", minutes=120, cloud=5):
    seen = {}

    def ephemeris(target, lat, lon, elevation, start, end, step):
        seen["step"] = step
        count = int((end - start).total_seconds() // 60 // step) + 1
        return {"ok": True, "data": {"samples": rows(target, 50, -30, count, start)}}

    def weather(lat, lon, start, end):
        seen["weather"] = (start, end)
        return {"ok": True, "data": {"hours": hours(start + timedelta(hours=1), cloud)}}

    monkeypatch.setattr(dashboard, "get_ephemeris", ephemeris)
    monkeypatch.setattr(dashboard, "get_weather", weather)
    start = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(days=1)
    end = start + timedelta(minutes=minutes)
    response = client.post("/v2/runs", json={"site": SITE, "target_ids": [target_id], "equipment": equipment,
                                              "start": start.isoformat(), "end": end.isoformat()})
    assert response.status_code == 200, response.text
    seen["span"] = (start, end)
    return response.json()["items"][0], seen


def test_run_uses_target_step_and_reports_equipment(planner_client, monkeypatch):
    item, seen = evaluate(planner_client, monkeypatch, "venus", minutes=30)
    assert item["status"] == "SUITABLE" and seen["step"] == 10
    assert seen["weather"] == (seen["span"][0] - timedelta(hours=1), seen["span"][1] + timedelta(hours=1))
    assert item["unverified_metrics"] == ["light_pollution", "horizon_obstruction", "access"]
    blocked, _ = evaluate(planner_client, monkeypatch, "neptune")
    assert blocked["status"] == "UNSUITABLE" and blocked["observation_start"] is None and blocked["visible_windows"] == []
    assert "맨눈" in blocked["equipment_check"]["message"]


def test_recommendation_refuses_equipment_that_cannot_see_target(planner_client):
    start = datetime.now(timezone.utc) + timedelta(days=1)
    response = planner_client.post("/v2/recommendation", json={
        "site": SITE, "target_ids": ["neptune"], "transport": "driving",
        "start": start.isoformat(), "end": (start + timedelta(hours=3)).isoformat()})
    assert response.status_code == 422 and "맨눈" in response.json()["detail"]


def sign_in(client, name):
    user = get_user_model().objects.create_user(name, password="pw-not-real-123")
    client.client.defaults["HTTP_AUTHORIZATION"] = f"Bearer {AccessToken.for_user(user)}"
    return user


def test_plans_belong_to_the_account_or_browser_that_saved_them(monkeypatch):
    alice, bob, guest = (dashboard_client() for _ in range(3))
    sign_in(alice, "alice")
    sign_in(bob, "bob")
    body = {"target_id": "jupiter", "place_name": "마당", "latitude": 37, "longitude": 127, "status": "UNVERIFIED",
            "start_at": "2027-01-20T11:00:00Z", "end_at": "2027-01-20T13:00:00Z"}
    ids = {}
    for name, client in (("alice", alice), ("guest", guest)):
        candidate, _ = evaluate(client, monkeypatch)
        saved = client.post("/v2/schedules", json={"title": "목성 관측", "candidate_ids": [candidate["id"]]})
        manual = client.post("/plans", json=body)
        ids[name] = [saved.json()["id"], manual.json()["plan"]["id"]]
    listed = lambda client, known=(): [row["id"] for row in client.get("/v2/schedules", params={"ids": ",".join(known)}).json()["items"]]
    everything = ids["alice"] + ids["guest"]
    assert listed(alice, everything) == ids["alice"]
    assert listed(bob, everything) == []
    assert listed(guest, everything) == ids["guest"]
    assert listed(guest) == []

    for identifier in ids["alice"]:
        for stranger in (bob, guest):
            path = f"/v2/schedules/{identifier}"
            assert stranger.patch(path, json={"title": "x"}).status_code == 404
            assert stranger.delete(path).status_code == 404
            assert stranger.get(path + "/ics").status_code == 404
            assert stranger.post(path + "/recheck").status_code == 404
    assert bob.get(f"/plans/{ids['alice'][1]}").status_code == 404
    assert bob.delete(f"/plans/{ids['alice'][1]}").status_code == 404

    for identifier in ids["alice"]:
        path = f"/v2/schedules/{identifier}"
        assert alice.patch(path, json={"title": "  "}).status_code == 422
        assert alice.patch(path, json={"title": " 가족과 목성 "}).json()["title"] == "가족과 목성"
        assert "BEGIN:VEVENT" in alice.get(path + "/ics").text
        assert alice.delete(path).status_code == 204
    assert listed(alice) == []


def test_logs_belong_to_the_conversation_owner():
    alice, bob = dashboard_client(), dashboard_client()
    sign_in(alice, "alice")
    sign_in(bob, "bob")
    session = alice.post("/conversations").json()["id"]
    assert alice.post(f"/conversations/{session}/messages", json={"text": "이 플래너 어떻게 써?", "request_id": str(uuid4())}).status_code == 200
    assert alice.get("/logs/sessions").json()["sessions"] == [session]
    assert bob.get("/logs/sessions").json()["sessions"] == []
    assert bob.get(f"/logs/sessions/{session}").status_code == 404
    assert bob.delete(f"/logs/sessions/{session}").status_code == 404
    assert bob.get(f"/conversations/{session}/events").status_code == 404


def dashboard_client():
    from planner.tests.conftest import PlannerClient
    return PlannerClient()
