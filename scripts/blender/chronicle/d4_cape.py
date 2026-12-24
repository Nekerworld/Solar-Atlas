"""Rebuild the three existing Cape pads. Blender -b --python d4_cape.py -- [build|review DIR]."""
from math import cos, pi, radians, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from cape_lc12 import box, rail


KEYS = ("cape_lc14", "cape_lc19", "cape_slc41")
DEPTH = -4.575
OLD_BOUNDS = {
    "cape_lc14": ((-17, -4.575, -13.94), (17, 31.615, 13.94)),
    "cape_lc19": ((-18.5, -4.575, -15.17), (18.5006, 34.58005, 15.17)),
    "cape_slc41": ((-41, -4.575, -33.62), (40.99913, 54.72178, 50)),
}
MASTS = ((-24, -25), (34, -21), (34, 29), (-24, 29))


def legacy(name, parent, x, height, gltf_z):
    return L.node(name, (x, -gltf_z, height), parent)


def footing(owner, m, x, y, width, depth, base, top):
    box(owner, m, x-width/2, x+width/2, y-depth/2, y+depth/2, base, top)


def apron(key, root, m, throat):
    (xmin, _, zmin), (xmax, _, zmax) = OLD_BOUNDS[key]
    ymin, ymax = -zmax, -zmin
    pad = L.node("apron", parent=root)
    for i, (a, b) in enumerate(((ymin, -throat), (throat, ymax))):
        # The channel side walls extend to the trench threshold at both outlets.
        box(pad, m["concrete"], xmin, xmax, a, b, DEPTH, -2.62)
        edge = b if i == 0 else a
        inner = edge + (-1 if i == 0 else 1) * 4.2
        box(pad, m["deck"], -8.8, 10.4, min(inner, edge), max(inner, edge), -2.62, -1.62)
        for x in range(round(xmin)+3, round(xmax)-1, 4):
            box(pad, m["joint"], x, x+.024, a+.22, b-.22, -2.621, -2.614)
        for y in (a+.22, b-.22):
            box(pad, m["joint"], xmin+.20, xmax-.20, y, y+.022, -2.621, -2.612)
    floor = legacy("Flame trench floor", root, 0, -4.4, 0)
    box(floor, m["scorch"], xmin, xmax, -throat, throat, DEPTH, -4.23)
    for suffix, side in (("", -1), (".001", 1)):
        old_x = side * dict(cape_lc14=1.968, cape_lc19=1.824, cape_slc41=4.32)[key]
        baffle = legacy("Sloping deflector bulkhead"+suffix, root, old_x, -2.85, .8)
        a, b = sorted((side*.96, side*(throat-.18)))
        L.plate(baffle, m["scorch"], (old_x, (a+b)/2, -3.61),
                (3.0, b-a, .19), Matrix.Rotation(radians(19),3,"Y"))
    for y in (-throat-.3, throat+.3):
        L.beam(pad, m["joint"], (xmin+.2, y, -2.58), (xmax-.2, y, -2.58), .07)
    for label,side in (("lower",1),("upper",-1)):
        bridge = legacy(f"Flame trench {label} bridge",root,0,-.45,side*2.02)
        y = -side*(throat+.23)
        box(bridge,m["iron"],-3.45,3.45,y-.18,y+.18,-1.6,-.58)
    return pad


def tower_frame(owner, m, x, y, bottom, levels, widths, leg, deck_bays, guard):
    """Four legs with tapered bays, staggered cross braces and landings."""
    corners = [((x-w/2,y-d/2,h),(x+w/2,y-d/2,h),(x+w/2,y+d/2,h),(x-w/2,y+d/2,h))
               for h, (w,d) in zip(levels,widths)]
    for i, (lower, upper) in enumerate(zip(corners, corners[1:])):
        for j, a in enumerate(lower):
            k = (j+1)%4
            L.beam(owner, m, a, upper[j], leg)
            L.beam(owner, m, upper[j], upper[k], leg*.74)
            L.beam(owner, m, a, upper[k], leg*.51)
            if j in (1, 3):
                L.beam(owner, m, lower[k], upper[j], leg*.44)
        if i in deck_bays:
            h = levels[i+1]
            w,d = widths[i+1]
            footing(owner, m, x,y, w+.20,d+.20,h-.16,h)
            for side in (-1, 1):
                yy = y+side*(d/2+.05)
                rail(owner, guard, (x-w/2,yy,h), (x+w/2,yy,h), 3, .89)
    w, d = widths[0]
    for x0 in (x-w/2, x+w/2):
        for y0 in (y-d/2, y+d/2):
            footing(owner, m, x0,y0,leg*2.9,leg*2.9,bottom,bottom+.16)


def pipes(owner, materials, x, y, levels):
    for j, finish in enumerate(materials):
        pos = y+j*.23
        top = levels[-1]-.42*j
        L.tube(owner, finish, (x,pos,levels[0]), (x,pos,top), .063+j*.009)
        for h in levels[1:-1]:
            L.tube(owner, finish, (x,pos,h-.073), (x,pos,h+.073), .10+j*.009)
            L.beam(owner, finish, (x,pos,h), (x+.38,pos,h), .07)


def mount(owner, m, throat, radius):
    # A clear centre bore over the flame path. The top surfaces sit just below Y=0.
    for i in range(4):
        a = i*pi/2+pi/4
        x,y = radius*cos(a),radius*sin(a)
        L.plate(owner, m["iron"], (x,y,-.135), (1.13,.82,.19), a)
        side = 1 if y > 0 else -1
        L.beam(owner, m["iron"], (x,y,-.26), (x,side*(throat+.45),-1.42), .39,.49)
        L.beam(owner, m["red_dark"], (x,y,-.29), (x,side*(throat+.40),-.29), .28,.36)
        for dx in (-.25,.25):
            footing(owner, m["steel"], x+dx, y, .11,.13, -.042,-.008)


def lc14(root, m):
    pad = apron(KEYS[0], root, m, 2.60)
    mount(root,m,2.6,2.32)
    tower = L.node("mercury_red_gantry", (5.8,0,0), root)
    levels = (-2.62,.1,4.2,8.0,12,16,20,23.8,27.2,30.04,31.48)
    widths = [(5.45-h*.067,5.0-h*.074) for h in levels]
    box(pad,m["concrete"],3.88,9.88,-3.51,3.51,-2.82,-2.60)
    tower_frame(tower,m["red"],6.88,0,-2.62,levels,widths,.22,{1,3,5,6,7,8},m["red"])
    pipes(tower, (m["red_dark"],m["steel"],m["red"],m["steel"]), 7.67,.84,levels)
    for h in levels[2:-1]:
        for y in (-1.12,1.12):
            L.beam(tower,m["red_dark"], (5.3,y,h),(8.3,y,h),.16)
    for h,reach in ((12.0,1.15),(23.80,1.20),(27.2,1.87)):
        box(tower,m["red"],8.40,8.40+reach,-1.19,1.18,h-.18,h)
        for y in (-1.16,1.15):
            L.beam(tower,m["red_dark"],(8.44,y,h-1.16),(8.36+reach,y,h-.16),.13)
            rail(tower,m["red"],(8.40,y,h),(8.40+reach,y,h),3)
        rail(tower,m["red"],(8.40+reach,-1.16,h),(8.40+reach,1.15,h),4)
    for j in range(110):
        h = .05 + j*.274
        L.beam(tower,m["red_dark"],(8.12,-.50,h),(8.12,.05,h),.036)
    for y in (-.5,.05):
        L.beam(tower,m["red_dark"], (8.12,y,.04),(8.12,y,30.0),.055)
    # Small upper landing with the contrasting enclosure and red supporting bracket.
    booth = legacy("Mercury access booth",root,2.85,29.6,0)
    box(booth,m["red_dark"],3.73,5.32,-.89,.89,28.52,28.69)
    box(booth,m["turquoise"],4.16,5.18,-.76,.70,29.43,31.53)
    box(booth,m["iron"],4.14,4.155,-.59,.48,30.19,30.91)
    box(booth,m["steel"],4.10,5.23,-.82,.76,31.53,31.615)
    rail(booth,m["red"],(3.77,-.83,28.69),(5.17,-.83,28.69),2)
    motion = {}
    for i, (h, length) in enumerate(zip((8.2,16.1,24,28.05),(1.77,1.73,2.17,2.39))):
        arm = L.node(f"service_arm_{i}",(3.6,0,h),tower)
        suffix = f".{i:03}" if i else ""
        walkway = legacy("Retractable work bridge"+suffix,arm,2.35,h,0)
        L.cylinder(arm,m["iron"],.19,h-.21,h+.13,12,xy=(3.6,0))
        tip = 3.6-length
        box(walkway,m["red"],tip,3.6,-.27,.27,h-.11,h)
        for y in (-.26,.26):
            L.truss(arm,m["red"],(tip,y,h-.32),(3.6,y,h-.32),(0,0,.20),4,.055)
            rail(arm,m["red"],(tip+.02,y,h),(3.47,y,h),3,.70)
        box(arm,m["iron"],tip-.04,tip+.045,-.27,.27,h-.17,h-.065)
        L.beam(tower,m["red_dark"],(3.60,0,h-.18),(5.95,0,h-.18),.20)
        motion[arm.name] = dict(axis=[0,1,0], connected_deg=0, parked_deg=85)
    for y in (-3.3,3.3):
        L.beam(pad,m["steel"],(1.2,y,-1.56),(16.75,y,-1.56),.09)
        rail(pad,m["steel"],(-7.7,y,-1.60),(-2.5,y,-1.60),5)
    return motion


def lc19(root, m):
    pad = apron(KEYS[1],root,m,2.65)
    mount(root,m,2.65,2.34)
    pivot = L.node("titan_erector_pivot",(-3.65,0,.27),root)
    erector = L.node("hinged_titan_erector",(-3.65,0,.27),pivot)
    room = legacy("White room body",erector,-2.6,32.12,0)
    hatch = legacy("Sliding capsule-side opening",erector,-.563,32.11,0)
    hoist = legacy("Upper level lifting beam",erector,-1.76,34.31,0)
    frame = (erector,room,hatch,hoist)
    for i, side in enumerate((-1,1)):
        y = side*1.97
        suffix = ".001" if i else ""
        bearing = legacy("Erector pivot bearing"+suffix,pivot,-3.65,.27,-side*2.23)
        actuator = legacy("Erector hydraulic actuator"+suffix,root,-7.07,2.45,-side*2.18)
        footing(pivot,m["concrete"],-3.65,y,1.79,1.42,-2.62,-.52)
        L.tube(bearing,m["iron"],(-3.65,y-.48,.27),(-3.65,y+.48,.27),.38,16)
        L.beam(pivot,m["red_dark"],(-3.65,y,-.54),(-3.65,y,.27),.58)
        L.tube(actuator,m["iron"],(-7.45,side*2.22,-1.54),(-6.10,side*2.22,.82),.22,12)
        footing(actuator,m["iron"],-7.45,side*2.22,1.14,.90,-2.62,-1.5)
    levels = (.56,2.5,6.3,10.1,13.9,17.7,21.5,25.3,28.8,30.04)
    tower_frame(erector,m["red"],-3.75,0,.56,levels,
                [(2.36-h*.022,3.86-h*.038) for h in levels],.28,{1,3,5,7},m["red_dark"])
    for y in (-1.28,1.28):
        for h in (5.1,9.1,13.1,17.1,21.1,25.1):
            box(erector,m["red"],-4.84,-3.13,y-.065,y+.065,h,h+2.28)
            for z in (h+.11,h+2.16):
                L.beam(erector,m["red_dark"],(-4.91,y,z),(-3.08,y,z),.075)
        L.beam(erector,m["red_dark"],(-4.71,y,2.35),(-4.58,y,29.96),.125)
    box(room,m["red"],-4.85,-2.49,-1.67,1.67,29.75,33.22)
    box(room,m["red_dark"],-4.91,-2.43,-1.73,1.73,33.22,33.41)
    box(hatch,m["cream"],-2.48,-2.43,-1.17,1.17,29.98,32.95)
    for j in range(16):
        z = 30.02+j*.175
        L.beam(hatch,m["steel"],(-2.42,-1.18,z),(-2.42,1.18,z),.026)
    for y in (-1.39,1.39):
        L.beam(hoist,m["red"],(-4.70,y,33.19),(-2.16,y,34.14),.19)
        L.beam(hoist,m["red_dark"],(-4.67,y,33.94),(-2.17,y,34.14),.15)
    L.beam(hoist,m["red_dark"],(-2.17,-1.39,34.14),(-2.17,1.39,34.14),.18)
    tower = L.node("tower",(5.35,0,-2.62),root)
    levels = (-2.62,.2,4.1,8.6,12.5,16.1,20,23.4,26.8,30.8,32.25)
    box(pad,m["concrete"],3.10,7.72,-3.6,3.6,-2.96,-2.62)
    box(pad,m["concrete"],-4.55,-2.74,-3.0,3.0,-2.96,-2.62)
    tower_frame(tower,m["red"],5.35,0,-2.62,levels,
                [(3.72-.036*h,3.4-.035*h) for h in levels],.18,{1,3,5,7,8},m["red"])
    pipes(tower,(m["iron"],m["steel"],m["red_dark"]),6.08,.36,levels)
    box(tower,m["red_dark"],4.10,6.58,-1.15,1.15,32.25,32.43)
    L.cylinder(tower,m["red_dark"],.037,32.42,34.58005,8,xy=(5.86,.71))
    for y in (-3.75,3.75):
        box(pad,m["iron"],-7.0,8.8,y-.60,y+.60,-.40,-.25)
        for x in (-6,-2.6,2.6,7.6):
            L.beam(pad,m["steel"],(x,y,-1.61),(x,y,-.40),.14)
        rail(pad,m["steel"],(-7.0,y+(.59 if y>0 else -.59),-.25),
             (8.8,y+(.59 if y>0 else -.59),-.25),11,.83)
    L.truss(tower,m["red"],(6.4,-.79,6.25),(10.4,-.79,6.25),(0,0,.41),5,.11)
    L.beam(tower,m["red"],(9.50,-.79,6.49),(6.52,-.79,4.67),.18)
    for h in (6.2,16.1,24.1,29.9):
        L.truss(tower,m["red"],(2.38,0,h-.25),(4.15,0,h-.25),(0,0,.30),3,.083)
        L.tube(tower,m["steel"],(2.40,0,h+.13),(4.60,0,h+.13),.085)
    for y in (-4.4,4.4):
        rail(pad,m["steel"],(-12.2,y,-1.62),(-1.6,y,-1.62),9)
        L.beam(pad,m["iron"],(-17.8,y,-2.54),(-8.8,y,-2.54),.10)
    # Bake the photographed launch-area pose while retaining the old world pivots.
    L.merge()
    park = Matrix.Rotation(radians(-21),3,"Y")
    bpy.context.view_layer.update()
    for owner in frame:
        for obj in owner.children:
            if obj.type == "MESH":
                o = obj.matrix_world.translation - Vector((-3.65,0,.27))
                for v in obj.data.vertices:
                    v.co = park @ (v.co+o)-o
                obj.data.update()
    return {erector.name: dict(axis=[0,0,-1], parked_deg=0, upright_deg=21)}


def lightning(node, m, x, y, index):
    levels = (-4.38,0,4.3,8.6,13,17.4,21.8,26.2,30.6,35,39.4,43.8,46.7)
    rings = [[(x+r*cos(a),y+r*sin(a),h) for a in (0,2*pi/3,4*pi/3)]
             for h in levels for r in (2.25-.034*(h+4.575),)]
    for a, b in zip(rings,rings[1:]):
        for j in range(3):
            k = (j+1)%3
            L.beam(node,m["steel"],a[j],b[j],.136)
            L.beam(node,m["steel"],b[j],b[k],.080)
            L.beam(node,m["steel"],a[j],b[k],.073)
            L.beam(node,m["iron"],a[k],b[j],.054)
    for a in rings[0]:
        footing(node,m["concrete"],a[0],a[1],.84,.84,DEPTH,-4.1)
    suffix = f".{index:03}" if index else ""
    rod = L.node("Lightning arrestor rod"+suffix,(x,y,52.7),node)
    L.cylinder(rod,m["iron"],.30,46.65,47.05,12,xy=(x,y))
    L.lathe(rod,m["cream"],[(.192,46.9),(.133,53.77),(.081,54.50),
                            (.04,54.72178)],12,xy=(x,y),caps=True)
    L.cylinder(rod,m["red_dark"],.156,51.95,52.25,12,xy=(x,y))


def slc41(root,m):
    pad = apron(KEYS[2],root,m,5.75)
    mlp = L.node("mobile_launch_platform",parent=root)
    for y in (-7.23,7.23):
        box(mlp,m["iron"],-8.0,12.4,y-1.55,y+1.55,-2.09,-.55)
        box(mlp,m["steel"],-8.1,12.5,y-1.59,y+1.59,-.55,-.34)
        for i in range(13):
            x = -7.5+i*1.60
            L.beam(mlp,m["steel"],(x,y-1.59,-2.07),(x,y-1.59,-.55),.14)
        for x in (-6.7,10.9):
            footing(mlp,m["iron"],x,y,2.1,1.02,-2.55,-1.36)
        rail(mlp,m["yellow"],(-7.9,y+1.58,-.34),(12.25,y+1.58,-.34),12)
    for x in (-7.12,9.7):
        box(mlp,m["iron"],x-.85,x+.85,-5.68,5.68,-1.76,-.34)
    box(mlp,m["iron"],7.22,12.36,-5.71,5.71,-.76,-.34)
    mount(mlp,m,5.75,4.05)
    for x in (-7.7,7.7):
        for dx in (-.16,.16):
            L.beam(pad,m["steel"],(x+dx,-49.82,-2.54),(x+dx,12.75,-2.54),.093)
        for j in range(39):
            y = -49.5+j*1.61
            footing(pad,m["joint"],x,y,.98,.23,-2.62,-2.60)
    approach = legacy("Railway approach apron",root,0,-.35,37)
    for x in (-8.89,8.89):
        box(approach,m["deck"],x-1.06,x+1.06,-50,-10.6,-2.62,-2.55)
    tower = L.node("tower",(9.7,0,-.34),mlp)
    levels = (-.34,3.65,7.94,12.4,16.5,20.4,24.8,29.1,33.5,37.8,42.2,45.4,47.28)
    tower_frame(tower,m["iron"],9.7,0,-.34,levels,
                [(4.35,5.7)]*len(levels),.26,{0,1,3,4,5,7,8,9,10,11},m["yellow"])
    for y in (-2.95,2.95):
        for h in (2,14.4,23.1,31.8,40.4):
            box(tower,m["steel"],8.12,11.85,y-.10,y+.10,h,h+2.7)
            for i in range(8):
                x=8.20+i*.48
                L.beam(tower,m["iron"],(x,y+.105,h),(x,y+.105,h+2.70),.035)
    box(tower,m["steel"],7.30,12.08,-3.03,3.03,47.17,47.43)
    box(tower,m["joint"],9.4,11.81,.37,2.35,47.43,48.55)
    pipes(tower,(m["steel"],m["iron"],m["yellow"],m["steel"]),8.4,1.66,levels)
    for h in (8.0,26.3,40.9):
        L.truss(tower,m["steel"],(5.91,0,h-.39),(7.56,0,h-.39),(0,0,.44),3,.105)
        L.tube(tower,m["joint"],(5.91,0,h+.13),(8.2,0,h+.13),.087)
    for suffix,side in (("",-1),(".001",1)):
        aft = legacy("Atlas mobile platform aft red umbilical mast"+suffix,root,side*4.93,13.5,-4.14)
        a,b = sorted((side*7.67,side*6.65))
        for x in (a,b):
            L.beam(aft,m["red_dark"],(x,6.97,-.34),(x,6.97,6.3),.14)
        for j in range(4):
            h = .1+j*1.55
            L.beam(aft,m["red_dark"],(a,6.97,h),(b,6.97,h+1.55),.10)
            L.beam(aft,m["iron"],(a,6.97,h+.04),(b,6.97,h+.04),.12)
    for i, (x,y) in enumerate(MASTS):
        lightning(L.node(f"lightning_mast_{i}",(x,y,0),root),m,x,y,i)
    cables = legacy("Catenary overhead lightning shield wire",root,-9.5,53.30,24)
    for a,b in zip(MASTS,MASTS[1:]+MASTS[:1]):
        points = [(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,53.8-6.8*t*(1-t))
                  for t in (j/16 for j in range(17))]
        for p,q in zip(points,points[1:]):
            L.tube(cables,m["iron"],p,q,.027,6)
    return {}


REFERENCES = (
    ["https://www.nasa.gov/history/60-years-ago-john-glenn-the-first-american-to-orbit-the-earth-aboard-friendship-7/",
     "https://ccspacemuseum.org/facilities/launch-complex-14/"],
    ["https://ccspacemuseum.org/artifacts/launch-complex-19-white-room/",
     "https://tdglobal.ksc.nasa.gov/servlet/sm.web.Fetch/Historic_Properties_Guide.pdf?did=941446&rhid=1000&type=released#page=41"],
    ["https://science.nasa.gov/blogs/solar-orbiter/2020/02/08/atlas-v-rocket-solar-orbiter-spacecraft-arrive-at-launch-pad/",
     "https://www.ulalaunch.com/docs/default-source/rockets/atlasvusersguide2010.pdf#page=305",
     "https://www.ulalaunch.com/missions/archived-launched/atlas-v-ses-20-ses-21"],
)
ESTIMATES = (
    "Estimated: Mercury umbilical bay heights, framing taper, exact booth hue and cladding, service arm shape and angles, pipes and trench. Mercury-era appearance is used for the shared Atlas-Agena scene.",
    "Estimated: erector parked angle and short sweep, frame dimensions and red paint tone, white-room door ribs, fixed umbilical tower profile, concrete and trench. Hydraulic internals are omitted.",
    "Estimated: transit rail gauge, platform profile, service tower details, finishes and lightning catenary routing. Mast positions and heights follow the legacy asset datum. The VIF is about 549 m south of the pad. This asset includes the near-pad rail approach.",
)


def model_path(key):
    return L.ASSETS / "library/payloads" / f"{key}.glb"


def build(key):
    index = KEYS.index(key)
    L.reset()
    root = L.node(key)
    L.node("attach_vehicle",parent=root)
    specs = dict(concrete=("978f81",0,.94), deck=("b3a894",0,.87),
                 scorch=("504945",0,.93), joint=("6a6762",.08,.84),
                 red=("a83523",.22,.58), red_dark=("773227",.27,.67),
                 steel=("a6a9a6",.63,.49), iron=("42474b",.47,.59),
                 yellow=("b29042",.22,.66), turquoise=("71918b",.24,.58), cream=("d3d2c1",.18,.57))
    m = {k:L.pbr(k,*spec) for k,spec in specs.items()}
    motion = (lc14,lc19,slc41)[index](root,m)
    path = model_path(key)
    bounds = OLD_BOUNDS[key]
    L.export(path,asset=("Cape LC-14, Mercury-Atlas","Cape LC-19, Gemini-Titan",
                         "Cape SLC-41, Atlas V")[index], references=REFERENCES[index],
             reference_dimensions_m=dict(legacy_bounds_min_xyz=bounds[0],legacy_bounds_max_xyz=bounds[1],
                                         ground_y=DEPTH if index==2 else -2.62,mesh_min_y=DEPTH),
             articulation=motion,notes=[ESTIMATES[index],
                 "GLB +Y is up; attach_vehicle at (0,0,0). Ground and local coordinate orientation follow the existing asset. No surveyed azimuth applied.",
                 "All artwork is original mesh geometry. No rocket or landscape is included."])


def snapshot(objects):
    points = [obj.matrix_world @ v.co for obj in objects if obj.type == "MESH" for v in obj.data.vertices]
    pts = [(p.x,p.z,-p.y) for p in points]
    return tuple(tuple(fn(col) for col in zip(*pts)) for fn in (min,max))


def tree(objects):
    verts, faces = [], []
    for obj in objects:
        if obj.type != "MESH":
            continue
        offset = len(verts)
        verts.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend([i+offset for i in p.vertices] for p in obj.data.polygons)
    return BVHTree.FromPolygons(verts,faces)


def load(path):
    old = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return set(bpy.context.scene.objects)-old


def review(folder):
    import json

    vehicles = ("library/new_missions/friendship_7_atlas.glb",
                "library/new_missions/gemini_4_titan_ii.glb",
                "library/audit_fixes/atlas_v_401.glb")
    views = (
        ((2,0,15),(9,-92,3),43),
        ((-1,0,15),(9,-106,4),49),
        ((1,0,23),(49,120,45),116),
    )
    for index,key in enumerate(KEYS):
        L.reset()
        path = model_path(key)
        old = json.loads((folder/f"{key}.before.json").read_text())
        objects = load(path)
        nodes = {n.name:n for n in objects}
        retained = [name for name,data in old["nodes"].items()
                    if (not data["mesh"] and not name.startswith("Structural bay")) or name in nodes]
        for name in retained:
            n, info = nodes[name], old["nodes"][name]
            p = n.matrix_world.translation
            assert (n.parent.name if n.parent else None) == info["parent"], name
            assert (Vector((p.x,p.z,-p.y))-Vector(info["world"])).length < 1e-5, name
        bounds = snapshot(objects)
        assert all(abs(a-b)<.003 for x,y in zip(bounds,old["bounds"]) for a,b in zip(x,y)), bounds
        print("CHECK",key,len(retained),"retained legacy nodes",bounds,flush=True)
        out = folder/key
        out.mkdir(exist_ok=True)
        vehicle_path = L.ASSETS/vehicles[index]
        if vehicle_path.exists():
            vehicle = load(vehicle_path)
            body = tree(vehicle)
            pad = tree(objects)
            assert not pad.overlap(body), vehicle_path
            print("VEHICLE",key,snapshot(vehicle),flush=True)
            if index == 2:
                for variant in ("atlas_v_411","atlas_v_541","atlas_v_551"):
                    alternate = load(L.ASSETS/"library/atlas_v"/f"{variant}.glb")
                    intersections = pad.overlap(tree(alternate))
                    for obj in alternate:
                        bpy.data.objects.remove(obj,do_unlink=True)
                    assert not intersections, (variant,len(intersections))
                    print("ASSEMBLY",key,variant,"0 overlaps",flush=True)
            metadata = json.loads(path.with_suffix(".SOURCE.json").read_text(encoding="utf8"))
            assert 5000 <= metadata["triangles"] <= 20000
            for move, angles in metadata["articulation"].items():
                part = bpy.data.objects[move]
                before = part.rotation_euler.copy()
                moving = {part,*part.children_recursive}
                # Never count the bearing or the fixed hinge support as rocket geometry.
                limit,axis = (angles["upright_deg"],"Y") if index == 1 else (angles["parked_deg"],"Z")
                counts = []
                for degrees in range(limit+1):
                    part.rotation_euler = before
                    part.rotation_euler.rotate_axis(axis,radians(degrees))
                    bpy.context.view_layer.update()
                    counts.append(len(tree(moving).overlap(body)))
                part.rotation_euler = before
                bpy.context.view_layer.update()
                print("SWEEP",key,move,max(counts),"overlaps,",len(counts),"poses",flush=True)
                assert max(counts)==0, (move,counts)
        target, delta, width = views[index]
        L.render4(out,views=dict(front=(target,(0,-95,0),width),
                                 side=(target,(105,0,0),width),
                                 top=((0,0,0),(0,0,120),width if index<2 else 108)),pixels=450,samples=4)
        if index == 0:
            for obj in vehicle:
                if obj.parent not in vehicle:
                    obj.location.z += 5
        L.render4(out,views=dict(photo=(target,delta,width,(80,92,42)[index])),pixels=450,samples=4)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args and args[0]=="review":
        review(Path(args[1]))
    else:
        for key in KEYS:
            build(key)
