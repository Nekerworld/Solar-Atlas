"""별자리·유성우 대상, 관측 코스, 관측지 비교를 확인한다. 외부 API는 부르지 않는다."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from planner import asteria_turn
from planner import views as dashboard
from planner.course import plan_course, slot_evaluation
from planner.evaluator import evaluate_candidate
from planner.rules import equipment_check, policy_for
from planner.targets import TARGETS, resolve_target
from planner.tools import night_lights
from planner.tools.horizons import get_ephemeris

SEOUL = {"name": "서울", "latitude": 37.5665, "longitude": 126.978}
NIGHT = datetime(2027, 1, 20, 9, tzinfo=timezone.utc)  # 한국 시각 18시
ROOT = Path(__file__).resolve().parents[3]


def test_client_and_server_share_the_same_sky_targets():
    server = (ROOT / "backend/planner/sky_targets.json").read_text(encoding="utf-8")
    client = (ROOT / "frontend/src/planner/skyTargets.json").read_text(encoding="utf-8")
    assert json.loads(server) == json.loads(client)


@pytest.mark.parametrize("name,target_id", [("오리온", "con:Orion"), ("북두칠성", "con:Ursa Major"), ("Bootes", "con:Boötes"), ("사자자리", "con:Leo")])
def test_constellations_resolve_by_common_names(name, target_id):
    assert resolve_target(name).target_id == target_id


def test_orion_crosses_the_south_on_a_winter_night_without_horizons(monkeypatch):
    monkeypatch.setattr("planner.tools.horizons._query", lambda *_: pytest.fail("Horizons를 부르면 안 된다"))
    result = get_ephemeris("con:Orion", SEOUL["latitude"], SEOUL["longitude"], 0, NIGHT, NIGHT + timedelta(hours=12), 15)
    top = max(result["data"]["samples"], key=lambda row: row["altitude_deg"])
    # 남중 고도는 90 - 위도 + 적위
    assert top["altitude_deg"] == pytest.approx(90 - 37.57 + TARGETS["con:Orion"].dec_deg, abs=.3)
    assert top["azimuth_deg"] == pytest.approx(180, abs=5)
    assert evaluate_candidate({}, result["data"]["samples"], None, None, {}, policy_for("con:Orion"))["status"] == "SUITABLE"


def test_wide_targets_discourage_narrow_equipment():
    assert equipment_check("con:Leo", "naked_eye") == {"status": "ok", "message": None}
    assert equipment_check("con:Leo", "telescope")["status"] == "hard"
    assert equipment_check("met:geminids", "binocular")["status"] == "hard"


def test_chat_offers_constellations_but_not_meteor_showers(monkeypatch):
    seen = {}
    monkeypatch.setattr(asteria_turn.asteria_batch, "interpretation_request", lambda message, context, today: seen.update(context) or {})
    monkeypatch.setattr(asteria_turn.asteria_batch, "remote", lambda *_, **__: {})
    monkeypatch.setattr(asteria_turn.asteria_batch, "parse_interpretation", lambda _: {"summary": "확인했어요.", "target_id": "con:Orion"})
    from planner.schemas import LiveTurn
    body = LiveTurn(id="7f1f77c6-1f10-4a53-a0b7-0a4f1f6c4f4e", message="오리온자리 보고 싶어")
    result = asteria_turn.interpret(body, None, "2027-01-20")
    assert result["target_id"] == "con:Orion" and result["follow_up"]["field"] != "target"
    assert "con:Orion" in seen["supported_targets"] and "jupiter" in seen["supported_targets"]
    assert not any(key.startswith("met:") for key in seen["supported_targets"])


# ── 관측 코스 ──────────────────────────────────────────────

def evaluation(target_id, windows, peak, verified=True):
    """창 안에서 peak(시작에서 몇 시간 뒤)에 가까울수록 점수가 높은 가짜 평가"""
    rows = []
    for index in range(49):
        hours = index / 4
        rows.append({"time": (NIGHT + timedelta(hours=hours)).isoformat(), "score": round(100 - 8 * abs(hours - peak)),
                     "altitude_deg": 40, "azimuth_deg": 180, "sun_altitude_deg": -30, "cloud_cover_pct": 10})
    return {"target_id": target_id, "suitability_timeline": rows, "visible_windows_verified": verified, "checks": [],
            "visible_windows": [{"start": (NIGHT + timedelta(hours=a)).isoformat(), "end": (NIGHT + timedelta(hours=b)).isoformat()} for a, b in windows]}


def test_course_keeps_every_target_apart_and_inside_its_window():
    items = [evaluation("a", [(0, 1)], 0), evaluation("b", [(0, 6)], 0), evaluation("c", [(3, 12)], 5), evaluation("d", [(0, 12)], 2)]
    course = plan_course(items, 30)
    assert sorted(index for index, _, _ in course) == [0, 1, 2, 3]
    for (_, _, end), (_, start, _) in zip(course, course[1:]):
        assert end <= start
    for index, start, end in course:
        window = items[index]["visible_windows"][0]
        assert datetime.fromisoformat(window["start"]) <= start and end <= datetime.fromisoformat(window["end"])


def test_course_prefers_more_targets_then_leaves_out_what_does_not_fit():
    items = [evaluation("a", [(0, 1)], 0), evaluation("b", [(0, 1)], 0), evaluation("c", [(0, 1)], 0), evaluation("none", [], 0)]
    assert len(plan_course(items, 30)) == 2
    assert plan_course([items[3]], 30) == []


def test_course_prefers_going_on_without_long_waits():
    items = [evaluation("a", [(0, 12)], 1), evaluation("b", [(0, 12)], 1)]
    (_, _, end), (_, start, _) = plan_course(items, 30)
    assert start == end


def test_slot_reports_unsuitable_outside_the_window():
    item = evaluation("a", [(1, 2)], 1, verified=False)
    inside = slot_evaluation(item, NIGHT + timedelta(hours=1), NIGHT + timedelta(hours=1.5))
    assert inside["status"] == "UNVERIFIED" and inside["best_observation"]["score"] == 100
    assert slot_evaluation(item, NIGHT, NIGHT + timedelta(hours=.5))["status"] == "UNSUITABLE"


@pytest.fixture()
def clear_sky(monkeypatch):
    hours = [{"time": (NIGHT + timedelta(hours=index - 2)).isoformat(), "cloud_cover_pct": 5, "precipitation_probability_pct": 0} for index in range(18)]
    monkeypatch.setattr(dashboard, "get_weather", lambda *_: {"ok": True, "data": {"hours": hours}})


def test_course_is_saved_as_one_plan_and_rechecked_by_slot(planner_client, clear_sky, monkeypatch):
    body = {"site": SEOUL, "start": NIGHT.isoformat(), "end": (NIGHT + timedelta(hours=12)).isoformat(),
            "target_ids": ["con:Orion", "con:Leo", "con:Taurus", "con:Scorpius"], "minutes": 30}
    course = planner_client.post("/v2/courses", json=body).json()
    names = [item["target_name"] for item in course["items"]]
    assert {"오리온자리", "사자자리", "황소자리"} <= set(names)
    assert len(names) + len(course["skipped"]) == 4 and all(row["reason"] for row in course["skipped"])
    assert course["items"][0]["sources"][0]["provider"] == "Astronomy Engine"
    slots = [{"candidate_id": item["id"], "start": item["observation_start"], "end": item["observation_end"]} for item in course["items"]]
    save = lambda rows: planner_client.post("/v2/schedules", json={"title": "겨울 별자리", "candidate_ids": [row["candidate_id"] for row in rows], "slots": rows})
    saved = save(slots)
    assert saved.status_code == 201, saved.text
    assert [(item["observation_start"], item["duration_minutes"]) for item in saved.json()["items"]] == [(row["start"], 30) for row in slots]
    daytime = {**slots[0], "start": (NIGHT - timedelta(hours=6)).isoformat(), "end": (NIGHT - timedelta(hours=5)).isoformat()}
    assert save([daytime]).status_code == 422

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return NIGHT - timedelta(days=1)
    monkeypatch.setattr(dashboard, "datetime", Clock)
    again = planner_client.post(f"/v2/schedules/{saved.json()['id']}/recheck").json()["items"]
    assert [item["target_id"] for item in again] == [item["target_id"] for item in course["items"]]
    assert {item["status"] for item in again} == {"SUITABLE"}


def test_course_needs_two_different_targets(planner_client, clear_sky):
    body = {"site": SEOUL, "start": NIGHT.isoformat(), "end": (NIGHT + timedelta(hours=12)).isoformat(), "target_ids": ["오리온", "con:Orion"]}
    assert planner_client.post("/v2/courses", json=body).status_code == 422


# ── 관측지 비교 ────────────────────────────────────────────

def compare(client, monkeypatch, lights, target="con:Cancer"):
    monkeypatch.setattr(dashboard, "get_night_lights", lambda lat, _: {"ok": lights[lat] is not None, "data": lights[lat] and {"brightness": lights[lat], "level": "x"}})
    monkeypatch.setattr(dashboard, "get_route", lambda *args: {"ok": args[2] != 37, "data": {"duration_minutes": 50.0} if args[2] != 37 else None})
    return client.post("/v2/site-comparisons", json={
        "sites": [{**SEOUL, "name": str(lat), "latitude": lat} for lat in lights], "target_id": target,
        "start": NIGHT.isoformat(), "end": (NIGHT + timedelta(hours=12)).isoformat(), "origin": SEOUL}).json()


def test_darker_site_wins_for_a_faint_target(planner_client, clear_sky, monkeypatch):
    result = compare(planner_client, monkeypatch, {37.5: .9, 37: .02})
    city, dark = result["items"]
    assert result["recommended"] == 1 and city["score"] < dark["score"]
    assert dark["travel_minutes"] is None and city["travel_minutes"] == 50
    assert city["cloud_cover_pct"] == 5


def test_no_recommendation_when_only_some_lights_are_known(planner_client, clear_sky, monkeypatch):
    result = compare(planner_client, monkeypatch, {37.5: None, 37: .02})
    assert result["recommended"] is None and result["items"][0]["light"] is None


def test_night_lights_count_nearby_light_more(monkeypatch):
    size = night_lights.TILE
    lit = bytearray([10]) * (size * size)

    def tile(row, column):
        data = bytearray(lit)
        if (row, column) == (23, 136):
            for y in range(100, 110):
                data[y * size + 100:y * size + 110] = bytes([255]) * 10
        return bytes(data)
    monkeypatch.setattr(night_lights, "_tile", tile)
    at = lambda y, x: (90 - (23 * size + y) * night_lights.PIXEL, (136 * size + x) * night_lights.PIXEL - 180)
    town = night_lights.get_night_lights(*at(105, 105))["data"]
    near = night_lights.get_night_lights(*at(105, 140))["data"]
    far = night_lights.get_night_lights(*at(105, 400))["data"]
    assert town["brightness"] > near["brightness"] > far["brightness"] == 0
    assert far["level"] == "very_dark"


def test_night_lights_failure_is_reported(monkeypatch):
    def broken(*_):
        raise night_lights.requests.ConnectionError()
    monkeypatch.setattr(night_lights, "_tile", broken)
    assert night_lights.get_night_lights(37, 127)["error"]["code"] == "LIGHTS_UNAVAILABLE"
    assert night_lights.get_night_lights(88, 0)["error"]["code"] == "INVALID_INPUT"


def test_horizons_retries_a_refusal_and_asks_for_the_sun_once(monkeypatch):
    """Horizons가 503으로 거절하면 다시 묻고, 같은 밤의 여러 천체는 태양 고도를 함께 쓴다."""
    from planner.tools import horizons

    asked = []

    class Reply:
        def __init__(self, status_code):
            self.status_code = status_code

        def json(self):
            rows = "\n".join(f" 2026-Dec-23 1{hour}:00     180.0  {40 + hour}.0" for hour in range(4))
            return {"result": f"$$SOE\n{rows}\n$$EOE"}

    def get(url, params, timeout):
        asked.append(params["COMMAND"])
        return Reply(503 if asked.count(params["COMMAND"]) == 1 else 200)

    monkeypatch.setattr(horizons.requests, "get", get)
    monkeypatch.setattr(horizons.clock, "sleep", lambda _: None)
    horizons._cached_sun.cache_clear()
    try:
        for target in ("jupiter", "saturn"):
            result = horizons.get_ephemeris(target, 11.1, 22.2, 0, "2026-12-23T10:00:00+00:00", "2026-12-23T13:00:00+00:00", 60)
            assert result["ok"], result
            assert len(result["data"]["samples"]) == 4
        assert asked.count("'10'") == 2  # 거절 한 번과 성공 한 번
    finally:
        horizons._cached_sun.cache_clear()
