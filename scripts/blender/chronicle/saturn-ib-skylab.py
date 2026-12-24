"""Skylab crew launch vehicle. Run with Blender -b --factory-startup --python."""
from math import atan2, sin, cos, pi, tau, radians
from pathlib import Path
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Vector, Matrix
from mathutils.geometry import tessellate_polygon
import _lib as L
from _lib import beam, cylinder, lathe, mesh, node, pbr, plate, tube

L.reset()
white = pbr("enamel", "edece5", .08, .37)
rib = pbr("stringer", "c0c1bb", .24)
black = pbr("roll", "212429", .11)
dark = pbr("carbon", "29272b", .42, .72)
steel = pbr("inconel", "756f69", .65, .43)
silver = pbr("alloy", "bfc5c8", .72, .31)
foil = pbr("foil", "8b9194", .81, .26)
red = pbr("oxide", "c82b21", .11)
blue = pbr("navy", "233862")
gold = pbr("bronze", "af7740", .6)
inch = .0254
base, split, iu_z, sla_z, hinge, sm, cm, tip = [
    s*inch for s in (962.304,1186.804,1662.859,1698.859,1781.309,2033.799,2211.484,2681.859)]
R = 130*inch
root = node("saturn_ib_skylab")
one = node("stage1", parent=root)
inter = node("interstage12", (0,0,base), one)
two = node("stage2", (0,0,split), root)
iu = node("iu", (0,0,iu_z), two)
adapter = node("adapter", (0,0,sla_z), root)
payload = node("payload", (0,0,sm), root)
command = node("command_module", (0,0,cm), payload)
les = node("les", (0,0,cm+.02), root)
motion = {n.name: dict(axis=[0,-1,0], action="separate") for n in (one,two)}
motion.update({n.name: dict(axis=[0,1,0], action="separate") for n in (payload,command,les)})


def polar(a, r, z, t=0):
    return Vector((r*cos(a)-t*sin(a), r*sin(a)+t*cos(a), z))


def band(n, m, r, z, h, steps=64, xy=(0,0)):
    lathe(n, m, [(r-.023,z),(r,z),(r,z+h),(r-.023,z+h)], steps, xy)


def stringers(n, r, low, high, count, paint=lambda a: rib):
    for j in range(count):
        a = tau*j/count
        mesh(n,paint(a),[polar(a,r+d,z,t) for z in (low,high)
                         for d,t in [(-.004,-.028),(.031,0),(-.004,.028)]],
             [(0,1,4,3),(1,2,5,4)])


# Hand drawn block letter outlines. Wrap the strokes around each tank.
glyph = {
    'U': [[(0,7),(0,1),(1,0),(4,0),(5,1),(5,7),(4,7),(4,1),(1,1),(1,7)]],
    'N': [[(0,0),(0,7),(1,7),(4,2),(4,7),(5,7),(5,0),(4,0),(1,5),(1,0)]],
    'I': [[(1,0),(4,0),(4,1),(3,1),(3,6),(4,6),(4,7),(1,7),(1,6),(2,6),(2,1),(1,1)]],
    'T': [[(2,0),(3,0),(3,6),(5,6),(5,7),(0,7),(0,6),(2,6)]],
    'E': [[(0,0),(5,0),(5,1),(1,1),(1,3),(4,3),(4,4),(1,4),(1,6),(5,6),(5,7),(0,7)]],
    'D': [[(0,0),(1,0),(1,7),(0,7)],[(1,0),(4,0),(5,1),(5,6),(4,7),(1,7),(1,6),(3.7,6),(4,5.7),(4,1.3),(3.7,1),(1,1)]],
    'S': [[(0,0),(5,0),(5,4),(1,4),(1,6),(5,6),(5,7),(0,7),(0,3),(4,3),(4,1),(0,1)]],
    'A': [[(0,0),(1,0),(2.5,6),(4,0),(5,0),(3.2,7),(1.8,7)],[(1.5,2),(3.5,2),(3.25,3),(1.75,3)]]
}


def stencil(n, a, offset, r, top, label, unit):
    for ch in label:
        for points in glyph.get(ch, []):
            poly = [Vector((x-2.5,y-7,0)) for x,y in points]
            # Split wide triangles before mapping them to the cylinder.
            for ids in tessellate_polygon([poly]):
                tri = [poly[i] for i in ids]
                def emit(v):
                    x,y,_ = v
                    return polar(a,offset,top+y*unit)+polar(a+x*unit/r,r+.014,0)
                def draw(p):
                    if max(v.x for v in p)-min(v.x for v in p) < 1.7:
                        verts = [emit(v) for v in p]
                        if (verts[1]-verts[0]).cross(verts[2]-verts[0]).dot(polar(a,1,0)) < 0:
                            verts.reverse()
                        mesh(n, red, verts, [(0,1,2)])
                        return
                    i,j,k = sorted(p, key=lambda v:v.x)
                    mid = (i+k)*.5
                    draw([i,j,mid])
                    draw([mid,j,k])
                draw(tri)
        top -= (9 if ch != ' ' else 4)*unit


# Keep original mesh batches. The photographic finish is applied after merge.
for i in range(8):
    a = i*pi/4
    paint = black if i%2 else white
    lathe(one,paint,[(3.18,1.32),(3.47,2.26),(3.47,4.42),(3.26,4.82)],
          8,start=a-pi/8,sweep=pi/4)
    # Double wedge section, swept leading edge, narrow tip plate.
    outline = [(3.24,1.58,.21),(6.19,1.58,.064),(6.19,2.04,.055),
               (3.41,5.15,.075),(3.27,3.46,.23)]
    verts = [polar(a,r,z,t*s) for s in (-1,1) for r,z,t in outline]
    faces = [(0,1,2,3,4),(9,8,7,6,5)]+[(j,j+5,(j+1)%5+5,(j+1)%5) for j in range(5)]
    mesh(one,paint,verts,faces)
    plate(one,steel,polar(a,4.73,1.556),(2.94,.22,.055),a)
    plate(one,silver,polar(a,5.12,1.5011),(.65,.47,.0558),a)
    plate(one,rib,polar(a,6.184,1.8),(.037,.15,.49),a)
    plate(one,paint,polar(a,3.45,3.63),(.24,.54,1.58),a)
    plate(one,steel,polar(a,3.535,3.56,.49),(.15,.32,.4),a)
    for j in (-2,-1,0,1,2):
        b = a+pi/8+j*.05
        plate(one,rib if j<0 else black,polar(b,3.48,3.19),(.046,.046,1.74),b)
# Perforated shield: keep all eight throats open when the engines steer.
loops = [[polar(-tau*i/64,3.18,1.32) for i in range(64)]]
for j in range(8):
    a = pi/8+j*pi/4
    beam(one,foil,polar(a,1.31,1.27),polar(a,3.14,1.27),.077)
    a = j*pi/2+(pi/4 if j>3 else 0)
    hub = polar(a,.877 if j>3 else 2.541,1.32)
    radius = .46 if j>3 else .615
    loops.append([hub+polar(tau*k/16,radius,0) for k in range(16)])
    lathe(one,dark,[(radius-.008,1.32),(radius-.008,1.253),(radius+.034,1.253),
                    (radius+.034,1.32)],16,hub.xy)
mesh(one,steel,[v for loop in loops for v in loop],tessellate_polygon(loops))
band(one,foil,3.49,2.25,.08)
band(one,rib,3.49,4.35,.09)
cylinder(one,steel,3.216,4.73,4.84,64)

# Eight white 70-inch outboard tanks surround a 105-inch LOX tank.
cylinder(one,rib,52.5*inch,4.82,base,32)
for i in range(8):
    a = i*pi/4
    xy = polar(a,2.395,0).xy
    lathe(one,white,[(.73,4.76),(.889,5.12),(.889,23.92),(.77,24.38)],32,xy,True)
    for z in (5.27,23.55):
        band(one,rib,.906,z,.068,24,xy)
    for j in range(-4,5):
        b = a+j*.265
        for z in (5.67,23.18):
            plate(one,rib,polar(a,2.395,z)+polar(b,.895,0),(.03,.036,.67),b)
    if not i%2:
        stencil(one,a,2.395,.889,20.74,"UNITED STATES",.129)
        for j in range(0,13,2):
            z = 21.41+j*.052
            lathe(one,red,[(.896,z),(.896,z+.052)],7,xy,start=a-.57,sweep=1.14)
        lathe(one,blue,[(.906,21.718),(.906,22.09)],4,xy,start=a-.57,sweep=.51)
    b = a+pi/8
    plate(one,foil,polar(b,2.54,14.51),(.18,.145,19.6),b)
    for z in (6,9,12,15,18,21,23.6):
        plate(one,rib,polar(b,2.685,z),(.27,.25,.109),b)
    tube(one,rib,polar(b,2.78,4.6),polar(b,2.78,24.38),.072,8)
lathe(one,white,[(3.18,23.91),(R,24.22),(R,base)],64,caps=True)
band(one,foil,R+.018,base-.115,.091)

# H-1 gimbal planes and cant, manual figure 4-8. The lowest rim sets y=0.
for i in range(8):
    outer = i < 4
    a = i*pi/2 + (0 if outer else pi/4)
    angle = radians(6 if outer else 3)
    pivot = polar(a,(95 if outer else 32)*inch,2.54)
    eng = node(f"engine_{i}",pivot,one)
    mat = Matrix.Translation(pivot) @ Matrix.Rotation(a,4,'Z') @ Matrix.Rotation(-angle,4,'Y')
    bottom = -((2.54-.515*sin(angle))/cos(angle))
    def bell(m, profile):
        lathe(eng,m,profile,18,transform=mat)
    bell(steel,[(.487,bottom),(.515,bottom),(.515,bottom+.11),(.438,-1.97),
                (.29,-1.52),(.187,-1.27),(.18,-1.14),(.25,-.94),(.25,-.28)])
    bell(dark,[(.15,-1.11),(.16,-1.29),(.259,-1.54),(.406,-1.98),(.487,bottom)])
    bell(silver,[(.517,bottom+.012),(.523,bottom+.018),(.523,bottom+.071),(.514,bottom+.079)])
    for h,r in [(-1.97,.441),(-1.54,.308),(-1.15,.219)]:
        bell(gold if h==-1.15 else foil,[(r-.02,h-.04),(r+.024,h-.024),(r+.024,h+.032),(r-.04,h+.04)])
    for s in (-1,1):
        path = [mat @ Vector((.19,s*.29,-.4)),mat @ Vector((.138,s*.206,-1.23)),
                mat @ Vector((.147,s*.244,-1.57))]
        for p,q in zip(path,path[1:]):
            tube(eng,silver,p,q,.032,7)
    if outer:
        motion[eng.name] = dict(axes=[[1,0,0],[0,0,1]],limit_deg=8,mode="per axis")

# Cylindrical aft interstage travels with S-IB. Preserve the original skin seams.
for i in range(8):
    a = i*pi/4-pi/8
    paint = black if not i%2 else white
    for n,z0,z1 in [(inter,base,split),(two,split,split+1.44)]:
        lathe(n,paint,[(R,z0),(R,z1)],12,start=a,sweep=pi/4)
    lathe(inter,steel,[(R-.08,split),(R-.08,base)],8,start=a,sweep=pi/4)
lathe(inter,foil,[(R,split),(R-.08,split)],96)
lathe(two,white,[(R-.1,split),(R,split)],96)
for n,z0,z1 in [(inter,base+.1,split-.13),(two,split+.035,split+1.42)]:
    stringers(n,R,z0,z1,112,lambda a: black if cos(a*4)>0 else rib)
band(inter,foil,R+.03,split-.13,.121,96)
band(inter,rib,R+.024,base+.01,.085,96)
lathe(two,white,[(R,split+1.44),(R,iu_z)],96)
lathe(two,rib,[(R-.1,split+1.5),(R-.1,split)],64)
lathe(two,foil,[(.6,27.71),(1.1,28.22),(2.29,29.41),(3.21,31.1)],48)
j2 = node("j2",(0,0,1086.157*inch),two)
motion["j2"] = dict(axes=[[1,0,0],[0,0,1]],limit_deg=7,mode="per axis after staging")
lathe(j2,steel,[(.93,24.59),(1.01,24.59),(.92,25.04),(.68,25.76),(.37,26.4),
                (.21,26.68),(.25,26.92),(.42,27.2),(.42,27.75),(.33,27.91),(.12,28.02)],40)
lathe(two,steel,[(.596,27.71),(.52,27.71),(.52,27.93),(.32,28.06),(0,28.06)],32)
lathe(j2,dark,[(.18,26.69),(.32,26.4),(.62,25.76),(.86,25.04),(.93,24.59)],40)
for z,r in [(24.6,1.033),(25.04,.955),(25.76,.708),(26.65,.276),(27.36,.51)]:
    band(j2,silver,r,z,.055,20)
for i in range(8):
    a = i*pi/4
    tube(two,silver,polar(a,.655,27.65),polar(a,3.16,30.86),.083)
    tube(j2,gold,polar(a,.45,27.57),polar(a,.76,25.65),.048)
    if i%2:
        stencil(two,a,0,R,38.69,"USA",.243)
    if i in (2,6):
        plate(two,white,polar(a,3.44,31.75),(.43,.73,2.53),a)
        plate(two,foil,polar(a,3.5,30.57),(.35,.62,.28),a)
        for side in (-1,1):
            tube(two,dark,polar(a,3.47,30.6,side*.23),polar(a,3.65,30.35,side*.44),.108)
    if i in (1,5):
        b = a+.36
        plate(two,rib,polar(b,3.33,35.58),(.147,.239,12.87),b)
        for z in (31,33,35,37,39,41):
            plate(two,foil,polar(b,3.4,z),(.09,.298,.08),b)
for i in range(3):
    a = (i+.37)*tau/3
    pack = node(f"ullage_{i}",polar(a,3.36,30.01),two)
    tube(pack,white,polar(a,3.62,29.41),polar(a,3.515,30.62),.165,12)
    tube(pack,dark,polar(a,3.65,29.14),polar(a,3.62,29.43),.133)
    motion[pack.name] = dict(action="jettison",axis=[round(cos(a),6),0,round(-sin(a),6)])
for z in (split+1.45,39.82,iu_z-.09):
    band(two,rib,R+.021,z,.079,96)
stringers(two,R,39.9,iu_z-.1,112)
cylinder(iu,black,R,iu_z,sla_z,96)
for i in range(16):
    a = i*tau/16
    plate(iu,foil,polar(a,R+.014,42.66),(.055,.41,.29),a)
    plate(iu,black,polar(a,R+.05,42.66),(.026,.34,.205),a)

# SLA fixed base and four individually hinged skins.
hr = 3.01
lathe(adapter,white,[(R,sla_z),(hr,hinge),(hr-.059,hinge),(R-.059,sla_z)],80)
band(adapter,silver,R+.007,sla_z,.053,80)
for i in range(4):
    a = (i+.5)*pi/2
    panel = node(f"sla_{i}",polar(a,hr,hinge),adapter)
    motion[panel.name] = dict(axis=[round(-sin(a),7),0,round(-cos(a),7)],
                              retracted_deg=0,deployed_deg=45,action="open then release if jettisonable")
    lathe(panel,white,[(hr,hinge),(1.963,sm),(1.922,sm),(hr-.059,hinge)],20,
          start=a-pi/4,sweep=pi/2)
    for j in (-1,0,1):
        b = a+j*.762
        beam(panel,rib,polar(b,hr,hinge+.03),polar(b,1.968,sm-.03),.044)
    for j in (-1,1):
        tube(adapter,foil,polar(a,hr,hinge-.06,j*.61),polar(a,hr,hinge-.06,j*.93),.09)
    for z in (46.19,49.74):
        r = hr+(1.963-hr)*(z-hinge)/(sm-hinge)
        lathe(panel,rib,[(r+.016,z),(r+.008,z+.054)],20,start=a-pi/4,sweep=pi/2)

# SPS, SM radiators, four RCS quads and the CM under the boost protective cover.
lathe(payload,steel,[(.74,48.97),(.785,48.97),(.65,49.82),(.28,50.96),(.36,sm)],32)
lathe(payload,dark,[(.235,50.96),(.605,49.82),(.74,48.97)],32)
lathe(payload,foil,[(1.923,sm+.001),(1.955,sm+.033),(1.955,cm)],64,caps=True)
band(payload,silver,1.982,sm+.035,.112)
band(payload,white,1.977,cm-.15,.146)
for i in range(8):
    a = i*pi/4
    lathe(payload,white,[(1.981,sm+.29),(1.981,sm+1.53)],8,start=a-.347,sweep=.694)
    for j in range(-3,4):
        b = a+j*.094
        plate(payload,rib,polar(b,1.983,sm+.914),(.025,.04,1.18),b)
    plate(payload,silver,polar(a+.38,1.958,sm+2.23),(.022,.04,4.12),a+.38)
    if i%2:
        plate(payload,white,polar(a,2.033,cm-.883),(.32,.5,.52),a)
        for j in range(4):
            b = pi*j/2
            tube(payload,dark,polar(a,2.11,cm-.883+.19*sin(b),.19*cos(b)),
                 polar(a,2.187,cm-.883+.41*sin(b),.41*cos(b)),.096,8)
    else:
        lathe(payload,white,[(1.969,sm+2.2),(1.969,sm+3.6)],4,start=a-.22,sweep=.44)
lathe(command,silver,[(1.88,cm),(1.937,cm+.12),(.61,59.09),(.56,59.32)],64,caps=True)
cylinder(command,foil,.53,59.31,59.58,32)
cylinder(command,silver,.29,59.56,60.01,24)
lathe(les,white,[(1.955,cm+.02),(1.98,cm+.02),(1.987,cm+.19),(.759,59.23),
                 (.65,59.67),(.18,60.14),(0,60.14)],64)
for i in range(4):
    a = pi*i/2
    for b in (a-.27,a+.27):
        beam(les,rib,polar(b,1.977,cm+.24),polar(b,.794,59.19),.051)
    # Access hatch and dark porthole in BPC.
    if i == 0:
        for m,r,w,h in [(rib,1.618,.96,1.11),(white,1.644,.85,1.01),(black,1.678,.29,.26)]:
            plate(les,m,(r,0,57.22),(.055,w,h),Matrix.Rotation(-.392,3,'Y'))
    b = a+pi/4
    for z,top_z,r,rt in [(58.82,60.37,1.055,.701),(60.37,61.98,.701,.477)]:
        tube(les,white,polar(b,r,z),polar(b,rt,top_z),.065)
        tube(les,white,polar(b,r,z),polar(b+pi/2,rt,top_z),.046)
        tube(les,white,polar(b+pi/2,r,z),polar(b,rt,top_z),.046)
        if z>60:
            tube(les,rib,polar(b,r,z),polar(b+pi/2,r,z),.045)
        else:
            tube(les,rib,polar(b,.894,z-.03),polar(b,1.06,z+.02),.114)
    tube(les,dark,polar(a,.575,61.54),polar(a,.31,62.04),.136,12)
lathe(les,white,[(.49,61.92),(.398,62.27),(.398,66.34),(.31,67.11)],40,caps=True)
for z in (62.32,63.43,65.33,66.24):
    band(les,foil,.416,z,.056,20)
for i in range(4):
    lathe(les,black,[(.406,65.45),(.406,66.22)],5,start=i*pi/2,sweep=pi/4)
lathe(les,black,[(.318,67.101),(.097,tip-.188),(.069,tip),(0,tip)],32)

def flight_paint():
    """Paint the original faces without cutting the skin or adding decals/nodes."""
    L.merge()
    # Map height across the existing long skin and stringer faces. The white
    # break straddles the physical separation joint. Columns 0..7 retain the
    # rib colour, 8..15 carry the bands, 16..31 mask the IU plate centres.
    top = split + 1.44
    image = bpy.data.images.new("sa206_paint", width=32, height=256, alpha=False)
    light, shade = [237,236,229,255], [33,36,41,255]
    pixels = []
    for j in range(256):
        z = base + (top-base)*(j+.5)/256
        ink = base+.23 <= z < split-.37 or z >= split+.28
        pixels.extend([192,193,187,255]*8 + (shade if ink else light)*8 +
                      shade*3 + light*10 + shade*3)
    image.pixels.foreach_set([v/255 for v in pixels])
    image.pack()
    finishes = {}
    for original in (white, black, rib):
        finish = original.copy()
        finish.name = original.name + "_flight"
        tree = finish.node_tree
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image, tex.extension, tex.interpolation = image, 'EXTEND', 'Closest'
        tree.links.new(tex.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
        finishes[original] = finish

    # Reuse all mesh names and triangle assignments, including the old paint
    # batches. Each UV either samples a solid colour or tracks axial height.
    for part in (one, inter, two, iu):
        for obj in part.children:
            if obj.type != 'MESH':
                continue
            data = obj.data
            material = data.materials[0]
            if material not in finishes or (part == inter and material != black):
                continue
            uv = data.uv_layers.new(name="paint")
            world = obj.matrix_world
            for face in data.polygons:
                x,y,z = world @ face.center
                a = atan2(y,x)
                axial = part == inter or (part == two and z < top and
                                          abs((x*x+y*y)**.5-R) < .05)
                # Only the fin faces looking into the dark bay share its paint.
                tail = part == one and z < 5.16
                ink = -3*pi/4 < a < -pi/2 if tail else material == black
                panel = round(a*16/tau)
                mark = part == iu and (x*x+y*y)**.5 > R+.037 and panel%2 == 0
                for k in face.loop_indices:
                    p = world @ data.vertices[data.loops[k].vertex_index].co
                    u, v = .375, .95 if ink else .015
                    if axial:
                        v = (p.z-base)/(top-base)
                    elif mark:
                        tangent = polar(panel*tau/16,0,0,1)
                        u = .75 + p.dot(tangent)/.68
                    elif material == rib and not tail:
                        u = .125
                    uv.data[k].uv = (u,v)
            data.materials[0] = finishes[material]


flight_paint()
L.export(L.ASSETS/"launchers/saturn-ib-skylab.glb", asset="Saturn IB SA-206 / Skylab 2, 1973",
    references=["https://ntrs.nasa.gov/api/citations/19740021163/downloads/19740021163.pdf",
                "https://ntrs.nasa.gov/api/citations/19730025087/downloads/19730025087.pdf#page=215",
                "https://www.nasa.gov/history/50-years-ago-three-months-until-skylab-americas-first-space-station/",
                "https://www.nasa.gov/history/50-years-ago-launch-of-skylab-4-the-final-mission-to-skylab/",
                "https://commons.wikimedia.org/wiki/File:Saturn_IB_SA-206_Launch.jpg",
                "https://commons.wikimedia.org/wiki/File:Apollo-Soyuz_Test_Project,_Saturn_IB_with_boilerplate.jpg",
                "https://commons.wikimedia.org/wiki/File:SL-2_during_second_rollout.jpg"],
    reference_dimensions_m=dict(overall=tip,fin_span=12.40536,tail_diameter=6.94,
        outer_tank_diameter=1.778,center_tank_diameter=2.667,s_ivb_diameter=2*R,
        holddown=58*inch,stage_sep=split,iu_base=iu_z,sla_base=sla_z,sla_hinge=hinge,
        csm_sep=sm,cm_sep=cm),
    articulation=motion,
    paint_evidence=[
        "SA-206 launch and SL-2 rollout show long black interstage panels above a white collar, a white gap, then a dark band below the S-IVB tank. The continuous band, four equal black sectors on the full circumference and exact heights are inferred from visible portions.",
        "Flame obscures much of the SA-206 tail. One dark bay ending at a fin and its facing skin are modeled. Width, azimuth and white unseen surfaces are estimates. SA-210 VAB is a secondary reference for white fins and small white IU marks, not proof of the SA-206 reverse side or marker spacing.",
        "Original 32 x 256 paint strip generated in Blender. Reference photographs are not embedded."],
    notes=["MSFC-MAN-206 figs 1-1, 4-8 and sections IV, V, IX. Station datum near H-1 rims. All outer tanks white from SA-206. The eight fins carry the launch loads at station 58.",
           "Skylab 2 baseline also represents Skylab 3 and 4. Interstage travels with stage1. Keep adapter with stage2. LES includes boost cover. CSM and SPS already in payload. No lunar module.",
           "SLA shown closed. Open to 45 degrees for retained panels or continue with jettison for releasable panels. Local pivot positions and axes in glTF. H-1 and J-2 limits apply separately about both axes, relative to installed attitude.",
           "Fin planform, panel seams, lettering and flags, engine contours and plumbing, radiator and antenna details and LES framework are approximations. Internals, individual flag stars, fasteners and ablative blankets omitted."])
