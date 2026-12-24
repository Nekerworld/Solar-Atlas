"""Build and review the Viking, Phoenix and InSight entry assemblies in Blender."""
import json
from itertools import combinations
from math import cos, pi, radians, sin, sqrt, tan, tau
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


OUTPUT = L.ASSETS / "library/mars_edl"
KEYS = ("viking", "phoenix", "insight")
VIKING = [
    "https://science.nasa.gov/wp-content/uploads/2023/09/viking-encounter-press-kit.pdf#page=97",
    "https://ntrs.nasa.gov/api/citations/19750002913",
    "https://ntrs.nasa.gov/api/citations/19750013235/downloads/19750013235.pdf#page=40",
]
PHOENIX = [
    "https://ntrs.nasa.gov/api/citations/20080033126/downloads/20080033126.pdf",
    "https://www.jpl.nasa.gov/news/press_kits/phoenix-launch-presskit.pdf#page=31",
    "https://science.nasa.gov/photojournal/preparing-the-phoenix-lander-for-mars/",
    "https://science.nasa.gov/photojournal/testing-phoenix-mars-lander-parachute-in-idaho/",
]
INSIGHT = [
    "https://ntrs.nasa.gov/citations/20200002812",
    "https://www.jpl.nasa.gov/news/press_kits/insight/landing/mission/spacecraft/",
    "https://www.jpl.nasa.gov/news/press_kits/insight/landing/facts/",
    "https://science.nasa.gov/resource/nasas-insight-lander-in-spacecrafts-back-shell/",
    "https://science.nasa.gov/photojournal/lowering-insights-cruise-stage-onto-back-shell/",
    "https://science.nasa.gov/photojournal/parachute-testing-for-nasas-insight-mission/",
]


def materials():
    return {
        "tps": L.pbr("ablator_brown", "9a7057", .02, .91),
        "viking_tps": L.pbr("ablator_charcoal", "494440", .03, .85),
        "liner": L.pbr("dark_liner", "272930", .08, .79),
        "metal": L.pbr("brushed_aluminum", "aeb4bd", .66, .32),
        "rim": L.pbr("rim_alloy", "747d89", .56, .42),
        "white": L.pbr("off_white_coating", "dedbd4", .07, .68),
        "cloth": L.pbr("cream_cloth", "ded5bf", .0, .95),
        "orange": L.pbr("orange_cloth", "e77537", .0, .91),
        "pale_orange": L.pbr("oxide_cloth", "b96948", .0, .95),
        "webbing": L.pbr("webbing", "b5ada0", .0, .89),
        "gold": L.pbr("gold_blanket", "bb822e", .63, .37),
        "gold_light": L.pbr("gold_seams", "d8ae56", .48, .42),
        "silver": L.pbr("silver_blanket", "bfc4c9", .56, .44),
        "blue": L.pbr("solar_cells", "253756", .34, .32),
        "blue_alt": L.pbr("solar_cells_alt", "304367", .32, .32),
    }


def polar(a, r, z, offset=0):
    return (r * cos(a) - offset * sin(a), r * sin(a) + offset * cos(a), z)


def profile_height(profile, r):
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if min(r0, r1) <= r <= max(r0, r1) and r0 != r1:
            return z0 + (z1 - z0) * (r - r0) / (r1 - r0)
    raise ValueError(r)


def heatshield(m, radius, seam, viking=False, insight=False):
    node = L.node("heatshield", (0, 0, seam))
    slope = tan(radians(20))
    shoulder = (.94 * radius, seam - .052)
    tangent = (shoulder[0]*slope - shoulder[1]) / (slope - tan(radians(10)))
    sphere = tangent / sin(radians(20))
    nose = [(r, sphere-sqrt(sphere**2-r**2)) for r in (0,tangent/3,2*tangent/3,tangent)]
    profile = [*nose, shoulder, (.985 * radius, seam - .028),
               (radius, seam - .008), (radius, seam)]
    thickness = .062 if insight else .034
    inner = [(r, z + thickness) for r, z in profile[:-3]]
    inner += [(.933 * radius, seam - .048 + thickness), (.976 * radius, seam)]
    if insight:
        inner[-2] = (.915 * radius, seam - .007)
    steps = 48 if viking else 96
    L.lathe(node, m["viking_tps" if viking else "tps"], profile[:-2], steps)
    L.lathe(node, m["rim"], profile[-3:], steps)
    L.lathe(node, m["metal" if viking else "liner"], inner[::-1], steps)
    # The separation faces remain open at the shared rim so they cannot z-fight.
    if viking:
        for i in range(24):
            r = .16 + i * .063
            z = profile_height(inner, r)
            L.lathe(node, m["rim"], [(r+.008, z+.002), (r-.008, z+.011)], 36)
        for i in range(16):
            a = tau * i / 16
            rs = (.20, tangent, .96 * radius)
            for r0, r1 in zip(rs, rs[1:]):
                L.beam(node, m["metal"], polar(a, r0, profile_height(inner, r0) + .014),
                       polar(a, r1, profile_height(inner, r1) + .014), .021, .016)
        L.cylinder(node, m["rim"], .163, .030, .079, 40)
        L.lathe(node, m["metal"], [(.166, .077), (.151, .093), (.133, .093)], 40)
    return node


def backshell(m, radius, seam, crown, viking=False, insight=False):
    node = L.node("backshell", (0, 0, seam))
    shoulder = seam + (.10 if viking else .108)
    mortar_r = .19 if viking else .165
    # The two cone slopes terminate at the cylindrical parachute canister.
    exterior = [(radius, seam), (radius, seam + .027),
                (radius * .975, shoulder), (radius * .61, seam + .62 * (crown-seam)),
                (mortar_r + .064, crown - .122), (mortar_r + .020, crown - .084)]
    liner = [(radius * .976, seam), (radius * .955, shoulder - .022),
             (radius * .598, exterior[3][1] - .045),
             (mortar_r + .024, crown - .164), (0, crown - .131)]
    steps = 48 if viking else 96
    L.lathe(node, m["rim"], exterior[:2], steps)
    L.lathe(node, m["silver" if insight else "white"], exterior[1:], steps)
    L.lathe(node, m["liner"], liner[::-1], steps)
    L.lathe(node, m["rim"], [exterior[-1], (mortar_r + .02, crown - .022),
                              (mortar_r, crown - .022), (mortar_r, crown - .084)], 64)
    L.cylinder(node, m["liner"], mortar_r - .004, crown - .071, crown, 48)
    L.node("attach_chute", (0, 0, crown), node)
    for i in range(8):
        a = i * tau / 8 + pi / 8
        r = radius * .82
        z = profile_height(exterior, r)
        L.plate(node, m["rim"], polar(a, r, z + .012), (.10, .042, .035), a)
    if viking:
        for i in range(4):
            a = i * tau / 4
            for j in (-1, 0, 1):
                L.tube(node, m["rim"], polar(a, 1.59, seam + .161, j*.085),
                       polar(a, 1.72, seam + .184, j*.092), .031, 6)
                L.tube(node, m["liner"], polar(a, 1.709, seam + .183, j*.092),
                       polar(a, 1.723, seam + .184, j*.092), .021, 6)
    else:
        # Segmented thermal blankets follow the cone without crossing the rim.
        base = 1.235 if insight else 1.15
        top = .84 if insight else .93
        for i in range(6):
            a = tau * i / 6
            cover = [(r, profile_height(exterior, r) + .006) for r in (base, top)]
            L.lathe(node, m["gold" if insight else "silver"], cover, 10,
                    start=a - .30, sweep=.60)
        # Mounting collar members belong to the cruise stage. Seats stop at its plane.
        for i in range(4):
            a = pi / 4 + tau * i / 4
            L.beam(node, m["rim"], polar(a, .475, profile_height(exterior, .475)),
                   polar(a, .417, crown - .049), .060)
            L.cylinder(node, m["rim"], .053, crown - .044, crown, 16,
                       xy=polar(a, .417, crown)[:2])
    return node


def bioshield(m):
    seam = .575
    floor = -.165
    cap = L.node("bioshield_cap", (0, 0, seam))
    base = L.node("bioshield_base", (0, 0, seam))
    dome = [(1.85, seam), (1.85, .613), (1.79, .720), (1.69, .883),
            (1.54, 1.065), (1.32, 1.266), (1.07, 1.453),
            (.80, 1.584), (.53, 1.678), (.275, 1.712)]
    L.lathe(cap, m["rim"], dome[:2], 48)
    L.lathe(cap, m["white"], dome[1:], 48)
    L.lathe(cap, m["silver"], [(r - .024, z - .018 if z > .65 else z)
                                for r, z in dome[::-1]], 48)
    L.lathe(cap, m["rim"], [dome[-1], (.265, 1.735), (.214, 1.735), (.205, 1.697)], 48)
    L.cylinder(cap, m["silver"], .202, 1.691, 1.735, 48)
    # Raised cap stay strips and small relief fitting.
    for a in (0.22, 2.32, 4.42):
        L.lathe(cap, m["silver"], [(r + .003, z + .004) for r, z in dome[1:]], 2,
                start=a, sweep=.022)
    L.cylinder(cap, m["rim"], .047, 1.71, 1.734, 16, xy=(.134, .028))
    for ring, mat in ((1, m["rim"]), (.89, m["liner"])):
        points = [polar(-.98, 1.658, profile_height(dome, 1.658)+.009)]
        for i in range(32):
            a = i*tau/32
            r = 1.658 + .137*ring*sin(a)
            points.append(polar(-.98+.088*ring*cos(a), r, profile_height(dome,r)+.009
                                + (.002 if ring < 1 else 0)))
        L.mesh(cap, mat, points, [(0,1+(i+1)%32,1+i) for i in range(32)])
    bowl = [(0, floor), (.47, floor), (.78, -.139), (1.17, -.026),
            (1.49, .125), (1.70, .306), (1.83, .505), (1.85, .549), (1.85, seam)]
    L.lathe(base, m["silver"], bowl[:-1], 48)
    L.lathe(base, m["rim"], bowl[-2:], 48)
    L.lathe(base, m["liner"], [(r * .987, z + .026 if z < .54 else z)
                                 for r, z in bowl[::-1]], 48)
    L.node("attach_orbiter", (0, 0, floor-.002), base)
    for i in range(12):
        a = i * tau / 12
        L.plate(base, m["rim"], polar(a, 1.850, .546), (.065, .074, .046), a)
        L.plate(cap, m["metal"], polar(a, 1.848, .594), (.056, .047, .026), a)
        L.lathe(base, m["rim"], [(r + .008, z - .010) for r, z in bowl[2:-2]],
                2, start=a - .015, sweep=.030)
    # Ejector seats reach the underside of the forebody within its flat nose.
    for i in range(3):
        a = i * tau / 3
        L.cylinder(base, m["rim"], .058, floor + .024, -.009, 16, xy=polar(a, .23, 0)[:2])
        L.cylinder(base, m["metal"], .042, -.009, -.001, 16, xy=polar(a, .23, 0)[:2])


def tank(owner, material, center, axes):
    transform = Matrix.Translation(center) @ Matrix.Diagonal((*axes, 1))
    profile = [(cos(a * pi / 8), sin(a * pi / 8)) for a in range(-4, 5)]
    profile[0], profile[-1] = (0, -1), (0, 1)
    L.lathe(owner, material, profile, 20, transform=transform)


def lander(m, variant, attach, radius):
    viking = variant == "viking"
    insight = variant == "insight"
    node = L.node("lander_stowed", (0, 0, attach))
    mat = m["silver" if viking else "gold"]
    h = .235 if viking else .212
    L.lathe(node, mat, [(radius*.71, attach + .036), (radius*.96, attach + .091),
                        (radius, attach+h-.042), (radius, attach+h)],
            6, caps=True, smooth=False, start=pi/6)
    L.lathe(node, m["metal"], [(radius*.994, attach+h), (radius*.994, attach+h+.021)],
            6, start=pi/6, caps=True)
    for i in range(2):
        a = pi * i + .23
        p = polar(a, radius*(.49 if viking else .76), attach+(h+.107 if viking else -.037))
        tank(node, m["silver"], p, (radius*.222, radius*.219, .130 if viking else .114))
        L.lathe(node, m["rim"], [(radius*.205, p[2]-.028), (radius*.222, p[2]-.016),
                                 (radius*.222, p[2]+.016), (radius*.205, p[2]+.028)],
                24, xy=p[:2])
        line = [polar(a, radius*.59, p[2]-.087, .07), polar(a, radius*.61, p[2]-.083, .16),
                polar(a, radius*.66, attach+.022, .22), polar(a, radius*.76, attach+.086, .18)]
        for first, last in zip(line, line[1:]):
            L.tube(node, m["gold_light"], first, last, .014)
    L.plate(node, m["gold"] if viking else m["silver"], (0, .06, attach+h+.071),
            (radius*.51, radius*.40, .116))
    L.plate(node, m["rim"], (0, -.23, attach+h+.063), (radius*.52, .17, .095))
    if viking:
        for x in (-.40, .40):
            L.cylinder(node, m["rim"], .096, attach+h+.024, attach+h+.197, 16, xy=(x, -.37))
            L.cylinder(node, m["metal"], .108, attach+h+.197, attach+h+.214, 16, xy=(x, -.37))
    else:
        for i in range(2):
            a = pi * i + pi / 2
            r = radius * .88
            # Thin circular fan packets and their metal carrier rails.
            L.plate(node, m["rim"], polar(a, r, attach+h-.022), (.059, radius*.81, .129), a)
            for j in range(7):
                L.plate(node, m["blue"], polar(a, r + .036, attach+h-.064+j*.011),
                        (.024, radius*.73, .008), a)
        L.cylinder(node, m["silver"], .115, attach+h+.017, attach+h+.094, 24, xy=(.27, .26))
        if insight:
            L.cylinder(node, m["white"], .19, attach+h+.023, attach+h+.082, 32, xy=(-.19, -.30))
        # The photo shows the equipment face toward the removed heatshield.
        L.plate(node, m["silver"], (.16,.18,attach-.005), (.29,.235,.137), .20)
        L.plate(node, m["gold_light"], (-.18,-.17,attach-.009), (.24,.185,.129), -.22)
        for a in (pi/2, 3*pi/2):
            L.tube(node, m["liner"], polar(a,.17,attach-.083,-.11),
                   polar(a,.43,attach-.063,-.11), .046, 16)
            L.tube(node, m["metal"], polar(a,.20,attach-.080,-.11),
                   polar(a,.224,attach-.078,-.11), .050, 16)
            for offset, material in ((.055,m["gold_light"]),(.079,m["rim"])):
                cable = [polar(a,.20,attach-.052,offset), polar(a,.34,attach-.115,offset),
                         polar(a,.47,attach-.090,offset+.049), polar(a,.54,attach-.043,offset+.082)]
                for first,last in zip(cable,cable[1:]):
                    L.tube(node, material, first, last, .009)
    for i in range(3):
        a = tau * i / 3 + pi / 6
        # Radial shoes clear the backshell supports in the axial release direction.
        dock = a + pi/3
        L.plate(node, m["rim"], polar(dock, radius+.043, attach+.024),
                (.192,.105,.068), dock)
        L.cylinder(node, m["rim"], .083, attach+.082, attach+.106, 16,
                   xy=polar(a, radius*.87, attach)[:2])
        joint = polar(a, radius*.94, attach+.142, radius*.13)
        fork = polar(a, radius*.965, attach+.183, -radius*.20)
        L.tube(node, m["metal"], joint, fork, .035, 10)
        L.tube(node, m["metal"], polar(a, radius*.85, attach+.098, radius*.13), fork, .020)
        L.tube(node, m["rim"], fork, polar(a, radius*.94, attach+.112, -radius*.39), .032)
        L.lathe(node, m["metal"], [(.116, attach+.073), (.117, attach+.084),
                                    (.081, attach+.107)], 20,
                xy=polar(a, radius*.90, attach, -radius*.39)[:2], caps=True)
    return node


def support_lander(shell, m, attach, radius, seam, shell_radius):
    for i in range(3):
        a = tau * i / 3 + pi / 2
        inner = radius+.140
        outer = shell_radius*.951
        L.plate(shell, m["metal"], polar(a,(inner+outer)/2,attach+.024),
                (outer-inner,.095,.061), a)
        L.beam(shell, m["rim"], polar(a, outer-.009, attach+.043),
               polar(a, shell_radius*.911, seam+.13), .045)


def cruise(m, crown, insight):
    node = L.node("cruise_stage", (0, 0, crown))
    hub = .475 if insight else .53
    height = .191 if insight else .25
    L.lathe(node, m["silver" if insight else "gold"],
            [(hub, crown+.001), (hub, crown + height), (hub-.075, crown+height),
             (hub-.075, crown+.001), (hub, crown+.001)], 64)
    L.lathe(node, m["rim"], [(hub+.003, crown+.063), (hub+.003, crown+.112),
                              (hub, crown+.112)], 64)
    for i in range(4):
        a = pi/4 + tau * i / 4
        L.cylinder(node, m["metal"], .053, crown+.001, crown+.071, 16, xy=polar(a, .417, crown)[:2])
        L.plate(node, m["silver"], polar(a, .416, crown+height+.012), (.091,.147,.025), a)
    width = 3.40 if insight else 3.744
    for i in range(2):
        a = i * pi
        start = hub + (.095 if insight else .046)
        end = width / 2
        z = crown + height - .032
        half = .315 if insight else .417
        outline = [(start, -half), (end-.16, -half), (end, -half+.16),
                   (end, half-.16), (end-.16, half), (start, half)]
        if insight:
            outline = [(start, -half), (end, -half), (end, half), (start, half)]
        L.mesh(node, m["rim"], [polar(a,x,z+dz,y) for dz in (-.012,.012) for x,y in outline],
               [tuple(range(len(outline)-1,-1,-1)), tuple(range(len(outline),2*len(outline)))]
               + [(j,(j+1)%len(outline),(j+1)%len(outline)+len(outline),j+len(outline))
                  for j in range(len(outline))])
        for shift in (-.175, .175):
            L.beam(node, m["metal"], polar(a, hub-.018, z-.015, shift),
                   polar(a, start+.064, z-.015, shift), .039)
        cols, rows = (12, 6) if insight else (13, 8)
        dx, dy = (end-start-.054)/cols, (2*half-.045)/rows
        for col in range(cols):
            x = start+.027+dx*(col+.5)
            for row in range(rows):
                y = -half+.0225+dy*(row+.5)
                if not insight and x+abs(y)+(dx+dy)/2 > end+half-.166:
                    continue
                L.plate(node, m["blue_alt" if (col+row)%7 == 0 else "blue"],
                        polar(a, x, z+.0135, y), (dx-.006, dy-.005, .003), a)
    for a in (pi/2, 3*pi/2):
        L.plate(node, m["gold" if insight else "silver"], polar(a, hub+.024, crown+.145),
                (.116, .156, .119), a)
        for offset in (-.039,.039):
            L.tube(node, m["rim"], polar(a, hub+.069, crown+.139, offset),
                   polar(a, hub+.113, crown+.139, offset), .022, 10)
    L.tube(node, m["metal"], (.21,-.37,crown+height), (.25,-.44,crown+height+.125), .011)
    L.cylinder(node, m["white"], .041, crown+height+.121, crown+height+.148, 18, xy=(.25,-.44))


def parachute(m, variant, attach):
    root = L.node("chute", (0, 0, attach))
    bridle = L.node("bridle", (0, 0, attach), root)
    viking = variant == "viking"
    count = 48 if viking else 24
    slices = 2 if viking else 3
    radius = 5.87 if viking else 4.35
    cord = 27.4 if viking else 14.0
    hem = attach + (cord**2 - radius**2)**.5
    for i in range(count):
        a0, a1 = i*tau/count, (i+1)*tau/count
        if variant == "insight":
            disc = m["orange" if i % 2 == 0 else "cloth"]
            band = disc
        elif variant == "phoenix":
            disc = m["pale_orange" if i % 4 in (0,1) else "cloth"]
            band = m["cloth"]
        else:
            disc = band = m["cloth"]
        for mat, profile in (
            (band, [(radius*.985, hem), (radius, hem+radius*.13),
                    (radius*.992, hem+radius*.27)]),
            (disc, [(radius*.970, hem+radius*.345), (radius*.897, hem+radius*.505),
                    (radius*.771, hem+radius*.64), (radius*.593, hem+radius*.733),
                    (radius*.359, hem+radius*.795), (radius*.071, hem+radius*.829)]),
        ):
            points = [polar(a0+(a1-a0)*j/slices, r*(1+.007*sin(pi*j/slices)), z)
                      for r,z in profile for j in range(slices+1)]
            faces = [(k,k+1,k+slices+2,k+slices+1) for k in range((slices+1)*(len(profile)-1))
                     if k%(slices+1) != slices]
            L.mesh(root, mat, points, faces, smooth=True)
        L.tube(bridle, m["webbing"], (0,0,attach), polar(a0,radius*.985,hem), .006, 4)
        L.tube(bridle, m["webbing"], polar(a0,radius*.985,hem),
               polar(a0,radius*.970,hem+radius*.345), .008, 4)


def hide_exported_chute(path):
    data = path.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = L.glb(path)
    root = next(i for i in doc["scenes"][doc["scene"]]["nodes"] if doc["nodes"][i]["name"] == "chute")
    doc["nodes"][root]["scale"] = [0, 0, 0]
    payload = json.dumps(doc, separators=(",", ":")).encode("utf8")
    payload += b" " * (-len(payload) % 4)
    binary = data[20+size:]
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20+len(payload)+len(binary),
                                 len(payload), b"JSON") + payload + binary)


def build(variant):
    L.reset()
    m = materials()
    viking, insight = variant == "viking", variant == "insight"
    seam, crown = (.536, 1.566) if viking else (.43, 1.46)
    radius = 1.75 if viking else 1.325
    deck = 1.29 if viking else .78 if insight else .75
    mount = .584 if viking else .508
    heatshield(m, radius, seam, viking, insight)
    rear = backshell(m, radius, seam, crown, viking, insight)
    support_lander(rear, m, mount, deck, seam, radius)
    lander(m, variant, mount, deck)
    if viking:
        bioshield(m)
    else:
        cruise(m, crown, insight)
    parachute(m, variant, crown)

    path = OUTPUT / f"{variant}_edl.glb"
    dimensions = dict(aeroshell_diameter=2*radius, sphere_cone_half_angle_deg=70,
                      aeroshell_rim_y=seam, backshell_crown_y=crown,
                      lander_mount_y=mount, lander_deck_diameter=2*deck,
                      chute_nominal_diameter=(16.15 if viking else 11.73),
                      chute_inflated_outer_diameter_approx=(11.74 if viking else 8.7),
                      suspension_length_approx=(27.4 if viking else 14))
    if viking:
        dimensions.update(bioshield_diameter=3.70, bioshield_height=1.90, mortar_diameter=.38)
    else:
        dimensions.update(cruise_span=3.40 if insight else 3.744,
                          cruise_hub_diameter=.95 if insight else 1.06)
    approximations = {
        "viking": {
            "bioshield": "Estimated coat, stay strips, latches and adapter/ejector geometry. Cap profile follows supplied section; seam and lower adapter height are estimated.",
            "entry": "Estimated backshell silhouette and RCS fairing details. The reinforcement pattern is based on the supplied inside view; exact count, spacing and materials are estimated.",
            "lander_stowed": "Estimated equipment, folded leg linkage shape and attachment shoes. The deck circumradius matches the existing lander; switch meshes at release.",
            "chute": "Estimated plain light cloth for flight, along with inflated profile, projected diameter and vent/slot sizes. The 48 gores and 27.4 m lines use the BLDT test reference.",
        },
        "phoenix": {
            "entry": "Estimated blanket boundaries, mount hardware and shell thickness. Clearances suit the flight envelope recorded from the existing assets.",
            "cruise_stage": "Estimated hub, underside and solar-cell layout. Width 3.744 m matches the existing cruise asset; launch press kit gives 3.6 m.",
            "lander_stowed": "Estimated folded leg and array packing, tank geometry and instrument locations from visible side of the supplied photo. Swap to the existing lander for deployment.",
            "chute": "Estimated orange/off-white flight layout and plain band, projected diameter, cord length, gore count, vent and slot dimensions.",
        },
        "insight": {
            "entry": "Estimated gold blanket boundaries, mount hardware and heatshield thickness. Heatshield liner is thicker than Phoenix.",
            "cruise_stage": "Estimated underside and solar-cell layout. Hub and fixed-wing span use mission values.",
            "lander_stowed": "Estimated folded leg and array packing, tank geometry and instrument locations. Swap to the existing lander for deployment.",
            "chute": "Orange and white radial stripes plus separate band follow the supplied wind-tunnel photo. Estimated stripe count, projected diameter, cord length, vent and slot dimensions. Nominal chute size follows Phoenix.",
        },
    }
    L.export(path, asset=f"{'InSight' if insight else variant.title()} entry, descent and landing",
             references={"viking": VIKING, "phoenix": PHOENIX, "insight": INSIGHT}[variant],
             reference_dimensions_m=dimensions,
             articulation={
                 "heatshield": {"axis": [0,-1,0], "mode": "jettison"},
                 "backshell": {"axis": [0,1,0], "mode": "separate_after_heatshield"},
                 "lander_stowed": {"axis": [0,-1,0], "mode": "separate_then_swap_lander"},
                 "chute": {"stowed_scale": [0,0,0], "deployed_scale": [1,1,1]},
                 **({"bioshield_cap": {"axis": [0,1,0], "mode": "jettison"},
                     "bioshield_base": {"axis": [0,-1,0], "mode": "release_with_orbiter"}}
                    if viking else {"cruise_stage": {"axis": [0,1,0], "mode": "jettison"}}),
             },
             notes="Metres, glTF +Y up. Assembled rest pose. Independent chute root, at the attach_chute datum, ships at zero scale and deploys at unit scale. The chute's local zero is the suspension convergence point. The bridle follows chute. The lander's legs and solar wings are baked folded.",
             existing_interfaces={
                 "landed_asset": f"library/{'early_missions/viking_lander' if viking else 'payloads/'+variant}.glb",
                 "landed_ground_y": -.256 if viking else 0,
                 "landed_origin_in_edl_rest_pose_y": mount+.036 if viking else mount+.233-.60,
                 "companion_asset": "library/early_missions/viking_orbiter.glb" if viking else
                                    f"library/payloads/{variant}_cruise.glb",
                 "companion_origin_y": -.167 if viking else 0,
                 "companion_rotation_about_x_deg": 180 if viking else 0,
                 "overlapping_companion_cruise": "replace entire existing cruise asset" if not viking else None,
             },
             supplied_photo_references=["viking_phoenix.jpg"],
             approximations=approximations[variant])
    hide_exported_chute(path)


def world_mesh(root):
    vertices, triangles = [], []
    for obj in (root, *root.children_recursive):
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        triangles.extend(tuple(offset+i for i in f.vertices) for f in obj.data.loop_triangles)
    return vertices, triangles


def collision(mesh_a, mesh_b, shift=0):
    verts, tris = mesh_a
    tree_a = BVHTree.FromPolygons([(v.x,v.y,v.z+shift) for v in verts], tris, all_triangles=True)
    tree_b = BVHTree.FromPolygons(*mesh_b, all_triangles=True)
    return len(tree_a.overlap(tree_b))


def verify_viking_dock(parts):
    before = set(bpy.data.objects)
    pivot = bpy.data.objects["attach_orbiter"].matrix_world.translation.copy()
    asset = L.ASSETS / "library/early_missions/viking_orbiter.glb"
    bpy.ops.import_scene.gltf(filepath=str(asset))
    imported = set(bpy.data.objects) - before
    dock = L.node("orbiter_check")
    for obj in imported:
        if obj.parent is None:
            obj.parent = dock
    dock.matrix_world = Matrix.Translation(pivot) @ Matrix.Rotation(pi, 4, "X")
    bpy.context.view_layer.update()
    companion = world_mesh(dock)
    hits = [(name, count) for name, mesh in parts.items() if (count := collision(companion, mesh))]
    print("ORBITER DOCK", hits)
    assert not hits
    for obj in imported | {dock}:
        bpy.data.objects.remove(obj, do_unlink=True)


def review(folder, render):
    folder.mkdir(parents=True, exist_ok=True)
    for key in KEYS:
        L.reset()
        path = OUTPUT / f"{key}_edl.glb"
        meta = json.loads(path.with_suffix(".SOURCE.json").read_text(encoding="utf8"))
        dims = meta["reference_dimensions_m"]
        bpy.ops.import_scene.gltf(filepath=str(path))
        chute = bpy.data.objects["chute"]
        assert chute.parent is None and tuple(chute.scale) == (0,0,0)
        bridle = bpy.data.objects["bridle"]
        attach = bpy.data.objects["attach_chute"]
        assert bridle.parent == chute and not bridle.location.length
        assert attach.parent.name == "backshell"
        assert (attach.matrix_world.translation-chute.matrix_world.translation).length < 1e-6
        roots = {o.name:o for o in bpy.context.scene.objects if o.parent is None and o != chute}
        parts = {name:world_mesh(o) for name,o in roots.items()}
        positions = [v for v in parts["heatshield"][0]]
        assert abs(2*max(v.x for v in positions)-dims["aeroshell_diameter"]) < 1e-5
        assert abs(min(v.z for v in positions)) < 1e-6
        for name, pivot in meta["nodes_local_gltf_m"].items():
            obj = bpy.data.objects[name]
            assert (obj.parent.name if obj.parent else None) == pivot["parent"]
            assert (obj.location - Vector((pivot["origin"][0],-pivot["origin"][2],
                                           pivot["origin"][1]))).length < 1e-6
        if key == "viking":
            outer = parts["bioshield_base"][0] + parts["bioshield_cap"][0]
            assert abs(max(v.z for v in outer)-min(v.z for v in outer)-dims["bioshield_height"]) < 1e-5
            assert abs(max(v.x for v in outer)-min(v.x for v in outer)-3.70) < .08
            steps = [("bioshield_cap", 1), ("bioshield_base", -1)]
        else:
            assert abs(2*max(v.x for v in parts["cruise_stage"][0])-dims["cruise_span"]) < 1e-5
            steps = [("cruise_stage", 1)]
        steps.extend([("heatshield",-1), ("lander_stowed",-1)])
        assembled_hits = [(a,b,hits) for a,b in combinations(parts,2)
                          if (hits := collision(parts[a],parts[b]))]
        print("ASSEMBLED", key, assembled_hits)
        remaining = parts.copy()
        all_hits = []
        for name, direction in steps:
            moving = remaining.pop(name)
            separation_hits = [
                (other, d, hits) for other, static in remaining.items()
                for d in (.002,.01,.025,.05,.08,.12,.16,.22,.3,.4,.55,.7,.85,1,1.2,1.45,1.7,2,2.4)
                if (hits := collision(moving, static, direction*d))]
            print("SEPARATION", key, name, separation_hits)
            all_hits.extend(separation_hits)
        assert not (assembled_hits or all_hits), f"{key} has intersecting parts"
        if key == "viking":
            verify_viking_dock(parts)
        chute.scale = (1,1,1)
        bpy.context.view_layer.update()
        chute_pts, _ = world_mesh(chute)
        assert min(v.z for v in chute_pts) >= dims["backshell_crown_y"] - .003
        assert max(v.z for v in chute_pts) > dims["backshell_crown_y"] + 10
        if not render:
            continue

        def visible(*names):
            for root in (*roots.values(), chute):
                for child in root.children_recursive:
                    child.hide_render = root.name not in names

        visible(*roots)
        center = (0,0,.78)
        L.render4(folder, {
            f"{key}_front": (center, (0,-6,0), 4.14),
            f"{key}_side": (center, (6,0,0), 4.14),
            f"{key}_top": (center, (0,0,6), 4.14),
            f"{key}_oblique": (center, (4,-6,3), 4.14),
        }, pixels=320)
        if key == "viking":
            visible("heatshield")
            L.render4(folder, {"viking_inside": ((0,0,.22), (0,-.8,6), 3.83)}, pixels=400)
            visible("backshell")
            L.render4(folder, {"viking_entry": ((0,0,1.01), (2,-6,1.7), 3.90)}, pixels=400)
        else:
            visible("lander_stowed", "backshell")
            L.render4(folder, {f"{key}_stowed": ((0,0,.64), (2,-5,-3.6), 2.97)}, pixels=400)
        visible("chute")
        radius = dims["chute_inflated_outer_diameter_approx"]/2
        top = max(v.z for v in chute_pts)
        L.render4(folder, {f"{key}_chute": ((0,0,top-radius*.46),(4,-8,-6), radius*2.23)}, pixels=400)
        L.render4(folder, {f"{key}_chute_full": ((0,0,(top+chute.location.z)/2),
                                                (5,-12,1), (top-chute.location.z)*1.11)}, pixels=400)


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args:
        review(Path(args[0]), render="--check" not in args)
    else:
        for key in KEYS:
            build(key)


if __name__ == "__main__":
    main()
