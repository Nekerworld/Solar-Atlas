"""크로니클 사진 무대용 이미지 링크 카탈로그를 만든다.

이미지는 내려받지 않고 위키미디어 공용(upload.wikimedia.org) 썸네일 링크와 출처만 모은다.
- 입력: frontend/public/data/chronicle/photos/SOURCE.json (임무별 영문 위키백과 문서·대표 사진)
- 출력: frontend/public/data/chronicle/slides.json
    { "<임무 id>": [{ "src": 썸네일 URL(가로 1600), "page": 공용 파일 페이지, "w", "h",
                      "desc": 영문 설명, "credit": 저작자, "license": 라이선스 }] }

실행: venv/Scripts/python.exe scripts/build_chronicle_slides.py
"""
import html
import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import unquote

import requests

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "frontend/public/data/chronicle/photos/SOURCE.json"
OUT = ROOT / "frontend/public/data/chronicle/slides.json"
WIDTH = 1600
PER_MISSION = 24
HEADERS = {"User-Agent": "SolarAtlasChronicle/1.0 (educational project; image link catalog)"}
SKIP = re.compile(r"(logo|insignia|universal.studios|lions|stamp|poster|terrazzo|parade|medallion|crab.nebula|flag|icon|symbol|map|diagram|chart|graph|plot|seal|emblem|signature|commons-|wiki|question_book|edit-clear|ambox|crystal|nuvola|padlock|portal|audio|speaker|\.svg$|\.gif$|\.tif|\.ogg|\.webm|\.pdf)", re.I)
session = requests.Session()
session.headers.update(HEADERS)


def api(url, params):
    params = {**params, "format": "json", "formatversion": 2}
    for attempt in range(8):
        response = session.get(url, params=params, timeout=30)
        if response.status_code == 429:
            time.sleep(int(response.headers.get("Retry-After", 0) or 0) or 10 * (attempt + 1))
            continue
        response.raise_for_status()
        return response.json()
    raise RuntimeError(f"rate limited: {url}")


def article_files(article_url):
    title = unquote(article_url.rsplit("/wiki/", 1)[1])
    data = api("https://en.wikipedia.org/w/api.php", {"action": "query", "prop": "images", "titles": title, "imlimit": 200, "redirects": 1})
    pages = data.get("query", {}).get("pages", [])
    return [image["title"] for page in pages for image in page.get("images", [])]


def strip(text):
    text = re.sub(r"<[^>]+>", " ", text or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def file_info(titles):
    out = {}
    for i in range(0, len(titles), 40):
        data = api("https://commons.wikimedia.org/w/api.php", {
            "action": "query", "prop": "imageinfo", "titles": "|".join(titles[i:i + 40]),
            "iiprop": "url|size|extmetadata|mime", "iiurlwidth": WIDTH,
        })
        for page in data.get("query", {}).get("pages", []):
            info = (page.get("imageinfo") or [None])[0]
            if not info or info.get("mime") not in ("image/jpeg", "image/png"):
                continue
            if info.get("width", 0) < 640:
                continue
            meta = info.get("extmetadata", {})
            out[page["title"]] = {
                "src": info.get("thumburl") or info["url"],
                "page": info.get("descriptionurl"),
                "w": info.get("thumbwidth") or info["width"],
                "h": info.get("thumbheight") or info["height"],
                "desc": strip(meta.get("ImageDescription", {}).get("value"))[:260],
                "credit": strip(meta.get("Artist", {}).get("value"))[:120],
                "license": strip(meta.get("LicenseShortName", {}).get("value")),
            }
    return out


def commons_title(url):
    name = unquote(url.rsplit("/", 1)[1])
    return name if name.startswith("File:") else "File:" + name.split(":", 1)[-1]


PICKS = ROOT / "scripts/chronicle_slide_picks.json"


def search_files(query, limit=8):
    data = api("https://commons.wikimedia.org/w/api.php", {
        "action": "query", "list": "search", "srsearch": f"{query} filetype:bitmap", "srnamespace": 6, "srlimit": limit,
    })
    return [hit["title"] for hit in data.get("query", {}).get("search", [])]


def build_picks(catalog):
    """주요 임무 챕터별 사진: chronicle_slide_picks.json의 검색어(또는 File:이름)를 공용 사진으로 바꾼다.
    같은 챕터 id가 두 번 나오면 두 번째부터 'id#2'처럼 적는다."""
    picks = json.loads(PICKS.read_text(encoding="utf8"))
    out = catalog.get("_picks", {})
    for mission, chapters in picks.items():
        only = [a for a in sys.argv[1:] if not a.startswith("--")]
        if mission.startswith("_") or (only and mission not in only):
            continue
        used, result = set(), {}
        for chapter, query in chapters.items():
            if not query:
                continue
            titles = [query.replace("_", " ")] if query.startswith("File:") else search_files(query)
            titles = [t for t in titles if not SKIP.search(t) and t not in used]
            info = file_info(titles) if titles else {}
            pick = next((t for t in titles if t in info), None)
            if pick:
                used.add(pick)
                result[chapter] = info[pick]
            print(f"{mission}/{chapter}: {pick or '(없음)'}")
            time.sleep(1)
        out[mission] = result
        catalog["_picks"] = out
        OUT.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf8")


def main():
    source = json.loads(SOURCE.read_text(encoding="utf8"))
    catalog = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() and "--fresh" not in sys.argv else {}
    if "--picks" in sys.argv:
        build_picks(catalog)
        return
    for mission, entry in source.items():
        if mission.startswith(("_", "ms-")) or not isinstance(entry, dict) or mission in catalog:
            continue
        # 대표 사진·추가 사진(사람이 고른 것)을 먼저, 그다음 위키백과 문서 속 사진
        titles = [commons_title(entry["commons"])] if entry.get("commons") else []
        titles += [commons_title(more["commons"]) for more in entry.get("more", []) if more.get("commons")]
        if entry.get("article"):
            try:
                titles += article_files(entry["article"])
            except Exception as error:  # noqa: BLE001
                print(f"  ! {mission}: {error}")
        seen, ordered = set(), []
        for title in titles:
            key = title.replace(" ", "_").lower()
            if key in seen or SKIP.search(title):
                continue
            seen.add(key)
            ordered.append(title.replace("_", " "))
        info = file_info(ordered[:60])
        slides = [info[t] for t in ordered if t in info][:PER_MISSION]
        catalog[mission] = slides
        print(f"{mission}: {len(slides)}")
        OUT.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        time.sleep(2)
    print(f"total missions {len(catalog)} · {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
