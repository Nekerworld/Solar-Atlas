"""Build the Pioneer 10 Atlas-Centaur exterior with Blender in background mode."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUTPUT = L.ASSETS / "library/early_missions/atlas_centaur.glb"
JOINT = 23.85
SEAT = 31.72
TIP = 40.16
PAYLOAD = 33.73
RADIUS = 1.524
STEPS = 96
PHOTO = "https://commons.wikimedia.org/wiki/File:Atlas_Centaur_27_with_Pioneer_10_on_launch_pad.jpg"


def xyz(r, a, z):
    return (r * cos(a), r * sin(a), z)


def skin(node, bands, steps=STEPS, **kwargs):
    for material, profile in bands:
        L.lathe(node, material, profile, steps, **kwargs)


def split_shell(root, profile, inner, bands, liner, edge, decorate=None):
    """Bake two hollow shells with their pivots on the base edges."""
    radius, height = profile[0]
    motion = {}
    for label, sign in (("L", 1), ("R", -1)):
        name = f"fairing_{label}"
        node = L.node(name, (sign * radius, 0, height), root)
        gap = .0006
        start = -pi / 2 if sign == 1 else pi / 2
        arc = dict(start=start + gap, sweep=pi - 2 * gap)
        skin(node, [(material, profile[a:b]) for material, a, b in bands], 72, **arc)
        L.lathe(node, liner, inner[::-1], 72, **arc)
        L.lathe(node, edge, [inner[0], profile[0]], 72, **arc)
        for end in (0, 1):
            angle = arc["start"] + end * arc["sweep"]
            vertices = [xyz(r, angle, z) for r, z in profile + inner]
            n = len(profile)
            faces = [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)]
            L.mesh(node, edge, vertices, faces if end == 0 else [f[::-1] for f in faces])
        if decorate:
            decorate(node, sign)
        motion[name] = {
            "axis": [0, 0, -sign], "closed_deg": 0, "release_deg": 71.62,
            "outward_direction": [sign, 0, 0],
            "pivot_gltf_m": [sign * radius, height, 0],
        }
    return motion


def bell(node, xy, lip, r, length, metal, liner, hoop):
    contour = [(r, lip), (.98*r, lip+.09*length), (.83*r, lip+.29*length),
               (.59*r, lip+.57*length), (.43*r, lip+.82*length), (.44*r, lip+length)]
    inside = [(a - .038*r, z) for a, z in contour]
    skin(node, [(metal, contour), (liner, inside[::-1]),
                (hoop, [inside[0], contour[0]])], 36, xy=xy)
    L.cylinder(node, liner, .41*r, lip+length-.018, lip+length, 36, xy)
    for f, rf in ((.095, .985), (.29, .839), (.58, .597), (.82, .438)):
        z = lip + f * length
        L.lathe(node, hoop, [(rf*r, z-.017), ((rf+.035)*r, z), (rf*r, z+.018)], 36, xy)


# Straight strokes on the curved paint panel. Each pair is in letter coordinates.
GLYPHS = {
    "U": [(0, 1, 0, .14), (0, .14, .14, 0), (.14, 0, .86, 0), (.86, 0, 1, .14), (1, .14, 1, 1)],
    "N": [(0, 0, 0, 1), (0, 1, 1, 0), (1, 0, 1, 1)],
    "I": [(.5, 0, .5, 1), (.17, 0, .83, 0), (.17, 1, .83, 1)],
    "T": [(0, 1, 1, 1), (.5, 0, .5, 1)],
    "E": [(0, 0, 0, 1), (0, 1, 1, 1), (0, .52, .84, .52), (0, 0, 1, 0)],
    "D": [(0, 0, 0, 1), (0, 1, .72, 1), (.72, 1, 1, .77), (1, .77, 1, .23),
          (1, .23, .72, 0), (.72, 0, 0, 0)],
    "S": [(1, 1, .12, 1), (.12, 1, 0, .85), (0, .85, 0, .65), (0, .65, .12, .52),
          (.12, .52, .88, .48), (.88, .48, 1, .35), (1, .35, 1, .15),
          (1, .15, .88, 0), (.88, 0, 0, 0)],
    "A": [(0, 0, .5, 1), (.5, 1, 1, 0), (.22, .41, .78, .41)],
}


def lettering(first, second, ink, azimuth):
    for i, glyph in enumerate("UNITED STATES"):
        if glyph == " ":
            continue
        bottom = 29.81 - .59 * i
        node = first if bottom < JOINT else second
        for u, v, w, t in GLYPHS[glyph]:
            a = xyz(1.529, azimuth + (u-.5)*.38/RADIUS, bottom+.46*v)
            b = xyz(1.529, azimuth + (w-.5)*.38/RADIUS, bottom+.46*t)
            # Subdivide along the cylinder so shallow strokes remain on its exterior.
            for j in range(4):
                f, g = j/4, (j+1)/4
                x0, x1 = u+(w-u)*f, u+(w-u)*g
                p = xyz(1.533, azimuth + (x0-.5)*.38/RADIUS, a[2]+(b[2]-a[2])*f)
                q = xyz(1.533, azimuth + (x1-.5)*.38/RADIUS, a[2]+(b[2]-a[2])*g)
                L.beam(node, ink, p, q, .034, .018)


def build():
    L.reset()
    steel = L.pbr("bright_stainless", "c6cbd3", .45, .22)
    steel_seam = L.pbr("stainless_welds", "a4b2bf", .43, .30)
    casing = L.pbr("satin_skirt", "c7c9c6", .38, .34)
    white = L.pbr("white_paint", "eceae2", .06, .41)
    foam = L.pbr("white_insulation", "e0ddd0", 0, .66)
    ink = L.pbr("black_marking", "252932", 0, .49)
    liner = L.pbr("inner_shell", "929499", .20, .58)
    nozzle = L.pbr("nozzle_alloy", "9c8e83", .45, .38)
    throat = L.pbr("nozzle_liner", "49454b", .26, .56)
    root = L.node("Atlas_Centaur")

    first = L.node("stage1", parent=root)
    skin(first, [
        (casing, [(1.405, 0), (1.413, .22), (1.53, .93), (1.55, 1.43), (1.521, 2.12)]),
        (steel, [(1.521, 2.12), (RADIUS, 2.40), (RADIUS, 19.97)]),
        (steel_seam, [(RADIUS, 19.97), (RADIUS, 20.02)]),
        (foam, [(RADIUS, 20.02), (RADIUS, 23.79)]),
        (casing, [(RADIUS, 23.79), (RADIUS, JOINT), (1.36, JOINT), (1.36, 23.17)]),
    ])
    L.cylinder(first, steel_seam, 1.36, 23.135, 23.17, STEPS)
    L.cylinder(first, liner, 1.48, .99, 1.04, STEPS)
    L.lathe(first, liner, [(1.405, 0), (1.32, 0), (1.32, .38), (1.48, 1.04)], STEPS)
    for z in (2.7, 4.95, 7.9, 11.02, 14.15, 17.35):
        L.lathe(first, steel_seam, [(RADIUS, z-.012), (1.529, z), (RADIUS, z+.012)], STEPS)

    for i, x in enumerate((.93, -.93, 0)):
        engine = L.node(f"engine_s0_{i}", (x, 0, -.14), first)
        bell(engine, (x, 0), -.14, .46 if x else .39, 1.26, nozzle, throat, casing)
        if x:
            mount = [(1.16, .34), (1.24, .78), (1.29, 1.61), (1.17, 2.34), (.65, 2.47)]
            L.lathe(first, casing, [(r*.31, z) for r, z in mount], 32, (x*.99, 0))
    for i, sign in enumerate((-1, 1)):
        xy = (0, sign*1.59)
        vernier = L.node(f"engine_vernier_{i}", (*xy, 1.82), first)
        bell(vernier, xy, 1.82, .135, .39, nozzle, throat, casing)
        L.lathe(first, white, [(.17, 2.18), (.27, 2.29), (.28, 3.23), (.175, 4.29),
                               (.055, 5.11), (0, 5.33)], 48, xy=(0, sign*1.49))
    for angle, top in ((-2.25, 19.6), (.94, 19.6), (-.39, 6.25)):
        L.beam(first, casing, xyz(1.526, angle, 2.10), xyz(1.526, angle, top), .10, .10)
        for z in range(4, int(top), 2):
            L.plate(first, steel_seam, xyz(1.55, angle, z), (.079, .145, .072), angle)
    for angle in (-.82, 2.32):
        # Lower booster-skirt framing and fasteners.
        for z in (.54, .90, 1.27, 1.66):
            for offset in (-.17, -.09, .09, .17):
                L.plate(first, steel_seam, xyz(1.554, angle+offset, z),
                        (.026, .035, .099), angle+offset)

    second = L.node("stage2", (0, 0, JOINT), root)
    skin(second, [
        (casing, [(RADIUS, JOINT), (RADIUS, 24.19)]),
        (foam, [(RADIUS, 24.19), (RADIUS, 29.40)]),
        (white, [(RADIUS, 29.40), (RADIUS, 30.83)]),
        (ink, [(RADIUS, 30.83), (RADIUS, 30.95)]),
        (white, [(RADIUS, 30.95), (RADIUS, SEAT)]),
        (casing, [(RADIUS, SEAT), (1.04, SEAT-.024), (1.04, 31.61), (0, 31.61)]),
    ])
    L.cylinder(second, casing, RADIUS-.003, 24.22, 24.30, STEPS)
    L.lathe(second, liner, [(1.45, 24.22), (1.45, JOINT), (RADIUS, JOINT)], STEPS)
    for i, x in enumerate((.74725, -.74725)):
        engine = L.node(f"engine_s1_{i}", (x, 0, JOINT-.55), second)
        bell(engine, (x, 0), JOINT-.55, .40, 1.12, nozzle, throat, casing)
        for sign in (-1, 1):
            L.tube(engine, casing, (x, sign*.21, 24.13), (x, sign*.43, 24.43), .049, 12)
    for i in range(28):
        angle = tau * i / 28
        L.beam(second, casing, xyz(1.522, angle, 31.01), xyz(1.522, angle, 31.64), .033, .035)
    lettering(first, second, ink, pi/2)

    L.cylinder(second, casing, .82, SEAT, SEAT+.11, 64)
    L.lathe(second, casing, [(0, 31.83), (.58, 31.83), (.67, 32.37), (.64, 33.06),
                              (.49, 33.44), (.74, 33.60), (.74, PAYLOAD), (0, PAYLOAD)], 64)
    ring_profile = [(RADIUS, SEAT), (RADIUS, SEAT+.085), (RADIUS, 36.86),
                    (1.509, 36.97), (.092, 40.13), (.035, 40.155), (0, TIP)]
    inner = [(r-.052, z) for r, z in ring_profile[:-3]] + [(.075, 39.98), (.028, 40.02), (0, 40.032)]
    motion = split_shell(root, ring_profile, inner, [(casing, 0, 2), (white, 1, 7)], liner, casing)
    L.node("payload", (0, 0, PAYLOAD), root)
    for name in ("stage1", "stage2"):
        motion[name] = {"type": "axial_separation", "axis": [0, 1, 0]}

    L.export(
        OUTPUT, asset="Atlas-Centaur AC-27 / Pioneer 10", references=[
            PHOTO, "https://ntrs.nasa.gov/citations/19730011461",
            "https://ntrs.nasa.gov/citations/19730012132",
            "https://epizodyspace.ru/bibl/inostr-yazyki/nasa/1966/NASA_Surveyor_I_Preliminary_Report_1966.pdf#page=10",
            "https://ntrs.nasa.gov/citations/19720017212",
            "https://ntrs.nasa.gov/citations/19780014180",
        ],
        reference_dimensions_m={
            "overall_length": 40.30, "nozzle_exit": -.14, "nose_tip": TIP,
            "diameter": 2*RADIUS, "stage2_joint": JOINT, "fairing_seat": SEAT,
            "payload_mount": PAYLOAD, "payload_test_diameter": 2.7, "payload_test_height": 3,
            "mission_heights": {"Surveyor 1": 34.44, "Mariner 9": 34.44,
                                "Pioneer 10": 40.30, "Pioneer Venus": 39.93},
        }, articulation=motion, notes=[
            "AC-27 launch exterior. Three MA-5 main bells, two verniers, two RL10 bells and a TE-M-364-4 representation integrated with the Centaur spin table. The payload node is empty. Stages separate axially.",
            "Estimated: skirt contour, nozzle geometry and exact clocking, weld/seam positions, insulation boundaries, far-side panel layout, lettering size and clocking, fairing cone transition, shell thickness and solid-motor adapter shape.",
            "The visible fairing and insulation stay closed in the file. No logos. Other Atlas-Centaur flights use the common AC-27 visual.",
        ],
    )


if __name__ == "__main__":
    build()
