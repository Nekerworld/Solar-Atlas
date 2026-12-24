"""Build a small attributed Codex snapshot from the existing Wikipedia crawl."""

import argparse
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/"
MAX_WORDS = 25

# The app's case-insensitive IDs omit several catalog numbers and spaces.
SOLAR_ALIASES = {
    "(136108) haumea": "haumea", "136472 makemake": "makemake", "halley's comet": "halley",
    "tempel 1": "tempel1", "67p/churyumov–gerasimenko": "churyumovgerasimenko",
    "comet encke": "encke", "international space station": "iss", "tiangong space station": "tiangong",
    "hubble space telescope": "hubble", "james webb space telescope": "jameswebb",
    "voyager 1": "voyager1", "voyager 2": "voyager2", "new horizons": "newhorizons",
    "asteroid belt": "asteroidbelt", "kuiper belt": "kuiperbelt", "oort cloud": "oortcloud",
    "2 pallas": "pallas", "16 psyche": "psyche", "101955 bennu": "bennu", "162173 ryugu": "ryugu",
    "433 eros": "eros", "25143 itokawa": "itokawa", "99942 apophis": "apophis", "10 hygiea": "hygiea",
    "87 sylvia": "sylvia", "20000 varuna": "varuna", "28978 ixion": "ixion", "486958 arrokoth": "arrokoth",
    "2060 chiron": "chiron", "10199 chariklo": "chariklo", "comet hale-bopp": "halebopp",
    "comet hyakutake": "hyakutake", "19p/borrelly": "borrelly", "hiʻiaka": "hiiaka",
    "pioneer 10": "pioneer10", "pioneer 11": "pioneer11", "35p/herschel–rigollet": "herschelrigollet",
    "511 davida": "davida", "5145 pholus": "pholus", "7066 nessus": "nessus",
}
ADDITIONAL_PAGES = {
    "galaxy:milky-way": ("ko", "우리 은하"),
    "sol:gonggong": ("ko", "225088 공공"),
    "sol:kleopatra": ("en", "216 Kleopatra"),
    "sol:salacia": ("en", "120347 Salacia"),
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def wiki_language(url):
    parsed = urlparse(url or "")
    if parsed.scheme == "https" and parsed.hostname in {"ko.wikipedia.org", "en.wikipedia.org"}:
        return parsed.hostname.split(".")[0]
    return None


def excerpt(document):
    if not document or document.get("source") != "wikipedia":
        return None
    revision = document.get("revision_url")
    language = wiki_language(revision)
    if not language or wiki_language(document.get("license_url")) != language:
        return None
    for block in document.get("paragraphs", []):
        if block.get("kind") != "p" or block.get("section") != "개요":
            continue
        words = block.get("text", "").split()
        if len(words) < 6:
            continue
        text = " ".join(words[:MAX_WORDS])
        if len(words) > MAX_WORDS:
            text += " …"
        return {"title": document["title"], "language": language, "text": text, "revision": revision,
                "license": LICENSE}
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--wiki-cache", type=Path, help="Override the cache for pages missing from the RAG crawl.")
    args = parser.parse_args()
    processed = args.root / "crawling/data/solar_v1/processed"
    objects = read_json(processed / "celestial_objects.json")
    documents = {item["document_id"]: item for item in read_json(processed / "documents.json")}
    links = {}
    for link in read_json(processed / "item_documents.json"):
        if link.get("role") == "own":
            links.setdefault(link["item_id"], []).append(link["document_id"])

    snapshot = {}
    used_revisions = set()
    for item in objects:
        name = (item.get("name_en") or "").strip()
        if not name:
            continue
        name = name.lower()
        candidates = [item.get("own_document_id"), *links.get(item["id"], [])]
        for document_id in candidates:
            saved = excerpt(documents.get(document_id))
            if not saved or saved["revision"] in used_revisions:
                continue
            snapshot["sol:" + SOLAR_ALIASES.get(name, name)] = saved
            used_revisions.add(saved["revision"])
            break

    sys.path.insert(0, str(args.root))
    from crawling.solar.clients import HTTP
    from crawling.solar.wiki import Wikipedia

    http = HTTP(args.wiki_cache or args.root / "backend/rag_runtime/codex_wiki_cache")
    for entry, (language, title) in ADDITIONAL_PAGES.items():
        if entry in snapshot:
            continue
        saved = excerpt(Wikipedia(http, language=language).document(title=title))
        if not saved:
            raise ValueError(f"{title} has no reusable lead")
        snapshot[entry] = saved

    output = args.output or args.root / "frontend/src/data/codexWikipedia.json"
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {len(snapshot)} attributed excerpts")


if __name__ == "__main__":
    main()
