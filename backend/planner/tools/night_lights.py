"""관측지 주변의 밤 불빛. NASA Black Marble(2016년 야간 위성 사진, GIBS 타일)의 밝기로 어림한다.

하늘 밝기를 잰 값이 아니라 주변 30km 불빛의 세기다. 가까운 불빛일수록 크게 센다.
타일 번호(2.25도 칸)만 요청하므로 관측지의 정확한 좌표는 밖으로 나가지 않는다.
"""
from __future__ import annotations

import io
import math
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

import requests
from PIL import Image

from planner.config import settings
from planner.tools.responses import fail, ok

TOOL = "get_night_lights"
PROVIDER = "nasa_gibs"
URL = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/VIIRS_Black_Marble/default/2016-01-01/500m/7/{row}/{column}.png"
TILE = 512
PIXEL = 2.25 / TILE
KM_PER_DEGREE = 111.2
RADIUS_KM = 30
NEAR_KM = 3
# 불빛이 없는 땅과 바다도 푸른빛으로 조금 밝다. 그 바탕의 붉은 성분은 30을 넘지 않는다.
BACKGROUND = 30

LEVELS = ((.03, "very_dark"), (.08, "dark"), (.2, "some"), (.5, "bright"), (math.inf, "city"))


@lru_cache(maxsize=24)
def _tile(row: int, column: int) -> bytes:
    response = requests.get(URL.format(row=row, column=column), timeout=settings.tool_timeout_sec)
    response.raise_for_status()
    image = Image.open(io.BytesIO(response.content)).convert("RGB")
    if image.size != (TILE, TILE):
        raise ValueError("tile size")
    return image.getchannel("R").tobytes()


def get_night_lights(latitude: float, longitude: float) -> dict:
    if not (abs(latitude) <= 75 and abs(longitude) <= 180):
        return fail(TOOL, "INVALID_INPUT", "밤 불빛 자료가 없는 곳입니다.")
    y, x = (90 - latitude) / PIXEL, (longitude + 180) / PIXEL
    narrow = math.cos(math.radians(latitude))
    tall = int(RADIUS_KM / KM_PER_DEGREE / PIXEL) + 1
    wide = int(RADIUS_KM / KM_PER_DEGREE / PIXEL / narrow) + 1
    columns = int(360 / PIXEL)
    rows = range(int(y) - tall, int(y) + tall + 1)
    spots = range(int(x) - wide, int(x) + wide + 1)
    needed = {(row // TILE, spot % columns // TILE) for row in (rows[0], rows[-1]) for spot in (spots[0], spots[-1])}
    try:
        with ThreadPoolExecutor(max_workers=4) as pool:
            tiles = dict(zip(needed, pool.map(lambda key: _tile(*key), needed)))
    except (requests.RequestException, OSError, ValueError):
        return fail(TOOL, "LIGHTS_UNAVAILABLE", "밤 불빛 자료를 불러오지 못했습니다.")
    total = weight = 0.0
    for row in rows:
        for spot in spots:
            away = math.hypot(row + .5 - y, (spot + .5 - x) * narrow) * PIXEL * KM_PER_DEGREE
            if away > RADIUS_KM:
                continue
            near = 1 / (1 + (away / NEAR_KM) ** 2)
            column = spot % columns
            red = tiles[row // TILE, column // TILE][row % TILE * TILE + column % TILE]
            total += near * max(0, red - BACKGROUND) / (255 - BACKGROUND)
            weight += near
    brightness = round(total / weight, 3)
    return ok(TOOL, {"brightness": brightness, "level": next(name for limit, name in LEVELS if brightness < limit)}, PROVIDER, URL)
