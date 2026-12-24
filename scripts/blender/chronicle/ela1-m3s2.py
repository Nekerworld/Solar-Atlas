"""Build two historical civil launch-pad exteriors. Blender Z is up, metres."""

import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


ASSETS = Path(__file__).resolve().parents[3] / "frontend/public/assets/models/chronicle"
ELA = "kourou_ela1"
MU = "uchinoura_m3s2"
ELA_ROCKET = "library/early_missions/ariane_1.glb"
MU_ROCKET = "launchers/hangar/m_3sii.glb"
ELA_GROUND = -10.0
MU_GROUND = -8.7
MU_PIVOT = (1.85, 0, -0.92)


def block(node, mat, x0, x1, y0, y1, z0, z1):
    L.plate(node, mat, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def guard(node, mat, start, end, bays, height=1.04):
    a, b = Vector(start), Vector(end)
    for z in (.49, height):
        dz = Vector((0, 0, z))
        L.tube(node, mat, a+dz, b+dz, .026, 6)
    for k in range(bays+1):
        p = a.lerp(b, k/bays)
        L.beam(node, mat, p, p+Vector((0, 0, height)), .064)


def sloped_slab(node, mat, y0, y1, profile):
    count = len(profile)
    L.mesh(node, mat, [(x, y, z) for y in (y0, y1) for x, z in profile],
           [tuple(range(count)), tuple(reversed(range(count, 2*count)))] +
           [(i+count, (i+1)%count+count, (i+1)%count, i) for i in range(count)])


def ring(node, mat, center, radii, z0, z1, steps=72):
    inner, outer = radii
    L.lathe(node, mat, [(outer, z0), (outer, z1), (inner, z1), (inner, z0),
                        (outer, z0)], steps, xy=center, smooth=False)


def ela_deck(root, concrete, road, liner, steel, light_steel):
    civil = L.node("launch_deck", (0, 0, -1.65), root)
    # A real open throat, with a duct aimed out of the negative Y side.
    for x0, x1, y0, y1 in ((-17, -3.0, -16, 13), (3.0, 17, -16, 13),
                            (-3, 3, -16, -3), (-3, 3, 3, 13)):
        block(civil, steel, x0, x1, y0, y1, -2.48, -1.65)
    for x0, x1 in ((-17, -3.85), (3.85, 17)):
        block(civil, concrete, x0, x1, -15.2, 13, ELA_GROUND, -2.48)
    block(civil, concrete, -3.85, 3.85, 4, 13, ELA_GROUND, -2.48)
    block(civil, liner, -3.85, 3.85, -16, 4, ELA_GROUND, -9.67)
    for x in (-3.85, 3.85):
        block(civil, liner, x-.12, x+.12, -16, 4, -9.67, -2.56)
    block(civil, liner, -3.73, 3.73, 3.78, 4, -9.67, -2.56)
    sloped_slab(civil, liner, -3.62, 3.62,
                [(-3.45, ELA_GROUND), (3.67, ELA_GROUND), (3.67, -3.03), (-3.45, -9.5)])
    # Shallow surface grade along either side of the raised structure.
    for x0, x1 in ((-26, -17), (17, 29)):
        block(civil, road, x0, x1, -23, 54, ELA_GROUND, -8.42)
    block(civil, road, -17, 17, -23, -16, ELA_GROUND, -9.78)
    block(civil, concrete, -17, 17, 13, 53, ELA_GROUND, -4.0)
    sloped_slab(civil, road, -4.8, 4.8, [(17, ELA_GROUND), (37, ELA_GROUND),
                                            (37, -8.84), (17, -1.65)])
    for a, b, bays in (((-16.85, -15.8), (16.85, -15.8), 16),
                       ((-16.85, 12.85), (-16.85, -15.8), 14),
                       ((16.85, -15.8), (16.85, -4.8), 6),
                       ((16.85, 4.8), (16.85, 12.85), 5),
                       ((-16.85, 12.85), (-10, 12.85), 4),
                       ((10, 12.85), (16.85, 12.85), 4)):
        guard(civil, light_steel, (*a, -1.65), (*b, -1.65), bays)
    for x in (-14, -11, -8, -5, 5, 8, 11, 14):
        L.beam(civil, steel, (x, -15.26, -8.35), (x, -15.26, -2.53), .22, .24)
    for x in (-9.85, 9.85):
        block(civil, concrete, x-.64, x+.64, 13, 49, -4.0, -1.65)
        block(civil, light_steel, x-.09, x+.09, -8.5, 49, -1.65, -1.55)
    for side in (-1, 1):
        for i in range(19):
            x = side*13.3
            block(civil, steel, x-.59, x+.59, -16.31-i*.30, -16-i*.30,
                  -2.12-i*.37, -2.0-i*.37)
        for x in (side*13.3-.55, side*13.3+.55):
            L.beam(civil, steel, (x, -16, -2.11), (x, -21.74, -9.14), .14)
            L.beam(civil, light_steel, (x, -16, -1.04), (x, -21.74, -8.06), .07)
            for i in (0, 4, 8, 12, 16, 18):
                L.beam(civil, light_steel, (x, -16.15-i*.30, -2.0-i*.37),
                       (x, -16.15-i*.30, -.97-i*.37), .064)

    mount = L.node("launch_mount", parent=root)
    ring(mount, steel, (0, 0), (2.06, 3.15), -1.53, -.42, 48)
    ring(mount, light_steel, (0, 0), (2.03, 3.18), -.42, -.32, 48)
    for k in range(4):
        phi = k*math.pi/2
        c, s = math.cos(phi), math.sin(phi)
        rot = Matrix.Rotation(phi, 3, "Z")
        L.plate(mount, steel, (2.66*c, 2.66*s, -.31), (1.35, .66, .60), rot)
        L.plate(mount, light_steel, (2.02*c, 2.02*s, -.065), (.39, .42, .13), rot)
        L.beam(mount, steel, (2.27*c, 2.27*s, -1.47), (3.51*c, 3.51*s, -1.65), .37)


def ela_mast(root, steel, gray, red):
    tower = L.node("tower", (6.22, 0, -1.65), root)
    levels = [(-1.65, 3.83), (3.8, 3.55), (9.25, 3.19), (14.8, 2.82),
              (20.35, 2.65), (25.9, 2.64), (31.35, 2.57), (36.4, 2.42),
              (39.6, 1.88)]
    for (z0, w0), (z1, w1) in zip(levels, levels[1:]):
        bottom = [Vector((6.22+x*w0/2, y*w0*.43, z0)) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))]
        top = [Vector((6.22+x*w1/2, y*w1*.43, z1)) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))]
        for idx in range(4):
            nxt = (idx+1)%4
            L.beam(tower, steel, bottom[idx], top[idx], .36)
            L.beam(tower, steel, top[idx], top[nxt], .26)
            L.beam(tower, steel, bottom[idx], top[nxt], .16)
            L.beam(tower, steel, bottom[nxt], top[idx], .14)
        block(tower, steel, 6.22-w1*.46, 6.22+w1*.46, -w1*.4, w1*.4, z1-.14, z1)
        guard(tower, gray, (6.22-w1*.46, w1*.4, z1), (6.22+w1*.46, w1*.4, z1), 2, .84)
    block(tower, steel, 6.61, 7.25, -.65, .57, -1.65, 38.8)
    for y in (-.4, .15, .59):
        L.tube(tower, gray, (7.18, y, -1.6), (7.18, y, 34.2), .085, 8)
    for x in (6.0, 6.45):
        L.tube(tower, gray, (x, 1.08, 1.2), (x, .86, 36.15), .048, 6)
    for k in range(70):
        z = 1.2+k*.5
        y = 1.08-.22*k/70
        L.tube(tower, gray, (6, y, z), (6.45, y, z), .025, 6)
    L.cylinder(tower, steel, .12, 39.6, 45.0, 12, xy=(6.22, 0))

    articulations = {}
    for i, (z, tip_x, arm_width, open_angle) in enumerate(
            ((23.1, 1.51, .81, 68), (29.7, 1.63, 1.03, -85))):
        name = f"service_arm_{i}"
        hinge = (4.28, 0, z)
        block(tower, steel, hinge[0], 5.35, -.25, .25, z-.39, z-.19)
        arm = L.node(name, hinge, root)
        L.cylinder(arm, gray, .24, z-.49, z+.47, 16, xy=hinge[:2])
        for y in (-arm_width/2, arm_width/2):
            L.truss(arm, steel, (tip_x+.18, y, z-.22), (4.25, y, z-.22), (0, 0, .56), 3, .10)
        block(arm, gray, tip_x+.16, 4.23, -arm_width/2, arm_width/2, z-.26, z-.18)
        block(arm, gray, tip_x, tip_x+.23, -.29, .29, z-.26, z+.27)
        block(arm, red, tip_x+.02, tip_x+.25, -.32, .32, z+.23, z+.39)
        L.tube(arm, gray, (tip_x+.15, -.27, z+.37), (4.16, -.27, z+.39), .078, 10)
        arm.rotation_euler.z = math.radians(open_angle)
        articulations[name] = {"axis": [0, 1, 0], "origin_gltf_m": [hinge[0], z, 0],
                               "connected_deg": 0, "retracted_deg": open_angle, "default_deg": open_angle,
                               "angles": "Absolute from modelled connected pose. Estimated."}
    return articulations


def ela_gantry(root, steel, skin, cream, ochre, dark):
    # Geometry authored over the pad. Its local origin is the rail carriage centre.
    mst = L.node("mst", (0, 0, -1.55), root)
    for x in (-9.85, 9.85):
        for y in (-6.2, 6.2):
            block(mst, steel, x-1.1, x+1.1, y-1.75, y+1.75, -1.34, .44)
            for yy in (y-.97, y+.97):
                L.tube(mst, dark, (x-.54, yy, -1.07), (x+.54, yy, -1.07), .46, 16)
        block(mst, skin, x-.64, x+.64, -7.45, 7.45, .44, 50.7)
        side = math.copysign(1, x)
        xf = x+side*.69
        for y in (-7.4, -.5, 6.8):
            block(mst, ochre, min(x, xf+side*.27), max(x, xf+side*.27),
                  y-.31, y+.31, .45, 51.1)
        for i in range(11):
            z = 2.25+i*4.4
            block(mst, cream, xf-.13, xf+.13, -7.42, 7.42, z-.13, z+.13)
            for y in (-5.2, 2.4, 5.53):
                block(mst, dark, xf+side*.145-.054, xf+side*.145+.054, y-.37, y+.37, z+.34, z+1.19)
        for y in (-6.9, 6.9):
            L.beam(mst, steel, (x-.52, y, .46), (x-.52, y, 51), .36)
    block(mst, cream, -10.7, 10.7, -7.68, 7.68, 50.7, 52.5)
    block(mst, steel, -10.94, 10.94, -7.89, 7.89, 52.5, 52.89)
    for y in (-7.38, 7.38):
        L.beam(mst, ochre, (-10.35, y, 49.1), (10.35, y, 49.1), .35)
    for x in (-8.65, -.8, 8.65):
        L.beam(mst, steel, (x, 7.37, -.74), (x, 7.37, 50.7), .39)
    for i in range(8):
        z = i*6.16
        L.beam(mst, steel, (-9.21, 7.35, z), (9.21, 7.35, z), .27)
        L.beam(mst, steel, (-8.65, 7.35, z), (-.8, 7.35, z+6.16), .23)
        L.beam(mst, steel, (8.65, 7.35, z), (-.8, 7.35, z+6.16), .23)
        block(mst, skin, -8.45, -5.1, 7.39, 7.58, z+.1, z+6.1)
    mst.location.y += 40


def build_ela():
    L.reset()
    root = L.node(ELA)
    L.node("attach_vehicle", parent=root)
    concrete = L.pbr("ela_concrete", "8b877e", rough=.88)
    road = L.pbr("ela_apron", "6b6860", rough=.92)
    liner = L.pbr("ela_refractory", "79665a", rough=.91)
    steel = L.pbr("ela_dark_steel", "292e32", metal=.45, rough=.57)
    gray = L.pbr("ela_galvanised", "6e777a", metal=.48, rough=.54)
    red = L.pbr("ela_umber_fittings", "875143", metal=.25, rough=.65)
    skin = L.pbr("ela_gantry_panels", "b4a398", metal=.20, rough=.72)
    cream = L.pbr("ela_gantry_trim", "dac9ad", metal=.18, rough=.73)
    ochre = L.pbr("ela_gantry_frames", "bd8543", metal=.25, rough=.62)
    ela_deck(root, concrete, road, liner, steel, gray)
    articulation = ela_mast(root, steel, gray, red)
    ela_gantry(root, gray, skin, cream, ochre, steel)
    articulation["mst"] = {"axis": [0, 0, -1], "origin_basis_gltf_m": [0, -1.55, 0],
                            "origin_gltf_m": [0, -1.55, -40], "service_m": 0,
                            "parked_m": 40, "default_m": 40, "distance_estimated": True}
    L.export(ASSETS/"ground"/f"{ELA}.glb", asset=ELA, articulation=articulation,
             ground_y_m=ELA_GROUND, apron_y_m=-8.42, vehicle_asset=ELA_ROCKET,
             reference_dimensions_m={"rocket_height": 47.4, "apron_y": -8.42, "deck_y": -1.65,
                 "mast_top_y": 39.6, "mast_width_at_foot": 3.83, "mast_width_at_head": 1.88,
                 "arm_pivot_y": [23.1, 29.7], "gantry_roof_y": 52.89},
             references=[
                 "https://www.esa.int/ESA_Multimedia/Images/2003/05/Ariane_L01_ready_for_launch",
                 "https://www.esa.int/ESA_Multimedia/Images/2011/02/Spectacular_view_of_Ariane_from_top_of_launch_platform_1979",
                 "https://www.esa.int/ESA_Multimedia/Images/2003/05/Ariane_1_V14",
                 "https://www.esa.int/esapub/bulletin/bullet79/dalmau79.htm",
                 "https://www.iesf.fr/offres/doc_inline_src/752/Centre_Spatial_Guyane.pdf#page=7"],
             notes=[
                 "1979 L01 launch configuration, used for Giotto V14 as well. Low-angle reference: user collage, middle-right panel. Black mast taper, two visible arm levels and edge railings are scaled to the 47.4 m airframe. Their exact dimensions and hinge detail are estimated.",
                 "The modern tower in the lower-left panel is a colour and cladding cue. IESF records demolition of the Ariane-era gantry; identity of the distant modern tower is unconfirmed. Gantry section, undercarriage, colour placement, travel and park orientation are estimates.",
                 "Deck footprint, duct and retaining geometry, mount/shoes, umbilical piping, red hinge accents and road grade are estimates. Outer retaining walls reach the same lowest Y as the duct floor. Default arms are swung clear. No as-built bearings are implied."])


def mu_civil(root, concrete, road, liner, steel, metal, olive):
    civil = L.node("launch_deck", (0, 0, -4.8), root)
    # Keep the negative-X opening clear under the launch position.
    for x0, x1, y0, y1 in ((-23, 11, -21, -3.8), (-23, 11, 3.8, 20), (3.1, 26, -3.8, 3.8),
                            (11, 26, -19, -3.8), (11, 26, 3.8, 19)):
        block(civil, concrete, x0, x1, y0, y1, MU_GROUND, -4.8)
    for y0, y1 in ((-22.8, -21.02), (20.02, 22.8)):
        block(civil, olive, -23, 25.8, y0, y1, MU_GROUND, -5.1)
    block(civil, liner, -23, 3.1, -3.8, 3.8, MU_GROUND, -8.4)
    for y in (-3.74, 3.74):
        block(civil, liner, -23, 2.98, y-.065, y+.065, -8.4, -4.86)
    sloped_slab(civil, liner, -3.58, 3.58,
                [(-8, -8.4), (2.93, -8.4), (2.93, -3.26), (.8, -4.12), (-3, -6.21)])
    block(civil, road, 7.5, 25.8, -10.8, 10.8, -4.8, -4.68)
    for y in (-3.8, 3.8):
        guard(civil, metal, (-22.5, y, -4.8), (-2.8, y, -4.8), 10)
    # 15 m diameter azimuth race, embedded in the exterior forecourt.
    ring(civil, road, (8.8, 0), (6.8, 8.08), -4.68, -4.52)
    ring(civil, metal, (8.8, 0), (7.42, 7.58), -4.52, -4.42)
    carriage = L.node("launcher_carriage", (1.85, 0, -4.42), root)
    block(carriage, steel, 1.01, 4.94, -2.51, 2.51, -4.36, -3.75)
    for y in (-1.98, 1.98):
        for x in (1.58, 4.12):
            L.tube(carriage, steel, (x, y-.34, -4.24), (x, y+.34, -4.24), .25, 14)
        L.beam(carriage, steel, (3.56, y, -3.74), (1.86, y*.40, -1.00), .48, .54)
        L.beam(carriage, metal, (1.44, y, -3.74), (1.86, y*.40, -1.00), .35, .40)
    L.tube(carriage, metal, (1.85, -1.0, -.92), (1.85, 1.0, -.92), .26, 20)


def mu_tower(root, frame, skin, cream, blue, dark):
    y_hinge = 5.15
    tower = L.node("tower", (14.0, 0, -4.8), root)
    left, right, deck = 7.5, 20.5, -4.8
    block(tower, skin, left, right, -7.25, 7.25, deck, -1.66)
    block(tower, frame, right-.44, right, -7.25, 7.25, -1.66, 37.6)
    for y0, y1 in ((-7.25, -6.8), (6.8, 7.25)):
        block(tower, skin, left, right-.44, y0, y1, -1.66, 37.6)
    for y0, y1 in ((-6.8, -1.95), (5.47, 6.8)):
        block(tower, cream, left, left+.50, y0, y1, -1.66, 33.2)
    block(tower, skin, left, left+.50, -6.8, 6.8, 33.2, 37.6)
    for x in (7.65, 13.98, 20.35):
        for y in (-7.25, 7.25):
            block(tower, frame, x-.17, x+.17, y-.13, y+.13, deck, 37.6)
    for level in range(11):
        z = -1.62+level*3.52
        block(tower, frame, left+.51, right-.44, -6.79, 6.79, z-.17, z-.015)
        for y in (-7.274, 7.274):
            block(tower, cream, left, right-.43, y-.045, y+.045, z-.16, z+.03)
            for x in (10.0, 15.1, 18.5):
                block(tower, dark, x-.63, x+.63, y-.051, y+.051, z+.91, z+1.57)
        if level < 10:
            guard(tower, frame, (left+.57, -1.91, z), (left+.57, 5.4, z), 4, .96)
    block(tower, frame, 7.35, 20.67, -7.43, 7.43, 37.6, 38.2)
    block(tower, skin, 18.3, 24.9, -5.6, -1.7, -4.67, -.55)
    block(tower, cream, 18.3, 25.03, -5.72, -1.58, -.55, -.22)
    for y in (1.7, 3.4, 5.1):
        block(tower, dark, 20.50, 20.57, y-.55, y+.55, -3.95, -2.13)

    door = L.node("service_door", (7.38, y_hinge, -1.64), root)
    for i in range(10):
        z = -1.64+i*3.48
        for j in range(8):
            y = -1.90+j*.873
            block(door, blue if i < 3 else cream, 7.22, 7.54,
                  y, y+.858, z+.022, z+3.46)
        block(door, frame, 7.16, 7.20, -1.90, 5.11, z+.02, z+.12)
    for z in (-1.25, 7.40, 16.10, 24.80, 32.25):
        L.cylinder(door, frame, .18, z-.2, z+.2, 12, xy=(7.38, y_hinge))
    door.rotation_euler.z = math.radians(-90)


def mu_rail(root, steel, metal, frame, dark):
    rail = L.node("launch_rail", MU_PIVOT, root)
    for j, (z0, z1) in enumerate(((-.85, 3.2), (3.2, 9.1), (9.1, 15.0),
                                   (15.0, 20.65), (20.65, 25.4), (25.4, 30.5))):
        half = (.72, .69, .61, .54, .45, .37)[j]
        for y in (-half, half):
            L.beam(rail, frame, (1.24, y, z0), (1.24, y, z1), .15)
            L.beam(rail, frame, (2.39, y, z0), (2.39, y, z1), .19)
            L.beam(rail, steel, (2.39, y, z0), (1.24, y, z1), .16)
            L.beam(rail, steel, (1.24, y, z0), (2.39, y, z1), .12)
        block(rail, steel, 1.17, 2.50, -half, half, z1-.14, z1)
        block(rail, dark, 2.31, 2.44, -.30, .30, z0+.016, z1-.145)
    for y in (-.31, .31):
        block(rail, metal, 1.027, 1.19, y-.045, y+.045, -.30, 30.52)
        for z in (1.89, 5.74, 11.25, 16.25, 21.55, 26.7):
            block(rail, metal, 1.045, 1.16, y-.125, y+.125, z-.11, z+.11)
    for y in (-.68, .68):
        L.beam(rail, metal, (1.86, y, -.92), (2.39, y, 3.26), .27)


def build_mu():
    L.reset()
    root = L.node(MU)
    L.node("attach_vehicle", parent=root)
    concrete = L.pbr("mu_concrete", "8c8a7f", rough=.87)
    road = L.pbr("mu_road_gray", "696d6b", rough=.93)
    liner = L.pbr("mu_flame_liner", "71655b", rough=.90)
    steel = L.pbr("mu_dark_steel", "434c50", metal=.43, rough=.62)
    metal = L.pbr("mu_rail_steel", "858d8c", metal=.53, rough=.49)
    olive = L.pbr("mu_vegetated_edge", "596342", rough=.96)
    skin = L.pbr("mu_alc", "b2aa97", rough=.85)
    cream = L.pbr("mu_cream", "d1c0a1", metal=.12, rough=.73)
    blue = L.pbr("mu_door_blue", "46738a", metal=.20, rough=.64)
    dark = L.pbr("mu_recess", "303b3c", rough=.76)
    frame = L.pbr("mu_painted_frames", "8f6857", metal=.30, rough=.64)
    mu_civil(root, concrete, road, liner, steel, metal, olive)
    mu_tower(root, frame, skin, cream, blue, dark)
    mu_rail(root, steel, metal, frame, dark)
    L.export(ASSETS/"ground"/f"{MU}.glb", asset=MU, ground_y_m=MU_GROUND, apron_y_m=-4.8,
             vehicle_asset=MU_ROCKET,
             reference_dimensions_m={"rocket_height": 27.8, "tower_height": 43.0, "tower_width": 14.5,
                 "tower_depth": 13.0, "azimuth_rail_diameter": 15.0, "apron_y": -4.8,
                 "boom_top_y_estimated": 30.52},
             articulation={
                 "launch_rail": {"axis": [0, 0, 1], "origin_gltf_m": [MU_PIVOT[0], MU_PIVOT[2], 0],
                     "default_deg": 0, "range_deg": [0, 25],
                     "launch_deg": {"sakigake": 15.0, "suisei": 11.2},
                     "elevation_above_horizon_deg": {"sakigake": 75.0, "suisei": 78.8},
                     "azimuth_from_true_north_deg": {"sakigake": 91.5, "suisei": 95.0},
                     "convention": "Positive tilts toward model -X. Real azimuth is archival metadata. Rotate the vehicle about this pivot with the rail for an inclined display."},
                 "service_door": {"axis": [0, 1, 0], "origin_gltf_m": [7.38, -1.64, -5.15],
                     "closed_deg": 0, "open_deg": -90, "default_deg": -90, "open_angle_estimated": True}},
             references=[
                 "https://www.isas.jaxa.jp/j/isasnews/backnumber/1982/ISASnews018.pdf#page=1",
                 "https://www.isas.jaxa.jp/j/japan_s_history/chapter05/02/index.shtml",
                 "https://jda.jaxa.jp/result.php?id=958ad299e8f40c0a736469565146efbf",
                 "https://www.isas.jaxa.jp/j/isasnews/backnumber/1995/ISASnews169.pdf#page=14",
                 "https://epizodsspace.airbase.ru/bibl/inostr-yazyki/iaa/2012/Matogawa_Halley%27s_Comet_Exploration_in_Japan.pdf#page=9",
                 "https://www.mext.go.jp/content/19850828-mxt_uchukai01-000026358_4.pdf#page=1"],
             notes=[
                 "1982 fixed 11-level steel and ALC service building in the 1985 M-3SII configuration. The blue/cream hinged door, rotating carriage on a circular track and inclined guide boom are recorded by ISAS. The tower is fixed.",
                 "Approximate exterior only: door division and opening angle, panel joints, windows and annex, boom profile and finish, launch shoes and carriage, podium cut and deflector, terrain colouring and pad plan are estimated. The tower sits to +X as in library/japan/uchinoura_m.glb and shares its runtime ground height; 1985 structure follows ISAS rather than the later library silhouette.",
                 "The vehicle origin coincides with attach_vehicle; small aft details extend 0.14 m below that datum. The launch gap leaves these unobstructed. Default rail is vertical for the app."])


def load(path):
    previous = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(ASSETS/path))
    bpy.context.view_layer.update()
    return sorted(set(bpy.context.scene.objects)-previous, key=lambda obj: obj.name)


def geometry(objects):
    points, faces = [], []
    for obj in objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            faces.extend(tuple(i+len(points) for i in t.vertices) for t in obj.data.loop_triangles)
            points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points, faces


def bvh(vertices, faces):
    return BVHTree.FromPolygons(vertices, faces, all_triangles=True)


def section(geometry_data, z, width):
    points, faces = geometry_data
    segments = []
    for face in faces:
        verts = [points[i] for i in face]
        cut = [a.lerp(b, (z-a.z)/(b.z-a.z)) for a,b in zip(verts, verts[1:]+verts[:1])
               if min(a.z,b.z) <= z < max(a.z,b.z)]
        if len(cut) == 2 and any(max(abs(v.x),abs(v.y)) <= width for v in cut):
            segments.append([(round(v.x, 4), round(v.y, 4)) for v in cut])
    return segments


def use_euler(obj):
    # Re-imported GLB nodes store rotations as quaternions by default.
    angles = obj.matrix_basis.to_euler("XYZ")
    obj.rotation_mode = "XYZ"
    obj.rotation_euler = angles


def review(asset, rocket_path, folder):
    import json

    L.reset()
    pad = load(f"ground/{asset}.glb")
    rocket = load(rocket_path)
    rocket_roots = [o for o in rocket if o.parent is None]
    nodes = {o.name: o for o in pad if o.type == "EMPTY"}
    assert nodes["attach_vehicle"].matrix_world.translation.length < 1e-6
    ground = ELA_GROUND if asset == ELA else MU_GROUND
    pad_geometry, rocket_geometry = geometry(pad), geometry(rocket)
    assert abs(min(v.z for v in pad_geometry[0])-ground) < .0001
    rocket_tree = bvh(*rocket_geometry)
    assert not rocket_tree.overlap(bvh(*pad_geometry)), f"{asset} default intersection"

    def check_pad():
        bpy.context.view_layer.update()
        assert not rocket_tree.overlap(bvh(*geometry(pad))), f"{asset} service motion intersection"

    if asset == ELA:
        arms = [nodes[f"service_arm_{k}"] for k in range(2)]
        for arm in arms:
            use_euler(arm)
        angles = [arm.rotation_euler.z for arm in arms]
        assert all(abs(abs(math.degrees(a))-b) < .01 for a, b in zip(angles, (68, 85)))
        for step in range(22):
            for arm, angle in zip(arms, angles):
                arm.rotation_euler.z = angle*step/21
            check_pad()
        for arm, angle in zip(arms, angles):
            arm.rotation_euler.z = angle
        mst = nodes["mst"]
        parked = mst.location.y
        for distance in range(0, 41, 4):
            mst.location.y = distance
            check_pad()
        mst.location.y = parked
        heights = [-.06, .03, .63, 6, 14, 23.18, 29.78, 36, 42]
    else:
        door = nodes["service_door"]
        use_euler(door)
        opened = door.rotation_euler.z
        assert abs(math.degrees(opened)+90) < .01
        for angle in range(0, -91, -5):
            door.rotation_euler.z = math.radians(angle)
            check_pad()
        door.rotation_euler.z = opened
        rail = nodes["launch_rail"]
        use_euler(rail)
        pivot = Vector(MU_PIVOT)
        rest = [o.matrix_world.copy() for o in rocket_roots]
        for angle in (5, 10, 11.2, 15, 20, 25):
            rail.rotation_euler.y = math.radians(-angle)
            transform = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(-angle), 4, "Y") @ Matrix.Translation(-pivot)
            for obj, pose in zip(rocket_roots, rest):
                obj.matrix_world = transform@pose
            bpy.context.view_layer.update()
            assert abs(math.degrees(rail.matrix_basis.to_euler().y)+angle) < .01
            inclined_pad = bvh(*geometry(pad))
            vertices, faces = geometry(rocket)
            assert not bvh(vertices, faces).overlap(inclined_pad), f"Rail tilt {angle} intersection"
            if angle in (11.2, 15):
                axis = transform.to_3x3() @ Vector((0, 0, 1))
                for rise in (.1, 1, 4, 10, 20, 36):
                    assert not bvh([v+axis*rise for v in vertices], faces).overlap(inclined_pad), (angle, rise)
        rail.rotation_euler.y = 0
        for obj, pose in zip(rocket_roots, rest):
            obj.matrix_world = pose
        heights = [-.1, .06, .73, 1.87, 5.74, 8, 11.25, 16.25, 21.55, 26.7]

    bpy.context.view_layer.update()
    for rise in (.10, 1, 4, 10, 20, 36, 50):
        lifted = [v+Vector((0, 0, rise)) for v in rocket_geometry[0]]
        assert not bvh(lifted, rocket_geometry[1]).overlap(bvh(*pad_geometry)), (asset, rise)
    cuts = {str(z): {"pad": section(pad_geometry, z, 3.65), "rocket": section(rocket_geometry, z, 3.65)}
            for z in heights}
    (folder/"sections.json").write_text(json.dumps(cuts), encoding="utf8")
    print(f"REVIEW {asset} grade {ground}, attach origin exact, {len(heights)} sections, no intersection")

    if asset == ELA:
        views = {"front": ((1, 5, 21), (0, 120, 0), 69),
                 "side": ((4, 13, 21), (-120, 0, 0), 87),
                 "top": ((3, 15, 0), (0, 0, 100), 91),
                 "oblique": ((3, 12, 21), (-68, -111, 49), 88)}
    else:
        views = {"front": ((8, 0, 14), (0, -90, 0), 56),
                 "side": ((7, 0, 15), (-95, 0, 0), 56),
                 "top": ((3, 0, 0), (0, 0, 95), 58),
                 "oblique": ((5, 0, 13), (-58, -82, 43), 58)}
    L.render4(folder, views, pixels=620, samples=6)

    if asset == ELA:
        for obj in rocket_roots:
            obj.location.z += 35
        historical = {"photo_angle": ((3, 0, 39), (66, 132, -6), 98)}
    else:
        angle = math.radians(-15)
        pivot = Vector(MU_PIVOT)
        nodes["launch_rail"].rotation_euler.y = angle
        transform = Matrix.Translation(pivot) @ Matrix.Rotation(angle, 4, "Y") @ Matrix.Translation(-pivot)
        for obj in rocket_roots:
            obj.matrix_world = transform@obj.matrix_world
        historical = {"photo_angle": ((2, 0, 14), (-12, -105, 0), 54)}
    bpy.context.view_layer.update()
    L.render4(folder, historical, pixels=620, samples=6)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if not args or args[0] != "--review-only":
        build_ela()
        build_mu()
    if args:
        dst = Path(args[-1])
        for key, vehicle in ((ELA, ELA_ROCKET), (MU, MU_ROCKET)):
            dest = dst/key
            dest.mkdir(parents=True, exist_ok=True)
            review(key, vehicle, dest)
