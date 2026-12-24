from datetime import datetime, timedelta, timezone
from uuid import uuid4

from planner import views as dashboard
from planner.models import ObservationPlan
from planner.tests.conftest import PlannerClient


def test_dashboard_recovers_batch_and_saves_evaluated_plan(monkeypatch):
    client = PlannerClient()
    start = datetime.now(timezone.utc) + timedelta(days=1)
    end = start + timedelta(hours=2)
    legacy_id = str(uuid4())
    ObservationPlan.objects.create(id=legacy_id, target_id="moon", target_name="달", place_name="기존 장소",
                                   start_at=start, end_at=end, status="SUITABLE")
    calls = []
    def submit(*args):
        calls.append(args)
        return "batch-test"
    monkeypatch.setattr(dashboard.asteria_batch, "submit", submit)
    monkeypatch.setattr(dashboard.asteria_batch, "check", lambda *_: ("completed", {"summary": "목성", "target_id": "jupiter"}))
    job_id = str(uuid4())
    for _ in range(2):
        queued = client.post("/v2/asteria/batches", json={"id": job_id, "message": "목성"})
        assert queued.status_code == 202
        assert queued.json()["model"] == "gpt-6-luna"
    assert len(calls) == 1
    assert client.get(f"/v2/asteria/batches/{job_id}").json()["state"] == "completed"

    step = dashboard.policy_for("jupiter")["step_minutes"]
    ephemeris = [{"time": (start + timedelta(minutes=i*step)).isoformat(), "altitude_deg": 65,
                  "sun_altitude_deg": -25, "azimuth_deg": 183} for i in range(int(120/step)+1)]
    forecast = [{"time": (start + timedelta(hours=i)).isoformat(), "cloud_cover_pct": 1,
                 "precipitation_probability_pct": 0} for i in range(3)]
    monkeypatch.setattr(dashboard, "get_ephemeris", lambda *_: {"ok": True, "data": {"samples": ephemeris}})
    monkeypatch.setattr(dashboard, "get_weather", lambda *_: {"ok": True, "data": {"hours": forecast}})
    response = client.post("/v2/runs", json={
        "site": {"name": "테스트 장소", "latitude": 37, "longitude": 127},
        "target_ids": ["jupiter"], "start": start.isoformat(), "end": end.isoformat(),
    })
    assert response.status_code == 200, response.text
    run = response.json()
    candidate = run["items"][0]
    assert candidate["status"] == "SUITABLE"
    assert client.get(f"/v2/runs/{run['id']}").json() == run
    saved = client.post("/v2/schedules", json={"title": "야간 관측", "candidate_ids": [candidate["id"]]})
    assert saved.status_code == 201, saved.text
    schedule_id = saved.json()["id"]
    listed = client.get("/v2/schedules", params={"ids": f"{legacy_id},{schedule_id}"}).json()["items"]
    assert [item["id"] for item in listed] == [schedule_id, legacy_id]
    assert client.get("/v2/schedules").json()["items"] == []
    calendar = client.get(f"/v2/schedules/{schedule_id}/ics")
    assert calendar.status_code == 200
    assert "BEGIN:VEVENT" in calendar.text and "SUMMARY:목성" in calendar.text
    assert client.post(f"/v2/schedules/{schedule_id}/recheck").status_code == 200


def test_observation_record_is_saved_with_the_plan(planner_client):
    """관측 기록은 계획과 함께 저장되고, 이름과 기록은 서로를 지우지 않는다."""
    saved = planner_client.post("/plans", json={"target_id": "jupiter", "place_name": "서울숲", "latitude": 37.54, "longitude": 127.04,
                                        "start_at": "2026-12-20T20:00:00+09:00", "end_at": "2026-12-20T21:00:00+09:00"}).json()["plan"]
    path = f"/v2/schedules/{saved['id']}"
    record = {"results": {"jupiter": "seen"}, "note": " 위성 네 개를 봤다 "}
    body = planner_client.patch(path, json={"record": record}).json()
    assert body["record"]["results"] == {"jupiter": "seen"}
    assert body["record"]["note"] == "위성 네 개를 봤다"
    assert body["record"]["recorded_at"]
    assert planner_client.patch(path, json={"title": "겨울 목성"}).json()["record"]["results"] == {"jupiter": "seen"}
    listed = planner_client.get("/v2/schedules", params={"ids": saved["id"]}).json()["items"][0]
    assert listed["title"] == "겨울 목성" and listed["record"]["note"] == "위성 네 개를 봤다"
    assert planner_client.patch(path, json={"record": {"results": {"saturn": "seen"}}}).status_code == 422
    assert planner_client.patch(path, json={"record": {"results": {"jupiter": "great"}}}).status_code == 422
    assert planner_client.patch(path, json={}).status_code == 422
    assert planner_client.patch(path, json={"title": " "}).status_code == 422
    assert planner_client.patch(path, json={"record": None}).json()["record"] is None
