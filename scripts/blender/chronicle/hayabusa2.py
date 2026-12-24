"""Hayabusa2; run in background Blender."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from hayabusa import build

if __name__ == "__main__":
    build(True)
