"""Build the three D4 China pads with Blender in background mode.

Optional arguments after -- are a single pad name and --verify <temporary folder>.
The verification folder receives assembly views and the exported node/bounds audit.
"""
import argparse
import json
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


PADS = {
    "xichang_lc2": {
        "file": "library/china/xichang_lc2.glb",
        "box": ((-29.5, -8.7, -34.81), (29.500435, 78.058365, 34.81)),
        "title": "Xichang LC2 | Chang'e 1, 3 and 4",
        "rocket": "library/china/long_march_3b_e.glb",
        "variants": ["library/new_missions/long_march_3a.glb"],
        "photo": "d4_jp_cn_ela2.jpg",
        "references": [
            "https://www.cnsa.gov.cn/n6758968/n6758972/c6798547/content.html",
            "https://www.massline.org/PekingReview/PR1990/PR1990-30.pdf#page=7",
            "https://www.thespacereview.com/article/2473/1",
            "https://chinaspacereport.wordpress.com/facilities/xichang/",
        ],
    },
    "jiuquan_crewed": {
        "file": "library/payloads/jiuquan_crewed.glb",
        "box": ((-33, -4.575, -27.06), (32.99958, 102.46, 27.06)),
        "legacy_height": 75.745158,
        "title": "Jiuquan crewed launch pad | Shenzhou 5, Shenzhou 7 and Tiangong 1",
        "rocket": "launchers/hangar/long_march_2f.glb",
        "variants": [
            "library/new_missions/long_march_2f_shenzhou7.glb",
            "library/new_missions/long_march_2f_tiangong1.glb",
        ],
        "photo": "d4_jp_cn_ela2.jpg",
        "references": [
            "https://www.cmse.gov.cn/fxrw/szwh/jchg_193/200809/t20080918_23560.html",
            "https://www.cmse.gov.cn/kpjy/htzs/gbtg/201509/t20150911_37346.html",
            "https://www.cmse.gov.cn/zhuanti/Shenzhou10/show.php%40itemid%3D28",
        ],
    },
    "wenchang_cz5": {
        "file": "library/payloads/wenchang_cz5.glb",
        "box": ((-42, -4.575, -34.44), (41.998352, 101, 34.44)),
        "title": "Wenchang LC101 | Long March 5 and 5B",
        "rocket": "library/new_missions/long_march_5_y1.glb",
        "variants": ["launchers/hangar/long_march_5.glb", "launchers/hangar/long_march_5b.glb"],
        "photo": "d4_a5_slc41_misc.jpg",
        "references": [
            "https://www.cnsa.gov.cn/english/n6465652/n6465653/c6810502/content.html",
            "https://files.sciengine.com/pdfs/2096-9287/9584745ABE6F48B7A0E12E90AAF58FA1.pdf#page=7",
            "https://chinaspacereport.wordpress.com/facilities/wenchang/",
            "https://www.thepaper.cn/newsDetail_forward_8314806",
            "https://www.xinhuanet.com/politics/2020-07/23/c_1126273718.htm",
        ],
    },
}


def palette():
    return {name: L.pbr(name, color, metal, rough) for name, color, metal, rough in (
        ("concrete", "9d978c", 0, .86), ("apron", "bab2a3", 0, .91),
        ("refractory", "615651", 0, .94), ("steel", "505a5e", .4, .60),
        ("bare_metal", "a2a5a1", .54, .44), ("white_cladding", "e3e4db", .15, .70),
        ("cladding_trim", "b6c3c5", .24, .52), ("deep_blue", "365e79", .30, .56),
        ("blue", "6898bb", .30, .51), ("light_blue", "9fb9c4", .24, .61),
        ("xichang_steel", "857961", .38, .61), ("deck", "6c7069", .28, .67),
        ("handrail", "c5bd9f", .32, .60), ("red", "a84735", .22, .58),
        ("orange", "db8c27", .17, .58), ("yellow", "dcb045", .15, .57),
        ("charcoal", "313b3b", .16, .77),
    )}


def child(name, xyz, parent):
    x, y, z = xyz
    return L.node(name, (x, -z, y), parent)


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def railing(n, m, a, b, posts=5):
    a, b = Vector(a), Vector(b)
    up = Vector((0, 0, .95))
    L.beam(n, m, a+up, b+up, .077)
    L.beam(n, m, a+up*.53, b+up*.53, .052)
    for i in range(posts):
        p = a.lerp(b, i/(posts-1))
        L.beam(n, m, p, p+up, .065)


def apron(root, m, extents, slot, top, outlet="both"):
    # Open trench ends expose the refractory lining and the full concrete sidewalls.
    (xl, bottom, zlo), (xr, _, zhi) = extents
    front, back = -zhi, -zlo
    left, right = slot
    site = L.node("concrete_apron", parent=root)
    for start, end in ((xl, left), (right, xr)):
        box(site, m["concrete"], start, end, front, back, bottom, top-.18)
        box(site, m["apron"], start, end, front, back, top-.18, top)
    box(site, m["refractory"], left, right, front, back, bottom, bottom+.28)
    for x0, x1 in ((left, left+.25), (right-.25, right)):
        box(site, m["refractory"], x0, x1, front, back, bottom+.28, top-.12)
    if outlet == "front":
        box(site, m["concrete"], left, right, 12, back, bottom+.28, top)
    for x in (left-.45, right+.45):
        for y in range(int(front)+1, int(back)-1, 3):
            box(site, m["cladding_trim"], x-.035, x+.035, y, y+1.35, top+.009, top+.025)
    return site


def rails(n, m, tracks, low, high, grade, axis="y"):
    for offset in tracks:
        for close in (offset-.20, offset+.20):
            a, b = (close, low, grade+.14), (close, high, grade+.14)
            if axis == "x":
                a, b = (low, close, grade+.14), (high, close, grade+.14)
            L.beam(n, m["steel"], a, b, .19)
        for pos in range(int(low)+1, int(high), 2):
            if axis == "y":
                box(n, m["bare_metal"], offset-.48, offset+.48, pos-.12, pos+.12, grade+.024, grade+.09)
            else:
                box(n, m["bare_metal"], pos-.12, pos+.12, offset-.48, offset+.48, grade+.024, grade+.09)


def table(n, m, half_x, half_y, opening, grade, skin):
    length = min(half_y-1, opening+1.25)
    for x0, x1, y0, y1 in (
        (-half_x, -opening, -half_y, half_y), (opening, half_x, -half_y, half_y),
        (-opening, opening, -half_y, -length), (-opening, opening, length, half_y),
    ):
        box(n, m["steel"], x0, x1, y0, y1, grade+.42, -.34)
        box(n, m["deck"], x0, x1, y0, y1, -.34, -.09)
    for y in (-half_y, half_y):
        box(n, m[skin], -half_x, half_x, y-.14, y+.14, grade+.52, -.09)
        railing(n, m["handrail"], (-half_x, y, -.09), (half_x, y, -.09), 14)
        for i in range(11):
            x = half_x*(2*i/10-1)
            box(n, m["bare_metal"], x-.075, x+.075, y-.17, y+.17, grade+.77, -.3)
    for x in (-half_x, half_x):
        box(n, m[skin], x-.15, x+.15, -half_y+.14, half_y-.14, grade+.53, -.09)
        railing(n, m["handrail"], (x, -half_y+.10, -.09), (x, half_y-.10, -.09), 10)
        for y in (-half_y+2, -2, 2, half_y-2):
            box(n, m["steel"], x-.7, x+.7, y-.59, y+.59, grade+.22, grade+.86)
            for wheel in (-.36, .36):
                L.tube(n, m["bare_metal"], (x-.72, y+wheel, grade+.35),
                       (x+.72, y+wheel, grade+.35), .30, 10)
    for x in (-opening-.38, opening+.38):
        for y in (-length+.4, length-.4):
            box(n, m[skin], x-.45, x+.45, y-.47, y+.47, -.09, 0)


def mast(n, m, x, y, grade, tip, width, painted=True):
    box(n, m["concrete"], x-width*.63, x+width*.63, y-width*.63, y+width*.63, grade, grade+.4)
    top = tip - 3.6
    bays = round((top-grade)/6.5)
    rings = []
    for i in range(bays+1):
        t = i/bays
        r = width*(.50*(1-t)+.115*t)
        rings.append([(x+r*cos(a), y+r*sin(a), grade+.4+(top-grade-.4)*t)
                      for a in (0, 2*pi/3, 4*pi/3)])
    for i, (lower, upper) in enumerate(zip(rings, rings[1:])):
        paint = m["red" if i//3 % 2 else "white_cladding"] if painted else m["bare_metal"]
        for j, a in enumerate(lower):
            k = (j+1)%3
            L.beam(n, paint, a, upper[j], .15)
            L.beam(n, paint, a, lower[k], .093)
            L.beam(n, paint, a, upper[k], .085)
    L.cylinder(n, m["steel"], .07, top-.2, tip, steps=10, xy=(x, y))


def arm(n, m, pivot, target, color, width=.72, depth=.55, walkway=False):
    """Arm reaches to a measured envelope in plan, with hinge hardware on its own node."""
    x, y, z = pivot
    direction = 1 if target > x else -1
    start, end = x+direction*.14, target
    xmin, xmax = sorted((start, end))
    L.cylinder(n, m["bare_metal"], width*.41, z-depth-.08, z+.25, steps=14, xy=(x,y))
    box(n, m["deck"], xmin, xmax, y-width/2, y+width/2, z-.11, z)
    for edge in (y-width*.5, y+width*.5):
        L.truss(n, m[color], (start, edge, z-depth), (end, edge, z-depth), (0,0,depth), 5, .095)
        for i in range(6):
            xx = start+(end-start)*i/5
            L.beam(n, m[color], (xx, edge, z-depth), (xx, edge, z), .065)
        if walkway:
            railing(n, m["handrail"], (start, edge, z), (end, edge, z), 7)
    L.beam(n, m[color], (end,y-width*.44,z-depth), (end,y+width*.44,z-depth), .11)
    if not walkway:
        L.tube(n, m["charcoal"], (start,y,z+.06), (end,y,z+.06), .083, 8)
        box(n, m["bare_metal"], end-.10, end+.10, y-.23, y+.23, z-.31, z+.12)


def fixed_deck(n, m, x0, x1, y0, y1, z, trim):
    box(n, m["deck"], x0, x1, y0, y1, z-.22, z)
    for y in (y0, y1):
        L.beam(n, m[trim], (x0,y,z-.47), (x1,y,z-.47), .25)
        railing(n, m["handrail"], (x0,y,z), (x1,y,z), 6)
    railing(n, m["handrail"], (x1,y0,z), (x1,y1,z), 5)


def frame(n, m, center, size, levels, paint, post=.52):
    L.tower(n, m[paint], center, size, levels, post)
    x, y = center
    for z in levels:
        fixed_deck(n, m, x-size[0]/2+.3, x+size[0]/2+.42,
                   y-size[1]/2-.40, y+size[1]/2+.40, z, paint)


def xichang(m, spec):
    root = L.node("Xichang_LC2")
    child("attach_vehicle", (0,0,0), root)
    site = apron(root, m, spec["box"], (-6.1,6.1), -5.25, "front")
    rails(site, m, (12.5, 27.6), 13, 29, -5.25, "x")
    table(L.node("launch_table", parent=root), m, 8.0, 8.25, 4.7, -5.25, "deck")

    tower = child("tower", (12,0,-2), root)
    frame(tower, m, (13.3,2), (6.0,8.4), [-4.9,3,10.8,19,27.2,35.5,43.5,51,58.5,65.2],
          "xichang_steel", .64)
    box(tower, m["concrete"], 9.9,17.1,-3,7,-5.25,-4.9)
    box(tower, m["white_cladding"], 10.3,16.8,-2.5,6.5,65.2,69.8)
    box(tower, m["cladding_trim"], 10.09,17.01,-2.68,6.68,69.8,70.21)
    for z in (6,23,41,60):
        box(tower, m["white_cladding"], 15.0,16.0,6.22,6.72,z,z+3.2)
    L.tube(tower, m["red"], (15.2,5.1,70.21),(15.2,5.1,75), .085)
    actions = {}
    for i, (z, end) in enumerate(((12,4.6),(26,3.1),(38,2.5),(50.7,2.2))):
        name = "crew_access_arm" if i == 3 else f"service_arm_{i}"
        pivot = (9.4,2,z)
        n = L.node(name, pivot, tower)
        arm(n, m, pivot, end, "xichang_steel", .81, .6, i == 3)
        actions[name] = rotation(-90)

    # Parked white travelling service gantry with a dark central service opening.
    mst = L.node("mst", (22.3,20,-5.25), root)
    frame(mst, m, (22.3,20), (11.2,12.3), [-3.8,4,14,24,34,44,54,65,74.9], "bare_metal", .62)
    for y0, y1 in ((13.48,13.71),(26.29,26.52)):
        for i in range(12):
            z = -3.8+i*6.52
            box(mst, m["white_cladding"], 16.35,28.25,y0,y1,z+.17,z+6.30)
            box(mst, m["cladding_trim"], 16.23,28.37,y0-.045,y1+.045,z,z+.17)
            for x in (16.34,20.29,24.29,28.24):
                box(mst, m["cladding_trim"], x-.055,x+.055,y0-.06,y1+.06,z+.18,z+6.28)
    for x0,x1 in ((16.3,16.52),(28.09,28.31)):
        for y0,y1 in ((13.72,15.22),(24.78,26.28)):
            box(mst, m["white_cladding"], x0,x1,y0,y1,-3.8,74.68)
        box(mst, m["white_cladding"], x0,x1,15.22,24.78,63.5,74.68)
    box(mst, m["cladding_trim"], 16.04,28.55,13.26,26.74,74.9,75.26)
    L.cylinder(mst, m["bare_metal"], .09, 75.26, spec["box"][1][1], steps=10, xy=(23.2,24))
    for x in (17.4,27.15):
        for y in (12.5,27.6):
            box(mst, m["steel"], x-.86,x+.86,y-.83,y+.83,-4.9,-3.8)
    mast(L.node("lightning_mast_0", (-20,-22,-5.25), root), m, -20,-22,-5.25,66,3.6)
    mast(L.node("lightning_mast_1", (23,-24,-5.25), root), m, 23,-24,-5.25,61,3.6)
    return actions, {"published_fixed_tower_height":74, "published_mobile_tower_height":97,
                     "model_apron_y":-5.25}, {
        "height": "Existing scene envelope retained. The 1990 report gives 74 m fixed and 97 m mobile.",
        "mobile_tower": "Cladding profile, seams and open service end follow the supplied panorama. Rollback distance, exact footprint and wheel trucks are estimates. Parked pose only.",
        "arms": "Platform levels, connections and angular limits are estimated from the photographs.",
        "ground": "Apron plan, flame channel and lightning mast number, locations, color bands and heights are estimates.",
    }


def jiuquan(m, spec):
    root = L.node("jiuquan_crewed")
    child("attach_vehicle", (0,0,0), root)
    grade = -3.06
    tower_height = 105.52
    arrestor_height = 16.0
    mast_top = grade + tower_height
    roof_top = mast_top - arrestor_height
    site = apron(root,m,spec["box"],(-5.3,6.35),grade)
    rails(site,m,(-7.9,8.25),-26,26,-3.06)
    table(L.node("mobile_launch_platform",parent=root),m,7.8,8.6,4.65,-3.06,"light_blue")

    tower = child("fixed_service_tower",(10.1,0,-2.5),root)
    # Re-space the fixed structural floors to the published tower height.
    # All separate service platform and rotating-arm attachment heights stay fixed.
    levels = [-2.68,3,10.3,19,29,40,50.4,61.7,73,roof_top-2.19]
    frame(tower,m,(10.98,2.5),(8.05,9.55),levels,"blue",.67)
    box(tower,m["concrete"],6.61,15.75,-2.75,7.85,-3.06,-2.68)
    box(tower,m["deep_blue"],12.37,14.90,4.38,6.20,-2.68,levels[-1]-.60)
    box(tower,m["light_blue"],12.33,12.47,4.42,6.16,1,levels[-1]-.60)
    for i, z in enumerate(levels[1:]):
        if i % 3 != 1:
            box(tower,m["light_blue"],7.23,14.76,-2.50,-2.27,z-.48,z+.13)
            box(tower,m["deep_blue"],7.10,14.91,-2.56,-2.49,z-.58,z-.46)
        box(tower,m["light_blue"],14.9,15.07,4.62,5.97,z-.05,z+2.16)
        L.beam(tower,m["deep_blue"],(13.3,-2.92,z-.18),(13.3,7.51,z-.18),.28)
    for x in (10.53,11.43):
        L.tube(tower,m["bare_metal"],(x,7.49,1),(x,7.49,levels[-1]-.20),.08)
    box(tower,m["light_blue"],7.04,15.15,-2.4,7.55,levels[-1],roof_top-.26)
    box(tower,m["deep_blue"],6.8,15.39,-2.62,7.74,roof_top-.26,roof_top)
    lattice_top = mast_top-3.5
    L.tower(tower,m["deep_blue"],(12.7,4.3),(1.85,1.85),
            [roof_top,roof_top+4,roof_top+8,lattice_top],.16)
    L.cylinder(tower,m["bare_metal"],.075,lattice_top-.05,mast_top,steps=10,xy=(12.7,4.3))

    actions = {}
    # Ten fixed floors above. Four movable groups carry thirteen work levels.
    for i, z in enumerate((14,24,35,46,54)):
        n = child(f"service_platform_{i}",(6,z,-1.1),tower)
        fixed_deck(n,m,6.75,9.26,-1.87,1.63,z,"light_blue")
    group_levels = ((5.1,8,11.1),(14,17.1,20.2),(26.2,29.3,32.4),(39.1,43.1,47.0,51.5))
    for i, levels in enumerate(group_levels):
        z0 = levels[0]
        n = L.node(f"service_arm_{i}",(6,1.1,z0),tower)
        actions[n.name] = rotation(90)
        for z in levels:
            target = 4.80 if z < 17.2 else 2.87
            arm(n,m,(6,1.1,z),target,"blue",.84,.53,True)
            box(tower,m["deep_blue"],6.56,6.98,.72,1.48,z-.24,z+.12)
        box(n,m["deep_blue"],5.78,6.15,.92,1.28,z0-.35,levels[-1]+.20)
    return actions, {"published_tower_with_arrestor_height":tower_height,
                     "published_arrestor_height":arrestor_height,
                     "model_apron_y":grade, "model_tower_base_y":grade,
                     "model_tower_roof_y":roof_top, "model_lightning_tip_y":mast_top,
                     "model_tower_height":tower_height}, {
        "height": "Review revision: tower height is 105.52 m from the local apron at Y=-3.06, including the 16 m lightning arrestor. The global minimum Y=-4.575 includes the flame trench. Original rocket datum and service-arm heights are preserved.",
        "tower": "Blue steel and exposed decks follow the Shenzhou photos. Exact aloft platform spacing, stair, elevator and retreat side are estimates.",
        "arms": "Four groups and thirteen work levels follow CMSE. Grouping, pivots, clearances and limits are estimates.",
        "ground": "Two open outlets represent the asymmetric exhaust system in simplified form. Slope, lining, rail and truck details are estimates.",
    }


def wenchang(m, spec):
    root = L.node("wenchang_cz5")
    child("attach_vehicle",(0,0,0),root)
    site = apron(root,m,spec["box"],(-7.4,7.4),-3.10)
    rails(site,m,(-10,10),-33,33,-3.10)
    mlp = L.node("mobile_launch_platform",parent=root)
    table(mlp,m,10,10.75,6,-3.10,"orange")

    tower = child("fixed_service_tower",(13.1,0,-2.5),root)
    levels = [-2.70,6,15,24,34,44,54,64,73,81.4]
    frame(tower,m,(15.85,2.5),(9.6,10.6),levels,"steel",.80)
    box(tower,m["concrete"],10.91,21.3,-3.55,8.44,-3.10,-2.7)
    box(tower,m["cladding_trim"],17.74,19.65,3.25,6.70,-2.69,80.9)
    box(tower,m["charcoal"],18.14,19.25,6.72,6.94,7,78.7)
    for z in levels[1:-1]:
        box(tower,m["light_blue"],18.16,19.23,6.95,7.07,z+.05,z+1.03)
    box(tower,m["white_cladding"],11.18,20.84,-2.91,7.98,81.4,83.79)
    for i, z in enumerate((16,26,38,49,61)):
        n = child(f"service_platform_{i}",(9,z,-1.1),tower)
        fixed_deck(n,m,8.34,13.45,-1.55,3.75,z,"bare_metal")

    # The photographed slim umbilical mast rides with the yellow platform.
    mobile = L.node("mobile_umbilical_mast",(-9.35,0,0),mlp)
    box(mobile,m["charcoal"],-10.17,-8.57,-1.02,1.02,0,41.5)
    box(mobile,m["white_cladding"],-10.12,-8.75,-.94,.94,41.5,54.65)
    for y in (-1.05,1.05):
        for i in range(26):
            z = .8+i*1.51
            x = -9.84+(i%2)*.50
            box(mobile,m["yellow"],x-.217,x+.217,y-.032,y+.032,z,z+1.20)
    for z in (10,20,30,40,49.8):
        box(mobile,m["bare_metal"],-10.36,-8.49,-1.20,1.20,z-.12,z+.10)
    box(mobile,m["cladding_trim"],-10.29,-8.56,-1.12,1.12,54.65,55.02)
    actions = {}
    for i, (z,end) in enumerate(((4.0,-5.82),(11.6,-5.82),(27.6,-4.10),(30.5,-3.2),
                                  (37.4,-3.2),(45.2,-3.2))):
        pivot = (-7.86,-.28,z)
        n = L.node(f"umbilical_{i}",pivot,mobile)
        arm(n,m,pivot,end,"red",.68,.47)
        box(mobile,m["steel"],-8.75,-8.25,-.56,.02,z-.43,z+.04)
        actions[n.name] = rotation(90)
    for i,(x,z) in enumerate(((-25,22),(27,27),(-26,-25),(28,-26))):
        owner = child(f"lightning_mast_{i}",(x,0,z),root)
        mast(owner,m,x,-z,-3.10,spec["box"][1][1],4.20,False)
    return actions, {"published_cz5_vehicle_height":57, "rollout_rail_gauge":20, "model_apron_y":-3.10,
                     "model_mobile_umbilical_mast_height":55.02,
                     "published_mobile_platform_including_tower_height_approx":70}, {
        "mobile_mast_height": "Photo-based estimate of 55.02 m above the vehicle datum, 96.5% of the 57 m CZ-5 height. The collage shows a similar relative top height. The 70 m figure describes the combined platform and tower; the separate mast dimension was not confirmed. The compressed platform base keeps the inherited scene datum.",
        "mobile_platform": "Yellow exterior, dark mast with yellow markings and red arms follow the rollout photo. Stripe count, concealed trucks and platform section are estimates.",
        "arms": "Six arms follow the facility account; only the upper four are distinctly visible in the collage. The two lower positions, hinge directions, clearances and limits are estimates.",
        "fixed_tower": "A separate fixed tower and four lightning rods follow the pad references. Heights, deck level details and footprint use the existing scene envelope.",
        "ground": "Concrete joints, flame-channel cross-section and exterior stair/pipe omissions are simplified.",
    }


def rotation(angle):
    return {"axis":[0,1,0], "connected_deg":0, "retracted_deg":angle}


BUILD = {"xichang_lc2":xichang, "jiuquan_crewed":jiuquan, "wenchang_cz5":wenchang}


def snapshot():
    gltf = lambda v: [v.x,v.z,-v.y]
    objects = bpy.context.scene.objects
    vertices = [gltf(o.matrix_world @ v.co) for o in objects if o.type=="MESH" for v in o.data.vertices]
    lower = [min(axis) for axis in zip(*vertices)]
    upper = [max(axis) for axis in zip(*vertices)]
    return {"min":lower, "max":upper, "size":[b-a for a,b in zip(lower,upper)],
            "nodes":{o.name:{"parent":o.parent.name if o.parent else None,
                              "origin":gltf(o.matrix_world.translation),"mesh":o.type=="MESH"}
                     for o in objects}}


def model_meshes():
    return [o for o in bpy.context.scene.objects if o.type=="MESH"]


def surfaces(objects):
    vertices = []
    faces = []
    for o in objects:
        o.data.calc_loop_triangles()
        offset = len(vertices)
        vertices.extend(o.matrix_world @ v.co for v in o.data.vertices)
        faces.extend(tuple(offset+i for i in tri.vertices) for tri in o.data.loop_triangles)
    return vertices, faces


def verify(name, path, spec, actions, folder):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path), loglevel=4)
    record = snapshot()
    for side, expected in zip(("min","max"),spec["box"]):
        assert (Vector(record[side])-Vector(expected)).length < .001, (name, side, record[side])
    before = folder / (name+".before.json")
    baseline_paths = [before, folder/(name+".pre_height_review.json")]
    for baseline in baseline_paths:
        if not baseline.exists():
            continue
        old = json.loads(baseline.read_text(encoding="utf8"))
        for key, value in old["nodes"].items():
            if value["mesh"] or key.startswith("Structural bay"):
                continue
            current = record["nodes"][key]
            assert current["parent"] == value["parent"], (key, current, value)
            assert (Vector(current["origin"])-Vector(value["origin"])).length < 1e-5, (key,current,value)
    folder.mkdir(parents=True,exist_ok=True)
    (folder/(name+".after.json")).write_text(json.dumps(record,indent=2),encoding="utf8")

    pad = model_meshes()
    pad_objects = set(bpy.context.scene.objects)
    movers = {key:bpy.data.objects[key] for key in actions}
    moving = {key:[o for o in pivot.children_recursive if o.type=="MESH"] for key,pivot in movers.items()}
    stationary = [o for o in pad if all(o not in group for group in moving.values())]
    static_tree = BVHTree.FromPolygons(*surfaces(stationary), all_triangles=True)
    rest = {key:surfaces(objects) for key,objects in moving.items()}
    vehicles = {}
    vehicle_trees = {}
    for asset in [*spec["variants"],spec["rocket"]]:
        existing = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(L.ASSETS/asset), loglevel=4)
        imported = set(bpy.context.scene.objects)-existing
        vehicles[asset] = surfaces(o for o in imported if o.type=="MESH")
        vehicle_trees[asset] = BVHTree.FromPolygons(*vehicles[asset],all_triangles=True)
        if asset != spec["rocket"]:
            for o in imported:
                bpy.data.objects.remove(o, do_unlink=True)

    hits = []
    parked = {}
    for amount in range(91):
        trees = {}
        for key,pivot in movers.items():
            angle = actions[key]["retracted_deg"]*amount/90
            matrix = Matrix.Rotation(radians(angle),3,"Z")
            origin = pivot.matrix_world.translation
            verts,faces = rest[key]
            tree = BVHTree.FromPolygons([origin+matrix@(p-origin) for p in verts],faces,all_triangles=True)
            for other, body in [("tower_and_pad",static_tree),*vehicle_trees.items(),*trees.items()]:
                overlaps = tree.overlap(body)
                if overlaps:
                    hits.append((key,amount,other,len(overlaps)))
            trees[key] = tree
            parked[key] = (origin, matrix)
    (folder/(name+".sweep.json")).write_text(json.dumps(hits,indent=2),encoding="utf8")
    # Sample the rise separately with all moving arms fully parked.
    parked_vertices, parked_faces = surfaces(stationary)
    for key, (verts, faces) in rest.items():
        origin, matrix = parked[key]
        offset = len(parked_vertices)
        parked_vertices.extend(origin+matrix@(p-origin) for p in verts)
        parked_faces.extend(tuple(offset+i for i in face) for face in faces)
    pad_tree = BVHTree.FromPolygons(parked_vertices,parked_faces,all_triangles=True)
    ascent = {}
    for asset, (rocket_vertices,rocket_faces) in vehicles.items():
        for altitude in (.1,1,3,10,25,45,70,90,105,110):
            raised = [p+Vector((0,0,altitude)) for p in rocket_vertices]
            overlaps = pad_tree.overlap(BVHTree.FromPolygons(raised,rocket_faces,all_triangles=True))
            if overlaps:
                ascent.setdefault(asset,{})[altitude] = len(overlaps)
    print(f"AUDIT {name} bounds={record['size']} intersections={len(hits)} ascent={ascent} first={hits[:6]}",flush=True)
    (folder/(name+".ascent.json")).write_text(json.dumps(ascent,indent=2),encoding="utf8")

    span = 1.08*max(record["size"])
    center = (0,0,(record["min"][1]+record["max"][1])/2)
    views = {
        "front": (center,(0,span*2,0),span*1.10),
        "side": (center,(span*2,0,0),span*1.10),
        "top": (center,(0,0,span*2),span*1.10),
        "oblique": (center,(-span,-2*span,span),span*1.15),
    }
    sub = folder/name
    sub.mkdir(exist_ok=True)
    L.render4(sub,views,pixels=480,samples=8)
    if name == "xichang_lc2":
        photos = {"photo":((2,2,31),(140,133,94),span,46),
                  "detail":((4,0,33),(10,165,-5),span,72)}
    elif name == "jiuquan_crewed":
        photos = {"detail":((4,0,33),(-8,108,2),span,124)}
        L.render4(sub,photos,pixels=480,samples=8)
        for key,pivot in movers.items():
            pivot.rotation_euler.z = radians(actions[key]["retracted_deg"])
        bpy.context.view_layer.update()
        # The reference captures an ascending rocket alongside the lightning mast.
        for obj in set(bpy.context.scene.objects)-pad_objects:
            if obj.type in {"MESH","EMPTY"} and obj.parent is None:
                obj.location.z += 52
        bpy.context.view_layer.update()
        photos = {"photo":((4,0,55),(8,220,3),span,69)}
    else:
        # The supplied image shows the rollout assembly before it reached the pad.
        for obj in stationary:
            if mlp_parent(obj) is None:
                obj.hide_render = True
        photos = {"photo":((-4,0,26),(-13,-137,-6),span,75)}
    L.render4(sub,photos,pixels=480,samples=8)
    if hits or ascent:
        raise RuntimeError(f"Unresolved collision for {name}: {len(hits)} sweep samples, ascent {ascent}")


def mlp_parent(obj):
    while obj.parent:
        obj = obj.parent
        if obj.name == "mobile_launch_platform":
            return obj
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("pad", choices=BUILD, nargs="?")
    parser.add_argument("--verify",type=Path)
    parser.add_argument("--check-only",action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    stop = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
    for name in [args.pad] if args.pad else BUILD:
        if stop.exists():
            print("STOP present; no new pad step started.")
            break
        spec = PADS[name]
        path = L.ASSETS / spec["file"]
        if not args.check_only:
            legacy_names = {
                "xichang_lc2": ["Xichang_LC2","attach_vehicle","tower","crew_access_arm"],
                "jiuquan_crewed": [name,"attach_vehicle","fixed_service_tower","mobile_launch_platform",
                                    *(f"service_platform_{i}" for i in range(5))],
                "wenchang_cz5": [name,"attach_vehicle","fixed_service_tower","mobile_launch_platform",
                                  *(f"service_platform_{i}" for i in range(5)),
                                  *(f"lightning_mast_{i}" for i in range(4))],
            }
            old = L.nodes(path,legacy_names[name]) if path.exists() else {}
            if path.exists() and len(old) != len(legacy_names[name]):
                raise ValueError(f"{name}: missing compatibility nodes before export")
            L.reset()
            actions, dimensions, estimates = BUILD[name](palette(),spec)
            lower, upper = spec["box"]
            envelope = [b-a for a,b in zip(lower,upper)]
            legacy_envelope = envelope.copy()
            if "legacy_height" in spec:
                legacy_envelope[1] = spec["legacy_height"]
            L.export(path, asset=spec["title"], references=spec["references"],
                     reference_dimensions_m={"scene_ground_y":lower[1],
                                             "attach_vehicle_y":0,
                                             "legacy_envelope_xyz":legacy_envelope,
                                             "model_envelope_xyz":envelope,
                                             **dimensions},
                     articulation=actions, notes=estimates, photo_reference=spec["photo"],
                     axis_convention="glTF +Y up. Original vehicle datum and scene orientation; geographic azimuth unverified.")
            L.compare(old,path)
        if args.verify and not stop.exists():
            actions = json.loads(path.with_suffix(".SOURCE.json").read_text(encoding="utf8"))["articulation"]
            verify(name,path,spec,actions,args.verify)


if __name__ == "__main__":
    main()



