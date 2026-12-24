"""Build the Rohini RS-1 and Ofeq 1 grounds. Pass --review DIR to inspect both GLBs."""

from math import cos, pi, radians, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


SLV = "sriharikota_slv"
SHAVIT = "palmachim_shavit"
ROCKETS = {SLV: "slv_3", SHAVIT: "shavit"}
GRADE = {SLV: -1.65, SHAVIT: -1.40}
ARMS = (5.4, 12.3, 18.1)
MAST_PIVOT = {SLV: (1.62, 0, -.59), SHAVIT: (1.29, 0, -.43)}
MAST_RETRACTION = {SLV: 78, SHAVIT: 76}
ARM_RETRACTION = 85
MST_TRAVEL = 10


def box(node, material, x0, x1, y0, y1, z0, z1):
    L.plate(node, material, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def prism(node, material, outline, low, high):
    count = len(outline)
    sides = [(i, (i+1) % count, (i+1) % count+count, i+count) for i in range(count)]
    L.mesh(node, material, [(x,y,z) for z in (low,high) for x,y in outline],
           [tuple(reversed(range(count))), tuple(range(count, count*2)), *sides])


def apron(root, palette, grade, tropical):
    ground = L.node("pad_grade", parent=root)
    slab = L.node("concrete_apron", parent=root)
    extent = (30, 22) if tropical else (27, 21)
    x, y = extent
    boundary = [(-x+5,-y), (x-7,-y), (x,-y+5), (x,y-5), (x-4,y),
                (-x+7,y), (-x,y-4), (-x,-y+5)]
    prism(ground, palette["earth"], boundary, grade, grade+.035)
    width, depth = (10.5, 15.5) if tropical else (16, 11)
    top = grade+.15
    seams = [-depth, -7, 0, 7, depth]
    for index, (y0,y1) in enumerate(zip(seams, seams[1:])):
        for x0, x1 in ((-width, -.018), (.018, width)):
            material = palette["concrete"] if index % 2 == 0 else palette["concrete_warm"]
            box(slab, material, x0,x1,y0+.016,y1-.016,grade,top)
    road_end = -19 if tropical else -24
    box(slab, palette["concrete_warm"], road_end,-width,-2.4,2.4,grade,grade+.10)
    return top


def saddle(node, material, radius, inner, low, high, panels, span):
    """Segmented support rim. Local opening clears the imported nozzle bell."""
    for sector in range(panels):
        start = 2*pi*sector/panels-span/2
        angles = [start + span*step/8 for step in range(9)]
        outline = [(radius*cos(t), radius*sin(t)) for t in angles]
        outline += [(inner*cos(t), inner*sin(t)) for t in reversed(angles)]
        prism(node, material, outline, low, high)


def pin(node, material, x, y, z, radius, width):
    L.tube(node, material, (x,y-width/2,z), (x,y+width/2,z), radius, steps=12)


def lattice(node, steel, sections, gauge, open_face=False):
    """Four-corner structure with variable section width and depth."""
    rings = [[(x+sx*w/2, y+sy*d/2, z) for sx,sy in
              ((-1,-1),(1,-1),(1,1),(-1,1))] for x,y,z,w,d in sections]
    for points in rings:
        for face in range(4):
            L.beam(node, steel, points[face], points[(face+1)%4], gauge*.82)
    for index,(bottom,top) in enumerate(zip(rings, rings[1:])):
        for face in range(4):
            nxt = (face+1)%4
            L.beam(node, steel, bottom[face], top[face], gauge)
            if open_face and face == 3:
                continue
            a,b = (bottom[face],top[nxt]) if index%2==0 else (bottom[nxt],top[face])
            L.beam(node, steel, a,b,gauge*.60)


def handrail(node, material, start, end, height=.92):
    a,b = Vector(start),Vector(end)
    segments = max(1, round((b-a).length/1.05))
    for height_fraction in (.48,1):
        offset = Vector((0,0,height*height_fraction))
        L.beam(node, material, a+offset, b+offset, .035)
    for i in range(segments+1):
        point = a.lerp(b,i/segments)
        L.beam(node, material, point, point+Vector((0,0,height)), .036)


def ladder(node, material, x, y, low, high, width=.4):
    for side in (-1,1):
        edge = y+side*width/2
        L.beam(node, material, (x,edge,low), (x,edge,high), .049)
    for i in range(1, int((high-low)/.29)+1):
        height = low+i*.29
        L.beam(node, material, (x,y-width/2,height), (x,y+width/2,height), .029)


def palms(root, p, grade):
    node = L.node("coastal_palms", parent=root)
    rng = Random(730)
    for x,y,h in [(-17,11,6.1),(-20,13,7.3),(-25,9,5.6),(-18,-12,6.9),
                  (-24,-10,5.7),(18,15,6.4),(22,14,5.5),(20,-14,7.0),
                  (25,-11,5.3),(15,18,5.6),(24,6,6.8),(12,-18,5.8)]:
        tip = Vector((x+rng.uniform(-.6,.6),y+rng.uniform(-.5,.5),grade+h))
        start = Vector((x,y,grade+.03))
        middle = start.lerp(tip,.52)+Vector((.18,0,0))
        L.tube(node,p["bark"],start,middle,.13,steps=7)
        L.tube(node,p["bark"],middle,tip,.095,steps=7)
        turn = rng.random()*2*pi
        for f in range(9):
            angle = turn+f*2*pi/9
            direct = Vector((cos(angle),sin(angle),0))
            side = Vector((-sin(angle),cos(angle),0))
            span = rng.uniform(1.35,2.12)
            spine = [tip, tip+direct*span*.28+Vector((0,0,.66)),
                     tip+direct*span*.66+Vector((0,0,.47)),
                     tip+direct*span+Vector((0,0,-rng.uniform(.06,.62)))]
            points = []
            for center,width in zip(spine,(.02,.29,.23,0)):
                points.extend((center-side*width,center+Vector((0,0,.055)),center+side*width))
            faces = [(i,i+3,i+4,i+1) for i in (0,1,3,4,6,7)]
            L.mesh(node,p["leaf"] if f%3 else p["leaf_light"],points,faces)


def slv_pad(root, p):
    top = apron(root,p,GRADE[SLV],True)
    palms(root,p,GRADE[SLV])
    mount = L.node("launch_mount", parent=root)
    for sign in (-1,1):
        y = sign*.83
        box(mount,p["concrete_warm"],-1.45,1.50,y-.25,y+.25,top,top+.30)
        box(mount,p["steel"],-1.40,1.50,y-.19,y+.19,top+.30,-.22)
        for x in (-1.11,1.08):
            box(mount,p["dark"],x-.17,x+.17,y-.31,y+.31,-.29,-.16)
    saddle(mount,p["dark"],.78,.405,-.23,-.11,4,pi/2-.09)
    saddle(mount,p["bare"],.56,.405,-.112,0,4,.60)
    for x in (-.68,.68):
        for y in (-.66,.66):
            L.beam(mount,p["steel"],(x,y,-.68),(x*.82,y*.78,-.21),.18)
    for side in (-1,1):
        box(mount,p["dark"],1.37,1.9,side*.35-.12,side*.35+.12,top,-.50)
    pin(mount,p["bare"],*MAST_PIVOT[SLV],.105,.94)

    strongback = L.node("strongback",MAST_PIVOT[SLV],mount)
    sections = [(1.62,0,-.59,.82,.65),(1.52,0,2.5,.76,.60),
                (1.42,0,5.7,.68,.54),(1.35,0,9,.58,.49),
                (1.30,0,12.2,.49,.42),(1.23,0,15.4,.44,.33),
                (1.18,0,18.8,.35,.27)]
    lattice(strongback,p["steel"],sections,.085)
    for sign in (-1,1):
        L.beam(strongback,p["bare"],(1.23,sign*.20,.02),(.975,sign*.105,18.72),.050)
    for height in (4.1,10.3,16.5):
        box(strongback,p["dark"],.653,1.20,-.16,.16,height-.105,height+.105)

    tower = L.node("tower",parent=root)
    for x in (2.75,5.90):
        box(tower,p["concrete_warm"],x-.23,x+.23,-13.95,2.75,top,top+.085)
        for side in (-1,1):
            at = x+side*.095
            box(tower,p["bare"],at-.027,at+.027,-13.8,2.6,top+.085,top+.146)

    mst = L.node("mst",(4.325,0,top+.15),tower)
    base = top+.49
    sections = [(4.325,0,base,3.15,3.92),(4.325,0,2.45,3.15,3.92),
                (4.325,0,5.28,3.15,3.92),(4.325,0,8.7,3.15,3.92),
                (4.325,0,12.18,3.15,3.92),(4.39,0,15.15,2.85,3.45),
                (4.39,0,17.98,2.85,3.45),(4.40,0,20.45,2.56,3.23)]
    lattice(mst,p["steel"],sections,.155,open_face=True)
    for x in (2.75,5.90):
        for y in (-1.91,1.91):
            for delta in (-.22,.22):
                L.tube(mst,p["dark"],(x-.115,y+delta,top+.32),
                       (x+.115,y+delta,top+.32),.174,steps=12)
            box(mst,p["steel"],x-.28,x+.28,y-.44,y+.44,top+.35,base+.055)
    for x0, z, width, depth in [(s[0]-s[3]/2,s[2],s[3],s[4]) for s in sections[1:]]:
        box(mst,p["grating"],x0+.035,x0+width-.035,-depth/2+.07,depth/2-.07,z-.055,z+.036)
        for y in (-depth/2,depth/2):
            handrail(mst,p["steel"],(x0+.09,y,z+.04),(x0+width-.06,y,z+.04))
        handrail(mst,p["steel"],(x0+width-.04,-depth/2,z+.04),(x0+width-.04,depth/2,z+.04))
    ladder(mst,p["bare"],6.01,.78,base,20.58)
    box(mst,p["cladding"],3.97,5.76,.90,1.97,2.52,4.46)
    box(mst,p["cladding"],3.06,5.54,-1.50,1.52,20.44,20.63)
    for index,z in enumerate(ARMS):
        x,y = (2.77 if index < 2 else 2.96),-.89
        arm = L.node(f"service_arm_{index}",(x,y,z),mst)
        tip = (.78,.72,.65)[index]
        box(arm,p["grating"],tip,x+.085,y-.27,y+.27,z-.14,z-.025)
        for edge in (y-.27,y+.27):
            L.truss(arm,p["steel"],(tip,edge,z-.175),(x,edge,z-.175),(0,0,-.255),3,.036)
            handrail(arm,p["steel"],(tip+.07,edge,z-.02),(x-.19,edge,z-.02),.83)
        L.cylinder(arm,p["bare"],.101,z-.23,z+.075,steps=12,xy=(x,y))


def shavit_pad(root, p):
    top = apron(root,p,GRADE[SHAVIT],False)
    mount = L.node("launch_mount",parent=root)
    for sign in (-1,1):
        y = sign*1.12
        box(mount,p["steel"],-1.15,6.3,y-.20,y+.20,-.88,-.55)
        box(mount,p["dark"],-.90,6.14,y-.13,y+.13,-.55,-.44)
        for x in (2.38,3.50,4.60,5.72):
            L.tube(mount,p["rubber"],(x,sign*1.085,top+.31),
                   (x,sign*1.355,top+.31),.31,steps=24)
            pin(mount,p["bare"],x,sign*1.36,top+.31,.158,.044)
            pin(mount,p["dark"],x,sign*1.39,top+.31,.075,.026)
        for x in (-.68,5.94):
            box(mount,p["bare"],x-.14,x+.14,min(y,sign*1.92),max(y,sign*1.92),-.80,-.57)
            box(mount,p["dark"],x-.106,x+.106,sign*1.90-.10,sign*1.90+.10,top+.09,-.62)
            box(mount,p["bare"],x-.22,x+.22,sign*1.90-.18,sign*1.90+.18,top,top+.09)
    for x,w in [(1.70,.24),(2.88,.18),(4.04,.18),(5.19,.18),(6.08,.29)]:
        box(mount,p["steel"],x-w/2,x+w/2,-1.02,1.02,-.83,-.55)
    box(mount,p["dark"],2.0,6.1,-.91,.91,-.47,-.39)
    for y in (-.90,.90):
        box(mount,p["steel"],-1.12,1.65,y-.22,y+.22,-.58,-.19)
    saddle(mount,p["steel"],.86,.49,-.37,-.14,4,pi/2-.10)
    saddle(mount,p["bare"],.71,.49,-.15,0,4,.64)
    for x in (-.64,.66):
        for y in (-.85,.85):
            L.beam(mount,p["steel"],(x,y,-.56),(x*.86,y*.72,-.24),.17)
    pin(mount,p["bare"],*MAST_PIVOT[SHAVIT],.115,1.18)

    strongback = L.node("strongback",MAST_PIVOT[SHAVIT],mount)
    stations = [(-.43,.93,.76),(1.0,.74,.57),(2.7,.55,.44),
                (4.25,.42,.37),(5.65,.33,.31)]
    lattice(strongback,p["steel"],[(1.29,0,z,d,w) for z,w,d in stations],.074)
    for y in (-.16,.16):
        L.beam(strongback,p["bare"],(.93,y,-.31),(1.06,y,5.66),.065)

    tower = L.node("tower",(2.31,4.30,top),root)
    levels = [top+.15,.54,2.29,4.16,5.88,7.15]
    lattice(tower,p["scaffold"],[(2.31,4.30,z,1.52,1.64) for z in levels],.084)
    for z in (2.29,4.16,5.88):
        box(tower,p["grating"],1.57,3.05,3.52,5.08,z-.072,z+.028)
        handrail(tower,p["scaffold"],(1.56,3.50,z+.033),(3.07,3.50,z+.033),.83)
        handrail(tower,p["scaffold"],(3.07,3.50,z+.033),(3.07,5.09,z+.033),.83)
        handrail(tower,p["scaffold"],(1.56,5.09,z+.033),(3.07,5.09,z+.033),.83)
        for x in (1.55,3.07):
            for y in (3.48,5.12):
                box(tower,p["bare"],x-.057,x+.057,y-.057,y+.057,z-.18,z-.03)
    ladder(tower,p["bare"],1.48,4.35,top+.08,6.84,.43)
    for x in (1.55,3.07):
        for y in (3.48,5.12):
            box(tower,p["dark"],x-.14,x+.14,y-.14,y+.14,top,top+.15)

    sand = L.node("coastal_sand",parent=root)
    rng = Random(1988)
    for side in (-1,1):
        for _ in range(22):
            x,y = rng.uniform(-21,22),side*rng.uniform(11.7,17)
            z = GRADE[SHAVIT]+.036
            length = rng.uniform(.22,.85)
            profile = [(x-length,y,z),(x,y-.23,z),(x+length,y+.04,z),
                       (x+.11,y+.33,z),(x,y,z+rng.uniform(.035,.12))]
            L.mesh(sand,p["dune"],profile,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])


def palette(tropical):
    colors = {
        "earth": ("737254" if tropical else "8F7B5D",0,.99),
        "concrete": ("A1A099" if tropical else "A9A49A",0,.9),
        "concrete_warm": ("B0A89A" if tropical else "B8B0A1",0,.91),
        "steel": ("485449" if tropical else "625F52",.37,.53),
        "dark": ("353B36" if tropical else "48453C",.40,.58),
        "bare": ("82867A" if tropical else "858175",.62,.47),
        "grating": ("686D60" if tropical else "777469",.36,.70),
    }
    if tropical:
        colors.update(cladding=("676C59",.22,.64), bark=("72563B",0,.91),
                      leaf=("3F572D",0,.79),leaf_light=("5F7339",0,.76))
    else:
        colors.update(rubber=("34332D",0,.91),scaffold=("8B8678",.45,.63),
                      dune=("7F6C4B",0,.95))
    return {name:L.pbr(name,*value) for name,value in colors.items()}


def metadata(site):
    tilt = {"axis":[0,0,-1], "upright_deg":0, "retracted_deg":MAST_RETRACTION[site],
            "reference":"추정. Model articulation, measured from the exported upright pose."}
    if site == SLV:
        return dict(
            asset="Sriharikota SLV-3E2 launch pad, Rohini RS-1 (1980)",
            references=[
                "https://www.isro.gov.in/mission_SLV_3E2.html",
                "https://jigyasa.iirs.gov.in/Upload_Record/pdf/2022081808544_SLV_3E2_Rohini_Satellite_RS_1.pdf#page=1",
                "https://dspace.rri.res.in/server/api/core/bitstreams/61fec3d4-b308-4481-aa6b-436bca30d2ed/content#page=54",
                "https://indiaspaceweek.org/static/document/SLV_3E1_Rohini_Technology_Payload_RTP_Mission.pdf#page=1",
                "https://www.isro.gov.in/media_isro/pdf/Schemes/merchandising_catalogue_high-res.pdf#page=17",
            ],
            reference_dimensions_m={"vehicle_height":22, "tower_height_above_grade_estimated":22.28,
                                    "tower_base_width_x_estimated":3.15,
                                    "tower_top_width_x_estimated":2.56,
                                    "service_deck_heights_about_attach_estimated":list(ARMS),
                                    "main_apron_estimated":[21,31]},
            articulation={"strongback":tilt,
                          "mst":{"axis":[0,0,1],"coupled_m":0,"parked_m":MST_TRAVEL,
                                 "reference":"추정. Park the MST before tilting the mast."},
                          **{f"service_arm_{i}":{"axis":[0,1,0],"extended_deg":0,
                                                "retracted_deg":ARM_RETRACTION,
                                                "reference":"추정. Fold arms before moving the MST."}
                             for i in range(len(ARMS))}},
            notes=[
                "1980 E2 archive establishes the side lattice silhouette; a 1979 E1 photo documents an inclined lattice support in the SLV program.",
                "추정: mobile behavior of the 1980 tower, its stepped width, exact green paint, bracing, rail spacing/travel, three walkway arms and their heights.",
                "추정: taper, contact blocks and retraction of the separate mast; table, civil footprint and vegetation placement.",
                "Model +X is the tower side. Geographic orientation was not established. The flat grade is the mesh minimum.",
            ])
    return dict(
        asset="Palmachim Shavit launch pad, Ofeq 1 (1988)",
        references=[
            "https://mod.gov.il/כתבות-ומבזקים/חדשות-משרד-הביטחון/ישראל-מציגה-30-שנות-לוויינות",
            "https://heb.iai.co.il/product/shavit/",
            "https://www.iai.co.il/about/history/",
            "https://www.faa.gov/about/office_org/headquarters_offices/ast/media/2018_ast_compendium.pdf#page=226",
        ],
        reference_dimensions_m={"vehicle_height_scene_glb":18,"scaffold_height_above_grade_estimated":8.55,
                                "mobile_chassis_length_estimated":7.45,
                                "main_apron_estimated":[32,22]},
        articulation={"strongback":tilt},
        notes=[
            "IAI describes the mobile launch pad. The 1988 launch was in daylight; the supplied Shavit night photo is a silhouette reference for the base vicinity only.",
            "추정: chassis proportions, muted steel and rubber colors, wheel count, stabilizers, compact tilting frame and contact ledges.",
            "추정: sparse scaffold height, deck count, position and gray finish; support arms are unresolved. Scaffold has no modeled movement.",
            "추정: apron outline, joints and sand texture. Model tower side is +X; geographic bearing of the scaffold is unconfirmed.",
        ])


def build(site):
    L.reset()
    root = L.node(site)
    L.node("attach_vehicle",parent=root)
    tropical = site == SLV
    (slv_pad if tropical else shavit_pad)(root,palette(tropical))
    L.export(L.ASSETS/"ground"/f"{site}.glb", **metadata(site),
             ground_y_m=GRADE[site], rocket_glb=f"launchers/hangar/{ROCKETS[site]}.glb")


def load(path):
    existing = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.context.scene.objects)-existing


def geometry(objects):
    points, triangles = [], []
    for obj in sorted(objects,key=lambda item:item.name):
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        triangles.extend(tuple(i+len(points) for i in face.vertices) for face in obj.data.loop_triangles)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points, triangles


def tree(data, rise=0):
    points, faces = data
    if rise:
        points = [point+Vector((0,0,rise)) for point in points]
    return BVHTree.FromPolygons(points,faces,all_triangles=True,epsilon=0)


def section(data, height):
    points, faces = data
    hits = []
    for face in faces:
        for i,j in zip(face,face[1:]+face[:1]):
            a,b = points[i],points[j]
            if min(a.z,b.z) <= height < max(a.z,b.z):
                hits.append(a.lerp(b,(height-a.z)/(b.z-a.z)))
    return hits


def review(site, folder):
    L.reset()
    pad_path = L.ASSETS/"ground"/f"{site}.glb"
    pad = load(pad_path)
    rocket = geometry(load(L.ASSETS/"launchers/hangar"/f"{ROCKETS[site]}.glb"))
    launch = bpy.data.objects["attach_vehicle"]
    mast = bpy.data.objects["strongback"]
    mast_rest = mast.rotation_quaternion.copy()
    assert mast.rotation_mode == "QUATERNION"
    mount = bpy.data.objects["launch_mount"]
    vehicle = tree(rocket)
    pad_geometry = geometry(pad)
    assert launch.matrix_world.translation.length < 1e-6
    assert abs(min(point.z for point in pad_geometry[0])-GRADE[site]) < 1e-5
    assert abs(max(point.z for point in rocket[0])-(22 if site == SLV else 18)) < 1e-5
    contacts = tree(geometry(mount.children))
    radius = .44 if site == SLV else .57
    for x,y in ((radius,0),(-radius,0),(0,radius),(0,-radius)):
        bottom = vehicle.ray_cast((x,y,-.085),(0,0,1),.12)[0]
        support = contacts.ray_cast((x,y,.030),(0,0,-1),.09)[0]
        assert bottom is not None and support is not None and abs(bottom.z-support.z)<1e-5
    assert not tree(pad_geometry).overlap(tree(rocket,.0005)), f"{site}: assembled mesh penetrates"
    arms = []
    heights = [.2,.65,2,4.1,5.4,8,10.3,12.3,16.5,18.1,20] if site == SLV else [.2,.65,2,4.1,5.65,8,12,14,16]
    for h in heights:
        hull = section(rocket,h)
        if hull:
            max_x = max(v.x for v in hull)
            nearby = [v for v in section(pad_geometry,h) if v.x > 0 and abs(v.y) < .4]
            gap = min((v.x-max_x for v in nearby),default=None)
            print(f"CHECK {site} section {h:.2f}: rocket x+ {max_x:.3f}, center-strip x clearance {gap}")

    mast_upright = tree(geometry(mast.children_recursive))
    if site == SLV:
        mst = bpy.data.objects["mst"]
        arms = [bpy.data.objects[f"service_arm_{i}"] for i in range(len(ARMS))]
        arm_rest = [arm.rotation_quaternion.copy() for arm in arms]
        assert all(arm.rotation_mode == "QUATERNION" for arm in arms)
        movable_tower = {mst,*mst.children_recursive}
        for step in range(17):
            for arm,rest in zip(arms,arm_rest):
                arm.rotation_quaternion = rest @ Quaternion((0,0,1),radians(ARM_RETRACTION*step/16))
            bpy.context.view_layer.update()
            tower_pose = tree(geometry(movable_tower))
            assert not tower_pose.overlap(vehicle), f"arm/vehicle pose {step}"
            assert not tower_pose.overlap(mast_upright), f"arm/mast pose {step}"
        assert arms[0].rotation_quaternion.rotation_difference(arm_rest[0]).angle > 1.4
        start = mst.location.copy()
        for step in range(21):
            mst.location.y = start.y-MST_TRAVEL*step/20
            bpy.context.view_layer.update()
            tower_pose = tree(geometry(movable_tower))
            assert not tower_pose.overlap(vehicle), f"tower/vehicle pose {step}"
            assert not tower_pose.overlap(mast_upright), f"tower/mast pose {step}"
    else:
        tower_pose = tree(geometry(bpy.data.objects["tower"].children_recursive))
    mast_tip = mast.matrix_world @ Vector((0,0,5))
    for step in range(25):
        mast.rotation_quaternion = mast_rest @ Quaternion((0,1,0),radians(MAST_RETRACTION[site]*step/24))
        bpy.context.view_layer.update()
        mast_mesh = geometry(mast.children_recursive)
        mast_pose = tree(mast_mesh)
        assert not mast_pose.overlap(vehicle), f"mast/vehicle pose {step}"
        assert not mast_pose.overlap(tower_pose), f"mast/tower pose {step}"
        assert min(v.z for v in mast_mesh[0]) >= GRADE[site], f"mast below grade {step}"
    assert (mast.matrix_world @ Vector((0,0,5))).x - mast_tip.x > 4
    ready = tree(geometry(pad))
    for rise in (.001,.02,.10,.5,1,2,4,6,9,12,16,22,26):
        raised = tree(rocket,rise)
        assert not ready.overlap(raised), f"{site}: contact along ascent at {rise} m"
    print(f"CHECK {site}: four support contacts, articulation and 13 ascent heights clear")

    folder.mkdir(parents=True,exist_ok=True)
    L.render4(folder,{"parked":((4,0,5),(-19,-44,23),36)},pixels=600)
    mast.rotation_quaternion = mast_rest
    if arms:
        mst.location = start
        for arm,rest in zip(arms,arm_rest):
            arm.rotation_quaternion = rest
    bpy.context.view_layer.update()
    height = 10 if site == SLV else 7.2
    L.render4(folder, {
        "front":((2,0,height),(0,55,.4),27 if site == SLV else 23),
        "side":((2,0,height),(-55,0,.4),27 if site == SLV else 23),
        "top":((0,0,0),(0,.001,68),62),
        "oblique":((1,0,height*.63),(-28,-47,20),37),
        "mount":((1,0,1.3),(-8,-15,5.5),11),
    },pixels=600)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    for name in ROCKETS:
        if "--review-only" not in args:
            build(name)
    if "--review" in args:
        destination = Path(args[args.index("--review")+1])
        for name in ROCKETS:
            review(name,destination/name)
