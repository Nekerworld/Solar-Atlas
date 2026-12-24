"""Balanced multi-item retrieval and unfiltered global Chroma search."""
import math
from pathlib import Path
import json
import re
import time
from threading import Lock
from .timing import timed


_catalog_lock = Lock()
_catalog_cache = {}


GENERAL_TOPIC = "topic:general"

def catalog_for(config, store):
    if config.model != "text-embedding-3-large":
        return _load_catalog(config, store)
    key = (config.data_dir, config.chroma_dir, config.metadata_collection)
    with _catalog_lock:
        cached = _catalog_cache.get(key)
        if cached and time.monotonic() - cached[0] < 60:
            return cached[1]
        catalog = _load_catalog(config, store)
        _catalog_cache[key] = (time.monotonic(), catalog)
        return catalog


def _load_catalog(config, store):
    from .dataset import read_json
    items = read_json(config.data_dir / "celestial_objects.json")
    catalog = {item["id"]: {"id": item["id"], "name": item["name_ko"],
               "type": item.get("type", ""), "indexed": False} for item in items}
    for item in items:
        aliases = item.get("aliases", {})
        names = [item.get("name_en", "")]
        if isinstance(aliases, dict):
            names.extend(name for values in aliases.values() if isinstance(values, list) for name in values if isinstance(name, str))
        catalog[item["id"]]["aliases"] = [name for name in names if name]
    offset = 0
    while True:
        stored = store.profiles.get(include=["metadatas"], limit=4000, offset=offset)
        for key, metadata in zip(stored["ids"], stored["metadatas"]):
            metadata = metadata or {}
            catalog.setdefault(key, {"id": key, "name": metadata.get("name_ko", key),
                                     "type": metadata.get("type", ""),
                                     "aliases": json.loads(metadata.get("aliases_json") or "[]")})
            catalog[key]["indexed"] = True
        offset += len(stored["ids"])
        if len(stored["ids"]) < 4000:
            break
    # 카탈로그에 없는 대상(예: 카시오페이아 A)을 위키백과에서 수집할 때 붙이는 공용 항목.
    # 없으면 검색 계획의 item_id가 카탈로그 밖이라 검색이 버려졌다.
    catalog.setdefault(GENERAL_TOPIC, {"id": GENERAL_TOPIC, "name": "카탈로그 밖 천문·우주 주제",
                                       "type": "topic", "aliases": [], "indexed": True})
    # 나무위키 문서(rag.namu_index): 앱 천체가 아닌 문서는 `namu:<id>`로 색인되어 있다.
    # 카탈로그에 있어야 검색 결과에서 근거 후보로 남는다(카탈로그 밖 item_id 조각은 버린다).
    namu = Path(config.chroma_dir) / "namu_catalog.json"
    if namu.is_file():
        for row in json.loads(namu.read_text(encoding="utf-8")):
            catalog.setdefault(row["id"], {"id": row["id"], "name": row["name"], "type": row.get("type", ""),
                                           "aliases": row.get("aliases", []), "indexed": True})
    return catalog


@timed("retrieve.scoped")
def retrieve_scoped(store, embeddings, catalog, observed_id, question, targets=None, top_k=12):
    ids = list(dict.fromkeys(targets or []))
    chunks = []
    def query(where, limit):
        count = len(store.documents.get(where=where, include=[])["ids"]) if where else store.documents.count()
        if not count:
            return []
        options = {"query_embeddings": [embeddings.embed_query(question)], "n_results": min(count, limit * 3),
                   "include": ["documents", "metadatas", "distances"]}
        if where:
            options["where"] = where
        found = store.documents.query(**options)
        selected, seen = [], set()
        rows = zip(found["ids"][0], found["documents"][0], found["metadatas"][0], found["distances"][0])
        for key, text, meta, distance in sorted(rows, key=lambda row: row[3]):
            meta = meta or {}
            owner = meta.get("item_id")
            if owner not in catalog or (where and owner != where["item_id"]):
                continue
            if not text or not math.isfinite(distance):
                continue
            normalized = (owner, re.sub(r"\s+", " ", text).strip())
            if normalized in seen:
                continue
            seen.add(normalized)
            selected.append({"id": key, "text": text, "metadata": meta, "distance": float(distance)})
            if len(selected) == limit:
                break
        return selected
    if ids:
        per_item = max(1, min(top_k, 20))
        for item in ids:
            chunks.extend(query({"item_id": item}, per_item))
    else:
        chunks = query(None, min(top_k, 20))
    owners = ids or list(dict.fromkeys(chunk["metadata"]["item_id"] for chunk in chunks))
    if observed_id and observed_id in catalog and observed_id not in owners:
        owners = [*owners, observed_id]
    profiles = []
    if owners:
        profile_rows = store.profiles.get(ids=owners, include=["documents", "metadatas"])
        profiles = [{"text": text, "metadata": meta} for text, meta in
                    zip(profile_rows["documents"], profile_rows["metadatas"]) if text and meta]
    for rank, chunk in enumerate(chunks, 1):
        chunk["rank"] = rank
    context_ids = ids or list(dict.fromkeys(chunk["metadata"]["item_id"] for chunk in chunks))
    context = "\n\n".join(p["text"] for p in profiles) or "대상: " + ", ".join(catalog[i]["name"] for i in context_ids)
    return {"item_id": observed_id, "question": question, "profiles": profiles,
            "profile": {"text": context, "metadata": {}}, "chunks": chunks,
            "target_ids": ids, "top_k": top_k, "indexed_chunks": len(chunks)}


def merge_retrieval(first, second):
    result = {**second}
    chunks = {chunk["id"]: chunk for chunk in first["chunks"]}
    chunks.update({chunk["id"]: chunk for chunk in second["chunks"]})
    profiles = {p["metadata"]["item_id"]: p for p in first["profiles"]}
    profiles.update({p["metadata"]["item_id"]: p for p in second["profiles"]})
    result["chunks"] = list(chunks.values())
    result["profiles"] = list(profiles.values())
    result["profile"] = {"text": "\n\n".join(p["text"] for p in profiles.values()), "metadata": {}}
    return result
