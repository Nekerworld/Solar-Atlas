"""Cassini's 1997 Titan IVB/Centaur, in metres, Blender +Z up.
Run headless. The optional --review mode imports the written assets and checks fit.
"""
import json
import math
from pathlib import Path
import sys
import tempfile

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / 'library/titan/titan_ivb_centaur.glb'
PAD = L.ASSETS / 'ground/cape_slc40_titan.glb'
CASSINI = L.ASSETS / 'library/cassini_huygens/cassini_huygens.glb'
BASE = -.14
TIP = BASE + 183 * .3048
SEAT = TIP - 66 * .3048
S2 = 26.2
CENT_OFFSET = .80
S3 = SEAT + .59 + CENT_OFFSET
CENT_TOP = SEAT + .04 + CENT_OFFSET + 29.45 * .3048
PAYLOAD = CENT_TOP + .31
R = 1.524
FR = 2.54
BR = 1.60
SRMU_NOSE_HEIGHT = 2 * BR
SRMU_CAP_RADIUS = .48 * BR
BC = 2.170817852
N = 40
TAU = math.tau
REFERENCES = [
    'https://science.nasa.gov/wp-content/uploads/2023/09/cassini.pdf#page=36',
    'https://science.nasa.gov/resource/ready-for-launch-2/',
    'https://www.nasa.gov/wp-content/uploads/2023/04/sp-4012v7.pdf#page=191',
    'https://www.nationalmuseum.af.mil/Visit/Museum-Exhibits/Fact-Sheets/Display/Article/692874/lockheed-martin-titan-ivb-rocket/',
    'docs/codex/chronicle-models/handoff/photos/rk_titan4b.jpg',
]


def xyz(r, a, z, xy=(0, 0)):
    return (xy[0] + r * math.cos(a), xy[1] + r * math.sin(a), z)


def band(n, material, r, lo, hi, xy=(0, 0), steps=N):
    L.lathe(n, material, [(r, lo), (r, hi)], steps, xy=xy)


def surface(n, parts):
    for material, profile in parts:
        L.lathe(n, material, profile, N)


def rim(n, material, r, z, width=.05, relief=.018, xy=(0, 0)):
    L.lathe(n, material, [(r+relief,z-width/2),(r+relief,z+width/2)], N, xy=xy)


def panel(n, a, z, width, height, r, material):
    # Slightly proud curved panel, with narrow perimeter fasteners.
    start = a-width/(2*r)
    L.lathe(n, material, [(r+.008, z-height/2), (r+.022, z-height/2+.025),
                          (r+.022, z+height/2-.025), (r+.008, z+height/2)],
            8, start=start, sweep=width/r)
    for theta in (start+.03, start+width/r-.03):
        for h in (z-height*.37, z+height*.37):
            L.tube(n, rivet, xyz(r+.022, theta, h), xyz(r+.036, theta, h), .014, 4)


def bell(n, xy, lip, radius, length, tilt=0, angle=0):
    # Tilt the bell around its throat, preserving the lowest lip height.
    shape = [(1,0),(.99,.045),(.89,.22),(.70,.46),(.51,.72),(.41,.9),(.40,1)]
    dx, dy = math.cos(angle), math.sin(angle)
    def ring(r, h):
        return (r, h)
    transform = Matrix.Translation((*xy, lip + radius*math.sin(tilt)))
    transform @= Matrix.Rotation(-tilt, 4, Vector((-dy, dx, 0)))
    outer = [ring(radius*r, length*h) for r,h in shape]
    inner = [(r-.035, z) for r,z in reversed(outer)]
    L.lathe(n, nozzle, outer, 24, transform=transform)
    L.lathe(n, liner, inner + [outer[0]], 24, transform=transform)
    L.lathe(n, flange, [(radius-.035, 0), (radius, 0), (radius, .055)], 24, transform=transform)
    L.cylinder(n, liner, inner[0][0], length-.025, length, 32, transform=transform)
    # Cooling tube channels and stiffening rings on the bell exterior.
    for r,z in (outer[2], outer[4], outer[5]):
        L.lathe(n, flange, [(r,z-.024),(r+.022,z),(r,z+.024)], 24, transform=transform)
    for j in range(24 if n.name.startswith("engine_s0_") else 0):
        a = TAU*j/24
        points = [transform @ Vector(xyz(r-.038,a,z)) for r,z in outer[1::3]]
        for p,q in zip(points,points[1:]):
            L.tube(n, rib_dark, p, q, .014, 4)


def cover_deck(n, z, r=R):
    L.cylinder(n, alloy, r, z-.10, z, N)
    for j in range(12):
        a=TAU*j/12
        L.beam(n, flange, xyz(.35,a,z+.006), xyz(r-.10,a,z+.006), .065,.035)
    L.cylinder(n, flange, .36, z, z+.03, 32)


# Local stroke font, built directly as small geometric lines on the cylinder.
GLYPHS = {
    'U': [[(0,1),(0,.15),(.2,0),(.8,0),(1,.15),(1,1)]],
    'S': [[(1,1),(0,1),(0,.52),(1,.52),(1,0),(0,0)]],
    'A': [[(0,0),(.5,1),(1,0)],[(.22,.42),(.78,.42)]],
    'I': [[(0,1),(1,1)],[(.5,1),(.5,0)],[(0,0),(1,0)]],
    'R': [[(0,0),(0,1),(1,1),(1,.55),(0,.55)],[(.48,.55),(1,0)]],
    'F': [[(0,0),(0,1),(1,1)],[(0,.55),(.8,.55)]],
    'O': [[(0,.12),(0,.88),(.12,1),(.88,1),(1,.88),(1,.12),(.88,0),(.12,0),(0,.12)]],
    'C': [[(1,1),(.15,1),(0,.85),(0,.15),(.15,0),(1,0)]],
    'E': [[(1,1),(0,1),(0,0),(1,0)],[(0,.52),(.8,.52)]],
}


def lettering(n, angle):
    z=20.15
    for char in 'US AIR FORCE':
        if char==' ':
            z-=.29
            continue
        for stroke in GLYPHS[char]:
            points=[xyz(R+.023,angle+(x-.5)*.32/R,z+y*.49) for x,y in stroke]
            for p,q in zip(points,points[1:]):
                L.beam(n, ink,p,q,.05,.05)
        z-=.65


def stage_one(root):
    n=L.node('stage1',parent=root)
    surface(n, [
        (brown,[(1.48,0),(1.48,.88),(R,1.65)]),
        (white,[(R,1.65),(R,2.75)]),
        (alloy,[(R,2.75),(R,10.72)]),
        (tan,[(R,10.72),(R,11.12)]),
        (white,[(R,11.12),(R,11.71)]),
        (brown,[(R,11.71),(R,12.22)]),
        (alloy,[(R,12.22),(R,21.10)]),
        (white,[(R,21.10),(R,22.25)]),
        (brown,[(R,22.25),(R,23.12)]),
        (white,[(R,23.12),(R,24.75)]),
        (alloy,[(R,24.75),(R,S2)]),
    ])
    # Open engine bay at the base, recessed interstage floor at the other end.
    L.lathe(n, liner, [(1.48,0),(1.39,0),(1.39,1.74)], N)
    cover_deck(n,1.78,1.39)
    cover_deck(n,S2-.84,1.40)
    L.lathe(n, liner, [(R,S2),(1.40,S2),(1.40,S2-.84)], N)
    for j in range(16):
        a=TAU*j/16
        L.beam(n,flange,xyz(1.40,a,0.16),xyz(1.40,a,1.65),.045,.045)
        L.beam(n,flange,xyz(1.39,a,S2-.81),xyz(1.39,a,S2-.05),.047,.045)
    for z in (1.66,2.68,6.4,10.71,11.12,12.22,16.28,21.10,22.25,23.12,24.75,25.95):
        rim(n, flange, R if z>1.65 else 1.48,z,.045,.013)
    for a in (-math.pi/4,3*math.pi/4):
        lettering(n,a)
        for z in (4.05,9.9,20.06,21.62,23.6,25.35):
            panel(n,a+.22,z,.35,.28,R,cover)
        for a0 in (a-.18,a+.18):
            panel(n,a0,22.83,.26,.40,R,ink)
        # longitudinal conduit, away from booster pinch line
        for lo,hi in ((3.7,10.6),(12.3,20.1)):
            L.beam(n,cover,xyz(R+.014,a+.58,lo),xyz(R+.014,a+.58,hi),.115,.075)
    for j,x in enumerate((.74725002,-.74725002)):
        engine=L.node(f'engine_s0_{j}',(x,0,0),n)
        bell(engine,(x,0),BASE,.63,1.30)
        L.cylinder(engine, alloy,.34,1.16,1.67,28,xy=(x,0))
        for sign in (-1,1):
            L.tube(engine,alloy,(x,sign*.16,1.36),(x*.7,sign*.55,1.71),.105,12)
            L.tube(engine,flange,(x+sign*.26,.20,1.25),(x+sign*.26,.50,1.54),.070,10)
        L.tube(engine,alloy,(x,-.38,1.46),(x,.38,1.46),.12,12)
    for y in (-.73,.73):
        L.cylinder(n,alloy,.20,1.1,1.73,24,xy=(0,y))
        L.cylinder(n,ink,.132,1.08,1.105,24,xy=(0,y))
        for x in (-.96,.96):
            L.beam(n,flange,(x,y*.9,1.66),(x*.62,y*.55,.98),.09,.10)


def booster_skin(n,material,profile,xy,a):
    # The pad's existing centers are 3.07 m from the core axis. A shallow
    # inboard clearance flat prevents overlapping the 3.048 m core.
    u=Vector((math.cos(a),math.sin(a)))
    verts=[]
    for r,z in profile:
        for j in range(N):
            t=TAU*j/N
            p=Vector((r*math.cos(t),r*math.sin(t)))
            p+=u*max(0,-1.53-p.dot(u))
            verts.append((p.x+xy[0],p.y+xy[1],z))
    faces=[(i*N+j,i*N+(j+1)%N,(i+1)*N+(j+1)%N,(i+1)*N+j)
           for i in range(len(profile)-1) for j in range(N)]
    L.mesh(n,material,verts,faces,True)


def booster(root,j,sign):
    xy=(sign*BC,sign*BC)
    a=math.atan2(xy[1],xy[0]); n=L.node(f'booster_{j}',(*xy,0),root)
    L.node(f'attach_booster_{j}',(*xy,25.65),n)
    en=L.node(f'engine_booster_{j}',(*xy,BASE),n)
    skin=lambda m,p: booster_skin(n,m,p,xy,a)
    tip=BASE+112.4*.3048
    skin(white,[(1.487,0),(1.487,.17),(1.57,1.05),(BR,1.55),(BR,10.90)])
    skin(cover,[(BR,10.90),(BR,10.99)])
    skin(white,[(BR,10.99),(BR,20.20)])
    skin(cover,[(BR,20.20),(BR,20.29)])
    # Fit a straight cone tangent to the spherical cap seen in the launch photos.
    nose_base = tip - SRMU_NOSE_HEIGHT
    cap_center_height = SRMU_NOSE_HEIGHT - SRMU_CAP_RADIUS
    tangent_angle = (math.acos(SRMU_CAP_RADIUS / math.hypot(BR, cap_center_height))
                     - math.atan2(cap_center_height, BR))
    angles = [tangent_angle + (math.pi / 2 - tangent_angle) * i / 12 for i in range(12)]
    nose_cap = [(SRMU_CAP_RADIUS * math.cos(theta),
                 tip - SRMU_CAP_RADIUS * (1 - math.sin(theta))) for theta in angles]
    skin(white,[(BR,20.29),(BR,nose_base),*nose_cap,(0,tip)])
    for z,r in ((.12,1.487),(1.57,BR),(10.94,BR),(20.24,BR),(nose_base-.02,BR)):
        skin(flange,[(r+.014,z-.035),(r+.014,z+.035)])
    L.lathe(n,liner,[(1.487,0),(1.19,0),(1.19,1.45)],N,xy=xy)
    L.cylinder(n,alloy,1.18,1.43,1.52,N,xy=xy)
    for k in range(8):
        t=a+TAU*k/8
        if math.cos(t-a)<-.6:
            continue
        # triangular aft skirt load brackets, all at/above the existing seat
        p=xyz(1.47,t,.16,xy); q=xyz(1.79,t,.16,xy); s=xyz(1.58,t,1.30,xy)
        L.beam(n,white,p,q,.13,.17)
        L.beam(n,white,q,s,.135,.18)
        L.beam(n,flange,p,s,.10,.145)
    for z in (2.02,25.65):
        L.beam(n,flange,xyz(1.50,a,z),xyz(1.73,a,z),.22,.21)
        L.beam(n,white,xyz(1.50,a,z+.33),xyz(1.80,a,z),.15,.18)
    for k in range(4):
        t=a+(k-1.5)*.58
        for z in (3.5,10.5,20.6,28.95):
            p=xyz(BR+.02,t,z,xy)
            L.plate(n,cover,p,(.025,.19,.23),t)
    # Nozzle throat is further inboard than its exit; lip remains inside pad aperture.
    shift=.075
    bell(en,(xy[0]+shift*math.cos(a),xy[1]+shift*math.sin(a)),BASE,1.035,1.38,math.radians(4),a)


def upper(root):
    n=L.node('stage2',(0,0,S2),root)
    surface(n,[(white,[(R,S2),(R,S2+.80)]),
               (brown,[(R,S2+.80),(R,27.73)]),
               (alloy,[(R,27.73),(R,29.22)]),
               (white,[(R,29.22),(R,30.03)]),
               (tan,[(R,30.03),(R,30.48)]),
               (alloy,[(R,30.48),(R,33.17)]),
               (brown,[(R,33.17),(R,33.91)]),
               (white,[(R,33.91),(R,SEAT)])])
    L.lathe(n,liner,[(R,S2),(1.36,S2),(1.36,S2+1.34)],N)
    cover_deck(n,S2+1.37,1.35)
    cover_deck(n,SEAT-.033,R-.025)
    L.lathe(n,flange,[(R,SEAT),(R-.025,SEAT),(R-.025,SEAT-.033)],N)
    eng=L.node('engine_s1_0',(0,0,S2-.55),n)
    bell(eng,(0,0),S2-.55,.91,1.80)
    for z in (S2+.8,27.73,29.22,30.48,33.17,33.91,SEAT-.10):
        rim(n,flange,R,z,.05,.014)
    for a in (-math.pi/4,3*math.pi/4):
        panel(n,a,28.4,.42,.55,R,cover)
        panel(n,a+.22,34.7,.28,.52,R,cover)
        L.beam(n,cover,xyz(R+.025,a+.38,30.65),xyz(R+.025,a+.38,33.1),.12,.06)
    # Fixed stage2-to-Centaur support post and open engine clearance.
    L.lathe(n,flange,[(.32,SEAT-.03),(.18,SEAT+CENT_OFFSET+.04),(.18,SEAT+CENT_OFFSET+1.50)],32,caps=True)
    c=L.node('stage3',(0,0,S3),root)
    lower=SEAT+.04+CENT_OFFSET
    surface(c,[(flange,[(1.16,lower+1.52),(1.55,lower+2.08),(2.16,lower+2.80)]),
               (foam,[(2.16,lower+2.80),(2.16,lower+3.02)]),
               (alloy,[(2.16,lower+3.02),(2.16,lower+6.08)]),
               (white,[(2.16,lower+6.08),(2.16,lower+6.45)]),
               (foam,[(2.16,lower+6.45),(2.16,CENT_TOP-.55)]),
               (flange,[(2.16,CENT_TOP-.55),(2.16,CENT_TOP-.20),(1.75,CENT_TOP)])])
    cover_deck(c,lower+1.56,1.16)
    cover_deck(c,CENT_TOP,1.75)
    for z in (lower+2.83,lower+3.05,lower+6.09,CENT_TOP-.54):
        rim(c,flange,2.16,z,.095,.021)
    for j,x in enumerate((.74479997,-.74479997)):
        e=L.node(f'engine_s2_{j}',(x,0,S3-.55),c)
        bell(e,(x,0),lower,.52,1.54)
        L.cylinder(e,alloy,.25,lower+1.34,lower+1.64,24,xy=(x,0))
        for sign in (-1,1):
            L.tube(e,alloy,(x,sign*.30,lower+1.40),(x*.6,sign*.63,lower+1.59),.075,10)
    for j in range(8):
        a=TAU*j/8
        L.beam(c,flange,xyz(1.12,a,lower+1.61),xyz(1.55,a,lower+2.09),.09)
        panel(c,a,lower+4.02,.35,.56,2.16,cover)
    L.lathe(c,flange,[(.85,CENT_TOP),(.72,CENT_TOP+.20),(.72,PAYLOAD)],48,xy=(-.40,0),caps=True)
    L.node('payload',(-.4,0,PAYLOAD),root)


def fairings(root):
    profile=[(R,SEAT),(R,SEAT+.15),(1.64,SEAT+.40),(2.30,SEAT+1.75),
             (FR,SEAT+2.28),(FR,SEAT+3.0),(FR,SEAT+13.30),
             (2.53,SEAT+14.2),(2.43,SEAT+15.22),(2.17,SEAT+16.25),
             (1.78,SEAT+17.39),(1.35,SEAT+18.37),(.91,SEAT+19.17),
             (.52,TIP-.40),(.22,TIP-.12),(0,TIP)]
    inner=[(r-.06,z) for r,z in profile[:-2]]+[(.16,TIP-.19),(0,TIP-.085)]
    articulation={}
    for label,sign in (('L',1),('R',-1)):
        name=f'fairing_{label}'; n=L.node(name,(sign*R,0,SEAT),root)
        start=-math.pi/2 if sign==1 else math.pi/2
        gap=.00045
        arc={'start':start+gap,'sweep':math.pi-2*gap}
        L.lathe(n,white,profile,36,**arc)
        L.lathe(n,inner_wall,inner[::-1],36,**arc)
        L.lathe(n,flange,[inner[0],profile[0]],36,**arc)
        for i in (0,1):
            theta=arc['start']+i*arc['sweep']
            verts=[xyz(r,theta,z) for r,z in profile+inner]
            count=len(profile)
            faces=[(j,j+1,j+1+count,j+count) for j in range(count-1)]
            L.mesh(n,cover,verts,faces if i==0 else [f[::-1] for f in faces])
        for z in (SEAT+3.00,SEAT+8.2,SEAT+13.30):
            L.lathe(n,cover,[(FR,z-.022),(FR+.012,z),(FR,z+.022)],36,**arc)
        # Three real longitudinal split lines at 120 degree spacing; one coincides
        # with an actual two-half edge. The fourth line is just the app's hairline.
        for theta in (math.radians(30),math.radians(150),math.radians(270)):
            if start+gap < theta+(TAU if theta<start else 0) < start+math.pi-gap:
                for (r,z),(rr,zz) in zip(profile[:-2],profile[1:-1]):
                    L.beam(n,seam,xyz(r+.006,theta,z),xyz(rr+.006,theta,zz),.018,.018)
        for theta in ((-.72,.72) if sign==1 else (math.pi-.72,math.pi+.72)):
            panel(n,theta,SEAT+4.1,.38,.57,FR,cover)
            panel(n,theta,SEAT+11.7,.48,.43,FR,white)
        # Small inner reinforcement bands, shallower than the payload clearance.
        for z in (SEAT+3.4,SEAT+8.3,SEAT+12.7):
            L.lathe(n,cover,[(FR-.06,z-.035),(FR-.075,z),(FR-.06,z+.035)],36,**arc)
        articulation[name]={'axis':[0,0,-sign],'closed_deg':0,'release_deg':math.degrees(1.25),
                            'outward_direction':[sign,0,0],'pivot_gltf_m':[sign*R,SEAT,0]}
    return articulation


def build():
    global white,alloy,tan,brown,cover,flange,foam,ink,nozzle,liner,rib_dark,rivet,inner_wall,seam
    old=L.nodes(OUT)
    L.reset()
    white=L.pbr('ivory_paint','e9e5dc',.08,.48)
    alloy=L.pbr('bare_stainless','c4c0b6',.42,.36)
    tan=L.pbr('tan_insulation','bba389',.09,.68)
    brown=L.pbr('brown_interstage','835b46',.18,.59)
    cover=L.pbr('pale_panel','d5d3cd',.21,.51)
    flange=L.pbr('aluminum_flange','babbb6',.38,.42)
    foam=L.pbr('centaur_insulation','ceb587',.09,.72)
    ink=L.pbr('black_markings','303231',.04,.63)
    nozzle=L.pbr('nozzle_metal','77736e',.40,.43)
    liner=L.pbr('dark_liner','383937',.19,.64)
    rib_dark=L.pbr('nozzle_cooling_channels','50514e',.35,.57)
    rivet=L.pbr('fasteners','aaa9a4',.45,.44)
    inner_wall=L.pbr('fairing_inner_wall','b8b6ae',.12,.71)
    seam=L.pbr('fairing_joint','b4b1a8',.20,.65)
    root=L.node('Titan_IVB')
    stage_one(root)
    upper(root)
    for j,sign in enumerate((1,-1)):
        booster(root,j,sign)
    motion=fairings(root)
    L.export(OUT,asset='Titan IVB/Centaur, Cassini (1997)',references=REFERENCES,
        reference_dimensions_m={'overall_height':TIP-BASE,'core_diameter':2*R,'srm_u_diameter':2*BR,
          'srm_u_length':112.4*.3048,'srm_u_nose_height_estimate':SRMU_NOSE_HEIGHT,
          'srm_u_nose_cap_radius_estimate':SRMU_CAP_RADIUS,'fairing_length':66*.3048,'fairing_diameter':2*FR,
          'centaur_diameter':4.32,'centaur_length':29.45*.3048,'stage1_stage2_split':S2,
          'fairing_seat':SEAT,'payload_floor':PAYLOAD,'nozzle_lowest':BASE},
        articulation=motion,notes=[
          'Cassini flight configuration from supplied launch and museum photos and NASA press kit. 183 ft and 66 ft converted directly to metres.',
          'Estimated stage split, Centaur vertical placement and external tank/foam profile, nozzle length and 4 degree SRMU cant, ring and panel placement, concealed piping, reverse-side markings, three longitudinal fairing joint azimuths and inner thickness.',
          'Retained diagonal booster centers and base seating. Shallow inboard clearance flat at the booster/core interface compensates for legacy centers.',
          'Cassini press kit: SRMU length 112.4 ft (34.2 m in the press kit; 34.25952 m by direct conversion). The tip elevations follow the imperial length. Nose height of one body diameter and spherical cap radius of 48 percent of body radius are estimated from the supplied launch silhouettes.',
          'Fairing is hollow and opens as two app halves; three real seam locations shown. Empty payload anchor X=-0.40 accommodates existing asymmetric Cassini/Huygens model at unit scale with four deployed booms hidden.',
          'Visible US AIR FORCE lettering made with original stroke meshes. Mission and agency logos omitted.'
        ], payload_hidden_nodes=['magnetometer_boom','rpws_antenna_0','rpws_antenna_1','rpws_antenna_2'])
    now=L.nodes(OUT)
    print('NODE_CHANGES',json.dumps({k:[v,now.get(k)] for k,v in old.items() if k not in now or v['parent']!=now[k]['parent'] or (Vector(v['origin'])-Vector(now[k]['origin'])).length>1e-5}))


if __name__=='__main__':
    build()



