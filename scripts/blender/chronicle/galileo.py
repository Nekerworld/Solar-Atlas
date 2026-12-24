"""Galileo: launch, cruise with probe, Jupiter tour, and entry probe.

Coordinates are metres, +Z up in Blender. Original interface pivots and
bounding envelope are retained for the existing mission scene placement.
"""
from pathlib import Path
import sys
from math import cos, sin, tau, radians, sqrt
from mathutils import Vector, Matrix, Quaternion

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / 'library/payloads'
REFERENCES = [
    'https://science.nasa.gov/mission/galileo/',
    'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/g/galileo-end_presskit.pdf#page=17',
    'https://www.jpl.nasa.gov/news/galileo-unfurl-its-16-foot-antenna/',
    'https://ntrs.nasa.gov/api/citations/19990078738/downloads/19990078738.pdf#page=7',
    'https://www.nasa.gov/wp-content/uploads/2023/04/sp-4231.pdf#page=196',
]


def materials():
    return {key: L.pbr(key, color, metal, rough) for key, color, metal, rough in (
        ('blanket', '25232c', .24, .61), ('blanket_fold', '46414f', .3, .48),
        ('black', '17191c', .15, .76), ('graphite', '353233', .18, .54),
        ('foil', 'b68537', .67, .38), ('gold_mesh', '8d713b', .48, .62),
        ('silver', 'a4a6ab', .68, .34), ('dark_metal', '575b61', .72, .38),
        ('white', 'd9d7cf', .14, .59), ('radiator', 'a6a6ae', .36, .51),
        ('copper', '975333', .55, .44), ('ablator', '554347', .08, .83),
        ('lens', '302d46', .48, .21), ('red', '8e4441', .24, .54),
    )}


def polar(r, a, z):
    return Vector((r*cos(a), r*sin(a), z))


def blanket(n, m, profile, sectors=32, xy=(0, 0)):
    """Faceted pleats with uneven seam spacing, no coplanar overlay."""
    verts, faces = [], []
    for j, (radius, height) in enumerate(profile):
        for i in range(sectors):
            a = tau*i/sectors
            wr = .014*sin(i*2.7+j*1.6)+.008*cos(i*4.3-j*.7)
            z = height + .009*sin(i*2.1+j*1.3)
            verts.append((xy[0]+(radius+wr)*cos(a), xy[1]+(radius+wr)*sin(a), z))
    for j in range(len(profile)-1):
        for i in range(sectors):
            a=j*sectors+i; b=j*sectors+(i+1)%sectors
            faces.extend(((a,b,a+sectors),(b,b+sectors,a+sectors)))
    L.mesh(n,m,verts,faces)


def probe(m, parent=None):
    p = Vector((0,.92,.92)) if parent else Vector((0,0,0))
    n = L.node('atmospheric_probe',p,parent)
    # Build in entry orientation, then rotate the complete assembly for mounting.
    def ring(node, mat, profile, steps=36, caps=False):
        if parent:
            steps=min(steps,24)
        L.lathe(node, m[mat], [(r,z+p.z) for r,z in profile], steps, xy=p[:2],caps=caps)

    shield = L.node('heatshield', p, n)
    ring(shield,'ablator', [(0,0),(.14,.008),(.27,.035),(.44,.095),(.60,.20),(.70,.305),(.71,.34),(.695,.365)])
    ring(shield,'silver', [(.665,.35),(.64,.31),(.56,.22),(.40,.115),(.25,.065),(.12,.04),(0,.035)])
    ring(shield,'dark_metal', [(.698,.318),(.71,.332),(.71,.345),(.695,.365),(.68,.355)])
    ring(shield,'silver', [(.665,.35),(.667,.368),(.65,.377),(.635,.36)])
    bolts=12 if parent else 16
    for i in range(bolts):
        a=tau*i/bolts
        L.plate(shield,m['silver'], p+polar(.657,a,.365),(.017,.023,.014),a)

    back=L.node('backshell',p+Vector((0,0,.365)),n)
    ring(back,'blanket',[(.705,.368),(.70,.39),(.62,.50),(.49,.62),(.31,.715),(.14,.75),(.10,.75),(.10,.728),(.29,.69),(.47,.59),(.60,.48),(.68,.375)])
    ring(back,'silver',[(.704,.369),(.708,.382),(.701,.398),(.689,.389)])
    ring(back,'dark_metal',[(.14,.73),(.14,.75),(.09,.75),(.09,.73)],32)
    seams=8 if parent else 12
    for i in range(seams):
        a=tau*i/seams
        L.tube(back,m['blanket_fold'],p+polar(.692,a,.395),p+polar(.31,a,.716),.006,6)

    descent=L.node('descent_module',p+Vector((0,0,.22)),n)
    ring(descent,'dark_metal',[(0,.105),(.15,.119),(.28,.176),(.40,.26),(.455,.34),(.46,.39)],36,True)
    ring(descent,'silver',[(.46,.39),(.47,.41),(.47,.52),(.41,.605),(.34,.635)],36,True)
    ring(descent,'silver',[(.47,.4),(.482,.41),(.482,.425),(.47,.432)])
    ring(descent,'radiator',[(.35,.635),(.35,.65),(.23,.65),(.23,.635)],32)
    for i in range(8):
        a=tau*i/8
        center=p+polar(.47,a,.49)
        direction=polar(1,a,0)
        L.plate(descent,m['dark_metal'],center,(.022,.10+(.03 if i%3==0 else 0),.115),a)
        sides=8 if parent else 12
        if i in (1,4):
            L.plate(descent,m['black'],center+direction*.021,(.019,.065,.075),a)
        else:
            radius=.058 if i in (0,3) else .038
            L.tube(descent,m['silver'],center,center+direction*.025,radius,sides)
            L.tube(descent,m['lens'] if i!=3 else m['red'],center+direction*.026,center+direction*.032,radius*.75,sides)
        L.plate(descent,m['foil'],p+polar(.33,a,.657),(.035,.055,.023),a)
    ring(descent,'white',[(.13,.651),(.13,.669),(.095,.687),(.07,.687)],24,True)
    if parent:
        n.rotation_euler.x=-tau/4
    return n


def body(root,m):
    b=L.node('bus',parent=root)
    # Propulsion module below the spun section. Distinct aft bearing and ring.
    L.lathe(b,m['dark_metal'],[(.20,0),(.25,.018),(.25,.12),(.40,.20),(.55,.29),(.63,.32)],32,caps=True)
    L.lathe(b,m['black'],[(.19,0),(.11,.13),(.09,.26)],32)
    L.cylinder(b,m['silver'],.69,.30,.41,24)
    L.lathe(b,m['black'],[(.68,.41),(.79,.50),(.81,.85),(.73,.98)],24,caps=True)
    blanket(b,m['blanket'],[(.825,.49),(.85,.57),(.85,.69),(.85,.83),(.76,.98)],32)
    L.cylinder(b,m['dark_metal'],.78,.98,1.045,40)
    L.cylinder(b,m['silver'],.68,1.045,1.10,40)
    L.lathe(b,m['black'],[(.73,1.10),(.84,1.19),(.84,1.60),(.78,1.72),(.52,1.80)],24,caps=True)
    blanket(b,m['blanket'],[(.76,1.10),(.88,1.19),(.885,1.29),(.88,1.44),(.88,1.59),(.81,1.73),(.55,1.80)],32)
    for z,r in ((.40,.70),(.99,.785),(1.12,.79),(1.68,.84)):
        L.lathe(b,m['dark_metal'],[(r-.01,z-.025),(r,z-.015),(r,z+.015),(r-.01,z+.025)],24)
    # Main broad conical sunshade directly beneath the HGA; cable supports visible.
    shade=L.node('sunshade',(0,0,2.02),root)
    L.lathe(shade,m['blanket'],[(.39,1.82),(.65,1.87),(1.149,2.025),(1.149,2.065),(.63,1.915),(.39,1.86)],40,caps=True)
    L.lathe(shade,m['silver'],[(1.14,2.025),(1.15,2.03),(1.15,2.065),(1.14,2.07)],40)
    for i in range(12):
        a=tau*i/12
        L.tube(shade,m['dark_metal'],polar(.65,a,1.73),polar(1.10,a,2.014),.018,6)
        L.tube(shade,m['blanket_fold'],polar(.50,a,1.893),polar(1.12,a,2.068),.006,6)
    # Electronics boxes, louver panels, silver structure and external harnesses.
    for i in range(8):
        if i==2:
            # Leave the atmospheric-probe release corridor clear.
            continue
        a=tau*i/8+.13
        r=.88
        L.plate(b,m['foil'] if i in (1,4,6) else m['silver'],polar(r,a,1.35),(.15,.29,.33),a)
        if i in (0,2,5,7):
            L.plate(b,m['dark_metal'],polar(r+.075,a,1.34),(.035,.24,.27),a)
            for j in range(4):
                L.plate(b,m['radiator'],polar(r+.096,a,1.23+j*.064),(.018,.22,.024),a)
        else:
            L.plate(b,m['foil'] if i!=3 else m['red'],polar(r+.09,a,1.35),(.045,.16,.23),a)
        for z in (.75,1.55):
            L.tube(b,m['copper'],polar(.83,a,z),polar(.98,a+.09,z+.15),.014,6)
    L.tube(b,m['dark_metal'],(0,.77,.92),(0,.919,.92),.085,16)
    for i in range(4):
        a=tau*i/4+.4
        for z in (.42,1.08,1.67):
            p=polar(.75 if z<1.1 else .90,a,z)
            d=polar(1,a,0)
            L.plate(b,m['foil'],p,(.14,.15,.14),a)
            t=Matrix.Translation(p+d*.04) @ d.to_track_quat('Z','Y').to_matrix().to_4x4()
            L.lathe(b,m['dark_metal'],[(.028,0),(.039,.06),(.059,.12),(.06,.13),(.047,.13),(.025,.05)],8,transform=t)
    # Optical scan platform on the lower despun section.
    scan=L.node('scan_platform',(.62,-.40,.68),root)
    L.plate(scan,m['dark_metal'],(.62,-.56,.65),(.62,.32,.13))
    for i in range(3):
        x=.40+i*.21
        L.plate(scan,m['silver'],(x,-.72,.79),(.17,.25,.22))
        L.tube(scan,m['dark_metal'],(x,-.81,.80),(x,-.91,.80),.075 if i==0 else .05,16)
        L.tube(scan,m['lens'],(x,-.912,.80),(x,-.922,.80),.065 if i==0 else .042,16)


def rtgs(root,m):
    for i,s in enumerate((-1,1)):
        x=s*1.22
        n=L.node(f'rtg_{i}',(x,0,1.39),root)
        L.cylinder(n,m['graphite'],.115,1.39,2.24,24,xy=(x,0))
        for a in [tau*j/8 for j in range(8)]:
            L.plate(n,m['dark_metal'],Vector((x,0,0))+polar(.178,a,1.815),(.124,.027,.83),a)
        for z in (1.39,1.43,2.18,2.24):
            L.cylinder(n,m['dark_metal'],.13,z-.012,z+.012,24,xy=(x,0))
        for y in (-.10,.10):
            L.tube(root,m['silver'],(s*.89,y,1.22),(x,y,1.43),.031,8)
            L.tube(root,m['dark_metal'],(s*.91,y,1.68),(x,y,1.67),.025,8)


def boom(root,m):
    n=L.node('magnetometer_boom',(.80,-.37,1.52),root)
    # Thermal blanket enclosed boom, with a succession of soft folds.
    transform=Matrix.Translation((.80,-.37,1.52)) @ Matrix.Rotation(tau/4,4,'Y')
    profile=[]
    for k in range(31):
        profile.append((.093+.012*cos(k*2.2),9.95*k/30))
    L.lathe(n,m['blanket'],profile,8,transform=transform,caps=True,smooth=False)
    for x in (6.6,10.75):
        L.plate(n,m['silver'],(x,-.37,1.52),(.17,.15,.13))
        L.plate(n,m['black'],(x,-.45,1.52),(.11,.035,.10))
    L.plate(root,m['foil'],(.89,-.37,1.52),(.22,.23,.20))


def relay(root,m):
    p=Vector((-.58,-.67,.89))
    n=L.node('probe_relay_antenna',p,root)
    L.lathe(n,m['white'],[(r,p.z+.20*(r/.48)**2) for r in (0,.12,.24,.36,.48)],32,xy=p[:2])
    L.lathe(n,m['silver'],[(.475,p.z+.195),(.48,p.z+.2016),(.48,p.z+.212)],32,xy=p[:2])
    L.tube(n,m['dark_metal'],p,p+Vector((0,0,.33)),.025,12)
    for i in range(3):
        L.tube(n,m['silver'],p+polar(.43,tau*i/3,.16),p+Vector((0,0,.29)),.012,8)
    # Convert the existing glTF quaternion to Blender coordinates.
    q=Quaternion((.603364229,.791354656,-.059744839,.078359552))
    c=Matrix.Rotation(tau/4,3,'X')
    n.rotation_mode='QUATERNION'
    n.rotation_quaternion=(c @ q.to_matrix() @ c.inverted()).to_quaternion()


def antenna(root,m,stowed):
    n=L.node('stowed_high_gain_antenna' if stowed else 'failed_high_gain_antenna',(0,0,2.04),root)
    top=5.12 if stowed else 5.06
    L.cylinder(n,m['dark_metal'],.065,2.065,top-.13,24)
    L.lathe(n,m['blanket'],[(.07,top-.53),(.15,top-.39),(.15,top-.23),(.085,top-.12)],32,caps=True)
    L.lathe(n,m['white'],[(.13,top-.12),(.22,top-.07),(.22,top-.045),(.10,top-.02),(.055,top)],32,caps=True)
    # Eighteen long, curved graphite ribs. Three adjacent ones stay almost
    # vertical. The most open rib is about 35 degrees from the stowed axis.
    paths=[]
    if not stowed:
        # The reflector is woven wire: preserve the visibility of the frame.
        material=m['gold_mesh']
        material.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.40
        material.surface_render_method='BLENDED'
    for i in range(18):
        a=tau*i/18
        opening=0 if stowed or i in (8,9,10) else radians(35.3)*(.5+.5*cos(a))
        points=[]
        for j in range(9):
            t=j/8
            r=.12+.15*sin(t*tau/2)+2.72*t*sin(opening)
            if stowed:
                r=.20+.09*sin(t*tau/2)
            z=2.085+2.82*t*cos(opening)+.04*sin(t*tau)
            point=polar(r,a,z)
            if not stowed:
                point.y*=.97
            points.append(point)
        paths.append(points)
        # Continuous square-section graphite ribs, with no internal end caps.
        verts=[]; faces=[]
        for j, point in enumerate(points):
            tangent=points[min(j+1,8)]-points[max(j-1,0)]
            frame=tangent.to_track_quat('Z','Y').to_matrix()
            for dx,dy in ((-.014,-.014),(.014,-.014),(.014,.014),(-.014,.014)):
                verts.append(point+frame@Vector((dx,dy,0)))
        for j in range(8):
            for k in range(4):
                a0=j*4+k; b0=j*4+(k+1)%4
                faces.append((a0,b0,b0+4,a0+4))
        faces.extend(((3,2,1,0),(32,33,34,35)))
        L.mesh(n,m['graphite'],verts,faces)
        L.tube(n,m['silver'],polar(.105,a,2.14),points[3],.01,6)
    # Folded gold-plated mesh panels sag toward the axis between ribs.
    for i in range(18):
        p,q=paths[i],paths[(i+1)%18]
        v=[]; f=[]
        for j in range(9):
            middle=(p[j]+q[j])/2
            middle.x*=.74; middle.y*=.74; middle.z-=.018*sin(j*tau/16)
            v.extend((p[j],middle,q[j]))
        for j in range(8):
            for k in range(2):
                a=j*3+k
                f.extend(((a,a+1,a+3),(a+1,a+4,a+3)))
        L.mesh(n,m['gold_mesh'],v,f)


def build(name):
    L.reset()
    m=materials()
    entry=name=='galileo_entry'
    stowed=name=='galileo_stowed'
    tour=name=='galileo_tour'
    if entry:
        probe(m)
    else:
        root=L.node('galileo')
        L.node('ius_interface',parent=root)
        body(root,m)
        rtgs(root,m)
        antenna(root,m,stowed)
        if not stowed:
            boom(root,m)
            relay(root,m)
        if not tour:
            probe(m,root)
    dims={'orbiter_height':5.3,'magnetometer_boom':11,'nominal_hga_diameter':4.8,
          'probe_diameter':1.27,'probe_height':.91}
    notes=('User-supplied photo collage; external panel contours, rear blanket folds, '
           'RTG fin thickness and support placement, relay details, stowed mesh folds, '
           'and entry shell exterior and descent instruments are estimated. Original '
           'mission envelope (probe 1.42 x .75 m) is retained for scene compatibility. '
           'The tour and cruise variants approximate the asymmetric failed deployment '
           'with three adjacent restrained ribs; exactly 35.3 degrees for the opposite rib. '
           'Probe remains attached on cruise and launch; tour omits it. No hinge animation '
           'is prescribed for HGA: launch and failed deployment are separate files. '
           'Entry heatshield, backshell and descent module have independent separation nodes.')
    separation={}
    if not tour:
        separation={'heatshield':{'axis_probe_local_gltf':[0,-1,0],'travel_m':1.0},
                    'backshell':{'axis_probe_local_gltf':[0,1,0],'travel_m':1.0}}
        if not entry:
            separation['atmospheric_probe']={'axis_parent_gltf':[0,0,-1],'travel_m':2.0}
    L.export(OUT/(name+'.glb'),asset=name,references=REFERENCES,
             reference_dimensions_m=dims,articulation={},notes=notes,separation=separation)


if __name__=='__main__':
    names=('galileo','galileo_tour','galileo_stowed','galileo_entry')
    for name in names:
        build(name)
