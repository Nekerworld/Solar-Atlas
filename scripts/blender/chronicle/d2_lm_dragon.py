"""D2 Eagle LM and first/second generation Dragon exterior models; metres, Blender Z up."""
import sys, math, random, tempfile
from pathlib import Path
from mathutils import Vector, Quaternion
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
import _lib as L

from math import sin, cos, pi, tau
from _lib import node, pbr, mesh, lathe, cylinder, tube, plate, beam

OUT = Path(tempfile.gettempdir()) / "d2-lm-dragon-review"
OUT.mkdir(exist_ok=True)
STOP = Path(__file__).resolve().parents[3]/"docs/codex/chronicle-models/STOP"
def stop():
    if STOP.exists():
        raise SystemExit("STOP")

def materials():
    global white, silver, dark, black, gold, copper, amber, steel, glass, cell, grid, radiator
    white=pbr("white_thermal", "deded7", .16,.49)
    silver=pbr("aluminium", "a9adb1", .73,.36)
    steel=pbr("machined_metal", "747c84", .78,.32)
    dark=pbr("black_blanket", "302e30", .20,.68)
    black=pbr("nozzle_interior", "151820", .35,.62)
    gold=pbr("gold_foil", "e4a51b", .82,.31)
    copper=pbr("orange_foil", "c66c23", .83,.37)
    amber=pbr("light_foil", "efd071", .75,.42)
    glass=pbr("window", "17232d", .50,.16)
    cell=pbr("photovoltaic_cell", "182c4d", .48,.27)
    grid=pbr("cell_interconnect", "9c9290", .53,.45)
    radiator=pbr("radiator", "cad2d1", .34,.46)

def polar(a,r,z):
    return Vector((r*cos(a),r*sin(a),z))

def bell(n, center, direction, scale):
    axis=Vector(direction).normalized()
    q=axis.to_track_quat("Z","Y")
    profile=[(.32,0),(.37,.25),(.54,.62),(.67,1),(.54,1),(.44,.67),(.25,.15)]
    vertices=[Vector(center)+q@Vector((scale*r*cos(tau*i/12),scale*r*sin(tau*i/12),scale*z))
              for r,z in profile for i in range(12)]
    faces=[(j*12+i,j*12+(i+1)%12,(j+1)*12+(i+1)%12,(j+1)*12+i)
           for j in range(len(profile)-1) for i in range(12)]
    mesh(n,steel,vertices,faces[:36],True)
    mesh(n,black,vertices,faces[36:],True)

def dish(n, center, direction, radius):
    q=Vector(direction).to_track_quat("Z","Y")
    center=Vector(center)
    rings=[(.04,0),(.35,.035),(.7,.13),(1,.25),(.97,.26),(.68,.15),(.34,.055),(.04,.025)]
    verts=[center+q@Vector((radius*r*cos(tau*i/24),radius*r*sin(tau*i/24),radius*z))
           for r,z in rings for i in range(24)]
    mesh(n,silver,verts,[(j*24+i,j*24+(i+1)%24,(j+1)*24+(i+1)%24,(j+1)*24+i)
                          for j in range(len(rings)-1) for i in range(24)],True)
    focus=center+q@Vector((0,0,.65*radius))
    for a in range(3):
        tube(n,steel,center+q@polar(tau*a/3,.96*radius,.25*radius),focus,.012,6)
    tube(n,white,focus,focus+q@Vector((0,0,.10)),.034,10)

def foil(n, a,b,c,d,seed,mat,nu=12,nv=9):
    """Folded quilt: shared vertices and variation along creased diagonal facets."""
    rng=random.Random(seed)
    a,b,c,d=map(Vector,(a,b,c,d))
    normal=(b-a).cross(d-a).normalized()
    verts=[]
    for j in range(nv+1):
        for i in range(nu+1):
            u,v=i/nu,j/nv
            pt=(1-v)*((1-u)*a+u*b)+v*((1-u)*d+u*c)
            if i not in (0,nu) and j not in (0,nv):
                pt+=normal*(.025*sin(i*2.8+j*1.9)+rng.uniform(-.028,.028))
                pt+=(b-a)*rng.uniform(-.018,.018)+(d-a)*rng.uniform(-.02,.02)
            verts.append(pt)
    faces=[]
    for j in range(nv):
        for i in range(nu):
            k=j*(nu+1)+i
            faces.extend([(k,k+1,k+nu+2),(k,k+nu+2,k+nu+1)])
    mesh(n,mat,verts,faces)

def lm_ascent_shell(ascent):
    # Rounded forward crew compartment, with the upper face raked back towards the tunnel.
    front = [
        (-.61,-1.12,.58), (.61,-1.12,.58), (1.05,-1.46,.83), (1.23,-1.63,1.20),
        (1.24,-1.25,1.90), (1.04,-1.06,2.43), (.62,-.94,2.78), (-.62,-.94,2.78),
        (-1.04,-1.06,2.43), (-1.24,-1.25,1.90), (-1.23,-1.63,1.20), (-1.05,-1.46,.83),
    ]
    rear = [(x*.94,-.16,z) for x, _, z in front]
    for i, mat in enumerate((dark,dark,dark,silver,steel,silver,silver,silver,steel,dark,steel,dark)):
        j = (i+1)%len(front)
        mesh(ascent,mat,[front[i],rear[i],rear[j],front[j]],[(0,1,2,3)])
    face = front + [
        (-.46,-1.89,.98), (.46,-1.89,.98), (.46,-1.89,1.39), (-.46,-1.89,1.39),
        (-.30,-1.32,2.70), (.30,-1.32,2.70), (0,-1.43,1.67),
        (-.46,-1.48,1.74), (.46,-1.48,1.74),
    ]
    mesh(ascent,dark,face,[(0,1,13,12),(12,13,14,15),(1,2,3,14,13),(11,0,12,15,10)])
    mesh(ascent,silver,face,[(3,4,5,20),(3,20,14),(5,6,17),(6,7,16,17),(7,8,16),
                           (8,9,10,19),(19,10,15),(20,17,18),(16,19,18),
                           (15,14,18),(14,20,18),(18,19,15)])
    mesh(ascent,steel,face,[(17,16,18)])
    for indices in ((20,5,17),(8,19,16)):
        panel = [Vector(face[i]) for i in indices]
        center = sum(panel,Vector())/3
        normal = (panel[1]-panel[0]).cross(panel[2]-panel[0]).normalized()
        bezel = [center+(p-center)*.82 for p in panel]
        pane = [center+(p-center)*.69-normal*.022 for p in panel]
        faces = [(i,(i+1)%3,(i+1)%3+3,i+3) for i in range(3)]
        mesh(ascent,silver,panel+bezel,faces)
        mesh(ascent,steel,bezel+pane,faces)
        mesh(ascent,glass,pane,[(0,1,2)])

    # Midsection and aft equipment bay. Tank covers have distinct footprints and heights.
    bay = [(-1.25,-.4),(1.24,-.41),(1.28,.76),(.82,1.49),(-.89,1.43),(-1.25,.85)]
    cylinder(ascent,dark,.83,.395,.54,24)
    rings = [[(x*s,y*s,z) for x,y in bay] for z,s in ((.46,.76),(.85,1),(2.56,1),(3.10,.59))]
    for lower, upper in zip(rings,rings[1:]):
        for i, mat in enumerate((dark,dark,steel,silver,dark,silver)):
            j = (i+1)%len(bay)
            mesh(ascent,mat,[lower[i],lower[j],upper[j],upper[i]],[(0,1,2,3)])
    mesh(ascent,dark,rings[0],[tuple(reversed(range(len(bay))))])
    mesh(ascent,silver,rings[-1],[tuple(range(len(bay)))])
    covers = (
        ((-1.19,.44),(.85,.68),((.73,.40),(.93,.74),(1.19,1),(1.51,.84),(1.69,.44))),
        ((1.18,.62),(.53,.49),((.64,.45),(.93,.96),(1.31,1),(1.58,.75),(1.73,.36))),
    )
    for side, ((cx,cy),(rx,ry),levels) in enumerate(covers):
        angles = [tau*(i+.5)/8 for i in range(8)]
        rings = [[(cx+rx*s*cos(a),cy+ry*s*sin(a),z) for a in angles] for z,s in levels]
        for band, (lower,upper) in enumerate(zip(rings,rings[1:])):
            for i in range(8):
                j = (i+1)%8
                corners = lower[i],lower[j],upper[j],upper[i]
                if i in ((2,3,4,5) if side==0 else (0,6,7)) and band in (1,2):
                    foil(ascent,*corners,80+20*side+8*band+i,dark if i%2 else steel,5,4)
                else:
                    mesh(ascent,(dark,silver,dark,steel)[(i+band+side)%4],corners,[(0,1,2,3)])
        mesh(ascent,dark,rings[0],[tuple(reversed(range(8)))])
        mesh(ascent,steel,rings[-1],[tuple(range(8))])

def lm():
    L.reset(); materials()
    root=node("Eagle LM-5")
    ascent=node("lm_ascent",(0,0,.4),root)
    descent=node("lm_descent",(0,0,-1.38),root)
    engine=node("engine_descent",(0,0,-1.74),descent)
    node("port_zenith",(0,-.06,3.28),ascent)
    octagon=[(2.01,.833),(.833,2.01),(-.833,2.01),(-2.01,.833),
             (-2.01,-.833),(-.833,-2.01),(.833,-2.01),(2.01,-.833)]
    for i,(x,y) in enumerate(octagon):
        x2,y2=octagon[(i+1)%8]
        for j,(z0,z1) in enumerate(((-1.38,-.5),(-.5,.38))):
            foil(descent,(x,y,z0),(x2,y2,z0),(x2,y2,z1),(x,y,z1),20*i+j,
                 [gold,copper,copper,gold,copper,copper,copper,gold][i] if j==0 else [amber,copper,copper,gold,copper,copper,gold,gold][i])
        beam(descent,amber,(x,y,-1.38),(x,y,.38),.045)
        beam(descent,steel,(x,y,.39),(x2,y2,.39),.055)
    mesh(descent,dark,[(x,y,.4) for x,y in octagon],[tuple(range(8))])
    mesh(descent,gold,[(x,y,-1.38) for x,y in octagon],[tuple(reversed(range(8)))])
    lathe(engine,steel,[(.675,-1.74),(.66,-1.66),(.43,-1.32),(.34,-1.08),
                        (.29,-1.08),(.37,-1.34),(.60,-1.73),(.675,-1.74)],32)
    lm_ascent_shell(ascent)
    plate(ascent,steel,(0,-1.91,1.186),(.69,.055,.39))
    plate(ascent,dark,(0,-1.947,1.186),(.56,.025,.33))
    for s in (-1,1):
        tube(ascent,steel,(s*.39,-1.93,1.00),(s*.39,-1.93,1.37),.024)
    plate(descent,steel,(0,-2.055,.40),(.90,.26,.09))
    cylinder(ascent,steel,.52,3.10,3.28,32,(0,-.06))
    cylinder(ascent,black,.40,3.26,3.278,32,(0,-.06))
    for i,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        p=Vector((sx*1.48,sy*1.48,1.94))
        rcs=node("RCS cluster"+(f".{i:03}" if i else ""),p,ascent)
        tube(rcs,silver,(sx*.80,sy*.80,p.z),p,.09)
        plate(rcs,dark,p,(.36,.36,.35))
        for d in map(Vector,((0,0,1),(0,0,-1),(sx,0,0),(0,sy,0))):
            bell(rcs,p+d*.165,d,.26)
    for i,(x,y,z) in enumerate(((-1.05,.37,2.65),(1.08,.28,2.68))):
        ant=node("S-band assembly"+(f".{i:03}" if i else ""),(x,y,z),ascent)
        tube(ant,steel,(x,y,z),(x,y,z+.66),.032)
        dish(ant,(x,y,z+.66),(x*.32,-.3,1),.39)
    motion={}
    for i in range(4):
        a=-pi/2+i*pi/2; r=polar(a,1,0); t=polar(a+pi/2,1,0)
        hinge=polar(a,1.71,.08); foot=polar(a,4.2444,-3.52)
        leg=node(f"leg_{i}",hinge,descent)
        top=hinge+r*.31
        tube(leg,steel,hinge,top,.10,12)
        tube(leg,amber,top,foot+Vector((0,0,.06)),.106,12)
        joint=top.lerp(foot,.63)
        tube(leg,steel,joint,foot+Vector((0,0,.06)),.071,12)
        for s in (-1,1):
            anchor=polar(a,2.15,-.60)+s*t*.72
            tube(descent,steel,anchor-r*.17,anchor-r*.09,.045,8)
            tube(leg,silver,anchor,joint,.057,10)
            tube(leg,gold,anchor,anchor.lerp(joint,.35),.085,10)
            tube(leg,steel,top+s*t*.12,anchor,.037,8)
        lathe(leg,gold,[(.19,-3.5715),(.48,-3.55),(.48,-3.51),(.34,-3.43),
                        (.19,-3.40)],32,foot[:2],caps=True)
        for d in range(8):
            angle=tau*d/8
            tube(leg,amber,foot+polar(angle,.16,.09),foot+polar(angle,.46,.015),.024,6)
        if i==0:
            for s in (-1,1):
                tube(leg,silver,Vector((s*.31,-2.24,-.67)),Vector((s*.31,-4.02,-3.20)),.036)
            for j in range(9):
                ctr=Vector((0,-2.24-j*.222,-.675-j*.315))
                tube(leg,steel,ctr+Vector((-.31,0,0)),ctr+Vector((.31,0,0)),.025)
        else:
            # Contact probes folded against the foot after touchdown.
            tube(leg,steel,foot+r*.08,foot+r*.35+Vector((0,0,.025)),.012)
        # Rotation away from the hull, then upward. Approximate rigid demonstration.
        axis=Vector((-t.x,-t.z,t.y))
        motion[leg.name]=dict(axis=list(axis),deployed_deg=0,stowed_deg=110)
    L.merge()
    root.location.z+=3.5715
    bpy.context.view_layer.update()
    path=L.ASSETS/"landers/apollo-lm.glb"
    L.export(path,asset="Eagle LM-5",references=[
        "https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=100",
        "https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=102",
        "https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=300",
        "https://airandspace.si.edu/collection-objects/lunar-module-2-apollo/nasm_A19711598000",
        "https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A17_PressKit.pdf#page=152"],
        reference_dimensions_m=dict(nominal_height=6.985,gear_footprint=9.4488,ground_y=0),
        articulation=motion,notes=["Deployed gear, landing foot bottom Y=0; original assembly translated +3.5715 m. Contact probes bent onto pads.",
        "Rounded forward crew compartment with inset triangular windows and unequal tank covers, based on the attached LM photos and the Apollo 11 ascent-stage drawing. Exact cover profiles, window rake and blanket seams are estimated.",
        "Four diagonal RCS clusters on outriggers. Each has an upward, downward and two perpendicular outward-facing horizontal nozzles. Exact cluster offsets and outrigger dimensions are estimated.",
        "Estimated blankets, panel boundaries, antenna angles and leg hinge travel. The rigid 110-degree leg sweep clears the revised ascent stage. The unchanged struts and descent stage retain their existing contact during the sweep; actual linkage folding is simplified."])
    return path

def arc(n,m,profile,start,end,steps=40):
    lathe(n,m,profile,steps,start=start,sweep=end-start)

def radial_patch(n,m,a,z,r,w,h,depth=.025):
    plate(n,m,polar(a,r,z),(depth,w,h),a)

def capsule_profile(crew):
    if crew:
        return [(2,3.59),(1.99,3.82),(1.87,4.40),(1.60,5.18),(1.36,5.88),
                (1.10,6.52),(.87,7.10),(.75,7.43),(.64,7.53)]
    return [(1.85,2.28),(1.85,2.55),(1.70,3.05),(1.45,3.72),(1.15,4.39),
            (.72,4.98),(.58,5.16)]

def radius_at(profile,z):
    for (r0,z0),(r1,z1) in zip(profile,profile[1:]):
        if z0<=z<=z1:
            return r0+(r1-r0)*(z-z0)/(z1-z0)
    return profile[-1][0]

def surface_quad(n,m,profile,a,z,width,height,offset=.013):
    # Tessellate patches along the actual curved pressure shell.
    for i in range(8):
        h0=-height/2+i*height/8; h1=h0+height/8
        for j in range(8):
            d0=-width/2+j*width/8; d1=d0+width/8
            verts=[]
            for h,d in ((h0,d0),(h0,d1),(h1,d1),(h1,d0)):
                r=radius_at(profile,z+h)+offset
                verts.append(polar(a+d/r,r,z+h))
            mesh(n,m,verts,[(0,1,2,3)])

def oval_patch(n,m,profile,a,z,w,h,offset):
    r=radius_at(profile,z)+offset
    verts=[polar(a,r,z)]
    for i in range(32):
        t=tau*i/32
        zz=z+h/2*sin(t)
        rr=radius_at(profile,zz)+offset
        verts.append(polar(a+w/2*cos(t)/rr,rr,zz))
    mesh(n,m,verts,[(0,i+1,(i+1)%32+1) for i in range(32)])

def nozzle_port(n,profile,a,z,radius):
    r=radius_at(profile,z)
    normal=polar(a,1,.35).normalized()
    center=polar(a,r+(.059 if radius>.1 else .026),z)
    q=normal.to_track_quat("Z","Y")
    verts=[center+q@Vector((rr*cos(tau*i/16),rr*sin(tau*i/16),h))
           for rr,h in ((radius,.0),(radius*.85,.018),(radius*.62,.022),(radius*.53,-.02))
           for i in range(16)]
    mesh(n,steel,verts,[(j*16+i,j*16+(i+1)%16,(j+1)*16+(i+1)%16,(j+1)*16+i)
                        for j in range(2) for i in range(16)],True)
    mesh(n,black,verts,[(32+i,32+(i+1)%16,48+(i+1)%16,48+i) for i in range(16)]+[tuple(range(48,64))])

def superdraco_fairing(n, profile, a):
    """A single raised shell with two beveled nozzle wells."""
    half_angle = .217
    bottom, split, top = 4.30, 4.91, 5.61
    segments = 24
    for z, low, high in ((4.68,bottom,split),(5.10,split,top)):
        opening, edge = [], []
        for i in range(segments):
            angle = tau*i/segments
            u, v = cos(angle), sin(angle)
            opening.append(Vector((.091*u,z+.121*v)))
            square = max(abs(u),abs(v))
            edge_height = high-z if v>=0 else z-low
            edge.append(Vector((half_angle*u/square,z+edge_height*v/square)))
        verts = []
        for fraction, inset, scale in ((0,-.095,.62),(0,-.055,.82),(0,0,1),(.31,0,1),(.64,0,1),(1,0,1)):
            for hole, rim in zip(opening,edge):
                offset, height = hole.lerp(rim,fraction)
                offset *= scale
                height = z+(height-z)*scale
                along = (height-bottom)/(top-bottom)
                bulge = .329*max(0,sin(pi*along))**.85 * (1-(offset/half_angle)**2)**2
                verts.append(polar(a+offset,radius_at(profile,height)+.011+bulge+inset,height))
        faces = [(j*segments+i,(j+1)*segments+i,(j+1)*segments+(i+1)%segments,j*segments+(i+1)%segments)
                 for j in range(5) for i in range(segments)]
        mesh(n,black,verts,faces[:segments]+[tuple(range(segments))],True)
        mesh(n,steel,verts,faces[segments:2*segments],True)
        mesh(n,white,verts,faces[2*segments:],True)

def dock(n,z,r):
    lathe(n,silver,[(r,z-.19),(r,z-.055),(r*.91,z),(r*.73,z),(r*.73,z-.13)],40)
    cylinder(n,dark,r*.72,z-.15,z-.13,40)
    for i in range(12):
        a=tau*i/12
        radial_patch(n,steel,a,z-.025,r*.82,.07,.043,.085)
    plate(n,copper,(0,0,z-.11),(r*.95,r*.91,.025))
    for i in range(4):
        plate(n,steel,(0,(i-1.5)*r*.20,z-.094),(r*.66,.032,.012))

def rotate_preserving_geometry(n,q):
    """Retain glTF pivot orientation while preserving the authored world shape."""
    inv=q.inverted()
    for child in n.children:
        if child.type=="MESH":
            for v in child.data.vertices:
                v.co=inv@v.co
    n.rotation_mode="QUATERNION"; n.rotation_quaternion=q

def dragon(crew=False, launch=False):
    L.reset(); materials()
    root=node("dragon" if crew else "dragon_c2")
    zbase=3.28 if crew else 2.28
    cap=node("capsule",(0,0,zbase),root)
    trunk=node("trunk",(0,0,0),root)
    profile=capsule_profile(crew)
    R=2 if crew else 1.85
    # White heat-resistant exterior and heatshield edge.
    lathe(cap,white,profile+[(profile[-1][0]*.80,profile[-1][1]),(profile[-1][0]*.80,profile[-1][1]-.19)],64)
    if crew:
        lathe(cap,dark,[(R*.95,zbase),(R,zbase+.12),(R,zbase+.31)],64)
    else:
        lathe(cap,dark,[(1.64,zbase-.08),(1.845,zbase-.04),(1.849,zbase+.015)],64)
    for z in ([3.82,4.4,5.18,6.52,7.10] if crew else [2.55,3.05,3.72,4.39]):
        r=radius_at(profile,z)
        arc(cap,silver,[(r+.003,z-.006),(r+.003,z+.006)],0,tau,64)
    for i in range(12):
        a=tau*i/12
        for (r0,z0),(r1,z1) in zip(profile,profile[1:]):
            tube(cap,white,polar(a,r0+.008,z0),polar(a,r1+.008,z1),.009,5)
    # Four paired SuperDraco fairings on Crew Dragon. Both C2 variants use Draco ports.
    for i in range(4):
        a=pi/4+i*pi/2
        if crew:
            superdraco_fairing(cap,profile,a)
            for z in (4.12,5.66):
                for d in (-.13,.13):
                    nozzle_port(cap,profile,a+d,z,.062)
        else:
            for d in (-.15,.15):
                for z in (2.87,3.18):
                    nozzle_port(cap,profile,a+d,z,.064)
    if not crew:
        for a in (0,pi):
            nozzle_port(cap,profile,a,4.18,.065)
    if crew:
        for a,z in ((-pi/2-.43,5.53),(-pi/2+.43,5.53),(pi/2,5.53)):
            oval_patch(cap,steel,profile,a,z,.43,.50,.032)
            oval_patch(cap,glass,profile,a,z,.35,.42,.049)
        surface_quad(cap,silver,profile,-pi/2,4.48,.76,.91,.011)
        surface_quad(cap,white,profile,-pi/2,4.48,.70,.84,.018)
        node("attach_drogue",(0,-1.12,6.96),cap)
        node("attach_main",(0,-1.33,6.69),cap)
        ident=node("Vehicle identification",(0,-1.673,4.81),cap)
        for i in range(7):
            surface_quad(ident,pbr("flag_red" if i==0 else f"flagstripe_{i}","a34c51" if i%2==0 else "e9e8df"),profile,-pi/2,4.81+i*.025,.26,.018,.018)
        surface_quad(ident,cell,profile,-pi/2-.035,4.91,.11,.10,.023)
        nose=node("nosecone",(0,.63,7.47),cap)
        outer=[(.64,7.56),(.70,7.66),(.64,7.83),(.43,8.02),(.18,8.09),(0,8.09)]
        inner=[(0,8.046),(.17,8.046),(.40,7.98),(.60,7.80),(.654,7.66),(.60,7.56)]
        rings=outer+inner+[outer[0]]
        vertices=[(r*cos(tau*i/64),min(r*sin(tau*i/64),.63),z) for r,z in rings for i in range(64)]
        mesh(nose,white,vertices,[(j*64+i,j*64+(i+1)%64,(j+1)*64+(i+1)%64,(j+1)*64+i)
                                  for j in range(len(rings)-1) for i in range(64)],True)
        tube(cap,steel,(-.16,.63,7.47),(.16,.63,7.47),.05,12)
        port=node("port_dock",(0,0,7.57),cap); dock(port,7.57,.63)
        # Open aft trunk with radiator and body-mounted solar cells.
        lathe(trunk,dark,[(1.98,0),(1.98,3.28),(1.88,3.28),(1.88,0),(1.98,0)],64)
        for i in range(32):
            a=pi*i/32
            b=pi*(i+1)/32
            for j in range(16):
                z=.20+j*2.76/16
                arc(trunk,cell,[(1.992,z+.009),(1.992,z+2.76/16-.009)],a+.004,b-.004,1)
        arc(trunk,radiator,[(1.986,.18),(1.986,3.10)],pi,tau,32)
        for i in range(18):
            a=pi+(i+.5)*pi/18
            tube(trunk,silver,polar(a,1.990,.18),polar(a,1.990,3.10),.009,6)
        for z in (.02,3.23):
            lathe(trunk,silver,[(1.98,z),(1.98,z+.045)],64)
        for i in range(4):
            a=i*pi/2
            tip=2.2 if i%2==0 else 2.0
            pts=[polar(a,1.94,.02),polar(a,tip,.02),polar(a,tip,.30),polar(a,1.94,1.05)]
            t=polar(a+pi/2,.055,0)
            mesh(trunk,dark,[v+t for v in pts]+[v-t for v in pts],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)])
        motion={"nosecone":dict(axis=[1,0,0],closed_deg=0,open_deg=-95)}
        path=L.ASSETS/"library/falcon/crew_dragon.glb"
        refs=["https://www.spacex.com/vehicles/dragon/","https://www.nasa.gov/commercial-crew-program-press-kit/",
              "https://www.nasa.gov/image-article/spacex-crew-dragon-as-it-approached-space-station/"]
        dims=dict(height=8.1,diameter=4.0,legacy_model_height=8.09,legacy_fin_span_x=4.4)
        notes=["Crew Dragon closed nose cover. Trunk mounted photovoltaic cells, opposite radiator; 8 SuperDraco and 16 Draco ports.",
               "Four tapered white SuperDraco fairings with two recessed nozzles each, based on the attached ISS photo. Exact fairing section, nozzle spacing and recess depth are estimated.",
               "Estimated panel seam placement, port and window dimensions, fin outline, markings, cover hinge angle."]
    else:
        grapple=node("grapple_fixture",(1.2,0,3.39),cap)
        tube(grapple,steel,(1.2,0,3.39),(1.60,0,3.39),.035,12)
        port=node("port_berth",(0,0,5.16),cap); dock(port,5.16,.58)
        trunk_profile=[(1.85,0),(1.85,2.27),(1.75,2.27),(1.75,0),(1.85,0)]
        if launch:
            for a in (0,pi):
                arc(trunk,white,trunk_profile,a+.39,a+pi-.39,32)
                arc(trunk,silver,[(1.63,.05),(1.63,2.26)],a-.39,a+.39,16)
        else:
            lathe(trunk,white,trunk_profile,64)
        if not launch:
            for a in (pi/2,3*pi/2):
                radial_patch(trunk,silver,a,1.24,1.85,.65,.77,.025)
                for k in range(5):
                    radial_patch(trunk,radiator,a+(k-2)*.052,1.24,1.865,.08,.69,.012)
        for z in (.02,2.17):
            lathe(trunk,silver,[(1.854,z),(1.854,z+.06)],64)
        for i in range(8):
            a=tau*i/8
            tube(trunk,silver,polar(a,1.76,.07),polar(a,1.76,2.17),.045,8)
        rotations=[]
        for i,s in enumerate((-1,1)):
            x=s*(1.70 if launch else 1.85)
            wing=node(f"array_{i}",(x,0,.9),trunk)
            if launch:
                cover=node(f"array_cover_{i}",(0,0,0),trunk)
                # Four folded panels in a recessed trunk-side bay, behind jettisonable cover.
                for j in range(4):
                    plate(wing,cell,(x+s*j*.022,0,.9),(.023,1.15,1.45))
                a=pi if s<0 else 0
                arc(cover,white,[(1.89,.05),(1.89,2.26)],a-.39,a+.39,20)
                for z in (.05,2.23):
                    arc(cover,silver,[(1.89,z),(1.89,z+.03)],a-.39,a+.39,20)
            else:
                tube(wing,steel,(x,0,.9),(s*2.10,0,.9),.075,12)
                for j in range(4):
                    lo=2.10+j*.99; hi=lo+.96
                    mid=s*(lo+hi)/2
                    plate(wing,silver,(mid,0,.90),(.96,1.42,.072))
                    plate(wing,grid,(mid,0,.939),(.934,1.37,.014))
                    for col in range(8):
                        for row in range(10):
                            xx=s*(lo+.015+(col+.5)*.93/8)
                            yy=-.665+(row+.5)*1.33/10
                            mesh(wing,cell,[(xx-.049,yy-.056,.948),(xx+.049,yy-.056,.948),
                                            (xx+.049,yy+.056,.948),(xx-.049,yy+.056,.948)],[(0,1,2,3)])
                    if j:
                        tube(wing,steel,(s*lo,-.71,.9),(s*lo,.71,.9),.031,8)
                tube(wing,steel,(s*6.09,-.71,.90),(s*6.09,.71,.90),.072,12)
                rotations.append((wing,Quaternion((.5,.5,.5*s,.5*s))))
        if launch:
            nose=node("nose_cap",(0,0,5.16),cap)
            lathe(nose,white,[(.68,5.16),(.67,5.47),(.55,5.79),(.25,6.01),(0,6.06)],48,caps=True)
        L.merge()
        for wing,q in rotations:
            rotate_preserving_geometry(wing,q)
        rotate_preserving_geometry(port,Quaternion((0,0,0,-1)))
        motion={} if launch else {f"array_{i}":dict(axis=[0,1,0],tracking_deg=[-180,180],deployed_deg=0) for i in range(2)}
        path=L.ASSETS/("library/new_missions/dragon_c2_launch.glb" if launch else "library/new_missions/dragon_c2_cargo.glb")
        refs=["https://www.nasa.gov/wp-content/uploads/2015/06/649910main_cots2_presskit_051412.pdf",
              "https://www.nasa.gov/news-release/spacex-launches-nasa-demonstration-mission-to-space-station/"]
        dims=dict(capsule_diameter=3.66,capsule_height=4.4,trunk_height=2.8,extended_span=16.5,legacy_model_diameter=3.7,legacy_launch_height=6.06,legacy_orbit_height=5.16,legacy_array_span=12.324)
        notes=["COTS 2 first generation Dragon. Four rigid panels per wing, launch version with nose cap and array covers.",
               "Estimated individual panel dimensions, thruster and seam locations, open trunk interior and cover contour.",
               "Launch folded arrays and caps are separate meshes for jettison or state swap; deployed file has full tracking rotations.",
               "Legacy model envelopes retained for existing assembly; published COTS 2 capsule/trunk heights and array span differ."]
    L.export(path,asset="Crew Dragon" if crew else "Dragon C2 launch" if launch else "Dragon C2 orbit",
             references=refs,reference_dimensions_m=dims,articulation=motion,notes=notes,
             **({"recovery":dict(detach_node="capsule",drogue="attach_drogue",main="attach_main",main_count=4,notes="Approximate exterior riser points retained from the previous model.")} if crew else {}))
    return path

def render(path):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    folder=OUT/path.stem; folder.mkdir(exist_ok=True)
    L.render4(folder,pixels=520,samples=4)

if __name__=="__main__":
    builders = {"apollo-lm":lm, "crew_dragon":lambda:dragon(crew=True),
                "dragon_c2_cargo":dragon, "dragon_c2_launch":lambda:dragon(launch=True)}
    selected = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    for name in selected or builders:
        stop()
        path=builders[name]()
        stop()
        render(path)

