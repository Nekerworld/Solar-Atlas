"""Bake the authored W3–W5, Cygnus Loop and Eagle Nebula scenes."""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

from bake_regional_nebulae import save_asset
from bake_nebula_volumes import volume_layers

SOURCES = {
    "w3-w4-w5": "W3_Molecular_Cloud.blend",
    "cygnus-loop": "Veil_Nebula.blend",
    "eagle": "Eagle_Nebula_Pillars_of_Creation.blend",
}


def project(ra, dec, reference_ra, reference_dec, distance):
    ra, dec, reference_ra, reference_dec = map(math.radians, (ra, dec, reference_ra, reference_dec))
    delta = ra - reference_ra
    return (
        -distance * math.cos(dec) * math.sin(delta),
        distance * (math.sin(dec) * math.sin(reference_dec) + math.cos(dec) * math.cos(reference_dec) * math.cos(delta) - 1),
        distance * (math.sin(dec) * math.cos(reference_dec) - math.cos(dec) * math.sin(reference_dec) * math.cos(delta)),
    )


def dust_proxy(obj, color):
    # The atlas integrates emission/extinction. Approximate the lit Blender surface
    # by textured absorbing material within its actual closed mesh.
    mat = bpy.data.materials.new(obj.name + " | atlas dust")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = nodes.new("ShaderNodeVolumePrincipled")
    shader.inputs["Emission Color"].default_value = (*color, 1)
    coord = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 16
    noise.inputs["Detail"].default_value = 3
    links.new(coord.outputs["Object"], noise.inputs["Vector"])
    for socket, strength in (("Density", 11), ("Emission Strength", .19)):
        multiply = nodes.new("ShaderNodeMath")
        multiply.operation = "MULTIPLY"
        multiply.inputs[1].default_value = strength
        links.new(noise.outputs["Fac"], multiply.inputs[0])
        links.new(multiply.outputs[0], shader.inputs[socket])
    return obj, shader


def run(source_dir, destination, ids):
    for identifier in ids:
        source = source_dir / SOURCES[identifier]
        bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
        scene = bpy.context.scene
        scene.camera.rotation_euler = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_euler()
        layers = volume_layers()
        scale = 1
        if identifier == "w3-w4-w5":
            anchor = project(41, 61.15, 36.4083, 62.0994, 2000)
        elif identifier == "cygnus-loop":
            # The traced main shell is about 228 map pixels wide, at .133 BU per pixel.
            scale = 2 * 725 * math.tan(math.radians(2.88 / 2)) / (228 * .133)
            anchor = (0, 0, (222 - 190) * .133)
        else:
            anchor = project(274.7, -13.81, 274.7007083333, -13.8072305556, 1993)
            for collection in bpy.data.collections["Pillars of Creation | Model"].children:
                if collection.name[:2] in {"01", "02", "03", "04", "07"}:
                    layers.extend(dust_proxy(obj, (.63, .29, .105)) for obj in collection.objects if obj.type == "MESH")
        save_asset(destination, identifier, source, layers, anchor, scale)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("ids", nargs="*", choices=tuple(SOURCES))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    run(args.source, args.destination, args.ids or SOURCES)

