"""Queqiao 1, deployed lunar relay and nominal NCLE booms."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from early_queqiao_common import *
L.reset()
root=node('Queqiao')
bus=node('bus',parent=root)
gold=[pbr('gold_foil_'+str(i),c,.74,.36) for i,c in enumerate(('cda23a','d6b24e','b48222','e5c665','ba8d33'))]
al=pbr('alloy','9ea2a2',.75,.36)
steel=pbr('dark_metal','57584d',.75,.4)
dark=pbr('dark_panel_back','262729',.35,.55)
cell=pbr('black_solar_cells','20232b',.57,.27)
cell_hi=pbr('black_solar_cells_variation','2d3036',.52,.3)
net=pbr('woven_reflector','b5a982',.58,.48)
rib=pbr('umbrella_ribs','77715c',.67,.34)
white=pbr('radiator','d8d6c8',.24,.53)
plate(bus,steel,(0,0,.425),(1.36,1.36,.85))
for i in range(4):
    a=i*tau/4
    norm=Vector((cos(a),sin(a),0)); u=Vector((-sin(a),cos(a),0))
    foil_face(bus,gold,norm*.683+Vector((0,0,.425)),u,(0,0,1),norm,1.35,.82)
    for s in (-1,1):
        beam(bus,al,norm*.697+u*s*.675+Vector((0,0,.02)),norm*.697+u*s*.675+Vector((0,0,.83)),.018)
foil_face(bus,gold,(0,0,.848),(1,0,0),(0,1,0),(0,0,1),1.36,1.36,12,12)
foil_face(bus,gold,(0,0,.002),(1,0,0),(0,-1,0),(0,0,-1),1.36,1.36,10,10)
# Radiator and equipment at rear, engine and four nozzle groups.
plate(bus,white,(0,.712,.39),(.74,.018,.58))
for x in (-.31,-.21,-.11,0,.11,.21,.31):
    plate(bus,al,(x,.728,.39),(.015,.016,.53))
cylinder(bus,steel,.12,0,.08,24)
lathe(bus,al,[(.069,0),(.042,.065),(.058,.095)],24)
for x in (-.53,.53):
    for y in (-.53,.53):
        cylinder(bus,steel,.032,0,.068,16,(x,y))
        plate(bus,al,(x,y,.87),(.18,.18,.08))
# Solar wings: two locked rigid panels on each wing, black multi-junction cells.
for i,s in enumerate((-1,1)):
    p=Vector((s*.7285,0,.728)); d=Vector((s,0,0))
    wing=node('array_'+str(i),p,root)
    # Fixed axle reaches the old pivot; tracking geometry begins outside the body.
    tube(bus,al,(s*.688,0,.728),p,.045,16)
    tube(wing,steel,p+d*.015,p+d*.34,.032,16)
    for start,end in ((.34,1.17),(1.21,2.04)):
        panel(wing,al,dark,cell,cell_hi,p,d,start,end,1.11,16,14)
    tube(wing,al,p+d*1.17,p+d*1.21,.029,12)
    preserve_rotation(wing,ARRAY_QUATS[i])
# Fixed 4.2 m mesh reflector. The open fabric is represented by fine crossed
# radial and circumferential strips and the structural umbrella ribs.
hga=node('hga',(0,0,1.38),root)
tube(bus,al,(0,0,.87),(0,0,1.37),.16,24)
for i in range(4):
    a=i*tau/4+pi/4
    tube(bus,steel,polar(.43,a,.89),polar(.14,a,1.36),.024,10)
def dish(r,a):
    return polar(r,a,1.38+.73*(r/2.1)**2)
cylinder(hga,al,.19,1.38,1.49,32)
# Open mesh with actual apertures, no transparent texture.
segments=88
for i in range(1,23):
    r=2.1*i/22
    for j in range(segments):
        a=tau*j/segments; b=tau*(j+1)/segments
        w=.0048
        mesh(hga,net,[dish(r-w,a),dish(r+w,a),dish(r+w,b),dish(r-w,b)],[(0,1,2,3)])
for j in range(segments):
    a=tau*j/segments
    for i in range(10):
        r0=.14+1.96*i/10; r1=.14+1.96*(i+1)/10
        w0=.0048/r0; w1=.0048/r1
        mesh(hga,net,[dish(r0,a-w0),dish(r1,a-w1),dish(r1,a+w1),dish(r0,a+w0)],[(0,1,2,3)])
for i in range(18):
    a=tau*i/18
    for j in range(8):
        r0=.16+1.94*j/8; r1=.16+1.94*(j+1)/8
        beam(hga,rib,dish(r0,a)-Vector((0,0,.023)),dish(r1,a)-Vector((0,0,.023)),.025,.044)
    tube(hga,rib,polar(.15,a,1.45),dish(1.62,a)-Vector((0,0,.045)),.016,8)
tube(hga,al,(0,0,1.47),(0,0,2.73),.048,20)
cylinder(hga,al,.105,2.73,2.787,24)
for i in range(3):
    a=tau*i/3
    tube(hga,al,dish(.44,a),polar(.035,a,2.63),.014,8)
preserve_rotation(hga,HGA_QUAT)
# Three 5 m monopoles are nominal deployed design. Bases on separate corners,
# oriented out from the anti-reflector deck to avoid the dish and wings.
for i,(x,y,dx,dy,dz) in enumerate([(-.62,-.64,-.55,-.42,-.72),(.62,-.64,.56,-.36,-.74),(0,.68,0,.83,-.56)]):
    p=Vector((x,y,.17)); d=Vector((dx,dy,dz)).normalized()
    ant=node('ncle_antenna_'+str(i),p,root)
    plate(ant,steel,p,(.13,.13,.20))
    tube(ant,al,p,p+d*.18,.038,12)
    tube(ant,steel,p+d*.18,p+d*5,.009,8)
# S-band spiral on the side facing away from the dish.
sband=node('s_band_antenna',(0,-.70,.45),root)
tube(sband,al,(0,-.70,.45),(0,-.84,.45),.09,20)
prev=Vector((.065,-.84,.45))
for j in range(1,97):
    a=tau*j/24
    q=Vector((.065*cos(a),-.84-j*.0023,.45+.065*sin(a)))
    tube(sband,al,prev,q,.006,6)
    prev=q
finish('china/queqiao.glb','Queqiao 1 (2018, nominal deployed NCLE)',[
'https://spj.science.org/doi/10.34133/2021/3471608','https://www.sciengine.com/doi/10.1360/N092018-00375',
'https://www.astron.nl/dailyimage/main.php?date=20170704'],dict(bus_width=1.4,bus_depth=1.4,bus_height=.85,hga_diameter=4.2,solar_area_total=3.8,ncle_nominal_length=5),
{'array_0':dict(axis=[0,1,0],tracking_deg=[-180,180],deployed_deg=0),'array_1':dict(axis=[0,1,0],tracking_deg=[-180,180],deployed_deg=0),'hga':dict(fixed=True)},
['User-supplied photo and illustration. Flight reflector fixed per developer paper; deployment of umbrella and NCLE rods is represented only in nominal open shape.',
'Estimated: mesh weave/rib count and curvature, feed struts, gold foil folds and radiator/propulsion locations, solar segment and cell counts, NCLE root positions and orientations, S-band spiral details. NCLE booms nominal 5 m rather than partial in-flight deployment.'])
