"""Bake the authored Carina complex from its single Blender source, in parsecs."""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_nebula_volumes import bake, volume_layers, write_png

def required(name):
    obj = bpy.context.scene.objects.get(name)
    if obj is None:
        raise ValueError(f"Missing Carina model object: {name}")
    return obj

def surface_layer(obj, density, emission):
    """Translate a closed dusty surface to textured extinction and faint emission in the atlas."""
    material = bpy.data.materials.new(f"{obj.name} | atlas approximation")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes.new("ShaderNodeVolumePrincipled")
    shader.inputs["Emission Strength"].default_value = emission
    shader.inputs["Emission Color"].default_value = obj.data.materials[0].diffuse_color
    coords = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 12 / max(obj.dimensions)
    noise.inputs["Detail"].default_value = 3
    links.new(coords.outputs["Object"], noise.inputs["Vector"])
    modulation = nodes.new("ShaderNodeMath")
    modulation.operation = "MULTIPLY"
    modulation.inputs[1].default_value = density
    links.new(noise.outputs["Fac"], modulation.inputs[0])
    links.new(modulation.outputs[0], shader.inputs["Density"])
    return obj, shader

def run(source, destination):
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    if scene.name != "Carina Molecular Cloud Complex":
        raise ValueError("Expected the integrated Carina Molecular Cloud Complex scene")
    basis = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    axes_to_scene = basis
    scene.camera.rotation_euler = basis.to_euler()
    bpy.context.view_layer.update()
    lane = required("Keyhole | dark lane and knotted head")
    rim = required("Keyhole | broken ionized rim")
    finger = required("Defiant Finger | photoevaporating globule")
    mountain = required("Mystic Mountain | connected pillars")
    cliff = required("Cosmic Cliffs | connected ridges and pillars")
    southern = required("South Pillars | rooted eroded columns")
    eta = required("Eta Carinae | atlas anchor")
    lobes = [obj for obj in scene.objects if obj.name in ("NW lobe | receding", "SE lobe | approaching")]
    assert len(lobes) == 2
    ejecta = required("Outer ejecta | irregular clumps and wisps")
    volumes = volume_layers()
    groups = {
        "carina": (eta.location, [(o,s) for o,s in volumes if o != rim]),
        "carina-keyhole": (lane.location, [surface_layer(lane, 24, .013), *[(o,s) for o,s in volumes if o == rim]]),
        "carina-finger": (finger.location, [surface_layer(finger, 42, .82)]),
        "mystic-mountain": (mountain.location, [surface_layer(mountain, 19, .58)]),
        "carina-homunculus": (eta.location, [*(surface_layer(o, 45, 9) for o in lobes), surface_layer(ejecta, 7, 1.65)]),
        "carina-cosmic-cliffs": (cliff.location, [surface_layer(cliff, 7, .54)]),
        "carina-south": (axes_to_scene @ Vector((0.3051613472063223, -16.73900575461395, 0.06093285867719844)), [surface_layer(southern, 7, .32)]),
    }
    for identifier, (anchor, layers) in groups.items():
        print("Baking", identifier, len(layers), flush=True)
        atlas, grid, density, emission, axes = bake(layers)
        offset = axes.transposed() @ anchor
        for key in ("min", "max"):
            grid[key] = [coordinate - shift for coordinate, shift in zip(grid[key], offset)]
        folder = destination / identifier
        folder.mkdir(parents=True, exist_ok=True)
        write_png(folder / "overview.png", atlas)
        half = [(b-a)*.5 for a,b in zip(grid["min"],grid["max"])]
        metadata = dict(catalogId=identifier, source=source.name, densityRange=density,
                        emissionRange=emission, emissionStrength=1, halfExtentPc=half,
                        grids={"overview":grid}, sourceVolumeLayers=list(dict.fromkeys(o.name for o,s in layers)))
        (folder / "layout.json").write_text(json.dumps(metadata,indent=2)+"\n", encoding="utf-8")
        print("Baked",identifier,grid["size"],half,flush=True)

if __name__ == "__main__":
    source, destination = map(Path, sys.argv[sys.argv.index("--")+1:])
    run(source, destination)
