"""Rebuild the three D2 Viking / Mars 3 display assets; Blender background mode."""
from math import cos, sin, pi, tau, radians, sqrt, acos
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Vector, Matrix, Quaternion
import _lib as L
from _lib import node, pbr, lathe, cylinder, plate, beam, tube, mesh

BASE = L.ASSETS / "library"
VIKING = "https://science.nasa.gov/wp-content/uploads/2023/09/viking-encounter-press-kit.pdf"
MARS = "https://www.lpi.usra.edu/vexag/russian_plan_miss.pdf#page=71"
PHOTO = "d2_viking.jpg"

def polar(a, r, z):
    return Vector((r*cos(a), r*sin(a), z))

def palette():
    return dict(white=pbr("white_thermal_paint","e2e3dc",.12,.54),
                cloth=pbr("dacron_blanket","d5d7d1",.03,.83),
                rim=pbr("blanket_seams","a6aca8",.12,.76),
                silver=pbr("aluminium","aeb9bd",.65,.36),
                steel=pbr("bare_steel","879192",.79,.34),
                dark=pbr("black_insulation","252a2a",.06,.71),
                glass=pbr("optical_glass","152f3b",.40,.19),
                gold=pbr("gold_foil","b99147",.68,.42),
                bronze=pbr("copper_tubing","a56849",.66,.40),
                blue=pbr("solar_cells","303f69",.46,.29),
                blue_alt=pbr("solar_cells_alt","384d83",.43,.31),
                substrate=pbr("solar_substrate","939da3",.52,.45))

def dish(n, m, center, direction, r, depth):
    T = Matrix.Translation(center) @ Vector(direction).to_track_quat('Z','Y').to_matrix().to_4x4()
    profile = [(r*i/12, depth*(i/12)**2) for i in range(13)]
    lathe(n,m["white"],profile+[(q,z-.016) for q,z in reversed(profile)]+[profile[0]],40, transform=T)
    lathe(n,m["silver"],[(r-.013,depth-.016),(r+.003,depth-.01),(r+.003,depth+.005),(r-.013,depth+.005)],40,transform=T)
    feed=T@Vector((0,0,depth+.13*r))
    for a in (0,tau/3,2*tau/3):
        tube(n,m["steel"],T@polar(a,r*.78,depth*.61),feed,.009 if r<.4 else .014)
    tube(n,m["dark"],T@Vector((0,0,.01)),feed,.024 if r<.4 else .044,12)

def folded_tank(n, m, center, scale):
    # Low-poly sewn blanket, irregular circumference and visible pleats.
    verts=[]; faces=[]
    rings=12; sides=32
    for i in range(rings+1):
        t=pi*i/rings
        for j in range(sides):
            a=tau*j/sides
            ripple=1+.037*cos(8*a+.5*sin(3*t))+.022*sin(13*a+4*t)
            verts.append(tuple(center[k]+scale[k]*v for k,v in enumerate(
                (sin(t)*cos(a)*ripple,sin(t)*sin(a)*ripple,cos(t)+.018*sin(t)*sin(8*a)))))
    for i in range(rings):
        for j in range(sides):
            k=i*sides+j; l=i*sides+(j+1)%sides
            faces.append((k,k+sides,l+sides,l))
    mesh(n,m["cloth"],verts,faces)
    for a in (0,pi/2,pi,3*pi/2):
        pts=[Vector(center)+Vector((scale[0]*sin(t)*cos(a)*1.035,scale[1]*sin(t)*sin(a)*1.035,scale[2]*cos(t))) for t in [pi*i/10 for i in range(1,10)]]
        for p,q in zip(pts,pts[1:]):
            tube(n,m["rim"],p,q,.005,5)

def nozzle(n,m,at,direction,r,length):
    T=Matrix.Translation(at)@Vector(direction).to_track_quat('Z','Y').to_matrix().to_4x4()
    lathe(n,m["steel"],[(r*.48,0),(r*.42,length*.22),(r,length),(r*.82,length),(r*.30,length*.22),(r*.35,0)],20,transform=T)
    lathe(n,m["dark"],[(0,length*.12),(r*.31,length*.12)],20,transform=T)

def propulsion_blanket(bus,m):
    # White sewn tapered cover over the propulsion assembly, as in the
    # supplied assembled Viking photograph and separation illustration.
    z0,z1=.91,2.15
    flag_bottom,flag_top=1.66,1.86
    flag_left,flag_right=-.28,.28
    canton_right=flag_left+.40*(flag_right-flag_left)
    stripe_height=(flag_top-flag_bottom)/13
    canton_bottom=flag_top-7*stripe_height
    red=pbr("flag_red","b33b42",.02,.80)
    blue=pbr("flag_blue","293d65",.02,.80)
    ivory=pbr("flag_white","efeee7",.02,.80)
    cloth=pbr("propulsion_white_blanket","e4e3da",.03,.83)

    def surface(a,z,offset=0):
        t=(z-z0)/(z1-z0)
        # Restrain the cloth at the existing antenna bearing.
        amplitude=.004 if 1.36<=z<=1.49 else .021
        folds=amplitude*(.72*cos(16*a+.3*sin(5*t))+.28*sin(23*a+4*t))
        r=1.09-.60*t+folds*sin(pi*t)+offset
        return polar(a,r,z)

    angles=sorted({-pi+tau*i/80 for i in range(81)} |
                  {flag_left,flag_right,canton_right})
    heights=sorted({z0+(z1-z0)*i/12 for i in range(13)} |
                   {1.36,1.43,1.47,1.49} |
                   {flag_bottom+stripe_height*i for i in range(14)})
    verts=[surface(a,z) for z in heights for a in angles]
    faces={cloth:[],red:[],blue:[],ivory:[]}
    stride=len(angles)
    for j,(low,high) in enumerate(zip(heights,heights[1:])):
        z=(low+high)/2
        for i,(left,right) in enumerate(zip(angles,angles[1:])):
            a=(left+right)/2
            mat=cloth
            if flag_bottom<z<flag_top and flag_left<a<flag_right:
                if z>canton_bottom and a<canton_right:
                    mat=blue
                else:
                    stripe=int((flag_top-z)/stripe_height)
                    mat=red if stripe%2==0 else ivory
            k=j*stride+i
            faces[mat].append((k,k+1,k+stride+1,k+stride))
    for mat,quads in faces.items():
        if quads:
            mesh(bus,mat,verts,quads,True)
    # Covered end plate with a central opening occupied by the engine throat.
    lathe(bus,cloth,[(.49,z1),(.11,z1)],80)
    lathe(bus,cloth,[(1.08,z0),(1.09,z0)],80)
    for row in range(9):
        count=6 if row%2==0 else 5
        za=flag_top-(row+.5)*(flag_top-canton_bottom)/9
        for col in range(count):
            aa=flag_left+(col+.5+(0 if count==6 else .5))*(canton_right-flag_left)/6
            star=[]
            for k in range(10):
                angle=pi/2+k*pi/5
                radius=.0045 if k%2==0 else .0019
                star.append(surface(aa+radius*cos(angle)/.62,za+radius*sin(angle),.007))
            mesh(bus,ivory,star,[tuple(range(10))])

def export(path, asset, refs, dims, motion, notes, rotations=None):
    # Preserve original local frames, including the original panel tracking axes.
    L.merge()
    if rotations:
        basis=Matrix.Rotation(pi/2,3,'X')
        for name,q in rotations.items():
            obj=bpy.data.objects[name]
            child_world=[(c,c.matrix_world.copy()) for c in obj.children]
            obj.rotation_mode='QUATERNION'
            obj.rotation_quaternion=(basis@Quaternion((q[3],*q[:3])).to_matrix()@basis.inverted()).to_quaternion()
            bpy.context.view_layer.update()
            for c,world in child_world:
                c.matrix_world=world
            bpy.context.view_layer.update()
    L.export(path,asset=asset,references=refs,reference_dimensions_m=dims,
             articulation=motion,notes=notes,supplied_photo_references=[PHOTO])
    if REVIEW:
        L.reset()
        bpy.ops.import_scene.gltf(filepath=str(path))
        folder=REVIEW/path.stem
        folder.mkdir(parents=True,exist_ok=True)
        bpy.context.view_layer.update()
        points=[o.matrix_world@v.co for o in bpy.context.scene.objects if o.type=='MESH' for v in o.data.vertices]
        lo,hi=[Vector(map(fn,zip(*points))) for fn in (min,max)]
        center=(lo+hi)/2
        width=max(hi-lo)*1.20
        views={name:(center,Vector(delta)*width,width) for name,delta in
               dict(front=(2,0,.35), side=(0,-2,.15), top=(0,0,2), oblique=(2,-1,1.1)).items()}
        L.render4(folder,views,pixels=520,samples=8)
        print("bounds",path.stem,tuple(lo),tuple(hi),flush=True)

def orbiter():
    L.reset(); m=palette()
    root=node("Viking_Orbiter"); bus=node("bus",parent=root)
    # Octagonal equipment deck with separate bays and radiator panels.
    lathe(bus,m["silver"],[(.99,0),(1.17,.08),(1.25,.24),(1.25,.77),(1.08,.91)],8,caps=True,smooth=False)
    for j in range(8):
        a=tau*(j+.5)/8; r=1.25*cos(pi/8)
        plate(bus,m["dark"],polar(a,r+.008,.44),(.023,.78,.48),a)
        plate(bus,m["white" if j%3 else "silver"],polar(a,r+.027,.46),(.026,.68,.40),a)
        for q in (-.32,.32):
            u=polar(a,r+.05,.46)+polar(a+pi/2,q,0)
            plate(bus,m["steel"],u,(.04,.04,.48),a)
        for z in (.17,.79):
            beam(bus,m["silver"],polar(a-pi/8,1.245,z),polar(a+pi/8,1.245,z),.043)
    # Lander mating truss below the deck and covered propulsion module above.
    propulsion_blanket(bus,m)
    for j in range(8):
        a=tau*j/8
        beam(bus,m["silver"],polar(a,1.10,.085),polar(a,.65,.035),.043)
    nozzle(bus,m,(0,0,2.12),(0,0,1),.20,.25)
    # Scan platform and paired optical heads.
    a=-pi/4
    scan=node("scan_platform",polar(a,.92,.21),bus)
    plate(scan,m["silver"],polar(a,1.18,.21),(.34,.53,.19),a)
    for offset in (-.16,.16):
        d=polar(a+pi/2,offset,0)
        tube(scan,m["dark"],polar(a,1.22,.22)+d,polar(a,1.44,.22)+d,.10,16)
        tube(scan,m["glass"],polar(a,1.442,.22)+d,polar(a,1.45,.22)+d,.077,20)
    motion={}
    old_q=[(.48222691,-.51716268,.48222688,.51716274),(.48222691,.51716268,-.48222688,.51716274),
           (.70710689,0,0,.70710665),(0,-.70710683,.70710683,0)]
    rotations={}
    for i,a in enumerate((pi,0,-pi/2,pi/2)):
        z=.6608 if i<2 else .33
        pivot=polar(a,1.1515,z)
        wing=node(f"array_{i}",pivot,root); rotations[wing.name]=old_q[i]
        # Radial tracking: thin extension beyond the bus clears all wing edges.
        tube(bus,m["steel"],pivot,polar(a,1.30,z),.045,16)
        tube(wing,m["steel"],polar(a,1.301,z),polar(a,1.47,z),.044,16)
        for k,(r0,r1) in enumerate(((1.47,3.14),(3.21,4.906))):
            c=polar(a,(r0+r1)/2,z)
            plate(wing,m["substrate"],c,(r1-r0,.99,.047),a)
            for s in (-1,1):
                beam(wing,m["silver"],polar(a,r0,z)+polar(a+pi/2,s*.51,0),
                     polar(a,r1,z)+polar(a+pi/2,s*.51,0),.026)
            for r in (r0,r1):
                beam(wing,m["silver"],polar(a,r,z)+polar(a+pi/2,-.51,0),
                     polar(a,r,z)+polar(a+pi/2,.51,0),.028)
            for j in range(16):
                for k2 in range(10):
                    x=r0+.038+(r1-r0-.076)*(j+.5)/16
                    y=(k2-4.5)*.091
                    dr=(r1-r0-.076)/32-.002; dw=.043
                    points=[polar(a,x+dx,z+.025)+polar(a+pi/2,y+dy,0) for dx,dy in ((-dr,-dw),(dr,-dw),(dr,dw),(-dr,dw))]
                    mesh(wing,m["blue_alt" if (j+k2)%5==0 else "blue"],points,[(0,1,2,3)])
            if k==0:
                for s in (-1,1):
                    tube(wing,m["steel"],polar(a,r1,z)+polar(a+pi/2,s*.35,0),
                         polar(a,r1+.07,z)+polar(a+pi/2,s*.35,0),.023)
        # Local axes derived from preserved original frame.
        B=Matrix.Rotation(pi/2,3,'X')
        Q=B@Quaternion((old_q[i][3],*old_q[i][:3])).to_matrix()@B.inverted()
        v=B.inverted()@Q.inverted()@polar(a,1,0)
        motion[wing.name]={"axis":[round(t,6) for t in v],"tracking_deg":[-180,180],"deployed_deg":0}
    hga=node("hga",(0,0,1.26),root)
    rotations["hga"]=(0,-1,0,0)
    a=pi/4
    lathe(bus,m["steel"],[(.77,1.38),(.83,1.38),(.83,1.43),(.77,1.43),(.77,1.38)],40)
    tube(hga,m["silver"],polar(a,.86,1.47),polar(a,1.56,1.347),.024,12)
    tube(hga,m["steel"],polar(a,.86,1.47),polar(a,1.78,1.327),.020)
    dish(hga,m,polar(a,1.78,1.327),polar(a,.40,.917),.75,.15)
    motion["hga"]={"axis":[0,1,0],"tracking_deg":[-180,180],"deployed_deg":0}
    for a in (pi/4,5*pi/4):
        tube(bus,m["silver"],polar(a,1.05,.86),polar(a,1.34,1.30),.012)
    export(BASE/"early_missions/viking_orbiter.glb","Viking 1/2 orbiter deployed",
           [VIKING+"#page=106","https://science.nasa.gov/mission/viking/spacecraft-and-science/"],
           dict(solar_span=9.84,published_solar_span=9.7,bus_diameter=2.5,published_attachment_height=3.29,
                propulsion_cover_base_diameter_approx=2.18,propulsion_cover_tip_diameter_approx=.98,
                propulsion_cover_height_approx=1.24,display_height=2.37),
           motion,["Two rigid panels per wing; estimated panel grid, underside, equipment bays and antenna mounting details.",
                   "A white tapered propulsion blanket, US flag and exposed main nozzle follow the supplied photos; blanket dimensions, crease pattern and flag size and placement are estimated.",
                   "Legacy mating plane Y=0 and solar span retained. The display height increased from 1.770138 m to 2.37 m."],rotations)

def viking():
    L.reset(); m=palette()
    root=node("Viking_lander")
    # Hexagonal equipment box on a low deck, cloth outer surfaces.
    lathe(root,m["cloth"],[(.82,.22),(1.065,.28),(1.07,.47),(1.13,.65)],6,caps=True,smooth=False)
    lathe(root,m["silver"],[(1.13,.65),(1.13,.69)],6,caps=True,smooth=False)
    for a in (0,tau/3,2*tau/3):
        for z in (.32,.63):
            beam(root,m["silver"],polar(a-pi/3,1.05,z),polar(a+pi/3,1.05,z),.026)
    # Equipment deck perimeter and exposed cable trays.
    for s in (-1,1):
        beam(root,m["silver"],(-1.27,s*.37,.68),(.77,s*.80,.68),.038)
        for i in range(5):
            x=-.86+i*.30
            plate(root,m["white"],(x,s*.62,.66),(.19,.13,.05))
            tube(root,m["bronze"],(x,s*.60,.71),(x+.08,s*.62,.93),.011,8)
    plate(root,m["silver"],(-1.22,0,.58),(.14,.52,.13))
    # White tank blankets on the two flanks, two finned RTG assemblies and cameras.
    for s in (-1,1):
        folded_tank(root,m,(-.20,s*.85,.79),(.53,.40,.39))
        plate(root,m["silver"],(-.42,s*.52,.75),(.41,.48,.14))
        tube(root,m["dark"],(-.62,s*.50,.80),(-.24,s*.50,.80),.14,20)
        for i in range(9):
            x=-.61+i*.043
            plate(root,m["silver"],(x,s*.5,.80),(.022,.38,.34))
        xy=(.22,s*.48)
        cylinder(root,m["silver"],.112,.70,.79,24,xy)
        cylinder(root,m["white"],.09,.79,1.235,24,xy)
        lathe(root,m["silver"],[(.09,1.23),(.106,1.24),(.106,1.28),(.086,1.29)],24,xy,caps=True)
        plate(root,m["dark"],(.313,s*.48,1.18),(.024,.058,.09))
        for z in (.83,1.10,1.21):
            lathe(root,m["silver"],[(.09,z),(.096,z),(.096,z+.014),(.09,z+.014)],20,xy)
        for j in range(3):
            x=.39+j*.085
            tube(root,m["bronze"],(x,s*.28,.70),(x,s*.35,.86),.012)
            tube(root,m["bronze"],(x,s*.35,.86),(-.12,s*.68,.86),.012)
    for a in (pi/3,pi,5*pi/3):
        p=polar(a,.98,.38)
        for k in (-1,0,1):
            at=p+polar(a+pi/2,k*.10,0)
            nozzle(root,m,at,(cos(a)*.2,sin(a)*.2,-1),.067,.13)
        plate(root,m["gold"],polar(a,.90,.73),(.25,.28,.12),a)
    # Antenna mount at legacy pivot. Reflector axis tilts toward the sample field.
    hga=node("hga",(-.52,0,.96),root)
    tube(hga,m["steel"],(-.52,0,.96),(-.52,0,1.22),.04,16)
    dish(hga,m,(-.52,0,1.37),(.52,0,.85),.32,.066)
    # Meteorology boom and sensor cluster to the side of the vessel.
    at=Vector((-.36,-.73,.92)); end=Vector((-.22,-1.30,1.626))
    tube(root,m["silver"],at,end,.026,12)
    tube(root,m["steel"],end+Vector((0,0,-.07)),end+Vector((0,0,.027)),.014,10)
    for sign in (-1,1):
        tube(root,m["silver"],end,end+Vector((0,sign*.069,-.037)),.011,8)
    tube(root,m["silver"],(-.4,.58,.85),(-.63,.87,1.12),.018)
    # Sampler: long black telescoping housing and metallic scoop at ground level.
    sampler=node("sampler_arm",(.72,0,.85),root)
    a=Vector((.72,0,.85)); b=Vector((1.65,-.12,.11))
    tube(sampler,m["silver"],a-Vector((.08,0,0)),a+Vector((.08,0,-.08)),.11,16)
    tube(sampler,m["dark"],a,b,.067,24)
    tube(sampler,m["steel"],b,Vector((1.77,-.13,.065)),.042,16)
    plate(sampler,m["gold"],(1.77,-.13,.04),(.15,.13,.08))
    plate(root,m["silver"],(.56,.17,.75),(.31,.22,.12))
    for j in range(4):
        cylinder(root,m["dark"],.035,.82,.85,12,(.48+j*.055,.18))
    motion={}
    for i,a in enumerate((0,tau/3,2*tau/3)):
        pivot=polar(a,1.1481,.47); foot=polar(a,1.68,.045)
        leg=node(f"leg_{i}",pivot,root)
        hub=polar(a,1.25,.47)
        tube(leg,m["steel"],hub,foot,.047,12)
        tube(leg,m["silver"],hub,hub.lerp(foot,.5),.076,16)
        for s in (-1,1):
            u=polar(a,1.27,.43)+polar(a+pi/2,s*.14,0)
            tube(leg,m["silver"],u,foot,.027,10)
        lathe(leg,m["silver"],[(.17,0),(.235,.014),(.235,.037),(.10,.065),(.063,.085)],28,xy=foot[:2],caps=True)
        tube(root,m["steel"],polar(a,1.03,.47),polar(a,1.198,.47),.045)
        tube(root,m["silver"],polar(a,1.178,.47)-polar(a+pi/2,.09,0),polar(a,1.178,.47)+polar(a+pi/2,.09,0),.020,12)
        axis=polar(a+pi/2,1,0)
        motion[leg.name]={"axis":[round(axis.x,6),0,round(-axis.y,6)],"deployed_deg":0,"retracted_deg":-35}
    motion["hga"]={"axis":[0,1,0],"tracking_deg":[-180,180],"deployed_deg":0}
    export(BASE/"early_missions/viking_lander.glb","Viking surface lander deployed",
           [VIKING+"#page=97","https://planetarydata.jpl.nasa.gov/img/data/viking_lander/vl_0001/document/volinfo.htm"],
           dict(body_radius=1.18,legacy_deck_radius=1.29,ground_clearance=.22,foot_radius=1.68,published_height_approx=2),
           motion,["Original pivots unchanged, feet at Y=0; old feet were below ground. Leg angle is a clearance-limited display range; full flight stow uses the separate EDL mesh.",
                   "Tank blankets, two camera housings, two finned RTGs, nozzle clusters, sample arm and meteorology boom follow photo. Exact equipment bay layout, fins, vents, wiring, hinges, sample scoop and rear layout estimated."],
           {"hga":(0,-.98872578,.14973758,0)})

def mars():
    L.reset(); m=palette()
    root=node("mars_3_surface"); body=node("petal_lander",(0,0,.44),root)
    lathe(body,m["white"],[(0,0),(.22,0),(.31,.033),(.41,.09),(.473,.149)],48)
    lathe(body,m["dark"],[(.473,.149),(.484,.168),(.490,.188)],48)
    lathe(body,m["white"],[(.490,.188),(.524,.30),(.537,.44),(.505,.59),(.446,.72),(.37,.817),(.269,.876),(.15,.905),(0,.918)],48)
    lathe(body,m["dark"],[(.512,.547),(.513,.562),(.509,.579)],48)
    for i in range(4):
        a=tau*i/4+pi/4
        plate(body,m["silver"],polar(a,.29,.79),(.075,.094,.030),a)
        tube(body,m["dark"],polar(a,.29,.815),polar(a,.29,.839),.027,12)
        tube(body,m["steel"],polar(a,.35,.80),polar(a,.51,.57),.009)
        tube(body,m["dark"],polar(a,.29,.88),polar(a,1.03,.97),.005,6)
    plate(body,m["dark"],(0,0,.929),(.27,.21,.064),.15)
    tube(body,m["silver"],(.524,0,.45),(.542,0,.45),.060,20)
    tube(body,m["dark"],(.542,0,.45),(.549,0,.45),.047,20)
    for i in range(3):
        a=tau*i/3+.3
        plate(body,m["dark"],polar(a,.167,.89),(.14,.10,.065),a)
        tube(body,m["steel"],polar(a,.289,.867),polar(a,.414,.765),.010)
    # Preserve legacy petal pivots and add true lower edge hinges for deployment.
    motion={}; rotations={}
    for i,a in enumerate((0,-pi/2,pi,pi/2)):
        petal=node(f"petal_{i}",(0,0,.44),body)
        if i: rotations[petal.name]=(0,sin(i*pi/4),0,cos(i*pi/4))
        pivot=polar(a,.51,.163)
        hinge=node(f"petal_hinge_{i}",pivot,petal)
        axis=polar(a+pi/2,1,0)
        R=Matrix.Rotation(radians(100),3,axis)
        def opened(p):
            return pivot+R@(p-pivot)
        low=acos((.839-.44)/.60); high=acos((.163-.44)/.60)
        profile=[(.60*sin(t),.44+.60*cos(t)) for t in [high+(low-high)*j/12 for j in range(13)]]
        inner=[(r-.021,z) for r,z in reversed(profile)]
        loop=profile+inner+[profile[0]]
        # True curved petals with edge thickness and internal reinforcement.
        sweep=pi/2-.045
        points=[opened(polar(a-sweep/2+sweep*k/20,r,z)) for r,z in loop for k in range(21)]
        faces=[(j*21+k,j*21+k+1,(j+1)*21+k+1,(j+1)*21+k) for j in range(len(loop)-1) for k in range(20)]
        mesh(hinge,m["white"],points,faces,True)
        for sign in (-1,1):
            edge=a+sign*sweep/2
            for (r,z),(rr,zz) in zip(profile,profile[1:]):
                tube(hinge,m["silver"],opened(polar(edge,r-.01,z)),opened(polar(edge,rr-.01,zz)),.008,6)
        for offset in (-.35,0,.35):
            for (r,z),(rr,zz) in zip(profile[1:-1:2],profile[3::2]):
                tube(hinge,m["rim"],opened(polar(a+offset,r-.026,z)),opened(polar(a+offset,rr-.026,zz)),.008,6)
        for sign in (-1,1):
            u=pivot+polar(a,.027,0)+axis*sign*.105
            tube(hinge,m["steel"],u-axis*.04,u+axis*.04,.012,12)
        motion[hinge.name]={"axis":[round(axis.x,6),0,round(-axis.y,6)],"deployed_deg":0,"retracted_deg":-100,
                            "legacy_parent":petal.name}
    prop=node("prop_m",(.95,-.69,.09),root)
    plate(prop,m["silver"],(.95,-.69,.14),(.22,.18,.12))
    plate(prop,m["dark"],(.95,-.69,.206),(.17,.13,.016))
    for y in (-.797,-.583):
        plate(prop,m["steel"],(.95,y,.022),(.29,.045,.044))
        tube(prop,m["silver"],(.95,y,.043),(.95,y,.12),.014)
    # Tether along the ground, from capsule to walking device.
    for a,b in zip([(.35,-.34,.34),(.48,-.60,.12),(.65,-.76,.025),(.81,-.73,.02)],
                   [(.48,-.60,.12),(.65,-.76,.025),(.81,-.73,.02),(.95,-.69,.09)]):
        tube(root,m["dark"],a,b,.006,8)
    export(BASE/"payloads/mars_3_lander.glb","Mars 3 deployed lander and PROP-M",
           [MARS,"https://www.jpl.nasa.gov/images/pia16920-could-this-be-the-mars-soviet-3-lander/"],
           dict(capsule_diameter=1.074,nominal_entry_capsule_diameter=1.2,petal_hinge_radius=.51,petal_hinge_y=.163),
           motion,["Surface sphere, four curved petals, dark top instruments and antenna rods follow supplied photo. Matches C6 descent capsule profile and hinge geometry.",
                   "Legacy central petal pivots retained; animate child hinges relative to deployed pose. Exact equipment, panel stiffeners, antenna angles, PROP-M skis and tether are estimated."],rotations)

args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
orbiter_only="--orbiter-only" in args
folders=[a for a in args if a!="--orbiter-only"]
REVIEW=Path(folders[0]) if folders else None
for make in ((orbiter,) if orbiter_only else (orbiter,viking,mars)):
    if (Path(__file__).resolve().parents[3]/"docs/codex/chronicle-models/STOP").exists():
        raise SystemExit("STOP")
    make()
