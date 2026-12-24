"""NASA JPL Horizons 관측자 천문력. 고도가 없으면 값을 만들지 않는다.

별자리와 유성우 복사점은 Horizons에 없는 고정된 자리라서, 같은 모양의 표를 astronomy-engine으로 직접 계산한다.
"""
from __future__ import annotations

import time as clock
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from threading import Lock

import astronomy
import requests

from planner.config import settings
from planner.targets import resolve_target
from planner.tools.responses import fail, ok

TOOL = "get_ephemeris"
PROVIDER = "jpl_horizons"
FIXED_PROVIDER = "astronomy_engine"
URL = "https://ssd.jpl.nasa.gov/api/horizons.api"
MONTHS = {"Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "May": 5, "Jun": 6, "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12}
MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# JPL 공정 이용 조건은 한 번에 하나씩 요청하는 것이고, 실제로 4개를 함께 보내면 503으로 거절한다.
_ONE_AT_A_TIME = Lock()
_RETRY_AFTER = (.6, 1.5)
_SUN_LOCK = Lock()


def _parse_block(text: str) -> list[dict]:
    if "$$SOE" not in text or "$$EOE" not in text:
        return []
    body = text.split("$$SOE", 1)[1].split("$$EOE", 1)[0]
    samples = []
    for line in body.splitlines():
        parts = line.split()
        if len(parts) < 4:
            continue
        stamp = f"{parts[0]} {parts[1]}"
        try:
            year, mon, day = parts[0].split("-")
            hour, minute = parts[1].split(":")
            moment = datetime(int(year), MONTHS[mon], int(day), int(hour), int(minute))
            azimuth = float(parts[-2])
            elevation = float(parts[-1])
        except (KeyError, ValueError, IndexError):
            continue
        samples.append({"time": moment.replace(tzinfo=timezone.utc).isoformat(), "azimuth_deg": azimuth, "altitude_deg": elevation})
    return samples


def _horizons_stamp(moment: datetime) -> str:
    utc = moment.astimezone(timezone.utc)
    return f"{utc.year}-{MONTH_NAMES[utc.month - 1]}-{utc.day:02d} {utc.hour:02d}:{utc.minute:02d}"


def _moment(value):
    if isinstance(value, datetime):
        moment = value
    else:
        moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if moment.tzinfo is None:
        raise ValueError("timezone required")
    return moment


def _query(command: str, latitude: float, longitude: float, elevation_km: float, start_at: datetime, end_at: datetime, step_minutes: int) -> list[dict]:
    params = {
        "format": "json",
        "COMMAND": f"'{command}'",
        "OBJ_DATA": "NO",
        "MAKE_EPHEM": "YES",
        "EPHEM_TYPE": "OBSERVER",
        "CENTER": "'coord@399'",
        "COORD_TYPE": "GEODETIC",
        "SITE_COORD": f"'{longitude},{latitude},{elevation_km}'",
        "START_TIME": f"'{_horizons_stamp(start_at)}'",
        "STOP_TIME": f"'{_horizons_stamp(end_at)}'",
        "STEP_SIZE": f"'{step_minutes} m'",
        "QUANTITIES": "'4'",
    }
    for wait in (*_RETRY_AFTER, None):
        with _ONE_AT_A_TIME:
            response = requests.get(URL, params=params, timeout=settings.tool_timeout_sec)
        if response.status_code != 503 or wait is None:
            break
        clock.sleep(wait)
    if response.status_code >= 400:
        raise RuntimeError("horizons status")
    try:
        body = response.json()
    except ValueError as error:
        raise RuntimeError("parse") from error
    result = body.get("result") or ""
    if "$$SOE" not in result:
        return []
    return _parse_block(result)


@lru_cache(maxsize=32)
def _cached_sun(*window) -> list[dict]:
    rows = _query("10", *window)
    if not rows:
        raise RuntimeError("sun")  # 빈 결과는 기억하지 않는다.
    return rows


def _sun_rows(*window) -> list[dict]:
    """같은 밤의 여러 천체를 함께 평가할 때 태양 고도는 한 번만 받는다."""
    with _SUN_LOCK:
        return _cached_sun(*window)


def _fixed_samples(target, latitude: float, longitude: float, elevation_m: float, start_at: datetime, end_at: datetime, step: int) -> list[dict]:
    """하늘에 고정된 자리의 방위·고도. Horizons 기본값처럼 대기 굴절은 넣지 않는다."""
    observer = astronomy.Observer(latitude, longitude, elevation_m)
    moment = start_at.astimezone(timezone.utc).replace(second=0, microsecond=0)
    samples = []
    while moment <= end_at:
        time = astronomy.Time.Parse(moment.strftime("%Y-%m-%dT%H:%M:%SZ"))
        # J2000 좌표를 그날의 적도 좌표로 옮긴다(세차·장동).
        vector = astronomy.VectorFromSphere(astronomy.Spherical(target.dec_deg, target.ra_deg, 1), time)
        place = astronomy.EquatorFromVector(astronomy.RotateVector(astronomy.Rotation_EQJ_EQD(time), vector))
        point = astronomy.Horizon(time, observer, place.ra, place.dec, astronomy.Refraction.Airless)
        sun = astronomy.Equator(astronomy.Body.Sun, time, observer, True, True)
        samples.append({"time": moment.isoformat(), "azimuth_deg": round(point.azimuth, 4), "altitude_deg": round(point.altitude, 4),
                        "sun_altitude_deg": round(astronomy.Horizon(time, observer, sun.ra, sun.dec, astronomy.Refraction.Airless).altitude, 4)})
        moment += timedelta(minutes=step)
    return samples


def get_ephemeris(target_id, latitude, longitude, elevation_m=0, start_at=None, end_at=None, step_minutes=None) -> dict:
    target = resolve_target(str(target_id) if target_id is not None else None)
    if target is None or not (target.horizons_command or target.ra_deg is not None):
        return fail(TOOL, "TARGET_NOT_FOUND", "관측 천문력을 계산할 수 있는 대상이 아닙니다.")
    if not target.supported and target.target_id != "sun":
        return fail(TOOL, "UNSUPPORTED_TARGET", target.unsupported_reason or "지원하지 않는 대상입니다.")
    try:
        latitude = float(latitude)
        longitude = float(longitude)
        elevation_m = float(elevation_m)
        step = int(step_minutes or settings.step_minutes)
        start_at = _moment(start_at)
        end_at = _moment(end_at)
    except (TypeError, ValueError):
        return fail(TOOL, "INVALID_INPUT", "천문력 조회 값이 올바르지 않습니다.")
    if step <= 0 or end_at <= start_at:
        return fail(TOOL, "INVALID_INPUT", "천문력 조회 구간이 올바르지 않습니다.")
    if target.ra_deg is not None:
        samples = _fixed_samples(target, latitude, longitude, elevation_m, start_at, end_at, step)
        return ok(TOOL, {"samples": samples, "target_id": target.target_id}, FIXED_PROVIDER)
    try:
        target_rows = _query(target.horizons_command, latitude, longitude, elevation_m / 1000, start_at, end_at, step)
        sun_rows = _sun_rows(latitude, longitude, elevation_m / 1000, start_at, end_at, step)
    except requests.Timeout:
        return fail(TOOL, "API_TIMEOUT", "천문력 조회 시간이 초과되었습니다.")
    except Exception:
        return fail(TOOL, "EPHEMERIS_UNAVAILABLE", "천문력을 읽지 못했습니다.")
    if not target_rows:
        return fail(TOOL, "EPHEMERIS_UNAVAILABLE", "천체 고도를 확인하지 못했습니다.")
    if not sun_rows:
        return fail(TOOL, "EPHEMERIS_UNAVAILABLE", "태양 고도를 확인하지 못했습니다.")
    sun = {row["time"]: row["altitude_deg"] for row in sun_rows}
    samples = []
    for row in target_rows:
        if row["time"] not in sun:
            return fail(TOOL, "EPHEMERIS_UNAVAILABLE", "천체와 태양 고도를 같은 시각에 맞추지 못했습니다.")
        samples.append({**row, "sun_altitude_deg": sun[row["time"]]})
    return ok(TOOL, {"samples": samples, "target_id": target.target_id}, PROVIDER, URL)
