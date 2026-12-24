"""Bake standalone nebulae with Blender: --python this_script -- SOURCE DEST [ASSET_ID ...]."""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_orion_b import MATH, fractal, write_png

MATH.update(ARCTAN2=np.arctan2, COSINE=lambda a, b: np.cos(a))
MODELS = {
    "mz3": ("Ant Nebula", "Ant Nebula"),
    "ngc6302": ("Butterfly_Nebula", "Butterfly Nebula"),
    "ngc6543": ("Cat's Eye Nebula", "Cat's Eye Nebula"),
    "m27": ("Dumbbell_Nebula", "Dumbbell Nebula"),
    "m57": ("Ring_Nebula", "Ring Nebula"),
    "mycn18": ("Hourglass_Nebula", "Hourglass Nebula"),
    "ngc7293": ("Helix_Nebula", "Helix Nebula"),
    "ngc3132": ("Southern_Ring_Nebula", "Southern Ring Nebula"),
    "ngc7009": ("Saturn_Nebula", "Saturn Nebula"),
    "m97": ("Owl_Nebula", "Owl Nebula"),
    "m76": ("Little_Dumbbell_Nebula", "Little Dumbbell Nebula"),
    "ngc7662": ("Blue_Snowball_Nebula", "Blue Snowball Nebula"),
    "ngc246": ("Skull Nebula", "Skull Nebula"),
}


MODELS.update({
    "ngc2392": ("Eskimo_Nebula", "Eskimo Nebula"),
    "necklace": ("Necklace_Nebula", "Necklace Nebula"),
    "abell39": ("Abell_39_Nebula", "Abell 39"),
    "ngc1514": ("CrystalBall_Nebula", "Crystal Ball Nebula"),
    "m2-9": ("TwinJet_Nebula", "Twin Jet Nebula"),
    "abell21": ("Medusa_Nebula", "Medusa Nebula"),
    "vdb141": ("Ghost_Nebula", "Ghost Nebula"),
    "ngc6826": ("Blinking_Nebula", "Blinking Nebula"),
    "ic3568": ("LemonSlice_Nebula", "Lemon Slice Nebula"),
    "ngc6210": ("Turtle_Nebula", "Turtle Nebula"),
    "ngc5189": ("SpiralPlanetary_Nebula", "Spiral Planetary Nebula"),
    "ic418": ("Spirograph_Nebula", "Spirograph Nebula"),
    "ngc40": ("BowTie_Nebula", "Bow-Tie Nebula"),
    "ic4593": ("IC4593_Nebula", "IC 4593"),
    "ngc6751": ("GlowingEye_Nebula", "Glowing Eye Nebula"),
    "ngc6369": ("LittleGhost_Nebula", "Little Ghost Nebula"),
    "ngc6891": ("NGC6891_Nebula", "NGC 6891"),
    "ngc7027": ("NGC7027_Nebula", "NGC 7027"),
    "ngc6881": ("NGC6881_Nebula", "NGC 6881"),
    "egg": ("Egg_Nebula", "Egg Nebula"),
    "westbrook": ("Westbrook_Nebula", "Westbrook Nebula"),
    "cotton-candy": ("Cotton_Candy_Nebula", "Cotton Candy Nebula"),
    "rotten-egg": ("Rotten_Egg_Nebula", "Rotten Egg Nebula"),
    "tycho": ("Tycho_Supernova", "Tycho Supernova"),
    "kepler-snr": ("Kepler_Supernova", "Kepler Supernova Remnant"),
    "g292": ("G292.0+1.8", "G292.0+1.8"),
    "sn1006": ("SN_1006", "SN 1006 Remnant"),
    "n49": ("N49", "N49"),
    "snr0509": ("SNR_0509-67.5", "SNR 0509−67.5"),
    "pa30": ("Pa_30", "Pa 30"),
    "w49b": ("W49B", "W49B"),
    "3c58": ("3C_58", "3C 58"),
    "rcw86": ("RCW_86", "RCW 86"),
    "ctb1": ("CTB_1", "CTB 1"),
    "soap-bubble": ("Soap_Bubble_Nebula", "Soap Bubble Nebula"),
    "m1-67": ("WR_124_Nebula", "M1-67"),
    "ag-carinae": ("AG_Carinae_Nebula", "AG Carinae Nebula"),
    "pistol": ("Pistol_Nebula", "Pistol Nebula"),
    "mira-tail": ("Mira_Tail", "Mira Tail"),
    "rcw58": ("RCW_58", "RCW 58"),
    "sh2-308": ("Dolphin_Head_Nebula", "Sh2-308"),
    "cygnus-x": ("Cygnus_X_Complex", "Cygnus X Complex"),
})

def evaluate(shader, p):
    cache = {}

    def read(port):
        if not port.is_linked:
            v = port.default_value
            return tuple(v) if hasattr(v, "__len__") else float(v)
        port = port.links[0].from_socket
        key = port.as_pointer()
        if key in cache:
            return cache[key]
        n = port.node
        kind = n.bl_idname
        if kind == "ShaderNodeTexCoord" and port.name == "Object" and n.object is None:
            value = p
        elif kind == "ShaderNodeSeparateXYZ":
            value = read(n.inputs[0])["XYZ".index(port.name)]
        elif kind == "ShaderNodeCombineXYZ":
            value = tuple(read(s) for s in n.inputs)
        elif kind == "ShaderNodeMath":
            value = MATH[n.operation](read(n.inputs[0]), read(n.inputs[1]))
            if n.use_clamp:
                value = np.clip(value, 0, 1)
        elif kind == "ShaderNodeVectorMath":
            a = read(n.inputs[0])
            if n.operation == "SCALE":
                value = tuple(channel * read(n.inputs["Scale"]) for channel in a)
            elif n.operation in ("NORMALIZE", "LENGTH"):
                length = np.sqrt(sum(v*v for v in a))
                value = length if n.operation == "LENGTH" else tuple(v/np.maximum(length, 1e-10) for v in a)
            else:
                b = read(n.inputs[1])
                fn = {"ADD": np.add, "SUBTRACT": np.subtract, "MULTIPLY": np.multiply, "DIVIDE": np.divide}[n.operation]
                value = tuple(fn(v,w) for v,w in zip(a,b))
        elif kind == "ShaderNodeTexNoise" and port.name in ("Fac", "Factor", "Color"):
            if n.noise_dimensions not in ("3D", "4D") or n.noise_type != "FBM" or not n.normalize:
                raise ValueError((n.name,n.noise_dimensions,n.noise_type,n.normalize))
            v, scale, detail, roughness, lacunarity, distortion = [read(n.inputs[k]) for k in
                ("Vector", "Scale", "Detail", "Roughness", "Lacunarity", "Distortion")]
            if n.noise_dimensions == "4D":
                # Bake a fixed slice of the static 4D domain using decorrelated offsets.
                phase = read(n.inputs["W"])
                v = tuple(q + phase * k / max(scale, 1e-6) for q, k in zip(v, (7.17, 13.73, 21.19)))
            if port.name == "Color":
                value = tuple(fractal(tuple(q + shift * k for q, k in zip(v, (1, 1.7, 2.3))), scale,
                                      int(detail), roughness) for shift in (0, 11.39, -18.77))
            elif lacunarity != 2 or distortion != 0:
                # Preserve non-default coordinate warp and octave spacing.
                from bake_orion_b import gradient_noise
                coords = [q*scale for q in v]
                if distortion:
                    warped = [gradient_noise(tuple(q + (j+1)*(k+1)*17.37 for k,q in enumerate(coords))) for j in range(3)]
                    coords = [q+distortion*w for q,w in zip(coords,warped)]
                power = total = 1.0
                raw = gradient_noise(coords)
                for i in range(1, math.ceil(detail)+1):
                    coords = [q*lacunarity for q in coords]
                    power *= roughness
                    weight = power*min(1, detail-i+1)
                    raw += weight*gradient_noise(coords)
                    total += weight
                value = np.clip(.5+.60*raw/total,0,1)
            else:
                whole = int(detail)
                value = fractal(v,scale,whole,roughness)
                if detail != whole:
                    value += (detail-whole)*(fractal(v,scale,whole+1,roughness)-value)
        elif kind == "ShaderNodeMapRange":
            v, lo, hi, start, end = [read(s) for s in n.inputs[:5]]
            t = (v-lo)/(hi-lo)
            if n.clamp or n.interpolation_type != "LINEAR":
                t = np.clip(t,0,1)
            if n.interpolation_type == "SMOOTHERSTEP":
                t = t*t*t*(t*(t*6-15)+10)
            elif n.interpolation_type == "SMOOTHSTEP":
                t = t*t*(3-2*t)
            elif n.interpolation_type != "LINEAR":
                raise ValueError(n.interpolation_type)
            value = start+(end-start)*t
        elif kind == "ShaderNodeValToRGB":
            samples = np.linspace(0,1,2049)
            lut = np.array([tuple(n.color_ramp.evaluate(float(t))) for t in samples])
            signal = read(n.inputs[0])
            rgba = tuple(np.interp(signal,samples,lut[:,i]).astype(np.float32) for i in range(4))
            value = rgba if port.name == "Color" else rgba[3]
        else:
            raise ValueError((kind, port.name))
        cache[key] = value
        return value

    density, emission, power = [read(shader.inputs[k]) for k in ("Density","Emission Color","Emission Strength")]
    return density, tuple(channel*power for channel in emission[:3])


def volume_layers():
    # These four volume proxies are hidden in Blender's presentation render.
    included_hidden_volumes = {
        "01 | diffuse teal outer halo", "02 | cyan inner ring shell",
        "03 | luminous turquoise ring ridge", "04 | faint central green cavity haze",
    } if Path(bpy.data.filepath).stem == "Necklace_Nebula" else set()
    layers = []
    bpy.context.view_layer.update()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or (obj.hide_render and obj.name not in included_hidden_volumes):
            continue
        for mat in obj.data.materials:
            if not mat or not mat.node_tree:
                continue
            output = next((n for n in mat.node_tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
            if output and output.inputs["Volume"].is_linked:
                pending = [output.inputs["Volume"].links[0].from_node]
                while pending:
                    shader = pending.pop()
                    if shader.type == "ADD_SHADER" and all(port.is_linked for port in shader.inputs):
                        pending.extend(port.links[0].from_node for port in shader.inputs)
                    elif shader.type == "PRINCIPLED_VOLUME":
                        layers.append((obj, shader))
                    else:
                        raise ValueError((obj.name, shader.type))
    return layers


def mesh_occupancy(obj, vertices, axes):
    """Intersect each atlas column with the closed mesh, then fill crossing pairs."""
    xs, ys, zs = axes
    mask = np.zeros((len(zs), len(ys), len(xs)), dtype=bool)
    bounds = np.asarray(vertices)
    low, high = bounds.min(axis=0), bounds.max(axis=0)
    x0, y0 = [np.searchsorted(axis, value) for axis, value in zip((xs, ys), low[:2])]
    x1, y1 = [np.searchsorted(axis, value, side="right") for axis, value in zip((xs, ys), high[:2])]
    obj.data.calc_loop_triangles()
    tree = BVHTree.FromPolygons(vertices, [tri.vertices[:] for tri in obj.data.loop_triangles], all_triangles=True)
    # The BVH is in atlas space so intersections are directly comparable to z samples.
    epsilon = max(high - low) * 1e-6
    origin_z = low[2] - 2 * epsilon
    limit_z = high[2] + 2 * epsilon
    direction = Vector((0, 0, 1))
    for iy in range(y0, y1):
        for ix in range(x0, x1):
            # A subvoxel shift avoids ambiguous hits on shared edges and vertices.
            origin = Vector((xs[ix] + epsilon * .23, ys[iy] + epsilon * .37, origin_z))
            crossings = []
            while origin.z < limit_z:
                hit, _, _, _ = tree.ray_cast(origin, direction, limit_z - origin.z)
                if hit is None:
                    break
                crossings.append(hit.z)
                origin.z = hit.z + epsilon
            for entry, exit in zip(crossings[::2], crossings[1::2]):
                first = np.searchsorted(zs, entry)
                last = np.searchsorted(zs, exit, side="right")
                mask[first:last, iy, ix] = True
    return mask


def bake(layers):
    # Match Orion: atlas axes are local west, north and toward the observer.
    # Blender camera conventions vary per source; derive the basis from the saved camera.
    camera = bpy.context.scene.camera
    orientation = camera.matrix_world.to_quaternion()
    basis = orientation.to_matrix()
    world_to_bake = basis.transposed()
    atlas_vertices = [
        [world_to_bake @ (obj.matrix_world @ vert.co) for vert in obj.data.vertices]
        for obj, _ in layers
    ]
    low = np.min([np.min(vertices, axis=0) for vertices in atlas_vertices], axis=0)
    high = np.max([np.max(vertices, axis=0) for vertices in atlas_vertices], axis=0)
    # Include a transparent border even when a shader emits up to its mesh surface.
    padding = max(high - low) / 182
    low -= padding
    high += padding
    size = np.maximum(48,np.ceil((high-low)*184/max(high-low)).astype(int))
    xs,ys,zs = [np.linspace(a,b,n,dtype=np.float32) for a,b,n in zip(low,high,size)]
    nx,ny,nz = size
    field = np.zeros((nz,ny,nx,4),dtype=np.float32)
    for (obj, shader), vertices in zip(layers, atlas_vertices):
        inside_mesh = mesh_occupancy(obj, vertices, (xs, ys, zs))
        m = obj.matrix_world.inverted()
        transform = np.array(m.to_3x3() @ basis,dtype=np.float32)
        offset = np.array(m.translation,dtype=np.float32)
        for start in range(0,nz,8):
            inside = inside_mesh[start:start+8]
            if not inside.any():
                continue
            iz, iy, ix = np.nonzero(inside)
            x,y,z = xs[ix],ys[iy],zs[start+iz]
            p = tuple(row[0]*x+row[1]*y+row[2]*z+delta for row,delta in zip(transform,offset))
            density,emission = evaluate(shader,p)
            for i,v in enumerate((*emission,density)):
                field[start+iz,iy,ix,i] += np.maximum(v,0)
    assert np.isfinite(field).all() and field[...,:3].max()>0
    ranges = [max(.001,math.ceil(float(field[...,i].max())*16)/16) for i in range(4)]
    emission_range = max(ranges[:3])
    density_range = ranges[3] if field[...,3].max()>0 else 1
    threshold = np.array([emission_range]*3+[density_range])*(.5/255)**2
    visible = np.any(field>=threshold,axis=-1)
    slices = []
    for axis in (2,1,0):
        occupied = np.flatnonzero(np.any(visible,axis=tuple(i for i in (0,1,2) if i!=axis)))
        slices.append(slice(max(0,occupied[0]-2),min(field.shape[axis],occupied[-1]+3)))
    xx,yy,zz = [axis[sl] for axis,sl in zip((xs,ys,zs),slices)]
    field = field[tuple(reversed(slices))]
    nz,ny,nx,_ = field.shape
    columns = min(math.ceil(math.sqrt(nz*ny/nx)),4096//nx)
    rows = math.ceil(nz/columns)
    assert rows*ny<=4096
    atlas = np.zeros((rows*ny,columns*nx,4),dtype=np.uint8)
    for index,tile in enumerate(field):
        row,col = divmod(index,columns)
        atlas[row*ny:(row+1)*ny,col*nx:(col+1)*nx] = np.rint(
            np.sqrt(np.clip(tile/np.array([emission_range]*3+[density_range], dtype=np.float32),0,1))*255
        ).astype(np.uint8)
        atlas[row*ny:(row+1)*ny,col*nx:(col+1)*nx,3] = np.rint(
            np.sqrt(np.clip(tile[...,3]/density_range,0,1))*255
        ).astype(np.uint8)
    config = {
        "min": [float(ax[0]) for ax in (xx,yy,zz)],
        "max": [float(ax[-1]) for ax in (xx,yy,zz)],
        "size": [nx,ny,nz],
        "tiles": [columns,rows],
    }
    return atlas, config, density_range, emission_range, basis


def calibrate_layout(metadata, measurement):
    """Normalize the modeled sky-plane span to the observed angular diameter."""
    overview = metadata["grids"]["overview"]
    span = [hi - lo for lo, hi in zip(overview["min"], overview["max"])]
    angular_radius = math.radians(measurement["angularDiameterArcsec"] / 7200)
    physical_radius = measurement["distancePc"] * math.tan(angular_radius)
    # The reference camera fixes the projected axes. Line-of-sight depth is modeled.
    metadata["halfExtentPc"] = [round(physical_radius * axis / max(span[:2]), 8) for axis in span]


def main():
    source = Path(sys.argv[sys.argv.index("--")+1])
    dest = Path(sys.argv[sys.argv.index("--")+2])
    selected = sys.argv[sys.argv.index("--")+3:] or MODELS
    measurements_path = ROOT / "frontend/src/data/nebulaBakeMeasurements.json"
    measurements = {row["assetId"]: row for row in json.loads(measurements_path.read_text(encoding="utf-8")).values()}
    for identifier in selected:
        filename,label = MODELS[identifier]
        path = source/(filename+".blend")
        bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
        if identifier == "cygnus-x" and bpy.context.scene.name == "Carina Molecular Cloud Complex":
            original_cygnus = path.with_name(path.name + ".before-homunculus.bak")
            if not original_cygnus.is_file():
                raise ValueError("Cygnus X source was replaced by Carina; provide the original Cygnus X blend")
            bpy.ops.wm.open_mainfile(filepath=str(original_cygnus), load_ui=False, use_scripts=False)
        layers = volume_layers()
        print("BAKING",identifier,len(layers),flush=True)
        atlas, config, density_range, emission_range, basis = bake(layers)
        folder = dest/identifier
        folder.mkdir(parents=True,exist_ok=True)
        write_png(folder/"overview.png",atlas)
        metadata = {
            "name": label, "catalogId": identifier, "source": path.name,
            "densityRange": density_range, "emissionRange": emission_range,
            "emissionStrength": 1, "grids": {"overview": config},
            "blenderFromAtlas": [list(row) for row in basis],
            "sourceVolumeLayers": [obj.name for obj,_ in layers],
        }
        if identifier in measurements:
            calibrate_layout(metadata, measurements[identifier])
        (folder/"layout.json").write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        print("DONE",identifier,config["size"],atlas.shape,flush=True)


if __name__ == "__main__":
    main()




