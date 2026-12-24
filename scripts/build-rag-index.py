"""RAG 검색 색인(Chroma)을 원본 자료에서 다시 만든다.

색인 폴더(backend/chroma_db*)는 생성물이라 git에 올리지 않는다. 새로 받은 컴퓨터나 자료를 고친 뒤 이 스크립트로 만든다.

    python scripts/build-rag-index.py             # 바뀐 항목만 임베딩(설정의 색인 폴더: backend/chroma_db_gemini)
    python scripts/build-rag-index.py --dry-run   # API 호출 없이 무엇을 색인할지만 확인
    python scripts/build-rag-index.py --force     # 전부 다시 임베딩(API 사용량 발생)
    # 번역이 안 된 영어 원문 문서가 있으면 --include-english-originals 를 붙인다(현재 자료는 필요)

원본: crawling/data/solar_v1/processed (git에 포함). 임베딩 키: 저장소 루트 .env의 GMS_KEY.
나머지 인자는 그대로 `manage.py index_solar`에 넘긴다(--group, --only, --chroma-dir 등).
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"


def main() -> int:
    venv_python = ROOT / "venv" / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    python = str(venv_python if venv_python.is_file() else sys.executable)
    command = [python, "manage.py", "index_solar", *sys.argv[1:]]
    print("$", " ".join(command), flush=True)
    return subprocess.call(command, cwd=BACKEND)


if __name__ == "__main__":
    sys.exit(main())
