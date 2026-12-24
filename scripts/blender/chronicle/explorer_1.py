"""Explorer I, final motor case attached in orbit."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from early_queqiao_common import *
L.reset()
root=node('Explorer_1')
bus=node('bus',(0,0,0),root)
black=pbr('black_instrument_skin','232426',.45,.35)
white=pbr('white_stripes','e3dfd2',.18,.52)
al=pbr('motor_case','a7acac',.75,.31)
steel=pbr('nozzle','5b5e61',.8,.38)
dark=pbr('nozzle_throat','242421',.25,.67)
# Rounded motor nozzle and casing; no lower launch vehicle stage.
lathe(bus,steel,[(.043,0),(.047,.014),(.034,.054),(.031,.087),(.055,.12),(.064,.15)],48)
lathe(bus,dark,[(.034,.011),(.017,.059),(.018,.09)],32)
lathe(bus,al,[(.064,.147),(.078,.185),(.0795,.26),(.0795,1.08)],64,caps=True)
for z in (.185,.28,1.04):
    ring(bus,steel,.081,z,.005,48)
cylinder(bus,al,.0795,1.08,1.11,64)
# Black nose and instrument cylinder with longitudinal light stripes and circumferential band.
lathe(bus,black,[(.0795,1.11),(.0795,1.64),(.077,1.78),(.060,1.91),(.039,1.991),(.012,2.027),(0,2.03)],64,caps=True)
for z in (1.115,1.143):
    lathe(bus,white,[(.080,z),(.080,z+.012)],64)
profile=[(.080,1.16),(.080,1.64),(.0775,1.78),(.0605,1.91),(.0395,1.991),(.0125,2.027)]
for i in range(4):
    a=tau*i/4
    lathe(bus,white,profile,4,start=a-.034,sweep=.068)
# Metal retaining screws and small sensor apertures at the payload seam.
for j in range(24):
    a=tau*j/24
    tube(bus,steel,polar(.080,a,1.075),polar(.084,a,1.075),.0025,8)
for j in range(4):
    a=tau*j/4+pi/4
    tube(bus,steel,polar(.079,a,1.49),polar(.083,a,1.49),.009,16)
# Four flexible turnstile whips, lightly swept back by spin.
for i in range(4):
    a=tau*i/4
    p=polar(.080,a,1.11)
    ant=node('antenna_'+str(i),p,root)
    tube(ant,steel,p,p+polar(.023,a,0),.006,16)
    prev=p+polar(.023,a,0)
    for j in range(1,17):
        t=j/16
        q=polar(.103+.47*t,a+.16*t*t,1.11-.21*t*t)
        tube(ant,al,prev,q,.0018,8)
        prev=q
finish('early_missions/explorer_1.glb','Explorer 1 (1958 orbit)',[
'https://www.nasa.gov/missions/explorer/explorer-1-fast-facts/','https://science.nasa.gov/mission/explorer-1/about/'],
dict(length=2.03,diameter=.159,instrument_section_approx=.95,whip_length_estimated=.50),{},
['User-supplied museum and cutaway photographs. Instrument cover, pale longitudinal striping, silver rocket motor, four flexible whips. Estimated: nozzle dimensions, black and white finish divisions, seam fittings, antenna length and curvature. Nominal flight form; no deployment animation.'])
