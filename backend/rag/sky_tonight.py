"""오늘 밤 하늘 스킬: 행성·달의 위치를 코드(astronomy-engine)로 계산해 근거로 넘긴다.

기준: 서울(위도 37.5665, 경도 126.978), 한국 표준시 밤 9시. 질문에 '내일'·'모레'나 YYYY-MM-DD가 있으면 그 날.
"""
import re
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import astronomy

KST = ZoneInfo("Asia/Seoul")
SEOUL = (37.5665, 126.978, "서울")
BODIES = [(astronomy.Body.Moon, "달"), (astronomy.Body.Mercury, "수성"), (astronomy.Body.Venus, "금성"),
          (astronomy.Body.Mars, "화성"), (astronomy.Body.Jupiter, "목성"), (astronomy.Body.Saturn, "토성"),
          (astronomy.Body.Uranus, "천왕성"), (astronomy.Body.Neptune, "해왕성")]
DIRECTIONS = ["북", "북북동", "북동", "동북동", "동", "동남동", "남동", "남남동", "남", "남남서", "남서", "서남서", "서", "서북서", "북서", "북북서"]
SOURCE = "https://github.com/cosinekitty/astronomy"


def night_of(question, today=None):
    today = today or datetime.now(KST).date()
    explicit = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", question)
    if explicit:
        return date.fromisoformat(explicit[1])
    return today + timedelta(days=2 if "모레" in question else 1 if "내일" in question else 0)


def moon_phase_name(angle):
    names = [(22.5, "삭(그믐달 직후)"), (67.5, "초승달"), (112.5, "상현달"), (157.5, "차오르는 달"), (202.5, "보름달"),
             (247.5, "기우는 달"), (292.5, "하현달"), (337.5, "그믐달"), (360.1, "삭")]
    return next(name for limit, name in names if angle < limit)


def to_kst(when):
    return when.Utc().replace(tzinfo=ZoneInfo("UTC")).astimezone(KST).strftime("%H:%M") if when else "없음"


def tonight(question, today=None):
    day = night_of(question, today)
    lat, lon, place = SEOUL
    observer = astronomy.Observer(lat, lon, 0)
    moment = astronomy.Time.Make(*datetime.combine(day, time(21, 0), KST).astimezone(ZoneInfo("UTC")).timetuple()[:6])
    noon = astronomy.Time.Make(*datetime.combine(day, time(12, 0), KST).astimezone(ZoneInfo("UTC")).timetuple()[:6])
    midnight = astronomy.Time.Make(*datetime.combine(day, time(0, 0), KST).astimezone(ZoneInfo("UTC")).timetuple()[:6])
    sunset = astronomy.SearchRiseSet(astronomy.Body.Sun, observer, astronomy.Direction.Set, noon, 1)
    lines = [f"{place} 기준 {day.isoformat()} 밤 9시(한국 표준시) 하늘, 해 지는 시각 {to_kst(sunset)}"]
    visible = []
    for body, name in BODIES:
        equ = astronomy.Equator(body, moment, observer, True, True)
        hor = astronomy.Horizon(moment, observer, equ.ra, equ.dec, astronomy.Refraction.Normal)
        mag = astronomy.Illumination(body, moment).mag
        rise = astronomy.SearchRiseSet(body, observer, astronomy.Direction.Rise, midnight, 1)
        setting = astronomy.SearchRiseSet(body, observer, astronomy.Direction.Set, noon, 1)
        direction = DIRECTIONS[int((hor.azimuth + 11.25) // 22.5) % 16]
        state = f"고도 {hor.altitude:.0f}°, {direction}쪽 하늘" if hor.altitude > 0 else "지평선 아래"
        extra = ""
        if body == astronomy.Body.Moon:
            angle = astronomy.MoonPhase(moment)
            extra = f", 위상 {moon_phase_name(angle)}(밝은 면 {astronomy.Illumination(body, moment).phase_fraction * 100:.0f}%)"
        lines.append(f"{name}: {state}, 밝기 {mag:.1f}등급, 뜨는 시각 {to_kst(rise)}, 지는 시각 {to_kst(setting)}{extra}")
        if mag > 6:
            extra += ", 맨눈으로는 보기 어려움(쌍안경·망원경 필요)"
        if hor.altitude > 5:
            visible.append(name if mag <= 6 else f"{name}(망원경)")
    lines.append("밤 9시에 고도 5° 이상으로 보이는 천체: " + (", ".join(visible) if visible else "없음"))
    text = "\n".join(lines)
    return [{"id": f"sky-tonight:{day}", "text": text, "distance": 0.0,
             "metadata": {"item_id": "", "document_id": f"sky-tonight:{day}", "title": "아틀라스 하늘 계산 (astronomy-engine)",
                          "source_url": SOURCE, "section": f"{place} {day} 밤 하늘", "role": "own",
                          "source_language": "ko", "index_language": "ko"}}], f"{place} {day} 21:00 · 보이는 천체 {', '.join(visible) or '없음'}"
