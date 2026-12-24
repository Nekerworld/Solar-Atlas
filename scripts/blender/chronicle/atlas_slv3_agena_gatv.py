"""Build the Gemini VIII TLV 5302 / GATV 5003 launch stack.

Run in background Blender. Pass -- --review <temp-dir> to check and render
the exported GLB instead of rebuilding it.
"""
from math import cos, pi, radians, sin, tan, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


LIBRARY = L.ASSETS / "library"
ATLAS = LIBRARY / "early_missions/atlas_agena_d.glb"
TARGET = LIBRARY / "audit_fixes/gemini_8_gatv.glb"
OUTPUT = ATLAS.with_name("atlas_slv3_agena_gatv.glb")

INCH = .0254
ATLAS_TOP = 20.7
TOP = 1244.2 * INCH
SHROUD_LENGTH = 117 * INCH
SHROUD_BASE = TOP - SHROUD_LENGTH
SHROUD_RADIUS = 32.5 * INCH
TARGET_ORIGIN = SHROUD_BASE - 2.60
ADAPTER_BASE = 20.084
TARGET_SEAT = 24.16
ADAPTER_RADIUS = .823
SEAM = .0004
THICKNESS = .012
SHROUDS = {"fairing_L": 1, "fairing_R": -1}

MISSION_REPORT = "https://tothemoon.im-ldi.com/download_document?file_name=gemini_8_mission_report.pdf&project=GEMINI"
REFERENCES = [
    MISSION_REPORT + "#page=42",
    MISSION_REPORT,
    "https://tothemoon.im-ldi.com/download_document?file_name=gemini_6A_mission_report.pdf&project=GEMINI#page=25",
    "https://tothemoon.im-ldi.com/download_document?file_name=gemini_6A_mission_report.pdf&project=GEMINI#page=27",
    "https://tothemoon.im-ldi.com/download_document?file_name=gemini_6A_mission_report.pdf&project=GEMINI#page=56",
    "https://commons.wikimedia.org/wiki/File:Gemini_8_Atlas-Agena_launch.jpg",
    "https://www.nasa.gov/image-article/march-16-1966-geminis-first-docking-of-two-spacecraft-earth-orbit/",
]


def import_glb(path):
    bpy.ops.import_scene.gltf(filepath=str(path))


def remove_children(obj, keep=()):
    for child in list(obj.children):
        if child.name in keep:
            continue
        remove_children(child)
        bpy.data.objects.remove(child, do_unlink=True)


def shroud_profile():
    cylinder = 23.5 * INCH
    sphere = 6 * INCH
    slope = tan(radians(15))
    blend_height = 2.15
    blend_radius = SHROUD_RADIUS - (blend_height - cylinder) * slope
    cap_angle = radians(28)
    cap_height = SHROUD_LENGTH - sphere + sphere * sin(cap_angle)
    cap_radius = sphere * cos(cap_angle)
    length = cap_height - blend_height
    profile = [
        (SHROUD_RADIUS, 0),
        (SHROUD_RADIUS, cylinder - .028),
        (SHROUD_RADIUS - .004, cylinder + .022),
        (blend_radius, blend_height),
    ]
    for i in range(1, 9):
        t = i / 8
        radius = ((2*t**3 - 3*t**2 + 1) * blend_radius
                  + (-2*t**3 + 3*t**2) * cap_radius
                  - (t**3 - 2*t**2 + t) * slope * length
                  - (t**3 - t**2) * tan(cap_angle) * length)
        profile.append((radius, blend_height + length * t))
    profile.extend(
        (sphere * cos(radians(a)), SHROUD_LENGTH - sphere + sphere * sin(radians(a)))
        for a in (40, 55, 70, 82)
    )
    return [*profile, (0, SHROUD_LENGTH)]


def shell(node, material, side):
    outer = shroud_profile()
    inner = [
        (max(0, r - THICKNESS), z - THICKNESS * z / SHROUD_LENGTH)
        for r, z in outer
    ]
    profile = outer + inner[::-1]
    steps = 48
    vertices, faces, rings = [], [], []
    for r, z in profile:
        count = steps + 1 if r else 1
        rings.append([len(vertices) + i for i in range(count)] if r else [len(vertices)] * (steps + 1))
        for i in range(count):
            a = -side * pi / 2 + pi * i / steps
            vertices.append((side * SEAM + r * cos(a), r * sin(a), SHROUD_BASE + z))
    for a, b in zip(rings, rings[1:] + rings[:1]):
        for i in range(steps):
            face = tuple(dict.fromkeys((a[i], a[i + 1], b[i + 1], b[i])))
            if len(face) >= 3:
                faces.append(face)
    for i in range(len(outer) - 1):
        a, b = rings[i], rings[i + 1]
        c, d = rings[-i - 2], rings[-i - 1]
        faces.extend(((a[0], b[0], c[0], d[0]), (d[-1], c[-1], b[-1], a[-1])))
    L.mesh(node, material, vertices, faces, smooth=True)


def sector(node, material, bottom, top, start, sweep, r_bottom, r_top=None, steps=8, xy=(0, 0)):
    L.lathe(node, material, [(r_bottom, bottom), (r_bottom if r_top is None else r_top, top)],
            start=start, sweep=sweep, steps=steps, xy=xy)


def radial_cover(node, material, angle, stations):
    normal = Vector((cos(angle), sin(angle), 0))
    tangent = Vector((-sin(angle), cos(angle), 0))
    points = []
    for height, radius, half_width, depth in stations:
        for tangential, radial in (
            (1, 0), (.72, .83), (0, 1), (-.72, .83), (-1, 0), (0, -.06),
        ):
            points.append(Vector((0, 0, height)) + normal * (radius + radial * depth)
                          + tangent * (tangential * half_width))
    faces = [tuple(range(6))]
    for level in range(len(stations) - 1):
        start = level * 6
        for k in range(6):
            a, b = start + k, start + (k + 1) % 6
            faces.append((b, a, a + 6, b + 6))
    faces.append(tuple(reversed(range(len(points) - 6, len(points)))))
    L.mesh(node, material, points, faces)


def atlas_finish(stage, enamel, check):
    fittings = L.node("atlas_fittings", parent=stage)
    for angle in (-2.63, .51):
        radial_cover(fittings, enamel, angle, [
            (3.55, 1.523, .049, .008), (3.78, 1.523, .062, .082),
            (17.77, 1.523, .062, .082), (20.04, .772, .052, .066),
            (20.11, .752, .040, .012),
        ])
        radial_cover(fittings, enamel, angle, [
            (.45, 1.463, .16, .055), (.9, 1.523, .25, .24),
            (2.42, 1.521, .26, .25), (3.13, 1.523, .18, .13), (3.77, 1.523, .062, .037),
        ])
    checker = L.node("atlas_tracking_marks", parent=stage)
    for row in range(7):
        z0 = 17.60 + row * .308
        z1 = z0 + .291
        a = -pi / 2 + (-.31 if row % 2 else 0)
        # Match the ring slope of the unmodified Atlas shoulder.
        def radius(z):
            return 1.5255 - max(0, z - 17.8015) * (.765 / 2.2781) + .002
        if z0 < 17.8015 < z1:
            L.lathe(checker, check, [(radius(z), z) for z in (z0, 17.8015, z1)],
                    start=a, sweep=.31, steps=12)
        else:
            sector(checker, check, z0, z1, a, .31, radius(z0), radius(z1), steps=12)
    identity = bpy.data.objects["Launcher identity"]
    for vertex in identity.data.vertices:
        vertex.co.z += 4.25
        vertex.co.y -= .002
    identity.data.update()


def ascent_finish(stage, root, metal, enamel, black):
    node = L.node("gatv_ascent_finish", (0, 0, TARGET_SEAT), root)
    node.parent = stage
    node.location.z -= stage.location.z
    # A shallow corrugated surface ends at a smooth forward equipment section.
    steps = 192
    levels = [
        (TARGET_SEAT, .819, 0), (TARGET_SEAT + .07, .770, .005),
        (26.76, .768, .010), (27.05, .768, .006), (27.34, .767, .002),
        (28.00, .767, 0), (28.18, .767, 0), (28.49, .764, 0),
        (SHROUD_BASE, .734, 0),
    ]
    points = []
    for height, radius, rib in levels:
        for i in range(steps):
            a = i * tau / steps
            r = radius + rib * (1 if i % 6 in (1, 2) else 0)
            points.append((r*cos(a), r*sin(a), height))
    faces = {material: [] for material in (metal, enamel, black)}
    for row in range(len(levels) - 1):
        for i in range(steps):
            j = (i + 1) % steps
            a = i * tau / steps
            material = metal
            if row in (1, 2, 3) and 4.15 <= a <= 4.45:
                material = black
            if row in (4, 5) and 3.65 <= a <= 5.03:
                material = enamel
            if row in (3, 4) and 5.1 <= a <= 5.65:
                material = black
            faces[material].append((row*steps+i, row*steps+j, (row+1)*steps+j, (row+1)*steps+i))
    for material, indices in faces.items():
        L.mesh(node, material, points, indices, smooth=True)
    radial_cover(node, enamel, -1.57, [
        (26.98, .765, .07, .01), (27.21, .766, .12, .106), (27.54, .766, .07, .009),
    ])
    radial_cover(node, enamel, -2.41, [
        (27.04, .765, .057, .007), (27.22, .766, .088, .074), (27.52, .766, .05, .008),
    ])


def build():
    L.reset()
    import_glb(ATLAS)
    root = bpy.data.objects["Atlas_Agena_D"]
    stage1, stage2 = (bpy.data.objects[name] for name in ("stage1", "stage2"))
    remove_children(stage2, keep=("engine_s1_0",))
    remove_children(bpy.data.objects["engine_s1_0"])
    for name in SHROUDS:
        old_shell = bpy.data.objects[name]
        remove_children(old_shell)
        bpy.data.objects.remove(old_shell, do_unlink=True)

    alloy = L.pbr("joint_alloy", "b7bcc0", .68, .37)
    ring = L.pbr("joint_metal", "737b80", .62, .4)
    shroud = L.pbr("shroud_enamel", "e6e3d9", .09, .44)
    black = L.pbr("black_tracking_paint", "24272a", .08, .49)
    enamel = L.pbr("equipment_enamel", "ebe7d8", .12, .38)
    check = L.pbr("satin_tracking_panel", "c3c7c6", .58, .5)
    tank_metal = L.pbr("agena_ascent_metal", "bec0bf", .73, .32)
    red = L.pbr("red_shroud_mark", "a43727", .05, .44)
    atlas_finish(stage1, enamel, check)

    adapter = L.node("tlv_adapter", (0, 0, ATLAS_TOP), stage1)
    # The hollow TLV sleeve stays on the Atlas as the GATV slides out.
    L.lathe(adapter, black, [
        (.759, ADAPTER_BASE), (.818, ADAPTER_BASE + .055),
        (.818, 23.19), (ADAPTER_RADIUS, 23.24), (ADAPTER_RADIUS, TARGET_SEAT),
        (.810, TARGET_SEAT), (.810, ADAPTER_BASE + .14), (.759, ADAPTER_BASE + .02),
        (.759, ADAPTER_BASE),
    ], steps=96)
    checker_count = 16
    for row in range(2):
        start_z = 22.95 + .255 * row
        for i in range(row, checker_count, 2):
            a = (i - .5) * tau / checker_count
            if row:
                L.lathe(adapter, enamel, [(.819, start_z), (.824, 23.24), (.824, start_z + .255)],
                        start=a, sweep=tau / checker_count, steps=6)
            else:
                sector(adapter, enamel, start_z, start_z + .255, a, tau / checker_count, .819, steps=6)
    for angle in (-2.52, .62):
        radial_cover(adapter, black, angle, [
            (20.76, .817, .057, .009), (21.12, .817, .108, .146),
            (21.89, .817, .106, .135), (22.20, .817, .057, .009),
        ])

    import_glb(TARGET)
    target = bpy.data.objects["gemini_8_gatv"]
    target.name = "gatv"
    target.parent = stage2
    target.location.z = TARGET_ORIGIN - stage2.location.z
    antennas = sorted(
        (child for child in target.children if child.name.startswith("Target acquisition antenna")),
        key=lambda obj: obj.name,
    )
    for i, antenna in enumerate(antennas):
        side = (-1, 1)[i]
        # Represent them tucked along the nose during ascent. Orbit geometry
        # is supplied by the existing GATV asset after the swap.
        antenna.name = f"antenna_stowed_{i}"
        antenna.location = (side * .67, 0, 3.282)
        antenna.rotation_mode = "QUATERNION"
        antenna.rotation_quaternion = Vector((-side * .15, 0, .989)).to_track_quat('Z', 'Y')

    tags = {
        "Agena aft skirt longitudinal panel": "aft_panel",
        "Agena D equipment and propellant bay": "propellant_body",
        "Bell and engine skirt": "agena_nozzle",
        "Rendezvous light and bracket": "rendezvous_light",
        "Target docking adapter": "docking_adapter",
    }
    for child in sorted(target.children, key=lambda obj: obj.name):
        stem, _, index = child.name.partition(".")
        if stem in tags:
            child.name = f"{tags[stem]}_{int(index)}" if index else tags[stem]
    ascent_finish(stage2, root, tank_metal, enamel, black)
    bpy.context.view_layer.update()
    exhaust = L.node("attach_gatv_engine", (0, 0, TARGET_ORIGIN - 3.95), target)
    exhaust.location.z = -3.95
    seat = L.node("shroud_seat", (0, 0, SHROUD_BASE), root)
    seat.parent = stage2
    seat.location.z -= stage2.location.z
    L.lathe(seat, alloy, [
        (.718, SHROUD_BASE - .153), (.821, SHROUD_BASE - .026),
        (SHROUD_RADIUS, SHROUD_BASE), (.749, SHROUD_BASE),
        (.722, SHROUD_BASE - .026),
    ], steps=96)
    for name, side in SHROUDS.items():
        fairing = L.node(name, (0, 0, SHROUD_BASE), root)
        shell(fairing, shroud, side)
        xy = (side * SEAM, 0)
        start = -side * pi / 2
        for height, width, material in ((.041, .024, alloy), (.533, .012, ring)):
            sector(fairing, material, SHROUD_BASE + height, SHROUD_BASE + height + width,
                   start, pi, SHROUD_RADIUS + .001, steps=48, xy=xy)
        for a in (-pi/2 + side*.38, pi/2 - side*.38):
            sector(fairing, red, SHROUD_BASE + .288, SHROUD_BASE + .355,
                   a - .096, .192, SHROUD_RADIUS + .0015, steps=6, xy=xy)

    motion = {
        "stage1": dict(action="separate", axis=[0, -1, 0], event_s=308.30),
        **{name: dict(action="separate", axis=[side, 0, 0], example_travel_m=2,
                     event_s=386.71, initially_visible=True)
           for name, side in SHROUDS.items()},
    }
    L.export(
        OUTPUT, asset="Atlas SLV-3 / Gemini VIII Agena target vehicle",
        references=REFERENCES,
        reference_dimensions_m=dict(
            overall_height=TOP, atlas_tank_diameter=3.05, atlas_mesh_top=ATLAS_TOP,
            gatv_length=7.8, gatv_body_diameter=1.52, docking_adapter_diameter=1.4,
            docking_adapter_length=1.24, gatv_mount_y=TARGET_SEAT,
            tlv_adapter_base_y=ADAPTER_BASE, tlv_adapter_outer_diameter=2 * ADAPTER_RADIUS,
            shroud_base_y=SHROUD_BASE, shroud_length=SHROUD_LENGTH,
            shroud_diameter=2 * SHROUD_RADIUS,
        ),
        articulation=motion,
        notes=[
            "Gemini VIII launch photographs (including the reviewer's crops) govern the black "
            "TLV sleeve, double checker row, GATV ascent finish and shroud hardware markings. "
            "The launch finish is attached to stage2 beside the gatv orbit anchor.",
            "The black hollow TLV adapter remains with stage1 at separation. See Gemini VI-A "
            "report sections 3.4.1.1.6–7 and 3.5.1.3, and Gemini VIII report section 3.5.",
            "The orbital GATV asset is used for the orbit swap at unit scale. The launch shell "
            "and material assignments are inferred from the visible surfaces in the photos.",
            "Checker count/azimuth, back-side paint layout, exact fitting shapes, Atlas nacelle "
            "and wiring cover dimensions, red mark text and stowed antenna layout are estimates "
            "or simplified. Gemini XI photos are secondary evidence for Atlas fittings.",
        ],
        integration=dict(
            orbit_asset="library/audit_fixes/gemini_8_gatv.glb", orbit_anchor="gatv",
            orbit_anchor_y=TARGET_ORIGIN, upper_stage_exhaust="attach_gatv_engine",
            launch_finish_node="gatv_ascent_finish",
            fairings_follow_stage2_after_separation=True,
            orbit_swap_hide=["stage2", "fairing_L", "fairing_R"],
            main_engine_cutoff_s=560.40,
            liftoff_date="1966-03-16",
        ),
    )
    previous = L.nodes(ATLAS)
    next_nodes = L.nodes(OUTPUT)
    for name in SHROUDS:
        assert next_nodes[name]["parent"] == previous[name]["parent"]
        assert abs(next_nodes[name]["origin"][1] - SHROUD_BASE) < 1e-5
        del previous[name]
    L.compare(previous, OUTPUT)


def vertices(obj):
    return [obj.matrix_world @ vert.co for vert in obj.data.vertices]


def mesh_tree(objects):
    points, faces = [], []
    for obj in objects:
        faces.extend([len(points) + i for i in p.vertices] for p in obj.data.polygons)
        points.extend(vertices(obj))
    return BVHTree.FromPolygons(points, faces)


def check_shape(obj, original, offset):
    tree = KDTree(len(original))
    for i, point in enumerate(original):
        tree.insert(point + offset, i)
    tree.balance()
    return max(tree.find(point)[2] for point in vertices(obj))


def review(folder):
    L.reset()
    import_glb(ATLAS)
    atlas_geometry = {obj.name: vertices(obj) for obj in bpy.data.objects["stage1"].children_recursive
                      if obj.type == "MESH" and obj.name != "Launcher identity"}
    import_glb(TARGET)
    pairs = {
        "Agena D equipment and propellant bay": "propellant_body",
        "Bell and engine skirt": "agena_nozzle",
        "Target docking adapter": "docking_adapter",
    }
    gatv_geometry = {name: vertices(bpy.data.objects[old]) for old, name in pairs.items()}

    L.reset()
    import_glb(OUTPUT)
    objects = bpy.data.objects
    atlas_error = max(check_shape(objects[name], points, Vector())
                      for name, points in atlas_geometry.items())
    gatv_error = max(check_shape(objects[name], points, Vector((0, 0, TARGET_ORIGIN)))
                     for name, points in gatv_geometry.items())
    assert max(atlas_error, gatv_error) < 1e-4
    points = [p for obj in objects if obj.type == "MESH" for p in vertices(obj)]
    assert abs(min(p.z for p in points)) < 1e-5
    assert abs(max(p.z for p in points) - TOP) < 1e-5
    dock = vertices(objects["docking_adapter"])
    bell = vertices(objects["agena_nozzle"])
    assert abs(max(p.z for p in dock) - min(p.z for p in bell) - 7.8) < 1e-4

    fixed = mesh_tree([obj for obj in objects["gatv"].children_recursive if obj.type == "MESH"])
    for name, side in SHROUDS.items():
        fairing = objects[name]
        meshes = [obj for obj in fairing.children_recursive if obj.type == "MESH"]
        for travel in (0, .001, .01, .05, .1, .2, .4, .8, 1, 1.5, 2):
            fairing.location.x = side * travel
            bpy.context.view_layer.update()
            assert not fixed.overlap(mesh_tree(meshes)), (name, travel, "intersects GATV")
        fairing.location.x = 0
    lower = mesh_tree([obj for obj in objects["stage1"].children_recursive if obj.type == "MESH"])
    upper = [obj for obj in objects["stage2"].children_recursive if obj.type == "MESH"]
    stage2 = objects["stage2"]
    for travel in (.002, .02, .1, .3, .6, 1, 2):
        stage2.location.z = ATLAS_TOP + travel
        bpy.context.view_layer.update()
        assert not lower.overlap(mesh_tree(upper)), (travel, "stages intersect after separation")
    stage2.location.z = ATLAS_TOP
    bpy.context.view_layer.update()
    print(f"A6 geometry: Atlas {atlas_error:.6f} m, GATV {gatv_error:.6f} m max deviations")
    folder.mkdir(exist_ok=True, parents=True)
    center = (0, 0, TOP / 2)
    shoulder = (0, 0, 23.9)
    nose = (0, 0, SHROUD_BASE + 1.05)
    # A broad fill gives bare-metal surfaces a readable highlight in the inspection views.
    bpy.ops.object.light_add(type='AREA', location=(5, -8, 18))
    fill = bpy.context.object
    fill.rotation_euler = (Vector(center) - fill.location).to_track_quat('-Z', 'Y').to_euler()
    fill.data.shape = 'RECTANGLE'
    fill.data.size, fill.data.size_y, fill.data.energy = 5, 24, 3300
    L.render4(folder, views={
        "front": (center, (0, -45, 0), 33),
        "side": (center, (45, 0, 0), 33),
        "top": ((0, 0, TOP), (0, 0, 44), 4),
        "oblique": (center, (20, -42, 10), 33),
        "upper": (shoulder, (2, -12, 1), 15.9),
        "shroud": (nose, (5, -8, 2), 4.1),
    }, pixels=540)
    for name, side in SHROUDS.items():
        objects[name].location.x = 1.35 * side
    L.render4(folder, views={"jettison": (nose, (4, -8, 2), 5.4)}, pixels=540)
    stage2.location.z += 2.9
    bpy.context.view_layer.update()
    L.render4(folder, views={
        "engine": ((0, 0, TARGET_SEAT + .4), (3, -7, -2.3), 4.3),
    }, pixels=540)


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if args:
    assert args[0] == "--review" and len(args) == 2
    review(Path(args[1]))
else:
    build()
