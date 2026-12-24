"""Luna 3, 1959 imaging spacecraft."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from early_queqiao_common import *
L.reset()
root=node('Luna_3')
bus=node('bus',parent=root)
silver=pbr('polished_metal','c2c5c9',.85,.23)
steel=pbr('machined_metal','7a8185',.78,.31)
black=pbr('dark_hardware','30312c',.48,.43)
cells=pbr('solar_cells','384853',.57,.36)
cell_hi=pbr('solar_cells_variation','48555d',.55,.36)
# Hermetic canister, rounded ends, equatorial solar-cell collar.
lathe(bus,silver,[(0,0),(.20,.018),(.34,.06),(.435,.13),(.475,.23),
                   (.475,.97),(.44,1.11),(.33,1.23),(.18,1.28),(0,1.30)],64)
for z,r in ((.18,.458),(.30,.48),(.55,.48),(.85,.48),(.99,.474),(1.18,.38)):
    ring(bus,steel,r,z,.008,64)
# Raised solar belt: faceted octants with individual rectangular cell tiles.
lathe(bus,steel,[(.475,.39),(.59,.43),(.598,.72),(.475,.77)],64,caps=True)
for i in range(8):
    a=i*tau/8
    for j in range(8):
        b=a+(j-3.5)*tau/64
        for k in range(6):
            z=.448+(k+.5)*.041
            aa,bb=b-.043,b+.043
            mesh(bus,cell_hi if (j+k+i)%9==0 else cells,[polar(.602,aa,z-.018),polar(.602,bb,z-.018),
                  polar(.602,bb,z+.018),polar(.602,aa,z+.018)],[(0,1,2,3)])
    # Thin seams, bolt heads and heat exchange louvres.
    for z in (.26,.89):
        tube(bus,steel,polar(.474,a,z),polar(.491,a,z),.012,10)
    for j in range(7):
        z=.795+j*.022
        plate(bus,silver,polar(.482,a,z),(.018,.18,.009),a)
    for j in range(6):
        b=a+(j-2.5)*.10
        tube(bus,steel,polar(.477,b,.34),polar(.489,b,.34),.007,8)
# Optical compartment and paired camera windows, attitude/sun sensors.
camera=node('camera',(0,0,1.26),bus)
cylinder(camera,steel,.19,1.255,1.292,40)
for x in (-.085,.085):
    cylinder(camera,silver,.065,1.287,1.30,24,(x,0))
    cylinder(camera,black,.045,1.295,1.302,24,(x,0))
for i in range(4):
    a=tau*i/4
    p=polar(.35,a,1.19)
    tube(bus,steel,p,p+polar(.05,a,.065),.045,12)
    tube(bus,black,p+polar(.05,a,.065),p+polar(.055,a,.07),.028,12)
# Four upper rods and two lower rods; exact lengths and inclination estimated.
for i in range(6):
    a=tau*i/4 if i<4 else pi/2+(i-4)*pi
    z=.98 if i<4 else .18
    p=polar(.445,a,z); direction=polar(1,a,.65 if i<4 else -.26).normalized()
    ant=node('antenna_'+str(i),p,root)
    tube(ant,steel,p-direction*.015,p+direction*.07,.027,16)
    tube(ant,silver,p+direction*.07,p+direction*.31,.012,12)
    tube(ant,silver,p+direction*.31,p+direction*1.06,.006,10)
    tube(ant,silver,p+direction*1.06,p+direction*1.10,.012,12)
# Small lower seam fasteners.
for i in range(32):
    a=tau*i/32
    tube(bus,steel,polar(.435,a,.138),polar(.449,a,.138),.008,8)
finish('early_missions/luna_3.glb','Luna 3 (1959)',[
'https://ntrs.nasa.gov/api/citations/19700012121/downloads/19700012121.pdf#page=76',
'https://www.thespacereview.com/archive/4868-1.html'],dict(body_length=1.30,main_diameter=.95,solar_belt_diameter=1.20,antenna_length_estimated=1.10),{},
['User-supplied museum model photo. Estimated: antenna number distribution, angles and length, camera windows and sensor locations, solar belt cell count, metal finish and louvre details. Deployed rods are fixed; no launch stow mechanism modeled.'])
