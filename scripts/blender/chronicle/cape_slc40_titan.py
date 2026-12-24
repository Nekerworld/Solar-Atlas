"""SLC-40, 1997 Titan IVB/Centaur launch configuration. Units: metres, Z up."""
import json
import sys
from pathlib import Path
from math import cos, sin, pi

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import _lib as L

BASE = Path(__file__).resolve().parents[3] / "frontend/public/assets/models/chronicle"
OUT = BASE / "ground/cape_slc40_titan.glb"
ROCKET = BASE / "library/titan/titan_ivb_centaur.glb"
GRADE, FLOOR = -3.4, -6.2
PARK, WORK = -63, -10
WIDTH = 19
MST_TOP = GRADE + 80.772
ARM_LEVELS = (5.5, 12, 19.2, 26, 33.3, 42.5)
REFERENCES = [
    "https://science.nasa.gov/photojournal/cassini-orbiter-and-huygens-probe-aboard-the-titan-iv/",
    "https://science.nasa.gov/resource/ready-for-launch/",
    "https://www.patrick.spaceforce.mil/News/Article-Display/Article/330385/bringing-down-the-house-old-tower-demolished-to-make-way-for-new-programs/",
    "https://netspublic.grc.nasa.gov/main/Titan%20IV%20SRM%20Upgrade%20Program%20USAF%20EIA%20CCAFS-VAFB-2-1990.pdf#page=50",
    "https://ccspacemuseum.org/facilities/launch-complex-40/",
]

def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def ring_sector(n, m, xy, r0, r1, z0, z1, angle, sweep, steps=12):
    verts = []
    for i in range(steps+1):
        a = angle + sweep*i/steps
        for r,z in ((r0,z0),(r1,z0),(r1,z1),(r0,z1)):
            verts.append((xy[0]+r*cos(a), xy[1]+r*sin(a), z))
    faces = [(3,2,1,0)]
    for i in range(steps):
        for k in range(4):
            faces.append((4*i+k, 4*i+(k+1)%4, 4*i+4+(k+1)%4, 4*i+4+k))
    faces.append(tuple(range(4*steps,4*steps+4)))
    L.mesh(n,m,verts,faces)


def corrugated(n, m, a, b, bottom, top, pitch=.36, depth=.11):
    """Continuous folded vertical metal siding, between horizontal end points."""
    a,b = Vector(a),Vector(b)
    d = b-a
    normal = Vector((-d.y,d.x,0)).normalized()
    count = max(1,round(d.length/pitch))
    verts = []
    for i in range(count*4+1):
        p = a.lerp(b,i/(count*4)) + normal*(depth if i%4 in (1,2) else 0)
        verts.extend([(p.x,p.y,bottom),(p.x,p.y,top)])
    faces = [(i,i+2,i+3,i+1) for i in range(0,len(verts)-2,2)]
    L.mesh(n,m,verts,faces)


def slender_member(n,m,a,b,w):
    """Triangular steel profile for distant light framing, eight triangles."""
    a,b=Vector(a),Vector(b)
    d=b-a
    rot=d.to_track_quat("Z","Y")
    verts=[p+rot@Vector((w*.58*cos(i*2*pi/3),w*.58*sin(i*2*pi/3),0))
           for p in (a,b) for i in range(3)]
    L.mesh(n,m,verts,[(2,1,0),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)])


def railing(n,m,a,b,count):
    a,b = Vector(a),Vector(b)
    for i in range(count+1):
        p = a.lerp(b,i/count)
        slender_member(n,m,p,p+Vector((0,0,1.05)),.055)
    for h in (.52,1.05):
        slender_member(n,m,a+Vector((0,0,h)),b+Vector((0,0,h)),.055)


def frame_face(n,m,a,b,levels,w):
    for z,top in zip(levels,levels[1:]):
        L.beam(n,m,(*a,z),(*b,z),w)
        # Offset diagonals by a modest thickness to prevent coincident crossing faces.
        d=Vector((b[1]-a[1],a[0]-b[0],0)).normalized()*w*.2
        slender_member(n,m,Vector((*a,z))+d,Vector((*b,top))+d,w*.55)
        slender_member(n,m,Vector((*b,z))-d,Vector((*a,top))-d,w*.55)
    L.beam(n,m,(*a,levels[-1]),(*b,levels[-1]),w)


def build():
    L.reset()
    concrete = L.pbr("weathered_concrete","a49f92",rough=.9)
    refractory = L.pbr("flame_bucket_refractory","6a6155",rough=.95)
    asphalt = L.pbr("asphalt","77736a",rough=.96)
    grass = L.pbr("coastal_grass","727952",rough=1)
    steel = L.pbr("dark_structural_steel","3f4545",.28,.68)
    galvanized = L.pbr("galvanized_steel","777d7b",.44,.62)
    sheet = L.pbr("grey_corrugated_siding","838886",.33,.65)
    ut_sheet = L.pbr("umbilical_siding","747d78",.31,.66)
    deck = L.pbr("platform_grating","777c77",.24,.73)
    equipment = L.pbr("weathered_olive_transporter","827b60",.22,.76)
    silver = L.pbr("duct_and_pipe","a4abad",.45,.61)
    joint = L.pbr("pavement_joints","777466",rough=.95)
    ochre = L.pbr("access_arm_paint","b3a176",.18,.72)
    machinery = L.pbr("wheel_bogies","353a39",.34,.7)
    mast_pole = L.pbr("lightning_mast","b1a991",.34,.65)
    root = L.node("cape_slc40_titan")
    L.node("attach_vehicle",parent=root)
    ground = L.node("apron",(0,0,GRADE),root)
    flame = L.node("flame_bucket",(0,0,FLOOR),root)
    table = L.node("launch_transporter",parent=root)
    tracks = L.node("railway",(0,0,GRADE),root)
    tower = L.node("tower",(7.8,0,GRADE),root)
    mst = L.node("mst",(PARK,0,GRADE),root)

    # The trench is open along +Y. Every apron exterior reaches the same lowest height.
    for x0,x1,y0,y1 in ((-96,-5,-39,39),(5,40,-39,39),(-5,5,-39,-5)):
        box(ground,concrete,x0,x1,y0,y1,FLOOR,GRADE)
        for x in range(int(x0)+5,int(x1),8):
            box(ground,joint,x-.018,x+.018,y0+.04,y1-.04,GRADE,GRADE+.008)
        for y in range(int(y0)+6,int(y1),8):
            box(ground,joint,x0+.04,x1-.04,y-.018,y+.018,GRADE,GRADE+.008)
    box(flame,refractory,-5,5,-5,39,FLOOR,FLOOR+.17)
    # Angled flame deflector and open channel, below the vehicle nozzles.
    L.mesh(flame,refractory,[(-4.97,-4.9,FLOOR+.18),(4.97,-4.9,FLOOR+.18),
        (-4.97,-4.9,-3.55),(4.97,-4.9,-3.55),(-4.97,8,FLOOR+.18),(4.97,8,FLOOR+.18)],
        [(2,3,5,4),(0,2,4),(1,5,3)])
    for s in (-1,1):
        for y in (8,12,16,20,24,28,32,36):
            L.beam(flame,galvanized,(5*s,y,GRADE+.1),(5*s,y,GRADE+1),.065)
        L.beam(flame,galvanized,(5*s,8,GRADE+1),(5*s,39,GRADE+1),.07)
    # Road edges and railway approach; rail pairs for transport and MST bogies.
    box(ground,asphalt,-96,-7,-10,10,GRADE+.012,GRADE+.085)
    for y in (-23,23):
        box(ground,grass,-96,-25,y-4,y+4,GRADE+.01,GRADE+.06)
    for y in (-19,-18,18,19,-6,-4.7,4.7,6):
        start,end = -96, (11 if abs(y)>10 else 7)
        box(tracks,machinery,start,end,y-.14,y+.14,GRADE+.09,GRADE+.24)
        box(tracks,galvanized,start,end,y-.065,y+.065,GRADE+.24,GRADE+.31)
    # Continuous steel bearers across the open channel support the embedded rails.
    for y in (4.7,6,18,19):
        box(tracks,steel,-5.4,5.4,y-.2,y+.2,GRADE-.34,GRADE+.09)
    # Transporter frame leaves the full exhaust opening unobstructed under the three stages.
    for s in (-1,1):
        box(table,equipment,*((-6.65,-4.15) if s<0 else (4.15,6.65)),-6.0,6.0,-.93,-.53)
        box(table,deck,-4.15,4.15,*((-6.0,-4.15) if s<0 else (4.15,6.0)),-.93,-.53)
        for side in (4.22,6.55):
            for y in (-5.7,-1.9,1.9,5.7):
                L.beam(table,equipment,(s*side,y,-2.73),(s*side,y,-.93),.29)
            L.beam(table,steel,(s*side,-5.8,-2.75),(s*side,5.8,-2.75),.24)
            for y in (-5.7,-1.9,1.9):
                L.beam(table,equipment,(s*side,y,-2.75),(s*side,y+3.8,-.93),.18)
        for x in (-4.02,0,4.02):
            L.beam(table,equipment,(x,s*5.8,-2.75),(x,s*5.8,-.93),.28)
        L.beam(table,steel,(-4.1,s*5.8,-2.75),(4.1,s*5.8,-2.75),.26)
        for x in (-5.8,5.8):
            for dy in (-.7,.7):
                L.tube(table,machinery,(x+dy,s*5.65-.26,-2.71),(x+dy,s*5.65+.26,-2.71),.38,8)
        railing(table,galvanized,(s*6.6,-5.9,-.53),(s*6.6,5.9,-.53),6)
        for y in (-5.1,-2.5,0,2.5,5.1):
            L.beam(table,galvanized,(s*6.65,y,-2.58),(s*6.65,y+1,-.68),.16)
    # Booster shoes touch the aft skirts at Z=0, with nozzle opening radius 1.19 m.
    for i,s in enumerate((1,-1)):
        xy=(s*2.171,s*2.171)
        for j in range(4):
            a=j*pi/2
            ring_sector(table,equipment,xy,1.19,1.59,-.48,0,a-.34,.68)
            p=(xy[0]+1.46*cos(a),xy[1]+1.46*sin(a),-.42)
            # Each shoe ties into the outside transporter beam. Inner shoes
            # run tangentially to the neighboring nozzle, keeping each bell clear.
            if j%2==0:
                q=(s*4.4,p[1],-.75) if s*cos(a)>0 else (p[0]-s*.2,s*4.4,-.75)
            else:
                q=(p[0],s*4.4,-.75) if s*sin(a)>0 else (s*4.4,p[1]-s*.2,-.75)
            L.beam(table,steel,p,q,.20)
        # Water suppression manifold, low enough and outboard of nozzle skirt.
        ring_sector(table,galvanized,xy,1.65,1.80,-1.05,-.89,0,2*pi,32)
    for a in (3*pi/4,7*pi/4):
        ring_sector(table,equipment,(0,0),1.30,1.56,-.52,0,a-.36,.72)
        L.beam(table,steel,(1.43*cos(a),1.43*sin(a),-.48),(6.15*cos(a),6.15*sin(a),-.75),.20)
    for s in (-1,1):
        L.tube(table,silver,(s*6.4,-5.8,-1.9),(s*6.4,5.8,-1.9),.18,12)
        for y in (-4.5,-2.5,2.5,4.5):
            L.tube(table,silver,(s*6.4,y,-1.9),(s*4.25,y,-1.8),.1,8)

    # Fixed 1992 umbilical tower: narrow tall east siding, access decks on vehicle face.
    # Upper head narrows by one bay above the main enclosed shaft.
    for x in (5.0,11.2):
        for y in (-3.55,3.55):
            L.beam(tower,steel,(x,y,GRADE),(x,y,46.0),.39)
    levels=[GRADE,1.2,5.3,9.4,13.5,17.6,21.7,25.8,29.9,34,38.1,42.2,46]
    for a,b in (((5,-3.55),(11.2,-3.55)),((5,3.55),(11.2,3.55)),
                ((11.2,-3.55),(11.2,3.55)),((5,-3.55),(5,3.55))):
        frame_face(tower,steel,a,b,levels,.24)
    # Long ribbed wall seen on the right-hand side of launch photographs.
    corrugated(tower,ut_sheet,(11.48,-3.75,0),(11.48,3.75,0),1.8,44.9)
    corrugated(tower,ut_sheet,(11.48,-3.78,0),(7.0,-3.78,0),1.8,44.9)
    box(tower,deck,7,11.5,-3.8,3.8,44.9,45.25)
    for z in levels[1:-1]:
        box(tower,deck,4.78,10.95,-3.62,3.62,z-.24,z)
        railing(tower,galvanized,(4.78,-3.62,z),(4.78,3.62,z),4)
        railing(tower,galvanized,(4.78,-3.62,z),(7.0,-3.62,z),2)
        # Several pieces of staggered interior stairs visible through open framework.
        L.beam(tower,galvanized,(9,-2.35,z),(7,-2.35,z+3.9),.21,.65)
        for y in (-3.1,3.1):
            box(tower,ochre,5.02,5.38,y-.18,y+.18,z+.55,z+.9)
    for y in (-2.8,-2.35,2.7):
        L.tube(tower,silver,(10.55,y,GRADE+.1),(10.55,y,44),.13,10)
    box(tower,concrete,4.55,11.8,-4.1,4.1,GRADE,GRADE+.7)
    for i,z in enumerate(ARM_LEVELS):
        pivot=(4.62,-.48,z)
        arm=L.node(f"service_arm_{i}",pivot,tower)
        length=2.79 if z<35 else 2.02
        # Stowed along -Y by default; -90 degrees about Blender +Z extends toward rocket.
        L.cylinder(arm,galvanized,.23,z-.39,z+.34,16,xy=pivot[:2])
        box(arm,ochre,pivot[0]-.17,pivot[0]+.17,pivot[1]-length,pivot[1],z-.19,z+.08)
        L.beam(arm,steel,(pivot[0],pivot[1],z+.65),(pivot[0],pivot[1]-length,z),.12)
        L.tube(arm,silver,(pivot[0]-.18,pivot[1],z+.11),(pivot[0]-.18,pivot[1]-length,z+.11),.07,8)
        box(arm,galvanized,pivot[0]-.25,pivot[0]+.25,pivot[1]-length-.12,pivot[1]-length+.1,z-.20,z+.22)
    # Access equipment hut near the UT foot (photo top right).
    hut=L.node("age_building",(17,-5,GRADE),root)
    box(hut,concrete,13.5,20.5,-9,-2,GRADE,GRADE+4.8)
    box(hut,deck,13.4,20.6,-9.1,-1.9,GRADE+4.8,GRADE+5)
    box(hut,equipment,15.4,17.3,-9.04,-9,GRADE+.15,GRADE+2.9)

    # Mobile service tower: 265 ft. Open lower legs, gray central environmental
    # shelter, projecting black trusses and tall upper crane enclosure.
    x0,x1=PARK-18,PARK+12
    y0,y1=-WIDTH,WIDTH
    ml=[GRADE,3.0,9.0,15.0,21.0,27.5,34,40.5,47,53.5,60,66.5,72,MST_TOP]
    for x in (x0,x1):
        for y in (y0,y1):
            L.beam(mst,steel,(x,y,GRADE+.31),(x,y,MST_TOP),.73)
            box(mst,machinery,x-2.3,x+2.3,y-.95,y+.95,GRADE+.31,GRADE+1.55)
            for dx in (-1.65,-.55,.55,1.65):
                L.tube(mst,galvanized,(x+dx,y-.95,GRADE+.78),(x+dx,y+.95,GRADE+.78),.47,8)
    for y in (y0,y1):
        frame_face(mst,steel,(x0,y),(x1,y),ml,.47)
        # Narrow middle column and open external service bays.
        L.beam(mst,steel,(PARK-3,y,GRADE+.3),(PARK-3,y,MST_TOP),.43)
    frame_face(mst,steel,(x0,y0),(x0,y1),ml[:5]+ml[-3:],.52)
    # Front face only has side towers and top bridge, so UT and rocket remain clear.
    for y in (y0,y1):
        inner=y*.53
        frame_face(mst,steel,(x1,y),(x1,inner),ml,.40)
        L.beam(mst,steel,(x1,inner,GRADE+.31),(x1,inner,MST_TOP),.52)
        for z in ml[2:-2]:
            box(mst,deck,x0+.5,x1-.48,min(y,inner),max(y,inner),z-.36,z)
            railing(mst,galvanized,(x1-.48,inner,z),(x0+.5,inner,z),3)
    for z in ml[2:-2]:
        box(mst,deck,x0+.2,x0+4.1,-8.45,8.45,z-.36,z)
    for x in (x0,x1):
        for z in (66.5,72,MST_TOP-.3):
            L.truss(mst,steel,(x,y0,z),(x,y1,z),(0,0,2.0 if z<73 else .3),8,.43)
    box(mst,deck,x0,x1,y0,y1,MST_TOP-.48,MST_TOP)
    # Gray corrugated environmental enclosure stops short of the crane frame.
    corrugated(mst,sheet,(x0-.19,-14,0),(x0-.19,14,0),15.5,64.6,.48,.16)
    for s in (-1,1):
        corrugated(mst,sheet,(x0,s*(WIDTH+.24),0),(PARK+4,s*(WIDTH+.24),0),18,64.6,.48,.16)
        # Large external HVAC/exhaust return runs across the panel and down.
        y=s*(WIDTH+1.1)
        for a,b in (((x0+3,y,59),(PARK-4,y,59)),((PARK-4,y,59),(PARK-4,y,48)),
                    ((PARK-4,y,48),(PARK+2,y,48)),((PARK+2,y,48),(PARK+2,y,37)),
                    ((PARK+2,y,37),(PARK-7,y,37)),((PARK-7,y,37),(PARK-7,y,21))):
            L.beam(mst,silver,a,b,1.05,.9)
        for z in (22,35,48,59):
            box(mst,steel,PARK-7.7,PARK-6.3,y-.65,y+.65,z-.19,z+.19)
    # The rear elevation in the archival photo shows ribs and a prominent
    # square-section duct over the gray panel, in front of the corrugations.
    for z in (21,27.5,34,40.5,47,53.5,60):
        L.beam(mst,steel,(x0-.53,-14,z),(x0-.53,14,z),.18,.28)
    xx=x0-1.05
    for a,b in (((xx,-11,59),(xx,-3,59)),((xx,-3,59),(xx,-3,48)),
                ((xx,-3,48),(xx,6,48)),((xx,6,48),(xx,6,40)),
                ((xx,6,40),(xx,-7,40)),((xx,-7,40),(xx,-7,22))):
        L.beam(mst,silver,a,b,1.2,1.1)
    # Upper machinery room with deep framing at the rear.
    box(mst,sheet,x0+2,x0+10,-7,7,66.8,74.9)
    box(mst,galvanized,x0+1.7,x0+10.3,-7.3,7.3,74.9,75.3)
    for y in (-10,10):
        L.beam(mst,ochre,(x0+1,y,69.8),(x1-1,y,69.8),.48)
    L.beam(mst,ochre,(PARK+2,-10,69.5),(PARK+2,10,69.5),.56)
    # Four slender tapered lightning towers, with thin upper rod and perimeter wires.
    positions=[(-87,-33),(28,-33),(28,33),(-87,33)]
    tips=[]
    for i,(x,y) in enumerate(positions):
        lt=L.node(f"lightning_tower_{i}",(x,y,GRADE),root)
        box(lt,concrete,x-3.1,x+3.1,y-3.1,y+3.1,GRADE,GRADE+.3)
        heights=[GRADE+.3+i*6.5 for i in range(11)]
        for j in range(4):
            a=pi/4+j*pi/2
            b=a+pi/2
            for k,(z,h) in enumerate(zip(heights,heights[1:])):
                r0=3.8-(2.83*k/10)
                r1=3.8-(2.83*(k+1)/10)
                p=(x+r0*cos(a),y+r0*sin(a),z)
                q=(x+r1*cos(a),y+r1*sin(a),h)
                u=(x+r0*cos(b),y+r0*sin(b),z)
                v=(x+r1*cos(b),y+r1*sin(b),h)
                slender_member(lt,galvanized,p,q,.17)
                slender_member(lt,galvanized,p,u,.115)
                slender_member(lt,galvanized,p,v,.095)
                slender_member(lt,galvanized,u,q,.095)
        top=heights[-1]
        L.cylinder(lt,mast_pole,.25,top, GRADE+88,12,xy=(x,y))
        tips.append(Vector((x,y,GRADE+88)))
    for a,b in zip(tips,tips[1:]+tips[:1]):
        cable=L.node(f"lightning_wire_{len([o for o in bpy.data.objects if o.name.startswith('lightning_wire_')])}",parent=root)
        for i in range(5):
            p=a.lerp(b,i/5); q=a.lerp(b,(i+1)/5)
            p.z-=2.7*sin(pi*i/5); q.z-=2.7*sin(pi*(i+1)/5)
            L.tube(cable,galvanized,p,q,.035,6)
    articulation={"mst":{"type":"translation","axis":[1,0,0],"parked_m":0,
                         "service_m":WORK-PARK,"travel_m":WORK-PARK,
                         "default":"parked","axis_estimated":True}}
    for i,z in enumerate(ARM_LEVELS):
        articulation[f"service_arm_{i}"]={"axis":[0,1,0],"retracted_deg":0,
            "deployed_deg":-90,"default":"retracted"}
    L.export(OUT,asset="Cape Canaveral SLC-40, Titan IVB/Centaur (Cassini 1997)",
        references=REFERENCES, reference_dimensions_m={
            "vehicle_actual_height":55.7784,"vehicle_asset_height":51,
            "mobile_service_tower_height":80.772,"mst_footprint":[30,38],
            "umbilical_tower_height":49.4,"umbilical_tower_footprint":[6.2,7.1],
            "mst_travel":WORK-PARK,"lightning_tower_height":88,
            "local_grade_y":GRADE,"scene_ground_y":FLOOR,"flame_bucket_width":10,
            "arm_heights":list(ARM_LEVELS)},articulation=articulation,
        notes=[
            "User-provided collage: upper center rocket 387 px, UT 342 px; right siding width about 40 px over 330 px height. Lower right MST 160 x 245 px projected, open base 55 px and exposed top 35 px. Four tapered lightning towers, gray siding, dark frame and external ducts.",
            "MST 265 ft verified by US Air Force. NASA Cassini 183 ft; existing model is 51 m high and has booster centers diagonally ±(2.171,2.171) in Blender XY; shoes fitted to actual model without rescaling.",
            "Estimated: UT height/width, six arm levels/numbers/hinges and closed geometry, MST footprint/travel and working position, siding rear surfaces, pipe routes, rail gauges, deck elevation, rail bearers and flame bucket geometry, lightning mast dimensions and wire routes, equipment shed position/color and transporter hardware.",
            "Lowest vertex Y=-6.2 m, surrounding app ground; modeled apron grade -3.4 m and all external apron walls reach -6.2 m. Hollow exhaust channel and suppression manifolds.",
            "Orientation: +X UT, MST parks on -X, so service motion +X by 53 m. Relative orientation consistent with EA plan, absolute compass bearing unverified. Launch-ready default arms retracted."
        ],photo_reference="User supplied slc40_titan.jpg")


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.context.scene.objects)-before


def geometry(objects):
    verts,faces=[],[]
    for o in sorted(objects,key=lambda o:o.name):
        if o.type=="MESH":
            o.data.calc_loop_triangles()
            faces.extend(tuple(len(verts)+i for i in f.vertices) for f in o.data.loop_triangles)
            verts.extend(o.matrix_world@v.co for v in o.data.vertices)
    return verts,faces


def section(shape,z,extent=12):
    points,faces=shape
    result=[]
    for face in faces:
        v=[points[i] for i in face]
        hits=[a.lerp(b,(z-a.z)/(b.z-a.z)) for a,b in zip(v,v[1:]+v[:1])
              if min(a.z,b.z)<=z<max(a.z,b.z)]
        if len(hits)==2 and any(max(abs(p.x),abs(p.y))<extent for p in hits):
            result.append([[round(p.x,4),round(p.y,4)] for p in hits])
    return result


def tree(shape):
    return BVHTree.FromPolygons(*shape,all_triangles=True)


def review(folder, render=True):
    folder.mkdir(parents=True,exist_ok=True)
    L.reset()
    pad,rocket=load(OUT),load(ROCKET)
    ps,rs=geometry(pad),geometry(rocket)
    attach=bpy.data.objects["attach_vehicle"]
    assert attach.matrix_world.translation.length<1e-6
    assert abs(min(p.z for p in ps[0])-FLOOR)<1e-5
    assert abs(max(p.z for p in rs[0])-51)<1e-4
    p_tree=tree(ps)
    for rise in (0,.01,.15,.5,1,3,5,10,20,30,40,50,60):
        v,f=rs
        moved=[p+Vector((0,0,rise)) for p in v]
        hits=p_tree.overlap(tree((moved,f)))
        if rise==0:
            # Only coincident skirt/seat surfaces may touch the zero plane.
            contact=[(i,j) for i,j in hits if max(ps[0][k].z for k in ps[1][i])<=1e-5
                         and min(v[k].z for k in f[j])>=-1e-5]
            print("CONTACT",len(contact))
            hits=[hit for hit in hits if hit not in contact]
        print("ASCENT",rise,"collision pairs",len(hits))
        assert not hits,(rise,len(hits))
    r_tree=tree(rs)
    arms=[bpy.data.objects[f"service_arm_{i}"] for i in range(len(ARM_LEVELS))]
    for angle in range(0,91,5):
        for arm in arms:
            arm.rotation_euler.z=-angle*pi/180
        bpy.context.view_layer.update()
        for arm in arms:
            assert not tree(geometry(arm.children_recursive)).overlap(r_tree),(arm.name,angle)
    for arm in arms:
        arm.rotation_euler.z=0
    bpy.context.view_layer.update()
    mst=bpy.data.objects["mst"]
    start=mst.location.x
    fixed_tower=tree(geometry(bpy.data.objects["tower"].children_recursive))
    for step in range(int(WORK-PARK)+1):
        mst.location.x=start+step
        bpy.context.view_layer.update()
        mst_tree=tree(geometry(mst.children_recursive))
        assert not mst_tree.overlap(r_tree),step
        assert not mst_tree.overlap(fixed_tower),("MST / UT",step)
    mst.location.x=start
    bpy.context.view_layer.update()
    cuts={}
    for z in (-5.9,-1,-.13,-.01,.01,1,5.5,12,19.2,26,33.3,36,42.5,49,51):
        cuts[str(z)]={"pad":section(ps,z),"rocket":section(rs,z)}
    (folder/"sections.json").write_text(json.dumps(cuts),encoding="utf8")
    print("CHECKS_OK 13 ascent poses, 19 arm poses, 54 MST positions, 15 sections",flush=True)
    if render:
        L.render4(folder, {
            "front":((4,0,24),(-125,125,6),68),
            "reverse":((4,0,24),(-30,-150,6),68),
            "mst":((PARK,0,37),(-125,-135,7),96),
            "wide":((-25,0,30),(-125,-180,22),160),
            "base":((0,0,-.2),(-24,24,16),24),
            "top":((-25,0,10),(0,0,150),155),
        },pixels=720,samples=6)


if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args and args[0]=="review":
        review(Path(args[1]),"no-render" not in args)
    else:
        build()
