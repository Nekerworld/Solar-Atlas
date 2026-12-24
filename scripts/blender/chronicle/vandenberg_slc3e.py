"""SLC-3E, 2018 InSight. Build and optionally reimport/review the paired Atlas V.
Blender -b --factory-startup --python-exit-code 3 --python vandenberg_slc3e.py -- <review_dir>
"""
import json
import sys
from math import cos, sin, pi, radians, hypot
from pathlib import Path

import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / 'ground/vandenberg_slc3e.glb'
VEHICLE = L.ASSETS / 'library/audit_fixes/atlas_v_401.glb'
GROUND, DECK = -10.0, -2.75
TRAVEL = 76.2
TOWER_X = 15.0
ARM_HEIGHTS = (35.0, 42.0, 49.0)
ARM_TIPS = (1.62, 1.61, 2.17)


def box(n, m, x0, x1, y0, y1, z0, z1):
    L.plate(n, m, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (x1-x0, y1-y0, z1-z0))


def rail(n, m, a, b, bays):
    a, b = Vector(a), Vector(b)
    for z in (.53, 1.05):
        L.beam(n, m, a+Vector((0,0,z)), b+Vector((0,0,z)), .065)
    for i in range(bays+1):
        p = a.lerp(b, i/bays)
        L.beam(n, m, p, p+Vector((0,0,1.05)), .09)


def hose(n, m, points, radius, steps=8):
    # Continuous tube, with shared rings and no capped joints.
    points = [Vector(p) for p in points]
    vertices = []
    for i, p in enumerate(points):
        tangent = points[min(i+1, len(points)-1)] - points[max(i-1, 0)]
        frame = tangent.to_track_quat('Z','Y')
        vertices.extend(p + frame @ Vector((radius*cos(2*pi*j/steps), radius*sin(2*pi*j/steps), 0)) for j in range(steps))
    faces = [(i*steps+j, i*steps+(j+1)%steps, (i+1)*steps+(j+1)%steps, (i+1)*steps+j)
             for i in range(len(points)-1) for j in range(steps)]
    L.mesh(n, m, vertices, faces, True)


def civil(root, concrete, facing, asphalt, dark, steel, safety):
    n = L.node('pad', parent=root)
    # LSB wall and deck surround an open throat and exhaust channel to -Y.
    for x0,x1,y0,y1 in [(-17,-3.2,-15,15),(3.2,22,-15,15),(-3.2,3.2,3.2,15),(-3.2,3.2,-15,-3.2)]:
        box(n, concrete, x0,x1,y0,y1,-4.2,DECK)
    for x0,x1 in [(-17,-4.2),(4.2,22)]:
        box(n, concrete,x0,x1,-15,15,GROUND,-4.2)
    box(n, concrete,-4.2,4.2,4.5,15,GROUND,-4.2)
    # Refractory deflector rises behind the throat and curves down toward portal.
    section = [(-15,GROUND), (4.5,GROUND), (4.5,-4.2), (3.4,-4.7), (2.2,-6.2),
               (.5,-7.8), (-1.5,-8.8), (-5,-9.4), (-15,-9.6)]
    k = len(section)
    L.mesh(n, facing, [(x,y,z) for x in (-4.19,4.19) for y,z in section],
           [tuple(range(k-1,-1,-1)),tuple(range(k,2*k))]+[(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)])
    for x in (-4.15,4.15):
        box(n,facing,x-.05,x+.05,-15,4.5,GROUND,-4.2)
    # Rail apron is raised to the same deck; its sidewalls reach runtime grade.
    box(n,concrete,-93,-17,-15,15,GROUND,DECK)
    for y in (-12,12):
        box(n,steel,-93,8,y-.11,y+.11,DECK,DECK+.19)
        for x in range(-91,8,4):
            box(n,dark,x-.17,x+.17,y-.42,y+.42,DECK,DECK+.08)
    for a,b in [((-16,-14.65,DECK),(-5,-14.65,DECK)),((5,-14.65,DECK),(21.6,-14.65,DECK)),
                ((21.65,-14.65,DECK),(21.65,14.65,DECK)),((-16,14.65,DECK),(21.6,14.65,DECK))]:
        rail(n,dark,a,b,6)
    # LSB lower external equipment doors and steel lintels.
    for x in (-14,-10,9,13,18):
        box(n,dark,x-1,x+1,-15.06,-15,-9.6,-6.55)
        box(n,steel,x-1.14,x+1.14,-15.12,-15.07,-6.55,-6.28)
    for side in (-1,1):
        box(n,concrete,-95,-93,side*14-1,side*14+1,GROUND,DECK+.24)
    # Short access ramp with solid retaining volume.
    wedge=[(22,GROUND),(37,GROUND),(37,GROUND+.12),(22,DECK)]
    L.mesh(n,asphalt,[(x,y,z) for y in (5,13) for x,z in wedge],[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)])
    rail(n,safety,(22,5,DECK),(37,5,GROUND+.12),6)


def mount(root, steel, dark, safety):
    n = L.node('launch_mount', (0,0,DECK),root)
    # Elevated square frame with clear central hole. Four support fingers end
    # at the vehicle base plane; exhaust passes between them.
    for x0,x1,y0,y1 in [(-5,-2.65,-5,5),(2.65,5,-5,5),(-2.65,2.65,-5,-2.65),(-2.65,2.65,2.65,5)]:
        box(n,steel,x0,x1,y0,y1,-1.3,-.85)
    for x in (-4.1,4.1):
        for y in (-4.1,4.1):
            L.beam(n,steel,(x,y,DECK),(x*.84,y*.84,-1.3),.6)
            L.beam(n,dark,(x,y,DECK),(x,-y,-1.3),.24)
    for i in range(4):
        a = pi/4 + i*pi/2
        def p(r,z): return (r*cos(a),r*sin(a),z)
        L.plate(n,steel,p(2.6,-.42),(1.7,.76,.72),a)
        L.plate(n,dark,p(1.93,-.07),(.52,.68,.13),a)
        L.beam(n,steel,p(3.9,-1.3),p(2.45,-.45),.4)
        L.plate(n,dark,p(3.35,-.63),(.6,.85,.45),a)
    for y in (-4.82,4.82):
        rail(n,dark,(-4.82,y,-.85),(4.82,y,-.85),5)
    # Equipment ladder and narrow access step, edge of raised launcher.
    for x in (-4.85,-4.35): L.beam(n,steel,(x,-4.7,DECK),(x,-4.7,-.85),.08)
    for i in range(7): L.beam(n,steel,(-4.85,-4.7,DECK+i*.29),(-4.35,-4.7,DECK+i*.29),.055)


def umbilical(root, steel, grating, safety, silver, dark, concrete, white):
    n = L.node('tower',(TOWER_X,0,DECK),root)
    levels = [DECK,2.0,6.0,10.0,14.0,18.0,22.0,26.0,30.0,34.0,38.0,42.0,46.0,50.0,54.0,58.0,63.0]
    def footprint(z):
        if z <= 18: return (5.6,4.65)
        if z < 26:
            t=(z-18)/8
            return (5.6-1.15*t,4.65-.65*t)
        return (4.45,4.0)
    def corners(z):
        x,y=footprint(z)
        return [(TOWER_X+i*x,j*y,z) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    for z,top in zip(levels,levels[1:]):
        lower,upper=corners(z),corners(top)
        for i in range(4):
            j=(i+1)%4
            L.beam(n,steel,lower[i],upper[i],.43 if z<26 else .32)
            L.beam(n,steel,lower[i],lower[j],.28)
            L.beam(n,steel,lower[i],upper[j],.19)
            # The second diagonal is slightly inset to avoid coincident faces.
            a,b=Vector(lower[j]),Vector(upper[i]); shift=Vector((TOWER_X-a.x,-a.y,0)).normalized()*.105
            L.beam(n,steel,a+shift,b+shift,.16)
        hx,hy=footprint(top)
        # Narrow access decks frame an open interior rather than a solid floor.
        for side in (-1,1):
            L.plate(n,grating,(TOWER_X,side*(hy-.72),top-.15),(hx*2-.36,1.08,.24))
            L.plate(n,grating,(TOWER_X+side*(hx-.72),0,top-.15),(1.08,hy*2-2.52,.24))
            L.beam(n,steel,(TOWER_X+side*footprint(z)[0],0,z),(TOWER_X+side*hx,0,top),.16)
        for side in (-1,1):
            rail(n,safety,(TOWER_X-hx+.22,side*(hy-.22),top),(TOWER_X+hx-.22,side*(hy-.22),top),2)
        # Alternating access stairs inside visible outer lattice.
        y=2.6 if int(top)%8<4 else -2.6
        for dy in (-.36,.36):
            L.beam(n,steel,(TOWER_X-2.8,y+dy,z+.15),(TOWER_X+2.8,y+dy,top-.16),.14)
        L.beam(n,safety,(TOWER_X-2.8,y-.46,z+1),(TOWER_X+2.8,y-.46,top+.69),.065)
        for side in (-1,1):
            rail(n,safety,(TOWER_X+side*(hx-.22),-hy+.23,top),(TOWER_X+side*(hx-.22),hy-.23,top),1)
    for a,b in zip(corners(63),corners(63)[1:]+corners(63)[:1]): L.beam(n,steel,a,b,.25)
    # Boxed lower utility room in the photo; tall pipe risers on the rear face.
    box(n,white,TOWER_X-5.25,TOWER_X+5.25,-4.3,4.3,DECK,2.0)
    for y in (-2.8,2.8): box(n,dark,TOWER_X+5.27,TOWER_X+5.31,y-.7,y+.7,DECK+.2,DECK+2.3)
    for i,r in enumerate((.27,.17,.14,.12)):
        y=-2.5+i*.8
        hose(n,silver,[(TOWER_X+4.1,y,2.1),(TOWER_X+4.1,y,18),(TOWER_X+3.4,y,26),(TOWER_X+3.4,y,57)],r)
    L.tube(n,steel,(TOWER_X+1.5,-1.5,63),(TOWER_X+1.5,-1.5,67.7),.11,8)
    # Three photographed articulated arms, in the linked pose, with draped lines.
    for i,(z,tip) in enumerate(zip(ARM_HEIGHTS,ARM_TIPS)):
        pivot=TOWER_X-footprint(z)[0]-1.2
        L.beam(n,steel,(pivot,0,z),(pivot+1.28,0,z),.38)
        a=L.node(f'service_arm_{i}', (pivot,0,z),n)
        end=tip+.12
        for side in (-1,1):
            y=side*.58
            L.truss(a,steel,(pivot,y,z-.37),(end,y,z-.37),(0,0,.74),3,.16)
        for x in (pivot-.03,(pivot+end)/2,end+.02):
            L.beam(a,steel,(x,-.58,z-.37),(x,.58,z-.37),.13)
            L.beam(a,steel,(x,-.58,z+.37),(x,.58,z+.37),.13)
        L.plate(a,grating,((pivot+end)/2,0,z-.24),(pivot-end,1.02,.1))
        # Fit only the connector to the vehicle's surface, keeping the truss clear.
        L.plate(a,dark,(tip+.12,0,z),(.20,.35,.38))
        for side in (-1,1):
            hose(a,silver,[(pivot,side*.4,z+1.25),(pivot-1.35,side*.55,z+.18),((pivot+end)/2,side*.65,z-1.0),(end+.3,side*.38,z-.15),(tip+.17,0,z)],.085)
        if i==2:
            hose(a,white,[(pivot+.05,0,z+6.0),(pivot-1.2,0,z+3.0),(pivot-3.0,0,z+1.25),(end+1.6,0,z+1.0),(end+.55,0,z+1.25),(tip+.31,0,z+2.4)],.19,12)


def mobile_tower(root, steel, cladding, grating, safety, dark, warm):
    n=L.node('mst',(-TRAVEL,0,DECK),root)
    x0,x1=-TRAVEL-14.5,-TRAVEL+7.8
    y0,y1=-11.3,11.3
    top=DECK+80.06
    # The rollaway face (+X) has a full-height centre opening so the
    # rocket and the fixed launch stand can pass through the tower safely.
    levels=[DECK+2.76]+[DECK+v*.3048 for v in (19.5,28.6,37,48.7,60.4,72,85,95.7,109.3,119.3,129.3,140,151.3,161.6,171.8,188.3,209.3,234.4)]
    for y in (y0,y1):
        for x in (x0,x1): L.beam(n,steel,(x,y,DECK+.32),(x,y,top),.7)
        box(n,cladding,x0,x1,y-.19,y+.19,DECK+4,top-.65)
        for z,t in zip(levels,levels[1:]):
            L.beam(n,steel,(x0,y,z),(x1,y,t),.32)
            L.beam(n,steel,(x0,y,z),(x1,y,z),.42)
        for k in range(12):
            z=DECK+4+k*6.2
            L.beam(n,steel,(x0,y+(.23 if y>0 else -.23),z),(x1,y+(.23 if y>0 else -.23),z),.12)
    box(n,cladding,x0-.19,x0+.19,y0,y1,DECK+4,top-.65)
    for ylo,yhi in ((y0,-5.45),(5.45,y1)):
        box(n,cladding,x1-.19,x1+.19,ylo,yhi,DECK+4,top-.65)
        for z in levels:
            box(n,grating,x0+.3,x1-.3,ylo+.15,yhi-.15,z-.18,z)
            L.beam(n,safety,(x0+.3,yhi if yhi<0 else ylo,z+.96),(x1-.3,yhi if yhi<0 else ylo,z+.96),.11)
            L.beam(n,steel,(x1+.22,ylo,z),(x1+.22,yhi,z),.15)
            L.plate(n,warm,(x1-.18,(yhi-.12 if yhi<0 else ylo+.12),z+.75),(.42,.36,.32))
            L.beam(n,steel,(x1-.25,yhi if yhi<0 else ylo,z),(x1-.25,yhi if yhi<0 else ylo,z+2.7),.19)
            L.beam(n,steel,(x1-.25,yhi if yhi<0 else ylo,z),(x0+.4,yhi if yhi<0 else ylo,z),.22)
    # Upper crane overhang and roof cover the opening only above the vehicle.
    box(n,cladding,x0-.35,x1+1.7,y0-.35,y1+.35,top-.65,top)
    box(n,cladding,x1-.15,x1+1.7,y0,y1,top-3.0,top-.65)
    for y in (-8,8): L.beam(n,steel,(x0,y,top-3.2),(x1+1.45,y,top-3.2),.65)
    for x in (x0+2.1,x1-1.8):
        for y in (-12,12):
            box(n,steel,x-1.9,x+1.9,y-.72,y+.72,DECK+.2,DECK+1.26)
            for dx in (-1.1,1.1):
                L.cylinder(n,dark,.53,0,.46,16,transform=Matrix.Translation((x+dx,y+.23,DECK+.722))@Matrix.Rotation(pi/2,4,'X'))
                L.beam(n,steel,(x+dx,y,DECK+1.0),(x+dx,y*.88,DECK+4),.55)


def utilities(root, silver, steel, dark, concrete):
    n=L.node('utilities',parent=root)
    # Horizontal corrugated exhaust/utility duct in foreground of wide photo.
    profile=[(1.48,0)]
    for i in range(25):
        t=.70*i
        profile.extend([(1.48,t+.06),(1.66,t+.16),(1.66,t+.39),(1.48,t+.55)])
    profile.append((1.48,17.5))
    L.lathe(n,steel,profile,12,caps=True,transform=Matrix.Translation((-16,-20,GROUND+1.68))@Matrix.Rotation(pi/2,4,'Y'))
    for x in (-14,-8,-2): box(n,concrete,x-.38,x+.38,-21.35,-18.65,GROUND,GROUND+.36)
    for x in (6,10,14):
        hose(n,silver,[(x,-19,GROUND+.9),(x,-15.8,GROUND+.9),(x,-15.4,GROUND+1.25),(x,-15.4,-4.4)],.24)
    for x,y in ((-18,-16),(22,-16),(22,16),(-45,-15),(-84,-15)):
        L.tube(n,steel,(x,y,GROUND),(x,y,GROUND+8),.12,8)
        L.beam(n,steel,(x,y,GROUND+8),(x,y+1,GROUND+8),.12)
        L.plate(n,dark,(x,y+1,GROUND+7.91),(.42,.65,.25))


def build():
    L.reset()
    steel=L.pbr('light_gray_steel','a7aeae',.32,.58)
    silver=L.pbr('silver_ducting','b9c0be',.48,.48)
    dark=L.pbr('dark_steel','454a49',.32,.67)
    grating=L.pbr('steel_deck','6b7170',.3,.72)
    safety=L.pbr('muted_yellow_rail','c4a34f',.23,.59)
    concrete=L.pbr('aged_concrete','8c8a80',.05,.87)
    facing=L.pbr('heat_stained_refractory','5e5850',.06,.86)
    asphalt=L.pbr('pavement','6c6a63',.02,.92)
    white=L.pbr('light_gray_siding','b3b4ad',.16,.65)
    clad=L.pbr('mst_gray_cladding','858985',.15,.71)
    warm=L.pbr('worklight_glass','e1c88b',.05,.35)
    warm.node_tree.nodes.get('Principled BSDF').inputs['Emission Color'].default_value=(.95,.42,.10,1)
    warm.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=2.5
    root=L.node('vandenberg_slc3e')
    L.node('attach_vehicle',parent=root)
    civil(root,concrete,facing,asphalt,dark,steel,safety)
    mount(root,steel,dark,safety)
    umbilical(root,steel,grating,safety,silver,dark,concrete,white)
    mobile_tower(root,steel,clad,grating,safety,dark,warm)
    utilities(root,silver,steel,dark,concrete)
    articulation={'mst':{'axis':[-1,0,0],'service_m':0,'parked_m':TRAVEL,'default_m':TRAVEL,'origin_reference':'parked','service_offset_from_file_m':[TRAVEL,0,0]}}
    for i in range(3): articulation[f'service_arm_{i}']={'axis':[0,1,0],'connected_deg':0,'retracted_deg':-90,'default_deg':0}
    L.export(OUT,asset='Vandenberg SLC-3E | InSight Atlas V 401, May 2018',references=[
        'https://www.ulalaunch.com/docs/default-source/rockets/atlasvusersguide2010.pdf#page=324',
        'https://www.ulalaunch.com/missions/missions-details/2008/03/13/ula-inaugural-atlas-v-west-coast-launch-a-success',
        'https://www.jpl.nasa.gov/news/press_kits/insight/launch/facts/',
        'https://science.nasa.gov/resource/insight-on-the-pad/',
        'User-supplied slc3e.jpg (left close view, right wide view)'],
        reference_dimensions_m={'actual_atlas_v_401_height':57.3,'atlas_v_401_glb_height':58.3,'tower_levels':16,'tower_top_estimate':63,'tower_base_width_depth_estimate':[11.2,9.3],'tower_upper_width_depth_estimate':[8.9,8.0],'arm_heights_estimate':list(ARM_HEIGHTS),'mst_levels':19,'mst_height_above_deck':80.06,'mst_travel_south':TRAVEL,'deck_y_estimate':DECK,'runtime_ground_y_estimate':GROUND},
        articulation=articulation,ground_y_m=GROUND,notes='Attach existing Atlas V 401 GLB at origin with booster_0 hidden as defined by the InSight mission. UT +X, MST parked -X (south per ULA), arm-connected prelaunch pose. Rotate arms to clear ascent. Exhaust portal -Blender Y (+glTF Z); geographical portal heading unverified.',
        estimated_or_simplified={'UT':'Estimate: bay heights, width/depth taper and steel/rail shades from supplied photo; rear risers, stairs, mast and unseen face details approximate.',
        'arms':'Estimate: three heights from supplied photo, hinge axes, extension geometry, exact connection and cable routing, retraction angles; hoses simplified and travel with arm.',
        'MST':'Estimate: depth, width, opening and cladding color from wide photo and service clearances; simplified platforms, stairs, crane and rail bogies. ULA guide provides height/levels and parked direction/distance.',
        'civil':'Estimate: LSB footprint and deck/ground elevation, open flame duct and deflector layout, steel launcher support shoes, corrugated duct dimensions/location, piping, lamp and door details. Hidden below-ground foundations omitted.',
        'needed_photos':'Daytime front/side/overhead views of UT and LSB; launch mount and flame trench portal close-up; MST parked front/back and rail layout; arm joints and parked retraction.'})


def load(path):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return list(set(bpy.context.scene.objects)-before)


def geometry(objects):
    verts,faces=[],[]
    for o in objects:
        if o.type!='MESH': continue
        o.data.calc_loop_triangles()
        faces.extend(tuple(i+len(verts) for i in t.vertices) for t in o.data.loop_triangles)
        verts.extend(o.matrix_world @ v.co for v in o.data.vertices)
    return verts,faces


def bvh(objects):
    v,f=geometry(objects)
    return BVHTree.FromPolygons(v,f,all_triangles=True)


def section(objects,z):
    verts,faces=geometry(objects)
    lines=[]
    for tri in faces:
        a,b,c=[verts[i] for i in tri]
        points=[]
        for p,q in ((a,b),(b,c),(c,a)):
            if min(p.z,q.z)<z<=max(p.z,q.z):
                r=p.lerp(q,(z-p.z)/(q.z-p.z))
                points.append([round(r.x,4),round(r.y,4)])
        if len(points)==2: lines.append(points)
    return lines


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    L.reset()
    pad=load(OUT)
    vehicle=load(VEHICLE)
    boost=bpy.data.objects.get('booster_0')
    if boost:
        for o in [*boost.children_recursive,boost]:
            vehicle.remove(o)
            bpy.data.objects.remove(o,do_unlink=True)
    roots=[o for o in vehicle if o.parent not in vehicle]
    attach=bpy.data.objects['attach_vehicle']
    print('GROUND',min(v.z for v in geometry(pad)[0]),'ATTACH',tuple(attach.matrix_world.translation))
    rocket=bvh(vehicle)
    print('LINKED_OVERLAP',len(rocket.overlap(bvh(pad))))
    section_data={str(z):{'pad':section(pad,z),'vehicle':section(vehicle,z)} for z in (-.8,-.1,.01,.5,1.5,3,15,30,34.8,35,35.3,41.8,42,42.3,48.8,49,49.3,55,58)}
    (folder/'sections.json').write_text(json.dumps(section_data),encoding='utf8')
    for z in (0.01,.5,1.5,3,15,30,35,42,49,55,58):
        points=[p for line in section_data[str(z)]['vehicle'] for p in line]
        print('SECTION',z,'rocket_radius',round(max((hypot(*p) for p in points),default=0),3))
    arms=[bpy.data.objects[f'service_arm_{i}'] for i in range(3)]
    moving_arms=[o for arm in arms for o in [arm,*arm.children_recursive]]
    stationary=bvh([o for o in pad if o not in moving_arms])
    for angle in range(0,91,5):
        for arm in arms: arm.rotation_quaternion=Matrix.Rotation(radians(-angle),4,'Z').to_quaternion()
        bpy.context.view_layer.update()
        print('ARM_SWEEP',angle,len(rocket.overlap(bvh(pad))),len(stationary.overlap(bvh(moving_arms))))
    base=bvh(pad)
    for lift in (0,.1,1,3,10,25,50,70):
        for o in roots: o.location.z=lift
        bpy.context.view_layer.update()
        print('ASCENT',lift,len(base.overlap(bvh(vehicle))))
    for o in roots:o.location.z=0
    bpy.context.view_layer.update()
    rocket=bvh(vehicle)
    mst=bpy.data.objects['mst']; rest=mst.location.copy()
    moving=[mst,*mst.children_recursive]
    fixed=[o for o in pad if o not in moving]
    fixed_bvh=bvh(fixed)
    for offset in [*range(0,77),TRAVEL]:
        mst.location=rest+Vector((offset,0,0))
        bpy.context.view_layer.update()
        b=bvh(moving)
        count=len(rocket.overlap(b)); structure=len(fixed_bvh.overlap(b))
        if count or structure or offset in (0,TRAVEL):print('MST_SWEEP',offset,count,structure)
    mst.location=rest
    for arm in arms:arm.rotation_quaternion=(1,0,0,0)
    bpy.context.view_layer.update()
    L.render4(folder,views={
      'wide':((-17,0,27),(115,-105,-33),110,51),
      'close':((3,0,28),(-14,47,-30),65,36),
      'front':((-29,0,34),(0,-160,0),129),
      'side':((0,0,34),(140,0,0),86),
      'top':((-30,0,0),(0,0,170),128),
      'mount':((1,0,0),(14,-25,11),21),
    },pixels=650,samples=5)


if __name__=='__main__':
    build()
    if '--' in sys.argv:
        folder=Path(sys.argv[sys.argv.index('--')+1])
        review(folder)



