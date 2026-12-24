"""Build Webb's December 2021 launch and January 2022 deployed GLBs, in metres."""
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
import sys

from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


OUTPUT = L.ASSETS / "probes"
REFERENCES = [
    "https://science.nasa.gov/mission/webb/fact-sheet/",
    "https://science.nasa.gov/mission/webb/webbs-mirrors/",
    "https://science.nasa.gov/mission/webb/webbs-backplane/",
    "https://science.nasa.gov/mission/webb/deployment/",
    "https://science.nasa.gov/mission/webb/webbs-sunshield/",
    "https://science.nasa.gov/asset/webb/webbs-5-layer-sunshield/",
    "https://www.nasa.gov/solar-system/nasas-webb-powerhouse-solar-array-reconnects-to-the-telescope/",
    "https://ntrs.nasa.gov/citations/20200001556",
    "https://www.esa.int/ESA_Multimedia/Images/2021/12/Webb_placed_on_top_of_Ariane_511",
]
TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
IDENTITY = Matrix.Identity(3)
HUB = (0, 1.04, 1.14)
MIRROR = (0, 0, 5.38)
WIDTH = 1.32


def prism(owner, mat, first, last):
    """Close two matching rings; the first ring faces inward."""
    n = len(first)
    L.mesh(owner, mat, [*first, *last],
           [tuple(reversed(range(n))), tuple(range(n, 2*n))] +
           [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)])


def foil(owner, mat, corners, depth, rows=5, cols=12):
    """Creased foil panel. Displacement is measured normal to its perimeter."""
    a, b, c, d = map(Vector, corners)
    normal = (b-a).cross(d-a).normalized()
    vertices = []
    for j in range(rows+1):
        v = j/rows
        for i in range(cols+1):
            u = i/cols
            envelope = sin(pi*u)*sin(pi*v)
            wrinkle = depth * envelope * (sin(37*u+8*v) + .42*cos(73*u-11*v))
            vertices.append(a.lerp(b, u).lerp(d.lerp(c, u), v) + wrinkle*normal)
    faces = []
    for j in range(rows):
        for i in range(cols):
            k = j*(cols+1)+i
            faces.extend(((k,k+1,k+cols+2), (k,k+cols+2,k+cols+1)))
    L.mesh(owner, mat, vertices, faces)


def bus_details(bus, stowed, m):
    # The +Z=0 ring is the launch vehicle interface. The array is on the +Y side.
    L.lathe(bus,m["metal"],[(1.00,0),(1.00,.10),(.96,.18),(.82,.31)],32,caps=True)
    footprint = [(-.88,-1.04),(.88,-1.04),(1.29,-.64),(1.29,.56),
                 (.86,.90),(-.86,.90),(-1.29,.56),(-1.29,-.64)]
    prism(bus,m["carbon"],[(x,y,.30) for x,y in footprint],[(x,y,1.17) for x,y in footprint])
    for i, ((x,y),(u,v)) in enumerate(zip(footprint, footprint[1:]+footprint[:1])):
        outward = Vector((v-y,x-u,0)).normalized()*.016
        a = Vector((x,y,.34))+outward
        b = Vector((u,v,.34))+outward
        lift = Vector((0,0,.75))
        foil(bus,m["warm_foil"] if i in (0,1,6,7) else m["silver"],
             (a,b,b+lift,a+lift),.034)
        L.beam(bus,m["metal"],a+lift,b+lift,.036)
        if i in (2,6):
            L.beam(bus,m["metal"],a,a+lift,.062)
    for side in (-1,1):
        L.plate(bus,m["white"],(side*1.317,-.02,.74),(.065,.73,.49))
        for k in range(8):
            L.plate(bus,m["panel_seam"],(side*1.357,-.02,.54+.055*k),(.013,.69,.012))
        for y in (-.66,.64):
            L.lathe(bus,m["metal"],[(.10,.17),(.058,.30),(.075,.35)],12,xy=(side*1.08,y))
        # Fixed antenna bracket, separation harness, and deck feet.
        L.beam(bus,m["metal"],(side*.75,.86,1.14),(side*.75,1.04,1.14),.075)
        L.tube(bus,m["metal"],(side*.75,1.04,1.14),(side*.69,1.04,1.14),.031,10)
        L.beam(bus,m["carbon"],(side*.48,.22,1.3),(side*.24,.25,2.65),.14)
    L.plate(bus,m["metal"],(0,0,1.23),(1.32,.88,.12))
    L.plate(bus,m["carbon"],(0,.25,1.91),(.61,.55,1.33))
    L.plate(bus,m["warm_foil"],(0,.29,2.41),(.65,.61,.43))
    L.plate(bus,m["metal"],(0,.27,2.65),(.80,.65,.14))


def antenna(arm, stowed, m):
    a = Vector((1.38,-.52,.73))
    b = Vector((1.76,-.70,.54) if stowed else (2.43,-1.18,.37))
    L.tube(arm,m["metal"],a,b,.045,10)
    v = Vector((.81,-.54,-.17)).normalized()
    frame = Matrix.Translation(b) @ v.to_track_quat('Z','Y').to_matrix().to_4x4()
    dish_radius = .26 if stowed else .30
    L.lathe(arm,m["white"],[(0,0),(.08,.009),(.19,.032),(dish_radius,.083),
                          (dish_radius,.099),(.19,.050),(.08,.026),(0,.019)],24,transform=frame)
    L.tube(arm,m["metal"],b,b+v*.23,.035,10)


def primary(core, wings, m):
    pitch = WIDTH*sqrt(3)/2
    radius = WIDTH/sqrt(3)
    gold = (m["gold"],m["gold_light"],m["gold_warm"])
    for col in range(-2,3):
        rows = {0:(-2,-1,1,2),1:(-1.5,-.5,.5,1.5),2:(-1,0,1)}[abs(col)]
        owner = wings[col>0] if abs(col)==2 else core
        for row in rows:
            x, h = col*pitch, 5.38+row*WIDTH
            face = -.27-.10*((x*x+(h-5.38)**2)/10)
            def ring(r,y):
                return [(x+r*cos(i*tau/6),y,h+r*sin(i*tau/6)) for i in range(6)]
            # The thin chamfer catches light around the optical face.
            r = radius-.015
            prism(owner,m["carbon"],ring(r+.009,face+.094),ring(r+.009,face+.015))
            L.mesh(owner,gold[(col+int(row*2))%3],
                   ring(r,face+.012)+ring(r-.012,face),
                   [(i,(i+1)%6,(i+1)%6+6,i+6) for i in range(6)]+[tuple(range(6,12))])
            back = ring(r*.88,face+.14)
            for a,b in zip(back,back[1:]+back[:1]):
                L.beam(owner,m["carbon"],a,b,.055)
            for i in (0,2,4):
                a = back[i]
                # Recess the outer wing truss behind its three optical segments.
                b = (x+.34*radius*cos((i+1)*tau/6),-.025 if abs(col)==2 else .31,
                     h+.34*radius*sin((i+1)*tau/6))
                L.beam(owner,m["carbon"],a,b,.078)
                L.plate(owner,m["metal"],b,(.105,.085,.10))
    for side in (-1,1):
        for z0,z1 in ((2.72,4.08),(4.08,5.38),(5.38,6.68),(6.68,8.03)):
            L.beam(core,m["carbon"],(side*.47,.56,z0),(side*1.28,.27,z1),.11)
            L.beam(core,m["carbon"],(side*1.23,.29,z0),(side*.47,.56,z1),.084)
        L.beam(core,m["carbon"],(side*1.18,.35,2.71),(side*1.02,.45,7.98),.115)
    for k in range(4):
        z = 3.53+k*1.23
        L.beam(core,m["carbon"],(-1.27,.25,z),(1.27,.25,z),.105)
    # AOS aperture is on the optical side. ISIM enclosure and cold radiators are aft.
    center = Vector((0,-.48,5.38))
    frame = Matrix.Translation(center) @ Matrix.Rotation(pi/2,4,'X')
    L.lathe(core,m["carbon"],[(.49,-.24),(.42,.35),(.34,.78),(.32,.86),
                            (.235,.86),(.235,.50),(.0,.48)],24,transform=frame)
    L.lathe(core,m["metal"],[(.326,.775),(.324,.846),(.32,.863)],24,transform=frame)
    L.plate(core,m["silver"],(0,.78,5.21),(1.29,.75,1.58))
    L.plate(core,m["carbon"],(0,1.17,5.22),(1.11,.11,1.42))
    for side in (-1,1):
        L.plate(core,m["white"],(side*.53,1.26,5.28),(.43,.073,1.18))
        for k in range(7):
            L.plate(core,m["panel_seam"],(side*.53,1.302,4.80+.15*k),(.39,.01,.013))
    L.beam(core,m["carbon"],(-.57,.44,2.64),(.0,.29,3.53),.18)
    L.beam(core,m["carbon"],(.57,.44,2.64),(.0,.29,3.53),.18)
    for side in (-1,1):
        L.beam(core,m["metal"],(side*1.18,.35,2.71),(side*1.34,-.49,2.65),.105)
    L.beam(core,m["carbon"],(0,.12,8.57),(0,.12,8.76),.10)
    L.beam(core,m["metal"],(0,.12,8.76),(0,-.49,8.76),.10)


def tripod(support, mirror, stowed, m):
    # The stowed optical surface is held forward of its inherited joint origin.
    tip = Vector((0,-.59,8.48) if stowed else (0,-6.6,5.42))
    feet = [(-1.34,-.49,2.65),(1.34,-.49,2.65),(0,-.49,8.76)]
    elbows = [(-1.18,-.62,7.64),(1.18,-.62,7.64),(0,-.56,9.05)] if stowed else [
        (-.75,-3.63,4.61),(.75,-3.63,4.61),(0,-3.25,7.05)]
    for a,b in zip(map(Vector,feet),map(Vector,elbows)):
        end = tip.lerp(b,.048)
        L.tube(support,m["carbon"],a,b,.059,10)
        L.tube(support,m["carbon"],b,end,.051,10)
        for p,q in ((a,a.lerp(b,.045)),(b.lerp(a,.024),b.lerp(end,.035))):
            L.tube(support,m["metal"],p,q,.079,10)
    frame = Matrix.Translation(tip) @ Matrix.Rotation(-pi/2,4,'X')
    L.lathe(mirror,m["carbon"],[(.19,-.105),(.358,-.06),(.382,.017),(.369,.044)],24,transform=frame)
    L.lathe(mirror,m["gold_light"],[(.369,.043),(.341,.067),(.19,.091),(0,.099)],24,transform=frame)


def membrane(owner, layer, m):
    # Distinct membrane envelopes, an off-centre kite planform, and unequal edge gaps.
    span = [7.081,6.96,6.82,6.68,6.48][layer]
    front = [10.600,10.46,10.22,9.99,9.76][layer]
    aft = [10.597,10.41,10.16,9.93,9.66][layer]
    rim = [(-span,-2.30,1.48), (0,-front,1.31),
           (span,-2.30,1.48), (0,aft,1.84)]
    hub = Vector((0,-.05,1.305+.155*layer))
    rims = [Vector((x,y,z+layer*.285+layer*layer*.032)) for x,y,z in rim]
    vertices = []
    loop = 40
    rings = 7
    for j in range(rings+1):
        t = j/rings
        for i in range(loop):
            sector,k = divmod(i,loop//4)
            u = k/(loop//4)
            edge = rims[sector].lerp(rims[(sector+1)%4],u)
            delta = edge-hub
            # A reinforced opening surrounds the deployable telescope tower.
            radius = sqrt((delta.x/.88)**2+(delta.y/.82)**2)
            inner = hub+Vector((delta.x/radius,delta.y/radius,.035))
            p = inner.lerp(edge,t)
            # The aft lobe is shallower above the solar-array clearance envelope.
            sag = .40-.25*min(1.,max(0.,p.y)/.75)
            p.z -= sag*sin(pi*t)*(.30+.70*sin(pi*u)**2)
            p.z -= .10*t*t*sin(pi*u)
            p.z += t*(1-t)*.23*sin(5*pi*u)*sin(t*19+sector*1.4+layer*.7)
            vertices.append(p)
    faces = []
    for j in range(rings):
        base = j*loop
        for i in range(loop):
            a,b = base+i,base+(i+1)%loop
            faces.extend(((a,a+loop,b+loop),(a,b+loop,b)))
    L.mesh(owner,m["membrane"],vertices,faces)
    inner_edge = vertices[:loop]
    tape = inner_edge+[p.lerp(hub,.022) for p in inner_edge]
    L.mesh(owner,m["tape"],tape,[(i,(i+1)%loop,(i+1)%loop+loop,i+loop) for i in range(loop)])
    if layer < 2:
        # The two hot faces have doped silicon. The opposite face remains aluminized.
        underside = [p-Vector((0,0,.002)) for p in vertices]
        L.mesh(owner,m["silicon"],underside,[f[::-1] for f in faces])
        m["silicon"].use_backface_culling = True
    for idx,p in enumerate(rims):
        for j in range(4):
            a = p.lerp(rims[(idx+1)%4],j/4)
            b = p.lerp(rims[(idx+1)%4],(j+1)/4)
            a.z -= .10*sin(pi*j/4)
            b.z -= .10*sin(pi*(j+1)/4)
            L.beam(owner,m["tape"],a,b,.013)
        tip = p-Vector((0,0,.105+layer*.045))
        L.tube(owner,m["metal"],tip,p,.027,6)
        if layer == 0:
            pivot = Vector((0,0,1.23))
            if idx == 3:
                # Support splits around the solar paddle's full hinge sweep.
                for side in (-1,1):
                    a=Vector((side*.86,.85,1.22))
                    b=Vector((side*.86,7.65,1.43))
                    L.tube(owner,m["carbon"],pivot,a,.075,8)
                    L.tube(owner,m["carbon"],a,b,.065,8)
                    L.tube(owner,m["metal"],b,tip,.048,8)
            else:
                joint = pivot.lerp(tip,.56)
                L.tube(owner,m["carbon"],pivot,joint,.12,10)
                L.tube(owner,m["metal"],joint,tip,.073,10)


def packed_membrane(owner, layer, m):
    # Fore and aft stacks, each on a separate pallet. Narrow folds turn up the sides.
    for side in (-1,1):
        height = (7.12 if side<0 else 8.65) - .25*layer
        low = 1.37+.043*layer
        depth = side*(1.66+.085*layer)
        width = 1.94-.09*layer
        foil(owner,m["silver"] if layer>1 else m["silicon"],
             [(-width,depth,low),(width,depth,low),
              (.49,depth+side*.12,height),(-.54,depth+side*.12,height)],.062,15,12)
        # Return the folded foil at the edges: successive packed membranes have
        # separate crimped contours instead of five coincident flat triangles.
        for sign in (-1,1):
            outer = (sign*width,depth,low)
            upper = (sign*.52,depth+side*.12,height)
            foil(owner,m["silver"],(outer, (sign*(width-.12),depth+side*.075,low),
                 (sign*.43,depth+side*.20,height),upper),.027,12,2)
        if layer == 0:
            a,b = (-2.183,depth-side*.105,1.45),(2.183,depth-side*.105,1.45)
            c,d = (-.39,depth+side*.16,10.610 if side>0 else 7.62),(.39,depth+side*.16,10.610 if side>0 else 7.62)
            for u,v in ((a,b),(a,c),(b,d),(c,d)):
                L.beam(owner,m["carbon"],u,v,.10)
            for t in (.17,.34,.51,.68,.83):
                L.beam(owner,m["metal"],Vector(a).lerp(c,t),Vector(b).lerp(d,t),.055)
            L.plate(owner,m["metal"],(0,c[1],c[2]),(.19,.12,.102))
            for x in (-1.28,1.28):
                L.plate(owner,m["white"],(x,depth+side*.087,1.87),(.22,.112,.53))


def array(owner, stowed, m):
    width = 1.30
    root_a,root_b = (-.68,1.04,1.14),(.68,1.04,1.14)
    L.tube(owner,m["metal"],root_a,root_b,.026,12)
    for leaf in range(5):
        length = 1.145
        if stowed:
            # Accordion stack is the authored launch pose.
            def point(x,v,w):
                return (x,1.22+leaf*.089+w,1.14-v*.96)
        else:
            # Offset the first leaf away from the bus for the entire app root swing.
            def point(x,v,w):
                return (x,1.245+leaf*1.19+v,1.14+w)
        a = [point(x,v,-.025) for x,v in
             ((-width/2,0),(width/2,0),(width/2,length),(-width/2,length))]
        b = [point(x,v,.025) for x,v in
             ((-width/2,0),(width/2,0),(width/2,length),(-width/2,length))]
        if stowed:
            a,b = a[::-1],b[::-1]
        prism(owner,m["panel_seam"],a,b)
        for x in (-.644,.644):
            L.tube(owner,m["metal"],point(x,0,0),point(x,length,0),.017,6)
            L.tube(owner,m["metal"],point(x,0,0),point(x,-.049,0),.028,6)
        for col in range(10):
            for row in range(10):
                x = -.607+col*.122
                v = .032+row*.109
                points = [point(x+u,v+t,-.027) for u,t in
                          ((0,0),(0,.103),(.116,.103),(.116,0))]
                L.mesh(owner,m["cell_a" if (col*7+row*3)%9 else "cell_b"],points,
                       [(3,2,1,0) if stowed else (0,1,2,3)])
        for x in (-.32,.32):
            L.beam(owner,m["carbon"],point(x,.05,.036),point(x,length-.05,.036),.027)
    if stowed:
        for x in (-.47,.47):
            L.beam(owner,m["metal"],(x,1.043,1.14),(x,1.62,1.14),.038)
    else:
        # A small stiffened tongue connects the blanket to its root crossbar.
        L.plate(owner,m["panel_seam"],(0,1.178,1.14),(1.02,.152,.042))
        for x in (-.47,.47):
            L.beam(owner,m["metal"],(x,1.043,1.14),(x,1.26,1.14),.038)


def geometry(stowed):
    L.reset()
    palette = {
        "carbon": ("25272b",.14,.58), "metal": ("a9b0b5",.73,.31),
        "silver": ("c6c4be",.67,.38), "warm_foil": ("bb9055",.56,.44),
        "white": ("dce0dc",.23,.48), "panel_seam": ("31353d",.32,.47),
        "cell_a": ("252f51",.40,.31), "cell_b": ("303b60",.40,.32),
        "gold": ("efbf40",.73,.25), "gold_light": ("f0c64a",.73,.24),
        "gold_warm": ("e9b63b",.73,.26), "membrane": ("d4d6de",.67,.27),
        "silicon": ("a08092",.62,.34), "tape": ("a4a5ad",.58,.48),
    }
    m = {name:L.pbr(name,*props) for name,props in palette.items()}
    m["membrane"].use_backface_culling = True
    # Upper three layers are aluminum on both sides. Their material is double-sided.
    m["aluminum"] = L.pbr("aluminum",*palette["membrane"])
    frames = {}
    def node(name, origin=(0,0,0), parent=None, q=None, geometry_rotation=None):
        o = L.node(name,origin,parent)
        rotation = IDENTITY if q is None else TO_BLENDER @ Quaternion(q).to_matrix() @ TO_BLENDER.transposed()
        frames[o] = (origin,rotation,IDENTITY if geometry_rotation is None else geometry_rotation)
        return o

    root = node("webb")
    bus = node("bus",parent=root)
    arm = node("hga",(1.38,-.52,.73),bus)
    mount = node("sunshield_mount",(0,0,1.3),root)
    core = node("primary_mirror",MIRROR,root,(sqrt(.5),sqrt(.5),0,0))
    wings = []
    for side,suffix in ((-1,"L"),(1,"R")):
        basis = (0,0,-side*sqrt(.5),sqrt(.5)) if stowed else (1,0,0,0)
        # Local glTF Z hinges are vertical through the primaries after the parent rotation.
        world_orientation = Quaternion((sqrt(.5),sqrt(.5),0,0)) @ Quaternion((basis[3],*basis[:3])) if stowed else Quaternion((sqrt(.5),sqrt(.5),0,0))
        bend = Matrix.Rotation(side*pi/2,3,'Z') if stowed else IDENTITY
        wings.append(node("mirror_wing_"+suffix,(side*1.74,0,5.38),core,tuple(world_orientation),bend))
    support = node("secondary_mirror_support",MIRROR,root)
    secondary = node("secondary_mirror",(0,-.4,8.48) if stowed else (0,-6.6,5.42),
                     support,(sqrt(.5),sqrt(.5),0,0))
    solar = node("solar_array",HUB,root)
    q = (0,0,0,1) if stowed else (0,0,-sqrt(.5),sqrt(.5))
    panel = node("array_0" if stowed else "solar_panel_C",HUB,solar,q)

    bus_details(bus,stowed,m)
    antenna(arm,stowed,m)
    primary(core,wings,m)
    tripod(support,secondary,stowed,m)
    array(panel,stowed,m)
    for i in range(5):
        layer = node(f"sunshield_{i}",(0,0,1.30+.16*i),mount)
        if stowed:
            packed_membrane(layer,i,m)
        else:
            membrane(layer,i,m if i<2 else {**m,"membrane":m["aluminum"]})

    L.merge()
    for o,(origin,rotation,bend) in frames.items():
        # Preserve the original GLB frames while retaining the assembled absolute-space surfaces.
        for mesh in o.children:
            if mesh.type == "MESH":
                mesh.data.transform((rotation.transposed() @ bend).to_4x4())
        parent_origin,parent_rotation,_ = frames.get(o.parent,((0,0,0),IDENTITY,IDENTITY))
        o.location = parent_rotation.transposed() @ (Vector(origin)-Vector(parent_origin))
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = (parent_rotation.transposed() @ rotation).to_quaternion()

    # Keep the legacy blanket mesh and local origin used by the panel rig.
    blanket = next(o for o in panel.children if o.name.endswith("_panel_seam"))
    blanket.name = "Photovoltaic blanket"
    blanket.location = (0,0,1.0201)
    blanket.data.transform(Matrix.Translation(-blanket.location))


def build(stowed):
    geometry(stowed)
    state = "launch-stowed" if stowed else "orbit-deployed"
    file = OUTPUT/f"webb-{state}.glb"
    existing = L.nodes(file) if file.is_file() else {}
    motion = {
        "mirror_wing_L": {"axis":[0,0,1],"retracted_deg":90,"deployed_deg":0,"mode":"swap_snapshot"},
        "mirror_wing_R": {"axis":[0,0,1],"retracted_deg":-90,"deployed_deg":0,"mode":"swap_snapshot"},
        "secondary_mirror_support": {"mode":"swap_snapshot"},
        "sunshield_0..4": {"mode":"swap_snapshot"},
    }
    if stowed:
        motion["array_0"] = {"mode":"fixed_stowed_accordion_snapshot"}
    else:
        motion["solar_panel_C"] = {"axis":[1,0,0],"retracted_deg":90,"deployed_deg":0,
                                   "mode":"existing_application_root_sweep"}
    L.export(file,asset=f"James Webb Space Telescope, {state}",references=REFERENCES,
             reference_dimensions_m={"primary_nominal_diameter":6.5,"segment_flat_to_flat":1.32,
                                     "largest_sunshield_length":21.197,"largest_sunshield_width":14.162,
                                     "launch_height":10.661,"launch_width":4.472,
                                     "solar_array_length_approx":6},
             articulation=motion, notes=[
        "Exterior geometry made from scratch using the supplied mirror, backplane and separated five-layer test assembly photographs and the NASA/ESA references. Interface origin and legacy GLB node frames retained.",
        "Estimated geometry: mirror sag, rear truss and mounts, secondary support joints and stowed dish offset, bus/ISIM cover placement and seams, radiator and antenna brackets and finishes, sizes and gaps of individual membranes, central opening and tensioning fittings, split aft boom, pallet shapes, folds, and deployment fittings. Membrane and foil creasing, optical chamfers and array cell dimensions are visual approximations.",
        "The separate launch GLB has an accordion stack. The existing application only rotates the deployed panel root, so its rigid playback envelope is larger than the true stowed accordion stack. The primary wings, secondary tripod and five shield nodes are paired poses for the application's node swaps.",
        "Stowed physical envelope follows the NASA engineering drawing (the legacy mesh had a smaller envelope). The metre scale, +Y axis and original node origins are retained. The launch interface is at Y=0."
    ])
    L.compare(existing,file)


if __name__ == "__main__":
    for stowed in (True,False):
        build(stowed)
