"""Māhia LC-1 (2018) and West Texas Launch Site One (2015). Dimensions in metres."""

import json
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

ASSETS = Path(__file__).resolve().parents[3] / "frontend/public/assets/models/chronicle"
GROUND = ASSETS / "ground"
MAHIA, LS1 = "mahia_lc1", "launch_site_one"
MAHIA_GRADE, MAHIA_FLOOR = -2.70, -15.0
LS1_GRADE = -1.25


def box(node, mat, x0, x1, y0, y1, z0, z1):
    L.plate(node, mat, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def rail(node, mat, start, end, sections, height=.94):
    a, b = Vector(start), Vector(end)
    for h in (height*.51, height):
        offset = Vector((0, 0, h))
        L.beam(node, mat, a+offset, b+offset, .046)
    for i in range(sections+1):
        p = a.lerp(b, i/sections)
        L.beam(node, mat, p, p+Vector((0, 0, height)), .05)


def pipe(node, mat, points, radius, sides=10):
    for a, b in zip(points, points[1:]):
        L.tube(node, mat, a, b, radius, sides)


def grass_headland(root, grass, rock, soil):
    # Cliff and landward return walls reach the same height as the app's ground.
    xs = [-73, -60, -48, -35, -22, -10, 3, 17, 31, 44, 57, 71, 83]
    edge = [31, 38, 43, 44, 47, 47, 46, 48, 45, 39, 40, 33, 28]
    rows = []
    for j, f in enumerate((0, .15, .30, .46, .59, .73, .85, 1)):
        rows.append([(x, -55+(y+55)*f,
                      MAHIA_GRADE + (.16*cos(i*1.6+j*1.7) if j == 2 or j >= 6 else 0)
                      - (12.3,3.3,0,0,0,0,0,0)[j])
                     for i, (x, y) in enumerate(zip(xs, edge))])
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(len(xs)-1):
            L.mesh(root, grass[(i*7+j*5+i*j)%len(grass)],
                   [a[i], a[i+1], b[i+1], b[i]], [(0, 1, 2, 3)])
    rim = rows[0] + [row[-1] for row in rows[1:]] + rows[-1][-2::-1]
    rim += [row[0] for row in rows[-2:0:-1]]
    coast_start = len(xs)+len(rows)-2
    coast_end = coast_start+len(xs)-1
    ledges, bases = [], []
    for i, (x,y,z) in enumerate(rim):
        on_coast = coast_start <= i <= coast_end
        depth = 4 if on_coast else 0
        drop = 3.45-.75*sin(i*2.3) if on_coast else .28*(z-MAHIA_FLOOR)
        ledges.append((x,y+depth*.66,z-drop))
        bases.append((x,y+depth,MAHIA_FLOOR))
    for i, (a, b) in enumerate(zip(rim, rim[1:]+rim[:1])):
        if i < len(xs)-1:
            continue
        j = (i+1)%len(rim)
        cliff = coast_start <= i < coast_end
        L.mesh(root, soil if cliff else grass[1], [b,a,ledges[i],ledges[j]], [(0,1,2,3)])
        L.mesh(root, rock[i%len(rock)] if cliff else grass[2],
               [ledges[j],ledges[i],bases[i],bases[j]], [(0,1,2,3)])


def mahia():
    L.reset()
    site = L.node("mahia_lc1")
    L.node("attach_vehicle", parent=site)
    terrain = L.node("headland", parent=site)
    grass = [L.pbr(f"grass_{i}", rgb, rough=.95) for i, rgb in enumerate(
        ("657a4d", "677b50", "64794a", "697e50", "697c4e"))]
    rock = [L.pbr(f"rock_{i}", rgb, rough=.94) for i, rgb in enumerate(
        ("a59980", "948873", "a0967f"))]
    grass_headland(terrain, grass, rock, L.pbr("coastal_soil", "746c4e", rough=.95))
    gravel = L.pbr("gravel", "898579", rough=.90)
    concrete = L.pbr("concrete", "a4a19b", rough=.86)
    charcoal = L.pbr("support_steel", "42494e", .38, .60)
    black = L.pbr("erector_black", "23272b", .32, .55)
    edge = L.pbr("erector_edges", "373c40", .42, .56)
    silver = L.pbr("galvanized", "9da1a2", .44, .55)
    white = L.pbr("mast_white", "e6e4db", .12, .56)
    cladding = L.pbr("hangar_cladding", "535e68", .26, .62)
    roof = L.pbr("hangar_roof", "838c91", .26, .61)
    L.mesh(terrain, gravel, [(-61,-7,-2.48), (-29,-9,-2.48), (-16,-7,-2.48),
                             (14,-12,-2.48), (38,-9,-2.48), (36,17,-2.48),
                             (10,23,-2.48), (-20,15,-2.48), (-57,9,-2.48)],
           [tuple(range(9))])
    box(terrain, concrete, -7.5, 7.6, -5.25, 5.25, MAHIA_GRADE, -2.30)
    box(terrain, gravel, -73, -52, -5.2, .8, MAHIA_GRADE-.17, -2.43)

    mount = L.node("launch_mount", parent=site)
    for x in (-2.40, 2.40):
        box(mount, charcoal, x-1.17, x+1.17, -2.64, 2.54, -2.30, -.17)
        for y in (-1.82, .44, 1.96):
            box(mount, edge, x-1.20, x+1.20, y-.055, y+.055, -2.26, -.20)
    for y in (-1.94, 1.94):
        box(mount, charcoal, -1.23, 1.23, y-.39, y+.39, -2.30, -.18)
        for x in (-.86, .86):
            L.beam(mount, black, (x,y,-2.13), (x,y*.62,-.20), .20)
    L.lathe(mount, charcoal, [(.91,-.44), (.91,-.095), (.76,-.004),
                               (.49,-.004), (.49,-.44), (.91,-.44)], 40)
    for i in range(8):
        a = i*pi/4
        L.cylinder(mount, silver, .043, -.095, -.050, 8,
                   xy=(.84*cos(a), .84*sin(a)))
    rail(mount, silver, (-3.49,-2.61,-.17), (-3.49,2.46,-.17), 5)
    for a,b in [(-2.61,-1.32),(1.32,2.46)]:
        rail(mount, silver, (3.48,a,-.17), (3.48,b,-.17), 2)
    rail(mount, silver, (-3.47,2.48,-.17), (3.47,2.48,-.17), 6)
    pivot = (4.22, 0, -2.04)
    erector = L.node("strongback", pivot, site)
    # Three longerons form a wide triangular section tapering toward the top.
    levels = [(-2.04,1.05,4.22,5.58),(.80,.85,3.45,4.98),(3.76,.67,2.68,4.10),
              (6.86,.49,1.86,3.12),(9.73,.33,1.27,2.26),(12.53,.24,1.05,1.74),
              (14.32,.18,1.05,1.56),(16.18,.11,1.08,1.42)]
    rings = [[(front,-half,z), (front,half,z), (rear,0,z)]
             for z, half, front, rear in levels]
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        width = .22-i*.020
        for j in range(3):
            k = (j+1)%3
            L.beam(erector, black, a[j], b[j], width)
            L.beam(erector, edge, a[j], a[k], width*.68)
            p, q = (a[j], b[k]) if (i+j)%2 else (a[k], b[j])
            L.beam(erector, black, p, q, width*.63)
        if i >= 3:
            L.beam(erector, black, (a[0][0]+.08,0,a[0][2]),
                   (b[0][0]+.08,0,b[0][2]), .20, .31)
    # The launch-side gap lets the single C-shaped collar pull away with the erector.
    r0, r1, z0, z1 = .735, .965, 12.43, 12.62
    sweep = radians(108)
    L.lathe(erector, black, [(r1,z0),(r1,z1),(r0,z1),(r0,z0),(r1,z0)],
            steps=40, start=-sweep, sweep=2*sweep)
    for a in (-sweep, sweep):
        points = [(r*cos(a), r*sin(a), z) for r,z in
                  ((r0,z0),(r1,z0),(r1,z1),(r0,z1))]
        L.mesh(erector, black, points, [(0, 1, 2, 3) if a < 0 else (3, 2, 1, 0)])
        L.beam(erector, edge, (.72*cos(a),.78*sin(a),12.52),
               (.93*cos(a),.78*sin(a),12.52), .08)
    for y in (-.20, .20):
        L.beam(erector, black, (.87,y,12.54), (1.28,y,12.54), .16)
    pipe(erector, edge, [(5.62,0,-1.84),(4.97,0,.95),(4.14,0,3.8),
                        (3.17,0,6.9),(2.32,0,9.8),(1.80,0,12.68)], .052)
    bearings = L.node("strongback_bearings", parent=site)
    for y in (-1.25, 1.25):
        box(bearings, charcoal, 3.88, 4.56, y-.16, y+.16, -2.30, -1.88)
    L.tube(erector, silver, (4.22,-1.39,-2.04), (4.22,1.39,-2.04), .115, 16)

    buildings = L.node("hangar", parent=site)
    box(buildings, cladding, -45,-25, -15,-4, MAHIA_GRADE, 2.55)
    for y0, y1, z0, z1 in [(-15.25,-9.5,2.55,3.25),(-9.5,-3.75,3.25,2.55)]:
        points = [(x,y,z) for x in (-45.35,-24.68) for y,z in
                  ((y0,z0),(y1,z1),(y1,z1+.12),(y0,z0+.12))]
        L.mesh(buildings, roof, points, [(3, 2, 1, 0),(4, 5, 6, 7),
               (0, 1, 5, 4),(1, 2, 6, 5),(2, 3, 7, 6),(3, 0, 4, 7)])
    box(buildings, roof, -25.0,-24.93, -13.5,-5.3, -2.63,1.94)
    for i in range(14):
        x = -44.7+i*1.48
        box(buildings, roof, x,x+.055, -15.026,-15.002, -2.65,2.50)
        box(buildings, cladding, x,x+.048, -4.001,-3.976, -2.65,2.50)
    for i in range(12):
        y = -14.7+i*.91
        box(buildings, roof, -45.028,-45.002, y,y+.048, -2.65,2.50)
    for i in range(12):
        y = -13.25+i*.66
        box(buildings, silver, -24.925,-24.903, y,y+.027, -2.61,1.91)
    buildings.location.y += 6.5
    buildings = L.node("utility_buildings", parent=site)
    for x,y,w,d,h in [(-50,3,5.8,3.0,2.6),(13,10,3.6,3.1,2.8),(25,15,4.2,3.0,2.5)]:
        box(buildings, cladding, x,x+w,y,y+d, MAHIA_GRADE,MAHIA_GRADE+h)
        box(buildings, roof, x-.10,x+w+.10,y-.10,y+d+.10,
            MAHIA_GRADE+h,MAHIA_GRADE+h+.13)

    utilities = L.node("perimeter_fence_and_mast", parent=site)
    mast_xy = (-19, 4.6)
    L.cylinder(utilities, concrete, .76, MAHIA_GRADE, -2.23, 12, xy=mast_xy)
    L.lathe(utilities, white, [(.19,-2.23),(.18,1.1),(.14,4.9),(.10,8.6),(.065,11.38)],
            18, xy=mast_xy, caps=True)
    L.cylinder(utilities, silver, .024, 11.38, 12.34, 10, xy=mast_xy)
    for a,b,posts in [((-59,-18),(9,-18),26),((9,-18),(37,-10),11),
                      ((37,-10),(40,20),13),((40,20),(-9,26),20),((-9,26),(-58,13),20)]:
        rail(utilities, silver, (*a,-2.63), (*b,-2.63), posts, 1.55)
    L.export(GROUND / f"{MAHIA}.glb", asset="Māhia LC-1 · Electron Still Testing (2018)",
             references=[
                 "https://rocketlabcorp.com/missions/launches/still-testing/",
                 "https://rocketlabcorp.com/assets/Uploads/MED17-003-Launch-Media-Kit-Flight-two-StillTesting3.pdf"],
             reference_dimensions_m={"electron_hangar_height":18.0,
                                     "mount_width_photo_estimate":7.2,
                                     "strongback_top_photo_estimate":16.2,
                                     "collar_center_photo_estimate":12.5,
                                     "mast_height_estimate":15.04},
             ground_y_m=MAHIA_FLOOR, apron_y_m=MAHIA_GRADE,
             articulation={"strongback":{"pivot_gltf_m":[4.22,-2.04,0],
                           "axis":[0,0,-1], "erected_deg":0, "launch_retracted_deg":18,
                           "default_deg":0, "notes":"Estimated launch withdrawal range."}},
             notes=[
                 "첨부 mahia_omelek.jpg의 좌하단을 높이 기준으로, 위쪽 두 컷을 지형·부지 배치 기준으로 사용. 부재는 검은 기립 장치, 짙은 회색 발사 받침, 흰 마스트, 낮은 회색 건물로 구분.",
                 "추정: 삼각 단면의 깊이와 후면 보강재, 고리 열린 쪽과 간극, 기립 장치 철수 각도, 받침 안쪽, 건물 후면 및 마스트의 실제 높이·부지 방위.",
                 "추정: 풀밭 경사와 절벽 높이 및 평면, 단순화한 외곽 펜스와 진입로. GLB 최저 Y까지 절벽과 부지 측벽이 이어진다. 바다는 장면 배경에 맡긴다."])


def launch_site_one():
    L.reset()
    site = L.node("launch_site_one")
    L.node("attach_vehicle", parent=site)
    apron = L.node("concrete_apron", parent=site)
    concrete = L.pbr("sand_gray_concrete", "a9a39a", rough=.9)
    joint = L.pbr("concrete_joint", "7d7468", rough=.90)
    soil = L.pbr("desert_shoulder", "a58b68", rough=.96)
    steel = L.pbr("tower_galvanized", "82888a", .35, .60)
    dark = L.pbr("stand_dark_steel", "494b4e", .40, .57)
    grating = L.pbr("grating", "666a6c", .36, .66)
    white = L.pbr("insulated_tank", "deddd5", .26, .56)
    silver = L.pbr("pipe_jacket", "aaaeac", .58, .45)
    paint = L.pbr("safety_edges", "bca467", .16, .63)
    for i in range(9):
        for j in range(9):
            x, y = (i-4.5)*6, (j-4.5)*6
            box(apron, concrete, x+.012,x+5.988,y+.012,y+5.988,LS1_GRADE,-1.04)
    box(apron, joint, -27,27,-27,27,LS1_GRADE,-1.057)
    for x0,x1,y0,y1 in [(-43,-27,-27,27),(27,49,-27,27),
                        (-43,49,-40,-27),(-43,49,27,39)]:
        L.mesh(apron, soil, [(x0,y0,LS1_GRADE),(x1,y0,LS1_GRADE),
                             (x1,y1,LS1_GRADE),(x0,y1,LS1_GRADE)], [(0,1,2,3)])
    box(apron, joint, -4.7,-.7,-40,-27,LS1_GRADE,-1.24)

    mount = L.node("launch_mount", parent=site)
    L.lathe(mount, dark, [(2.68,-1.04),(2.68,-.85),(2.38,-.68),(2.38,-.18),
                          (1.98,-.004),(1.26,-.004),(1.26,-.59),(1.71,-1.04),
                          (2.68,-1.04)], 48)
    for i in range(8):
        a = i*pi/4
        L.cylinder(mount, steel, .071, -.85,-.79, 10, xy=(2.52*cos(a),2.52*sin(a)))
    for x,y in ((-2.28,-1.45),(-2.28,1.45),(2.28,1.45),(2.28,-1.45)):
        box(mount, dark, x-.27,x+.27,y-.28,y+.28,-1.04,-.38)

    tower = L.node("access_tower", parent=site)
    x0, x1, y0, y1 = 5.26, 9.60, -2.00, 1.86
    levels = [-.75, 1.48, 3.71, 5.94, 8.17, 10.40, 12.63, 14.86]
    corners = [(x0,y0), (x1,y0), (x1,y1), (x0,y1)]
    for x,y in corners:
        box(tower, concrete, x-.35,x+.35,y-.35,y+.35,-1.04,-.83)
        box(tower, steel, x-.105,x+.105,y-.105,y+.105,-.83,16.18)
    for i, (low, high) in enumerate(zip(levels, levels[1:])):
        for j, ((ax,ay),(bx,by)) in enumerate(zip(corners,corners[1:]+corners[:1])):
            L.beam(tower, steel, (ax,ay,low),(bx,by,low),.135)
            if j in (1, 2, 3) or i%3 == 1:
                a,b = ((ax,ay,low),(bx,by,high)) if i%2 == 0 else ((bx,by,low),(ax,ay,high))
                L.beam(tower, steel, a,b,.104)
        xa, xb = x0+.59, x1-.59
        a,b = (xa,xb) if i%2 == 0 else (xb,xa)
        stair_y = -.83 if i%2 == 0 else .83
        for step in range(1, 12):
            t = step/11
            cx, z = a+(b-a)*t, low+(high-low)*t
            box(tower, grating, cx-.142,cx+.142,stair_y-.52,stair_y+.52,z-.07,z)
        for y in (stair_y-.54, stair_y+.54):
            L.beam(tower, steel, (a,y,low-.10),(b,y,high-.10), .078,.15)
            rail(tower, steel, (a,y,low),(b,y,high), 4, .89)
        land_x = x1-.37 if i%2 == 0 else x0+.37
        box(tower, grating, land_x-.48,land_x+.48,y0+.20,y1-.20,high-.14,high-.008)
        chart_x = land_x+(.39 if i%2 == 0 else -.39)
        if i < len(levels)-2:
            rail(tower, steel, (chart_x,y0+.19,high),(chart_x,y1-.19,high),3, .88)
    box(tower, grating, 5.15,9.60,-1.98,1.83,14.60,14.84)
    box(tower, grating, 4.94,5.15,-1.01,.90,14.65,14.84)
    bearing = L.node("bridge_bearing", parent=site)
    box(bearing, dark, 4.22,5.25,-.26,.15,14.35,14.57)
    rail(tower, steel, (5.19,-1.94,14.84),(9.55,-1.94,14.84),5)
    rail(tower, steel, (9.55,-1.94,14.84),(9.55,1.80,14.84),4)
    rail(tower, steel, (9.55,1.80,14.84),(5.19,1.80,14.84),5)
    for x,y in corners:
        L.beam(tower, steel, (x,y,16.13),(x,y,16.71),.08)
    L.beam(tower, steel, (x0,y0,16.15),(x1,y0,16.15),.12)
    L.beam(tower, steel, (x0,y1,16.15),(x1,y1,16.15),.12)

    bridge = L.node("service_arm_0", (4.33,-.055,14.73), site)
    L.cylinder(bridge, dark, .15,14.57,14.69, 16, xy=(4.33,-.055))
    L.cylinder(bridge, grating, .575,14.68,14.84, 32, xy=(4.33,-.055))
    box(bridge, grating, 2.05,4.32,-.55,.44,14.69,14.83)
    box(bridge, paint, 2.01,2.06,-.55,.44,14.825,14.85)
    for y in (-.575,.465):
        rail(bridge, steel, (2.12,y,14.83),(4.05,y,14.83),4,1.06)
        L.beam(bridge, steel, (2.12,y,14.65),(4.13,y,14.65),.082)
        L.beam(bridge, steel, (2.14,y,14.66),(3.93,y,14.43),.066)

    utility = L.node("cryogenic_utility_area", parent=site)
    # The FAA assessment describes three initial above-ground vessels.
    vessels = [(33,8,1.29,8.2),(39,11,1.47,12.8),(44,11,1.47,12.8)]
    for i, (x,y,r,length) in enumerate(vessels):
        box(utility, concrete, x-2.1,x+2.1,y-length/2-1,y+length/2+1,LS1_GRADE,-.99)
        axis_z = r-.25
        profile = [(0,-length/2),(.65*r,-length/2+.23),(r,-length/2+.55),
                   (r,length/2-.55),(.65*r,length/2-.23),(0,length/2)]
        transform = Matrix.Translation((x,y,axis_z)) @ Matrix.Rotation(-pi/2,4,"X")
        L.lathe(utility, white, profile, steps=32, transform=transform)
        for dy in (-length*.29,length*.29):
            box(utility, steel, x-r*.78,x+r*.78,y+dy-.25,y+dy+.25,-.99,axis_z-r*.79)
        pipe(utility, silver, [(x,y-length/2,axis_z),(x,y-length/2-.62,axis_z),
                              (x,y-length/2-.62,-.35),(x,1.10-i*.38,-.35)], .085)
    box(utility, concrete, 28.5,29.12,3.1,20.2,LS1_GRADE,1.80)
    box(utility, concrete, 29.12,46.8,19.58,20.20,LS1_GRADE,1.80)
    for i in range(3):
        y = 1.10-i*.38
        x_start = vessels[i][0]
        pipe(utility, silver, [(x_start,y,-.35),(x_start,y,-.54),(12.85,y,-.54),
                              (12.85,y,-.85),(4.05,y,-.85),(3.0,y,-.53)], .104)
        for x in (15.0,21.2,26.6):
            box(utility, steel, x-.10,x+.10,y-.15,y+.15,-1.04,-.56)
    box(utility, dark, 11.4,13.2,2.2,3.6,-1.041,.12)
    L.export(GROUND / f"{LS1}.glb", asset="Launch Site One · New Shepard development flights (2015)",
             references=[
                 "https://www.blueorigin.com/news/first-developmental-test-flight-of-new-shepard",
                 "https://www.youtube.com/watch?v=9pillaOxGCo",
                 "https://aiaa.org/docs/default-source/uploadedfiles/publications/aerospace-america-december-2015.pdf#page=57",
                 "https://www.faa.gov/about/office_org/headquarters_offices/ast/media/Blue_Origin_Supplemental_EA_and_FONSI.pdf#page=19",
                 "https://www.blueorigin.com/news/first-human-flight-updates"],
             reference_dimensions_m={"new_shepard_hangar_top":17.93,
                                     "apron_side_estimate":54,
                                     "access_tower_height_estimate":17.96,
                                     "bridge_deck_above_vehicle_origin_estimate":14.83},
             ground_y_m=LS1_GRADE,
             articulation={"service_arm_0":{"pivot_gltf_m":[4.33,14.73,.055],
                           "axis":[0,1,0], "connected_deg":0, "retracted_deg":-90,
                           "default_deg":0, "notes":"2015 hinge, bridge layout and throw estimated."}},
             notes=[
                 "2015 발사 자료의 낮은 발사 받침과 개방형 접근탑, FAA 2014 보완평가 표 2-5의 발사체급 탑 높이, LOx/LH2 지상 탱크 수(초기 계획 1+2)와 배관 및 콘크리트 방호벽에 근거.",
                 "추정: 콘크리트 장부와 발사 받침 윤곽·도색·노즐 개구부, 탑의 치수·재질·가새 방향·계단 배치, 탑승교 폭·형태·경첩·가동 범위와 발사장 방위. 2015년 탑승교 세부는 확인되지 않았다.",
                 "추정: 탱크의 외형·도색·현장 위치, 방호벽의 폭·높이, 노출 배관 및 말단 장비 배치. FAA 계획에 있는 발사장 원형 도로는 이 국소 모델의 범위 밖.",
                 "현재 격납고 New Shepard 모델에 맞춘 조립 간극. 이 모델의 노즐은 attach_vehicle 아래로 0.08 m 돌출하며 받침 개구부 안에서 비접촉 상태다."])


def load(path):
    previous = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return sorted(set(bpy.context.scene.objects)-previous, key=lambda obj: obj.name)


def geometry(objects):
    vertices, faces = [], []
    for obj in objects:
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        faces.extend(tuple(i+len(vertices) for i in tri.vertices)
                     for tri in obj.data.loop_triangles)
        vertices.extend(obj.matrix_world @ vertex.co for vertex in obj.data.vertices)
    return vertices, faces


def section_segments(data, height):
    vertices, triangles = data
    for triangle in triangles:
        corners = [vertices[i] for i in triangle]
        hits = [a.lerp(b, (height-a.z)/(b.z-a.z))
                for a,b in zip(corners, corners[1:]+corners[:1])
                if min(a.z,b.z) <= height < max(a.z,b.z)]
        if len(hits) == 2:
            yield [v.xy for v in hits]


def nearest_axis(data, height):
    radii = []
    for a,b in section_segments(data, height):
        vector = b-a
        t = max(0, min(1, -a.dot(vector)/vector.length_squared)) if vector.length_squared else 0
        radii.append((a+t*vector).length)
    return min(radii, default=None)


def review(name, folder):
    mahia_site = name == MAHIA
    rocket = "electron" if mahia_site else "new_shepard"
    moving, end = ("strongback",18) if mahia_site else ("service_arm_0",-90)
    L.reset()
    pad_objects = load(GROUND / f"{name}.glb")
    rocket_objects = load(ASSETS / "launchers/hangar" / f"{rocket}.glb")
    anchor = bpy.data.objects["attach_vehicle"]
    assert anchor.matrix_world.translation.length < 1e-6
    for obj in rocket_objects:
        if obj.parent is None:
            obj.parent = anchor
    bpy.context.view_layer.update()
    pad, vehicle = geometry(pad_objects), geometry(rocket_objects)
    y_min = min(p.z for p in pad[0])
    meta = json.loads((GROUND / f"{name}.SOURCE.json").read_text(encoding="utf-8"))
    assert abs(y_min-meta["ground_y_m"]) < .0001
    assert 5000 <= len(pad[1]) == meta["triangles"] <= 12000
    heights = [-.065,-.02,.02,.50,2,6,10,12.54,14.80,15.10,16.05]
    sections = []
    for z in heights:
        rocket_radius = max((v.length for line in section_segments(vehicle,z) for v in line),
                            default=None)
        pad_radius = nearest_axis(pad,z)
        sections.append({"y_m":z, "vehicle_max_radius_m":rocket_radius,
                         "pad_min_radius_m":pad_radius})
        # Some shoulder/fairing features are not circular, so BVH also checks 3D.
        if rocket_radius is not None and pad_radius is not None:
            assert pad_radius > rocket_radius, (name, sections[-1])
    pivot = bpy.data.objects[moving]
    moving_objects = pivot.children_recursive
    stationary = [obj for obj in pad_objects if obj not in moving_objects
                  and not (obj.parent and obj.parent.name in ("strongback_bearings","bridge_bearing"))]
    stationary_tree = BVHTree.FromPolygons(*geometry(stationary), all_triangles=True)
    vehicle_tree = BVHTree.FromPolygons(*vehicle, all_triangles=True)
    for i in range(19):
        angle = radians(end*i/18)
        if mahia_site:
            pivot.rotation_euler.y = angle
        else:
            pivot.rotation_euler.z = angle
        bpy.context.view_layer.update()
        tree = BVHTree.FromPolygons(*geometry(pad_objects), all_triangles=True)
        assert not tree.overlap(vehicle_tree), (name, "vehicle overlap", end*i/18)
        moving_tree = BVHTree.FromPolygons(*geometry(moving_objects), all_triangles=True)
        if stationary_tree.overlap(moving_tree):
            offenders = [obj.name for obj in stationary if obj.type == "MESH" and
                         moving_tree.overlap(BVHTree.FromPolygons(*geometry([obj]), all_triangles=True))]
            raise AssertionError((name, "clearance to fixed structure", end*i/18, offenders))
    for rise in (.005,.10,.50,1,2,5,10,15,20):
        raised = [v+Vector((0,0,rise)) for v in vehicle[0]]
        assert not tree.overlap(BVHTree.FromPolygons(raised, vehicle[1], all_triangles=True)), (name, rise)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "sections.json").write_text(json.dumps(sections, indent=2), encoding="utf-8")
    pivot.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    print(f"REVIEW {name} floor={y_min:g}, triangles={len(pad[1])}, {len(sections)} slices,"
          " 19 hinge positions, 9 raised positions including 0 m, no GLB contact")
    # Give the photo-angle render the corresponding surroundings without adding them to the assets.
    preview = L.node("render_background")
    if mahia_site:
        water = L.pbr("preview_sea", "3f7391", .05, .58)
        L.mesh(preview, water, [(-1500,10,-15.02),(1500,10,-15.02),
                                (1500,1800,-15.02),(-1500,1800,-15.02)], [(0,1,2,3)])
    else:
        desert = L.pbr("preview_desert", "ad9574", rough=.95)
        L.mesh(preview, desert, [(-1500,-1500,-1.253),(1500,-1500,-1.253),
                                (1500,1500,-1.253),(-1500,1500,-1.253)], [(0,1,2,3)])
    views = {
        "photo": ((-3,0,7.6), (-138,-57,13), 30) if mahia_site
                 else ((0,0,7.6), (-47,-280,9), 27),
        "side": ((1.9,0,7.4), (100,0,2), 24),
        "top": ((0,0,0), (0,0,150), 40 if mahia_site else 93),
        "site": ((-2,3,2),(0,-150,56),158) if mahia_site else ((10,0,1),(60,-170,110),108),
    }
    if mahia_site:
        views["cliff"] = ((6,24,-1), (76,140,36), 122)
    L.render4(folder, views, pixels=640, samples=8)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args and args[0] == "review":
        for site_name in args[2:] or (MAHIA, LS1):
            review(site_name, Path(args[1]) / site_name)
    else:
        mahia()
        launch_site_one()
