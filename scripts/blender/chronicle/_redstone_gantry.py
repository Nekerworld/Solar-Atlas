"""Shared Noble A-frame service stand for LC-5 and LC-26, Blender +Z up."""
from pathlib import Path
from math import pi, sin, cos, radians
import json
import sys
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, str(Path(__file__).parent))
import _lib as L

GROUND = -1.55
APRON = -1.25
TRAVEL = 8.5
GAUGE = 5.6
HEIGHT = 34.0614
MUSEUM = "https://ccspacemuseum.org/artifacts/launch-complex-26-gantry/"
HISTORY = "https://ccspacemuseum.org/wp-content/uploads/displays/LC26gantry/Cape_Canaveral_Noble_Endeavor_v1.5.2.pdf"


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def rail(n, m, a, b, step=1.0, h=.99):
    a,b = Vector(a),Vector(b)
    up=Vector((0,0,h))
    for f in (.48,1):
        L.beam(n,m,a+up*f,b+up*f,.043)
    count=max(1,round((b-a).length/step))
    for i in range(count+1):
        p=a.lerp(b,i/count)
        L.beam(n,m,p,p+up,.045)


def materials():
    colors = {
        "red": ("a43323",.25,.64), "red_dark": ("742b25",.35,.62),
        "white": ("d8d7ce",.12,.6), "teal": ("33776c",.2,.55),
        "orange": ("c85f27",.2,.62), "window": ("364c47",.25,.33),
        "steel": ("737777",.5,.53), "grating": ("5e5c53",.4,.74),
        "concrete": ("b5afa0",.0,.87), "joint": ("6f6c64",.0,.9),
        "black": ("373735",.45,.65), "lamp": ("eadfbc",.03,.38),
        "cable": ("323533",.15,.76), "cream": ("c5c0ae",.12,.7),
        "rubber": ("30302b",.0,.91),
    }
    return {name:L.pbr(name,*v) for name,v in colors.items()}


def civil(root, m, lc5):
    n=L.node("apron",parent=root)
    # Concrete pavement extends to the exact runtime ground height.
    for i in range(5):
        for j in range(4):
            x=-18+i*12
            y=-21+j*10.5
            box(n,m["concrete"],x+.014,x+11.986,y+.014,y+10.486,GROUND,APRON)
    # Dark sealant at the expansion joints.
    for i in range(1,5):
        box(n,m["joint"],-18+i*12-.014,-18+i*12+.014,-21,21,GROUND,APRON-.018)
    for j in range(1,4):
        box(n,m["joint"],-18,42,-21+j*10.5-.014,-21+j*10.5+.014,GROUND,APRON-.018)
    n=L.node("gantry_track",parent=root)
    for y in [-GAUGE/2,GAUGE/2]:
        box(n,m["joint"],-15,40,y-.48,y+.48,APRON+.006,APRON+.045)
        for x in range(-14,40):
            box(n,m["steel"],x-.15,x+.15,y-.39,y+.39,APRON+.046,APRON+.105)
        box(n,m["black"],-15,40,y-.10,y+.10,APRON+.105,APRON+.19)
        box(n,m["steel"],-15,40,y-.06,y+.06,APRON+.19,APRON+.24)
    # Cableway and removable covers, offset from the railway.
    for i in range(17):
        x=-17+i*1.4
        box(n,m["steel"],x,x+1.35,-5.9,-5.33,APRON+.015,APRON+.065)
    n=L.node("launch_mount",parent=root)
    # Open circular steel launch table and four supporting feet.
    L.lathe(n,m["black"],[(.65,-.26),(1.35,-.26),(1.35,-.12),(.65,-.12),(.65,-.26)],48)
    for i in range(4):
        a=pi/4+i*pi/2
        u=Vector((cos(a),sin(a),0))
        xy=u*1.13
        L.plate(n,m["steel"],(*xy.xy,APRON+.08),(.58,.58,.16),a)
        L.beam(n,m["black"],u*1.38+Vector((0,0,APRON+.16)),
               u*1.10+Vector((0,0,-.25)),.24)
        L.plate(n,m["steel"],(*(u*.95).xy,-.06),(.38,.28,.12),a)
        L.tube(n,m["steel"],u*1.42+Vector((0,0,-1.02)),u*.97+Vector((0,0,-.22)),.055)
    # Shallow above-grade blast deflector; its mouth is open to +/−Y.
    L.plate(n,m["steel"],(0,0,APRON+.075),(2.4,3.7,.15))
    for side in [-1,1]:
        L.plate(n,m["steel"],(0,side*.68,APRON+.28),(1.35,1.40,.13),
                Matrix.Rotation(side*radians(-17),3,"X"))
    for side in [-1,1]:
        box(n,m["steel"],side*1.65-.14,side*1.65+.14,-1.6,1.6,APRON+.03,APRON+.36)
    # Small service steps and feed-line fittings.
    for k in range(4):
        box(n,m["grating"],-2.35+k*.22,-2.13+k*.22,-.57,.57,APRON,APRON+.22*(k+1))
    for y in [-1.9,1.9]:
        L.tube(n,m["steel"],(1.85,y,APRON+.05),(2.2,y,APRON+.05),.095)
        L.tube(n,m["steel"],(2.2,y,APRON+.05),(2.2,y,APRON+.7),.095)


def gantry(root,m,lc5):
    # Geometry in service coordinates, shifted into parked coordinates when built.
    x=TRAVEL
    n=L.node("mst",(x+3.9,0,APRON+.24),root)
    def p(xyz):
        return (xyz[0]+x,xyz[1],xyz[2])
    def b(mat,a,c,w,d=None):
        L.beam(n,m[mat],p(a),p(c),w,d)
    def bx(mat,x0,x1,y0,y1,z0,z1):
        box(n,m[mat],x0+x,x1+x,y0,y1,z0,z1)
    def r(mat,a,c,step=1,h=.99):
        rail(n,m[mat],p(a),p(c),step,h)

    # Four rail trucks, rigid wide bed and pivot brackets.
    for y in [-GAUGE/2,GAUGE/2]:
        for a in [2.45,7.20]:
            bx("red_dark",a-.62,a+.62,y-.42,y+.42,APRON+.29,APRON+.95)
            for offset in [-.42,.42]:
                L.tube(n,m["black"],p((a+offset,y-.24,APRON+.52)),
                       p((a+offset,y+.24,APRON+.52)),.30,16)
            bx("red",a-.65,a+.65,y-.48,y+.48,APRON+.85,APRON+1.14)
        bx("red",1.95,7.75,y-.32,y+.32,APRON+1.14,APRON+1.55)
    for a in [2.55,7.18]:
        bx("red_dark",a-.23,a+.23,-3.03,3.03,APRON+1.24,APRON+1.65)
    bx("cream",5.65,7.50,-1.8,1.8,APRON+1.65,APRON+3.76)
    bx("red",5.55,7.60,-1.9,1.9,APRON+3.76,APRON+3.91)
    bx("window",5.61,5.66,-.75,.75,APRON+2.75,APRON+3.36)

    # Narrow, open-faced, tapering derrick. Front legs lean only slightly,
    # rear legs converge sharply to the head; visible A shape on the sides.
    levels=[APRON+1.6,3.5,6.5,9.5,12.5,15.5,18.5,21.5,25.,28.5,31.5,APRON+HEIGHT-.9]
    def corners(z):
        t=(z-levels[0])/(levels[-1]-levels[0])
        front=2.25+1.15*t
        back=7.35-1.75*t
        half=2.80-1.78*t
        return [(front,-half,z),(back,-half,z),(back,half,z),(front,half,z)]
    for za,zb in zip(levels,levels[1:]):
        lo,hi=corners(za),corners(zb)
        for i in range(4):
            b("red",lo[i],hi[i],.24 if za<20 else .17)
            j=(i+1)%4
            b("red",lo[i],lo[j],.15)
            # Open front face to permit access; diagonal braces on rear and side faces.
            if i!=3:
                b("red",lo[i],hi[j],.105)
                b("red_dark",lo[j],hi[i],.075)
        if zb==levels[-1]:
            for i in range(4):
                b("red",hi[i],hi[(i+1)%4],.17)
    # Two elevators and guides on each side of the mast.
    for s in [-1,1]:
        for a in [3.0,3.78]:
            b("steel",(a,s*2.08,APRON+1.7),(a,s*1.43,27.9),.075)
        bx("red",2.83,3.95,s*2.12-.62,s*2.12+.62,3.3,5.35)
        bx("window",2.81,2.85,s*2.12-.42,s*2.12+.42,4.2,4.98)
    # Five cantilevered U-shaped decks. Open passage toward vehicle and
    # between the wings remains clear at every stage of gantry travel.
    levels = [7.7,10.6,13.7,16.2,19.0] if lc5 else [7.4,10.4,13.25,15.95,18.6]
    for i,z in enumerate(levels):
        width=([3.55,4.15,4.48,4.3,2.80] if lc5 else [3.55,4.15,4.48,4.3,3.65])[i]
        front=([-1.7,-2.1,-2.5,-2.15,-1.25] if lc5 else [-1.7,-2.1,-2.5,-2.15,-1.8])[i]
        back=6.3
        gap=1.23
        # Deck frame, rear link, and separate wings.
        for s in [-1,1]:
            y0,y1=sorted((s*gap,s*width))
            bx("red",front,back,y0,y1,z-.31,z-.09)
            bx("grating",front+.03,back-.03,y0+.025,y1-.025,z-.085,z)
            b("red",(front,s*(width-.13),z-.31),(3.35,s*(width-.62),z-1.27),.16)
            b("red",(3.35,s*(width-.62),z-1.27),(5.65,s*(width-.62),z-.16),.16)
            # Exterior room panels. Low LC-5 levels have orange fascias,
            # upper machinery enclosure is blue-green. LC-26 has white louvers.
            enclosed=(lc5 and i in (1,3,4)) or (not lc5 and i in (2,3,4))
            color=("teal" if i==3 else "orange") if lc5 else "white"
            if enclosed:
                h=2.20 if i in (3,4) else 1.47
                outer=s*width
                panel_top=z+h if lc5 else z+h*.74
                bx(color,front+.07,back-.32,outer-.055,outer+.055,z+.04,panel_top)
                bx(color,front+.035,front+.15,y0+.03,y1-.03,z+.04,panel_top)
                if not lc5:
                    bx("white",front+.035,front+.15,y0+.03,y1-.03,z+h-.12,z+h-.045)
                    bx("white",front+.07,back-.32,outer-.055,outer+.055,z+h-.12,z+h-.045)
                bx("red",front-.02,back-.25,y0+.005,y1-.005,z+h,z+h+.13)
                # Repeated frame divisions and windows/louver blades on side & front.
                for j in range(5):
                    a=front+.4+j*(back-front-.9)/5
                    bx("white" if lc5 and i==3 else "steel",a-.032,a+.032,outer-.075,outer+.075,z+.08,z+h-.06)
                    if lc5 and i==3:
                        bx("window",a+.06,a+(back-front-.9)/5-.07,outer-.07,outer+.07,z+.65,z+h-.23)
                    elif not lc5:
                        for k in range(4):
                            bx("cream",a+.065,a+(back-front-.9)/5-.07,outer-.07,outer+.07,z+.22+k*.105,z+.26+k*.105)
                for j in range(1,5):
                    y=y0+(y1-y0)*j/5
                    bx("white" if not lc5 else color,front+.015,front+.05,y-.035,y+.035,z+.09,z+h-.03)
                # Face panels visible in the close-up photograph.
                for j in range(4):
                    a=y0+.12+(y1-y0-.24)*j/4
                    c=a+(y1-y0-.24)/4-.07
                    if lc5 and i==3:
                        bx("window",front+.014,front+.034,a,c,z+.65,z+h-.23)
                    elif not lc5:
                        for k in range(5):
                            bx("cream",front+.014,front+.032,a,c,z+.19+k*.095,z+.23+k*.095)
                r("white" if not lc5 else "red",(front+.17,s*gap,z),(back-.3,s*gap,z))
            else:
                c="red" if lc5 else "white"
                r(c,(front,s*gap,z),(front,s*width,z))
                r(c,(front,s*width,z),(back,s*width,z))
                r(c,(front,s*gap,z),(back,s*gap,z))
            # Hanging illumination under each deck.
            for a in [front+.8,1.4,4.9]:
                L.cylinder(n,m["lamp"],.16,z-.37,z-.30,12,xy=(a+x,s*(gap+.55)))
        bx("red",1.36,back,-gap,gap,z-.31,z-.09)
        bx("grating",1.4,back-.03,-gap+.015,gap-.015,z-.085,z)
        r("red",(1.40,-gap,z),(1.40,gap,z))
    # Top traveling hoist/short hammerhead, ladder and upper rail.
    top=APRON+HEIGHT
    for y in [-.92,.92]:
        b("red",(1.1,y,top-.9),(7.45,y,top-.9),.19)
        b("red",(1.1,y,top),(7.45,y,top),.15)
        for a in range(1,7):
            b("red",(a,y,top-.9),(a+1,y,top),.10)
    for a in [1.1,2.6,4.2,5.8,7.45]:
        b("red",(a,-.92,top),(a,.92,top),.12)
        b("red",(a,-.92,top-.9),(a,.92,top-.9),.12)
    bx("steel",2.0,3.0,-.7,.7,top-1.25,top-.9)
    b("cable",(2.5,0,top-1.25),(2.5,0,top-3.2),.035)
    bx("red_dark",2.32,2.68,-.23,.23,top-3.45,top-3.2)
    for a in [3.1,3.6]:
        b("white",(a,-1.07,21.4),(a,-1.07,top-.9),.055)
    for z in [21.5+i*.39 for i in range(28)]:
        b("white",(3.1,-1.07,z),(3.6,-1.07,z),.045)
    return n,levels


def cherry_picker(root,m):
    # Wheeled mobile egress tower, with a lattice elbow and suspended basket.
    base=(20.0,-7.2,APRON+.65)
    n=L.node("tower",base,root)
    x,y,z=base
    box(n,m["cream"],x-2.4,x+2.4,y-1.26,y+1.26,APRON+.38,APRON+.99)
    box(n,m["cream"],x-.9,x+1.8,y-.95,y+.95,APRON+.99,APRON+1.65)
    for a in [-1.7,1.7]:
        for s in [-1,1]:
            L.tube(n,m["rubber"],(x+a,y+s*1.28,APRON+.52),(x+a,y+s*1.62,APRON+.52),.52,16)
    for a in [-2.55,2.55]:
        L.beam(n,m["steel"],(x+a,y,APRON+.8),(x+a,y+2.4,APRON+.8),.19)
        L.beam(n,m["steel"],(x+a,y+2.4,APRON+.8),(x+a,y+2.4,APRON+.08),.14)
    arm=L.node("service_arm_0",base,n)
    # Two lattice links, broad at ground and narrow at top.
    def lattice(a,b,wa,wb,bays):
        a,b=Vector(a),Vector(b)
        d=(b-a).normalized()
        lateral=Vector((0,1,0))
        normal=d.cross(lateral).normalized()
        def pts(t):
            c=a.lerp(b,t)
            w=wa*(1-t)+wb*t
            return [c+(lateral*i+normal*j)*w/2 for i,j in [(-1,-1),(-1,1),(1,1),(1,-1)]]
        for i in range(bays):
            lo,hi=pts(i/bays),pts((i+1)/bays)
            for j in range(4):
                k=(j+1)%4
                L.beam(arm,m["white"],lo[j],hi[j],.095)
                L.beam(arm,m["white"],lo[j],lo[k],.075)
                L.beam(arm,m["white"],lo[j],hi[k],.068)
                if i==bays-1:
                    L.beam(arm,m["white"],hi[j],hi[k],.075)
    elbow=(x+2.5,y,25.8)
    tip=(x-19.35,y,20.85)
    lattice((x,y,z+.75),elbow,1.55,.82,13)
    lattice(elbow,tip,.93,.62,17)
    for s in [-1,1]:
        L.tube(arm,m["steel"],(x+1,y+s*.32,z+.6),(x+1.8,y+s*.32,12),.105)
        L.beam(arm,m["white"],(tip[0],y+s*.57,tip[2]),(tip[0],y+s*.57,19.08),.08)
    bx=tip[0]
    box(arm,m["orange"],bx-.58,bx+.58,y-.7,y+.7,18.15,18.33)
    for s in [-1,1]:
        box(arm,m["orange"],bx-.58,bx+.58,y+s*.7-.04,y+s*.7+.04,18.33,19.07)
    box(arm,m["orange"],bx-.58,bx-.50,y-.66,y+.66,18.33,19.07)
    rail(arm,m["orange"],(bx+.58,y-.7,18.33),(bx+.58,y+.7,18.33),.7,.74)
    return {"service_arm_0":{"axis":[0,1,0],"default_deg":0,"parked_deg":0,"service_deg":-20.4,
                             "notes":"Rotate the mobile egress boom about its base toward the capsule after the gantry is parked."}}


def umbilical(root,m):
    base=(-1.85,0,APRON+.12)
    n=L.node("tower",base,root)
    L.plate(n,m["steel"],(-1.85,0,APRON+.06),(.85,.85,.12))
    arm=L.node("umbilical_0",base,n)
    # Slim service column with two cables leading to the first-stage skin.
    L.tube(arm,m["steel"],base,(-1.85,0,11.15),.095,12)
    for s in [-1,1]:
        L.tube(arm,m["black"],(-1.85,s*.13,APRON+.2),(-1.85,s*.13,10.95),.038,8)
    for z in [1.9,10.4]:
        L.tube(arm,m["steel"],(-1.85,0,z),(-.97,0,z),.052,12)
        L.plate(arm,m["black"],(-.94,0,z),(.05,.17,.18))
    # Default is withdrawn away from the rocket. The pivot is the hinge at its foot.
    L.merge()
    arm.rotation_euler.y=radians(-12)
    return {"umbilical_0":{"axis":[0,0,-1],"default_deg":-12,"connected_deg":0,
                            "retracted_deg":-12,"notes":"Blender +Y maps to glTF -Z. Rotate from connected pose."}}


def utilities(root,m,lc5):
    n=L.node("utilities",parent=root)
    for x,y in [(-11,-12),(10,14),(32,10)]:
        L.cylinder(n,m["steel"],.10,APRON,APRON+5.2,12,xy=(x,y))
        L.beam(n,m["steel"],(x,y,APRON+5.0),(x+.66,y,APRON+5.0),.075)
        L.plate(n,m["lamp"],(x+.68,y,APRON+4.91),(.36,.30,.13))
    # Small pump and generator structures, plus local fuel truck revetment.
    if lc5:
        box(n,m["cream"],-11,-6,7,10.2,APRON,APRON+2.7)
        box(n,m["concrete"],-11.15,-5.85,6.85,10.35,APRON+2.7,APRON+2.85)
        box(n,m["black"],-9.7,-8.5,6.97,7.02,APRON+.05,APRON+2.06)
        for x in [-5,-3.3]:
            L.cylinder(n,m["cream"],.59,APRON+.15,APRON+1.28,20,xy=(x,8.1))
            L.lathe(n,m["steel"],[(.59,APRON+1.28),(.42,APRON+1.47),(.12,APRON+1.54)],20,xy=(x,8.1))
    else:
        box(n,m["concrete"],-13,-7,8,12,APRON,APRON+2.8)
        box(n,m["concrete"],-13.15,-6.85,7.85,12.15,APRON+2.8,APRON+3)
        box(n,m["steel"],-11.3,-9.9,7.96,8.015,APRON+.05,APRON+2.12)
        box(n,m["concrete"],-15,-6,-15,-14.3,APRON,APRON+1.7)
        box(n,m["concrete"],-15,-14.3,-14.3,-10.0,APRON,APRON+1.7)
        for x in [-2.5,2.5]:
            L.tube(n,m["steel"],(x,4.6,APRON+.1),(x,4.6,APRON+.8),.085)
            L.tube(n,m["steel"],(x,4.6,APRON+.8),(x*.8,3.95,APRON+1.05),.09)
    for x in [-9,-6,8]:
        box(n,m["cream"],x-.45,x+.45,-4.05,-3.50,APRON+.025,APRON+.82)
        box(n,m["steel"],x-.47,x+.47,-4.07,-3.48,APRON+.82,APRON+.87)


def build(lc5):
    L.reset()
    name="cape_lc5" if lc5 else "cape_lc26"
    file=L.ASSETS/"ground"/(name+".glb")
    m=materials()
    root=L.node(name)
    L.node("attach_vehicle",parent=root)
    civil(root,m,lc5)
    _,levels=gantry(root,m,lc5)
    articulation={"mst":{"axis":[1,0,0],"service_m":0,"parked_m":TRAVEL,
                         "default_m":TRAVEL,"service_offset_from_file_m":[-TRAVEL,0,0],
                         "origin_reference":"parked position"}}
    articulation.update(cherry_picker(root,m) if lc5 else umbilical(root,m))
    utilities(root,m,lc5)
    refs=[MUSEUM,HISTORY]
    refs += ["https://npgallery.nps.gov/GetAsset/f95698b5-48ae-43ef-b7f1-3115c82be286#page=5",
             "https://www.nasa.gov/history/SP-4001/p2b.htm",
             "https://www.nasa.gov/mission/mercury-redstone-3-freedom-7/"] if lc5 else [
             "https://ccspacemuseum.org/artifacts/launch-complex-26-launch-pads/",
             "https://www.nasa.gov/wp-content/uploads/2018/01/from_a-4_to_explorer_i_debus.pdf#page=9",
             "https://science.nasa.gov/mission/explorer-1/"]
    L.export(file,asset="Cape Canaveral LC-5 | Freedom 7 (1961)" if lc5 else "Cape Canaveral LC-26A | Explorer 1 (1958)",
             references=refs,reference_dimensions_m={
                 "gantry_height_above_apron":HEIGHT,"lc26_blueprint_height":HEIGHT,
                 "lc5_140_ft_historical_record":42.672,"model_work_deck_y":levels,
                 "estimated_rail_gauge":GAUGE,"estimated_gantry_travel":TRAVEL,
                 "estimated_launch_table_outside_diameter":2.7,"launch_table_throat_diameter":1.3,
                 "rocket_glb_height":25.4 if lc5 else 21.2,"apron_y":APRON,"runtime_ground_y":GROUND},
             articulation=articulation,ground_y_m=GROUND,apron_y_m=APRON,
             notes="Separate launcher placed at attach_vehicle (0,0,0). +X gantry park direction; default launch configuration. Open steel table with four support shoes and above-grade exhaust deflector. Five movable work platforms are represented at mission-specific working heights.",
             estimated_or_simplified={
                 "photo":"User-provided lc5_lc26.jpg, top three LC-5, bottom three LC-26.",
                 "gantry":"Estimate: girder section sizes, rear bracing, lift cars, crane, work deck elevations and plan, tracks and travel. LC-26 blueprint gives 111 ft 9 in. LC-5 140 ft record differs from supplied photo proportions; near-twin LC-26 height used as an estimate for LC-5. Colors of visible LC-5 teal/orange and LC-26 white cladding/red steel follow supplied photos; hidden sides, upper panel arrangement and saturation estimated.",
                 "civil":"Estimate: apron boundaries, rail orientation/geographic bearing, table height/legs, shoe sizes, blast deflector and cableway routing; existing vehicle geometry governs clearance.",
                 "utilities":"Estimate: equipment placement, pump/utility buildings, light and line details.",
                 "arm":"Estimate: cherry-picker linkage, cage size, wheeled undercarriage, pivot and sweep; shape follows LC-5 center photo." if lc5 else "Estimate: umbilical post height, tip contacts, pivot and retraction angle; no close-up of foot/hinge.",
             })


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return list(set(bpy.context.scene.objects)-before)


def geometry(objects):
    pts,faces=[],[]
    for o in objects:
        if o.type=="MESH":
            o.data.calc_loop_triangles()
            faces.extend(tuple(len(pts)+i for i in t.vertices) for t in o.data.loop_triangles)
            pts.extend(o.matrix_world@v.co for v in o.data.vertices)
    return pts,faces


def bvh(data, lift=0):
    pts,faces=data
    if lift:
        pts=[p+Vector((0,0,lift)) for p in pts]
    return BVHTree.FromPolygons(pts,faces,all_triangles=True)


def section(data,z):
    pts,faces=data
    segments=[]
    for f in faces:
        v=[pts[i] for i in f]
        cuts=[a.lerp(b,(z-a.z)/(b.z-a.z)) for a,b in zip(v,v[1:]+v[:1]) if min(a.z,b.z)<=z<max(a.z,b.z)]
        if len(cuts)==2:
            segments.append([[round(p.x,4),round(p.y,4)] for p in cuts])
    return segments


def review(lc5,folder):
    folder=Path(folder)
    folder.mkdir(exist_ok=True,parents=True)
    name="cape_lc5" if lc5 else "cape_lc26"
    L.reset()
    pad=load(L.ASSETS/"ground"/(name+".glb"))
    rocket=load(L.ASSETS/"library/early_missions"/("mercury_redstone.glb" if lc5 else "juno_i.glb"))
    pdata,rdata=geometry(pad),geometry(rocket)
    print("CHECK",name,"GROUND",min(p.z for p in pdata[0]),"ATTACH",tuple(bpy.data.objects["attach_vehicle"].matrix_world.translation))
    rt=bvh(rdata)
    # All other geometry can be checked with full triangle BVH. At Y=0
    # coplanar support contacts are permissible; test immediately above them.
    contact=bvh(pdata).overlap(rt)
    max_pad_contact_z=max((max(pdata[0][j].z for j in pdata[1][a]) for a,b in contact),default=0)
    print("CHECK",name,"STOCK",len(contact),"CONTACT_MAX_Z",max_pad_contact_z)
    assert max_pad_contact_z < 1e-5, "Contact above vehicle support plane"
    for rise in [.001,.1,.5,1,2,5,10,15,20,25,30,35,45]:
        collisions=len(bvh(pdata).overlap(bvh(rdata,rise)))
        print("CHECK",name,"ASCENT",rise,collisions)
        assert not collisions
    mst=bpy.data.objects["mst"]
    rest=mst.location.copy()
    fixed=bvh(geometry(bpy.data.objects["utilities"].children_recursive))
    for i in range(26):
        mst.location=rest+Vector((-TRAVEL*i/25,0,0))
        bpy.context.view_layer.update()
        overlaps=bvh(geometry(mst.children_recursive)).overlap(rt)
        if overlaps: print("CHECK",name,"MST_COLLISION",i,len(overlaps))
        assert not overlaps
        assert not bvh(geometry(mst.children_recursive)).overlap(fixed), "MST crosses utility equipment"
    print("CHECK",name,"MST 26 clear positions")
    sec={}
    for z in [-.2,.001,.1,1,7.7,10.6,13.7,16.2,18.6,19.0,20,24]:
        sec[str(z)]={"pad_service":section(geometry(pad),z),"rocket":section(rdata,z)}
    (folder/(name+"_sections.json")).write_text(json.dumps(sec))
    # Service and launch renders with axes matched to references.
    L.render4(folder,{name+"_service":((3.0,0,16),(0,-90,1.4),37),
                      name+"_service_reverse":((1.5,0,16),(-40,48,11),37),
                      name+"_service_face":((0,0,15.5),(-90,0,2),35),
                      name+"_work_detail":((0,0,16.9),(-23,-8,3),12)},pixels=660,samples=5)
    mst.location=rest
    bpy.context.view_layer.update()
    arm=bpy.data.objects["service_arm_0" if lc5 else "umbilical_0"]
    rest_rot=arm.rotation_euler.copy()
    for i in range(17):
        if lc5: arm.rotation_euler.z=radians(-20.4*i/16)
        else: arm.rotation_euler.y=radians(-12+12*i/16)
        bpy.context.view_layer.update()
        overlaps=bvh(geometry(arm.children_recursive)).overlap(rt)
        if overlaps: print("CHECK",name,"ARM_COLLISION",i,len(overlaps))
        assert not overlaps
        mst_cross=bvh(geometry(arm.children_recursive)).overlap(bvh(geometry(mst.children_recursive)))
        if mst_cross: print("CHECK",name,"ARM_MST_COLLISION",i,len(mst_cross))
        assert not mst_cross
    print("CHECK",name,"ARM 17 clear positions")
    L.render4(folder,{name+"_arm_service":((3,0,13),(-55,-45,5),31)},pixels=660,samples=5)
    arm.rotation_euler=rest_rot
    bpy.context.view_layer.update()
    L.render4(folder,{name+"_parked":((11,0,15.8),(0,-90,1.5),40),
                      name+"_side":((8,0,15.5),(-85,0,4),37),
                      name+"_top":((9,0,0),(0,0,95),58),
                      name+"_mount":((0,0,.8),(-5,-7,3.0),6)},pixels=660,samples=5)


def main(lc5):
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args and args[0]=="review":
        review(lc5,args[1])
    else:
        build(lc5)




