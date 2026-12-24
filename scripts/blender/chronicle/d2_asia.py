"""Rebuild the five D2 Asian spacecraft. Run in background Blender."""
import sys
from math import cos, pi, sin, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Matrix, Quaternion, Vector
import _lib as L
from _d2_spacecraft import Exterior, blanket, dish, local_plate, palette, wing, wrapped_box


UP = Vector((0, 0, 1))
TO_GLTF = Matrix.Rotation(-pi / 2, 3, 'X')


# Original GLB world frames in Blender axes. Keeping a fixed snapshot prevents
# successive export/import rounding from changing a rebuild.
REST_FRAMES = {
    'south_korea/danuri.glb': {
        'Danuri': ((0, 0, 0), None),
        'array_0': ((-0.84600002, 0, 1.28240001), (0.517162681, 0.482226908, -0.482226819, -0.517162681)),
        'array_1': ((0.84600002, 0, 1.28240001), (0.517162681, 0.482226908, 0.482226819, 0.517162681)),
        'bus': ((0, 0, 0), None),
        'hga': ((0, 0, 2.36999989), (0, 0, 0, -1.0)),
    },
    'new_missions/astrosat.glb': {
        'AstroSat': ((0, 0, 0), None),
        'array_0': ((-0.92119998, 0, 1.04159999), (0.517162681, 0.482226908, -0.482226819, -0.517162681)),
        'array_1': ((0.92119998, 0, 1.04159999), (0.517162681, 0.482226908, 0.482226819, 0.517162681)),
        'bus': ((0, 0, 0), None),
        'hga': ((0, 0, 1.94000006), (0, 0, 0, -1.0)),
        'instrument_deck': ((0, 0, 2.1099999), None),
    },
    'new_missions/change_1.glb': {
        'Change_1': ((0, 0, 0), None),
        'array_0': ((-0.94, 0, 1.23759997), (0.517162681, 0.482226908, -0.482226819, -0.517162681)),
        'array_1': ((0.94, 0, 1.23759997), (0.517162681, 0.482226908, 0.482226819, 0.517162681)),
        'bus': ((0, 0, 0), None),
        'hga': ((0, 0, 2.28999996), (0, 0, 0, -1.0)),
        'instrument_deck': ((0, 0, 2.46000004), None),
    },
    'new_missions/chandrayaan_2.glb': {
        'Chandrayaan_2': ((0, 0, 0), None),
        'orbiter': ((0, 0, 0), None),
        'array_0': ((-1.11000001, 0, 0.81999999), (0.5, 0.5, -0.5, -0.5)),
        'array_1': ((-2.91, 0, 0.81999999), (0.5, 0.5, -0.5, -0.5)),
        'hga': ((0, -0.97000003, 1.48000002), (0.818144023, 0.57501334, 0, 0)),
        'vikram_2': ((0, 0, 1.67999995), None),
        'lander_avionics': ((0, 0, 2.33999991), None),
        'leg_0': ((0.70, 0.70, 2.14999986), None),
        'leg_1': ((-0.70, 0.70, 2.14999986), None),
        'leg_2': ((-0.70, -0.70, 2.14999986), None),
        'leg_3': ((0.70, -0.70, 2.14999986), None),
        'rover_ramp': ((0, 0, 1.67999995), None),
    },
    'china/yutu_2.glb': {
        'Yutu_2': ((0, 0, 0), None),
        'array_0': ((0, -0.55000001, 0.62), (0.70710665, 0.707106888, 0, 0)),
        'array_1': ((0, 0.55000001, 0.62), (0, 0, -0.707106769, -0.707106769)),
        'wheel_-1_0': ((-0.57959998, -0.546, -0.01), (0, 0, -0.707106769, -0.707106769)),
        'wheel_-1_1': ((0, -0.546, -0.01), (0, 0, -0.707106769, -0.707106769)),
        'wheel_-1_2': ((0.57959998, -0.546, -0.01), (0, 0, -0.707106769, -0.707106769)),
        'wheel_1_0': ((-0.57959998, 0.546, -0.01), (0, 0, -0.707106769, -0.707106769)),
        'wheel_1_1': ((0, 0.546, -0.01), (0, 0, -0.707106769, -0.707106769)),
        'wheel_1_2': ((0.57959998, 0.546, -0.01), (0, 0, -0.707106769, -0.707106769)),
    },
}


class AsiaExterior(Exterior):
    def __init__(self, relative, names):
        self.path = L.ASSETS / 'library' / relative
        self.old = L.nodes(self.path, names)
        self.frames = {}
        self.objects = {}
        L.reset()
        for name in names:
            origin, rotation = REST_FRAMES[relative][name]
            parent = self.old[name]['parent']
            quaternion = Quaternion(rotation) if rotation is not None else None
            self.frames[name] = Matrix.LocRotScale(origin, quaternion, None)
            self.objects[name] = L.node(name, origin, self.objects.get(parent))


def set_frame(origin, direction, face):
    """A +Z extension with its active surface on local -Y."""
    z = Vector(direction).normalized()
    y = -Vector(face).normalized()
    x = y.cross(z).normalized()
    result = Matrix((x, z.cross(x), z)).transposed().to_4x4()
    result.translation = origin
    return result


def motion(exterior, name, axis, limits, mode="tracking"):
    world = exterior.frames.get(name, Matrix.Identity(4))
    local = TO_GLTF @ world.to_3x3().inverted() @ Vector(axis)
    return dict(axis=[round(value, 7) for value in local.normalized()],
                range_deg=limits, rest_deg=0, mode=mode)


def ring(owner, mat, xy, z, radius, thickness, steps=32):
    L.lathe(owner, mat, [(radius-thickness, z), (radius, z), (radius, z+thickness),
                         (radius-thickness, z+thickness), (radius-thickness, z)], steps, xy)


def optic(owner, m, xy, low, high, radius, skin='silver_mli'):
    L.cylinder(owner, m['dark_alloy'], radius*1.14, low, low+.028, 24, xy)
    L.lathe(owner, m[skin], [(radius*.95, low+.022), (radius, low+.07),
                            (radius, high-.025), (radius*.92, high),
                            (radius*.77, high), (radius*.77, high-.055)], 32, xy)
    L.cylinder(owner, m['cell_dark'], radius*.775, high-.063, high-.056, 28, xy)
    ring(owner, m['alloy'], xy, high-.032, radius*1.025, .013)


def nozzle(owner, m, origin, direction, radius, depth):
    f = Vector(direction).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    f.translation = origin
    L.lathe(owner, m['alloy'], [(radius*.48, 0), (radius*.49, depth*.31),
                              (radius*.82, depth*.72), (radius, depth),
                              (radius*.85, depth), (radius*.43, depth*.36)], 24, transform=f)
    L.cylinder(owner, m['carbon'], radius*.43, depth*.34, depth*.36, 16, transform=f)


def radiator(owner, m, center, size, channels, face=-1):
    x, y, z = center
    w, h = size
    L.plate(owner, m['dark_alloy'], center, (w+.035, .023, h+.038))
    L.plate(owner, m['white_radiator'], (x, y+face*.016, z), (w, .02, h))
    for k in range(1, channels):
        xx = x+w*(k/channels-.5)
        L.plate(owner, m['alloy'], (xx, y+face*.028, z), (.008, .005, h-.028))
    for xx in (x-w*.43, x+w*.43):
        for zz in (z-h*.43, z+h*.43):
            L.plate(owner, m['dark_alloy'], (xx, y+face*.029, zz), (.021, .007, .02))


def mount_wings(exterior, m, fixed, length, width, panels, gap, limits, rows=14):
    for i, s in enumerate((-1, 1)):
        name = f'array_{i}'
        pivot = exterior.frame(name).translation
        direction = Vector((s, 0, 0))
        f = set_frame(pivot, direction, UP)
        L.tube(fixed, m['alloy'], pivot-direction*.14, pivot+direction*.034, .076, 20)
        wing(exterior[name], m, f, length, width, panels, root_gap=gap, rows=rows, cols=11)
        limits[name] = motion(exterior, name, direction, [-180, 180])


def finish(exterior, **meta):
    """Keep legacy rest frames, including for parts with a separate physical hinge."""
    L.merge()
    world_meshes = {o: o.matrix_world.copy() for o in bpy.context.scene.objects if o.type == 'MESH'}
    new_nodes = {o: o.matrix_world.copy() for o in bpy.context.scene.objects
                 if o.type == 'EMPTY' and o.name not in exterior.frames}
    for name, obj in exterior.objects.items():
        obj.matrix_world = exterior.frames[name]
        bpy.context.view_layer.update()
    for obj, world in new_nodes.items():
        obj.matrix_world = world
        bpy.context.view_layer.update()
    for obj, world in world_meshes.items():
        obj.data.transform(obj.parent.matrix_world.inverted() @ world)
        obj.matrix_basis = Matrix.Identity(4)
    counts = sum(len(p.vertices)-2 for obj in world_meshes for p in obj.data.polygons)
    if not 5000 <= counts <= 15000:
        raise ValueError(f'{exterior.path.name}: triangle budget ({counts})')
    L.export(exterior.path, **meta)
    L.compare(exterior.old, exterior.path)


def danuri():
    e = AsiaExterior("south_korea/danuri.glb", ["Danuri", "bus", "array_0", "array_1", "hga"])
    m = palette()
    m['cell_dark'] = L.pbr('gray_violet_cells', '9a9ca9', .26, .37)
    m['cell_light'] = L.pbr('pale_violet_cells', 'b1b1bc', .27, .35)
    m['cell_back'] = L.pbr('pale_panel_back', 'b2afa7', .30, .38)
    bus = e['bus']
    for z, h, wid, depth in ((1.06, 1.94, 1.65, 2.10), (2.13, .20, 1.58, 1.99)):
        wrapped_box(bus, m, (0, 0, z), (wid, depth, h), 'black_mli', 'carbon', 17)
    radiator(bus, m, (.44, -1.056, 1.11), (.66, .90), 3)
    for x in (-.72, .72):
        L.plate(bus, m['dark_alloy'], (x, 0, .13), (.095, 1.96, .09))
        for y in (-.75, .75):
            nozzle(bus, m, (x, y, .13), (0, 0, -1), .076, .13)
            nozzle(bus, m, (x, y, 1.75), (0, 1 if y > 0 else -1, 0), .027, .13)
            nozzle(bus, m, (x*.9, y, .50), (0, 1 if y > 0 else -1, 0), .024, .12)
    for i in range(3):
        z = .70+i*.29
        L.plate(bus, m['ceramic'], (-.53, -1.102, z), (.23, .105, .18))
        L.plate(bus, m['carbon'], (-.53, -1.158, z), (.16, .012, .11))
    blanket(bus, m['gold_mli'], [(.829,-.85,.55),(.829,-.30,.55),
                                (.829,-.30,1.97),(.829,-.85,1.97)], 7, 14, .026, 8)
    for y in (-.84,-.31):
        L.plate(bus,m['gold_tape'],(.834,y,1.26),(.022,.025,1.42))
    for z in (.45,1.91):
        L.plate(bus,m['dark_alloy'],(.62,-1.08,z),(.27,.09,.13))
        L.beam(bus,m['alloy'],(.49,-1.115,z),(.77,-1.115,z),.018)
    for x, y, r, h in ((.47,.56,.14,.21),(-.49,.51,.17,.24),(.43,-.51,.10,.24)):
        optic(bus, m, (x,y), 2.23, 2.23+h, r, 'black_mli')
    kmag = L.node('kmag_boom', (-.67, .96, 1.84), bus)
    L.tube(kmag, m['carbon'], (-.67,.96,1.84), (-.74,1.36,2.58), .023)
    L.plate(kmag, m['silver_mli'], (-.74,1.36,2.58), (.08,.09,.10))
    L.tube(bus, m['alloy'], (.29, .1, 2.19), (0,0,2.289), .072, 16)
    L.cylinder(bus, m['alloy'], .075, 2.28, 2.364, 20)
    hga = e['hga']
    L.cylinder(hga, m['carbon'], .063, 2.371, 2.48, 20)
    L.tube(hga, m['carbon'], (0,0,2.44), (.03,.07,2.73), .058, 20)
    dish(hga, m, set_frame((.03,.07,2.73), (.15,.81,.57), (0,-.58,.82)),
         .335,.108,'dish_black',feed=.29,steps=48)
    act = {'hga': motion(e, 'hga', UP, [-35,35])}
    mount_wings(e,m,bus,2.20,1.61,1,.27,act,rows=22)
    finish(e, asset="Danuri (KPLO), operational exterior",
           references=["https://www.kari.re.kr/KOR/contents/67",
                       "https://www.nature.com/articles/s41598-025-95655-x"],
           reference_dimensions_m=dict(kari_body_width=1.82, kari_body_depth=2.14,
                                       kari_body_height=2.29, array_span_approx=6.092),
           articulation=act, notes=["Photo: d2_dawn_uly.jpg, lower left. Array panel size, "
           "dish diameter, mast tilt, silver radiator divisions, gold blanket boundaries, "
           "underside nozzle layout and individual fittings are estimated. Tracking limits "
           "describe the modeled clearance. The KMAG boom is shown extended with an estimated section."])


def astrosat():
    e = AsiaExterior("new_missions/astrosat.glb",
                 ["AstroSat","bus","array_0","array_1","hga","instrument_deck"])
    m = palette()
    bus, deck = e['bus'], e['instrument_deck']
    wrapped_box(bus,m,(0,0,.77),(1.76,1.75,1.35),'gold_mli','gold_tape',22)
    radiator(bus,m,(0,-.884,.79),(1.60,.94),5)
    radiator(bus,m,(.29,.881,.82),(.94,1.06),4,1)
    for x in (-.78,.78):
        for y in (-.66,.66):
            nozzle(bus,m,(x,y,.101),(0,0,-1),.053,.101)
            nozzle(bus,m,(x,y,1.25),(0,1 if y>0 else -1,0),.028,.16)
    L.plate(deck,m['alloy'],(0,0,1.47),(1.96,1.68,.05))
    for x in (-.64,-.20,.24):
        wrapped_box(deck,m,(x,.43,1.75),(.37,.62,.54),'gold_mli','gold_tape',round(abs(x)*100))
        L.plate(deck,m['white_radiator'],(x,.43,2.027),(.334,.55,.014))
        for i in range(9):
            L.plate(deck,m['dark_alloy'],(x,.18+i*.061,2.037),(.291,.013,.005))
    for x in (-.56,-.11):
        optic(deck,m,(x,-.37),1.49,2.51,.197,'gold_mli')
    optic(deck,m,(.49,-.37),1.49,2.29,.209,'silver_mli')
    L.plate(deck,m['copper'],(.68,.43,1.80),(.36,.51,.63))
    L.plate(deck,m['dark_alloy'],(.68,.43,2.122),(.30,.45,.024))
    for i in range(7):
        for j in range(9):
            if (i*i+j*5+i*j)%7 < 3:
                L.plate(deck,m['alloy'],(.553+i*.042,.253+j*.043,2.137),(.025,.025,.005))
    ssm = L.node('ssm', (.30,.96,1.48), deck)
    L.tube(ssm,m['alloy'],(.30,.96,1.48),(.30,.96,1.70),.116,20)
    for azimuth in (0,tau/3,2*tau/3):
        x,y = .30+.137*cos(azimuth), .96+.137*sin(azimuth)
        L.plate(ssm,m['silver_mli'],(x,y,1.76),(.17,.23,.20),azimuth)
        L.plate(ssm,m['carbon'],(x+.087*cos(azimuth),y+.087*sin(azimuth),1.76),(.018,.17,.125),azimuth)
    hga = e['hga']
    L.plate(hga,m['dark_alloy'],(-.49,.903,.34),(.48,.057,.24))
    for x in (-.645,-.495,-.345):
        L.plate(hga,m['ceramic'],(x,.940,.34),(.122,.018,.17))
    act = {}
    mount_wings(e,m,bus,3.88,1.40,2,.262,act,rows=15)
    finish(e, asset="AstroSat, in-orbit instrument configuration",
           references=["https://www.isro.gov.in/ISRO_EN/AstroSat-Spacecraft.html",
                       "https://www.isro.gov.in/Astrosat_Spacecraft.html",
                       "https://www.isro.gov.in/media_isro/pdf/Publications/Brochures/publication%284%29.pdf",
                       "https://pradan1.issdc.gov.in/"],
           reference_dimensions_m=dict(isro_spacecraft=[1.96,1.75,1.30],
                                       panel=[1.4,1.8], deployed_span_approx=9.604),
           articulation=act, notes=["ISRO documents a lower-body phased array, modeled under "
           "the legacy fixed hga node. Bus-to-deck height split, SSM fixed pose, individual "
           "instrument sizes, colors and apertures, wing-root length and back structure, "
           "radiator divisions and thruster positions are estimated. Tracking is about the modeled wing shafts."])


def change_1():
    e = AsiaExterior("new_missions/change_1.glb",
                 ["Change_1","bus","array_0","array_1","hga","instrument_deck"])
    m = palette()
    m['cell_dark'] = L.pbr('teal_photovoltaic', '284b54', .45, .31)
    m['cell_light'] = L.pbr('teal_cell_variation', '3e6470', .40, .34)
    m['cell_back'] = L.pbr('copper_wing_substrate', '77635a', .39, .41)
    bus, deck = e['bus'],e['instrument_deck']
    wrapped_box(bus,m,(0,0,1.25),(1.92,1.72,1.90),'gold_mli','gold_tape',63)
    radiator(bus,m,(-.47,-.866,1.29),(.77,1.31),8)
    radiator(bus,m,(.35,.866,1.24),(.94,1.42),8,1)
    L.plate(bus,m['alloy'],(0,0,.27),(1.81,1.60,.08))
    nozzle(bus,m,(0,0,.35),(0,0,-1),.29,.35)
    for x in (-.77,.77):
        for y in (-.58,.58):
            nozzle(bus,m,(x,y,.40),(0,0,-1),.055,.16)
            nozzle(bus,m,(x,y,1.82),(0,1 if y>0 else -1,0),.043,.34)
    L.plate(deck,m['silver_mli'],(0,0,2.213),(1.90,1.66,.045))
    for x,y,r,h in ((-.56,-.38,.116,.30),(-.19,-.42,.13,.15),(.40,-.52,.165,.15)):
        optic(deck,m,(x,y),2.24,2.24+h,r,'dark_alloy')
    for x in (-.51,.55):
        L.plate(deck,m['gold_mli'],(x,.50,2.31),(.38,.36,.13))
        L.plate(deck,m['ceramic'],(x,.50,2.382),(.29,.29,.013))
    L.tube(deck,m['alloy'],(-.66,.57,2.37),(-.90,.80,2.82),.018)
    L.tube(deck,m['alloy'],(.74,-.51,2.32),(1.00,-.82,2.62),.016)
    L.tube(bus,m['alloy'],(0,0,2.235),(0,0,2.287),.074,16)
    hga = e['hga']
    L.tube(hga,m['alloy'],(0,0,2.303),(0,.02,2.69),.061,16)
    dish(hga,m,set_frame((0,.02,2.69),(0,1,.15),(0,-.15,1)),
         .44,.113,'white_radiator',feed=.31,steps=48)
    act = {'hga': motion(e,'hga',UP,[-40,40])}
    mount_wings(e,m,bus,8.07,1.54,3,.33,act,rows=17)
    finish(e, asset="Chang'e 1, lunar orbit exterior",
           references=["https://vsso.nssdc.ac.cn/mobile/nssdc_zh/html/task/change1.html",
                       "https://www.cast.cn/english/channel/2018",
                       "https://news.ifeng.com/mainland/200710/1024_17_270253.shtml"],
           reference_dimensions_m=dict(nssdc_bus=[2.0,1.72,2.2], reported_span=18,
                                       reported_alternate_bus_width=2.22),
           articulation=act, notes=["CAST exhibition model and NSSDC visual material guide the "
           "shape. Flight-unit finishes, cell tint, exact panel subdivisions and rear hardware, "
           "dish diameter and support, sensor placement on the deck, MLI boundaries and "
           "engine and thruster dimensions are estimated. Tracking limits describe modeled clearance."])


def lander_shape(owner, m):
    bottom = [(-.64,-.71),(.64,-.71),(.79,-.54),(.79,.54),(.64,.71),
              (-.64,.71),(-.79,.54),(-.79,-.54)]
    top = [(x*.82,y*.85) for x,y in bottom]
    for i in range(8):
        j = (i+1)%8
        blanket(owner,m['gold_mli'],[(*bottom[i],1.98),(*bottom[j],1.98),
                                     (*top[j],2.79),(*top[i],2.79)],
                10 if i%2==0 else 4,11,.028,102+i)
        L.beam(owner,m['gold_tape'],(*bottom[i],1.98),(*top[i],2.79),.018)
    L.plate(owner,m['gold_mli'],(0,0,2.79),(1.26,1.16,.045))
    L.plate(owner,m['dark_alloy'],(0,0,1.977),(1.25,1.33,.045))
    for sign in (-1,1):
        points = [(sign*.83,-.54,2.01),(sign*.83,.54,2.01),
                  (sign*.67,.47,2.76),(sign*.67,-.47,2.76)]
        verts = list(map(Vector, points[::sign]))
        L.mesh(owner,m['cell_back'],verts,[(0,1,2,3)])
        normal = (verts[1]-verts[0]).cross(verts[3]-verts[0]).normalized()
        for row in range(15):
            for col in range(18):
                quad = [verts[0].lerp(verts[1],u/18).lerp(verts[3].lerp(verts[2],u/18),v/15)+normal*.007
                        for u,v in ((col+.08,row+.08),(col+.92,row+.08),
                                    (col+.92,row+.92),(col+.08,row+.92))]
                L.mesh(owner,m['cell_dark' if (row+col)%9 else 'cell_light'],quad,[(0,1,2,3)])


def chandrayaan_2():
    e = AsiaExterior("new_missions/chandrayaan_2.glb",
                 ["Chandrayaan_2","orbiter","array_0","array_1","hga","vikram_2",
                  "lander_avionics","leg_0","leg_1","leg_2","leg_3","rover_ramp"])
    m = palette()
    m['cell_light'] = L.pbr('indigo_cells','343fa0',.32,.33)
    m['cell_dark'] = L.pbr('indigo_cell_base','222c77',.37,.35)
    bus, lander, deck = e['orbiter'], e['vikram_2'], e['lander_avionics']
    wrapped_box(bus,m,(0,0,.89),(1.99,1.91,1.49),'silver_mli','silver_seam',50)
    for x in (-.76,.76):
        L.plate(bus,m['alloy'],(x,-.984,.72),(.17,.045,1.25))
    radiator(bus,m,(.43,-.977,.92),(.82,1.17),4)
    nozzle(bus,m,(0,0,.22),(0,0,-1),.235,.22)
    for x in (-.64,.64):
        for y in (-.63,.63):
            nozzle(bus,m,(x,y,.21),(0,0,-1),.049,.16)
            L.cylinder(bus,m['alloy'],.083,1.64,1.68,16,(x,y))
    for i in range(5):
        x = -.63+i*.31
        L.plate(bus,m['gold_mli'],(x,-.995,.39+(i%2)*.30),(.19,.12,.22))
        optics = m['cell_dark'] if i == 2 else m['carbon']
        L.plate(bus,optics,(x,-1.063,.39+(i%2)*.30),(.11,.015,.115))
    L.tube(bus,m['alloy'],(0,-.88,1.45),(0,-1.085,1.48),.057)
    hga, origin = e['hga'], e.frame('hga').translation
    L.tube(hga,m['alloy'],origin+Vector((0,-.144,0)),(0,-1.27,1.51),.050,16)
    dish(hga,m,set_frame((0,-1.28,1.51),(0,-1,.28),(0,.28,1)),.31,.07,
         'white_radiator',feed=.23,steps=40)
    act = {'hga': motion(e,'hga',UP,[-20,20])}
    direction = Vector((-1,0,0))
    root = e.frame('array_0').translation
    joint = e.frame('array_1').translation
    L.tube(bus,m['alloy'],root-direction*.14,root+direction*.034,.076,20)
    wing(e['array_0'],m,set_frame(root,direction,UP),1.80,1.36,1,root_gap=.22,rows=15,cols=11)
    wing(e['array_1'],m,set_frame(joint,direction,UP),1.78,1.36,1,root_gap=.095,rows=15,cols=11)
    L.tube(e['array_0'],m['alloy'],joint-direction*.065,joint+direction*.034,.042,16)
    for name, partner in (('array_0','array_1'),('array_1','array_0')):
        act[name] = {**motion(e,name,direction,[-180,180]),"synchronized_with":partner}
    lander_shape(lander,m)
    for x in (-.52,.52):
        for y in (-.50,.50):
            nozzle(lander,m,(x,y,1.965),(0,0,-1),.079,.19)
            L.cylinder(lander,m['dark_alloy'],.079,1.68,1.974,16,(x*.77,y*.77))
    nozzle(lander,m,(0,0,1.965),(0,0,-1),.094,.22)
    for x,y,r in ((-.42,.27,.17),(.39,.29,.20)):
        optic(deck,m,(x,y),2.80,3.10,r,'gold_mli')
    L.plate(deck,m['ceramic'],(.03,-.27,2.85),(.33,.27,.12))
    for theta in (0,tau/3,2*tau/3):
        L.tube(deck,m['gold_tape'],(.22*cos(theta),.26+.22*sin(theta),2.83),
               (.10*cos(theta),.26+.10*sin(theta),3.157),.019,10)
    L.cylinder(deck,m['white_radiator'],.156,3.155,3.205,28,(0,.26))
    for i in range(4):
        name = f'leg_{i}'
        angle = pi/4+i*pi/2
        radial = Vector((cos(angle),sin(angle),0))
        axis = radial.cross(UP)
        hinge = e.frame(name).translation
        ankle = radial*1.77+UP*1.73
        L.tube(lander,m['alloy'],hinge-radial*.17,hinge-radial*.087,.041,12)
        L.tube(e[name],m['gold_tape'],hinge,ankle,.047,16)
        L.tube(e[name],m['alloy'],hinge.lerp(ankle,.29),ankle,.030,16)
        for sign in (-1,1):
            anchor = hinge+axis*sign*.168+UP*.061+radial*.10
            L.tube(e[name],m['alloy'],anchor,hinge.lerp(ankle,.75),.018,10)
        L.lathe(e[name],m['alloy'],[(.126,1.68),(.153,1.693),(.153,1.709),
                                   (.098,1.741),(.049,1.748)],28,ankle.xy,caps=True)
        act[name] = {**motion(e,name,axis,[0,82],"fold"),"deployed_deg":0,"retracted_deg":82}
    ramp = L.node('ramp_hinge',(0,-.826,1.99),e['rover_ramp'])
    L.plate(lander,m['gold_tape'],(0,-.732,1.983),(.66,.101,.025))
    L.plate(ramp,m['carbon'],(0,-.841,2.35),(.64,.025,.72))
    for x in (-.318,.318):
        L.plate(ramp,m['gold_tape'],(x,-.861,2.35),(.022,.022,.72))
    for z in (2.01,2.14,2.27,2.40,2.53,2.66):
        L.plate(ramp,m['alloy'],(0,-.858,z),(.62,.012,.014))
    ramp_deployed = 111.79
    act['ramp_hinge'] = {**motion(e,'ramp_hinge',(1,0,0),[0,ramp_deployed],"deploy"),
                         "stowed_deg":0,"deployed_deg":ramp_deployed}
    for name in ('array_1','leg_0','leg_1','leg_2','leg_3'):
        parent = e.old[name]['parent']
        pivot = e.frame(name).translation-e.frame(parent).translation
        e.old[name]['origin'] = list(TO_GLTF @ pivot)
    finish(e, asset="Chandrayaan-2 orbiter and Vikram (2019)",
           references=["https://www.isro.gov.in/media_isro/pdf/GSLVMkIII_M1.pdf",
                       "https://www.isro.gov.in/chandrayan_spacecraft.html",
                       "https://www.planetary.org/space-images/chandrayaan-2-integrated",
                       "https://new1.isro.gov.in/media_isro/pdf/science/hand_book_payloads_data_and_science.pdf#page=11",
                       "https://epizodsspace.airbase.ru/bibl/inostr-yazyki/AIAA/2018/Chandrayaan-2.pdf#page=4"],
           reference_dimensions_m=dict(isro_orbiter=[3.2,5.8,2.1], isro_vikram=[2.54,2,1.2],
                                       vikram_stack_origin_y=1.68, vikram_contact_local_y=0),
           articulation=act, notes=["Integrated assembly with legacy mating height. The deployed "
           "foot soles are at local Vikram Y=0, world stack Y=1.68. The orbiter has two "
           "panels modeled end-to-end on one side, deployed in the rest pose. The shared "
           "tracking axis is a modeling assumption. Fold the legs and stow the ramp for "
           "the launch presentation. Raise or "
           "extract Vikram before opening the ramp above other scene geometry. "
           "The leg hinges are at the four corners and the ramp is centered on the front face "
           "as shown in the Vikram photographs. Hinge dimensions, modeled ranges, the array "
           "mounting coordinates and panel dimensions, MLI seams, instrument placement, "
           "dish angle, avionics and details hidden under Vikram are estimated."])


def lunar_wheel(owner, m, axle, s):
    f = set_frame(axle,(0,s,0),UP)
    L.lathe(owner,m['dark_alloy'],[(.133,-.074),(.169,-.074),(.182,-.054),
                                   (.182,.055),(.168,.071),(.133,.071),(.133,-.074)],
            32,transform=f)
    L.cylinder(owner,m['alloy'],.063,-.078,.071,24,transform=f)
    for j in range(12):
        a = tau*j/12
        local_plate(owner,m['alloy'],f@Matrix.Rotation(a,4,'Z'),(.103,0,.061),(.101,.021,.014))
    for j in range(32):
        a = j*tau/32
        radius = .190 if j in (8,24) else .188
        f2 = f@Matrix.Rotation(a,4,'Z')
        local_plate(owner,m['alloy'],f2,(radius-.008,0,0),(.016,.019,.158))


def yutu_2():
    e = AsiaExterior("china/yutu_2.glb",
                 ["Yutu_2","array_0","array_1"] +
                 [f"wheel_{s}_{i}" for s in (-1,1) for i in range(3)])
    m = palette()
    m['cell_dark'] = L.pbr('black_blue_rover_cells','3f5064',.32,.34)
    m['cell_light'] = L.pbr('silver_blue_rover_cells','758598',.42,.35)
    m['cell_back'] = L.pbr('dark_rover_panel_substrate','3b3831',.36,.46)
    body = L.node('bus',(0,0,0),e['Yutu_2'])
    wrapped_box(body,m,(0,0,.441),(1.34,.88,.324),'silver_mli','silver_seam',88)
    L.plate(body,m['carbon'],(0,0,.295),(1.30,.84,.062))
    L.plate(body,m['alloy'],(0,0,.611),(1.35,.944,.033))
    blanket(body,m['gold_mli'],[(-.61,-.41,.631),(.63,-.41,.631),(.63,.41,.631),(-.61,.41,.631)],
            10,8,.019,27)
    for i,x in enumerate((-.51,-.23,.03)):
        L.plate(body,m['silver_mli'],(x,-.28,.672),(.21,.16,.085))
        L.plate(body,m['dark_alloy'],(x,-.362,.673),(.133,.013,.050))
    L.plate(body,m['ceramic'],(.50,.16,.68),(.19,.23,.11))
    for y in (-.16,.16):
        L.plate(body,m['dark_alloy'],(.672,y,.48),(.04,.16,.11))
        L.plate(body,m['alloy'],(.699,y,.48),(.023,.106,.078))
    mast = L.node('panoramic_mast',(.36,.15,.62),body)
    L.tube(mast,m['alloy'],(.36,.15,.62),(.36,.15,1.27),.042,20)
    L.tube(mast,m['gold_tape'],(.36,.15,.68),(.36,.15,1.09),.047,16)
    L.plate(mast,m['white_radiator'],(.36,.15,1.29),(.16,.31,.115))
    for y in (.04,.25):
        nozzle(mast,m,(.43,y,1.3),(1,0,0),.050,.069)
        L.plate(mast,m['carbon'],(.493,y,1.30),(.008,.058,.055))
    L.tube(body,m['alloy'],(-.55,-.32,.60),(-.69,-.39,1.02),.015)
    L.plate(body,m['white_radiator'],(-.70,-.39,1.05),(.086,.054,.096))
    L.tube(body,m['alloy'],(.28,-.35,.62),(.41,-.40,.88),.022)
    dish(body,m,set_frame((.41,-.40,.88),(.45,-.26,.85),(0,.95,.30)),.106,.03,
         'white_radiator',feed=.087,steps=24)
    act = {}
    for i,s in enumerate((-1,1)):
        rocker = L.node(f'rocker_{i}',(.19,s*.46,.36),body)
        bogie = L.node(f'bogie_{i}',(-.28,s*.48,.28),rocker)
        L.tube(rocker,m['alloy'],(.58,s*.418,.19),(.19,s*.418,.36),.037,12)
        L.tube(rocker,m['alloy'],(.19,s*.418,.36),(-.28,s*.418,.28),.044,12)
        for x in (-.58,0):
            L.tube(bogie,m['alloy'],(-.28,s*.418,.28),(x,s*.418,.19),.036,12)
        for j in range(3):
            name = f'wheel_{s}_{j}'
            legacy = e.frame(name).translation
            axle = Vector((legacy.x,legacy.y,.190))
            side = 1 if axle.y > 0 else -1
            hub_name = f'wheel_hub_{i}_{j}'
            hub = L.node(hub_name,axle,e[name])
            lunar_wheel(hub,m,axle,side)
            L.tube(body,m['dark_alloy'],(axle.x,side*.430,.19),
                   (axle.x,side*.461,.19),.035,12)
            act[hub_name] = motion(e,hub_name,(0,side,0),[-180,180],"roll")
        name = f'array_{i}'
        pivot = e.frame(name).translation
        outward = Vector((0,-1 if pivot.y < 0 else 1,0))
        f = set_frame(pivot,outward,UP)
        L.tube(body,m['alloy'],pivot-outward*.09,pivot+outward*.019,.033,12)
        wing(e[name],m,f,.81,1.23,1,root_gap=.12,rows=9,cols=14)
        act[name] = {**motion(e,name,outward.cross(UP),[0,78],"fold"),
                     "deployed_deg":0,"retracted_deg":78}
    finish(e, asset="Yutu-2, deployed on the lunar surface",
           references=["https://www.planetary.org/space-images/yutu-2-rover-in-high-resolution",
                       "https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/l/LROC_rovers_of_the_solar_system.pdf#page=11",
                       "https://hk.space.museum/image/Exhibition/CLME/CLME_parent_child_booklet_Eng.pdf#page=8"],
           reference_dimensions_m=dict(yutu_family_stowed=[1.5,1.0,1.1],
                                       nasa_yutu_family_height_approx=1.5, modeled_tread_radius=.19,
                                       ground_y=0, modeled_deployed_span=2.72),
           articulation=act, notes=["Photo: d1_moon.jpg, middle center. Wheel_* pivots and "
           "parents preserve the legacy assembly; rotate wheel_hub_* at the physical axle. "
           "The suspension is modeled in a fixed level position. Modeled panel span follows "
           "the legacy presentation. Exact mast height, hub and tread pattern, camera apertures, "
           "underside suspension details, instruments, foil colors and antenna profiles are estimated."])


BUILDERS = (danuri, astrosat, change_1, chandrayaan_2, yutu_2)
if __name__ == '__main__':
    stop = Path(__file__).resolve().parents[3] / 'docs/codex/chronicle-models/STOP'
    selected = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for build in BUILDERS:
        if stop.exists():
            print('STOP found; no further model exports.')
            break
        if not selected or build.__name__ in selected:
            build()
