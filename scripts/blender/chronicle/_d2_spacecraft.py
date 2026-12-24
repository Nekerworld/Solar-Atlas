"""Procedural exterior details shared by BepiColombo, Dawn and Ulysses."""
import sys
from math import cos, sin, pi, tau
from pathlib import Path
import random

sys.dont_write_bytecode = True
import bpy
from mathutils import Matrix, Quaternion, Vector
import _lib as L


class Exterior:
    """Keep the legacy hierarchy and its complete rest transforms."""
    def __init__(self, relative, names):
        self.path = L.ASSETS / relative
        self.old = L.nodes(self.path, names)
        g = L.glb(self.path)
        nodes = {n["name"]: n for n in g["nodes"]}
        change = Matrix.Rotation(pi / 2, 4, 'X')  # glTF +Y to Blender +Z
        self.frames = {}
        self.objects = {}
        L.reset()
        for name in names:
            raw = nodes[name]
            q = raw.get("rotation", [0, 0, 0, 1])
            local = Matrix.LocRotScale(raw.get("translation", (0,0,0)),
                                       Quaternion((q[3], *q[:3])), raw.get("scale", (1,1,1)))
            parent = self.old[name]["parent"]
            frame = change @ local @ change.inverted()
            if parent:
                frame = self.frames[parent] @ frame
            self.frames[name] = frame
            self.objects[name] = L.node(name, frame.translation, self.objects.get(parent))

    def __getitem__(self, name):
        return self.objects[name]

    def frame(self, name):
        return self.frames[name]

    def export(self, **meta):
        L.merge()
        # Batches were authored in world space. Restore legacy rotations while
        # expressing the mesh vertices in each node's local coordinate system.
        for name, obj in self.objects.items():
            inverse = self.frames[name].to_3x3().inverted().to_4x4()
            for child in obj.children:
                if child.type == 'MESH':
                    child.data.transform(inverse)
            obj.matrix_world = self.frames[name]
            bpy.context.view_layer.update()
        L.export(self.path, **meta)
        L.compare(self.old, self.path)


def palette():
    return {key: L.pbr(key, rgb, metal, rough) for key, rgb, metal, rough in (
        ('silver_mli','b8bdc1',.64,.38), ('silver_seam','81888b',.55,.48),
        ('gold_mli','c39438',.71,.32), ('gold_tape','e0b45c',.58,.38),
        ('black_mli','292c31',.22,.58), ('white_radiator','e0e1dc',.10,.48),
        ('alloy','a8aeb2',.72,.31), ('dark_alloy','464c51',.70,.38),
        ('carbon','25292d',.30,.53), ('cell_back','877a54',.35,.48),
        ('cell_dark','182539',.31,.29), ('cell_light','24374d',.40,.28),
        ('cell_busbar','b1a785',.63,.38), ('dish_brown','76513c',.46,.44),
        ('dish_black','292b2e',.22,.48), ('copper','b87e41',.58,.34),
        ('ion_grid','737e82',.76,.42), ('rtg_blue','374653',.52,.42),
        ('ceramic','ddd5bb',.14,.55),
    )}


def blanket(owner, mat, corners, nx, ny, depth=.013, seed=1):
    """One irregular folded foil field; edges remain on the support plane."""
    a,b,c,d = map(Vector,corners)
    normal = (b-a).cross(d-a).normalized()
    rng = random.Random(seed)
    verts, faces = [], []
    for j in range(ny+1):
        for i in range(nx+1):
            u,v = i/nx,j/ny
            edge = i in (0,nx) or j in (0,ny)
            if not edge:
                u += rng.uniform(-.28,.28)/nx
                v += rng.uniform(-.28,.28)/ny
            p = a.lerp(b,u).lerp(d.lerp(c,u),v)
            height = 0 if edge else depth*(.42 + .30*sin((i+j*.43)*2.2) + rng.uniform(-.26,.45))
            verts.append(p+normal*height)
    for j in range(ny):
        for i in range(nx):
            k=j*(nx+1)+i
            faces.extend(((k,k+1,k+nx+2),(k,k+nx+2,k+nx+1)))
    L.mesh(owner,mat,verts,faces)


def wrapped_box(owner, m, center, size, foil, seams, seed=1):
    x,y,z = center
    w,d,h = (v/2 for v in size)
    L.plate(owner,m['dark_alloy'],center,(2*w-.014,2*d-.014,2*h-.012))
    corners = [
        [(x-w,y-d,z-h),(x+w,y-d,z-h),(x+w,y-d,z+h),(x-w,y-d,z+h)],
        [(x+w,y+d,z-h),(x-w,y+d,z-h),(x-w,y+d,z+h),(x+w,y+d,z+h)],
        [(x+w,y-d,z-h),(x+w,y+d,z-h),(x+w,y+d,z+h),(x+w,y-d,z+h)],
        [(x-w,y+d,z-h),(x-w,y-d,z-h),(x-w,y-d,z+h),(x-w,y+d,z+h)],
        [(x-w,y-d,z+h),(x+w,y-d,z+h),(x+w,y+d,z+h),(x-w,y+d,z+h)],
        [(x-w,y+d,z-h),(x+w,y+d,z-h),(x+w,y-d,z-h),(x-w,y-d,z-h)]
    ]
    for i,points in enumerate(corners):
        blanket(owner,m[foil],points,10,8,.021,seed+i)
        for j in (0,2):
            a,b = Vector(points[j]),Vector(points[(j+1)%4])
            L.beam(owner,m[seams],a,b,.009)


def local_plate(owner, mat, frame, center, size):
    L.plate(owner,mat,frame@Vector(center),size,frame.to_3x3())


def wing(owner, m, frame, length, width, panels, *, root_gap=.22, rows=12, cols=8):
    """Rigid hinged-panel wing. Cells are single surfaces above the substrate."""
    local_plate(owner,m['dark_alloy'],frame,(0,0,root_gap/2+.025),(.105,.105,root_gap-.05))
    for s in (-1,1):
        L.beam(owner,m['alloy'],frame@Vector((0,0,.055)),frame@Vector((s*width*.43,0,root_gap)),.026)
    panel_len=(length-root_gap)/panels
    for j in range(panels):
        lo=root_gap+j*panel_len
        hi=lo+panel_len
        gap=.018
        local_plate(owner,m['cell_back'],frame,(0,0,(lo+hi)/2),(width,.042,panel_len-gap))
        for x in (-width/2+.017,width/2-.017):
            local_plate(owner,m['alloy'],frame,(x,0,(lo+hi)/2),(.023,.052,panel_len-gap))
        for zz in (lo+.017,hi-.017):
            local_plate(owner,m['cell_busbar'],frame,(0,0,zz),(width-.045,.052,.023))
        dx=(width-.064)/cols
        dz=(panel_len-.075)/rows
        for row in range(rows):
            for col in range(cols):
                x0=-width/2+.032+col*dx+.005
                z0=lo+.0375+row*dz+.006
                verts=[frame@Vector((x,-.0225,z)) for x,z in
                       ((x0,z0),(x0+dx-.01,z0),(x0+dx-.01,z0+dz-.012),(x0,z0+dz-.012))]
                L.mesh(owner,m['cell_light' if (row+col*3)%7==0 else 'cell_dark'],verts,[(0,1,2,3)])
        for s in (-1,1):
            local_plate(owner,m['dark_alloy'],frame,(s*width*.35,.029,hi-.03),(.075,.042,.08))
        # Back-face longitudinal stiffener, stays inside the edge frame.
        local_plate(owner,m['alloy'],frame,(0,.033,(lo+hi)/2),(.036,.026,panel_len-.10))


def dish(owner, m, frame, radius, depth, color, *, base=.04, feed=.48, steps=48):
    # Closed thin paraboloid with an open concave face and a narrow metal rim.
    rings=[(radius*i/8,base+depth*(i/8)**2) for i in range(9)]
    profile=[(r,z-.016) for r,z in rings]+rings[::-1]
    L.lathe(owner,m[color],profile,steps,transform=frame)
    L.lathe(owner,m['dark_alloy'],[(radius-.012,base+depth-.023),
            (radius,base+depth-.023),(radius,base+depth+.005),
            (radius-.012,base+depth+.005)],steps,transform=frame)
    L.cylinder(owner,m['alloy'],radius*.09,.0,base+.012,20,transform=frame)
    L.cylinder(owner,m['dark_alloy'],radius*.035,base,feed,12,transform=frame)
    L.cylinder(owner,m['ceramic'],radius*.065,feed-.045,feed,20,transform=frame)
    for a in (pi/2,pi/2+tau/3,pi/2+tau*2/3):
        L.tube(owner,m['alloy'],frame@Vector((radius*.79*cos(a),radius*.79*sin(a),base+depth*.79**2)),
               frame@Vector((0,0,feed-.055)),.009,8)


def ion_engine(owner,m,frame,radius=.14,depth=.20):
    # Nozzle axis points outward, with an inset accelerator grid.
    L.lathe(owner,m['dark_alloy'],[(radius*.67,0),(radius*.84,depth*.3),
            (radius,depth*.72),(radius,depth),(radius*.89,depth),
            (radius*.89,depth*.77),(radius*.72,depth*.52)],32,transform=frame)
    L.cylinder(owner,m['ion_grid'],radius*.87,depth*.78,depth*.79,32,transform=frame)
    for i in range(1,5):
        rr=radius*.85*i/5
        L.lathe(owner,m['carbon'],[(rr-.0018,depth*.797),(rr+.0018,depth*.797)],32,transform=frame)
    L.lathe(owner,m['alloy'],[(radius,depth*.87),(radius+.006,depth*.87),
            (radius+.006,depth),(radius,depth)],32,transform=frame)
