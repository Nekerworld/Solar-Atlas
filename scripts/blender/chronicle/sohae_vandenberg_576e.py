"""Build the two historical pad exteriors. Pass --review DIR after Blender's --."""
import argparse
import json
from math import cos, pi, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


def box(node, material, x0, x1, y0, y1, z0, z1):
    L.plate(node, material, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def ring(node, material, outer, inner, low, high, steps=48):
    L.lathe(node, material, [(outer, low), (outer, high), (inner, high),
                            (inner, low), (outer, low)], steps)


def railing(node, material, a, b, bays):
    a, b = Vector(a), Vector(b)
    for h in (.46, .93):
        dz = Vector((0, 0, h))
        L.beam(node, material, a+dz, b+dz, .05)
    for i in range(bays+1):
        point = a.lerp(b, i/bays)
        L.beam(node, material, point, point+Vector((0, 0, .95)), .055)


def slab_courses(node, materials, xs, ys, bottom, surface):
    # Narrow joints expose the concrete mass rather than a coincident overlay.
    for i, (x0, x1) in enumerate(zip(xs, xs[1:])):
        for j, (y0, y1) in enumerate(zip(ys, ys[1:])):
            box(node, materials[(i+2*j) % len(materials)], x0+.012, x1-.012,
                y0+.012, y1-.012, bottom, surface)


def sohae_tower(root, base, iron, olive, walk, rail):
    tower = L.node("fixed_tower", parent=root)
    levels = [base, 1.9, 6.4, 11, 15.7, 20.4, 25.0, 29.65, 34.8]
    rings = []
    for z in levels:
        # The rocket-facing edge remains aligned with the platform hinges.
        back = 13.6 - 1.38 * (z-base)/(levels[-1]-base)
        wide = 4.42 - .74 * (z-base)/(levels[-1]-base)
        rings.append([(4.84, -wide, z), (back, -wide, z),
                      (back, wide, z), (4.84, wide, z)])
    for lo, hi in zip(rings, rings[1:]):
        for i, a in enumerate(lo):
            j = (i+1) % 4
            L.beam(tower, iron, a, hi[i], .37)
            L.beam(tower, olive, a, lo[j], .28)
            # Heavier crossed braces on the outside and rear elevations.
            d = Vector(lo[j])-Vector(a)
            offset = Vector((d.y, -d.x, 0)).normalized()*.055
            L.beam(tower, olive, Vector(a)+offset, Vector(hi[j])+offset, .19)
            L.beam(tower, iron, Vector(lo[j])-offset, Vector(hi[i])-offset, .17)
    for i, row in enumerate(rings[1:], 1):
        z = row[0][2]
        back, side = row[1][0], row[2][1]
        box(tower, walk, 5.0, back-.14, -side+.14, side-.14, z-.18, z-.05)
        if i == len(rings)-1:
            railing(tower, rail, (5,-side+.18,z), (back-.18,-side+.18,z), 6)
            railing(tower, rail, (back-.18,-side+.18,z), (back-.18,side-.18,z), 5)
            continue
        previous = levels[i-1]
        sy = (-1)**i
        a, b = (9.1, sy*1.65, previous), (9.1, -sy*1.65, z-.12)
        for x in (-.47,.47):
            L.beam(tower, olive, Vector(a)+Vector((x,0,0)), Vector(b)+Vector((x,0,0)), .14)
        for s in range(1, 13):
            p = Vector(a).lerp(b, s/13)
            L.plate(tower, walk, p, (1.08,.24,.09))
    for x,y,_ in rings[0]:
        box(tower, walk, x-.5,x+.5,y-.5,y+.5,base,base+.26)
    box(tower, olive, 9.1, 11.8, -1.8, 1.2, 34.8, 36.25)


def sohae_platform(root, number, z, clearance, side, iron, walk, rail):
    # Each group has two levels on a common vertical hinge per side.
    pivot = (4.47, side*3.28, z)
    node = L.node(f"service_arm_{number}", pivot, parent=root)
    tip = -1.32 if clearance > 1.25 else -.94
    outer = 2.87 if number < 2 else 3.25
    for floor in (z, z+1.85):
        def deck(mat, x0, x1, y0, y1, lo, hi):
            y0, y1 = sorted((side*y0, side*y1))
            box(node, mat, x0, x1, y0, y1, lo, hi)
        deck(walk, tip, 4.50, clearance, outer, floor-.15, floor)
        deck(walk, clearance+.25, 4.50, .14, clearance, floor-.15, floor)
        for y in (clearance+.05, outer-.09):
            a, b = (tip+.07, side*y, floor), (4.39, side*y, floor)
            L.beam(node, iron, (a[0],a[1],floor-.34), (b[0],b[1],floor-.34), .16)
            railing(node, rail, a, b, 3)
        railing(node, rail, (tip+.07,side*(clearance+.05),floor), (tip+.07,side*(outer-.09),floor), 2)
        railing(node, rail, (clearance+.27,side*.2,floor),
                (clearance+.27,side*(clearance-.03),floor), 2)
        if number < 2:
            deck(iron, 4.08, 4.47, outer-.07, 3.28, floor-.28, floor-.02)
        L.cylinder(node, iron, .20, floor-.34, floor+.38, 12, xy=pivot[:2])
        for x in (tip+.2, 1.8, 4.30):
            L.beam(node, iron, (x,side*(outer-.08),floor-.42), (x,side*(outer-.08),floor+.91), .115)
    L.beam(node, iron, (tip+.2,side*(outer-.08),z), (4.31,side*(outer-.08),z+1.85), .135)
    L.beam(node, iron, (tip+.2,side*(outer-.08),z+1.85), (4.31,side*(outer-.08),z), .125)
    return node, {"axis": [0,1,0], "deployed_deg": 0, "retracted_deg": -79*side,
                  "export_pose": "deployed", "origin_gltf_m": [pivot[0], z, -pivot[1]]}


def sohae():
    L.reset()
    root = L.node("sohae")
    L.node("attach_vehicle", parent=root)
    base, ground = -2.65, -5.45
    concrete = [L.pbr("apron_"+str(i), c, 0, .88)
                for i,c in enumerate(("bbb3a4","beb5a7","bdb5a7","b8b0a2","c0b8aa"))]
    edge = L.pbr("concrete_edge", "8e8474", 0, .92)
    trough = L.pbr("worn_trench", "64584a", 0, .91)
    green = L.pbr("dark_green_steel", "394438", .24, .64)
    olive = L.pbr("painted_olive_steel", "505d45", .21, .70)
    walk = L.pbr("dark_treads", "464a40", .22, .76)
    rails = L.pbr("olive_rail", "68715a", .24, .62)
    cart_green = L.pbr("stand_green", "505d35", .24, .68)
    wheels = L.pbr("rail_steel", "54504a", .52, .58)
    rust = L.pbr("crane_red", "8c4b3b", .24, .66)
    civil = L.node("concrete_apron", parent=root)
    zones = [([-31,-24,-17,-10,-4,2.75], [-21,-14,-8,-2.85]),
             ([-31,-24,-17,-10,-4,2.75], [2.85,8,14,21]),
             ([2.75,9,15,21,27], [-21,-14,-8,-2.85,2.85,8,14,21]),
             ([-31,-24,-22], [-2.85,2.85])]
    for xs, ys in zones:
        box(civil, edge, xs[0], xs[-1], ys[0], ys[-1],ground,base-.06)
        slab_courses(civil, concrete, xs, ys, base-.061, base)
    box(civil,trough,-22,2.75,-2.85,2.85,ground,ground+.29)
    for side in (-1,1):
        y0,y1 = sorted((side*2.61,side*2.85))
        box(civil,edge,-22,2.75,y0,y1,ground+.29,base)
    box(civil,edge,-22,-21.65,-2.61,2.61,ground+.29,base)
    stand = L.node("mobile_launch_mount", parent=root)
    for y in (-3.06,3.06):
        box(civil, wheels, -4.1,15.75,y-.06,y+.06,base,base+.07)
        for x in (-2.7,2.7):
            L.tube(stand,wheels,(x,y-.21,base+.31),(x,y+.21,base+.31),.24,16)
    box(stand,cart_green,-3.48,3.18,-3.38,-1.58,base+.40,-.48)
    box(stand,cart_green,-3.48,3.18,1.58,3.38,base+.40,-.48)
    for x0,x1 in ((-3.48,-1.58),(1.58,3.18)):
        box(stand,cart_green,x0,x1,-1.58,1.58,base+.40,-.48)
    ring(stand,olive,1.69,1.00,-.50,-.016)
    for side in (-1,1):
        for x in (-2.87,-1.45,0,1.45,2.69):
            y = side*3.41
            L.plate(stand,olive,(x,y,-1.41),(.19,.16,1.43))
        box(stand,olive,-3.43,3.10,side*3.43-.11,side*3.43+.11,-.63,-.35)
    sohae_tower(root, base, green, olive, walk, rails)
    crane = L.node("roof_crane", (9.7, .65, 35.12), parent=root)
    L.cylinder(crane,green,.76,34.8,35.36,20,xy=(9.7,.65))
    L.plate(crane,rust,(10.0,.65,35.82),(2.72,1.48,.91))
    for y in (.25,1.05):
        L.truss(crane,rust,(10.48,y,35.84),(16.1,y,44.05),(0,0,.69),7,.13)
    for i in range(8):
        x,z = 10.48+5.62*i/7,35.84+8.21*i/7
        L.beam(crane,rust,(x,.25,z),(x,1.05,z),.12)
        L.beam(crane,rust,(x,.25,z+.69),(x,1.05,z+.69),.12)
    L.beam(crane,wheels,(9.10,.65,36.43),(14.67,.65,42.62),.046)
    L.beam(crane,wheels,(16.1,.65,44.1),(16.1,.65,39.8),.043)
    articulation = {}
    for i,(z,r) in enumerate(((7.6,1.48),(14.9,1.40),(22.25,1.06),(29.2,.94))):
        for j,side in enumerate((-1,1)):
            node, spec = sohae_platform(root,2*i+j,z,r,side,green,walk,rails)
            articulation[node.name] = spec
            for h in (0,1.85):
                L.beam(root,olive,(4.58,side*3.28,z+h-.24),(5.2,side*3.28,z+h-.24),.36)
    L.export(L.ASSETS/"ground/sohae.glb", asset="Sohae 2012 Unha-3 launch pad",
             references=[
                 "User-provided collage sohae_taurus.jpg, upper-left two panels",
                 "https://www.38north.org/2012/12/nhansen121912/",
                 "https://apimagesblog.com/blog/2016/02/05/north-korea-rockets-photo-gallery"],
             reference_dimensions_m={"compatible_rocket_height":30.0,"apron_xy_blender":[58,42],
                                     "lattice_roof_above_apron":37.45,"lattice_foot_width":8.84,
                                     "lattice_roof_width":7.36,"work_platform_lower_decks":[7.6,14.9,22.25,29.2],
                                     "trench_visual_depth":2.8},
             ground_y_m=ground, apron_y_m=base, articulation=articulation,
             notes="Visual exterior for December 2012 with April press photographs used for proportions. No markings.",
             estimates=["Photo-scaled tower profile, palette, deck elevations, two decks per modeled group, rear stairs and bracing.",
                        "Wing splits, hinge mechanics and travel are approximations for animation.",
                        "Mobile stand skin and track termination, cropped concrete extent and trench profile/depth are approximations.",
                        "Roof crane boom details, parked direction and apron joints are approximations. Scene axes are local."])


def arched_tent(root, skin, trim, z):
    tent = L.node("integration_tent", (-13, 10.5, z), parent=root)
    x0,x1,y = -18.4,-7.6,10.5
    profile = [(y+3.25*cos(pi*i/12), z+1.08+3.5*sin(pi*i/12)) for i in range(13)]
    profile = [(y+3.25,z), *profile, (y-3.25,z)]
    for (a,b),(c,d) in zip(profile,profile[1:]):
        L.mesh(tent,skin,[(x1,a,b),(x0,a,b),(x0,c,d),(x1,c,d)],[(0,1,2,3)])
        for i in range(6):
            x = x0+(x1-x0)*i/5
            L.beam(tent,trim,(x,a,b+.04),(x,c,d+.04),.075)
    L.mesh(tent,skin,[(x0,a,b) for a,b in profile],[tuple(range(len(profile)-1,-1,-1))])
    # The near end is draped, with a canvas-edged equipment entrance.
    curve = [(x1,a,b) for a,b in profile]
    doorway = [(x1,y-1.62,z),(x1,y-1.62,z+2.9),(x1,y+1.62,z+2.9),(x1,y+1.62,z)]
    panel = curve+doorway
    L.mesh(tent,skin,panel,[tuple(range(len(panel)))])
    for a,b in zip(doorway,doorway[1:]):
        L.beam(tent,trim,a,b,.10)


def scaffold(root, z, galvanized, deck, wheels):
    # U-shaped assembly scaffold. Moving towards the stack leaves the mouth open.
    node = L.node("mst", (14,0,z), parent=root)
    for s in (-1,1):
        for y in (s*2.0,s*3.38):
            for x in (12.1,14.0,16.2):
                L.beam(node,galvanized,(x,y,z+.19),(x,y,9.42),.115)
                L.tube(node,wheels,(x,y-.105,z+.15),(x,y+.105,z+.15),.15,12)
        for floor in (1.3,3.85,6.15,8.45):
            y0,y1=sorted((s*2.0,s*3.38))
            box(node,deck,12.02,16.26,y0,y1,floor-.13,floor)
            railing(node,galvanized,(12.1,s*3.38,floor),(16.2,s*3.38,floor),4)
            railing(node,galvanized,(12.1,s*2.0,floor),(12.1,s*3.38,floor),2)
        for lo,hi in zip((z+.26,1.3,3.85,6.15),(1.3,3.85,6.15,8.45)):
            for a,b in ((12.1,14.0),(14.0,16.2)):
                for y in (s*2.0,s*3.38):
                    L.beam(node,galvanized,(a,y,lo),(b,y,hi),.075)
                    L.beam(node,galvanized,(b,y+.045,lo),(a,y+.045,hi),.066)
    for floor in (1.3,3.85,6.15,8.45):
        box(node,deck,16.04,16.57,-2.0,2.0,floor-.13,floor)
        railing(node,galvanized,(16.49,-2.0,floor),(16.49,2.0,floor),4)
    for y in (-.42,.42):
        L.beam(node,galvanized,(16.48,y,z+.15),(16.48,y,9.42),.07)
    for i in range(32):
        L.beam(node,galvanized,(16.48,-.42,z+.32+i*.325),(16.48,.42,z+.32+i*.325),.055)


def taurus():
    L.reset()
    root = L.node("vandenberg_576e")
    L.node("attach_vehicle", parent=root)
    base, ground = -1.51, -1.73
    concrete = [L.pbr("paving_"+str(i),c,0,.89)
                for i,c in enumerate(("aaa49c","a6a096","ada69c","a9a197","aea79d"))]
    edge = L.pbr("concrete_edge","82796e",0,.93)
    steel = L.pbr("stand_gray","6a6761",.44,.65)
    dark = L.pbr("rubber_and_recess","464544",.12,.86)
    zinc = L.pbr("scaffold_steel","a09c8d",.52,.61)
    mast = L.pbr("mast_weathered_metal","827c70",.39,.68)
    canvas = L.pbr("canvas","d4cbbc",0,.88)
    border = L.pbr("canvas_trim","b7a993",.08,.77)
    civil = L.node("concrete_apron", parent=root)
    box(civil,edge,-25,24,-17,18,ground,base-.06)
    slab_courses(civil,concrete,[-25,-19,-12,-6.10,0,6.10,12,18,24],
                 [-17,-12,-6.10,0,6.10,12,18],base-.061,base)
    mount = L.node("cylindrical_launch_stand", parent=root)
    ring(mount,steel,1.55,.93,base,-1.28)
    ring(mount,steel,1.32,.92,-1.28,-.17)
    ring(mount,dark,1.42,.92,-.17,-.0255)
    for i in range(12):
        angle = i*tau/12
        x,y = cos(angle),sin(angle)
        L.plate(mount,steel,(1.345*x,1.345*y,-.71),(.17,.105,1.08),angle)
        L.cylinder(mount,zinc,.049,-1.281,-1.235,8,xy=(1.445*x,1.445*y))

    pivot = (2.55,-4.35,base+.20)
    strongback = L.node("strongback", pivot, parent=root)
    box(root,steel,1.82,3.44,-4.84,-3.83,base,base+.16)
    L.tube(root,steel,(2.55,-4.84,pivot[2]),(2.55,-3.86,pivot[2]),.15,16)
    a,b = Vector(pivot), Vector((7.06,-4.35,16.15))
    span = b-a
    for i in range(4):
        x,y = (-1 if i&1 else 1), (-1 if i&2 else 1)
        L.beam(strongback,mast,a+Vector((x*.27,y*.25,0)),b+Vector((x*.105,y*.105,0)),.092)
    for i in range(19):
        lo,hi=i/19,(i+1)/19
        a0,b0=a+span*lo,a+span*hi
        w0,w1=.27-.165*lo,.27-.165*hi
        for j in range(4):
            k=(j+1)%4
            corners=((-1,-1),(1,-1),(1,1),(-1,1))
            x,y=corners[j]
            xx,yy=corners[k]
            L.beam(strongback,zinc,a0+Vector((x*w0,y*w0,0)),a0+Vector((xx*w0,yy*w0,0)),.054)
            start,end=(j,k) if i%2 else (k,j)
            x,y=corners[start]
            xx,yy=corners[end]
            L.beam(strongback,mast,a0+Vector((x*w0,y*w0,0)),b0+Vector((xx*w1,yy*w1,0)),.049)
    L.plate(strongback,steel,b,(.48,.39,.29))
    scaffold(root,base,zinc,mast,dark)
    arched_tent(root,canvas,border,base)
    trailer = L.node("support_trailer", parent=root)
    box(trailer,dark,7.0,13.5,12.4,15.1,base+.45,base+.62)
    box(trailer,canvas,7.1,13.4,12.45,15.05,base+.62,base+2.79)
    box(trailer,border,6.97,13.52,12.38,15.12,base+2.79,base+2.87)
    box(trailer,steel,10.64,11.48,12.407,12.45,base+.67,base+2.61)
    for x in (11.35,12.24):
        for s in (12.53,14.98):
            L.tube(trailer,dark,(x,s-.19,base+.45),(x,s+.19,base+.45),.44,16)
    for x in (7.25,13.02):
        box(trailer,steel,x-.053,x+.053,13.48,13.61,base,base+.49)
    L.export(L.ASSETS/"ground/vandenberg_576e.glb", asset="SLC-576E Taurus campaign pad",
             references=[
                 "User-provided collage sohae_taurus.jpg, leftmost night launch in middle row (later Taurus XL)",
                 "https://www.jpl.nasa.gov/news/press_kits/acrimsat.pdf#page=13",
                 "https://assets.science.nasa.gov/content/dam/science/esd/earth-observer/1999/nov_dec99.pdf#page=2",
                 "https://snebulos.mit.edu/projects/reference/launch_vehicles/OSC/Taurus-User-Guide-Rev4.0.pdf#page=54"],
             reference_dimensions_m={"compatible_rocket_height":27.883,"visual_apron_xy_blender":[49,35],
                                     "stand_base_diameter":3.10,"scaffold_top_y":9.42,
                                     "visible_mast_top_y":16.15},
             ground_y_m=ground, apron_y_m=base,
             articulation={
                 "strongback":{"axis":[0,0,-1], "origin_gltf_m":[2.55,pivot[2],4.35],
                               "deployed_deg":-10, "retracted_deg":0, "export_pose":"retracted",
                               "role":"Slender umbilical mast; no vehicle erector is represented."},
                 "mst":{"axis":[1,0,0],"origin_gltf_m":[14,base,0],"service_offset_m":-14,
                        "parked_offset_m":0,"export_pose":"parked","hide_for_launch":True}},
             notes="Temporary lower scaffold and tent from Orbital Figure 6-4. Staging offsets depict assembly and clearance; historical removal is a visibility change.",
             launch_hidden_nodes=["mst","integration_tent"],
             estimates=["1999 stand height, flange geometry, finish and footprint scale are approximate.",
                        "Mast geometry, position, finish and motion use the later photo as a silhouette reference; true 1999 range unknown.",
                        "Scaffold tier count, mobility in the editor, clamshell dimensions, trailer type/placement and paving treatment are approximate. Scene axes are local."])


def load(asset):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(L.ASSETS/asset))
    bpy.context.view_layer.update()
    return [obj for obj in bpy.context.scene.objects if obj not in before]


def geometry(objects, rise=0):
    points, triangles = [], []
    for obj in objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            triangles.extend(tuple(i+len(points) for i in tri.vertices) for tri in obj.data.loop_triangles)
            points.extend(obj.matrix_world@v.co+Vector((0,0,rise)) for v in obj.data.vertices)
    return points, triangles


def bvh(data):
    return BVHTree.FromPolygons(*data, all_triangles=True)


def slice_at(data, z, limit):
    points, faces = data
    result = []
    for face in faces:
        verts = [points[i] for i in face]
        cut = [a.lerp(b,(z-a.z)/(b.z-a.z)) for a,b in zip(verts,verts[1:]+verts[:1])
               if min(a.z,b.z) <= z < max(a.z,b.z)]
        if len(cut) == 2 and any(max(abs(v.x),abs(v.y)) < limit for v in cut):
            result.append([[round(v.x,4),round(v.y,4)] for v in cut])
    return result


def review(folder, pad, launcher, heights, ground, frame):
    L.reset()
    ground_objs = load(f"ground/{pad}.glb")
    launcher_objs = load(f"launchers/hangar/{launcher}.glb")
    attach = bpy.data.objects["attach_vehicle"]
    assert attach.matrix_world.translation.length < 1e-6
    ground_data = geometry(ground_objs)
    rocket_data = geometry(launcher_objs)
    assert abs(min(p.z for p in ground_data[0])-ground) < 1e-5
    rocket_tree = bvh(rocket_data)
    assert not rocket_tree.overlap(bvh(ground_data)), f"{pad}: exported pose has intersecting surfaces"
    sections = [{"height":z,"pad":slice_at(ground_data,z,10),"vehicle":slice_at(rocket_data,z,10)}
                for z in heights]

    arms = sorted((obj for obj in ground_objs if obj.name.startswith("service_arm_")
                   and obj.type=="EMPTY"),key=lambda obj:obj.name)
    moving = arms or [bpy.data.objects[name] for name in ("strongback","mst")]
    rest = {obj:obj.matrix_world.copy() for obj in moving}
    def rotate(obj, angle, axis):
        pivot = rest[obj].translation
        rotation = Matrix.Rotation(radians(angle),4,axis)
        obj.matrix_world = Matrix.Translation(pivot) @ rotation @ Matrix.Translation(-pivot) @ rest[obj]

    fixed_tower = bvh(geometry(bpy.data.objects["fixed_tower"].children_recursive)) if arms else None
    for step in range(11):
        fraction=step/10
        for i,obj in enumerate(arms):
            rotate(obj,(79 if i%2==0 else -79)*fraction,"Z")
        if not arms:
            mast_node, scaffold_node = moving
            rotate(mast_node,-10*(1-fraction),"Y")
            scaffold_node.matrix_world=Matrix.Translation((-14*(1-fraction),0,0)) @ rest[scaffold_node]
        bpy.context.view_layer.update()
        poses = bvh(geometry(ground_objs))
        assert not rocket_tree.overlap(poses), f"{pad}: intersecting vehicle at motion fraction {fraction}"
        if not arms and step == 0:
            service = geometry(ground_objs)
            sections += [{"height":z,"pose":"service","pad":slice_at(service,z,10),
                          "vehicle":slice_at(rocket_data,z,10)} for z in (1.25,3.80,8.40)]
        parts = [bvh(geometry(obj.children_recursive)) for obj in moving]
        if arms:
            assert all(not part.overlap(fixed_tower) for part in parts), f"tower at {fraction}"
        assert all(not first.overlap(second) for i,first in enumerate(parts) for second in parts[i+1:]), (
            f"{pad}: moving parts overlap at {fraction}")
    (folder/f"{pad}_sections.json").write_text(json.dumps(sections),encoding="utf8")
    hidden = [] if arms else [child for name in ("mst","integration_tent")
                              for child in bpy.data.objects[name].children_recursive]
    launch_objs = [o for o in ground_objs if o not in hidden]
    launch = bvh(geometry(launch_objs))
    for rise in (.05,.4,1.5,4,8,14,23,34,48):
        raised = bvh(geometry(launcher_objs,rise))
        if raised.overlap(launch):
            names = [obj.name for obj in launch_objs if obj.type=="MESH"
                     and raised.overlap(bvh(geometry([obj])))]
            raise ValueError(f"{pad}: rise {rise}: {names}; arms {[o.name for o in arms]}")
    for obj in arms:
        obj.matrix_world=rest[obj]
    bpy.context.view_layer.update()
    target=(3,0,frame*.39)
    if arms:
        views={"front":(target,(-7,73,4),frame), "side":(target,(-76,0,4),frame),
               "top":((0,0,5),(0,0,90),55), "oblique":(target,(-50,-66,33),frame*1.16),
               "photo":((5,0,19),(-10,70,-12),frame,53),
               "stand":((.2,0,1),(-13,17,9),13)}
    else:
        views={"front":(target,(-8,68,4),frame), "side":(target,(-70,0,3),frame),
               "top":((0,0,3),(0,0,90),50), "oblique":(target,(-48,-60,31),frame*1.25),
               "stand":((0,0,1),(-12,16,8),12)}
    L.render4(folder, {f"{pad}_{key}":view for key,view in views.items()}, pixels=510, samples=8)
    if not arms:
        scaffold_node.matrix_world=Matrix.Translation((-14,0,0)) @ rest[scaffold_node]
        bpy.context.view_layer.update()
        L.render4(folder, {f"{pad}_service":((1,0,5),(-24,-34,18),24)}, pixels=510,samples=8)
        for obj in hidden:
            obj.hide_render=True
        for obj in launcher_objs:
            if not obj.parent:
                obj.location.z+=4.5
        bpy.context.view_layer.update()
        L.render4(folder, {f"{pad}_photo":((1,0,15),(-7,-71,-11),37,59)},
                  pixels=510,samples=8)
    print(f"VERIFIED {pad}: {len(sections)} assembly sections, 11 articulation samples, 9 ascent steps",
          flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--review",type=Path)
    parser.add_argument("--review-only",action="store_true")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if not args.review_only:
        sohae()
        taurus()
    if args.review:
        args.review.mkdir(parents=True,exist_ok=True)
        review(args.review,"sohae","unha_3",(-.017,.65,7.54,14.85,22.2,29.15,31.5),-5.45,51)
        review(args.review,"vandenberg_576e","taurus",(-.027,.65,3.78,8.5,15.5,24.0),-1.73,34)


if __name__=="__main__":
    main()




