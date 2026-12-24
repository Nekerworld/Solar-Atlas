"""Bake the open Crab Blender model into the Orion RGBA voxel atlas format."""
from itertools import product
import json
import math
from pathlib import Path

import bpy
import numpy as np

from bake_orion_b import evaluator, fractal, write_png


def voronoi_edge(p, scale, randomness):
    xyz = [a * scale for a in p]
    cell = [np.floor(a).astype(np.int32) for a in xyz]
    nearest = np.full_like(xyz[0], np.inf)
    second = nearest.copy()
    for offset in product((-1, 0, 1), repeat=3):
        x, y, z = [a + b for a, b in zip(cell, offset)]
        key = (x * 374761393 + y * 668265263 + z * 1446648777).astype(np.uint32)
        distance = 0
        for i, axis in enumerate((x, y, z)):
            hashed = (key + np.uint32(i * 1103515245)) * np.uint32(1274126177)
            jitter = ((hashed ^ (hashed >> 13)) & 65535).astype(np.float32) / 65535
            distance += (axis + .5 + randomness * (jitter - .5) - xyz[i]) ** 2
        second = np.minimum(second, np.maximum(nearest, distance))
        nearest = np.minimum(nearest, distance)
    return (np.sqrt(second) - np.sqrt(nearest)) * .85


def crab_node(node, socket):
    if node.type == "TEX_COORD" and socket.name == "Generated":
        return [], lambda p: p
    if node.type == "TEX_NOISE" and socket.name == "Color":
        def color(p, xyz, scale, detail, roughness):
            return tuple(fractal([a + d for a, d in zip(xyz, shift)], scale, detail, roughness)
                         for shift in [(0, 0, 0), (19, 7, 3), (3, 23, 11)])
        return [node.inputs[k] for k in ("Vector", "Scale", "Detail", "Roughness")], color
    if node.type == "TEX_VORONOI":
        assert node.feature == "DISTANCE_TO_EDGE"
        return [node.inputs[k] for k in ("Vector", "Scale", "Randomness")], lambda p, *args: voronoi_edge(*args)
    if node.type == "VALTORGB":
        elements = list(node.color_ramp.elements)
        positions = [e.position for e in elements]
        return [node.inputs[0]], lambda p, x: tuple(
            np.interp(x, positions, [e.color[i] for e in elements]).astype(np.float32) for i in range(3))
    if node.type == "MATH":
        from bake_orion_b import MATH
        def math_op(p, a, b):
            def scalar(value):
                return sum(channel * weight for channel, weight in zip(value, (.2126, .7152, .0722))) if isinstance(value, tuple) else value
            return MATH[node.operation](scalar(a), scalar(b))
        return list(node.inputs[:2]), math_op
    if node.type == "VECT_MATH":
        if node.operation == "SUBTRACT":
            return list(node.inputs[:2]), lambda p, a, b: tuple(x-y for x, y in zip(a, b))
        if node.operation == "LENGTH":
            return [node.inputs[0]], lambda p, a: np.sqrt(sum(x*x for x in a))
        if node.operation == "DISTANCE":
            return list(node.inputs[:2]), lambda p, a, b: np.sqrt(sum((x-y)**2 for x, y in zip(a, b)))
    return None


def bake(output):
    scene = bpy.context.scene
    volume = next(o for o in scene.objects if o.name.startswith("M1 · Turbulent"))
    shader = next(n for n in volume.active_material.node_tree.nodes if n.type == "PRINCIPLED_VOLUME")
    sockets = [shader.inputs[k].links[0].from_socket for k in ("Density", "Emission Color", "Emission Strength")]
    evaluate = evaluator(shader, sockets, extra=crab_node)
    size = np.array([144, 160, 112])
    # Camera looks down Blender +Z. X is celestial west and Y is north.
    # 0.34 pc per Blender unit registers the projected outline to the Webb scale bar.
    model_scale = .34
    half = np.array([5.75, 6.15, 4.65])
    bounds = np.array(volume.bound_box)
    lower, upper = bounds.min(axis=0), bounds.max(axis=0)
    inverse = np.array(volume.matrix_world.inverted())
    nx, ny, nz = size
    rgb = np.zeros((nz, ny, nx, 3), dtype=np.float32)
    density = np.zeros((nz, ny, nx), dtype=np.float32)
    axes = [np.linspace(-a,a,n,dtype=np.float32) for a,n in zip(half,size)]
    for start in range(0,nz,4):
        z,y,x = np.meshgrid(axes[2][start:start+4],axes[1],axes[0],indexing="ij")
        point = tuple((sum(m * a for m,a in zip(row,(x,y,z))) + row[3] - lo)/(hi-lo)
                      for row,lo,hi in zip(inverse[:3],lower,upper))
        field, color, strength = evaluate(point)
        inside = np.logical_and.reduce([(a>=0)&(a<=1) for a in point])
        density[start:start+4] = field*inside
        rgb[start:start+4] = np.stack([v*strength*inside for v in color],axis=-1)
    # Deposit curve emission into voxels; the unresolved central star remains a catalog object.
    strands = np.zeros_like(rgb)
    for obj in scene.objects:
        if obj.type != "CURVE" or "Blue synchrotron arcs" in obj.name:
            continue
        material = obj.data.materials[0]
        color = np.array(material.diffuse_color[:3])
        node = next(n for n in material.node_tree.nodes if n.type == "EMISSION")
        strength = node.inputs[1].default_value
        for spline in obj.data.splines:
            if not spline.points:
                continue
            points = np.array([tuple(obj.matrix_world @ p.co.to_3d()) for p in spline.points])
            if len(points)<2: continue
            radii = np.array([p.radius for p in spline.points])
            f = np.linspace(0,1,5,endpoint=False)[None,:,None]
            samples = (points[:-1,None,:]*(1-f)+points[1:,None,:]*f).reshape(-1,3)
            weight = (np.linalg.norm(np.diff(points,axis=0),axis=1)*radii[:-1]*obj.data.bevel_depth)
            weight = np.repeat(weight,5) / 5
            voxel = (samples/half+1)*.5*(size-1)
            low = np.floor(voxel).astype(int)
            frac = voxel-low
            for off in product((0,1),repeat=3):
                at = low+off
                valid = ((at>=0)&(at<size)).all(axis=1)
                x,y,z = at[valid].T
                mix = np.prod(np.where(off,frac,1-frac),axis=1)
                np.add.at(strands,(z,y,x),(weight*mix)[valid,None]*color*strength*115)
    for axis in range(3):
        strands = .74*strands+.13*(np.roll(strands,1,axis)+np.roll(strands,-1,axis))
    rgb += strands
    density_range, emission_range = .55, 2.5
    voxels = np.concatenate((rgb/emission_range, density[...,None]/density_range),axis=-1)
    assert np.isfinite(voxels).all() and voxels.max() > .01
    columns = 12
    rows = math.ceil(nz/columns)
    atlas = np.zeros((rows*ny,columns*nx,4),dtype=np.uint8)
    for i, tile in enumerate(np.rint(np.sqrt(np.clip(voxels,0,1))*255).astype(np.uint8)):
        row,col = divmod(i,columns)
        atlas[row*ny:(row+1)*ny,col*nx:(col+1)*nx] = tile
    output = Path(output)
    output.mkdir(parents=True,exist_ok=True)
    write_png(output/"overview.png",atlas)
    metadata = {"source":Path(bpy.data.filepath).name, "densityRange":density_range,
        "emissionRange":emission_range,"emissionStrength":3.4,
        "grids":{"overview":{"min":(-half*model_scale).tolist(),"max":(half*model_scale).tolist(),
                             "size":size.tolist(),"tiles":[columns,rows]}}}
    (output/"layout.json").write_text(json.dumps(metadata,indent=2)+"\n",encoding="utf-8")
    return {"size":size.tolist(),"peak":int(atlas.max()),"nonzero":int(np.count_nonzero(atlas))}


if __name__ == "__main__":
    import sys
    bake(sys.argv[sys.argv.index("--")+1])
