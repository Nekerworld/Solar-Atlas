"""Generate the four D1 lunar assets with Blender in background mode."""

from math import atan2, cos, degrees, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


ISRO_3 = "https://www.isro.gov.in/Chandrayaan3_Details.html"
ISRO_3_SPECS = "https://surveyofindia.gov.in/documents/circulars/document-69599-T-1200_merged.pdf#page=25"
ISRO_2 = "https://www.isro.gov.in/media_isro/pdf/GSLVMkIII_M1.pdf#page=9"
CHINA_REFERENCES = [
    "https://www.cnsa.gov.cn/n6758823/n6758838/c6808659/content.html",
    "https://www.planetary.org/space-images/change-4-lander-from-yutu-2",
    "https://www.planetary.org/articles/change4-deploys-yutu-2",
    "https://issibj.ac.cn/publications/taikong/202201/P020240923508086211312.pdf",
    "https://virtualsim.nuaa.edu.cn/file/up_document/2021/06/OeWllxPN4k6JMZqK.pdf",
]


def materials():
    palette = {
        "gold_mli": ("dba946", .70, .35),
        "gold_seams": ("9a6327", .65, .49),
        "silver_mli": ("c1c9d0", .72, .37),
        "dark_blanket": ("343335", .19, .67),
        "white_thermal": ("e0e0d7", .12, .44),
        "aluminum": ("aab0b5", .67, .38),
        "machined_alloy": ("60656a", .76, .40),
        "black_structure": ("292a29", .30, .59),
        "carbon": ("353633", .35, .60),
        "brown_ramp": ("665446", .21, .72),
        "steel_tread": ("817a64", .69, .53),
        "gold_wheel": ("b38946", .65, .52),
        "cell_blue": ("242e55", .42, .30),
        "cell_blue_alt": ("303d65", .41, .34),
        "cell_black": ("252934", .38, .31),
        "cell_black_alt": ("303440", .36, .35),
        "cell_carrier": ("5e6064", .54, .47),
        "glass": ("202a37", .52, .20),
    }
    return {name: L.pbr(name, *settings) for name, settings in palette.items()}


def quilt(owner, material, bottom_a, bottom_b, top_a, top_b, columns, rows, depth, rng):
    """Faceted blanket with displaced folds, with the mounting perimeter pinned."""
    bottom_a, bottom_b, top_a, top_b = map(Vector, (bottom_a, bottom_b, top_a, top_b))
    normal = (bottom_b-bottom_a).cross(top_a-bottom_a).normalized()
    vertices = []
    for row in range(rows+1):
        for col in range(columns+1):
            u, v = col/columns, row/rows
            inner = 0 < col < columns and 0 < row < rows
            if inner:
                u += rng.uniform(-.30, .30)/columns
                v += rng.uniform(-.29, .29)/rows
            base = bottom_a.lerp(bottom_b, u).lerp(top_a.lerp(top_b, u), v)
            ridge = (sin(u*15+v*18)+.45*cos(u*40-v*24))*.43
            offset = depth*(ridge+rng.uniform(-.47, .47)) if inner else 0
            vertices.append(base + normal*offset)
    triangles = []
    for row in range(rows):
        for col in range(columns):
            a = row*(columns+1)+col
            b, c, d = a+1, a+columns+2, a+columns+1
            triangles.extend(((a,b,d), (b,c,d)) if (col+row)%2 else ((a,b,c), (a,c,d)))
    L.mesh(owner, material, vertices, triangles)


def grid(owner, mat, a, b, c, tiles, dark=False):
    """A framed solar-cell field. The corner order defines the cell face normal."""
    a, b, c = map(Vector, (a, b, c))
    u, v = b-a, c-a
    outward = u.cross(v).normalized()
    rot = Matrix((u.normalized(), v.normalized(), outward)).transposed()
    L.plate(owner, mat["cell_carrier"], a+(u+v)/2, (u.length, v.length, .018), rot)
    cols, rows = tiles
    colors = ("cell_black", "cell_black_alt") if dark else ("cell_blue", "cell_blue_alt")
    for j in range(rows):
        for i in range(cols):
            margins = (.08, .08, .92, .92)
            corners = [(i+margins[0], j+margins[1]), (i+margins[2], j+margins[1]),
                       (i+margins[2], j+margins[3]), (i+margins[0], j+margins[3])]
            material = mat[colors[int((i*3+j*7)%11 in (0, 3))]]
            L.mesh(owner, material, [a+u*(s/cols)+v*(t/rows)+outward*.0105 for s,t in corners],
                   [(0,1,2,3)])
    for p, q in ((a,b), (b,b+v), (b+v,c), (c,a)):
        L.beam(owner, mat["aluminum"], p, q, .014 if u.length > 1 else .008)


def motion(axis, folded, deployed=0):
    x, y, z = axis
    return {"axis": [x,z,-y], "retracted_deg": folded, "deployed_deg": deployed}


def restore_frame(node, rotation):
    """Restore a legacy rest rotation while leaving the new geometry in world space."""
    bpy.context.view_layer.update()
    children = [(child, child.matrix_world.copy()) for child in node.children]
    node.rotation_mode = "QUATERNION"
    node.rotation_quaternion = rotation
    bpy.context.view_layer.update()
    for child, world in children:
        child.matrix_world = world


def landing_legs(owner, mat, chinese, articulation):
    for i, (x, y) in enumerate(((1,0), (0,1), (-1,0), (0,-1))):
        radial, tangent, up = Vector((x,y,0)), Vector((-y,x,0)), Vector((0,0,1))
        legacy_origin = radial*(.979 if chinese else 1.1303) + up*.47
        leg = L.node(f"leg_{i}", legacy_origin, owner)
        # The front clevis is offset along the same pin axis to clear the rover route.
        hinge = legacy_origin+tangent*(.73 if i == 3 else 0)
        side = 1.18 if i == 3 else (.66 if not chinese else .11)
        foot = radial*2.05 + tangent*side
        ankle = foot+up*.115
        # The fixed clevis reaches the original axis. The rotating yoke begins outside it.
        L.tube(owner, mat["aluminum"], hinge-radial*(.17 if chinese else .23),
               hinge, .052, 12)
        for sign in (-1,1):
            fixed_anchor = (hinge-radial*(.14 if chinese else .24)
                            +tangent*.15*sign+up*.41)
            L.tube(owner, mat["machined_alloy"], fixed_anchor,
                   hinge-radial*.029+tangent*.048*sign, .026, 10)
        L.tube(leg, mat["machined_alloy"], hinge-tangent*.059, hinge+tangent*.059, .064, 12)
        L.tube(leg, mat["gold_mli"], hinge, hinge.lerp(ankle,.52), .061, 12)
        L.tube(leg, mat["aluminum"], hinge.lerp(ankle,.49), ankle, .036, 12)
        brace = hinge+radial*.23+up*.075
        for sign in (-1,1):
            L.tube(leg, mat["aluminum"], brace+tangent*.12*sign,
                   hinge.lerp(ankle,.65)+tangent*.022*sign, .019, 8)
        L.tube(leg, mat["gold_mli"], hinge, brace, .034, 10)
        L.lathe(leg, mat["aluminum"], [(.185,0), (.235,.029), (.228,.055), (.128,.089),
                                     (.077,.095)], steps=24, xy=foot.xy, caps=True)
        L.cylinder(leg, mat["machined_alloy"], .077, .095, .128, 14, xy=foot.xy)
        articulation[leg.name] = motion(tangent, -degrees(1.04))


def descent_nozzles(owner, mat, centers, large=False):
    for x, y in centers:
        radius = .19 if large else .117
        L.lathe(owner, mat["machined_alloy"],
                [(radius*.83,.215),(radius,.215),(radius,.238),
                 (radius*.44,.405),(radius*.44,.51)], steps=16, xy=(x,y))
        L.lathe(owner, mat["black_structure"],
                [(radius*.38,.394),(radius*.83,.215)], steps=16, xy=(x,y))
        L.cylinder(owner, mat["black_structure"], radius*.39, .392, .408, 16, xy=(x,y))
        L.cylinder(owner, mat["silver_mli"], radius*.64, .475, .555, 16, xy=(x,y))


def ramp(root, mat, chinese, articulation):
    holder = L.node("rover_ramp", parent=root)
    start = Vector((0,-1.025,.995 if chinese else .820))
    end = Vector((0,-2.267,.020))
    slope = end-start
    track = L.node("ramp_hinge", start, holder)
    x_axis = Vector((1,0,0))
    normal = slope.normalized().cross(x_axis)
    rot = Matrix((x_axis, -slope.normalized(), normal)).transposed()
    lanes = ((-.42,.28), (.42,.28)) if chinese else ((0,1.016),)
    for x, width in lanes:
        shift = Vector((x,0,0))
        for low, high in ((0,.54), (.547,1)):
            a, b = start.lerp(end,low)+shift, start.lerp(end,high)+shift
            # Top is flush to the sill and the tapered toe ends at the contact plane.
            drop_a, drop_b = .029, .014 if high == 1 else .029
            left = Vector((-width/2,0,0))
            vertices = [a+left, b+left, b-left, a-left,
                        a+left-normal*drop_a, b+left-normal*drop_b,
                        b-left-normal*drop_b, a-left-normal*drop_a]
            L.mesh(track, mat["dark_blanket" if chinese else "brown_ramp"], vertices,
                   [(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)])
            for side in (-1,1):
                rail = Vector((side*(width/2-.025),0,0))+normal*.009
                L.beam(track, mat["aluminum"], a+rail, b+rail, .019)
        for i in range(1,24):
            t = (i+.1)/25
            if .51 < t < .57:
                continue
            L.plate(track, mat["machined_alloy" if chinese else "carbon"],
                    start.lerp(end,t)+shift+normal*.003, (width-.042,.021,.008), rot)
        for t in (0,.543):
            p = start.lerp(end,t)+shift
            L.tube(track, mat["machined_alloy"], p-x_axis*(width/2-.012),
                   p+x_axis*(width/2-.012), .019, 10)
    articulation[track.name] = motion((1,0,0), -degrees(atan2(-slope.z,-slope.y))-89)


def change4(root, deck, descent, hga, mat, rng, articulation):
    gold, silver = mat["gold_mli"], mat["silver_mli"]
    octagon = [(-.65,-.98),(.65,-.98),(.95,-.68),(.95,.68),(.65,.98),
               (-.65,.98),(-.95,.68),(-.95,-.68)]
    for i, (x,y) in enumerate(octagon):
        u,v = octagon[(i+1)%8]
        lower_a, lower_b = (x*.93,y*.93,.54), (u*.93,v*.93,.54)
        top_a, top_b = (x,y,1.38), (u,v,1.38)
        blanket = silver if i in (3,4,5) else gold
        quilt(descent, blanket, lower_a, lower_b, top_a, top_b,
              13 if i%2 == 0 else 6, 12, .032, rng)
        L.beam(descent, mat["gold_seams"], lower_a, top_a, .020)
        L.beam(deck, mat["aluminum"], top_a, top_b, .044)
    L.mesh(deck, mat["white_thermal"], [(x,y,1.37) for x,y in octagon], [tuple(range(8))])
    L.mesh(descent, mat["dark_blanket"], [(x*.93,y*.93,.54) for x,y in octagon],
           [tuple(reversed(range(8)))])
    L.plate(deck, mat["black_structure"], (0,-.99,.95), (.99,.024,.59))
    for x in (-.61,.61):
        L.plate(deck, mat["aluminum"], (x,-1.006,1.10), (.05,.034,.46))
    for x in (-.65,.65):
        L.plate(deck, mat["white_thermal"], (x,-.982,1.19), (.20,.024,.26))
        for j in range(8):
            L.plate(deck, mat["aluminum"], (x,-.999,1.085+j*.03), (.169,.019,.011))
    L.plate(deck, silver, (.71,-.93,1.017), (.12,.17,.31))
    for x,z in ((.68,.82),(.68,.91),(.71,1.12)):
        L.tube(deck, mat["machined_alloy"], (x,-.98,z), (x,-1.05,z), .042, 12)
    for i, x in enumerate((-1,1)):
        wing = L.node(f"array_{i}", (x*1.07,0,1.41), root)
        L.tube(deck, mat["machined_alloy"], (x*.975,0,1.41), (x*1.07,0,1.41), .031, 10)
        L.tube(wing, mat["aluminum"], (x*1.083,-.49,1.41), (x*1.083,.49,1.41), .027, 10)
        inner, outer = 1.11, 2.274
        for k, (a,b) in enumerate(((inner,1.67),(1.70,outer))):
            near, far = -.60, .60
            if x < 0:
                near, far = far, near
            grid(wing, mat, (x*a,near,1.41), (x*b,near,1.41), (x*a,far,1.41),
                 (8,11))
            L.beam(wing, mat["gold_seams"], (x*a,-.53,1.386), (x*b,.53,1.386), .022)
        articulation[wing.name] = motion((0,1,0), -88*x)
    dish_base = Vector((-.55,.55,1.68))
    dish_direction = Vector((-.34,-.83,.44)).normalized()
    mount = dish_base-Vector((0,0,.28))
    L.tube(deck, mat["aluminum"], mount, dish_base, .072, 14)
    dish_transform = Matrix.Translation(dish_base) @ dish_direction.to_track_quat("Z","Y").to_matrix().to_4x4()
    L.lathe(hga, mat["white_thermal"], [(0,-.017),(.11,.002),(.19,.026),(.264,.062),
            (.264,.073),(.19,.040),(.11,.017),(0,0)], steps=30, transform=dish_transform)
    L.tube(hga, mat["aluminum"], dish_base, dish_base+dish_direction*.167, .020, 12)
    articulation["hga"] = {"axis": [0,1,0], "min_deg": -180, "max_deg": 180}
    L.plate(deck, mat["dark_blanket"], (.42,.47,1.43), (.37,.29,.11))
    for x,y in ((-.16,-.24),(.47,-.23),(.58,.32),(-.05,.69)):
        L.plate(deck, silver, (x,y,1.42), (.21,.17,.105))
    L.plate(deck, silver, (.33,.10,1.45), (.32,.32,.15))
    L.tube(deck, mat["white_thermal"], (.52,-.49,1.42), (.52,-.49,2.136751), .017, 12)
    for a,b in (((.64,.53,1.48),(.85,.69,1.94)), ((.64,.53,1.48),(.32,.70,1.81)),
                ((.64,.53,1.48),(.80,.10,1.70))):
        L.tube(deck, mat["aluminum"], a, b, .010, 8)
    descent_nozzles(descent, mat, [(0,0)], large=True)


def vikram(root, deck, descent, hga, mat, rng, articulation):
    gold = mat["gold_mli"]
    bottom = [(-.82,-.84,.57),(.82,-.84,.57),(.82,.84,.57),(-.82,.84,.57)]
    top = [(-1,-.91,1.60),(1,-.91,1.60),(1,.91,1.60),(-1,.91,1.60)]
    for i in (1,2,3):
        j = (i+1)%4
        quilt(descent, gold, bottom[i], bottom[j], top[i], top[j], 22, 15, .042, rng)
    # Forebody is built around the open rover bay.
    for left,right in ((-.99,-.55),(.55,.99)):
        quilt(descent, gold, (left*.83,-.84,.57), (right,-.84,.57),
              (left,-.91,1.60), (right,-.91,1.60), 7, 13, .034, rng)
    for lo,hi in ((.57,.818),(1.46,1.60)):
        y0,y1 = [-.84-(z-.57)*.07/1.03 for z in (lo,hi)]
        quilt(descent, gold, (-.55,y0,lo),(.55,y0,lo),(-.55,y1,hi),(.55,y1,hi),
              16, 4, .015, rng)
    L.plate(deck, mat["black_structure"], (0,-.52,1.13), (1.10,.028,.64))
    for x in (-.55,.55):
        L.plate(deck, mat["black_structure"], (x,-.70,1.13), (.028,.37,.64))
        L.beam(deck, mat["aluminum"], (x,-.932,.830), (x,-.936,1.46), .035)
    L.plate(deck, mat["brown_ramp"], (0,-.777,.801), (1.05,.47,.035))
    L.mesh(descent, mat["black_structure"], bottom, [(3,2,1,0)])
    L.mesh(deck, mat["silver_mli"], top, [(0,1,2,3)])
    for i, a in enumerate(top):
        L.beam(deck, mat["gold_seams"], a, top[(i+1)%4], .034)
    for side in (-1,1):
        a, b, c = ((side*.895, -.72*side,.67),(side*.895,.72*side,.67),
                   (side*1.051,-.72*side,1.56))
        grid(root, mat, a,b,c,(12,13), dark=True)
    for x in (-.46,.46):
        for y in (-.39,.38):
            L.tube(deck, gold, (x,y,1.60), (x*.36,y*.42,1.93), .025, 10)
    L.plate(deck, gold, (0,0,1.933), (.40,.27,.05))
    L.plate(deck, mat["white_thermal"], (.63,.49,1.655), (.42,.32,.10))
    L.plate(deck, mat["dark_blanket"], (.57,-.59,1.65), (.34,.24,.09))
    L.plate(deck, mat["black_structure"], (0,-.92,1.526), (.42,.048,.101))
    for x in (-.15,.15):
        L.tube(deck, mat["glass"], (x,-.944,1.525), (x,-.973,1.525), .030, 12)
    # Legacy hga origin carries a low-profile white antenna head.
    L.cylinder(deck, mat["aluminum"], .075, 1.60, 1.68, 14, xy=(-.55,.55))
    L.lathe(hga, mat["white_thermal"], [(.092,1.68),(.103,1.716),(.112,1.756),(.107,1.77)],
            steps=20, xy=(-.55,.55), caps=True)
    articulation["hga"] = {"axis": [0,1,0], "min_deg": -180, "max_deg": 180}
    for x,y in ((.72,-.62),(-.72,-.57)):
        L.plate(deck, gold, (x,y,1.71), (.13,.13,.21))
        L.tube(deck, mat["aluminum"], (x,y,1.81), (x,y,2.1343946 if x>0 else 1.95),
               .016, 10)
    descent_nozzles(descent, mat, [(x,y) for x in (-.56,.56) for y in (-.56,.56)])


def lander(chinese, mat, rng):
    root = L.node("Change_4" if chinese else "Vikram")
    deck = L.node("avionics", (0,0,.78), root)
    descent = L.node("descent_stage", parent=root)
    hga = L.node("hga", (-.55,.55,1.68), root)
    articulation = {}
    build = change4 if chinese else vikram
    build(root, deck, descent, hga, mat, rng, articulation)
    landing_legs(descent, mat, chinese, articulation)
    ramp(root, mat, chinese, articulation)
    return articulation, [(hga, Quaternion((0,0,1), -pi))]


def wheel(owner, mat, center, side, width, mark3):
    r = center.z
    axis = Vector((0,side,0))
    transform = Matrix.Translation(center) @ axis.to_track_quat("Z","Y").to_matrix().to_4x4()
    anti = mat["gold_wheel" if mark3 else "steel_tread"]
    inner, outer = -width*.5, width*.5
    L.lathe(owner, anti, [(.092,inner),(.117,inner),(.128,inner+.009),
            (.128,outer-.009),(.117,outer),(.092,outer),(.092,inner)],
            steps=24, transform=transform)
    L.lathe(owner, mat["machined_alloy"], [(.037,inner),(.046,inner+.004),
            (.046,outer-.005),(.032,outer+.003)], steps=16, caps=True, transform=transform)
    for i in range(24):
        angle = tau*i/24
        arcs = (angle-.028, angle+.028)
        ridge = [(radius*cos(a), z, radius*sin(a)) for radius in (.125,r)
                 for z in (inner+.010,outer-.009) for a in arcs]
        # Pull the ends back from the outer limits so the central crest sets the tyre radius.
        for j in (4,5,6,7):
            x,y,z = ridge[j]
            ridge[j] = (x*.998,y,z*.998)
        vertices = [center+Vector((x,y*side,z)) for x,y,z in ridge]
        crest = center+Vector((cos(angle)*r,0,sin(angle)*r))
        # The central tread ridge keeps the axle exactly one tyre radius above the ground.
        faces = [(0,1,3,2),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3),
                 (4,6,8),(6,7,8),(7,5,8),(5,4,8)]
        L.mesh(owner, mat["steel_tread"], [*vertices,crest],
               faces if side > 0 else [face[::-1] for face in faces])
    for i in range(6):
        angle = tau*i/6
        direction = Vector((cos(angle),0,sin(angle)))
        L.beam(owner, mat["aluminum"], center+axis*(outer-.012)+direction*.035,
               center+axis*(outer-.028)+direction*.105, .016, .012)


def rover(mark3, mat, rng):
    root = L.node("Pragyan") if mark3 else L.node("Pragyan", parent=L.node("Pragyan_2"))
    bus = L.node("bus", parent=root)
    articulation, frames = {}, []
    for side in (-1,1):
        width = .104 if side < 0 else .130
        rocker_y = side*.274
        for i, x in enumerate((-.4002,0,.4002)):
            fixed = L.node(f"wheel_{side}_{i}", (x,side*.377,-.01), root)
            axle = Vector((x,side*.377,.13746))
            spin = L.node(f"wheel_spin_{'l' if side < 0 else 'r'}_{i}", axle, fixed)
            # The negative GLB-Z side of the old rover had a wider footprint.
            outer_y = .4292 if side < 0 else .4421968
            wheel_center = Vector((x,side*(outer_y-width/2-.003),axle.z))
            wheel(spin, mat, wheel_center, side, width, mark3)
            frames.append((fixed, Quaternion((0,0,1),-pi) @ Quaternion((1,0,0),pi/2)))
            articulation[spin.name] = {"axis": [0,0,-1], "min_deg": 0, "max_deg": 360}
        rocker = L.node(f"rocker_{'l' if side < 0 else 'r'}", (.035,rocker_y,.328), bus)
        bogie = L.node(f"bogie_{'l' if side < 0 else 'r'}", (.195,rocker_y,.234), rocker)
        for owner,a,b in ((rocker,(-.4002,rocker_y,.145),(-.24,rocker_y,.264)),
                          (rocker,(-.24,rocker_y,.264),(.035,rocker_y,.328)),
                          (rocker,(.035,rocker_y,.328),(.195,rocker_y,.234)),
                          (bogie,(.195,rocker_y,.234),(.305,rocker_y,.216)),
                          (bogie,(.305,rocker_y,.216),(.4002,rocker_y,.145)),
                          (bogie,(.195,rocker_y,.234),(.082,rocker_y,.204)),
                          (bogie,(.082,rocker_y,.204),(0,rocker_y,.145))):
            L.beam(owner, mat["machined_alloy"], a,b,.041,.030)
            L.beam(owner, mat["aluminum"], Vector(a)+Vector((0,side*.015,.006)),
                   Vector(b)+Vector((0,side*.015,.006)), .017)
        for x,z in ((-.4002,.145),(0,.145),(.4002,.145),(.035,.328),(.195,.234)):
            L.tube(bus, mat["machined_alloy"], (x,side*.258,z), (x,side*.306,z), .030, 12)
    bottom = [(-.347,-.253,.236),(.352,-.253,.236),(.352,.253,.236),(-.347,.253,.236)]
    top = [(-.417,-.283,.397),(.392,-.283,.397),(.392,.283,.397),(-.417,.283,.397)]
    for i,a in enumerate(bottom):
        j=(i+1)%4
        quilt(bus, mat["gold_mli" if mark3 or i != 1 else "silver_mli"], a,bottom[j],top[i],top[j],
              12 if i in (0,2) else 8, 6, .011, rng)
        L.beam(bus, mat["aluminum"], top[i],top[j], .012)
    L.mesh(bus, mat["dark_blanket"], bottom, [(3,2,1,0)])
    L.mesh(bus, mat["silver_mli"], top, [(0,1,2,3)])
    for y in (-.196,.196):
        L.plate(bus, mat["black_structure" if mark3 else "silver_mli"], (-.396,y,.447),
                (.089,.094,.069))
        L.tube(bus, mat["aluminum"], (-.443,y,.449), (-.449,y,.449), .027, 14)
        L.tube(bus, mat["glass"], (-.450,y,.449), (-.452,y,.449), .020, 14)
    L.plate(bus, mat["gold_mli"], (-.18,.08,.437), (.17,.16,.074))
    L.plate(bus, mat["dark_blanket"], (-.22,-.12,.418), (.12,.14,.044))
    for x,y,r in ((-.09,-.12,.024),(-.07,.15,.025),(.033,-.13,.019),
                  (-.29,.08,.021),(.105,.10,.023),(.131,-.17,.018)):
        L.cylinder(bus, mat["gold_seams" if mark3 else "aluminum"], r, .397, .424, 10, xy=(x,y))
    L.tube(bus, mat["aluminum"], (-.379,.05,.319), (-.451,.05,.319), .05, 14)
    L.tube(bus, mat["glass"], (-.452,.05,.319), (-.457,.05,.319), .033, 14)
    L.plate(bus, mat["aluminum"], (.062,.03,.414), (.105,.33,.028))
    hinge_x, hinge_z = .303,.484
    wing = L.node("array_0", (hinge_x,0,hinge_z), bus)
    for y in (-.243,.243):
        L.beam(bus, mat["aluminum"], (.334,y,.397), (hinge_x,y,hinge_z), .022)
    L.tube(wing, mat["machined_alloy"], (hinge_x,-.275,hinge_z), (hinge_x,.275,hinge_z), .014, 12)
    low = hinge_z + (.079 if mark3 else .045)
    high = .731 if mark3 else .737
    grid(wing, mat, (hinge_x,.31,low),(hinge_x,-.31,low),(hinge_x,.31,high),
         (12, 5 if mark3 else 6), dark=not mark3)
    L.plate(wing, mat["gold_mli" if mark3 else "dark_blanket"],
            (hinge_x-.003,0,(hinge_z+low)/2), (.015,.62,low-hinge_z-.014))
    for y in (-.297,.297):
        L.beam(wing, mat["aluminum"], (hinge_x-.013,y,low-.014),
               (hinge_x-.013,y*.49,hinge_z), .011)
        L.plate(wing, mat["white_thermal" if mark3 else "aluminum"],
                (hinge_x,y,.748), (.031,.051,.0239084))
    articulation["array_0"] = motion((0,1,0), -90)
    return articulation, frames


def main():
    jobs = [
        ("china/change_4", "Chang'e 4 lander, first lunar day", CHINA_REFERENCES,
         dict(deployed_envelope_xyz=[4.57,2.136751,4.57]),
         ["Estimated wing hinge and cell count, leg/yoke and pad dimensions, white radiator boundaries, ramp dimensions and underbody fittings.",
          "The 5 m LFRS wires are represented by short antenna members to retain the existing bounding envelope."],
         lambda mat,rng: lander(True,mat,rng)),
        ("india/vikram", "Chandrayaan-3 Vikram lander, lunar surface after egress",
         [ISRO_3, ISRO_3_SPECS, "https://new1.isro.gov.in/ISRO_EN/ch3_Discovery_of_a_buried_crater_on_the_moon.html"],
         dict(deployed_envelope_xyz=[4.57,2.134395,4.57], published_lander=[2,2,1.166]),
         ["Estimated rim, deck truss and experiment housings, leg fairings and pads, antenna cap and interior of the rover bay.",
          "The ramp shows two leaves moving as one. The dark photovoltaic fields are body-fixed. Four descent bells represent the Chandrayaan-3 layout."],
         lambda mat,rng: lander(False,mat,rng)),
        ("india/pragyan", "Chandrayaan-3 Pragyan rover, deployed", [ISRO_3, ISRO_3_SPECS],
         dict(deployed_envelope_xyz=[1.07532,.759954,.871397], published_rover=[.917,.750,.397]),
         ["Estimated folded panel clearance, rocker and bogie profiles, foil seams, small deck instruments and wheel tread details. Suspension links are shown at level ride height."],
         lambda mat,rng: rover(True,mat,rng)),
        ("new_missions/pragyan_2", "Chandrayaan-2 Pragyan rover, planned deployed state",
         [ISRO_2, "https://www.isro.gov.in/chandrayan_spacecraft.html",
         "https://commons.wikimedia.org/wiki/File:GSLV_Mk_III_M1,_Chandrayaan-2_-_Pragyan_rover_mounted_on_the_ramp_of_Vikram_lander_01.jpg"],
         dict(deployed_envelope_xyz=[1.07532,.759954,.871397], published_rover=[.900,.750,.850]),
         ["Estimated flight-unit foil seams, aft panel backing and antenna tips, wheel cleats and deck layout. Suspension links are shown at level ride height.",
          "The deployed pose represents the planned operation. The Chandrayaan-2 rover did not deploy on the Moon."],
         lambda mat,rng: rover(False,mat,rng)),
    ]
    for file, asset, references, dimensions, notes, build in jobs:
        L.reset()
        path = L.ASSETS/"library"/(file+".glb")
        articulation, frames = build(materials(), Random(113))
        L.merge()
        for node, rotation in frames:
            restore_frame(node, rotation)
        L.export(path, asset=asset, references=references, reference_dimensions_m=dimensions,
                 articulation=articulation, ground_y_m=0, notes=[
                     "The deployed exterior preserves the prior Chronicle envelope and semantic node origins. Published dimensions are listed separately when available.",
                     "Angles use local glTF axes, relative to the exported rest pose. The exported pose uses fully deployed wheels or feet on Y=0.",
                     "Mechanical travel and clearances are estimates for this representation.",
                     *notes])


if __name__ == "__main__":
    main()
