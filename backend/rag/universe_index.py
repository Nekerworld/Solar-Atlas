"""Build a separate OpenAI Chroma index from the app catalog and Wikipedia."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import time
from urllib.parse import quote

import requests

from .chunking import chunk_document
from .config import IndexConfig
from .dataset import Record, build_plans
from .embeddings import GMSEmbeddings
from .indexing import index_plans
from .store import ChromaStore


TOPICS = """
New General Catalogue|신판일반목록
Index Catalogue|색인 목록
Messier object|메시에 천체
Caldwell catalogue|콜드웰 목록
Gaia (spacecraft)|가이아
Gaia catalogue|가이아 목록
Hipparcos Catalogue|히파르코스 목록
Henry Draper Catalogue|헨리 드레이퍼 목록
Optical Gravitational Lensing Experiment|광학 중력 렌즈 실험
Bayer designation|바이어 명명법
Flamsteed designation|플램스티드 명명법
Variable-star designation|변광성 명명법
Astronomical naming conventions|천체 명명법
Twilight|박명|시민박명|항해박명|천문박명|nautical twilight|civil twilight|astronomical twilight
Sunrise|일출
Sunset|일몰
Light pollution|광공해
Bortle scale|보틀 척도
Moonlight|달빛
Lunar phase|달의 위상
Astronomical seeing|시상
Extinction (astronomy)|대기 소광
Air mass (astronomy)|대기질량
Atmospheric refraction|대기 굴절
Limiting magnitude|한계등급
Equatorial coordinate system|적도 좌표계
Horizontal coordinate system|수평 좌표계
Galactic coordinate system|은하 좌표계
Right ascension|적경
Declination|적위
Azimuth|방위각
Parallax|시차|연주시차
Parsec|파섹
Light-year|광년
Astronomical unit|천문단위
Angular diameter|각지름|각크기
Apparent magnitude|겉보기등급
Absolute magnitude|절대등급
Surface brightness|표면밝기
Proper motion|고유운동
Radial velocity|시선속도
Celestial sphere|천구
Constellation|별자리
Asterism (astronomy)|성군
Star cluster|성단
Open cluster|산개성단
Globular cluster|구상성단
Stellar association|성협
Stellar kinematics|항성 운동학|성단 멤버십
Stellar classification|항성 분류|분광형
Binary star|쌍성
Variable star|변광성
Cepheid variable|세페이드 변광성
RR Lyrae variable|거문고자리 RR형 변광성
Hertzsprung–Russell diagram|헤르츠스프룽-러셀 도표|H–R 도표
Main sequence|주계열
Stellar evolution|항성 진화
Red giant|적색거성
Red dwarf|적색왜성
White dwarf|백색왜성
Neutron star|중성자별
Black hole|블랙홀
Nebula|성운
Molecular cloud|분자운|분자운 복합체
H II region|H II 영역
Emission nebula|방출성운
Reflection nebula|반사성운
Dark nebula|암흑성운
Planetary nebula|행성상성운
Supernova remnant|초신성 잔해
Interstellar medium|성간매질
False color|가색|합성색
Galaxy|은하
Spiral galaxy|나선은하|은하 팔
Milky Way|우리은하
Local Group|국부은하군
Planetary nomenclature|행성 지명|IAU 명명
Impact crater|충돌구|크레이터
Lunar mare|달의 바다|Mare
Mons (planetary nomenclature)|산|Mons
Vallis (planetary nomenclature)|계곡|Vallis
Planitia|평원|Planitia
Near side of the Moon|달 앞면
Far side of the Moon|달 뒷면
Libration|칭동
Barycenter|질량중심
Kepler's laws of planetary motion|케플러 법칙
Escape velocity|탈출속도
Gravity assist|중력 도움|스윙바이
Flyby (spaceflight)|근접 통과
Ephemeris|천체력
Orbital elements|궤도 요소
Orbital inclination|궤도 경사각
N-body problem|다체 문제
Inelastic collision|비탄성 충돌|천체 합체
Velocity Verlet|벨레 적분
"""

FIELDS = {
    "raDeg": "Right ascension (degrees, catalog)", "decDeg": "Declination (degrees, catalog)",
    "distancePc": "Catalog distance (pc)", "distanceReference": "Distance reference",
    "spectralType": "Spectral type", "membership": "Membership as listed in the app source",
    "gMag": "Gaia G magnitude", "bpRp": "Gaia BP−RP", "catalog": "Catalog",
    "referenceRow": "Reference row", "periodDays": "Period (days)", "latitude": "Latitude (degrees)",
    "longitude": "Longitude (degrees, source convention)", "body": "Surface body",
    "classification": "Classification", "timelineDate": "Date", "summary": "Summary",
    "featureType": "Surface feature type",
}
AGENT = {"User-Agent": "SolarAtlasRAG/1.0 (https://github.com/Nekerworld/solar-atlas-the-next)"}
REPO = "https://github.com/Nekerworld/solar-atlas-the-next"
MODEL = "text-embedding-3-large"
WIKI_TITLES = {
    "nebula:orion-a": "Orion molecular cloud complex", "nebula:orion-b": "Orion molecular cloud complex",
    "nebula:orion-complex": "Orion molecular cloud complex", "nebula:lambda-orionis": "Lambda Orionis Ring",
    "nebula:ngc-1999": "NGC 1999", "cluster:double": "Double Cluster", "black-hole:sgr-a": "Sagittarius A*",
    "galaxy:lmc": "Large Magellanic Cloud", "galaxy:smc": "Small Magellanic Cloud",
    "galaxy:m31": "Andromeda Galaxy", "galaxy:m33": "Triangulum Galaxy",
    "arm:orion": "Orion Arm", "arm:perseus": "Perseus Arm", "arm:sagittarius": "Carina–Sagittarius Arm",
    "arm:scutum": "Scutum–Centaurus Arm", "arm:norma": "Norma Arm",
    "con:Serpens Cauda": "Serpens", "con:Serpens Caput": "Serpens",
    "mission:goddard": "Robert H. Goddard", "mission:sputnik-1": "Sputnik 1",
    "mission:apollo-8-earthrise": "Earthrise", "mission:viking-1": "Viking 1",
    "mission:voyager-neptune": "Voyager 2", "mission:cassini-huygens": "Cassini–Huygens",
    "mission:rosetta-philae": "Philae (spacecraft)", "mission:new-horizons-pluto": "New Horizons",
    "mission:falcon-heavy-demo": "Falcon Heavy test flight", "mission:nuri-2": "Nuri (rocket)",
    "mission:danuri": "Danuri", "mission:dart": "Double Asteroid Redirection Test",
    "mission:osiris-rex": "OSIRIS-REx",
}


def topics():
    for line in TOPICS.strip().splitlines():
        title, name, *aliases = line.split("|")
        yield {"id": "concept:" + re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-"),
               "kind": "concept", "name": title, "displayName": name, "aliases": aliases}


def fetch_json(url, params):
    for attempt in range(3):
        try:
            response = requests.get(url, params=params, headers=AGENT, timeout=12)
            if response.ok:
                value = response.json()
                if "error" not in value:
                    return value
            if response.status_code < 500 and response.status_code != 429:
                break
        except (requests.RequestException, ValueError):
            pass
        time.sleep(1 + attempt)
    raise RuntimeError("Wikipedia API request failed")


def wikipedia(language, title):
    value = fetch_json(f"https://{language}.wikipedia.org/w/api.php", {
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "titles": title,
        "prop": "extracts|langlinks|info|pageprops", "explaintext": 1, "lllimit": 100,
    })
    page = value.get("query", {}).get("pages", [{}])[0]
    if page.get("missing") or "disambiguation" in page.get("pageprops", {}):
        return None
    return page


def wikidata_links(title):
    api = "https://www.wikidata.org/w/api.php"
    value = fetch_json(api, {"action": "wbsearchentities", "format": "json", "language": "en", "search": title})
    exact = [row for row in value.get("search", []) if row.get("label", "").casefold() == title.casefold()]
    if len(exact) != 1:
        return {}
    qid = exact[0]["id"]
    value = fetch_json(api, {"action": "wbgetentities", "format": "json", "props": "sitelinks", "ids": qid})
    return {site[:-4].replace("_", "-"): row["title"]
            for site, row in value.get("entities", {}).get(qid, {}).get("sitelinks", {}).items()
            if site.endswith("wiki") and site not in {"commonswiki", "specieswiki", "simplewiki"}}


def find_article(item):
    title = WIKI_TITLES.get(item["id"], item["name"])
    korean = item.get("displayName") or ""
    ko = wikipedia("ko", korean) if re.search(r"[가-힣]", korean) else None
    options = {"ko": ko} if ko else {}
    if not ko or len(ko.get("extract", "")) < 100:
        title = f"{title} ({item['body']})" if item["kind"] == "surface-place" and item.get("body") != "Earth" else title
        english = wikipedia("en", title)
        if english:
            options["en"] = english
        links = {link["lang"]: link["title"] for page in (ko, english) if page for link in page.get("langlinks", [])}
        if not links and not english:
            links = wikidata_links(item["name"])
        for language in dict.fromkeys(["ko", "en", "de", "fr", "ja", "es", *sorted(links)]):
            if language in links and language not in options and re.fullmatch(r"[a-z][a-z0-9-]{1,20}", language):
                options[language] = wikipedia(language, links[language])
            chosen = options.get(language)
            if chosen and len(chosen.get("extract", "")) >= 100:
                return language, chosen
        return None
    return "ko", ko


def eligible(item):
    name = item["name"]
    if item["kind"] == "concept":
        return True
    if item["id"].startswith(("star:gaia-reference:", "star:ogle:")):
        return False
    if item["id"].startswith("star:cluster:") and not item.get("hasProperName"):
        return False
    return not re.match(r"^(Gaia|HIP|OGLE|2MASS|TYC)[\s·-]", name, re.I)


def surface_titles(item):
    name, body = item["name"], item["body"]
    if item.get("featureType") == "crater":
        qualifier = {"Moon": "lunar crater", "Mars": "Martian crater"}.get(body, "crater")
        return [f"{name} ({qualifier})", f"{name} (crater)", f"{name} ({body})"]
    if item.get("featureType") == "landing" or re.search(
        r"\b(Mare|Maria|Mons|Montes|Vallis|Valles|Planitia|Planum|Rupes|Fossa|Fossae|Rima|Rimae|"
        r"Lacus|Palus|Sinus|Chasma|Chasmata|Patera|Corona|Dorsum|Dorsa|Terra|Regio|Sulci|Colles|Catena)\b", name
    ):
        return [name]
    if body == "Earth":
        return [name]
    descriptor = {"Moon": "lunar", "Mars": "Martian"}.get(body)
    return [f"{name} ({body})", *([f"{name} ({descriptor} feature)"] if descriptor else [])]


def surface_article_matches(item, article):
    language, page = article
    if language != "ko":
        return True  # Alternate language pages are linked from the checked English article.
    intro = page.get("extract", "")[:620]
    body_term = {"Moon": "달", "Mars": "화성", "Earth": "지구"}.get(item.get("body"))
    if body_term and body_term not in intro:
        return False
    if item.get("featureType") == "crater":
        return bool(re.search(r"분화구|크레이터|충돌구", intro))
    return True


def english_pages(titles):
    if not titles:
        return {}
    query = fetch_json("https://en.wikipedia.org/w/api.php", {
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1,
        "titles": "|".join(titles), "prop": "extracts|langlinks|info|pageprops",
        "exintro": 1, "exlimit": 20, "explaintext": 1, "lllimit": 100,
    }).get("query", {})
    redirects = {row["from"]: row["to"] for key in ("normalized", "redirects") for row in query.get(key, [])}
    pages = {row["title"]: row for row in query.get("pages", []) if row.get("pageid")}
    result = {}
    for title in titles:
        resolved = redirects.get(title, title)
        page = pages.get(redirects.get(resolved, resolved))
        if page and "disambiguation" not in page.get("pageprops", {}):
            result[title] = page
    return result


def surface_batch(group):
    names = {item["id"]: surface_titles(item) for item in group}
    pages = english_pages(list(dict.fromkeys(title for values in names.values() for title in values)))
    for item in group:
        selected = None
        korean = item.get("displayName") or ""
        if re.search(r"[가-힣]", korean):
            try:
                direct = wikipedia("ko", korean)
            except RuntimeError:
                direct = None
            if direct and len(direct.get("extract", "")) >= 100 and surface_article_matches(item, ("ko", direct)):
                selected = ("ko", direct)
        if not selected:
            for title in names[item["id"]]:
                page = pages.get(title)
                if not page:
                    continue
                extract = page.get("extract", "")
                term = {"Moon": "lunar", "Mars": "martian"}.get(item["body"], item["body"].casefold())
                if item["body"] != "Earth" and term not in extract.casefold() and item["body"].casefold() not in extract.casefold():
                    continue
                links = {link["lang"]: link["title"] for link in page.get("langlinks", [])}
                for language in dict.fromkeys(["ko", "en", "de", "fr", "ja", "es", *sorted(links)]):
                    candidate = page if language == "en" else (
                        wikipedia(language, links[language]) if language in links
                        and re.fullmatch(r"[a-z][a-z0-9-]{1,20}", language) else None)
                    if candidate and len(candidate.get("extract", "")) >= 100:
                        selected = (language, candidate)
                        break
                if selected:
                    break
        yield {"id": item["id"], "status": "found" if selected else "missing", "article": selected}


def reference_alias_batch(group):
    # Use catalog identifiers to avoid treating a generic alias as a page match.
    identifier = re.compile(r"^(?:NGC|IC|HIP|HD|HR|GJ|Gliese|Messier|Caldwell|LHS|HAT-P|TOI)[ -]?\d+[a-z]?$", re.I)
    names = {item["id"]: [alias for alias in (item.get("aliases") or [])
                           if isinstance(alias, str) and identifier.fullmatch(alias)][:3] for item in group}
    pages = english_pages(list(dict.fromkeys(title for values in names.values() for title in values)))
    for item in group:
        selected = None
        for name in names[item["id"]]:
            page = pages.get(name)
            if not page or len(page.get("extract", "")) < 100:
                continue
            links = {link["lang"]: link["title"] for link in page.get("langlinks", [])}
            korean = wikipedia("ko", links["ko"]) if "ko" in links else None
            selected = ("ko", korean) if korean and len(korean.get("extract", "")) >= 100 else ("en", page)
            break
        yield {"id": item["id"], "status": "found" if selected else "missing", "article": selected}


def with_source_metadata(row):
    article = row.get("article")
    if not article:
        return {**row, "source_language": None, "source_url": None, "revision_id": None}
    language, page = article
    origin = f"https://{language}.wikipedia.org"
    return {**row, "source_language": language,
            "source_url": f"{origin}/wiki/{quote(page['title'].replace(' ', '_'))}",
            "revision_id": page.get("lastrevid")}


def crawl(items, cache, *, retry_missing=False):
    cached = {}
    if cache.is_file():
        with cache.open(encoding="utf-8") as stream:
            cached = {row["id"]: row for row in map(json.loads, stream)}
        temporary = cache.with_suffix(".jsonl.tmp")
        with temporary.open("w", encoding="utf-8") as output:
            for row in cached.values():
                output.write(json.dumps(with_source_metadata(row), ensure_ascii=False) + "\n")
        temporary.replace(cache)
    searched = {key for key, row in cached.items() if row["status"] == "missing"}
    for item in items:
        row = cached.get(item["id"])
        if row and (row["status"] == "error"
                    or (row["status"] == "missing" and (retry_missing or item["id"] in WIKI_TITLES))
                    or (row.get("article") and item["kind"] == "surface-place"
                        and not surface_article_matches(item, row["article"]))):
            del cached[item["id"]]
    candidates = [item for item in items if eligible(item) and item["id"] not in cached]
    places = [item for item in candidates if item["kind"] == "surface-place"]
    aliases = [item for item in candidates if item["kind"] != "surface-place" and item["id"] in searched
               and item["id"] not in WIKI_TITLES]
    alias_ids = {item["id"] for item in aliases}
    others = [item for item in candidates if item["kind"] != "surface-place" and item["id"] not in alias_ids]
    print(f"Wikipedia: {len(others)} direct / {len(aliases)} alias checks / {len(places)} surface places; {len(cached)} cached", flush=True)

    def collect(item):
        try:
            article = find_article(item)
            return {"id": item["id"], "status": "found" if article else "missing", "article": article}
        except RuntimeError:
            return {"id": item["id"], "status": "error"}

    def collect_places(group):
        try:
            return list(surface_batch(group))
        except RuntimeError:
            return [{"id": item["id"], "status": "error"} for item in group]

    def collect_aliases(group):
        try:
            return list(reference_alias_batch(group))
        except RuntimeError:
            return [{"id": item["id"], "status": "error"} for item in group]

    with cache.open("a", encoding="utf-8") as output, ThreadPoolExecutor(max_workers=5) as pool:
        reference_rows = pool.map(collect, others)
        alias_rows = (row for group in pool.map(collect_aliases,
                      [aliases[start:start + 16] for start in range(0, len(aliases), 16)]) for row in group)
        batches = [places[start:start + 16] for start in range(0, len(places), 16)]
        place_rows = (row for group in pool.map(collect_places, batches) for row in group)
        from itertools import chain
        for count, row in enumerate(chain(reference_rows, alias_rows, place_rows), 1):
            row = with_source_metadata(row)
            output.write(json.dumps(row, ensure_ascii=False) + "\n")
            output.flush()
            cached[row["id"]] = row
            if count % 25 == 0 or count == len(candidates):
                print(f"Wikipedia: {count}/{len(candidates)} · {row['id']}", flush=True)
    print("Wikipedia status:", dict(Counter(row["status"] for row in cached.values())), flush=True)
    print("Source languages:", dict(Counter(row.get("article")[0] for row in cached.values() if row.get("article"))), flush=True)
    return cached


def profile(item):
    item_id = item["id"]
    name = item["name"]
    display = item.get("displayName") or name
    aliases = list(dict.fromkeys(str(value) for value in [name, display, *(item.get("aliases") or [])] if value))
    text = f"{display} ({name}) — {item['kind']}. Identifiers: {', '.join(aliases)}."
    parent = item.get("parentId") or ""
    if parent:
        text += f" Parent catalog ID: {parent}."
    for key, label in FIELDS.items():
        value = item.get(key)
        if isinstance(value, (str, float, int)) and value != "":
            text += f" {label}: {value}."
    source = item.get("structureReference") or item.get("source") or item.get("provenance")
    if not isinstance(source, str) or not source.startswith("https://"):
        source = REPO
    return Record(item_id, text, {
        "item_id": item_id, "name_ko": display, "name_en": name, "type": item["kind"], "parent_id": parent,
        "aliases_json": json.dumps(aliases, ensure_ascii=False), "source_url": source,
    })


def wiki_records(item, article, config):
    if item["kind"] == "surface-place" and not surface_article_matches(item, article):
        return
    language, page = article
    revision = str(page.get("lastrevid", ""))
    title = page["title"]
    article_id = f"{language}wiki:{page['pageid']}"
    origin = f"https://{language}.wikipedia.org"
    uri = f"{origin}/wiki/{quote(title.replace(' ', '_'))}"
    paragraphs = [{"id": str(index), "text": text} for index, text in enumerate(
        re.split(r"\n{2,}", page["extract"])) if text.strip()]
    pieces = chunk_document({"document_id": article_id, "paragraphs": paragraphs},
                            config.chunk_size, config.chunk_overlap)
    for piece in pieces:
        yield Record(f"{item['id']}:{article_id}:{piece['chunk_index']}", piece["text"], {
            "item_id": item["id"], "document_id": article_id, "title": title, "role": "own",
            "source_url": uri, "revision_id": revision,
            "revision_url": f"{origin}/w/index.php?oldid={revision}" if revision else uri,
            "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
            "source_language": language, "index_language": language, "is_translation": False,
            "section": piece["section"], "chunk_index": piece["chunk_index"],
        })


def write_batches(store, collection, records, embeddings, label):
    total = 0
    embedded = 0
    batch_size = embeddings.batch_size
    iterator = iter(records)
    from itertools import islice
    with ThreadPoolExecutor(max_workers=4) as pool:
        while window := list(islice(iterator, 4 * batch_size)):
            found = collection.get(ids=[record.id for record in window], include=["metadatas"])
            existing = dict(zip(found["ids"], found["metadatas"]))
            pending = [record for record in window if (existing.get(record.id) or {}).get("record_hash") != record.fingerprint]
            batches = [pending[start:start + batch_size] for start in range(0, len(pending), batch_size)]
            futures = [pool.submit(embeddings.embed_documents, [record.text for record in batch]) for batch in batches]
            for batch, future in zip(batches, futures):
                store.upsert(collection, batch, future.result())
                embedded += len(batch)
            total += len(window)
            print(f"{label}: {total} processed, {embedded} embedded", flush=True)
    print(f"{label}: {total} processed, {embedded} embedded", flush=True)


def audit(store, config, items, wiki_cache):
    expected = {item["id"] for item in items}
    stored = set()
    for offset in range(0, store.profiles.count(), 4000):
        stored.update(store.profiles.get(limit=4000, offset=offset, include=[])["ids"])
    wiki = {}
    with wiki_cache.open(encoding="utf-8") as stream:
        for line in stream:
            row = json.loads(line)
            wiki[row["id"]] = row
    eligible_ids = {item["id"] for item in items if eligible(item)}
    status = Counter(wiki.get(key, {}).get("status", "pending") for key in eligible_ids)
    languages = Counter(row["article"][0] for key, row in wiki.items() if key in eligible_ids and row.get("article"))
    expected_documents = {record.id for item in items if (article := wiki.get(item["id"], {}).get("article"))
                          for record in wiki_records(item, article, config)}
    present_documents = set()
    for offset in range(0, store.documents.count(), 4000):
        present_documents.update(store.documents.get(limit=4000, offset=offset, include=[])["ids"])
    result = {
        "model": config.model, "dimensions": config.dimensions,
        "catalog_profiles": len(expected & stored), "catalog_profiles_expected": len(expected),
        "profiles_total": len(stored), "chunks_total": len(present_documents),
        "wiki_status": dict(status), "wiki_languages": dict(languages),
        "wiki_articles_unique": len({(row["article"][0], row["article"][1]["pageid"])
                                     for key, row in wiki.items() if key in eligible_ids and row.get("article")}),
        "wiki_chunks_missing": len(expected_documents - present_documents),
    }
    print(json.dumps(result, ensure_ascii=False), flush=True)
    return result


def main():
    root = Path(__file__).resolve().parents[2]
    output = root / "crawling/data/universe_v1"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path, nargs="?", default=output / "catalog.jsonl")
    parser.add_argument("--index-dir", type=Path, default=root / "backend/chroma_db_universe_openai_v1")
    parser.add_argument("--wiki-cache", type=Path, default=output / "wikipedia.jsonl")
    parser.add_argument("--phase", choices=["wiki", "base", "catalog", "documents", "audit", "resume", "all"], default="all")
    parser.add_argument("--kind", action="append", help="Limit this run to selected catalog kinds; repeat to combine kinds.")
    parser.add_argument("--retry-missing", action="store_true", help="Search again for entries without a Wikipedia match.")
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--activate", action="store_true", help="Write ready.json after a successful full audit.")
    args = parser.parse_args()
    if args.activate and (args.phase not in {"audit", "resume"} or args.kind):
        parser.error("--activate requires an unfiltered audit or resume")
    index_dir = args.index_dir.resolve()
    if index_dir in {(root / "backend/chroma_db").resolve(), (root / "backend/chroma_db_gemini").resolve()}:
        parser.error("Use a new index directory. The existing GPT and Gemini indexes are preserved.")
    config = IndexConfig(root / "crawling/data/solar_v1/processed", index_dir, root / ".env",
                         model=MODEL, batch_size=args.batch_size)
    config.validate()
    items = [*topics()]
    with args.catalog.open(encoding="utf-8") as stream:
        for line in stream:
            item = json.loads(line)
            item["name"] = item.get("name") or item.get("displayName") or item["id"]
            items.append(item)
    if args.kind:
        items = [item for item in items if item["kind"] in args.kind]
    if args.phase == "wiki":
        crawl(items, args.wiki_cache, retry_missing=args.retry_missing)
        return
    store = ChromaStore(config, create=args.phase != "audit")
    def audit_result():
        result = audit(store, config, items, args.wiki_cache)
        if args.activate:
            if (result["catalog_profiles"] != result["catalog_profiles_expected"]
                    or result["wiki_status"].get("pending", 0) or result["wiki_chunks_missing"]):
                raise SystemExit("Index audit is incomplete. Resume collection and indexing before activation.")
            marker = index_dir / "ready.json"
            temporary = marker.with_suffix(".tmp")
            temporary.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            temporary.replace(marker)

    if args.phase == "audit":
        audit_result()
        return
    embeddings = GMSEmbeddings(config)
    if args.phase in {"base", "all"}:
        plans, _ = build_plans(config, include_english_originals=True)
        print("Solar baseline:", index_plans(config, plans, store, embeddings, progress=lambda message: print(message, flush=True)), flush=True)
    if args.phase in {"catalog", "resume", "all"}:
        write_batches(store, store.profiles, map(profile, items), embeddings, "Catalog profiles")
    if args.phase in {"documents", "resume", "all"}:
        results = crawl(items, args.wiki_cache) if args.phase == "all" else {}
        if not results:
            with args.wiki_cache.open(encoding="utf-8") as stream:
                results = {row["id"]: row for row in map(json.loads, stream)}
        chunks = (record for item in items if (article := results.get(item["id"], {}).get("article"))
                  for record in wiki_records(item, article, config))
        write_batches(store, store.documents, chunks, embeddings, "Wikipedia chunks")
    print(f"Chroma: {store.profiles.count()} profiles / {store.documents.count()} chunks", flush=True)
    if args.phase == "resume":
        audit_result()


if __name__ == "__main__":
    main()
