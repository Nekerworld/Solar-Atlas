"""Bake the shared Blender Orion volume into one overview and local detail atlases.

Run Blender in background mode with --python-exit-code 1 --python this file -- OUTPUT_DIR.
Web axes are west, north, toward the observer; Blender uses west, away, north.
"""
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_orion_b import evaluator, write_png


GRIDS = {
    "core-a": ((2, -35, -22), (16, -11, 21), (80, 112, 120), 12),
    "core-b": ((-15, -7, -10), (7, 24, 12), (120, 148, 84), 10),
    "lambda-mobile": ((-66, -30, -83), (59, 135, 72), (104, 136, 108), 11),
    "western": ((30, -28, -10), (65, 0, 29), (120, 79, 96), 10),
    "eastern": ((-24, 22, -4), (-14, 41, 60), (64, 90, 130), 12),
    "witch": ((28, -26, 186), (38, -10, 201), (72, 116, 70), 9),
    "mcneil": ((-9.55, 15.95, -1.05), (-8.70, 17.02, .64), (54, 62, 53), 8),
    "hh111": ((-21.4, 35.7, 1.2), (-16.9, 38.2, 3.25), (100, 61, 47), 8),
}


def split_lambda(tree, shader):
    merge = next(n for n in tree.nodes if n.label == "Merge into the existing Principled Volume")
    outputs = {}
    downstream = {}
    for link in list(tree.links):
        node = link.from_node
        if node.parent != merge or link.to_node.parent == merge:
            continue
        assert node.operation == "ADD", node.name
        outputs[node.type] = node.inputs[1].links[0].from_socket
        downstream[node.type] = (node.inputs[0].links[0].from_socket, link.to_socket)
    assert set(outputs) == {"MATH", "VECT_MATH"}
    evaluate_lambda = evaluator(shader, (outputs["MATH"], outputs["VECT_MATH"]))
    for original, target in downstream.values():
        tree.links.new(original, target)
    return evaluator(shader), evaluate_lambda


def main():
    output = Path(sys.argv[sys.argv.index("--") + 1])
    output.mkdir(parents=True, exist_ok=True)
    obj = next(o for o in bpy.context.scene.objects if o.get("outer_region_components"))
    assert obj.matrix_world.is_identity and obj.get("orion_b_north_exact_registration")
    shader = next(n for n in obj.active_material.node_tree.nodes if n.type == "PRINCIPLED_VOLUME")
    evaluate_static, evaluate_lambda = split_lambda(obj.active_material.node_tree, shader)
    bounds = [tuple(fn(v.co[index] * sign for v in obj.data.vertices)
                    for index, sign in ((0, 1), (2, 1), (1, -1))) for fn in (min, max)]
    # Use separate encoding ranges to retain diffuse dust and compact emission knots.
    density_range, emission_range = 12, 4
    layout = {}
    for name, (lo, hi, size, columns) in {
        "overview": (*bounds, (104, 144, 136), 12), **GRIDS,
    }.items():
        evaluate = evaluate_lambda if name == "lambda-mobile" else evaluate_static
        nx, ny, nz = size
        rows = math.ceil(nz / columns)
        atlas = np.zeros((rows * ny, columns * nx, 4), dtype=np.uint8)
        xs, ys, zs = [np.linspace(a, b, n, dtype=np.float32) for a, b, n in zip(lo, hi, size)]
        for start in range(0, nz, 8):
            toward, north, west = np.meshgrid(zs[start:start+8], ys, xs, indexing="ij")
            density, emission = evaluate((west, -toward, north))
            values = np.stack([*map(lambda v: v / emission_range, emission), density / density_range], axis=-1)
            assert np.isfinite(values).all(), name
            rgba = np.rint(np.sqrt(np.clip(values, 0, 1)) * 255).astype(np.uint8)
            for index, tile in enumerate(rgba, start):
                row, col = divmod(index, columns)
                atlas[row*ny:(row+1)*ny, col*nx:(col+1)*nx] = tile
        assert atlas.max() > 12, name
        write_png(output / f"{name}.png", atlas)
        layout[name] = {"min": lo, "max": hi, "size": size, "tiles": [columns, rows]}
        print(name, size, int(atlas.max()), flush=True)
    (output / "layout.json").write_text(json.dumps({
        "source": Path(bpy.data.filepath).name,
        "anchor": [85.246, -2.459, 400],
        "densityRange": density_range, "emissionRange": emission_range,
        "emissionStrength": shader.inputs["Emission Strength"].default_value,
        "grids": layout, "outerRegions": json.loads(obj["outer_region_registration"]),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
