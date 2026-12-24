"""B3 exteriors. Run in Blender with --python-exit-code 3 --python this_file.
Pass -- --review to reimport both assemblies and render to the system temp folder.
"""
import json
from math import cos, radians, sin, tau
from pathlib import Path
import sys
import tempfile

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_line_line_2d

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

GROUND = L.ASSETS / "ground"
HANGAR = L.ASSETS / "launchers/hangar"
LAMBDA_PIVOT = (1.48, 0, 2.08)
KOSMOS_PIVOT = (-2.04, 0, -.87)
LAMBDA_ELEVATION = 63
LAMBDA_LAUNCH_TILT = 90 - LAMBDA_ELEVATION
SOURCES = {
    "museum": "https://www.kahaku.go.jp/exhibitions/vm/past_permanent/rikou/transport/launcher.html",
    "launcher": "https://www.jstage.jst.go.jp/article/jsmemag/68/556/68_KJ00003071052/_pdf",
    "l4s": "https://www.isas.jaxa.jp/j/enterp/rockets/vehicles/l-4s-5/index.shtml",
    "launch": "https://jda.jaxa.jp/result.php?id=fd1f4e90ff8a0cc1665266b5f41d78fc",
    "angle": "https://mltr.ganriki.net/faq05s02d.html",
    "isro": "https://new1.isro.gov.in/ISRO_EN/aryabhata_1.html",
    "archive": "https://epizodyspace.ru/bibl/inostr-yazyki/iaa/2012/Prisniakov_et_al_Kovtunenko_and_India.pdf#page=18",
    "site": "https://orbitcodex.com/facilities/pad/107",
    "kosmos": "https://russianspaceweb.com/cosmos3.html",
    "ohb": "https://www.ohb-cosmos.de/ohb-launch-missions.html",
}


def box(node, material, x0, x1, y0, y1, z0, z1):
    L.plate(node, material, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def panel(node, material, polygon, y0, y1):
    """Solid side plate from its measured X/Z elevation."""
    if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(polygon, polygon[1:]+polygon[:1])) < 0:
        polygon = polygon[::-1]
    count = len(polygon)
    vertices = [(x, y, z) for y in (y0, y1) for x, z in polygon]
    faces = [tuple(range(count)), tuple(reversed(range(count, 2*count)))]
    faces.extend((j, i, i+count, j+count)
                 for i in range(count) for j in [(i+1) % count])
    L.mesh(node, material, vertices, faces)


def railing(node, material, start, end, bays, height=.84, round_stock=True, midrail=True):
    a, b = Vector(start), Vector(end)
    top = Vector((0, 0, height))
    member = L.tube if round_stock else L.beam
    stock = (.030, 6) if round_stock else (.059,)
    for ratio in ((.49, 1) if midrail else (1,)):
        member(node, material, a+top*ratio, b+top*ratio, *stock)
    for i in range(bays+1):
        point = a.lerp(b, i/bays)
        member(node, material, point, point+top, *stock)


def stairs(node, treads, steel, start, end, width, count, round_stock=True):
    a, b = Vector(start), Vector(end)
    direction = Vector((b.x-a.x, b.y-a.y, 0))
    side = direction.normalized().cross(Vector((0, 0, 1))) * width/2
    for side_offset in (side, -side):
        L.beam(node, steel, a+side_offset, b+side_offset, .12, .21)
        railing(node, steel, a+side_offset, b+side_offset, 5 if round_stock else 3,
                round_stock=round_stock, midrail=round_stock)
    for i in range(1, count+1):
        L.plate(node, treads, a.lerp(b, i/count),
                (direction.length/count*.96, width, .085),
                direction.to_track_quat('X', 'Z').to_matrix())


def ring(node, material, inner, outer, bottom, top, xy=(0, 0), steps=40):
    L.lathe(node, material, [(inner, bottom), (outer, bottom), (outer, top),
                             (inner, top), (inner, bottom)], steps, xy)


def lambda_civil(root, concrete, refractory, steel):
    foundation = L.node("pad_deck", parent=root)
    # The app draws ground at the trough floor. All the visible perimeter
    # walls reach that plane, while the deck has a genuine open trough.
    for x0, x1, y0, y1 in ((-9, 10, -6.5, -2.5), (-9, 10, 2.5, 6.5),
                          (-9, -5, -2.5, 2.5), (1.55, 10, -2.5, 2.5)):
        box(foundation, concrete, x0, x1, y0, y1, -4.80, -1.40)
    box(foundation, refractory, -5, 1.55, -2.5, 2.5, -4.80, -4.62)
    panel(foundation, refractory, [(-4.98, -4.61), (-1.7, -4.61),
                                   (-4.98, -2.55)], -2.46, 2.46)
    for y in (-2.23, 2.23):
        box(foundation, steel, 1.70, 9.6, y-.065, y+.065, -1.40, -1.30)
    return foundation


def lambda_tower(root, orange, shadow, edge, tread, steel, glass):
    tower = L.node("tower", (4.48, 0, -1.4), root)
    box(tower, orange, 1.62, 7.88, -2.35, 2.35, -1.4, -.97)
    for y in (-1.76, 1.76):
        for x in (2.01, 6.93):
            L.tube(tower, steel, (x, y-.21, -1.13), (x, y+.21, -1.13), .26, 16)
            L.tube(tower, shadow, (x, y-.254, -1.13), (x, y+.254, -1.13), .148, 14)
    L.cylinder(tower, shadow, .90, -.97, -.66, 40, (4.48, 0))
    L.cylinder(tower, orange, 1.50, -.69, -.51, 40, (4.48, 0))
    box(tower, orange, 1.64, 7.84, -2.08, 2.08, -.54, -.32)
    for angle in range(0, 360, 15):
        a = radians(angle)
        L.cylinder(tower, steel, .027, -.664, -.626, 8,
                   (4.48+cos(a)*.85, sin(a)*.85))

    # The two broad cheek plates enclose an open, angled window each.
    outer = [(3.64,-.34), (5.02,-.34), (6.48,-.34), (5.93,.65),
             (5.31,1.67), (4.68,1.67), (3.98,1.67), (3.80,.63)]
    opening = [(4.48,.23), (4.95,.17), (5.45,.23), (5.43,.53),
               (4.94,1.36), (4.69,1.49), (4.39,1.36), (4.32,1.04)]
    for y in (-.85, .85):
        count = len(outer)
        vertices = [(x,side,z) for side in (y-.13,y+.13) for x,z in outer+opening]
        faces = []
        for i in range(count):
            j = (i+1)%count
            faces.extend(((i,j,count+j,count+i), (2*count+i,3*count+i,3*count+j,2*count+j),
                          (count+i,count+j,3*count+j,3*count+i)))
            if i not in (4,5):
                faces.append((j,i,2*count+i,2*count+j))
        L.mesh(tower, orange, vertices, faces)
        panel(tower, orange, [(1.48,1.67), (5.31,1.67), (5.02,2.30), (1.48,2.48)],
              y-.13, y+.13)
        for outline in ([(1.55, 2.39), (5.02, 2.22), (5.07, 2.32), (1.55, 2.51)],
                        [(5.07, 2.32), (6.59, -.31), (6.44, -.31), (4.96, 2.28)]):
            panel(tower, edge, outline, y-.19, y+.19)
    for x, z in ((4.86, 2.14), (5.38, 1.45), (5.90, .48)):
        L.tube(tower, shadow, (x, -.78, z), (x, .78, z), .12, 12)
    L.tube(tower, steel, (1.48, -1.13, 2.08), (1.48, 1.13, 2.08), .27, 24)
    for side in (-1, 1):
        y = side*1.04
        p = (4.65, y, .34)
        q = (2.57, y, 2.10)
        L.tube(tower, shadow, p, Vector(p).lerp(q, .64), .125, 14)
        L.tube(tower, steel, Vector(p).lerp(q, .62), q, .066, 14)
        y_outer = side*2.02
        railing(tower, edge, (2.04, y_outer, -.32), (6.18, y_outer, -.32), 5)
        stairs(tower, tread, edge, (7.92, side*2.58, -1.39),
               (5.71, side*2.58, -.325), .75, 8)
        L.plate(tower, orange, (6.93, side*1.86, -.24), (1.94, .84, .14))
        for x in (2.63, 3.03, 3.43, 3.83, 4.23, 4.63, 5.03, 5.43, 5.83):
            L.plate(tower, edge, (x,side*2.37,-.75), (.077,.069,.27))
        for x in (1.88, 2.13, 2.38, 2.63, 2.88, 3.13, 3.38, 3.63, 3.88, 4.13):
            L.tube(tower, shadow, (x,side,2.23), (x,side*1.027,2.23), .031, 8)
    box(tower, orange, 6.06, 7.75, -.88, .88, -.32, 1.49)
    box(tower, edge, 5.99, 7.81, -.95, .95, 1.49, 1.59)
    for side in (-1, 1):
        for x in (6.36, 7.05, 7.52):
            L.plate(tower, shadow, (x, side*.887, 1.03), (.47, .028, .53))
            L.plate(tower, glass, (x, side*.905, 1.03), (.39, .012, .43))
        L.plate(tower, steel, (7.44, side*.899, .48), (.20, .018, .035))
    for y in (-.47, .31):
        L.plate(tower, glass, (6.049, y, 1.02), (.026, .62, .47))
    return tower


def lambda_rail(tower, orange, shadow, edge, steel, tread):
    rail = L.node("launch_rail", LAMBDA_PIVOT, tower)
    # Box-section crane boom with two exterior side caps tapered toward the tip.
    sections = ((.66, .77, 1.67, .71), (2.08, .74, 2.05, .81),
                (4.08, .67, 1.76, .68), (8.55, .56, 1.35, .54),
                (12.7, .49, 1.02, .41), (17.35, .45, .77, .29))
    for i, (bottom, front, back, width) in enumerate(sections[:-1]):
        top, upper_front, upper_back, upper_width = sections[i+1]
        vertices = [(x, sign*w/2, z)
                    for z, a, b, w in ((bottom, front, back, width),
                                       (top, upper_front, upper_back, upper_width))
                    for x, sign in ((a,-1), (b,-1), (b,1), (a,1))]
        faces = [(0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
        if i == 0:
            faces.append((3,2,1,0))
        if i == len(sections)-2:
            faces.append((4,5,6,7))
        L.mesh(rail, orange, vertices, faces)
        for side in (-1, 1):
            L.beam(rail, edge, (back-.10, side*width/2, bottom),
                   (upper_back-.10, side*upper_width/2, top), .055)
    for y in (-.116, .116):
        for a, b, x0, x1 in ((.66, 3.04, .55, .55), (3.04, 3.45, .55, .44),
                             (3.45, 12.72, .44, .44), (12.72, 17.34, .44, .42)):
            L.beam(rail, steel, (x0, y, a), (x1, y, b), .049, .085)
        for z in (1.02, 1.63, 2.38, 3.0, 4.32, 5.42, 6.69, 8.40,
                  9.57, 10.75, 11.98, 13.12, 14.25, 15.34, 16.42, 17.20):
            x = .56 if z <= 3.0 else .453
            L.beam(rail, shadow, (x, y, z), (x+.30, y, z), .09, .12)
    for y in (-.35, .35):
        # The short tie and gusset move with the boom, and end at the hinge.
        L.tube(rail, edge, (2.71, y, 2.38), (1.40, y*.77, 8.45), .042, 8)
        panel(rail, orange, [(1.40, 5.55), (2.10, 6.16), (1.32, 7.21)],
              y-.037, y+.037)
    for z in (3.66, 7.86, 12.47, 16.95):
        L.plate(rail, tread, (.77 if z>12 else .96, -.43 if z<8 else -.32, z),
                (.30, .038, .27))
    for z in (3.76, 8.24, 12.58, 17.21):
        L.tube(rail, orange, (.82, -.37, z), (.82, .37, z), .056, 10)
    for y in (-.31, .31):
        for z in (2.33, 3.48, 5.0, 7.83, 8.99, 11.8):
            x = .84 if z < 9 else .66
            L.tube(rail, steel, (x, y, z), (x, y*1.09, z), .029, 8)
    # One visible hold point near the middle and a second higher up.
    for i, (z, side, tip) in enumerate(((8.24, -1, .389), (12.58, 1, .342))):
        y = side*.115
        pivot = (.74, y, z)
        arm = L.node(f"service_arm_{i}", pivot, rail)
        L.cylinder(arm, edge, .089, z-.074, z+.074, 16, pivot[:2])
        L.beam(arm, orange, pivot, (.51, y, z), .096)
        L.beam(arm, orange, (.51, y, z), (tip+.029, y, z), .069)
        L.plate(arm, shadow, (tip+.016, y, z), (.032, .086, .106))
    return rail


def build_lambda():
    L.reset()
    root = L.node("kagoshima_lambda")
    L.node("attach_vehicle", parent=root)
    concrete = L.pbr("aged_concrete", "aaa397", .04, .88)
    refractory = L.pbr("refractory_concrete", "78736b", .02, .91)
    orange = L.pbr("vermilion_orange_enamel", "d44521", .27, .52)
    edge = L.pbr("red_orange_flanges", "e3542d", .29, .48)
    shadow = L.pbr("dark_red_iron", "8d2e20", .30, .61)
    steel = L.pbr("machined_steel", "777c7f", .62, .43)
    tread = L.pbr("light_galvanised_grating", "b6b4a9", .43, .61)
    glass = L.pbr("cabin_glazing", "344650", .37, .22)
    lambda_civil(root, concrete, refractory, steel)
    tower = lambda_tower(root, orange, shadow, edge, tread, steel, glass)
    lambda_rail(tower, orange, shadow, edge, steel, tread)
    L.export(GROUND/"kagoshima_lambda.glb",
             asset="Kagoshima Lambda launcher — Ohsumi (1970)",
             references=[SOURCES[k] for k in ("museum", "launcher", "l4s", "launch", "angle")],
             reference_dimensions_m={
                 "ground_y": -4.8, "civil_deck_y": -1.4, "civil_deck_approx": [19, 13],
                 "visible_trough_approx": [6.55, 5, 3.4], "slew_ring_diameter": 1.8,
                 "boom_top_from_attach_approx": 17.35, "paired_asset_height": 16.5},
             articulation={
                 "tower": {"axis": [0,1,0], "default_deg": 0, "historical_slew_deg": [-30,30],
                           "use": "Visual slew with the rocket rig about the same pivot."},
                 "launch_rail": {"axis": [0,0,1], "default_deg": 0, "historical_pose_deg": LAMBDA_LAUNCH_TILT,
                                 "historical_launch_elevation_above_horizontal_deg": LAMBDA_ELEVATION,
                                 "use": "Historical display requires rotating the rocket with the boom about the same pivot. For the app's vertical launch retain 0 degrees and open the hold arms."},
                 "service_arm_0": {"axis": [0,1,0], "engaged_deg": 0, "open_deg": -80},
                 "service_arm_1": {"axis": [0,1,0], "engaged_deg": 0, "open_deg": 80}},
             reference_photos="User composite, top three frames and middle-left. The museum identifies the preserved launcher as the vehicle used for Ohsumi.",
             notes=[
                 "사진 비율 추정: 상·하부 붐 단면, 붐의 전체 길이와 축의 높이, 측판 개구부와 실린더 연결점. 줄어드는 폐단면 붐과 V자 받침의 옆모습을 반영했다.",
                 "추정: 전시 도색을 1970년 형상의 색으로 사용. 보이지 않는 운전실 뒷면과 구동부, 현장 계단·주행 레일 끝, 트렌치 형상과 내면을 간략화했다.",
                 "추정: 사진에서 구분되는 두 높이의 홀드 지점을 단순 회전 턱으로 표현했다. 개별 턱 각도와 접촉점은 앱용으로 맞췄다.",
                 "63도는 발사 당시 회고의 수평 기준 설정각이다. 앱 기본 자세는 수직이며 로켓 하부는 받침판 대신 레일에 매달린다. 도면의 전후 주행 구간은 생략했다."])


def kosmos_base(root, concrete, asphalt, steel, blue, tread, warm):
    pad = L.node("pad_deck", parent=root)
    # Local hardstand strips, not a site-wide ground plane.
    box(pad, concrete, -8.2, 7.9, -6.1, 6.1, -2.50, -2.13)
    box(pad, asphalt, -36, -8.2, -2.7, 2.7, -2.50, -2.32)
    box(pad, concrete, 7.9, 38.3, -5.8, 5.8, -2.50, -2.23)
    for y in (-4.18, 4.18):
        box(pad, steel, 6.2, 37.6, y-.054, y+.054, -2.12, -2.05)
        for x in range(9, 38, 2):
            box(pad, tread, x-.065, x+.065, y-.27, y+.27, -2.23, -2.13)
    for y in (-.77, .77):
        for low, high, top in ((-34.5, -8.2, -2.32), (-8.2, -3.0, -2.13)):
            box(pad, steel, low, high, y-.037, y+.037, top, top+.083)
    mount = L.node("launch_mount", parent=root)
    for i in range(4):
        a = radians(45+90*i)
        x, y = cos(a), sin(a)
        L.plate(mount, blue, (1.40*x, 1.40*y, -1.65), (.58, .64, .95), a)
        L.beam(mount, blue, (1.43*x, 1.43*y, -1.28), (1.20*x, 1.20*y, -.36), .22)
        L.plate(mount, steel, (1.064*x, 1.064*y, -.101), (.18, .32, .20), a)
    ring(mount, blue, 1.14, 1.68, -.39, -.20, steps=28)
    ring(mount, steel, 1.13, 1.45, -.20, -.07, steps=28)
    # One millimetre separates the seating faces from the baked aft skirt.
    for i in range(4):
        a = radians(45+90*i)
        L.plate(mount, tread, (1.083*cos(a), 1.083*sin(a), -.036),
                (.123, .20, .07), a)
    for side in (-1, 1):
        y = side*2.05
        stairs(mount, tread, warm, (.35, side*4.17, -2.12), (.35, y, -.86), .83, 9,
               round_stock=False)
        box(mount, blue, -.38, 1.25, min(y, side*1.47), max(y, side*1.47), -.99, -.87)
    return pad


def kosmos_mst(root, blue, enamel, white, tread, steel, shadow):
    mast = L.node("mst", (14.3, 0, -2.08), root)
    levels = (-.76, 3.1, 8.35, 13.55, 18.8, 24.05, 29.3, 33.6)
    L.tower(mast, white, (14.3, 0), (7.4, 8.1), levels, .27)
    # Blue stair/elevator spine on the face away from the vehicle.
    box(mast, shadow, 16.50, 18.61, -1.70, 2.30, -.65, 33.63)
    box(mast, blue, 18.61, 18.69, -1.68, 2.28, -.62, 33.61)
    for y in (-1.66, -.34, .94, 2.25):
        L.beam(mast, enamel, (18.72,y,-.51), (18.72,y,33.60), .115)
    box(mast, blue, 7.57, 21.04, -5.14, 5.14, -1.60, -.64)
    box(mast, enamel, 7.48, 21.12, -5.22, 5.22, -.64, -.53)
    for y in (-4.18, 4.18):
        for x in (9.5, 12.15, 16.55, 19.1):
            L.tube(mast, steel, (x,y-.23,-1.82), (x,y+.23,-1.82), .23, 12)
            L.plate(mast, enamel, (x,y,-1.57), (.71, .70, .40))
    for y in (-5.158, 5.158):
        for i in range(13):
            x = 8+i*1.05
            L.plate(mast, white if i in (1, 5, 9) else enamel,
                    (x,y,-1.16), (.072, .035, .63))
    for i, z in enumerate(levels[1:]):
        front = 7.58 if i in (1, 3, 5) else 9.20
        box(mast, enamel, front, 16.48, -4.37, 4.37, z-.24, z-.12)
        box(mast, tread, front+.025, 16.45, -4.34, 4.34, z-.12, z-.035)
        if i in (0,2,4,6):
            box(mast, blue, front-.035, front+.13, -4.28, 4.28, z-.39, z-.06)
        for y in (-4.34, 4.34):
            railing(mast, white, (front+.04,y,z-.035), (16.46,y,z-.035), 4,
                    round_stock=False, midrail=False)
            L.beam(mast, white, (front+.14,y,z-.30), (10.55,y,z-1.42), .14)
        railing(mast, white, (front+.04,-4.34,z-.035), (front+.04,4.34,z-.035), 4,
                round_stock=False)
        if i < len(levels)-2:
            top = levels[i+2]
            side = 1 if i % 2 == 0 else -1
            stairs(mast, tread, white, (15.87,-3.55*side,z),
                   (15.87,3.55*side,top), .96, 16, round_stock=False)
    box(mast, blue, 8.46, 20.33, -5.07, 5.07, 33.68, 34.81)
    box(mast, white, 8.23, 20.54, -5.24, 5.24, 34.82, 35.12)
    box(mast, enamel, 9.23, 19.84, -4.49, 4.49, 35.12, 35.27)
    for x in (9, 19.76):
        railing(mast, white, (x,-4.49,35.27), (x,4.49,35.27), 4, round_stock=False)
    for y in (-4.49, 4.49):
        railing(mast, white, (9,y,35.27), (19.76,y,35.27), 4, round_stock=False)
        for x in (10.25, 12.25, 14.25, 16.25, 18.25):
            L.plate(mast, shadow, (x,y*1.132,34.27), (1.43,.037,.40))
    return mast


def kosmos_services(root, steel, white, blue, shadow, concrete):
    tower = L.node("tower", (2.50, 0, -2.13), root)
    box(tower, concrete, 1.80, 3.18, -.78, .78, -2.13, -1.94)
    L.tower(tower, white, (2.50, 0), (.52,.57), (-1.94, 2.2, 6.3, 10.4, 14.5, 18.6, 22.7), .087)
    L.tube(tower, steel, (2.79,.13,-1.75), (2.79,.13,22.66), .049, 10)
    for i, (height, side) in enumerate(((5.8,-1), (20.65,1))):
        y = .15*side
        pivot = (2.18, y, height)
        arm = L.node(f"service_arm_{i}", pivot, tower)
        L.cylinder(arm, steel, .13, height-.16, height+.16, 16, pivot[:2])
        L.beam(arm, blue, (2.24,y,height+.09), (1.31,y,height+.09), .12, .16)
        L.beam(arm, steel, (2.19,y,height-.19), (1.48,y,height+.05), .068)
        L.plate(arm, shadow, (1.256,y,height+.10), (.09,.15,.16))
    return tower


def kosmos_strongback(root, steel, blue, white, shadow):
    boom = L.node("strongback", KOSMOS_PIVOT, root)
    levels = (-.87, 2.65, 6.12, 9.59, 13.06, 16.53, 20.0, 23.47, 25.60)
    for y in (-.68, .68):
        for z, top in zip(levels, levels[1:]):
            L.beam(boom, blue, (-1.73,y,z), (-1.73,y,top), .18, .23)
            L.beam(boom, steel, (-2.46,y,z), (-2.46,y,top), .15, .18)
            L.beam(boom, steel, (-2.46,y,z+.13), (-1.73,y,top-.13), .10)
        L.beam(boom, white, (-1.52,y,-.40), (-1.52,y,25.55), .116)
    for z in levels:
        L.beam(boom, blue, (-2.43,-.73,z), (-2.43,.73,z), .138)
        L.beam(boom, blue, (-1.73,-.73,z), (-1.73,.73,z), .15)
    for z in (2.4, 10.25, 18.0, 24.25):
        for y in (-.55, .55):
            L.beam(boom, steel, (-1.78,y,z), (-1.28,y,z), .137)
            L.plate(boom, shadow, (-1.30,y,z), (.11,.26,.23))
    L.tube(boom, steel, (-2.04,-.89,-.87), (-2.04,.89,-.87), .215, 20)
    return boom


def lightning(root, white, steel, concrete, x, y, top, index):
    mast = L.node(f"lightning_tower_{index}", (x,y,-2.5), root)
    levels = [-2.19 + i*(top+2.19)/7 for i in range(8)]
    frames = [[(x+r*cos(a*tau/3), y+r*sin(a*tau/3), z) for a in range(3)]
              for i,z in enumerate(levels) for r in (1.16-.99*i/7,)]
    L.plate(mast, concrete, (x,y,-2.345), (2.83,2.83,.31))
    for low, high in zip(frames, frames[1:]):
        for i in range(3):
            j = (i+1)%3
            L.beam(mast, steel, low[i], high[i], .093)
            L.beam(mast, white, low[i], low[j], .063)
            L.beam(mast, steel, low[i], high[j], .059)
    L.tube(mast, steel, (x,y,top-.25), (x,y,top+1.44), .041, 8)


def build_kosmos():
    L.reset()
    root = L.node("kapustin_yar_107")
    L.node("attach_vehicle", parent=root)
    concrete = L.pbr("pale_warm_concrete", "a7a095", .03, .89)
    asphalt = L.pbr("weathered_hardstand", "6f716e", .02, .9)
    white = L.pbr("off_white_tower_steel", "dbdfd7", .37, .50)
    steel = L.pbr("galvanised_hardware", "838a87", .58, .55)
    blue = L.pbr("blue_structural_steel", "376b89", .32, .55)
    enamel = L.pbr("pale_blue_enamel", "6c9cba", .32, .50)
    tread = L.pbr("galvanised_walkways", "959a98", .43, .65)
    shadow = L.pbr("dark_blue_cladding", "2b4657", .25, .62)
    warm = L.pbr("brown_access_steel", "856955", .27, .67)
    kosmos_base(root, concrete, asphalt, steel, blue, tread, warm)
    kosmos_mst(root, blue, enamel, white, tread, steel, shadow)
    kosmos_services(root, steel, white, blue, shadow, concrete)
    kosmos_strongback(root, steel, blue, white, shadow)
    lightning(root, white, steel, concrete, -6.9, 17.1, 31.5, 0)
    lightning(root, white, steel, concrete, 22.5, -15.2, 29.7, 1)
    L.export(GROUND/"kapustin_yar_107.glb",
             asset="Kapustin Yar 107/2 — Aryabhata (1975)",
             references=[SOURCES[k] for k in ("isro", "archive", "site", "kosmos", "ohb")],
             reference_dimensions_m={
                 "ground_y": -2.5, "mount_seating_y": -.001, "hardstand_y": -2.13,
                 "paired_asset_height": 32.4, "mst_height_above_grade_approx": 37.77,
                 "mst_roof_dimensions_approx": [12.31, 10.48],
                 "mst_carriage_dimensions_approx": [13.64, 10.44],
                 "mast_height_above_grade_approx": 25.20,
                 "lightning_tower_heights_above_grade_approx": [35.44,33.64]},
             articulation={
                 "mst": {"axis": [1,0,0], "working_distance_m": 0, "parked_distance_m": 15},
                 "strongback": {"axis": [0,0,1], "default_deg": 0, "lowered_deg": 90},
                 "service_arm_0": {"axis": [0,1,0], "engaged_deg": 0, "open_deg": -80},
                 "service_arm_1": {"axis": [0,1,0], "engaged_deg": 0, "open_deg": 80}},
             reference_photos="User composite, middle-center to bottom. Plesetsk analogue for tower, cradle and raised/lowered arrangements. Aryabhata archive fig. 18–16/17 supports transport and vertical launch.",
             notes=[
                 "추정: 107/2 고유 정비탑 도색, 단별 발판 돌출과 치수, 후면 승강부, 발판 높이·개수, 철수 거리 및 방위. 첨부 플레세츠크 중앙 사진의 캡/본체 폭과 하부 차대를 비례 기준으로 삼았다. 차대는 지붕보다 길고 발판이 여러 높이에서 돌출된다.",
                 "추정: 지상 받침과 계단, 마스트 높이, 두 연결팔의 수·각도·높이, 기립 장치 끝단 및 피뢰탑 두 기의 상대 배치·높이. 사진의 받침대와 탑 형식에서 추정했으며 107/2 실측값은 없다.",
                 "발사체는 설치 원점에서 수직 기본 자세다. 발사 연출에서는 팔을 열고 기립 장치를 낮춘다. 발사대의 이동식 정비탑은 +X를 따라 철수하는 표현이다."])


def load(path):
    previous = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    loaded = set(bpy.context.scene.objects)-previous
    for node in loaded:
        if path.parent == GROUND and node.type == "EMPTY":
            node.rotation_mode = "XYZ"
    bpy.context.view_layer.update()
    return loaded


def geometry(objects):
    points, triangles = [], []
    for obj in sorted(objects, key=lambda obj: obj.name):
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            triangles.extend(tuple(i+len(points) for i in tri.vertices)
                             for tri in obj.data.loop_triangles)
            points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points, triangles


def section(data, height, width):
    points, faces = data
    lines = []
    for face in faces:
        vertices = [points[i] for i in face]
        cut = [a.lerp(b,(height-a.z)/(b.z-a.z))
               for a,b in zip(vertices, vertices[1:]+vertices[:1])
               if min(a.z,b.z) <= height < max(a.z,b.z)]
        if len(cut) == 2 and any(max(abs(v.x),abs(v.y)) < width for v in cut):
            lines.append([tuple(v.xy) for v in cut])
    return lines


def tree(points, faces):
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def clearance(cuts):
    """Shortest segment distance between the rocket and the nearby pad section."""
    pad, rocket = cuts
    if not pad or not rocket:
        return None
    minimum = float("inf")
    for a,b in pad:
        start,end = Vector(a),Vector(b)
        for c,d in rocket:
            p,q = Vector(c),Vector(d)
            if intersect_line_line_2d(start,end,p,q) is not None:
                return 0
            for point,low,high in ((p,start,end),(q,start,end),(start,p,q),(end,p,q)):
                span = high-low
                t = max(0,min(1,(point-low).dot(span)/max(span.length_squared, 1e-20)))
                minimum = min(minimum,(point-low-span*t).length)
    return round(minimum,4)


def articulation_check(pad, rocket, is_lambda):
    rocket_points, rocket_faces = geometry(rocket)
    vehicle = tree(rocket_points, rocket_faces)
    nodes = bpy.data.objects
    arms = [nodes[f"service_arm_{i}"] for i in range(2)]
    moving = nodes["launch_rail" if is_lambda else "strongback"]
    descendants = {moving, *moving.children_recursive}
    root = nodes["kagoshima_lambda" if is_lambda else "kapustin_yar_107"]

    def overlap(rotation=None, rises=(0,)):
        bpy.context.view_layer.update()
        pad_tree = tree(*geometry(pad))
        points = rocket_points if rotation is None else [rotation@p for p in rocket_points]
        return [len(pad_tree.overlap(tree([p+Vector((0,0,rise)) for p in points],rocket_faces)))
                for rise in rises]

    initial = overlap()[0]
    assert initial == 0, ("default rocket intersection", initial)
    assert not nodes["attach_vehicle"].matrix_world.translation.length
    assert abs(min(p.z for p in geometry(pad)[0])-(-4.8 if is_lambda else -2.5)) < 1e-5
    for degrees in range(0,81,5):
        for i, arm in enumerate(arms):
            arm.rotation_euler.z = radians(degrees*(-1 if i==0 else 1))
        bpy.context.view_layer.update()
        for arm in arms:
            assert not vehicle.overlap(tree(*geometry({*arm.children_recursive, arm}))), (arm.name,degrees)
    rises = (.01,.2,1,3,6,10,16,22,30,38)
    if is_lambda:
        for degrees in (0,3,6,9,12,15,18,21,24,27):
            moving.rotation_euler.y = radians(-degrees)
            pivot = Vector(LAMBDA_PIVOT)
            rotation = (Matrix.Translation(pivot) @ Matrix.Rotation(radians(-degrees), 4, 'Y')
                        @ Matrix.Translation(-pivot))
            assert overlap(rotation) == [0], ("historical paired tilt", degrees)
        moving.rotation_euler.y = 0
        bpy.context.view_layer.update()
        base_pivot = root.matrix_world @ nodes["tower"].location
        for degrees in (-30,-20,-10,0,10,20,30):
            nodes["tower"].rotation_euler.z = radians(degrees)
            rotation = (Matrix.Translation(base_pivot) @ Matrix.Rotation(radians(degrees),4,'Z')
                        @ Matrix.Translation(-base_pivot))
            assert overlap(rotation) == [0], ("slew", degrees)
        nodes["tower"].rotation_euler.z = 0
    else:
        for degrees in range(0,91,5):
            moving.rotation_euler.y = radians(-degrees)
            bpy.context.view_layer.update()
            moving_points, moving_faces = geometry(descendants)
            assert min(p.z for p in moving_points) > -2.5, ("strongback ground", degrees)
            assert not vehicle.overlap(tree(moving_points,moving_faces)), ("strongback",degrees)
        mst = nodes["mst"]
        for distance in range(16):
            mst.location.x = 14.3+distance
            bpy.context.view_layer.update()
            assert not vehicle.overlap(tree(*geometry({mst,*mst.children_recursive}))), ("mst",distance)
    result = overlap(rises=rises)
    assert not any(result), ("vertical ascent", dict(zip(rises,result)))


def review_assembly(model, vehicle, folder, is_lambda):
    L.reset()
    pad = load(GROUND/f"{model}.glb")
    rocket = load(HANGAR/f"{vehicle}.glb")
    pad_data, rocket_data = geometry(pad), geometry(rocket)
    heights = (-.20, .01, .30, 1, 2, 3, 5, 8.24, 10, 12.58, 16) if is_lambda else (
        -.07, .01, .30, 1, 3, 5.89, 12, 20.74, 26, 30, 31)
    width = 2.75 if is_lambda else 4.2
    sections = {z: [section(data,z,width) for data in (pad_data,rocket_data)] for z in heights}
    (folder/"sections.json").write_text(json.dumps(sections), encoding="utf8")
    print("CLEARANCE", model, {z: clearance(pair) for z,pair in sections.items()}, flush=True)
    articulation_check(pad, rocket, is_lambda)
    print("CHECKED", model, flush=True)

    # Render GLB reimports in the app default, plus a frame in the reference direction.
    L.reset()
    load(GROUND/f"{model}.glb")
    rocket = load(HANGAR/f"{vehicle}.glb")
    # Reproduce the app's surrounding ground for the comparison render only.
    bpy.ops.mesh.primitive_plane_add(size=260, location=(0,0,-4.801 if is_lambda else -2.501))
    bpy.context.object.data.materials.append(L.pbr("review_ground", "9d9687", 0, .9))
    if is_lambda:
        views = {
            "front": ((3,0,5.5),(0,-36,0),24),
            "side": ((2,0,5.7),(-37,0,0),24),
            "top": ((1,0,0),(0,.001,41),23),
            "oblique": ((2,0,5.8),(-22,-37,14),24),
            "close": ((3,0,1),(-7,-25,3),11),
        }
    else:
        views = {
            "front": ((5,0,16.7),(0,-80,0),68),
            "side": ((8,0,16.7),(-80,0,0),54),
            "top": ((1,0,0),(0,.001,95),86),
            "oblique": ((3,0,16.6),(-41,-73,24),64),
            "close": ((4,0,4),(-15,-33,9),19),
        }
    L.render4(folder, views, pixels=540, samples=6)
    if is_lambda:
        # Ueno display-like view. The whole rocket follows the hinge in this frame.
        pivot = Vector(LAMBDA_PIVOT)
        angle = radians(-16)
        pose = Matrix.Translation(pivot) @ Matrix.Rotation(angle,4,'Y') @ Matrix.Translation(-pivot)
        bpy.data.objects["launch_rail"].rotation_euler.y = angle
        for obj in rocket:
            if obj.parent not in rocket:
                obj.matrix_world = pose @ obj.matrix_world
        views = {"reference": ((2,0,6),(-8,-45,1.5),23)}
    else:
        pivot = Vector(KOSMOS_PIVOT)
        angle = radians(-48)
        pose = Matrix.Translation(pivot) @ Matrix.Rotation(angle,4,'Y') @ Matrix.Translation(-pivot)
        bpy.data.objects["strongback"].rotation_euler.y = angle
        for obj in rocket:
            if obj.parent not in rocket:
                obj.matrix_world = pose @ obj.matrix_world
        bpy.data.objects["service_arm_0"].rotation_euler.z = radians(-80)
        bpy.data.objects["service_arm_1"].rotation_euler.z = radians(80)
        views = {"reference": ((2,0,17),(-25,72,11),57)}
    bpy.context.view_layer.update()
    L.render4(folder, views, pixels=540, samples=6)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--review" not in arguments:
        build_lambda()
        build_kosmos()
    else:
        output = Path(tempfile.gettempdir())/"chronicle-b3-lambda-kapyar"
        for model, vehicle, is_lambda in (("kagoshima_lambda", "lambda_4s", True),
                                          ("kapustin_yar_107", "kosmos_3m", False)):
            folder = output/model
            folder.mkdir(parents=True, exist_ok=True)
            review_assembly(model, vehicle, folder, is_lambda)
