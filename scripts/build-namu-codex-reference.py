"""Build a local, source-only NamuWiki reference database for the Solar Atlas Codex."""

import argparse
from contextlib import closing
from hashlib import sha1
import importlib
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
import unicodedata
import zlib

ROOT = Path(__file__).resolve().parents[1]
TARGETS = ROOT / "catalog/solar_targets.json"
DEFAULT_OUTPUT = ROOT / "catalog/codex/local/namu-reference.sqlite3"

# Exact, inspected sources that were missing from the category extraction.
SOURCE_ADDITIONS = ("주취안 위성발사센터", "시창 위성발사센터")

# Mixed-subject pages are eligible only with an explicit, verified section.
MIXED_SECTIONS = {
    "아말테아": "목성의 위성",
    "테베": "목성의 위성",
    "아이가이온": "토성의 위성",
    "키론": "켄타우로스 천체",
    "도고온천(동음이의어)": "소행성 7484 도고온센",
}
CURATED_SOLAR_TITLES = {
    "Ixion": "익시온(카이퍼 벨트)",
    "Gonggong": "공공(소행성체)",
    "HaleBopp": "헤일 밥 혜성",
}
EXTRA_ATLAS_TITLES = {
    "nebula:m42": "오리온 성운",
    "system:tenpc:16": "프로키온",
    "con:Vulpecula": "여우자리",
    "surface-place:Moon:South Pole-Aitken": "남극 에이킨 분지",
    "surface-place:Moon:Mare Tranquillitatis": "고요의 바다",
    "surface-place:Earth:Jiuquan Satellite Launch Center": "주취안 위성발사센터",
    "surface-place:Earth:Xichang Satellite Launch Center": "시창 위성발사센터",
    "surface-place:Earth:Jet Propulsion Laboratory": "제트추진연구소",
    "surface-place:Earth:Kennedy Space Center": "케네디 우주센터",
    "surface-place:Earth:Naro Space Center": "나로우주센터",
}
SUFFIXES = {
    "natural_satellite": ("(위성)",),
    "dwarf_planet": ("(왜행성)",),
    "dwarf_planet_candidate": ("(왜행성 후보 천체)", "(소행성체)", "(카이퍼 벨트)"),
    "asteroid": ("(소행성)", "(소행성체)"),
    "centaur": ("(소행성체)", "(소행성)"),
    "spacecraft": ("(탐사선)",),
    "comet": (" 혜성",),
}
TYPE_CATEGORY = {
    "star": r"태양|.*주계열성",
    "planet": r"지구형 행성|목성형 행성",
    "dwarf_planet": r"왜행성|명왕성",
    "dwarf_planet_candidate": r"왜행성 후보 천체|명왕성족|산란 분포대",
    "asteroid": r"소행성|소행성대 천체|.*소행성군",
    "centaur": r"켄타우로스 천체",
    "spacecraft": r".*탐사선|우주선|우주 망원경|우주 정거장|국제우주정거장",
    "comet": r"혜성|.*혜성군",
    "trans_neptunian_object": r"고전 카이퍼 벨트 천체|해왕성 바깥 천체",
    "region": r"소행성|카이퍼 벨트|오르트 구름",
}
HEADINGS = re.compile(r"^(#{2,6})\s+(.+)$", re.MULTILINE)


def normalize(name):
    return re.sub(r"[\s\-‐‑–—]", "", unicodedata.normalize("NFKC", name).casefold())


def target_candidates(target):
    localized = [target["name_ko"], *(alias for alias in target["aliases"] if re.search("[가-힣]", alias))]
    typed = [name + suffix for suffix in SUFFIXES.get(target["type"], ()) for name in localized]
    return list(dict.fromkeys([*typed, *localized]))


def check_type(target, categories, targets_by_qid):
    if target["type"] == "natural_satellite":
        parent = targets_by_qid.get(target["parent_id"])
        return bool(parent and parent["name_ko"] + "의 위성" in categories)
    return any(re.fullmatch(TYPE_CATEGORY[target["type"]], category) for category in categories)


def choose_source(target, candidates, documents, title_index, targets_by_qid):
    if title := CURATED_SOLAR_TITLES.get(target["frontend_name"]):
        return documents[title]
    for name in candidates:
        matches = title_index.get(normalize(name), [])
        matches = [doc for doc in matches if check_type(target, doc["categories"], targets_by_qid)]
        if len(matches) == 1:
            return matches[0]
        for doc in matches:
            if doc["title"] == name:
                return doc
    return None


def find_section(body, wanted):
    for match in HEADINGS.finditer(body):
        heading = re.sub(r"^\d+(?:\.\d+)*\\?\.\s*", "", match[2])
        if heading == wanted:
            return match[2]
    raise ValueError(f"Missing reviewed section: {wanted}")


def add_missing_sources(source, db, extractor):
    for title in SOURCE_ADDITIONS:
        row = source.execute(
            "SELECT id,title,md,md_len,text_len,images,links,last_modified,rendered_at FROM docs WHERE title=?", (title,)
        ).fetchone()
        if row is None:
            raise ValueError(f"Source document missing: {title}")
        ident, title, md, md_len, text_len, images, links, last_modified, rendered_at = row
        head = extractor.decompress_head(md)
        categories = extractor.extract_categories_from_md_head(head)
        url = extractor.extract_source_url(head)
        db.execute(
            """INSERT OR REPLACE INTO docs(id,title,md,md_len,text_len,images,links,last_modified,rendered_at,
               categories,source_url,status,inclusion_reason,section_hints,content_sha1)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,'include','reviewed_launch_facility','[]',?)""",
            (ident, title, md, md_len, text_len, images, links, last_modified, rendered_at,
             json.dumps(categories, ensure_ascii=False), url, sha1(md).hexdigest()),
        )


def finalize(snapshot, source_path, rules_dir):
    sys.path.insert(0, str(rules_dir))
    extractor = importlib.import_module("extract_astro_dump")
    targets = json.loads(TARGETS.read_text(encoding="utf-8"))["targets"]
    targets_by_qid = {target["id"]: target for target in targets}
    with (closing(sqlite3.connect(source_path.as_uri() + "?mode=ro", uri=True)) as source,
          closing(sqlite3.connect(snapshot)) as db, db):
        add_missing_sources(source, db, extractor)
        # Bare homonyms can remain candidates for inspection, but cannot become usable references.
        for ident, title, categories, md in db.execute("SELECT id,title,categories,md FROM docs WHERE status='include'").fetchall():
            if title in MIXED_SECTIONS:
                section = find_section(zlib.decompress(md).decode(), MIXED_SECTIONS[title])
                db.execute("UPDATE docs SET section_hints=?, inclusion_reason='reviewed_astronomy_section' WHERE id=?",
                           (json.dumps([section], ensure_ascii=False), ident))
            elif "동음이의어" in json.loads(categories or "[]"):
                db.execute("UPDATE docs SET status='review', inclusion_reason='mixed_subject_needs_section' WHERE id=?", (ident,))
        documents = {
            title: {"id": ident, "title": title, "categories": json.loads(categories or "[]"),
                    "section": (json.loads(hints)[0] if title in MIXED_SECTIONS else None)}
            for ident, title, categories, hints in db.execute(
                "SELECT id,title,categories,section_hints FROM docs WHERE status='include'")
        }
        title_index = {}
        for title, doc in documents.items():
            title_index.setdefault(normalize(title), []).append(doc)
        db.execute("DROP TABLE atlas_links")
        db.executescript("""
            CREATE TABLE atlas_links (
                atlas_object_id TEXT PRIMARY KEY,
                atlas_qid TEXT,
                doc_id INTEGER REFERENCES docs(id),
                doc_title TEXT,
                section_hint TEXT,
                link_status TEXT NOT NULL CHECK(link_status IN ('linked','source_candidate','title_not_found')),
                note TEXT,
                CHECK((link_status='linked') = (doc_id IS NOT NULL))
            );
            CREATE INDEX ix_atlas_links_doc ON atlas_links(doc_id);
        """)
        db.execute("PRAGMA foreign_keys=ON")
        for target in targets:
            object_id = "sol:" + target["frontend_name"]
            candidates = target_candidates(target)
            doc = choose_source(target, candidates, documents, title_index, targets_by_qid)
            if doc:
                db.execute("INSERT INTO atlas_links VALUES (?,?,?,?,?,'linked',?)",
                           (object_id, target["id"], doc["id"], doc["title"], doc["section"], target["type"]))
                continue
            source_titles = [name for name in candidates if source.execute(
                "SELECT 1 FROM docs WHERE title=?", (name,)).fetchone()]
            status = "source_candidate" if source_titles else "title_not_found"
            db.execute("INSERT INTO atlas_links VALUES (?,?,NULL,NULL,NULL,?,?)",
                       (object_id, target["id"], status, json.dumps(source_titles, ensure_ascii=False)))
        for object_id, title in EXTRA_ATLAS_TITLES.items():
            doc = documents[title]
            db.execute("INSERT INTO atlas_links VALUES (?,NULL,?,?,?,'linked','reviewed_codex_entry')",
                       (object_id, doc["id"], title, doc["section"]))
        db.execute("DELETE FROM aliases WHERE target_id NOT IN (SELECT id FROM docs WHERE status='include')")
        db.execute("INSERT OR REPLACE INTO meta VALUES ('codex_reference_version','1')")
        db.execute("INSERT OR REPLACE INTO meta VALUES ('has_html','0')")
        db.execute("INSERT OR REPLACE INTO meta VALUES ('reference_doc_count',(SELECT count(*) FROM docs))")
        for title in ("보이저 1호", "보이저 2호", "지평좌표계", "새턴 V", "하야부사(탐사선)", "허블 상수", *SOURCE_ADDITIONS):
            if title not in documents:
                raise ValueError(f"Required source was not included: {title}")
        for title in ("오리온(Fate 시리즈)", "니우에 축구 국가대표팀", "클레오파트라", "폴루스"):
            if title in documents:
                raise ValueError(f"Unexpected approved source: {title}")
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("Reference database failed integrity checks")
        if db.execute("""SELECT 1 FROM atlas_links l JOIN docs d ON l.doc_id=d.id
                        WHERE d.status!='include' OR d.title!=l.doc_title""").fetchone():
            raise ValueError("Invalid Atlas reference")
        print("docs", db.execute("SELECT status,count(*) FROM docs GROUP BY status").fetchall())
        print("atlas_links", db.execute("SELECT link_status,count(*) FROM atlas_links GROUP BY link_status").fetchall())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--rules-dir", type=Path)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    source = args.source.resolve()
    rules = (args.rules_dir or source.parent / "scripts").resolve()
    output = args.output.resolve()
    if source == output:
        parser.error("Output must differ from source")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as folder:
        snapshot = Path(folder) / "namu-reference.sqlite3"
        subprocess.run([sys.executable, "-B", "-u", "-X", "utf8", str(rules / "extract_astro_dump.py"),
                        "--src", str(source), "--dst", str(snapshot), "--targets", str(TARGETS),
                        "--report-dir", folder, "--skip-atlas-links"], check=True)
        finalize(snapshot, source, rules)
        snapshot.replace(output)


if __name__ == "__main__":
    main()
