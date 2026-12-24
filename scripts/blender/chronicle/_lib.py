"""Blender -b --factory-startup --python-exit-code 3 --python your_model.py
Add this directory to sys.path, then import _lib as L. All points and pivots
are absolute metres, Blender +Z up. Build in the rest pose. Example:
    L.reset()
    root = L.node("bus")
    L.cylinder(root, L.pbr("alloy", "abb2bc", .7), 1, 0, 2)
    L.export(path, asset="Example", references=urls, reference_dimensions_m=dims,
             articulation={}, notes="Approximate exterior.")
    L.render4(tempdir)
Before replacing a GLB, save old = L.nodes(path), then L.compare(old, path).
"""
from collections import defaultdict
import json
from math import cos, sin, tau
from pathlib import Path
import struct

import bpy
from mathutils import Vector, Matrix

ASSETS = Path(__file__).resolve().parents[3] / "frontend/public/assets/models/chronicle"
_batches = defaultdict(lambda: ([], [], []))
_origins = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _batches.clear()
    _origins.clear()


def node(name, at=(0, 0, 0), parent=None):
    if name in bpy.data.objects:
        raise ValueError(f"Duplicate node {name}")
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.parent = parent
    _origins[o] = Vector(at)
    o.location = _origins[o] - _origins.get(parent, Vector())
    return o


def pbr(name, rgb, metal=0., rough=.5):
    """sRGB hex or a linear RGB triple."""
    if isinstance(rgb, str):
        rgb = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
               for v in (c / 255 for c in bytes.fromhex(rgb.lstrip("#")))]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*rgb, 1)
    bs = m.node_tree.nodes.get("Principled BSDF").inputs
    bs["Base Color"].default_value = m.diffuse_color
    bs["Metallic"].default_value = metal
    bs["Roughness"].default_value = rough
    return m


def mesh(n, m, verts, faces, smooth=False):
    """Accumulate arbitrary polygons in a single mesh per node/material."""
    v, f, s = _batches[n, m]
    offset = len(v)
    v.extend(Vector(p) - _origins[n] for p in verts)
    for face in faces:
        if smooth:
            s.append(len(f))
        f.append(tuple(i + offset for i in face))


def merge():
    for (n, m), (v, f, s) in _batches.items():
        name = f"{n.name}_{m.name}"
        data = bpy.data.meshes.new(name)
        data.from_pydata(v, [], f)
        data.materials.append(m)
        for i in s:
            data.polygons[i].use_smooth = True
        if s:
            data.set_sharp_from_angle(angle=.78)
        data.update()
        o = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(o)
        o.parent = n
    _batches.clear()
    bpy.context.view_layer.update()


def lathe(n, m, profile, steps=32, xy=(0, 0), caps=False, smooth=True,
          start=0., sweep=tau, transform=None):
    """(radius, z) bottom to top, reverse on inner walls. Partial arcs left open."""
    full = abs(sweep - tau) < 1e-7
    k = steps if full else steps + 1
    v, f, rings = [], [], []
    for r, z in profile:
        ring = []
        for j in range(k if r else 1):
            a = start + sweep * j / steps
            p = Vector((xy[0]+r*cos(a), xy[1]+r*sin(a), z))
            ring.append(len(v))
            v.append(transform @ p if transform is not None else p)
        rings.append(ring if r else ring*k)
    for a, b in zip(rings, rings[1:]):
        for i in range(steps):
            j = (i+1) % k
            f.append(tuple(dict.fromkeys((a[i], a[j], b[j], b[i]))))
    if caps:
        if profile[0][0]:
            f.append(rings[0][::-1])
        if profile[-1][0]:
            f.append(rings[-1])
    mesh(n, m, v, f, smooth)


def cylinder(n, m, r, z0, z1, steps=32, xy=(0, 0), **kw):
    lathe(n, m, [(r, z0), (r, z1)], steps, xy, caps=True, **kw)


def tube(n, m, a, b, r, steps=8):
    """Round strut or pipe along a segment."""
    d = Vector(b) - Vector(a)
    rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    cylinder(n, m, r, 0, d.length, steps, transform=Matrix.Translation(a) @ rot)


def plate(n, m, center, size, rot=None):
    """Box with full XYZ lengths, optional rotation matrix or Z angle (radians)."""
    if isinstance(rot, (float, int)):
        rot = Matrix.Rotation(rot, 3, 'Z')
    v = []
    for i in range(8):
        p = Vector((size[j] * (.5 if i & (1 << j) else -.5) for j in range(3)))
        v.append(Vector(center) + (rot @ p if rot is not None else p))
    mesh(n, m, v, [(0,2,3,1), (4,5,7,6), (0,1,5,4), (3,2,6,7), (2,0,4,6), (1,3,7,5)])


def beam(n, m, a, b, w, depth=None):
    d = Vector(b) - Vector(a)
    plate(n, m, Vector(a)+d/2, (w, depth or w, d.length), d.to_track_quat('Z','Y').to_matrix())


def truss(n, m, a, b, height, bays, w, member=beam):
    a, b, h = Vector(a), Vector(b), Vector(height)
    for shift in (Vector(), h):
        member(n, m, a+shift, b+shift, w)
    for i in range(bays):
        member(n, m, a.lerp(b, i/bays)+h*(i%2), a.lerp(b, (i+1)/bays)+h*(1-i%2), w*.72)


def tower(n, m, xy, size, levels, w, member=beam):
    """Rectangular lattice with X bracing between successive Z levels."""
    x, y = xy
    corners = [(x+i*size[0]/2, y+j*size[1]/2) for i,j in ((1,1),(-1,1),(-1,-1),(1,-1))]
    for a, b in zip(corners, corners[1:]+corners[:1]):
        member(n, m, (*a, levels[0]), (*a, levels[-1]), w)
        for z, top in zip(levels, levels[1:]):
            member(n, m, (*a,z), (*b,z), w*.65)
            # Stagger the diagonals through the post depth at X crossings.
            shift = Vector((a[1]-b[1], b[0]-a[0], 0)).normalized() * (w*.23)
            member(n, m, Vector((*a,z))+shift, Vector((*b,top))+shift, w*.45)
            member(n, m, Vector((*b,z))-shift, Vector((*a,top))-shift, w*.45)
        member(n, m, (*a,top), (*b,top), w*.65)


def glb(path):
    with Path(path).open("rb") as f:
        magic, version, _, size, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic, version, kind) != (b'glTF', 2, b'JSON'):
            raise ValueError(path)
        return json.loads(f.read(size))


def nodes(path, names=None):
    """Snapshot local glTF pivots and parents. Defaults to empties, or pass exact names."""
    ns = glb(path)["nodes"]
    parents = {i: p.get("name") for p in ns for i in p.get("children", [])}
    return {n["name"]: {"parent": parents.get(i), "origin": n.get("translation",
            n.get("matrix", [0]*16)[12:15])} for i,n in enumerate(ns)
            if "name" in n and (n["name"] in names if names is not None else "mesh" not in n)}


def compare(old, path, tol=1e-5):
    new = nodes(path, old)
    changed = {k: (v, new.get(k)) for k,v in old.items() if k not in new or
               v["parent"] != new[k]["parent"] or
               (Vector(v["origin"])-Vector(new[k]["origin"])).length > tol}
    if changed:
        raise ValueError(f"Changed or missing nodes: {changed}")


def export(path, *, asset, references, reference_dimensions_m, articulation, notes, **extra):
    merge()
    path = Path(path)
    path.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True,
                              export_apply=True, export_animations=False, export_cameras=False)
    g = glb(path)
    count = sum(g["accessors"][p["indices"]]["count"]//3
                for mesh in g["meshes"] for p in mesh["primitives"])
    meta = dict(asset=asset, author="Solar Atlas project", license="Original exterior meshes.",
                triangles=count, references=references, reference_dimensions_m=reference_dimensions_m,
                articulation=articulation, nodes_local_gltf_m=nodes(path), notes=notes, **extra)
    path.with_suffix(".SOURCE.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False)+"\n",
                                               encoding="utf8")
    print(path, count, "triangles", path.stat().st_size, "bytes")


def render4(folder, views=None, pixels=900, samples=4):
    """Default four ortho views or {name: (target, camera offset, frame width, [lens_mm])}."""
    merge()
    scene = bpy.context.scene
    pts = [o.matrix_world @ Vector(p) for o in scene.objects if o.type == 'MESH' for p in o.bound_box]
    lo, hi = [Vector(map(fn, zip(*pts))) for fn in (min,max)]
    center, span = (hi+lo)/2, (hi-lo).length*1.08
    if views is None:
        views = {name: (center, Vector(d)*span, span) for name,d in
                 dict(front=(0,-2,0), side=(2,0,0), top=(0,0,2), oblique=(-1,-2,1)).items()}
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = pixels
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("studio")
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes.get("Background").inputs
    sky["Color"].default_value = (.23,.32,.46,1)
    sky["Strength"].default_value = .85
    bpy.ops.object.light_add(type='SUN', rotation=(.56,-.58,-.35))
    sun = bpy.context.object
    sun.data.energy, sun.data.angle = 3.2, .15
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.clip_end = span*10 + 1000
    for name, (target, delta, width, *lens) in views.items():
        cam.location = Vector(target)+Vector(delta)
        cam.rotation_euler = (-Vector(delta)).to_track_quat('-Z','Y').to_euler()
        cam.data.type = 'PERSP' if lens else 'ORTHO'
        cam.data.lens = lens[0] if lens else 50
        cam.data.ortho_scale = width
        scene.render.filepath = str(Path(folder) / (name+".png"))
        bpy.ops.render.render(write_still=True)
    for o in (cam,sun):
        bpy.data.objects.remove(o, do_unlink=True)
