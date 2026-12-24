"""Build the four D3-b station assets with Blender in background mode."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Matrix, Vector
import _lib as L
from _lib import beam, cylinder, lathe, mesh, node, pbr, plate, tube
from d3_mir_a import AFT_ROTATION, ROOT_ROTATION, polar

OUT = L.ASSETS / "library/mir"
STOP = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
OVERVIEW = "https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/mir/mir.htm"
CHRONICLE = "https://www.nasa.gov/wp-content/uploads/2023/07/mirfinal.pdf"
UP = Vector((0, 0, 1))
RADIUS = 2.175
ARRAYS = ((-1, 0, 8.58), (0, -1, 8.58), (1, 0, 10.66), (0, 1, 10.66))


def palette():
    return {
        "foil": pbr("gold_kapton", "bc8739", .62, .37),
        "gold_light": pbr("creased_kapton", "d8ad65", .58, .43),
        "gold_seam": pbr("kapton_overlap", "9b6e31", .49, .48),
        "silver": pbr("silver_blanket", "c8c6bb", .41, .48),
        "silver_light": pbr("silver_crease", "d7d5c8", .43, .43),
        "silver_seam": pbr("silver_overlap", "a7a9a3", .37, .53),
        "orange": pbr("orange_blanket", "bc561f", .13, .66),
        "orange_light": pbr("orange_crease", "c4672e", .16, .61),
        "orange_seam": pbr("orange_overlap", "98421d", .18, .67),
        "alloy": pbr("machined_alloy", "acaea9", .74, .33),
        "steel": pbr("titanium_fittings", "646970", .69, .36),
        "black": pbr("dark_thermal_fabric", "343235", .12, .8),
        "white": pbr("ceramic_radiator", "e0dfd2", .14, .44),
        "navy": pbr("solar_substrate", "2f3036", .22, .56),
        "cell": pbr("solar_cells", "434659", .53, .29),
        "cell_light": pbr("solar_cells_alt", "535369", .5, .34),
        "back": pbr("wing_backing", "877253", .48, .54),
        "grid": pbr("solar_grid_and_busbars", "b3a28a", .54, .42),
        "glass": pbr("dark_optics", "333a44", .42, .23),
    }


def band(owner, mat, radius, z, height, steps=48):
    lathe(owner, mat, [(radius-.026, z-height/2), (radius, z-height/2),
                      (radius, z+height/2), (radius-.026, z+height/2)], steps)


def blanket(owner, mats, profile, steps=48, limit=2.17, folds=(0.,.14,.37,.63,.85,1.)):
    """Each gore has a depressed seam and irregular highlights in the same surface."""
    for k, ((r0, z0), (r1, z1)) in enumerate(zip(profile, profile[1:])):
        rows = []
        for v in folds:
            row = []
            for j in range(steps):
                a = tau*j/steps
                wrinkle = (.022*sin(7*a + 6*v + k) + .016*cos(17*a - 13*v + k)
                           + (.02 if j % 6 else -.023))
                r = min(limit,r0 + (r1-r0)*v + sin(pi*v)*min(1.,r0/1.8)*wrinkle)
                row.append(polar(a + .012*sin(pi*v)*sin(3*a+k), r, z0+(z1-z0)*v))
            rows.append(row)
        for i, (lower, upper) in enumerate(zip(rows, rows[1:])):
            for j in range(steps):
                p = (j+1) % steps
                m = mats[2] if j % 6 == 0 or (i == 0 and k > 0) else mats[int((j*7+i*3+k*7) % 13 == 0)]
                mesh(owner, m, (lower[j],lower[p],upper[p],upper[j]), [(0,1,2),(0,2,3)], True)


def pad(owner, mat, angle, radius, z, width, depth, length):
    plate(owner, mat, polar(angle,radius,z), (depth,width,length), angle)


def rail(owner, mat, angle, radius, low, high):
    points = [polar(angle,r,z) for r,z in ((radius-.07,low), (radius,low+.10),
                                           (radius,high-.10), (radius-.07,high))]
    for a,b in zip(points,points[1:]):
        tube(owner, mat, a, b, .027, 6)


def radiator(owner, m, angle, radius, z, length, span):
    start = angle-span/2
    lathe(owner, m["steel"], [(radius-.04,z-length/2),(radius,z-length/2),
                              (radius,z+length/2),(radius-.04,z+length/2)],
          20, start=start, sweep=span)
    lathe(owner, m["white"], [(radius+.012,z-length*.48),(radius+.012,z+length*.48)],
          20, start=start+.015, sweep=span-.03)
    for i in range(11):
        center = z+length*((i+.5)/11-.5)
        lathe(owner, m["silver_seam"], [(radius+.022,center-.009),(radius+.022,center+.009)],
              20, start=start+.019, sweep=span-.038)


def coupling(owner, m, z, sign, r, apds=False):
    # The mating plane is the original end position. All depth lies inboard.
    def profile(points):
        return [(radius,z-sign*depth) for radius,depth in (points if sign < 0 else points[::-1])]

    lathe(owner,m["steel"],profile([(r*.94,.0),(r,.052),(r,.23),(r*.86,.32)]),48)
    lathe(owner,m["black"],profile([(r*.79,.032),(r*.79,.15),(r*.73,.20)]),48)
    rim=[(r*.77,z),(r*.94,z)]
    lathe(owner,m["alloy"],rim[::-1] if sign<0 else rim,48)
    cylinder(owner,m["black"],r*.77,min(z-sign*.15,z-sign*.19),
             max(z-sign*.15,z-sign*.19),40)
    cylinder(owner,m["steel"],r*.52,min(z-sign*.144,z-sign*.176),
             max(z-sign*.144,z-sign*.176),36)
    for i in range(12):
        a=tau*i/12
        pad(owner,m["alloy"],a,r*.89,z-sign*.069,r*.14,.055,.067)
    for i in range(3):
        a=tau*i/3+.18
        pad(owner,m["alloy"],a,r*.74,z-sign*.059,r*.24,.13,.10)
        pad(owner,m["steel"],a+.28,r*.63,z-sign*.12,r*.16,.05,.08)
    if apds:
        for i in range(12):
            a=tau*i/12
            tube(owner,m["alloy"],polar(a,r*.91,z-sign*.25),polar(a,r*.99,z-sign*.075),.023,8)


def instrument(owner, m, a, r, z, diameter, length, hood="silver"):
    base = polar(a,r,z)
    direction = polar(a,1,0)
    tube(owner,m["steel"],base,base+direction*length,diameter*.5,16)
    tube(owner,m[hood],base+direction*(length*.23),base+direction*(length*.89),diameter*.56,16)
    tube(owner,m["glass"],base+direction*(length*.94),base+direction*(length+.011),diameter*.34,16)


def wing(owner, m, pivot, radial, index, torn):
    tangent = UP.cross(radial)
    slope = -.17 if torn else .10
    reach = 4.97163-RADIUS if torn else 13.00021-RADIUS
    width = 3.20 if index < 2 else 2.75
    hinge_end = .64 if torn else .82
    pieces = 3 if torn else 6 if index < 2 else 5
    interval = (reach-hinge_end)/pieces

    def pos(u, v=0, h=0, bay=0):
        distortion = 0.
        if torn:
            distortion = (.18*sin(v*2.7+u*3) + .12*sin(v*4.4-u*6)) * min(1.,u*.6)
            v *= 1-.16*sin(pi*(u-hinge_end)/(reach-hinge_end))**2
        return pivot + radial*u + tangent*v + UP*(h+slope*u+distortion+.005*bay)

    def quad(mat,u0,u1,v0,v1,h,back=False,bay=0):
        corners = [pos(u0,v0,h,bay),pos(u1,v0,h,bay),pos(u1,v1,h,bay),pos(u0,v1,h,bay)]
        mesh(owner,mat,corners,[(3,2,1,0) if back else (0,1,2,3)])

    for s in (-1,1):
        tube(owner,m["steel"],pos(.09,s*.10),pos(hinge_end,s*width*.44),.046,8)
        beam(owner,m["grid"],pos(.37,s*.09,-.14),pos(hinge_end,s*width*.44),.055)
    for j in range(pieces):
        a = hinge_end+j*interval
        b = hinge_end+(j+1)*interval-.027
        for side in (-1,1):
            e0,e1 = sorted((side*.036,side*width/2))
            if not torn:
                quad(m["navy"],a,b,e0,e1,.011,bay=j)
                quad(m["back"],a,b,e0,e1,-.017,True,bay=j)
            for row in range(7):
                du = (b-a)/7
                for col in range(5):
                    dv = (e1-e0)/5
                    if torn and ((j == 1 and side == 1 and abs(row-3)+abs(col-4)<4)
                                 or (j == 2 and side == -1 and row+col<4)
                                 or (j == 2 and side == 1 and row >= 5 and col < 3)):
                        continue
                    u = a+row*du
                    v = e0+col*dv
                    if torn:
                        quad(m["navy"],u,u+du-.004,v,v+dv-.003,.011,bay=j)
                        quad(m["back"],u,u+du-.003,v,v+dv-.003,-.017,True,bay=j)
                    quad(m["cell_light" if (row+col*3+j)%7==0 else "cell"],
                         u+.008,u+du-.010,v+.009,v+dv-.010,.018,bay=j)
            for v in (e0,e1):
                middle = (a+b)/2
                quad(m["grid"],a,middle,v-.013,v+.013,.025,bay=j)
                quad(m["grid"],middle,b,v-.013,v+.013,.025,bay=j)
                quad(m["grid"],a,b,v-.013,v+.013,-.024,True,bay=j)
                if not torn and v in (-width/2,width/2):
                    edge=[pos(a,v,-.024,j),pos(b,v,-.024,j),pos(b,v,.025,j),pos(a,v,.025,j)]
                    mesh(owner,m["grid"],edge,[(0,1,2,3) if v<0 else (3,2,1,0)])
            for u in (a,b):
                middle = (e0+e1)/2
                quad(m["alloy"],u-.015,u+.015,e0,middle,.026,bay=j)
                quad(m["alloy"],u-.015,u+.015,middle,e1,.026,bay=j)
                quad(m["alloy"],u-.015,u+.015,e0,e1,-.027,True,bay=j)
            for k in range(1,7):
                u = a + (b-a)*k/7
                quad(m["grid"],u-.008,u+.008,e0,e1,-.023,True,bay=j)
        if j<pieces-1:
            for v in (-width*.42,0,width*.42):
                beam(owner,m["steel"],pos(b-.06,v,-.026,j),pos(b+.088,v,-.026,j+1),.038)
    # The end cap establishes the same full radial reach in the rest pose.
    quad(m["alloy"],reach-.032,reach,-width*.493,width*.493,-.006,True)


def spektr(root, m, damaged, frames):
    blanket(root,(m["foil"],m["gold_light"],m["gold_seam"]),
            [(1.0,.27),(1.39,.70),(1.46,2.37),(2.12,3.39),(2.12,5.25),
             (2.12,7.46),(2.09,9.12),(1.80,9.58),(1.51,10.44),(1.23,11.70),
             (.86,12.53),(.84,12.71)],36,folds=(0.,.23,.56,1.))
    for z,r,h in ((.73,1.4,.1),(2.35,1.47,.075),(3.41,2.15,.11),(7.44,2.15,.10),
                  (9.12,2.11,.12),(9.60,1.82,.061),(12.54,.88,.10)):
        band(root,m["silver"],r,z,h,32)
    for a in (-.18,2.35):
        radiator(root,m,a,2.147,4.72,2.25,1.05)
    for a in (.73,2.7,3.68,5.54):
        rail(root,m["alloy"],a,2.194,4.1,5.9)
        rail(root,m["alloy"],a,2.193,6.02,7.31)
        pad(root,m["black"],a,2.127,6.65,.39,.125,.42)
        pad(root,m["silver"],a+.12,2.12,7.0,.38,.18,.49)
    for a in (.6,2.45,4.1,5.6):
        instrument(root,m,a,1.12,11.77,.29,.39)
        pad(root,m["black"],a,1.31,11.04,.41,.17,.53)
    for a in (.67,2.28,4.03,5.45):
        tube(root,m["alloy"],polar(a,1.12,12.06),polar(a,1.68,12.62),.035,8)
        pad(root,m["silver"],a,1.67,12.62,.18,.08,.19)
    arm = node("lyappa",(1.12,.81,.94),root)
    for a,b in zip(((1.12,.81,.94),(1.41,.91,1.31),(1.47,1.07,2.14)),
                   ((1.41,.91,1.31),(1.47,1.07,2.14),(1.18,.76,2.48))):
        tube(arm,m["alloy"],a,b,.072,10)
    motion = {}
    for i,(x,y,z) in enumerate(ARRAYS):
        radial = Vector((x,y,0))
        pivot = radial*RADIUS+UP*z
        owner = node(f"array_{i}",pivot,root)
        torn = damaged and i==1
        forward = (radial+UP*(-.17 if torn else .10)).normalized()
        lateral = UP.cross(radial)
        frames[owner] = Matrix((lateral,forward.cross(lateral),forward)).transposed()
        # Fixed stand-off, wider at the hull than at the rotary joint.
        tube(root,m["steel"],pivot-radial*(.21 if i<2 else .86),pivot-radial*.016,.126,12)
        tube(root,m["alloy"],pivot-radial*.15,pivot+radial*.061,.093,12)
        wing(owner,m,pivot,radial,i,torn)
        motion[owner.name] = (dict(axis=[0,1,0], deployed_deg=0, locked=True) if torn
                              else dict(axis=[0,1,0], deployed_deg=0, tracking_deg=[-180,180]))
    return motion


def priroda(root, m):
    blanket(root,(m["silver"],m["silver_light"],m["silver_seam"]),
            [(1.0,.25),(1.55,.82),(1.76,2.21),(2.14,3.28),(2.145,5.2),
             (2.145,7.43),(2.13,8.9),(2.02,9.88),(1.75,10.87),(1.28,11.53),(1,11.76)])
    for z,r in ((.86,1.57),(2.19,1.78),(3.28,2.19),(5.19,2.17),(7.43,2.16),
                (8.91,2.168),(9.87,2.04),(11.54,1.3)):
        band(root,m["silver_seam"],r,z,.082)
    radiator(root,m,2.79,2.166,4.65,2.1,.94)
    for a,z,r,d,h in ((2.65,6.42,1.96,.64,.22),(2.5,7.96,1.96,.83,.28),
                      (3.08,8.55,1.93,.38,.214),(3.51,9.43,1.89,.58,.34),
                      (2.21,10.19,1.75,.43,.42),(4.07,10.6,1.56,.52,.38),
                      (1.94,11.02,1.45,.30,.39),(5.23,10.3,1.70,.41,.26)):
        instrument(root,m,a,r,z,d,h)
    for a,r,z,w,d,h in ((2.55,1.39,11.39,.56,.46,.62),(3.26,1.30,11.65,.68,.49,.43),
                        (3.75,1.66,10.89,.63,.42,.58),(4.58,1.48,11.35,.53,.51,.71),
                        (5.1,1.26,11.57,.49,.36,.47)):
        pad(root,m["steel"],a,r-.10,z-.27,w+.13,d,.16)
        pad(root,m["silver"],a,r,z,w,d,h)
        pad(root,m["white"],a,r+.07,z+h/2,w*.74,d*.79,.12)
        pad(root,m["black"],a,r+d*.52,z+.032,w*.56,.052,h*.48)
    for a in (.48,2.02,3.63,5.23):
        rail(root,m["alloy"],a,2.173,3.6,5.46)
        rail(root,m["alloy"],a,2.174,5.68,7.49)
        pad(root,m["black"],a,2.10,8.39,.37,.18,.57)
    # Shallow curved reflector with sparse lattice and end trunnions.
    a = 3*pi/4
    radar = node("travers_sar", polar(a,1.92,6.6),root)
    outward = polar(a,1,0)
    across = UP.cross(outward)
    def point(s,z):
        return outward*(2.43+.026*(s/.60)**2)+across*s+UP*z
    for j in range(13):
        z=4.3+j*.38
        for i in range(8):
            s=-.60+i*.15
            tube(radar,m["alloy"],point(s,z),point(s+.15,z),.011,5)
    for i in range(9):
        s=-.60+i*.15
        beam(radar,m["silver_seam"],point(s,4.3),point(s,8.86),.023 if i in (0,8) else .014)
    for z in (4.39,8.76):
        for s in (-.60,.60):
            beam(radar,m["steel"],polar(a,1.93,z)+across*s*.34,point(s,z),.036)
    beam(radar,m["alloy"],polar(a,2.55,4.41),polar(a,2.55,8.71),.038)


def docking(root,m):
    blanket(root,(m["orange"],m["orange_light"],m["orange_seam"]),
            [(.56,.24),(.83,.44),(1.06,.78),(1.07,1.62),(1.07,2.42),
             (1.07,3.15),(1.055,3.93),(.83,4.26),(.56,4.46)],40,1.095)
    for z,r,h in ((.435,.84,.08),(.786,1.115,.058),(1.63,1.083,.031),
                  (3.14,1.084,.034),(3.93,1.115,.062),(4.26,.85,.073)):
        band(root,m["orange_seam"] if 1<z<3.5 else m["steel"],r,z,h,48)
    for a in (.37,2.01,3.52,5.13):
        rail(root,m["alloy"],a,1.145,1.04,3.67)
        for z in (.88,3.80):
            pad(root,m["steel"],a+.11,1.07,z,.13,.078,.16)
    for i,a in enumerate((.78,3.92)):
        pack = node(f"stowed_solar_pack_{i}",polar(a,1.03,2.15),root)
        for j in range(6):
            pad(pack,m["back"] if i else m["silver"],a,1.09+j*.014,2.38,.56,.026,1.40)
        for z in (1.65,3.1):
            pad(pack,m["alloy"],a,1.185,z,.67,.075,.106)
            for t in (-.27,.27):
                shift=UP.cross(polar(a,t,0))
                beam(pack,m["steel"],polar(a,1.03,z)+shift,polar(a,1.20,z)+shift,.036)
        for t in (-.285,.285):
            shift=UP.cross(polar(a,t,0))
            beam(pack,m["alloy"],polar(a,1.183,1.65)+shift,polar(a,1.183,3.10)+shift,.033)
    for a in (1.55,4.69):
        for z,r in ((.69,.94),(.9,1.04),(3.8,1.04),(4.02,.95)):
            pad(root,m["black"],a,r,z,.11,.047,.105)
    for a in (1.92,5.32):
        for z in (1.02,3.63):
            tube(root,m["alloy"],polar(a,1.06,z),polar(a,1.16,z+.19),.023,8)
    instrument(root,m,2.42,1.02,3.59,.18,.17,"alloy")
    pad(root,m["white"],5.28,1.102,2.55,.17,.042,.29)
    band(root,m["black"],.91,.41,.16)
    band(root,m["black"],.91,4.29,.16)


MODELS = {
    "spektr": (13., 4.4, "Mir Spektr, nominal deployed arrays"),
    "spektr_damaged": (13., 4.4, "Mir Spektr after the Progress M-34 collision"),
    "priroda": (12., 4.4, "Mir Priroda in orbit"),
    "docking_module": (4.7, 2.2, "Mir Shuttle Docking Module, STS-74 delivery"),
}


def build(key):
    length, diameter, title = MODELS[key]
    L.reset()
    m=palette()
    root=node(key)
    aft=node("port_aft",parent=root)
    fwd=node("port_fwd",(0,0,length),root)
    frames={root:ROOT_ROTATION,aft:AFT_ROTATION,fwd:Matrix.Identity(3)}
    refs=[OVERVIEW]
    motion={}
    if key.startswith("spektr"):
        damaged = key.endswith("damaged")
        motion=spektr(root,m,damaged,frames)
        refs += [CHRONICLE+"#page=22",
                 "https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/documentation/mir-summaries/mir23/interviews.htm"]
        notes=["Historic dimensions are 14.4 × 4.4 m. The 13 m port-to-port datum and deployed wing reach inherit the assembled Mir scene.",
               "Estimated: blanket seams and folds, radiator and instrument positions, Lyappa parked shape, cell and hinge counts, wing sweep and tracking limits."]
        if damaged:
            notes += ["Only array_1 differs. Estimated: the depth and pattern of tears, twisted surviving ribs, and missing outboard sections. The shorter silhouette follows the original asset. Real hull and radiator damage is documented but intentionally excluded from this variant."]
    elif key=="priroda":
        priroda(root,m)
        refs += [CHRONICLE+"#page=51", "https://commons.wikimedia.org/wiki/File:Priroda_(STS-91).jpg",
                 "https://commons.wikimedia.org/wiki/File:S79e5219.jpg"]
        notes=["No solar wings. Estimated: side and end instrument identities and placement, radiator seams and finish, and curvature, mounting angle and projection of the Travers SAR. The reflector is condensed to the assembly envelope."]
    else:
        docking(root,m)
        refs += ["https://www.nasa.gov/history/SP-4225/sts74/photo/sts-74-photo.htm",
                 "https://ntrs.nasa.gov/citations/19970001479"]
        notes=["STS-74 delivery pose with two folded solar-array packs. Estimated: pack proportions and mounting, seam locations, camera and connector details. Orbiter payload-bay-only fixtures omitted.",
               "The stowed packs can be hidden individually for a later configuration after the arrays were removed from the docking module."]
    r=.91 if key=="docking_module" else 1.02225
    coupling(aft,m,0.,-1,r,key=="docking_module")
    coupling(fwd,m,length,1,r,key=="docking_module")

    L.merge()
    # Keep the mating and tracking frames while building in assembled coordinates.
    mesh_offsets = {o:o.matrix_world.copy() for o in bpy.context.scene.objects if o.type=="MESH"}
    pivots = {o:o.matrix_world.translation.copy() for o in bpy.context.scene.objects if o.type=="EMPTY"}
    for o,pivot in pivots.items():
        o.matrix_world = Matrix.Translation(pivot) @ frames.get(o,Matrix.Identity(3)).to_4x4()
        bpy.context.view_layer.update()
    for o,world in mesh_offsets.items():
        o.data.transform(o.parent.matrix_world.inverted() @ world)
        o.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

    dimensions = dict(port_spacing=length, nominal_diameter=diameter,
                      historic_length=14.4 if key.startswith("spektr") else length)
    L.export(OUT/(key+".glb"),asset=title,model=key,references=refs,
             reference_dimensions_m=dimensions,articulation=motion,notes=notes)


if __name__=="__main__":
    for model in MODELS:
        if STOP.exists():
            print(f"STOP before {model}")
            break
        build(model)
