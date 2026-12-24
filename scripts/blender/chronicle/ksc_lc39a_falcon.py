"""LC-39A, Falcon-era transporter erector and FSS. Metres, Blender Z up."""
from pathlib import Path
from math import sin, cos, radians, pi, tan
import sys
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / "ground/ksc_lc39a_falcon.glb"
GRADE = -3.4
FLOOR = -16.2
PIVOT = (0, 5.25, -2.2)
ARM_PIVOT = (18.7, 0, 62.1)
TOWER_X, TOWER_Y = 26.5, -3.0
ROOF = 69.5
JAW_HEIGHT = 56.25
JAW_PIVOT_Y = 3.35
JAW_PIVOT_X = 1.5
COLUMN_CENTER = (16.85, -3.0)
COLUMN_TOP = 34.8


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def rail(n, m, a, b, spacing=2.5):
    a, b = Vector(a), Vector(b)
    up = Vector((0, 0, 1.05))
    L.beam(n, m, a+up, b+up, .075)
    L.beam(n, m, a+up*.5, b+up*.5, .055)
    count = max(1, round((b-a).length/spacing))
    for i in range(count+1):
        p = a.lerp(b, i/count)
        L.beam(n, m, p, p+up, .075)


def slope(n, m, a, b, c, d):
    L.mesh(n, m, [a,b,c,d], [(0,1,2,3)])


def build():
    L.reset()
    concrete = L.pbr("concrete", "b7b0a3", rough=.92)
    wall = L.pbr("refractory", "8b8071", rough=.94)
    soot = L.pbr("heat_stained", "5e594e", rough=.97)
    soil = L.pbr("grass_berm", "67754d", rough=.98)
    road = L.pbr("asphalt", "777976", rough=.93)
    seam = L.pbr("expansion_joints", "827c72", rough=.95)
    white = L.pbr("erector_white", "dddcd3", .12, .53)
    light = L.pbr("steel_light", "a9aaa3", .42, .58)
    steel = L.pbr("structural_steel", "494b4a", .45, .61)
    charcoal = L.pbr("tower_lattice", "303435", .35, .76)
    screen = L.pbr("dark_screen", "242829", .18, .86)
    black = L.pbr("flexible_boots", "151719", .06, .9)
    glass = L.pbr("arm_glazing", "2c434e", .35, .23)
    ochre = L.pbr("safety_yellow", "bc9c4e", .15, .7)
    lum = L.pbr("lamp_faces", "e2dfc7", .12, .3)

    root = L.node("ksc_lc39a_falcon")
    L.node("attach_vehicle", parent=root)
    pad = L.node("pad", (0,0,GRADE), root)
    trench = L.node("flame_trench", (0,0,FLOOR), root)
    table = L.node("launch_mount", parent=root)
    tower = L.node("tower", (TOWER_X,TOWER_Y,GRADE), root)
    back = L.node("strongback", PIVOT, root)
    arm = L.node("crew_access_arm", ARM_PIVOT, tower)
    crew_landing = L.node("crew_access_landing", ARM_PIVOT, tower)
    side = L.node("heavy_mounts", parent=table)
    equipment = L.node("ground_equipment", (0,0,GRADE), root)

    # Apollo-era pad envelope from lc39b-shuttle. NASA's narrower 58-ft liner
    # fits inside the older asset's 24.4-m trench envelope.
    half = 8.8392
    for s in (-1,1):
        lo, hi = sorted((s*(half+.38), s*43.5))
        box(pad, concrete, lo, hi, -48.5, 48.5, FLOOR, GRADE)
        for y in range(-42,49,9):
            box(pad, seam, lo+.03, hi-.03, y-.015, y+.015, GRADE, GRADE+.012)
        for x in range(13,43,7):
            a = s*x
            box(pad, seam, a-.015, a+.015, -48.45,48.45,GRADE,GRADE+.012)
        # Sloped shoulders and full-depth end skirts prevent exposed voids.
        slope(pad, soil, (s*43.5,-48.5,GRADE),(s*53.55,-48.5,FLOOR),
              (s*53.55,48.5,FLOOR),(s*43.5,48.5,GRADE))
        for y in (-48.5,48.5):
            L.mesh(pad, soil, [(s*43.5,y,GRADE),(s*53.55,y,FLOOR),
                  (s*43.5,y,FLOOR)], [(0,1,2)])
        inner = s*half
        x0,x1 = sorted((inner,inner+s*.38))
        box(trench, wall, x0,x1,-48.5,48.5,FLOOR+.24,GRADE-.03)
        for y in range(-45,48,5):
            box(trench, soot, *sorted((inner-s*.025,inner)),y-.025,y+.025,FLOOR+.25,GRADE-.15)
        # Access road climbs from the truncated south approach at 5 degrees.
        x0,x1=sorted((s*9.4,s*19.4))
        top_end=GRADE-49*tan(radians(5))
        slope(pad, road, (x0,48.5,GRADE),(x1,48.5,GRADE),(x1,97.5,top_end),(x0,97.5,top_end))
        for x in (x0,x1):
            slope(pad, concrete,(x,48.5,GRADE),(x,97.5,top_end),(x,97.5,FLOOR),(x,48.5,FLOOR))
        slope(pad, concrete,(x0,97.5,top_end),(x1,97.5,top_end),(x1,97.5,FLOOR),(x0,97.5,FLOOR))
        outer=s*19.4
        slope(pad,soil,(outer,48.5,GRADE),(outer,97.5,top_end),
              (s*30,97.5,FLOOR),(s*43.5,48.5,FLOOR))
    box(trench, soot,-half,half,-48.5,48.5,FLOOR,FLOOR+.25)
    # Refractory deflector slopes keep the plume path unobstructed under the mount.
    for s in (-1,1):
        slope(trench, wall, (-8.4,0,-7.2),(8.4,0,-7.2),(8.4,s*17,FLOOR+.3),(-8.4,s*17,FLOOR+.3))
        for x in (-6.0,-3.0,0,3.0,6.0):
            L.beam(trench, soot,(x,0,-7.19),(x,s*17,FLOOR+.31),.055)
        rail(pad,light,(s*9.3,s*12,GRADE),(s*9.3,s*47,GRADE),3)

    # Fixed table has a shared open throat. No slab under the 27 engine bells.
    for s in (-1,1):
        y=s*3.35
        box(table,steel,-8.7,8.7,y-1.15,y+1.15,GRADE,-.19)
        box(table,light,-8.7,8.7,y-1.23,y+1.23,-.19,-.06)
        for x in (-7.8,-4.1,0,4.1,7.8):
            L.beam(table,steel,(x,y,GRADE),(x,y,-.2),.66)
            L.beam(table,steel,(x,y,GRADE),(x+(.9 if x<0 else -.9),y,-.25),.28)
        for x in (-3.72,0,3.72):
            n=table if x==0 else side
            # The exterior first-stage rim rests on four pads, outside nozzle envelope.
            for dx in (-.42,.42):
                box(n,steel,x+dx-.34,x+dx+.34,s*2.36-.47,s*2.36+.47,-1.01,-.12)
                box(n,light,x+dx-.26,x+dx+.26,s*1.80-.27,s*1.80+.27,-.32,-.002)
                L.beam(n,steel,(x+dx,s*2.45,-1.06),(x+dx,s*1.98,-.22),.25)
        rail(table,light,(-8.5,s*4.45,-.06),(8.5,s*4.45,-.06),2)
    for s in (-1,1):
        for x in (-7.8,7.8):
            L.plate(table,concrete,(x,s*3.4,GRADE-.1),(1.7,2.0,.2))
    for x in (-8.75,8.75):
        box(table,steel,x-.42,x+.42,-4.58,4.58,GRADE,-.2)
    # Erector bearings and twin hydraulic foundations.
    for x in (-2.25,2.25):
        box(table,steel,x-.65,x+.65,4.48,6.02,GRADE,-1.46)
        L.tube(table,light,(x-.78,PIVOT[1],PIVOT[2]),(x+.78,PIVOT[1],PIVOT[2]),.48,16)
        box(table,steel,x-.72,x+.72,8.1,9.7,GRADE,-2.8)

    # Broad white forward box and tapered rear truss, with service lines.
    levels = [-2.2,4,12,20,28,36,44,52,57,62.35]
    for z0,z1 in zip(levels,levels[1:]):
        w0=1.65 if z0<12 else 1.25
        w1=1.65 if z1<12 else 1.25
        f0=3.0 if z0<52 else 3.16
        f1=3.0 if z1<52 else 3.16
        rear0=6.75 if z0<12 else 5.8
        rear1=6.75 if z1<12 else 5.8
        L.mesh(back,white,[(-w0,f0,z0),(w0,f0,z0),(w1,f1,z1),(-w1,f1,z1),
                           (-w0,f0+.92,z0),(w0,f0+.92,z0),(w1,f1+.92,z1),(-w1,f1+.92,z1)],
               [(0,1,2,3),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0),(4,7,6,5)])
        for s in (-1,1):
            L.beam(back,white,(s*w0,rear0,z0),(s*w1,rear1,z1),.48)
            L.beam(back,white,(s*w0,f0+.92,z0),(s*w1,rear1,z1),.33)
            L.beam(back,white,(s*w0,rear0,z0),(s*w1,f1+.92,z1),.33)
            L.beam(back,white,(s*w0,f0+.92,z0),(s*w0,rear0,z0),.37)
        L.beam(back,white,(-w0,rear0,z0),(w0,rear0,z0),.34)
        L.beam(back,white,(-w0,rear0,z0),(w1,rear1,z1),.31)
        if z0 >= 4:
            # The side is substantially clad, while the rear face remains
            # open white lattice. Narrow panel seams follow the structural bays.
            for s in (-1,1):
                inner0,inner1 = s*(w0+.025),s*(w1+.025)
                outer0,outer1 = s*(w0+.225),s*(w1+.225)
                a,b=z0+.06,z1-.06
                verts=[(inner0,f0+.94,a),(inner0,rear0-.14,a),
                       (inner1,rear1-.14,b),(inner1,f1+.94,b),
                       (outer0,f0+.94,a),(outer0,rear0-.14,a),
                       (outer1,rear1-.14,b),(outer1,f1+.94,b)]
                faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),
                       (1,2,6,5),(2,3,7,6),(3,0,4,7)]
                L.mesh(back,white,verts,faces if s>0 else [f[::-1] for f in faces])
    # Wide foot struts, lift cylinders represented with the erector assembly.
    for s in (-1,1):
        L.beam(back,white,(s*2.25,5.25,-2.2),(s*1.25,4.4,12),.77)
        L.beam(back,white,(s*5.9,5.6,-1.2),(s*1.5,5.3,11),.65)
        L.tube(back,steel,(s*2.2,5.8,-2.1),(s*1.15,5.4,9.5),.26,12)
        L.tube(back,light,(s*2.2,5.8,-2.1),(s*1.6,5.6,5.3),.37,12)
        for k in range(3):
            L.tube(back,light,(s*(.72+k*.28),4.03,3),(s*(.72+k*.28),4.03,62.05),.075,8)
        for z in (8,20,32,44,55,61):
            L.plate(back,light,(s*1.45,4.42,z),(.48,1.05,.18))
    # Upper-stage services, short end shoes clear both the fairing and Dragon.
    for z,y in ((43,2.42),(53.4,2.42),(58.2,2.77),(60.55,2.77)):
        L.beam(back,white,(0,3.3,z-.55),(0,y+.22,z),.54)
        L.plate(back,black,(0,y+.13,z),(.68,.25,.46))
    L.plate(back,white,(0,4.22,62.45),(2.85,1.9,.34))
    rail(back,white,(-1.35,5.15,62.6),(1.35,5.15,62.6),1.2)

    # Paired white upper-stage jaws below the common fairing/trunk transition.
    # The hinge follows the transporter; both tips sweep outwards before throwback.
    for i,s in enumerate((-1,1)):
        pivot=(s*JAW_PIVOT_X,JAW_PIVOT_Y,JAW_HEIGHT)
        jaw=L.node(f"support_arm_{i}",pivot,back)
        L.cylinder(back,white,.28,JAW_HEIGHT-.46,JAW_HEIGHT+.46,16,pivot[:2])
        L.beam(back,white,(s*1.05,3.94,55.1),(s*1.5,3.35,55.98),.28)
        L.beam(back,white,(s*.65,3.91,57.02),(s*1.5,3.35,56.56),.24)
        # Polygonal curved ends wrap around the 3.7-m upper stage with clearance.
        path=[(1.5,3.35),(2.2,2.32),(2.28,1.15),(2.23,.0),
              (2.04,-.82),(1.51,-1.60)]
        for a,b in zip(path,path[1:]):
            for z in (JAW_HEIGHT-.23,JAW_HEIGHT+.23):
                L.beam(jaw,white,(s*a[0],a[1],z),(s*b[0],b[1],z),.16,.21)
        for x,y in path:
            L.beam(jaw,white,(s*x,y,JAW_HEIGHT-.23),(s*x,y,JAW_HEIGHT+.23),.17)
        for a,b in zip(path,path[1:]):
            L.beam(jaw,white,(s*a[0],a[1],JAW_HEIGHT-.23),
                   (s*b[0],b[1],JAW_HEIGHT+.23),.10)
        L.plate(jaw,light,(s*path[-1][0],path[-1][1],JAW_HEIGHT),(.27,.24,.62))
        # Visible upper plumbing support and pipe loops beside the white jaw.
        for z in (57.02,59.35):
            L.beam(back,white,(s*1.05,3.85,z),(s*1.74,3.18,z),.24)
            L.beam(back,white,(s*1.74,3.18,z),(s*1.05,3.85,z-.54),.16)
        for k in range(3):
            x=s*(1.28+.16*k)
            L.tube(back,light,(x,3.38,54.9),(x,3.38,58.87),.061,10)
            L.tube(back,light,(x,3.38,58.87),(x,3.12,59.20),.061,10)

    # Original 40-ft square FSS, charcoal wind screens hide most of the truss.
    x0,x1=TOWER_X-6.096,TOWER_X+6.096
    y0,y1=TOWER_Y-6.096,TOWER_Y+6.096
    levels=[GRADE+i*(ROOF-GRADE)/11 for i in range(12)]
    L.tower(tower,charcoal,(TOWER_X,TOWER_Y),(12.192,12.192),levels,.52)
    box(tower,steel,x0-.5,x1+.5,y0-.5,y1+.5,GRADE,GRADE+.7)
    for z in levels[1:]:
        box(tower,steel,x0,x1,y0,y1,z-.18,z+.025)
        for x in (x0,x1):
            rail(tower,light,(x,y0,z+.03),(x,y1,z+.03),2.4)
    box(tower,screen,x1-3.0,x1-1.05,y1-3.1,y1-.95,GRADE,ROOF)
    # Distinct screen strips with slots reveal the dark truss and the floor bands.
    for face in range(4):
        a,b=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)][face],[(x1,y0),(x1,y1),(x0,y1),(x0,y0)][face]
        v=Vector((b[0]-a[0],b[1]-a[1],0))
        out=Vector((v.y,-v.x,0)).normalized()*.27
        start=Vector((*a,0))+out
        for j,(z0,z1) in enumerate(zip(levels,levels[1:])):
            # Crew bridge opens through the west-face screen at the upper landing.
            if face==3 and z0<64.1 and z1>60.3:
                continue
            if j==0:
                continue
            # Darkened screen is a series of narrow solid panels with open
            # ventilation bands and seams. The lattice remains visible in gaps.
            for k in range(6):
                p=start+v*(k/6+.009)
                q=start+v*((k+1)/6-.009)
                for k2 in range(3):
                    low=z0+.55+k2*(z1-z0-1.03)/3
                    high=z0+.55+(k2+1)*(z1-z0-1.03)/3-.14
                    L.mesh(tower,screen,[(p.x,p.y,low),(q.x,q.y,low),
                        (q.x,q.y,high),(p.x,p.y,high)],[(0,1,2,3)])
            for k in range(4):
                z=z0+.85+k*(z1-z0-1.7)/3
                L.beam(tower,charcoal,(start.x,start.y,z),(start.x+v.x,start.y+v.y,z),.09,.09)
            # Wider panel frames correspond to vertical seams in photo.
            p=start+v*.5
            L.beam(tower,charcoal,(p.x,p.y,z0),(p.x,p.y,z1),.24)
        L.beam(tower,light,(*a,ROOF+.09),(*b,ROOF+.09),.16)
        rail(tower,light,(*a,ROOF+.18),(*b,ROOF+.18),2.4)
    # Stair flights and landings remain exposed on the outside behind the screen.
    for z0,z1 in zip(levels,levels[1:]):
        for j in range(10):
            z=z0+.33+(z1-z0-.6)*(j+1)/10
            L.plate(tower,steel,(x1-4.75,y0+.65+j*.31,z),(1.4,.34,.11))
        L.beam(tower,light,(x1-5.45,y0+.65,z0+.8),(x1-5.45,y0+3.75,z1+.65),.08)
    box(tower,steel,x0-.35,x1+.35,y0-.35,y1+.35,ROOF-.24,ROOF+.18)
    box(tower,steel,TOWER_X-1.05,TOWER_X+1.05,TOWER_Y-1.05,TOWER_Y+1.05,ROOF+.18,ROOF+2.8)
    L.cylinder(tower,steel,.36,ROOF+2.8,ROOF+12.8,16,(TOWER_X,TOWER_Y))
    L.cylinder(tower,light,.14,ROOF+12.8,ROOF+16.15,12,(TOWER_X,TOWER_Y))
    for s in (-1,1):
        L.beam(tower,steel,(TOWER_X+s*.96,TOWER_Y,ROOF+1),(TOWER_X,TOWER_Y,ROOF+5.7),.16)

    # The remnant side lattice visible beside the FSS in all three wide photos.
    # Its function and exact coordinates are estimated from the overlap and height.
    column=L.node("side_lattice_column",(*COLUMN_CENTER,GRADE),root)
    cx,cy=COLUMN_CENTER
    levels=[GRADE,2.0,8.5,15.0,21.5,28.0,COLUMN_TOP]
    L.tower(column,charcoal,COLUMN_CENTER,(3.1,3.1),levels,.40)
    for dx in (-1.55,1.55):
        for dy in (-1.55,1.55):
            L.plate(column,steel,(cx+dx,cy+dy,GRADE+.17),(.8,.8,.34))
    # Horizontal and diagonal links terminate on the tower face.
    for z in (4.5,17.5,30.5):
        for dy in (-1.55,1.55):
            L.beam(column,charcoal,(cx+1.55,cy+dy,z),
                   (x0,cy+dy,z),.34)
            L.beam(column,charcoal,(cx+1.55,cy+dy,z),
                   (x0,cy+dy,z+3.05),.25)
    for s in (-1,1):
        L.beam(column,charcoal,(cx+s*1.55,cy-1.55,COLUMN_TOP),
               (cx+s*1.55,cy+1.55,COLUMN_TOP),.4)

    # Crew bridge: window band, sill, lower white wedge, black flexible vestibule.
    # A fixed short landing projects out to the independent hinge.
    box(crew_landing,steel,ARM_PIVOT[0]-.12,x0,-1.45,1.45,60.85,61.17)
    L.cylinder(crew_landing,steel,.43,60.86,63.64,20,(ARM_PIVOT[0],0))
    for s in (-1,1):
        L.beam(crew_landing,steel,(x0,s*1.32,59.3),(ARM_PIVOT[0],s*1.32,60.9),.31)
    box(arm,white,3.15,18.7,-1.26,1.26,60.92,61.54)
    box(arm,white,3.15,18.7,-1.26,1.26,63.08,63.73)
    box(arm,steel,3.15,18.7,-1.12,1.12,61.54,63.08)
    for s in (-1,1):
        box(arm,glass,3.22,18.54,s*1.15-.04,s*1.15+.04,61.74,62.94)
        for k in range(10):
            x=3.25+k*1.68
            box(arm,charcoal,x-.055,x+.055,s*1.2-.03,s*1.2+.03,61.55,63.08)
    box(arm,white,2.4,3.15,-1.25,1.25,61.0,63.63)
    # Flexible boot ends at the capsule envelope without penetrating it.
    for k in range(6):
        x=1.98+k*.07
        box(arm,black,x,x+.046,-.83-.055*k,.83+.055*k,61.15,63.48)
    L.beam(arm,steel,(5.3,-1.03,60.92),(18.15,-1.03,60.55),.28)
    L.beam(arm,steel,(5.3,1.03,60.92),(18.15,1.03,60.55),.28)

    # Service racks, deluge feed, small lighting pylons and cable trays.
    for s in (-1,1):
        for y in (-11,11):
            x=s*12.4
            box(equipment,concrete,x-1.7,x+1.7,y-1.4,y+1.4,GRADE,GRADE+.26)
            box(equipment,light,x-1.25,x+1.25,y-.82,y+.82,GRADE+.26,GRADE+1.82)
            for k in range(5):
                box(equipment,steel,x-.97+k*.46,x-.85+k*.46,y-.85,y-.82,GRADE+.52,GRADE+1.49)
        L.tube(equipment,light,(s*12.0,-12,GRADE+.57),(s*12.0,14,GRADE+.57),.26,12)
        L.tube(equipment,light,(s*12.0,3.3,GRADE+.57),(s*8.85,3.3,GRADE+.57),.26,12)
        for y in (-7,-2,3,8,13):
            L.plate(equipment,steel,(s*12,y,GRADE+.27),(.73,.35,.54))
        for y in (-24,23):
            x=s*28
            L.cylinder(equipment,steel,.13,GRADE,GRADE+7.2,10,(x,y))
            L.plate(equipment,steel,(x,y,GRADE+7.2),(1.45,.26,1.02))
            for dx in (-.45,0,.45):
                for dz in (-.24,.24):
                    L.plate(equipment,lum,(x+dx,y-.16,GRADE+7.2+dz),(.33,.12,.29))
    for x in (-15,-10,10,15):
        L.cylinder(equipment,steel,.19,GRADE,GRADE+4,12,(x,-8))
        L.plate(equipment,ochre,(x,-8,GRADE+3.8),(.35,.35,.42))

    references=[
        "User supplied lc39a_falcon.jpg (Demo-2, CRS-25, dusk silhouette, crew arm closeup)",
        "User supplied slc40_falcon.jpg, right image (2016 LC-39A transporter erector white panels and white lattice)",
        "https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf",
        "https://www.nasa.gov/commercial-crew-program-press-kit/",
        "https://ntrs.nasa.gov/api/citations/19940018776/downloads/19940018776.pdf",
        "https://www3.nasa.gov/centers/kennedy/pdf/167394main_BuildingKSC-08.pdf",
        "https://ntrs.nasa.gov/api/citations/19950018159/downloads/19950018159.pdf",
        "https://www.nasa.gov/blogs/kennedy/2020/04/07/nasa-spacex-team-up-for-emergency-egress-exercise/",
        "https://www.nasa.gov/blogs/spacestation/2020/11/15/spacex-crew-1-astronauts-arrive-at-the-launch-site/",
        "Local ground/lc39b-shuttle.glb and library/falcon/falcon_{heavy,9_demo2}.glb"
    ]
    L.export(OUT,asset="ksc_lc39a_falcon",references=references,
        reference_dimensions_m={"ground_y":FLOOR,"hardstand_y":GRADE,
            "pad_half_width":53.55,"pad_half_length":48.5,"flame_trench_width":17.6784,
            "flame_trench_depth":12.8,"flame_trench_model_length":97,
            "approach_angle_deg":5,"fss_width":12.192,"fss_roof_y":ROOF,
            "lightning_tip_y":ROOF+16.15,"strongback_length":64.8,
            "crew_arm_hinge_y":62.1,"crew_arm_span":16.72,
            "support_arm_hinge_y":JAW_HEIGHT,"side_lattice_column_top_y":COLUMN_TOP,
            "side_lattice_column_width":3.1},
        articulation={
            "strongback":{"axis":[-1,0,0],"connected_deg":0,"retracted_deg":20,
                "range_deg":[0,20],"note":"Estimated launch throwback angle; 0 upright, +20 away toward -GLTF Z."},
            "support_arm_0":{"axis":[0,-1,0],"connected_deg":0,"retracted_deg":70,
                "range_deg":[0,70],"note":"Estimated release angle. Open before strongback throwback."},
            "support_arm_1":{"axis":[0,1,0],"connected_deg":0,"retracted_deg":70,
                "range_deg":[0,70],"note":"Estimated release angle. Open before strongback throwback."},
            "crew_access_arm":{"axis":[0,1,0],"connected_deg":0,"retracted_deg":90,
                "range_deg":[0,90],"note":"Estimated swing toward +GLTF Z; hide entire node for pre-arm Heavy demo."}
        },
        notes="Photo-matched Falcon-era silhouette. Estimated roof and hinge offsets, screen slots, tower interior, mast finish, strongback service shoes and plumbing, paired support jaws and adjacent side lattice column dimensions and placement, hold-down pads, deflector geometry, utilities, ramp location and truncated extent. Ground floor/skirt follows legacy LC39B extent, with documented 58-ft trench liner. Heavy side mount pads may be hidden for single core. No imported mesh or texture.",
        ground_y=FLOOR,
        visibility={"falcon-heavy-demo":{"hide":["crew_access_arm","crew_access_landing"]},
                    "crew-dragon-demo2":{"hide":["heavy_mounts"]}},
        compatible_vehicles=["library/falcon/falcon_heavy.glb","library/falcon/falcon_9_demo2.glb"])


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    for name in ("falcon_9_demo2","falcon_heavy"):
        L.reset()
        bpy.ops.import_scene.gltf(filepath=str(OUT))
        base=[o for o in bpy.context.scene.objects if o.type=="MESH"]
        ground_pts=[o.matrix_world@Vector(v) for o in base for v in o.bound_box]
        print("PAD BOUNDS",[(round(min(p[i] for p in ground_pts),3),round(max(p[i] for p in ground_pts),3)) for i in range(3)])
        arm=bpy.data.objects["crew_access_arm"]
        strong=bpy.data.objects["strongback"]
        strong.rotation_mode="XYZ"
        arm.rotation_mode="XYZ"
        jaws=[bpy.data.objects[f"support_arm_{i}"] for i in range(2)]
        for jaw in jaws:
            jaw.rotation_mode="XYZ"
        hidden=arm if name=="falcon_heavy" else bpy.data.objects["heavy_mounts"]
        for o in hidden.children_recursive:
            o.hide_render=True
        if name=="falcon_heavy":
            for o in bpy.data.objects["crew_access_landing"].children_recursive:
                o.hide_render=True
        base=[o for o in base if not o.hide_render]
        bpy.ops.import_scene.gltf(filepath=str(L.ASSETS/f"library/falcon/{name}.glb"))
        rocket=[o for o in bpy.context.scene.objects if o.type=="MESH" and o not in base and not o.hide_render]
        bpy.context.view_layer.update()
        def geometry(objects):
            verts,faces=[],[]
            for o in objects:
                off=len(verts)
                verts.extend(o.matrix_world@v.co for v in o.data.vertices)
                o.data.calc_loop_triangles()
                faces.extend(tuple(off+i for i in t.vertices) for t in o.data.loop_triangles)
            return verts,faces
        rv,rf=geometry(rocket)
        rb=BVHTree.FromPolygons(rv,rf,all_triangles=True)
        print("ROCKET",name,"bounds",[(round(min(p[i] for p in rv),3),round(max(p[i] for p in rv),3)) for i in range(3)])
        column_meshes=list(bpy.data.objects["side_lattice_column"].children_recursive)
        moving=[o for o in strong.children_recursive+arm.children_recursive if o.type=="MESH" and not o.hide_render]
        cv,cf=geometry(column_meshes)
        cb=BVHTree.FromPolygons(cv,cf,all_triangles=True)
        states=[(0,0,angle) for angle in range(0,71,5)]
        states += [(0,angle,70) for angle in range(0,91,5)]
        states += [(angle,90,70) for angle in range(0,21)]
        for tilt,swing,opening in states:
            strong.rotation_euler.x=radians(-tilt)
            arm.rotation_euler.z=radians(swing)
            for i,jaw in enumerate(jaws):
                jaw.rotation_euler.z=radians((-1 if i==0 else 1)*opening)
            bpy.context.view_layer.update()
            pv,pf=geometry(base)
            pairs=rb.overlap(BVHTree.FromPolygons(pv,pf,all_triangles=True))
            mv,mf=geometry(moving)
            column_hits=cb.overlap(BVHTree.FromPolygons(mv,mf,all_triangles=True))
            print("COLLISIONS",name,tilt,swing,opening,len(pairs),"column",len(column_hits),
                  "strongback tip",tuple(round(c,2) for c in strong.matrix_world@Vector((0,0,64.8))),
                  "arm tip",tuple(round(c,2) for c in arm.matrix_world@Vector((-16.72,0,0))))
            if pairs or column_hits:
                raise RuntimeError(f"Collision: {name}, {tilt=}, {swing=}, {opening=}, rocket={len(pairs)}, column={len(column_hits)}")
            if tilt==0 and swing==0 and opening==0:
                # Report horizontal triangle crossings by several assembly heights.
                for z in (-.51,-.1,.01,1,5,12,38,43,53,55.9,56.25,56.6,58,61.2,62.5,64):
                    def cut(v,f):
                        pts=[]
                        for t in f:
                            for a,b in zip(t,t[1:]+t[:1]):
                                p,q=v[a],v[b]
                                if (p.z-z)*(q.z-z)<0:
                                    pts.append(p.lerp(q,(z-p.z)/(q.z-p.z)))
                        return pts
                    r,p=cut(rv,rf),cut(pv,pf)
                    if r and p:
                        gap=min((a-b).length for a in r for b in p)
                        print("SECTION",name,z,"rocket x/y",
                            *(tuple(round(fn(q[i] for q in r),3) for fn in (min,max)) for i in (0,1)),
                            "sampled clearance",round(gap,3))
        strong.rotation_euler.x=0
        arm.rotation_euler.z=0
        for jaw in jaws:
            jaw.rotation_euler.z=0
        bpy.context.view_layer.update()
        target=(10,0,35)
        L.render4(folder, {
            name+"_front":(target,(0,-160,5),105),
            name+"_side":(target,(-160,0,8),105),
            name+"_oblique":((8,0,25),(-140,-160,90),130),
            name+"_jaws":((0,2,56.25),(-16,-20,13),10),
            name+"_upper":((9,0,60),(-30,-60,12),39),
            name+"_jaw_top":((0,2,56.25),(0,0,80),10),
        },pixels=680,samples=6)
        strong.rotation_euler.x=radians(-20)
        arm.rotation_euler.z=radians(90)
        for i,jaw in enumerate(jaws):
            jaw.rotation_euler.z=radians((-1 if i==0 else 1)*70)
        bpy.context.view_layer.update()
        L.render4(folder,{name+"_retracted":((7,3,35),(-100,-100,12),105),
            name+"_jaw_retracted":((0,22,53),(-16,-20,13),24)},pixels=680,samples=6)

if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    build()
    if args:
        review(Path(args[0]))
