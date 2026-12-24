"""Read-only evidence from Atlas content and the Korean rise/set service."""
import json
import os
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

import requests
from django.db import DatabaseError
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[2]
ATLAS_URL = "https://nekerworld.github.io/Solar-Atlas/"
KASI_URL = "https://apis.data.go.kr/B090041/openapi/service/RiseSetInfoService/getAreaRiseSetInfo"
KASI_DOC = "https://www.data.go.kr/data/15012688/openapi.do"
OBSERVATION = re.compile(r"일출|일몰|월출|월몰|박명|(?:해|달)(?:가|이)\s*(?:뜨|떠|지)|sunrise|sunset|moonrise|moonset", re.I)
CITY = re.compile(r"서울|부산|인천|대전|대구|울산|광주|제주|수원|세종|춘천|강릉|전주|청주|창원")
TIME = {"sunrise": "일출", "sunset": "일몰", "moonrise": "월출", "moonset": "월몰",
        "civilm": "시민박명 아침", "civile": "시민박명 저녁",
        "nautm": "항해박명 아침", "naute": "항해박명 저녁",
        "astm": "천문박명 아침", "aste": "천문박명 저녁"}


def evidence(key, owner, title, text, url, section):
    return {"id": key, "text": text, "distance": 0.0,
            "metadata": {"item_id": owner, "document_id": key, "title": title,
                         "source_url": url, "section": section,
                         "source_language": "ko", "index_language": "ko"}}


def atlas_evidence(item_id, question, plan):
    from api.models import ChronicleMission

    normalized = re.sub(r"[\W_]+", "", (question + " " + plan["search_question"]).casefold())
    selected = plan["target_ids"] or [item_id]
    requested = {key[8:] for key in selected if key and key.startswith("mission:")}
    matches = []
    try:
        for mission_id, meta in ChronicleMission.objects.values_list("id", "metadata"):
            aliases = [meta.get("title", ""), *meta.get("aliases", [])]
            found = any(len(alias) >= 4 and re.sub(r"[\W_]+", "", alias.casefold()) in normalized
                        for alias in aliases if isinstance(alias, str) and alias not in ("SpaceX", "NASA"))
            if found:
                matches.append(mission_id)
        # Explicit mission references override the currently selected mission.
        ids = (matches or sorted(requested))[:3]
        missions = list(ChronicleMission.objects.filter(id__in=ids).prefetch_related("chapters"))
        chunks = []
        for mission in missions:
            owner = "mission:" + mission.id
            title = mission.metadata.get("title", mission.id)
            source = mission.metadata.get("source") or ATLAS_URL
            description = mission.metadata.get("summary", "")
            if description:
                chunks.append(evidence(owner, owner, "Solar Atlas 크로니클 — " + title,
                    f"임무 날짜: {mission.timeline_date}\n아틀라스 임무 개요: {description}",
                    source, "임무 개요"))
            lines = [f"{c.data.get('title', c.chapter_id)} | {c.data.get('start', '')} | {c.data.get('text', '')}"
                     for c in mission.chapters.all()]
            if lines:
                chunks.append(evidence(owner+":chapters", owner, "Solar Atlas 크로니클 — " + title,
                    "Solar Atlas의 임무 재현 타임라인\n" + "\n".join(lines), ATLAS_URL, "챕터"))
    except DatabaseError:
        chunks = []
    try:
        if any(key and not key.startswith("mission:") for key in selected):
            data = json.loads((ROOT / "frontend/src/data/codexContent.json").read_text(encoding="utf-8"))
            for key in selected[:4]:
                entry = data.get(key, {})
                for i, (heading, text) in enumerate(entry.get("sections", [])[:8]):
                    if text:
                        chunks.append(evidence(f"codex:{key}:{i}", key, "Solar Atlas 코덱스",
                                               text, ATLAS_URL, heading))
    except (OSError, ValueError):
        pass
    return chunks


def rise_set_evidence(question, query, env_file):
    if not OBSERVATION.search(question):
        return []
    city = CITY.search(query) or CITY.search(question)
    if not city:
        return []
    key = os.getenv("KASI_DATA_GO_KR_KEY")
    if key is None:
        key = dotenv_values(env_file).get("KASI_DATA_GO_KR_KEY")
    if not key:
        return []
    combined = question + " " + query
    explicit = re.search(r"\b\d{4}-\d{2}-\d{2}\b", combined)
    try:
        if explicit:
            day = date.fromisoformat(explicit[0])
        else:
            # Do not silently answer today for an unrecognized date expression.
            offset = next((offset for word, offset in (("모레", 2), ("내일", 1), ("오늘", 0))
                           if word in question), None)
            if offset is None:
                return []
            day = datetime.now(ZoneInfo("Asia/Seoul")).date() + timedelta(days=offset)
        response = requests.get(KASI_URL, params={"serviceKey": key, "locdate": day.strftime("%Y%m%d"),
                                "location": city[0]}, timeout=6)
        response.raise_for_status()
        xml = ElementTree.fromstring(response.content)
    except (requests.RequestException, ElementTree.ParseError, ValueError):
        return []
    row = xml.find(".//item")
    if row is None or (row.findtext("locdate") or "").strip() != day.strftime("%Y%m%d"):
        return []
    values = [f"{label}: {value[:2]}:{value[2:]}"
              for field, label in TIME.items() if re.fullmatch(r"\d{4}", value := (row.findtext(field) or "").strip())]
    if not values:
        return []
    return [evidence(f"kasi:{city[0]}:{day}", "sol:Earth", "한국천문연구원 출몰시각 정보",
                     f"{city[0]} {day} (한국 표준시)\n" + "\n".join(values), KASI_DOC, "지역별 해·달 출몰")]
