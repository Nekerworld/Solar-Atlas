"""Blender -b --factory-startup --python-exit-code 3 --python mengtian.py"""
from math import asin, cos, sin, pi, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from _lib import node, plate, beam, cylinder, lathe, tube, pbr

L.reset()
root = node("mengtian")
motion = {}
# Linear palette of the adjacent station modules.
alloy = pbr("alloy", (.52,.57,.63), .78,.32)
steel = pbr("steel", (.12,.15,.18), .8,.35)
white = pbr("blanket", (.73,.74,.70), .12,.59)
ivory = pbr("radiator", (.84,.82,.74), .23,.42)
seam = pbr("blanket_seam", (.37,.41,.44), .36,.52)
cell = pbr("cell_blue", (.032,.069,.19), .36,.31)
navy = pbr("backing", (.022,.043,.088), .29,.44)
foil = pbr("kapton", "b08247", .64,.36)


def polar(a,r,z):
    return (r*cos(a),r*sin(a),z)


def band(m,r,z,h):
    lathe(root,m,[(r-.042,z-h/2),(r,z-h/2),(r,z+h/2),(r-.042,z+h/2)],48)


# Dock points down the module axis. Match Wentian's local +Y mating direction.
dock = node("port_dock",(0,0,.07),root)
dock.rotation_euler.y = pi
lathe(dock,alloy,[(.50,.026),(.68,.026),(.68,.14),(.50,.14),(.50,.026)],40)
cylinder(dock,steel,.504,-.01,.118,32)
for i in range(12):
    cylinder(dock,steel,.034,.133,.14,8,polar(i*tau/12,.59,0)[:2])
lathe(root,alloy,[(.64,.105),(.88,.24),(1.13,.36),(1.78,1.04),(2.075,1.78),
                  (2.075,9.54)],48)
lathe(root,white,[(2.075,9.54),(2.00,9.81),(1.36,10.34),(1.10,10.46)],48)
for z,r in ((.37,1.15),(1.07,1.81),(1.81,2.1),(9.49,2.1),(9.81,2.01)):
    band(seam,r,z,.043)
band(seam,2.094,5.55,.037)
# Curved blanket fields, segmented heat rejection panels and two handrail runs.
for i in range(16):
    a = i*tau/16
    for z0,z1 in ((1.85,5.53),(5.57,9.46)):
        lathe(root,ivory if i%8 in (0,1,7) else white,[(2.091,z0),(2.091,z1)],
              4,start=a-.194,sweep=.388)
    if i%4 == 2:
        for z in (2.1,4.03,5.96,7.89):
            for h in (z,z+1.32):
                tube(root,alloy,polar(a,2.06,h),polar(a,2.21,h),.026,6)
            tube(root,alloy,polar(a,2.21,z),polar(a,2.21,z+1.32),.024,6)
    if i%4 == 1:
        plate(root,white,polar(a,1.45,.88),(.44,.51,.39),a)
        plate(root,steel,polar(a,1.48,.675),(.37,.38,.05),a)
        cylinder(root,navy,.112,.62,.66,12,polar(a,1.48,0)[:2])

# Inner cargo lock nested in an open external carrier. Curved door slides around
# the lock, with its origin on the centreline, clear of the longitudinal frames.
lock = node("cargo_airlock",(0,0,10.4),root)
lock_radius, hatch_width = 1.10, 1.20
hatch_z, hatch_azimuth = 12.02, -pi/2
half_arc = asin(hatch_width/(2*lock_radius))
low, high = hatch_z-hatch_width/2, hatch_z+hatch_width/2
start, end = hatch_azimuth-half_arc, hatch_azimuth+half_arc
inner = lock_radius-.052
# Two aligned sectors leave a hole in the pressure shell, with a recessed reveal.
for a, sweep, steps, levels in (
    (end,tau-2*half_arc,40,(10.39,low,high,13.74)),
    (start,2*half_arc,10,(10.39,low)),
    (start,2*half_arc,10,(high,13.74)),
):
    lathe(lock,white,[(lock_radius,z) for z in levels],steps,start=a,sweep=sweep)
for z in (low,high):
    profile = [(inner,z),(lock_radius,z)]
    lathe(lock,steel,profile if z==low else profile[::-1],10,start=start,sweep=2*half_arc)
for a in (start,end):
    verts = [polar(a,r,z) for r,z in ((inner,low),(lock_radius,low),
                                     (lock_radius,high),(inner,high))]
    L.mesh(lock,steel,verts,[(0,1,2,3) if a==start else (3,2,1,0)])
# A dark recess represents the visible interior when the cargo door is open.
lathe(lock,steel,[(.79,low-.04),(.79,high+.04)],14,start=start-.28,sweep=2*half_arc+.56)
door = node("cargo_door",(0,0,hatch_z),lock)
motion[door.name] = dict(axis=[0,1,0],closed_deg=0,open_deg=75)
for z in (10.64,13.42):
    cylinder(lock,steel,1.157,z-.092,z+.092,40)
for z in (low-.14,high+.14):
    lathe(lock,alloy,[(1.096,z-.035),(1.175,z-.035),(1.175,z+.035),(1.096,z+.035)],
          26,start=start-.10,sweep=2*half_arc+1.52)
arc = 2*half_arc+.052
door_start = hatch_azimuth-arc/2
lathe(door,seam,[(1.121,low-.065),(1.141,low-.065),(1.141,high+.065),
                 (1.121,high+.065),(1.121,low-.065)],14,start=door_start,sweep=arc)
lathe(door,ivory,[(1.147,low-.007),(1.147,high+.007)],14,start=start+.031,
      sweep=2*half_arc-.062)
for a in (start+.049,end-.049):
    for z in (low+.10,high-.10):
        plate(door,alloy,polar(a,1.149,z),(.035,.09,.11),a)


def sockets(owner,x,y,z,cols,rows,spacing):
    for i in range(cols):
        for j in range(rows):
            u,v = x+(i-(cols-1)/2)*spacing,z+(j-(rows-1)/2)*.68
            plate(owner,steel,(u,y,v),(.414,.055,.456))
            plate(owner,alloy,(u,y-.043,v),(.343,.048,.366))
            plate(owner,foil,(u,y-.08,v),(.144,.038,.17))


plate(root,white,(0,1.415,12.02),(3.22,.54,3.54))
# The fixed rack faces away from the cargo exit.
fixed = node("fixed_platform",(0,1.72,12.02),root)
fixed.rotation_euler.z = pi
plate(fixed,alloy,(0,1.72,12.02),(3.15,.146,3.40))
sockets(fixed,0,1.63,12.02,5,5,.589)
for i,s in enumerate((-1,1)):
    hinge_x, hinge_y = s*2.00, -.96
    deck_x = s*3.04
    plate(root,white,(s*1.47,.14,12.02),(.51,2.05,3.57))
    plate(root,steel,(s*1.48,-.894,12.02),(.445,.103,3.31))
    for z in (10.52,13.52):
        beam(root,alloy,(s*.82,-.74,z),(s*1.74,-.975,z),.122)
        beam(root,alloy,(s*1.47,.97,z),(s*1.05,.35,z),.16)
    deck = node(f"platform_{i}",(hinge_x,hinge_y,12.02),root)
    motion[deck.name] = dict(axis=[0,1,0],deployed_deg=0,stowed_deg=s*90)
    for z in (10.72,12.02,13.32):
        cylinder(root,steel,.041,z-.15,z+.15,12,(hinge_x,hinge_y))
        for dz in (-.113,.113):
            cylinder(root,steel,.097,z+dz-.033,z+dz+.033,12,(hinge_x,hinge_y))
            plate(root,alloy,(s*1.83,hinge_y,z+dz),(.342,.12,.06))
        lathe(deck,alloy,[(.05,z-.065),(.087,z-.065),(.087,z+.065),
                         (.05,z+.065),(.05,z-.065)],12,(hinge_x,hinge_y))
        plate(deck,alloy,(s*2.131,hinge_y,z),(.138,.092,.106))
    plate(deck,white,(deck_x,hinge_y,12.02),(1.86,.146,2.82))
    # Keep the inner rail outside the fixed collars' 97 mm sweep radius.
    for x in (2.15,3.95):
        plate(deck,alloy,(s*x,hinge_y,12.02),(.078,.19,2.86))
    for z in (10.66,13.38):
        plate(deck,alloy,(deck_x,hinge_y,z),(1.8,.178,.086))
    sockets(deck,deck_x,-1.052,12.02,2,3,.76)
    for z in (11.10,12.02,12.94):
        beam(deck,alloy,(s*2.18,-.87,z-.395),(s*3.90,-.87,z+.395),.052)

# Resource module and aft thruster groups.
lathe(root,white,[(1.16,13.57),(1.78,13.98),(1.78,14.55),(1.46,15.11),
                  (1.46,17.53),(1.27,17.72)],40,caps=True)
for z,r in ((14.04,1.8),(14.49,1.8),(15.14,1.485),(17.51,1.48)):
    band(seam,r,z,.053)
for i in range(8):
    a = tau*i/8
    lathe(root,white,[(1.469,15.23),(1.469,17.43)],5,start=a-.374,sweep=.748)
    xy = polar(a,.99,0)[:2]
    cylinder(root,steel,.154,17.70,17.79,12,xy)
    lathe(root,alloy,[(.078,17.78),(.132,17.88),(.107,17.88),(.057,17.78)],12,xy)
    if i%2:
        plate(root,ivory,polar(a,1.475,15.69),(.32,.55,.48),a)
        for da in (-.09,.09):
            tube(root,steel,polar(a+da,1.58,15.69),polar(a+da,1.78,15.69),.087,10)
cylinder(root,white,.68,17.71,17.77,32)

# Construct in local wing coordinates (+Z Blender = +Y glTF along mast).
for i,s in enumerate((-1,1)):
    x,z = s*1.58,16.74
    tube(root,steel,(s*1.38,0,z),(x,0,z),.31,16)
    wing = node(f"array_{i}",(x,0,z),root)
    wing.rotation_mode = 'QUATERNION'
    wing.rotation_quaternion = (.5,.5,s*.5,s*.5)
    motion[wing.name] = dict(axis=[0,1,0],tracking_deg=[-180,180],deployed_deg=0)
    cylinder(wing,alloy,.205,z,z+.72,16,(x,0))
    beam(wing,alloy,(x,0,z+.55),(x,0,z+23),.152)
    for h in (.79,22.94):
        plate(wing,white,(x,0,z+h),(6.08,.163,.107))
    for side in (-1,1):
        u = x+side*1.57
        beam(wing,alloy,(x,0,z+.26),(x+side*2.02,0,z+.788),.078)
        plate(wing,navy,(u,0,z+11.86),(2.84,.038,22.08))
        for edge in (.15,2.99):
            beam(wing,alloy,(x+side*edge,0,z+.83),(x+side*edge,0,z+22.91),.039)
        # Separate cell fields on both sides, joined into one draw per material.
        for j in range(32):
            for k in range(4):
                v = u+(k-1.5)*.7
                h = z+.82+(j+.5)*.69
                for f in (-1,1):
                    quad = [(v+dx,f*.021,h+dz) for dx,dz in
                            ((-.337,-.324),(.337,-.324),(.337,.324),(-.337,.324))]
                    L.mesh(wing,cell,quad,[(0,1,2,3) if f<0 else (3,2,1,0)])

path = L.ASSETS/"library/payloads/mengtian.glb"
L.export(path,asset="Tiangong Mengtian laboratory, 2022 on orbit",
    references=["https://www.cmse.gov.cn/fxrw/mengtian/mtjj/202211/t20221106_51275.html",
                "https://www.cmse.gov.cn/fxrw/mengtian/mtjj/202211/t20221106_51270.html",
                "https://news.mydrivers.com/1/869/869006.htm"],
    reference_dimensions_m=dict(length=17.88,hull_diameter=4.2,cargo_airlock_diameter=2.2,
                                cargo_door_width=hatch_width,solar_wing_length_approx=23),
    articulation=motion,
    notes=["Same mating and array frames as Wentian. Entire module extends along +Y from the docking end. Local axes and angles relative to exported rotations. Both experiment platforms and solar wings deployed, cargo door closed.",
           "Approximate 138 square metres per wing is the nominal envelope. Wing reach follows the CMS figure of 23 m, longer than the existing Wentian asset and different from the secondary report of 27 m. The exported arrays turn about their own tracking axes. Blanket folding and module-axis tracking are omitted.",
           "Estimated geometry: bay boundaries, carrier frame, hinge and rail dimensions, deck fold angles, 37 socket positions, hatch travel, nozzle pattern and handrail locations.",
           "Estimated finishes: blanket and seam pattern, radiator locations and tones, socket and hatch finishes, and blue cell fields on both faces. The open hatch shows a shallow recess. Transfer equipment, relocation mechanism, insignia and wiring are omitted."])
L.compare({k:dict(v,parent="mengtian") for k,v in
           L.nodes(path.with_name("wentian.glb"),["port_dock","array_0","array_1"]).items()},path)
