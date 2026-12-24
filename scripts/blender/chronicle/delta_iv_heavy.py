"""Parker Solar Probe's 2018 Delta IV Heavy. Run with Blender in background mode."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "frontend/public/assets/models/chronicle/library/delta_iv_heavy/delta_iv_heavy.glb"
STOP = ROOT / "docs/codex/chronicle-models/STOP"

STEPS = 96
TIP = 72.
SEAT = TIP - 19.098
FAIRING_R = 5.131 / 2
STAGE2 = 46.65
STAGE3 = 54.400001525878906
PAYLOAD = 58.925
BO = 3.49664306640625
AXIS = Vector((1, 1, 0)).normalized()
CORE_EXIT = -.14
SECOND_EXIT = 43.49
THIRD_EXIT = STAGE3 - .5499992370605469
REFERENCES = [
    "https://www.ulalaunch.com/docs/default-source/rockets/delta-iv-user%27s-guide.pdf#page=189",
    "https://www.ulalaunch.com/missions/archived-launched/delta-iv-parker-solar-probe",
    "https://science.nasa.gov/blogs/parker-solar-probe/2018/07/31/parker-solar-probe-prepares-to-head-toward-launch-pad/",
    "https://www.nasa.gov/image-article/ula-delta-iv-heavy-rocket-with-parker-solar-probe/",
]


def palette():
    specs = {
        "white_paint": ("e5e4dd", .06, .52),
        "light_panels": ("ced0cb", .16, .51),
        "access_panels": ("bdc3c3", .21, .48),
        "foam": ("bd742e", 0, .83),
        "foam_amber": ("c98539", 0, .78),
        "foam_dark": ("a6622b", 0, .83),
        "bare_stainless": ("aeb8bd", .40, .43),
        "bell": ("797879", .33, .48),
        "ablative_liner": ("494447", .12, .69),
        "dark_markings": ("353e45", .03, .62),
        "acoustic_blanket": ("c4c1b7", 0, .87),
        "flag_red": ("a4514e", 0, .69),
        "flag_blue": ("3d4b65", 0, .67),
    }
    return {name: L.pbr(name, *spec) for name, spec in specs.items()}


def point(r, angle, z, xy=(0, 0)):
    return (xy[0] + r*cos(angle), xy[1] + r*sin(angle), z)


def skin(node, bands, xy=(0, 0), *, flatten=False, cap_bottom=False, cap_top=False):
    """Build adjoining bands with shared boundaries, on a slightly flattened CBC plan."""
    for index, (mat, profile) in enumerate(bands):
        verts = []
        indices = []
        for r, z in profile:
            loop = []
            for k in range(STEPS if r else 1):
                pos = Vector(point(r, tau*k/STEPS, z))
                if flatten:
                    along = pos.dot(AXIS)
                    pos += AXIS * (min(2.470, max(-2.470, along)) - along)
                loop.append(len(verts))
                verts.append((pos.x+xy[0], pos.y+xy[1], z))
            indices.append(loop if r else loop * STEPS)
        faces = []
        for low, high in zip(indices, indices[1:]):
            for k in range(STEPS):
                j = (k+1) % STEPS
                faces.append(tuple(dict.fromkeys((low[k], low[j], high[j], high[k]))))
        if cap_bottom and index == 0:
            faces.append(indices[0][::-1])
        if cap_top and index == len(bands)-1:
            faces.append(indices[-1])
        L.mesh(node, mat, verts, faces, smooth=True)


def panel(node, mat, theta, z, width, height, radius, xy=(0, 0), depth=.045):
    L.plate(node, mat, point(radius, theta, z, xy), (depth, width, height), theta)


def raceway(node, mat, angle, xy, sections):
    vertices = []
    for z, width, reach in sections:
        for r, t in [(2.445, -width/2), (2.507, -width/2),
                     (reach, -.32*width), (reach, .32*width),
                     (2.507, width/2), (2.445, width/2)]:
            vertices.append((xy[0] + r*cos(angle)-t*sin(angle),
                             xy[1] + r*sin(angle)+t*cos(angle), z))
    faces = [tuple(reversed(range(6)))]
    for i in range(len(sections)-1):
        for j in range(6):
            k = (j+1) % 6
            faces.append((i*6+j, i*6+k, (i+1)*6+k, (i+1)*6+j))
    faces.append(tuple(range(len(vertices)-6, len(vertices))))
    L.mesh(node, mat, vertices, faces)


def nozzle(node, mats, xy, lip, radius, height, *, ablative=False):
    def profile(rings):
        return [(radius*r, lip+height*h) for r, h in rings]

    outer = profile([(1,0), (1,.034), (.94,.16), (.79,.43), (.61,.67),
                     (.45,.86), (.32,1)])
    inner = profile([(.95,0), (.95,.035), (.89,.16), (.74,.43), (.56,.67),
                     (.40,.86), (.26,1), (0,1)])
    L.lathe(node, mats["bell"] if ablative else mats["bare_stainless"], outer, 48, xy)
    L.lathe(node, mats["ablative_liner"], list(reversed(inner)), 48, xy)
    L.lathe(node, mats["bare_stainless"], [inner[0], outer[0]], 48, xy)
    for ratio, height_ratio in [(1.018,.027), (.949,.145), (.628,.65)]:
        ring_z = lip+height_ratio*height
        L.lathe(node, mats["bare_stainless"], [(radius*ratio,ring_z),
                                                    (radius*ratio,ring_z+.027)], 48, xy)


def rs68(node, m, xy):
    nozzle(node, m, xy, CORE_EXIT, 1.25, 2.37, ablative=True)
    L.lathe(node, m["bare_stainless"], [(.38,2.1),(.42,2.33),(.57,2.58),
                                       (.60,2.90),(.49,3.10)], 32, xy, caps=True)
    for angle in (.48, 2.83, 4.67):
        path = [point(r, angle, z, xy) for r,z in [(.46,2.40),(.87,2.63),
                                                  (1.12,3.15),(1.14,3.85)]]
        for a,b in zip(path,path[1:]):
            L.tube(node, m["bare_stainless"], a, b, .13, 12)
        L.tube(node, m["bell"], point(.55,angle,2.9,xy), point(1.39,angle,3.18,xy), .22, 12)
    L.cylinder(node, m["dark_markings"], .58, 3.08, 3.20, 32, xy)


def cbc(node, engine, m, xy, *, booster=False, angle=0.):
    white, foam, amber, dark = (m[k] for k in ("white_paint", "foam", "foam_amber", "foam_dark"))
    bands = [
        (white, [(2.385,0), (2.43,.22), (2.485,1.44), (2.50,6.87), (2.50,7.11)]),
        (amber, [(2.50,7.11), (2.503,7.24), (2.503,7.60)]),
        (foam, [(2.503,7.60), (2.503,16.27), (2.503,24.79), (2.503,31.64)]),
        (dark, [(2.503,31.64),(2.503,31.77)]),
        (amber, [(2.503,31.77), (2.500,32.20)]),
        (white, [(2.500,32.20), (2.500,36.98)]),
        (amber, [(2.500,36.98), (2.503,37.24)]),
        (foam, [(2.503,37.24), (2.503,43.30)]),
        (amber, [(2.503,43.30), (2.50,43.62)]),
    ]
    if booster:
        bands += [
            (white, [(2.50,43.62),(2.50,44.10),(2.37,45.17),(2.03,46.55),
                     (1.54,47.98),(1.01,49.15),(.59,49.80),(.30,50.06),(.14,50.12),(0,50.15)]),
        ]
    else:
        bands += [(white, [(2.50,43.62),(2.50,45.77),(2.52,STAGE2)])]
    skin(node, bands, xy, flatten=True)
    # Annular heat shield and a closed thrust bulkhead above the engine.
    L.lathe(node, m["light_panels"], [(1.55,0),(2.385,0)], STEPS, xy)
    L.lathe(node, m["access_panels"], [(1.55,3.98),(1.55,0)], 48, xy)
    L.cylinder(node, m["access_panels"], 1.55, 3.98, 4.12, 48, xy)
    for i in range(10):
        a = angle + tau*i/10
        panel(node, m["light_panels"], a, 3.35, .39, 3.0, 2.458, xy)
        panel(node, m["access_panels"], a+.043, 5.68, .24, .43, 2.498, xy, .038)
    # Long raceway and separate tapered equipment cover on the upper bay.
    raceway(node, m["light_panels"], angle, xy,
            [(7.25,.34,2.52),(8.05,.49,2.64),(30.93,.49,2.64),(32.20,.36,2.53)])
    raceway(node, white, angle, xy,
            [(33.15,.43,2.53),(34.0,.57,2.66),(42.50,.57,2.66),(43.59,.34,2.53)])
    for z in (9.0, 14.4, 20.1, 25.8, 31.0, 35.0, 40.8):
        panel(node, m["access_panels"], angle, z, .36, .048, 2.65, xy, .035)
    for a in (angle+1.15,angle-1.15):
        panel(node, m["access_panels"], a, 34.1, .36, .68, 2.50, xy)
        panel(node, m["dark_markings"], a, 34.20, .15, .055, 2.526, xy, .015)
    rs68(engine, m, xy)


def connections(node, m, xy, sign):
    """Booster-side fittings travel with their own core at separation."""
    unit = AXIS*sign
    across = Vector((-AXIS.y, AXIS.x, 0))
    for z, span in ((4.85,.58), (43.48,.39)):
        for side in (-1, 1):
            outboard = Vector((*xy, z)) - unit*2.34 + across*(side*span)
            inboard = unit*2.37 + across*(side*span) + Vector((0,0,z+.10))
            L.beam(node, m["bare_stainless"], inboard, outboard, .18, .23)
            L.plate(node, m["access_panels"], outboard + unit*.09, (.31,.43,.50), pi/4)
            q = outboard + across*(side*.16) + Vector((0,0,.26))
            L.beam(node, m["access_panels"], q, inboard, .11)
    for side in (-1, 1):
        a = pi/4 + (pi if sign > 0 else 0) + side*.42
        panel(node, m["light_panels"], a, 43.82, .33, .58, 2.51, xy, .09)


def upper_stages(root, m, first):
    # Blank off the well below the RL10 nozzle, and close the interstage rim.
    L.lathe(first, m["access_panels"], [(0,42.92),(1.16,42.92),(2.14,43.26),
                                      (2.38,43.76),(2.38,STAGE2-.025),(2.52,STAGE2)],
            STEPS, smooth=False)
    second = L.node("stage2", (0,0,STAGE2), root)
    engine = L.node("engine_s1_0", (0,0,SECOND_EXIT), second)
    nozzle(engine, m, (0,0), SECOND_EXIT, .95, 2.57)
    L.lathe(engine, m["bare_stainless"], [(.27,45.90),(.43,46.08),(.40,46.58),
                                         (.57,46.65)], 24, caps=True)
    for side in (-1,1):
        L.tube(engine, m["bare_stainless"], (.36,side*.26,46.18), (.81,side*.42,46.64), .10, 12)
    sec_bands = [
        (m["white_paint"], [(2.52,STAGE2),(2.524,46.76),(2.524,50.88)]),
        (m["light_panels"], [(2.524,50.88),(2.53,51.01),(2.53,51.18)]),
        (m["white_paint"], [(2.53,51.18),(2.539,52.44)]),
        (m["access_panels"], [(2.539,52.44),(2.55,52.54),(FAIRING_R,SEAT)]),
    ]
    skin(second, sec_bands, cap_bottom=True)
    L.lathe(second, m["bare_stainless"], [(FAIRING_R,SEAT),(2.37,SEAT-.003),
                                         (0,SEAT-.015)], STEPS, smooth=False)
    L.lathe(second, m["light_panels"], [(1.76,SEAT-.014),(1.72,53.13),(1.19,53.52),
                                       (.98,STAGE3)], 48)
    L.lathe(second, m["access_panels"], [(.98,STAGE3),(.61,STAGE3),
                                         (.61,53.44),(0,53.44)], 48, smooth=False)
    for a in (2.12, 3.85, 5.02):
        panel(second, m["light_panels"], a, 50.0, .48, .72, 2.526)
        panel(second, m["bare_stainless"], a, 49.80, .26, .13, 2.55, depth=.016)
    third = L.node("stage3", (0,0,STAGE3), root)
    third_engine = L.node("engine_s2_0", (0,0,THIRD_EXIT), third)
    nozzle(third_engine, m, (0,0), THIRD_EXIT, .315, .89, ablative=True)
    L.lathe(third, m["bare_stainless"], [(0,STAGE3),(.91,STAGE3),(.92,54.52),
                                        (.72,54.89),(.71,55.07)], 48)
    L.lathe(third, m["dark_markings"], [(.22,54.70),(.52,54.87),(.63,55.12),
                                        (.63,56.42),(.54,56.73),(.24,56.90),(0,56.93)], 48)
    for z in (55.08,56.45):
        L.lathe(third, m["bare_stainless"], [(.642,z),(.642,z+.075)], 48)
    L.lathe(third, m["light_panels"], [(.59,56.50),(.69,56.69),(.84,57.19),
                                       (.85,57.33),(.81,57.52)], 48, caps=True)
    L.lathe(third, m["bare_stainless"], [(.54,57.52),(.54,57.68),(.69,58.39),
                                        (.70,58.54),(.83,58.66),(.83,PAYLOAD)], 48, caps=True)
    for k in range(8):
        angle = tau*k/8
        L.beam(third, m["bare_stainless"], point(.88,angle,54.51),
               point(.68,angle,55.22), .065)
        L.beam(third, m["access_panels"], point(.67,angle,57.55),
               point(.80,angle,58.71), .065)
    L.node("payload", (0,0,PAYLOAD), root)


# Straight strokes for the small US roll-out marking, laid against the shell.
LETTERS = {
    "U": [(0,1,0,0),(0,0,1,0),(1,0,1,1)],
    "N": [(0,0,0,1),(0,1,1,0),(1,0,1,1)],
    "I": [(.5,0,.5,1),(0,0,1,0),(0,1,1,1)],
    "T": [(.5,0,.5,1),(0,1,1,1)],
    "E": [(0,0,0,1),(0,0,1,0),(0,.5,.8,.5),(0,1,1,1)],
    "D": [(0,0,0,1),(0,0,.72,0),(.72,0,1,.25),(1,.25,1,.75),
          (1,.75,.72,1),(.72,1,0,1)],
    "S": [(0,1,1,1),(0,1,0,.5),(0,.5,1,.5),(1,.5,1,0),(1,0,0,0)],
    "A": [(0,0,.5,1),(.5,1,1,0),(.2,.43,.8,.43)],
}


def markings(node, m):
    direction = -pi/4
    for i, char in enumerate("UNITED STATES"):
        if char == " ":
            continue
        for x0,y0,x1,y1 in LETTERS[char]:
            points = [point(FAIRING_R+.007, direction+(.096*(i-6)+.070*x)/FAIRING_R,
                            55.63+.145*y) for x,y in ((x0,y0),(x1,y1))]
            L.tube(node, m["dark_markings"], *points, .008, 6)
    for i in range(7):
        panel(node, m["flag_red"], direction, 55.91+i*.046, .66, .022, FAIRING_R+.006, depth=.012)
    panel(node, m["flag_blue"], direction-.074, 56.10, .285, .178, FAIRING_R+.013, depth=.014)


def fairings(root, m):
    contour = [(FAIRING_R,SEAT), (FAIRING_R,53.23),(FAIRING_R,60.74),
               (FAIRING_R,61.89),(FAIRING_R,65.97),(2.53,66.65),(2.31,67.62),
               (2.03,68.65),(1.66,69.63),(1.23,70.56),(.81,71.29),
               (.57,71.61),(.38,71.86),(.21,71.97),(0,TIP)]
    liner = [(r-.12,z) for r,z in contour[:-2]]+[(.12,71.80),(0,71.84)]
    articulation = {}
    for label, sign in (("L", 1), ("R", -1)):
        name = f"fairing_{label}"
        half = L.node(name, (sign*FAIRING_R,0,SEAT), root)
        start = -pi/2 if sign > 0 else pi/2
        gap = .00045
        arc = dict(start=start+gap, sweep=pi-2*gap)
        for mat, section in ((m["light_panels"],contour[:2]),
                             (m["white_paint"],contour[1:13]),
                             (m["dark_markings"],contour[12:])):
            L.lathe(half, mat, section, STEPS//2, **arc)
        L.lathe(half, m["acoustic_blanket"], liner[::-1], STEPS//2, **arc)
        L.lathe(half, m["bare_stainless"], [liner[0],contour[0]], STEPS//2, **arc)
        for i,a in enumerate((arc["start"],arc["start"]+arc["sweep"])):
            points = [point(r,a,z) for r,z in contour+liner]
            n = len(contour)
            quads = [(j,j+1,n+j+1,n+j) for j in range(n-1)]
            L.mesh(half, m["light_panels"], points, quads if i == 0 else [q[::-1] for q in quads])
        a = start+pi*.32
        panel(half, m["light_panels"], a, 57.58, .49, .84, FAIRING_R-.001)
        panel(half, m["access_panels"], a, 57.27, .26, .12, FAIRING_R+.023, depth=.021)
        if sign > 0:
            markings(half, m)
        articulation[name] = dict(axis=[0,0,-sign], closed_deg=0, release_deg=71.6197,
                                  outward_direction=[sign,0,0], pivot_gltf_m=[sign*FAIRING_R,SEAT,0])
    return articulation


def main():
    if STOP.exists():
        raise SystemExit(f"STOP exists: {STOP}")
    L.reset()
    m = palette()
    root = L.node("Delta_IV_Heavy")
    first = L.node("stage1", parent=root)
    core_engine = L.node("engine_s0_0", parent=first)
    cbc(first, core_engine, m, (0,0), angle=-pi/4)
    for k,sign in enumerate((1,-1)):
        xy = (sign*BO, sign*BO)
        booster = L.node(f"booster_{k}", (*xy,0), root)
        L.node(f"attach_booster_{k}", (*xy,31.5), booster)
        engine = L.node(f"engine_booster_{k}", (*xy,CORE_EXIT), booster)
        cbc(booster, engine, m, xy, booster=True, angle=-pi/4 if sign > 0 else 3*pi/4)
        connections(booster, m, xy, sign)
    upper_stages(root, m, first)
    articulation = fairings(root, m)
    if STOP.exists():
        raise SystemExit(f"STOP exists: {STOP}")
    L.export(
        OUT, asset="Delta IV Heavy, Parker Solar Probe (2018)", references=REFERENCES,
        reference_dimensions_m=dict(
            launch_datum_to_tip=TIP, nozzle_exit=CORE_EXIT, physical_span=TIP-CORE_EXIT,
            cbc_diameter=5., booster_0_xz=[BO,-BO], booster_1_xz=[-BO,BO],
            engine_bay_top=7.11, cbc_white_centerbody=[32.20,36.98],
            orange_forward_tank_top=43.62, booster_nose_tip=50.15,
            cbc_dcss_joint=STAGE2, dcss_tank_diameter_nominal=5.,
            fairing_base=SEAT, fairing_length=19.098, fairing_diameter=5.131,
            fairing_inner_barrel_radius=FAIRING_R-.12, stage3_origin=STAGE3,
            payload_mount=PAYLOAD),
        articulation=articulation,
        reference_photos=["docs/codex/chronicle-models/handoff/photos/rk_delta4h.jpg"],
        notes=[
            "Parker flew in the 62.7-ft two-piece composite fairing, with a 5-m DCSS and a Star 48BV inside the fairing.",
            "Mount the existing parker_solar_probe.glb in its launch pose on the empty payload anchor. The probe is a separate app asset.",
            "White engine shrouds, centerbody bands and booster noses follow the supplied daylight photographs. The large US marking is modeled with simple strokes. Mission and agency logos are omitted.",
            "Estimated: paint transitions behind the launch table, panel and raceway dimensions and back-side azimuths, attachment and thrust structure, simplified engine plumbing and bells, hidden DCSS/Star 48BV adapters and payload mount height, local seams and inner liner near the fairing tip.",
            "Core and booster shell faces are locally flattened by up to 33 mm along the legacy three-core centerline to clear each other without shifting their origins.",
            "The 72 m is measured from the stage1 datum. All three nozzle lips are 0.14 m beneath it to fit SLC-37B.",
        ],
    )


if __name__ == "__main__":
    main()

