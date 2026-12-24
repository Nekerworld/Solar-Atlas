"""Bake the Rho Ophiuchi, Monoceros and W4 Blender scenes into physically scaled atlas volumes."""
import argparse
import json
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from bake_nebula_volumes import bake, volume_layers, write_png


def save_asset(destination, identifier, source, layers, anchor, scale=1):
    if not layers:
        raise ValueError(f"No volumes found for {identifier}")
    print(f"Baking {identifier}: {len(layers)} layers", flush=True)
    atlas, grid, density, emission, basis = bake(layers)
    offset = basis.transposed() @ Vector(anchor)
    for key in ("min", "max"):
        grid[key] = [(value - origin) * scale for value, origin in zip(grid[key], offset)]
    metadata = {
        "catalogId": identifier,
        "source": source.name,
        "densityRange": density / scale,
        "emissionRange": emission / scale,
        "emissionStrength": 1,
        "halfExtentPc": [(hi - lo) / 2 for lo, hi in zip(grid["min"], grid["max"])],
        "grids": {"overview": grid},
        "sourceVolumeLayers": [obj.name for obj, _ in layers],
    }
    folder = destination / identifier
    folder.mkdir(parents=True, exist_ok=True)
    write_png(folder / "overview.png", atlas)
    (folder / "layout.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(f"Done {identifier}: {grid['size']}, {metadata['halfExtentPc']}", flush=True)


def run(source_dir, destination, scene_group):
    scenes = {
        "rho": "Rho_Ophiuchi_Complex.blend",
        "w4": "W3_Molecular_Cloud.blend",
        "monoceros": "Rosette_Molecular_Cloud_Complex.blend",
    }
    for group, filename in scenes.items():
        if scene_group != "all" and scene_group != group:
            continue
        source = source_dir / filename
        bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
        scene = bpy.context.scene
        # The wide presentation camera can roll. The atlas always uses west, north and near.
        scene.camera.rotation_euler = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_euler()
        layers = volume_layers()
        if group == "rho":
            save_asset(destination, "rho-ophiuchi", source, layers, (0, 0, 0))
            continue
        if group == "w4":
            collections = [bpy.data.collections[name] for name in (
                "06 | W4 - Heart Nebula", "07 | W4 - Shock walls and northern opening",
            )]
            heart = [(obj, shader) for obj, shader in layers if any(obj.name in col.objects for col in collections)]
            save_asset(destination, "w4-heart", source, heart, scene.objects["W4 | ICRS center"].location)
            continue
        loop_collection = bpy.data.collections["05 | Monoceros Loop - G205.5+0.5"]
        north_collection = bpy.data.collections["06 | NGC 2264 - Wide-field emission"]
        loop = [(obj, shader) for obj, shader in layers if obj.name in loop_collection.objects]
        north = [(obj, shader) for obj, shader in layers
                 if obj.name in north_collection.objects and obj.name.startswith("NGC 2264")]
        rosette = [(obj, shader) for obj, shader in layers
                   if obj.name not in loop_collection.objects and obj.name not in north_collection.objects]
        save_asset(destination, "rosette", source, rosette, (0, 0, 0))
        save_asset(destination, "monoceros-loop", source, loop, (-47, 23, 41), .80)
        # The Blender panorama was laid out at the Rosette's reference distance.
        save_asset(destination, "ngc2264", source, north, (-46, 9, 124), 723 / 1500)


if __name__ == "__main__":
    import sys

    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("source", type=Path)
    arguments.add_argument("destination", type=Path)
    arguments.add_argument("group", choices=("all", "rho", "monoceros", "w4"), default="all", nargs="?")
    args = arguments.parse_args(sys.argv[sys.argv.index("--") + 1:])
    run(args.source, args.destination, args.group)

