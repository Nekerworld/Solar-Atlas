"""Hayabusa-class exterior models, with the original GLB attachment frames.

Run in background Blender. hayabusa2.py and dart.py reuse the exterior primitives.
"""
import sys
from pathlib import Path
from math import pi, sin, cos, tau
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Vector, Quaternion, Matrix
import _lib as L
from _lib import mesh, plate, lathe, cylinder, tube, beam, node, pbr


def materials():
    return {
        "gold": pbr("kapton_gold", "d7a43d", .85, .26),
        "gold_light": pbr("kapton_highlight", "e0b64e", .85, .28),
        "gold_dark": pbr("kapton_fold", "bc8a2f", .85, .28),
        "silver": pbr("aluminium", "bcc3c6", .68, .33),
        "white": pbr("radiator_white", "e5e5dc", .12, .52),
        "black": pbr("black_blanket", "27272b", .18, .6),
        "steel": pbr("machined_metal", "7d8589", .76, .32),
        "glass": pbr("optical_glass", "1a3344", .64, .15),
        "cell": pbr("solar_cell_blue", "182d59", .49, .31),
        "cell_alt": pbr("solar_cell_blue_variation", "213e65", .46, .34),
        "cell_dark": pbr("solar_cell_black", "202232", .45, .35),
        "grid": pbr("cell_contacts", "92877b", .57, .45),
    }


def foil(n, mats, center, u, v, nu, nv, relief=.018, dark=False, seed=0):
    """A triangulated blanket with sewn edges and irregular angular creases."""
    rng = Random(seed)
    center, u, v = map(Vector, (center, u, v))
    normal = u.cross(v).normalized()
    vertices = []
    for j in range(nv + 1):
        for i in range(nu + 1):
            edge = i in (0, nu) or j in (0, nv)
            a = i / nu - .5
            b = j / nv - .5
            if not edge:
                a += rng.uniform(-.30, .30) / nu
                b += rng.uniform(-.30, .30) / nv
            height = 0 if edge else relief * (rng.uniform(-.45, 1) +
                         .65 * sin(i * 2.1 + j * .7))
            vertices.append(center + u*a + v*b + normal*height)
    for j in range(nv):
        for i in range(nu):
            a = j*(nu+1)+i
            b = a+nu+1
            tris = ((a,a+1,b+1),(a,b+1,b)) if (i+j)%2 else ((a,a+1,b),(a+1,b+1,b))
            for tri in tris:
                key = "black" if dark else rng.choices(
                    ("gold", "gold_light", "gold_dark"), (13, 2, 2))[0]
                mesh(n, mats[key], [vertices[k] for k in tri], [(0,1,2)])
    for sign in (-1, 1):
        for direction, other in ((u,v),(v,u)):
            a = center + sign*other/2-direction/2
            beam(n, mats["black" if dark else "gold_dark"], a, a+direction, .012)


def bus_blankets(n, m, hx, hy, height, dark_faces=()):
    plate(n, m["gold"], (0,0,height/2), (2*hx-.035,2*hy-.035,height-.025))
    surfaces = [
        ((0,-hy,height/2),(2*hx,0,0),(0,0,height)),
        ((0,hy,height/2),(-2*hx,0,0),(0,0,height)),
        ((hx,0,height/2),(0,2*hy,0),(0,0,height)),
        ((-hx,0,height/2),(0,-2*hy,0),(0,0,height)),
        ((0,0,height),(2*hx,0,0),(0,2*hy,0)),
        ((0,0,0),(2*hx,0,0),(0,-2*hy,0)),
    ]
    for i,(c,u,v) in enumerate(surfaces):
        foil(n,m,c,u,v,12,10 if i<4 else 12, dark=i in dark_faces,seed=47+i)
    for x in (-hx,hx):
        for y in (-hy,hy):
            beam(n,m["silver"],(x,y,.025),(x,y,height-.025),.024)


def oriented_lathe(n, mat, center, direction, profile, steps=32, caps=False):
    transform = Matrix.Translation(center) @ Vector(direction).to_track_quat("Z","Y").to_matrix().to_4x4()
    lathe(n,mat,profile,steps,caps=caps,transform=transform)


def aperture(n, m, center, axis, radius, length=.09):
    oriented_lathe(n,m["steel"],center,axis,
                   [(radius*.85,0),(radius, .021),(radius,length),
                    (radius*.75,length),(radius*.75,.027)],32)
    oriented_lathe(n,m["black"],center,axis,[(radius*.76,.026),(radius*.76,.032)],32,True)
    oriented_lathe(n,m["glass"],center,axis,[(radius*.63,.034),(radius*.63,.039)],32,True)


def radiator(n,m,x,y,z,width,height,sign=-1):
    plate(n,m["silver"],(x,y,z),(width,.035,height))
    plate(n,m["white"],(x,y+sign*.020,z),(width-.045,.012,height-.045))
    for k in range(1,5):
        plate(n,m["steel"],(x-width/2+k*width/5,y+sign*.029,z),(.005,.005,height-.05))


def hinge_node(root, i, pivot):
    s = -1 if i==0 else 1
    wing = node(f"array_{i}",pivot,root)
    # Same original rest quaternion. Geometry is converted to that frame after merge.
    q = Quaternion((.5171627402,.4822269082,s*.4822268784,s*.5171626806))
    return wing,q


def restore_rotations(rotations):
    L.merge()
    for n,q in rotations:
        for child in n.children:
            if child.type == "MESH":
                child.data.transform(q.inverted().to_matrix().to_4x4())
        n.rotation_mode = "QUATERNION"
        n.rotation_quaternion = q
    bpy.context.view_layer.update()


def solar_cells(n,m, x0,x1,z,width,nx,ny,black=False,y_center=0):
    """Separate blue/black cells, narrow contact strips, without coplanar faces."""
    x0,x1=sorted((x0,x1))
    dx,dy=(x1-x0)/nx,width/ny
    for i in range(nx):
        for j in range(ny):
            x,y=x0+(i+.5)*dx,y_center-width/2+(j+.5)*dy
            a,b=dx*.46,dy*.46
            key="cell_dark" if black else ("cell_alt" if (i+2*j)%7==0 else "cell")
            mesh(n,m[key],[(x-a,y-b,z),(x+a,y-b,z),(x+a,y+b,z),(x-a,y+b,z)],[(0,1,2,3)])
            # fine silver current collector along one edge of each cell
            w=dx*.018
            mesh(n,m["grid"],[(x+a-w,y-b,z+.0008),(x+a,y-b,z+.0008),
                               (x+a,y+b,z+.0008),(x+a-w,y+b,z+.0008)],[(0,1,2,3)])


def rigid_wings(root,bus,m,second):
    # JAXA top view: the stalk ends at the central leaf. The outer
    # leaves extend perpendicular to that stalk, forming an H planform.
    px,z,tip,width,leaf_lengths,gap = (
        (.752,.7,2.990,1.36,(1.36,1.40,1.36),.054) if second else
        (.705,.588,2.850,1.40,(1.38,1.38,1.38),.030))
    rotations=[]
    for i,s in enumerate((-1,1)):
        wing,q=hinge_node(root,i,(s*px,0,z))
        rotations.append((wing,q))
        hub=px+.115
        start=tip-width
        tube(bus,m["steel"],(s*(px-.06),0,z),(s*hub,0,z),.062,16)
        tube(wing,m["silver"],(s*(hub+.01),0,z),(s*(start+.06),0,z),.045,16)
        x_center=s*(start+tip)/2
        y0=-(sum(leaf_lengths)+2*gap)/2
        for j,length in enumerate(leaf_lengths):
            y1=y0+length
            y_center=(y0+y1)/2
            plate(wing,m["steel"],(x_center,y_center,z),(width-.001,length-.001,.027))
            plate(wing,m["black"],(x_center,y_center,z+.015),(width-.025,length-.026,.008))
            solar_cells(wing,m,s*(start+.018),s*(tip-.018),z+.020,length-.04,
                        10 if second else 12,10,y_center=y_center)
            for y in (y0+.008,y1-.008):
                beam(wing,m["silver"],(s*(start+.008),y,z),(s*(tip-.008),y,z),.015)
            for x in (start+.008,tip-.008):
                beam(wing,m["silver"],(s*x,y0+.008,z),(s*x,y1-.008,z),.015)
            for y in (y_center-length*.30,y_center+length*.30):
                beam(wing,m["steel"],(s*start,y,z-.019),(s*tip,y,z-.019),.017)
            if j:
                # Seam hinge pins run along the stalk direction.
                for x in (start+width*.16,tip-width*.16):
                    beam(wing,m["silver"],(s*x,y0-gap-.012,z),(s*x,y0+.012,z),.026)
                    tube(wing,m["steel"],(s*(x-.05),y0-gap/2,z),
                         (s*(x+.05),y0-gap/2,z),.022,8)
            y0=y1+gap
    return rotations


def ion_cluster(bus,m,hy,h):
    # Four microwave ion-engine apertures on the aft equipment panel.
    plate(bus,m["silver"],(0,hy+.018,h*.55),(.60,.042,.60))
    plate(bus,m["black"],(0,hy+.048,h*.55),(.54,.024,.54))
    for x,z in ((-.145,h*.55-.145),(.145,h*.55-.145),(-.145,h*.55+.145),(.145,h*.55+.145)):
        at=(x,hy+.066,z)
        oriented_lathe(bus,m["silver"],at,(0,1,0),[(.106,0),(.106,.045),(.081,.052),(.077,.041)],24)
        oriented_lathe(bus,m["black"],at,(0,1,0),[(.076,.015),(.076,.043)],24,True)
        for j in range(-3,4):
            w=(.070**2-(j*.018)**2)**.5
            beam(bus,m["steel"],(x-w,hy+.109,z+j*.018),(x+w,hy+.109,z+j*.018),.003)


def horn(root,m,second):
    x,y=.05,-.12
    n=node("sampler_horn",(x,y,0),root)
    depth=1.0 if second else .66
    lathe(n,m["silver"],[(.15,-depth),(.155,-depth+.025),(.13,-depth+.07),
                         (.095,-depth+.18),(.096,-.09),(.15,-.045),(.16,0)],32,(x,y))
    lathe(n,m["black"],[(.126,-depth+.016),(.083,-depth+.17),(.08,-.1)],32,(x,y))
    for i in range(11 if second else 7):
        z=-.1-(depth-.25)*i/(10 if second else 6)
        finish=m["black" if second or i%3 else "gold_dark"]
        lathe(n,finish,[(.097,z-.025),(.119,z-.014),(.119,z+.004),(.097,z+.018)],24,(x,y))
    lathe(n,m["gold"],[(.128,-.095),(.14,-.07),(.14,-.008),(.16,0)],24,(x,y))
    return depth


def capsule(root,bus,m,hy,h,second):
    x,z=(-.31,h*.72) if second else (0,h*.40)
    at=(x,-hy-.01,z)
    cap=node("return_capsule",at,root)
    radius=.20 if second else .205
    oriented_lathe(bus,m["steel"],at,(0,-1,0),[(radius*1.13,0),(radius*1.13,.045)],32,True)
    oriented_lathe(cap,m["black"],at,(0,-1,0),[(radius,.047),(radius,.088),(radius*.89,.126),
                                                  (radius*.65,.18),(0,.20)],40,True)
    oriented_lathe(cap,m["gold"],at,(0,-1,0),[(radius*.99,.054),(radius*1.02,.073),
                        (radius*.99,.091),(radius*.88,.117),(radius*.85,.114)],40)


def build(second=False):
    L.reset()
    m=materials()
    name="Hayabusa2" if second else "Hayabusa"
    root=node(name)
    bus=node("bus",parent=root)
    hx,hy,h=(.80,.765,1.25) if second else (.75,.525,1.05)
    bus_blankets(bus,m,hx,hy,h,dark_faces=(1,) if second else ())
    rotations=rigid_wings(root,bus,m,second)
    ion_cluster(bus,m,hy,h)
    depth=horn(root,m,second)
    capsule(root,bus,m,hy,h,second)
    radiator(bus,m,.43,-hy-.026,h*.72,.38,.42,-1)
    for x,z,r in ((-.43,h*.23,.075),(.23,h*.19,.063),(.50,h*.30,.052)):
        aperture(bus,m,(x,-hy-.025,z),(0,-1,0),r)
    aperture(bus,m,(-.34,.23,-.002),(0,0,-1),.065)
    aperture(bus,m,(.31,.21,-.002),(0,0,-1),.074)
    for s in (-1,1):
        for y in (-hy+.08,hy-.08):
            oriented_lathe(bus,m["steel"],(s*(hx-.10),y,.03),(s,0,-.45),
                           [(.035,0),(.045,.025),(.055,.10),(.039,.10),(.025,.025)],16)
        tube(bus,m["silver"],(s*(hx-.08),-hy+.08,h-.02),(s*(hx+.08),-hy-.13,h+.17),.012,10)
    hga_q=Quaternion((0,0,0,-1))
    if second:
        for x,r,label in ((-.37,.33,"hga_x_band"),(.37,.28,"hga_ka_band")):
            ant=node(label,(x,0,1.31),root)
            cylinder(bus,m["steel"],.10,1.25,1.346,24,(x,0))
            lathe(ant,m["silver"],[(r*.90,1.35),(r,1.37),(r,1.405),(r*.985,1.414)],64,(x,0),True)
            cylinder(ant,m["black"],r*.981,1.414,1.425,64,(x,0))
            for i in range(8):
                a=i*tau/8
                plate(ant,m["gold"],(x+r*cos(a),r*sin(a),1.38),(.025,.035,.023),a)
            rotations.append((ant,hga_q))
        # MASCOT, SCI and other exposed navigation fittings indicated in the JAXA inventory.
        plate(bus,m["black"],(.39,hy*.47,-.074),(.34,.32,.15))
        plate(bus,m["silver"],(.39,hy*.47,-.154),(.31,.29,.018))
        oriented_lathe(bus,m["gold"],(-.37,-.31,-.014),(0,0,-1),[(.125,0),(.17,.15),(.14,.22)],24,True)
        plate(bus,m["silver"],(-.49,-hy-.05,h*.42),(.23,.12,.22))
    else:
        ant=node("hga",(0,0,1.13),root)
        cylinder(bus,m["steel"],.15,1.05,1.15,24)
        bowl=[(0,1.15),(.16,1.156),(.37,1.174),(.57,1.20),(.78,1.245)]
        lathe(ant,m["silver"],bowl+[(.78,1.259),(.57,1.217),(.37,1.191),(.16,1.173),(0,1.167)],64)
        for i in range(3):
            a=i*tau/3+pi/6
            tube(ant,m["silver"],(.70*cos(a),.70*sin(a),1.238),(0,0,1.624),.012,10)
        cylinder(ant,m["steel"],.032,1.59,1.6526,24)
        rotations.append((ant,hga_q))
    restore_rotations(rotations)
    path=L.ASSETS/f"library/japan/{name.lower()}.glb"
    L.export(path,asset=name+" sample-return spacecraft, deployed cruise/sample configuration",
             references=["https://www.isas.jaxa.jp/en/missions/spacecraft/past/hayabusa.html",
                         "https://www.isas.jaxa.jp/visit/pdf/en/Hayabusa2_1_2.pdf",
                         "https://darts.isas.jaxa.jp/en/missions/hayabusa2",
                         "https://nanohana01.isas.jaxa.jp/en/enjoy/material/factsheet/FactSheet_en_v2.31s.pdf#page=42",
                         "https://planetary.jp/hayabusa2/data_summary/pdf/model_data_v1.pdf#page=11",
                         "https://edu.jaxa.jp/contents/other/spaceinf/hayabusa/about/apparatus.html",
                         "https://www.isas.jaxa.jp/j/enterp/missions/hayabusa/fun/papercraft.shtml",
                         "https://jpn.nec.com/ad/cosmos/qa/index.html"],
             reference_dimensions_m=dict(body=[2*hx,2*hy,h],deployed_span=5.98 if second else 5.7,
                                         solar_paddle_chord=4.228 if second else 4.2,
                                         solar_paddle_width=1.36 if second else 1.4,
                                         sampler_horn_extension_estimate=depth),
             articulation={**{f"array_{i}":dict(axis=[0,1,0],tracking_deg=[-180,180],deployed_deg=0) for i in range(2)},
                           "return_capsule":dict(axis=[0,0,1],action="separate")},
             solar_paddle_folding=dict(
                 deployed_layout="H-shaped; three leaves side by side perpendicular to each support stalk",
                 stowage="The two outer leaves fold at their seams parallel to the support stalk toward a compact stack against the central leaf; the support assembly stows against the spacecraft side.",
                 fold_geometry="Estimated fold order and hardware clearance; folded state and independent leaf animation are not modeled.",
                 array_frames="Original array_N pivot and local +Y tracking axis retained."),
             notes=["Original root, bus, array and HGA frames preserved; spacecraft bus base remains Y=0. Newly represented horn extends below that datum.",
                    "HGA fixed to spacecraft; capsule is a separate detachable node. Solar paddles shown deployed. Tracking range is a geometric clearance estimate, not verified operational limits.",
                    "User reference collage and JAXA diagrams established main silhouettes, gold blanket, silver/dark antennas and panel counts. JAXA ion-engine photo establishes four engines in a square for Hayabusa2. Estimated: exact seams, folds, cell pitch, radiator and camera placements, engine mounting dimensions and small fittings; horn and capsule profile/position approximate."])
    return path


if __name__ == "__main__":
    build()
