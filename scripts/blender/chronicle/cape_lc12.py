"""LC-12, Cape Canaveral, Mariner IV (1964). Dimensions in metres, Blender Z up."""
from math import cos, sin, pi, radians
from pathlib import Path
import json
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import _lib as L

BASE = Path(__file__).resolve().parents[3] / 'frontend/public/assets/models/chronicle'
OUT = BASE / 'ground/cape_lc12.glb'
ROCKET = BASE / 'library/early_missions/atlas_agena_d.glb'
GRADE = -11.0
DECK = -2.1
HINGE = (5.15, 0, 6.5)
TIP = (1.36, 0, 26.8)
RETRACT = 9


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def rail(n, m, a, b, bays, height=1.05):
    a, b = Vector(a), Vector(b)
    up = Vector((0, 0, height))
    for i in range(bays+1):
        p = a.lerp(b, i/bays)
        L.beam(n, m, p, p+up, .055)
    for h in (.48, 1):
        L.beam(n, m, a+up*h, b+up*h, .055)


def ladder(n, m, x, y, z0, z1):
    for dx in (-.24,.24):
        L.beam(n, m, (x+dx,y,z0), (x+dx,y,z1), .045)
    count = round((z1-z0)/.31)
    for i in range(count+1):
        z = z0+(z1-z0)*i/count
        L.beam(n, m, (x-.24,y,z), (x+.24,y,z), .035)


def ramp(n, m, y0, y1, profile):
    # Solid retaining prism; bottom reaches runtime ground.
    k = len(profile)
    L.mesh(n, m, [(x,y,z) for y in (y0,y1) for x,z in profile],
           [tuple(range(k)), tuple(reversed(range(k,2*k)))]+[
               (i+k,(i+1)%k+k,(i+1)%k,i) for i in range(k)])


def build():
    L.reset()
    concrete = L.pbr('aged_concrete','aaa89b',rough=.94)
    paving = L.pbr('pavement','99968a',rough=.95)
    steel = L.pbr('dark_structural_steel','555752',.48,.71)
    steel_lit = L.pbr('weathered_steel','77756a',.42,.67)
    refractory = L.pbr('refractory','666158',rough=.94)
    black = L.pbr('exhaust_stained_steel','343733',.39,.82)
    red = L.pbr('red_orange_paint','bb4d28',.22,.73)
    red_dark = L.pbr('red_brown_paint','843821',.25,.73)
    grating = L.pbr('walkway_grating','75695c',.48,.73)
    silver = L.pbr('unpainted_fittings','ada99b',.56,.58)
    rubber = L.pbr('hoses','333431',.08,.84)
    mst_dark = L.pbr('mst_dark_cladding','434641',.25,.79)
    mst_frame = L.pbr('mst_frame','62645d',.39,.69)

    root = L.node('cape_lc12')
    L.node('attach_vehicle', parent=root)
    civil = L.node('civil_works', parent=root)
    deck = L.node('launch_deck', parent=root)
    mount = L.node('launch_mount', parent=root)
    tower = L.node('tower', (8.3,0,DECK), root)
    arm = L.node('service_arm_0', HINGE, tower)
    mst = L.node('mst', (-22,-12,GRADE), root)

    # Photo shows a tall open steel stool and a wide dark flame portal.
    # The slab is interrupted by the throat; the outlet opens to +Y.
    for x0,x1,y0,y1 in [(-10,-4.25,-8,8),(4.25,14,-8,8),(-4.25,4.25,-8,-3.1),(-4.25,4.25,3.1,8)]:
        box(deck,steel,x0,x1,y0,y1,DECK-.42,DECK)
    for x0,x1 in [(-10,-4.25),(4.25,14)]:
        box(civil,concrete,x0,x1,-8,8,GRADE,GRADE+.30)
    box(civil,concrete,-11,15,-9.1,-8,GRADE,GRADE+.28)
    box(civil,refractory,-4.25,4.25,-8,8.15,GRADE,GRADE+.24)
    # Curved approximation of the exhaust deflector, including raised rear wall.
    profile=[(-8,GRADE), (8.15,GRADE), (8.15,GRADE+.24), (3.8,-10.55),
             (1.3,-10.00),(-.6,-9.05),(-2.3,-7.55),(-3.5,-5.6),(-4.25,-3.0),(-8,-3.0)]
    k=len(profile)
    L.mesh(civil,refractory,[(x,y,z) for x in (-4.1,4.1) for y,z in profile],
           [tuple(reversed(range(k))),tuple(range(k,2*k))]+[(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)])
    for x in (-4.25,4.25):
        box(civil,black,x-.13,x+.13,-6.9,8.14,GRADE,DECK-.55)
        box(deck,steel,x-.34,x+.34,7.65,8.2,GRADE,DECK)
    box(deck,steel,-4.6,4.6,7.65,8.2,DECK-.76,DECK)
    for side in (-1,1):
        L.beam(deck,steel_lit,(side*4.12,8.08,DECK-1.45),(side*3.42,8.08,DECK-.68),.32)
        L.beam(deck,steel_lit,(side*4.66,8.08,GRADE+.35),(side*4.66,8.08,DECK-.45),.31)
    # Longitudinal steel girders, open side bays and diagonal bracing.
    for x in (-9.7,-4.7,4.7,9.5,13.7):
        for y in (-7.65,-2.6,2.6,7.65):
            box(deck,concrete,x-.43,x+.43,y-.43,y+.43,GRADE,GRADE+.4)
            L.beam(deck,steel,(x,y,GRADE+.4),(x,y,DECK),.36)
        for y0,y1 in zip((-7.65,-2.6,2.6),(-2.6,2.6,7.65)):
            for z in (GRADE+.55,-7.2,DECK-.45):
                L.beam(deck,steel,(x,y0,z),(x,y1,z),.23)
            L.beam(deck,steel_lit,(x,y0,GRADE+.55),(x,y1,DECK-.45),.17)
            L.beam(deck,steel,(x,y1,GRADE+.55),(x,y0,DECK-.45),.17)
    for y in (-7.75,7.75):
        for a,b in [(-9.7,-4.7),(4.7,9.5),(9.5,13.7)]:
            for z in (GRADE+.55,-6.6,DECK-.28):
                L.beam(deck,steel,(a,y,z),(b,y,z),.27)
            L.beam(deck,steel_lit,(a,y,GRADE+.55),(b,y,DECK-.45),.18)
            L.beam(deck,steel,(b,y,GRADE+.55),(a,y,DECK-.45),.18)
    for y in (-8,8):
        rail(deck,steel_lit,(-9.8,y,DECK),(13.8,y,DECK),13)
    rail(deck,steel_lit,(-10,-8,DECK),(-10,8,DECK),9)

    # Concrete approach on the tower side; deck access and railings.
    ramp(civil,concrete,-4.25,4.25,[(14,GRADE),(38,GRADE),(38,GRADE+.20),(34,GRADE+.20),(14,DECK)])
    for y in (-4.22,4.22):
        rail(civil,steel_lit,(14,y,DECK),(34,y,GRADE+.2),11)
    for i in range(22):
        z=GRADE+.23+i*(DECK-GRADE-.23)/22
        x=-16.6+i*.30
        box(deck,steel_lit,x-.32,x+.04,5.8,6.8,z-.12,z)
    for y in (5.7,6.9):
        L.beam(deck,steel,(-16.8,y,GRADE+.1),(-10.3,y,DECK-.20),.18)
        rail(deck,steel_lit,(-16.8,y,GRADE+.2),(-10.3,y,DECK),12)
    # Raised launch ring, with hollow central passage and four separate support shoes.
    L.lathe(mount,steel,[(2.30,DECK),(2.30,-1.73),(1.7,-1.73),(1.7,DECK),(2.30,DECK)],steps=48)
    for a in (0,pi/2,pi,3*pi/2):
        L.beam(mount,steel,(2.2*cos(a),2.2*sin(a),DECK-.18),(4.45*cos(a),4.45*sin(a),DECK-.18),.48)
    for i in range(4):
        a=pi/4+i*pi/2
        def at(r,z): return (r*cos(a),r*sin(a),z)
        L.beam(mount,steel,at(2.7,DECK),at(1.92,-.25),.32)
        L.beam(mount,steel_lit,at(1.92,DECK),at(1.92,-.25),.22)
        L.beam(mount,steel_lit,at(3.28,DECK),at(1.90,1.62),.20)
        L.beam(mount,steel,at(2.45,DECK),at(1.90,1.62),.19)
        L.beam(mount,steel_lit,at(1.90,-.25),at(1.90,1.62),.18)
        L.plate(mount,steel_lit,at(1.88,1.56),(.23,.34,.28),a)
        shoe=L.node(f'support_arm_{i}',at(1.9,-.24),mount)
        L.plate(shoe,steel_lit,at(1.65,-.11),(.62,.30,.22),a)
        L.plate(shoe,steel,at(1.91,-.28),(.42,.39,.12),a)
    for i in range(8):
        a=i*pi/4
        L.beam(mount,steel,(3.05*cos(a),3.05*sin(a),DECK-.12),(2.28*cos(a),2.28*sin(a),-1.79),.22)
    for y in (-2.7,2.7):
        rail(mount,steel_lit,(-3.7,y,DECK),(-2.45,y,DECK),2)

    # Umbilical tower: wider at the foot, slender intermediate bays,
    # expanded landings near the head. One long inclined boom in the photos.
    levels=[DECK,1.2,4.8,8.4,12.0,15.6,19.2,22.6,25.8]
    widths=[(4.8,4.3),(4.4,4.1),(3.9,3.8),(3.9,3.8),(3.9,3.8),(3.9,3.8),(3.9,3.8),(4.1,4.0),(4.1,4.0)]
    signs=[(-1,-1),(1,-1),(1,1),(-1,1)]
    rings=[[(8.3+i*w/2,j*d/2,z) for i,j in signs] for z,(w,d) in zip(levels,widths)]
    for lower,upper in zip(rings,rings[1:]):
        for i in range(4):
            j=(i+1)%4
            L.beam(tower,red,lower[i],upper[i],.23)
            L.beam(tower,red,lower[i],lower[j],.17)
            L.beam(tower,red_dark,lower[i],upper[j],.13)
            L.beam(tower,red,lower[j],upper[i],.105)
    for i in range(4):
        L.beam(tower,red,rings[-1][i],rings[-1][(i+1)%4],.18)
    for z,w,d in [(1.2,4.7,4.4),(8.4,4.5,4.45),(15.6,4.5,4.45),(19.2,4.65,4.5),(22.6,5.1,4.85),(24.2,5.1,4.85),(25.8,5.25,5.1)]:
        # Narrow open-sided decks with a ladder opening.
        box(tower,grating,8.3-w/2,8.3+w/2,-d/2,d/2-.77,z-.14,z)
        box(tower,grating,8.3-w/2,7.0,d/2-.77,d/2,z-.14,z)
        box(tower,grating,7.8,8.3+w/2,d/2-.77,d/2,z-.14,z)
        for y in (-1.65,1.65):
            for side in (-1,1):
                L.beam(tower,red_dark,(8.3+side*1.78,y,z-1.05),(8.3+side*w/2,y,z-.18),.14)
        for x in (8.3-w/2,8.3+w/2):
            rail(tower,red,(x,-d/2,z),(x,d/2,z),3)
        rail(tower,red,(8.3-w/2,-d/2,z),(8.3+w/2,-d/2,z),4)
        rail(tower,red,(8.3-w/2,d/2,z),(8.3+w/2,d/2,z),4)
    ladder(tower,red,7.4,1.65,DECK,26.5)
    for z in (4.8,12.0,19.2,25.8):
        box(tower,red_dark,9.7,10.2,-.68,.61,z+.18,z+1.35)
    # Fixed hinge bracket on rocket-facing side; pipe shaft parallel to Y.
    for y in (-.48,.48):
        L.beam(tower,red,(6.55,y,HINGE[2]),(HINGE[0],y,HINGE[2]),.36)
        L.beam(tower,red_dark,(6.55,y,HINGE[2]-1.9),(HINGE[0],y,HINGE[2]),.25)
    L.tube(tower,silver,(HINGE[0],-.65,HINGE[2]),(HINGE[0],.65,HINGE[2]),.17,12)
    # Rounded upper equipment housing, visible in the prelaunch photograph.
    L.lathe(tower,red_dark,[(0,23.5),(.55,23.7),(.76,24.15),(.68,24.7),(.35,25.0),(0,25.18)],16,xy=(6.14,-1.4))
    L.beam(tower,red_dark,(6.45,-1.4,23.3),(6.14,-1.4,23.6),.27)
    for y in (-1.2,0,1.2):
        L.tube(tower,rubber,(9.48,y,DECK),(9.48,y,25.85),.076,8)
    for x,y in [(6.55,-1.72),(10.0,1.72)]:
        L.tube(tower,red,(x,y,25.8),(x,y,28.0),.06,8)
        L.cylinder(tower,silver,.12,27.83,28.02,8,xy=(x,y))
    # Tapered boom with folded hose line and connector at Agena upper section.
    start,knee,end=Vector(HINGE),Vector((1.52,0,22.4)),Vector(TIP)
    def boom_corner(t,sx,sy):
        if t<=.8:
            p=start.lerp(knee,t/.8)
        else:
            p=knee.lerp(end,(t-.8)/.2)
        return p+Vector((sx*(.30-.12*t),sy*(.31-.13*t),0))
    for sx,sy in signs:
        for u,v in ((0,.8),(.8,1)):
            L.beam(arm,red,boom_corner(u,sx,sy),boom_corner(v,sx,sy),.115)
    for i in range(10):
        u,v=i/10,(i+1)/10
        for j,(sx,sy) in enumerate(signs):
            nx,ny=signs[(j+1)%4]
            L.beam(arm,red_dark,boom_corner(u,sx,sy),boom_corner(u,nx,ny),.072)
            L.beam(arm,red,boom_corner(u,sx,sy),boom_corner(v,nx,ny),.072)
    for y in (-.20,.20):
        points=[(HINGE[0]-.03,y,HINGE[2]),(knee.x,y,knee.z),(TIP[0]+.02,y,TIP[2])]
        for a,b in zip(points,points[1:]):
            L.tube(arm,rubber,a,b,.045,8)
    L.plate(arm,red_dark,(1.36,0,26.0),(.35,.48,.45))
    L.plate(arm,silver,(1.00,0,26.0),(.36,.34,.22))
    for y in (-.16,.16):
        points=[(1.36,y,26.65),(1.04,y,26.35),(.89,y,26.08)]
        for a,b in zip(points,points[1:]):
            L.tube(arm,rubber,a,b,.035,8)

    # Parked service gantry, shown dark and partly clad in Mariner prelaunch photo.
    # Geometry and travel direction are estimates because the picture crops it.
    mx,my=-22,-12
    z0=GRADE+.6
    zs=[z0,-5,1,7,13,19,25,31.0]
    L.tower(mst,mst_frame,(mx,my),(10.2,9.6),zs,.34)
    # Dark cladding on back and side, horizontal structural bands; work face open.
    for zlo,zhi in zip(zs[1:-1],zs[2:]):
        box(mst,mst_dark,mx-5.35,mx+5.35,my-4.95,my-4.76,zlo+.13,zhi-.16)
        box(mst,mst_dark,mx-5.36,mx-5.16,my-4.75,my+4.75,zlo+.13,zhi-.16)
        box(mst,mst_frame,mx-5.48,mx+5.48,my-5.05,my-4.72,zhi-.20,zhi+.04)
        box(mst,mst_frame,mx-5.45,mx-5.11,my-4.75,my+4.95,zhi-.20,zhi+.04)
        box(mst,grating,mx-5.05,mx+5.05,my-4.7,my-2.8,zlo-.14,zlo)
    box(mst,mst_dark,mx-5.55,mx+5.55,my-5.15,my+5.15,31,31.35)
    ladder(mst,mst_frame,mx-4.6,my-2.95,z0,31)
    for x in (mx-5.1,mx+5.1):
        for y in (my-4.8,my+4.8):
            box(mst,mst_frame,x-.65,x+.65,y-.65,y+.65,GRADE+.20,z0+.55)
            L.tube(mst,steel,(x,y-.35,GRADE+.34),(x,y+.35,GRADE+.34),.28,12)
    for y in (my-4.8,my+4.8):
        box(civil,concrete,-35,5,y-.55,y+.55,GRADE,GRADE+.12)
        box(civil,steel,-35,5,y-.07,y+.07,GRADE+.12,GRADE+.20)
    # Apron and small utility housings kept local to the pad.
    box(civil,paving,-30,38,8.3,15.5,GRADE,GRADE+.12)
    box(civil,paving,-30,38,-23,-20,GRADE,GRADE+.12)
    for x,y in [(12,-6),(-8,-6),(11,6)]:
        box(deck,steel_lit,x-.65,x+.65,y-.48,y+.48,DECK,DECK+1.05)
    for x,y in [(15,-7),(-13,9)]:
        L.tube(civil,steel_lit,(x,y,GRADE),(x,y,GRADE+6),.08,8)
        L.plate(civil,silver,(x,y,GRADE+6),(.55,.30,.23))
    L.export(OUT,asset='Cape Canaveral Launch Complex 12 (Mariner 4, 1964)',
             references=['https://science.nasa.gov/resource/launch-of-mariner-4-spacecraft-in-1964/',
                         'https://science.nasa.gov/mission/mariner-4/',
                         'https://ntrs.nasa.gov/api/citations/19660026657/downloads/19660026657.pdf',
                         'User-provided LC-12 photo montage (lc12.jpg), upper panels 1-3 and 5, lower panels 1-4'],
             reference_dimensions_m={'rocket_reference_height':30.5,'runtime_ground_y':GRADE,
                 'launch_deck_y':DECK,'tower_center_offset_x':8.3,'tower_top_y':28.02,
                 'tower_base_width':4.8,'tower_middle_width':3.9,'tower_head_platform_width':5.25,
                 'flame_portal_width':8.5,'boom_hinge_height':HINGE[2],'boom_tip_height':TIP[2],
                 'mst_roof_y':31.35},
             articulation={'service_arm_0':{'axis':[0,0,-1],'deployed_deg':0,'retracted_deg':RETRACT},
                 'mst':{'state':'parked','motion':'translation; travel direction and stroke unverified'},
                 **{f'support_arm_{i}':{'motion':'outward horizontal slide','stroke_m':.48} for i in range(4)}},
             notes=('All pad dimensions are photographic estimates scaled to the existing 30.5 m Atlas-Agena D. '
                    'Red-orange tower/boom, dark gray steel, large open flame portal, concrete ramp and dark parked MST '
                    'are photograph-based. Exact steel sections, ladder/platform count, hidden pipes, launch support '
                    'mechanism, throat/deflector interior, boom hinge and retract angle, MST size/cladding/parking/rails, '
                    'rear facade and apron are inferred. Tower +X and portal glTF -Z. '
                    'No below-grade foundation. No external meshes or textures.'),
             orientation='Tower +X, flame outlet glTF -Z; actual geographic bearing unverified')


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return list(set(bpy.context.scene.objects)-before)


def geometry(objects):
    points,faces=[],[]
    for o in objects:
        if o.type!='MESH': continue
        o.data.calc_loop_triangles()
        faces.extend(tuple(i+len(points) for i in t.vertices) for t in o.data.loop_triangles)
        points.extend(o.matrix_world@v.co for v in o.data.vertices)
    return points,faces


def tree(data):
    return BVHTree.FromPolygons(*data,all_triangles=True)


def section(data,z):
    points,faces=data
    lines=[]
    for face in faces:
        verts=[points[i] for i in face]
        hit=[a.lerp(b,(z-a.z)/(b.z-a.z)) for a,b in zip(verts,verts[1:]+verts[:1])
             if min(a.z,b.z)<=z<max(a.z,b.z)]
        if len(hit)==2:
            lines.append([[round(v.x,4),round(v.y,4)] for v in hit])
    return lines


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    L.reset()
    pad=load(OUT)
    rocket=load(ROCKET)
    pg,rg=geometry(pad),geometry(rocket)
    print('GROUND',min(v.z for v in pg[0]),'ATTACH',tuple(bpy.data.objects['attach_vehicle'].matrix_world.translation))
    print('ROCKET_HEIGHT',max(v.z for v in rg[0]))
    heights=[-8,-2.2,-.12,.001,.5,2,4.8,8,15,19.2,22.6,25.8,26,26.3,28]
    (folder/'sections.json').write_text(json.dumps({str(z):{'pad':section(pg,z),'rocket':section(rg,z)} for z in heights}))
    boom=bpy.data.objects['service_arm_0']
    print('HINGE',tuple(boom.matrix_world.translation))
    rt=tree(rg)
    roots=[o for o in rocket if o.parent not in rocket]
    initial=[o.location.copy() for o in roots]
    shoes=[bpy.data.objects[f'support_arm_{i}'] for i in range(4)]
    shoe_initial=[o.location.copy() for o in shoes]
    # Contact is flush beneath the skirt at z=0; report actual triangle contact counts.
    print('INITIAL_INTERSECTIONS',len(tree(pg).overlap(rt)))
    for o in pad:
        if o.type=='MESH':
            count=len(tree(geometry([o])).overlap(rt))
            if count:
                print('CONTACT',o.name,count)
                assert o.name.startswith('support_arm_'), o.name
    for i in range(4):
        a=pi/4+i*pi/2
        test=Vector((1.385*cos(a),1.385*sin(a),-.001))
        hit,_,_,_=rt.ray_cast(test,Vector((0,0,1)),.01)
        assert hit is not None and abs(hit.z)<1e-5, f'Support contact {i}'
    raised=tree(([v+Vector((0,0,.001)) for v in rg[0]],rg[1]))
    assert not tree(pg).overlap(raised), 'Assembled geometry penetrates rocket above contact plane'
    boom_rest=boom.matrix_world.copy()
    pivot=boom_rest.translation
    for i in range(11):
        boom.matrix_world=Matrix.Translation(pivot) @ Matrix.Rotation(radians(RETRACT*i/10),4,"Y") @ Matrix.Translation(-pivot) @ boom_rest
        bpy.context.view_layer.update()
        print('BOOM_POSE',i,'ROCKET_INTERSECTIONS',len(tree(geometry(boom.children_recursive)).overlap(rt)))
    for i,shoe in enumerate(shoes):
        a=pi/4+i*pi/2
        shoe.location=shoe_initial[i]+Vector((.48*cos(a),.48*sin(a),0))
    for lift in (.001,.1,1,3,5,10,20,30,40,50):
        for o,at in zip(roots,initial): o.location=at+Vector((0,0,lift))
        bpy.context.view_layer.update()
        count=len(tree(geometry(pad)).overlap(tree(geometry(rocket))))
        print('LIFT',lift,'INTERSECTIONS',count)
        assert count==0, f'Lift collision at {lift}'
    boom.matrix_world=boom_rest
    for o,at in zip(roots,initial): o.location=at
    for shoe,at in zip(shoes,shoe_initial): shoe.location=at
    bpy.context.view_layer.update()
    bpy.context.scene.view_settings.exposure=0.7
    L.render4(folder,{'photo_left':((5,1,9),(32,95,-3),47),
                      'photo_right':((2,0,9),(-16,-95,-2),47),
                      'oblique':((0,-2,8),(-48,85,53),61),
                      'top':((1,-4,0),(0,0,95),78),
                      'mount':((0,0,-.9),(-8,20,8),10)},pixels=720,samples=6)


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if not args or args[0]=='build':
        build()
    if args and args[0]=='review':
        review(Path(args[1]))


