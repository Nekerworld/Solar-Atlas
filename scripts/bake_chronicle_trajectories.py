"""Chronicle 임무 궤적 굽기 (JPL Horizons API).

각 임무마다 frontend/public/data/chronicle/missions/<id>.v1.json 을 만든다.
- craft: 전체 임무 궤적. 순항은 성기게, 사건 주변은 촘촘하게(적응형 간격).
- bodies: 같은 좌표계의 행성·표적 천체 궤적.
- windows: 근접 통과·궤도 운용 구간을 표적 천체 중심(km)으로 본 고해상도 궤적.
- provenance: 요청 파라미터와 응답 SHA-256.

사용: python scripts/bake_chronicle_trajectories.py [mission-id ...]
"""
import hashlib
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

API = "https://ssd.jpl.nasa.gov/api/horizons.api"
OUT = Path(__file__).resolve().parents[1] / "frontend" / "public" / "data" / "chronicle" / "missions"
NOW = "2026-11-30"

PLANETS = {"Mercury": "199", "Venus": "299", "Earth": "399", "Mars": "499", "Jupiter": "599",
           "Saturn": "699", "Uranus": "799", "Neptune": "899", "Pluto": "999"}

MISSIONS = {
    "voyager-1": dict(craft="-31", start="1977-09-05 14:00", stop=NOW,
                      bodies=["Earth", "Jupiter", "Saturn", "Uranus", "Neptune"],
                      focus=["1979-03-05", "1980-11-12", "1977-09-05"],
                      windows=[("jupiter", "599", "1979-03-01", "1979-03-10", "30 m"),
                               ("saturn", "699", "1980-11-09", "1980-11-16", "30 m")]),
    "voyager-2": dict(craft="-32", start="1977-08-20 15:40", stop=NOW,
                      bodies=["Earth", "Jupiter", "Saturn", "Uranus", "Neptune"],
                      focus=["1979-07-09", "1981-08-26", "1986-01-24", "1989-08-25", "1977-08-20"],
                      windows=[("jupiter", "599", "1979-07-05", "1979-07-14", "30 m"),
                               ("saturn", "699", "1981-08-23", "1981-08-29", "30 m"),
                               ("uranus", "799", "1986-01-22", "1986-01-27", "20 m"),
                               ("neptune", "899", "1989-08-23", "1989-08-28", "20 m")]),
    "cassini-huygens": dict(craft="-82", start="1997-10-15 09:30", stop="2017-09-15 10:00",
                            bodies=["Venus", "Earth", "Jupiter", "Saturn"],
                            focus=["1998-04-26", "1999-06-24", "1999-08-18", "2000-12-30", "1997-10-15", "2004-07-01"],
                            windows=[("saturn", "699", "2004-06-01", "2017-09-15 10:00", "12 h")],
                            window_bodies={"saturn": [("Titan", "606")]},
                            extra=[("huygens", "-150", "699", "2004-12-25 03:00", "2005-01-14 11:00", "2 h")]),
    "new-horizons-pluto": dict(craft="-98", start="2006-01-19 20:00", stop=NOW,
                               bodies=["Earth", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", ("Arrokoth", "2486958")],
                               focus=["2007-02-28", "2015-07-14", "2019-01-01", "2006-01-19"],
                               windows=[("jupiter", "599", "2007-02-24", "2007-03-04", "1 h"),
                                        ("pluto", "999", "2015-07-12", "2015-07-17", "15 m")],
                               window_bodies={"pluto": [("Charon", "901")]}),
    "rosetta-philae": dict(craft="-226", start="2004-03-02 10:00", stop="2016-09-30 10:00",
                           bodies=["Earth", "Mars", ("67P", "DES=67P;CAP")],
                           focus=["2005-03-04", "2007-02-25", "2007-11-13", "2009-11-13", "2014-08-06", "2004-03-02"],
                           windows=[("comet", "1000012", "2014-08-06", "2016-09-30 10:00", "6 h")]),
    "dart": dict(craft="-135", start="2021-11-24 08:00", stop="2022-09-26 23:10",
                 bodies=["Earth", ("Didymos", "DES=2065803;")],
                 focus=["2022-09-26", "2021-11-24"],
                 windows=[("didymos", "20065803", "2022-09-24", "2022-09-26 23:10", "10 m")],
                 window_bodies={"didymos": [("Dimorphos", "120065803")]}),
    "osiris-rex": dict(craft="-64", start="2016-09-09 01:00", stop="2023-09-24 14:00",
                       bodies=["Earth", ("Bennu", "DES=2101955;")],
                       focus=["2017-09-22", "2018-12-03", "2020-10-20", "2023-09-24", "2016-09-09"],
                       windows=[("bennu", "2101955", "2018-12-03", "2021-05-10", "6 h")]),
    "danuri": dict(craft="-155", center="500@399", start="2022-08-05 01:00", stop="2023-02-28", units="KM-S",
                   step="6 h", bodies=[("Moon", "301"), ("Sun", "10")], focus=["2022-12-16", "2022-08-05"],
                   windows=[("moon", "301", "2022-12-10", "2023-02-28", "2 h")]),
    "artemis-1": dict(craft="-1023", center="500@399", start="2022-11-16 08:00", stop="2022-12-11 17:00", units="KM-S",
                      step="1 h", bodies=[("Moon", "301")], focus=[],
                      windows=[("moon", "301", "2022-11-20", "2022-12-06", "20 m")]),
    "curiosity": dict(craft="-76", start="2011-11-26 16:00", stop="2012-08-06 05:00", bodies=["Earth", "Mars"], focus=["2012-08-06"]),
    "perseverance": dict(craft="-168", start="2020-07-30 13:00", stop="2021-02-18 20:30", bodies=["Earth", "Mars"], focus=["2021-02-18"]),
    "mangalyaan": dict(craft="-3", start="2013-12-01 20:00", stop="2015-03-24", bodies=["Earth", "Mars"], focus=["2014-09-24"],
                       windows=[("mars", "499", "2014-09-22", "2014-10-20", "30 m")]),
    "pioneer-10": dict(craft="-23", start="1972-03-03 03:00", stop="2003-01-23", bodies=["Earth", "Jupiter", "Saturn", "Uranus", "Neptune"],
                       focus=["1973-12-04"], windows=[("jupiter", "599", "1973-12-01", "1973-12-08", "30 m")]),
    "galileo": dict(craft="-77", start="1989-10-19 02:00", stop="2003-09-21 18:00", bodies=["Venus", "Earth", "Jupiter"],
                    focus=["1990-02-10", "1990-12-08", "1992-12-08", "1995-12-07"],
                    windows=[("jupiter", "599", "1995-11-25", "2003-09-21 18:00", "12 h")], window_bodies={"jupiter": [("Io", "501"), ("Europa", "502"), ("Ganymede", "503"), ("Callisto", "504")]}),
    "messenger": dict(craft="-236", start="2004-08-03 08:00", stop="2015-04-30 19:00", bodies=["Earth", "Venus", "Mercury"],
                      focus=["2005-08-02", "2006-10-24", "2007-06-05", "2008-01-14", "2008-10-06", "2009-09-29", "2011-03-18"],
                      windows=[("mercury", "199", "2011-03-10", "2015-04-30 19:00", "6 h")]),
    "juno": dict(craft="-61", start="2011-08-05 18:00", stop=NOW, bodies=["Earth", "Mars", "Jupiter"], focus=["2013-10-09", "2016-07-05"],
                 windows=[("jupiter", "599", "2016-06-25", "2019-01-01", "3 h")]),
    "parker": dict(craft="-96", start="2018-08-12 09:00", stop=NOW, bodies=["Mercury", "Venus", "Earth"], focus=["2018-11-06", "2024-12-24"], step="1 d"),
    "hayabusa2": dict(craft="-37", start="2014-12-03 06:00", stop="2020-12-06", bodies=["Earth", ("Ryugu", "DES=2162173;")], focus=["2015-12-03", "2018-06-27", "2020-12-05"]),
    "dawn": dict(craft="-203", start="2007-09-27 12:00", stop="2018-10-31", bodies=["Earth", "Mars", ("Vesta", "DES=2000004;"), ("Ceres", "DES=2000001;")],
                 focus=["2009-02-18", "2011-07-16", "2015-03-06"]),
    "jwst": dict(craft="-170", center="500@399", start="2021-12-25 13:05", stop="2022-07-12", units="KM-S", step="6 h", bodies=[("Moon", "301")], focus=["2022-01-24"]),
    "hayabusa": dict(craft=None, start="2003-05-09", stop="2010-06-14", bodies=["Earth", ("Itokawa", "DES=2025143;")], focus=[]),
    "giotto": dict(craft=None, start="1985-07-02", stop="1986-03-20", bodies=["Earth", ("Halley", "DES=1P;CAP")], focus=[]),
    "falcon-heavy-demo": dict(craft="-143205", start="2018-02-07 03:00", stop=NOW,
                              bodies=["Earth", "Mars"], focus=["2018-02-07", "2020-10-07"], windows=[]),
    # 2026-12 추가: 합성 궤적을 쓰던 임무를 실궤적으로 (Horizons 탐사선 id는 이름 검색으로 확인)
    "ulysses": dict(craft="-55", start="1990-10-07 00:00", stop="2009-06-30", bodies=["Earth", "Jupiter"],
                    focus=["1992-02-08", "1994-09-13", "1995-07-31", "2000-11-27", "2004-02-04"]),
    "stardust": dict(craft="-29", start="1999-02-08 00:00", stop="2006-01-15 10:00",
                     bodies=["Earth", ("Wild2", "DES=81P;CAP")], focus=["2001-01-15", "2004-01-02", "2006-01-15"]),
    "deep-impact": dict(craft="-140", start="2005-01-12 20:00", stop="2005-07-10",
                        bodies=["Earth", ("Tempel1", "DES=9P;CAP")], focus=["2005-07-04"]),
    "bepicolombo": dict(craft="-121", start="2018-10-20 03:00", stop=NOW, bodies=["Earth", "Venus", "Mercury"],
                        focus=["2020-04-10", "2020-10-15", "2021-08-10", "2021-10-01", "2022-06-23", "2023-06-19", "2024-09-05", "2024-12-01", "2025-01-08"]),
    "lucy": dict(craft="-49", start="2021-10-16 11:00", stop="2025-05-01",
                 bodies=["Earth", ("Dinkinesh", "DES=2152830;"), ("Donaldjohanson", "DES=2052246;")],
                 focus=["2022-10-16", "2023-11-01", "2024-12-12", "2025-04-20"]),
    "psyche": dict(craft="-255", start="2023-10-13 16:00", stop=NOW, bodies=["Earth", "Mars"], focus=["2026-05-23"]),
    "europa-clipper": dict(craft="-159", start="2024-10-14 18:00", stop=NOW, bodies=["Earth", "Mars"], focus=["2025-03-01"]),
    "hope": dict(craft="-62", start="2020-07-19 23:00", stop="2021-06-01", bodies=["Earth", "Mars"], focus=["2021-02-09"]),
    "akatsuki": dict(craft="-5", start="2010-05-21 00:00", stop="2016-06-01", bodies=["Earth", "Venus"], focus=["2010-12-07", "2015-12-07"]),
    "mars-pathfinder": dict(craft="-530", start="1996-12-04 08:00", stop="1997-07-04 16:50", bodies=["Earth", "Mars"], focus=["1997-07-04"]),
    "spirit": dict(craft="-254", start="2003-06-10 19:00", stop="2004-01-04 04:20", bodies=["Earth", "Mars"], focus=["2004-01-04"]),
    "opportunity": dict(craft="-253", start="2003-07-08 04:30", stop="2004-01-25 04:50", bodies=["Earth", "Mars"], focus=["2004-01-25"]),
    "phoenix": dict(craft="-84", start="2007-08-04 11:00", stop="2008-05-25 23:20", bodies=["Earth", "Mars"], focus=["2008-05-25"]),
    "insight": dict(craft="-189", start="2018-05-05 13:00", stop="2018-11-26 19:40", bodies=["Earth", "Mars"], focus=["2018-11-26"]),
    "hera": dict(craft="-91", start="2024-10-07 16:00", stop=NOW, bodies=["Earth", "Mars", ("Didymos", "DES=2065803;")], focus=["2025-03-12"]),
}

provenance = []


def horizons(command, center, start, stop, step, units="AU-D"):
    params = {
        "format": "json", "EPHEM_TYPE": "VECTORS", "COMMAND": f"'{command}'", "CENTER": f"'{center}'",
        "REF_SYSTEM": "ICRF", "REF_PLANE": "ECLIPTIC", "VEC_CORR": "NONE", "OUT_UNITS": units,
        "VEC_TABLE": "1", "CSV_FORMAT": "YES", "TIME_TYPE": "UT", "OBJ_DATA": "NO",
        "START_TIME": f"'{start}'", "STOP_TIME": f"'{stop}'", "STEP_SIZE": f"'{step}'",
    }
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=120) as response:
                raw = response.read()
            break
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))
    result = json.loads(raw)["result"]
    late = re.search(r"prior to A\.D\. (\d{4}-[A-Z]{3}-\d{2} \d{2}:\d{2})", result)
    if "$$SOE" not in result and late:
        # 데이터 시작보다 이른 요청: 시작 시각을 맞춰 다시 요청
        begin = datetime.strptime(late.group(1), "%Y-%b-%d %H:%M") + timedelta(minutes=2)
        if days(stop) <= begin:
            return []
        return horizons(command, center, fmt(begin), stop, step, units)
    if "$$SOE" not in result:
        raise RuntimeError(f"Horizons {command}@{center}: {result[-400:]}")
    provenance.append({"parameters": {k: v.strip("'") for k, v in params.items()},
                       "responseSha256": hashlib.sha256(raw).hexdigest()})
    rows = []
    for line in result.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines():
        cells = [c.strip() for c in line.split(",")]
        rows.append((float(cells[0]), float(cells[2]), float(cells[3]), float(cells[4])))
    time.sleep(0.4)
    return rows


def days(text):
    return datetime.fromisoformat(text[:16] if len(text) > 10 else text)


def fmt(dt):
    return dt.strftime("%Y-%m-%d %H:%M")


def merged_track(command, center, start, stop, focus, units, base_step):
    """순항 구간은 성기게, 사건 날짜 주변은 촘촘하게 받아 합친다."""
    rows = {round(r[0], 5): r for r in horizons(command, center, start, stop, base_step, units)}
    a, b = days(start), days(stop)
    for date in focus:
        d = days(date)
        for span, step in ((150, "1 d"), (6, "1 h")):
            s = max(a, d - timedelta(days=span))
            e = min(b, d + timedelta(days=span))
            if e > s:
                for r in horizons(command, center, fmt(s), fmt(e), step, units):
                    rows[round(r[0], 5)] = r
    return [rows[k] for k in sorted(rows)]


def pack(rows, t0, scale, digits):
    return [[round(r[0] - t0, 6), *(round(v * scale, digits) for v in r[1:])] for r in rows]


def bake(mission_id, spec):
    provenance.clear()
    center = spec.get("center", "500@10")
    units = spec.get("units", "AU-D")
    geo = units == "KM-S"
    stop = spec["stop"]
    span_days = (days(stop) - days(spec["start"])).days
    base = spec.get("step") or ("7 d" if span_days > 3000 else "2 d" if span_days > 600 else "12 h")
    craft = merged_track(spec["craft"], center, spec["start"], stop, spec["focus"], units, base) if spec.get("craft") else []
    t0 = craft[0][0] if craft else 2400000.5 + (days(spec["start"]) - datetime(1858, 11, 17)).total_seconds() / 86400
    # 지구 중심 좌표(km)는 1000 km 단위로 줄여 저장
    scale, digits = (1e-3, 3) if geo else (1, 6)
    out = {"schemaVersion": 1, "missionId": mission_id, "frame": "geo-ecliptic" if geo else "helio-ecliptic",
           "unit": "1000 km" if geo else "AU", "t0Jd": t0, "craft": pack(craft, t0, scale, digits), "bodies": {}, "windows": []}
    body_step = "6 h" if geo else ("15 d" if span_days > 3000 else "5 d" if span_days > 600 else "1 d")
    for body in spec["bodies"]:
        name, cmd = body if isinstance(body, tuple) else (body, PLANETS[body])
        rows = horizons(cmd, center, spec["start"], stop, body_step, units)
        out["bodies"][name] = pack(rows, t0, scale, digits)
    for wid, target, start, end, step in spec.get("windows", []):
        rows = horizons(spec["craft"], f"500@{target}", start, end, step, "KM-S")
        if not rows:
            continue
        window = {"id": wid, "target": target, "unit": "km", "craft": pack(rows, t0, 1, 1), "bodies": {}}
        for name, cmd in spec.get("window_bodies", {}).get(wid, []):
            window["bodies"][name] = pack(horizons(cmd, f"500@{target}", start, end, step, "KM-S"), t0, 1, 1)
        out["windows"].append(window)
    for wid, cmd, target, start, end, step in spec.get("extra", []):
        rows = horizons(cmd, f"500@{target}", start, end, step, "KM-S")
        out["windows"].append({"id": wid, "target": target, "unit": "km", "craft": pack(rows, t0, 1, 1), "bodies": {}})
    out["provenance"] = {"source": API, "generated": datetime.utcnow().strftime("%Y-%m-%d"), "requests": list(provenance)}
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{mission_id}.v1.json"
    path.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"{mission_id}: craft {len(out['craft'])}, bodies {len(out['bodies'])}, windows {len(out['windows'])}, "
          f"{path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    targets = sys.argv[1:] or list(MISSIONS)
    for mission_id in targets:
        try:
            bake(mission_id, MISSIONS[mission_id])
        except Exception as failure:
            print(f"{mission_id}: FAILED {failure}")
