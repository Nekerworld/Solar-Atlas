"""2018 SLC-37B Delta IV Heavy launch complex, in metres. Rebuild or --review-only --review DIR."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import _lib as L

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / 'frontend/public/assets/models/chronicle'
OUT = ASSETS / 'ground/cape_slc37_delta4.glb'
VEHICLE = ASSETS / 'library/delta_iv_heavy/delta_iv_heavy.glb'
GRADE, FLOOR = -9.0, -12.0
PARK = -91.44
MST_HEIGHT = 100.584
HIB = [(15.0, -1.8, 29.0), (15.0, -1.8, 47.5), (15.0, -1.8, 59.0)]


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def rails(n, m, a, b, count):
    a, b = Vector(a), Vector(b)
    for h in (.48, 1.0):
        L.beam(n, m, a+Vector((0,0,h)), b+Vector((0,0,h)), .06)
    for i in range(count+1):
        p = a.lerp(b, i/count)
        L.beam(n, m, p, p+Vector((0,0,1)), .06)


def taper_lattice(n, m, center, levels, widths, chord, brace, single_top=0):
    x,y = center
    sign = [(1,1),(-1,1),(-1,-1),(1,-1)]
    corners = [[Vector((x+i*w/2,y+j*w/2,z)) for i,j in sign] for z,w in zip(levels,widths)]
    for bay, (lower, upper) in enumerate(zip(corners, corners[1:])):
        for j in range(4):
            k = (j+1)%4
            L.beam(n,m,lower[j],upper[j],chord)
            L.beam(n,m,lower[j],lower[k],brace)
            shift = (lower[k]-lower[j]).cross(Vector((0,0,1))).normalized()*brace*.55
            if bay < len(levels)-1-single_top or bay%2==0:
                L.beam(n,m,lower[j]+shift,upper[k]+shift,brace)
            if bay < len(levels)-1-single_top or bay%2==1:
                L.beam(n,m,lower[k]-shift,upper[j]-shift,brace)
    for j in range(4):
        L.beam(n,m,corners[-1][j],corners[-1][(j+1)%4],brace)


def lettering(n, m, words, x, y, z, size):
    curve = bpy.data.curves.new('lettering', 'FONT')
    curve.body, curve.align_x, curve.size, curve.resolution_u = words, 'CENTER', size, 4
    obj = bpy.data.objects.new('lettering', curve)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    # On +X facing wall: local letter X maps to +Y, text up to Z.
    obj = bpy.context.object
    L.mesh(n,m,[(x,y+v.co.x,z+v.co.y) for v in obj.data.vertices],[tuple(p.vertices) for p in obj.data.polygons])
    bpy.data.objects.remove(obj,do_unlink=True)


def build():
    L.reset()
    concrete = L.pbr('concrete','96958D',0,.9)
    earth = L.pbr('graded_sand','777365',0,.95)
    grass = L.pbr('grass','66704E',0,.95)
    road = L.pbr('asphalt','505354',0,.91)
    refractory = L.pbr('refractory','777775',0,.92)
    dark = L.pbr('painted_steel','565B5B',.43,.65)
    steel = L.pbr('galvanized','858C89',.62,.56)
    rail = L.pbr('guardrail','A2A5A0',.48,.55)
    machinery = L.pbr('equipment','434B4C',.42,.64)
    panel = L.pbr('off_white_panels','DFE1DE',.13,.66)
    panel2 = L.pbr('panel_seams','B6BFC0',.22,.65)
    white = L.pbr('insulated_tank','D5D4CD',.15,.61)
    yellow = L.pbr('safety_yellow','BCA052',.22,.56)
    blue = L.pbr('ula_blue','253951',0,.55)
    red = L.pbr('flag_red','A95B59',0,.65)

    site = L.node('site')
    L.node('attach_vehicle')
    # Closed near-field terrain to trench floor. Open duct from the table towards -Y.
    box(site,grass,-109, -17,-50,48,FLOOR,GRADE)
    box(site,grass,17,65,-50,48,FLOOR,GRADE)
    box(site,earth,-17,17,9,48,FLOOR,GRADE)
    box(site,earth,-17,-7,-50,9,FLOOR,GRADE)
    box(site,earth,7,17,-50,9,FLOOR,GRADE)
    box(site,refractory,-7,7,-45,9,FLOOR,FLOOR+.35)
    box(site,earth,-7,7,-50,-45,FLOOR,GRADE)
    for x0,x1 in [(-7.0,-6.65),(6.65,7.0)]:
        box(site,refractory,x0,x1,-45,9,FLOOR+.35,GRADE+.6)
    # Reinforced launch apron and two rail beds. Leave the exhaust opening uncovered.
    box(site,concrete,-34,-7,-20,24,GRADE,GRADE+.32)
    box(site,concrete,7,34,-20,24,GRADE,GRADE+.32)
    box(site,concrete,-7,7,9,24,GRADE,GRADE+.32)
    for y in [-14.8,14.8]:
        box(site,concrete,-109,14,y-1.35,y+1.35,GRADE,GRADE+.62)
        box(site,steel,-109,14,y-.09,y+.09,GRADE+.62,GRADE+.84)
        for x in range(-108,14,8):
            box(site,dark,x-.25,x+.25,y-.7,y+.7,GRADE+.60,GRADE+.68)
    # Access roadway and markings leading to the pad from +Y.
    box(site,road,-5,5,24,48,GRADE,GRADE+.05)
    for y in range(26,47,4):
        box(site,panel,-.09,.09,y,y+2.0,GRADE+.05,GRADE+.064)
    box(site,road,34,62,-5,3,GRADE,GRADE+.05)
    box(site,concrete,38,57,-29,-11,GRADE,GRADE+.16)

    table = L.node('launch_table')
    # Elevated open launch table. Three seats match the existing rocket's diagonal core axes.
    for x in [-7.9,7.9]:
        box(table,concrete,x-1.05,x+1.05,-8,8,GRADE+.32,-4.0)
        box(table,dark,x-1.15,x+1.15,-8.3,8.3,-4,-2.25)
    for y in [-8,8]:
        box(table,dark,-8.8,8.8,y-1.0,y+1.0,-4,-1.5)
    d = Vector((1,1,0)).normalized()
    p = Vector((-1,1,0)).normalized()
    # Load-bearing side girders outside all three nozzle bores.
    for side in [-1,1]:
        start = -8.1*d+side*2.5*p
        end = 8.1*d+side*2.5*p
        L.beam(table,dark,(*start.xy,-1.35),(*end.xy,-1.35),.72,1.9)
        for u in [-7.2,-2.47,2.47,7.2]:
            q=u*d+side*2.5*p
            L.beam(table,dark,(*q.xy,-2.35),(9.0*(1 if q.x>0 else -1),q.y,-3.8),.55)
    for x,y in [(0,0),(3.497,3.497),(-3.497,-3.497)]:
        # Engine passage is open, with a mechanical ring around each core.
        L.lathe(table,steel,[(2.40,-1.7),(2.40,-.19),(2.44,-.015),(1.91,-.015),(1.91,-1.7),(2.40,-1.7)],24,(x,y))
        for a in [math.pi/2,3*math.pi/2]:
            # Small radial support shoe fits inside the core skirt radius.
            q=Vector((x,y,0))+p*(2.15 if a<math.pi else -2.15)
            L.plate(table,steel,(q.x,q.y,-.10),(.65,.68,.17),math.pi/4)
    # Perimeter walkways, equipment cabinets, and water distribution manifold.
    for y in [-8.8,8.8]:
        box(table,steel,-9.2,9.2,y-.5,y+.5,-1.5,-1.25)
        rails(table,rail,(-9.2,y,-1.25),(9.2,y,-1.25),8)
    for x in [-9.2,9.2]:
        box(table,steel,x-.45,x+.45,-8.8,8.8,-1.5,-1.25)
        rails(table,rail,(x,-8.8,-1.25),(x,8.8,-1.25),8)
        L.tube(table,steel,(x,-8,-3.7),(x,8,-3.7),.34,10)
        for y in [-6,0,6]:
            L.tube(table,steel,(x,y,-3.7),(x*.85,y,-1.8),.18,8)
    for x,y in [(11,-7),(-11,7),(11,7)]:
        L.plate(site,machinery,(x,y,GRADE+1.4),(2.4,1.9,2.1))
        L.plate(site,panel2,(x,y,GRADE+2.52),(2.5,2,.13))

    tower = L.node('tower',(23,-11,GRADE+.32))
    levels = [GRADE+.32+i*(73.15/13) for i in range(14)]
    widths = [17,17,17,17,16.5,16.5,16,16,15,15,14,14,13.5,13.5]
    taper_lattice(tower,dark,(23,-11),levels,widths,.56,.23)
    for i,z in enumerate(levels[:-1]):
        w=widths[i]
        box(tower,steel,23-w/2,23+w/2,-11-w/2,-11+w/2,z,z+.20)
        # Exposed front/side platforms and muted protective siding on two rear faces.
        if i in [2,4,6,8,10,12]:
            box(tower,machinery,23+w/2-.5,23+w/2+.15,-11-w/2+1,-11+w/2-1,z+.25,z+3.8)
            box(tower,steel,23-w/2-.8,23+w/2+.8,-11+w/2,-11+w/2+1.4,z,z+.24)
            rails(tower,rail,(23-w/2,-11+w/2+1.35,z+.24),(23+w/2,-11+w/2+1.35,z+.24),4)
        if i in [1,2,3,5,6,8,9,10]:
            box(tower,panel2,23-w/2+.5,23-w/2+4,-11-w/2-.12,-11-w/2+.08,z+.35,levels[i+1]-.5)
        if i in [3,5,7,9,11]:
            box(tower,machinery,23-w/2+.7,23-w/2+3.7,-10-1,-10+1,z+.2,z+1.8)
    for x,y,r in [(26,-13,.42),(27,-12,.3),(25,-13,.25)]:
        L.tube(tower,steel,(x,y,GRADE+.5),(x,y,46),r,10)
    for i in range(12):
        z=levels[i]+.32
        L.beam(tower,steel,(23,-14,z),(25,-7,levels[i+1]+.25),.26,.6)
    # The three pivots are on the outside of the northeast corner of the FUT.
    for i,(hx,hy,hz) in enumerate(HIB):
        a = L.node(f'service_arm_{i}',(hx,hy,hz),tower)
        L.cylinder(tower,steel,.55,hz-.55,hz+.55,16,(hx,hy))
        L.beam(tower,dark,(hx,hy,hz),(18,-5,hz),.85)
        tip = Vector((2.73,-.45,hz+(2.7 if i==2 else 0)))
        start = Vector((hx,hy,hz))
        direction=(tip-start).normalized()
        side=Vector((-direction.y,direction.x,0)).normalized()
        depth=[1.85,1.45,1.1][i]
        width=[1.65,1.4,1.1][i]
        for s in [-1,1]:
            shift=side*s*width/2
            L.truss(a,steel,start+shift,tip+shift,Vector((0,0,depth)),5,.21)
        L.beam(a,dark,start+Vector((0,0,.12)),tip+Vector((0,0,.12)),width,.16)
        for k in range(1,6):
            p0=start.lerp(tip,k/6)
            L.beam(a,dark,p0-side*width/2,p0+side*width/2,.16)
            L.beam(a,rail,p0+side*width/2+Vector((0,0,depth)),p0-side*width/2+Vector((0,0,depth)),.12)
        for s in [-1,1]:
            shift=side*s*.35+Vector((0,0,.52))
            L.tube(a,machinery,start+shift,tip+shift,.18 if i<2 else .23,8)
        # Interface face approaches the rocket skin with a small tolerance.
        L.plate(a,steel,(tip.x-.03,tip.y,tip.z+.56),(.20,.72,.85))
        L.plate(a,machinery,(tip.x-.05,tip.y,tip.z+1.03),(.30,.6,.27))

    mst = L.node('mst',(PARK,0,GRADE+.84))
    def mb(m,x0,x1,y0,y1,z0,z1):
        box(mst,m,PARK+x0,PARK+x1,y0,y1,z0,z1)
    base=GRADE+.84
    roof=GRADE+MST_HEIGHT
    # Bogies, tall side frames, open access face and chamfered roof enclosure.
    for y in [-14.8,14.8]:
        mb(dark,-13.2,13.2,y-1.25,y+1.25,base,base+2.15)
        for x in [-11,-7,7,11]:
            mb(machinery,x-1.35,x+1.35,y-.95,y+.95,base-.13,base+1.35)
        for x in [-12,12]:
            L.beam(mst,steel,(PARK+x,y,base+2),(PARK+x,y,roof-3),.78)
        zs=[base+2]+[base+2+i*7.2 for i in range(1,13)]+[roof-3]
        for x1,x2 in [(-12,0),(0,12)]:
            for z0,z1 in zip(zs,zs[1:]):
                L.beam(mst,steel,(PARK+x1,y,z0),(PARK+x2,y,z0),.35)
                if z0<55:
                    L.beam(mst,steel,(PARK+x1,y,z0),(PARK+x2,y,z1),.25)
                    L.beam(mst,steel,(PARK+x2,y,z0),(PARK+x1,y,z1),.25)
        # Long continuous white metal side skin, with lower open steel legs.
        sy=1 if y>0 else -1
        outer=sy*15.3
        mb(panel,-12.7,12.7,min(outer,outer+sy*.23),max(outer,outer+sy*.23),2,roof-4)
        for z in range(12,88,10):
            mb(panel2,-12.65,12.65,min(outer+sy*.25,outer+sy*.28),max(outer+sy*.25,outer+sy*.28),z,z+.055)
        # Rear corners have narrow contrasting elevator/service shafts.
        mb(panel2,-14,-12.7,y-1.1,y+1.1,base+2,roof-5)
    mb(panel,-13.4,-12.95,-15.3,15.3,base+6,roof-4)
    # On-pad face (+X) has an open hoistway, cladding flanks, and upper blank panel.
    for s in [-1,1]:
        lo,hi=sorted((s*5.0,s*15.2))
        mb(panel,12.7,13.08,lo,hi,44,roof-4)
        outer_lo,outer_hi=sorted((s*13.2,s*15.2))
        mb(panel2,12.7,13.08,outer_lo,outer_hi,17,44)
        for z in range(0,42,7):
            L.beam(mst,steel,(PARK+12.2,s*7.3,z),(PARK+12.2,s*14.8,z),.34)
            L.beam(mst,steel,(PARK+12.2,s*7.3,z),(PARK+12.2,s*14.8,z+7),.30)
        L.beam(mst,steel,(PARK+12.2,s*7.3,0.5),(PARK+12.2,s*7.3,44),.5)
        L.beam(mst,steel,(PARK+12.2,s*10.6,base+3),(PARK+12.2,s*10.6,0.5),.5)
        L.beam(mst,steel,(PARK+12.2,s*10.6,0.5),(PARK+12.2,s*7.3,0.5),.5)
        for z in range(48,89,10):
            mb(panel2,13.09,13.12,lo,hi,z,z+.06)
        base_lo,base_hi=sorted((s*10.6,s*15.2))
        mb(steel,12.1,13.0,base_lo,base_hi,base+3,base+4.0)
        for x in [-10,11]:
            L.beam(mst,dark,(PARK+x,s*13.1,base+2),(PARK+x,s*13.1,roof-5),.6)
        # Steel service decks retracted to side walls, no obstruction of the hoistway.
        for z in [1,8,15,22,29,36,44,51,58,65,72,79]:
            lo,hi=sorted((s*9.2,s*14.0))
            mb(steel,-11.8,12.1,lo,hi,z,z+.23)
            rails(mst,rail,(PARK-11.8,s*9.2,z+.25),(PARK+12.1,s*9.2,z+.25),3)
    mb(panel,12.7,13.08,-5.0,5.0,73,roof-4)
    # Chamfered top (upper panel corners bevel inward rather than flat block).
    bottom=[(PARK+x,y,roof-4) for x,y in [(-13.4,-15.3),(13.08,-15.3),(13.08,15.3),(-13.4,15.3)]]
    top=[(PARK+x,y,roof) for x,y in [(-11.6,-13.6),(11.2,-13.6),(11.2,13.6),(-11.6,13.6)]]
    L.mesh(mst,panel,bottom+top,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)])
    for y in [-10,10]:
        L.beam(mst,dark,(PARK-11,y,roof-7),(PARK+11,y,roof-7),.7)
    L.beam(mst,steel,(PARK,-10,roof-7),(PARK,10,roof-7),1.1)
    lettering(mst,blue,'ULA',PARK+13.10,4.2,81.0,3.0)
    # Small flag assembled directly from colored planes; no external textures.
    for j in range(13):
        z=82.0+j*.22
        mb(red if j%2==0 else white,13.09,13.12,-10.5,-5.4,z,z+.22)
    mb(blue,13.125,13.16,-10.5,-8.45,83.32,84.86)

    # Two tall, tapering lattice lightning protection masts.
    for i,(x,y) in enumerate([(35,-32),(-36,32)]):
        mast=L.node(f'lightning_tower_{i}',(x,y,GRADE))
        box(mast,concrete,x-5.9,x+5.9,y-5.9,y+5.9,GRADE,GRADE+.6)
        zs=[GRADE+.6+j*(119.52/16) for j in range(17)]
        ws=[10.8*(1-j/16)**1.25+.65 for j in range(17)]
        taper_lattice(mast,steel,(x,y),zs,ws,.22,.10,single_top=8)
        L.cylinder(mast,steel,.09,zs[-1],zs[-1]+1.8,8,(x,y))
    # Cryogenic spherical tank with supporting legs, equator catwalk and feed piping.
    tank=L.node('propellant_tank',(48,-20,GRADE+.16))
    cx,cy=48,-20
    radius,cz=6.7,GRADE+8.9
    profile=[(radius*math.sin(math.pi*i/16),cz-radius*math.cos(math.pi*i/16)) for i in range(17)]
    L.lathe(tank,white,profile,24,(cx,cy))
    for i in range(6):
        a=i*math.tau/6
        x,y=cx+4.65*math.cos(a),cy+4.65*math.sin(a)
        L.beam(tank,steel,(x,y,GRADE+.16),(x,y,cz-3.8),.39)
    L.lathe(tank,steel,[(6.72,cz-.12),(7.12,cz-.12),(7.12,cz+.03),(6.72,cz+.03)],24,(cx,cy))
    L.tube(tank,steel,(cx,cy,cz-radius),(cx,cy,GRADE+.45),.31,10)
    L.tube(site,steel,(cx,cy,GRADE+.45),(30,cy,GRADE+.45),.30,10)
    L.tube(site,steel,(30,cy,GRADE+.45),(30,-10,GRADE+.45),.30,10)
    for x,y in [(39,4),(42,4),(45,4)]:
        L.plate(site,machinery,(x,y,GRADE+1.2),(2.1,2.1,2.0))

    refs=[
        'https://www.ulalaunch.com/docs/default-source/rockets/delta-iv-user%27s-guide.pdf',
        'https://www.ulalaunch.com/missions/archived-launched/delta-iv-parker-solar-probe',
        'https://spaceflightnow.com/2020/09/30/mobile-gantry-wheeled-away-from-delta-4-heavy-rocket-at-cape-canaveral/',
        'https://spaceflightnow.com/2016/12/07/photos-launch-pad-gantry-retracted-from-delta-4-rocket/',
        'https://spaceflightnow.com/news/0003/03slc37bmst/index.html',
    ]
    L.export(OUT,asset='Cape Canaveral SLC-37B, Delta IV Heavy (Parker Solar Probe, 2018)',references=refs,
             reference_dimensions_m={'vehicle_height':72.0,'mst_height':MST_HEIGHT,'mst_travel':91.44,'fut_height':73.15,'lightning_tower_height_approx':121.92,
                                     'surrounding_grade_y':GRADE,'ground_y':FLOOR,'launch_mount_seat_y':-.015,'arm_hinge_y':[h[2] for h in HIB]},
             articulation={'mst':{'axis':[1,0,0],'parked_m':0,'service_m':91.44,'default':'parked'},
                           **{f'service_arm_{i}':{'axis':[0,1,0],'connected_deg':0,'retracted_deg':-90,'default':'connected'} for i in range(3)}},
             notes=['User supplied five-view SLC-37 photo montage used for visible relative dimensions and cladding. ULA 2013 guide section 7.1.4 specifies three arms and FUT height; MST rollback and height from published reports.',
                    'ESTIMATED: site limits, grade/trench depths and duct cross-section, launch table structure and support seats aligned to the supplied baked GLB, FUT width/taper, platform and hinge heights, swing angles and interface detail, MST width/depth, roof corner geometry, cladding/opening extent, bogies and retracted work platforms, mast locations and taper, tank dimensions and piping, lettering/flag placement and material colors. Wiring, fine stairs, cable stays and underground hardware simplified or omitted.',
                    'Coordinates: +X toward FUT (southwest approximation), -X toward MST northeast park. +Y GLTF up; ground plane at -12 m, surrounding grade -9 m, trench floor -11.65 m. MST default parked; all three arms connected. Move MST only after arms withdrawn and platforms clear. Attach vehicle at origin without scaling.'],
             reference_photo='User-provided SLC-37B photo collage, 2018 Parker launch and contextual site photographs',
             ground_y=FLOOR)


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return list(set(bpy.context.scene.objects)-before)


def geometry(objects):
    vertices,faces=[],[]
    for o in objects:
        if o.type!='MESH':
            continue
        o.data.calc_loop_triangles()
        faces.extend(tuple(i+len(vertices) for i in t.vertices) for t in o.data.loop_triangles)
        vertices.extend(o.matrix_world @ v.co for v in o.data.vertices)
    return vertices,faces


def bvh(objects):
    v,f=geometry(objects)
    return BVHTree.FromPolygons(v,f,all_triangles=True)


def section(objects,z):
    v,f=geometry(objects)
    segments=[]
    for face in f:
        a,b,c=(v[i] for i in face)
        pts=[]
        for p,q in [(a,b),(b,c),(c,a)]:
            if min(p.z,q.z)<z<=max(p.z,q.z):
                r=p.lerp(q,(z-p.z)/(q.z-p.z))
                pts.append([round(r.x,4),round(r.y,4)])
        if len(pts)==2:
            segments.append(pts)
    return segments


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    L.reset()
    pad=load(OUT)
    vehicle=load(VEHICLE)
    verts,_=geometry(pad)
    print('PAD BOUNDS',[(round(min(v[i] for v in verts),3),round(max(v[i] for v in verts),3)) for i in range(3)])
    print('ATTACH',tuple(bpy.data.objects['attach_vehicle'].matrix_world.translation))
    sections={}
    for z in [-.13,.01,1,15,29.2,30.8,41,47.8,48.9,59.5,62.2,68,72]:
        sections[str(z)]={'pad':section(pad,z),'vehicle':section(vehicle,z)}
    (folder/'sections.json').write_text(json.dumps(sections),encoding='utf8')
    print('SECTIONS',list(sections))
    arms=[bpy.data.objects[f'service_arm_{i}'] for i in range(3)]
    original=[o.rotation_euler.copy() for o in arms]
    roots=[o for o in vehicle if o.parent not in vehicle]
    positions=[o.location.copy() for o in roots]
    def pose(angle,lift=0):
        for o,rest in zip(arms,original):
            o.rotation_euler=rest
            o.rotation_euler.z+=math.radians(angle)
        for o,pos in zip(roots,positions):
            o.location=pos+Vector((0,0,lift))
        bpy.context.view_layer.update()
    for angle in range(0,-91,-5):
        pose(angle)
        print('ARM SWEEP',angle,len(bvh(pad).overlap(bvh(vehicle))))
    for h in [.2,1,5,20,40,65,90]:
        pose(-90,h)
        print('LIFT',h,len(bvh(pad).overlap(bvh(vehicle))))
    pose(-90)
    mst=bpy.data.objects['mst']
    rest=mst.location.copy()
    moving=[mst,*mst.children_recursive]
    fixed=[o for o in pad if o not in moving and o.name!='site' and not o.name.startswith('site_')]
    fixed_tree=bvh(fixed)
    fixed_hits=[]
    for distance in [*range(92),91.44]:
        mst.location=rest+Vector((distance,0,0))
        bpy.context.view_layer.update()
        count=len(bvh(pad).overlap(bvh(vehicle)))
        fixed_count=len(bvh(moving).overlap(fixed_tree))
        if fixed_count:
            fixed_hits.append((distance,fixed_count))
        if count or distance in [0,15,30,45,60,75,91.44]:
            print('MST SWEEP',distance,count)
    print('MST FIXED STRUCTURE SWEEP',fixed_hits)
    mst.location=rest
    pose(0)
    L.render4(folder,views={
        'oblique':((-27,0,48),(165,95,50),157),
        'front':((-11,0,48),(180,0,4),154),
        'side':((-26,0,48),(0,180,0),190),
        'top':((-25,0,0),(0,0,220),191),
        'arms':((8,-1,33),(-48,100,-6),83),
        'mount':((0,0,0),(-22,30,14),30),
    },pixels=650,samples=5)
    pose(-90)
    L.render4(folder,views={'retracted':((8,-2,36),(-55,100,15),90)},pixels=650,samples=5)


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--review-only' not in args:
        build()
    if '--review' in args:
        review(Path(args[args.index('--review')+1]))
