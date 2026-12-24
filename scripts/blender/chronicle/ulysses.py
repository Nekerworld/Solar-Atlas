"""Ulysses heliocentric science configuration, including the full dipole."""
import sys
from pathlib import Path
from math import cos, sin, pi, tau
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mathutils import Matrix, Vector
import _lib as L
from _d2_spacecraft import Exterior, palette, wrapped_box, dish, local_plate

craft=Exterior("library/payloads/ulysses.glb",("ulysses","axial_boom","hga","rtg",
                                              "thruster","thruster.001","wire_boom_0","wire_boom_1"))
m=palette()
root=craft["ulysses"]
wrapped_box(root,m,(0,0,.29),(1.59,1.32,.565),'gold_mli','gold_tape',seed=61)
wrapped_box(root,m,(-.14,0,-.12),(1.15,1.04,.27),'gold_mli','gold_tape',seed=73)
L.plate(root,m['alloy'],(0,0,.58),(1.59,1.26,.039))
L.plate(root,m['dark_alloy'],(0,0,-.275),(1.10,.99,.027))
for s in (-1,1):
    L.plate(root,m['alloy'],(s*.93,.06,.43),(.51,1.18,.10))
    for y in (-.39,.39):
        L.beam(root,m['alloy'],(s*.79,y,.11),(s*1.15,y,.38),.035)
    L.plate(root,m['gold_mli'],(s*.94,.19,.49),(.38,.57,.06))
for x,y in ((.53,-.54),(-.46,-.56),(-.58,.43)):
    L.plate(root,m['dark_alloy'],(x,y,.34),(.19,.15,.21))
    L.plate(root,m['alloy'],(x,y,.44),(.13,.12,.025))
for x in (-.49,.49):
    L.tube(root,m['gold_tape'],(x,-.677,.08),(x+.06,-.677,.52),.012,8)

# Brown, fixed 1.65 m dish. The gold circular patches near its centre are
# represented as thin raised hardware on the bowl's concave face.
frame=craft.frame("hga")
dish(craft["hga"],m,frame,.825,.31,'dish_brown',base=.024,feed=.55275)
for x,y in ((-.22,.15),(.22,-.15)):
    z=.024+.31*(x*x+y*y)/.825**2
    L.cylinder(craft["hga"],m['gold_tape'],.107,z+.009,z+.015,24,(x,y),transform=frame)

# GPHS-RTG, blue-black longitudinal fins, end rings, and mount struts.
rtg=craft["rtg"]
f=craft.frame("rtg")
L.cylinder(rtg,m['rtg_blue'],.155,.06,1.20,32,transform=f)
for z in (.06,.17,1.07,1.16):
    L.cylinder(rtg,m['dark_alloy'],.174,z,z+.025,32,transform=f)
for i in range(8):
    a=i*tau/8
    fin_frame=f@Matrix.Rotation(a,4,'Z')
    local_plate(rtg,m['rtg_blue'],fin_frame,(.19,0,.65),(.087,.018,.91))
    local_plate(rtg,m['alloy'],fin_frame,(.229,0,.65),(.014,.021,.91))
    for z in (.20,1.10):
        local_plate(rtg,m['dark_alloy'],fin_frame,(.153,0,z),(.048,.039,.032))
L.cylinder(rtg,m['alloy'],.117,1.18,1.2,24,transform=f)
for y in (-.22,.25):
    L.tube(root,m['alloy'],(-.70,y,.41),f@Vector((0,0,.065)),.034,10)

# Five-metre instrument boom, 7.5 m axial monopole and 72.5 m radial dipole.
radial=L.node("science_boom",(0.76,.18,.27),root)
L.tube(radial,m['dark_alloy'],(.76,.18,.27),(5.9,.18,.27),.0265,12)
for i in range(9):
    x=.85+i*.56
    L.tube(radial,m['alloy'],(x,.18,.27),(x+.025,.18,.27),.034,10)
for x in (2.85,4.2,5.86):
    L.plate(radial,m['alloy'],(x,.18,.27),(.20,.16,.13))
    L.plate(radial,m['carbon'],(x,.18,.35),(.16,.12,.035))
L.tube(craft["axial_boom"],m['carbon'],(.47,.09,-.2),(.47,.09,-7.7),.025,12)
for z in (-.38,-1.2,-3.4,-5.8):
    L.tube(craft["axial_boom"],m['alloy'],(.47,.09,z),(.47,.09,z-.04),.03,12)
for s,name in ((-1,"wire_boom_0"),(1,"wire_boom_1")):
    L.tube(root,m['alloy'],(0,s*.62,.49),(0,s*.70,.49),.032,16)
    L.tube(craft[name],m['alloy'],(0,s*.70,.49),(0,s*36.25,.49),.006,8)

# Fixed hydrazine thruster heads keep their authored pivots and directions.
for name in ("thruster","thruster.001"):
    L.lathe(craft[name],m['dark_alloy'],[(.04,0),(.045,.026),(.072,.072),
             (.061,.072),(.029,.032)],24,transform=craft.frame(name))
    L.cylinder(craft[name],m['alloy'],.049,-.035,.002,16,transform=craft.frame(name))

motion={name:dict(action="fixed") for name in ("hga","rtg","thruster","thruster.001")}
motion.update({name:dict(action="deployed_visibility",deployment="reel or extension; deployed rigid geometry")
               for name in ("axial_boom","science_boom","wire_boom_0","wire_boom_1")})
craft.export(asset="Ulysses",references=["https://www.esa.int/esapub/achievements/Sc72s5.pdf#page=8"],
    reference_dimensions_m=dict(hga_diameter=1.65,radial_boom=5.55,axial_boom=7.5,dipole_span=72.5,
                                legacy_extent=[7.835218,8.86275,72.500004]),
    articulation=motion,notes="Ulysses deployed, spin-stabilised spacecraft with fixed high gain antenna. "
    "Supplied photographs establish brown reflector, gold foil, dark blue-grey finned RTG and thin booms. "
    "Foil fold distribution, gold patch locations, instrument housings/wiring, RTG mounting and nozzle details are approximations. "
    "Retain old boom pivots and tip-to-tip span. Boom deployment mechanisms represented in deployed geometry; "
    "visibility can be switched for launch, no rigid hinge motion assumed.")
