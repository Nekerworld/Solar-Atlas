"""Build the 5020 and Safir pad exteriors in metres. Pass --review DIR to check the GLBs."""

import argparse
import json
import sys
from math import cos, hypot, pi, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / "frontend/public/assets/models/chronicle"
STOP = ROOT / "docs/codex/chronicle-models/STOP"
JIU_ARMS = (6.3, 11.35, 17.9, 20.8, 24.0, 27.25)
SEM_ARMS = (5.3, 10.4, 15.85, 20.6)


def check_stop():
    if STOP.exists():
        sys.exit("STOP exists. No new stage was started.")


def tapered_frame(node, steel, brace, xy, levels, sizes, post, cross=True):
    rings = []
    for z, (width, depth) in zip(levels, sizes):
        rings.append([Vector((xy[0] + sx * width / 2, xy[1] + sy * depth / 2, z))
                      for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
    for ring in rings:
        for i in range(4):
            L.beam(node, steel, ring[i], ring[(i + 1) % 4], post * .64)
    for lower, upper in zip(rings, rings[1:]):
        for i in range(4):
            j = (i + 1) % 4
            L.beam(node, steel, lower[i], upper[i], post)
            inset = (lower[j] - lower[i]).cross(Vector((0, 0, 1))).normalized() * post * .2
            if cross or i % 2 == 0:
                L.beam(node, brace, lower[i] + inset, upper[j] + inset, post * .42)
            if cross or i % 2 == 1:
                L.beam(node, brace, lower[j] - inset, upper[i] - inset, post * .38)


def rails(node, material, a, b, count, height=.86, gauge=.05):
    start, end = Vector(a), Vector(b)
    up = Vector((0, 0, height))
    for fraction in (.52, 1):
        L.beam(node, material, start + up * fraction, end + up * fraction, gauge)
    for i in range(count + 1):
        foot = start.lerp(end, i / count)
        L.beam(node, material, foot, foot + up, gauge)


def ladder(node, material, x, y, z0, z1, width, interval):
    for side in (-1, 1):
        L.beam(node, material, (x, y + side * width / 2, z0),
               (x, y + side * width / 2, z1), .064)
    for i in range(1, int((z1 - z0) / interval)):
        z = z0 + i * interval
        L.beam(node, material, (x, y - width / 2, z), (x, y + width / 2, z), .04)


def launch_mount(root, steel, foot, apron, throat, rim, size):
    node = L.node("launch_mount", parent=root)
    # Open through the top, with clearance around the baked GLB's projecting bell.
    seat = -.001
    L.lathe(node, steel, [(throat, apron + .04), (rim * .79, apron + .04),
                        (rim, -.18), (rim, seat), (throat, seat), (throat, apron + .04)], steps=40)
    for angle in (0, pi / 2, pi, 3 * pi / 2):
        c, s = cos(angle), sin(angle)
        L.plate(node, foot, (c * size, s * size, apron + .10), (.88, .51, .20), angle)
        L.beam(node, steel, (c * size, s * size, apron + .20),
               (c * (rim - .12), s * (rim - .12), -.16), .22)
    return node


def arm_leaf(tower, name, pivot, inner_y, outer_y, tip_x, finish, deck, box=None):
    """A straight hinged platform with a narrow blade alongside the vehicle."""
    x, y, z = pivot
    side = 1 if y > 0 else -1
    node = L.node(name, pivot, tower)
    length = x - tip_x
    low_y, high_y = sorted((inner_y * side, outer_y * side))
    mid = (low_y + high_y) / 2
    width = high_y - low_y
    L.plate(node, deck, (tip_x + length / 2, mid, z - .075), (length, width, .15))
    L.cylinder(node, finish, .20 if box is None else .15, z - .32, z + .29, 8, (x, y))
    for edge in (low_y + .045, high_y - .045):
        L.truss(node, finish, (tip_x, edge, z - .35), (x - .08, edge, z - .35),
                (0, 0, .25), 2, .092)
    if box is None:
        rails(node, finish, (x - .14, outer_y * side, z), (tip_x, outer_y * side, z), 3)
        rails(node, finish, (tip_x, low_y, z), (tip_x, high_y, z), 1)
    else:
        wall_height, wall = box
        L.plate(node, wall, (tip_x + length / 2, outer_y * side, z + wall_height / 2),
                (length, .10, wall_height))
        L.plate(node, wall, (tip_x + .06, mid, z + wall_height / 2), (.12, width, wall_height))
        for xi in (tip_x + .15, tip_x + length * .33, tip_x + length * .67, x - .12):
            L.beam(node, finish, (xi, outer_y * side, z),
                   (xi, outer_y * side, z + wall_height), .067)
        L.beam(node, finish, (tip_x, outer_y * side, z + wall_height),
               (x, outer_y * side, z + wall_height), .095)
    return {"axis": [0, 1, 0], "servicing_deg": 0, "default_deg": 0,
            "retracted_deg": -82 * side, "estimated_motion": True}


def flag(node, pole, cloth, x, y, z0, top, width, height):
    L.tube(node, pole, (x, y, z0), (x, y, top + .18), .045, 6)
    vertices = []
    for i in range(9):
        t = i / 8
        for row in range(4):
            vertices.append((x - width * t, y + .20 * sin(t * 2 * tau - row * .36) * t,
                             top - row * height / 3 - .16 * t + .12 * sin(t * tau)))
    faces = [(i, i + 4, i + 5, i + 1) for i in range(31) if i % 4 < 3]
    L.mesh(node, cloth, vertices, faces, smooth=True)


def build_jiuquan():
    L.reset()
    root = L.node("jiuquan_dfh1")
    L.node("attach_vehicle", parent=root)
    steel = L.pbr("dark_olive_steel", "343b39", .46, .63)
    brace = L.pbr("olive_cross_bracing", "515951", .36, .63)
    deck = L.pbr("charcoal_deck", "383c3b", .38, .71)
    concrete = L.pbr("weathered_concrete", "a8a097", 0, .91)
    sand = L.pbr("dusty_apron", "bdb099", 0, .94)
    rail = L.pbr("dark_rail", "69635b", .56, .62)
    red = L.pbr("flag_red", "a72926", 0, .78)
    lights = L.pbr("lamp_glass", "d6ceb4", .15, .31)
    ground, apron = -1.58, -1.4
    civil = L.node("apron", parent=root)
    L.plate(civil, concrete, (1, 0, (ground + apron) / 2), (63, 43, apron - ground))
    L.plate(civil, sand, (4.4, -53.25, (ground + apron) / 2), (28, 63.5, apron - ground))
    for x in (-5.55, 14.35):
        L.plate(civil, rail, (x, -38, apron + .045), (.18, 88, .09))
        for y in range(-80, 7, 5):
            L.plate(civil, rail, (x, y, apron + .014), (.63, .22, .028))
    launch_mount(root, deck, steel, apron, .81, 1.28, 2.15)

    tower = L.node("tower", (7.4, 0, apron), root)
    levels = (apron + .16, 2.5, 6.8, 10.8, 14.5, 18.2, 22.0, 25.8, 30.0, apron + 36)
    widths = (11.6, 9.7, 8.25, 7.0, 6.9, 6.9, 6.9, 6.9, 6.9, 6.9)
    tapered_frame(tower, steel, brace, (7.4, 0), levels,
                  [(width, width * .83) for width in widths], .38)
    for x in (2.0, 12.8):
        for y in (-4.46, 4.46):
            L.plate(tower, concrete, (x, y, apron + .08), (1.55, 1.55, .16))
    L.plate(tower, deck, (8.0, .35, 16.0), (1.44, 1.46, 34.8))
    ladder(tower, brace, 9.3, -2.11, apron + .17, 33.1, .58, .52)
    articulation = {}
    for i, height in enumerate(JIU_ARMS):
        L.plate(tower, deck, (7.4, 0, height - .11), (6.5, 5.25, .18))
        for side in (-1, 1):
            name = f"service_arm_{i * 2 + (side > 0)}"
            pivot = (3.9 if i else 3.42, side * 2.32, height)
            articulation[name] = arm_leaf(tower, name, pivot, 1.45, 2.72, -2.35, steel, deck)

    mast = L.node("floodlight_tower", (-14.8, 4.4, apron), root)
    levels = (apron, 2.7, 6.5, 10.0, 13.5, 17.1, 20.8, 24.3, 27.8, 29.15)
    tapered_frame(mast, steel, brace, (-14.8, 4.4), levels,
                  [(w, w) for w in (2.45, 2.2, 1.96, 1.73, 1.50, 1.3, 1.05, .78, .61, .61)], .16)
    L.plate(mast, deck, (-14.8, 4.4, 29.15), (4.3, 1.67, .19))
    rails(mast, brace, (-17, 3.56, 29.24), (-12.6, 3.56, 29.24), 5, .55)
    for x in (-16.45, -15.35, -14.25, -13.15):
        L.plate(mast, steel, (x, 4.16, 29.86), (.72, .6, .59))
        L.plate(mast, lights, (x, 4.485, 29.86), (.61, .055, .46))
    markers = L.node("flagpoles", parent=root)
    for x, y, height in ((17, 7, 3.4), (8.8, 13.5, 4.2), (-5.5, 10.7, 4.0),
                         (-21, 7.3, 3.65), (-24, 3.7, 3.45), (7.5, 0, 37.0)):
        flag(markers, rail, red, x, y, apron if height < 10 else apron + 36,
             height, 1.6 if height < 10 else 2.25, 1.12)

    # The documented travelling portal is parked along the shared rails.
    # Its free central opening includes the fixed tower and its service arms.
    park = -67.0
    mst = L.node("mst", (4.4, park, apron), root)
    for x in (-5.55, 14.35):
        mst_levels = (apron + .47, 8, 16, 24, 32, 40, 48, apron + 55)
        tapered_frame(mst, brace, steel, (x, park), mst_levels,
                      [(1.6, 24.0)] * len(mst_levels), .34, cross=False)
        for dy in (-12, -9, 9, 12):
            L.plate(mst, deck, (x, park + dy, apron + .24), (1.75, 2.0, .39))
        for height in (12, 24, 36, 46):
            L.plate(mst, deck, (x, park, height), (1.74, 24, .19))
        rails(mst, steel, (x, park - 12, 46.1), (x, park + 12, 46.1), 5)
    for dy in (-12, 12):
        L.truss(mst, brace, (-5.55, park + dy, 47.9), (14.35, park + dy, 47.9),
                (0, 0, 5.7), 6, .29)
    L.plate(mst, deck, (4.4, park, 53.53), (20.9, 30.5, .14))
    articulation["mst"] = {"axis": [0, 0, 1], "service_m": 0, "parked_m": -park,
                           "default_m": -park, "service_offset_from_file_m": [0, 0, park],
                           "estimated_local_travel": True}
    L.export(ASSETS / "ground/jiuquan_dfh1.glb", asset="Jiuquan 5020 | Dong Fang Hong 1 (1970)",
             references=["https://www.cnsa.gov.cn/n6758824/n6759008/n6759011/c6794031/content.html",
                         "https://china.cnr.cn/gdgg/20240426/t20240426_526682621.shtml",
                         "https://jf2.hep.com.cn/9b6961eb3f604d7cb90352b8aac67b0a.pdf",
                         "user attachment 1, bottom-right archival panel"],
             reference_dimensions_m={"fixed_tower_height": 36, "design_account_fixed_tower_height": 35,
                                     "rocket_height": 29.46, "rocket_body_diameter": 2.25,
                                     "tower_width_base_estimate": 11.6, "tower_width_top_estimate": 6.9,
                                     "floodlight_height_estimate": 31.55,
                                     "service_platform_y_estimates": list(JIU_ARMS),
                                     "reported_mst_height_length_width": [55, 30.5, 21]},
             articulation=articulation, ground_y_m=ground, apron_y_m=apron,
             notes="GLB +Y up, fixed tower at +X, geographic azimuth unassigned. "
                   "Use the unscaled long_march_1 hangar GLB at attach_vehicle. Opposite arm leaves "
                   "at each level open together with the signed angles recorded above. The rail portal "
                   "is already parked; retract arms before liftoff.",
             estimates={"tower": "Photo-derived flare and bracing; rear details and lift cladding approximated.",
                        "platforms": "Six levels documented. Individual heights, split leaves, lowest tier, "
                                     "hinges and stops inferred from the silhouette and mesh fit.",
                        "site": "Mount, surface layout, flag count/locations and lamp geometry estimated.",
                        "mst": "Documented overall size; frame, track azimuth and local park position estimated. "
                               "The reported 400 m between stations is outside this model."})


def build_semnan():
    L.reset()
    root = L.node("semnan_safir")
    L.node("attach_vehicle", parent=root)
    pale = L.pbr("cream_gantry", "bcb38c", .34, .64)
    bracing = L.pbr("pale_galvanized_braces", "a49e82", .34, .66)
    yellow = L.pbr("warm_yellow_panels", "dfa82e", .18, .61)
    blue = L.pbr("blue_platforms", "315a73", .39, .58)
    steel = L.pbr("muted_gray_steel", "767b72", .45, .63)
    dark = L.pbr("dark_mechanism", "4d4940", .38, .69)
    ochre = L.pbr("earth_brown_carrier", "8e684b", .29, .68)
    pad_green = L.pbr("green_concrete", "54856f", 0, .90)
    band = L.pbr("off_white_border", "e2dfd0", 0, .81)
    edge = L.pbr("dust_covered_concrete_edge", "8c8070", 0, .95)
    ground, apron = -1.23, -1.04
    civil = L.node("circular_apron", parent=root)
    center = (0, -.7)
    L.lathe(civil, edge, [(27.6, ground), (27.7, ground + .10), (27.4, apron)],
            96, xy=center, smooth=False)
    L.lathe(civil, band, [(27.4, apron), (24.95, apron)], 96, xy=center, smooth=False)
    L.lathe(civil, pad_green, [(24.95, apron), (0, apron)], 96, xy=center, smooth=False)
    L.plate(civil, edge, (-31.2, -.7, ground + .045), (7.6, 6.4, .09))
    launch_mount(root, dark, steel, apron, .49, .90, 1.49)

    tower = L.node("tower", (2.58, 0, apron), root)
    levels = (apron + .12, 1.5, 4.3, 7.2, 10.0, 12.7, 15.45, 18.2, 20.8, 22.9, 23.55)
    tapered_frame(tower, pale, bracing, (2.58, 0), levels,
                  [(w, d) for w, d in ((2.88, 2.62), (2.82, 2.60), (2.67, 2.51),
                   (2.66, 2.5), (2.57, 2.42), (2.49, 2.35), (2.45, 2.32),
                   (2.41, 2.3), (2.36, 2.28), (2.24, 2.26), (2.24, 2.26))], .154)
    for x in (1.14, 4.02):
        for y in (-1.31, 1.31):
            L.plate(tower, edge, (x, y, apron + .06), (.48, .48, .12))
    ladder(tower, pale, 3.86, -.55, apron + .1, 23.5, .53, .36)
    for z in (3.5, 7.3, 11.2, 14.8, 18.4, 22.6):
        L.plate(tower, blue, (2.67, 0, z), (2.25, 2.10, .11))
        rails(tower, steel, (1.53, 1.05, z + .055), (3.80, 1.05, z + .055), 3, .64, .044)
    L.plate(tower, edge, (3.15, -.21, 23.64), (.56, .55, .5))
    L.tube(tower, pale, (3.15, -.21, 23.88), (3.15, -.21, 24.08), .036, 6)

    articulation = {}
    for i, height in enumerate(SEM_ARMS):
        for side in (-1, 1):
            name = f"service_arm_{i * 2 + (side > 0)}"
            box = (2.05, yellow) if i == 3 else None
            articulation[name] = arm_leaf(tower, name, (1.43, 1.14 * side, height), .82,
                                          2.23 if box else 1.49, -.38 if box else -.21,
                                          pale if box else blue, yellow if box else blue, box)

    masts = L.node("lightning_masts", parent=root)
    for x, y, height in ((-18.0, -6.0, 25), (20.0, 8.0, 24.5)):
        levels = [apron + i * height / 10 for i in range(11)]
        tapered_frame(masts, steel, bracing, (x, y), levels,
                      [(1.20 - .075 * i, 1.20 - .075 * i) for i in range(11)], .092)
        L.plate(masts, edge, (x, y, apron + .09), (1.6, 1.6, .18))
        L.plate(masts, steel, (x, y, apron + height * .62), (1.62, 1.46, .12))
        L.tube(masts, steel, (x, y, levels[-1]), (x, y, levels[-1] + .85), .049, 8)

    carrier = L.node("erector_carrier", parent=root)
    y_center = -5.55
    L.plate(carrier, ochre, (0, y_center, -.18), (2.25, 8.4, .46))
    L.plate(carrier, dark, (0, y_center, -.49), (1.38, 8.0, .22))
    for y in (-2.7, -4.05, -6.7, -8.02):
        for x in (-1.04, 1.04):
            L.tube(carrier, dark, (x - .22, y, -.66), (x + .22, y, -.66), .38, 12)
            hub = x + .24 * (1 if x > 0 else -1)
            L.tube(carrier, steel, (x, y, -.66), (hub, y, -.66), .16, 10)
    L.plate(carrier, ochre, (0, -9.32, .14), (1.94, 1.32, .62))
    for x in (-.77, .77):
        L.plate(carrier, ochre, (x, -1.77, .03), (.34, .65, .63))
    L.tube(carrier, steel, (-.98, -1.77, .24), (.98, -1.77, .24), .115, 12)
    # Define the beam in its upright coordinates, then save it lowered toward -Y.
    pivot = (0, -1.77, .24)
    back = L.node("strongback", pivot, root)
    for x in (-.46, .46):
        L.truss(back, ochre, (x, -1.98, .24), (x, -1.98, 12.40),
                (0, .46, 0), 12, .155)
    for z in (.67, 1.55, 3.2, 5.5, 7.7, 9.7, 12.36):
        L.beam(back, ochre, (-.46, -1.98, z), (.46, -1.98, z), .145)
        L.beam(back, dark, (-.46, -1.52, z), (.46, -1.52, z), .109)
    for z in (2.6, 7.8, 11.9):
        for x in (-.48, .48):
            L.beam(back, dark, (x, -1.53, z), (x, -1.01, z), .125)
    back.rotation_euler.x = pi / 2
    articulation["strongback"] = {"axis": [1, 0, 0], "upright_deg": 0, "lowered_deg": 90,
                                  "default_deg": 90, "upright_delta_from_file_deg": -90,
                                  "estimated_motion": True}
    L.export(ASSETS / "ground/semnan_safir.glb", asset="Semnan Safir pad | Omid (2009)",
             references=["https://www.youtube.com/watch?v=7URjNyRl9Bs",
                         "https://nextspaceflight.com/launches/details/1377/",
                         "https://b14643.eu/Spacerockets/Specials/Semnan_launch-site/index.htm",
                         "https://missilethreat.csis.org/missile/safir/",
                         "user attachment 1, top-right and middle portrait panels",
                         "user attachment 2, top-right 2019 aerial panel"],
             reference_dimensions_m={"rocket_glb_height": 22, "rocket_body_diameter": 1.25,
                                     "tower_height_estimate": 25.12, "platform_y_estimates": list(SEM_ARMS),
                                     "apron_outer_diameter_estimate": 55.4, "border_radial_width_estimate": 2.45,
                                     "lightning_mast_heights_estimate": [25.85, 25.35]},
             articulation=articulation, ground_y_m=ground, apron_y_m=apron,
             notes="GLB +Y up; tower at +X. Use the unscaled safir hangar GLB at attach_vehicle. "
                   "The mobile erector is shown lowered alongside the launcher. Retract the service "
                   "leaves before liftoff. The working gantry is fixed.",
             estimates={"tower": "Photo-derived visual reconstruction; hidden bracing, platform splits and swings estimated.",
                        "apron": "Photo-derived colour; 2019 aerial used for outline and relative layout. Diameter, "
                                 "border width, 2009 coverage and exact mast positions estimated. All pad insignia omitted.",
                        "erector": "Simplified exterior silhouette with estimated carrier, hinge, size and motion; "
                                   "no 2009 mechanical survey or verified geographic azimuth."})


def load(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.context.scene.objects) - before


def geometry(objects):
    points, faces = [], []
    for obj in sorted(objects, key=lambda item: item.name):
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            faces.extend(tuple(len(points) + i for i in tri.vertices) for tri in obj.data.loop_triangles)
            points.extend(obj.matrix_world @ vert.co for vert in obj.data.vertices)
    return points, faces


def section_radii(data, z):
    points, faces = data
    near, far = float("inf"), 0
    for face in faces:
        tri = [points[i] for i in face]
        hits = [a.lerp(b, (z - a.z) / (b.z - a.z))
                for a, b in zip(tri, tri[1:] + tri[:1]) if min(a.z, b.z) <= z < max(a.z, b.z)]
        if len(hits) == 2:
            a, b = hits
            dx, dy = b.x - a.x, b.y - a.y
            length_sq = dx * dx + dy * dy
            t = min(1, max(0, -(a.x * dx + a.y * dy) / length_sq)) if length_sq else 0
            near = min(near, hypot(a.x + t * dx, a.y + t * dy))
            far = max(far, hypot(a.x, a.y), hypot(b.x, b.y))
    return near, far


def tree(data, rise=0):
    points, faces = data
    return BVHTree.FromPolygons([v + Vector((0, 0, rise)) for v in points], faces, all_triangles=True)


def review(stem, launcher, arms, folder, views):
    L.reset()
    path = ASSETS / "ground" / (stem + ".glb")
    source = json.loads(path.with_suffix(".SOURCE.json").read_text(encoding="utf-8"))
    pad = load(path)
    vehicle = load(ASSETS / "launchers/hangar" / (launcher + ".glb"))
    assert bpy.data.objects["attach_vehicle"].matrix_world.translation.length < 1e-6
    pad_data = geometry(pad)
    ground = min(v.z for v in pad_data[0])
    assert abs(ground - source["ground_y_m"]) < 1e-5
    assert 5000 <= source["triangles"] <= 12000
    rocket = geometry(vehicle)
    rocket_bvh = tree(rocket)
    # The reserved radius is measured from the actual triangles cut by each plane.
    results = []
    for z in (-.021, .001, .3, 1.5, 3.55, *[h - .06 for h in arms]):
        _, rocket_radius = section_radii(rocket, z)
        pad_radius, _ = section_radii(pad_data, z)
        assert pad_radius > rocket_radius
        results.append((z, round(rocket_radius, 3), round(pad_radius, 3)))
    if tree(pad_data).overlap(rocket_bvh):
        intersections = [obj.name for obj in pad
                         if obj.type == "MESH" and tree(geometry([obj])).overlap(rocket_bvh)]
        raise AssertionError(f"{stem}: assembled vehicle overlap in {intersections}")
    movers = {}
    mst_park = None
    for name, rule in source["articulation"].items():
        obj = bpy.data.objects[name]
        movers[name] = (obj, rule, obj.rotation_euler.copy())
        if name == "mst":
            mst_park = obj.location.y
    for step in range(21):
        fraction = step / 20
        for name, (obj, rule, rest) in movers.items():
            if name == "mst":
                obj.location.y = mst_park * (1 - fraction)
            elif name == "strongback":
                obj.rotation_euler.x = rest.x + radians(rule["upright_delta_from_file_deg"] * fraction)
            else:
                obj.rotation_euler.z = rest.z + radians(rule["retracted_deg"] * fraction)
        bpy.context.view_layer.update()
        assert not tree(geometry(pad)).overlap(rocket_bvh), f"Moving pad / rocket overlap at {step}"
    # Check the parked portal and lowered erector with the arms swung clear.
    if "mst" in movers:
        obj, _, _ = movers["mst"]
        obj.location.y = mst_park
    if "strongback" in movers:
        obj, _, _ = movers["strongback"]
        obj.rotation_euler.x = pi / 2
    bpy.context.view_layer.update()
    clear = tree(geometry(pad))
    for rise in (.025, .10, .25, .5, 1, 2, 4, 8, 12, 18, 24, 30, 36, 50):
        assert not clear.overlap(tree(rocket, rise)), f"Launch corridor overlap at {rise} m"
    for obj, _, rest in movers.values():
        obj.rotation_euler = rest
    print(stem, "ground", round(ground, 3), "section (Y, rocket max r, pad min r)", results, flush=True)
    print(stem, "21 articulation samples and 14 rise samples clear", flush=True)
    out = folder / stem
    out.mkdir(parents=True, exist_ok=True)
    L.render4(out, views, pixels=620, samples=4)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--review", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.review is None:
        check_stop()
        build_jiuquan()
        check_stop()
        build_semnan()
        return
    check_stop()
    review("jiuquan_dfh1", "long_march_1", JIU_ARMS, args.review,
           {"front": ((2, 1, 17), (0, 85, 3), 50),
            "side": ((2, 2, 17), (75, 0, 4), 52),
            "top": ((0, -31, 0), (0, 0, 130), 112),
            "photo": ((2, 1, 17), (58, 85, 5), 50)})
    check_stop()
    review("semnan_safir", "safir", SEM_ARMS, args.review,
           {"front": ((1, 0, 11), (0, 70, 1), 34),
            "side": ((0, -4, 11), (70, 0, 2), 37),
            "top": ((-2, -.7, 0), (0, 0, 110), 64),
            "photo": ((-3, 0, 11), (-33, 74, 24), 35)})


if __name__ == "__main__":
    main()
