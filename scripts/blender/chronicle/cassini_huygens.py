"""Cassini–Huygens during cruise, with deployed scientific antennas."""
import sys
from pathlib import Path
from math import cos, sin, pi, tau
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))

import bpy
from mathutils import Vector, Matrix, Quaternion
import _lib as L
from _lib import node, pbr, mesh, lathe, cylinder, plate, tube, beam

L.reset()
white=pbr("dish_white","e0e0d8",.08,.45)
silver=pbr("aluminium","b1b7ba",.72,.36)
steel=pbr("titanium","858d90",.72,.43)
gold=pbr("gold_mli","ca9c47",.80,.36)
dark=pbr("black_mli","28282c",.38,.66)
black=pbr("graphite","25272b",.32,.64)
brass=pbr("instrument_gold","b98b42",.68,.30)
ceramic=pbr("nozzle","55504d",.54,.61)
glass=pbr("optic_glass","283d46",.34,.19)
copper=pbr("huygens_heatshield","8c684a",.22,.72)
root=node("cassini")
orb=node("orbiter",parent=root)
hga=node("hga",(0,0,3.69),orb)
huy=node("huygens",(1.86,0,1.78),root)
chute=node("attach_chute",(2.82,0,1.78),huy)
mag=node("magnetometer_boom",(-.92,0,2.40),orb)

def polar(a,r,z):
    return Vector((r*cos(a),r*sin(a),z))

# Fixed 4 m reflector, with physical dish thickness and feed assembly.
profile=[(r,3.69+.69*(r/2)**2) for r in (0,.4,.8,1.2,1.6,2)]
lathe(hga,white,profile+[(r,z+.026) for r,z in reversed(profile)],36)
lathe(hga,silver,[(1.97,4.35),(2,4.38),(2,4.405),(1.97,4.405)],36)
cylinder(hga,silver,.19,3.65,3.78,32)
cylinder(hga,white,.087,3.77,4.88,24)
lathe(hga,white,[(.09,4.84),(.18,4.90),(.22,4.96),(.18,5.03),(.08,5.03)],24,caps=True)
for i in range(4):
    a=i*tau/4+pi/4
    tube(hga,white,polar(a,1.52,4.10),polar(a,.11,4.88),.025,6)
    tube(hga,silver,polar(a,1.77,4.21),polar(a,.33,3.73),.026,6)

# Orbiter: three stacked modules. Original interface heights are retained.
lathe(orb,silver,[(.59,.47),(.92,.53),(.98,.60),(.98,.85),(.87,1.01)],24,caps=True)
cylinder(orb,black,.90,1.01,2.65,32)
lathe(orb,silver,[(.88,2.60),(1.01,2.72),(1.08,2.83),(1.08,3.47),(.86,3.63)],24,caps=True)
for z,r in ((.60,.99),(.83,.99),(1.03,.94),(2.62,.93),(2.77,1.10),(3.49,1.10),(3.62,.88)):
    lathe(orb,silver,[(r-.025,z-.025),(r,z-.025),(r,z+.025),(r-.025,z+.025)],24)
    for i in range(8):
        a=tau*i/8
        p=polar(a,r+.012,z)
        plate(orb,steel,p,(.045,.037,.065),a)

# Wrinkled foil panels on the propulsion and equipment modules. Each blanket
# patch has its own seam and different wrinkle phase. The metal collars remain visible.
for band,(lo,hi,r) in enumerate(((.61,.81,1.00),(1.06,1.82,.93),(1.84,2.59,.93),(2.82,3.46,1.10))):
    for i in range(10):
        a0=tau*i/10+.012
        a1=tau*(i+1)/10-.012
        material=dark if (band,i) in {(0,0),(0,1),(0,5),(1,2),(1,3),(1,7),(2,4),(2,5),(3,0),(3,6),(3,7)} else gold
        v,f=[],[]
        for j in range(7):
            for k in range(9):
                u,w=k/8,j/6
                h=.034*sin(pi*u)*sin(pi*w)*(cos(3*tau*u+1.7*sin(5*w+i))**5+.36*sin(30*w+27*u+i))
                v.append(polar(a0+(a1-a0)*u,r+.017+h,lo+(hi-lo)*w))
        for j in range(6):
            for k in range(8):
                n=9*j+k
                f.extend(((n,n+1,n+10),(n,n+10,n+9)))
        mesh(orb,material,v,f,True)
        for a in (a0,):
            beam(orb,steel,polar(a,r+.023,lo+.02),polar(a,r+.023,hi-.02),.012)

# Dense gold-covered remote sensing pallet and mixed metallic instrument faces.
for i,(a,z,r,w,h) in enumerate(((-1.5,3.20,1.19,.46,.45),(-.95,3.05,1.15,.35,.32),
        (-2.05,2.96,1.17,.38,.38),(-2.65,3.18,1.12,.28,.40),
        (1.20,3.13,1.17,.44,.50),(2.10,3.23,1.17,.38,.35),
        (.15,3.12,1.16,.29,.48),(-1.25,1.72,1.00,.32,.43))):
    p=polar(a,r,z)
    plate(orb,brass,p,(.24,w,h),a)
    plate(orb,silver,polar(a,r+.14,z),(.035,w*.88,h*.83),a)
    for s in (-1,1) if i%2==0 else (0,):
        base=polar(a,r+.18,z+s*h*.23)
        tube(orb,black,base,base+polar(a,.16,0),min(.075,w*.20),8)
        tube(orb,glass,base+polar(a,.163,0),base+polar(a,.17,0),min(.06,w*.17),8)
    tube(orb,steel,polar(a,r-.08,z-h/2),polar(a,r+.10,z-h/2-.08),.027,6)
for i in range(9):
    a=tau*i/9
    for z in (.95,2.68):
        tube(orb,steel,polar(a,.89,z-.12),polar(a,1.03,z+.13),.025,6)
    if i%2==0:
        tube(orb,silver,polar(a,.95,1.12),polar(a,.95,2.55),.014,6)

# Paired unshrouded main engine bells, the flight configuration has no red covers.
for i,s in enumerate((-1,1)):
    x=.31*s
    engine=node(f"main_engine_{i}",(x,0,.45),orb)
    lathe(engine,ceramic,[(.206,0),(.181,.075),(.125,.20),(.089,.35),(.089,.43),
                        (.064,.43),(.064,.35),(.103,.20),(.159,.071),(.184,0),(.206,0)],
          20,xy=(x,0))
    cylinder(engine,steel,.105,.40,.53,16,(x,0))
    for a in (0,tau/3,tau*2/3):
        tube(orb,silver,(x+.10*cos(a),.10*sin(a),.45),(x+.25*cos(a),.25*sin(a),.67),.026,6)
for i in range(4):
    a=pi/4+i*pi/2
    p=polar(a,.76,.35)
    for s in (-1,1):
        d=Vector((cos(a),sin(a),-.65*s)).normalized()
        tube(orb,steel,p,p+d*.16,.047,8)
        tube(orb,black,p+d*.16,p+d*.18,.036,8)

# Three GPHS-RTGs with longitudinal cooling fins and attachment supports.
for i in range(3):
    a=tau*i/3
    p=polar(a,1.13,.42)
    owner=node(f"rtg_{i}",p,orb)
    # Legacy RTG pivots remain. Actual finned units sit beside the lower deck.
    # RTG 0 remains at its legacy mounting origin, but the generator sits
    # tangentially clear of Huygens's heatshield and release path.
    x,y=p.x,p.y
    if i==0:
        y-=1.05
    cylinder(owner,black,.19,.16,1.25,16,(x,y))
    for j in range(12):
        angle=tau*j/12
        plate(owner,black,(x+.225*cos(angle),y+.225*sin(angle),.705),(.13,.025,1.04),angle)
    for z in (.16,.22,1.25):
        cylinder(owner,steel,.218,z-.021,z+.021,12,(x,y))
    for z in (.52,1.13):
        tube(orb,steel,polar(a,.88,z),(x,y,z),.045,8)

# Huygens entry assembly: broad 2.7 m heatshield, circumferential band,
# shallow back cover, retained outward attach_chute origin.
frame=Matrix.Translation((1.86,0,1.78))@Matrix.Rotation(pi/2,4,"Y")
lathe(huy,copper,[(0,-.68),(.40,-.64),(.82,-.52),(1.16,-.32),(1.35,-.12),
                 (1.35,-.04),(1.27,-.04),(1.08,-.28),(.40,-.57),(0,-.61)],32,transform=frame)
lathe(huy,black,[(1.35,-.045),(1.35,.07),(1.31,.13),(1.28,.10),(1.28,-.045)],
      32,transform=frame)
lathe(huy,gold,[(1.30,.10),(1.22,.22),(.94,.41),(.59,.62),(.29,.78),(.11,.83),(0,.83)],
      32,transform=frame)
lathe(huy,silver,[(.19,.81),(.20,.88),(.15,.92),(.10,.93)],32,caps=True,transform=frame)
for i in range(12):
    a=tau*i/12
    p=frame@polar(a,1.35,.013)
    q=frame@polar(a,1.34,.055)
    tube(huy,silver,p,q,.021,6)
for i in range(8):
    a=tau*i/8
    p=frame@polar(a,1.24,.20)
    q=frame@polar(a,.58,.63)
    tube(huy,brass,p,q,.012,6)
    tube(orb,steel,(1.02,.58*cos(a),1.78+.58*sin(a)),(1.27,.64*cos(a),1.78+.64*sin(a)),.023,6)

# 11 m magnetometer boom, narrow dark telescoping tube with instrument blocks.
for j in range(5):
    x0=-.92-j*2.2
    r=.065-j*.008
    tube(mag,black,(x0,0,2.4),(x0-2.2,0,2.4),r,12)
    tube(mag,silver,(x0-.03,0,2.4),(x0-.13,0,2.4),r+.006,12)
for x in (-6.42,-11.92):
    plate(mag,gold,(x,0,2.4),(.19,.12,.13))
    plate(mag,steel,(x,0,2.49),(.20,.13,.04))

# Ten-metre RPWS antenna monopoles in a Y-shaped orientation.
base=Vector((0,.97,2.55))
for i,a in enumerate((0,2*pi/3,4*pi/3)):
    d=Vector((cos(a),.12,sin(a))).normalized()
    p=base+Vector((.11*cos(a),.11,.11*sin(a)))
    owner=node(f"rpws_antenna_{i}",p,orb)
    tube(orb,silver,base,p,.05,8)
    tube(owner,steel,p,p+d*.24,.045,8)
    tube(owner,steel,p+d*.24,p+d*10,.012,8)

# Preserve the old HGA and entry probe local rotations while retaining the
# authored world-space geometry and the attach_chute world transform.
L.merge()
for owner,q in [(hga,Quaternion((0,0,0,-1))), (huy,Quaternion((.5,.5,.5,.5)))]:
    children=[(child,child.matrix_world.copy()) for child in owner.children]
    owner.rotation_mode="QUATERNION"
    owner.rotation_quaternion=q
    bpy.context.view_layer.update()
    for child,mat in children:
        child.matrix_world=mat
bpy.context.view_layer.update()
# attach_chute must follow Huygens's original local +Z transform, not counter-rotate.
chute.rotation_mode="QUATERNION"
chute.rotation_quaternion=Quaternion((1,0,0,0))
bpy.context.view_layer.update()
L.export(L.ASSETS/"library/cassini_huygens/cassini_huygens.glb",
    asset="Cassini-Huygens, cruise with deployed antennas",
    references=["https://science.nasa.gov/mission/cassini/quick-facts/",
                "https://science.nasa.gov/wp-content/uploads/2023/09/cassini-arrival-1.pdf",
                "https://science.nasa.gov/mission/cassini/spacecraft/cassini-orbiter/",
                "https://science.nasa.gov/mission/cassini/spacecraft/cassini-orbiter/radio-and-plasma-wave-science/"],
    reference_dimensions_m=dict(hga_diameter=4,actual_spacecraft_height=6.7,legacy_modeled_height=5.03,
        huygens_diameter=2.7,magnetometer_boom=11,rpws_antenna_length=10),
    articulation={"hga":{"fixed":True},
                  "huygens":{"axis":[0,1,0],"action":"separate","direction":"outward, local +Y"}},
    notes=["User-supplied cleanroom images: white dish, gold instrument pallet, cylindrical silver structure and twin engines. Flight insulation is gold and black; the red ground handling covers are absent.",
           "The compressed 5.03 m body/antenna height follows the original attachment frames and launch envelope; NASA gives 6.7 m. The larger probe diameter and actual-length RPWS booms change deployed bounds.",
           "Estimated: flight MLI patch placement and seams, instrument models and exact locations, RTG fins, antenna azimuths and mounting angle, Huygens external shield material, contours and fittings. The interior shown in the photograph is covered in cruise. The magnetometer housing and folded arrangements are simplified."])
