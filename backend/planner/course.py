"""하룻밤에 여러 천체를 도는 관측 코스. 천체마다 좋은 시각을 서로 겹치지 않게 나눈다."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

GRID_MINUTES = 15
# 다음 천체를 기다리는 15분마다 빼는 점수. 점수 차이가 작으면 이어서 볼 수 있는 순서를 고른다.
WAIT_PENALTY = 1.5


def _moment(value: str) -> datetime:
    return datetime.fromisoformat(str(value).replace("Z", "+00:00")).astimezone(timezone.utc)


def _slot_score(evaluation: dict, start: datetime, end: datetime) -> float | None:
    """그 시간 내내 볼 수 있으면 평균 적합도, 아니면 None."""
    if not any(_moment(window["start"]) <= start and end <= _moment(window["end"]) for window in evaluation["visible_windows"]):
        return None
    points = _points(evaluation, start, end)
    return sum(point["score"] for point in points) / len(points) if points else None


def _points(evaluation: dict, start: datetime, end: datetime) -> list[dict]:
    return [point for point in evaluation["suitability_timeline"]
            if point["score"] is not None and start <= _moment(point["time"]) <= end]


def plan_course(evaluations: list[dict], minutes: int) -> list[tuple[int, datetime, datetime]]:
    """
    가장 많은 천체를, 그중 점수 합이 가장 높은 순서로 배치한다.
    결과는 (evaluations의 번호, 시작, 끝)을 시간순으로 담는다. 천체가 8개 이하라 모든 조합을 본다.
    """
    windows = [(_moment(window["start"]), _moment(window["end"])) for item in evaluations for window in item["visible_windows"]]
    if not windows:
        return []
    grid = timedelta(minutes=GRID_MINUTES)
    first = min(start for start, _ in windows).replace(second=0, microsecond=0)
    origin = first + timedelta(minutes=-first.minute % GRID_MINUTES)
    count = int((max(end for _, end in windows) - origin) / grid) + 1
    span = minutes // GRID_MINUTES
    scores = [[_slot_score(item, origin + grid * index, origin + grid * index + timedelta(minutes=minutes))
               for index in range(count)] for item in evaluations]
    # best[시각][고른 천체 묶음] = (점수, 지금까지의 배치). 기다리는 시간은 첫 천체를 본 뒤부터 센다.
    best: list[dict[int, tuple[float, tuple]]] = [{} for _ in range(count + span + 1)]
    best[0][0] = (0.0, ())
    for index in range(count):
        for mask, (total, path) in best[index].items():
            _keep(best[index + 1], mask, total - (WAIT_PENALTY if mask else 0), path)
            for item, row in enumerate(scores):
                if not mask >> item & 1 and row[index] is not None:
                    _keep(best[index + span], mask | 1 << item, total + row[index], (*path, (item, index)))
    results = [(bin(mask).count("1"), total, path) for column in best for mask, (total, path) in column.items() if mask]
    if not results:
        return []
    chosen = max(results, key=lambda row: (row[0], row[1]))[2]
    return [(item, origin + grid * index, origin + grid * index + timedelta(minutes=minutes)) for item, index in chosen]


def _keep(column: dict, mask: int, total: float, path: tuple) -> None:
    if mask not in column or column[mask][0] < total:
        column[mask] = (total, path)


def slot_evaluation(evaluation: dict, start: datetime, end: datetime) -> dict:
    """후보 평가에서 한 구간만 떼어 낸 평가. 그 시간에 볼 수 없으면 조건 미달로 바꾼다."""
    start, end = start.astimezone(timezone.utc), end.astimezone(timezone.utc)
    points = _points(evaluation, start, end)
    best = max(points, key=lambda point: point["score"], default=None)
    score = _slot_score(evaluation, start, end)
    middle = min(points, key=lambda point: abs(_moment(point["time"]) - (start + (end - start) / 2)), default={})
    fields = {"altitude": "altitude_deg", "sun_altitude": "sun_altitude_deg", "cloud_cover": "cloud_cover_pct"}
    return {
        **evaluation,
        "status": "UNSUITABLE" if score is None else "SUITABLE" if evaluation["visible_windows_verified"] else "UNVERIFIED",
        "observation_start": start.isoformat(), "observation_end": end.isoformat(),
        "duration_minutes": int((end - start).total_seconds() // 60),
        "score": None if score is None else round(score, 2),
        "best_observation": best, "alternative_window": None,
        # 근거 값도 이 구간의 가운데 시각으로 바꾼다. 시간표에 없는 강수 확률은 뺀다.
        "checks": [{**check, "value": middle.get(fields[check["field"]])} for check in evaluation["checks"] if check["field"] in fields],
    }
