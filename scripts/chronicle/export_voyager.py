"""Generate the bundled Voyager 1 Jupiter passage from JPL Horizons."""
import csv
from datetime import datetime, timezone
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen

ENDPOINT = "https://ssd.jpl.nasa.gov/api/horizons.api"
OUTPUT = Path(__file__).resolve().parents[2] / "frontend/public/data/chronicle"
EPOCH = datetime(1979, 3, 4, tzinfo=timezone.utc)
ENCOUNTER = 36 * 3600 + 5 * 60
SPAN = 72 * 3600
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
FRAME = {
    "format": "json", "EPHEM_TYPE": "VECTORS", "CENTER": "500@599",
    "REF_SYSTEM": "ICRF", "REF_PLANE": "FRAME", "VEC_CORR": "NONE",
    "OUT_UNITS": "KM-S", "VEC_TABLE": "2", "CSV_FORMAT": "YES",
    "TIME_TYPE": "UT", "START_TIME": "1979-03-04 00:00",
    "STOP_TIME": "1979-03-07 00:00",
}


def fetch(target, step):
    parameters = {**FRAME, "COMMAND": str(target), "STEP_SIZE": step}
    encoded = {key: f"'{value}'" if key != "format" else value for key, value in parameters.items()}
    url = f"{ENDPOINT}?{urlencode(encoded)}"
    for attempt in range(3):
        try:
            with urlopen(url, timeout=60) as response:
                raw = response.read()
            break
        except HTTPError as error:
            if attempt == 2 or (error.code != 429 and error.code < 500):
                raise
            time.sleep(2 ** attempt)
    payload = json.loads(raw)
    if payload.get("error"):
        raise ValueError(payload["error"])
    result = payload["result"]
    header, series = result.split("$$SOE", 1)
    target_header = re.search(r"^Target body name:.*$", header, re.M)
    if (not target_header or f"({target})" not in target_header.group()
            or not re.search(r"Center body name: Jupiter \(599\)", header)
            or not re.search(r"Reference frame\s*: ICRF", header)
            or not re.search(r"Output units\s*: KM-S", header)
            or not re.search(r"Start time.* UT\s", header)):
        raise ValueError("Unexpected target, origin, frame, units or time scale.")
    rows = []
    for row in csv.reader(series.split("$$EOE", 1)[0].strip().splitlines()):
        match = re.fullmatch(r"A\.D\. (\d{4})-(\w{3})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\.0+", row[1].strip())
        if not match:
            raise ValueError(f"Unexpected UTC timestamp {row[1]}")
        year, month, day, hour, minute, second = match.groups()
        date = datetime(int(year), MONTHS.index(month) + 1, int(day), int(hour), int(minute), int(second), tzinfo=timezone.utc)
        values = [float(value) for value in row[2:8]]
        if len(values) != 6 or not all(map(math.isfinite, values)):
            raise ValueError("Invalid state vector.")
        rows.append([int((date - EPOCH).total_seconds()), *values])
    interval = {"8640": 30, "6 h": 21600}[step]
    if [row[0] for row in rows] != list(range(0, SPAN + 1, interval)):
        raise ValueError("Unexpected sampling cadence or incomplete coverage.")
    return rows, {"parameters": parameters, "responseSha256": sha256(raw).hexdigest(),
                  "target": target_header.group().strip()}


def interpolate(a, b, seconds):
    delta = b[0] - a[0]
    u = (seconds - a[0]) / delta
    return [(2*u**3 - 3*u*u + 1)*a[i] + (u**3 - 2*u*u + u)*delta*a[i+3]
            + (-2*u**3 + 3*u*u)*b[i] + (u**3 - u*u)*delta*b[i+3] for i in range(1, 4)]


def write_json(path, value):
    content = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
    path.write_bytes(content.encode("utf-8"))
    return sha256(content.encode("utf-8")).hexdigest()


def main():
    dense, voyager_request = fetch(-31, "8640")
    closest = min(dense, key=lambda row: math.hypot(*row[1:4]))
    if abs(closest[0] - ENCOUNTER) > 300:
        raise ValueError(f"Design ephemeris minimum {closest[0]} differs from the published encounter by over five minutes.")
    near = lambda seconds: abs(seconds - ENCOUNTER) <= 3600
    samples = [row for row in dense if row[0] % (60 if near(row[0]) else 300) == 0]
    errors = [0, 0]
    segment = 0
    for row in dense:
        while samples[segment + 1][0] < row[0]:
            segment += 1
        error = math.dist(row[1:4], interpolate(samples[segment], samples[segment + 1], row[0]))
        errors[0] = max(errors[0], error)
        if near(row[0]):
            errors[1] = max(errors[1], error)
    if errors[0] > 25 or errors[1] > 5:
        raise ValueError(f"Interpolation exceeds the error budget: {errors}")
    sun, sun_request = fetch(10, "6 h")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    digest = write_json(OUTPUT / "voyager-jupiter.v1.json", {
        "schemaVersion": 1, "dataVersion": 1, "missionId": "voyager-jupiter",
        "frame": "ICRF", "originNaifId": 599, "positionUnit": "km", "velocityUnit": "km/s",
        "timeScale": "UTC", "epochUtc": "1979-03-04T00:00:00Z",
        "segments": [{"startSample": 0, "sampleCount": len(samples)}], "samples": samples,
        "sunDirections": [[row[0], *(v / math.hypot(*row[1:4]) for v in row[1:4])] for row in sun],
        "computedClosest": {"tSec": closest[0], "centerDistanceKm": math.hypot(*closest[1:4])},
    })
    write_json(OUTPUT / "voyager-jupiter.manifest.v1.json", {
        "missionId": "voyager-jupiter", "dataVersion": 1,
        "source": ENDPOINT, "requests": [voyager_request, sun_request], "dataSha256": digest,
        "sourceKind": "patched-conic mission design trajectory",
        "denseSampleCount": len(dense), "sampleCount": len(samples),
        "maxInterpolationErrorKm": errors[0], "maxNearEncounterErrorKm": errors[1],
    })
    print(f"{len(samples)} samples, closest t={closest[0]} s, interpolation errors {errors} km")


if __name__ == "__main__":
    main()
