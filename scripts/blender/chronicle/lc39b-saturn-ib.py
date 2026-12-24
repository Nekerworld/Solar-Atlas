"""LC-39B ML-1 for Skylab crew flights. Run under Blender in background mode."""
import sys
from math import cos, sin, pi, tau
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mathutils import Vector
import _lib as L
from _lib import cylinder, lathe, mesh, node, plate, pbr, truss, tube

L.reset()
oxide = pbr("international_orange","b94126",.24,.54)
light = pbr("vermilion","dc5936",.18,.48)
rust = pbr("primer","772e24",.33)
frame = pbr("galvanized","969d9e",.47)
edge = pbr("light_steel","c5c8c4",.42)
slate = pbr("slate","525961",.44)
soot = pbr("blast_liner","383638",.26,.83)
deck = pbr("deck","747a7c",.37)
ochre = pbr("safety","edaa37",.23)
ivory = pbr("white_room","edece4",.13,.34)
glass = pbr("glass","263e45",.43,.17)
concrete = pbr("concrete","a8a49b",0,.89)
ft = .3048
ml_z, tx = -127*ft, 80*ft
bottom = ml_z-25*ft
grade = bottom-22*ft
root = node("lc39b_saturn_ib")
node("attach_vehicle",parent=root)
pad = node("pad",(0,0,grade),root)
ml = node("ml",(0,0,ml_z),root)
stool = node("milkstool",(0,0,ml_z),ml)
tower = node("tower",(tx,0,ml_z),ml)
lut = node("lut",(tx,0,ml_z),tower)
motion = {}


def polar(a,r,z,t=0):
    return Vector((r*cos(a)-t*sin(a),r*sin(a)+t*cos(a),z))


def beam(n,m,a,b,w,depth=None):
    # Uncapped rectangular section for members buried in other structural joints.
    a,b = Vector(a),Vector(b)
    q = (b-a).to_track_quat('Z','Y')
    verts = [p + q @ Vector((s*w/2,t*(depth or w)/2,0))
             for p in (a,b) for s,t in ((1,1),(-1,1),(-1,-1),(1,-1))]
    mesh(n,m,verts,[(j,(j+1)%4,(j+1)%4+4,j+4) for j in range(4)])


def rail(n,m,a,b,count,h=1):
    a,b = Vector(a),Vector(b)
    up = Vector((0,0,h))
    beam(n,m,a+up,b+up,.067)
    for i in range(count+1):
        p = a.lerp(b,i/count)
        # Folded angle posts, viewed from both sides.
        mesh(n,m,[q+Vector(d) for q in (p,p+up) for d in
                 [(-.052,0,0),(0,0,0),(0,.052,0)]],[(0,1,4,3),(1,2,5,4)])


# Truncated trench at LC-39B, rail-mounted wedge and two concrete shoulders.
w = 29*ft
for s in (-1,1):
    x = s*(w+7.9)
    plate(pad,concrete,(x,0,grade-6.4),(15.8,60,12.8))
    plate(pad,soot,(s*(w-.13),0,grade-6.54),(.26,59.97,12.43))
    plate(pad,deck,(s*(w-.51),0,grade-12.49),(.42,59.9,.62))
    plate(pad,slate,(s*(w+.29),0,grade+.07),(.61,59.94,.14))
    for end in (-1,1):
        rail(pad,ochre,(s*(w+.64),end*21,grade),(s*(w+.64),end*29.8,grade),5)
        for x in (11,15,19,23):
            plate(pad,deck,(x*s,end*30.04,grade-6.4),(.18,.14,12.72))
            plate(pad,frame,(x*s,end*29.86,grade+.12),(.88,.54,.24))
    for y in range(-25,26,5):
        plate(pad,slate,(s*(w-.3),y,grade-5.8),(.22,.28,11.46))
    for a,b in zip([(0,-.6),(2.25,-1.49),(6.72,-7.6),(11,-10.6)],
                   [(2.25,-1.49),(6.72,-7.6),(11,-10.6),(17,-12.08)]):
        beam(pad,soot,(0,s*a[0],grade+a[1]),(0,s*b[0],grade+b[1]),16.45,.52)
    for x in (-7.73,7.73):
        beam(pad,slate,(x,0,grade-1.04),(x,s*11,grade-12.6),.7)
plate(pad,slate,(0,0,grade-13.04),(17.68,60,.48))

# Asymmetric 160 x 135 ft two-storey base. No slab across the exhaust.
left, right, side, hole = -15.24, 33.528, 67.5*ft, 6.86
for a,b,c,d in [(left,-hole,-side,side),(hole,right,-side,side),
                (-hole,hole,-side,-hole),(-hole,hole,hole,side)]:
    plate(ml,deck,((a+b)/2,(c+d)/2,(bottom+ml_z)/2),(b-a,d-c,ml_z-bottom))
for s in (-1,1):
    for x in (-11.5,6.2,21.2):
        y = s*14.9
        plate(pad,concrete,(x,y,grade+.67),(5.4,5.4,1.34))
        cylinder(pad,slate,1.45,grade+1.34,bottom,10,(x,y))
        cylinder(pad,frame,1.72,bottom-.62,bottom-.08,10,(x,y))
    for x in (-12.4,30):
        plate(pad,slate,(x,s*11.72,(bottom+grade)/2),(1.56,1.56,bottom-grade))
    plate(pad,concrete,(29.64,s*15,grade-6.4),(10,30,12.8))
    for z in (ml_z-.14,ml_z-3.82,bottom+.16):
        plate(ml,frame,(9.144,s*(side+.09),z),(48.9,.26,.24))
        plate(ml,frame,(left-.096 if s<0 else right+.096,0,z),(.26,41.18,.24))
    for j in range(15):
        x = -14+j*3.32
        plate(ml,slate,(x,s*(side+.092),ml_z-3.81),(.18,.24,7.59))
        if j%3!=0:
            for z in (ml_z-1.89,ml_z-5.61):
                plate(ml,soot,(x+1.23,s*(side+.04),z),(1.72,.12,1.45))
                for k in (-1,1):
                    plate(ml,frame,(x+1.23,s*(side+.129),z+k*.237),(1.63,.09,.133))
    for x in (left,right):
        for j in range(6):
            y = s*(j*3.36+1.68)
            plate(ml,slate,(x,y,ml_z-3.82),(.29,.24,7.53))
            if j in (1,4):
                plate(ml,frame,(x,y,ml_z-2.44),(.35,1.93,2.72))
                plate(ml,soot,(x,y,ml_z-2.17),(.39,1.36,.57))
    for a in (0,pi/2):
        plate(ml,soot,polar(a,s*(hole-.107),(ml_z+bottom)/2),(.22,13.63,7.6),a)
        plate(ml,slate,polar(a,s*(hole+.27),ml_z+.09),(.65,14.04,.18),a)
    rail(ml,frame,(left+.4,s*20.21,ml_z),(right-.4,s*20.21,ml_z),12)
    rail(ml,frame,((left+.42 if s<0 else right-.42),-20.1,ml_z),
         ((left+.42 if s<0 else right-.42),20.1,ml_z),10)
    for j in range(3):
        y = s*(9.7+j*.88)
        tube(ml,frame,(-10,y,ml_z+.49),(-10,y,ml_z-.13),.25-j*.042,8)
        tube(ml,edge,(-10,y,ml_z+.49),(23,y,ml_z+.49),.25-j*.042,8)
        tube(ml,frame,(23,y,ml_z+.49),(26,s*(5+j),ml_z+2.28),.25-j*.042,8)
    for x in (-9,-2,6,14,22):
        plate(ml,slate,(x,s*10.55,ml_z+.24),(.41,3.3,.49))
    for x in (-10,13,27):
        plate(ml,frame,(x,s*16,ml_z+.75),(4.45,2.8,1.5))
        plate(ml,slate,(x,s*16,ml_z+1.54),(4.68,3,.14))
        plate(ml,soot,(x,s*17.43,ml_z+.81),(3.62,.11,.79))

# Four inward-sloping tubular columns, alternating K/X bays and round equipment deck.
corners = [(1,1),(-1,1),(-1,-1),(1,-1)]
def leg(i,k):
    u,v = corners[i%4]
    r = 7.5-3.86*k/4
    return Vector((u*r,v*r,ml_z+.58+(-2.38-ml_z-.58)*k/4))


for i in range(4):
    foot = leg(i,0)
    plate(stool,slate,foot,(2.45,2.45,1.16))
    tube(stool,frame,foot,leg(i,4),.374,12)
    for k in range(4):
        a,b,c,d = leg(i,k),leg(i+1,k),leg(i,k+1),leg(i+1,k+1)
        tube(stool,frame,a,d,.205,6)
        tube(stool,frame,b,c,.205,6)
        if k<3:
            tube(stool,frame,c,d,.198,6)
        tube(stool,edge,c-Vector((0,0,.35)),c+Vector((0,0,.39)),.438,8)
    for j in (-1,1):
        tube(stool,slate,leg(i,3),polar(i*pi/2+pi/4+j*.36,6.89,-2.57),.166,6)
    tube(stool,edge,foot+Vector((.42,.29,0)),leg(i,4)+Vector((.42,.29,0)),.105,6)
lathe(stool,slate,[(4.25,0),(4.25,-2.55),(7.91,-2.55),(8.12,-2.29),(8.12,-.19),
                   (8.23,-.19),(8.23,0)],48)
lathe(stool,deck,[(8.23,0),(4.25,0)],48)
lathe(stool,edge,[(4.26,.082),(4.26,.01),(4.58,.01),(4.58,.082),(4.26,.082)],48)
lathe(stool,frame,[(8.14,-2.35),(8.14,-2.16)],48)
for j in range(24):
    a = tau*j/24
    plate(stool,frame,polar(a,8.117,-1.2),(.12,.174,1.99),a)
    if j%3==1:
        plate(stool,soot,polar(a+.119,8.115,-1.2),(.1,1.21,1.24),a+.119)
        for h in (-1.57,-1.31,-1.05,-.79):
            plate(stool,frame,polar(a+.119,8.18,h),(.11,1.06,.075),a+.119)
    if j not in (0,23):
        b = a+tau/24
        beam(stool,edge,polar(a,8.045,1),polar(b,8.045,1),.063)
        beam(stool,edge,polar(a,8.045,0),polar(a,8.045,1),.066)

# Station 58 pads support the fins, leaving all eight nozzle exits clear.
for i in range(8):
    a = i*pi/4
    base = polar(a,4.68,.47)
    plate(stool,slate,polar(a,4.97,.198),(1.36,.95,.396),a)
    tube(stool,frame,polar(a,4.68,.47,-.45),polar(a,4.68,.47,.45),.21,6)
    hd = node(f"hold_down_{i}",base,stool)
    motion[hd.name] = dict(axis=[round(-sin(a),7),0,round(-cos(a),7)],locked_deg=0,released_deg=51)
    for t in (-.186,.186):
        beam(hd,frame,polar(a,4.68,.47,t),polar(a,5.13,1.33,t),.21)
    plate(hd,ochre,polar(a,5.12,1.3732),(.7,.62,.2),a)
    plate(hd,slate,polar(a,5.02,1.126),(.43,.69,.17),a)
    b = a+pi/8
    if i%2==0:
        kind = ("lox_mast","cable_mast_0","fuel_mast","cable_mast_1")[i//2]
        mast = node(kind,polar(b,5.5,.37),stool)
        motion[kind] = dict(axis=[round(-sin(b),7),0,round(-cos(b),7)],connected_deg=0,retracted_deg=64)
        plate(stool,slate,polar(b,5.58,.215),(1.42,1.04,.43),b)
        path = [polar(b,5.5,.37),polar(b,4.95,2.43),polar(b,4.06,3.28),polar(b,3.526,3.28)]
        for p,q in zip(path,path[1:]):
            tube(mast,edge,p,q,.171,8)
        plate(mast,ochre,polar(b,3.696,3.28),(.35,.47,.43),b)
        beam(mast,frame,path[0],path[2],.175)
    else:
        q = node(f"quench_{i//2}",polar(b,5.34,.19),stool)
        motion[q.name] = dict(axis=[round(-sin(b),7),0,round(-cos(b),7)],connected_deg=0,retracted_deg=54)
        tube(q,slate,polar(b,5.34,.19),polar(b,4.11,1.14),.195,8)
        tube(q,edge,polar(b,4.19,1.1),polar(b,3.29,1.422),.154,7)
        plate(stool,frame,polar(b,5.29,.164),(.53,.55,.328),b)

# Pedestal access bridge and the two large propellant lines from the 100-ft skid.
plate(stool,slate,(13.21,0,-.26),(10.2,2.92,.51))
for s in (-1,1):
    truss(stool,frame,(8.01,s*1.37,-1.6),(18.5,s*1.37,-1.6),(0,0,1.52),7,.14,member=beam)
    rail(stool,ochre,(8.09,s*1.37,0),(18.44,s*1.37,0),5)
    path = [(7.64,s*1.76,-1.52),(15.87,s*1.76,-1.52),(17.36,s*1.76,ml_z+101*ft),
            (23.65,s*1.76,ml_z+101*ft)]
    for p,q in zip(path,path[1:]):
        tube(stool,edge,p,q,.18)
plate(lut,frame,(20,0,ml_z+101*ft),(5.92,5.63,1.26))

# Open LUT, lifts and stair core behind the exposed pipe racks.
levels = [ml_z+f*ft for f in [0,30,*range(60,381,20)]]
L.tower(lut,oxide,(tx,0),(40*ft,12.1),levels,.52,member=beam)
plate(lut,rust,(tx+1.81,1.15,(levels[-1]+ml_z)/2),(4.27,4.12,380*ft))
for s in (-1,1):
    plate(lut,oxide,(tx+1.81,s*2.11+1.15,(levels[-1]+ml_z)/2),(4.62,.21,380*ft))
    for i in range(6):
        x = tx-4.61+i*.78
        plate(lut,edge if i%3 else slate,(x,s*5.37,ml_z+178*ft),(.338,.323,356*ft))
for j in range(8):
    y = (j-3.5)*1.08
    h = (260+20*(j%6))*ft
    tube(lut,frame if j%3 else edge,(tx+6.55,y,ml_z),(tx+6.55,y,ml_z+h),.19 if j%3 else .31,7)
for k,z in enumerate(levels[1:],1):
    plate(lut,rust,(tx,0,z-.134),(12.4,12.4,.263))
    plate(lut,light,(tx+6.59,0,z-.3),(.94,10.1,.33))
    if k<18:
        plate(lut,oxide,(tx-6.66,0,z-.12),(1.08,11.57,.24))
        plate(lut,frame,(tx-1.55,-2.48,z+.8),(3.27,2.08,1.6))
        plate(lut,slate,(tx-.35,1.16,z+1.24),(.12,1.32,2.51))
        beam(lut,oxide,(tx+1.7,(-1)**k*3.48,z),(tx+1.7,-(-1)**k*3.48,levels[k+1]),.26,1.29)
    for s in (-1,1):
        y = s*6.26
        rail(lut,light,(tx-6.08,y,z),(tx+6.08,y,z),3)
        plate(lut,oxide,(tx,s*6.09,z-.18),(12.3,.44,.44))
for x in (tx-5.92,tx+5.92):
    for y in (-6.05,6.05):
        plate(lut,rust,(x,y,ml_z+1.7),(1.25,1.25,3.39))

# Five remaining arms (MSFC-MAN-206 fig 7-7), each on a vertical pintle.
for i,(service,z,x) in enumerate([("1A",25.19,3.337),("6",31.34,3.337),
                                 ("7",42.68,3.367),("8",53.96,1.971),("9",57.23,1.715)]):
    px,y = 15.52,.92
    pivot = (px,y,z)
    crew = i==4
    arm = node(f"swing_arm_{i}",pivot,lut)
    motion[arm.name] = dict(service_arm=service,axis=[0,1,0],connected_deg=0,retracted_deg=90)
    if crew:
        motion[arm.name].update(park_deg=12,phase="preflight")
    else:
        motion[arm.name].update(phase="liftoff",retract_s=3.9 if not i else 6.1)
    plate(lut,rust,(17.12,y,z-1.373),(3.48,2.6,.31))
    for h in (-1.373,-3.11):
        beam(lut,oxide,(18.46,-6.02,z+h),(18.46,6.02,z+h),.39)
    for t in (-.92,.92):
        beam(lut,oxide,(px,y+t,z-1.49),(18.46,y+t,z-3.11),.245)
        beam(lut,oxide,(18.46,y+t,z-3.11),(18.46,y+t,z-1.373),.265)
    cylinder(lut,slate,.371,z-1.42,z+1.24,12,(px,y))
    for h in (-.94,.79):
        cylinder(arm,light,.494,z+h,z+h+.26,12,(px,y))
    end = 4.83 if crew else x+1.22
    length = px-end
    mid = (px+end)*.5
    plate(arm,slate,(mid,y,z-.93),(length,2.2,.18))
    for s in (-1,1):
        v = y+s*1.054
        truss(arm,light,(end,v,z-1),(px,v,z-1),(0,0,1.94),10,.143,member=beam)
        beam(arm,oxide,(end,v,z-1),(end,v,z+.94),.165)
        for u in (end+length*.2,end+length*.8):
            beam(arm,rust,(u,v,z-.94),(u,v,z+.93),.102)
        for j in (2,3):
            u = end+j*length/5
            beam(arm,oxide,(u,v,z-.96),(u,v,z+.94),.104)
        if not crew:
            tube(arm,edge,(end,v-s*.255,z+.23),(px,v-s*.255,z+.23),.134,7)
            tube(arm,frame,(end,v-s*.285,z-.26),(px,v-s*.285,z-.26),.082,6)
        else:
            beam(arm,ivory,(end,v,z+.36),(px,v,z+.36),.057)
    if crew:
        plate(arm,ivory,(mid,y,z+1.057),(length,2.33,.168))
        plate(arm,ivory,(3.558,.38,z+.04),(2.77,3.04,2.58))
        plate(arm,frame,(3.56,.38,z+1.365),(2.92,3.19,.135))
        for s in (-1,1):
            for j in (-1,1):
                plate(arm,glass,(3.54+j*.55,.38+s*1.526,z+.275),(.83,.033,.58))
        # Tapered tunnel seals against the sloping hatch, clear of the RCS.
        for m,r,width in [(slate,1.704,1.04),(ivory,1.83,.86)]:
            mesh(arm,m,[(u,t*width/2,z+h) for h in (-.41,.41)
                        for u in (r-.414*h,2.26) for t in (-1,1)],
                 [(0,1,3,2),(4,6,7,5),(0,2,6,4),(3,1,5,7),(1,0,4,5)])
    else:
        plate(arm,oxide,(end+.04,y,z),(.51,2.23,2.12))
        plate(arm,frame,(end-.39,.185,z),(.49,1.14,1.39))
        for j in (-1,0,1):
            tube(arm,edge if j else ochre,(end+.02,y+.38*j,z+.6*j),(x+.1,.14*j,z+.25*j),.103,7)
        plate(arm,slate,(x+.12,0,z),(.24,.56,.83))
        for h in (-.44,.44):
            beam(arm,frame,(end-.52,.09,z+h),(x+.155,0,z+h*.61),.126)
        plate(arm,ochre,(end+.57,y-1.094,z+.21),(.7,.088,.51))

# Hammerhead, trolley, hoist and tower lightning protection.
roof = levels[-1]
crane = node("hammerhead",(tx,0,roof),lut)
motion["hammerhead"] = dict(axis=[0,1,0],min_deg=0,max_deg=360,park_deg=90)
cylinder(crane,slate,2.72,roof,roof+1.12,16,(tx,0))
plate(crane,oxide,(tx,0,roof+1.92),(6.66,5.31,1.69))
for s in (-1,1):
    truss(crane,light,(tx-26,1.55*s,roof+2.43),(tx+11,1.55*s,roof+2.43),(0,0,2.53),19,.23,member=beam)
    beam(crane,oxide,(tx-26,1.55*s,roof+2.41),(tx-26,1.55*s,roof+5.03),.24)
    if s==1:
        for x in (-25,-17,-9,-1,7,11):
            beam(crane,rust,(tx+x,-1.64,roof+2.58),(tx+x,1.64,roof+2.58),.21)
    beam(crane,slate,(tx-19,s*.48,roof+2.13),(tx-19,s*.48,roof-3.11),.057)
plate(crane,slate,(tx-19,0,roof+2.14),(1.93,3.32,.54))
plate(crane,ochre,(tx-19,0,roof-3.25),(.65,1.22,.69))
plate(crane,oxide,(tx+8.11,0,roof+3.69),(6.11,3.47,3.14))
plate(crane,ivory,(tx-3.13,0,roof+1.11),(2.42,2.85,2.15))
plate(crane,glass,(tx-4.36,0,roof+1.37),(.09,2.58,.98))
lightning = node("lightning_mast",(tx,0,roof+4.91),crane)
cylinder(lightning,ivory,.46,roof+4.79,roof+14.2,12,(tx,0))
cylinder(lightning,slate,.106,roof+14.2,roof+17.61,8,(tx,0))

# Park the entire crane parallel to the trench before ascent.
crane.rotation_euler.z = pi/2

L.export(L.ASSETS/"ground/lc39b-saturn-ib.glb",asset="LC-39B / ML-1, Skylab crew configuration, 1973",
    references=["https://ntrs.nasa.gov/api/citations/19740021163/downloads/19740021163.pdf#page=232",
                "https://www.nasa.gov/wp-content/uploads/static/history/SP-4208/ch13.htm",
                "https://www.nasa.gov/history/50-years-ago-three-months-until-skylab-americas-first-space-station/",
                "https://www.nasa.gov/history/50-years-ago-launch-of-skylab-4-the-final-mission-to-skylab/"],
    reference_dimensions_m=dict(platform_length=160*ft,platform_width=135*ft,platform_depth=25*ft,
        pedestal_deck_above_ml=-ml_z,exhaust_diameter=8.5,leg_pitch_at_base=15,
        tower_center_from_vehicle=tx,tower_height=380*ft,trench_width=58*ft,trench_full_length=450*ft,
        trench_modeled_length=60,fin_support_level=1.4732,ml_base_bottom=bottom,pad_surface=grade),
    articulation=motion,
    notes=["MSFC-MAN-206 section VII, figs 7-5 through 7-9 and NASA SP-4208 ch. 13. ML-1 deck to pedestal deck uses manual level 127 ft. NASA retrospectives round the milkstool to 39 m or 128 ft.",
           "Place the complete vehicle at attach_vehicle, the centre of the open pedestal deck. Fin pads at vehicle station 58. Tower along model +X. Trench follows local Z, geographic north/south, no absolute azimuth assigned.",
           "Connected before countdown. SA-1A, 6, 7, 8 and 9 correspond to swing_arm_0 through 4. Park then retract crew arm before liftoff. Disconnect the masts and quench lines and swing other arms clear at liftoff. Crane starts parked at +90 degrees about Y. Keep it parked along the trench for ascent. No removable engine service floor or mobile service structure.",
           "Arm pivots, hose couplings, white room and stowed angles, crane, bracing bays, pedestal deck outline, pipe routes, blast lining and deflector are visual estimates. Holddowns and masts are simplified rigid links. Only the central portion of the trench and pad shoulders is modeled."])
