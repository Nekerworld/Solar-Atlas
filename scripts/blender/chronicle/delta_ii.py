"""Build the three Delta II launch vehicles used by Chronicle (Blender, +Z up)."""
from math import cos, radians, sin, tau
from pathlib import Path
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

CORE = 1.219
WIDE = 1.448
STAGE_2 = 25.70
FAIRING_BASE = 30.512
PAYLOAD = 33.64
TIP = 39.0
NOZZLE_LIP = -.14
STEPS = 64
SEAM = .001
FAIRING = [
    (CORE, FAIRING_BASE), (CORE, 33.10), (1.227, 33.18), (1.431, 33.54),
    (WIDE, 33.62), (WIDE, 36.48), (1.437, 36.55), (1.24, 37.03),
    (.96, 37.70), (.70, 38.30), (.50, 38.70), (.38, 38.84),
    (.25, 38.935), (.12, 38.985), (0, TIP),
]
LINER = [(r - .065, z) for r, z in FAIRING[:-4]] + [
    (.32, 38.78), (.20, 38.878), (.09, 38.922), (0, 38.934),
]
GUIDE = "https://www.ulalaunch.com/docs/default-source/rockets/deltaiipayloadplannersguide2007.pdf"
GEM_GUIDE = "https://cdn.northropgrumman.com/-/media/wp-content/uploads/GEM-Motor-Series.pdf"
STARDUST = "https://netspublic.grc.nasa.gov/main/Stardust%20FEA-3-1998.pdf#page=54"
STARDUST_PHOTO = "https://commons.wikimedia.org/wiki/File:Delta_II_7426_with_Stardust_before_launch.jpg"
LAYOUT = "https://space.stackexchange.com/questions/8083/why-were-delta-ii-srbs-asymmetrically-mounted"
KEPLER = "https://www.jpl.nasa.gov/news/press_kits/Kepler-presskit-2-19-smfile.pdf#page=12"
DEEP_IMPACT = "https://boeing.mediaroom.com/2005-01-12-Boeing-Delta-II-Sends-NASA-Spacecraft-on-a-Rendezvous-with-a-Comet"
MESSENGER = "https://www.jhuapl.edu/sites/default/files/2023-03/MESSENGER_Launch_Press_Kit.pdf#page=15"
DAWN = "https://science.nasa.gov/resource/dawn-spacecraft-launch/"

VARIANTS = {
    "7925": ("library/delta_ii/delta_ii_7925.glb", None, "GEM-40", "Star-48B"),
    "7925H": ("library/audit_fixes/delta_ii_7925h.glb", "Delta_II_7925H", "GEM-46", "Star-48B"),
    "7426": ("library/audit_fixes/delta_ii_7426.glb", "Delta_II_7426", "GEM-40", "Star-37FM"),
}


def point(radius, angle, height):
    return radius * cos(angle), radius * sin(angle), height


def skin(node, bands, **arc):
    for material, profile in bands:
        L.lathe(node, material, profile, STEPS, **arc)


def panel(node, material, radius, angle, center, width, height):
    start = angle - width / (2 * radius)
    L.lathe(node, material, [(radius, center - height / 2), (radius, center + height / 2)],
            max(4, round(width * 12)), start=start, sweep=width / radius)


def bell(node, lip, radius, length, steps=32, transform=None):
    # The inner contour makes the exit visibly hollow while the throat stays closed.
    profile = [(0, lip + length), (.30 * radius, lip + length),
               (.34 * radius, lip + .67 * length), (.74 * radius, lip + .22 * length),
               (radius, lip), (.91 * radius, lip),
               (.65 * radius, lip + .22 * length), (.25 * radius, lip + .67 * length),
               (0, lip + .79 * length)]
    L.lathe(node, nozzle, list(reversed(profile)), steps, transform=transform)


def first_stage(root, variant):
    stage = L.node("stage1", parent=root)
    ring = 18.20 if variant == "7426" else 17.55
    base_white = 3.45 if variant == "7426" else 2.72
    skin(stage, [
        (alloy, [(0, .52), (.76, .52), (.84, .05), (1.02, 0), (1.125, 0)]),
        (white, [(1.125, 0), (CORE, .30), (CORE, base_white)]),
        (blue, [(CORE, base_white), (CORE, ring)]),
        (white, [(CORE, ring), (CORE, ring + .84)]),
        (blue, [(CORE, ring + .84), (CORE, STAGE_2)]),
        (alloy, [(CORE, STAGE_2), (1.01, STAGE_2)]),
        (liner_dark, [(1.01, STAGE_2), (1.01, 24.35), (.95, 24.24), (0, 24.24)]),
    ])
    for angle in (radians(-37), radians(143)):
        panel(stage, white, CORE + .006, angle, ring + 1.83, .97, 1.94)
        panel(stage, dark_blue, CORE + .007, angle + .76, 22.29, .30, 1.08)
        panel(stage, yellow, CORE + .008, angle - .37, 24.62, .19, .073)
    for angle in (radians(75), radians(255)):
        a = point(CORE - .011, angle, 4.1)
        b = point(CORE - .011, angle, 24.6)
        L.tube(stage, dark_blue, a, b, .029)
    engine = L.node("engine_s0_0", parent=stage)
    bell(engine, NOZZLE_LIP, .64, 1.06, 48)
    for angle in (radians(83), radians(263)):
        x, y, _ = point(.89, angle, 0)
        transform = Matrix.Translation((x, y, 0))
        bell(stage, .02, .11, .40, 16, transform)


def upper_stages(root, motor):
    second = L.node("stage2", (0, 0, STAGE_2), root)
    skin(second, [
        (alloy, [(0, STAGE_2 + .074), (.70, STAGE_2 + .074),
                 (.82, STAGE_2), (CORE, STAGE_2)]),
        (blue, [(CORE, STAGE_2), (CORE, 30.38)]),
        (white, [(CORE, 30.38), (CORE, FAIRING_BASE - SEAM), (1.128, FAIRING_BASE - SEAM)]),
        (alloy, [(1.128, FAIRING_BASE - SEAM), (1.04, 30.63), (.84, 30.83),
                 (.62, 31.18), (.62, 31.36), (.49, 31.36),
                 (.49, 30.77), (0, 30.77)]),
    ])
    for j in range(24):
        angle = tau * j / 24
        panel(second, alloy, CORE + .004, angle, 30.445, .044, .057)
    for j in range(8):
        angle = tau * j / 8
        L.beam(second, alloy, point(1.06, angle, 30.56), point(.64, angle, 31.34), .048)
    L.cylinder(second, alloy, .48, 30.77, 30.93, 32)
    engine_2 = L.node("engine_s1_0", (0, 0, STAGE_2 - .55), second)
    bell(engine_2, 24.72, .77, 1.10, 48)

    # On the Stardust GLB the origin of the actual upper motor was on stage3.001.
    star37 = motor == "Star-37FM"
    origin = 32.73 if star37 else 31.36
    third = L.node("stage3", (0, 0, origin), root)
    radius = .467 if star37 else .622
    shoulder = 31.85 if star37 else 31.76
    skin(third, [
        (alloy, [(0, 31.36), (.33, 31.36), (radius * .88, 31.58)]),
        (insulation, [(radius * .88, 31.58), (radius, shoulder),
                      (radius, 32.62), (.81 * radius, 32.92)]),
        (alloy, [(.81 * radius, 32.92), (.43, 33.01), (.55, 33.48),
                 (.55, 33.57), (.48, PAYLOAD), (0, PAYLOAD)]),
    ])
    for j in range(18):
        angle = tau * j / 18
        L.beam(third, white, point(.437, angle, 33.03), point(.553, angle, 33.48), .021)
    for j in range(4):
        angle = tau * j / 4
        L.tube(third, alloy, point(radius * .98, angle, 31.85),
               point(radius * .98, angle, 32.62), .022)
    engine_3 = L.node("engine_s2_0", (0, 0, 30.81), third)
    bell(engine_3, 31.00 if star37 else 30.96, .35 if star37 else .45, .50, 40)
    L.node("payload", (0, 0, PAYLOAD), root)


def booster(root, index, angle, heavy, air):
    # Keep both full-size casings clear of the 8-foot core.
    radius = .5842 if heavy else .508
    center = CORE + radius + .008
    x, y, _ = point(center, angle, 0)
    node = L.node(f"booster_{index}", (x, y, 0), root)
    L.node(f"attach_booster_{index}", (x, y, 8.775), node)
    extension = (.325 if heavy else .358) if air else 0
    base = .70 + extension
    case_length = 12.593 if heavy else 11.049
    tip = case_length + extension + (1.58 if heavy else 1.65) + NOZZLE_LIP
    shoulder = tip - (2.21 if heavy else 1.96)
    profile = [(0, base - .031), (.66 * radius, base - .031), (radius, base + .13),
               (radius, shoulder), (.975 * radius, shoulder + .065),
               (.11 * radius, tip - .065), (0, tip)]
    L.lathe(node, white, profile, 40, xy=(x, y))
    for height in (base + .26, shoulder - .12):
        L.lathe(node, warm_white, [(radius, height - .024), (radius + .007, height - .012),
                                  (radius + .007, height + .012), (radius, height + .024)],
                40, xy=(x, y))
    for height in (1.63, shoulder - .52):
        L.beam(node, alloy, point(CORE - .017, angle, height),
               point(center - radius * .92, angle, height + .045), .13, .15)
    a = Vector((x, y, 0)) + Vector(point(radius, angle + tau / 4, base + .22))
    b = a.copy()
    b.z = shoulder - .23
    L.tube(node, warm_white, a, b, .023)
    engine = L.node(f"engine_booster_{index}", (x, y, NOZZLE_LIP), node)
    exit_radius = ((.602 if air else .494) if heavy else (.480 if air else .398))
    tilt = Matrix.Rotation(-radians(10), 4, Vector((-sin(angle), cos(angle), 0)))
    offset = Vector(point((.66 + extension) * sin(radians(10)), angle, 0))
    # Height of the lowest point around the canted exit rim stays at the launch datum.
    offset += Vector((x, y, NOZZLE_LIP + exit_radius * sin(radians(10))))
    bell(engine, 0, exit_radius, .88 + extension, 32, Matrix.Translation(offset) @ tilt)


def fairings(root):
    articulation = {}
    for label, sign in (("L", 1), ("R", -1)):
        name = f"fairing_{label}"
        node = L.node(name, (sign * CORE, 0, FAIRING_BASE), root)
        start = -sign * tau / 4 + SEAM
        arc = dict(start=start, sweep=tau / 2 - 2 * SEAM)
        skin(node, [(warm_white, FAIRING[:4]), (white, FAIRING[3:]), (liner_dark, LINER[::-1]),
                    (alloy, [LINER[0], FAIRING[0]])], **arc)
        for end in (0, 1):
            angle = start + end * arc["sweep"]
            vertices = [point(r, angle, z) for r, z in FAIRING + LINER]
            count = len(FAIRING)
            faces = [(i, i+1, i+1+count, i+count) for i in range(count-1)]
            L.mesh(node, alloy, vertices, faces if not end else [f[::-1] for f in faces])
        # Low rounded stringer relief on the metallic barrel, photographed end-on.
        for j in range(1, 41):
            angle = start + arc["sweep"] * j / 41
            L.tube(node, white, point(WIDE - .002, angle, 33.71),
                   point(WIDE - .002, angle, 36.39), .009, 6)
        panel(node, warm_white, CORE + .008, 0 if sign > 0 else tau / 2, 31.46, .45, .45)
        articulation[name] = {
            "axis": [0, 0, -sign], "closed_deg": 0, "release_deg": 71.62,
            "outward_direction": [sign, 0, 0],
            "pivot_gltf_m": [sign * CORE, FAIRING_BASE, 0],
            "app_pivot_gltf_m": [sign * (WIDE + .007), FAIRING_BASE, 0],
        }
    return articulation


def build(variant, path, wrapper, gem, motor):
    global blue, dark_blue, white, warm_white, alloy, nozzle, liner_dark, insulation, yellow
    L.reset()
    blue = L.pbr("delta_blue_paint", "42788a", .05, .44)
    dark_blue = L.pbr("delta_blue_hardware", "365f6c", .12, .46)
    white = L.pbr("warm_white_paint", "e9e7df", .04, .43)
    warm_white = L.pbr("painted_panel_and_collar", "d8d5cd", .08, .51)
    alloy = L.pbr("bare_alloy", "c1c5c0", .42, .44)
    nozzle = L.pbr("nozzle_charcoal", "767773", .29, .56)
    liner_dark = L.pbr("dark_acoustic_liner", "3b4143", .06, .78)
    insulation = L.pbr("stage_three_thermal_cover", "96836c", .15, .70)
    yellow = L.pbr("yellow_service_marker", "d1ad59", .03, .57)

    root = L.node("Delta_II_7925", parent=L.node(wrapper) if wrapper else None)
    first_stage(root, variant)
    upper_stages(root, motor)
    if variant == "7426":
        angles = (45, 125, 205, 285)
    else:
        # Preserve index groups for the app, with an air-lit motor in every third slot.
        angles = [45 + 40 * slot for slot in (0, 1, 6, 3, 4, 7, 2, 5, 8)]
    for index, angle in enumerate(angles):
        booster(root, index, radians(angle), gem == "GEM-46", index >= 6)
    motion = fairings(root)
    mission_sources = {"7925": [DEEP_IMPACT, KEPLER], "7925H": [MESSENGER, DAWN],
                       "7426": [STARDUST, STARDUST_PHOTO, LAYOUT]}
    notes = [
        "Original visual meshes based on the supplied Stardust, Opportunity and Kepler photographs. Mission-specific graphics and insignia are omitted. The launch-site azimuth of the motor layout, rear markings and panel and wire details are estimates.",
        "Shared 9.5-foot exterior. Kepler used a stretched 10-foot fairing; its integration photo is a reference for the internal stack. The rounded profile and liner shade are photo-based approximations.",
        "Nozzle shape and mounting hardware, lower skirts, stage interiors, spin table, thermal cover and payload adapter are simplified visual geometry. The nozzle lips keep the project launch-pad datum; air-start case mounting height and nose cap shape are estimated.",
    ]
    if variant == "7426":
        notes.append("The populated Star 37FM pivot previously named stage3.001 replaces the empty stage3 at the origin. The upper engine is under that stage. Booster and attach nodes only exist for installed motors.")
    L.export(L.ASSETS / path, asset=f"Delta II {variant}",
             references=[GUIDE, GEM_GUIDE, *mission_sources[variant]],
             reference_dimensions_m=dict(core_diameter=2 * CORE, height_above_datum=TIP,
                                         fairing_diameter=2 * WIDE, fairing_length=TIP-FAIRING_BASE,
                                         booster_diameter=1.1684 if gem == "GEM-46" else 1.016,
                                         payload_seat=PAYLOAD, lowest_nozzle=NOZZLE_LIP),
             articulation=motion, booster_type=gem, booster_azimuths_blender_deg=list(angles),
             checked_payload_envelope_m=dict(full_diameter=2.50, full_diameter_height=3.0,
                                             tapered_diameter_at_4m=1.76),
             third_stage=motor, notes=notes)


if __name__ == "__main__":
    for variant, definition in VARIANTS.items():
        build(variant, *definition)
