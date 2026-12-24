"""나무위키 천문 추출본(namu-astro*.sqlite)을 아틀라스 Chroma 색인(external_documents)에 더한다.

    python -m rag.namu_index C:/.../namu-astro-v3.sqlite --dry-run     # 정리·중복 제거·비용 추정만
    python -m rag.namu_index C:/.../namu-astro-v3.sqlite               # 임베딩·저장(다시 돌리면 이어서)

- 임베딩은 OpenAI 직접 호출(루트 .env의 OPENAI_EMBEDDING_KEY)만 쓴다. 키가 없으면 GMS로 넘어가지 않고 멈춘다.
- 앱 천체(atlas_links로 연결된 Q-id)의 문서는 그 천체 item_id로, 나머지는 `namu:<문서 id>` item_id로 저장한다.
- `namu:` 항목의 이름·별칭은 색인 폴더의 namu_catalog.json에 적는다. 검색(catalog_for)이 이 파일을 읽어
  나무위키 조각을 근거 후보로 받아들인다.
- 본문이 거의 같은 문서(우주배경복사/우주 마이크로파 배경 등)는 하나만 남기고 나머지 제목은 별칭으로 둔다.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys
import time
import zlib

from .chunking import CHUNKER_VERSION, chunk_document
from .dataset import Record
from .namu_clean import clean_markdown

LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/2.0/kr/"
CATALOG_FILE = "namu_catalog.json"
PARSER_VERSION = "namu-md-v1"
MIN_CHARS = 300
# 짧게 묻는 개념어 → 그 설명이 있는 문서. 카탈로그 별칭에 더해, 질문에 이 말이 있으면 계획 단계가 그 문서를 대상으로 잡는다.
# ("남중" 문서는 남자중학교라 색인에 없고, 천문 뜻은 "남중 고도" 문서에 있다.)
EXTRA_ALIASES = {
    "남중 고도": ["남중", "남중 시각", "남중시각", "정중"],
    "천구 좌표계": ["적도좌표계", "적도 좌표", "적도좌표", "황도 좌표계", "황도좌표계"],
    "우주배경복사": ["CMB", "우주 배경 복사", "우주배경 복사", "마이크로파 배경 복사"],
    "국부 은하군": ["국부은하군", "Local Group"],
    "한국항공우주연구원": ["항우연", "KARI"],
    "광공해": ["빛 공해"],
}
# 색인하지 않는 문서.
EXCLUDED_TITLES = set()
# "게자리/인물"처럼 탄생 별자리별 실존·가상 인물 목록. 천문 내용이 없고, JEV 분류는 절마다 갈려 일부만 빠졌다.
EXCLUDED_TITLE_SUFFIXES = ("자리/인물",)
# 문서는 넣되 제조 방법을 설명하는 문장은 뺀다. 무엇인지·왜 위험한지는 답할 수 있어야 하고,
# 만드는 법은 답변에 옮겨지면 안 된다. 값: 이 말이 들어간 문장을 지운다.
REDACTED_SENTENCES = {
    "로켓 캔디": ["제조한다", "제조도중", "틀을 만들어"],
    "로켓캔디": ["제조한다", "제조도중", "틀을 만들어"],
}
DUPLICATE_SHARE = 0.6
# OpenAI 계정 한도는 분당 100만 토큰이다. 한국어는 글자당 토큰이 1 안팎이라 글자 수로 어림해 분당 60만 자로 맞춘다.
CHARS_PER_MINUTE = 600_000


def paragraph_key(text):
    return hashlib.sha1(re.sub(r"\s+", "", text)[:400].encode("utf-8")).hexdigest()


def redact(paragraphs, markers):
    """문단에서 markers가 들어간 문장을 지우고, 빈 문단은 버린다."""
    if not markers:
        return paragraphs
    kept = []
    for paragraph in paragraphs:
        sentences = re.split(r"(?<=[.!?다])\s+", paragraph["text"])
        text = " ".join(part for part in sentences if not any(marker in part for marker in markers)).strip()
        if text:
            kept.append({**paragraph, "text": text})
    return kept


def load_documents(source):
    con = sqlite3.connect(Path(source).resolve().as_uri() + "?mode=ro", uri=True)
    links = {}
    for qid, title in con.execute("SELECT atlas_qid, doc_title FROM atlas_links WHERE link_status='linked'"):
        links.setdefault(title, qid)
    aliases = {}
    for alias, target in con.execute("SELECT alias_title, target_title FROM aliases"):
        aliases.setdefault(target, []).append(alias)
    rows = con.execute(
        "SELECT id, title, md, source_url, last_modified FROM docs WHERE status='include'").fetchall()
    con.close()
    documents = []
    for doc_id, title, md, url, modified in rows:
        if title in EXCLUDED_TITLES or title.endswith(EXCLUDED_TITLE_SUFFIXES):
            continue
        text = zlib.decompress(md).decode("utf-8", "replace")
        paragraphs = redact(clean_markdown(text), REDACTED_SENTENCES.get(title, ()))
        size = sum(len(p["text"]) for p in paragraphs)
        if size < MIN_CHARS:
            continue
        documents.append({"doc_id": doc_id, "title": title, "paragraphs": paragraphs, "chars": size,
                          "source_url": url or f"https://namu.wiki/w/{title}", "modified": modified or "",
                          "qid": links.get(title), "aliases": aliases.get(title, []),
                          # 넘겨주기로 들어온 사본은 본문 머리에 "…에서 넘어옴"이 붙는다(원 문서에는 없다)
                          "redirected": "에서 넘어옴" in text[:6000]})
    return documents


def canonical_rank(document):
    """중복 묶음의 대표 제목 고르기: 앱 천체 연결 > 넘겨주기 사본이 아닌 원 문서 > 넘겨주기가 많은 제목 > 한글 제목 > 목록 번호가 아닌 제목."""
    title = document["title"]
    code = bool(re.match(r"^(?:[A-Z][A-Za-z]{0,6}|NGC|IC|HD|HIP|PGC|UGC|Mel|Cr|Sh2|RCW|Gum|W)\s?[\d(+-]", title))
    return (document["qid"] is not None, not document.get("redirected"), len(document["aliases"]), bool(re.search("[가-힣]", title)), not code,
            -len(title))


def deduplicate(documents):
    """문단 60% 이상이 앞서 본 문서와 같으면 한 묶음으로 본다. 묶음마다 대표 문서 하나만 남기고,
    나머지 제목과 넘겨주기 제목은 대표 문서의 별칭으로 둔다(본문은 대표 문서 것을 쓴다)."""
    documents.sort(key=lambda d: (d["qid"] is None, -d["chars"]))
    groups, owner_of = [], {}
    for document in documents:
        keys = [paragraph_key(p["text"]) for p in document["paragraphs"] if p["kind"] == "text" and len(p["text"]) >= 80]
        owners = [owner_of[key] for key in keys if key in owner_of]
        if keys and owners:
            best = max(set(owners), key=owners.count)
            if owners.count(best) / len(keys) >= DUPLICATE_SHARE:
                groups[best].append(document)
                continue
        for key in keys:
            owner_of.setdefault(key, len(groups))
        groups.append([document])
    kept = []
    for group in groups:
        head = max(group, key=canonical_rank)
        names = [name for member in group for name in (member["title"], *member["aliases"])]
        head["aliases"] = list(dict.fromkeys(name for name in names if name != head["title"]))
        head["qid"] = head["qid"] or next((m["qid"] for m in group if m["qid"]), None)
        kept.append(head)
    return kept


def bare_title(title):
    return re.sub(r"\s*\([^)]*\)$", "", title).strip()


def build_records(documents, config):
    records, catalog = [], []
    for document in documents:
        item_id = document["qid"] or f"namu:{document['doc_id']}"
        if not document["qid"]:
            names = [document["title"], bare_title(document["title"]), *document["aliases"],
                     *EXTRA_ALIASES.get(document["title"], [])]
            catalog.append({"id": item_id, "name": document["title"], "type": "namu_document",
                            "aliases": list(dict.fromkeys(n for n in names if n and n != document["title"]))})
        pieces = chunk_document({"document_id": f"namuwiki:{document['doc_id']}", "paragraphs": [
            {"id": f"p{index}", "section": p["section"], "text": p["text"]}
            for index, p in enumerate(document["paragraphs"], 1)]}, config.chunk_size, config.chunk_overlap)
        for piece in pieces:
            metadata = {
                "item_id": item_id, "document_id": f"namuwiki:{document['doc_id']}",
                "title": f"{document['title']} (나무위키)", "section": piece["section"],
                "source_url": document["source_url"], "revision_id": document["modified"],
                "revision_url": document["source_url"], "license_url": LICENSE_URL,
                "role": "own" if document["qid"] else "namuwiki", "roles": "namuwiki", "origin": "namuwiki",
                "chunk_index": piece["chunk_index"], "paragraph_ids": json.dumps(piece["paragraph_ids"]),
                "chunk_size": config.chunk_size, "chunk_overlap": config.chunk_overlap,
                "chunker_version": CHUNKER_VERSION, "parser_version": PARSER_VERSION,
                "source_language": "ko", "index_language": "ko", "is_translation": False,
            }
            records.append(Record(f"{item_id}:namuwiki:{document['doc_id']}:{piece['chunk_index']:04d}",
                                  piece["text"], metadata))
    return records, catalog


class Pacer:
    """최근 60초 동안 보낸 글자 수가 한도를 넘지 않게 기다린다. 429가 나면 1분 쉬고 다시 보낸다."""

    def __init__(self, limit):
        from threading import Lock
        self.limit, self.sent, self.lock = limit, [], Lock()

    def wait(self, chars):
        while True:
            with self.lock:
                now = time.monotonic()
                self.sent = [(t, n) for t, n in self.sent if now - t < 60]
                if sum(n for _, n in self.sent) + chars <= self.limit or not self.sent:
                    self.sent.append((now, chars))
                    return
                pause = 60 - (now - self.sent[0][0]) + 0.5
            time.sleep(pause)

    def embed(self, embeddings, texts):
        for attempt in range(8):
            self.wait(sum(len(t) for t in texts))
            try:
                return embeddings.embed_documents(texts)
            except RuntimeError as error:
                if "429" not in str(error) or attempt == 7:
                    raise
                time.sleep(60)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("--index-dir", type=Path, default=None, help="기본: 설정의 RAG_INDEX chroma_dir")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--limit", type=int, default=None, help="앞에서 N개 조각만(시험용)")
    parser.add_argument("--batch-size", type=int, default=96)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--skip-quality", action="store_true", help="JEV 절 품질 거르기를 하지 않는다")
    parser.add_argument("--quality-workers", type=int, default=8)
    args = parser.parse_args(argv)

    import django
    import os
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    django.setup()
    from .config import IndexConfig
    from .embeddings import GMSEmbeddings
    from .store import ChromaStore

    overrides = {"model": "text-embedding-3-large", "batch_size": args.batch_size}
    if args.index_dir:
        overrides["chroma_dir"] = args.index_dir
    config = IndexConfig.from_django(**overrides)

    started = time.monotonic()
    documents = load_documents(args.source)
    loaded = len(documents)
    documents = deduplicate(documents)
    merged = len(documents)
    if not args.skip_quality:
        from . import namu_quality
        key = namu_quality.jev_key(config.env_file)
        if not key:
            print("JEV_KEY가 읽히지 않았습니다. 품질 거르기 없이 색인하려면 --skip-quality를 쓰세요.", file=sys.stderr)
            return 2
        cache, asked, failed, cost = namu_quality.classify(
            documents, Path(config.chroma_dir) / namu_quality.CACHE_FILE, key, workers=args.quality_workers)
        documents, removed_sections, removed_documents = namu_quality.apply(documents, cache)
        print(f"품질 분류: 새로 물은 절 {asked}개(실패 {failed}, 비용 ${cost:.3f}), "
              f"뺀 절 {len(removed_sections)}개, 남길 절이 없어 뺀 문서 {len(removed_documents)}개")
    records, catalog = build_records(documents, config)
    if args.limit:
        records = records[:args.limit]
    chars = sum(len(r.text) for r in records)
    print(f"문서 {loaded}개 → 중복 합친 뒤 {merged}개 → 품질 거른 뒤 {len(documents)}개 "
          f"(앱 천체 연결 {sum(1 for d in documents if d['qid'])}개)")
    print(f"조각 {len(records)}개, {chars:,}자, 카탈로그 항목 {len(catalog)}개, 정리 {time.monotonic() - started:.0f}초")
    if args.dry_run:
        return 0

    embeddings = GMSEmbeddings(config, max_retries=2)
    pacer = Pacer(CHARS_PER_MINUTE)
    if not embeddings.direct:
        print("OPENAI_EMBEDDING_KEY가 읽히지 않았습니다. GMS로 임베딩하지 않고 멈춥니다.", file=sys.stderr)
        return 2
    store = ChromaStore(config, create=False)
    catalog_path = Path(config.chroma_dir) / CATALOG_FILE
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False), encoding="utf-8")

    # 옛 조각은 새 조각을 넣기 전에 작은 묶음으로 지운다. 넣은 직후 500개씩 지우다 Chroma HNSW 적용이 실패해
    # 색인이 열리지 않은 적이 있다(2026-12-14, 원인 미확정).
    wanted = {r.id for r in records}
    if not args.limit:
        stale, offset = [], 0
        while True:
            rows = store.documents.get(where={"origin": "namuwiki"}, include=[], limit=5000, offset=offset)
            stale += [key for key in rows["ids"] if key not in wanted]
            offset += len(rows["ids"])
            if len(rows["ids"]) < 5000:
                break
        for start in range(0, len(stale), 100):
            store.documents.delete(ids=stale[start:start + 100])
        print(f"이전 실행에서 남은 나무위키 조각 {len(stale)}개 삭제")
    pending = []
    for start in range(0, len(records), 500):
        batch = records[start:start + 500]
        stored = store.documents.get(ids=[r.id for r in batch], include=["metadatas"])
        have = {key: (meta or {}).get("record_hash") for key, meta in zip(stored["ids"], stored["metadatas"])}
        pending += [r for r in batch if have.get(r.id) != r.fingerprint]
    print(f"새로 임베딩할 조각 {len(pending)}개 (이미 저장 {len(records) - len(pending)}개)")
    batches = [pending[i:i + config.batch_size] for i in range(0, len(pending), config.batch_size)]
    done = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {pool.submit(pacer.embed, embeddings, [r.text for r in batch]): batch for batch in batches}
        for future in as_completed(futures):
            batch = futures[future]
            store.upsert(store.documents, batch, future.result())
            done += len(batch)
            if done % (config.batch_size * 20) < len(batch) or done == len(pending):
                print(f"  {done}/{len(pending)} 저장 ({time.monotonic() - started:.0f}초)", flush=True)
    print(f"완료: external_documents {store.documents.count()}개, {catalog_path.name} {len(catalog)}개 항목")
    return 0


if __name__ == "__main__":
    sys.exit(main())
