"""Build the independent Codex SQLite snapshot from the Atlas catalog and source references."""

import argparse
import json
import sqlite3
import subprocess
import tempfile
import zlib
from contextlib import closing
from pathlib import Path
from urllib.parse import parse_qs, quote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
NASA_RING_NOTES = {
    "sol:Jupiter": ("목성의 고리", "https://science.nasa.gov/photojournal/jupiters-ring-system/",
                    "목성의 고리는 가는 주 고리와 안쪽의 헤일로, 바깥의 희미한 먼지 띠로 이루어진다."),
    "sol:Uranus": ("천왕성의 고리", "https://science.nasa.gov/asset/webb/uranus-close-up-nircam-image/",
                   "웹 우주망원경의 적외선 영상에서 천왕성의 가는 고리들과 안쪽의 희미한 제타 고리를 볼 수 있다."),
    "sol:Neptune": ("해왕성의 고리", "https://science.nasa.gov/photojournal/neptune-full-ring-system/",
                    "보이저 2호의 영상에는 해왕성을 한 바퀴 두르는 고리들과 가장 바깥 고리의 더 밝은 구간이 나타난다."),
}


def source(db, provider, title, url, *, language=None, revision=None, license_url=None, credit=None, dataset=None):
    db.execute(
        """INSERT INTO source(provider,title,url,language,revision,license_url,credit,dataset)
           VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(url) DO NOTHING""",
        (provider, title, url, language, revision, license_url, credit, dataset),
    )
    return db.execute("SELECT id FROM source WHERE url=?", (url,)).fetchone()[0]


def cite(db, article, reference, use="reference"):
    db.execute("INSERT OR IGNORE INTO citation VALUES (?,?,?)", (article, reference, use))


def insert_section(db, article, position, heading, body, *, language="ko", license_url=None, reference=None):
    section = db.execute(
        "INSERT INTO section(article_id,position,heading,body,language,license_url) VALUES (?,?,?,?,?,?)",
        (article, position, heading, body, language, license_url),
    ).lastrowid
    if reference is not None:
        db.execute("INSERT INTO section_source VALUES (?,?)", (section, reference))


def namu_reference(path, title, sections):
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as dump:
        license_url = dump.execute("SELECT v FROM meta WHERE k='license_url'").fetchone()[0]
        row = dump.execute("SELECT last_modified, md FROM docs WHERE title=?", (title,)).fetchone()
    if row is None:
        raise ValueError(f"Missing Namu title: {title}")
    modified, compressed = row
    original = " ".join(zlib.decompress(compressed).decode("utf-8").split())
    for _, body in sections:
        normalized = " ".join(body.split())
        if len(normalized) >= 30 and normalized in original:
            raise ValueError(f"Verbatim Namu paragraph: {title}")
    return modified, license_url


def article_sections(data):
    sections = data["sections"]
    if not sections or any(not isinstance(pair, list) or len(pair) != 2
                           or any(not isinstance(value, str) or not value.strip() for value in pair)
                           for pair in sections):
        raise ValueError("Expected nonempty [heading, body] pairs")
    return sections


def insert_primary_text(db, article, wiki, selection, namu_dump):
    imported = selection.get("wikipedia")
    if imported or wiki:
        item = imported or wiki
        revision = urlsplit(item["revision"])
        language = item["language"]
        if (revision.scheme != "https" or revision.hostname != f"{language}.wikipedia.org"
                or not parse_qs(revision.query).get("oldid", [""])[0].isdigit()):
            raise ValueError(f"Expected a pinned Wikipedia revision: {item['revision']}")
        parts = article_sections(imported) if imported else [("위키백과 개요", wiki["text"])]
        reference = source(db, "wikipedia", item["title"], item["revision"], language=language,
                           revision=item["revision"], license_url=item["license"],
                           credit="Wikipedia contributors")
        cite(db, article, reference, "excerpt")
        for position, (heading, body) in enumerate(parts):
            insert_section(db, article, position, heading, body, language=language,
                           license_url=item["license"], reference=reference)
        return len(parts)

    if fallback := selection.get("namuwiki"):
        if selection.get("wikipedia_unavailable") is not True or namu_dump is None:
            raise ValueError("Namu fallback requires a reviewed Wikipedia miss and --namu-dump")
        title = fallback["title"]
        parts = article_sections(fallback)
        modified, license_url = namu_reference(namu_dump, title, parts)
        reference = source(db, "namuwiki", title, "https://namu.wiki/w/" + quote(title, safe=""),
                           language="ko", revision=modified, license_url=license_url,
                           credit="나무위키 기여자", dataset="namuwiki-data-dump-20260829")
        cite(db, article, reference)
        for position, (heading, body) in enumerate(parts):
            insert_section(db, article, position, heading, body, reference=reference)
        return len(parts)
    return 0


def add_namu_references(db, objects, reference_path):
    with closing(sqlite3.connect(reference_path.resolve().as_uri() + "?mode=ro", uri=True)) as reference:
        meta = dict(reference.execute("SELECT k,v FROM meta"))
        rows = reference.execute("""
            SELECT l.atlas_object_id, d.title, d.source_url, d.last_modified, l.section_hint
            FROM atlas_links l JOIN docs d ON d.id=l.doc_id AND d.title=l.doc_title
            WHERE l.link_status='linked' AND d.status='include'
        """)
        for object_id, title, url, revision, section in rows:
            if object_id not in objects:
                raise ValueError(f"Namu reference has an unknown Atlas ID: {object_id}")
            source_id = source(db, "namuwiki", title, url, language="ko", revision=revision,
                               license_url=meta["license_url"], credit=meta["attribution"],
                               dataset="namuwiki-data-dump-20260829")
            db.execute("INSERT INTO object_reference VALUES (?,?,?)", (object_id, source_id, section))


def populate(db, catalog, article_sources, namu_dump, namu_index=None):
    entries = [entry for entry in catalog["entries"] if not entry["egg"]]
    keys = {entry["key"] for entry in entries}
    objects = {}
    for entry in entries:
        object_id = entry["id"]
        if entry["key"] == object_id or object_id not in objects:
            objects[object_id] = entry
    db.executemany("INSERT INTO category VALUES (?,?,?)",
                   ((code, label, position) for position, (code, label) in enumerate(catalog["categories"])))
    db.executemany("INSERT INTO object VALUES (?,?)", ((key, row["name"]) for key, row in objects.items()))
    unknown = article_sources.keys() - objects.keys()
    if unknown:
        raise ValueError(f"Unknown public Atlas IDs: {', '.join(sorted(unknown))}")
    for row in entries:
        parent = row.get("parentKey")
        # The frontend also treats absent parent groups as top-level entries.
        db.execute("INSERT INTO entry(key,object_id,category_code,parent_key,title,type_label,description) VALUES (?,?,?,?,?,?,?)", (
            row["key"], row["id"], row["category"], parent if parent in keys else None, row["title"], row["type"],
            row["description"],
        ))
        db.executemany("INSERT OR IGNORE INTO object_alias VALUES (?,?)",
                       ((row["id"], alias) for alias in row["aliases"] if alias.strip()))
    for object_id, row in objects.items():
        selection = article_sources.get(object_id, {})
        data = row["article"]
        if data is None and not selection:
            continue
        data = data or {"sections": [], "facts": [], "related": []}
        article = db.execute("INSERT INTO article(object_id,language,title) VALUES (?,?,?)",
                             (object_id, "ko", row["title"])).lastrowid
        wiki = data.get("wiki")
        if editorial := selection.get("editorial"):
            reference = None
            if item := editorial.get("source"):
                reference = source(db, "editorial_reference", item["label"], item["url"])
                cite(db, article, reference)
            if wiki:
                cite(db, article, source(db, "wikipedia", wiki["title"], wiki["revision"],
                    language=wiki["language"], revision=wiki["revision"],
                    license_url=wiki["license"], credit="Wikipedia contributors"))
            app_sections = article_sections(editorial)
            position = 0
        else:
            reference = None
            position = insert_primary_text(db, article, wiki, selection, namu_dump)
            app_sections = data["sections"][1:] if wiki else data["sections"]
        for heading, body in app_sections:
            insert_section(db, article, position, heading, body, reference=reference)
            position += 1
        if supplement := selection.get("supplement"):
            reference = source(db, "editorial_reference", supplement["label"], supplement["url"])
            cite(db, article, reference)
            for heading, body in article_sections(supplement):
                insert_section(db, article, position, heading, body, reference=reference)
                position += 1
        if object_id in NASA_RING_NOTES:
            title, url, body = NASA_RING_NOTES[object_id]
            reference = source(db, "nasa", title, url, language="en")
            cite(db, article, reference)
            insert_section(db, article, position, "고리", body, reference=reference)
        for item in data.get("sources", []):
            reference = source(db, "wikipedia", item["label"], item["url"], language="ko")
            cite(db, article, reference)
        db.executemany("INSERT INTO fact VALUES (?,?,?,?)",
                       ((article, position, label, value) for position, (label, value) in enumerate(data["facts"])))
        if image := data.get("image"):
            reference = source(db, "media", image["credit"], image["source"], credit=image["credit"])
            db.execute("INSERT INTO media VALUES (?,?,?,?,?)", (article, 0, image["path"], image["alt"], reference))
        db.executemany("INSERT INTO related_object VALUES (?,?)",
                       ((article, related) for related in data["related"] if related in objects))
    if namu_index:
        add_namu_references(db, objects, namu_index)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--namu-dump", type=Path, help="Optional path to the read-only namu-html.sqlite dump")
    parser.add_argument("--namu-index", type=Path, help="Reviewed Namu reference database built by build-namu-codex-reference.py")
    parser.add_argument("--article-sources", type=Path, help="Reviewed article JSON keyed by Atlas object ID")
    args = parser.parse_args()
    output = args.output.resolve()
    if any(path and output == path.resolve() for path in (args.namu_dump, args.namu_index)):
        parser.error("Output must differ from the source databases")
    output.parent.mkdir(parents=True, exist_ok=True)
    article_sources_path = args.article_sources or ROOT / "catalog/codex/article-sources.json"
    article_sources = json.loads(article_sources_path.read_text(encoding="utf-8-sig")) if args.article_sources or article_sources_path.is_file() else {}
    with tempfile.TemporaryDirectory(dir=output.parent) as folder:
        catalog, snapshot = Path(folder) / "catalog.json", Path(folder) / "codex.sqlite3"
        subprocess.run(["node", str(ROOT / "frontend/scripts/export-codex-catalog.mjs"), str(catalog)],
                       cwd=ROOT, check=True)
        with closing(sqlite3.connect(snapshot)) as db:
            db.executescript((ROOT / "catalog/codex/schema.sql").read_text(encoding="utf-8"))
            with db:
                populate(db, json.loads(catalog.read_text(encoding="utf-8")), article_sources, args.namu_dump, args.namu_index)
            if db.execute("PRAGMA foreign_key_check").fetchone() or db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("Codex snapshot failed integrity checks")
            for table in ("object", "entry", "article", "section", "source", "object_reference"):
                print(table, db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])
        snapshot.replace(output)


if __name__ == "__main__":
    main()
