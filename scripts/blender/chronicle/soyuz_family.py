"""A7 orbital configurations. Run in Blender background mode, optionally -- --review DIR."""

import argparse
from math import atan2, cos, pi, radians, sin, tau
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from _lib import beam, cylinder, lathe, mesh, node, pbr, tube


ISS = L.ASSETS / "library/iss_additional"
DOCK = 5.81000042
MIR_HARDWARE = "https://www.nasa.gov/wp-content/uploads/2023/04/sp-4225.pdf#page=192"
VARIANTS = (
    dict(id="soyuz_tm", baseline="soyuz_ms", path=ISS, mission="Soyuz TM-31",
         length=7.20, diameter=2.70, span=10.70, chord=2.35, leaves=3,
         cloth="383a3b", accent="484a4b", cells=("263651", "304360", "354966"),
         sources=[
             "https://www.nasa.gov/wp-content/uploads/2023/06/expedition11-presskit.pdf#page=18",
             "https://apod.nasa.gov/rjn/apod/ap960928.html",
             "https://www.russianspaceweb.com/iss-soyuz-tm31.html",
         ],
         estimates={
             "blankets": "추정: wrinkle amplitude, seam spacing and exact gray tone for TM-31.",
             "wings": "추정: 2.35 m chord, hinge positions, cell pitch and folded hinge angles.",
             "Kurs and VSK": "추정: dish diameters, mast azimuths and VSK housing contour.",
             "aft and wing details": "추정: radiator band width, engine shield cutout and wingtip antenna layout.",
         }),
    dict(id="progress_m", baseline="progress_ms", path=ISS, mission="Progress M-34",
         length=7.23, diameter=2.72, span=10.60, chord=1.62, leaves=3,
         cloth="59605a", accent="696e63", cells=("302e42", "3c384f", "444359"),
         sources=[
             MIR_HARDWARE,
             "https://www.lib.cas.cz/space.40/1997/014A.HTM",
             "https://www.nasa.gov/history/SP-4225/nasa5/nasa5.htm",
             "https://historycollection.jsc.nasa.gov/history/shuttle-mir/references/documents/mirheritage.pdf#page=119",
         ],
         estimates={
             "cargo and refueling": "추정: GO taper, OKD shell steps, hose route, pale panel and dark cover colors.",
             "wings": "추정: 1.62 m chord, three leaves per wing, folded angles, purple-blue cell tone and grid.",
             "Kurs and TORU": "추정: antenna and camera mounts are based on family hardware; M-34 azimuths and exposed fittings are unverified.",
         }),
    dict(id="soyuz_7k_oks", baseline="soyuz_ms", path=L.ASSETS / "library/payloads",
         mission="Soyuz 11", length=7.48, diameter=2.72, span=9.80, chord=1.92,
         leaves=4, cloth="59674d", accent="748064", cells=("253a50", "355169", "3b596e"),
         sources=[
             "https://commons.wikimedia.org/wiki/File:Soyuz_7KT-OK_drawing.PNG",
             "https://govinfo.library.unt.edu/ota/Ota_4/DATA/1983/8319.PDF#page=20",
             "https://www.nasa.gov/wp-content/uploads/static/history/SP-4408pt1.pdf#page=484",
         ],
         estimates={
             "dimensions": "추정: 7.48 m length, 2.72 m body diameter and 9.80 m span inferred from first-generation Soyuz references.",
             "blankets": "추정: olive orbital and return sections, blanket seam placement and exact radiator coverage.",
             "wings": "추정: outer dihedral, chord, exact gold grid pattern, cell grid and hinge angles.",
             "Igla and VSK": "추정: exact antenna mesh, mount azimuths, periscope housing, probe travel and nozzle details.",
         }),
)


def plate(owner, material, center, size, angles):
    L.plate(owner, material, center, size, Euler(angles).to_matrix())


def polar(angle, radius, height, tangent=0):
    return Vector((radius*cos(angle)-tangent*sin(angle),
                   radius*sin(angle)+tangent*cos(angle), height))


def band(owner, material, radius, height, width, steps=32):
    bottom, top = height-width/2, height+width/2
    lathe(owner, material, [(radius-.022, bottom), (radius, bottom),
                            (radius, top), (radius-.022, top)], steps)


def radial_frame(angle, radius, height):
    return Matrix.Translation(polar(angle, radius, height)) @ (
        Matrix.Rotation(angle+pi/2, 4, 'Z') @ Matrix.Rotation(pi/2, 4, 'X'))


def window(owner, angle, radius, height, size, m):
    frame = radial_frame(angle, radius, height)
    lathe(owner, m["steel"], [(size, 0), (size, .052), (.76*size, .055),
                             (.76*size, .020)], 24, transform=frame)
    lathe(owner, m["glass"], [(0, .026), (.76*size, .026)], 24, transform=frame)
    for index in range(6):
        theta = index*tau/6
        stud = Vector((.87*size*cos(theta), .87*size*sin(theta), .053))
        tube(owner, m["dark"], frame @ stud, frame @ (stud+Vector((0, 0, .009))), .009, 6)


def blanket(owner, profile, m, socket=False):
    """Tailored insulation with narrow piping over the panel joins."""
    if socket:
        _, height = profile[-1]
        shell = [(0, profile[0][1]), *profile, (.145, height),
                 (.145, DOCK-.49), (0, DOCK-.49)]
    else:
        shell = profile
    if m["wrinkled_cloth"]:
        folds = [profile[0]]
        for a, b in zip(profile, profile[1:]):
            if b[1]-a[1] > .26:
                folds.append(((a[0]+b[0])/2, (a[1]+b[1])/2))
            folds.append(b)
        steps = 24
        vertices = []
        for ring, (radius, height) in enumerate(folds):
            for i in range(steps):
                angle = i*tau/steps
                crease = .034*(1+sin(8*angle+.65*sin(2.1*ring)))
                crease *= .58+.42*cos(11*angle+ring*.78)**2
                inset = crease if 0 < ring < len(folds)-1 else 0
                vertices.append(polar(angle, radius-inset, height))
        faces = [(i+steps*j, (i+1)%steps+steps*j, (i+1)%steps+steps*(j+1), i+steps*(j+1))
                 for j in range(len(folds)-1) for i in range(steps)]
        faces.append(tuple(reversed(range(steps))))
        if not socket:
            faces.append(tuple(range(len(vertices)-steps, len(vertices))))
        mesh(owner, m["cloth"], vertices, faces, smooth=True)
        if socket:
            lathe(owner, m["cloth"], shell[-4:], steps)
    else:
        lathe(owner, m["cloth"], shell, 32, caps=not socket)
        for index in range(9):
            angle = (index+.5)*tau/9
            lathe(owner, m["accent"], [(r+.004, z) for r, z in profile[1:-1]], 1,
                  start=angle, sweep=.012)
    for radius, height in (profile[1], profile[-2]):
        band(owner, m["accent"], radius+.011, height, .026)


def handrail(owner, angle, radius, low, high, m):
    points = [polar(angle, radius-.035, low), polar(angle, radius+.065, low+.035),
              polar(angle, radius+.065, high-.035), polar(angle, radius-.035, high)]
    for start, end in zip(points, points[1:]):
        tube(owner, m["steel"], start, end, .019, 6)


def nozzle(owner, center, axis, radius, height, m):
    """Annular nozzle with a dark interior and a closed throat."""
    frame = Matrix.Translation(center) @ Vector(axis).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    steps = 24 if radius > .1 else 6
    lathe(owner, m["engine"], [(.43*radius, 0), (.68*radius, .62*height),
                              (radius, height), (.86*radius, height),
                              (.36*radius, .17*height)], steps, transform=frame)
    lathe(owner, m["dark"], [(.36*radius, .17*height), (0, .17*height)], steps, transform=frame)


def thruster_pod(owner, angle, radius, height, m):
    plate(owner, m["steel"], polar(angle, radius-.06, height), (.23, .24, .29),
          (0, 0, angle))
    for side in (-1, 1):
        axis = polar(angle+side*.66, 1, 0)
        nozzle(owner, polar(angle, radius-.01, height, side*.063), axis, .047, .11, m)
    nozzle(owner, polar(angle, radius-.03, height-.12), (0, 0, -1), .049, .10, m)


def service(owner, variant, forward, m):
    early = variant["id"] == "soyuz_7k_oks"
    tm = variant["id"] == "soyuz_tm"
    radius = variant["diameter"]/2
    aft = DOCK-variant["length"]
    deck = aft+.25
    lathe(owner, m["aft_panel"] if tm else m["steel"],
          [(.34 if tm else 0, deck), (radius-.10, deck)], 48)
    lathe(owner, m["white_radiator"], [(radius-.10, deck), (radius, deck+.16),
                                      (radius, deck+.70)], 48)
    lathe(owner, m["steel"], [(radius, deck+.70), (radius, -.18),
                             (1.24, .08), (1.16, .26), (0, .26)], 48)
    if tm:
        lathe(owner, m["white_radiator"], [(.35, deck-.036), (.59, deck-.036),
                                          (.60, deck-.011), (.60, deck+.002),
                                          (.34, deck+.002), (.34, deck-.036)], 32)
        lathe(owner, m["aft_panel"], [(0, deck+.010), (.345, deck+.010)], 32)
    blanket(owner, [(1.15, .25), (1.17, .29), (1.17, .91), (1.12, 1.04),
                    (.91, forward)], m)
    band(owner, m["steel"], .92, forward-.035, .080)
    band(owner, m["white_radiator"] if tm else m["engine"], radius+.004,
         deck+(.25 if early else .19), .037, steps=48)
    band(owner, m["dark"], radius+.004, -.27, .032, steps=48)
    nozzle(owner, Vector((0, 0, deck+.02)), (0, 0, -1), .29 if early else .33, .27, m)
    for index in range(8):
        angle = (index+.5)*tau/8
        tube(owner, m["engine"] if tm else m["steel"], polar(angle, .62 if tm else .43, deck-.006),
             polar(angle, 1.13, deck-.006), .027, 6)
        cylinder(owner, m["dark"], .059, deck-.029, deck+.018, 8,
                 polar(angle, 1.14, deck).xy)
        if index in (0, 2, 4, 6):
            thruster_pod(owner, angle, radius+.008, -.36, m)
    # Curved radiator tiles with separate headers and raised straight channels.
    for center in (pi/2, 3*pi/2):
        for index in range(5):
            start = center+(index-2)*.18-.083
            lathe(owner, m["white_radiator"], [(radius+.003, deck+.23),
                                              (radius+.003, deck+.68 if tm else -.31)], 5,
                  start=start, sweep=.166)
            for part in range(4):
                angle = start+.023+part*.039
                lathe(owner, m["white_radiator"] if tm else m["steel"],
                      [(radius+.011, deck+.25), (radius+.011, deck+.66 if tm else -.33)],
                      1, start=angle, sweep=.009)
    if early:
        for index in range(10):
            angle = index*tau/10
            beam(owner, m["steel"], polar(angle, 1.18, .34),
                 polar(angle, 1.25, .06), .038)
        # The early ship has a visibly separate flared rear skirt.
        lathe(owner, m["white_radiator"], [(radius-.076, deck+.027), (radius+.006, deck+.16),
                                          (radius+.006, deck+.23)], 48)
    for sign in (-1, 1):
        beam(owner, m["engine"], (sign*1.04, 0, .98), (sign*1.32, 0, 1.12), .10)
        tube(owner, m["steel"], (sign*1.32, 0, 1.026),
             (sign*1.32, 0, 1.214), .077, 16)
    for angle in (1.15, 3.40, 5.45):
        handrail(owner, angle, 1.18, .43, .76, m)
        plate(owner, m["accent"], polar(angle+.24, 1.17, .62), (.055, .19, .30),
              (0, 0, angle+.24))


def return_section(owner, early, low, high, m):
    shoulder = .65 if early else .545
    waist = .81 if early else .741
    blanket(owner, [(1.04, low), (1.10, low+.09), (1.10, low+.18),
                    (1.075, low+.29), (.99, low+.58), (.86, low+.92),
                    (waist, high-.78), (waist-.05, high-.49), (shoulder+.027, high-.30),
                    (shoulder, high-.18), (.46, high-.07), (.42, high)], m)
    heatshield = node("heatshield", (0, 0, low), owner)
    lathe(heatshield, m["shield"], [(0, low-.084), (.77, low-.070),
                                   (.98, low-.044), (1.052, low+.014),
                                   (1.082, low+.070), (1.076, low+.093)], 44, caps=True)
    band(owner, m["steel"], 1.104, low+.13, .032)
    band(owner, m["steel"], .435, high-.023, .10)
    window(owner, -1.12, .835, low+1.03, .20, m)
    window(owner, 1.06, .835, low+1.03, .155, m)
    # Distinct VSK sight housing, looking forward from the skirt.
    angle = -pi/2
    foot = polar(angle, 1.005, low+.47)
    sight = node("periscope", foot, owner)
    lens = polar(angle, 1.31 if early else 1.23, low+.72)
    beam(sight, m["steel"], foot, lens, .20 if early else .16, .18)
    xy = lens.xy
    cylinder(sight, m["dark"], .113, lens.z-.08, lens.z+.075, 24, xy)
    lathe(sight, m["steel"], [(.113, lens.z+.07), (.113, lens.z+.106),
                               (.077, lens.z+.106), (.077, lens.z+.082)], 24, xy)
    cylinder(sight, m["glass"], .076, lens.z+.079, lens.z+.089, 24, xy)
    for angle in (.23, 2.96):
        thruster_pod(owner, angle, 1.08, low+.22, m)
    plate(owner, m["accent"], polar(2.15, .675, high-.41), (.12, .34, .34),
          (0, .16, 2.15))


def refueling(owner, low, high, m):
    blanket(owner, [(.91, low), (1.045, low+.12), (1.067, low+.26),
                    (1.065, high-.32), (1.005, high-.14), (.98, high)], m)
    for height in (low+.16, high-.105):
        band(owner, m["steel"], 1.073, height, .083)
    for index in range(8):
        angle = (index+.5)*tau/8
        plate(owner, m["radiator"], polar(angle, 1.063, (low+high)/2),
              (.075, .34, 1.37), (0, 0, angle))
        for side in (-1, 1):
            tangent = side*.129
            points = [polar(angle, 1.021, low+.12, tangent),
                      polar(angle, 1.118, low+.33, tangent),
                      polar(angle, 1.118, high-.23, tangent),
                      polar(angle, 1.02, high-.075, tangent)]
            for start, end in zip(points, points[1:]):
                tube(owner, m["steel"], start, end, .016, 5)


def forward_hull(owner, variant, low, m):
    cargo = variant["id"] == "progress_m"
    early = variant["id"] == "soyuz_7k_oks"
    if cargo:
        profile = [(.99, low), (1.15, low+.13), (1.25, low+.31),
                   (1.28, low+.49), (1.28, 4.73), (1.26, 4.87),
                   (1.10, 5.12), (.85, 5.37), (.60, 5.56), (.47, 5.66)]
    else:
        profile = [(.41, low), (.68, low+.13), (.92, low+.34), (1.045, low+.59),
                   (1.10, 4.08), (1.10, 4.44), (1.04, 4.80), (.90, 5.08),
                   (.71, 5.31), (.53, 5.52), (.47, 5.66)]
        if early:
            profile[5:9] = [(1.11, 4.44), (1.07, 4.82), (.93, 5.12), (.73, 5.33)]
    blanket(owner, profile, m, socket=True)
    band(owner, m["steel"], .510, 5.645, .08)
    for angle in (.64, 2.48, 3.8, 5.62):
        handrail(owner, angle, 1.27 if cargo else 1.10, 4.15, 4.62, m)
        thruster_pod(owner, angle+.14, 1.22 if cargo else 1.025, low+.44, m)
    if cargo:
        band(owner, m["accent"], 1.283, 4.61, .035)
        band(owner, m["accent"], 1.272, low+.40, .042)
        for angle in (-1.17, 1.9):
            plate(owner, m["radiator"], polar(angle, 1.24, 4.47), (.104, .47, .53),
                  (0, 0, angle))
    else:
        window(owner, -2.08, 1.084, 4.28, .194 if early else .18, m)
        hatch = radial_frame(.40, 1.047, 4.35)
        lathe(owner, m["accent"], [(.41, 0), (.39, .075), (.36, .102),
                                   (0, .104)], 40, transform=hatch)
        lathe(owner, m["steel"], [(.39, .073), (.37, .111), (.35, .114)], 40, transform=hatch)
        handrail(owner, .40, 1.15, 4.23, 4.46, m)


def docking(dock, variant, m, motion):
    cargo = variant["id"] == "progress_m"
    lathe(dock, m["steel"], [(.46, DOCK-.22), (.48, DOCK-.17), (.48, DOCK),
                            (.402, DOCK), (.402, DOCK-.09)], 48)
    lathe(dock, m["dark"], [(.405, DOCK-.097), (.093, DOCK-.097)], 48)
    lathe(dock, m["engine"], [(.094, DOCK-.17), (.094, DOCK-.069),
                              (.056, DOCK-.069), (.056, DOCK-.24)], 24)
    for index in range(12):
        angle = index*tau/12
        center = polar(angle, .438, DOCK-.035)
        plate(dock, m["engine"], center, (.052, .054, .040), (0, 0, angle))
    if cargo:
        for angle in (pi*.23, pi*1.23):
            cylinder(dock, m["engine"], .051, DOCK-.17, DOCK-.018, 16,
                     polar(angle, .504, DOCK).xy)
    probe = node("docking_probe", (0, 0, DOCK-.12), dock)
    lathe(probe, m["steel"], [(.052, DOCK-.44), (.052, DOCK-.103), (.046, DOCK-.038),
                             (.085, DOCK-.033), (.072, DOCK-.012),
                             (.044, DOCK-.001), (0, DOCK-.001)], 24, caps=True)
    motion[probe.name] = dict(axis=[0, 1, 0], docked_m=0, approach_m=.36)


def dish(owner, m, center, normal, radius, depth, grid):
    frame = Matrix.Translation(center) @ Vector(normal).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    rim = [(radius*i/4, depth*(i/4)**2) for i in range(5)]
    if grid:
        for index in range(10):
            angle = index*tau/10
            strip = [frame @ polar(angle, r, z, side*.011)
                     for r, z in rim for side in (-1, 1)]
            mesh(owner, m["steel"], strip,
                 [(i, i+1, i+3, i+2) for i in range(0, len(strip)-2, 2)])
        for r, z in rim[2:]:
            lathe(owner, m["steel"], [(r+.012, z-.008), (r-.012, z+.008)],
                  20, transform=frame)
    else:
        lathe(owner, m["steel"], [(r, z-.014) for r, z in rim]+rim[::-1], 28,
              transform=frame)
    tube(owner, m["engine"], frame @ Vector((0, 0, -.026)),
         frame @ Vector((0, 0, depth+.11)), .030)


def kurs_disc(owner, m, base, tip, normal, radius):
    beam(owner, m["steel"], base, tip, .059, .036)
    frame = Matrix.Translation(tip) @ Vector(normal).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    # The flight photos show a shallow circular reflector with a narrow rim.
    lathe(owner, m["reflector"], [(0, 0), (.73*radius, .021), (radius, .048),
                                  (radius, .038)], 26, transform=frame)
    tube(owner, m["steel"], frame @ Vector((0, 0, -.060)),
         frame @ Vector((0, 0, .081)), .024, 8)
    beam(owner, m["reflector"], frame @ Vector((-.51*radius, 0, .027)),
         frame @ Vector((.51*radius, 0, .027)), .012)


def antennas(owner, variant, m):
    early = variant["id"] == "soyuz_7k_oks"
    cargo = variant["id"] == "progress_m"
    radius = 1.28 if cargo else 1.10
    angle = -2.23 if early else (-.63 if cargo else -1.23)
    base = polar(angle, radius-.07, 4.64)
    radar = node("igla_antenna" if early else "kurs_tracking_antenna", base, owner)
    if early:
        elbow = polar(angle, radius+.24, 4.85)
        tip = polar(angle, radius+.61, 5.19)
        tube(radar, m["steel"], base, elbow, .050)
        tube(radar, m["steel"], elbow, tip, .034)
        dish(radar, m, tip, polar(angle, .14, 1), .38, .095, True)
    else:
        tip = polar(angle, radius+(.64 if cargo else .71), 5.29)
        kurs_disc(radar, m, base, tip, polar(angle, .70, 1), .238 if cargo else .29)
    angle = .70 if early else (2.57 if cargo else 1.90)
    base = polar(angle, radius-.07, 4.69)
    secondary = node("igla_search_antenna" if early else "kurs_range_antenna", base, owner)
    if early:
        tip = polar(angle, radius+.42, 5.21)
        beam(secondary, m["steel"], base, tip, .065)
        for offset in (-.20, 0, .20):
            tube(secondary, m["steel"], tip+Vector((0, 0, offset)),
                 tip+polar(angle+pi/2, .23, offset), .014, 6)
    else:
        tip = polar(angle, radius+(.53 if cargo else .68), 5.30)
        kurs_disc(secondary, m, base, tip, polar(angle, .56, 1), .215 if cargo else .265)
    for index, angle in enumerate((.16, 2.91, 4.49)):
        base = polar(angle, .78, 5.29)
        aerial = node(f"rendezvous_whip_{index}", base, owner)
        end = polar(angle, 1.19 if early else 1.09, 5.72)
        tube(aerial, m["steel"], base, end, .016, 6)
        tube(aerial, m["engine"], base, base.lerp(end, .25), .029)
    angle = -1.69
    base = polar(angle, .85, 5.21)
    camera = node("toru_camera" if cargo else "docking_camera", base, owner)
    plate(camera, m["radiator"], polar(angle, .93, 5.295), (.22, .23, .27),
          (0, 0, angle))
    xy = polar(angle, .95, 5.44).xy
    cylinder(camera, m["dark"], .084, 5.419, 5.483, 24, xy)
    cylinder(camera, m["glass"], .061, 5.482, 5.494, 24, xy)


def packed_albedo(material, name, size, color_at):
    picture = bpy.data.images.new(name, size, size, alpha=False)
    picture.pixels.foreach_set([channel for y in range(size) for x in range(size)
                                for channel in (*color_at(x, y), 1)])
    picture.pack()
    graph = material.node_tree
    texture = graph.nodes.new("ShaderNodeTexImage")
    texture.image = picture
    graph.links.new(texture.outputs["Color"], graph.nodes.get("Principled BSDF").inputs["Base Color"])


def gold_grid():
    """Packed, original rear-side interconnect pattern shared by all wings."""
    size = 256
    material = pbr("rear_interconnect_grid", "e9c98d", .12, .54)

    def color_at(x, y):
        edge = min(x, y, size-1-x, size-1-y)
        if edge <= 3 or abs(y-128) <= 2 or x % 42 < 2:
            return (.90, .72, .41)
        if y % 16 < 2 or x % 42 == 2:
            return (.69, .49, .25)
        return (.165, .143, .123)

    packed_albedo(material, "solar_rear_interconnects", size, color_at)
    return material


def cloth_albedo(material):
    """Irregular creases and reinforcement seams on the TM blanket."""
    size = 384

    def color_at(x, y):
        u, v = x/size, y/size
        gore = (8*u+.014*sin(v*16)) % 1
        local_phase = sin(5*tau*u+12*v)+.65*sin(11*tau*u-8*v)
        wrinkle = 36*pi*u + 1.2*local_phase+.48*sin(19*v+tau*7*u)
        patch = .25+.75*(.5+.5*sin(7*tau*u-13*v+.6*local_phase))**2
        ridge = patch*(.072*max(0, cos(wrinkle))**4-.039*max(0, -cos(wrinkle))**4)
        seam = -.034 if gore < .032 else .045 if gore < .064 else 0
        grain = (((x*73+y*179+x*y*13) % 29)/28-.5)*.021
        gray = .26+ridge+seam+grain
        return gray*.99, gray, gray*1.015

    packed_albedo(material, "tm_blanket_creases", size, color_at)


def solar_wing(owner, index, variant, m, motion):
    sign = 2*index-1
    early = variant["id"] == "soyuz_7k_oks"
    cargo = variant["id"] == "progress_m"
    count = variant["leaves"]
    chord = variant["chord"]
    center = .28 if cargo else .19
    start = 1.66
    leaf_span = (variant["span"]/2-start)/count
    pivot = Vector((sign*1.32, 0, 1.12))
    hub = Vector((sign*(start+.045), 0, center))
    tube(owner, m["steel"], pivot, hub, .051)
    for side in (-1, 1):
        beam(owner, m["steel"], pivot, hub+Vector((0, 0, side*chord*.40)), .038)
    # GLB array local axes are assigned after geometry is built. The
    # physical hinge line runs along the vehicle's longitudinal axis.
    motion[owner.name] = dict(axis=[0, 0, 1], stowed_deg=sign*82, deployed_deg=0)
    for leaf in range(count):
        edge = start+leaf_span*leaf
        # Early wings have a shallow kink beyond the first two leaves.
        slope = -.16 if early and leaf >= 2 else 0
        offset = -.16*leaf_span*max(0, leaf-2) if early else 0
        hinge_y = offset + (-.070 if leaf % 2 else .070)
        panel = node(f"array_{index}_panel_{leaf}", (sign*edge, hinge_y, center), owner)
        if leaf:
            motion[panel.name] = dict(axis=[0, 1, 0], stowed_deg=sign*(-1)**leaf*180,
                                      deployed_deg=0)
        owner = panel
        angle = 0 if not slope else -sign*radians(9.09)
        frame = Matrix.Translation(Vector((sign*edge, offset, center))) @ Matrix.Rotation(angle, 4, 'Z')
        width = leaf_span/(cos(angle))
        thickness = .037
        panel_chord = chord*(.90 if early and leaf == 0 else 1)
        gap = .017

        def surface(u, v, y):
            return frame @ Vector((sign*u, y, v))

        def piece(material, u, v, y, du, dv, dy):
            plate(panel, material, surface(u, v, y), (du, dy, dv), (0, 0, angle))

        piece(m["backing"], width/2, 0, 0, width-2*gap, panel_chord, thickness)
        corners = [(gap, -panel_chord/2), (gap, panel_chord/2),
                   (width-gap, panel_chord/2), (width-gap, -panel_chord/2)]
        mesh(panel, m["grid"], [surface(u, v, thickness/2+.001) for u, v in corners],
             [(0, 1, 2, 3) if sign > 0 else (3, 2, 1, 0)])
        for side in (-1, 1):
            piece(m["steel"], width/2, side*(panel_chord/2-.026), .003,
                  width-2*gap, .038, .045)
            if not early:
                piece(m["steel"], width/2, side*panel_chord*.30, -.027,
                      width-2*gap, .026, .018)
        outer_rail = width-.017 if early and leaf == count-1 else (
            width-.013 if leaf == count-1 else width-gap-.013)
        for rail in (gap+.013, outer_rail):
            piece(m["steel"], rail, 0, .003, .026, panel_chord, .045)
        for side in (-1, 1):
            center_z = side*panel_chord*.30
            tube(panel, m["engine"], (sign*(edge-.033), hinge_y, center+center_z-.064),
                 (sign*(edge-.033), hinge_y, center+center_z+.064), .027, 10)
        if variant["id"] == "soyuz_tm" and leaf == count-1:
            foot = surface(width-.068, panel_chord/2-.045, 0)
            aerial = node(f"array_{index}_tip_antenna", foot, panel)
            head = foot+Vector((0, .035, .105))
            tube(aerial, m["steel"], foot, head, .023, 8)
            for lateral in (-1, 1):
                end = head+Vector((-.043*sign, lateral*.093, .054))
                tube(aerial, m["steel"], head, end, .012, 6)
            tube(aerial, m["engine"], head, head+Vector((0, -.02, .084)), .018, 8)
        # One quad per actual visible cell, batched into three PBR materials.
        cols, rows = (7, 12) if not cargo else (8, 10)
        if early:
            cols, rows = 6, 11
        u0, v0 = .051, -panel_chord/2+.053
        du, dv = (width-2*u0)/cols, (panel_chord-.106)/rows
        for col in range(cols):
            for row in range(rows):
                u, v = u0+col*du, v0+row*dv
                corners = [(u, v), (u+du-.006, v), (u+du-.006, v+dv-.007),
                           (u, v+dv-.007)]
                if sign < 0:
                    corners.reverse()
                tone = (col*13+row*17+leaf*7+index) % 19
                mesh(panel, m["cells"][0 if tone < 11 else 1 if tone < 18 else 2],
                     [surface(p, q, -thickness/2-.002) for p, q in corners],
                     [(0, 1, 2, 3)])


def apply_baseline_orientation(path):
    """Restore MS local axes while keeping assembled world-space geometry."""
    L.merge()
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        if obj.name.endswith("_rear_interconnect_grid"):
            uv = obj.data.uv_layers.new()
            coords = ((0, 0), (0, 1), (1, 1), (1, 0))
            for loop in obj.data.loops:
                uv.data[loop.index].uv = coords[loop.vertex_index]
        elif obj.name.endswith("_blanket") and obj.data.materials[0].node_tree.nodes.get("Image Texture"):
            uv = obj.data.uv_layers.new()
            low = min(v.co.z for v in obj.data.vertices)
            high = max(v.co.z for v in obj.data.vertices)
            for face in obj.data.polygons:
                coordinates = [obj.data.vertices[obj.data.loops[i].vertex_index].co for i in face.loop_indices]
                azimuths = [(atan2(p.y, p.x)/tau+.5) % 1 for p in coordinates]
                wraps = max(azimuths)-min(azimuths) > .5
                for i, u, position in zip(face.loop_indices, azimuths, coordinates):
                    uv.data[i].uv = (u+int(wraps and u < .5), (position.z-low)/(high-low))
    gltf_to_blender = Matrix.Rotation(pi/2, 3, 'X')
    for entry in L.glb(path)["nodes"]:
        if entry["name"] not in {"dock", "array_0", "array_1"}:
            continue
        owner = bpy.data.objects[entry["name"]]
        world = [(child, child.matrix_world.copy()) for child in owner.children]
        x, y, z, w = entry["rotation"]
        owner.rotation_mode = 'QUATERNION'
        owner.rotation_quaternion = (gltf_to_blender @ Quaternion((w, x, y, z)).to_matrix()
                                     @ gltf_to_blender.inverted()).to_quaternion()
        bpy.context.view_layer.update()
        for child, matrix in world:
            child.matrix_world = matrix
        bpy.context.view_layer.update()


def build(variant, output):
    L.reset()
    tm = variant["id"] == "soyuz_tm"
    m = {
        "cloth": pbr("blanket", variant["cloth"], .02, .86),
        "accent": pbr("seams", variant["accent"], .03, .78),
        "steel": pbr("alloy", "b3b6ad", .56, .38),
        "radiator": pbr("radiator", "cfcfc2", .17, .47),
        "white_radiator": pbr("matte_white_radiator", "e1dfd5", .02, .78),
        "aft_panel": pbr("aft_panel", "3d4042", .08, .71),
        "reflector": pbr("kurs_reflector", "c3c4bf", .19, .52),
        "engine": pbr("nozzle_alloy", "817770", .65, .47),
        "dark": pbr("recess", "282d2d", .16, .76),
        "shield": pbr("ablator", "514940", .11, .80),
        "glass": pbr("optical_glass", "283e45", .38, .18),
        "backing": pbr("panel_back", "8e8776" if variant["id"] == "soyuz_7k_oks" else "666b67",
                       .36, .56),
        "cells": [pbr(f"cell_{i}", color, .29, .34) for i, color in enumerate(variant["cells"])],
        "grid": gold_grid(),
        "wrinkled_cloth": tm,
    }
    if tm:
        cloth_albedo(m["cloth"])
    baseline = ISS / (variant["baseline"]+".glb")
    old = L.nodes(baseline)
    root_name = next(name for name, data in old.items() if data["parent"] is None)
    root = node(root_name)
    cargo = variant["id"] == "progress_m"
    early = variant["id"] == "soyuz_7k_oks"
    center_name = "cargo_module" if cargo else "descent_module"
    center = node(center_name, (0, 0, 2.18), root)
    front = node("orbital_module", (0, 0, 4.05), root)
    rear = node("service_module", parent=root)
    dock = node("dock", (0, 0, DOCK), front)
    lower, upper = (1.09, 3.06) if cargo else (1.13, 3.23)
    motion = {}
    service(rear, variant, lower-.084 if not cargo else lower+.012, m)
    if cargo:
        fuel = node("refueling_module", (0, 0, lower), center)
        hold = node("cargo_hold", (0, 0, upper), front)
        refueling(fuel, lower, upper+.007, m)
        forward_hull(hold, variant, upper, m)
        band(hold, m["engine"], 1.007, upper, .093)
    else:
        return_section(center, early, lower, upper, m)
        forward_hull(front, variant, upper-.012, m)
        motion["heatshield"] = dict(axis=[0, -1, 0], action="separate")
        motion[center_name] = dict(action="retain_for_entry")
        motion["orbital_module"] = dict(axis=[0, 1, 0], action="separate")
        motion["service_module"] = dict(axis=[0, -1, 0], action="separate")
    docking(dock, variant, m, motion)
    antennas(front, variant, m)
    antenna_names = ("igla_antenna", "igla_search_antenna") if early else (
        "kurs_tracking_antenna", "kurs_range_antenna")
    if tm:
        angle = 1.14
        base = polar(angle, 1.32, -.84)
        aft_radar = node("aft_kurs_antenna", base, rear)
        kurs_disc(aft_radar, m, base, polar(angle, 1.90, -.59),
                  polar(angle, .64, -.80), .177)
        antenna_names += (aft_radar.name,)
    for name in antenna_names:
        motion[name] = dict(state="deployed", travel="unverified")
    for index in range(2):
        array = node(f"array_{index}", ((2*index-1)*1.32, 0, 1.12), rear)
        solar_wing(array, index, variant, m, motion)
    apply_baseline_orientation(baseline)
    # Convert the physical root hinge to each preserved array's local basis.
    for index in range(2):
        array_name = f"array_{index}"
        inverse = bpy.data.objects[array_name].rotation_quaternion.inverted()
        axis = inverse @ Vector((0, 0, 1))
        motion[array_name]["axis"] = [round(axis.x), round(axis.z), -round(axis.y)]
    L.export(
        output, asset=variant["id"], mission=variant["mission"], references=variant["sources"],
        reference_dimensions_m=dict(length_docked=variant["length"], body_diameter=variant["diameter"],
                                    solar_span=variant["span"], solar_chord=variant["chord"],
                                    dock_flange_diameter=.96),
        articulation=motion, estimated_details=variant["estimates"],
        photo_review=dict(
            references=("User-provided Soyuz TM flight composites: STS-71 forward and TM-32 forward/aft views.",
                        "Other variants use TM photos only for the requested family-level features."),
            radiator_axial_span_m=.70,
            details=("TM: white aft radiator ring, forward/aft Kurs reflectors, rear wing grids and tip "
                     "antennas, wrinkled gray insulation, dark aft deck and white engine cover."
                     if tm else "White aft radiator, gold rear wing grid"+(" and Kurs reflectors." if cargo else ".")),
        ),
        docking=dict(axis=[0, 1, 0], face_center_m=[0, DOCK, 0], baseline=baseline.name,
                     probe_default="docked", approach_probe_extension_m=.36),
        array_configuration=dict(leaves_per_wing=variant["leaves"], default="deployed",
                                 sequence="Fold intermediate hinges together, then fold the wing root. Unfold in reverse."),
        notes=("Original exterior, with simplified hatches, nozzles, electrical fittings and no markings. "
               "MS mating face and node pivots retained; metric aft structure extends below root Y=0. "
               "Rendezvous antenna nodes carry deployed geometry; hinge travel is unverified. "
               + ("Legacy cargo_module contains refueling_module; the actual GO is cargo_hold under orbital_module."
                  if cargo else "Hide orbital_module and service_module when showing only the return vehicle.")),
    )
    L.compare(old, output)
    new = {entry["name"]: entry for entry in L.glb(output)["nodes"]}
    for entry in L.glb(baseline)["nodes"]:
        if entry["name"] in {"dock", "array_0", "array_1"}:
            a = Vector(entry["rotation"])
            b = Vector(new[entry["name"]]["rotation"])
            assert min((a-b).length, (a+b).length) < 1e-5, entry["name"]


def review(path, folder):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    folder.mkdir(parents=True, exist_ok=True)
    target = (0, 0, 2.15)
    L.render4(folder, dict(front=(target, (0, -22, 0), 11.7),
                           side=(target, (22, 0, 0), 11.7),
                           top=(target, (0, 0, 22), 11.7),
                           oblique=(target, (-11, -22, 12), 11.7),
                           aft=(target, (10, 22, -16), 11.7),
                           nose_detail=((0, 0, 4.65), (-6, -10, 17), 4.9),
                           tail_detail=((0, 0, -.55), (7, 7, -17), 4.9)), pixels=480, samples=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review", type=Path, help="Render final GLBs to a temporary directory.")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    stop = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
    if stop.exists():
        sys.exit("STOP")
    with TemporaryDirectory(prefix="soyuz_family_") as temporary:
        staged = []
        for variant in VARIANTS:
            path = Path(temporary) / (variant["id"]+".glb")
            build(variant, path)
            staged.append((path, variant["path"] / path.name))
            if stop.exists():
                sys.exit("STOP")
        for path, target in staged:
            target.write_bytes(path.read_bytes())
            target.with_suffix(".SOURCE.json").write_bytes(path.with_suffix(".SOURCE.json").read_bytes())
    if args.review:
        for _, target in staged:
            if stop.exists():
                sys.exit("STOP")
            review(target, args.review / target.stem)
        if not stop.exists():
            review(ISS / "soyuz_ms.glb", args.review / "soyuz_ms")


if __name__ == "__main__":
    main()

