"""Export the small browser-ready article subset of a Solar Atlas Codex snapshot."""

import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3


def export(db):
    entries = {}

    def get(key):
        return entries.setdefault(key, {"sections": [], "sources": [], "references": []})

    for key, heading, body in db.execute("""
        SELECT a.object_id,s.heading,s.body
        FROM article a JOIN section s ON s.article_id=a.id
        WHERE a.language='ko'
        ORDER BY a.object_id,s.position
    """):
        get(key)["sections"].append([heading, body])

    for key, label, url, provider in db.execute("""
        SELECT a.object_id,s.title,s.url,s.provider FROM article a
        JOIN citation c ON c.article_id=a.id JOIN source s ON s.id=c.source_id
        WHERE a.language='ko' AND c.use='reference'
        ORDER BY a.object_id,s.title
    """):
        if key.startswith("sol:") and provider == "wikipedia":
            label = "위키백과 · " + label
        get(key)["sources"].append({"label": label, "url": url})

    for key, label, url, section in db.execute("""
        SELECT r.object_id,s.title,s.url,r.section_hint FROM object_reference r
        JOIN source s ON s.id=r.source_id ORDER BY r.object_id,s.title
    """):
        get(key)["references"].append({"label": label, "url": url, "section": section})

    return dict(sorted(entries.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with closing(sqlite3.connect(args.snapshot.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        entries = export(db)
    args.output.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"Exported {len(entries)} Codex entries")


if __name__ == "__main__":
    main()
