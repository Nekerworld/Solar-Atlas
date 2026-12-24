"""Early SLC-40 lattice transporter-erector, representative of Falcon 9 missions."""
import json
import sys
from math import atan2, cos, hypot, pi, radians, sin, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import _lib as L

BASE = Path(__file__).resolve().parents[3] / "frontend/public/assets/models/chronicle"
OUT = BASE / "ground/cape_slc40_falcon.glb"
GRADE, FLOOR = -4.5, -8.0
HINGE = (4.6, 0, -1.6)
VEHICLES = [
    BASE / "library/falcon/falcon_9.glb",
    BASE / "launchers/hangar/falcon_9_v1_0.glb",
    BASE / "library/falcon/falcon_9_demo2.glb",
]


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def ellipse(n, m, rx, ry, width, z, steps=72):
    verts = [(a*cos(tau*i/steps), b*sin(tau*i/steps), z)
             for i in range(steps) for a,b in [(rx-width/2,ry-width/2),(rx+width/2,ry+width/2)]]
    faces = [(2*i, 2*i+1, (2*i+3)%(2*steps), (2*i+2)%(2*steps)) for i in range(steps)]
    L.mesh(n, m, verts, faces)


def build():
    L.reset()
    sand = L.pbr("coastal_fill", "b9b39b", rough=.98)
    slope = L.pbr("graded_earth", "a19a80", rough=.96)
    concrete = L.pbr("concrete", "c1bdb0", rough=.88)
    road = L.pbr("light_pavement", "d5d1c4", rough=.91)
    liner = L.pbr("heat_stained_refractory", "6d6a62", rough=.92)
    soot = L.pbr("exhaust_darkening", "454540", rough=.93)
    steel = L.pbr("galvanized_lattice", "a0a39d", .43, .6)
    trim = L.pbr("light_steel", "c9cac1", .31, .57)
    dark = L.pbr("machinery_steel", "444a4e", .55, .63)
    yellow = L.pbr("safety_rail", "c3a250", .15, .68)
    white = L.pbr("tank_white", "e3e2d9", .12, .51)
    blue = L.pbr("hangar_wall", "a2b6c5", .15, .7)
    roof = L.pbr("hangar_roof", "d1d9d9", .18, .66)
    glass = L.pbr("equipment_glass", "637987", .3, .32)

    root = L.node("cape_slc40_falcon")
    L.node("attach_vehicle", parent=root)
    site = L.node("site", (0,0,GRADE), root)
    trench = L.node("flame_trench", (0,0,FLOOR), root)
    table = L.node("launch_table", parent=root)
    tower = L.node("tower", HINGE, root)
    strongback = L.node("strongback", HINGE, tower)
    facilities = L.node("facilities", (0,0,GRADE), root)
    lightning = L.node("lightning", (0,0,GRADE), root)

    # Ring-shaped site mesh around a rectangular trench. Its perimeter slopes to
    # the minimum GLB height (the application's surrounding ground plane).
    cx, rx, ry = -12, 86, 77
    corners = [(-28,-4.2), (4,-4.2),(4,4.2),(-28,4.2)]
    angles = sorted(set([tau*i/96 for i in range(96)] +
                        [atan2(y,x-cx)%tau for x,y in corners]))
    rings = []
    for a in angles:
        c,s = cos(a),sin(a)
        r = min(16/abs(c) if abs(c)>1e-8 else 1e9,
                4.2/abs(s) if abs(s)>1e-8 else 1e9)
        radius_x = 105 if c >= 0 else rx
        rings.append([(cx+r*c,r*s,GRADE), (cx+radius_x*c,ry*s,GRADE),
                      (cx+(radius_x+5)*c,(ry+5)*s,FLOOR)])
    v = [p for ring in rings for p in ring]
    for j,m in [(0,sand),(1,slope)]:
        L.mesh(site,m,v,[(3*i+j,3*i+j+1,3*((i+1)%len(rings))+j+1,
                          3*((i+1)%len(rings))+j) for i in range(len(rings))])
    # Concrete hardstand, with a real open slot and refractory-lined outlet.
    for x0,x1,y0,y1 in [(-28,17,-15,-4.2),(-28,17,4.2,15),
                         (4,17,-4.2,4.2),(-35,-28,-15,15)]:
        box(site,concrete,x0,x1,y0,y1,GRADE,GRADE+.16)
    box(trench,liner,-28,4,-4.2,4.2,FLOOR,FLOOR+.22)
    for y in [-4.2,4.2]:
        box(trench,liner,-28,4,y-.14,y+.14,FLOOR,GRADE+.16)
    box(trench,liner,3.8,4,-4.05,4.05,FLOOR,GRADE)
    # Flame deflector rises behind the engine axis; the outlet faces -X.
    L.mesh(trench,soot,[(-5,-3.9,FLOOR+.23),(-5,3.9,FLOOR+.23),
                         (3.78,3.9,-5.05),(3.78,-3.9,-5.05),
                         (3.78,-3.9,FLOOR+.23),(3.78,3.9,FLOOR+.23)],
           [(0,3,2,1),(0,1,5,4),(0,4,3),(1,2,5),(2,3,4,5)])
    # Elevated circular launch mount, open through to the duct.
    L.lathe(table,dark,[(2.25,-1.65),(3.55,-1.65),(3.55,-.22),
                       (2.25,-.22),(2.25,-1.65)],48)
    L.lathe(table,trim,[(2.25,-.22),(3.7,-.22),(3.7,-.08),
                       (2.25,-.08),(2.25,-.22)],48)
    for y in [-4.9,4.9]:
        box(table,concrete,-4.1,4.1,y-.65,y+.65,GRADE+.16,-2.1)
        box(table,dark,-4.3,4.3,y-.46,y+.46,-2.1,-1.65)
        for x in [-3.0,3.0]:
            L.beam(table,dark,(x,y,-2.05),(x,y*.57,-1.1),.42)
    for x in [-3.2,3.2]:
        L.beam(table,steel,(x,-4.9,-1.82),(x,4.9,-1.82),.38)
    motion = {
        "strongback":{"axis":[0,0,-1],"erect_deg":0,"prelaunch_deg":20,
                      "launch_deg":20,"range_deg":[0,45],
                      "dragon_c2_launch_deg":15,"post_2017_prelaunch_deg_estimate":2.5,
                      "post_2017_launch_deg_estimate":45,
                      "note":"Early lattice defaults to ~20° before launch, held through liftoff; COTS-2 coverage reports ~15°. Later rebuilt SLC-40 uses throwback."}
    }
    # Four retractable hold-down shoes. Narrow inner tips clear the actual hull;
    # the wide portion sits on the ring, outside the nozzle envelope.
    for i in range(4):
        a = i*pi/2
        c,s = cos(a),sin(a)
        shoe = L.node(f"support_arm_{i}", (2.85*c,2.85*s,-.08), table)
        L.plate(shoe,steel,(2.56*c,2.56*s,.26),(1.35,.54,.58),a)
        L.plate(shoe,trim,(2.03*c,2.03*s,.68),(.35,.34,.30),a)
        L.plate(shoe,dark,(2.9*c,2.9*s,.64),(.5,.56,.26),a)
        motion[shoe.name] = {"type":"translation","axis":[round(c,6),0,round(-s,6)],
                             "engaged_m":0,"released_m":.55,"range_m":[0,.55]}
    # Fixed hinge pedestals and transverse pin.
    for y in [-1.67,1.67]:
        box(tower,concrete,4.1,5.5,y-.65,y+.65,GRADE+.16,-2.12)
        L.plate(tower,dark,(4.6,y,-1.89),(1.05,.66,.66))
    L.tube(tower,trim,(4.6,-2.15,-1.6),(4.6,2.15,-1.6),.26,16)

    # CRS-6 photo: the back chord stays aligned at the shoulder while the
    # broad lower lattice steps down to the narrower upper mast.
    shoulder = 54.8
    def corners(z, upper=False):
        if upper:
            front, back, half_y = 4.38, 6.70, 1.16
        else:
            flare = max(0,min(1,(z+1.6)/7.6))
            front = 2.95-.65*flare
            back = 6.25+.45*flare
            half_y = 1.67+.23*flare
        return [(x,y,z) for x,y in [(back,half_y),(front,half_y),(front,-half_y),(back,-half_y)]]

    def lattice(levels, upper=False):
        chord = .17 if upper else .22
        tie = .13 if upper else .16
        brace = .095 if upper else .115
        # Continuous chords limit the triangle count while retaining dense bays.
        breaks = [levels[0],levels[-1]] if upper else [levels[0],6,levels[-1]]
        for lo,hi in zip(breaks,breaks[1:]):
            for a,b in zip(corners(lo,upper),corners(hi,upper)):
                L.beam(strongback,trim,a,b,chord)
        for bay,(lo,hi) in enumerate(zip(levels,levels[1:])):
            lower,top = corners(lo,upper),corners(hi,upper)
            for i in range(4):
                j=(i+1)%4
                L.beam(strongback,steel,top[i],top[j],tie)
                a,b = Vector(lower[i]),Vector(top[j])
                shift = Vector((lower[i][1]-lower[j][1],lower[j][0]-lower[i][0],0)).normalized()*.06
                # Crosses on the long faces, alternating single braces in depth.
                if i%2==0 or bay%2==0:
                    L.beam(strongback,steel,a+shift,b+shift,brace)
                if i%2==0 or bay%2==1:
                    L.beam(strongback,steel,Vector(lower[j])-shift,Vector(top[i])-shift,brace)
    lattice([-1.6,2,6]+list(range(9,54,3))+[shoulder])
    lattice([shoulder,57.2,59.6,62],upper=True)
    for z in [10,22,34,46,shoulder,58,62]:
        front,back,half_y = (2.43,6.55,1.76) if z<=shoulder else (4.5,6.58,1.04)
        box(strongback,dark,front,back,-half_y,half_y,z-.14,z-.02)
        for y in [-half_y,half_y]:
            L.beam(strongback,trim,(front,y,z+.76),(back,y,z+.76),.055)
            for x in [front,(front+back)/2,back]:
                L.beam(strongback,trim,(x,y,z),(x,y,z+.76),.055)
    # Lower shoulder platform projects beside the vehicle to the two clamp
    # pivots. Each jaw is independent, with a curved steel gripping surface.
    for i,s in enumerate([1,-1],4):
        pivot=(2.30,s*2.15,shoulder-.30)
        arm=L.node(f"support_arm_{i}",pivot,strongback)
        box(strongback,steel,2.23,3.28,s*2.15-.37,s*2.15+.37,shoulder-.68,shoulder-.53)
        L.cylinder(strongback,dark,.19,shoulder-.53,shoulder-.08,12,xy=pivot[:2])
        jaw_z=pivot[2]
        arc=[(2.04*cos(radians(a)),s*2.04*sin(radians(a)),jaw_z)
             for a in range(50,171,12)]
        arc.append((-2.04*cos(radians(8)),s*2.04*sin(radians(8)),jaw_z))
        points=[pivot]+arc
        for a,b in zip(points,points[1:]):
            L.beam(arm,steel,a,b,.25,.21)
        for p in arc[1::3]:
            L.plate(arm,trim,p,(.21,.21,.32),atan2(p[1],p[0]))
        motion[arm.name]={"type":"rotation","axis":[0,-s,0],
                          "engaged_deg":0,"released_deg":90,"range_deg":[0,90],
                          "note":"Opens laterally before strongback leanback; approximate hinge and angle."}
    # Interior ladder and separate line bundles remain visible through lattice.
    for y in [-.25,.25]:
        L.tube(strongback,trim,(6.08,y,3),(6.08,y,61.5),.045,6)
    for i in range(3,123,2):
        z=i*.5+1.5
        if z<=61.5:
            L.tube(strongback,trim,(6.08,-.25,z),(6.08,.25,z),.028,6)
    for y in [-1.34,-.72,.72,1.34]:
        L.tube(strongback,dark,(5.28,y,2),(5.28,y,54.1),.085,8)
    L.tube(strongback,trim,(3.02,.65,6),(3.02,.65,54.2),.085,8)
    L.tube(strongback,yellow,(3.20,.89,6),(3.20,.89,54.2),.06,8)
    for z in [8,30,46,53]:
        # Short umbilical bridge, cut off just outside the round hull.
        box(strongback,steel,2.10,2.63,-.32,.32,z-.16,z+.16)
        box(strongback,dark,2.03,2.18,-.25,.25,z-.22,z+.22)
    for y in [-1.34,1.34]:
        L.beam(strongback,dark,(4.6,y,-1.6),(6.78,y,5.5),.33)
        L.tube(strongback,trim,(6.40,y,4.2),(5.2,y,12),.14,12)

    # Road and the fixed rails running toward the integration hangar.
    ellipse(site,road,81,64,5.0,GRADE+.025)
    box(site,road,17,89,-5.3,5.3,GRADE+.01,GRADE+.04)
    for a,b in [((-17,15.2, GRADE+.03),(-24,53,GRADE+.03)),
                ((17,15.2,GRADE+.03),(28,58,GRADE+.03)),
                ((-17,-15.2,GRADE+.03),(-33,-55,GRADE+.03)),
                ((17,-15.2,GRADE+.03),(37,-50,GRADE+.03))]:
        a,b=Vector(a),Vector(b)
        d=b-a
        offset=Vector((-d.y,d.x,0)).normalized()*2.25
        L.mesh(site,road,[a+offset,a-offset,b-offset,b+offset],[(0,1,2,3)])
    for y in [-3.18,3.18]:
        L.beam(site,dark,(5.9,y,GRADE+.28),(51,y,GRADE+.28),.17)
        for x in range(8,51,3):
            box(site,concrete,x-.28,x+.28,y-.58,y+.58,GRADE+.04,GRADE+.21)
    # Four slender inherited lightning lattice towers with white masts.
    for x,y in [(-39,-33),(-39,33),(35,-33),(35,33)]:
        box(lightning,concrete,x-2.65,x+2.65,y-2.65,y+2.65,GRADE,GRADE+.3)
        heights=[GRADE+.3]+[GRADE+6*i for i in range(1,13)]
        L.tower(lightning,steel,(x,y),(2.4,2.4),heights,.105)
        L.cylinder(lightning,white,.55,heights[-1],heights[-1]+5,16,xy=(x,y))
        L.cylinder(lightning,trim,.14,heights[-1]+5,heights[-1]+8,12,xy=(x,y))
        for z in [heights[4],heights[8],heights[-1]]:
            L.plate(lightning,dark,(x,y,z),(2.65,2.65,.09))
    # Propellant area: spherical vessel on four legs, horizontal cylinders,
    # bund, piping, valves and compact utility sheds.
    tx,ty = -13,-39
    box(facilities,concrete,tx-9,tx+9,ty-8,ty+8,GRADE,GRADE+.17)
    equator = GRADE+6.5
    L.lathe(facilities,white,[(3.7*cos(-pi/2+pi*i/20),equator+3.7*sin(-pi/2+pi*i/20))
                            for i in range(21)],32,xy=(tx,ty))
    for i in range(4):
        a=pi/4+i*pi/2
        x,y=tx+2.5*cos(a),ty+2.5*sin(a)
        L.beam(facilities,steel,(x,y,GRADE+.17),(x,y,equator-2.0),.32)
        L.beam(facilities,steel,(x,y,GRADE+.25),(tx+2.5*cos(a+pi/2),ty+2.5*sin(a+pi/2),equator-2.25),.15)
    for y in [-47,-41]:
        L.tube(facilities,white,(1,y,GRADE+1.9),(11,y,GRADE+1.9),1.35,24)
        for x in [3,9]:
            box(facilities,concrete,x-.5,x+.5,y-1.25,y+1.25,GRADE,GRADE+.85)
        L.tube(facilities,dark,(11,y,GRADE+1.9),(14,y,GRADE+1.9),.18,10)
        L.tube(facilities,dark,(14,y,GRADE+1.9),(14,y,GRADE+.55),.18,10)
    L.tube(facilities,steel,(14,-47,GRADE+.55),(14,-15,GRADE+.55),.17,10)
    L.tube(facilities,steel,(14,-15,GRADE+.55),(6,-15,GRADE+.55),.17,10)
    for x,y,sx,sy in [(-18,23,11,7),(20,-19,8,6),(17,22,9,6)]:
        box(facilities,concrete,x-sx/2,x+sx/2,y-sy/2,y+sy/2,GRADE,GRADE+3.1)
        box(facilities,roof,x-sx/2-.16,x+sx/2+.16,y-sy/2-.16,y+sy/2+.16,GRADE+3.1,GRADE+3.3)
        box(facilities,dark,x-1,x+1,y-sy/2-.05,y-sy/2,GRADE+.1,GRADE+2.5)

    # Early blue-grey horizontal integration building and ribbed roof.
    x0,x1,y0,y1 = 51,85,-13,13
    z0,z1,z2=GRADE,GRADE+9,GRADE+11.2
    box(facilities,blue,x0,x1,y0,y1,z0,z1)
    L.mesh(facilities,roof,[(x0,y0,z1),(x0,0,z2),(x0,y1,z1),
                             (x1,y0,z1),(x1,0,z2),(x1,y1,z1)],
           [(0,3,4,1),(1,4,5,2),(0,1,2),(3,5,4)])
    for x in range(x0+1,x1,2):
        for y in [y0-.045,y1+.045]:
            L.beam(facilities,trim,(x,y,z0+.14),(x,y,z1-.14),.075)
    box(facilities,dark,x0-.13,x0,-5.5,5.5,z0+.08,z1-.35)
    for y in range(-5,6):
        L.beam(facilities,blue,(x0-.15,y,z0+.1),(x0-.15,y,z1-.45),.055)
    for y in [-9,9]:
        box(facilities,glass,x0-.08,x0,y-1.1,y+1.1,z0+2,z0+3.2)

    estimates = [
        "Early CRS-6 lattice proportions from user photograph: lower width ~60 px and upper width ~33 px / vehicle diameter ~48 px; model chord spans 4.4 m and 2.32 m (outer widths approximately 4.6 and 2.5 m). Step height, depth, bay spacing, lower frame, ladder, platforms, conduits, colors, clamp shape and hinge travel estimated. The shared clamp fits the modern 3.7 m hull at Y=54.5 m; the shorter v1.0 has a smaller upper section at that height.",
        "Launch ring, four retracting shoes, pedestal pin, flame deflector and duct dimensions/materials are estimated to fit supplied Falcon geometry; exact hidden attachment hardware and flame trench section need close photographs.",
        "Aerial photo and SpaceX press kits establish four towers, tank farm, hangar, curved road and rail rollout. Facility sizes, layout bearings, lightning tower heights, tank fittings, roofs and colors estimated; local footprint and hangar compressed to stay near 100 m.",
        "One early-lattice representative scene across 2012–2024; excludes later strongback replacements, reconstruction changes and crew tower.",
        "Early launch leanback ~20° per 2017 interview with SpaceX launch director; COTS-2 live coverage reports ~15°. 2.5° and 45° approximate the later rebuilt SLC-40 operation from secondary launch observation. Shoe travel is a model estimate."
    ]
    L.export(OUT,asset="Cape Canaveral SLC-40 Falcon 9 launch pad",
             references=[
                 "https://www.nasa.gov/wp-content/uploads/2015/06/694074main_SpaceXCRS-1PressKit.pdf#page=22",
                 "https://www.nasa.gov/wp-content/uploads/2018/07/spacex_crs9_press_kit.pdf",
                 "https://www.nasa.gov/image-article/spacex-launches-nasa-cargo-research-international-space-station/",
                 "https://netspublic.grc.nasa.gov/main/Final_Falcon_Launch_EA.pdf#page=29",
                 "https://sma.nasa.gov/LaunchVehicle/assets/spacex-falcon-9-data-sheet.pdf#page=2",
                 "https://spaceflightnow.com/falcon9/003/cots2status2.html",
                 "https://spaceflightnow.com/2017/12/11/spacex-to-restore-upgraded-launch-pad-to-service-with-tuesday-cargo-flight/",
                 "https://space.stackexchange.com/questions/55084/tilt-of-strongback"],
             reference_dimensions_m={"rocket_body_diameter":3.7,"strongback_upper_chord_span_estimate":2.32,
                 "strongback_lower_chord_span_estimate":4.4,"strongback_shoulder_model_y_estimate":54.8,
                 "upper_clamp_hinges_model_gltf_estimate":[[2.3,54.5,-2.15],[2.3,54.5,2.15]],
                 "strongback_top_model_y_estimate":62,"strongback_hinge_model_gltf": [4.6,-1.6,0],
                 "flame_opening_diameter_estimate":4.5,"trench_width_estimate":8.4,
                 "grade_model_y_estimate":GRADE,"runtime_ground_model_y":FLOOR,
                 "lightning_tower_height_estimate":80,"site_extent_x":201,"site_extent_z":164},
             articulation=motion,ground_y_m=FLOOR,apron_y_m=GRADE,
             notes="Representative early lattice SLC-40, 2012–2024. Attach vehicle at (0,0,0); strongback and rollout toward +X, facing exhaust outlet toward -X. Hangar generally south of pad per EA; exact model bearing estimated. Positive strongback rotation about glTF -Z inclines top toward +X.",
             photo_review_reference="User attachment slc40_falcon.jpg panels left and center; right LC-39A is contextual only.",
             estimated_or_simplified=estimates)


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return list(set(bpy.context.scene.objects)-before)


def geometry(objects):
    verts, faces = [], []
    for o in objects:
        if o.type!="MESH":
            continue
        o.data.calc_loop_triangles()
        faces.extend(tuple(i+len(verts) for i in t.vertices) for t in o.data.loop_triangles)
        verts.extend(o.matrix_world @ v.co for v in o.data.vertices)
    return verts,faces


def bvh(objects):
    v,f=geometry(objects)
    return BVHTree.FromPolygons(v,f,all_triangles=True)


def section(objects, z):
    segments=[]
    for o in objects:
        if o.type!="MESH":
            continue
        o.data.calc_loop_triangles()
        vv=[o.matrix_world @ v.co for v in o.data.vertices]
        for t in o.data.loop_triangles:
            a,b,c=[vv[i] for i in t.vertices]
            points=[]
            for p,q in [(a,b),(b,c),(c,a)]:
                if min(p.z,q.z)<z<=max(p.z,q.z) and abs(q.z-p.z)>1e-8:
                    r=p.lerp(q,(z-p.z)/(q.z-p.z))
                    points.append([round(r.x,4),round(r.y,4)])
            if len(points)==2:
                segments.append(points)
    return segments


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    L.reset()
    pad=load(OUT)
    low=min(v.z for v in geometry(pad)[0])
    print("GROUND",low,"ATTACH",tuple(bpy.data.objects["attach_vehicle"].matrix_world.translation))
    pivot=bpy.data.objects["strongback"]
    print("HINGE",tuple(pivot.matrix_world.translation))
    shoes=[bpy.data.objects[f"support_arm_{i}"] for i in range(4)]
    shoe_rest=[o.matrix_world.copy() for o in shoes]
    pivot_rest=pivot.matrix_world.copy()
    jaws=[bpy.data.objects[f"support_arm_{i}"] for i in [4,5]]
    jaw_rest=[o.matrix_world.copy() for o in jaws]
    def pose(angle, delta, opening=0):
        p=pivot_rest.translation
        pivot.matrix_world=Matrix.Translation(p) @ Matrix.Rotation(radians(angle),4,'Y') @ Matrix.Translation(-p) @ pivot_rest
        bpy.context.view_layer.update()
        swing=pivot.matrix_world @ pivot_rest.inverted()
        for s,o,rest in zip([1,-1],jaws,jaw_rest):
            q=rest.translation
            o.matrix_world=swing @ Matrix.Translation(q) @ Matrix.Rotation(radians(-s*opening),4,'Z') @ Matrix.Translation(-q) @ rest
        for i,o in enumerate(shoes):
            o.matrix_world=Matrix.Translation(Vector((cos(i*pi/2),sin(i*pi/2),0))*delta) @ shoe_rest[i]
        bpy.context.view_layer.update()
    sections={}
    for path in VEHICLES:
        vehicle=load(path)
        roots=[o for o in vehicle if o.parent not in vehicle]
        original=[o.location.copy() for o in roots]
        for z in [-.4,.1,.7,2,5,10,30,46,53,54.5,54.75,55.1,57,60,62]:
            sections[f"{path.stem}:{z}"]={"pad":section(pad,z),"vehicle":section(vehicle,z)}
        # Triangle intersection tests at stock origin and throughout launch.
        poses=[(0,0,0,opening) for opening in range(0,91,15)]
        poses += [(angle,.55,lift,90) for angle,lift in
                  [(0,0),(0,.5),(2.5,0),(2.5,.5),(5,1),(10,2),(15,0),
                   (15,2),(20,0),(20,6),(25,6),(45,15),(45,40),(45,70),(45,90)]]
        for angle,delta,lift,opening in poses:
            pose(angle,delta,opening)
            for o,at in zip(roots,original):
                o.location=at+Vector((0,0,lift))
            bpy.context.view_layer.update()
            overlap=bvh(pad).overlap(bvh(vehicle))
            print("COLLISION",path.stem,angle,delta,lift,opening,len(overlap))
        pose(0,0)
        for o,at in zip(roots,original):
            o.location=at
        bpy.context.view_layer.update()
        if path==VEHICLES[0]:
            L.render4(folder,views={
                "front":((0,0,31),(0,-150,0),76),
                "top_detail":((2,0,55),(-16,-25,5),18),
                "clamp_closed":((1,0,54.5),(-7,-9,16),13),
            },pixels=700,samples=6)
            pose(0,0,90)
            L.render4(folder,views={"clamp_open":((2,0,54.5),(-7,-9,16),17)},pixels=700,samples=6)
            pose(20,.55,90)
            L.render4(folder,views={"leanback":((6,0,30),(0,-135,5),90)},pixels=700,samples=6)
            pose(45,.55,90)
            print("FALLBACK orientation",tuple(pivot.matrix_world.to_quaternion() @ pivot_rest.to_quaternion().inverted() @ Vector((0,0,1))))
            L.render4(folder,views={"fallback":((10,0,29),(0,-135,5),90)},pixels=700,samples=6)
            pose(0,0)
        elif path==VEHICLES[1]:
            L.render4(folder,views={"early":((0,0,25),(0,-120,0),74)},pixels=700,samples=6)
        else:
            L.render4(folder,views={"dragon_detail":((2,0,54),(-8,-36,1),24)},pixels=700,samples=6)
        for o in vehicle:
            bpy.data.objects.remove(o,do_unlink=True)
        bpy.context.view_layer.update()
    (folder/"sections.json").write_text(json.dumps(sections),encoding="utf8")


if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--review-only" not in args:
        build()
    if "--review" in args:
        review(Path(args[args.index("--review")+1]))
