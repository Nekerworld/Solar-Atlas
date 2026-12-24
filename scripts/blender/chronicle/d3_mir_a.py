"""Early Mir modules with original Solar Atlas docking and wing transforms."""
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / "library/mir"
HERITAGE = "https://historycollection.jsc.nasa.gov/history/shuttle-mir/references/documents/mirhh-part3.pdf"
PHOTO = "https://www.nasa.gov/history/25-years-ago-progress-m-24-carries-first-nasa-science-to-mir/"
CHRONICLE = "https://ntrs.nasa.gov/api/citations/19990019365/downloads/19990019365.pdf#page=24"
IDENTITY = Matrix.Identity(3)
ROOT_ROTATION = Matrix.Diagonal((-1, -1, 1))
AFT_ROTATION = Matrix.Diagonal((1, -1, -1))
SIDE_POS_Y = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))

# Values describe the existing asset envelope. Profiles detail the volume inside it.
PROFILES = {
    "mir_core": [
        (.93, .20), (1.22, .31), (1.33, .68), (1.60, 1.05),
        (1.99, 1.35), (2.02, 1.59), (2.02, 7.13),
        (1.97, 7.36), (1.41, 8.49), (1.39, 11.26), (.75, 11.86),
    ],
    "kvant": [
        (.97, .19), (1.35, .30), (1.58, .61), (2.105, .97),
        (2.105, 2.65), (2.075, 3.10), (2.05, 3.85),
        (1.50, 4.63), (1.47, 5.12), (.92, 5.60),
    ],
    "kvant2": [
        (.96, .19), (1.30, .33), (1.50, .88), (2.11, 1.68),
        (2.11, 7.06), (2.08, 7.45), (1.43, 8.31),
        (1.39, 11.94), (1.30, 12.87), (1.08, 13.48), (.79, 13.54),
    ],
    "kristall": [
        (.99, .19), (1.37, .39), (1.45, 1.28), (2.10, 2.17),
        (2.10, 6.51), (2.07, 6.88), (1.51, 7.69), (1.49, 9.95),
        (1.35, 10.51), (1.21, 10.68), (1.21, 11.49), (.86, 11.70),
    ],
}
DIMENSIONS = {
    "mir_core": (13.13, 4.20, 8.6658, 2.075, 10.3131),
    "kvant": (5.80, 4.15, None, None, None),
    "kvant2": (13.73, 4.35, 9.0618, 2.175, 13.0002),
    "kristall": (11.90, 4.35, 7.854, 2.175, 13.0002),
}


def polar(angle, radius, z):
    return Vector((radius * cos(angle), radius * sin(angle), z))


def band(owner, material, radius, z, height):
    L.lathe(owner, material, [(radius, z - height / 2), (radius, z + height / 2)], 48)


def hull_radius(profile, z):
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    raise ValueError(z)


def blanket_patch(owner, material, profile, angle, width, low, high, phase):
    """A tensioned blanket with alternating long ridges and puckered seams."""
    steps = max(4, round(width * 8))
    heights = (low, low + .064, (low + high) / 2, high - .081, high)
    verts = []
    for row, z in enumerate(heights):
        for column in range(steps + 1):
            fold_index = (column + phase) % 5
            inset = min(1, column, steps - column)
            a = angle + width * column / steps + inset * .014 * sin(row * 1.8 + column)
            drape = z + (.0, .018, .092, .021, .0)[row] * sin(column * 1.27 + phase)
            fold = (.006, .034, .015, .039, .013)[fold_index]
            relief = (.006, .015, .003, .019, .006)[row]
            verts.append(polar(a, hull_radius(profile, drape) + fold + relief, drape))
    faces = []
    for row in range(len(heights) - 1):
        for col in range(steps):
            i = row * (steps + 1) + col
            j = i + steps + 1
            faces.extend(((i, i + 1, j), (i + 1, j + 1, j)))
    L.mesh(owner, material, verts, faces)


def radiator(owner, materials, angle, width, radius, low, high, ribs):
    shell, white, steel = (materials[k] for k in ("radiator_shadow", "radiator", "alloy"))
    steps = max(6, round(width * 9))
    L.lathe(owner, shell, [(radius - .019, low), (radius - .019, high)],
            steps, start=angle, sweep=width)
    for index in range(ribs):
        z = low + (high - low) * index / ribs
        stride = (high - low) / ribs
        L.lathe(owner, white, [(radius, z + stride * .12), (radius, z + stride * .86)],
                steps, start=angle + .02, sweep=width - .04)
    for a in (angle, angle + width):
        L.beam(owner, steel, polar(a, radius, low), polar(a, radius, high), .038)


def rail(owner, material, angle, radius, low, high, length=.085):
    inner = [polar(angle, radius, z) for z in (low, high)]
    outer = [polar(angle, radius + length, z) for z in (low + .055, high - .055)]
    for a, b in ((inner[0], outer[0]), (outer[0], outer[1]), (outer[1], inner[1])):
        L.tube(owner, material, a, b, .023, 6)


def instrument(owner, materials, angle, radius, z, size, lens=True):
    rotation = Matrix.Rotation(angle, 3, "Z")
    depth, width, height = size
    L.plate(owner, materials["alloy"], polar(angle, radius, z), size, rotation)
    L.plate(owner, materials["dark"], polar(angle, radius + depth / 2, z),
            (.035, width * .84, height * .84), rotation)
    if lens:
        base = polar(angle, radius + depth / 2 + .019, z)
        tip = polar(angle, radius + depth / 2 + .053, z)
        L.tube(owner, materials["glass"], base, tip, min(width, height) * .24, 12)


def antenna(owner, materials, start, end, crossbar=None):
    start, end = Vector(start), Vector(end)
    L.tube(owner, materials["alloy"], start, start.lerp(end, .17), .061, 8)
    L.tube(owner, materials["antenna"], start.lerp(end, .10), end, .016, 6)
    if crossbar is not None:
        center = start.lerp(end, .72)
        L.tube(owner, materials["antenna"], center - Vector(crossbar),
               center + Vector(crossbar), .013, 6)


def frame_at(origin, rotation):
    frame = rotation.to_4x4()
    frame.translation = Vector(origin)
    return frame


def docking(owner, frame, materials, radius, apas=False):
    alloy, rim, dark = (materials[k] for k in ("alloy", "rim", "dark"))
    L.lathe(owner, alloy, [(radius * .80, -.27), (radius, -.19), (radius, -.046),
                         (radius * .94, -.018), (radius * .74, -.018),
                         (radius * .70, -.13)], 24, transform=frame)
    L.lathe(owner, dark, [(radius * .71, -.138), (radius * .71, -.127)],
            24, caps=True, transform=frame)
    L.lathe(owner, rim, [(radius * .94, -.018), (radius * .91, 0.0),
                         (radius * .78, 0.0), (radius * .74, -.018)],
            24, transform=frame)
    guides = 3 if apas else 8
    for i in range(guides):
        a = tau * i / guides
        if apas:
            points = [polar(a + d, radius * r, z) for d, r, z in
                      ((-.24, .83, -.010), (.24, .83, -.010),
                       (.11, .56, -.075), (-.11, .56, -.075),
                       (-.24, .83, -.07), (.24, .83, -.07))]
            L.mesh(owner, alloy, [frame @ p for p in points],
                   [(0, 3, 2, 1), (0, 1, 5, 4), (0, 4, 3), (1, 2, 5), (4, 5, 2, 3)])
        else:
            L.tube(owner, rim, frame @ polar(a, radius * .84, -.020),
                   frame @ polar(a, radius * .84, -.003), .034, 6)
    if not apas:
        L.lathe(owner, alloy, [(.32, -.125), (.23, -.078), (.072, -.052),
                              (.032, -.054)], 16, transform=frame)


def dish(owner, frame, materials, radius, depth):
    L.lathe(owner, materials["alloy"], [(0., -.035), (.38 * radius, -.005),
             (.72 * radius, depth * .38), (radius, depth), (radius, depth + .022),
             (.72 * radius, depth * .41), (.38 * radius, .021), (0., -.011)],
            24, transform=frame)
    for i in range(3):
        L.tube(owner, materials["rim"], frame @ polar(tau * i / 3, radius * .81, depth * .60),
               frame @ Vector((0, 0, depth + .10)), .014, 6)
    L.tube(owner, materials["dark"], frame @ Vector((0, 0, depth + .07)),
           frame @ Vector((0, 0, depth + .16)), .038, 8)


def wing(owner, frame, materials, model, tip):
    """Accordion leaves with front cell gaps and independent rear structure."""
    leaves, half_width, columns, subdivisions = {
        "mir_core": (8, 1.55, 8, 6),
        "kvant2": (10, 1.52, 8, 6),
        "kristall": (15, 1.07, 6, 6),
    }[model]
    rotation = frame.to_3x3()

    def box(material, x, y, z, dims):
        L.plate(owner, materials[material], frame @ Vector((x, y, z)), dims, rotation)

    box("alloy", 0, 0, (.035 + tip) / 2, (.102, .084, tip - .035))
    box("rim", 0, 0, tip - .045, (.28, .079, .09))
    start, outer = .57, tip - .13
    pitch = (outer - start) / leaves
    for i in range(leaves):
        a, b = start + pitch * i + .028, start + pitch * (i + 1) - .028
        box("blanket_back", 0, 0, (a + b) / 2, (2 * half_width, .032, b - a))
        for z in (a, b):
            box("alloy", 0, -.031, z, (2 * half_width + .022, .024, .035))
        for x in (-half_width + .024, half_width - .024):
            box("array_frame", x, -.038, (a + b) / 2, (.035, .024, b - a + .018))
        for x in (-half_width * .52, half_width * .52):
            L.beam(owner, materials["array_frame"], frame @ Vector((x, -.037, a)),
                   frame @ Vector((x * .88, -.061, b)), .025)
        cell_width = (2 * half_width - .14) / columns
        cell_pitch = (b - a - .052) / subdivisions
        for row in range(subdivisions):
            z0 = a + .024 + row * cell_pitch
            z1 = z0 + cell_pitch - .015
            for col in range(columns):
                x0 = -half_width + .07 + col * cell_width
                x1 = x0 + cell_width - .014 - (.04 if col == columns // 2 - 1 else 0)
                cell = "cell_light" if (i * 7 + row * 3 + col) % 13 in (0, 1, 3) else "cell"
                L.mesh(owner, materials[cell],
                       [frame @ Vector((x, .018, z)) for x, z in
                        ((x0, z0), (x0, z1), (x1, z1), (x1, z0))], [(0, 1, 2, 3)])


def model_materials(name):
    colours = {
        "hull": ("a9aa9f", .43, .49), "silver": ("bec2bc", .48, .56),
        "silver_shadow": ("888b85", .47, .57), "white": ("e1dfcf", .12, .59),
        "dark": ("292a26", .13, .68), "black_foil": ("3d3530", .25, .77),
        "gold": ("d1ad63", .51, .48), "gold_shadow": ("a68b52", .55, .61),
        "rim": ("848782", .69, .33), "alloy": ("c2c5bf", .66, .39),
        "radiator": ("d9dcd5", .19, .43), "radiator_shadow": ("747874", .35, .64),
        "glass": ("384d52", .33, .24), "rail": ("bfaa77", .59, .44),
        "antenna": ("d0c6ad", .49, .47), "array_frame": ("a59979", .53, .55),
        "blanket_back": ("8b806c", .30, .68),
        "cell": ("34343e", .32, .35), "cell_light": ("48434c", .38, .34),
    }
    if name == "kvant2":
        colours["cell"] = ("303947", .31, .39)
        colours["cell_light"] = ("404a5b", .35, .37)
    elif name == "kristall":
        colours["cell"] = ("4b4143", .30, .43)
        colours["cell_light"] = ("605054", .36, .39)
    return {name: L.pbr(name, colour, metallic, roughness)
            for name, (colour, metallic, roughness) in colours.items()}


def build(name):
    L.reset()
    materials = model_materials(name)
    length, diameter, hinge_z, hinge_radius, span_edge = DIMENSIONS[name]
    profile = PROFILES[name]
    root = L.node(name)
    frames = {root: frame_at((0, 0, 0), ROOT_ROTATION)}
    articulation = {}

    def anchor(label, origin, rotation=IDENTITY):
        owner = L.node(label, origin, root)
        frames[owner] = frame_at(origin, rotation)
        return owner

    aft = anchor("port_aft", (0, 0, 0), AFT_ROTATION)
    fwd = anchor("port_fwd", (0, 0, length))
    port_radius = .975 if name == "mir_core" else 1.022
    docking(aft, frames[aft], materials, port_radius)
    docking(fwd, frames[fwd], materials, .88 if name == "kvant2" else port_radius,
            apas=name == "kristall")
    # Outside end of Kvant-2 is an EVA airlock, so cover most of the legacy flange.
    if name == "kvant2":
        L.lathe(fwd, materials["alloy"], [(.64, -.07), (.61, -.025), (.59, -.004)],
                32, caps=True, transform=frames[fwd])

    L.lathe(root, materials["hull"], profile, 48, caps=True)
    if name == "mir_core":
        core_details(root, anchor, frames, materials, profile)
    elif name == "kvant":
        kvant_details(root, materials, profile)
    elif name == "kvant2":
        kvant2_details(root, materials, profile)
    else:
        kristall_details(root, anchor, frames, materials, profile)

    if name != "mir_core":
        label_at = {"kvant": 2.204, "kvant2": 5.2174, "kristall": 4.522}[name]
        anchor("Vehicle identification", (0, 2.208, label_at), SIDE_POS_Y)
    if hinge_z is not None:
        for i, sign in enumerate((-1, 1)):
            origin = Vector((sign * hinge_radius, 0, hinge_z))
            outward = Vector((sign, 0, .1)).normalized()
            across = Vector((0, sign, 0))
            rotation = Matrix((across, outward.cross(across), outward)).transposed()
            panel = anchor(f"array_{i}", origin, rotation)
            tip = (span_edge - hinge_radius - .042 * abs(rotation[0][1])) / abs(outward.x)
            wing(panel, frames[panel], materials, name, tip)
            stem = origin - outward * (hinge_radius - hull_radius(profile, hinge_z) + .06)
            L.tube(root, materials["rim"], stem, origin + outward * .028, .16, 12)
            articulation[panel.name] = {
                "axis": [0, 1, 0], "space": "node-local glTF",
                "nominal_deg": 0, "min_deg": -180, "max_deg": 180,
                "motion": "Longitudinal tracking of an already extended wing",
            }

    L.merge()
    # _lib places geometry using world-space construction points. Rebase each
    # batch so the named empties retain the original local and world axes.
    for mesh in (obj for obj in bpy.context.scene.objects if obj.type == "MESH"):
        mesh.data.transform(frames[mesh.parent].to_3x3().inverted().to_4x4())
    for owner, world in frames.items():
        owner.matrix_basis = frames[owner.parent].inverted() @ world if owner.parent else world
    bpy.context.view_layer.update()
    return articulation


def wrap(owner, materials, profile, low, high, pattern, phase=0):
    sector = tau / len(pattern)
    for i, key in enumerate(pattern):
        blanket_patch(owner, materials[key], profile, i * sector + .015, sector - .030,
                      low, high, i + phase)


def core_details(root, anchor, frames, m, profile):
    wrap(root, m, profile, 1.42, 2.33, ("silver", "black_foil", "silver", "white", "silver", "white"))
    for index, (a, b) in enumerate(((2.38, 3.94), (4.00, 5.55), (5.62, 7.06), (8.55, 9.73), (9.81, 11.19))):
        wrap(root, m, profile, a, b, ("silver", "white", "silver", "white", "silver_shadow", "silver"), index)
    for z in (2.33, 3.96, 5.59, 7.10):
        band(root, m["alloy"], 2.09, z, .033)
    for angle in (.22, 2.13, 3.57, 5.08):
        for z in (3.0, 4.66, 6.20):
            rail(root, m["rail"], angle, 2.043, z, z + .70)
    for angle, low, high in ((.40, 2.62, 6.82), (3.60, 3.15, 6.65)):
        radiator(root, m, angle, .83, 2.086, low, high, 15)
    for angle, z in ((pi / 2, 10.95), (3 * pi / 2, 9.95), (pi / 3, 8.47)):
        instrument(root, m, angle, hull_radius(profile, z), z, (.14, .57, .64))

    # Spherical transfer chamber under four lateral flanges and the forward flange.
    L.lathe(root, m["silver"], [(0, 11.53), (.64, 11.70), (.92, 11.98),
        (1.105, 12.39), (1.12, 12.68), (1.08, 12.90), (.83, 13.09)],
        48, caps=True)
    for label, xyz, x_axis in (
        ("port_nadir", (0, 1.14, 12.68), (-1, 0, 0)),
        ("port_port", (1.14, 0, 12.68), (0, 1, 0)),
        ("port_stbd", (-1.14, 0, 12.68), (0, -1, 0)),
        ("port_zenith", (0, -1.14, 12.68), (1, 0, 0)),
    ):
        normal = Vector((xyz[0], xyz[1], 0)).normalized()
        rotation = Matrix((Vector(x_axis), Vector((0, 0, 1)), normal)).transposed()
        port = anchor(label, xyz, rotation)
        docking(port, frames[port], m, .64)
    for i, angle in enumerate((pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4)):
        antenna(root, m, polar(angle, .94, 12.97),
                polar(angle, 1.06, 13.9183 if i == 0 else 13.70))
    # The insignia face on the previous mesh set the positive Blender-Y envelope.
    L.plate(root, m["alloy"], (0, 2.097, 5.0), (.42, .028, .19))
    comm_rotation = Matrix(((.51449597, -.64544344, -.56453246),
                            (-.85749292, -.38726610, -.33871964),
                            (0, .65835238, -.75271004)))
    comm = anchor("Communications dish", (-1.38, -.55, 2.20), comm_rotation)
    dish_frame = frames[comm] @ Matrix.Translation((0, 0, .37))
    L.tube(comm, m["rim"], frames[comm].translation, dish_frame.translation, .059, 9)
    dish(comm, dish_frame, m, .44, .105)
    for a in (.56, 2.52, 3.73, 5.73):
        tip = polar(a, 1.06, .24)
        L.tube(root, m["dark"], polar(a, 1.35, .75), tip, .123, 12)
        nozzle = frame_at(tip, AFT_ROTATION)
        L.lathe(root, m["rim"], [(.14, -.05), (.17, .015), (.139, .015), (.097, -.052)],
                16, transform=nozzle)
    for a in (1.24, 4.41):
        for run in range(2):
            route = [polar(a + da + .039 * run, r, z) for da, r, z in
                     ((-.12, 1.50, .97), (0, 1.99, 1.37), (.11, 2.068, 1.82),
                      (.09, 2.07, 2.64), (.065, 2.06, 3.03))]
            for p, q in zip(route, route[1:]):
                L.tube(root, m["rim"], p, q, .017, 6)


def kvant_details(root, m, profile):
    wrap(root, m, profile, .71, 1.63, ("silver", "black_foil", "silver_shadow", "white", "silver", "gold_shadow"))
    wrap(root, m, profile, 1.69, 2.63, ("white", "silver", "silver", "white", "black_foil", "silver"))
    wrap(root, m, profile, 2.76, 3.77, ("silver", "silver", "white", "silver_shadow", "silver", "white"), 2)
    wrap(root, m, profile, 3.83, 5.30, ("silver_shadow", "black_foil", "silver", "white", "silver", "silver"))
    for z in (1.64, 2.67):
        band(root, m["alloy"], 2.19, z, .047)
    for start in (.16, 3.31):
        radiator(root, m, start, 1.09, 2.178, 1.83, 3.03, 14)
    for a in (.70, 2.34, 3.82, 5.46):
        rail(root, m["rail"], a, 2.10, 2.81, 3.57)
        rail(root, m["rail"], a, 1.44, 4.71, 5.03, .070)
    for angle, z, size in (
        (.16, .70, (.21, .55, .44)), (1.19, 3.56, (.16, .57, .52)),
        (2.42, 3.96, (.26, .48, .46)), (4.14, 4.37, (.34, .36, .33)),
        (5.52, .64, (.18, .51, .42)),
    ):
        instrument(root, m, angle, hull_radius(profile, z) - .10, z, size)
    for a in (.64, 2.19, 3.83, 5.20):
        antenna(root, m, polar(a, 1.59, .74), polar(a, 2.08, .20))
    for a in (1.03, 1.29):
        L.beam(root, m["alloy"], polar(a, 1.60, 4.52), polar(a, 1.07, 5.52), .042)
    # The observatory has a clustered instrument deck distinct from the collar.
    for a, z, size in ((.52, 4.12, (.27, .58, .48)), (.91, 4.24, (.22, .34, .36)),
                       (1.02, 4.60, (.23, .54, .50)), (1.78, 4.47, (.27, .47, .58))):
        instrument(root, m, a, hull_radius(profile, z) + .056, z, size)


def kvant2_details(root, m, profile):
    for index, (a, b) in enumerate(((.47, 1.74), (1.83, 3.72), (3.80, 5.49),
                                   (5.57, 6.97), (7.15, 8.38), (8.45, 10.19),
                                   (10.29, 11.82), (12.05, 13.44))):
        pattern = ("white", "silver", "black_foil" if index in (0, 4) else "silver",
                   "white", "silver_shadow", "silver")
        wrap(root, m, profile, a, b, pattern, index)
    for z, radius in ((1.79, 2.19), (3.75, 2.185), (5.52, 2.185), (7.0, 2.173),
                      (10.23, 1.46), (11.96, 1.46), (12.93, 1.34)):
        band(root, m["alloy"], radius, z, .052)
    for a in (.39, 3.40):
        radiator(root, m, a, .92, 2.184, 2.10, 5.33, 18)
    for angle in (.33, 1.85, 3.52, 5.12):
        for z in (2.12, 4.14, 5.84, 10.50, 11.45, 12.29):
            rail(root, m["rail"], angle, hull_radius(profile, z) + .031, z, z + .56)
    for a, z, size in ((1.0, 11.53, (.26, .53, .55)), (2.0, 12.61, (.18, .44, .40)),
                       (4.3, 6.38, (.19, .72, .50)), (5.5, 10.59, (.18, .49, .43)),
                       (5.08, 12.26, (.28, .57, .63))):
        instrument(root, m, a, hull_radius(profile, z) + (.018 if z == 6.38 else .063), z, size)
    for a in (.67, 2.23, 3.91, 5.47):
        antenna(root, m, polar(a, 1.14, 12.95), polar(a, 1.68, 13.63))
    # Folded Lyappa arm next to the station-facing end.
    for a, b in (((.46, 1.34, .68), (.55, 1.53, 1.63)),
                 ((.55, 1.53, 1.63), (.29, 1.82, 2.11)),
                 ((.29, 1.82, 2.11), (.07, 1.62, 1.75))):
        L.beam(root, m["alloy"], a, b, .097)


def kristall_details(root, anchor, frames, m, profile):
    for index, (a, b) in enumerate(((.41, 1.29), (1.35, 2.40), (2.47, 4.10),
                                   (4.19, 6.35), (6.46, 7.59), (7.67, 9.83),
                                   (9.89, 10.52), (10.60, 11.45))):
        pattern = ("gold", "gold_shadow", "gold", "silver" if index in (2, 3) else "gold",
                   "silver_shadow" if index in (2, 3) else "gold_shadow", "gold")
        wrap(root, m, profile, a, b, pattern, index)
    for z, radius in ((2.43, 2.19), (4.15, 2.179), (6.39, 2.19), (9.86, 1.55), (10.55, 1.33)):
        band(root, m["alloy"], radius, z, .043)
    for start, width in ((.08, .85), (2.96, 1.20), (4.55, .84)):
        radiator(root, m, start, width, 2.173, 2.75, 5.92, 17)
    for angle in (.67, 2.24, 3.81, 5.38):
        for z in (2.82, 5.46, 8.41, 9.09):
            rail(root, m["rail"], angle, hull_radius(profile, z) + .024, z, z + .66)
    # The second APAS-89 is radial to the outer docking node.
    side = frame_at((0, -1.48, 10.83), Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))))
    L.lathe(root, m["gold"], [(.71, -.63), (.77, -.36), (.77, -.19)], 24, transform=side)
    docking(root, side, m, .75, apas=True)
    telescope = anchor("Telescope dish", (0, 1.60, 3.927), SIDE_POS_Y)
    optical = frames[telescope] @ Matrix.Translation((0, 0, .46))
    L.lathe(telescope, m["rim"], [(.37, -.12), (.37, .014), (.29, .072), (.23, .072),
                                 (.22, .019)], 20, transform=optical)
    L.lathe(telescope, m["glass"], [(.223, .022), (0, .042)], 20, transform=optical)
    for a, z in ((1.01, 8.80), (2.24, 9.62), (3.56, 7.72), (5.16, 10.50)):
        instrument(root, m, a, hull_radius(profile, z) + .086, z, (.22, .48, .44))
    for a in (.51, 2.12, 3.86, 5.06):
        antenna(root, m, polar(a, 1.31, 10.47), polar(a, 1.74, 11.43), (.10, 0, 0))
    # Folded Lyappa elbow at the station-facing shoulder.
    for a, b in (((-.34, -1.27, .53), (-.44, -1.67, 1.45)),
                 ((-.44, -1.67, 1.45), (-.20, -1.89, 2.03))):
        L.beam(root, m["alloy"], a, b, .096)


NOTES = {
    "mir_core": [
        "Early base block with its original pair of main arrays. The later dorsal wing is omitted.",
        "Estimated: far-side blanket segmentation, radiator rib pattern, antenna mast lengths and positions, exact handrail and instrument positions, solar cell count.",
    ],
    "kvant": [
        "Early free-standing view of the installed 1987 astrophysics module after tug separation. Later Sofora and transplanted solar arrays extend beyond the original asset envelope and are omitted.",
        "Estimated: precise Roentgen enclosure geometry, far-side dark insulation and panel boundaries, handrails and small antenna locations.",
    ],
    "kvant2": [
        "Installed 1989 configuration with the two extended wings and outer EVA hatch. port_fwd retains the previous attachment transform.",
        "Estimated: EVA hatch latches, folded Lyappa routing, far-side insulation, grid count, optical equipment and radiator ribs.",
        "NASA Spacewarn 480 lists 11.9 m. The original 13.73 m attachment separation is retained and NASA's Shuttle-Mir summary gives about 13.7 m.",
    ],
    "kristall": [
        "Paired extended wings represent the initial installed configuration. A second, radial APAS-89 flange is visible near the outer axial flange.",
        "Estimated: radial APAS clocking in the asset frame, optical head form and offset, exact MLI seams, folded Lyappa geometry and array cell count.",
        "Kept the 11.9 m legacy port separation and approximately 26 m span in place of the NASA Heritage 13.73 m length and up to 36 m span.",
    ],
}


def main():
    stop = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
    for name, (length, diameter, _, _, span_edge) in DIMENSIONS.items():
        if stop.exists():
            print("Chronicle STOP detected.")
            return
        articulation = build(name)
        dimensions = {"legacy_axial_port_separation": length, "reference_hull_diameter": diameter}
        if span_edge is not None:
            dimensions["legacy_deployed_span"] = 2 * span_edge
        references = [HERITAGE, PHOTO, "https://nssdc.gsfc.nasa.gov/spacewarn/spx480.html"]
        if name != "mir_core":
            references += [CHRONICLE, "https://www.nasa.gov/history/SP-4225/mir/mir.htm"]
        L.export(OUT / f"{name}.glb", asset=name, model=name, references=references,
                 reference_dimensions_m=dimensions, articulation=articulation, notes=NOTES[name])


if __name__ == "__main__":
    main()
