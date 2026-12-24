"""Shared construction helpers for the four D2 early spacecraft."""
import sys
from pathlib import Path
from math import sin, cos, tau, pi
import tempfile
import random
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from mathutils import Vector, Quaternion, Matrix
import bpy

node, plate, tube, beam, lathe, cylinder, mesh = L.node, L.plate, L.tube, L.beam, L.lathe, L.cylinder, L.mesh
pbr = L.pbr

def polar(r,a,z):
    return Vector((r*cos(a),r*sin(a),z))

def ring(n,m,r,z,t=.012,steps=32):
    lathe(n,m,[(r-t,z-t),(r,z-t),(r,z+t),(r-t,z+t),(r-t,z-t)],steps)

def ellipse(n,m,center,rx,ry,depth,steps=48,rings=10):
    c=Vector(center)
    vertices=[c]
    faces=[]
    for i in range(1,rings+1):
        q=i/rings
        for j in range(steps):
            a=tau*j/steps
            vertices.append(c+Vector((rx*q*cos(a),ry*q*sin(a),depth*q*q)))
    for j in range(steps):
        k=(j+1)%steps
        faces.append((0,1+j,1+k))
        for i in range(rings-1):
            s=1+i*steps
            faces.append((s+j,s+steps+j,s+steps+k,s+k))
    mesh(n,m,vertices,faces,True)
    for j in range(steps):
        a,b=tau*j/steps,tau*(j+1)/steps
        tube(n,m,c+Vector((rx*cos(a),ry*sin(a),depth)),c+Vector((rx*cos(b),ry*sin(b),depth)),.008,6)

def panel(n,frame,substrate,cell,cell2,pivot,direction,start,end,width,rows,cols):
    """Rigid grid with a visible frame and individual slightly spaced cell fields."""
    p=Vector(pivot); d=Vector(direction); t=Vector((-d.y,d.x,0)); z=Vector((0,0,1))
    angle=__import__('math').atan2(d.y,d.x)
    length=end-start
    plate(n,substrate,p+d*((start+end)/2),(length,width,.027),angle)
    for x in (start,end):
        plate(n,frame,p+d*x,(.033,width+.025,.043),angle)
    for y in (-width/2,width/2):
        plate(n,frame,p+d*((start+end)/2)+t*y,(length,.025,.042),angle)
    pitch=length/rows; span=width/cols
    for i in range(rows):
        for j in range(cols):
            c=p+d*(start+(i+.5)*pitch)+t*((j+.5)*span-width/2)+z*.015
            a=d*(pitch*.472); b=t*(span*.460)
            mesh(n,cell2 if (i*13+j*7)%11==0 else cell,[c-a-b,c+a-b,c+a+b,c-a+b],[(0,1,2,3)])
    for x in (start+.06,end-.06):
        plate(n,frame,p+d*x-z*.023,(.04,width,.015),angle)
    for y in (-width*.32,width*.32):
        plate(n,frame,p+d*((start+end)/2)+t*y-z*.023,(length,.028,.016),angle)

def preserve_rotation(n,quaternion):
    """Keep inherited GLB local axes while retaining assembled world geometry."""
    L.merge()
    q=Quaternion(quaternion).normalized()
    for child in n.children:
        if child.type=='MESH':
            child.data.transform(q.inverted().to_matrix().to_4x4())
    n.rotation_mode='QUATERNION'
    n.rotation_quaternion=q
    bpy.context.view_layer.update()

ARRAY_QUATS=[
    (.5171627402,.4822269082,-.4822268784,-.5171626806),
    (.5171627402,.4822269082,.4822268784,.5171626806),
    (.7071066499,.7071068883,0,0),
    (0,0,-.7071068287,-.7071068287)]
HGA_QUAT=(0,0,0,-1)

def finish(rel,asset,references,dims,motion,notes):
    path=L.ASSETS/'library'/rel
    L.export(path,asset=asset,references=references,reference_dimensions_m=dims,articulation=motion,notes=notes)
    return path

def foil_face(n,mats,center,u,v,norm,w,h,cols=10,rows=8):
    """Triangular creases on a fitted blanket, with irregular folded highlights."""
    rng=random.Random(92+int(sum(center)*100))
    c=Vector(center); u=Vector(u); v=Vector(v); norm=Vector(norm)
    pts=[]
    for j in range(rows+1):
        for i in range(cols+1):
            x=(i/cols-.5)*w; y=(j/rows-.5)*h
            edge=i in (0,cols) or j in (0,rows)
            if not edge:
                x+=rng.uniform(-.23,.23)*w/cols; y+=rng.uniform(-.25,.25)*h/rows
            depth=.003 if edge else rng.uniform(.002,.023)
            pts.append(c+u*x+v*y+norm*depth)
    for j in range(rows):
        for i in range(cols):
            a=j*(cols+1)+i; b=a+1; c1=a+cols+1; d=c1+1
            for face in ((a,b,d),(a,d,c1)):
                mesh(n,mats[rng.randrange(len(mats))], [pts[k] for k in face],[(0,1,2)])
