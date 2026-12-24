"""Vandenberg SLC-4E, Falcon 9 configuration for DART (2021)."""
import json
import sys
from math import cos, hypot, pi, radians, sin
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import _lib as L

OUT = L.ASSETS / "ground/vandenberg_slc4e.glb"
VEHICLE = L.ASSETS / "library/falcon/falcon_9.glb"
GRADE, FLOOR = -3.9, -8.8
HINGE = (6.5, 0, -1.55)


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def rail(n, m, a, b, count):
    a, b = Vector(a), Vector(b)
    up = Vector((0, 0, .95))
    for t in (.45, 1):
        L.tube(n, m, a+up*t, b+up*t, .038, 6)
    for i in range(count+1):
        p = a.lerp(b, i/count)
        L.tube(n, m, p, p+up, .047, 6)


def horizontal_tank(n, m, steel, center, radius, length):
    x, y, z = center
    # Rounded ends, cylindrical shell. Axis along Blender Y.
    profile = [(radius*sin(pi*i/16), -length/2-radius*cos(pi*i/16))
               for i in range(9)]
    profile += [(radius, length/2)]
    profile += [(radius*cos(pi*i/16), length/2+radius*sin(pi*i/16))
                for i in range(1, 9)]
    transform = Matrix.Translation(center) @ Matrix.Rotation(pi/2, 4, 'X')
    L.lathe(n, m, profile, 24, transform=transform)
    for dy in (-length*.29, length*.29):
        L.plate(n, steel, (x, y+dy, GRADE+.55), (radius*1.5, 1.0, 1.1))
    L.tube(n, steel, (x, y, z+radius), (x, y, z+radius+.75), .12, 8)


def build():
    L.reset()
    earth = L.pbr("coastal_graded_soil", "918779", rough=.98)
    slope = L.pbr("earth_cut", "827568", rough=.98)
    paving = L.pbr("gray_paving", "96938b", rough=.94)
    concrete = L.pbr("concrete", "b9b6a9", rough=.91)
    liner = L.pbr("refractory", "81766a", rough=.91)
    soot = L.pbr("exhaust_stained_concrete", "625d55", rough=.95)
    white = L.pbr("painted_lattice", "deded7", .17, .65)
    silver = L.pbr("galvanized_steel", "a4aaa7", .42, .53)
    dark = L.pbr("machinery", "505658", .43, .64)
    yellow = L.pbr("safety_rail", "b6a063", .15, .72)
    tank = L.pbr("white_tank", "e1e2dc", .08, .54)
    roof = L.pbr("shed_roof", "bfc8c9", .15, .68)

    root = L.node("vandenberg_slc4e")
    L.node("attach_vehicle", parent=root)
    site = L.node("site", (0,0,GRADE), root)
    trench = L.node("flame_trench", (0,0,FLOOR), root)
    mount = L.node("launch_table", parent=root)
    tower = L.node("tower", HINGE, root)
    strongback = L.node("strongback", HINGE, tower)
    utilities = L.node("facilities", (0,0,GRADE), root)
    lightning = L.node("lightning", (0,0,GRADE), root)

    # Surrounding earth is recessed only at the flame channel. All outside
    # faces meet the minimum model elevation used by Chronicle's terrain.
    # A chamfered eight-sided perimeter avoids a large square terrain tile.
    outer = [(-72,-40),(-58,-54),(62,-54),(86,-36),
             (86,33),(65,52),(-56,52),(-72,34)]
    inner = [(-46,-4.8),(-20,-4.8),(4.8,-4.8),(4.8,-2.4),
             (4.8,2.4),(4.8,4.8),(-46,4.8),(-46,0)]
    v = [(x,y,GRADE) for x,y in inner+outer]
    L.mesh(site, earth, v,
           [(i,i+8,(i+1)%8+8,(i+1)%8) for i in range(8)])
    v = [(x,y,z) for z in (GRADE,FLOOR) for x,y in outer]
    L.mesh(site, slope, v,
           [(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)])

    # The concrete flame passage opens toward -X. The throat is unobstructed,
    # with a sloping deflector and a broad exposed concrete apron at its end.
    for x0,x1,y0,y1 in [(-46,19,-17,-4.8),(-46,19,4.8,17),
                          (4.8,19,-4.8,4.8)]:
        box(site, concrete, x0,x1,y0,y1,GRADE,GRADE+.18)
    box(trench, liner, -32,4.8,-4.8,4.8,FLOOR,FLOOR+.20)
    # The exposed outlet rises into the lower concrete hardstand.
    L.mesh(trench,concrete,[(-46,-4.8,GRADE),(-32,-4.8,FLOOR+.20),
                            (-32,4.8,FLOOR+.20),(-46,4.8,GRADE)],
           [(0,1,2,3)])
    for y in (-4.8,4.8):
        box(trench, concrete,-32,4.8,y-.25,y+.25,FLOOR,GRADE+.18)
        box(trench, liner,-30,4.5,y-.08,y+.08,FLOOR+.2,GRADE-.10)
        L.mesh(trench,concrete,[(-46,y,GRADE),(-32,y,FLOOR+.20),
                                (-32,y,GRADE+.18)],[(0,1,2)])
    box(trench, concrete,4.55,4.8,-4.55,4.55,FLOOR,GRADE)
    L.mesh(trench, soot, [(-6,-4.52,FLOOR+.21),(-6,4.52,FLOOR+.21),
                         (4.53,4.52,-4.45),(4.53,-4.52,-4.45),
                         (4.53,-4.52,FLOOR+.21),(4.53,4.52,FLOOR+.21)],
           [(0,3,2,1),(0,1,5,4),(2,3,4,5),(1,2,5),(0,4,3)])
    for y in (-5.2,5.2):
        box(trench, concrete,-37,-31.8,y-.5,y+.5,FLOOR,GRADE+.15)
    # Open elevated annular table and four load bearing frames. The rocket
    # extends to z=-.52; the inner radius leaves all nine nozzles free.
    L.lathe(mount,dark,[(2.28,-2.05),(3.84,-2.05),(3.84,-.69),
                        (2.28,-.69),(2.28,-2.05)],48)
    L.lathe(mount,white,[(2.28,-.69),(4.0,-.69),(4.0,-.54),
                         (2.28,-.54),(2.28,-.69)],48)
    for s in (-1,1):
        for x in (-2.7,2.7):
            L.beam(mount,dark,(x,s*3.05,-1.94),(x,s*5.18,GRADE+.18),.63,.84)
            box(mount,silver,x-.52,x+.52,s*5.18-.65,s*5.18+.65,GRADE+.18,GRADE+.42)
    motion = {}
    for i in range(4):
        a = pi/4+i*pi/2
        p = (3.05*cos(a),3.05*sin(a),-.47)
        arm = L.node(f"support_arm_{i}", p, mount)
        L.plate(arm,dark,p,(1.12,.78,.46),a)
        L.plate(arm,silver,(2.47*cos(a),2.47*sin(a),-.19),(.58,.67,.38),a)
        L.beam(arm,dark,(2.75*cos(a),2.75*sin(a),-.20),
               (2.34*cos(a),2.34*sin(a),.76),.35,.43)
        L.plate(arm,silver,(2.27*cos(a),2.27*sin(a),.80),(.30,.42,.27),a)
        motion[arm.name] = {"type":"translation","axis":[cos(a),0,-sin(a)],
                            "engaged_m":0,"released_m":.55,
                            "note":"Approximate radial release, modeled with nozzle clearance."}
    # Circular working deck, access stairs, and perimeter rail.
    L.lathe(mount,white,[(3.87,-1.15),(5.15,-1.15),(5.15,-1.0),
                         (3.87,-1.0),(3.87,-1.15)],48)
    for i in range(24):
        a,b = 2*pi*i/24,2*pi*(i+1)/24
        if i in (10,11,12,13,22,23,0,1):
            continue
        rail(mount,yellow,(5.08*cos(a),5.08*sin(a),-1),
             (5.08*cos(b),5.08*sin(b),-1),1)
    for i in range(9):
        x = -5.05-i*.31
        box(mount,silver,x-.16,x+.16,-.8,.8,-1.2-i*.30,-1.04-i*.30)
    for y in (-.84,.84):
        rail(mount,silver,(-5.05,y,-1.04),(-7.7,y,-3.59),5)

    # Two widely splayed hinge feet support the white TE. The cross-section
    # changes with height: broad lower legs, nearly parallel middle lattice,
    # narrower head next to the fairing.
    for s in (-1,1):
        y=s*3.35
        box(tower,concrete,5.05,8.10,y-1.07,y+1.07,GRADE+.18,-2.57)
        box(tower,dark,5.60,7.4,y-.77,y+.77,-2.57,-1.78)
        L.tube(tower,silver,(HINGE[0],y-.76,HINGE[2]),(HINGE[0],y+.76,HINGE[2]),.42,16)
        # The fixed hinge carrier stays clear during retraction.
        L.beam(strongback,white,(6.5,y,-1.55),(8.85,y,1.0),.58)
        L.beam(strongback,white,(6.5,y,-1.55),(3.05,y,1.0),.43)
        L.beam(strongback,white,(8.65,s*3.12,4),(14.7,s*3.35,.9),.40)
        L.beam(strongback,white,(8.85,y,1),(14.7,y,.9),.32)
        L.beam(strongback,silver,(14.7,y,.9),(14.7,y,-.1),.30)
    rows = [
        (1.0,3.05,8.85,3.35),(4.0,2.87,8.65,3.12),
        (8.0,2.75,7.95,2.83),(12.0,2.70,7.25,2.38),
        (17.5,2.65,6.75,1.86),(23.0,2.65,6.55,1.70),
        (29.0,2.65,6.45,1.67),(35.0,2.65,6.40,1.65),
        (40.0,2.64,6.35,1.65),(45.0,2.64,6.20,1.61),
        (49.7,2.65,5.55,1.53),(53.5,2.80,5.40,1.46),
        (57.5,2.95,4.75,1.02),(62.4,2.96,4.30,.80),
    ]
    rings = [[(xf,-w,z),(xb,-w,z),(xb,w,z),(xf,w,z)]
             for z,xf,xb,w in rows]
    for index,(a,b) in enumerate(zip(rings,rings[1:])):
        for k in range(4):
            j=(k+1)%4
            L.beam(strongback,white,a[k],b[k],.30 if index<5 else .24)
            L.beam(strongback,white,b[k],b[j],.18)
            if index == 0 and k in (1,3):
                continue
            L.beam(strongback,white,a[k],b[j],.14)
            # Double diagonals near the bottom; long alternating diagonals
            # above are characteristic of the narrow lattice.
            if index<5 or k in (1,3):
                shift = Vector((.035,0,0) if k in (1,3) else (0,.035,0))
                L.beam(strongback,white,Vector(a[j])+shift,Vector(b[k])+shift,.115)
    # Rear ladder, lines and service platforms seen through the white lattice.
    for x,y in [(4.38,-.31),(4.38,.31)]:
        L.tube(strongback,silver,(x,y,9),(x,y,52.6),.038,6)
    for j in range(88):
        z=9+j*.49
        L.tube(strongback,silver,(4.38,-.31,z),(4.38,.31,z),.027,6)
    for y in (-.78,.78):
        L.tube(strongback,dark,(3.65,y,3),(3.65,y,52.8),.078,8)
    for z in (39.0,49.7,53.5):
        L.plate(strongback,silver,(4.55,0,z-.24),(3.6,3.6,.15))
        rail(strongback,white,(6.28,-1.77,z-.16),(6.28,1.77,z-.16),3)
        for y in (-1.77,1.77):
            rail(strongback,white,(3.15,y,z-.16),(6.28,y,z-.16),3)
    # Two short service bridges at the visible lower stations and the
    # fairing-side upper umbilical. The shoulder clamp is a split pair.
    for i,(z,xmin) in enumerate([(39.0,2.12),(49.7,2.10),(61.0,2.76)]):
        p=(3.15,0,z)
        arm=L.node(f"umbilical_{i}",p,strongback)
        box(arm,white,xmin,3.39,-.29,.29,z-.17,z+.17)
        box(arm,dark,xmin,xmin+.18,-.23,.23,z-.23,z+.23)
        motion[arm.name]={"type":"rotation","axis":[0,0,-1],"engaged_deg":0,
                          "released_deg":-75,"note":"Approximate folding bridge."}
    for i,s in enumerate((-1,1),4):
        p=(3.03,s*2.13,53.5)
        arm=L.node(f"support_arm_{i}",p,strongback)
        L.beam(strongback,white,(3.0,s*1.28,53.5),(3.03,s*2.13,53.5),.21)
        arc=[(2.08*cos(radians(a)),s*2.08*sin(radians(a)),53.5)
             for a in range(50,171,12)]
        points=[p]+arc
        for a,b in zip(points,points[1:]):
            L.beam(arm,white,a,b,.19,.22)
        motion[arm.name]={"type":"rotation","axis":[0,-s,0],"engaged_deg":0,
                          "released_deg":90,"note":"Approximate split shoulder clamp release."}
    motion["strongback"]={"type":"rotation","axis":[0,0,-1],"engaged_deg":0,
                         "released_deg":20,"range_deg":[0,20],
                         "note":"Positive tilt toward +X, about base hinge. DART-specific angle is estimated (older SLC-4E leanback)."}

    # Roads and rail approach on the back side of the TE.
    box(site,paving,19,79,-6.6,6.6,GRADE+.01,GRADE+.07)
    for y in (-3.35,3.35):
        L.beam(site,dark,(10.0,y,GRADE+.30),(76,y,GRADE+.30),.17)
        for x in range(12,77,4):
            box(site,concrete,x-.30,x+.30,y-.65,y+.65,GRADE+.07,GRADE+.22)
    for x0,x1,y0,y1 in [(-60,65,-36,-31),(-60,-54,-31,35),
                         (65,70,-31,34),(-54,65,29,34)]:
        box(site,paving,x0,x1,y0,y1,GRADE+.01,GRADE+.06)
    # The image shows a single remote slender lightning mast.
    lx,ly=43,39
    box(lightning,concrete,lx-2.2,lx+2.2,ly-2.2,ly+2.2,GRADE,GRADE+.20)
    L.tower(lightning,white,(lx,ly),(1.45,1.45),
            [GRADE+.20]+[GRADE+4*i for i in range(1,18)],.09)
    L.cylinder(lightning,white,.095,GRADE+68,GRADE+72,10,xy=(lx,ly))

    # White horizontal tanks and compact machinery sheds on the ocean side.
    for x in (-21,-13,-5):
        horizontal_tank(utilities,tank,silver,(x,24,GRADE+2.5),2.1,10.8)
    for x in (10,17):
        horizontal_tank(utilities,tank,silver,(x,26,GRADE+1.9),1.45,7.5)
    for x,y in [(-32,22),(27,24),(37,26),(-32,-24)]:
        box(utilities,concrete,x-3.7,x+3.7,y-2.75,y+2.75,GRADE,GRADE+.16)
        box(utilities,white,x-3.5,x+3.5,y-2.5,y+2.5,GRADE+.16,GRADE+3.1)
        L.plate(utilities,roof,(x,y,GRADE+3.2),(7.4,5.5,.18))
        box(utilities,dark,x-1.0,x+1.0,y-2.53,y-2.50,GRADE+.22,GRADE+2.5)
    for x in (-21,-13,-5,10,17):
        L.tube(utilities,silver,(x,18,GRADE+1.3),(x,16,GRADE+1.3),.14,8)
    L.tube(utilities,silver,(-25,16,GRADE+1.3),(19,16,GRADE+1.3),.17,10)
    for x in range(-24,20,5):
        L.beam(utilities,dark,(x,16,GRADE),(x,16,GRADE+1.13),.14)
    # A low assembly/utility building, at the pad edge in the reference.
    box(utilities,white,43,70,-25,-12,GRADE,GRADE+5.1)
    L.plate(utilities,roof,(56.5,-18.5,GRADE+5.25),(27.5,13.5,.28))
    box(utilities,dark,42.94,43,-23,-14,GRADE+.15,GRADE+4.6)

    L.export(OUT, asset="Vandenberg SLC-4E, Falcon 9 DART (2021)",
        references=[
            "User-supplied slc4e.jpg (2016 upper-left and 2017 center-right) and slc4e_wide.jpg (bottom panorama)",
            "https://images.nasa.gov/details/NHQ202111230001",
            "https://science.nasa.gov/blogs/dart/2021/11/23/nasas-dart-mission-will-launch-on-a-spacex-falcon-9-rocket/",
            "https://www.spacex.com/vehicles/falcon-9/fairing",
            "https://spaceflightnow.com/2017/12/11/spacex-to-restore-upgraded-launch-pad-to-service-with-tuesday-cargo-flight/",
        ],
        reference_dimensions_m={"vehicle_height":70,"vehicle_diameter":3.7,
            "strongback_top_above_vehicle_origin_estimated":62.4,
            "strongback_base_width_estimated":6.7,"strongback_base_depth_estimated":5.8,
            "strongback_mid_width_estimated":3.3,"lightning_mast_height_estimated":72,
            "flame_trench_width_estimated":9.6,"flame_trench_floor":FLOOR,
            "ground_height":FLOOR,"site_grade":GRADE,"mount_opening_diameter":4.56},
        articulation=motion,
        notes=[
            "Attach vehicle at (0,0,0); DART launcher bakedMissionAssets falcon_9. Its nozzle geometry extends to Y=-0.52 m.",
            "Blender Z -> glTF Y; tower is +X. Actual geographic azimuth and trench bearing are unverified.",
            "White lattice, lower widening and bifurcated feet were modeled from the two supplied Falcon photographs. Rear depth, member dimensions, actuation, arm counts/attachment details and exact station heights are estimates.",
            "Trench cross-section, mount and hold downs, hydraulic details, site plan, mast height/location and storage tank size/count, pipework and sheds are estimated from limited photographic coverage.",
            "No buried foundations. The terrain meets the visible bottom of the trench at glTF Y=-8.8 m; paved grade is -3.9 m.",
        ])


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return list(set(bpy.context.scene.objects)-before)


def geometry(objects):
    verts, faces = [], []
    for o in objects:
        if o.type != "MESH":
            continue
        o.data.calc_loop_triangles()
        faces.extend(tuple(i+len(verts) for i in t.vertices) for t in o.data.loop_triangles)
        verts.extend(o.matrix_world @ v.co for v in o.data.vertices)
    return verts, faces


def section(v, faces, z):
    lines=[]
    for f in faces:
        a,b,c=[v[i] for i in f]
        pts=[]
        for p,q in ((a,b),(b,c),(c,a)):
            if min(p.z,q.z)<z<=max(p.z,q.z):
                r=p.lerp(q,(z-p.z)/(q.z-p.z))
                pts.append([round(r.x,4),round(r.y,4)])
        if len(pts)==2:
            lines.append(pts)
    return lines


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    L.reset()
    pad=load(OUT)
    vehicle=load(VEHICLE)
    pv,pf=geometry(pad)
    vv,vf=geometry(vehicle)
    pivot=bpy.data.objects["strongback"]
    print("GROUND",min(v.z for v in pv),"ATTACH",
          tuple(bpy.data.objects["attach_vehicle"].matrix_world.translation),
          "HINGE",tuple(pivot.matrix_world.translation))
    print("BOUNDS",[(min(v[i] for v in pv),max(v[i] for v in pv)) for i in range(3)])
    slices={}
    for z in (-.45,.1,1,4,10,20,39,49.7,53.5,55,61,62.3):
        slices[str(z)]={"pad":section(pv,pf,z),"rocket":section(vv,vf,z)}
        print("SECTION",z,"rocket radius",round(max((hypot(*p) for l in slices[str(z)]["rocket"] for p in l),default=0),3))
    (folder/"sections.json").write_text(json.dumps(slices),encoding="utf8")
    def collisions():
        av,af=geometry(pad)
        bv,bf=geometry(vehicle)
        return len(BVHTree.FromPolygons(av,af,all_triangles=True).overlap(
            BVHTree.FromPolygons(bv,bf,all_triangles=True)))
    print("COLLISION engaged",collisions())
    roots=[o for o in vehicle if o.parent not in vehicle]
    rest=[o.location.copy() for o in roots]
    pivot_rest=pivot.matrix_world.copy()
    arms=[bpy.data.objects[f"support_arm_{i}"] for i in range(4,6)]
    arm_rest=[o.matrix_world.copy() for o in arms]
    for angle in (15,30,60,90):
        for s,o,mat in zip((-1,1),arms,arm_rest):
            p=mat.translation
            o.matrix_world=Matrix.Translation(p) @ Matrix.Rotation(radians(-s*angle),4,'Z') @ Matrix.Translation(-p) @ mat
        bpy.context.view_layer.update()
        print("COLLISION clamp",angle,collisions())
    for angle,lift in [(2,0),(5,0),(10,0),(20,0),(20,2),(20,10),(20,40),(20,75)]:
        p=pivot_rest.translation
        pivot.matrix_world=Matrix.Translation(p) @ Matrix.Rotation(radians(angle),4,'Y') @ Matrix.Translation(-p) @ pivot_rest
        for o,at in zip(roots,rest):
            o.location=at+Vector((0,0,lift))
        bpy.context.view_layer.update()
        print("COLLISION leanback",angle,lift,collisions())
    for o,at in zip(roots,rest):
        o.location=at
    bpy.context.view_layer.update()
    L.render4(folder,views={"leanback":((8,0,30),(0,-140,6),90)},pixels=720,samples=5)
    pivot.matrix_world=pivot_rest
    for o,mat in zip(arms,arm_rest):
        o.matrix_world=mat
    bpy.context.view_layer.update()
    L.render4(folder,views={
        "photo2016":((0,0,33),(18,-200,23),79),
        "photo2017":((0,0,33),(-13,-200,12),79),
        "side":((3,0,32),(180,0,10),80),
        "site":((3,0,18),(-120,-200,130),178),
        "top":((3,0,15),(0,0,200),175),
        "base":((0,0,1),(-24,-32,15),27),
    },pixels=800,samples=5)


if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--review-only" not in args:
        build()
    if "--review" in args:
        review(Path(args[args.index("--review")+1]))
