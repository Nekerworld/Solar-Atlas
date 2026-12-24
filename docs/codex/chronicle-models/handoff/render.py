# blender -b --python render.py -- 출력.png 크기 glb...   한 줄에 모델 하나, 4방향
import bpy,sys,os
from mathutils import Vector
import numpy as np
a=sys.argv[sys.argv.index('--')+1:]; out,size,fs=a[0],int(a[1]),a[2:]; V=[(1,-1.5,.6),(0,-1,0),(1,0,0),(.3,-.4,1.6)]; rows=[]
for f in fs:
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='BLENDER_EEVEE'; s.view_settings.view_transform='Standard'
    f,_,only=f.partition('#')
    for q in f.split('+'): bpy.ops.import_scene.gltf(filepath=q)
    for o in bpy.data.objects:
        if min(map(abs,o.scale))<1e-6: o.scale=(1,1,1)
    if only:
        keep=set(only.lstrip('-').split(',')); inv=only.startswith('-')
        def hit(o):
            while o:
                if o.name in keep: return True
                o=o.parent
            return False
        for o in [x for x in bpy.data.objects if x.type=='MESH' and hit(x)==inv]: bpy.data.objects.remove(o)
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.16,.2,.26,1)
    bpy.context.view_layer.update()
    P=np.array([x.matrix_world@Vector(c) for x in bpy.data.objects if x.type=='MESH' for c in x.bound_box]); lo,hi=P.min(0),P.max(0); c=Vector((lo+hi)/2); r=float(np.linalg.norm(hi-lo))/2
    l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN')); l.data.energy=2.6; l.rotation_euler=(.8,.25,.5); s.collection.objects.link(l)
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera=cam; cam.data.type='ORTHO'; cam.data.clip_end=r*20; cam.data.clip_start=r*.01
    s.render.resolution_x=s.render.resolution_y=size; row=[]
    for i,v in enumerate(V):
        d=Vector(v).normalized(); cam.location=c+d*r*4; cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); bpy.context.view_layer.update()
        m=np.array(cam.matrix_world.inverted()); q=(m[:3,:3]@P.T).T+m[:3,3]; cam.data.ortho_scale=max(np.ptp(q[:,0]),np.ptp(q[:,1]))*1.06
        cx,cy=(q[:,0].max()+q[:,0].min())/2,(q[:,1].max()+q[:,1].min())/2; cam.location+=cam.matrix_world.to_3x3()@Vector((cx,cy,0))
        t=out+f'.{i}.png'; s.render.filepath=t; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(t); row.append(np.array(im.pixels[:]).reshape(size,size,4)); bpy.data.images.remove(im); os.remove(t)
    rows.append(np.concatenate(row,1))
A=np.concatenate(rows[::-1],0); im=bpy.data.images.new('o',A.shape[1],A.shape[0]); im.pixels=A.ravel(); im.filepath_raw=out; im.file_format='PNG'; im.save(); print('SAVED',out,A.shape)
