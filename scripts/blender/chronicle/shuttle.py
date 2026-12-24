"""Build every Space Shuttle stack of the Chronicle with Blender 5.3 in background.
Run from the repository root:
blender -b --factory-startup --python-exit-code 3 --python scripts/blender/chronicle/shuttle.py -- <model ...>
Models: endeavour challenger atlantis discovery columbia_sts1 columbia_sts93 (none = all).
The authored inputs are read from a pinned commit, so a rebuilt file never feeds itself.
All construction coordinates are orbiter-local glTF metres unless specified.
"""
import bpy
import bmesh
import json
import math
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from math import sin, cos, pi

OUT = Path("frontend/public/assets/models/chronicle")
SOURCE_COMMIT = '094c3f0'
# early / late: wing marking layouts before and after the 1998 change. chine: black upper wing glove.
SPEC = dict(
    endeavour=dict(path='launchers/shuttle-endeavour', name='Endeavour', late_default=True, patch=True),
    challenger=dict(path='launchers/shuttle-challenger', name='Challenger', chute=False, late=False, tip=True),
    atlantis=dict(path='launchers/shuttle-atlantis', name='Atlantis', own=True),
    discovery=dict(path='launchers/shuttle-discovery', name='Discovery', own=True),
    columbia_sts1=dict(path='library/new_missions/columbia_sts1', name='Columbia', own=True, chute=False,
                       late=False, chine=True, first=True),
    columbia_sts93=dict(path='library/new_missions/columbia_sts93', name='Columbia', own=True, chine=True, silts=True),
)
O = bpy.data.objects
M = bpy.data.materials
WHITE, BLACK, EDGE = 'ivory.001', 'tps.001', 'tps_edge.001'
TILE, JOINT = 'Lower black thermal tiles', 'Tile edge and joints'
LINER, METAL = 'bay_white.001', 'Landing gear structure'
DARK, GLASS = 'black.001', 'glass.001'


def bl(v):
    x,y,z = v
    return Vector((x,-z,y))


def gl(v):
    return Vector((v.x,v.z,-v.y))


def original(o):
    mesh = o.data
    for face in mesh.polygons:
        yield mesh.materials[face.material_index].name, [gl(mesh.vertices[i].co) for i in face.vertices]


def empty(o):
    # Keep the original object, including its exact local pivot and children.
    name, parent, transform = o.name, o.parent, o.matrix_basis.copy()
    children = list(o.children)
    bpy.data.objects.remove(o, do_unlink=True)
    n = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(n)
    n.parent, n.matrix_basis = parent, transform
    for c in children:
        c.parent = n
    return n


class Surface:
    def __init__(self):
        self.verts, self.faces, self.slots, self.ids, self.lookup = [], [], [], [], {}

    def add(self, material, *points):
        indices = []
        for p in points:
            key = tuple(round(c,6) for c in p)
            if key not in self.lookup:
                self.lookup[key] = len(self.verts)
                self.verts.append(bl(p))
            index = self.lookup[key]
            if index not in indices:
                indices.append(index)
        if len(indices) < 3:
            return
        a,b,c = (self.verts[i] for i in indices[:3])
        if (b-a).cross(c-a).length < 1e-9:
            return
        if material not in self.slots:
            self.slots.append(material)
        self.ids.append(self.slots.index(material))
        self.faces.append(indices)

    def band(self, mat, a, b, loop=True):
        for i in range(0 if loop else 1, len(a)):
            self.add(mat,a[i-1],a[i],b[i],b[i-1])

    def box(self, mat, centre, size):
        x,y,z = centre
        u,v,w = (d/2 for d in size)
        a,b = [[(x+i*u,y+j*v,h) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for h in (z-w,z+w)]
        self.add(mat,*reversed(a))
        self.band(mat,a,b)
        self.add(mat,*b)

    def finish(self, name, parent=None, origin=(0,0,0), smooth=False):
        mesh = bpy.data.meshes.new(name+'_skin')
        mesh.from_pydata(self.verts, [], self.faces)
        for m in self.slots:
            mesh.materials.append(M[m])
        for f,i in zip(mesh.polygons, self.ids):
            f.material_index = i
            f.use_smooth = smooth
        mesh.update()
        if smooth:
            mesh.set_sharp_from_angle(angle=math.radians(35))
        if parent is None:
            o = O[name]
            o.data = mesh
        else:
            o = O.new(name,mesh)
            bpy.context.collection.objects.link(o)
            o.parent, o.location = O[parent], bl(origin)
        return o


def split(poly, axis, value):
    """Clip once and share intersection vertices between both material regions."""
    lo, hi = [], []
    for a,b in zip(poly[-1:]+poly[:-1],poly):
        u, v = a[axis]-value, b[axis]-value
        if u*v < 0:
            p = a.lerp(b, u/(u-v))
            p[axis] = value
            lo.append(p)
            hi.append(p)
        if v<=0:
            lo.append(b)
        if v>=0:
            hi.append(b)
    if all(p[axis] == value for p in poly):
        return poly,[]
    return lo, hi


def grid(poly, cuts):
    parts = [poly]
    for axis,value in cuts:
        parts = [p for part in parts for p in split(part,axis,value) if len(p)>=3]
    return parts


def centre(poly):
    return sum(poly,Vector()) / len(poly)


def cut_nose(poly):
    # Subtract a single well from all four skins, including the forward bulkhead.
    if min(p.z for p in poly)>=-.61 or min(p.x for p in poly)>.63 or max(p.x for p in poly)<-.63 or min(p.y for p in poly)>30.45:
        yield poly
        return
    for axis,value,low in [(2,-.61,True),(0,-.63,False),(0,.63,True),(1,26.94,False),(1,30.45,True)]:
        a,b = split(poly,axis,value)
        poly,keep = (a,b) if low else (b,a)
        if len(keep)>=3:
            yield keep
        if len(poly)<3:
            return


def nose(early):
    for key in ['Nose and crew cabin pressure shell','Midbody and tiled lower hull',
                'Payload bay pressure bulkhead.001','Payload bay titanium liner']:
        o = O[key]
        off = gl(o.location)
        s = Surface()
        for m,tri in original(o):
            f = [v+off for v in tri]
            for poly in cut_nose(f):
                if key.startswith('Nose'):
                    # Follow both chines symmetrically, with a dark forward reaction-control belt.
                    for q in grid(poly,[(1,35.6),(2,.12),(2,.47),(1,34.65)]):
                        x,y,z = centre(q)
                        cap = y>35.6 or (y>34.65 and z<.47)
                        mat = EDGE if y>36.58 else BLACK if cap or z<.12 else WHITE
                        s.add(mat,*(v-off for v in q))
                elif key.startswith('Midbody'):
                    for q in grid(poly,[(2,.03),(2,-.20),(1,21.8),(1,24.4)] if early and max(p.z for p in poly)>-.56 else [(2,-.20)]):
                        x,y,z = centre(q)
                        h = (.03 if y>24.4 else -.20 if y>21.8 else -.42) if early else -.20
                        s.add(WHITE if z>h else BLACK, *q)
                else:
                    s.add(m,*(v-off for v in poly))
        s.finish(key,smooth=True)

    # Recessed jambs and roof. The circular nose-wheel sweep reaches z=-.792.
    s = Surface()
    s.box(LINER,(0,28.695,-.59),(1.26,3.51,.04))
    for sign in [-1,1]:
        s.box(METAL,(sign*.65,28.695,-1.215),(.04,3.51,1.21))
        for y in (27.22,27.88,28.55,29.22,29.88):
            s.box(LINER,(sign*.613,y,-1.19),(.04,.045,1.14))
    for y,bottom in [(26.92,-1.97),(30.47,-1.817)]:
        s.box(METAL,(0,y,(bottom-.61)/2),(1.26,.04,-.61-bottom))
    s.box('Landing gear forged housing',(0,29.9,-.795),(.48,.23,.384))
    s.finish('nose_gear_well','orbiter')

    for side,sign in [('L',-1),('R',1)]:
        key = 'gear_door_nose_'+side
        off = gl(O[key].location)
        s = Surface()
        last = None
        for y,z in [(26.951,-1.974),(28.14,-1.978),(29,-1.95),(30.439,-1.866)]:
            row = []
            for x,h in [(.005,z),(.31,z+.07),(.475,-1.825),(.582,-1.824)]:
                row.append(Vector((sign*x,y,h))-off)
            section = row+[p+Vector((0,0,.037)) for p in reversed(row)]
            if last:
                s.band(TILE if y<28 else BLACK,last,section)
            else:
                s.add(METAL,*section)
            if y>30:
                s.add(METAL,*section)
            last=section
        for y,z in [(27.32,-1.975),(28.2,-1.975),(29.16,-1.94),(29.88,-1.898)]:
            for a,b in zip([(.025,z+.011),(.31,z+.07)],[(.31,z+.07),(.47,-1.825)]):
                rows=[[(sign*x,y+t,h+u) for t,u in [(-.025,.031),(.025,.031),(.025,.065),(-.025,.065)]]
                      for x,h in (a,b)]
                s.band(METAL,*[[Vector(p)-off for p in row] for row in rows])
        s.finish(key)


def wing(side,sign,patch,chine):
    suffix = '' if sign<0 else '.001'
    name = 'Double-delta wing'+suffix
    s = Surface()
    # Replace the shallow recess. Fair the deeper section back into the airfoil.
    # Relief outboard of the hinge keeps the door's offset lower skin clear as it swings.
    xs = [2.765,2.93,3.105,4.135,4.32,4.56,4.79,4.98,5.32,6.25]
    ys = [6.42,7.15,7.895,12.61,12.85,14.4,16.0 if not patch or sign<0 else 15.1]
    for mat,f in original(O[name]):
        halves=split(f,0,sign*2.268)
        f=halves[0 if sign<0 else 1]
        if len(f)<3:
            continue
        if mat==BLACK and any(abs(p.z-.07)<.00001 for p in f):
            continue
        for p in f:
            if abs(p.y-12.345)<.0001:
                p.y=12.61
        if mat==BLACK and max(p.z for p in f)<.02 and min(abs(p.x) for p in f)<6.249:
            for poly in grid(f,[(0,sign*x) for x in xs]+[(1,y) for y in ys]):
                x,y,z = centre(poly)
                poly = [v.copy() for v in poly]
                for v in poly:
                    u = abs(v.x)
                    a = min(1,max(0,(v.y-6.04)/1.855),max(0,(15.7-v.y)/3.09))
                    h = -1.035
                    if u>4.1349:
                        h = -.94+min(1,(u-4.135)/.845)*.81
                    if u>4.9799:
                        h = -.13+(v.z+.13)*min(1,(u-4.98)/1.27)
                    v.z += a*(h-v.z)
                dark = patch and (12.61<y<12.85 and 2.93<abs(x)<4.135 or
                                       2.93<abs(x)<3.105 and 12.61<y<ys[-1])
                s.add(DARK if dark else BLACK,*poly)
        elif mat==WHITE:
            # Keep both a full-thickness tire envelope and a smooth dorsal fairing.
            for q in grid(f,[(0,sign*x) for x in (2.34,2.72,4.19,4.76)]+[(1,y) for y in (7.79,12.8,14.4)+((15.93,) if chine else ())]):
                q=[p.copy() for p in q]
                for p in q:
                    u=abs(p.x)
                    if u<4.77 and p.y>6.1:
                        t=min(1,max(0,(p.y-6.1)/1.69),max(0,(4.76-u)/.57))
                        h=.28 if u>2.6 else .185
                        p.z += t*(h-p.z)
                s.add(BLACK if chine and centre(q).y>15.93 else mat,*q)
        else:
            s.add(mat,*f)
    s.finish(name,smooth=True)

    for v in O['Blended wing root '+side].data.vertices:
        p=gl(v.co)
        p.z=.143 if p.z>.4 else .132 if p.z>.16 else p.z
        p.x=sign*max(2.246+.01*p.z,abs(p.x))
        v.co=bl(p)
    if chine:
        s=Surface()
        for m,f in original(O['Blended wing root '+side]):
            for q in grid(f,[(1,15.93)]):
                s.add(BLACK if centre(q).y>15.93 else m,*q)
        s.finish('Blended wing root '+side,smooth=True)
    for w in ('0','1'):
        # Centre the original offset tire around its actual wheel pivot.
        for v in O['wheel_main_'+side+w+'_tire'].data.vertices:
            v.co.x -= .085
    s=Surface()
    s.box(LINER,(sign*3.45,10.2525,.238),(1.384,4.73,.026))
    for x in (2.745,4.155):
        s.box(METAL,(sign*x,10.2525,-.35),(.04,4.715,1.18))
    for y in (7.872,12.633):
        s.box(METAL,(sign*3.45,y,-.3925),(1.37,.04,1.265))
    for x in (2.786,4.114):
        for y in (8.08,9.35,10.5,11.65,12.45):
            s.box(LINER,(sign*x,y,-.35),(.045,.056,1.16))
    s.finish('main_gear_well_'+side.lower(),'wing_'+side)

    name = 'gear_door_main_'+side
    off=gl(O[name].location)
    s=Surface()
    s.box(BLACK,Vector((sign*3.45,10.2525,-1.013))-off,(1.344,4.689,.044))
    for y in (8.18,9.25,10.36,11.52,12.36):
        s.box(METAL,Vector((sign*3.45,y,-.972))-off,(1.21,.052,.044))
    s.box(METAL,Vector((sign*4.067,10.25,-.982))-off,(.042,4.58,.03))
    # Two gooseneck hinges sweep around the wing rebate, clear of the tires.
    for y in (7.958,12.535):
        previous=None
        for i in range(13):
            a=.045+i*(pi/2-.045)/12
            row=[(-sign*r*sin(a),y-12+t,-r*cos(a)) for t,r in
                 [(-.025,.789),(.025,.789),(.025,.824),(-.025,.824)]]
            if previous:
                s.band(METAL,previous,row)
            previous=row
        s.box(METAL,(-sign*.416,y-12,.023),(.800,.042,.026))
    s.finish(name)


def tail(tip,chute,silts):
    # A straight hinge through the inherited trunnion, also sampled by fitShuttleRudder.
    def joint(z):
        return 5.18-(z-.95)*.378/.926

    s = Surface()
    last = None
    for z,front,width in sorted([(1.98,8.64,.46),(2.67,8.64,.40),(3.1,8.48,.37),
                          (5.4,7.26,.30),(8.0,5.56,.22),(10.48,3.93,.14),
                          (11.2,3.46,.118),(12.02,2.94,.088),(12.575,2.57,.07)]+([(9.9,4.313,.159)] if silts else [])):
        y = joint(z)
        chord = front-y
        row = [(sg*w*width,y+chord*f,z) for sg in (-1,1)
               for f,w in ([(0,.23),(.28,.87),(.62,1),(.89,.65),(1,.12)] if sg<0 else
                           [(1,.12),(.89,.65),(.62,1),(.28,.87),(0,.23)])]
        if last:
            for i in range(10):
                mat = BLACK if i in (4,5,6,0) or (tip and z>12.03) or (silts and z>9.91) else WHITE
                s.add(mat,last[i-1],last[i],row[i],row[i-1])
        else:
            s.add(WHITE,*reversed(row))
        last=row
    s.add(BLACK if tip or silts else WHITE,*row)
    s.finish('Swept vertical stabilizer',smooth=True)
    s=Surface()
    a=[(-.5,5.1,2.32),(.5,5.1,2.32),(.52,8.77,2.32),(-.52,8.77,2.32)]
    b=[(-.22,5.12,2.92),(.22,5.12,2.92),(.29,8.35,2.92),(-.29,8.35,2.92)]
    s.band(WHITE,a,b)
    s.add(WHITE,*b)
    s.finish('Vertical tail root fillet')

    for sign,side in [(-1,'l'),(1,'r')]:
        parent = 'Split rudder / speed brake'+('' if sign<0 else '.001')
        empty(O[parent])
        # Preserve the original parent frame. Parameterise the mesh so the runtime
        # classifier (0.58 - 5.05*t) separates both edges even before the refit.
        s=Surface()
        rows=[]
        # The white tiles sit inside a black border along the hinge, trailing edge and foot.
        for z in [3.1,3.27,5.4,8,10.48,11.2]:
            t=(z-3.1)/8.1
            fore=joint(z)-.105
            aft=joint(z)-(2.25-1.45*t)
            w,v=.135-.085*t,.087-.047*t
            def skin(y):
                return (v+(w-v)*(y-aft)/(fore-aft),y)
            rows.append([(sign*x,(y-5.18+1.9)/.58,z-.95) for x,y in
                         [(.003,fore),skin(fore),skin(fore-.17+.05*t),skin(aft+.13-.04*t),skin(aft),(.003,aft)]])
        for k,(a,b) in enumerate(zip(rows,rows[1:])):
            for i in range(6):
                s.add(WHITE if i==0 or i==3 and k else BLACK,a[i-1],a[i],b[i],b[i-1])
        s.add(BLACK,*rows[0])
        s.add(BLACK if silts else WHITE,*reversed(rows[-1]))
        panel=s.finish('split_rudder_skin_'+side,parent,(0,-1.9,0))
        panel.scale.z=.58

    if silts:
        # Infrared imaging pod fitted to Columbia in 1986 in place of the fin tip.
        s=Surface()
        last=None
        for y,r in [(3.72,.03),(3.70,.1),(3.63,.175),(3.5,.235),(3.3,.255),(1.2,.255),(.62,.19),(.4,.09)]:
            row=[(r*cos(2*pi*i/20),y,12.42+r*sin(2*pi*i/20)) for i in range(20)]
            if last:
                s.band(DARK if y>3.45 else BLACK,last,row)
            else:
                s.add(DARK,*row)
            last=row
        s.add(BLACK,*reversed(last))
        s.finish('silts_pod','orbiter',smooth=True)

    if not chute:
        for child in list(O['drag_chute'].children):
            empty(child)
        empty(O['drag_chute_stowed'])
        O['drag_chute']['deploymentScale']=0.
        return

    # Fixed drag chute housing, separate jettisonable hatch and a high bridle.
    s=Surface()
    last=None
    for y,w,bottom,top in [(1.35,.43,2.19,2.89),(1.55,.52,2.09,3.015),
                           (3.2,.545,1.96,3.035),(4.39,.39,2.05,3.02),(5.38,.31,2.32,2.87)]:
        row=[(-w*.73,y,bottom),(-w,y,bottom+.16),(-w,y,top-.14),(-.73*w,y,top),
             (.73*w,y,top),(w,y,top-.14),(w,y,bottom+.16),(.73*w,y,bottom)]
        if last:
            s.band(WHITE if y>1.55 else BLACK,last,row)
        else:
            s.add(DARK,*row)
        last=row
    s.add(WHITE,*reversed(last))
    s.finish('drag_chute_housing','orbiter')
    s=Surface()
    s.box(EDGE,Vector((0,1.317,2.54))-gl(O['drag_chute_stowed'].location),(.7,.048,.595))
    s.finish('drag_chute_stowed')
    for child in O['drag_chute'].children:
        for v in child.data.vertices:
            # These children have an inherited 180 degree local X rotation.
            p=gl(v.co)
            p.z-=1.1+min(1,max(0,p.y/22))*1.16
            p.y+=1.71-.98*min(1,max(0,p.y/22))
            v.co=bl(p)


def project(obj,origin,direction):
    hit,p,normal,index=obj.ray_cast(bl(origin),bl(direction))
    assert hit, (obj.name,origin)
    return gl(p)


def flatten_paint(obj):
    # Union overlapping strokes on the flat layout before conforming them to the wing.
    verts=[Vector((v.co.x,v.co.y)) for v in obj.data.vertices]
    faces=[list(f.vertices) for f in obj.data.polygons]
    xy,_,tris,_,_,sources=delaunay_2d_cdt(verts,[],faces,0,.00004)
    s=Surface()
    for f,ids in zip(tris,sources):
        if ids:
            s.add(obj.data.materials[0].name,*[(xy[i].x,.004,-xy[i].y) for i in f])
    s.finish(obj.name)
    mesh=bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.dissolve_limit(mesh,angle_limit=.001,verts=list(mesh.verts),edges=list(mesh.edges))
    bmesh.ops.triangulate(mesh,faces=list(mesh.faces))
    mesh.to_mesh(obj.data)
    mesh.free()


def end_caps(obj):
    # Replace the inherited nearly collinear cap fans. Leave a real SRB outlet
    # around the nozzle lip instead of closing it with a coincident white disk.
    tank=obj.name.startswith('Sprayed')
    end=46.9392 if tank else 45.44568
    rings=[set(),set()]
    s=Surface()
    for mat,f in original(obj):
        if max(p.y for p in f)<.0001 or min(p.y for p in f)>end-.0001:
            continue
        for p in f:
            if p.y<.0001 or p.y>end-.0001:
                rings[int(p.y>1)].add(tuple(p))
        s.add(mat,*f)
    for top,points in enumerate(rings):
        ring=sorted(points,key=lambda p:math.atan2(p[2],p[0]),reverse=bool(top))
        if tank or top:
            for i,p in enumerate(ring):
                s.add('foam.001' if tank else WHITE,ring[i-1],p,(0,end if top else 0,0))
        else:
            inner=[(1.41*cos(a),.007,1.41*sin(a)) for a in (math.atan2(p[2],p[0]) for p in ring)]
            s.band(EDGE,ring,inner)
    s.finish(obj.name,smooth=True)


def controls():
    # Split the upper surface at the insulating bands rather than duplicating it.
    for o in list(O):
        if o.name.startswith(('SRB segmented motor exterior','Sprayed insulating foam exterior')):
            end_caps(o)
        elif o.name.startswith(('Inboard elevon panel','Outboard elevon')):
            s=Surface()
            for m,f in original(o):
                if m!=WHITE:
                    s.add(m,*f)
                    continue
                for v in f:
                    v.y-=abs(v.x)*.03698
                for p in grid(f,[(1,-1.34),(1,-.30)]):
                    y=centre(p).y
                    s.add(BLACK if y< -1.34 or y>-.30 else WHITE,
                          *((v.x,v.y+abs(v.x)*.03698,v.z) for v in p))
            s.finish(o.name)
        elif o.name.startswith('Door outer thermal blankets'):
            s=Surface()
            cross=sorted({(v.x,v.z) for _,f in original(o) for v in f if v.y<1})
            last=None
            for y in [0]+[i*2.286+d for i in range(1,8) for d in (-.012,.012)]+[18.288]:
                row=[(x,y,z) for x,z in cross[::2]]
                if len(cross)%2==0:
                    row.append((cross[-1][0],y,cross[-1][1]))
                if last:
                    mat='Weathered silica insulation exterior' if y-last[0][1]<.1 else WHITE
                    s.band(mat,last,row,loop=False)
                last=row
            s.finish(o.name,smooth=True)
        elif o.name.startswith('Tank foam seam'):
            # Only the exposed circumference is needed. Do not keep disks inside the ET.
            s=Surface()
            a,b=[[(4.308*cos(i*pi/48),y,4.308*sin(i*pi/48)) for i in range(96)] for y in (-.0235,.0236)]
            s.band('foam_band.001',a,b)
            s.finish(o.name,smooth=True)
        elif o.name.startswith('wheel_main_') and o.name.endswith('_hub'):
            for v in o.data.vertices:
                v.co.x=(v.co.x-.113)*1.77+.113


def lettering(name,parent,text,height,place,material='Orbiter · black name'):
    # Built-in Inter outlines, centred, then laid on a surface by place(u,v).
    curve=bpy.data.curves.new(name,'FONT')
    curve.body,curve.size,curve.resolution_u,curve.offset=text,1,2,.012
    curve.align_x='CENTER'
    o=O.new(name+'_outline',curve)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    mesh=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    k=height/.727
    s=Surface()
    for f in mesh.polygons:
        s.add(material,*(place(mesh.vertices[i].co.x*k,mesh.vertices[i].co.y*k) for i in f.vertices))
    O.remove(o,do_unlink=True)
    origin=gl(O[parent].matrix_world.inverted() @ O['orbiter'].matrix_world.translation) if parent!='orbiter' else (0,0,0)
    return s.finish(name,parent,origin)


def details(spec):
    early=spec.get('tip',False)
    layouts=spec.get('late',True)
    first=spec.get('first',False)
    bpy.context.view_layer.update()
    cabin=O['Nose and crew cabin pressure shell']
    # Concentric hatch surfaces fitted to the curved port side, not stacked disks.
    s=Surface()
    def ring(radius,square=0):
        row=[]
        for i in range(32):
            a=2*pi*i/32
            r=radius/(max(abs(cos(a)),abs(sin(a)))**square)
            y,z=29.72+r*cos(a),.65+r*sin(a)
            p=project(cabin,(-4,y,z),(1,0,0))
            row.append((p.x-.027,y,z))
        return row
    last=ring(.135)
    for i in range(len(last)):
        s.add(GLASS,last[i-1],last[i],(-2.394,29.72,.65))
    for radius,square,m in [(.19,0,DARK),(.49,0,LINER),(.525,0,EDGE),(.59,.45,WHITE),
                            (.68 if early else .657,.78 if early else .21,BLACK)]:
        row=ring(radius,square)
        s.band(m,last,row)
        last=row
    s.finish('crew_access_hatch','orbiter')
    for o in list(O):
        if o.name.startswith(('Cockpit black thermal surround','Flight deck glazing')):
            for v in o.data.vertices:
                x,y,z=gl(v.co)
                h=project(cabin,(x,y,5),(0,0,-1)).z
                v.co=bl((x,y,h+(.041 if o.name.startswith('Flight') else .021)))
        if early and o.name.startswith('OMS and aft RCS pod'):
            s=Surface()
            for m,f in original(o):
                for q in grid(f,[(1,7.52),(2,.12)]):
                    x,y,z=centre(q)
                    s.add('OMS aft thermal tiles' if y>7.52 and z<.12 else m,*q)
            s.finish(o.name,smooth=True)

    # The legacy flag above the pressure shell floats over the roof. Reserve
    # that location for the app and keep all original flag and name anchors.
    for o in list(O):
        if o.name.startswith(('Flag stripe','Flag canton','Orbiter name')) or 'Wing wordmark' in o.name:
            empty(o)
    # Adapt the project's original vector meshes. No vehicle names are baked.
    left,right=O['Double-delta wing'],O['Double-delta wing.001']
    def surface(x,y,d=.018):
        return (x,y,project(left if x<0 else right,(x,y,4),(0,0,-1)).z+d)

    for obj in list(O):
        if obj.name.startswith('Wing identification'):
            flatten_paint(obj)
        if obj.name.endswith('painted flag stars'):
            s=Surface()
            for row in range(9):
                for col in range(6-row%2):
                    x=-7.353+.143*(col+.5*(row%2))
                    y=8.529-.058*row
                    s.add('Flag · white', (x-.016,y,0),(x,y-.016,0),(x+.016,y,0),(x,y+.016,0))
            s.finish(obj.name)
        if obj.name.startswith(('Orbiter port wing painted flag','Wing identification')):
            # Keep both layouts switchable without moving any marking anchors.
            for v in obj.data.vertices:
                p=gl(obj.matrix_basis @ v.co)
                x,y=p.x,p.y
                dz=.028 if 'stars' in obj.name else .022 if 'canton' in obj.name else .015
                if x>0:
                    y+=.52
                    dz=.029
                v.co=obj.matrix_basis.inverted() @ bl(surface(x,y,dz))
            if spec.get('late_default'):
                obj.scale=(0,0,0)
    if first:
        # The first flights carried a flag to port and USA to starboard.
        for key in ('Wing identification','Wing identification.001'):
            empty(O[key])
        lettering('starboard_usa','wing_R','USA',.62,lambda u,v:surface(6.35+u,8.35+v,.022))
    else:
        lettering('starboard_name','wing_R',spec['name'],.5,lambda u,v:surface(6.35+u,7.86+v,.022))
    # Side flags face forward on both sides, just above the bay-door sill.
    for side,sgn in [('l',-1),('r',1)]:
        s=Surface()
        for o in list(O):
            if not o.name.startswith('Orbiter port wing painted flag') or 'stars' in o.name:
                continue
            for m,f in original(o):
                def lateral(v):
                    y=23.05-(v.x+6.35)*.372
                    z=.71+(v.y-8.05)*.372
                    r=2.341 if 'canton' in o.name else 2.333
                    return (sgn*math.sqrt(r*r-(z-.34)**2),y,z)
                s.add(m,*(lateral(v) for v in f))
        s.finish('fuselage_flag_'+side,'bay_door_'+side.upper(),(-sgn*2.315,-8.82,-.34))
        def flank(u,v,y0,z0):
            y,z=y0+sgn*u,z0+v
            r=2.337
            return (sgn*math.sqrt(r*r-(z-.34)**2),y,z)
        lettering('fuselage_country_'+side,'bay_door_'+side.upper(),'United States',.4,
                  lambda u,v:flank(u,v,20.35,.72))
        def cabin_side(u,v):
            y,z=31.05+sgn*u,1.28+v
            p=project(cabin,(sgn*4,y,z),(-sgn,0,0))
            return (p.x+sgn*.022,y,z)
        lettering('hull_name_'+side,'orbiter',spec['name'],.27,cabin_side)
    if not layouts:
        return

    s=Surface()
    for o in list(O):
        if o.name.startswith('Orbiter port wing painted flag'):
            for m,f in original(o):
                s.add(m,*(surface(p.x+12.7,p.y+1.27,
                                .028 if 'stars' in o.name else .022 if 'canton' in o.name else .015) for p in f))
    late=[s.finish('starboard_flag','wing_R')]

    # Original simplified vector construction of the post-refit wing insignia.
    s=Surface()
    def mark(x,y,d=.018):
        return surface(-6.35+x,8.66+y,d)
    for i in range(48):
        a,b=2*pi*i/48,2*pi*(i+1)/48
        for r,t in [(0,.53),(.53,1.16)]:
            s.add('insignia_blue',*(mark(k*cos(j),k*sin(j)) for k,j in [(r,a),(t,a),(t,b),(r,b)]))
    for i in range(27):
        a,r=2.4*i,.45+.6*((i*17)%31)/31
        x,y=r*cos(a),r*sin(a)
        s.add('paint.001',mark(x-.025,y,.033),mark(x+.025,y,.033),mark(x,y+.041,.033))
    for x,strokes in zip([-.89,-.42,.04,.49],[
        [[(0,0),(0,.45),(.31,0),(.31,.45)]],
        [[(0,0),(.155,.45),(.31,0)],[(.05,.15),(.26,.15)]],
        [[(.31,.42),(.12,.45),(0,.35),(.05,.25),(.28,.18),(.31,.08),(.2,0),(0,.03)]],
        [[(0,0),(.155,.45),(.31,0)],[(.05,.15),(.26,.15)]]]):
        for path in strokes:
            for k,((a,b),(c,d)) in enumerate(zip(path,path[1:])):
                u,v=Vector((b-d,c-a)).normalized()*.043
                s.add('paint.001',*(mark(x+i,j-.24,.040+.002*(k%2)+.004*(len(path)==2)) for i,j in
                                    [(a+u,b+v),(a-u,b-v),(c-u,d-v),(c+u,d+v)]))
    for a,b in [((-1.19,-.53),(-.2,-.24)),((-.2,-.24),(.59,.14)),((.59,.14),(1.47,.88))]:
        s.add('stripe.001',mark(*a,.057),mark(*b,.057),mark(b[0],b[1]-.075,.057),mark(a[0],a[1]-.075,.057))
    late.append(s.finish('port_insignia','wing_L'))
    if not spec.get('late_default'):
        for o in late:
            o.scale=(0,0,0)


def read_glb(path):
    b = path.read_bytes()
    length = struct.unpack_from('<I',b,12)[0]
    return json.loads(b[20:20+length]),b[20+length:]


def write_glb(path,scene,binary):
    raw = json.dumps(scene,ensure_ascii=False,separators=(',',':')).encode('utf8')
    raw += b' '*(-len(raw)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(raw)+len(binary)+20,len(raw),b'JSON')+raw+binary)


def metadata(model, scene):
    early=model=='challenger'
    spec=SPEC[model]
    base=json.loads(authored('launchers/shuttle-atlantis.SOURCE.json'))
    rig=base['articulation']
    def motion(axis,angle):
        return dict(axis=axis,retracted_deg=0,deployed_deg=angle)
    for side,k in [('L',-1),('R',1)]:
        rig['bay_door_'+side]=motion([0,1,0],k*100)
        rig['rudder_'+side+'_hinge']=motion([0,-.378,.926],k*45)
    rig['rms_shoulder_pitch']=motion([1,0,0],-67.61)
    rig['drag_chute']=dict(retracted_scale=0,deployed_scale=int(spec.get('chute',True)),
                           note='Empty compatibility rig only.' if not spec.get('chute',True) else 'Hide drag_chute_stowed on ejection. Keep drag_chute_housing visible.')
    nodes=scene['nodes']
    parents={i:n['name'] for n in nodes for i in n.get('children',[])}
    origins={n['name']:dict(parent=parents.get(i),origin=n.get('translation',[0,0,0]))
             for i,n in enumerate(nodes) if n['name'] in rig or n['name'].startswith(
                 ('attach_','gear_','engine_','rms','wing_','booster_','rudder_','elevon_','drag_chute_stowed'))
             or n['name'] in ['orbiter','et','payload','drag_chute_housing']}
    refs=['https://www.nasa.gov/reference/the-space-shuttle/',
          'https://ntrs.nasa.gov/api/citations/19940023701/downloads/19940023701.pdf#page=21',
          'https://ntrs.nasa.gov/api/citations/19930012924/downloads/19930012924.pdf#page=3',
          'https://www.nasa.gov/reference/b-52/',
          'https://www.nasa.gov/wp-content/uploads/2015/09/emblems-of-exploration-tagged.pdf#page=110',
          'https://escholarship.org/content/qt1tt282fs/qt1tt282fs_noSplash_8ff4a7707b38ad44242354e0153e7ad5.pdf#page=20',
          'https://www.collectspace.com/ubb/Forum30/HTML/000238.html',
          'https://axmpaperspacescalemodels.com/wp-content/uploads/2018/04/Space-Shuttle-External-Markings.pdf#page='+('14' if early else '30')]
    refs+=['https://www.nasa.gov/history/35-years-ago-remembering-challenger-and-her-crew/',
           'https://www.nasa.gov/gallery/sts-51l/'] if early else [
           'https://www.nasa.gov/gallery/sts-126/',
           'https://www.nasa.gov/gallery/sts-134/',
           'https://www.nasa.gov/image-article/endeavours-close-up/',
           'https://historycollection.jsc.nasa.gov/JSCHistoryPortal/history/shuttle_pk/pk/Flight_047_STS-049_Press_Kit.pdf#page=37']
    photos=dict(columbia_sts1=['STS-1 Pre-Launch - GPN-2000-000648.jpg','Columbia Launch.jpg'],
                columbia_sts93=['STS-93 Rollover - GPN-2000-000853.jpg','KSC-107-Rollout2.jpg','B747 with Space Shuttle on it from above.jpg'])
    refs+=['https://commons.wikimedia.org/wiki/File:'+f.replace(' ','_') for f in photos.get(model,[])]
    late=spec.get('late',True)
    early_nodes=['Orbiter port wing painted flag canton','Orbiter port wing painted flag stripes','Orbiter port wing painted flag stars']
    common=dict(
        triangles=sum(scene['accessors'][p['indices']]['count']//3 for n in nodes if 'mesh' in n
                      for p in scene['meshes'][n['mesh']]['primitives']),
        integration=dict(orbiter_origin_m=[0,8.1,0],stack_height_m=55.9892,
                         gear_wells=['nose_gear_well','main_gear_well_l','main_gear_well_r'],
                         overlay_correction='Skip liftOverlays. Cockpit black thermal surround and Tank foam seam primitives carry extras.lifted.',
                         rudder='split_rudder_skin_l and _r are fitted and carry their own tile border. Skip fitShuttleRudder and the runtime tile strips.'),
        markings=dict(name='Baked: hull_name_l, hull_name_r and starboard_name (starboard_usa on STS-1).',
                      early=early_nodes+([] if spec.get('first') else ['Wing identification','Wing identification.001']),
                      late=['port_insignia','starboard_flag'] if late else [],
                      default='late' if spec.get('late_default') else 'early',
                      configuration='Set the scale of one group to 1 and the other to 0. Early layout to 1998, late layout after.' if late else 'Early layout only.'))
    note=['Built by scripts/blender/chronicle/shuttle.py. Metres, glTF +Y forward, +Z dorsal. Stack origin at SRB base height. Doors closed, gear folded. Swing doors before gear.',
          'Open wells are cut through the lower skins. Panel colours are assigned to the skin instead of overlapping sheets. Well profiles, door returns, hatch, linkage clearances, lettering positions and TPS boundaries are approximations. Individual tiles and textile stitching are omitted.']
    if spec.get('chute',True):
        note.append('Hide drag_chute_housing and drag_chute_stowed for flights before 1992, which had no drag chute.')
    note.append({'challenger':'Tail tip, port hatch and OMS pattern are reconstructed from historical descriptions and secondary diagrams.',
                 'endeavour':'The asymmetric dark patches on the port wing represent late-service tile replacements. The insignia is a simplified original construction.',
                 'atlantis':'Shares the common orbiter skin. The insignia is a simplified original construction.',
                 'discovery':'Shares the common orbiter skin. The insignia is a simplified original construction.',
                 'columbia_sts1':'White painted tank, black wing gloves, flag to port and USA to starboard follow launch photographs. Text positions are estimated.',
                 'columbia_sts93':'Black wing gloves, imaging pod and dark fin top follow photographs. Pod length and the lower edge of the dark fin area are estimated.'}[model])
    if spec.get('own'):
        own=json.loads(authored(spec['path']+'.SOURCE.json'))
        own['articulation'].update({k:v for k,v in rig.items() if k in origins})
        own['added_node_origins_m'].update(origins)
        own['references']=own['references']+[r for r in refs if r not in own['references'] and 'commons' in r]
        own['notes']=own['notes'].replace('The closed baseline shell is retained; gear-bay cavities are not cut into the existing hull. ','')+' '+' '.join(note)
        return dict(own,**common)
    return dict(asset='shuttle-'+model,orbiter='OV-099' if early else 'OV-105',
                missions=['STS-51-L'] if early else ['STS-61','STS-88','STS-97','STS-130','STS-134'],
                author='Solar Atlas project',license='Original exterior meshes.',
                derived_from='launchers/shuttle-atlantis.glb (Solar Atlas project). Original node identifiers retained, including the root and empty lettering anchors.',
                reference_dimensions_m=base['reference_dimensions_m'],references=refs,articulation=rig,
                added_node_origins_m=origins,notes=note,**common)


def authored(path):
    return subprocess.run(['git','show',SOURCE_COMMIT+':'+(OUT/path).as_posix()],check=True,capture_output=True).stdout


def adopt(own_glb):
    # The other stacks share Atlantis's exact shapes with flattened materials. Keep that
    # skin and bring over only what is theirs: root name, payload and removed parts.
    base={o.name:o for o in O}
    for name,o in base.items():
        o.name='§'+name
    bpy.ops.import_scene.gltf(filepath=str(own_glb))
    other={o.name:o for o in O if not o.name.startswith('§')}
    link={n:(o.parent.name if o.parent else None) for n,o in other.items()}
    root=next(n for n,p in link.items() if p is None)
    base_root=next(n for n,o in base.items() if o.parent is None)
    moved=[n for n in other if n not in base and n!=root]
    top=[(n,link[n],other[n].matrix_basis.copy()) for n in moved if link[n] not in moved]
    for n,o in other.items():
        if n not in moved:
            O.remove(o,do_unlink=True)
    for n,o in base.items():
        if n not in link and n!=base_root:
            O.remove(o,do_unlink=True)
        else:
            o.name=root if n==base_root else n
    for n,parent,basis in top:
        O[n].parent=O[parent]
        O[n].matrix_parent_inverse.identity()
        O[n].matrix_basis=basis


def build(model):
    spec=SPEC[model]
    tip=spec.get('tip',False)
    workdir=tempfile.TemporaryDirectory()
    base_glb,own_glb=(Path(workdir.name)/n for n in ('base.glb','own.glb'))
    base_glb.write_bytes(authored('launchers/shuttle-atlantis.glb'))
    own_glb.write_bytes(authored(spec['path']+'.glb') if spec.get('own') else base_glb.read_bytes())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(base_glb))
    bpy.context.view_layer.update()
    global O, M
    O, M = bpy.data.objects, bpy.data.materials
    if spec.get('own'):
        adopt(own_glb)
        bpy.context.view_layer.update()
    blue=M['navy.001'].copy()
    blue.name='insignia_blue'
    blue.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.009,.045,.29,1)
    blue.diffuse_color=(.009,.045,.29,1)
    for m in M:
        m.use_backface_culling=False
    for o in O:
        for key in list(o.keys()):
            if 'lettering' in key or 'artwork' in key:
                del o[key]
    for k in list(bpy.context.scene.keys()):
        del bpy.context.scene[k]
    for o in list(O):
        if o.name.startswith('Door outer thermal blankets'):
            for v in o.data.vertices:
                if -v.co.y<.345:
                    v.co.y=-.345
        if o.name.startswith('Door inner substrate'):
            for v in o.data.vertices:
                v.co.z=.048+v.co.z*.9947
        if o.name.startswith('Payload door radiator panel'):
            for v in o.data.vertices:
                v.co.z*=.988
        if o.name.startswith(('Inboard elevon panel','Outboard elevon')):
            for v in o.data.vertices:
                # Leading-edge clearance at the common hinge.
                v.co.z-=.075
        if o.name=='body_flap':
            for v in o.data.vertices:
                if v.co.z< -2.19:
                    v.co.z=-2.34
                elif v.co.z>0:
                    v.co.z=-.042
    nose(tip)
    for side,sign in [('L',-1),('R',1)]:
        wing(side,sign,spec.get('patch',False),spec.get('chine',False))
    tail(tip,spec.get('chute',True),spec.get('silts',False))
    controls()
    if spec.get('first'):
        # The first two tanks were flown with white paint.
        for o in O['et'].children_recursive:
            if o.type=='MESH':
                for i,m in enumerate(o.data.materials):
                    if m and m.name.startswith('foam'):
                        o.data.materials[i]=M[WHITE]
    details(spec)
    bpy.context.view_layer.update()
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/('shuttle-'+model+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_apply=True,
                                  export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
        scene,binary=read_glb(path)
    old,_=read_glb(own_glb)
    new={n['name']:n for n in scene['nodes']}
    for n in old['nodes']:
        node=new[n['name']]
        if spec.get('own') and n['name'].startswith('Wing identification'):
            continue # Columbia's USA sat on top of its flag. Use the common layout.
        for key in ('translation','rotation','scale'):
            if spec.get('late_default') and key=='scale' and n['name'].startswith(('Orbiter port wing painted flag','Wing identification')):
                continue
            if key in n:
                node[key]=n[key]
            else:
                node.pop(key,None)
        if n['name'].startswith(('Tank foam seam','Cockpit black thermal surround')):
            for p in scene['meshes'][node['mesh']]['primitives']:
                p['extras']={'lifted':True}
    target=OUT/(spec['path']+'.glb')
    workdir.cleanup()
    source=metadata(model,scene)
    write_glb(target,scene,binary)
    target.with_suffix('.SOURCE.json').write_text(json.dumps(source,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
    print(model,source['triangles'],target.stat().st_size)


if __name__=='__main__':
    for model in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []) or SPEC:
        build(model)

