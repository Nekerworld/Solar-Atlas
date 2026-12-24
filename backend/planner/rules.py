"""천체별 관측 판정 기준: 고도·하늘 밝기, 장비로 볼 수 있는지, 달빛 영향.

기준값은 visibility_rules.json 한 곳에 있다. 프런트의 "보이는 일정"(utils/visibility.js VISIBILITY_RULES)도 같은 값을 쓰고,
frontend/tests/unit/visibility.test.js가 두 값이 같은지 확인한다.

수성·금성은 해 진 직후나 해 뜨기 직전에만 보인다. 그래서 하늘 기준을 느슨하게, 필요한 시간을 짧게, 계산 간격을 촘촘하게 둔다.
"""
from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path

import astronomy

from planner.config import settings
from planner.targets import SKY_TARGETS, TARGETS

RULES: dict[str, dict] = json.loads((Path(__file__).parent / "visibility_rules.json").read_text(encoding="utf-8"))

EQUIPMENT_NAMES = {"naked_eye": "맨눈", "binocular": "쌍안경", "telescope": "망원경", "camera": "카메라"}

# 장비별 판정. no: 그 장비로는 볼 수 없다. hard: 조건이 아주 좋아야 한다. 적지 않은 조합은 ok다.
# 천왕성은 5.7등급 안팎이라 어두운 하늘에서 맨눈 한계에 걸리고, 해왕성은 7.8등급 안팎이라 맨눈으로는 보이지 않는다.
_EQUIPMENT = {
    "uranus": {
        "naked_eye": ("hard", "천왕성은 아주 어두운 하늘에서만 맨눈에 희미하게 보여요. 쌍안경을 권해요."),
        "binocular": ("ok", "쌍안경으로는 흐린 별처럼 보여요. 위치를 미리 확인해 두세요."),
        "camera": ("ok", "삼각대에 올리고 몇 초 이상 노출하면 점으로 찍혀요."),
    },
    "neptune": {
        "naked_eye": ("no", "해왕성은 너무 어두워서 맨눈으로 볼 수 없어요. 망원경이나 쌍안경이 필요해요."),
        "binocular": ("hard", "해왕성은 어두운 곳에서 쌍안경으로 겨우 보여요. 망원경을 권해요."),
        "camera": ("hard", "해왕성은 삼각대에 올리고 길게 노출해야 점으로 찍혀요."),
    },
    "saturn": {
        "naked_eye": ("ok", "맨눈으로는 밝은 점으로 보여요. 고리를 보려면 망원경이 필요해요."),
        "binocular": ("ok", "쌍안경으로는 고리가 또렷하게 나뉘어 보이지 않아요. 고리를 보려면 망원경이 필요해요."),
    },
    "jupiter": {
        "naked_eye": ("ok", "맨눈으로는 밝은 점으로 보여요. 쌍안경이 있으면 큰 위성 네 개도 볼 수 있어요."),
        "binocular": ("ok", "쌍안경을 단단히 받치면 큰 위성 네 개를 볼 수 있어요."),
    },
}
# 별자리와 유성우는 넓은 하늘을 한눈에 봐야 한다.
_WIDE = {
    "constellation": {
        "telescope": ("hard", "별자리는 넓어서 망원경에는 한눈에 들어오지 않아요. 맨눈으로 보는 걸 권해요."),
        "binocular": ("ok", "별자리 전체는 맨눈으로 보고, 쌍안경은 밝은 별을 하나씩 볼 때 써 보세요."),
        "camera": ("ok", "넓게 찍히는 렌즈로 삼각대에 올리고 몇 초 이상 노출해 보세요."),
    },
    "meteor": {
        "telescope": ("hard", "유성은 하늘 어디에서나 나타나서 망원경으로는 보기 어려워요. 맨눈으로 넓게 보세요."),
        "binocular": ("hard", "유성은 하늘 어디에서나 나타나서 쌍안경으로는 놓치기 쉬워요. 맨눈으로 넓게 보세요."),
        "camera": ("ok", "넓게 찍히는 렌즈로 삼각대에 올리고 길게 노출해서 여러 장 찍어 보세요."),
    },
}


def rule_for(target_id: str) -> dict:
    """태양계 천체는 하나씩, 별자리와 유성우는 밝기 묶음별로 정한 기준."""
    return RULES.get(target_id) or SKY_TARGETS["groups"][TARGETS[target_id].group]


def policy_for(target_id: str) -> dict:
    """evaluate_candidate에 넘길 기준. 날씨 기준은 모든 천체가 같다."""
    return {
        **rule_for(target_id),
        "max_cloud_cover_pct": settings.max_cloud_cover_pct,
        "max_precipitation_probability_pct": settings.max_precipitation_probability_pct,
    }


def equipment_check(target_id: str, equipment: str) -> dict:
    table = _EQUIPMENT.get(target_id) or _WIDE.get(TARGETS[target_id].kind, {})
    status, message = table.get(equipment, ("ok", None))
    return {"status": status, "message": message}


def with_moonlight(samples: list[dict], target_id: str, latitude: float, longitude: float) -> list[dict]:
    """표본마다 달의 고도·밝은 면 비율·천체와의 각거리를 붙인다. 달 자신은 대상이 아니다."""
    if target_id == "moon" or not samples:
        return samples
    observer = astronomy.Observer(latitude, longitude, 0)
    rows = []
    for sample in samples:
        moment = datetime.fromisoformat(sample["time"].replace("Z", "+00:00")).astimezone(timezone.utc)
        time = astronomy.Time.Parse(moment.strftime("%Y-%m-%dT%H:%M:%SZ"))
        equator = astronomy.Equator(astronomy.Body.Moon, time, observer, True, True)
        moon = astronomy.Horizon(time, observer, equator.ra, equator.dec, astronomy.Refraction.Airless)
        row = {**sample, "moon_altitude_deg": round(moon.altitude, 1),
               "moon_fraction": round(astronomy.Illumination(astronomy.Body.Moon, time).phase_fraction, 2)}
        if sample.get("altitude_deg") is not None and sample.get("azimuth_deg") is not None:
            row["moon_separation_deg"] = round(_separation(sample["altitude_deg"], sample["azimuth_deg"], moon.altitude, moon.azimuth))
        rows.append(row)
    return rows


def moonlight(sample: dict) -> float:
    """달빛이 하늘을 밝히는 정도(0~1). 달이 지평선 아래면 0이다. 달 바로 옆은 더 밝게 본다."""
    altitude = sample.get("moon_altitude_deg")
    fraction = sample.get("moon_fraction")
    if altitude is None or fraction is None or altitude <= 0:
        return 0.0
    # 반달은 보름달의 절반보다 훨씬 어둡다.
    glow = fraction ** 2 * math.sqrt(math.sin(math.radians(altitude)))
    separation = sample.get("moon_separation_deg")
    if separation is not None and separation < 30:
        glow *= 1 + (30 - separation) / 30
    return min(1.0, glow)


def _separation(altitude_a, azimuth_a, altitude_b, azimuth_b) -> float:
    a, b = math.radians(altitude_a), math.radians(altitude_b)
    cosine = math.sin(a) * math.sin(b) + math.cos(a) * math.cos(b) * math.cos(math.radians(azimuth_a - azimuth_b))
    return math.degrees(math.acos(max(-1.0, min(1.0, cosine))))
