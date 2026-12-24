"""Geometry and replacement helpers for the D1 spacecraft."""
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

import _lib as L
from _lib import lathe, mesh, node, plate

STOP = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
TO_BLENDER = Matrix.Rotation(pi/2, 3, 'X')
# Authored rotations in the original MESSENGER and MOM GLBs. Read them from a
# fixed reference so rebuilding a replacement cannot compound roundoff.
PROBE_ROTATIONS = {
    "array_0": (0.4822269082069397, -0.5171626806259155, 0.4822268784046173, 0.5171627402305603),
    "array_1": (0.4822269082069397, 0.5171626806259155, -0.4822268784046173, 0.5171627402305603),
    "hga": (0, -1, 0, 4.371138828673793e-08),
}


def replace_asset(path, builder, names):
    if STOP.exists():
        print("STOP")
        return
    previous = L.nodes(path, names)
    builder(path)
    L.compare(previous, path)


def frame(origin, normal):
    return Matrix.Translation(origin) @ Vector(normal).to_track_quat('Z', 'Y').to_matrix().to_4x4()


def preserve_probe_axes():
    L.merge()
    for name, (x, y, z, w) in PROBE_ROTATIONS.items():
        owner = bpy.data.objects[name]
        children = [(child, child.matrix_world.copy()) for child in owner.children]
        owner.rotation_mode = 'QUATERNION'
        owner.rotation_quaternion = (TO_BLENDER @ Quaternion((w, x, y, z)).to_matrix()
                                     @ TO_BLENDER.inverted()).to_quaternion()
        bpy.context.view_layer.update()
        for child, matrix in children:
            child.matrix_world = matrix
        bpy.context.view_layer.update()


def local_axis(owner, world_axis):
    local = owner.matrix_world.to_quaternion().inverted() @ Vector(world_axis)
    return [round(value, 7) for value in (local.x, local.z, -local.y)]


def probe_nodes(root_name, x, z, antenna_z):
    root = node(root_name)
    return (node("bus", parent=root), node("hga", (0, 0, antenna_z), root),
            [node(f"array_{i}", (s*x, 0, z), root) for i, s in enumerate((-1, 1))])


def quilt(owner, foil, origin, across, up, size, seed):
    """Low relief insulated panel, wrinkled toward the seam attachments."""
    across, up = Vector(across), Vector(up)
    normal = across.cross(up)
    cols, rows = 18, 15
    vertices, faces = [], []
    for j in range(rows+1):
        v = j/rows
        for i in range(cols+1):
            u = i/cols
            envelope = (.25+.75*sin(pi*v)**.6) * sin(pi*u)**.55
            phase = 7*tau*u + 1.4*sin(9*v+seed) + .6*sin(tau*(u-2*v)+seed)
            height = .028*envelope*(cos(phase)**5 + .40*sin(33*v+24*u+seed))
            vertices.append(Vector(origin)+across*((u-.5)*size[0])+up*((v-.5)*size[1])+normal*height)
    for j in range(rows):
        for i in range(cols):
            a = i+j*(cols+1)
            b = a+cols+1
            faces.extend(((a, a+1, b), (b, a+1, b+1)) if (i+j)%2
                         else ((a, a+1, b+1), (a, b+1, b)))
    mesh(owner, foil, vertices, faces, smooth=True)


def solar_panel(owner, m, center, width, chord, *, striped=False):
    x, y, z = center
    plate(owner, m["back"], center, (width, .037, chord))
    for side in (-1, 1):
        plate(owner, m["rim"], (x, y, z+side*(chord/2-.014)), (width, .050, .028))
        plate(owner, m["rim"], (x+side*(width/2-.014), y, z), (.028, .050, chord-.056))
        plate(owner, m["rim"], (x, y+.022, z+side*chord*.27), (width-.056, .012, .027))
    cols, rows = (18, 27) if striped else (24, 20)
    dx, dz = (width-.073)/cols, (chord-.073)/rows
    for i in range(cols):
        u = x-width/2+.0365+i*dx
        for j in range(rows):
            v = z-chord/2+.0365+j*dz
            tone = (13*i+17*j) % 11
            material = (m["mirror"][int(tone > 7)] if striped and j%3 != 1
                        else m["cell"][0 if tone < 7 else 1 if tone < 10 else 2])
            face_y = y-.021
            mesh(owner, material, [(u, face_y, v), (u+dx-.0035, face_y, v),
                                   (u+dx-.0035, face_y, v+dz-.004), (u, face_y, v+dz-.004)],
                 [(0, 1, 2, 3)])


def propulsion(owner, m, at, direction, radius, length):
    transform = frame(at, direction)
    lathe(owner, m["metal"], [(.42*radius, 0), (.58*radius, length*.5),
                             (radius, length), (.86*radius, length),
                             (.34*radius, length*.25)], 20, transform=transform)
    lathe(owner, m["dark"], [(.34*radius, length*.25), (0, length*.25)], 20,
          transform=transform)
