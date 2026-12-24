"""Build 1972 LC-36A. Pass -- --review or --review-mount followed by a folder to inspect."""
from math import cos, radians, sin, tau
from pathlib import Path
import json
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / "ground/cape_lc36.glb"
ROCKET = L.ASSETS / "library/early_missions/atlas_centaur.glb"
FLOOR, APRON, DECK = -9.0, -8.66, -3.05
RAIL_TOP = -8.42
MST_TRAVEL = 82.0
MST_SERVICE_X = -7.1
MST_HEIGHT, MST_DEPTH, MST_WIDTH = 52.7304, 21.336, 12.192
ARMS = (
    # Hinge Z, connector Z, +X contact face, retract angle about glTF -Z.
    (13.65, 17.0, 1.5273, 43),
    (18.12, 24.45, 1.5271, 30),
)
SUPPORT_STROKE = .51
ANGLES = [radians(45 + 90*i) for i in range(4)]
MOUNT_WALKWAYS = (2.90, 2.76)


def radial(a, r, z, side=0):
    return (r*cos(a)-side*sin(a), r*sin(a)+side*cos(a), z)


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def strip(n, m, x0, x1, yz):
    """Extrude a CCW profile in the Blender YZ plane along X."""
    k = len(yz)
    L.mesh(n, m, [(x, y, z) for x in (x0, x1) for y, z in yz],
           [tuple(reversed(range(k))), tuple(range(k, 2*k))] +
           [(i, (i+1)%k, (i+1)%k+k, i+k) for i in range(k)])


def rail(n, m, start, end, bays, height=.95):
    a, b = Vector(start), Vector(end)
    up = Vector((0, 0, height))
    for step in range(bays+1):
        p = a.lerp(b, step/bays)
        L.beam(n, m, p, p+up, .065)
    for h in (.48, 1):
        L.beam(n, m, a+up*h, b+up*h, .055)


def pipes(n, m, points, radius):
    for a, b in zip(points, points[1:]):
        L.tube(n, m, a, b, radius, 8)


def civil(n, concrete, road, refractory, dark, galvanized):
    # The throat is a real opening through the launch deck. The duct runs
    # under its +Blender Y wing to an open rectangular portal.
    for x0, x1, y0, y1 in (
        (-10, -2.4, -5.22, 5.22), (2.4, 15.5, -5.22, 5.22),
        (-2.4, 2.4, -5.22, -2.4), (-2.4, 2.4, 2.4, 5.22),
    ):
        box(n, concrete, x0, x1, y0, y1, -3.70, DECK)
    box(n, concrete, -10, -3.95, -4.9, 4.94, FLOOR, -3.7)
    box(n, concrete, 3.95, 15.5, -4.9, 4.94, FLOOR, -3.7)
    box(n, concrete, -3.95, 3.95, -5.15, -3.75, FLOOR, -3.7)
    for x in (-4.02, 4.02):
        box(n, refractory, x-.12, x+.12, -3.75, 5.2, -8.96, -3.701)
    strip(n, refractory, -3.903, 3.903, [
        (-3.75, FLOOR), (5.21, FLOOR), (5.21, -8.93), (3.75, -8.82),
        (2.7, -8.63), (1.45, -8.44), (.3, -8.33), (-.78, -8.01),
        (-1.62, -7.40), (-2.36, -6.46), (-2.91, -5.25), (-3.31, -3.72),
        (-3.75, -3.72),
    ])
    for x in (-4.10, 4.10):
        box(n, concrete, x-.25, x+.25, 4.89, 5.24, FLOOR, -3.7)
    box(n, concrete, -4.35, 4.35, 4.89, 5.25, -4.09, -3.7)
    for x in (-7.8, -5.9, 6.7, 10.1, 13.4):
        box(n, concrete, x-.15, x+.15, 4.94, 5.09, FLOOR, -3.72)
    for x in (-6.85, 8.5, 11.8):
        box(n, dark, x-.65, x+.65, 4.94, 4.98, -8.63, -6.2)
        box(n, galvanized, x-.05, x+.05, 4.98, 5.04, -7.7, -7.58)
    # Raised approach with concrete retaining walls reaching runtime grade.
    ramp = [(15.5, FLOOR), (42, FLOOR), (42, APRON+.04), (37, -7.94), (15.5, DECK)]
    for y0, y1, mat in ((-4.85, -4.48, concrete), (-4.48, 4.48, road),
                         (4.48, 4.85, concrete)):
        k = len(ramp)
        L.mesh(n, mat, [(x, y, z) for y in (y0, y1) for x, z in ramp],
               [tuple(range(k)), tuple(reversed(range(k, 2*k)))] +
               [(i+k, (i+1)%k+k, (i+1)%k, i) for i in range(k)])
    for y in (-4.73, 4.73):
        rail(n, galvanized, (15.58, y, -3.068), (37, y, -7.94), 9)
        rail(n, galvanized, (-9.86, y, DECK), (15.35, y, DECK), 12)


def mount(root, yellow, safety, steel, boot):
    n = L.node("launch_mount", (0, 0, DECK), root)
    for i, a in enumerate(ANGLES):
        L.plate(n, steel, radial(a, 2.71, -.17), (1.03, 1.29, .28), a)
        arm = L.node(f"support_arm_{i}", radial(a, 2.7, -.13), n)
        L.plate(arm, yellow, radial(a, 2.18, -.20), (1.06, .34, .19), a)
        # Four shoes sit beneath the existing tail skirt outside all three nozzle footprints.
        L.plate(arm, boot, radial(a, 1.485, -.064), (.38, .24, .128), a)
        L.plate(arm, steel, radial(a, 1.59, .11), (.20, .235, .22), a)
    # Two open-sided tubular trestles rise past the hold-down shoes and
    # flank the engine skirt. The fixed upper decks leave the flight axis open.
    for sign, deck_z in zip((-1, 1), MOUNT_WALKWAYS):
        y_end = 2.23 if sign < 0 else 1.93
        cap_z = deck_z-.19
        for end in (-1, 1):
            inner_foot = (sign*2.84, end*1.83, DECK+.17)
            outer_foot = (sign*4.27, end*(y_end+.30), DECK+.17)
            crown = (sign*1.97, end*(y_end-.18), cap_z)
            shoulder = (sign*3.27, end*(y_end-.12), cap_z)
            heel = (sign*3.29, end*(y_end+.04), -.63)
            for foot in (inner_foot, outer_foot):
                L.plate(n, yellow, (*foot[:2], DECK+.085), (.63,.58,.17))
            L.tube(n, yellow, inner_foot, crown, .167, 12)
            L.tube(n, yellow, outer_foot, shoulder, .195, 12)
            L.tube(n, yellow, heel, crown, .145, 12)
            L.tube(n, yellow, crown, shoulder, .169, 12)
            L.tube(n, yellow, inner_foot, shoulder, .105, 10)
            # Guide pedestals transfer their load into the legs below the deck.
            L.tube(n, yellow, inner_foot, (sign*2.08,end*1.97,-.34), .158, 12)
            L.tube(n, yellow, outer_foot, (sign*2.08,end*1.97,-.34), .123, 10)
            L.cylinder(n, yellow, .235, cap_z-.12, cap_z+.13, 12, crown[:2])
            L.cylinder(n, yellow, .248, cap_z-.13, cap_z+.12, 12, shoulder[:2])
            L.tube(n, yellow, (sign*3.27,end*(y_end-.12),cap_z),
                   (sign*3.48,-end*(y_end+.08),-1.42), .108, 10)
        for x in (1.97, 3.27):
            L.tube(n, yellow, (sign*x,-y_end,cap_z), (sign*x,y_end,cap_z), .151, 12)
        L.tube(n, yellow, (sign*3.29,-y_end,-.63), (sign*3.29,y_end,-.63), .139, 12)
        L.plate(n, steel, (sign*2.63,0,deck_z-.035), (1.36,2*y_end,.07))
        for i in range(9):
            y = y_end*(i-4)/4
            L.beam(n, yellow, (sign*1.985,y,deck_z-.105), (sign*3.275,y,deck_z-.105), .085)
        rail(n, safety, (sign*3.28,-y_end,deck_z), (sign*3.28,y_end,deck_z), 4, .78)
        rail(n, safety, (sign*1.99,y_end,deck_z), (sign*3.28,y_end,deck_z), 2, .78)
        end_rail_x = 2.32 if sign < 0 else 3.28
        rail(n, safety, (sign*1.99,-y_end,deck_z), (sign*end_rail_x,-y_end,deck_z), 1, .78)

    # The near walkway has a steep access ladder set into its short end.
    deck_z = MOUNT_WALKWAYS[0]
    for x in (-3.18, -2.55):
        L.beam(n, yellow, (x,-3.54,DECK+.05), (x,-2.14,deck_z+.76), .085)
    for i in range(20):
        f = (i+.70)/20
        y = -3.54+1.239*f
        z = DECK+.07+(deck_z-DECK-.07)*f
        L.tube(n, steel, (-3.18,y,z), (-2.55,y,z), .036, 8)


def tower(root, gray, red, grating, silver, rubber):
    n = L.node("tower", (7.13, 0, DECK), root)
    L.tower(n, gray, (7.4, 0), (2.55, 3.45), [DECK+.12, .65, 4.6, 8.55, 12.2], .25)
    L.tower(n, red, (7.4, 0), (2.55, 3.45), [12.2, 14.9, 18.286], .23)
    for z, paint in ((.65, gray), (4.6, gray), (8.55, gray), (12.2, red), (14.9, red),
                     (18.04, red)):
        box(n, grating, 6.01, 8.82, -2.04, 2.04, z-.16, z)
        rail(n, paint, (6.03, 2, z), (8.8, 2, z), 2)
        rail(n, paint, (6.03, -2, z), (8.8, -2, z), 2)
        rail(n, paint, (8.8, -2, z), (8.8, 2, z), 3)
    z_levels = [DECK, .65, 4.6, 8.55, 12.2, 14.9, 18.04]
    for low, high in zip(z_levels, z_levels[1:]):
        sign = 1 if z_levels.index(low)%2 == 0 else -1
        a, b = Vector((8.48, 1.6*sign, low)), Vector((8.48, -1.6*sign, high))
        for side in (-.37, .37):
            L.beam(n, gray, a+Vector((side, 0, 0)), b+Vector((side, 0, 0)), .095)
        for i in range(12):
            p = a.lerp(b, (i+.5)/12)
            L.plate(n, grating, p, (.72, .29, .06))
    for low, high, x0, x1 in ((9.85, 12.2, 8.80, 6.10), (12.2, 14.9, 6.10, 8.80)):
        for y in (2.16, 2.94):
            L.beam(n, red, (x0,y,low-.14), (x1,y,high-.14), .135)
        rail(n, red, (x0,2.94,low), (x1,2.94,high), 5, .83)
        for i in range(12):
            f = (i+.5)/12
            L.plate(n, grating, (x0+(x1-x0)*f, 2.55, low+(high-low)*f),
                    (.25,.78,.073))
        box(n, red, x0-.37, x0+.37, 1.76, 3.0, low-.14, low)
    box(n, red, 8.43, 9.17, 1.76, 3.0, 14.76, 14.90)
    L.beam(n, red, (8.67,1.70,8.55), (8.80,2.94,9.73), .14)
    for y in (-1.15, -.78, -.41, .04):
        pipes(n, silver, [(11, y, -2.69), (9.14, y, -2.69), (8.92, y, -2.46),
                          (8.92, y, 10.8), (8.46, y, 11.45), (8.46, y, 17.8)], .075)
    for x, y, high in ((7.94, -.97, 30.7), (6.55, .67, 27.64)):
        L.cylinder(n, gray, .08, 18.05, high, 8, (x,y))
        L.cylinder(n, red, .105, high-1.10, high, 8, (x,y))
    for i, (z, tip, x_face, _) in enumerate(ARMS):
        y = (-.56, .57)[i]
        # The connectors are centered on the +X meridian. The arm itself is
        # offset in Y, leaving both boom structures visually distinct.
        pivot = (5.74, y, z)
        arm = L.node(f"umbilical_{i}", pivot, n)
        for side in (-.19, .19):
            y0 = y+side
            a, b, c = (5.74, y0, z), (3.06, y0*.57, tip-.64), (1.80, side, tip)
            L.beam(arm, red, a, b, .16)
            L.beam(arm, red, b, c, .125)
            L.beam(arm, red, (a[0], a[1], a[2]-.32), (b[0], b[1], b[2]-.27), .125)
            for t in (.24, .50, .76):
                p = Vector(a).lerp(Vector(b), t)
                q = Vector(a).lerp(Vector(b), t-.20)-Vector((0, 0, .26))
                L.beam(arm, red, p, q, .083)
            pipes(arm, silver, [(5.82, y0, z+.19), (3.10, y0*.57, tip-.49),
                                (1.84, side*.9, tip+.18), (1.73, side*.56, tip+.06)], .047)
        L.tube(arm, silver, (5.74, y-.34, z), (5.74, y+.34, z), .225, 12)
        box(n, red, 5.74, 6.12, y-.36, y+.36, z-.24, z+.24)
        box(arm, silver, 1.79, 2.00, -.25, .25, tip-.20, tip+.17)
        box(arm, rubber, x_face, 1.81, -.13, .13, tip-.11, tip+.105)
        L.beam(arm, silver, (5.46, y, z-.49), (4.64, y*.82, z+(tip-z)*.49), .13)
    return n


def mobile_tower(root, gray, grating, silver, green, dark):
    parked_x = MST_SERVICE_X-MST_TRAVEL
    n = L.node("mst", (parked_x, 0, RAIL_TOP), root)
    x0, x1 = parked_x-MST_DEPTH/2+.24, parked_x+MST_DEPTH/2-.24
    y0, y1 = -MST_WIDTH/2+.24, MST_WIDTH/2-.24
    top = RAIL_TOP+MST_HEIGHT
    levels = [RAIL_TOP+1.14, -2.0, 2.7, 8.7, 14.7, 20.7, 26.7, 32.7, 36.3, 40, top-.45]
    for x in (x0, x1):
        for y in (y0, y1):
            L.beam(n, gray, (x,y,RAIL_TOP+.89), (x,y,top-.22), .37)
            for dx in (-.235,.235):
                axle_x = x+(.47 if x == x0 else -.47)+dx
                L.tube(n, dark, (axle_x,y-.245,RAIL_TOP+.23),
                       (axle_x,y+.245,RAIL_TOP+.23), .23, 12)
            bogie_x = x+(.47 if x == x0 else -.47)
            L.plate(n, gray, (bogie_x,y,RAIL_TOP+.68), (1.4,.48,.63))
    # Open vehicle-facing middle. The side frames stay beyond the pad and
    # the deep rear frame never crosses the launch axis on the rails.
    for a, b in (((x0,y0),(x1,y0)), ((x0,y1),(x1,y1)), ((x0,y0),(x0,y1))):
        for low, high in zip(levels, levels[1:]):
            L.beam(n, gray, (*a,low), (*b,low), .27)
            for i in range(2):
                u = Vector(a).lerp(Vector(b), i/2)
                v = Vector(a).lerp(Vector(b), (i+1)/2)
                L.beam(n, gray, (*u,low), (*v,high), .18)
                L.beam(n, gray, (u.x+.095,u.y+.095,high),
                       (v.x+.095,v.y+.095,low), .15)
    for z in levels[1:-1]:
        box(n, grating, x0+.27, x0+2.25, y0+.23, y1-.23, z-.18, z)
        for y in (y0+.55, y1-.55):
            box(n, grating, x0+2.25, x1-.20, y-.46, y+.46, z-.18, z)
            rail(n, silver, (x0+2.26, y*.92, z), (x1-.23, y*.92, z), 6, .77)
    for z in (36.3, 40, top-.45):
        L.beam(n, gray, (x1,y0,z), (x1,y1,z), .37)
    box(n, green, x0-.14, x0+.02, y0+.55, y1-.55, 12, 39.5)
    for y in (y0, y1):
        inset = .24 if y < 0 else -.24
        for z0, z1 in ((15.1,20.42),(21.05,26.42),(26.98,32.42),(32.98,39.5)):
            box(n, green, x0+.3,x0+5.95, y+inset-.08,y+inset+.08,z0,z1)
            for x in (x0+1.72,x0+3.14,x0+4.55):
                L.beam(n, silver, (x,y+inset-.105,z0), (x,y+inset-.105,z1), .072)
    box(n, silver, x0-.24, x1+.24, y0-.23, y1+.23, top-.65, top)
    for y in (y0+.85,y1-.85):
        L.beam(n, gray, (x0+.35,y,38.3), (x1-.37,y,38.3), .33)
    box(n, gray, x1-3.6, x1-2.7, -2.3, 2.3, 37.86, 38.31)
    return n


def utilities(root, gray, silver, concrete, road, warm):
    n = L.node("site_utilities", parent=root)
    box(n, road, -99.5, -77, -7.12, 7.12, FLOOR, APRON)
    box(n, road, -18, -10, -7.12, 7.12, FLOOR, APRON)
    for side in (-1,1):
        box(n, concrete, -99.4,4.22,side*5.856-.52,side*5.856+.52,FLOOR,-8.55)
        for y in (side*5.856-.155, side*5.856+.155):
            box(n, gray,-99.37,4.20,y-.054,y+.054,-8.55,RAIL_TOP)
        box(n, concrete,-99.49,-99.36,side*5.856-.36,side*5.856+.36,-8.55,-8.13)
    for (x,y,h,heads) in ((-28,10.4,15,3),(18,12.1,12,4),(-19,-13.5,10.3,2),
                          (36,-11.7,12.8,3),(-80,10.65,12,2)):
        box(n, concrete,x-.37,x+.37,y-.37,y+.37,FLOOR,APRON+.12)
        L.cylinder(n, gray, .12, APRON+.1, APRON+h, 10, (x,y))
        L.beam(n, gray, (x-heads*.23,y,APRON+h),(x+heads*.23,y,APRON+h),.10)
        for i in range(heads):
            xi=x+(i-(heads-1)/2)*.41
            box(n, gray, xi-.17,xi+.17,y-.16,y+.14,APRON+h,APRON+h+.23)
            box(n, warm, xi-.137,xi+.137,y+.14,y+.17,APRON+h+.025,APRON+h+.205)
    for x, y, length, radius in ((-22,11.65,7.1,1.15),(-21,15.0,6.5,1.18),
                                  (26,-12.5,8.9,1.38),(27,-17.4,5.7,.94)):
        z=APRON+radius+.62
        for dx in (-length*.27,length*.27):
            box(n, concrete, x+dx-.36,x+dx+.36,y-radius,y+radius,FLOOR,z-.60*radius)
        # Rounded pressure vessel heads and distinct saddles.
        frame = Matrix.Translation((x,y,z)) @ Matrix.Rotation(radians(90),4,'Y')
        L.lathe(n, silver, [(0,-length/2-.52),(.72*radius,-length/2-.39),
                (radius,-length/2),(radius,length/2),(.72*radius,length/2+.39),
                (0,length/2+.52)], 20, transform=frame)
        pipes(n, gray, [(x+length/2+.47,y,z),(x+length/2+.89,y,z),
                        (x+length/2+1.05,y,z-.22),(x+length/2+1.05,y,APRON+.45)], .14)
    for i in range(3):
        y = -3.25+i*.40
        pipes(n, silver, [(28,y-5.5,APRON+.57),(24,y-5.5,APRON+.57),
              (23,y-4.5,APRON+.57),(23,y-4.5,DECK-1.06),(22.43,y-3.93,DECK-.64),
              (17,y-3.93,DECK-.64),(16,y-2.93,DECK+.31),(10.0,y-2.93,DECK+.31)], .116)
    for y, z, radius in ((5.42,-3.37,.13), (5.70,-3.69,.15), (5.94,-4.02,.10)):
        pipes(n, silver, [(4.68,y-.28,z+.24),(4.68,y-.16,z+.10),(4.68,y,z),
                          (14.66,y,z),(15.22,y+.12,z-.43),(15.22,y+.12,-7.42),
                          (15.47,y+.37,-7.80),(18.81,y+.37,-7.80)], radius)
        for x in (5.05, 8.13, 11.24, 14.22):
            L.beam(n, gray, (x,5.20,z-.15), (x,y+.13,z-.15), .10)
    box(n, concrete, -15.2,-10.4,9.3,12.6,FLOOR,-5.37)
    box(n, gray, -15.33,-10.27,9.20,12.69,-5.37,-5.16)
    box(n, gray, -13.82,-12.57,9.24,9.30,-8.62,-6.4)


def build():
    L.reset()
    concrete = L.pbr("aged_concrete", "969083", .02, .88)
    road = L.pbr("paving", "736f67", .0, .91)
    refractory = L.pbr("heat_stained_liner", "4a4842", .28, .82)
    gray = L.pbr("gray_structural_steel", "737c7d", .37, .57)
    red = L.pbr("red_oxide_paint", "a74838", .24, .58)
    yellow = L.pbr("launcher_yellow", "d4a229", .22, .55)
    safety = L.pbr("handrail_yellow", "d9b450", .18, .57)
    silver = L.pbr("galvanized_metal", "a7adb0", .54, .45)
    dark = L.pbr("dark_hardware", "383b3b", .46, .66)
    grating = L.pbr("walkway_steel", "555954", .36, .79)
    green = L.pbr("muted_mst_cladding", "53695d", .23, .68)
    warm = L.pbr("floodlight_glass", "e4d8b8", .18, .30)

    root = L.node("cape_lc36")
    L.node("attach_vehicle", parent=root)
    civil(L.node("pad", parent=root), concrete, road, refractory, dark, silver)
    mount(root, yellow, safety, grating, dark)
    tower(root, gray, red, grating, silver, dark)
    mobile_tower(root, gray, grating, silver, green, dark)
    utilities(root, gray, silver, concrete, road, warm)

    articulation = {
        "mst": {"axis": [-1,0,0], "service_m": 0, "parked_m": MST_TRAVEL,
                "default_m": MST_TRAVEL, "origin_reference": "at parked position",
                "service_offset_from_file_m": [MST_TRAVEL,0,0]},
    }
    for i, (_, _, _, angle) in enumerate(ARMS):
        articulation[f"umbilical_{i}"] = {"axis": [0,0,-1], "connected_deg": 0,
                                         "retracted_deg": angle, "default_deg": 0}
    for i, a in enumerate(ANGLES):
        articulation[f"support_arm_{i}"] = {
            "axis": [cos(a), 0, -sin(a)], "secured_m": 0,
            "released_m": SUPPORT_STROKE, "default_m": 0,
        }
    L.export(OUT, asset="Cape Canaveral LC-36A | Pioneer 10-era Atlas-Centaur launch pad",
             references=[
                 "https://commons.wikimedia.org/wiki/File:Atlas_Centaur_27_with_Pioneer_10_on_launch_pad.jpg",
                 "https://ntrs.nasa.gov/api/citations/19680027499/downloads/19680027499.pdf#page=12",
                 "https://www.govinfo.gov/content/pkg/SERIALSET-12485_00_00-006-0468-0000/pdf/SERIALSET-12485_00_00-006-0468-0000.pdf#page=161",
                 "https://science.nasa.gov/mission/pioneer-10/",
             ],
             reference_dimensions_m={
                 "early_report_mast_height": 21.336, "early_report_mst_height": MST_HEIGHT,
                 "early_report_mst_base": [MST_DEPTH, MST_WIDTH], "early_report_mst_travel": 91.44,
                 "model_mst_travel": MST_TRAVEL, "atlas_centaur_glb_height": 32.0,
                 "apron_y": APRON, "runtime_ground_y": FLOOR, "deck_y": DECK,
                 "mount_walkway_y_estimate": list(MOUNT_WALKWAYS),
                 "throat_width_estimate": 4.8, "portal_width_estimate": 7.70,
                 "portal_clear_height_estimate": 4.84,
             },
             articulation=articulation, ground_y_m=FLOOR, apron_y_m=APRON,
             notes="LC-36A around March 1972. Atlas-Centaur is a separate GLB at attach_vehicle with "
                   "no offset or rotation. Fixed tower +X, MST parked -X, exhaust exit -Z. "
                   "Booms connected and shoes secured in the file. Retract booms and release shoes before ascent. "
                   "Cup and cable disconnects are visually fitted to the exterior of the existing rocket model.",
             estimated_or_simplified={
                 "sources": "User-supplied lc36_wide.jpg and lc36_zoom.jpg are visual references.",
                 "civil": "Estimate: deck elevation, ramp grade and direction, duct and deflector geometry, "
                          "and lower door and wall details. Surrounding ground follows the outlet floor.",
                 "mount": "The elevated flanking tube frames, outward braces and railings follow the AC-27 "
                          "close-up. Estimate: walkway heights, opposite-side framing, tube and brace sizes, "
                          "access ladder, four shoe locations and release strokes. The Atlas GLB has a simplified tail.",
                 "tower": "Estimate: tower footprint and antenna heights, deck and stair details, pipe routing, "
                          "boom pivots, tips and retraction angles. Red upper work decks follow AC-27 photography.",
                 "mst": "Estimate: cladding extent and color in 1972, platform levels and hoists, rail bed "
                        "and travel heading. Travel is shortened from 91.44 to 82 m to fit the scene radius.",
                 "utilities": "Estimate: locations and sizes of tanks, lamp posts and utility buildings, "
                              "equipment paint and visible pipe runs. Geographic orientation is unverified.",
             })



def load(path):
    previous = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return sorted(set(bpy.context.scene.objects)-previous, key=lambda obj: obj.name)


def geometry(objects):
    points, triangles = [], []
    for obj in objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            triangles.extend(tuple(i+len(points) for i in t.vertices)
                             for t in obj.data.loop_triangles)
            points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points, triangles


def tree(data, rise=0):
    points, faces = data
    if rise:
        points = [v+Vector((0,0,rise)) for v in points]
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def section(data, z, width):
    points, faces = data
    lines = []
    for face in faces:
        verts = [points[i] for i in face]
        hits = [a.lerp(b, (z-a.z)/(b.z-a.z)) for a,b in zip(verts, verts[1:]+verts[:1])
                if min(a.z,b.z) <= z < max(a.z,b.z)]
        if len(hits) == 2 and any(max(abs(v.x),abs(v.y)) < width for v in hits):
            lines.append([(round(v.x,4),round(v.y,4)) for v in hits])
    return lines


def projected_radius(triangle):
    a, b, c = triangle
    edges = (b-a, c-b, a-c)
    if abs(edges[0].cross(edges[1])) > 1e-10:
        sides = [p.cross(edge) for p, edge in zip(triangle, edges)]
        if min(sides) >= 0 or max(sides) <= 0:
            return 0.0
    radii = []
    for p, edge in zip(triangle, edges):
        t = min(1, max(0, -p.dot(edge)/edge.length_squared)) if edge.length_squared else 0
        radii.append((p+t*edge).length)
    return min(radii)


def review_mount(folder):
    L.reset()
    previous = folder/"before.glb"
    if previous.is_file():
        L.compare(L.nodes(previous), OUT)
    load(OUT)
    vehicle = geometry(load(ROCKET))
    mount = bpy.data.objects["launch_mount"]
    shoes = [bpy.data.objects[f"support_arm_{i}"] for i in range(len(ANGLES))]
    initial = [shoe.location.copy() for shoe in shoes]
    vehicle_tree = tree(vehicle)
    just_lifted = tree(vehicle, .001)
    for a, shoe in zip(ANGLES, shoes):
        p, _, _, _ = vehicle_tree.ray_cast(radial(a,1.335,-.14), (0,0,1), .18)
        q, _, _, _ = tree(geometry(shoe.children_recursive)).ray_cast(
            radial(a,1.335,.045), (0,0,-1), .09)
        assert p is not None and q is not None and abs(p.z-q.z) < 1e-5, shoe.name
    for step in range(25):
        for a, shoe, origin in zip(ANGLES, shoes, initial):
            shoe.location = origin+Vector(radial(a, SUPPORT_STROKE*step/24, 0))
        bpy.context.view_layer.update()
        released = geometry(mount.children_recursive)
        assert not tree(released).overlap(just_lifted), f"Release pose {step}/24"

    # Project the released mount onto the horizontal plane. An empty
    # vertical cylinder guarantees clearance at any lift height.
    points, faces = released
    min_radius = min(projected_radius(tuple(points[i].xy for i in f)) for f in faces)
    margin = min_radius-max(v.xy.length for v in vehicle[0])
    assert margin > 0, f"Vertical ascent margin: {margin:.4f} m"
    print(f"Mount: 4 support contacts, 25 release poses, vertical swept-envelope "
          f"clearance at least {margin:.3f} m after release.", flush=True)
    for shoe, origin in zip(shoes, initial):
        shoe.location = origin
    bpy.context.view_layer.update()
    L.render4(folder, {
        "mount_front": ((0,0,.35),(0,30,3.5),15),
        "mount_oblique": ((.3,0,1.1),(13,27,12),15),
        "mount_reverse": ((-.3,0,1.1),(-16,-29,13),15),
    }, pixels=760, samples=8)


def review(folder):
    L.reset()
    pad_objects = load(OUT)
    rocket_objects = load(ROCKET)
    vehicle = geometry(rocket_objects)
    vehicle_tree = tree(vehicle)
    pad = geometry(pad_objects)
    pad_tree = tree(pad)
    attach = bpy.data.objects["attach_vehicle"]
    mst = bpy.data.objects["mst"]
    arms = [bpy.data.objects[f"umbilical_{i}"] for i in range(len(ARMS))]
    for arm in arms:
        arm.rotation_mode = "XYZ"
    shoes = [bpy.data.objects[f"support_arm_{i}"] for i in range(len(ANGLES))]
    parked = mst.location.copy()

    assert attach.matrix_world.translation.length < 1e-6
    assert abs(min(v.z for v in pad[0])-FLOOR) < 1e-5
    assert max(v.xy.length for v in pad[0]) < 101
    assert abs(max(v.z for v in vehicle[0])-32.0) < 1e-4
    mast_points, _ = geometry(mst.children_recursive)
    extents = [max(v[i] for v in mast_points)-min(v[i] for v in mast_points) for i in range(3)]
    assert all(abs(a-b) < .04 for a,b in zip(extents,(MST_DEPTH,MST_WIDTH,MST_HEIGHT))), extents

    for a, shoe in zip(ANGLES, shoes):
        p,_,_,_ = vehicle_tree.ray_cast(radial(a,1.335,-.14), (0,0,1), .18)
        q,_,_,_ = tree(geometry(shoe.children_recursive)).ray_cast(
            radial(a,1.335,.045), (0,0,-1), .09)
        assert p is not None and q is not None and abs(p.z-q.z) < 1e-5, shoe.name
    assert not pad_tree.overlap(tree(vehicle, .001)), "Unexpected assembled overlap"
    for (z, tip, x_face, _), arm in zip(ARMS, arms):
        p,_,_,_ = vehicle_tree.ray_cast((3,0,tip), (-1,0,0), 2)
        q,_,_,_ = tree(geometry(arm.children_recursive)).ray_cast((1,0,tip),(1,0,0),1)
        assert p and q and .0005 < q.x-p.x < .004, (arm.name,p,q,x_face)
    for x,y in ((.74725,0),(-.373625,.647137),(-.373625,-.647137)):
        hit,_,_,_ = pad_tree.ray_cast((x,y,-.01),(0,0,-1),10)
        assert hit and -8.6 < hit.z < -8.0, hit
    for x in (-3.7,0,3.7):
        hit,_,_,_ = pad_tree.ray_cast((x,6,-6),(0,-1,0),12)
        assert hit and hit.y < 0, (x,hit)

    cuts = [
        {"height":z, "width":width, "pad":section(pad,z,width),
         "vehicle":section(vehicle,z,width)}
        for z,width in ((-6,12),(-.04,5),(.15,5),(3,10),(17,10),(24.45,10))
    ]
    for step in range(25):
        for arm, (_,_,_,angle) in zip(arms, ARMS):
            arm.rotation_euler.y = radians(angle*step/24)
        for shoe, a in zip(shoes,ANGLES):
            dx,dy,_ = radial(a,SUPPORT_STROKE*step/24,0)
            shoe.location.x = 2.7*cos(a)+dx
            shoe.location.y = 2.7*sin(a)+dy
        bpy.context.view_layer.update()
        boom_trees = [tree(geometry(arm.children_recursive)) for arm in arms]
        assert not boom_trees[0].overlap(boom_trees[1]), f"Boom/boom at {step}/24"
        assert all(not b.overlap(vehicle_tree) for b in boom_trees), f"Boom/Atlas at {step}/24"
        assert not tree(geometry(pad_objects)).overlap(tree(vehicle,.001)), f"Release {step}/24"

    retracted = tree(geometry(pad_objects))
    for rise in [.001, .05] + [i*.25 for i in range(1,201)]:
        lifted = tree(vehicle,rise)
        if retracted.overlap(lifted):
            clashes = [o.name for o in pad_objects if o.type == "MESH"
                       and tree(geometry([o])).overlap(lifted)]
            raise AssertionError(f"Rise {rise:.3f} m: {clashes}")

    moving = set(mst.children_recursive)
    non_wheels = [o for o in moving if o.active_material.name != "dark_hardware"]
    fixed = tree(geometry([o for o in pad_objects if o not in moving]))
    for step in range(round(MST_TRAVEL*2)+1):
        mst.location.x = MST_SERVICE_X-step*.5
        bpy.context.view_layer.update()
        gantry = tree(geometry(non_wheels))
        assert not gantry.overlap(fixed), f"MST/fixed at {step*.5} m"
        assert not gantry.overlap(vehicle_tree), f"MST/Atlas at {step*.5} m"
    mst.location = parked
    for arm in arms:
        arm.rotation_euler.y = 0
    for shoe,a in zip(shoes,ANGLES):
        shoe.location.x,shoe.location.y = 2.7*cos(a),2.7*sin(a)
    bpy.context.view_layer.update()

    (folder/"sections.json").write_text(json.dumps(cuts), encoding="utf-8")
    print("Verified: 4 support contacts, 2 boom interfaces, 3 clear nozzle paths, open duct, "
          "25 release poses, 202 ascent heights, 165 MST positions, 6 sections.", flush=True)
    ground = L.node("review_ground")
    L.plate(ground, L.pbr("studio_grade", "858474", 0, .9),
            (-27,0,FLOOR-.054), (310,310,.1))
    L.render4(folder, {
        "front": ((-28,0,17),(0,180,0),151),
        "side": ((0,0,16),(150,0,0),65),
        "top": ((-29,0,2),(0,0,190),154),
        "oblique": ((-28,0,15),(-61,126,56),153),
        "reference": ((-3,0,12),(24,100,11),53),
        "stand": ((1,1,-1),(9,16,7),21),
    }, pixels=690, samples=5)


if __name__ == "__main__":
    if "--review-mount" in sys.argv or "--review" in sys.argv:
        option = "--review-mount" if "--review-mount" in sys.argv else "--review"
        folder = Path(sys.argv[sys.argv.index(option)+1])
        folder.mkdir(parents=True, exist_ok=True)
        (review_mount if option == "--review-mount" else review)(folder)
    else:
        build()
