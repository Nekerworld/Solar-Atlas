"""Parker Solar Probe, commissioned flight configuration."""
import sys
from pathlib import Path
from math import cos, sin, pi, tau
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Vector, Matrix, Quaternion
import _lib as L
from _lib import node, pbr, mesh, lathe, cylinder, tube, beam, plate

L.reset()
white = pbr("ceramic_white", "e5e4dd", .04, .76)
carbon = pbr("carbon_composite", "29282a", .21, .77)
radiator = pbr("radiator_black", "171a20", .25, .66)
silver = pbr("silver_mli", "bfc4c7", .83, .34)
metal = pbr("aluminium", "b1b7b8", .65, .36)
gold = pbr("gold_foil", "b98c43", .72, .33)
steel = pbr("niobium_alloy", "847f75", .73, .47)
dark = pbr("instrument_black", "343840", .25, .52)
cell = [pbr("cell_"+str(i), c, .35, .29) for i,c in enumerate(("253449","34435b","40516a"))]
root = node("parker")
bus = node("bus", parent=root)
tps = node("tps", (0,0,2.22), root)

def polar(angle, radius, z):
    return Vector((radius*cos(angle), radius*sin(angle), z))

# Chamfered hexagon, white sun-facing ceramic and dark carbon back.
profile = [(1.21*cos(a),1.21*sin(a)) for a in
           [k*pi/3+d for k in range(6) for d in (-.10,.10)]]
for mat, lo, hi in [(carbon,2.22,2.32),(white,2.32,2.3343)]:
    v = [(x,y,z) for z in (lo,hi) for x,y in profile]
    n = len(profile)
    mesh(tps,mat,v,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
         +[tuple(reversed(range(n))),tuple(range(n,2*n))])
for i in range(6):
    a = i*pi/3
    tube(tps,metal,polar(a,.70,2.202),polar(a,.94,2.202),.025)

# Hexagonal compact avionics bus with wrinkled silver blankets.
lathe(bus,metal,[(.43,.025),(.49,.12),(.49,1.13),(.44,1.18)],6,caps=True,smooth=False)
for i in range(6):
    a = i*pi/3
    left,right = polar(a,.50,.12),polar(a+pi/3,.50,.12)
    outward = Vector((cos(a+pi/6),sin(a+pi/6),0))
    for panel,(low,high) in enumerate(((.14,.55),(.57,1.10))):
        v,f=[],[]
        for j in range(11):
            for k in range(15):
                u,w=k/14,j/10
                h=.026*sin(pi*u)*sin(pi*w)*(cos(4*tau*u+1.8*sin(5*w+i))**5+.45*sin(25*w+21*u))
                v.append(left.lerp(right,u)+Vector((0,0,low-.12+w*(high-low)))+outward*(.013+h))
        for j in range(10):
            for k in range(14):
                n=j*15+k
                f.extend(((n,n+1,n+16),(n,n+16,n+15)))
        mesh(bus,silver,v,f,True)
    beam(bus,metal,polar(a,.50,.10),polar(a,.50,1.17),.024)
    # Latches, brackets, harness conduits along the bay corners.
    for z in (.22,.48,.68,.97):
        p=polar(a,.51,z)
        plate(bus,metal,p,(.065,.045,.04),a)
    tube(bus,steel,polar(a+.15,.51,.18),polar(a+.15,.51,1.06),.012)
for z in (.10,.56,1.13):
    r=.501 if z>1 else .514
    lathe(bus,metal,[(.491,z-.014),(r,z-.014),(r,z+.014),(.491,z+.014)],6,smooth=False)
cylinder(bus,metal,.39,0,.055,48)
lathe(bus,dark,[(.36,.008),(.32,.07),(.34,.10)],48)

# Four black radiator panels on a light, open support structure.
for i in range(4):
    a=pi/4+i*pi/2
    normal=Vector((cos(a),sin(a),0))
    tangent=Vector((-sin(a),cos(a),0))
    def corner(u,z,r):
        return normal*r+tangent*u+Vector((0,0,z))
    lo=[corner(s*.245,1.30,.39) for s in (-1,1)]
    hi=[corner(s*.40,2.045,.77) for s in (-1,1)]
    for p,q in zip(lo,hi):
        beam(bus,white,p,q,.037)
    for p,q in ((lo[0],hi[1]),(lo[1],hi[0]),(lo[0],lo[1]),(hi[0],hi[1])):
        beam(bus,white,p,q,.027)
    # Rectangular radiator has a flared trapezoid outline and recessed coolant lines.
    verts=[p+normal*d for d in (.031,.045) for p in (lo[0],lo[1],hi[1],hi[0])]
    mesh(bus,radiator,verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    for j in range(1,8):
        u=j/8
        tube(bus,dark,lo[0].lerp(lo[1],u)+normal*.048,
             hi[0].lerp(hi[1],u)+normal*.048,.008,6)
    for s in (-1,1):
        tube(bus,white,corner(s*.19,1.15,.34),corner(s*.37,2.21,.75),.023)
        tube(bus,metal,corner(s*.36,2.04,.77),corner(s*.30,2.22,.67),.024)
    tube(bus,metal,corner(0,1.18,.37),corner(0,1.29,.43),.033)
cylinder(bus,metal,.25,1.15,2.18,16)
for a in (0,pi/2,pi,3*pi/2):
    tube(bus,silver,polar(a,.25,1.25),polar(a,.36,1.93),.035)

# Instrument bays, Faraday cup and optical baffle.
for a,z,w in [(pi/2,.80,.24),(pi,.44,.20),(-pi/3,.32,.22),(pi/3,.88,.19)]:
    p=polar(a,.48,z)
    plate(bus,gold,p,(.17,w,.24),a)
    plate(bus,metal,polar(a,.60,z),(.08,w*.72,.15),a)
wispr=node("wispr",(0,.48,.80),bus)
for x in (-.11,.11):
    tube(wispr,dark,(x,.48,.79),(x,.67,.83),.072,20)
    tube(wispr,metal,(x,.65,.826),(x,.68,.833),.079,20)
cup=node("solar_probe_cup",(0,.86,1.95),root)
tube(cup,steel,(0,.65,1.88),(0,.95,2.20),.045,12)
lathe(cup,steel,[(.075,2.07),(.13,2.25),(.146,2.28),(.127,2.28),(.06,2.12)],24,xy=(0,.96))
cylinder(cup,dark,.062,2.11,2.13,20,(0,.96))

# Preserve the original two panel root axes and pivots. The physical panel is
# constructed in assembly coordinates; its body clearance increases on folding.
motion={}
array_frames=[]
for i,s in enumerate((-1,1)):
    x,z=s*.5546,1.148
    owner=node(f"array_{i}",(x,0,z),root)
    # Correct imported legacy quaternion (the +X/−X axes differ in sign).
    q=Quaternion((.5171627402,.4822269082,s*.4822268784,s*.5171626806))
    array_frames.append((owner,q))
    # Axle and yoke touch at the hinge; pin sits inside the stationary bearing.
    tube(bus,metal,(s*.42,0,z),(x-s*.058,0,z),.043,12)
    tube(owner,metal,(x,-.15,z),(x,.15,z),.035,12)
    def panel(u,v):
        # Small fixed kink at the cooled outer tip.
        return Vector((x+s*(u if u<=.65 else .65+(u-.65)*.82),v,
                        z+.035*u+max(0,u-.65)*.57))
    for low,high,cols in ((.10,.65,12),(.65,.89,5)):
        width=.66 if low<.5 else .64
        corners=[panel(u,v) for u,v in ((low,-width/2),(high,-width/2),(high,width/2),(low,width/2))]
        verts=[p+Vector((0,0,k)) for k in (-.021,.021) for p in corners]
        mesh(owner,dark,verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
        for a,b in zip(corners,corners[1:]+corners[:1]):
            beam(owner,metal,a,b,.025)
        for j in range(cols):
            for k in range(14):
                u0=low+.018+j*(high-low-.036)/cols
                u1=u0+(high-low-.036)/cols-.003
                v0=-width/2+.018+k*(width-.036)/14
                v1=v0+(width-.036)/14-.003
                mesh(owner,cell[(j*7+k*3)%3],[panel(u,v)+Vector((0,0,.024))
                     for u,v in ((u0,v0),(u1,v0),(u1,v1),(u0,v1))],[(0,1,2,3) if s>0 else (3,2,1,0)])
        for k in (-1,1):
            tube(owner,metal,panel(low,k*width*.41)+Vector((0,0,-.033)),
                 panel(high,k*width*.41)+Vector((0,0,-.033)),.013,8)
    beam(owner,metal,(x,0,z),(x+s*.27,0,z-.04),.06)
    axis=q.inverted()@Vector((0,s,0))
    motion[owner.name]=dict(axis=[axis.x,axis.z,-axis.y],deployed_deg=0,retracted_deg=70,
                            note="Relative to legacy rest frame; estimated thermal retraction travel.")

# Four 2 m niobium electric-field whips, mounted just behind TPS.
for i,a in enumerate((pi/4,3*pi/4,5*pi/4,7*pi/4)):
    p=polar(a,.91,2.115)
    direction=Vector((cos(a),sin(a),.07)).normalized()
    owner=node(f"fields_antenna_{i}",p,root)
    tube(bus,metal,polar(a,.70,2.04),p,.032)
    tube(owner,steel,p,p+direction*.16,.027,12)
    tube(owner,steel,p+direction*.16,p+direction*2,.012,8)
    # Deployed antenna; independent node retained for future deployment control.

# Steerable 0.6 m Ka-band dish, back of spacecraft.
hga=node("hga",(0,-.64,.65),root)
tube(bus,metal,(0,-.44,.65),(0,-.605,.65),.035)
frame=Matrix.Translation((0,-.88,.65))@Matrix.Rotation(pi/2,4,"X")
tube(hga,metal,(0,-.64,.65),(0,-.88,.65),.044)
lathe(hga,white,[(0,0),(.09,.012),(.20,.065),(.30,.15),(.30,.165),
               (.20,.080),(.09,.027),(0,.015)],40,transform=frame)
tube(hga,metal,(0,-.90,.65),(0,-1.12,.65),.032,12)
for a in (0,tau/3,2*tau/3):
    tube(hga,metal,(.25*cos(a),-1.01,.65+.25*sin(a)),(0,-1.12,.65),.009)
motion["hga"]=dict(axis=[0,1,0],tracking_deg=[-35,35],note="Estimated safe sweep about mounting bracket.")

# Three instrument packages are positioned at published distances on 3.5 m boom.
boom=node("magnetometer_boom",(0,0,0),root)
cylinder(boom,carbon,.032,-3.5,0,12)
for z in (-.12,-.5,-1,-1.5,-2,-2.5,-3,-3.48):
    cylinder(boom,metal,.039,z-.018,z+.018,12)
for z in (-1.9,-2.72):
    plate(boom,gold,(0,0,z),(.15,.13,.14))
    plate(boom,metal,(0,0,z-.075),(.16,.14,.015))
tube(boom,steel,(0,0,-3.08),(.49,0,-3.08),.009)
for x,y in ((.05,0),(-.025,.043),(-.025,-.043)):
    tube(boom,dark,(x,y,-3.35),(x,y,-3.50),.023,10)

L.merge()
for owner,q in array_frames:
    children=[(child,child.matrix_world.copy()) for child in owner.children]
    owner.rotation_mode="QUATERNION"
    owner.rotation_quaternion=q
    bpy.context.view_layer.update()
    for child,mat in children:
        child.matrix_world=mat
bpy.context.view_layer.update()
L.export(L.ASSETS/"library/delta_iv_heavy/parker_solar_probe.glb",
    asset="Parker Solar Probe, 2018 commissioned flight",
    references=["https://science.nasa.gov/mission/parker-solar-probe/",
                "https://science.nasa.gov/blogs/parker-solar-probe/2018/06/06/power-up-solar-arrays-installed-on-nasas-mission-to-touch-the-sun/",
                "https://escholarship.org/content/qt7tw842bh/qt7tw842bh.pdf",
                "https://spase-metadata.org/SMWG/Observatory/ParkerSolarProbe.html"],
    reference_dimensions_m=dict(tps_diameter_approx=2.4,tps_thickness=.1143,
        fields_whip_length=2,magnetometer_boom_length=3.5,hga_diameter=.6),
    articulation=motion,
    notes=["User-supplied cleanroom and flight images: black TPS rear, silver bus, black SACS radiators and white support members. Sunward ceramic coating is white.",
           "Original bus, TPS and array pivots and rotations maintained. New deployed boom and whips enlarge overall bounds.",
           "Estimated: exact TPS chamfer and lattice, radiator layout and coolant lines, MLI seams, instrument and harness placement, panel segmentation and cell pattern, dish gimbal and angular limits, whip azimuth and boom sensor housing shapes."])
