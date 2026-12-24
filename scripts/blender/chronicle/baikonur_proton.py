"""Build the representative Proton pad. Pass --review DIR after Blender's -- to verify it."""
from math import atan2, cos, pi, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


OUT = L.ASSETS / "ground/baikonur_proton.glb"
ROCKET = L.ASSETS / "library/early_missions/proton_k.glb"
GRADE = -1.55
FLOOR = GRADE - 8.0
RAIL_TOP = GRADE + .24
PARK = 72.0
MST_TOP = RAIL_TOP + 77.44
ANGLES = [radians(45 + 60 * i) for i in range(6)]
PHOTO_LIGHTNING_HEIGHTS = (64, 65, 62, 64)  # From apron level, estimated from the photos.
PHOTO_LIGHT_HEIGHTS = (28, 30, 28, 30)
PMPG = "https://www.ilslaunch.com/wp-content/uploads/pdf/PMPG%20Section%206.pdf#page=27"
ZVEZDA = "https://russianspaceweb.com/iss-sm-preparation.html"
NASA = "https://commons.wikimedia.org/wiki/File:Proton_rocket_launch.jpg"
PAD = "https://www.russianspaceweb.com/baikonur_proton_tech.html"


def polar(angle, radial, height, tangent=0):
    return Vector((radial * cos(angle) - tangent * sin(angle),
                   radial * sin(angle) + tangent * cos(angle), height))


def box(node, material, x0, x1, y0, y1, z0, z1):
    L.plate(node, material, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def member(node, material, a, b, width, depth=None):
    """Open ends are buried in the truss and deck joints."""
    a, b = Vector(a), Vector(b)
    orientation = (b-a).to_track_quat("Z", "Y")
    corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    vertices = [p + orientation @ Vector((u*width/2, v*(depth or width)/2, 0))
                for p in (a, b) for u, v in corners]
    L.mesh(node, material, vertices,
           [(j, (j+1)%4, (j+1)%4+4, j+4) for j in range(4)])


def angle_brace(node, material, a, b, width):
    """Folded steel angles in the tower lattice and light racks."""
    a, b = Vector(a), Vector(b)
    orientation = (b-a).to_track_quat("Z", "Y")
    section = [(-width/2, 0, 0), (0, 0, 0), (0, width/2, 0)]
    L.mesh(node, material, [p+orientation @ Vector(offset) for p in (a,b)
                           for offset in section], [(0,1,4,3),(1,2,5,4)])


def rail(node, material, a, b, interval=2.8, bar=.071):
    a, b = Vector(a), Vector(b)
    count = max(1, round((b-a).length / interval))
    for h in (.54, 1.07):
        rise = Vector((0, 0, h))
        member(node, material, a+rise, b+rise, bar)
    for i in range(count+1):
        point = a.lerp(b, i/count)
        top = point + Vector((0, 0, 1.07))
        section = [(-.041, 0, 0), (0, 0, 0), (0, .041, 0)]
        L.mesh(node, material, [base+Vector(offset) for base in (point, top)
                               for offset in section], [(0,1,4,3), (1,2,5,4)])


def ring(node, material, inner, outer, bottom, top, steps=32):
    L.lathe(node, material, [(inner, bottom), (outer, bottom), (outer, top),
                            (inner, top), (inner, bottom)], steps)


def build():
    L.reset()
    concrete = L.pbr("apron_concrete", "a49b88", rough=.88)
    panel = L.pbr("cast_concrete", "bab4a2", rough=.84)
    sand = L.pbr("steppe_fill", "9e8462", rough=.97)
    liner = L.pbr("heat_stained_refractory", "686056", rough=.96)
    dark = L.pbr("burnished_steel", "414748", .62, .63)
    steel = L.pbr("structural_steel", "79867f", .34, .66)
    pale = L.pbr("weathered_grey_paint", "a6aca2", .12, .68)
    sheet = L.pbr("zinc_panels", "b8bdb0", .33, .59)
    red = L.pbr("oxide_red", "88483c", .18, .66)
    signal_red = L.pbr("tower_and_railing_red", "a74237", .14, .62)
    signal_white = L.pbr("tower_white", "d3d1c5", .14, .63)
    safety = L.pbr("safety_yellow", "b19448", .15, .66)
    light_frame = L.pbr("floodlight_rack", "959e93", .44, .54)
    ceramic = L.pbr("reflector_glass", "ddd9bb", .18, .24)
    wheels = L.pbr("wheel_treads", "414748", .62, .63)
    asphalt = L.pbr("asphalt_joint", "726d61", rough=.96)

    root = L.node("baikonur_proton")
    L.node("attach_vehicle", parent=root)
    apron = L.node("apron", (0, 0, GRADE), root)
    ducts = L.node("flame_ducts", (0, 0, FLOOR), root)
    table = L.node("launch_table", parent=root)
    track = L.node("mst_track", (0, 0, RAIL_TOP), root)
    tower = L.node("tower", (6.1, 0, GRADE), root)
    mst = L.node("mst", (PARK, 0, RAIL_TOP), root)
    lights = L.node("lighting", (0, 0, GRADE), root)
    lightning = L.node("lightning", (0, 0, GRADE), root)
    motion = {"mst": {"type": "translation", "axis": [1, 0, 0],
                      "launch_m": 0, "service_m": -PARK,
                      "range_m": [-PARK, 0]}}

    # Technical apron. The mesh skirts reach the duct floor used by the app.
    # Sand slopes tie the concrete shoulders into that surrounding ground plane.
    footprints = [
        (-34, -8, -17, 17), (8, 36, -17, 17),
        (-8, 8, -17, -5.6), (-8, 8, 5.6, 17),
        (-34, -8, -29, -17), (8, 36, -29, -17),
        (-34, -8, 17, 29), (8, 36, 17, 29),
        (36, 91, -17, 17),
    ]
    for i, (x0, x1, y0, y1) in enumerate(footprints):
        # Decks over the lateral passages have a separate, visible underside.
        if i in (2, 3):
            box(apron, panel, x0, x1, y0, y1, GRADE-.66, GRADE)
        else:
            box(apron, concrete, x0, x1, y0, y1, FLOOR, GRADE)
        for x in range(int(x0)+4, int(x1), 6):
            box(apron, asphalt, x-.015, x+.015, y0+.05, y1-.05, GRADE, GRADE+.006)
        if y1-y0 > 15:
            box(apron, asphalt, x0+.05, x1-.05, -.018, .018, GRADE, GRADE+.007)

    boundary = [(-34, -29), (-8, -29), (-8, -27), (8, -27), (8, -29), (36, -29),
                (36, -17), (91, -17), (91, 17), (36, 17), (36, 29), (8, 29),
                (8, 27), (-8, 27), (-8, 29), (-34, 29)]
    outside = [(-42, -37), (-8, -37), (-8, -36), (8, -36), (8, -37), (41, -37),
               (44, -23), (98, -22), (98, 22), (44, 23), (41, 37), (8, 37),
               (8, 36), (-8, 36), (-8, 37), (-42, 37)]
    # At the exhaust mouths the apron surface meets the sloped duct floor.
    for i, (a, b) in enumerate(zip(boundary, boundary[1:]+boundary[:1])):
        c, d = outside[i], outside[(i+1) % len(outside)]
        z = GRADE-.012
        if i in (2, 12):
            z = FLOOR+.22
        L.mesh(apron, sand, [(*a, z), (*c, FLOOR), (*d, FLOOR), (*b, z)],
               [(0, 1, 2, 3)])
        if i in (1, 3, 11, 13):
            low = FLOOR+.22
            L.mesh(apron, panel, [(*a, z), (*b, z), (*b, low), (*a, low)], [(3, 2, 1, 0)])

    # Two visible outlets with three refractory-lined paths per side.
    # The central shaft is common below the ring so every nozzle clears its mouth.
    for sign in (-1, 1):
        vertices = [(-8, sign*5.6, FLOOR+.2), (8, sign*5.6, FLOOR+.2),
                    (8, sign*27, FLOOR+.22), (-8, sign*27, FLOOR+.22)]
        L.mesh(ducts, liner, vertices, [(0, 1, 2, 3) if sign > 0 else (3, 2, 1, 0)])
        for x in (-7.94, 7.94):
            L.plate(ducts, liner, (x, sign*16.28, -5.52), (.16, 21.33, 7.86))
            for y in (18.4, 22.4, 26.4):
                L.plate(ducts, panel, (x + (.17 if x < 0 else -.17), sign*y, -5.49),
                        (.34, .45, 7.78))
        for x in (-2.63, 2.63):
            for y0, y1, h0, h1 in [(4.2, 8.4, -4.3, -2.65), (8.4, 17.0, -2.65, -2.44),
                                   (17.0, 22.2, -2.44, -4.7), (22.2, 26.4, -4.7, -8.75)]:
                points = [(a, sign*y, z) for a in (x-.27, x+.27)
                          for y, h in ((y0, h0), (y1, h1)) for z in (FLOOR+.08, h)]
                L.mesh(ducts, liner, points, [(0,2,3,1),(4,5,7,6),(0,1,5,4),
                         (1,3,7,5),(2,6,7,3)] if sign > 0 else
                         [(1,3,2,0),(6,7,5,4),(4,5,1,0),(5,7,3,1),(3,7,6,2)])
        box(ducts, panel, -8.03, 8.03, sign*17-.17, sign*17+.17,
            GRADE-.73, GRADE+.32)
        rail(ducts, safety, (-8.2, sign*18, GRADE), (-8.2, sign*26, GRADE))
        rail(ducts, safety, (8.2, sign*18, GRADE), (8.2, sign*26, GRADE))

    # Separate inclined liners under the six nozzles fan out to the outlet lanes.
    for sign in (-1, 1):
        inlets = sorted((polar(a, 2.825, 0) for a in ANGLES if sign*sin(a) > 0),
                        key=lambda p: p.x)
        for inlet, lane in zip(inlets, (-5.1, 0, 5.1)):
            sections = [(inlet.x, inlet.y-sign*.61, -3.25, 1.23),
                        (inlet.x, inlet.y+sign*.76, -4.48, 1.50),
                        ((inlet.x+lane)/2, sign*5.6, -7.55, 2.25),
                        (lane, sign*9.27, -9.17, 3.0)]
            for a, b in zip(sections, sections[1:]):
                verts = [(x + u*w/2, y, z) for x,y,z,w in (a,b) for u in (-1,1)]
                L.mesh(ducts, dark, verts, [(0,1,3,2) if sign > 0 else (2,3,1,0)])

    # Central concrete collar over the vault. Match the round opening to the
    # rectangular deck gap with a continuous surface and no plate across it.
    corner = atan2(5.6, 8)
    angles = sorted([i*tau/48 for i in range(48)] +
                    [corner, pi-corner, pi+corner, tau-corner])
    for a0, a1 in zip(angles, angles[1:] + [tau]):
        inner = [polar(a, 4.62, GRADE) for a in (a0, a1)]
        outer = [polar(a, min(8/max(abs(cos(a)), .001), 5.6/max(abs(sin(a)), .001)),
                       GRADE) for a in (a0, a1)]
        L.mesh(apron, panel, [inner[0], outer[0], outer[1], inner[1]], [(0, 1, 2, 3)])
    ring(table, panel, 4.24, 5.56, GRADE-1.33, GRADE-.013)
    ring(table, dark, 4.03, 5.29, GRADE-.012, -.71)
    ring(table, steel, 4.21, 5.40, -.705, -.39)
    ring(table, red, 4.27, 5.25, -.384, -.22)
    box(ducts, liner, -8, 8, -5.59, 5.59, FLOOR, FLOOR+.2)

    for i, angle in enumerate(ANGLES):
        base = polar(angle, 4.80, -.68)
        support = L.node(f"support_arm_{i}", base, table)
        L.plate(table, dark, polar(angle, 4.73, -.15), (1.17, 1.03, .48), angle)
        L.plate(table, panel, polar(angle, 5.16, -.73), (1.16, 1.31, .41), angle)
        L.plate(support, red, polar(angle, 4.16, -.267), (1.45, .64, .39), angle)
        # The outside portion of each tank's foot lands on its own contact shoe.
        L.plate(support, dark, polar(angle, 3.54, -.041), (.20, .31, .082), angle)
        L.plate(support, steel, polar(angle, 3.88, .043), (.34, .48, .43), angle)
        for side in (-1, 1):
            L.tube(support, steel, polar(angle, 3.83, -.32, side*.36),
                   polar(angle, 4.95, -.46, side*.36), .095)
            L.cylinder(table, pale, .084, -.22, -.145, 8,
                       polar(angle, 5.12, 0, side*.42)[:2])
        motion[support.name] = {"type": "translation", "axis": [cos(angle), 0, -sin(angle)],
                                "secured_m": 0, "released_m": .72, "range_m": [0, .72]}

    # Erector recess and access hatches. Fixed cable mast stands independently
    # within the open throat of the mobile tower.
    box(apron, dark, -12.4, -5.5, -2.4, 2.4, GRADE+.008, GRADE+.10)
    for y in (-1.96, 1.96):
        box(apron, steel, -14, -5.65, y-.19, y+.19, GRADE+.10, GRADE+.37)
        L.tube(apron, dark, (-11.9, y, GRADE+.38), (-6.5, y, -.65), .19)
    for x, y in [(-11, -8), (9, 6.7), (-20, 8), (12, -8.5)]:
        box(apron, panel, x-1.35, x+1.35, y-.93, y+.93, GRADE+.01, GRADE+.24)
        box(apron, steel, x-1.04, x+1.04, y-.68, y+.68, GRADE+.25, GRADE+.34)
        L.beam(apron, dark, (x+.8, y-.34, GRADE+.39), (x+.8, y+.34, GRADE+.39), .067)
    box(tower, panel, 5.62, 6.75, -1.25, 1.25, GRADE, -.95)
    L.tower(tower, red, (6.17, 0), (1.02, 1.32), [-.95, 1.4, 3.82, 6.25, 8.8], .14, member=member)
    box(tower, pale, 5.64, 6.7, -.72, .72, 8.8, 9.02)
    rail(tower, pale, (6.65, -.69, 9.02), (6.65, .69, 9.02), 1)
    for y in (-.49, -.21, .24, .49):
        L.tube(tower, dark, (6.17, y, -.99), (6.17, y, 8.78), .063, 6)
    for z in (1.4, 5.21):
        box(tower, sheet, 6.64, 7.02, -.51, .51, z-.56, z+.56)
    umbilical = L.node("umbilical_0", (5.65, 0, .34), tower)
    L.tube(umbilical, dark, (5.6, 0, .34), (4.41, 0, .34), .12)
    L.tube(umbilical, steel, (5.02, 0, .34), (3.82, 0, .34), .093)
    L.plate(umbilical, red, (3.82, 0, .34), (.20, .46, .34))
    motion[umbilical.name] = {"type": "translation", "axis": [1, 0, 0],
                              "standby_m": 0, "withdrawn_m": .64, "range_m": [0, .64]}

    # Independent MST rails and the narrower rollout line from the opposite side.
    for side in (-1, 1):
        for y in (side*12.05, side*13.55):
            box(track, panel, -13.1, 89.8, y-.33, y+.33, GRADE+.011, GRADE+.123)
            box(track, dark, -13.1, 89.8, y-.063, y+.063, GRADE+.123, RAIL_TOP)
            for x in range(-12, 89, 4):
                L.plate(track, steel, (x, y, GRADE+.147), (.19, .35, .047))
            box(track, red, 88.65, 89.52, y-.30, y+.30, RAIL_TOP, RAIL_TOP+.54)
        y = side*.76
        box(track, dark, -33.97, -13.95, y-.062, y+.062, GRADE+.081, GRADE+.19)
    for x in range(-33, -14):
        L.plate(track, dark, (x, 0, GRADE+.046), (.18, 2.44, .074))

    # The tower is built in its parked pose. The open side points toward the
    # rocket and the bridge ends leave a clear corridor through the full travel.
    levels = [2.7, 8.1, 14.6, 21.1, 27.6, 34.1, 40.6, 47.1, 53.6, 60.3, 66.5]
    for side in (-1, 1):
        y = side*12.8
        L.plate(mst, dark, (PARK, y, RAIL_TOP+1.45), (26.9, 3.66, 1.62))
        L.plate(mst, red, (PARK, y, RAIL_TOP+2.44), (27.8, 4.22, .48))
        for dx in (-11.5, -8.9, 8.9, 11.5):
            x = PARK+dx
            L.plate(mst, steel, (x, y, RAIL_TOP+.86), (2.35, 3.68, 1.22))
            for offset in (-.75, .75):
                for axle in (-.63, .63):
                    L.tube(mst, wheels, (x+axle, y+offset-.23, RAIL_TOP+.42),
                           (x+axle, y+offset+.23, RAIL_TOP+.42), .42, 8)
        corners = [(PARK+dx, side*11.85+dy)
                   for dx, dy in [(-10.25, -3.05), (14.05, -3.05),
                                  (14.05, 3.05), (-10.25, 3.05)]]
        for a, b in zip(corners, corners[1:]+corners[:1]):
            member(mst, steel, (*a, levels[0]), (*a, levels[-1]), .59)
            for j, (z, next_z) in enumerate(zip(levels, levels[1:])):
                member(mst, steel, (*a, z), (*b, z), .38)
                lower, upper = (a, b) if j % 2 else (b, a)
                member(mst, steel, (*lower, z), (*upper, next_z), .29)
            member(mst, steel, (*a, levels[-1]), (*b, levels[-1]), .38)
        # Lift shafts and rear access galleries give the tower its solid spine.
        L.plate(mst, pale, (PARK+10.66, side*10.98, 32.2), (2.86, 2.55, 59))
        L.plate(mst, sheet, (PARK+9.17, side*10.98, 32.18), (.14, 2.16, 58.7))
        for j, z in enumerate(levels[1:-1]):
            front = PARK-10.4 + (1.2 if j > 6 else 0)
            end = PARK+13.4
            L.plate(mst, pale, ((front+end)/2, side*8.44, z-.19),
                    (end-front, 8.08, .42))
            rail(mst, pale, (front, side*4.43, z+.026), (PARK+8.2, side*4.43, z+.026))
            rail(mst, pale, (front, side*4.43, z+.026), (front, side*12.38, z+.026))
            L.plate(mst, red, (PARK-8.65, side*6.0, z-.44), (3.25, 1.84, .26))
            for offset in (-7.6, 1.2, 7.4):
                L.beam(mst, steel, (PARK+offset, side*4.49, z-.36),
                       (PARK+offset, side*8.79, z-2.05), .2)
            L.plate(mst, pale, (PARK+8.93, side*10.98, z+.98), (.20, 1.09, 1.92))
        # Ribbed weather screens above the fairing decks.
        for dz, height in [(55.3, 2.75), (63.4, 6.9)]:
            L.plate(mst, sheet, (PARK+2.35, side*14.96, dz), (24.56, .24, height))
            for k in range(13):
                L.plate(mst, pale, (PARK-9.2+1.90*k, side*15.1, dz), (.15, .20, height-.06))
        for j, z in enumerate(levels[2:-1]):
            a = (PARK+4.6, side*13.86, z)
            b = (PARK-2.35, side*13.86, levels[j+1])
            L.beam(mst, dark, a, b, 1.11, .23)
            L.beam(mst, pale, Vector(a)+Vector((0,0,1.02)),
                   Vector(b)+Vector((0,0,1.02)), .075)
    for z in levels[1:]:
        box(mst, pale, PARK+8.25, PARK+14.37, -9.2, 9.2, z-.42, z-.035)
        rail(mst, pale, (PARK+8.31, -8.75, z), (PARK+8.31, 8.75, z))
        if z < 66:
            L.truss(mst, steel, (PARK+14.25, -12, z-2.65),
                    (PARK+14.25, 12, z-2.65), (0, 0, 2.62), 6, .24)
    box(mst, pale, PARK-15.2575, PARK+15.2575, -15.2, 15.2, 66.49, 67.17)
    box(mst, sheet, PARK+6.18, PARK+14.5, -8.15, 8.15, 67.18, 71.65)
    for i in (-1, 1):
        for dx in (-12.5, -3.5, 5.5, 13.9):
            L.beam(mst, steel, (PARK+dx, i*10.9, 67.10),
                   (PARK+dx, i*10.9, 68.52), .27)
        L.truss(mst, steel, (PARK-12.5, i*10.9, 68.4),
                (PARK+13.9, i*10.9, 68.4), (0, 0, 3.55), 6, .32)
        L.cylinder(mst, red, .39, 72.06, 72.47, 12, (PARK+12.7, i*10.9))
    L.tube(mst, pale, (PARK+10.8, 0, 71.62), (PARK+10.8, 0, MST_TOP-.48), .095)
    L.cylinder(mst, red, .23, MST_TOP-.48, MST_TOP, 10, (PARK+10.8, 0))

    # Photo review: tapered red/white towers, intermediate lamp banks and
    # square work platforms distinguish the lightning towers from the floodlights.
    for (x, y), height in zip([(-26,-22), (-25,23), (27,-25), (27,25)], PHOTO_LIGHTNING_HEIGHTS):
        box(lightning, panel, x-3.2, x+3.2, y-3.2, y+3.2, GRADE, GRADE+.34)
        z0 = GRADE+.34
        work_z = GRADE+height-2.65
        levels = [z0, *(GRADE+height*f for f in (.136,.275,.414,.553,.692,.83)), work_z]
        corners = [(1,1),(-1,1),(-1,-1),(1,-1)]
        for j, (u, v) in enumerate(corners):
            w, k = corners[(j+1)%4]

            def point(direction_x, direction_y, z):
                half = 1.30 + 1.61*(1-(z-z0)/(work_z-z0))**2
                return (x+direction_x*half, y+direction_y*half, z)

            for i, (floor, ceiling) in enumerate(zip(levels, levels[1:])):
                a, b = point(u,v,floor), point(w,k,floor)
                c, d = point(u,v,ceiling), point(w,k,ceiling)
                paint = signal_red if i%2 == 0 else signal_white
                member(lightning, paint, a, c, .26)
                angle_brace(lightning, paint, a, b, .22)
                angle_brace(lightning, paint, a, d, .19)
                angle_brace(lightning, paint, b, c, .17)
                if i in (3, 4, 5):
                    mid = (floor+ceiling)/2
                    angle_brace(lightning, paint, point(u,v,mid), point(w,k,mid), .135)
        box(lightning, signal_red, x-1.64, x+1.64, y-1.64, y+1.64, work_z-.26, work_z)
        for (u,v), (w,k) in zip(corners, corners[1:]+corners[:1]):
            rail(lightning, signal_red, (x+1.57*u, y+1.57*v, work_z),
                 (x+1.57*w, y+1.57*k, work_z), 3.2)
        member(lightning, signal_white, (x,y,work_z), (x,y,GRADE+height), .114)
        a = atan2(-y, -x)
        z = GRADE+height*.65
        # The plate in the archival photo has four shallow red rows.
        for j in range(5):
            h = z+(j-2)*.72
            angle_brace(lightning, signal_red, Vector((x,y,0))+polar(a,1.91,h,-2.23),
                   Vector((x,y,0))+polar(a,1.91,h,2.23), .25)
        for offset in (-2.18,-1.09,0,1.09,2.18):
            base = Vector((x,y,0))
            angle_brace(lightning, signal_red, base+polar(a,1.91,z-1.5,offset),
                   base+polar(a,1.91,z+1.5,offset), .16)
        for j in (-1.5,-.5,.5,1.5):
            for k in (-1.5,-.5,.5,1.5):
                base = Vector((x,y,0)) + polar(a,1.99,z+j*.72,k*1.09)
                L.mesh(lightning, red, [base+polar(a,.05,v,u) for u,v in
                                       [(-.365,-.19),(.365,-.19),(.365,.19),(-.365,.19)]],
                       [(0,1,2,3)])
        for y_offset in (-.92, .92):
            member(lightning, signal_red, Vector((x,y,0))+polar(a,.86,z-1.15,y_offset),
                   Vector((x,y,0))+polar(a,1.98,z-1.15,y_offset), .19)

    for (x,y), height in zip([(-18,-18.9), (-16,19.8), (21,-19.1), (31,19.6)], PHOTO_LIGHT_HEIGHTS):
        box(lights, panel, x-1.08, x+1.08, y-1.08, y+1.08, GRADE, GRADE+.24)
        h = GRADE+height
        levels = [GRADE+.24, *(GRADE+height*f for f in (.19,.38,.57,.76)), h-2.38]
        corners = [(1,1),(-1,1),(-1,-1),(1,-1)]
        for (u,v), (w,k) in zip(corners, corners[1:]+corners[:1]):
            for i, (floor, ceiling) in enumerate(zip(levels, levels[1:])):
                low = .86-.47*(floor-GRADE)/height
                high = .86-.47*(ceiling-GRADE)/height
                a, b = (x+u*low,y+v*low,floor), (x+w*low,y+k*low,floor)
                c, d = (x+u*high,y+v*high,ceiling), (x+w*high,y+k*high,ceiling)
                angle_brace(lights, steel, a, c, .18)
                angle_brace(lights, steel, a, b, .125)
                angle_brace(lights, steel, a if i%2 else b, d if i%2 else c, .128)
        a = atan2(-y, -x)
        center = Vector((x,y,0))
        # Open 4 by 5 lamp rack with visible air gaps between the reflectors.
        for offset in (-2.12,-1.06,0,1.06,2.12):
            angle_brace(lights, light_frame, center+polar(a,.44,h-4.54,offset),
                   center+polar(a,.44,h,offset), .104)
        for i in range(6):
            z = h-4.53+i*.9
            angle_brace(lights, light_frame, center+polar(a,.44,z,-2.12),
                   center+polar(a,.44,z,2.12), .097)
        for j in (-1.5,-.5,.5,1.5):
            for i in range(5):
                pos = center+polar(a,.46,h-.47-i*.90,j*1.06)
                frame = [(1,1),(-1,1),(-1,-1),(1,-1)]
                vertices = [pos+polar(a,depth,v*half_h,u*half_w)
                            for depth, half_w, half_h in [(-.08,.36,.26),(.14,.41,.30)]
                            for u,v in frame]
                L.mesh(lights, dark, vertices, [(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)])
                L.mesh(lights, ceramic, [pos+polar(a,.141,v*.247,u*.351) for u,v in frame],
                       [(3,2,1,0)])

    railing = L.node("perimeter_railing", (0,0,GRADE), root)
    # The western rollout entrance, flame outlets and four MST rail lanes stay open.
    for side in (-1, 1):
        for x0,x1 in [(-33.2,-9.15), (9.15,34.8)]:
            rail(railing, signal_red, (x0,side*27.9,GRADE), (x1,side*27.9,GRADE), 2.9, bar=.11)
        rail(railing, signal_red, (-33.2,side*27.9,GRADE), (-33.2,side*4.55,GRADE), 2.9, bar=.11)
        rail(railing, signal_red, (34.8,side*27.9,GRADE), (34.8,side*16.44,GRADE), 2.9, bar=.11)
        rail(railing, signal_red, (34.8,side*16.44,GRADE), (90.52,side*16.44,GRADE), 4.6, bar=.11)
        rail(railing, signal_red, (90.52,side*16.44,GRADE), (90.52,side*4.55,GRADE), 2.9, bar=.11)

    estimates = {
        "launch_table": "추정: 콘크리트 링과 상판 지름·단차·도색, 개구와 받침·장착부의 치수는 기존 Proton-K 메시의 발과 노즐에 맞췄다.",
        "vault_and_flame_ducts": "추정: 약 8 m 깊이를 사용했다. 지하 설비 내부는 생략했다. 6개 경로는 양측으로 3개씩 분기하고, 구획·경사·내화 라이너·외부 출구 형상은 근사했다.",
        "mst": "추정: 2009 ILS 도면의 전체 치수를 2000년 형태의 척도로 사용했다. 승강기·트러스·발판·차폐판·도색·보기의 세부 외형과 레일 간격 추정. 플랫폼의 접이식 연장판은 생략. 반경 약 100 m 이내에 탑이 보이도록 약 340 m 철수를 72 m로 압축했다.",
        "support_arms": "추정: 6개 받침의 형상·옅은 적갈색 도장·미끄럼 철수량은 시각적 근사이며 실제 철수 기구의 운동을 복제하지 않는다.",
        "fixed_tower": "추정: 고정 케이블 마스트의 높이·배치·구조·적갈색 도장, 분리 커넥터의 형상과 이동량. 실제 하부 전기 연결판은 단순화했다.",
        "lighting_lightning_apron": "추정: 피뢰탑과 조명탑의 수·위치·높이·도색·등기구, 콘크리트 앞마당과 제방·해치·철로의 범위와 외형. 실제 방위 미적용.",
    }
    L.export(OUT, asset="Baikonur Proton launch pad (Sites 81 / 200)",
             references=[PMPG, ZVEZDA, NASA, PAD],
             reference_dimensions_m={
                 "mst_width": 30.400, "mst_depth": 30.515, "mst_height_from_rail": 77.440,
                 "flame_duct_depth_approx": 8, "apron_grade_model_y": GRADE,
                 "runtime_ground_model_y": FLOOR, "attach_vehicle_model_y": 0,
                 "table_throat_diameter_model": 8.06, "mst_travel_model": PARK,
                 "lightning_height_from_apron_estimate": [min(PHOTO_LIGHTNING_HEIGHTS), max(PHOTO_LIGHTNING_HEIGHTS)],
                 "floodlight_height_from_apron_estimate": [min(PHOTO_LIGHT_HEIGHTS), max(PHOTO_LIGHT_HEIGHTS)]},
             articulation=motion, ground_y_m=FLOOR, apron_y_m=GRADE,
             notes="Site 81 Pad 23 circa July 2000 as a representative exterior for Sites 81/200. "
                   "Default: MST parked; supports at rest under the vehicle. +X points toward parked MST. "
                   "Duct mouths open on both glTF Z sides. Apply no offset to Proton-K at attach_vehicle.",
             photo_review_reference="User attachment proton_pad.jpg, upper right and lower left panels.",
             estimated_or_simplified=estimates)




def review(folder):
    """Re-import both exported assets, check contact and motion, and make review views."""
    import json
    from mathutils.bvhtree import BVHTree

    def load(path):
        previous = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        bpy.context.view_layer.update()
        return sorted(set(bpy.context.scene.objects)-previous, key=lambda obj: obj.name)

    def meshes(objects):
        return [obj for obj in objects if obj.type == "MESH"]

    def geometry(objects):
        vertices, triangles = [], []
        for obj in meshes(objects):
            obj.data.calc_loop_triangles()
            triangles.extend(tuple(i+len(vertices) for i in face.vertices)
                             for face in obj.data.loop_triangles)
            vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        return vertices, triangles

    def tree(data, rise=0):
        points, faces = data
        return BVHTree.FromPolygons([v+Vector((0, 0, rise)) for v in points], faces,
                                   all_triangles=True)

    def section(data, z, half_width):
        points, triangles = data
        lines = []
        for triangle in triangles:
            cycle = [points[i] for i in triangle]
            if any(min(abs(v.x), abs(v.y)) > 2*half_width for v in cycle):
                continue
            hits = [a.lerp(b, (z-a.z)/(b.z-a.z)) for a,b in zip(cycle, cycle[1:]+cycle[:1])
                    if min(a.z,b.z) <= z < max(a.z,b.z)]
            if len(hits) == 2 and any(max(abs(v.x), abs(v.y)) < half_width for v in hits):
                lines.append([[round(v.x, 4), round(v.y, 4)] for v in hits])
        return lines

    L.reset()
    pad_objects = load(OUT)
    rocket_objects = load(ROCKET)
    pad = geometry(pad_objects)
    vehicle = geometry(rocket_objects)
    vehicle_tree = tree(vehicle)
    attach = bpy.data.objects["attach_vehicle"]
    mst = bpy.data.objects["mst"]
    support = [bpy.data.objects[f"support_arm_{i}"] for i in range(6)]
    umbilical = bpy.data.objects["umbilical_0"]

    assert attach.matrix_world.translation.length < 1e-6
    assert abs(min(v.z for v in pad[0])-FLOOR) < 1e-5
    tower_points, _ = geometry(list(mst.children_recursive))
    tower_extents = [max(v[i] for v in tower_points)-min(v[i] for v in tower_points)
                     for i in range(3)]
    assert all(abs(a-b) < .002 for a,b in zip(tower_extents, (30.515, 30.4, 77.44))), tower_extents
    assert max(v.xy.length for v in pad[0]) < 101

    # With the seats at zero, the rocket surface touches all six shoes without
    # burying the nozzle rims or the base of the tanks in the table.
    for a, arm in zip(ANGLES, support):
        ray = polar(a, 3.52, -.20)
        up = Vector((0, 0, 1))
        p, _, _, _ = vehicle_tree.ray_cast(ray, up, .21)
        q, _, _, _ = tree(geometry(list(arm.children_recursive))).ray_cast(
            polar(a, 3.52, .05), -up, .06)
        assert p is not None and q is not None and abs(p.z-q.z) < 1e-5, arm.name

    near_vehicle = tree(vehicle, .0001)
    assert not tree(pad).overlap(near_vehicle), "Secured pad touches the raised vehicle"
    parked = mst.location.copy()
    # The low and mid-level members remain clear even as the tower passes through
    # the pad centre. Sampling evaluates the reimported triangles at 0.5 m steps.
    mst_members = meshes(mst.children_recursive)
    tower_meshes = set(mst_members)
    fixed = tree(geometry([obj for obj in pad_objects if obj not in tower_meshes]))
    lightning_points, _ = geometry(bpy.data.objects["lightning"].children_recursive)
    for sign_x in (-1, 1):
        for sign_y in (-1, 1):
            assert max(v.z for v in lightning_points if v.x*sign_x > 0 and v.y*sign_y > 0) > max(
                v.z for v in vehicle[0])
    railing_points, _ = geometry(bpy.data.objects["perimeter_railing"].children_recursive)
    assert min(abs(v.y) for v in railing_points if v.x < 0) > 4.4
    photo_parts = tree(geometry([
        obj for name in ("lightning", "lighting", "perimeter_railing")
        for obj in bpy.data.objects[name].children_recursive
    ]))
    wheel_mesh = next(obj for obj in mst_members if obj.active_material.name.startswith("wheel_treads"))
    body_tree_objects = [obj for obj in mst_members if obj != wheel_mesh]
    for step in range(int(PARK*2)+1):
        travel = step*.5
        mst.location.x = travel
        bpy.context.view_layer.update()
        # Track/wheel contacts are expected. Check the rest separately.
        assert not tree(geometry(body_tree_objects)).overlap(fixed), f"MST structure at x={travel}"
        moving_tower = tree(geometry(mst_members))
        assert not moving_tower.overlap(vehicle_tree), f"MST/vehicle at x={travel}"
        assert not moving_tower.overlap(photo_parts), f"MST/railings or lighting at x={travel}"

    for i in range(9):
        for a, arm in zip(ANGLES, support):
            base = polar(a, 4.80, -.68)
            arm.location = base+polar(a, .72*i/8, 0)
        umbilical.location.x = -.45+.64*i/8
        bpy.context.view_layer.update()
        assert not tree(geometry(pad_objects)).overlap(near_vehicle), f"Hold-down stroke {i}"
    for rise in (.001, .05, .14, .5, 1, 3, 10, 25, 45, 65, 80):
        assert not tree(geometry(pad_objects)).overlap(tree(vehicle,rise)), f"Lift height {rise}"
    for a, arm in zip(ANGLES, support):
        arm.location = polar(a, 4.8, -.68)
    umbilical.location.x = -.45

    # Section the upper decks with the tower over the pad.
    mst.location.x = 0
    bpy.context.view_layer.update()
    section_pad = geometry(pad_objects)
    cuts = []
    for height, width in [(-4.15, 30), (-.10, 8), (.045, 8), (8.23, 17),
                          (27.78, 17), (53.78, 17)]:
        cuts.append(dict(height=height, width=width, pad=section(section_pad, height, width),
                         vehicle=section(vehicle, height, width)))
    (folder/"sections.json").write_text(json.dumps(cuts), encoding="utf-8")
    label = (f"Verified: attach {tuple(attach.matrix_world.translation)}, "
             f"floor {FLOOR}, 6 contact shoes, MST 145 poses, "
             "9 release poses and 11 vehicle rises")
    print(label, flush=True)
    L.render4(folder, {"service": ((0, 0, 31), (-133, -122, 59), 104)}, pixels=700)
    mst.location = parked
    bpy.context.view_layer.update()
    L.render4(folder, {
        "front": ((29, 0, 34), (0, -200, 0), 150),
        "side": ((27, 0, 34), (-200, 0, 0), 98),
        "top": ((27, 0, 0), (0, 0, 200), 150),
        "oblique": ((26, 0, 27), (-110, -215, 130), 155),
        "base": ((1, 0, -.6), (-9, -18, 10), 24),
        "lights": ((24, -22, 32), (-65, 110, 14), 77),
    }, pixels=700)


if __name__ == "__main__":
    if "--review" in sys.argv:
        folder = Path(sys.argv[sys.argv.index("--review")+1])
        folder.mkdir(parents=True, exist_ok=True)
        review(folder)
    else:
        build()
