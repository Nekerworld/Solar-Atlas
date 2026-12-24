"""Build the shuttle-era LC-39B and STS-1 LC-39A exterior GLBs in Blender."""
import sys
from math import atan2, cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from _lib import cylinder, lathe, mesh, node, plate, pbr, truss, tube

FT = .3048
GRADE, TRENCH_BOTTOM = -8.1, -16.2
MLP_BOTTOM = -25 * FT
FSS = (19.7000007629, 8.5, 0)
RSS = (25.7960014343, 2.40399980545, 0)
RSS_REST = -2 * atan2(.7925626039505, .6097905635834)
CREW = (13.6040000916, 5.5599999428, 40.0999984741)
GOX = (13.6040000916, 5.53999996185, 55.2000007629)
ARM_TRAVEL = .43 * 180
RSS_TRAVEL = -91
HALF_TRENCH = 29 * FT

NASA_PAD = "https://www3.nasa.gov/centers/kennedy/pdf/168440main_LC39-06.pdf"
NASA_MLP = "https://ntrs.nasa.gov/api/citations/20050172128/downloads/20050172128.pdf#page=56"
NASA_STS1 = "https://www.nasa.gov/history/40-years-ago-space-shuttle-columbia-rolls-out-to-launch-pad-39a/"
NASA_COUNTDOWN = "https://www.nasa.gov/history/40-years-ago-the-countdown-begins-for-sts-1-first-launch-attempt-scrubbed/"
PHOTO = "docs/codex/chronicle-models/handoff/photos/d4_lc39_mech.jpg"


# Rectangular members and folded-angle rail posts from lc39b-saturn-ib.py.
def beam(owner, mat, start, end, width, depth=None):
    start, end = Vector(start), Vector(end)
    rotation = (end - start).to_track_quat("Z", "Y")
    corners = [p + rotation @ Vector((s * width / 2, t * (depth or width) / 2, 0))
               for p in (start, end) for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    mesh(owner, mat, corners, [(j, (j + 1) % 4, (j + 1) % 4 + 4, j + 4) for j in range(4)])


def rail(owner, mat, start, end, count, height=1.05):
    start, end = Vector(start), Vector(end)
    up = Vector((0, 0, height))
    beam(owner, mat, start + up, end + up, .075)
    for i in range(count + 1):
        p = start.lerp(end, i / count)
        mesh(owner, mat, [a + Vector(delta) for a in (p, p + up)
                          for delta in ((-.052, 0, 0), (0, 0, 0), (0, .052, 0))],
             [(0, 1, 4, 3), (1, 2, 5, 4)])


def prism(owner, mat, bottom, top):
    count = len(top)
    mesh(owner, mat, bottom + top, [tuple(reversed(range(count))), tuple(range(count, 2 * count)),
                                    *((i, (i + 1) % count, (i + 1) % count + count, i + count)
                                      for i in range(count))])


def arc_point(angle, radius, z):
    return RSS[0] + radius * cos(radians(angle)), RSS[1] + radius * sin(radians(angle)), z


def hardstand(pad, m):
    # Saturn IB trench shoulders, dark liner, rail-mounted wedge and bottom slab,
    # adapted to the legacy shuttle ground datum and chamfered pad perimeter.
    w = HALF_TRENCH
    for sign in (-1, 1):
        outline = [(w, -48.5), (42, -48.5), (53.55, -36), (53.55, 36), (42, 48.5), (w, 48.5)]
        if sign < 0:
            outline.reverse()
        prism(pad, m["concrete"], [(sign*x, y, TRENCH_BOTTOM) for x, y in outline],
              [(sign*x, y, GRADE - .025) for x, y in outline])
        plate(pad, m["liner"], (sign*(w-.13), 0, -12.11), (.23, 96.99, 7.94))
        plate(pad, m["steel"], (sign*(w+.28), 0, GRADE+.055), (.56, 96.7, .11))
        plate(pad, m["deck"], (sign*(w-.46), 0, TRENCH_BOTTOM+.23), (.4, 96.8, .27))
        for k in (-1, 1):
            rail(pad, m["rail"], (sign*(w+.72), k*24, GRADE),
                 (sign*(w+.72), k*47.5, GRADE), 8)
        for y in range(-42, 43, 7):
            plate(pad, m["liner"], (sign*(w-.29), y, -12.06), (.09, .27, 7.87))
        # Flush apron strip and recessed utility covers.
        plate(pad, m["paving"], (sign*19, 0, GRADE+.005), (18, 94, .06))
        for y in range(-42, 43, 7):
            plate(pad, m["deck"], (sign*29, y, GRADE+.029), (.88, 1.7, .07))
    plate(pad, m["liner"], (0, 0, TRENCH_BOTTOM+.11), (2*w, 97, .22))
    sections = [(-13, -15.75), (-8, -14.36), (-3.5, -10.42), (0, -9.5),
                (2.7, -10.1), (8.3, -14.05), (14.4, -15.75)]
    for (a, za), (b, zb) in zip(sections, sections[1:]):
        beam(pad, m["brick"] if b <= 0 else m["liner"], (0, a, za), (0, b, zb), 16.45, .38)
    for x in (-7.9, 7.9):
        for y in (-10, 8, 18):
            plate(pad, m["steel"], (x, y, -15.8), (.45, 4.2, .46))
    for r in (27.57, 28.19):
        angles = range(-119, -15, 4)
        for a, b in zip(angles, list(angles)[1:]):
            beam(pad, m["steel"], arc_point(a, r, GRADE+.09), arc_point(b, r, GRADE+.09), .10, .13)
        for a in range(-118, -16, 4):
            beam(pad, m["deck"], arc_point(a, r-.26, GRADE+.025), arc_point(a, r+.26, GRADE+.025), .14, .07)
    # Drainage slots and crawlerway strips stop at the pad boundary.
    for x in (-19, 19):
        for y in (-34, 34):
            plate(pad, m["paving"], (x, y, GRADE+.02), (8.7, 28.5, .08))
    for y in (-33.5, 33.5):
        for x in (-34, -25, 25, 34):
            plate(pad, m["rail"], (x, y, GRADE+.068), (3.8, .13, .012))


def platform(mlp, pad, m):
    # Saturn IB MLP segmented slab, two-storey fascias, pedestals and service piping.
    # Divide the shuttle slab at all three individual exhaust openings.
    edge_x, edge_y = 80*FT, 67.5*FT
    cuts = [(-4.1, 4.1, -13, -4.08), (-9.15, -3.27, -3.45, 3.45), (3.27, 9.15, -3.45, 3.45)]
    xs = sorted({-edge_x, edge_x, *(value for a,b,_,_ in cuts for value in (a,b))})
    ys = sorted({-edge_y, edge_y, *(value for _,_,c,d in cuts for value in (c,d))})
    verts, faces = [], []

    def quad(*points):
        base = len(verts)
        verts.extend(points)
        faces.append(tuple(range(base, base+4)))

    def solid(x, y):
        return abs(x) < edge_x and abs(y) < edge_y and not any(a < x < b and c < y < d for a,b,c,d in cuts)

    for a,b in zip(xs, xs[1:]):
        for c,d in zip(ys, ys[1:]):
            mx, my = (a+b)/2, (c+d)/2
            if not solid(mx, my):
                continue
            quad((a,c,0), (b,c,0), (b,d,0), (a,d,0))
            z = MLP_BOTTOM
            quad((a,d,z), (b,d,z), (b,c,z), (a,c,z))
            for outside, start, end in ((not solid(mx,c-.01),(a,c),(b,c)),
                                         (not solid(b+.01,my),(b,c),(b,d)),
                                         (not solid(mx,d+.01),(b,d),(a,d)),
                                         (not solid(a-.01,my),(a,d),(a,c))):
                if outside:
                    quad((*start,z), (*end,z), (*end,0), (*start,0))
    mesh(mlp, m["deck"], verts, faces)
    for a,b,c,d in cuts:
        for x in (a,b):
            plate(mlp, m["liner"], (x, (c+d)/2, -3.72), (.14, d-c-.13, 7.42))
        for y in (c,d):
            plate(mlp, m["liner"], ((a+b)/2, y, -3.72), (b-a+.11, .12, 7.42))
    for s in (-1,1):
        for x in (-16, 3.5, 17.7):
            y = 15.2*s
            plate(pad, m["concrete"], (x, y, GRADE+.08), (4.3, 4.3, .16))
            cylinder(pad, m["steel"], 1.13, GRADE+.15, MLP_BOTTOM, 10, (x,y))
        for z in (-.17, -3.78, MLP_BOTTOM+.19):
            plate(mlp, m["steel"], (0, s*(edge_y+.06), z), (2*edge_x+.17, .2, .22))
            plate(mlp, m["steel"], (s*(edge_x+.075), 0, z), (.2, 2*edge_y-.09, .22))
        for j in range(13):
            x = -22.8 + j*3.8
            plate(mlp, m["steel"], (x,s*(edge_y+.075), -3.79), (.34,.24,7.34))
            if j % 3 != 0:
                for z in (-1.8,-5.29):
                    plate(mlp, m["liner"], (x+1.55,s*(edge_y+.021), z), (1.94,.12,1.42))
                    for dz in (-.39, 0, .39):
                        plate(mlp, m["steel"], (x+1.55,s*(edge_y+.11), z+dz), (1.83,.12,.12))
        for j in range(9):
            y = -18 + 4.5*j
            plate(mlp, m["steel"], (s*(edge_x+.084), y, -3.81), (.25,.27,7.42))
        rail(mlp, m["rail"], (-23.9,s*20.13,.02), (23.9,s*20.13,.02), 13)
        rail(mlp, m["rail"], (s*23.93,-20.13,.02), (s*23.93,20.13,.02), 11)
        for j in range(3):
            y = s*(14.1+j*.62)
            tube(mlp, m["pipe"], (-19,y,.33), (20,y,.33), .15+j*.034, 8)
            tube(mlp, m["pipe"], (20,y,.33), (22,y,1.5), .15+j*.034, 8)
        for x in (-17,-10,0,9,19):
            plate(mlp, m["steel"], (x,s*14.71,.14), (.45,2.0,.26))
        for x in (-6.13, 6.13):
            # Low hold-down castings surround each booster well.
            for dx in (-1.47, 1.47):
                plate(mlp, m["steel"], (x+dx,s*3.57,.18), (.81, .78, .36))
        for y in (10.6, -11.8):
            plate(mlp, m["liner"], (s*15,y,.83), (4.7, 2.65, 1.66))
            plate(mlp, m["steel"], (s*15,y,1.68), (4.85, 2.8, .16))
    # Twin tail service masts outside the SSME opening.
    for s in (-1, 1):
        x, y = s*4.86, -9.6
        plate(mlp, m["steel"], (x,y,2.4), (1.18,1.83,4.8))
        plate(mlp, m["pipe"], (x,y,4.87), (1.33,2.02,.36))
        plate(mlp, m["liner"], (x-s*.63,y,3.2), (.21,1.27,1.26))
        for j in (-1, 1):
            tube(mlp, m["pipe"], (x+s*.7,y+j*.46,.29), (x+s*.7,y+j*.46,4.46), .095, 8)


def fixed_tower(fss, m):
    x,y,_ = FSS
    levels = [GRADE, GRADE+27*FT, *(GRADE+(27+20*j)*FT for j in range(1,12))]
    roof = 91.44-80*FT
    L.tower(fss,m["frame"],(x,y),(12.192,12.192),[*levels,roof],.69,member=beam)
    for u in (-1,1):
        for v in (-1,1):
            plate(fss,m["concrete"],(x+u*6.1,y+v*6.1,GRADE+.44),(2.18,2.18,.88))
    plate(fss,m["deck"],(x+.94,y+1.69,(roof+GRADE)/2),(3.33,3.12,roof-GRADE))
    for k,(z,next_z) in enumerate(zip(levels[1:], [*levels[2:],roof])):
        plate(fss,m["deck"],(x,y,z-.135),(12.22,12.22,.27))
        plate(fss,m["frame"],(x,y+6.16,z-.47),(12.0,.37,.58))
        plate(fss,m["liner"],(x+.85,y+.09,z+1.23),(1.28,.14,2.49))
        plate(fss,m["steel"],(x-3.55,y+3.8,z+.76),(2.13,1.35,1.50))
        for v in (-1,1):
            rail(fss,m["rail"],(x-5.87,y+v*6.2,z),(x+5.87,y+v*6.2,z),4)
        # Alternating stair runs leave the center of the truss open.
        for v in (-.56,.56):
            beam(fss,m["steel"],(x+4.47+v,y+(-1)**k*4.34,z+.12),
                 (x+4.47+v,y-(-1)**k*4.34,next_z-.12),.14)
        for j in range(8):
            f = (j+.6)/8.3
            plate(fss,m["deck"],(x+4.47,y+(-1)**k*4.34*(1-2*f),z+(next_z-z)*f),
                  (1.23,.48,.14))
    for j in range(6):
        py = y + (j-2.5)*.86
        foot = (x+6.32,py,GRADE+.18)
        end = (x+6.32,py,levels[-1-j%4]-.5)
        tube(fss,m["pipe"],foot,end,.125+j*.017,8)
        for z in levels[2::2]:
            if z<end[2]:
                beam(fss,m["steel"],(x+5.7,py,z),(x+6.53,py,z),.14)
    plate(fss,m["deck"],(x,y,roof-.18),(12.27,12.27,.36))
    cylinder(fss,m["steel"],1.18,roof,roof+1.45,12,(x,y))
    for yy in (-.74,.74):
        truss(fss,m["frame"],(x-7.3,y+yy,roof+.76),(x+10.25,y+yy,roof+.76),
              (0,0,1.82),7,.17,member=beam)
        beam(fss,m["frame"],(x-7.3,y+yy,roof+.76),(x-7.3,y+yy,roof+2.58),.19)
        beam(fss,m["frame"],(x+10.25,y+yy,roof+.76),(x+10.25,y+yy,roof+2.58),.19)
    plate(fss,m["steel"],(x+8.3,y,roof+1.97),(3.93,2.14,1.66))
    tube(fss,m["steel"],(x-6.65,y,roof+.85),(x-6.65,y,roof-1.05),.049,6)
    lathe(fss,m["white"],[(.51,roof),(.39,roof+6.8),(.24,roof+20.25),(.12,91.44)],
          12,(x,y),caps=True)
    # Cropped lightning down-leads stay within the hardstand scene.
    for anchor_x in (-34, 47):
        tube(fss,m["steel"],(x,y,90.82),(anchor_x,43.2,GRADE+.28),.035,6)


def swing_arm(owner, fss, m, pivot, start, end, oxygen):
    a,b = Vector(start),Vector(end)
    direction = b-a
    direction.z = 0
    angle = atan2(direction.y,direction.x)
    across = Vector((-sin(angle),cos(angle),0))
    width = 1.48 if not oxygen else 1.68
    h = 2.05 if not oxygen else 1.48
    # A narrow hinge link clears the legacy corner while the truss swings past.
    a += direction.normalized()*(3.85 if oxygen else 6.30)
    joint = Vector(pivot)
    if oxygen:
        a.z = b.z = 56.32
    if oxygen:
        beam(owner,m["frame"],joint,a+Vector((0,0,.46)),.27)
        beam(owner,m["steel"],joint+Vector((0,0,.44)),a+Vector((0,0,.86)),.17)
    else:
        drop = Vector((0,0,-.62))
        beam(owner,m["frame"],joint,joint+drop,.29)
        beam(owner,m["frame"],joint+drop,a+drop,.25)
        beam(owner,m["steel"],a+drop,a+Vector((0,0,.32)),.21)
    row = a.lerp(b,.5)
    plate(owner,m["deck"],row,((b-a).length,width,.19),angle)
    for s in (-1,1):
        shift = across*s*width/2
        truss(owner,m["frame"],a+shift,b+shift,(0,0,h),8,.136,member=beam)
        beam(owner,m["frame"],a+shift,a+shift+Vector((0,0,h)),.16)
        beam(owner,m["frame"],b+shift,b+shift+Vector((0,0,h)),.16)
    cylinder(fss,m["steel"],.32,pivot[2]-.7,pivot[2]+.94,12,pivot[:2])
    if oxygen:
        lathe(owner,m["white"],[(1.88,56.2),(1.89,56.39),(1.66,56.67),(1.30,57.05),(.69,57.43),(.12,57.5)],
              32,(end[0],end[1]),caps=True)
        for s in (-1,1):
            tube(owner,m["pipe"],a+across*.38*s+Vector((0,0,.32)),
                 b+across*.38*s+Vector((0,0,.32)),.124,8)
    else:
        room = b + Vector((0,0,.94))
        plate(owner,m["white"],room,(2.27,2.58,2.17),angle)
        plate(owner,m["pipe"],room+Vector((0,0,1.12)),(2.48,2.73,.16),angle)
        side = room+across*1.3
        plate(owner,m["liner"],side+Vector((0,0,.14)),(1.09,.05,.65),angle)


def rotating_structure(rss, fss, m):
    angle = radians(-46)
    along = Vector((cos(angle),sin(angle),0))
    across = Vector((-sin(angle),cos(angle),0))
    origin = Vector(RSS)

    def at(u,v,z):
        return origin+u*along+v*across+Vector((0,0,z))

    # Closed transfer room, open framing, outboard A-frame and rail carriage.
    # Set the rigid mesh in the launch-ready rollback pose.
    cylinder(fss,m["steel"],.79,GRADE,61.6,16,RSS[:2])
    for z in (15.5,23.8,32.15,40.5,48.85,55.1,60.2):
        cylinder(rss,m["frame"],1.012,z-.22,z+.22,16,RSS[:2])
    for v in (-4.4,4.4):
        for j,z in enumerate((23.8,32.15,40.5,48.85,55.1)):
            truss(rss,m["frame"],at(8.75,v,z),at(24.5,v,z),(0,0,2.15),5,.24,member=beam)
            rail(rss,m["rail"],at(8.8,v,z+.22),at(24.7,v,z+.22),7)
            if j<4:
                upper = (32.15,40.5,48.85,55.1)[j]
                beam(rss,m["frame"],at(23.9,v,z),at(9,v,upper),.28)
        beam(rss,m["frame"],at(8.8,v,24),at(25.2,v,60.2),.41)
        beam(rss,m["frame"],at(24.5,v,23.8),at(24.5,v,60.2),.58)
        for z in (23.8,32.15,40.5,48.85,55.1):
            beam(rss,m["frame"],at(1,0,z+.75),at(8.8,v,z),.49)
    for z in (23.8,32.15,40.5,48.85,55.1):
        plate(rss,m["deck"],at(16.7,0,z),(16,9.05,.34),angle)
        plate(rss,m["deck"],at(4.94,0,z),(7.47,1.36,.26),angle)
    for u in (8.8,12.05,19.1,25.25):
        beam(rss,m["frame"],at(u,-4.5,55.1),at(u,4.5,60.2),.37)
        beam(rss,m["frame"],at(u,4.5,55.1),at(u,-4.5,60.2),.37)
    # Vary the siding at the door and adjacent enclosed equipment shaft.
    plate(rss,m["siding"],at(16.15,.58,41.1),(13.2,6.8,23.55),angle)
    plate(rss,m["white"],at(16.15,.58,53.12),(13.55,7.17,.49),angle)
    plate(rss,m["liner"],at(22.81,.57,41.55),(.2,5.42,16.8),angle)
    for i in range(9):
        plate(rss,m["pipe"],at(22.96,.57,34.01+i*1.84),(.18,5.26,1.56),angle)
    for side in (-1,1):
        for j in range(19):
            plate(rss,m["pipe"],at(10.04+j*.675,.58+side*3.43,41.0),(.097,.09,23.31),angle)
    plate(rss,m["steel"],at(9.42,-2.48,38.9),(2.55,3.1,31.12),angle)
    for z in (29.1,37.5,46,54.34):
        plate(rss,m["liner"],at(8.10,-2.48,z),(.11,1.52,2.43),angle)
    shoe = Vector(arc_point(-18,27.88,GRADE+.65))
    plate(rss,m["liner"],shoe,(1.58,1.72,.53),radians(-18))
    for angle_offset in (-1.02,1.02):
        a = -18+angle_offset
        for r in (27.57,28.19):
            tube(rss,m["steel"],arc_point(a,r-.105,GRADE+.413),
                 arc_point(a,r+.105,GRADE+.413),.24,10)
    leg_head = shoe+Vector((0,0,10.1))
    beam(rss,m["frame"],shoe+Vector((0,0,.25)),leg_head,.79)
    for v in (-4.1,4.1):
        beam(rss,m["frame"],leg_head,at(23.6,v,25.95),.64)
        beam(rss,m["steel"],leg_head+Vector((0,0,1.1)),at(19.3,v,32.15),.31)
    beam(rss,m["steel"],at(8.5,0,24),at(1.0,0,15.5),.61)


def escape_equipment(pad, fss, m, early):
    tip = 58.809349 if early else 51.8
    for y in (15.3,16.8):
        tube(fss,m["steel"],(19.0,y,40.4),(tip-.45,y,GRADE+.76),.039,7)
        plate(pad,m["concrete"],(tip-1.38,y,GRADE+.29),(2.76,1.23,.58))
    plate(fss,m["deck"],(19.55,15.6,40.15),(6.2,3.45,.28))
    for j in range(3 if early else 7):
        x = 16.9+j*.66
        plate(fss,m["steel"],(x,16.1,39.86),(.45,.68,.16))
        rail(fss,m["frame"],(x-.22,15.79,39.9),(x-.22,16.41,39.9),2,.54)


def build(early):
    L.reset()
    palette = dict(
        concrete=("ada79b",0,.92), paving=("928a7a",0,.89), deck=("666e70",.35,.73),
        liner=("35383a",.22,.86), brick=("764f3f",.05,.89), steel=("60676a",.47,.63),
        pipe=("b0b2ae",.48,.54), rail=("ac9d6d",.33,.58), white=("e1dfd4",.15,.58),
        siding=("b9bbb3",.37,.64), frame=(("915e4b" if early else "848883"),.38,.66))
    mats = {name:pbr(name,*values) for name,values in palette.items()}
    wrapper = node("LC39A_STS1") if early else None
    root = node("LC39B",parent=wrapper)
    node("attach_vehicle",parent=root)
    pad = node("pad", (0,0,GRADE),root)
    mlp = node("mlp",parent=root)
    fss = node("fss",FSS,root)
    rss = node("rss",RSS,fss)
    crew = node("orbiter_access_arm",CREW,fss)
    gox = node("gox_vent_arm",GOX,fss)
    hardstand(pad,mats)
    platform(mlp,pad,mats)
    fixed_tower(fss,mats)
    rotating_structure(rss,fss,mats)
    swing_arm(crew,fss,mats,CREW,CREW,(4.05,-8.55,40.0999984741),False)
    swing_arm(gox,fss,mats,GOX,GOX,(.12,0,55.2000007629),True)
    escape_equipment(pad,fss,mats,early)
    L.merge()
    # Keep the original RSS local quaternion. Shapes above are in world rest coordinates.
    inverse_rest = Matrix.Rotation(-RSS_REST,4,"Z")
    for child in rss.children:
        child.data.transform(inverse_rest)
    rss.rotation_euler.z = RSS_REST

    relative = "library/audit_fixes/lc39a_sts1.glb" if early else "ground/lc39b-shuttle.glb"
    notes = [
        "Legacy attachment, nominal world extents, pad translation and existing pivots are retained. +Y is up, FSS on +X; surveyed azimuth is not applied.",
        "Estimated in the legacy envelope: shortened/lowered tower and floor spacing at the mast interface, RSS bridge and rail offsets, shuttle exhaust aperture trims, deflectors, road layout and slidewire routing.",
        "Estimated details and finishes: lattice, stair and pipe layout, service room ribs, doors, lights omitted, hardstand tones and structural paint intensity. STS-1 finish follows the reddish FSS visible in the supplied aerial view.",
        "RSS is exported rolled back for launch. Ground rail and bogie are shortened to the modeled hardstand. The published 120 degree swing and 160 ft radius describe the real structure; the model follows its own displayed stop positions.",
        "Model pose sequence: keep both arms at their exported 0 degree pose during RSS motion. With the RSS rolled back, rotate the arms to their retracted angles for launch. Other simultaneous poses can intersect.",
        "Published OAA and GOX lengths differ from the model because existing pivots and shuttle placement constrain the visible spans. The hydrogen intertank arm and the separate GOX hood lift are omitted. The modeled GOX hood is already raised.",
        "Platform top is the vehicle origin at Y=0. Reference pad grade Y=-8.1 m; outer concrete skirts extend to trench floor Y=-16.2 m. Use that lowest height for the surrounding app ground.",
        "Shuttle and external tank are separate mission assets. The STS-1 comparison uses the existing Columbia with the white ET."
    ]
    L.export(L.ASSETS/relative,
             asset="LC-39A · STS-1 (April 1981)" if early else "LC-39B · Space Shuttle era",
             references=[NASA_PAD,NASA_MLP,*([NASA_STS1,NASA_COUNTDOWN] if early else [])],
             reference_dimensions_m=dict(mlp_length=160*FT,mlp_width=135*FT,mlp_height=25*FT,
                                         pad_grade_y=GRADE,trench_floor_y=TRENCH_BOTTOM,
                                         trench_width=2*HALF_TRENCH,
                                         fss_mast_tip_y=91.44,fss_actual_height_above_grade=347*FT,
                                         rss_actual_room_length=102*FT,rss_actual_width=50*FT,
                                         rss_actual_height=130*FT,rss_actual_rotation_radius=160*FT),
             articulation={
                 "orbiter_access_arm":dict(axis=[0,1,0],extended_deg=0,retracted_deg=ARM_TRAVEL),
                 "gox_vent_arm":dict(axis=[0,1,0],extended_deg=0,retracted_deg=ARM_TRAVEL,
                                     hood="raised"),
                 "rss":dict(axis=[0,1,0],retracted_deg=0,service_deg=RSS_TRAVEL,
                            reference_travel_deg=120,
                            required_arm_pose_deg=dict(orbiter_access_arm=0,gox_vent_arm=0))},
             notes=notes,provided_photo=PHOTO)


if __name__ == "__main__":
    for early_variant in (False,True):
        build(early_variant)
