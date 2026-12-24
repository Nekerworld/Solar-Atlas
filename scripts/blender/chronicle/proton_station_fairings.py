"""Build the mission-specific partial Proton-K fairings in launch-stack coordinates."""
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

SEAT = 40.91
STAGE_TOP = 40.70
STEPS = 64
BASE = L.ASSETS / "library/early_missions"
LAUNCHER = BASE / "proton_k_station.glb"
CONFIG = {
    "salyut": (
        "library/payloads/salyut_1.glb", None, 11.82,
        [(12.12, 1.53), (14.99, 1.53), (15.42, 1.44),
         (15.96, 1.04), (16.40, .61), (16.90, .19), (17.05, 0)],
        ["https://www.nasa.gov/missions/station/50-years-ago-launch-of-salyut-the-worlds-first-space-station/",
         "https://salyut-1.narod.ru/index1.htm"],
    ),
    "mir": (
        "library/mir/mir_core.glb", None, 7.47,
        [(7.77, 2.19), (8.97, 2.19), (10.94, 2.01), (11.93, 1.88), (13.26, 1.56),
         (13.92, 1.24), (14.42, .73), (14.92, .23), (15.11, 0)],
        ["https://www.russianspaceweb.com/mir_core.html",
         "https://epizodsspace.airbase.ru/bibl/mpk/mpk.pdf#page=450"],
    ),
    "zvezda": (
        "stations/iss-assembly.glb", "zvezda", 6.11,
        [(6.44, 2.16), (8.95, 2.22), (9.67, 2.29), (11.15, 2.29),
         (11.93, 1.83), (12.58, 1.46), (13.20, 1.15),
         (13.79, .66), (14.25, .22), (14.43, 0)],
        ["https://commons.wikimedia.org/wiki/File:Proton_Zvezda.jpg",
         "https://epizodyspace.ru/bibl/hrunichev/hrunichev-90let-2006.pdf#page=147",
         "https://epizodsspace.airbase.ru/bibl/mpk/mpk.pdf#page=551"],
    ),
}


def payload_objects(file, module):
    bpy.ops.import_scene.gltf(filepath=str(L.ASSETS / file))
    if module:
        root = bpy.data.objects[module]
        original = root.matrix_world.copy()
        root.parent = None
        root.matrix_world = Matrix.Diagonal((*original.to_scale(), 1))
        objects = {root, *root.children_recursive}
        for obj in list(bpy.context.scene.objects):
            if obj not in objects:
                bpy.data.objects.remove(obj, do_unlink=True)
    arrays = [o for o in bpy.context.scene.objects if o.name.startswith("array_")]
    hidden = {item for array in arrays for item in (array, *array.children_recursive)}
    for obj in hidden:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()
    objects = list(bpy.context.scene.objects)
    pts, _ = surface(objects)
    offset = SEAT - min(p.z for p in pts)
    for obj in objects:
        if obj.parent is None:
            obj.location.z += offset
    bpy.context.view_layer.update()
    return objects


def surface(objects):
    points, faces = [], []
    for obj in objects:
        if obj.type != "MESH":
            continue
        start = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        obj.data.calc_loop_triangles()
        faces.extend(tuple(start + i for i in tri.vertices) for tri in obj.data.loop_triangles)
    return points, faces


def bvh(mesh, move=lambda p: p):
    points, faces = mesh
    return BVHTree.FromPolygons([move(p) for p in points], faces, all_triangles=True)


def contact_radius(body, angle, height):
    outward = Vector((cos(angle), sin(angle), 0))
    start = outward * 5 + Vector((0, 0, height))
    point, *_ = body.ray_cast(start, -outward, 5)
    if point is None:
        raise ValueError(f"No shoulder at {angle}, {height}")
    return point.dot(outward)


def add_half(node, angles, lip, profile, paint, trim, inner, edge):
    tip_x = .001 if cos(angles[len(angles)//2]) > 0 else -.001

    def ring(radii, height):
        if radii == 0:
            return [(tip_x, 0, height)] * len(angles)
        if isinstance(radii, (float, int)):
            radii = [radii] * len(angles)
        return [(r * cos(a), r * sin(a), height) for r, a in zip(radii, angles)]

    outer = [ring([r + .046 for r in lip], profile[0][1])]
    outer.extend(ring(r, z) for r, z in profile[1:])
    inside = [ring(lip, profile[0][1])]
    inside.extend(ring(r - .046, z) for r, z in profile[1:-1])
    inside.append(ring(0, profile[-1][1] - .085))
    quads = [(i, i + 1, i + STEPS + 2, i + STEPS + 1) for i in range(STEPS)]
    for i in range(len(outer) - 1):
        if i == len(outer) - 2:
            L.mesh(node, paint, outer[i] + outer[i+1][:1],
                   [(j, j+1, STEPS+1) for j in range(STEPS)], smooth=True)
            L.mesh(node, inner, inside[i] + inside[i+1][:1],
                   [(j+1, j, STEPS+1) for j in range(STEPS)], smooth=True)
        else:
            L.mesh(node, trim if i == 0 else paint, outer[i] + outer[i+1], quads, smooth=True)
            L.mesh(node, inner, inside[i+1] + inside[i], quads, smooth=True)
    L.mesh(node, edge, inside[0] + outer[0], quads)
    for i in (0, STEPS):
        verts = [ring_[i] for ring_ in outer + inside]
        n = len(outer)
        faces = [(j, j+1, j+n+1, j+n) for j in range(n-1)]
        L.mesh(node, edge, verts, faces if i else [f[::-1] for f in faces])


def build(name, spec):
    file, module, start, shape, refs = spec
    L.reset()
    objects = payload_objects(file, module)
    mesh = surface(objects)
    body = bvh(mesh)
    height = SEAT + start
    profile = [(0, height), *((r, SEAT + z) for z, r in shape)]
    aft = [(z, round(2*max(contact_radius(body, i*pi/32, SEAT+z)
                            for i in range(64)), 3)) for z in (.01, .20, .30)]
    angles_by_sign = {}
    for sign, start_angle in ((1, -pi/2), (-1, pi/2)):
        angles = [start_angle + .0004 + (pi - .0008) * i / STEPS for i in range(STEPS+1)]
        angles_by_sign[sign] = (angles, [contact_radius(body, a, height) + .005 for a in angles])
    L.reset()
    paint = L.pbr("warm_white", "e4e3dc", .12, .43)
    trim = L.pbr("separation_band", "b4b5b2", .21, .48)
    inner = L.pbr("inner_skin", "a5a7a7", .31, .55)
    edge = L.pbr("edge_alloy", "777a7b", .50, .44)
    articulation = {}
    for sign, label in ((1, "L"), (-1, "R")):
        angles, lip = angles_by_sign[sign]
        # The app derives its opening pivot from the outer edge of the world-space bounds.
        radius = max(max(lip)+.046, max(r for r, _ in profile))
        node = L.node(f"fairing_{label}", (sign*radius, 0, height))
        add_half(node, angles, lip, profile, paint, trim, inner, edge)
        articulation[node.name] = dict(axis=[0, 0, -sign], closed_deg=0,
                                       release_deg=71.619724, outward_direction=[sign, 0, 0])
    path = BASE / f"proton_fairing_{name}.glb"
    L.export(
        path, asset=f"Proton-K partial fairing for {name.title()}",
        references=refs,
        reference_dimensions_m=dict(rear_rim_y=round(height, 3), nose_tip_y=round(profile[-1][1], 3),
                                    payload_mount_y=SEAT, stage3_top_y=STAGE_TOP,
                                    max_outer_diameter=round(2*radius, 3),
                                    shell_length=round(profile[-1][1]-height, 3),
                                    rear_inner_diameter_at_sample_angles=[
                                        round(2*min(lip), 3), round(2*max(lip), 3)],
                                    payload_aft_envelope_samples=aft),
        articulation=articulation,
        notes=[
            f"Fit to {file}" + (f"#{module}" if module else "") + " with array_* hidden, launch axis +Y and the lowest visible point at Y=40.91 m.",
            "Estimated shell contour, separation height, edge depth, paint shades and split orientation. The closed lip follows a measured cross-section with nominal 5 mm radial relief.",
            "Install at the launcher's world origin in place of the stock fairing halves. The stationary stage adapter is a separate part.",
        ],
    )
    print("FAIRING FIT", name, "rear", height, "aft", aft, "pivot radius", radius, flush=True)
    return path


def review(name, spec, path, folder):
    L.reset()
    objects = payload_objects(*spec[:2])
    payload = bvh(surface(objects))
    bpy.ops.import_scene.gltf(filepath=str(LAUNCHER))
    for name_ in ("fairing_L", "fairing_R"):
        node = bpy.data.objects[name_]
        for obj in [*reversed(node.children_recursive), node]:
            bpy.data.objects.remove(obj, do_unlink=True)
    stage = bvh(surface(bpy.data.objects["stage3"].children_recursive))
    bpy.ops.import_scene.gltf(filepath=str(path))
    gltf = L.glb(path)
    roots = gltf["scenes"][gltf.get("scene", 0)]["nodes"]
    assert {gltf["nodes"][i]["name"] for i in roots} == {"fairing_L", "fairing_R"}
    objects = [bpy.data.objects[n] for n in ("fairing_L", "fairing_R")]
    meshes = [surface(obj.children_recursive) for obj in objects]
    pivots = [
        Vector((max(sign*p.x for p in pts)*sign, 0, min(p.z for p in pts)))
        for sign, (pts, _) in zip((1, -1), meshes)
    ]
    for node, pivot in zip(objects, pivots):
        assert (node.matrix_world.translation - pivot).length < .001
    collisions = []
    for frame in range(321):
        time = frame / 40
        a = min(1, time / 1.8)
        drift = max(0, time - 1.2)
        turned = []
        for sign, mesh, pivot in zip((1, -1), meshes, pivots):
            rotation = Matrix.Rotation(sign*a*a*(3-2*a)*1.25, 3, "Y")
            delta = Vector((sign*drift*3.2, 0, -1.2*drift**2))
            moved = bvh(mesh, lambda p: rotation@(p-pivot)+pivot+delta)
            for target, label in ((payload, "payload"), (stage, "stage3")):
                if hits := moved.overlap(target):
                    collisions.append((frame, sign, label, len(hits)))
            turned.append(moved)
        if hits := turned[0].overlap(turned[1]):
            collisions.append((frame, 0, "seam", len(hits)))
    print("FAIRING MOTION", name, len(collisions), collisions[:10], flush=True)
    assert not collisions, f"{name}: fairing clearance failed"
    L.render4(folder, {
        f"{name}_full": ((0, 0, 28.7), (24, -110, -13), 62),
        f"{name}_detail": ((0, 0, 49), (18, -72, 5), 21),
    }, pixels=550, samples=5)


if __name__ == "__main__":
    folder = Path(sys.argv[-1]) if "--review" in sys.argv else None
    for name, spec in CONFIG.items():
        path = build(name, spec)
        if folder:
            review(name, spec, path, folder)
