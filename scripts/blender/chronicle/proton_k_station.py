"""Build the Proton-K three-stage station launcher with Blender in background mode."""
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


STAGE2 = 20.2
STAGE3 = 34.2
SEAT = 40.7
TIP = 57.06
RADIUS = 2.05
STEPS = 72
TAU = math.tau
FOLDER = L.ASSETS / "library/early_missions"
REFERENCES = [
    "https://www.flickr.com/photos/nasacommons/19308918319/",
    "https://www.nasa.gov/international-space-station/zvezda-service-module/",
    "https://epizodsspace.airbase.ru/bibl/orbitalnaya-komp-mir/orbit-komp-mr-2001.pdf#page=64",
    "https://www.academia.edu/112563192/The_Proton_Launcher_History_and_Developments",
]


def xyz(radius, angle, z):
    return radius * math.cos(angle), radius * math.sin(angle), z


def skin(node, bands, steps=STEPS, xy=(0, 0), **arc):
    """Share the exact profile rings where the surface finish changes."""
    for material, profile in bands:
        L.lathe(node, material, profile, steps, xy=xy, **arc)


def bell(node, xy, lip, exit_radius, length):
    steps = 24 if exit_radius >= .4 else 12
    outer = [(exit_radius * r, lip + length * f) for r, f in
             ((1, 0), (.995, .045), (.88, .22), (.71, .46), (.55, .69),
              (.47, .83), (.46, 1))]
    inner = [(r - exit_radius * .045, z) for r, z in reversed(outer)]
    L.lathe(node, bell_metal, outer, steps, xy=xy)
    L.lathe(node, liner, [*inner, outer[0]], steps, xy=xy)
    L.cylinder(node, liner, inner[0][0], lip + length - .012, lip + length, steps, xy=xy)
    for r, z in (outer[1], outer[3], outer[5]):
        L.lathe(node, alloy, [(r, z - .023), (r + .025, z), (r, z + .024)], steps, xy=xy)


def lattice(node, low, high):
    for j in range(24):
        angle = TAU * j / 24
        next_angle = angle + TAU / 24
        middle = (angle + next_angle) / 2
        L.beam(node, gray, xyz(1.99, angle, low), xyz(1.99, middle, high), .083)
        L.beam(node, gray, xyz(1.99, middle, high), xyz(1.99, next_angle, low), .083)


def access_panel(node, theta, z, width, height, radius=RADIUS):
    # A shallow curved cover over the skin, with visible edges and flush screws.
    span = width / (2 * radius)
    angles = [theta + span * (i / 4 - 1) for i in range(9)]
    v = [xyz(r, a, zz) for r in (radius - .006, radius + .025)
         for zz in (z - height / 2, z + height / 2) for a in angles]
    faces = []
    for i in range(8):
        faces.extend(((18+i, 19+i, 28+i, 27+i),
                      (i, i+1, 19+i, 18+i), (9+i, 27+i, 28+i, 10+i)))
    faces.extend(((0, 18, 27, 9), (8, 17, 35, 26)))
    L.mesh(node, cover, v, faces, smooth=True)
    for angle in (angles[1], angles[-2]):
        for dz in (-.32 * height, .32 * height):
            L.tube(node, alloy, xyz(radius + .022, angle, z + dz),
                   xyz(radius + .035, angle, z + dz), .018, 8)


def first_stage(root):
    stage = L.node("stage1", parent=root)
    # Legacy empty reference point at the core base. The core has no nozzle.
    L.node("engine_s0_0", parent=stage)
    skin(stage, [
        (gray, [(1.76, 0), (1.88, .17), (1.97, 1.24)]),
        (white, [(1.97, 1.24), (RADIUS, 2.05), (RADIUS, 17.95),
                 (2.025, 18.55), (2.025, 19.30)]),
        (gray, [(2.025, 19.30), (RADIUS, 19.46)]),
        (gray, [(RADIUS, 20.03), (RADIUS, STAGE2)]),
    ])
    L.cylinder(stage, alloy, 1.76, .04, .18, STEPS)
    L.lathe(stage, liner, [(1.81, 19.41), (1.82, 20.08)], STEPS)
    lattice(stage, 19.44, 20.04)
    base_radius = 2.825
    for j in range(6):
        angle = math.radians(45 + 60 * j)
        # Keep the original baked attachment points and their hierarchy.
        xy = xyz(base_radius, angle, 0)[:2]
        pod = L.node(f"booster_{j}", (*xy, 0), stage.parent)
        L.node(f"attach_booster_{j}", (*xy, 13.9875), pod)
        engine = L.node(f"engine_booster_{j}", (*xy, -.14), pod)
        skin(pod, [
            (gray, [(.71, .50), (.83, .62), (.85, .91), (.85, 2.12)]),
            (white, [(.85, 2.12), (.85, 15.95), (.843, 16.3)]),
            (white, [(.843, 16.3), (.775, 16.62), (.66, 17.08),
                     (.48, 17.63), (.27, 18.18), (.09, 18.57), (0, 18.64)]),
        ], steps=48, xy=xy)
        L.lathe(pod, liner, [(.71, .50), (.55, .50), (.55, .69)], 48, xy=xy)
        for z in (2.12, 13.92, 16.22):
            L.lathe(pod, cover, [(.841, z - .035), (.856, z), (.845, z + .035)],
                    48, xy=xy)
        for z in (2.48, 14.1):
            L.beam(pod, gray, xyz(1.92, angle, z + .18), xyz(2.44, angle, z), .24, .23)
        for sign in (-1, 1):
            entry = (xy[0] + .66 * math.cos(angle + sign * .88),
                     xy[1] + .66 * math.sin(angle + sign * .88))
            L.tube(pod, alloy, (*entry, .74), (*entry, 1.71), .044, 12)
        bell(engine, xy, -.14, .58, 1.17)


def upper_stages(root):
    second = L.node("stage2", (0, 0, STAGE2), root)
    skin(second, [
        (gray, [(2.05, STAGE2), (2.05, 20.68)]),
        (white, [(2.05, 20.68), (2.05, 32.78), (2.04, 33.05)]),
        (gray, [(2.04, 33.05), (2.05, 33.29), (2.05, 33.61)]),
        (gray, [(2.05, 34.08), (2.05, STAGE3)]),
    ])
    L.lathe(second, liner, [(1.78, 33.06), (1.78, 34.19)], STEPS)
    lattice(second, 33.57, 34.10)
    L.cylinder(second, alloy, 1.82, 20.90, 21.04, STEPS)
    for j in range(4):
        angle = TAU * j / 4
        xy = xyz(1.0045, angle, 0)[:2]
        old_angle = TAU * j / 3 if j < 3 else angle
        marker = L.node(f"engine_s1_{j}", xyz(1.0045, old_angle, 19.65), second)
        bell(marker, xy, 19.65, .48, 1.47)
    for j in range(6):
        angle = TAU * j / 6
        L.beam(second, cover, xyz(2.04, angle, 33.07), xyz(2.04, angle, 34.07), .12, .17)
    for i in (2, 5, 8):
        access_panel(second, TAU * i / 12, 21.5, .47, .72)
        access_panel(second, TAU * i / 12, 32.52, .64, .36)
    angle = math.radians(34)
    L.beam(second, cover, xyz(2.045, angle, 21.9), xyz(2.045, angle, 33.1), .14, .20)

    third = L.node("stage3", (0, 0, STAGE3), root)
    skin(third, [
        (gray, [(RADIUS, STAGE3), (RADIUS, 34.69)]),
        (white, [(RADIUS, 34.69), (RADIUS, 39.77), (2.03, 40.24)]),
        (gray, [(2.03, 40.24), (RADIUS, 40.43), (RADIUS, SEAT)]),
    ])
    L.cylinder(third, alloy, 1.95, 40.56, 40.65, STEPS)
    L.lathe(third, gray, [(1.96, 40.62), (1.96, 40.68), (RADIUS, 40.68)], STEPS)
    for j in range(4):
        access_panel(third, TAU * (j + .25) / 4, 35.35, .56, .61)
    engine = L.node("engine_s2_0", (0, 0, 33.65), third)
    bell(engine, (0, 0), 33.65, .75, 1.47)
    vernier = L.node("vernier_s2", (0, 0, 34.23), third)
    for j in range(4):
        xy = xyz(1.24, TAU * (j + .5) / 4, 0)[:2]
        bell(vernier, xy, 34.23, .19, .80)


def fairings(root):
    profile = [(RADIUS, SEAT), (2.18, 41.12), (2.31, 41.76),
               (2.31, 43.02), (2.31, 51.18), (2.31, 51.42),
               (2.31, 53.70), (2.25, 54.03), (1.95, 54.55), (1.55, 55.02),
               (1.12, 55.56), (.66, 56.23), (.30, 56.74), (.13, 56.94), (0, TIP)]
    inner = [(r - .062, z) for r, z in profile[:-2]] + [(.07, 56.81), (0, TIP - .17)]
    motion = {}
    for label, sign in (("L", 1), ("R", -1)):
        name = f"fairing_{label}"
        node = L.node(name, (sign * RADIUS, 0, SEAT), root)
        seam = .0006
        start = -math.pi / 2 if sign == 1 else math.pi / 2
        arc = dict(start=start + seam, sweep=math.pi - 2 * seam)
        skin(node, [(gray, profile[:2]), (white, profile[1:5]),
                    (cover, profile[4:6]), (white, profile[5:])], steps=48, **arc)
        L.lathe(node, liner, list(reversed(inner)), 48, **arc)
        L.lathe(node, gray, [inner[0], profile[0]], 48, **arc)
        # Close the shell thickness at the split, leaving a fine seam between halves.
        for end in (0, 1):
            angle = arc["start"] + end * arc["sweep"]
            outer_points = [xyz(r, angle, z) for r, z in profile]
            inner_points = [xyz(r, angle, z) for r, z in inner]
            verts = outer_points + inner_points
            count = len(profile)
            faces = [(i, i+1, i+1+count, i+count) for i in range(count-1)]
            L.mesh(node, gray, verts, faces if end == 0 else [f[::-1] for f in faces])
        access_panel(node, 0 if sign == 1 else math.pi, 44.0, .56, .76, 2.31)
        motion[name] = {
            "axis": [0, 0, sign], "closed_deg": 0, "release_deg": math.degrees(1.25),
            "outward_direction": [sign, 0, 0],
            "pivot_gltf_m": [sign * RADIUS, SEAT, 0],
            "app_pivot_gltf_m": [sign * 2.335, SEAT, 0],
        }
    return motion


L.reset()
white = L.pbr("white_paint", "e4e4dd", .12, .4)
gray = L.pbr("gray_band", "838688", .18, .46)
cover = L.pbr("panel", "c3c6c6", .28, .42)
alloy = L.pbr("alloy", "8b9197", .68, .37)
bell_metal = L.pbr("nozzle", "706e6a", .70, .4)
liner = L.pbr("liner", "383a3d", .38, .63)

root = L.node("Proton_K")
first_stage(root)
upper_stages(root)
articulation = fairings(root)
L.node("payload", (0, 0, SEAT + .21), root)

path = FOLDER / "proton_k_station.glb"
L.export(
    path, asset="Proton-K (8K82K), three-stage station launcher", references=REFERENCES,
    reference_dimensions_m={
        "overall_length": 57.2, "core_diameter": 4.1, "fairing_diameter_estimated": 4.62,
        "stage2_joint": STAGE2, "stage3_joint": STAGE3, "fairing_seat": SEAT,
        "nozzle_exit": -.14, "nose_tip": TIP, "fairing_inner_barrel_radius": 2.248,
        "fairing_inner_nose_tip": TIP - .17, "payload_mount": SEAT + .21,
    },
    articulation=articulation,
    notes=[
        "Common station configuration for Salyut, Mir and ISS Zarya/Zvezda. The white and gray finish uses Zvezda as the visual baseline, with markings omitted. Zarya flew with a dark fairing.",
        "The six booster_* nodes are integral first-stage tanks and engines. Separate them with stage1. engine_s0_0 is a legacy empty at the first-stage datum and has no nozzle. Stage 2 preserves the three legacy marker locations; nozzle mesh centers form a four-engine cluster and are the references for rendering plumes.",
        "The payload node is a mount for an external mission asset. Both fairing halves start on the third-stage seat, in the closed pose. Stage separations are axial. The application can derive each fairing's outward direction from its signed X pivot.",
        "Estimated: variant-specific fairing contours and apportionment of the overall 57.2 m length, gray paint boundaries and unseen sides, panel and conduit locations, interstage bracing patterns, nozzle profiles, and fairing inner skin. The fairing diameter is a shared visual envelope adjusted for the baked station modules. Station module meshes and lettering are omitted.",
    ],
)
