"""STS-1 launch pad variant. Run in Blender background mode."""
import sys
from importlib import import_module
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import_module("lc39b-shuttle").build(early=True)
