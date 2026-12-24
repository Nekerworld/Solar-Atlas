"""C7 and D1 exterior models. Run from Blender background mode."""
import argparse
import sys
from math import atan2, cos, pi, radians, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

LIBRARY = L.ASSETS / "library"
STOP = L.ASSETS.parents[4] / "docs/codex/chronicle-models/STOP"
OSIRIS_BASELINE = {
    "OSIRIS_REx": {"parent": None, "origin": [0, 0, 0]},
    **{
        name: {"parent": "OSIRIS_REx", "origin": point}
        for name, point in {
            "bus": [0, 0, 0], "array_0": [-1.1421, 1.5568, 0],
            "array_1": [1.1421, 1.5568, 0], "hga": [0, 2.86, 0],
            "sample_return_capsule": [0, 2.90, 0], "tagsam_arm": [.86, 1, .79],
        }.items()
    },
}
LUNA_DECK = .94
LUNA_HINGE = 1.04
LUNA_TOE = 2.94
WHEEL_TRACK = .9325
RAMP_ANGLE = 112
OSIRIS_POSES = {
    "stowed": {"wing": 86, "arm": (-160, 154, 38)},
    "tag": {"wing": 35, "arm": (-18, 12, -15)},
}
LUNA_REFS = [
    "https://www.laspace.ru/en/activities/projects/luna-17/",
    "https://www.nasa.gov/wp-content/uploads/static/history/SP-4408pt2.pdf#page=32",
    "https://lroc.im-ldi.com/images/402",
]
STSAT_REFS = [
    "https://satrec.kaist.ac.kr/03_06.php",
    "https://ilrs.cddis.eosdis.nasa.gov/missions/satellite_missions/current_missions/sts2_reflector.html",
]
OSIRIS_REFS = [
    "https://science.nasa.gov/resource/osiris-rex-and-its-payload-fairing/",
    "https://science.gsfc.nasa.gov/content/uploadFiles/publication_files/Lauretta_2017_SSR_OSIRIS-REx-Mission.pdf",
    "https://science.nasa.gov/svs/osiris-rex-spacecraft-and-instrument-animations/",
    "https://www.nasa.gov/missions/nasas-osiris-rex-begins-its-countdown-to-tag/",
]


def finish(path, name, references, dimensions, articulation, notes, **extra):
    L.export(path, asset=name, references=references, reference_dimensions_m=dimensions,
             articulation=articulation, notes=notes, **extra)


def polar(angle, radius, z, tangent=0):
    return (radius*cos(angle)-tangent*sin(angle), radius*sin(angle)+tangent*cos(angle), z)


def gltf(point):
    return [round(point[0], 6), round(point[2], 6), round(-point[1], 6)]


def ellipsoid(node, mat, center, size, steps=24, rings=12):
    x, y, z = center
    sx, sy, sz = size
    transform = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1))
    profile = [(0, -1), *((sin(pi*i/rings), -cos(pi*i/rings))
                         for i in range(1, rings)), (0, 1)]
    L.lathe(node, mat, profile, steps, transform=transform)


def prism(node, mat, outline, low, high):
    count = len(outline)
    vertices = [(x, y, z) for z in (low, high) for x, y in outline]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2*count))]
    faces.extend((i, (i+1)%count, (i+1)%count+count, i+count) for i in range(count))
    L.mesh(node, mat, vertices, faces)


def panel_cells(node, origin, u, v, width, length, cols, rows, cells):
    """Photovoltaic tiles above their backing, with perimeter and busbar gaps."""
    origin, u, v = Vector(origin), Vector(u), Vector(v)
    dx, dy = width/cols, length/rows
    for row in range(rows):
        for col in range(cols):
            x, y = dx*col, dy*row
            gap = min(dx, dy)*.075
            corners = [(x+gap, y+gap), (x+dx-gap, y+gap),
                       (x+dx-gap, y+dy-gap), (x+gap, y+dy-gap)]
            L.mesh(node, cells[(row*17+col*7+row*col)%len(cells)],
                   [origin+u*a+v*b for a, b in corners], [(0, 1, 2, 3)])



def rotate_joint(node, axis, degrees):
    node.rotation_mode = 'AXIS_ANGLE'
    node.rotation_axis_angle = (radians(degrees), *axis)


def build_luna(path):
    L.reset()
    lander = L.node("lander")
    L.node("attach_rover", (0, 0, LUNA_DECK+.001), lander)
    L.node("attach_vehicle", (0,0,.05), lander)
    steel = L.pbr("brushed_aluminum", "a4a79f", .68, .35)
    light = L.pbr("pale_anodized_aluminum", "b8b8a7", .52, .38)
    grey = L.pbr("cast_housings", "626668", .57, .46)
    dark = L.pbr("engine_carbon", "25282a", .4, .57)
    gold = L.pbr("pale_thermal_blanket", "9c854d", .58, .43)
    copper = L.pbr("feed_line_coupling", "87604b", .68, .42)
    motion = {}

    # Four exposed KT spheres and the four intertank structural spacers.
    tank_offset = .69
    for degrees in (45, 135, 225, 315):
        a = radians(degrees)
        x, y, z = polar(a, 2**.5*tank_offset, .49)
        ellipsoid(lander, gold, (x, y, z), (.44, .44, .44), 32, 16)
        L.lathe(lander, steel, [(.438, z-.014), (.444, z), (.438, z+.014)], 32, (x,y))
        L.cylinder(lander, steel, .11, .865, .902, 20, (x,y))
        for dz in (.24, .63):
            L.tube(lander, copper, polar(a,.89,dz), polar(a,1.16,dz+.055), .023)
    for a in (0, pi/2, pi, 3*pi/2):
        L.tube(lander, grey, polar(a,.69,.49,-.40), polar(a,.69,.49,.40), .205, 24)
        for t in (-.32,.32):
            L.tube(lander, steel, polar(a,.69,.49,t-.017), polar(a,.69,.49,t+.017), .218, 24)
        L.plate(lander, grey, polar(a,.61,.767), (.39,.44,.142), a)

    deck_outline = [(-.78,-1.035), (.78,-1.035), (1.095,-.73), (1.095,.73),
                    (.78,1.035), (-.78,1.035), (-1.095,.73), (-1.095,-.73)]
    prism(lander, grey, deck_outline, .844, .884)
    prism(lander, light, deck_outline, .884, .909)
    for x in (-WHEEL_TRACK, WHEEL_TRACK):
        L.plate(lander, steel, (x,0,(LUNA_DECK+.909)/2), (.29,2*(LUNA_HINGE-.017),LUNA_DECK-.909))
        for y in (-.79,-.52,-.23,.23,.52,.79):
            L.plate(lander, grey, (x+.116,y,.923), (.032,.031,.020))
    for y in (-.83, -.46, .46, .83):
        L.beam(lander, steel, (-1.04,y,.817),(1.04,y,.817),.043,.052)
    for side in (-1,1):
        L.tube(lander, grey, (side*.28,-.5,.44),(side*.28,.5,.44),.03,12)

    for x in (-.61,.61):
        L.plate(lander,grey,(x,0,.912),(.045,1.81,.006))
        for j in range(13):
            L.cylinder(lander,steel,.014,.915,.920,8,(x,(j-6)*.139))
    for y in (-.62,0,.62):
        L.plate(lander,grey,(0,y,.912),(1.18,.037,.006))
        for x in (-.49,-.27,.27,.49):
            L.cylinder(lander,steel,.014,.915,.921,8,(x,y))
    for x in (-.48,.48):
        for y in (-.82,.82):
            L.plate(lander,steel,(x,y,.931),(.13,.118,.044))
            L.plate(lander,dark,(x,y,.954),(.086,.079,.003))

    nozzle = L.node("descent_engine", (0,0,.58), lander)
    L.lathe(nozzle, grey, [(.205,.13),(.211,.15),(.156,.256),(.102,.408),
                          (.11,.49),(.18,.54),(.18,.58)], 40)
    L.lathe(nozzle, dark, [(.192,.133),(.145,.26),(.091,.41),(0,.49)][::-1], 40)
    L.cylinder(nozzle, steel, .21, .145, .158, 40)

    interface = L.node("launch_interface", (0,0,.05), lander)
    L.lathe(interface,grey,[(.295,.05),(.357,.05),(.357,.081),(.334,.098),
                            (.324,.192),(.296,.192),(.295,.05)],32)
    for i in range(3):
        a=i*tau/3
        L.beam(interface,steel,polar(a,.325,.183),polar(a,.467,.406),.047)

    for i in range(4):
        a = radians(45+90*i)
        pivot = polar(a,1.497,.62)
        plan = polar(a,1.79,0)
        axis = (sin(a),-cos(a),0)
        leg = L.node(f"leg_{i}", pivot, lander)
        for offset in (-.147,.147):
            L.tube(lander,grey,polar(a,1.02,.728,offset),polar(a,1.497,.62,offset),.043,14)
            L.tube(lander,steel,polar(a,1.497,.62,offset),polar(a,1.497,.62,offset*1.23),.053,16)
        L.tube(leg,grey,polar(a,1.497,.62,-.060),polar(a,1.497,.62,.060),.050,16)
        L.tube(leg, steel, pivot, (*plan[:2],.094), .039, 14)
        L.tube(leg, grey, polar(a,1.522,.59), polar(a,1.63,.38), .053, 14)
        for offset in (-.065,.065):
            L.tube(leg, steel, polar(a,1.525,.588,offset), polar(a,1.74,.156), .021,12)
        L.lathe(leg, steel, [(.12,0),(.17,.013),(.17,.029),(.143,.051),(.067,.088),(0,.088)],
                24, plan[:2], caps=True)
        L.cylinder(leg, grey, .072, .089, .12, 16, plan[:2])
        motion[leg.name] = dict(axis=gltf(axis), deployed_deg=0, stowed_deg=136)

    slope = atan2(.034-LUNA_DECK, LUNA_TOE-LUNA_HINGE)
    for i, side in enumerate((1, -1)):
        ramp = L.node(f"rover_ramp_{i}", (0,side*LUNA_HINGE,LUNA_DECK), lander)
        direction = Vector((0,side*cos(slope),sin(slope)))
        normal = Vector((0,-side*sin(slope),cos(slope)))
        length = (LUNA_TOE-LUNA_HINGE)/cos(slope)
        frame = Matrix(((1,0,0), (0,cos(slope),-side*sin(slope)),
                        (0,side*sin(slope),cos(slope))))
        for x in (-WHEEL_TRACK, WHEEL_TRACK):
            start = Vector((x,side*LUNA_HINGE,LUNA_DECK))
            for dx in (-.164,.164):
                latch=start+Vector((dx,0,-.023))
                # Place the stationary hinge cheeks either side of the rotating rails.
                L.tube(lander,grey,latch-Vector((.011,0,0)),latch+Vector((.011,0,0)),.023,16)
                L.plate(lander,steel,latch+Vector((0,-side*.027,-.015)),(.021,.052,.026))
            # Cross bars lie flush with both longitudinal wheel supports.
            # Two thin longitudinal runners carry the wheels across each grid gap.
            for dx in (-.124,.124):
                base = start+Vector((dx,0,0))
                L.plate(ramp, light, base+direction*(length/2)-normal*.016,
                        (.04,length,.032), frame)
            for dx in (-.034,.034):
                base = start+Vector((dx,0,0))
                L.plate(ramp, steel, base+direction*(length/2)-normal*.009,
                        (.024,length,.018), frame)
            for step in range(25):
                d = (step+.48)*length/25
                L.plate(ramp, steel, start+direction*d-normal*.009,
                        (.208,.028,.018), frame)
            for edge in (-.132,.132):
                L.plate(ramp, grey, start+Vector((edge,0,0))+direction*length*.48-normal*.052,
                        (.024,length*.91,.033), frame)
            y = side*LUNA_TOE
            outline = [(-.14,y),(.14,y),(.12,y+side*.17),(-.12,y+side*.17)]
            coords = [(x+dx,v,z) for z, pts in ((0,outline),(.034,outline)) for dx,v in pts]
            coords[6] = (*coords[6][:2],.003)
            coords[7] = (*coords[7][:2],.003)
            faces = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
            L.mesh(ramp, light, coords, faces if side==1 else [f[::-1] for f in faces])
        motion[ramp.name] = dict(axis=[side,0,0], deployed_deg=0, stowed_deg=RAMP_ANGLE)
    finish(path, "Luna 17 KT descent stage", LUNA_REFS,
           dict(sphere_diameter=.88, deck_height_estimate=LUNA_DECK,
                wheel_tread_center_spacing=2*WHEEL_TRACK, rover_wheel_outer_width=2.00998,
                ramp_reach_estimate=3.11, foot_contact_y=0), motion,
           "Shipped in the landed pose, with the rover supplied separately. "
           "Both ramp nodes articulate about their inner edges; deploy with a seated rover. "
           "Estimates: KT structure and finish, ramp rail/grid/pin dimensions, leg hinges, engine finish and routing, launch interface. "
           "No jettisonable pre-descent tanks are included.",
           attachment=dict(launch="attach_vehicle", launch_plane_y=.05,
                           rover="attach_rover", rover_asset="library/payloads/lunokhod_1.glb",
                           rover_wheel_contact_y=-.001, drive_axis=[0,0,1]))


def build_stsat(path):
    L.reset()
    root = L.node("stsat_2c")
    bus = L.node("bus", (0,0,.113), root)
    adapter = L.node("launch_adapter", parent=root)
    L.node("attach_vehicle", parent=root)
    gold = L.pbr("gold_anodized_structure", "b29a62", .68, .37)
    shade = L.pbr("recessed_panels", "3e3c36", .33, .61)
    silver = L.pbr("machined_fittings", "b6bac0", .72, .34)
    rim = L.pbr("light_gold_panel_backs", "c4ad71", .49, .44)
    quartz = L.pbr("retroreflectors", "a7b5bf", .64, .24)
    white = L.pbr("white_ceramic_equipment", "cbd0cf", .16, .52)
    black = L.pbr("black_cell_substrate", "181b25", .29, .48)
    cells = [L.pbr(f"body_cell_{i}", color, .37, .36) for i,color in
             enumerate(("191f30","1b2335","1c2438","181e2d"))]
    outline = [(0,-.453),(.3795,-.2265),(.3795,.2265),(0,.453),(-.3795,.2265),(-.3795,-.2265)]
    prism(bus, shade, [(x*.998,y*.998) for x,y in outline], .113, .966)
    prism(bus, gold, outline, .113, .153)
    prism(bus, gold, outline, .936, .968)
    for i,(x,y) in enumerate(outline):
        nx,ny = outline[(i+1)%len(outline)]
        edge = Vector((nx-x,ny-y,0))
        u = edge.normalized()
        v = Vector((0,0,1))
        normal = u.cross(v)
        base = Vector((x,y,0))
        angle = atan2(u.y,u.x)
        L.plate(bus, gold, base+u*.017+Vector((0,0,.546)), (.034,.021,.795), angle)
        for z in (.169,.545,.92):
            L.plate(bus, gold, base+edge*.5+Vector((0,0,z)),
                    (edge.length-.033,.019,.027), angle)
        for z in (.338,.746):
            center = base+edge*.5+normal*.009+Vector((0,0,z))
            L.plate(bus, black, center, (edge.length-.077,.01,.328), angle)
            origin = center+normal*.0054-u*((edge.length-.094)/2)-v*.155
            panel_cells(bus, origin, u,v,edge.length-.094,.31,8,11,cells)
        for dx in (.018,edge.length-.018):
            for z in (.18,.30,.49,.60,.78,.91):
                p = base+u*dx+Vector((0,0,z))
                L.tube(bus,silver,p+normal*.012,p+normal*.015,.004,8)

    L.lathe(adapter, gold, [(.282,0),(.308,.014),(.308,.028),(.294,.032),
                             (.294,.096),(.308,.105),(.308,.113)],48,caps=True)
    for i in range(18):
        a = i*tau/18
        L.tube(adapter,silver,polar(a,.295,.046),polar(a,.303,.046),.005,8)
    reflector = L.node("retroreflector", (.142,-.108,.968), bus)
    center = (.142,-.108)
    L.cylinder(reflector,shade,.078,.968,.994,24,center)
    ellipsoid(reflector,silver,(*center,.994),(.069,.069,.063),24,10)
    L.cylinder(reflector,quartz,.019,1.052,1.058,12,center)
    for i in range(8):
        angle = tau*i/8
        start = Vector((center[0]+.049*cos(angle),center[1]+.049*sin(angle),1.035))
        end = start+Vector((.007*cos(angle),.007*sin(angle),.007))
        L.tube(reflector,quartz,start,end,.012,10)
    for x,y,r in [(-.15,-.115,.052),(.075,.20,.040),(-.172,.13,.041)]:
        L.cylinder(bus,silver,r,.968,1.009,16,(x,y))
        L.cylinder(bus,shade,r*.68,1.009,1.015,16,(x,y))
    L.plate(bus,white,(.03,.04,.986),(.103,.126,.036))

    motion = {}
    for i, sign in enumerate((-1,1)):
        x = sign*.432
        y = -.237
        pivot=(x,y,.55)
        wing = L.node(f"array_{i}",pivot,bus)
        L.tube(bus,silver,(sign*.38,y,.28),(x-sign*.014,y,.28),.009,12)
        L.tube(bus,silver,(sign*.38,y,.827),(x-sign*.014,y,.827),.009,12)
        L.cylinder(wing,silver,.013,.201,.877,16,(x,y))
        for z in (.363,.735):
            panel_center = (x+sign*.164,y,z)
            L.plate(wing,rim,panel_center,(.298,.021,.35))
            L.plate(wing,black,(panel_center[0],y-.013,z),(.253,.004,.304))
            panel_cells(wing,(panel_center[0]-.119,y-.0154,z-.144),
                        (1,0,0),(0,0,1),.238,.288,7,9,cells)
            for a,b in ((-.032,.01),(.05,-.066),(-.074,.087)):
                L.plate(wing,white,(panel_center[0]+a,y-.017,z+b),(.053,.003,.034))
            L.plate(wing,shade,(panel_center[0],y+.013,z),(.243,.004,.273))
            L.plate(wing,silver,(panel_center[0],y+.016,z),(.03,.004,.28))
        rotate_joint(wing,(0,0,1),sign*90)
        motion[wing.name] = dict(axis=[0,1,0],stowed_deg=sign*90,deployed_deg=0)
        antenna = L.node(f"antenna_{i}",(sign*.25,.083,.968),bus)
        L.plate(antenna,gold,(sign*.25,.083,.98),(.048,.04,.024))
        L.tube(antenna,shade,(sign*.25,.083,.99),(sign*.369,.187,1.134),.0042,9)
    finish(path, "STSAT-2C Naro Science Satellite", STSAT_REFS,
           dict(published_xyz_in_model_axes=[.759,1.134,.906],
                model_axes_gltf=["width","up","depth"], adapter_diameter_estimate=.616),
           motion,
           "Launch pose. User photograph shows the two extended, split-faced wings; their flight hinge "
           "positions, folded latch geometry, hidden-face finish, cell counts and antenna routing are estimates.",
           asset_state="stowed", photo_reference="User contact sheet 1, middle right.")

def foil_side(node, mats, start, end, z0, z1, seed):
    """A deterministic faceted blanket with seams, independently edged at each bay."""
    rng = Random(seed)
    start, end = Vector((*start,0)), Vector((*end,0))
    u = end-start
    normal = Vector((u.y,-u.x,0)).normalized()
    nx, nz = 6, 8
    vertices = []
    for row in range(nz+1):
        for col in range(nx+1):
            t = col/nx
            z = row/nz
            relief = 0
            if 0 < row < nz and 0 < col < nx:
                t += rng.uniform(-.026,.026)
                z += rng.uniform(-.021,.021)
                relief = rng.uniform(-.006,.009)
            vertices.append(start+u*t+Vector((0,0,z0+(z1-z0)*z))+normal*relief)
    faces = [[] for _ in mats]
    for row in range(nz):
        for col in range(nx):
            a = row*(nx+1)+col
            b = a+nx+1
            for f in ((a,a+1,b+1),(a,b+1,b)):
                faces[rng.choices(range(len(mats)),weights=(9,14,4,2))[0]].append(f)
    for mat, polygons in zip(mats, faces):
        if polygons:
            L.mesh(node,mat,vertices,polygons)


def build_osiris(path, mode):
    L.reset()
    root = L.node("OSIRIS_REx")

    def legacy(name):
        x, y, z = OSIRIS_BASELINE[name]["origin"]
        return L.node(name,(x,-z,y),root)

    bus = legacy("bus")
    steel = L.pbr("brushed_spacecraft_alloy", "a6a9ad", .67, .4)
    white = L.pbr("pale_thermal_fabric", "d4d2c7", .21, .64)
    trim = L.pbr("satin_spacer_alloy", "666b6e", .63, .42)
    dark = L.pbr("dark_anodized_components", "252527", .36, .55)
    gold = L.pbr("gold_mli_patches", "ab8b48", .64, .4)
    glass = L.pbr("optical_coatings", "282b37", .67, .26)
    foils = [L.pbr(f"foil_{i}",c,.68,r) for i,(c,r) in enumerate(
             [("989898",.45),("aaa9a5",.40),("90918f",.50),("b9b8b4",.40)])]
    cells = [L.pbr(f"array_cell_{i}",c,.46,.43) for i,c in
             enumerate(("201e33","25223b","27243b","1b1c2e","2b2941"))]
    outline = [(-1.07,-1.12),(.25,-1.12),(1.07,-.44),(1.07,1.06),
               (.92,1.17),(-.94,1.17),(-1.07,1.06)]
    prism(bus,trim,outline,.197,.264)
    prism(bus,steel,outline,2.702,2.78)
    prism(bus,foils[0],outline,2.78,2.86)
    # Each side is its own blanket surface. Keep the clipped TAGSAM corner clear.
    for i,(x,y) in enumerate(outline):
        p=(x,y)
        q=outline[(i+1)%len(outline)]
        foil_side(bus,foils,p,q,.264,2.702,i+476)
        delta=Vector((q[0]-x,q[1]-y,0))
        normal=Vector((delta.y,-delta.x,0)).normalized()
        angle=atan2(delta.y,delta.x)
        center=Vector((x,y,0))+delta*.5+normal*.019
        for z in (.305,1.33,2.66):
            L.plate(bus,foils[2],center+Vector((0,0,z)),(delta.length-.034,.012,.022),angle)
        for t in (.17,.42,.69,.85):
            for z in (.28,2.687):
                p0=Vector((x,y,z))+t*delta+normal*.015
                L.tube(bus,steel,p0,p0+normal*.009,.012,8)
    for x,y,z,w,h in [(-.64,-1.141,1.87,.39,.84),(-.06,-1.143,.93,.30,.69),
                      (.54,1.19,1.76,.43,.88),(-.48,1.192,1.2,.29,1.27)]:
        L.plate(bus,white,(x,y,z),(w,.032,h))
        for dz in (-.43,.43):
            L.plate(bus,steel,(x,y+( .021 if y>0 else -.021),z+dz*h),(w+.014,.009,.029))
    for x,z in ((-.075,2.02),(.23,1.57),(-.69,.65)):
        L.plate(bus,gold,(x,-1.15,z),(.23,.048,.24))
    for x,y in ((-.83,-.81),(-.82,.86),(.81,.84),(.65,-.70)):
        L.plate(bus,steel,(x,y,.312),(.253,.23,.145))
        L.lathe(bus,trim,[(.064,.17),(.066,.182),(.038,.248),(.04,.276)],16,(x,y))
        L.lathe(bus,dark,[(.031,.25),(.054,.171)],16,(x,y))

    adapter=L.node("launch_interface",parent=root)
    L.lathe(adapter,steel,[(.66,0),(.79,0),(.79,.048),(.73,.063),(.73,.15),
                          (.84,.179),(.84,.197),(.66,.197),(.66,0)],48)
    L.lathe(adapter,trim,[(.738,.069),(.755,.069),(.755,.099),(.738,.099)],48,caps=True)
    for i in range(24):
        a=tau*i/24
        x,y,_=polar(a,.766,.045)
        L.cylinder(adapter,trim,.012,.048,.057,8,(x,y))
    for i in range(4):
        a=pi/4+i*pi/2
        L.lathe(bus,trim,[(.079,.106),(.129,.118),(.129,.137),(.071,.199)],
                20,polar(a,.39,0)[:2])
        L.lathe(bus,dark,[(.059,.162),(.074,.107)],20,polar(a,.39,0)[:2])

    instrument=L.node("instrument_deck",(0,0,2.86),bus)
    for name,x,y,w,d,h,count in [
        ("ocams",-.59,.69,.39,.49,.16,3),("ola",-.76,.14,.29,.34,.12,2),
        ("ovirs",-.69,.99,.23,.14,.13,1),("otes",-.13,.86,.27,.31,.16,1),
        ("rexis",.88,.29,.23,.19,.17,1),
    ]:
        unit=L.node(name,(x,y,2.86),instrument)
        L.plate(unit,gold,(x,y,2.86+h*.23),(w,d,h*.46))
        L.plate(unit,trim,(x,y,2.86+h*.70),(w*.89,d*.88,h*.57))
        for i in range(count):
            px=x+(i-(count-1)/2)*w/max(count,2)
            r=min(d*.24,w/(2.65*count))
            L.lathe(unit,steel,[(r*1.17,2.86+h),(r,2.89+h),
                               (r*.72,2.89+h),(r*.72,2.87+h)],20,(px,y))
            L.cylinder(unit,glass,r*.71,2.857+h,2.870+h,20,(px,y))
    for i,(x,y) in enumerate(((-.92,-.87),(.84,.98))):
        ant=L.node(f"low_gain_{i}",(x,y,2.86),instrument)
        L.cylinder(ant,steel,.056,2.86,2.91,16,(x,y))
        L.cylinder(ant,white,.043,2.91,3.015,16,(x,y))

    hga=legacy("hga")
    # The legacy origin is the deck mounting plane. The tilted dish has its own frame.
    dish=Matrix.Translation((-.095,-1.17,2.559)) @ Matrix.Rotation(radians(61),4,'X')
    dish_mount=L.node("hga_mount",(-.095,-1.12,2.559),hga)
    L.plate(bus,trim,(-.095,-1.137,2.559),(.31,.055,.27))
    L.tube(dish_mount,trim,(-.095,-1.153,2.559),dish@Vector((0,0,-.042)),.116,28)
    hga=dish_mount
    L.lathe(hga,steel,[(0,-.066),(.23,-.038),(.49,.008),(.74,.076),(1,.169),
                      (1,.192),(.74,.10),(.49,.033),(.23,-.006),(0,-.032)],
            44,transform=dish)
    L.lathe(hga,foils[3],[(.987,.168),(1.012,.179),(1.009,.193),(.988,.19)],
            44,transform=dish)
    L.tube(hga,steel,dish@Vector((0,0,-.014)),dish@Vector((0,0,.427)),.038,16)
    L.tube(hga,white,dish@Vector((0,0,.371)),dish@Vector((0,0,.460)),.075,24)
    for i in range(3):
        a=i*tau/3+pi/2
        L.tube(hga,steel,dish@Vector(polar(a,.82,.114)),dish@Vector((0,0,.388)),.013,10)

    if mode=="stowed":
        base=dish@Vector((0,0,.15))
        cover=L.node("hga_cover",base,hga)
        covering=L.pbr("ivory_antenna_cover", "d8d8cd", .12, .72)
        L.lathe(cover,covering,[(1.012,.145),(1.038,.179),(1.038,.216),
                              (.81,.293),(.52,.393),(.20,.481),(.067,.515),(0,.516)],
                36,transform=dish)
        for i in range(10):
            a=tau*i/10
            profile=[(1.028,.222),(.519,.398),(.070,.518)]
            stations=[dish@Vector(polar(a,r,z)) for r,z in profile]
            offset=dish.to_3x3()@Vector((-.003*sin(a),.003*cos(a),0))
            for first,last in zip(stations,stations[1:]):
                L.mesh(cover,white,[first-offset,first+offset,last+offset,last-offset],
                       [(0,1,2,3)])

    src=legacy("sample_return_capsule")
    x,y=.566,.788
    release=L.node("src_release",(x,y,2.908),src)
    L.cylinder(bus,trim,.256,2.86,2.908,32,(x,y))
    L.lathe(release,dark,[(.23,2.908),(.33,2.931),(.39,2.969),(.405,3.026),
                         (.402,3.057)],52,(x,y),caps=True)
    L.lathe(release,white,[(.401,3.057),(.367,3.112),(.249,3.282),
                          (.149,3.390),(.102,3.408),(0,3.408)],52,(x,y))
    L.lathe(release,steel,[(.402,3.052),(.408,3.057),(.401,3.066)],52,(x,y))
    L.cylinder(release,trim,.055,3.408,3.422,18,(x,y))
    for i in range(12):
        a=i*tau/12
        L.tube(release,steel,(x+.401*cos(a),y+.401*sin(a),3.041),
               (x+.410*cos(a),y+.410*sin(a),3.041),.008,8)

    pose=OSIRIS_POSES[mode]
    motion={}
    for i,sign in enumerate((-1,1)):
        array=legacy(f"array_{i}")
        x=sign*1.1421
        z=1.5568
        for y in (-.145,.145):
            L.tube(bus,trim,(sign*1.07,y,z),(x,y,z),.045,18)
        L.tube(array,steel,(x,-.089,z),(x,.089,z),.052,20)
        L.beam(array,steel,(x+sign*.037,0,z),(x+sign*.142,0,z),.048)
        for yy in (-.81,.81):
            L.beam(array,steel,(x+sign*.134,yy*.043,z),
                   (x+sign*.28,yy,z),.048)
        start=x+sign*.258
        end=sign*3.10
        width=abs(end-start)
        center=(start+end)/2
        roll=L.node(f"array_{i}_roll",(start,0,z),array)
        L.plate(roll,trim,(center,0,z),(width,2.284,.060))
        L.plate(roll,dark,(center,0,z+.032),(width-.034,2.25,.004))
        L.plate(roll,foils[1],(center,0,z-.033),(width-.056,2.228,.006))
        for y in (-1.12,0,1.12):
            L.plate(roll,steel,(center,y,z-.041),(width-.028,.018,.012))
        for f in (.12,.50,.88):
            L.plate(roll,trim,(start+sign*width*f,0,z-.042),(.033,2.24,.012))
        for s in (-1,1):
            panel_cells(roll,(min(start,end)+.029,s*.563-.538,z+.0346),
                        (1,0,0),(0,1,0),width-.058,1.076,10,7,cells)
        roll_angle=180 if mode=="stowed" else 0
        rotate_joint(roll,(1,0,0),roll_angle)
        motion[roll.name]=dict(axis=[1,0,0],flat_deg=0,stowed_deg=180,
                               tag_deg=0,asset_deg=roll_angle)
        angle=-sign*pose["wing"]
        rotate_joint(array,(0,1,0),angle)
        motion[array.name]=dict(axis=[0,0,-1],flat_deg=0,
                               stowed_deg=-sign*OSIRIS_POSES["stowed"]["wing"],
                               tag_deg=-sign*OSIRIS_POSES["tag"]["wing"],asset_deg=angle)

    arm=legacy("tagsam_arm")
    shoulder=Vector((.86,-.79,1))
    elbow=shoulder+Vector((0,0,-1.35))
    wrist=elbow+Vector((0,0,-1.61))
    tip=wrist+Vector((0,0,-.39))
    elbow_node=L.node("tagsam_elbow",elbow,arm)
    wrist_node=L.node("tagsam_wrist",wrist,elbow_node)
    for dy in (-.095,.095):
        L.tube(bus,trim,(.65,-.730+dy,1),(.782,-.79+dy,1),.046,18)
    for i,(owner,a,b,r) in enumerate([(arm,shoulder,elbow,.046),
                                    (elbow_node,elbow,wrist,.039),
                                    (wrist_node,wrist,tip,.034)]):
        axle_low=.045 if i==0 else .074
        L.tube(owner,steel,a-Vector((axle_low,0,0)),a+Vector((.084,0,0)),.070-i*.010,20)
        L.tube(owner,trim,a+Vector((.084,0,0)),a+Vector((.101,0,0)),.043,16)
        L.tube(owner,steel,a,b,r,14)
        for f in (.09,.26,.83,.94):
            p=a.lerp(b,f)
            L.tube(owner,gold,p,p+Vector((0,0,-.021)),r+.007,14)
        if i<2:
            L.tube(owner,dark,a+Vector((.049,0,-.026)),
                   b+Vector((.049,0,.029)),.009,8)
    head=L.node("tagsam_head",tip,wrist_node)
    L.lathe(head,steel,[(0,tip.z-.053),(.142,tip.z-.053),(.158,tip.z-.035),
                        (.163,tip.z+.004),(.153,tip.z+.022),(.083,tip.z+.048),(0,tip.z+.058)],
            40,tip[:2])
    for i in range(24):
        a=i*tau/24
        p=(tip.x+.128*cos(a),tip.y+.128*sin(a))
        L.cylinder(head,dark,.010,tip.z-.055,tip.z-.052,8,p)
    for i,joint in enumerate((arm,elbow_node,wrist_node)):
        angle=pose["arm"][i]
        rotate_joint(joint,(1,0,0),angle)
        motion[joint.name]=dict(axis=[1,0,0],stowed_deg=OSIRIS_POSES["stowed"]["arm"][i],
                               tag_deg=OSIRIS_POSES["tag"]["arm"][i],asset_deg=angle)

    finish(path,"OSIRIS-REx "+("pre-encapsulation" if mode=="stowed" else "TAG Y-wing"),
           OSIRIS_REFS,dict(spacecraft_pds=[2.4,2.4,3.15],array_flat_span=6.2,
                           hga_diameter=2,src_diameter=.81,src_height=.50,arm_length=3.4),
           motion,
           "Shared bus and interfaces. The legacy sample_return_capsule origin is retained; src_release "
           "is the physical separation plane. Estimate: array fold angles and hinges, "
           "TAGSAM offsets and joint limits, blanket seams and color breakup, instrument backs, "
           "HGA pointing and protective cover shape, and capsule markings.",
           asset_state=mode, legacy_nodes=OSIRIS_BASELINE,
           photo_reference="User contact sheets 1 bottom center/right and 2 center/bottom right.",
           panel_transition='Unfold wings to 0 degrees before rolling 180 degrees, then tilt to the TAG angle.',
           conditional_nodes={"hga_cover":"Pre-encapsulation reference only; hide when depicting exposed flight hardware."})
    L.compare(OSIRIS_BASELINE,path)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--models",nargs="+", choices=("luna","stsat","osiris"),
                        default=("luna","stsat","osiris"))
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    for name in args.models:
        if STOP.exists():
            print("STOP present. No further GLBs will be written.")
            return
        if name=="luna":
            build_luna(LIBRARY/"payloads/luna_17_descent.glb")
        elif name=="stsat":
            build_stsat(LIBRARY/"payloads/stsat_2c.glb")
        else:
            deployed=LIBRARY/"early_missions/osiris_rex.glb"
            L.compare(OSIRIS_BASELINE,deployed)
            build_osiris(deployed.with_stem("osiris_rex_stowed"),"stowed")
            if STOP.exists():
                print("STOP present. No further GLBs will be written.")
                return
            build_osiris(deployed,"tag")


if __name__=="__main__":
    main()
