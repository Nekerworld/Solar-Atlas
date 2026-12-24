"""Build the two B3 ground assets. Add -- --review <temp folder> to reimport and render."""
import json
from math import atan2, cos, degrees, radians, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


P7_GROUND, P7_APRON = -3.35, -1.3
OM_GROUND, OM_GRASS, OM_DECK = -1.45, -1.29, -1.03
VEHICLES = {
    "peenemunde_p7": "library/early_missions/v2_exterior.glb",
    "omelek": "launchers/hangar/falcon_1.glb",
}


def box(n, m, x, y, z):
    sides = (x, y, z)
    L.plate(n, m, tuple((a+b)/2 for a, b in sides), tuple(b-a for a, b in sides))


def materials(spec):
    return {name: L.pbr(name, color, metal, rough)
            for name, color, metal, rough in spec}


def terrain(n, grass, edge, rect, outer, top, ground, taper):
    # Start at the apron perimeter, leaving its interior available for real recesses.
    xmin, xmax, ymin, ymax = rect
    angles = sorted({i*tau/48 for i in range(48)} |
                    {atan2(y, x) % tau for x in (xmin, xmax) for y in (ymin, ymax)})
    rings = [[], [], [], []]
    for a in angles:
        x, y = cos(a), sin(a)
        inner = min(abs((xmax if x > 0 else xmin)/max(abs(x), 1e-8)),
                    abs((ymax if y > 0 else ymin)/max(abs(y), 1e-8)))
        ox, oy = outer(a)
        rings[0].append((x*inner, y*inner, top))
        rings[1].append((x*inner*.36+ox*.64, y*inner*.36+oy*.64, top))
        rings[2].append((ox*taper, oy*taper, top))
        rings[3].append((ox, oy, ground))
    for k, (near, far) in enumerate(zip(rings, rings[1:])):
        for i in range(len(angles)):
            j = (i+1) % len(angles)
            mat = edge if k == 2 else grass[(i//4+k+i//13) % len(grass)]
            L.mesh(n, mat, [near[i], far[i], far[j], near[j]], [(0, 1, 2, 3)])


def frame(n, metal, levels, width):
    # Levels carry (centre X, centre Y, height, half-width X, half-width Y).
    corners = [[(x+i*w, y+j*d, z) for i, j in ((1,1),(-1,1),(-1,-1),(1,-1))]
               for x, y, z, w, d in levels]
    for k, layer in enumerate(corners):
        for i, a in enumerate(layer):
            j = (i+1) % 4
            L.beam(n, metal, a, layer[j], width*.72)
            if k:
                below = corners[k-1]
                L.beam(n, metal, below[i], a, width)
                L.beam(n, metal, below[j] if (k+i)%2 else below[i],
                       a if (k+i)%2 else layer[j], width*.55)


def railing(n, m, a, b, bays, height):
    a, b = Vector(a), Vector(b)
    up = Vector((0, 0, height))
    for i in range(bays+1):
        p = a.lerp(b, i/bays)
        L.beam(n, m, p, p+up, .037)
    for h in (.5, 1):
        L.beam(n, m, a+up*h, b+up*h, .035)


def ladder(n, m, start, end, rungs, width, gauge, normal=(0, 1, 0)):
    a, b = Vector(start), Vector(end)
    side = Vector(normal)*width/2
    for s in (-1, 1):
        L.beam(n, m, a+s*side, b+s*side, gauge)
    for i in range(1, rungs+1):
        p = a.lerp(b, i/(rungs+1))
        L.beam(n, m, p-side, p+side, gauge*.62)


def p7_earth(root, m):
    n = L.node("earthworks", parent=root)
    terrain(n, (m["grass"], m["heather"], m["moss"]), m["soil"],
            (-29, 29, -35, 46),
            lambda a: ((70+2*cos(3*a))*cos(a), (88+2*sin(4*a))*sin(a)),
            P7_APRON-.012, P7_GROUND, .974)
    # The ring opens towards the paved approach. Uneven crest and shoulder follow the aerial silhouette.
    profiles = [(32, 46, -.038), (37, 53, 3.1), (43, 63, 10.3),
                (47, 68, 11.9), (50, 71, 7.8), (52, 75, -.041)]
    steps = 47
    rng = Random(1942)
    irregular = [rng.uniform(-.8, .8) for _ in range(steps+1)]
    arcs = []
    for rx, ry, h in profiles:
        arc = []
        for i, variation in enumerate(irregular):
            a = -1.39+(tau-.39)*i/steps
            end_fade = min(1, i/2.7, (steps-i)/2.7)
            arc.append(((rx+variation)*cos(a)-1, (ry+variation)*sin(a)+7,
                        P7_APRON+h*end_fade+(.27*sin(3*a)+variation*.3)*h/12))
        arcs.append(arc)
    for j, (inner, outer) in enumerate(zip(arcs, arcs[1:])):
        for i in range(steps):
            palette = [m["grass"], m["moss"], m["moss"], m["heather"]]
            mat = palette[(i//4+2*j+i//10) % len(palette)]
            L.mesh(n, mat, [inner[i], outer[i], outer[i+1], inner[i+1]], [(0,1,2,3)])
    box(n, m["road"], (-4.9, 4.9), (-75, -34.98), (P7_GROUND, P7_APRON+.025))


def p7_apron(root, m):
    n = L.node("test_apron", parent=root)
    # Paved surface partitions trace the sides and ends of the open watercourse.
    for x0, x1, y0, y1 in ((-29,29,-35,9),(-29,-13,9,36),(-7,29,9,36),(-29,29,36,46)):
        nx, ny = round((x1-x0)/8), round((y1-y0)/8)
        for i in range(nx):
            for j in range(ny):
                a, b = x0+(x1-x0)*i/nx, y0+(y1-y0)*j/ny
                c, d = x0+(x1-x0)*(i+1)/nx, y0+(y1-y0)*(j+1)/ny
                box(n, m["joint"], (a,c), (b,d), (P7_GROUND, P7_APRON-.036))
                box(n, m["concrete_alt"] if (i+2*j)%5==0 else m["concrete"],
                    (a+.016,c-.016), (b+.016,d-.016), (P7_APRON-.036, P7_APRON))
    floor = L.node("flume", parent=root)
    # Sloping ends under the open surface and opaque banks down to runtime grade.
    for y0, y1, y2, y3 in ((9, 9.5, 13.5, 14), (36, 35.5, 32.5, 32)):
        verts = [(x,y,z) for x in (-12.98,-7.02)
                 for y,z in ((y0,P7_GROUND),(y1,P7_APRON-.027),
                             (y2,P7_GROUND+.13),(y3,P7_GROUND))]
        L.mesh(floor, m["wet_concrete"], verts, [(0,1,2,3),(7,6,5,4),
               (1,5,6,2),(0,4,5,1),(2,6,7,3),(0,3,7,4)])
    for x in (-12.98,-7.17):
        box(floor, m["wet_concrete"], (x,x+.15), (9.5,35.5), (P7_GROUND,P7_APRON-.035))
    box(floor, m["wet_concrete"], (-12.82,-7.18), (13.55,32.5), (P7_GROUND,P7_GROUND+.11))
    water = P7_GROUND+.26
    L.mesh(floor, m["water"], [(-12.83,13.11,water),(-7.17,13.11,water),
                              (-7.17,32.68,water),(-12.83,32.68,water)], [(0,1,2,3)])
    for k in range(16):
        x = -12.65+(k%7)*.83
        y = 14.1+k*1.1
        L.mesh(floor, m["water_light"], [(x,y,water+.003),(x+.11,y,water+.003),
               (x+.18,y+.65,water+.003),(x+.07,y+.56,water+.003)], [(0,1,2,3)])


def p7_mount(root, m):
    n = L.node("launch_mount", parent=root)
    # The display model's lowest fin vertex lies 0.19 m below its origin.
    L.lathe(n, m["iron"], [(1.49,P7_APRON),(1.58,-1.17),(1.16,-.67),
                           (.86,-.32),(.70,-.32),(.67,-.90),(.89,P7_APRON),
                           (1.49,P7_APRON)], 32)
    L.lathe(n, m["wear"], [(1.53,-1.11),(1.49,-1.06),(1.37,-1.06),
                           (1.37,-1.11),(1.53,-1.11)], 32)
    for k in range(12):
        a = k*tau/12
        L.beam(n, m["iron"], (1.44*cos(a),1.44*sin(a),-1.05),
               (.83*cos(a),.83*sin(a),-.34), .10, .12)
    for k in range(4):
        a = k*tau/4
        L.plate(n, m["iron"], (.85*cos(a),.85*sin(a),-.292), (.43,.16,.125), a)
        L.plate(n, m["wear"], (.671*cos(a),.671*sin(a),-.228), (.15,.16,.046), a)


def p7_work_tower(root, m):
    n = L.node("tower", (2.84, 0, P7_APRON), root)
    heights = [P7_APRON, .35, 2.13, 3.9, 5.73, 7.54, 9.37, 11.29, 12.68]
    frame(n, m["steel"], [(2.84, 0, z, .98-.33*t, 1.02-.39*t)
                          for t,z in ((i/(len(heights)-1),z) for i,z in enumerate(heights))], .102)
    for y in (-.93,.93):
        box(n, m["concrete_alt"], (1.68,2.16), (y-.2,y+.2), (P7_APRON,P7_APRON+.16))
        box(n, m["concrete_alt"], (3.62,4.10), (y-.2,y+.2), (P7_APRON,P7_APRON+.16))
    for z, depth in ((3.9,1.68),(7.54,1.55),(12.68,1.83)):
        L.plate(n, m["deck"], (2.84,0,z+.045), (1.51,depth,.09))
        for side in (-1,1):
            railing(n,m["steel"],(2.12,side*depth/2,z+.09),(3.61,side*depth/2,z+.09),3,.86)
    ladder(n, m["steel"], (3.9,.53,P7_APRON+.05), (3.51,.53,13.55), 43, .42, .053)
    # The long incline in the period view is opposite the slender work tower.
    stair = L.node("inclined_ladder", parent=root)
    a, b = Vector((-7.1,-.86,P7_APRON+.02)), Vector((-1.15,-.67,12.34))
    ladder(stair, m["steel"], a, b, 43, .74, .081, (.77,.64,0))
    for s in (-1,1):
        foot = (a.x-.36,a.y+.34*s,a.z)
        L.beam(stair,m["steel"],foot,(-3.24,a.y+.34*s,5.8),.077)
    pivot = (1.91,0,12.73)
    arm = L.node("service_arm_0", pivot, n)
    L.plate(arm,m["deck"],(1.19,0,12.73),(1.44,.61,.10))
    for y in (-.289,.289):
        railing(arm,m["steel"],(.49,y,12.78),(1.76,y,12.78),3,.82)
    L.beam(n,m["steel"],(1.91,0,12.52),(2.59,0,12.48),.15)
    L.cylinder(n,m["wear"],.115,12.61,12.89,12,xy=pivot[:2])
    return pivot


def p7_mobile(root, m):
    rails = L.node("test_tower_rails", parent=root)
    for x in (-14.20,-5.80):
        box(rails,m["iron"],(x-.065,x+.065),(5.1,46.7),(P7_APRON+.08,P7_APRON+.16))
        for i in range(29):
            y = 5.45+i*1.46
            L.plate(rails,m["wood"],(x,y,P7_APRON+.037),(.86,.37,.073))
    pivot = (-10,16.3,P7_APRON+.159)
    n = L.node("mst", pivot, root)
    for s in (-1,1):
        x = -10+s*4.2
        L.plate(n,m["iron"],(x,16.3,-.29),(1.19,4.0,.44))
        for y in (15.0,17.6):
            L.tube(n,m["wear"],(x-.23,y,-.88),(x+.23,y,-.88),.26,12)
        L.beam(n,m["steel"],(x,14.39,-.21),(-10+s*2.17,14.56,3.35),.195)
        L.beam(n,m["steel"],(x,18.21,-.21),(-10+s*2.17,18.04,3.35),.195)
    L.plate(n,m["deck"],(-10,16.3,-.19),(8.92,3.25,.22))
    zlist = [.0,2.25,4.55,6.85,9.1,11.35,13.60,15.0]
    frame(n,m["steel"],[(-10,16.3,z,1.95 if z<11 else 1.73,1.72) for z in zlist],.165)
    for z in (3.3,7.92,12.9):
        L.plate(n,m["deck"],(-10,17.72,z),(4.42,1.28,.145))
        railing(n,m["steel"],(-12.20,18.32,z+.074),(-7.8,18.32,z+.074),4,.86)
    for x in (-12.03,-7.97):
        L.plate(n,m["sheet"],(x,16.32,9.69),(.075,3.48,3.22))
    L.plate(n,m["sheet"],(-10,17.99,9.69),(3.99,.075,3.22))
    L.plate(n,m["roof"],(-10,16.32,15.03),(4.03,3.93,.22))
    ladder(n,m["steel"],(-12.28,17.25,-.04),(-12.28,17.25,14.55),43,.48,.057)
    return pivot


def build_p7():
    L.reset()
    m = materials([
        ("grass","777a48",0,.96),("moss","7b7e4d",0,.97),("heather","77764a",0,.96),
        ("soil","7b7054",0,.99),("concrete","ada595",0,.88),("concrete_alt","b5ac9b",0,.87),
        ("joint","8e887d",0,.95),("road","98907e",0,.96),("wet_concrete","645949",0,.87),
        ("water","567875",.21,.29),("water_light","698b83",.18,.32),("steel","53574e",.55,.52),
        ("deck","424740",.46,.71),("iron","504e43",.59,.55),("wear","757568",.68,.49),
        ("wood","675b49",0,.95),("sheet","757865",.3,.69),("roof","9b9781",.24,.72),
        ("brick","906b55",0,.91),("window","464c41",.18,.52),
    ])
    n = L.node("peenemunde_p7")
    L.node("attach_vehicle", parent=n)
    p7_earth(n,m)
    p7_apron(n,m)
    p7_mount(n,m)
    arm = p7_work_tower(n,m)
    mst = p7_mobile(n,m)
    buildings = L.node("apron_buildings",parent=n)
    box(buildings,m["brick"],(24,40),(-32,-21),(P7_APRON,4.15))
    for y0,y1,angle in ((-32.3,-26.5,.20),(-26.5,-20.7,-.20)):
        roof = [(x,y,z) for x in (23.65,40.35) for y,z in
                ((y0,4.05 if angle>0 else 5.22),(y1,5.22 if angle>0 else 4.05))]
        L.mesh(buildings,m["roof"],roof,[(0,2,3,1)])
    for x in (26.3,29.6,34.4,37.8):
        box(buildings,m["window"],(x-.47,x+.47),(-32.027,-32.0),(1.26,2.53))
    box(buildings,m["concrete_alt"],(18.0,22.8),(25.1,29.2),(P7_APRON,.73))
    box(buildings,m["roof"],(17.86,22.94),(24.96,29.34),(.73,.91))
    L.export(L.ASSETS/"ground/peenemunde_p7.glb", asset="Peenemünde Prüfstand VII · October 1942",
             references=["https://museum-peenemuende.de/zeitreise/raumfahrt/",
                         "https://commons.wikimedia.org/wiki/File:Peenem%C3%BCnde_aerial_reconnaissance_photo_June_23%2C_1943_%28IWM_C_4782%29.jpg",
                         "https://commons.wikimedia.org/wiki/File:Peenem%C3%BCnde_Raketenpr%C3%BCfstand_VII.jpg",
                         "https://www.vergessener-beton.de/kriegsschauplaetze/deutschland/80-peenemuende/165-pruefstand-vii-heeresversuchsanstalt-peenemuende-2011.html"],
             supplied_reference="v2.jpg: aerials, museum model and near-ground launch photograph",
             reference_dimensions_m=dict(earthwork_major_axis=150, earthwork_minor_axis=104,
                                         apron_y=P7_APRON,
                                         work_tower_height_above_apron=14.85,
                                         mount_diameter=3.16, flume_footprint=[6,27]),
             articulation={
                 "service_arm_0": dict(pivot_gltf_m=[arm[0],arm[2],-arm[1]], axis=[0,1,0],
                                       deployed_deg=0, retracted_deg=86),
                 "mst": dict(pivot_gltf_m=[mst[0],mst[2],-mst[1]], axis=[0,0,-1],
                             deployed_m=0, parked_m=21),
             },
             ground_y_m=P7_GROUND, apron_y_m=P7_APRON, vehicle=VEHICLES["peenemunde_p7"],
             notes={
                 "confirmed": "Elliptical earthwork, central concrete, separate water flume, rolling "
                              "tower, slender tapered work tower and long inclined ladder.",
                 "terrain_estimate": "추정: crest height/profile, entrance and local concrete subdivision; "
                                     "photo angles are approximate and true bearing is unverified.",
                 "flume_estimate": "추정: open flume dimensions, water level, lining colour and ramp section "
                                   "are scene geometry. The trough is beside the launch position.",
                 "work_tower_estimate": "추정: structure colour, landing count below the clearly visible "
                                        "upper platform, bridge motion and hinge, and ladder foot position.",
                 "mast_and_mount_estimate": "추정: track travel, wheel gauge, enclosure panels, colours, "
                                            "and the conical launch table's ribbing and display-model seats.",
                 "building_estimate": "추정: ancillary building sizes, roof pitches and paint; partial "
                                      "site within 100 m, based on the model and reconnaissance views.",
             })


def om_mount(root,m):
    n = L.node("launch_mount",parent=root)
    for a in (tau/8,3*tau/8,5*tau/8,7*tau/8):
        x,y=cos(a),sin(a)
        L.plate(n,m["base"],(1.21*x,1.21*y,OM_DECK+.085),(.51,.32,.17),a)
        L.beam(n,m["white"],(1.21*x,1.21*y,OM_DECK+.14),(.84*x,.84*y,-.115),.15)
    L.lathe(n,m["base"],[(.95,-.19),(.95,-.08),(.895,-.023),(.822,-.003),
                         (.752,-.003),(.752,-.115),(.817,-.19),(.95,-.19)],32)
    L.plate(n,m["char"],(0,0,OM_DECK+.013),(2.48,2.11,.023),.115)


def om_strongback(root,m):
    pivot=(2.06,0,-.30)
    foot=L.node("erector_base",parent=root)
    for y in (-.95,.95):
        L.plate(foot,m["base"],(2.25,y,-.82),(1.96,.34,.42))
        L.plate(foot,m["base"],(2.06,y,-.46),(.47,.31,.34))
    n=L.node("strongback",pivot,root)
    L.tube(n,m["base"],(2.06,-1.07,-.30),(2.06,1.07,-.30),.18,16)
    levels=[(2.14,0,-.30,.53,.72),(2.12,0,1.60,.52,.68),(1.99,0,4.2,.46,.58),
            (1.83,0,6.76,.39,.48),(1.72,0,9.4,.34,.42),(1.62,0,12.0,.30,.35),
            (1.55,0,14.59,.255,.31),(1.56,0,16.97,.22,.25)]
    frame(n,m["white"],levels,.088)
    ladder(n,m["worn_white"],(2.64,.25,.13),(1.85,.25,16.55),48,.33,.038)
    arms=[]
    for i,(x,z,width) in enumerate(((1.37,4.19,.42),(1.18,14.61,.37))):
        pivot_arm=(x,0,z)
        a=L.node(f"service_arm_{i}",pivot_arm,n)
        for s in (-1,1):
            L.beam(a,m["white"],(x+.013,s*width,z),(.90,s*width,z),.074)
            L.plate(a,m["cap"],(.924,s*width,z),(.087,.108,.10))
        L.beam(a,m["white"],(x,-width,z),(x,width,z),.080)
        L.tube(n,m["base"],(x,-width,z),(x,width,z),.061,12)
        for side in (-1,1):
            L.beam(n,m["white"],(x,side*width,z),(x+.29,side*width,z-.135),.080)
        arms.append(pivot_arm)
    return pivot,arms


def om_fixed_tower(root,m):
    n=L.node("tower",(4.75,3.83,OM_DECK),root)
    heights=[OM_DECK,1.5,4.0,6.5,9,11.5,14,16.5,18.4]
    frame(n,m["mast"],[(4.75,3.83,z,.38-.17*i/8,.39-.17*i/8)
                       for i,z in enumerate(heights)],.052)
    for k,z in enumerate((7.1,11.4,16.2)):
        # Dark hanging loops seen at night. The inner ends stop outside the vehicle envelope.
        points=[Vector((4.42,3.70,z)),Vector((3.33,2.9,z-.73)),
                Vector((2.6,1.8,z-.67)),Vector((1.33,.91,z+.12))]
        for a,b in zip(points,points[1:]):
            for j in range(3):
                L.tube(n,m["cable"],a.lerp(b,j/3),a.lerp(b,(j+1)/3),.025+k*.004,6)
    L.plate(n,m["base"],(4.75,3.83,OM_DECK+.10),(1.29,1.20,.20))


def container(n,m,x,y,length,paint,grade):
    top=grade+2.57
    box(n,m[paint],(x,x+length),(y,y+2.44),(grade+.07,top))
    for s in (0,1):
        side=y+s*2.44
        for i in range(round((length-.3)/.31)):
            d=x+.22+i*.31
            L.plate(n,m[paint],(d,side,grade+1.30),(.105,.091,2.20))
        for z in (grade+.15,top-.065):
            L.plate(n,m["base"],(x+length/2,side,z),(length+.045,.106,.125))
    for s in (0,1):
        for t in (0,1):
            L.plate(n,m["base"],(x+s*length,y+t*2.44,grade+1.30),(.136,.135,2.54))
    box(n,m["cap"],(x+length,x+length+.03),(y+1.195,y+1.243),(grade+.24,top-.14))
    for offset in (.64,1.79):
        L.cylinder(n,m["worn_white"],.028,grade+.25,top-.16,8,xy=(x+length+.047,y+offset))


def tent(n,m,x,y,grade):
    span,length,wall,peak=8.7,16.7,3.20,5.28
    y0,y1=y-span/2,y+span/2
    for j in range(8):
        a,b=x-length*j/8,x-length*(j+1)/8
        mat=m["canvas"] if j%3 else m["canvas_seam"]
        for s,edge in enumerate((y0,y1)):
            roof=[(a,edge,grade+wall),(b,edge,grade+wall),
                  (b,y,grade+peak),(a,y,grade+peak)]
            wall_face=[(a,edge,grade+.04),(b,edge,grade+.04),roof[1],roof[0]]
            faces=[(3,2,1,0)] if s==0 else [(0,1,2,3)]
            L.mesh(n,mat,roof,[(3,2,1,0)] if s==0 else [(0,1,2,3)])
            L.mesh(n,mat,wall_face,faces)
        for edge in (y0,y1):
            L.beam(n,m["worn_white"],(a,edge,grade+.05),(a,edge,grade+wall),.054)
            L.beam(n,m["worn_white"],(a,edge,grade+wall),(a,y,grade+peak),.045)
    for end in (x,x-length):
        L.mesh(n,m["canvas"],[(end,y0,grade+wall),(end,y1,grade+wall),
                              (end,y,grade+peak)],[(0,1,2)] if end==x else [(2,1,0)])
    box(n,m["canvas"],(x-length,x-length+.05),(y0,y1),(grade+.03,grade+wall-.01))
    for side in (-1,1):
        e=y+side*span/2
        box(n,m["canvas_seam"],(x-.04,x),tuple(sorted((e,y+side*2.26))),
            (grade+.05,grade+wall-.012))
    box(n,m["canvas_dark"],(x-1.12,x-1.10),(y-2.26,y+2.26),(grade+.05,grade+wall))


def palm(n,m,rng,x,y,h):
    lean=Vector((rng.uniform(-.85,.85),rng.uniform(-.85,.85),0))
    base=Vector((x,y,OM_GRASS-.008))
    rings=[]
    for i in range(6):
        t=i/5
        p=base+lean*t*t+Vector((0,0,h*t))
        r=(.24-.12*t)*(1+.40*(1-t)**9)
        rings.extend([p+Vector((r*cos(k*tau/7),r*sin(k*tau/7),0)) for k in range(7)])
    for i in range(5):
        L.mesh(n,m["bark_light" if i%3==1 else "bark"],rings,
               [(i*7+k,i*7+(k+1)%7,(i+1)*7+(k+1)%7,(i+1)*7+k) for k in range(7)])
    crown=base+lean+Vector((0,0,h))
    phase=rng.uniform(0,tau)
    for k in range(9):
        a=k*tau/9+phase+rng.uniform(-.21,.21)
        u,v=Vector((cos(a),sin(a),0)),Vector((-sin(a),cos(a),0))
        length=rng.uniform(2.35,3.55)
        up=rng.uniform(.69,1.45)
        points=[crown, crown+u*.27*length+Vector((0,0,up)),
                crown+u*.60*length+Vector((0,0,up*.72)),
                crown+u*.87*length+Vector((0,0,up*.16)),
                crown+u*length+Vector((0,0,-up*.47))]
        for side in (-1,1):
            widths=[0,.34,.45,.23,0]
            edge=[p+side*w*v-Vector((0,0,w*.52)) for p,w in zip(points,widths)]
            faces=[(0,1,6),(1,2,7,6),(2,3,8,7),(3,4,8)]
            L.mesh(n,m["leaf_sun" if (k+side)%3==0 else "leaf"],points+edge,
                   faces if side>0 else [face[::-1] for face in faces])


def om_shore(a):
    # An oblique coastal segment. Fade the perimeter down to surrounding grade.
    profile=[(0,42),(35,39),(70,47),(100,64),(130,73),(160,39),(195,42),
             (225,30),(265,46),(290,65),(322,58),(360,42)]
    angle=degrees(a)
    for (start,r0),(end,r1) in zip(profile,profile[1:]):
        if start<=angle<=end:
            radius=r0+(r1-r0)*(angle-start)/(end-start)+.94*sin(7*a)
            return radius*cos(a),radius*sin(a)
    raise ValueError(angle)


def build_omelek():
    L.reset()
    m=materials([
        ("grass","62703c",0,.96),("grass_warm","65723e",0,.95),("grass_shade","5f6c3a",0,.97),
        ("coral","c4bda2",0,.96),("apron","b1ada0",0,.86),("apron_alt","a6a698",0,.89),
        ("joint","868579",0,.91),("track","a09b82",0,.95),("base","616b68",.49,.62),
        ("white","dad9cb",.28,.56),("worn_white","b8bcb1",.43,.63),("cap","484f4a",.41,.69),
        ("mast","8b9084",.46,.58),("cable","62625a",.13,.78),("char","726c5b",0,.99),
        ("canvas","d8d5c0",0,.84),("canvas_seam","c8c6b3",0,.88),("canvas_dark","52544a",0,.95),
        ("ivory","cbccbd",.1,.76),("bluegray","747f83",.37,.7),("olive","737a63",.24,.74),
        ("bark","807258",0,.96),("bark_light","98846a",0,.94),("leaf","46552c",0,.82),
        ("leaf_sun","606c35",0,.81),
    ])
    n=L.node("omelek")
    L.node("attach_vehicle",parent=n)
    site=L.node("grass_apron",parent=n)
    rect=(-14,15,-15,17)
    terrain(site,(m["grass"],m["grass_warm"],m["grass_shade"]),m["coral"],rect,
            om_shore,OM_GRASS,OM_GROUND,.934)
    box(site,m["grass"],(-14,15),(-15,17),(OM_GROUND,OM_GRASS))
    box(site,m["track"],(4.3,8.7),(-48,-11.9),(OM_GRASS-.02,OM_GRASS+.032))
    box(site,m["track"],(-4.4,5.4),(-26.6,-22.57),(OM_GRASS-.02,OM_GRASS+.035))
    deck=L.node("pad",parent=n)
    box(deck,m["joint"],(-8.25,10),(-12,9.3),(OM_GROUND,OM_DECK-.024))
    for i,(x0,x1) in enumerate(((-8.25,-3.02),(-3.02,3.56),(3.56,10.0))):
        for j,(y0,y1) in enumerate(((-12,-5.6),(-5.6,3.8),(3.8,9.3))):
            box(deck,m["apron_alt"] if (i+j*2)%4==0 else m["apron"],(x0+.017,x1-.017),
                (y0+.017,y1-.017),(OM_DECK-.024,OM_DECK))
    om_mount(n,m)
    pivot,arms=om_strongback(n,m)
    om_fixed_tower(n,m)
    cargo=L.node("support_yard",parent=n)
    for x,y,s,paint in ((-6,-15.5,6.06,"ivory"),(-13,-15.5,6.06,"bluegray"),
                        (-9.5,-18.8,6.06,"olive")):
        container(cargo,m,x,y,s,paint,OM_GRASS)
    tent(cargo,m,-13.2,-3.6,OM_GRASS)
    grove=L.node("palms",parent=n)
    rng=Random(2008)
    for x,y,h in ((-15,9,6.3),(-20,12.4,8.0),(-25,15,7.8),(-28,10.1,6.5),
                  (-32,4.6,7.1),(-32,-11.5,8.8),(-35,-14.8,6.9),(12,12.8,7.7),
                  (17,15.5,7.1),(21,11.2,6.2)):
        palm(grove,m,rng,x,y,h)
    L.export(L.ASSETS/"ground/omelek.glb",asset="Omelek Island · Falcon 1 Flight 4",
             references=["https://spacex.explorist.io/documents/2008-09-flight-4-launch-updates",
                         "https://commons.wikimedia.org/wiki/File:Falcon_1_Flight_4_launch.jpg",
                         "https://spaceflightnow.com/falcon/f1/prelaunch.html"],
             supplied_reference="omelek_misc.jpg (launch and oblique aerial); mahia_omelek.jpg "
                                "(Falcon 1 night close-up and webcast at lower centre/right)",
             reference_dimensions_m=dict(pad=[18.25,21.3], deck_y=OM_DECK, grass_y=OM_GRASS,
                                         strongback_top_y=16.97, tent=[16.7,8.7,5.28]),
             articulation={
                 "strongback":dict(pivot_gltf_m=[pivot[0],pivot[2],-pivot[1]],axis=[0,0,-1],
                                   upright_deg=0, launch_clear_deg=14, horizontal_deg=88),
                 **{f"service_arm_{i}":dict(pivot_gltf_m=[p[0],p[2],-p[1]],axis=[0,0,-1],
                                            deployed_deg=0,retracted_deg=83,parent="strongback")
                    for i,p in enumerate(arms)},
             },
             ground_y_m=OM_GROUND, vehicle=VEHICLES["omelek"],
             notes={
                 "confirmed": "Small light concrete apron in tropical grass; tapered off-white lattice "
                              "erector, separate slender mast, cables, fabric shelter and containers.",
                 "erector_estimate": "추정: member widths, back face bracing, lower hinge and angles "
                                     "including the display launch-clear tilt and folded position.",
                 "arm_and_mast_estimate": "추정: number and elevations of physical service forks, "
                                          "latches and swing angles; photographs show cable attachment "
                                          "zones but do not show their hardware or full cable paths.",
                 "pad_estimate": "추정: mounting ring, support feet, apron dimensions/joints and sight-line "
                                 "orientation, container count/paint, tent size and exact palm locations. "
                                 "Only the immediate pad clearing is represented.",
             })


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return sorted(set(bpy.context.scene.objects)-before,key=lambda obj: obj.name)


def geometry(objects):
    points,faces=[],[]
    for obj in objects:
        if obj.type=="MESH":
            obj.data.calc_loop_triangles()
            faces.extend(tuple(i+len(points) for i in t.vertices) for t in obj.data.loop_triangles)
            points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points,faces


def tree(data,rise=0):
    points,faces=data
    offset=Vector((0,0,rise))
    return BVHTree.FromPolygons([p+offset for p in points],faces,all_triangles=True)


def section(data,height):
    points,faces=data
    lines=[]
    for face in faces:
        a,b,c=(points[i] for i in face)
        hits=[p.lerp(q,(height-p.z)/(q.z-p.z)) for p,q in ((a,b),(b,c),(c,a))
              if min(p.z,q.z)<=height<max(p.z,q.z)]
        if len(hits)==2:
            lines.append((hits[0].xy,hits[1].xy))
    return lines


def clearance(pad,rocket,z):
    nearby=[(a,b) for a,b in section(pad,z) if min(a.length,b.length)<10]
    rays=section(rocket,z)
    assert nearby and rays, z
    # The whole-mesh BVH check is responsible for crossing segments.
    def distance_to_segment(p,a,b):
        d=b-a
        t=(p-a).dot(d)/d.length_squared if d.length_squared>1e-15 else 0
        return (p-a-d*max(0,min(1,t))).length
    return round(min(min(distance_to_segment(a,c,d),distance_to_segment(b,c,d),
                         distance_to_segment(c,a,b),distance_to_segment(d,a,b))
                     for a,b in rays for c,d in nearby),4)


def review(key,folder,angles,heights):
    L.reset()
    path=L.ASSETS/"ground"/f"{key}.glb"
    site=load(path)
    rocket=load(L.ASSETS/VEHICLES[key])
    origin=next(o for o in site if o.name=="attach_vehicle")
    assert origin.matrix_world.translation.length < 1e-6
    assert all(o.matrix_world.translation.length<1e-6 for o in rocket if o.parent is None)
    pad,vehicle=geometry(site),geometry(rocket)
    ground=P7_GROUND if key=="peenemunde_p7" else OM_GROUND
    assert abs(min(p.z for p in pad[0])-ground)<1e-5
    assert max(p.xy.length for p in pad[0])<100
    assert 5000<=len(pad[1])<=12000,len(pad[1])
    assert not tree(pad).overlap(tree(vehicle)), "Static pad and vehicle intersect"
    print("CHECK",key,"triangles",len(pad[1]),"ground",ground,
          "radius",round(max(p.xy.length for p in pad[0]),3),"height",round(max(p.z for p in vehicle[0]),3))
    print("CHECK",key,"sections",[(z,clearance(pad,vehicle,z)) for z in heights])
    rest = {name:bpy.data.objects[name].matrix_basis.copy() for name,_,_ in angles[-1]}
    erector_parts = (bpy.data.objects["strongback"].children_recursive if key=="omelek" else [])

    def set_pose(pose):
        for name,axis,value in pose:
            obj=bpy.data.objects[name]
            change = (Matrix.Translation((0,value,0)) if axis=="rail" else
                      Matrix.Rotation(radians(value),4,axis))
            obj.matrix_basis=rest[name] @ change
        bpy.context.view_layer.update()

    for pose in angles:
        set_pose(pose)
        if tree(geometry(site)).overlap(tree(vehicle)):
            raise AssertionError(f"{key}: vehicle intersection at {pose}")
        if erector_parts:
            assert min(p.z for p in geometry(erector_parts)[0])>OM_DECK, pose
    if key=="omelek":
        set_pose([("service_arm_0","Y",83),("service_arm_1","Y",83),("strongback","Y",14)])
    pad_tree=tree(geometry(site))
    for z in (.025,.1,.5,1,2,4,8,12,16,24):
        assert not pad_tree.overlap(tree(vehicle,z)), (key,z)
    set_pose([(name,axis,0) for name,axis,_ in angles[-1]])
    print("CHECK",key,"articulation poses",len(angles),"and ascent samples",10)
    target=folder/key
    target.mkdir(exist_ok=True,parents=True)
    slices=[dict(height=z, vehicle=[[list(a),list(b)] for a,b in section(vehicle,z)],
                 pad=[[list(a),list(b)] for a,b in section(pad,z) if min(a.length,b.length)<7])
            for z in heights]
    (target/"sections.json").write_text(json.dumps(slices),encoding="utf8")
    matte=L.node("review_ground")
    color="777951" if key=="peenemunde_p7" else "658f90"
    L.plate(matte,L.pbr("review_matte",color,rough=.92),(0,0,ground-.06),(600,600,.11))
    if key=="peenemunde_p7":
        views={
            "aerial":((0,5,0),(31,-26,120),178),
            "front":((-.75,0,7.25),(-2,-35,3.4),21.4),
            "side":((0,3,7.8),(23,-6,6.5),25),
            "apron":((-.8,11,2.1),(-50,-78,49),83),
            "mount":((0,0,-.22),(3,-6,2.0),5.8),
        }
    else:
        views={
            "aerial":((-1,-2,0),(-15,-54,94),114),
            "front":((-.3,0,9.8),(48,29,4.0),29),
            "side":((0,0,9),(57,10,5),32),
            "apron":((-6,-4,3.8),(-43,-56,19),58),
            "mount":((.65,0,-.34),(4,-8,2.5),5.9),
        }
    L.render4(target,views,pixels=540,samples=8)


if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--review-only" not in args:
        build_p7()
        build_omelek()
    if "--review" in args:
        folder=Path(args[args.index("--review")+1])
        review("peenemunde_p7",folder,
               [[("service_arm_0","Z",i*86/16),("mst","rail",i*21/16)] for i in range(17)],
               [-.18,.04,1.05,2.4,5.65,9.42,12.75])
        review("omelek",folder,
               [[("service_arm_0","Y",i*83/12),("service_arm_1","Y",i*83/12),("strongback","Y",0)]
                for i in range(13)] +
               [[("service_arm_0","Y",83),("service_arm_1","Y",83),("strongback","Y",i*88/20)]
                for i in range(1,21)],
               [.03,.65,1.15,4.21,8.3,14.61,16.8])
