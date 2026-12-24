"""Mariner IV, heliocentric cruise configuration."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from early_queqiao_common import *
L.reset()
root=node('Mariner_4')
bus=node('bus',parent=root)
al=pbr('aluminum','b4b8b9',.78,.27)
dark=pbr('black_thermal','292c2d',.24,.53)
white=pbr('radiator','dedbd0',.24,.48)
steel=pbr('steel','646b70',.82,.29)
blue=pbr('solar_cells','223752',.47,.26)
blue2=pbr('solar_cells_variation','304b66',.50,.26)
back=pbr('panel_back','202b38',.46,.48)
vane_mat=pbr('solar_pressure_vane','b3bdc8',.62,.34)
# Octagonal chassis with a stacked deck and distinct component bays.
lathe(bus,dark,[(.52,0),(.59,.045),(.59,.42),(.54,.46)],8,caps=True,start=pi/8,smooth=False)
for z in (.035,.42):
    lathe(bus,al,[(.60,z-.023),(.60,z+.023)],8,start=pi/8,caps=True,smooth=False)
for i in range(8):
    a=tau*i/8
    p=polar(.548,a,.23)
    plate(bus,white if i in (0,2,3,5,7) else al,p,(.035,.405,.31),a)
    for dz in (-.108,.108):
        plate(bus,steel,p+Vector((0,0,dz)),(.049,.405,.016),a)
    for sy in (-1,1):
        d=Vector((-sin(a),cos(a),0))*sy*.18
        beam(bus,al,p+d+Vector((0,0,-.145)),p+d+Vector((0,0,.145)),.018)
    if i in (0,2,3,7):
        for j in range(8):
            plate(bus,al,p+polar(.019,a,(j-3.5)*.033),(.023,.345,.013),a)
    else:
        plate(bus,dark,p+polar(.032,a,0),(.038,.23,.18),a)
# Under-deck TV camera, propulsion aperture, and attitude jets.
cam=node('tv_camera',(.32,-.24,.015),bus)
plate(cam,steel,(.32,-.24,.06),(.30,.22,.12))
tube(cam,al,(.36,-.24,.10),(.62,-.24,.10),.085,24)
tube(cam,dark,(.61,-.24,.10),(.635,-.24,.10),.062,24)
cylinder(bus,steel,.105,0,.07,24)
for i in range(4):
    a=i*tau/4+pi/4
    p=polar(.42,a,.08)
    tube(bus,steel,p,p+polar(.13,a,-.044),.03,12)
    tube(bus,dark,p+polar(.13,a,-.044),p+polar(.17,a,-.06),.018,12)
# Existing hinged frames. Length and four pressure vanes restore NASA span.
for i,(d,z0) in enumerate([((-1,0,0),.2576),((1,0,0),.2576),((0,-1,0),.33),((0,1,0),.33)]):
    d=Vector(d); p=d*.5969+Vector((0,0,z0)); t=Vector((-d.y,d.x,0))
    wing=node('array_'+str(i),p,root)
    # Outrigger and a narrow pivot, panel begins outside bus sweep.
    for side in (-1,1):
        beam(wing,al,p+d*.055,p+d*.62+t*side*.38,.028)
    tube(wing,steel,p+d*.06,p+d*.61,.036,12)
    panel(wing,al,back,blue,blue2,p,d,.62,2.39,.89,35,20)
    vp=p+d*2.48
    # Vane is fixed in the illustrated cruise pose, with its own hinge node.
    tube(wing,steel,p+d*2.39,vp,.024,12)
    # Keep this geometry within its parent's rotating frame.
    vane=[vp-t*.20, vp+d*.10-t*.38, vp+d*.3631-t*.38+Vector((0,0,-.06)),
          vp+d*.3631+t*.38+Vector((0,0,-.06)),vp+d*.10+t*.38,vp+t*.20]
    mesh(wing,vane_mat,vane,[(0,1,2,3,4,5)])
    mesh(wing,back,[v+Vector((0,0,-.005)) for v in vane],[(5,4,3,2,1,0)])
    for a,b in zip(vane,vane[1:]+vane[:1]):
        beam(wing,al,a,b,.012)
    preserve_rotation(wing,ARRAY_QUATS[i])
# Fixed elliptical antenna and tall waveguide-supported omnidirectional antenna.
hga=node('hga',(0,0,.54),root)
tube(hga,steel,(0,0,.54),(0,0,.91),.048,16)
for a in (0,tau/3,2*tau/3):
    tube(hga,al,polar(.07,a,.62),polar(.24,a,.91),.018,8)
ellipse(hga,white,(0,0,.92),.5842,.26924,.11)
tube(hga,al,(0,0,.93),(0,0,1.22),.025,12)
plate(hga,al,(0,0,1.23),(.15,.038,.035))
plate(hga,al,(0,0,1.23),(.038,.15,.035))
preserve_rotation(hga,HGA_QUAT)
lga=node('low_gain_antenna',(0,0,1.24),root)
tube(lga,al,(0,0,1.24),(0,0,2.725),.025,16)
for z in (1.30,1.81,2.31,2.70):
    ring(lga,steel,.037,z,.009,16)
lathe(lga,al,[(.035,2.72),(.048,2.77),(.038,2.85),(.018,2.89)],16,caps=True)
boom=node('magnetometer_boom',(.37,.29,.43),root)
tube(boom,al,(.37,.29,.43),(.53,.43,1.02),.021,12)
plate(boom,steel,(.55,.44,1.06),(.11,.08,.08))
finish('early_missions/mariner_4.glb','Mariner 4 (1964 cruise)',[
'https://nssdc.gsfc.nasa.gov/planetary/mars/m4spec.html','https://www.nasa.gov/history/55-years-ago-mariner-4-first-to-explore-mars/',
'https://ntrs.nasa.gov/api/citations/19680016782/downloads/19680016782.pdf','https://ntrs.nasa.gov/api/citations/19660017576/downloads/19660017576.pdf'],
dict(deployed_span=6.88,height=2.89,hga_major=1.1684,hga_minor=.53848,bus_diameter_approx=1.27,solar_area=6.3),
{**{f'array_{i}':dict(axis=[1,0,0],deployed_deg=0,retracted_deg=0) for i in range(4)},'hga':dict(fixed=True)},
['User-supplied spacecraft photos and schematic. Fixed cruise configuration; arrays retain original pivots and rotations, launch folds are not modeled. HGA rigidly mounted per JPL.',
'Estimated: body bay-by-bay finish, camera/jet placement, support and vane shape/angle, cell grid (representative, not 28224 distinct cells), antenna mast fittings and magnetometer location.'])
