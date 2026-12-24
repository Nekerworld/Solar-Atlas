"""Bake the Orion B Blender volume to linear RGBA voxel atlases.

Usage: blender -b Orion-B-Complete.blend --python scripts/bake_orion_b.py -- OUTPUT_DIR
The supported nodes are evaluated as scalar/vector fields. Blender's fractal
noise is approximated with deterministic gradient noise for this web preview.
"""
import binascii
import json
import math
import struct
import sys
import zlib
from collections import Counter
from pathlib import Path

import bpy
import numpy as np


def gradient_noise(vector):
    coords = [np.asarray(value, dtype=np.float32) for value in vector]
    floor = [np.floor(value).astype(np.int32) for value in coords]
    frac = [value - ix.astype(np.float32) for value, ix in zip(coords, floor)]
    weight = [f*f*f*(f*(f*6-15)+10) for f in frac]
    result = np.zeros_like(frac[0])
    for i in range(8):
        corner = [(i >> axis) & 1 for axis in range(3)]
        ix, iy, iz = [value + offset for value, offset in zip(floor, corner)]
        hashed = (ix * 374761393 + iy * 668265263 + iz * 1446648777).astype(np.uint32)
        hashed = (hashed ^ (hashed >> 13)) * np.uint32(1274126177)
        choice = (hashed ^ (hashed >> 16)) & 15
        a = np.where(choice < 8, frac[0] - corner[0], frac[1] - corner[1])
        b = np.where(choice < 4, frac[1] - corner[1],
            np.where((choice == 12) | (choice == 14), frac[0] - corner[0], frac[2] - corner[2]))
        dot = np.where(choice & 1, -a, a) + np.where(choice & 2, -b, b)
        for amount, offset in zip(weight, corner):
            dot *= amount if offset else 1 - amount
        result += dot
    return result


def fractal(vector, scale, detail, roughness):
    position = [np.asarray(value * scale, dtype=np.float32) for value in vector]
    value = 0
    total = 0
    amplitude = 1
    for _ in range(int(detail) + 1):
        value += amplitude * gradient_noise(position)
        total += amplitude
        amplitude *= roughness
        position = [component * 2 for component in position]
    return np.clip(.5 + .60 * value / total, 0, 1)


MATH = {
    "ADD": np.add, "SUBTRACT": np.subtract, "MULTIPLY": np.multiply,
    "DIVIDE": np.divide, "ABSOLUTE": lambda a, b: np.abs(a),
    "EXPONENT": lambda a, b: np.exp(a), "SINE": lambda a, b: np.sin(a),
    "MINIMUM": np.minimum, "MAXIMUM": np.maximum, "POWER": np.power,
    "SQRT": lambda a, b: np.sqrt(np.maximum(a, 0)),
}


def evaluator(shader, sockets=None, extra=None):
    operations = []
    dependencies = Counter()

    def visit(socket):
        key = (socket.node.name, socket.name)
        if key in scanned:
            return key
        scanned.add(key)
        n = socket.node
        kind = n.bl_idname
        if extra and (operation := extra(n, socket)) is not None:
            used, fn = operation
        elif kind == "ShaderNodeTexCoord":
            assert socket.name == "Object"
            used, fn = [], lambda p, *args: p
        elif kind == "ShaderNodeSeparateXYZ":
            component = "XYZ".index(socket.name)
            used, fn = [n.inputs[0]], lambda p, a: a[component]
        elif kind == "ShaderNodeCombineXYZ":
            used, fn = list(n.inputs), lambda p, *a: a
        elif kind == "ShaderNodeMath":
            used, fn = list(n.inputs[:2]), lambda p, a, b: MATH[n.operation](a, b)
        elif kind == "ShaderNodeTexNoise":
            used = [n.inputs[label] for label in ("Vector", "Scale", "Detail", "Roughness")]
            fn = lambda p, *a: fractal(*a)
        elif kind == "ShaderNodeMapRange":
            used = list(n.inputs[:5])
            def fn(p, a, low, high, start, end):
                t = np.clip((a-low)/(high-low), 0, 1)
                return start + (end-start) * t*t*t*(t*(t*6-15)+10)
        elif kind == "ShaderNodeVectorMath":
            if n.operation == "SCALE":
                used, fn = [n.inputs[0], n.inputs["Scale"]], lambda p, a, b: tuple(v*b for v in a)
            elif n.operation == "DOT_PRODUCT":
                used, fn = list(n.inputs[:2]), lambda p, a, b: sum(x*y for x, y in zip(a, b))
            else:
                op = {"ADD": np.add, "MULTIPLY": np.multiply}[n.operation]
                used, fn = list(n.inputs[:2]), lambda p, a, b: tuple(op(x,y) for x,y in zip(a,b))
        else:
            raise ValueError((kind, socket.name))
        arguments = []
        for inp in used:
            if inp.is_linked:
                dep = visit(inp.links[0].from_socket)
                dependencies[dep] += 1
                arguments.append((True, dep))
            else:
                val = inp.default_value
                arguments.append((False, tuple(val) if hasattr(val, "__len__") else float(val)))
        operations.append((key, fn, arguments))
        return key

    scanned = set()
    if sockets is None:
        sockets = [shader.inputs[name].links[0].from_socket for name in ("Density", "Emission Color")]
    outputs = [visit(socket) for socket in sockets]
    dependencies.update(outputs)

    def evaluate(position):
        values = {}
        uses = dependencies.copy()
        for key, fn, arguments in operations:
            values[key] = fn(position, *(values[v] if linked else v for linked, v in arguments))
            for linked, dependency in arguments:
                if linked:
                    uses[dependency] -= 1
                    if not uses[dependency]:
                        del values[dependency]
        return tuple(values[key] for key in outputs)
    return evaluate


def png_chunk(name, value):
    return struct.pack(">I", len(value)) + name + value + struct.pack(">I", binascii.crc32(name + value))


def write_png(path, pixels):
    height, width, _ = pixels.shape
    # RGB stores emission and A stores extinction. Avoid premultiplication on decode.
    scanlines = b"".join(b"\0" + row.tobytes() for row in pixels)
    with path.open("wb") as file:
        file.write(b"\x89PNG\r\n\x1a\n")
        file.write(png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)))
        file.write(png_chunk(b"IDAT", zlib.compress(scanlines, 6)))
        file.write(png_chunk(b"IEND", b""))


GRIDS = {
    # x west, y north, z toward Earth in the runtime volume.
    "overview": ((-20,-8,-13),(9,25,9),(104,120,64),8),
    "south": ((-5.0,-5.8,-6),(5.1,8.1,5),(124,144,84),10),
    "north": ((-13.3,15.4,-4),(-7.1,21.6,3),(120,120,76),9),
    "mcneil": ((-9.45,16.50,-.47),(-9.10,16.87,-.02),(54,56,48),7),
}
DENSITY_RANGE = 8
EMISSION_RANGE = 4


def main():
    output = Path(sys.argv[sys.argv.index("--")+1])
    output.mkdir(parents=True, exist_ok=True)
    group = bpy.data.collections["Orion B · integrated J2000 volume"]
    material = next(obj.active_material for obj in group.objects if obj.type == "MESH")
    shader = next(node for node in material.node_tree.nodes if node.bl_idname == "ShaderNodeVolumePrincipled")
    evaluate = evaluator(shader)
    config = {}
    for name, (low, high, shape, columns) in GRIDS.items():
        nx, ny, nz = shape
        rows = math.ceil(nz/columns)
        atlas = np.zeros((rows*ny, columns*nx, 4), dtype=np.uint8)
        xs, ys, zs = [np.linspace(a,b,n,dtype=np.float32) for a,b,n in zip(low,high,shape)]
        for start in range(0,nz,8):
            depth, north, west = np.meshgrid(zs[start:start+8],ys,xs,indexing="ij")
            density, emission = evaluate((west,-depth,north))
            rgba = [np.asarray(value) / EMISSION_RANGE for value in emission]
            rgba.append(density / DENSITY_RANGE)
            voxels = np.rint(np.sqrt(np.clip(np.stack(rgba,axis=-1),0,1))*255).astype(np.uint8)
            for j, tile in enumerate(voxels,start):
                row,col=divmod(j,columns)
                atlas[row*ny:(row+1)*ny,col*nx:(col+1)*nx]=tile
        write_png(output / (name+".png"),atlas)
        config[name] = {"min": low, "max": high, "size": shape, "tiles": [columns, rows]}
        print(name, shape, int(atlas.max()), flush=True)
    (output/"layout.json").write_text(json.dumps({"densityRange":DENSITY_RANGE,"emissionRange":EMISSION_RANGE,
        "emissionStrength":shader.inputs["Emission Strength"].default_value,"grids":config},indent=2)+"\n")


if __name__ == "__main__":
    main()

