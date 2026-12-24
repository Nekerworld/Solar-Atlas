"""D5-a small probes, exterior geometry. Run with Blender in background mode.
Coordinates are metres, Blender Z up. The seven paths are exported directly.
"""
import sys
from pathlib import Path
from math import sin, cos, tau, pi
from mathutils import Vector, Matrix
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from _lib import plate, beam, tube, cylinder, lathe, mesh, node, pbr

PHOTO = "docs/codex/chronicle-models/handoff/photos/d5_small.jpg"
STOP = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"


def materials():
    global alloy, white, graphite, black, gold, copper, cell, cell2, blue, glass, trim
    alloy = pbr("machined_aluminium", "b7b9ba", .72, .34)
    white = pbr("white_thermal_surface", "deded8", .12, .58)
    graphite = pbr("carbon_structure", "383a3e", .2, .63)
    black = pbr("black_blanket", "242527", .16, .65)
    gold = pbr("gold_mli", "e4b52f", .65, .33)
    copper = pbr("polyimide_substrate", "a95832", .3, .55)
    cell = pbr("solar_cell_dark", "202b43", .37, .3)
    cell2 = pbr("solar_cell_alternate", "29354c", .43, .32)
    blue = pbr("blue_photovoltaic", "265caa", .38, .28)
    glass = pbr("optical_glass", "162d38", .46, .16)
    trim = pbr("brass_contact", "d6b977", .65, .38)


def frame(n, center, w, d, h, rail=.005, material=None):
    material = material or alloy
    x,y,z = center
    for sx in (-1,1):
        for sy in (-1,1):
            plate(n,material,(x+sx*(w-rail)/2,y+sy*(d-rail)/2,z),(rail,rail,h))
    for sz in (-1,1):
        for sy in (-1,1):
            plate(n,material,(x,y+sy*(d-rail)/2,z+sz*(h-rail)/2),(w,rail,rail))
        for sx in (-1,1):
            plate(n,material,(x+sx*(w-rail)/2,y,z+sz*(h-rail)/2),(rail,d-2*rail,rail))


def foil(n, mat, center, u, v, rows=11, cols=12, amplitude=.0015):
    """Low-poly relief with irregular folded creases on an exterior cover."""
    c,U,V = Vector(center),Vector(u),Vector(v)
    normal = U.cross(V).normalized()
    verts=[]
    for j in range(rows+1):
        for i in range(cols+1):
            a,b=i/cols,j/rows
            ridge=abs(sin(19*a+7*b+1.5*sin(10*b)))
            ripple=abs(sin(22*b-3*a+sin(13*a)))
            relief=amplitude*(.16+.84*ridge*ripple)
            verts.append(c+U*(a-.5)+V*(b-.5)+normal*relief)
    faces=[]
    for j in range(rows):
        for i in range(cols):
            k=j*(cols+1)+i
            faces.extend(((k,k+1,k+cols+2),(k,k+cols+2,k+cols+1)))
    mesh(n,mat,verts,faces)


def grid(n, center, u, v, nx, ny, substrate=None, color=None):
    """Discrete bevel-corner cells on an insulating substrate with fine busbars."""
    center,U,V=Vector(center),Vector(u),Vector(v)
    normal=U.cross(V).normalized()
    du,dv=U/nx,V/ny
    mesh(n,substrate or copper,[center-U/2-V/2,center+U/2-V/2,center+U/2+V/2,center-U/2+V/2],[(0,1,2,3)])
    for i in range(nx):
        for j in range(ny):
            c=center+du*(i+.5-nx/2)+dv*(j+.5-ny/2)+normal*.00035
            pts=[c+du*a+dv*b for a,b in ((-.48,-.40),(-.40,-.48),(.40,-.48),(.48,-.40),(.48,.40),(.40,.48),(-.40,.48),(-.48,.40))]
            mesh(n,color or (cell if (i+j)%3 else cell2),pts,[tuple(range(8))])
            # Narrow tab contacts at each cell's two ends.
            for sign in (-1,1):
                p=c+dv*sign*.455+normal*.00012
                mesh(n,trim,[p+du*a+dv*b for a,b in ((-.08,-.018),(.08,-.018),(.08,.018),(-.08,.018))],[(0,1,2,3)])


def screws(n, positions, direction=(0,0,1), r=.002):
    d=Vector(direction).normalized()
    for p in positions:
        p=Vector(p)
        tube(n,alloy,p,p+d*.0008,r,8)


def optic(n, center, normal, radius, height=.009):
    c=Vector(center); d=Vector(normal).normalized()
    transform=Matrix.Translation(c) @ d.to_track_quat("Z","Y").to_matrix().to_4x4()
    lathe(n,alloy,[(radius*1.18,0),(radius*1.18,height*.3),(radius,height*.45)],24,transform=transform,caps=True)
    lathe(n,graphite,[(radius,height*.45),(radius,height),(radius*.77,height),(radius*.77,height*.52)],24,transform=transform)
    lathe(n,glass,[(radius*.76,height*.53),(radius*.6,height*.59),(0,height*.62)],24,transform=transform)


def wing(n, side, pivot, end, width, rows, sections=2, color=None, substrate=None, columns=5, y_offset=0):
    """Rigid panel assembly, deployed outboard of its hinge. +Z-facing cell fields."""
    x,hinge_y,z=pivot
    y=hinge_y+y_offset
    start=x+side*.012
    length=abs(end-start)
    for j in range(sections):
        a=start+side*length*j/sections
        b=start+side*length*(j+1)/sections
        cx=(a+b)/2
        span=abs(b-a)-.003
        plate(n,graphite,(cx,y,z),(span,width,.003))
        for sy in (-1,1):
            plate(n,alloy,(cx,y+sy*(width-.003)/2,z),(span,.003,.004))
        for sx in (-1,1):
            plate(n,copper,(cx+sx*(span-.003)/2,y,z),(.003,width,.004))
        grid(n,(cx,y,z+.0021),(span-.008,0,0),(0,width-.008,0),rows,columns,color=color,substrate=substrate)
        for k in (-1,1):
            plate(n,alloy,(cx,y+k*width*.27,z-.0021),(span,.004,.0015))
        if j:
            for k in (-1,1):
                tube(n,alloy,(a,y+k*width*.31-.008,z),(a,y+k*width*.31+.008,z),.003,12)
    tube(n,alloy,(x+side*.002,hinge_y-.018,z),(x+side*.002,hinge_y+.018,z),.003,12)
    beam(n,alloy,(x+side*.005,hinge_y,z),(start+side*.004,hinge_y,z),.005)


def liciacube():
    root=node("LICIACube")
    bus=node("bus",parent=root)
    hga=node("hga",(0,0,.446),root)
    plate(bus,alloy,(0,0,.183),(.19,.10,.354))
    frame(bus,(0,0,.183),.194,.112,.366,.004)
    plate(bus,white,(0,-.052,.183),(.184,.004,.35))
    plate(bus,white,(0,.052,.183),(.184,.004,.35))
    # Two camera apertures on the same optical deck, no red protective caps in flight.
    optic(bus,(-.047,-.055,.252),(0,-1,0),.032,.016)
    optic(bus,(.049,-.055,.135),(0,-1,0),.018,.013)
    # Fixed patch antenna retains the old hga node for code compatibility.
    plate(hga,alloy,(-.032,.056,.26),(.085,.003,.09))
    plate(hga,white,(-.032,.0582,.26),(.072,.001,.078))
    for a in (-1,1):
        for b in (-1,1):
            plate(hga,trim,(-.032+a*.018,.059,b*.018+.26),(.027,.001,.027))
    plate(bus,white,(.057,.056,.13),(.042,.004,.046))
    plate(bus,trim,(.057,.059,.13),(.031,.002,.035))
    for sx in (-1,1):
        for z in (.035,.09,.155,.22,.29,.34):
            screws(bus,[(sx*.092,-.055,z),(sx*.092,.055,z)],(0,-1,0),.0017)
        for y in (-.035,.035):
            optic(bus,(sx*.076,y,.366),(0,0,1),.007,.006)
    motion={}
    for i,side in enumerate((-1,1)):
        pivot=(side*.10105,0,.20496)
        a=node(f"array_{i}",pivot,root)
        mid=side*.285
        wing(a,side,pivot,mid,.239,3,sections=1,columns=4)
        outer=node(f"array_{i}_outer",(mid,0,.19896),a)
        wing(outer,side,(mid,0,.20496),side*.45575,.239,3,sections=1,columns=4)
        motion[a.name]={"axis":[0,0,side],"deployed_deg":0,"retracted_deg":90,
                        "sequence":"Fold outer leaf first, then root wing."}
        motion[outer.name]={"axis":[0,0,-side],"deployed_deg":0,"retracted_deg":180,
                            "sequence":"Fold prior to root wing; open after root wing."}
    return root,motion,{"stowed":[.239,.366,.1162],"deployed_span":.9115},[
        "https://www.nasa.gov/wp-content/uploads/2022/05/argomoon_and_liciacube_ops.pdf#page=27",
        "https://www.asi.it/en/2021/11/liciacube-flies-with-dart-towards-the-asteroid-an-italian-special-envoy-to-the-deep-space/"],[
        "Flight form: silver/white body, two rigid dark solar wings, LEIA/LUKE and patch antenna. HGA node maintained at legacy pivot; fixed patch, no dish.",
        "Estimated: exact rear patch and thruster arrangement, panel grid, hinge hardware and folding angle. Two-leaf fold approximates the stowed package. Outer folds before the root hinge; exact types of hinge are estimated."]


def mascot():
    root=node("mascot")
    plate(root,graphite,(0,0,.1),(.29,.29,.196))
    foil(root,white,(0,0,.1985),(.29,0,0),(0,.29,0),13,13,.0015)
    foil(root,copper,(0,.145,.1),(-.29,0,0),(0,0,.19),16,15,.0025)
    foil(root,copper,(.145,0,.1),(0,.29,0),(0,0,.19),16,15,.0025)
    foil(root,black,(-.145,0,.1),(0,-.29,0),(0,0,.19),16,15,.002)
    plate(root,alloy,(0,-.146,.1),(.27,.003,.18))
    plate(root,graphite,(0,-.149,.10),(.19,.003,.145))
    optic(root,(-.052,-.151,.144),(0,-1,0),.025,.012)
    plate(root,alloy,(.055,-.151,.063),(.060,.005,.045))
    for row in range(2):
        for col in range(3):
            optic(root,(.035+.018*col,-.154,.053+.018*row),(0,-1,0),.004,.0025)
    plate(root,white,(.056,-.151,.143),(.061,.004,.049))
    for s in (-1,1):
        for y in (-.096,.096):
            plate(root,alloy,(s*.148,y,.035),(.007,.024,.035))
            screws(root,[(s*.152,y,.028),(s*.152,y,.042)],(s,0,0),.0025)
    for x in (-.08,.08):
        plate(root,graphite,(x,.148,.12),(.014,.006,.12))
    for x in (-.11,.11):
        plate(root,white,(x,0,.201),(.025,.035,.002))
        screws(root,[(x,-.012,.202),(x,.012,.202)],r=.002)
    for x in (-.10,.10):
        for z in (.025,.175):
            screws(root,[(x,-.15,z)],(0,-1,0),.003)
    for x in (-.13,.13):
        for y in (-.13,.13):
            plate(root,graphite,(x,y,.002),(.025,.025,.004))
    frame(root,(0,0,.101),.294,.294,.198,.004,graphite)
    for x in (-.10,-.04,.04,.10):
        screws(root,[(x,-.10,.2),(x,.10,.2)],r=.002)
    return root,{},{"body":[.30,.20,.30]},["https://www.dlr.de/en/images/2018/4/asteroid-lander-mascot","https://www.hayabusa2.jaxa.jp/topics/20181002_MSC/","https://elib.dlr.de/204273/1/IAC2020_B4_8_5_DLR_Chand.pdf#page=3"],[
        "Hopping lander with orange polyimide, dark sides and light top, no wheels/legs or photovoltaic arrays. Ground Y=0. Estimated: blanket seams, camera and radiometer layout, instrument aperture housings, base pads and rear surfaces."]


def minerva(pair):
    name="minerva_ii1" if pair else "minerva_ii2"
    root=node(name)
    for index,x in enumerate((-.145,.145) if pair else (0,)):
        r=.09 if pair else .075
        h=.07 if pair else .145
        count=16 if pair else 8
        rover=node(f"rover_{index+1}",(x,0,0),root)
        cylinder(rover,graphite,r*.98,0,h,count,xy=(x,0),smooth=False)
        for z in (.002,h-.002):
            cylinder(rover,trim,r,z-.002,z+.002,count,xy=(x,0),smooth=False)
        for k in range(count):
            t=(k+.5)*tau/count
            radial=Vector((cos(t),sin(t),0))
            tangent=Vector((-sin(t),cos(t),0))
            center=Vector((x,0,h/2))+radial*(r*cos(pi/count)+.0003)
            width=2*r*sin(pi/count)*.92
            if k in ((2,9) if pair else (1,5)):
                plate(rover,alloy,center,(.005,width,h*.68),Matrix.Rotation(t,3,"Z"))
                optic(rover,center+radial*.003,radial,.0065 if pair else .010,.003)
            else:
                grid(rover,center,tangent*width,(0,0,h*.85),1,3 if pair else 5)
            edge=Vector((x,0,0))+Vector((cos(k*tau/count)*r,sin(k*tau/count)*r,0))
            beam(rover,copper,edge+Vector((0,0,.004)),edge+Vector((0,0,h-.004)),.0014)
            if k%2==0:
                tip=Vector((x,0,h))+radial*(r+.009)
                tube(rover,trim,Vector((x,0,h-.003))+radial*(r*.86),tip+Vector((0,0,.012)),.0011,8)
                tube(rover,trim,Vector((x,0,.006))+radial*(r*.86),Vector((x,0,.003))+radial*(r+.006),.001,8)
        # Segmented photovoltaic top, leave radial edge visible.
        size=r*1.29
        grid(rover,(x,0,h+.0003),(size,0,0),(0,size,0),4,4)
        for a in (.3,2.4,4.3):
            p=Vector((x+r*.76*cos(a),r*.76*sin(a),h))
            optic(rover,p,(0,0,1),.004,.003)
        if pair:
            optic(rover,(x,-.056,h+.001),(0,0,1),.006,.003)
            # Rover-1A has four cameras; Rover-1B has three.
            if index==0:
                cylinder(rover,alloy,.0057,h+.0005,h+.003,16,xy=(x+.07,.012))
                cylinder(rover,glass,.0043,h+.003,h+.0036,16,xy=(x+.07,.012))
            for k in range(count):
                a=k*tau/count
                b=(k+1)*tau/count
                p=(x+.082*cos(a),.082*sin(a),h+.006)
                q=(x+.082*cos(b),.082*sin(b),h+.006)
                beam(rover,trim,p,q,.0015)
                if k%2==0:
                    beam(rover,trim,(p[0],p[1],h),p,.0016)
        else:
            for k in range(8):
                t=(k+.5)*tau/8
                radial=Vector((cos(t),sin(t),0))
                tangent=Vector((-sin(t),cos(t),0))
                c=Vector((x,0,.018))+radial*(r*cos(pi/8)+.0015)
                plate(rover,white,c,(.003,.009,.004),Matrix.Rotation(t,3,"Z"))
                tube(rover,copper,c+tangent*.004,c+tangent*.012+Vector((0,0,.013)),.00065,8)
            for k in range(8):
                a=k*tau/8
                p=Vector((x+.05*cos(a),.05*sin(a),.001))
                for j in range(4):
                    tube(rover,alloy,p+Vector((0,0,.007)),p+Vector((.002*j,0,0)),.00065,6)
    refs=["https://www.hayabusa2.jaxa.jp/topics/20180919/","https://www.isas.jaxa.jp/topics/001995.html"] if pair else ["https://www.hayabusa2.jaxa.jp/en/enjoy/material/press/Minerva-II2_PressConf_Sep24_2019_Yoshida_en.pdf#page=7","https://news.mynavi.jp/techplus/article/20191101-917367/"]
    notes=["Ground Y=0, hopping bodies without wheels. Rover-1A has four camera apertures and Rover-1B three. Estimated cell subdivisions, camera and sensor positions, frame coating, underside and projections."] if pair else ["Ground Y=0; corrected body from legacy squat rover to documented 15 cm diameter / 14.5 cm height. Estimated facet count, blue cell layout, sensor and hopping-mechanism exterior placement; photograph of flight rover needed."]
    return root,{},{"body_diameter":r*2,"body_height":h,"rover_count":2 if pair else 1},refs,notes


def hera(name):
    root=node(name)
    deck=node("instrument_deck",(0,0,.183),root)
    dim=(.218,.104,.366)
    shade=black if name=="juventas" else graphite
    plate(root,shade,(0,0,0),dim)
    frame(root,(0,0,0),.226,.118,.374,.005)
    for s in (-1,1):
        if name=="juventas":
            foil(root,black,(0,s*.053,0),(-s*.203,0,0),(0,0,.35),10,12,.0014)
        else:
            plate(root,alloy,(0,s*.054,0),(.203,.004,.352))
            for z in (-.07,.07):
                plate(root,graphite,(0,s*.057,z),(.189,.001,.002))
            for z in (-.13,.13):
                plate(root,white,(.055,s*.057,z),(.055,.001,.031))
        for z in (-.12,0,.12):
            screws(root,[(-.097,s*.057,z),(.097,s*.057,z)],(0,s,0),.002)
    # The instrument deck differs between the radar and hyperspectral missions.
    plate(deck,alloy,(0,0,.184),(.218,.105,.004))
    if name=="milani":
        for x in (-.058,.028):
            for y in (-.026,.026):
                optic(deck,(x,y,.186),(0,0,1),.016 if x<0 else .012,.009)
        plate(deck,graphite,(.077,0,.19),(.035,.048,.008))
        plate(deck,trim,(.077,0,.195),(.024,.027,.002))
    else:
        optic(deck,(-.061,0,.186),(0,0,1),.023,.013)
        optic(deck,(.015,-.025,.186),(0,0,1),.011,.007)
        optic(deck,(.066,.022,.186),(0,0,1),.013,.007)
        plate(root,white,(0,-.057,.09),(.069,.003,.07))
        plate(root,trim,(0,-.06,.09),(.048,.001,.049))
    for s in (-1,1):
        grid(root,(s*.111,0,.025),(0,s*.093,0),(0,0,.26),2,6,substrate=graphite)
    motion={}
    for s in (-1,1):
        pivot=(s*.11978,0,-.06222)
        n=node(f"solar_paddle_{s}" if s==1 or name=="juventas" else "solar_paddle_left",pivot,root)
        wing(n,s,pivot,s*.686,.34,3 if name=="milani" else 6,sections=3,substrate=graphite if name=="juventas" else copper, y_offset=.06222 if name=="milani" else 0)
        if name=="milani":
            # The flight photo shows the deployed cell field parallel to the wide bus face.
            n.rotation_euler.x=pi/2
        motion[n.name]={"axis":[0,0,-s],"deployed_deg":0,"retracted_deg":85}
    if name=="juventas":
        # Four 1.5 m radar monopoles. Separate booms from the solar plane.
        for i,(dx,dy) in enumerate(((1,0),(-1,0),(0,1),(0,-1))):
            p=Vector((dx*.102,dy*.048,.145))
            a=node(f"radar_{i}",p,root)
            tube(root,alloy,p,p+Vector((dx*.018,dy*.018,0)),.007,12)
            start=p+Vector((dx*.02,dy*.02,0))
            tube(a,trim,start,start+Vector((dx*1.5,dy*1.5,0)),.0017,10)
        notes=["Two arrays, four 1.5 m JuRa antennas deployed. Antennas represented fixed in deployed state; can be hidden by node for stowed scenes. Estimated: exact boom mounts and directions, grid, cold gas thruster detail, deck instrument layout and rear finishes."]
    else:
        notes=["Two broad dark panel wings as flight hardware photograph, added missing left wing. Estimated panel cell and hinge layout, ASPECT/VISTA arrangement, rear surfacing. Single rigid-wing folding clearance approximation."]
    return root,motion,{"body":[.23,.37,.10],"radar_antenna_length":1.5} if name=="juventas" else {"body":[.23,.37,.10]},[
        "https://www.esa.int/Space_Safety/Hera/Radar_journey_to_centre_of_Hera_s_asteroid_with_Juventas_CubeSat" if name=="juventas" else "https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/shoebox-sized-milani-cubesat-joining-hera-asteroid-mission%20",
        "https://media.esa.int/global/public/common/misc/2026/11/hera-media-kit-nov-2026-1794864022.pdf"],notes


def icube():
    root=node("icube_q")
    deck=node("instrument_deck",(0,0,.183),root)
    w,d,h=.22,.106,.36
    plate(root,graphite,(0,0,0),(w-.002,d-.002,h-.002))
    for s in (-1,1):
        foil(root,gold,(s*w/2,0,0),(0,s*d,0),(0,0,h),12,14,.003)
        foil(root,gold,(0,s*d/2,0),(-s*w,0,0),(0,0,h),14,14,.003)
    plate(deck,alloy,(0,0,.181),(.219,.107,.006))
    optic(deck,(-.055,0,.184),(0,0,1),.023,.009)
    optic(deck,(.056,0,.184),(0,0,1),.017,.008)
    frame(root,(0,0,0),.226,.115,.374,.005)
    for x in (-.085,.085):
        optic(root,(x,0,-.181),(0,0,-1),.008,.006)
    optic(root,(-.025,-.057,.034),(0,-1,0),.004,.004)
    plate(root,graphite,(.052,-.058,-.055),(.034,.004,.011))
    plate(root,alloy,(0,-.057,-.147),(.178,.004,.036))
    for x in (-.069,.069):
        screws(root,[(x,-.060,-.147)],(0,-1,0),.002)
    tube(deck,trim,(.083,.034,.186),(.083,.034,.199),.006,12)
    tube(deck,white,(-.086,.03,.185),(-.086,.03,.204),.006,12)
    blue_grid=pbr("blue_substrate","1e4485",.2,.46)
    motion={}
    for i,s in enumerate((-1,1)):
        p=(s*.123,0,-.14)
        a=node(f"array_{i}",p,root)
        wing(a,s,p,s*.49,.135,8,sections=2,color=blue,substrate=blue_grid,columns=4)
        a.rotation_euler.x=pi/2
        motion[a.name]={"axis":[0,0,-s],"deployed_deg":0,"retracted_deg":85}
    return root,motion,{"body_approx":[.23,.37,.115]},["https://www.nanosats.eu/sat/icube-q","https://news.sjtu.edu.cn/mtjj/20240504/196965.html","https://www.cnsa.gov.cn/english/n6465652/n6465653/c10529860/content.html"],[
        "Gold wrinkled MLI and two blue planar solar wings per supplied illustration. Estimated exact bus dimensions, wing span and hinge axis, antenna and camera placement, rear surfaces and foil seams."]


MODELS={
    "liciacube":liciacube,
    "mascot":mascot,
    "minerva_ii1":lambda:minerva(True),
    "minerva_ii2":lambda:minerva(False),
    "juventas":lambda:hera("juventas"),
    "milani":lambda:hera("milani"),
    "icube_q":icube,
}
if __name__=="__main__":
    selected=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else list(MODELS)
    for name in selected:
        if STOP.exists():
            print("STOP detected")
            break
        L.reset()
        materials()
        root,motion,dims,refs,notes=MODELS[name]()
        path=L.ASSETS/"library"/("early_missions" if name=="liciacube" else "audit_fixes")/(name+".glb")
        L.export(path,asset=name,references=refs,reference_dimensions_m=dims,articulation=motion,
                 notes=notes,photo_reference=PHOTO if name not in ("minerva_ii2","juventas") else None)


