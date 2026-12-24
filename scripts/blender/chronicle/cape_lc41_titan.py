"""1975–77 LC-41, with the mobile service tower and umbilicals parked."""

import json
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import _lib as L

MODELS = HERE.parents[2] / "frontend/public/assets/models/chronicle"
OUT = MODELS / "ground/cape_lc41_titan.glb"
ROCKET = MODELS / "library/titan/titan_iiie_centaur.glb"
GRADE = -3.7
FLOOR = -8.2
RAIL_TOP = -3.47
PARK = 54
ROOF = 50.32
TRACKS = (-10.25, -8.8, -6.95, -5.52, 4.32, 5.12, 5.61, 7.04)
ARM_LEVELS = (9.5, 20.3, 31.1, 37.8)


def box(node, material, x0, x1, y0, y1, z0, z1):
    L.plate(node, material, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def slab(node, material, outline, bottom):
    """Close a sloped top contour down to the near-field ground plane."""
    count = len(outline)
    verts = [(x, y, bottom) for x, y, _ in outline] + outline
    sides = [(i, (i+1) % count, (i+1) % count+count, i+count) for i in range(count)]
    L.mesh(node, material, verts, sides + [tuple(reversed(range(count))),
                                           tuple(range(count, 2*count))])


def paving_mark(node, material, x0, x1, y0, y1, height):
    L.mesh(node, material, [(x0, y0, height), (x1, y0, height),
                            (x1, y1, height), (x0, y1, height)], [(0, 1, 2, 3)])


def railing(node, material, a, b, posts):
    a, b = Vector(a), Vector(b)
    for height in (.49, 1.02):
        offset = Vector((0, 0, height))
        L.beam(node, material, a+offset, b+offset, .043)
    for step in range(posts+1):
        p = a.lerp(b, step/posts)
        L.beam(node, material, p, p+Vector((0, 0, 1.02)), .048)


def label(node, material, words, at, size, max_width):
    text = bpy.data.curves.new("sign_lettering", "FONT")
    text.body = words
    text.size = size
    text.align_x = 'CENTER'
    text.resolution_u = 4
    obj = bpy.data.objects.new("sign_lettering", text)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.object
    width = max(v.co.x for v in obj.data.vertices)-min(v.co.x for v in obj.data.vertices)
    scale = min(1, max_width/width)
    L.mesh(node, material, [(at[0]+v.co.x*scale, at[1], at[2]+v.co.y)
                            for v in obj.data.vertices], [tuple(p.vertices) for p in obj.data.polygons])
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(text)


def build():
    L.reset()
    concrete = L.pbr("apron", "a9a59a", rough=.9)
    cast = L.pbr("formwork_concrete", "a4a098", rough=.88)
    refractory = L.pbr("heat_stained_concrete", "71695f", rough=.94)
    joint = L.pbr("pavement_joint", "747066", rough=.92)
    grass = L.pbr("coastal_grass", "65694b", rough=1)
    verge = L.pbr("grass_tread", "77794f", rough=1)
    blue = L.pbr("blue_gray_siding", "425363", .15, .68)
    blue_rib = L.pbr("raised_siding", "526373", .18, .66)
    deep = L.pbr("shadowed_steel", "37424b", .24, .7)
    steel = L.pbr("galvanized_frame", "69737a", .27, .62)
    edge = L.pbr("steel_grating", "838b8b", .25, .67)
    rail = L.pbr("track_head", "707777", .56, .5)
    wheel = L.pbr("dark_running_gear", "343b3e", .45, .65)
    mount = L.pbr("dull_olive_transporter", "6e6951", .18, .72)
    shoe = L.pbr("restraint_steel", "8f8472", .44, .64)
    white = L.pbr("warm_white_painted_masonry", "dcd7c9", rough=.85)
    roof = L.pbr("weathered_roof", "aba9a1", rough=.87)
    ink = L.pbr("navy_sign_paint", "23304a", rough=.82)
    glass = L.pbr("dark_glazing", "3c4b51", .16, .3)
    cable = L.pbr("hose_and_cable", "29323a", rough=.73)

    root = L.node("cape_lc41_titan")
    L.node("attach_vehicle", parent=root)
    ground = L.node("apron", (0, 0, GRADE), root)
    trench = L.node("flame_trench", (0, 0, FLOOR), root)
    railway = L.node("railway", (0, 0, RAIL_TOP), root)
    table = L.node("launch_table", parent=root)
    building = L.node("age_building", (18, -21, GRADE), root)
    pipes = L.node("pipe_rack", (0, 0, GRADE), root)
    tower = L.node("tower", (7.75, 0, GRADE), root)
    mst = L.node("mst", (0, PARK, RAIL_TOP), root)

    # The cut is open to the west end of the model. All exposed side walls meet FLOOR.
    for x0, x1, y0, y1 in ((-36, 30, -27, -5), (-36, 30, 5, 25),
                            (5, 30, -5, 5), (-13, 14, 25, 84)):
        box(ground, concrete, x0, x1, y0, y1, FLOOR, GRADE)
        for x in range(int(x0)+5, int(x1), 5):
            paving_mark(ground, joint, x-.016, x+.016, y0+.03, y1-.03, GRADE+.008)
        for y in range(int(y0)+7, int(y1), 7):
            paving_mark(ground, joint, x0+.03, x1-.03, y-.016, y+.016, GRADE+.007)
    box(trench, refractory, -36, 5, -4.18, 4.18, FLOOR, FLOOR+.15)
    for sign in (-1, 1):
        # Lined cheeks flare at the apron surface.
        verts = [(x, sign*y, z) for x in (-36, 5)
                 for y, z in ((4.18, FLOOR), (5, FLOOR), (5, GRADE))]
        faces = [(2, 5, 4, 1), (0, 3, 5, 2), (1, 4, 3, 0), (0, 2, 1), (3, 4, 5)]
        L.mesh(trench, cast, verts, faces if sign == 1 else [f[::-1] for f in faces])
        railing(trench, steel, (-35, sign*5.15, GRADE), (-8.6, sign*5.15, GRADE), 10)
        railing(trench, steel, (-35.5, sign*6.1, GRADE), (-35.5, sign*13, GRADE), 3)
    slab(trench, refractory, [(-7, -4.05, FLOOR+.18), (4.5, -4.05, -5.52),
                              (4.5, 4.05, -5.52), (-7, 4.05, FLOOR+.18)], FLOOR)
    for x0, x1, y0, y1, face in (
        (-36, 30, -41, -27, "south"), (-36, -25, 25, 39, "north"),
        (26, 30, 25, 39, "north"),
        (30, 45, -27, 25, "east"), (-49, -36, -27, -5, "west"),
        (-49, -36, 5, 25, "west"), (-25, -13, 39, 84, "west"),
        (14, 26, 39, 84, "east"),
    ):
        corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        height = {"south": lambda x, y: y == y1, "north": lambda x, y: y == y0,
                  "east": lambda x, y: x == x0, "west": lambda x, y: x == x1}[face]
        slab(ground, grass, [(x, y, GRADE-.05 if height(x, y) else FLOOR+.04)
                             for x, y in corners], FLOOR)
    for corner in (
        [(-49, -27), (-36, -41), (-36, -27)],
        [(30, -41), (45, -27), (30, -27)],
        [(-36, 39), (-49, 25), (-36, 25)],
        [(45, 25), (30, 39), (30, 25)],
    ):
        slab(ground, grass, [(x, y, GRADE-.05 if i == 2 else FLOOR+.04)
                             for i, (x, y) in enumerate(corner)], FLOOR)
    # Miter the slopes around the two shoulders of the north rail apron.
    for triangles in (
        [([(-25, 25), (-13, 25), (-25, 39)], 2), ([(-13, 25), (-13, 39), (-25, 39)], 2)],
        [([(14, 25), (26, 25), (26, 39)], 2), ([(14, 25), (26, 39), (14, 39)], 1)],
    ):
        for corners, low in triangles:
            slab(ground, grass, [(x, y, FLOOR+.04 if i == low else GRADE-.05)
                                 for i, (x, y) in enumerate(corners)], FLOOR)
    # Narrow concrete inspection paths across the two foreground banks.
    for x in (-22, 6):
        slab(ground, concrete, [(x-5, -41, FLOOR+.08), (x-3.65, -41, FLOOR+.08),
                               (x+1.35, -27, GRADE), (x, -27, GRADE)], FLOOR)
    slab(ground, verge, [(-32, -24, GRADE+.035), (-12, -24, GRADE+.035),
                         (-14, -16, GRADE+.035), (-31, -16, GRADE+.035)], GRADE)

    for x in TRACKS:
        start = -5 if x in (-10.25, -8.8, 4.32, 5.12) else -16
        for y0, y1 in ((start, 6), (6.1, 24.95), (25.05, 83.8)):
            if y1 <= y0:
                continue
            if x < 5 and y0 < 5:
                box(railway, concrete, x-.24, x+.24, -5, 5, GRADE-.49, GRADE)
            box(railway, wheel, x-.13, x+.13, y0, y1, GRADE, RAIL_TOP-.08)
            box(railway, rail, x-.056, x+.056, y0, y1, RAIL_TOP-.08, RAIL_TOP)
        for y in range(7, 84, 3):
            paving_mark(railway, shoe, x-.19, x+.19, y-.15, y+.15, GRADE+.014)
    # Open-center rail transporter. Keep the 8.6 x 8.6 m bay open all the way down.
    for sign in (-1, 1):
        x0, x1 = ((4.3, 7.55) if sign > 0 else (-7.55, -4.3))
        box(table, mount, x0, x1, -6.7, 6.7, -2.34, -.63)
        box(table, edge, x0-.11, x1+.11, -6.8, 6.8, -.63, -.49)
        y0, y1 = ((4.3, 6.7) if sign > 0 else (-6.7, -4.3))
        box(table, mount, -4.3, 4.3, y0, y1, -2.34, -.49)
        for y in (-5.45, 5.45):
            for track in ((5.61, 7.04) if sign > 0 else (-6.95, -5.52)):
                box(table, deep, track-.35, track+.35, y-1.01, y+1.01, -3.02, -2.18)
                for d in (-.64, .64):
                    L.tube(table, wheel, (track-.15, y+d, RAIL_TOP+.43),
                           (track+.15, y+d, RAIL_TOP+.43), .43, 12)
        for y in (-4, -2.4, -.8, .8, 2.4, 4):
            L.beam(table, shoe, (sign*7.58, y-.66, -2.25), (sign*7.58, y+.66, -.64), .12)
        railing(table, edge, (sign*7.55, -6.54, -.49), (sign*7.55, 6.55, -.49), 6)
        railing(table, edge, (-7.1, sign*6.58, -.49), (7.1, sign*6.58, -.49), 7)
        # Shoes meet the booster skirt from below and leave the nozzle lip clear.
        center = 3 / 2**.5 * sign
        shoe_pos = Vector((center+sign*.88, center+sign*1.02, -.49))
        L.beam(table, shoe, (sign*4.38, sign*2.95, -1.36), shoe_pos, .38, .50)
        L.beam(table, shoe, (sign*2.95, sign*4.38, -1.36), shoe_pos, .38, .50)
        L.plate(table, shoe, (shoe_pos.x, shoe_pos.y, -.25), (.60, .60, .50),
                Matrix.Rotation(pi/4, 3, 'Z'))

    # Concrete umbilical shaft, tapered on the pad side, with exposed head frame.
    bottom = [(6.0, -2.15, GRADE), (10.55, -2.15, GRADE), (10.55, 2.15, GRADE), (6, 2.15, GRADE)]
    top = [(6.75, -1.4, 28), (9.7, -1.4, 28), (9.7, 1.4, 28), (6.75, 1.4, 28)]
    L.mesh(tower, cast, bottom+top, [(3, 2, 1, 0), (4, 5, 6, 7)] +
           [(i, (i+1)%4, (i+1)%4+4, i+4) for i in range(4)])
    for level in range(1, 28, 3):
        box(tower, joint, 10.46-level*.85/31.7, 10.58-level*.85/31.7,
            -.28, .28, level, level+.16)
    L.tower(tower, steel, (8.25, 0), (3.5, 3.05), [28, 31.7, 35.4, 39.1, 42.8, 46.5], .23)
    for z in (9.5, 20.3, 28, 31.1, 37.8, 42.8, 46.5):
        box(tower, deep, 5.69, 10.4, -2.66, 2.21, z-.16, z)
        railing(tower, edge, (5.72, 2.17, z), (10.38, 2.17, z), 3)
        railing(tower, edge, (10.38, -2.55, z), (10.38, 2.17, z), 3)
    L.tube(tower, steel, (8.2, 1.2, 46.52), (8.2, 1.2, 48.8), .065)
    for y in (-1.2, -.91):
        L.tube(tower, deep, (9.98, y, 1), (9.98, y, 28), .105)

    motion = {"mst": {"type": "translation", "axis": [0, 0, -1],
                      "launch_m": 0, "service_m": -PARK, "range_m": [-PARK, 0]}}
    for i, z in enumerate(ARM_LEVELS):
        pivot = (5.95, -2.52, z+.26)
        arm = L.node(f"service_arm_{i}", pivot, tower)
        lead = L.node(f"umbilical_{i}", pivot, arm)
        # Build in the launch orientation. For servicing, the links swing up to the flank.
        length = (4.09, 4.12, 4.61, 4.02)[i]
        px, py, pz = pivot
        L.cylinder(tower, wheel, .18, pz-.33, pz+.28, 12, (px, py))
        for x in (px-.13, px+.13):
            L.beam(arm, steel, (x, py, pz), (x, py+length, pz), .14)
            L.beam(arm, steel, (x, py+.03, pz-.32), (x, py+length-.18, pz), .10)
        for d in (.9, 2, 3.2):
            L.beam(arm, steel, (px-.13, py+d, pz), (px+.13, py+d, pz), .09)
        path = [(px-.24, py+.14, pz-.19), (px-.27, py+.87, pz-.49),
                (px-.25, py+length-.79, pz-.49), (px-.18, py+length-.21, pz-.29),
                (px-.18, py+length, pz-.13)]
        for a, b in zip(path, path[1:]):
            L.tube(lead, cable, a, b, .09)
        L.plate(lead, deep, path[-1], (.28, .30, .28))
        motion[arm.name] = {"type": "rotation", "axis": [0, 1, 0],
                            "launch_deg": 0, "service_deg": 58, "range_deg": [0, 58]}
        motion[lead.name] = {"type": "inherited", "parent": arm.name}

    # Rail-mounted U-shaped tower. The opening faces along the service approach.
    floor_levels = [RAIL_TOP+1.45, 2, 6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46, ROOF]
    front, back = PARK-5.2, PARK+9.15
    legs = ((-10.47, -4.28), (4.19, 5.26))
    for left, right in legs:
        for x in (left, right):
            for y in (front+.21, back-.2):
                box(mst, deep, x-.14, x+.14, y-.18, y+.18, RAIL_TOP+.82, ROOF)
        for low, high in zip(floor_levels, floor_levels[1:]):
            box(mst, deep, left, right, front, back, low-.14, low)
            for x in (left, right):
                L.beam(mst, steel, (x, front+.21, low), (x, back-.2, low), .17, .22)
                L.beam(mst, steel, (x, front+.21, low), (x, back-.2, high), .15)
            railing(mst, steel, (left, front, low), (right, front, low), 2)
        for y in (front+1.25, back-1.25):
            for x in [t for t in (-10.25, -8.8, 4.32, 5.12) if left <= t <= right]:
                box(mst, deep, x-.25, x+.25, y-.88, y+.88, RAIL_TOP+.50, RAIL_TOP+1.43)
                for d in (-.53, .53):
                    L.tube(mst, wheel, (x-.115, y+d, RAIL_TOP+.38),
                           (x+.115, y+d, RAIL_TOP+.38), .38, 12)
    for i, (low, high) in enumerate(zip(floor_levels, floor_levels[1:])):
        # Landings face the rear. The alternating flights and bracing remain visible.
        box(mst, deep, -10.48, 5.26, back-2.35, back, low-.15, low)
        for x0, x1 in ((-10.45, -4.5), (-4.5, .3), (.3, 5.24)):
            L.beam(mst, steel, (x0, back, low), (x1, back, high), .17)
            L.beam(mst, deep, (x0, back, low), (x1, back, low), .18)
        a, b = (-8.9, -4.8) if i % 2 == 0 else (-4.8, -8.9)
        for step in range(10):
            x = a+(b-a)*(step+.5)/10
            z = low+(high-low)*(step+.5)/10
            L.plate(mst, edge, (x, back-.88, z), (.45, 1.35, .10))
        L.beam(mst, steel, (a, back-1.55, low), (b, back-1.55, high), .13)
        L.beam(mst, steel, (a, back-.2, low), (b, back-.2, high), .13)
        railing(mst, steel, (-10.3, back+.025, low), (5.14, back+.025, low), 7)
    for x in (-4.5, .3):
        box(mst, deep, x-.13, x+.13, back-.15, back+.15, RAIL_TOP+1.4, ROOF)

    # Corrugated sheet along the solid side and the tall narrow front wings.
    for x, sign, y0, y1 in ((-10.64, -1, front+.05, back-2.43),
                            (5.36, 1, front+.05, back-3.08)):
        box(mst, blue, x-.11, x+.11, y0, y1, 1.12, ROOF)
        for i in range(34):
            y = y0+(y1-y0)*(i+.5)/34
            box(mst, blue_rib, x+sign*.11-.035, x+sign*.11+.035,
                y-.033, y+.033, 1.18, ROOF-.09)
        for z in (10.3, 19.9, 29.7, 39.5, 49.3):
            box(mst, deep, x-.12, x+.12, y0, y1, z, z+.066)
    for left, right in ((-10.64, -4.4), (4.24, 5.33)):
        box(mst, blue, left, right, front-.19, front+.04, 2.1, ROOF)
        for i in range(round((right-left)*3)):
            x = left+.17+i*.31
            box(mst, blue_rib, x-.026, x+.026, front-.239, front-.187, 2.13, ROOF-.1)
    box(mst, blue, -10.61, 5.38, front-.21, back+.16, ROOF-.65, ROOF)
    box(mst, roof, -10.63, 5.42, front-.22, back+.17, ROOF, ROOF+.21)
    box(mst, deep, -7, -4.1, front+1, front+3, ROOF+.21, ROOF+.85)
    L.tube(mst, steel, (-9.85, back-2.1, ROOF+.2), (-9.85, back-2.1, ROOF+1.46), .067)

    # Low foreground aerospace ground equipment building and hand-painted board.
    box(building, white, 5, 31, -23.65, -14.8, GRADE, 1.02)
    box(building, roof, 4.8, 31.22, -23.86, -14.62, 1.02, 1.23)
    box(building, cast, 4.66, 31.4, -24.4, -14.25, GRADE-.05, GRADE+.14)
    box(building, ink, 5.13, 30.87, -23.681, -23.65, -.97, -.91)
    label(building, ink, "TITAN/CENTAUR COMPLEX 41", (18.1, -23.69, -.56), 1.48, 21.6)
    label(building, ink, "USAF TITAN III-C LAUNCHES", (12, -23.69, -1.52), .48, 10.7)
    label(building, ink, "NASA TITAN/CENTAUR LAUNCHES", (24.05, -23.69, -1.52), .48, 10.7)
    for x in (5.96, 30.05):
        z, radius = .02, .66
        ring = [(x+radius*cos(i*pi/16), -23.692, z+radius*sin(i*pi/16)) for i in range(32)]
        L.mesh(building, ink, ring, [tuple(range(32))])
        L.mesh(building, white, [(x-.20, -23.699, z-.28), (x+.20, -23.699, z-.28),
                                 (x, -23.699, z+.37)], [(0, 1, 2)])
    for x in (7.1, 8.3, 9.5, 10.7, 11.9, 13.1, 14.3, 15.5, 16.7, 20.2, 21.4, 22.6, 23.8):
        L.mesh(building, ink, [(x-.15, -23.69, -2.82), (x+.15, -23.69, -2.82),
                               (x+.13, -23.69, -2.11), (x, -23.69, -1.86),
                               (x-.13, -23.69, -2.11)], [(0, 1, 2, 3, 4)])
    for x in (8.1, 14.8, 24.1, 27.7):
        box(building, glass, x, x+1.5, -14.80, -14.77, -1.44, -.43)
    box(building, deep, 29.2, 30.5, -14.80, -14.76, -3.55, -1.13)
    for x in (9, 24):
        box(building, roof, x, x+1.4, -20.3, -18.8, 1.23, 1.48)
        box(building, steel, x+.14, x+1.28, -20.22, -18.89, 1.48, 1.53)

    for x in (-15, -10, -5, 0, 5, 10):
        for y in (-11.53, -12.37):
            box(pipes, cast, x-.29, x+.29, y-.27, y+.27, GRADE, GRADE+.21)
            L.beam(pipes, steel, (x, y, GRADE+.21), (x, y, -.87), .13)
        L.beam(pipes, steel, (x, -12.53, -.94), (x, -11.36, -.94), .16)
        L.beam(pipes, steel, (x, -12.37, GRADE+.28), (x, -11.53, -.94), .084)
        if x < 10:
            L.beam(pipes, steel, (x, -12.37, GRADE+.28), (x+5, -12.37, -.94), .073)
    for y, r in ((-11.7, .18), (-12.12, .145)):
        points = [(-15.65, y, GRADE+.55), (-15.65, y, -1.46), (-15.12, y, -.65),
                  (10.6, y, -.65), (11.85, y, -1.37), (11.85, y, GRADE+.22)]
        for a, b in zip(points, points[1:]):
            L.tube(pipes, steel, a, b, r, 12)
    for x, y in ((-21, -17), (23, 13), (-19, 20)):
        box(pipes, cast, x-.3, x+.3, y-.3, y+.3, GRADE, GRADE+.34)
        L.tube(pipes, steel, (x, y, GRADE+.34), (x, y, 4.9), .085)
        for z in (3.65, 4.8):
            L.beam(pipes, steel, (x-.66, y, z), (x+.66, y, z), .074)
            for sign in (-1, 1):
                box(pipes, edge, x+sign*.53-.16, x+sign*.53+.16, y-.18, y+.09, z-.09, z+.14)

    L.export(
        OUT, asset="Cape Canaveral LC-41, Titan IIIE / Centaur, 1975–77",
        references=[
            "https://commons.wikimedia.org/wiki/File:Titan_IIIE_Centaur_with_Viking_2_on_Launch_Complex_41.jpg",
            "https://commons.wikimedia.org/wiki/File:Titan_IIIE_Centaur_No._3_return_to_VIB_for_storage_after_tests_on_LC_41.jpg",
            "https://ccspacemuseum.org/facilities/launch-complex-41/",
            "https://ntrs.nasa.gov/api/citations/19750018961/downloads/19750018961.pdf#page=94",
            "https://ntrs.nasa.gov/api/citations/19770079866/downloads/19770079866.pdf#page=95",
            "https://science.nasa.gov/photojournal/voyager-1s-launch-vehicle/",
            "https://science.nasa.gov/photojournal/pj-voyager-2-launch/",
        ],
        reference_dimensions_m={
            "vehicle_height": 48.8, "apron_height_y": GRADE, "scene_ground_y": FLOOR,
            "mst_roof_above_rail": ROOF+.21-RAIL_TOP, "mast_frame_height_above_apron": 46.5-GRADE,
            "mst_park_travel": PARK, "transporter_opening": [8.6, 8.6],
            "trench_width_at_grade": 10, "trench_modeled_length": 41,
        },
        articulation=motion,
        notes=[
            "Launch configuration for Viking 1/2 and Voyager 1/2. Model +X carries the fixed umbilical tower. "
            "Railway leads toward the distant assembly buildings along glTF -Z; geographic rotation is unspecified.",
            "attach_vehicle is the Titan IIIE asset origin. Booster nozzles extend 0.14 m below it "
            "through the rail transporter opening. The app ground height is -8.2 m and apron grade is -3.7 m.",
            "Keep the MST parked when swinging the umbilical arms. Retract the arms before moving the MST.",
            "Attached Viking 2 photo: rocket tip/base y≈76/337 px, tower roof/base y≈61/349 px "
            "(base obscured in part). Apparent ratio ≈1.10. Tower dimensions estimated after allowing for the raised mount.",
            "Estimates: service tower thickness, bay spacing, stair flights, paint tones and travel; "
            "umbilical shaft taper, head bracing, links, hose routing and angles; transporter runner and shoe layout; "
            "trench and liner depth, rail alignment, apron and slope plan, pipe rack and rear building elevation.",
            "The two round sign marks are simplified painted silhouettes. The railways are truncated near the pad.",
        ],
        mission_usage=["Viking 1", "Viking 2", "Voyager 1", "Voyager 2"],
    )


def load(path):
    existing = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.context.scene.objects)-existing


def geometry(objects):
    points, triangles = [], []
    for obj in sorted(objects, key=lambda obj: obj.name):
        if obj.type == 'MESH':
            obj.data.calc_loop_triangles()
            triangles.extend(tuple(len(points)+i for i in tri.vertices) for tri in obj.data.loop_triangles)
            points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points, triangles


def section(shape, height, extent):
    points, triangles = shape
    for face in triangles:
        cycle = [points[i] for i in face]
        hits = [a.lerp(b, (height-a.z)/(b.z-a.z)) for a, b in zip(cycle, cycle[1:]+cycle[:1])
                if min(a.z, b.z) <= height < max(a.z, b.z)]
        if len(hits) == 2 and any(max(abs(p.x), abs(p.y)) < extent for p in hits):
            yield [[round(p.x, 4), round(p.y, 4)] for p in hits]


def review(folder):
    folder.mkdir(parents=True, exist_ok=True)
    L.reset()
    pad = load(OUT)
    rocket = load(ROCKET)
    pad_shape, rocket_shape = geometry(pad), geometry(rocket)
    attach = bpy.data.objects["attach_vehicle"].matrix_world.translation
    assert attach.length < 1e-6
    assert abs(min(v.z for v in pad_shape[0])-FLOOR) < 1e-5
    assert abs(max(v.z for v in rocket_shape[0])-48.8) < .002

    mast = bpy.data.objects["mst"]
    arms = [bpy.data.objects[f"service_arm_{i}"] for i in range(len(ARM_LEVELS))]
    pad_tree = BVHTree.FromPolygons(*pad_shape, all_triangles=True)
    points, faces = rocket_shape
    for rise in (0, .01, .15, .5, 1, 3, 10, 20, 30, 40, 50, 56):
        translated = [p+Vector((0, 0, rise)) for p in points]
        hits = pad_tree.overlap(BVHTree.FromPolygons(translated, faces, all_triangles=True))
        if rise == 0:
            # The shoe top and skirt bottom can touch at zero; neither may cross that plane.
            print("LC41 contact triangle pairs:", len(hits), flush=True)
            assert hits, "Both booster shoes should meet the vehicle at Y=0"
            hits = [(i, j) for i, j in hits
                    if max(pad_shape[0][k].z for k in pad_shape[1][i]) > 1e-5
                    or min(points[k].z for k in faces[j]) < -1e-5]
        assert not hits, (rise, len(hits))

    moving_mast = set(mast.children_recursive)
    moving_arms = {child for arm in arms for child in arm.children_recursive}
    tower_objects = set(bpy.data.objects["tower"].children_recursive)-moving_arms
    towers_and_parked_links = BVHTree.FromPolygons(*geometry(tower_objects | moving_arms), all_triangles=True)
    vehicle = BVHTree.FromPolygons(*rocket_shape, all_triangles=True)
    rail_origin = mast.matrix_world.translation.y
    mast_points, mast_faces = geometry(moving_mast)
    for distance in range(PARK+1):
        shift = Vector((0, distance-rail_origin, 0))
        moved = BVHTree.FromPolygons([p+shift for p in mast_points], mast_faces, all_triangles=True)
        assert not moved.overlap(vehicle), ("mst / rocket", distance)
        assert not moved.overlap(towers_and_parked_links), ("mst / tower or parked links", distance)
    for angle in range(0, 59, 2):
        for arm in arms:
            arm.rotation_mode = 'AXIS_ANGLE'
            arm.rotation_axis_angle = (angle*pi/180, 0, 0, 1)
        bpy.context.view_layer.update()
        moved = BVHTree.FromPolygons(*geometry(moving_arms), all_triangles=True)
        assert not moved.overlap(vehicle), ("links / rocket", angle)
    for arm in arms:
        arm.rotation_axis_angle = (0, 0, 0, 1)
    bpy.context.view_layer.update()

    cuts = {}
    for height in (-6.5, -.12, -.02, .03, 10, 25, 38, 48):
        cuts[height] = {"pad": list(section(pad_shape, height, 12)),
                        "titan": list(section(rocket_shape, height, 12))}
    (folder / "sections.json").write_text(json.dumps(cuts), encoding="utf8")
    print("LC41_CHECKS_OK 12 ascent offsets, 55 MST positions, 30 arm positions, 8 sections", flush=True)
    L.render4(folder, {
        "front": ((4, 0, 24), (0, -130, 3), 70),
        "side": ((0, 24, 22), (-150, 0, 4), 111),
        "top": ((-4, 21, 1), (0, 0, 145), 136),
        "oblique": ((-1, 14, 18), (76, -135, 69), 116),
        "base": ((0, -8, -1), (-52, -73, 35), 53),
    }, pixels=780, samples=8)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args and args[0] == "review":
        review(Path(args[1]))
    else:
        build()
