import sys,json
sys.dont_write_bytecode=True
from pathlib import Path
import bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import _lib as L
GROUPS = {"audit_fixes":"ten_koh autcube_2 stars_ao s80_t acrimsat", "payloads":"ratsat kompsat_1", "new_missions":"cas500_1 khalifasat nilesat_101 ariane_1_l01_payload nuri_1_payload"}
PATHS={name:L.ASSETS/"library"/group/(name+".glb") for group,names in GROUPS.items() for name in names.split()}
RECORD=Path(__file__).resolve().parents[3]/"docs/codex/chronicle-models/D5-b.md"
STOP=RECORD.parent/"STOP"

def xyz(v):
    return [round(v.x,7),round(v.z,7),round(-v.y,7)]

def bounds(points):
    lo,hi=[tuple(fn(a) for a in zip(*points)) for fn in (min,max)]
    return {"min":[round(lo[0],7),round(lo[2],7),round(-hi[1],7)],"max":[round(hi[0],7),round(hi[2],7),round(-lo[1],7)],"size":[round(hi[0]-lo[0],7),round(hi[2]-lo[2],7),round(hi[1]-lo[1],7)]}

def inspect(path):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    info={}
    pts=[]
    for o in bpy.context.scene.objects:
        entry={"parent":o.parent.name if o.parent else None,"origin":xyz(o.matrix_world.translation),"type":o.type}
        if o.type=="MESH":
            p=[o.matrix_world@v.co for v in o.data.vertices]
            pts.extend(p)
            entry["bounds"]=bounds(p)
        info[o.name]=entry
    return {"nodes":info,"bounds":bounds(pts),"local":L.nodes(path,info)}

if __name__=="__main__" and "--" in sys.argv and sys.argv[-1]=="snapshot":
    if RECORD.exists(): raise RuntimeError("Baseline already exists")
    data={name:inspect(path) for name,path in PATHS.items()}
    RECORD.write_text("# D5-b\n\nStage: baseline captured before replacement. Next: research and geometry.\n\n## Original baseline (glTF world metres)\n\n```json\n"+json.dumps(data,ensure_ascii=False,indent=2)+"\n```\n",encoding="utf8")
    for name,info in data.items():
        print("BASE",name,info["bounds"]["size"])
        for n,v in info["nodes"].items():
            print(" ",n,v["parent"],v["origin"],v.get("bounds",{}).get("size"))
from math import sin,cos,tau,pi
from mathutils import Matrix
import re,os,tempfile
from _lib import node,plate,tube,lathe,cylinder,mesh,beam,pbr

# The original node hierarchy is stored in the single handoff record.
def baseline():
    return json.loads(re.search(r"```json\s*(.*?)\s*```",RECORD.read_text(encoding="utf-8-sig"),re.S).group(1))

def bvec(v):
    return Vector((v[0],-v[2],v[1]))

def hierarchy(old):
    nodes={}
    for name,info in old["nodes"].items():
        if info["type"]!="MESH":
            nodes[name]=node(name,bvec(info["origin"]),nodes.get(info["parent"]))
    return nodes

def materials():
    global al,frame_al,white,carbon,black,gold,orange,blue,dark,blue2,substrate,glass,brass,green
    al=pbr("aluminium","aeb3b7",.75,.36)
    frame_al=pbr("panel_frame","aeb3b7",.75,.36)
    white=pbr("thermal_white","d9ddd9",.12,.55)
    carbon=pbr("carbon_composite","373c42",.22,.54)
    black=pbr("black_blanket","25282c",.25,.62)
    gold=pbr("gold_mli","e0b03e",.72,.32)
    orange=pbr("orange_kapton","c27627",.78,.29)
    blue=pbr("photovoltaic_blue","413d99",.42,.32)
    dark=pbr("photovoltaic_dark","182437",.42,.3)
    blue2=pbr("photovoltaic_alternate","333575",.43,.34)
    substrate=pbr("cell_substrate","aa956b",.55,.45)
    glass=pbr("optical_glass","15272c",.5,.16)
    brass=pbr("contacts","d3b26a",.65,.36)
    green=pbr("circuit_board","366c51",.18,.55)

def grid(n,center,u,v,nx,ny,mat= None,back=None):
    c,U,V=map(Vector,(center,u,v))
    norm=U.cross(V).normalized()
    du,dv=U/nx,V/ny
    mesh(n,back or substrate,[c-U/2-V/2,c+U/2-V/2,c+U/2+V/2,c-U/2+V/2],[(0,1,2,3)])
    for i in range(nx):
        for j in range(ny):
            p=c+du*(i+.5-nx/2)+dv*(j+.5-ny/2)+norm*.0004*max(U.length,V.length)
            verts=[p+du*a+dv*b for a,b in ((-.46,-.40),(-.39,-.47),(.39,-.47),(.46,-.40),(.46,.40),(.39,.47),(-.39,.47),(-.46,.40))]
            mesh(n,mat or (blue if (i+j)%4 else blue2),verts,[tuple(range(8))])
            for s in (-1,1):
                q=p+dv*s*.44+norm*.00015*max(U.length,V.length)
                mesh(n,brass,[q+du*a+dv*b for a,b in ((-.06,-.015),(.06,-.015),(.06,.015),(-.06,.015))],[(0,1,2,3)])

def foil(n,mat,center,u,v,cols=12,rows=12,amp=.01):
    c,U,V=map(Vector,(center,u,v))
    normal=U.cross(V).normalized()
    verts=[]
    for j in range(rows+1):
        for i in range(cols+1):
            a,b=i/cols,j/rows
            relief=amp*(.15+.85*abs(sin(23*a+5*b+sin(13*b))*sin(17*b-4*a)))
            verts.append(c+U*(a-.5)+V*(b-.5)+normal*relief)
    faces=[f for j in range(rows) for i in range(cols) for k in [j*(cols+1)+i]
           for f in [(k,k+1,k+cols+2),(k,k+cols+2,k+cols+1)]]
    mesh(n,mat,verts,faces)

def ringfoil(n,mat,r,z0,z1,steps=48,rows=14,amp=.015):
    # Long axial folds with irregular diagonal creases. Ends remain on the seam.
    verts=[]
    for j in range(rows+1):
        t=j/rows
        for i in range(steps):
            a=tau*(i+.22*sin(5*i+11*t)*sin(pi*t))/steps
            ripple=abs(sin(8*a+2*t+1.4*sin(4*t+a)))
            ridge=abs(sin(13*a-3*t+sin(8*t)))
            rr=r+amp*(.15+.85*ripple*ridge)
            z=z0+(z1-z0)*(t+.022*sin(7*a+19*t)*sin(pi*t))
            verts.append((rr*cos(a),rr*sin(a),z))
    faces=[]
    for j in range(rows):
        for i in range(steps):
            a=j*steps+i
            b=j*steps+(i+1)%steps
            c=(j+1)*steps+(i+1)%steps
            d=(j+1)*steps+i
            faces.extend(((a,b,c),(a,c,d)) if (i+j)%2 else ((a,b,d),(b,c,d)))
    mesh(n,mat,verts,faces)

def lens(n,c,r,h,d=(0,0,1)):
    tr=Matrix.Translation(Vector(c))@Vector(d).to_track_quat("Z","Y").to_matrix().to_4x4()
    lathe(n,al,[(r*1.2,0),(r*1.2,h*.2),(r,h*.3)],24,transform=tr,caps=True)
    lathe(n,carbon,[(r,h*.3),(r,h),(r*.78,h),(r*.78,h*.45)],24,transform=tr)
    lathe(n,glass,[(r*.77,h*.46),(r*.55,h*.54),(0,h*.56)],24,transform=tr)

def dish(n,c,r,h,d=(0,0,1),surface=None):
    tr=Matrix.Translation(Vector(c))@Vector(d).to_track_quat("Z","Y").to_matrix().to_4x4()
    lathe(n,surface or al,[(0,-h*.06),(r*.5,h*.18),(r*.85,h*.56),(r,h*.96),(r,h),(r*.85,h*.60),(r*.5,h*.22),(0,0)],32,transform=tr)
    for a in (0,tau/3,2*tau/3):
        tube(n,brass,tr@Vector((r*.7*cos(a),r*.7*sin(a),h*.42)),tr@Vector((0,0,h*1.65)),r*.014,8)
    tube(n,white,tr@Vector((0,0,h*1.2)),tr@Vector((0,0,h*1.8)),r*.065,12)

def panel(n,start,end,width,sections=2,nx=5,ny=6,mat=None,transverse=(0,1,0)):
    a,b,V=Vector(start),Vector(end),Vector(transverse).normalized()
    U=(b-a).normalized()
    N=U.cross(V).normalized()
    if N.z<0:
        V=-V
        N=-N
    length=(b-a).length
    t=width*.025
    rot=Matrix((U,V,N)).transposed()
    for j in range(sections):
        c=a+(b-a)*(j+.5)/sections
        span=length/sections-width*.025
        plate(n,carbon,c,(span,width,t),rot)
        for side in (-1,1):
            plate(n,frame_al,c+V*side*width*.49,(span,width*.02,t*1.35),rot)
            plate(n,frame_al,c+U*side*span*.49,(span*.02,width,t*1.35),rot)
            plate(n,frame_al,c+V*side*width*.26-N*t*.56,(span,width*.028,t*.25),rot)
        grid(n,c+N*t*.55,U*(span*.96),V*(width*.94),nx,ny,mat)
    tube(n,al,a-V*width*.28,a+V*width*.28,width*.035,12)
    for j in range(1,sections):
        p=a+(b-a)*j/sections
        tube(n,al,p-V*width*.28,p+V*width*.28,width*.018,10)

def screw(n,c,d,r):
    p=Vector(c)
    tube(n,al,p,p+Vector(d)*r*.45,r,8)

def cube(n,deck,aut):
    w=.106 if aut else .1
    h=.113
    plate(n,carbon,(0,0,0),(w,w,h))
    rail=.005
    for x in (-1,1):
        for y in (-1,1):
            plate(n,al,(x*(w/2-rail/2),y*(w/2-rail/2),0),(rail,rail,.121))
            for z in (-.053,.053):
                screw(n,(x*(w/2-rail/2),y*(w/2-rail/2),z),(0,0,1 if z>0 else -1),.0018)
    for s in (-1,1):
        grid(n,(s*(w/2+.0004),0,0),(0,s*(w-.012),0),(0,0,.095),2,4,dark)
        grid(n,(0,s*(w/2+.0004),-.01),(-s*(w-.012),0,0),(0,0,.073),2,3,dark)
        plate(n,al,(0,0,s*.057),(w,w,.003))
        for x in (-.04,.04):
            for y in (-.04,.04):
                screw(n,(x,y,s*.059),(0,0,s),.002)
    if aut:
        lens(deck,(0,0,.059),.013,.009)
        lens(n,(0,0,-.059),.012,.006,(0,0,-1))
        for x in (-.034,-.017,.017,.034):
            cylinder(deck,brass,.005,.059,.061,12,xy=(x,-.034))
            cylinder(deck,white,.003,.061,.063,12,xy=(x,-.034))
        for x in (-.031,.031):
            grid(deck,(x,.01,.059),( .038,0,0),(0,.067,0),1,3,dark)
        tube(n,brass,(.043,-.043,.059),(.14,-.12,.15),.0014,10)
    else:
        lens(deck,(0,0,.059),.031,.028)
        for x in (-.041,.041):
            plate(deck,green,(x,.039,.062),(.014,.014,.008))
        grid(deck,(0,-.034,.060),(.06,0,0),(0,.028,0),2,1,dark)
        tube(n,brass,(.048,0,.055),(.071,0,.098),.0014,10)
    for s in (-1,1):
        for x in (-.035,.035):
            for z in (-.042,.042):
                screw(n,(x,s*(w/2+.001),z),(0,s,0),.0015)
    # Fine end-deck fasteners and rail interfaces.
    for i in range(16):
        a=tau*i/16
        screw(deck,(.042*cos(a),.042*sin(a),.059),(0,0,1),.0015)

def tenkoh(root,nodes):
    lathe(root,carbon,[(.10,-.245),(.20,-.13),(.207,.11),(.13,.245)],12,caps=True,smooth=False,start=-pi/12)
    for i in range(12):
        a=i*tau/12
        n=nodes["Body-mounted solar cells"+(f".{i:03}" if i else "")]
        u=Vector((-sin(a),cos(a),0))
        r=Vector((cos(a),sin(a),0))
        # A five-cell module on each facet, plus upper/lower carbon sectors.
        c=r*.208
        plate(n,substrate,c,(.004,.103,.207),a)
        grid(n,r*.211,u*.096,(0,0,.196),1,5,dark)
        for h in (-.107,.107):
            for s in (-1,1):
                screw(n,r*.208+u*s*.045+Vector((0,0,h)),r,.003)
        tube(root,al,tuple(r*.13+Vector((0,0,.245))),tuple(r*.145+Vector((0,0,.25))),.003,8)
    cylinder(root,al,.075,.245,.252,32)
    lens(root,(0,0,.252),.026,.021)
    for s in (-1,1):
        tube(root,al,(s*.075,0,.246),(s*.095,0,.265),.006,12)
        tube(root,brass,(s*.095,0,.265),(s*.129,0,.435),.0015,10)

def s80(root,nodes):
    plate(root,al,(0,0,0),(.34,.34,.57))
    for i in range(4):
        a=i*pi/2
        r=Vector((cos(a),sin(a),0)); u=Vector((-sin(a),cos(a),0))
        n=nodes["body_solar_panel"+(f".{i:03}" if i else "")]
        grid(n,r*.178,u*.30,(0,0,.505),5,9,dark)
        for s in (-1,1):
            tube(n,al,r*.179+u*s*.155+Vector((0,0,-.26)),r*.179+u*s*.155+Vector((0,0,.26)),.005,8)
        p=r*.16+u*.14+Vector((0,0,.285))
        tube(root,al,p,p+Vector((0,0,.035)),.014,12)
        tube(root,brass,p+Vector((0,0,.035)),r*.354+u*.232+Vector((0,0,.558)),.002,12)
    for z in (-.285,.285):
        for x in (-.145,.145):
            for y in (-.145,.145):
                screw(root,(x,y,z),(0,0,1 if z>0 else -1),.006)
    cylinder(root,carbon,.05,.285,.33,24)
    cylinder(root,al,.036,.33,.35,24)
    boom=node("gravity_gradient_boom",(0,0,.35),root)
    cylinder(boom,al,.014,.35,.39,16)
    cylinder(boom,carbon,.021,.39,.414,16)
    for x in (-.10,.10):
        for y in (-.10,.10):
            cylinder(root,black,.018,.285,.294,12,xy=(x,y))

def acrim(root,nodes,motion):
    lathe(root,al,[(.394,-.31),(.394,-.27),(.394,.27),(.382,.30)],8,caps=True,smooth=False,start=pi/8)
    for i in range(8):
        a=i*tau/8
        for z in (-.26,.265):
            screw(root,(.365*cos(a),.365*sin(a),z),(cos(a),sin(a),0),.009)
    cylinder(root,carbon,.105,.30,.35,32)
    cylinder(root,al,.10,.35,.41,32)
    for a in (0,tau/3,2*tau/3):
        lens(root,(.049*cos(a),.049*sin(a),.411),.021,.016)
    for i in range(8):
        a=(i+.5)*tau/8
        r=Vector((cos(a),sin(a),0))
        screw(root,r*.33+Vector((0,0,.301)),(0,0,1),.012)
        if i%2:
            lens(root,r*.25+Vector((0,0,.302)),.038,.012)
        else:
            plate(root,white,r*.26+Vector((0,0,.31)),(.075,.065,.012),a)
    # Preserve original four hinge pivots; arrange the four panels radially.
    for name,d in zip((k for k in nodes if k.startswith("power_wing")),
                      ((-1,0),(0,1),(0,-1),(1,0))):
        n=nodes[name]; p=L._origins[n]
        U=Vector((*d,0)); V=Vector((-d[1],d[0],0))
        start=U*.423+Vector((0,0,-.04))
        end=U*.952+Vector((0,0,-.04))
        beam(n,al,p,start,.028)
        panel(n,start,end,.432,1,6,6,blue,V)
        # Tracking around the radial direction with a fixed deployed arm.
        motion[name]={"axis":[d[0],0,-d[1]],"deployed_deg":0,"retracted_deg":0,"tracking_deg":[-45,45]}

def body_box(n,w,d,z0,z1,mat):
    h=z1-z0; z=(z0+z1)/2
    plate(n,carbon,(0,0,z),(w-.02,d-.02,h))
    for s in (-1,1):
        foil(n,mat,(s*w/2,0,z),(0,s*d,0),(0,0,h),10,12,.009)
        foil(n,mat,(0,s*d/2,z),(-s*w,0,0),(0,0,h),10,12,.009)
    for z in (z0+.018,z1-.018):
        plate(n,al,(0,0,z),(w+.025,d+.025,.035))

def wings_pair(nodes,root,motion,end,width,mat,sections=2):
    for i,s in enumerate((-1,1)):
        name=f"array_{i}"
        n=nodes[name]; p=L._origins[n]
        start=Vector((s*(abs(p.x)+.12),p.y,p.z))
        finish=Vector((s*end,p.y,p.z))
        beam(n,al,p,start,width*.065)
        panel(n,start,finish,width,sections,7,7,mat)
        motion[name]={"axis":[1,0,0],"deployed_deg":0,"retracted_deg":0,"tracking_deg":[-90,90]}

def cas(root,nodes,motion):
    n=nodes["bus"]; deck=nodes["instrument_deck"]
    # Squared lower spacecraft with a tall cylindrical orange optical blanket.
    body_box(n,1.28,1.29,.045,1.65,orange)
    cylinder(n,al,.64,0,.055,48)
    cylinder(n,carbon,.57,1.65,2.71,48)
    ringfoil(n,orange,.59,1.65,2.71,48,16,.047)
    cylinder(deck,orange,.60,2.71,2.75,48)
    lens(deck,(0,0,2.75),.30,.35)
    for s in (-1,1):
        foil(n,orange,(0,s*.655,.19),(-s*1.25,0,0),(0,0,.28),10,8,.013)
        plate(n,al,(s*.55,-.66,.81),(.05,.025,1.42))
    # Four independent hinged rectangular wings, per KARI/eoPortal orbital view.
    for i,(side,axis) in enumerate(((-1,0),(1,0),(-1,1),(1,1))):
        U=Vector((side if axis==0 else 0,side if axis==1 else 0,0))
        V=Vector((-U.y,U.x,0))
        if i<2:
            n=nodes[f"array_{i}"]
            p=L._origins[n]
        else:
            p=U*.735+Vector((0,0,1.3832))
            n=node(f"array_{i}",p,root)
        start=U*(.79 if i>=2 else .74)+Vector((0,0,p.z))
        end=U*2.03+Vector((0,0,p.z))
        beam(n,al,p,start,.047)
        panel(n,start,end,1.24,1,8,9,dark,V)
        # White thermal backsheet visible in the manufacturer orbital view.
        c=(start+end)/2
        mesh(n,white,[c+U*a+V*b+Vector((0,0,-.017)) for a,b in
                      ((-.61,-.59),(-.61,.59),(.61,.59),(.61,-.59))],[(0,1,2,3)])
        # Tangential hinge rotates the plane downward by 90 degrees.
        motion[n.name]={"axis":[V.x,0,-V.y],"deployed_deg":0,"retracted_deg":90}

def khalifa(root,nodes,motion):
    n=nodes["bus"]; deck=nodes["instrument_deck"]; hga=nodes["hga"]
    lathe(n,gold,[(.71,.04),(.71,1.91)],6,caps=True,smooth=False)
    for i in range(6):
        a=(i+.5)*tau/6
        r=Vector((cos(a),sin(a),0)); u=Vector((-sin(a),cos(a),0))
        foil(n,gold,r*.616+Vector((0,0,.96)),u*.695,(0,0,1.80),8,10,.018)
    cylinder(n,al,.57,0,.06,32)
    cylinder(deck,carbon,.63,1.91,2.17,48)
    lens(deck,(0,0,2.17),.51,.36)
    for a in (0,pi/2,pi,3*pi/2):
        screw(deck,(.57*cos(a),.57*sin(a),2.17),(0,0,1),.025)
    # The supplied illustration places a reflector opposite the optical aperture.
    tube(hga,al,(0,-.50,.46),(0,-.72,.40),.035,16)
    dish(hga,(0,-.72,.44),.43,.16,(0,-1,-.15),brass)
    for i,side in enumerate((-1,1)):
        n=nodes[f"array_{i}"]; p=L._origins[n]
        hinge=Vector((side*.76,0,1.94))
        beam(n,al,p,hinge,.055)
        tracking=node(f"array_{i}_tracking",hinge,n)
        panel(tracking,hinge+Vector((side*.045,0,0)),(side*2.82,0,1.94),1.10,2,7,7,blue)
        motion[tracking.name]={"axis":[1,0,0],"deployed_deg":0,"retracted_deg":0,"tracking_deg":[-90,90]}
    for i,side in enumerate((-1,1),2):
        p=Vector((0,side*.66,1.94))
        wing=node(f"array_{i}",p,root)
        start=p+Vector((0,side*.10,0))
        panel(wing,start,Vector((0,side*1.66,1.94)),.78,1,5,7,blue,(1,0,0))
        motion[wing.name]={"axis":[0,0,-1],"deployed_deg":0,"retracted_deg":0,"tracking_deg":[-90,90]}
    motion["hga"]={"fixed":True}

def kompsat(root,nodes,motion):
    n=root
    lathe(n,al,[(.62,0),(.65,.08),(.65,1.82),(.56,2.22)],6,caps=True,smooth=False)
    silver_blue=pbr("silver_blue_radiator","94b4c2",.68,.4)
    for i in range(6):
        a=(i+.5)*tau/6
        r=Vector((cos(a),sin(a),0)); u=Vector((-sin(a),cos(a),0))
        foil(n,gold,r*.565+Vector((0,0,.96)),u*.635,(0,0,1.68),10,12,.019)
        if i in (0,1,3,4):
            for z in (.50,1.32):
                plate(n,silver_blue,r*.589+Vector((0,0,z)),(.028,.55,.73),a)
                for side in (-1,1):
                    tube(n,brass,r*.611+u*side*.273+Vector((0,0,z-.36)),
                         r*.611+u*side*.273+Vector((0,0,z+.36)),.012,8)
    cylinder(n,gold,.60,0,.14,48)
    cylinder(n,al,.61,.14,.19,48)
    deck=nodes["earth_observation_camera"]
    body_box(deck,.85,.78,1.96,2.25,gold)
    lens(nodes["electro_optical_camera"],(0,-.13,2.26),.18,.30)
    lens(deck,(.29,.10,2.25),.078,.13)
    plate(deck,white,(-.26,-.20,2.27),(.21,.21,.035))
    dish(nodes["high_data_rate_antenna"],(-.35,.56,1.73),.145,.06,(0,1,.3))
    motion["high_data_rate_antenna"]={"fixed":True}
    p=L._origins[nodes["solar_array"]]
    a0=nodes["Solar deck panel 0"]; a1=nodes["Solar deck panel 1"]
    beam(a0,al,p,Vector((.74,0,p.z)),.04)
    panel(a0,(.74,0,p.z),(1.43,0,p.z),.92,1,6,8,blue)
    panel(a1,(1.46,0,p.z),(2.34,0,p.z),.92,2,4,8,blue)
    a=node("array_1",(-.61,0,p.z),root)
    beam(a,al,(-.61,0,p.z),(-.74,0,p.z),.04)
    panel(a,(-.74,0,p.z),(-2.34,0,p.z),.92,3,5,8,blue)
    for name in ("solar_array","array_1"):
        motion[name]={"axis":[1,0,0],"deployed_deg":0,"retracted_deg":0,"tracking_deg":[-90,90]}

def nilesat(root,nodes,motion):
    n=nodes["bus"]
    body_box(n,1.70,1.56,.025,2.10,gold)
    for s in (-1,1):
        plate(n,white,(0,s*.805,1.03),(1.46,.03,1.65))
        for i in range(8):
            plate(n,al,(-.63+i*.18,s*.824,1.03),(.018,.012,1.56))
    dish(nodes["hga"],(0,0,2.15),.75,.27)
    dish(root,(0,-.79,1.36),.62,.22,(0,-1,0))
    cylinder(n,carbon,.22,0,.05,32)
    wings_pair(nodes,root,motion,8.02,1.30,blue,4)
    motion["hga"]={"fixed":True}

def ratsat(root):
    # Six-sided aluminum alloy chamber. Existing mounting radius and height retained.
    lathe(root,al,[(.50,0),(.545,.07),(.545,1.0),(.50,1.06998)],6,caps=True,smooth=False)
    for z in (.07,1.0):
        lathe(root,carbon,[(.546,z-.012),(.546,z+.012)],6,smooth=False)
    for i in range(6):
        a=(i+.5)*tau/6
        for z in (.08,.99):
            screw(root,(.474*cos(a),.474*sin(a),z),(cos(a),sin(a),0),.008)

def nuri(root,nodes):
    n=nodes["payload_simulator"]
    # Square box rotated 45 degrees to preserve the existing radial envelope.
    width=2.14/(2**.5)
    plate(n,al,(0,0,.645),(width,width,1.29),pi/4)

def ariane_cat(root,nodes):
    n=nodes["instrumented_test_payload"]
    # Cylindrical ballast and technological capsule; separation seam is estimated.
    ballast=node("ballast",(0,0,0),n)
    lathe(ballast,al,[(.99,0),(1.10,.12),(1.10,1.43),(1.06,1.48)],48,caps=True)
    capsule=node("technological_capsule",(0,0,1.48),n)
    lathe(capsule,al,[(1.06,1.48),(1.06,1.53),(1.10,1.57),(1.10,2.07),(.94,2.2)],48,caps=True)
    lathe(n,carbon,[(1.065,1.475),(1.065,1.525)],48)

REFS={
"ariane_1_l01_payload":["https://historicalarchives.esa.int/press-kits-first-ariane-flights-0",
"https://www.ariane.group/en/news/the-genesis-of-ariane-1-and-the-start-of-a-fabulous-space-journey-for-europe/",
"https://conference.sdo.esoc.esa.int/proceedings/isdrw02/paper/10/ISDRW02-paper10.pdf#page=5",
"https://www.nasa.gov/wp-content/uploads/2023/04/1979-1984.pdf#page=554"],
"ratsat":["https://www.lib.cas.cz/space.40/2008/048A.HTM","https://space.skyrocket.de/doc_sdat/ratsat.htm"],
"nuri_1_payload":["https://www.kari.re.kr/kor/article/ATCL87374b48c/15323","https://space.skyrocket.de/doc_sdat/nuri-test-payload.htm"],
"ten_koh":["https://kyutech.repo.nii.ac.jp/record/7429/files/kou_k_535.pdf#page=48"],
"autcube_2":["https://www.mext.go.jp/b_menu/shingi/gijyutu/gijyutu2/059/shiryo/__icsFiles/afieldfile/2018/08/15/1408165_5.pdf#page=7"],
"stars_ao":["https://www.mext.go.jp/b_menu/shingi/gijyutu/gijyutu2/059/shiryo/__icsFiles/afieldfile/2018/08/15/1408165_5.pdf#page=7"],
"s80_t":["https://www.sstl.co.uk/space-portfolio/launched-missions/1990-1999/s80-t-launched-1992"],
"acrimsat":["https://www.jpl.nasa.gov/news/press_kits/acrimsat.pdf#page=20","https://www.nasa.gov/wp-content/uploads/2023/04/sp-4012v8-tables.pdf?emrc=4f078b#page=91"],
"cas500_1":["https://www.kari.re.kr/download/viewer/1771585943617/index.html","https://www.kari.re.kr/eng/contents/170","https://www.eoportal.org/satellite-missions/cas500"],
"khalifasat":["https://www.mbrsc.ae/satellites/","https://indico.esa.int/event/276/contributions/4544/attachments/3465/4572/T11_-_CAN-bus_usage_in_High_resolution_Earth_Observation_missions_Rev0.2.pdf#page=21"],
"kompsat_1":["https://www.kari.re.kr/kor/article/ATCL87374b48c/9781","https://weebau.com/satellite/K/kompsat%201.htm"],
"nilesat_101":["https://space.skyrocket.de/doc_sdat/nilesat-101.htm","https://www.lib.cas.cz/space.40/1998/024A.HTM"]}
NOTES={
"ariane_1_l01_payload":"Simple cylindrical CAT instrumented test payload. ESOC paper identifies 217 kg capsule plus 1385 kg ballast; manufacturer quotes 1645 kg launch mass. Original 2.2 m envelope retained. Relative heights, transition seam, chamfers, surface finish and orientation of ballast/capsule estimated from function, no flight exterior photo available.",
"ratsat":"Aluminum alloy inert hexagonal prism, 165 kg. Existing dimensions preserved for stage fit; source gives 1.5 m length vs legacy 1.07 m. Bands, fasteners and exact finish estimated. No active subsystems.",
"nuri_1_payload":"Inert 1.5 t box-shaped mass simulator. Corrected legacy cylindrical shape to a square block at 45 degrees, preserving original radial envelope and height. Exact block proportions, orientation and metallic finish estimated. No active subsystems.",
"ten_koh":"12 fixed five-cell modules and quasi-spherical CFRP form based on developer paper. Legacy .43 m width kept versus reported .5 m diameter. Estimated antenna directions, tapered facet proportions, surface fittings, end deck.",
"autcube_2":"JAXA drawing: 111×111×122 mm, opposite fisheye lenses, LED row, dark cells. Estimated LED count, rail fasteners, antenna length and angle, underside cell arrangement.",
"stars_ao":"JAXA drawing: 106×100×122 mm, dark face cells, grey rails, camera opening and green corner fittings. Estimated optical diameter, whip and exact cells, rear finish.",
"s80_t":"SSTL confirms four fixed arrays, 350×350×650 mm body and 6 m gravity-gradient boom. Legacy envelope retained; 6 m deployed boom shown stowed at top to retain legacy scene envelope; exact direction, deployment hardware and end mass need flight image, existing four VHF whips approximated. Estimated cells, deck layout and antennas.",
"acrimsat":"Photo: octagonal grey deck, three cavity openings and four blue panel wings. NASA 0.775×0.66 m bus, 1.78 m span; legacy scale kept. Estimated hinge offsets, cell count and underside. Tracking range estimated.",
"cas500_1":"Photo: wrinkled orange cylindrical upper optical cover, dark rectangular cells on lower body, metal fixtures. Four single-leaf wings fold down at the legacy and additional side pivots, matching the KARI/eoPortal four-wing orbital image and folded photo; precise span, hinge details, optical aperture, hidden faces, hinge axis and cell count estimated. Published 1.4×1.55×2.89 m launch body; legacy span kept.",
"khalifasat":"Photo: hexagonal bus, broad circular optical aperture, purple rectangular wings and reflector below. Estimated four-leaf panel proportions, rear surfaces, dish direction and tracking range. Existing array pivots preserved with mounting struts and new optical-deck tracking joints. Existing hga pivot retained, reflector offset approximates photo.",
"kompsat_1":"Photo: two multi-section rigid dark cellular wings and gold/silver body, optical opening. Added silver-blue thermal faces and three sections per wing. Missing opposite wing added symmetrically; deployed width increases accordingly. Estimated panel length, camera locations, antenna dish, rear finish and cell count.",
"nilesat_101":"Eurostar-2000 pair of rigid solar wings + communications dish; retained legacy span 16.07 m versus secondary source 21.5 m. Estimated antenna arrangement, radiator size and cell count, MLI seam layout and exact dimensions."}

PUBLISHED={
    "ariane_1_l01_payload":{"capsule_kg":217,"ballast_kg":1385,"manufacturer_total_kg":1645,"dimensions":"unverified; legacy envelope retained"},
    "ratsat":{"length":1.5,"mass_kg":165},"nuri_1_payload":{"mass_kg":1500,"dimensions":"unverified; legacy envelope retained"},
    "ten_koh":{"body_diameter":.5},"autcube_2":{"launch_body_xyz":[.111,.122,.111]},
    "stars_ao":{"launch_body_xyz":[.106,.122,.1]},"s80_t":{"body_xyz":[.35,.65,.35],"boom_length":6},
    "acrimsat":{"body_diameter":.775,"height":.66,"span":1.78},
    "cas500_1":{"body_xyz":[1.4,2.89,1.55]},"khalifasat":{"diameter":1.5,"height":2},
    "kompsat_1":{"body_and_span":"Precise dimensions not verified; legacy metre-scale body retained"},
    "nilesat_101":{"body_xyz":[2.4,2.3,1.7],"span":21.5}
}

def build(name,old):
    L.reset()
    materials()
    nodes=hierarchy(old)
    root=next(iter(nodes.values()))
    motion={}
    if name=="ariane_1_l01_payload": ariane_cat(root,nodes)
    elif name=="ratsat": ratsat(root)
    elif name=="nuri_1_payload": nuri(root,nodes)
    elif name=="ten_koh": tenkoh(root,nodes)
    elif name in ("autcube_2","stars_ao"): cube(root,nodes["instrument_deck"],name=="autcube_2")
    elif name=="s80_t": s80(root,nodes)
    elif name=="acrimsat": acrim(root,nodes,motion)
    elif name=="cas500_1": cas(root,nodes,motion)
    elif name=="khalifasat": khalifa(root,nodes,motion)
    elif name=="kompsat_1": kompsat(root,nodes,motion)
    elif name=="nilesat_101": nilesat(root,nodes,motion)
    L.merge()
    pts=[o.matrix_world@v.co for o in bpy.context.scene.objects if o.type=="MESH" for v in o.data.vertices]
    L.export(PATHS[name],asset=name,references=REFS[name],
             reference_dimensions_m={"legacy_envelope_xyz":old["bounds"]["size"],"model_envelope_xyz":bounds(pts)["size"],"published":PUBLISHED[name]},
             articulation=motion,notes=NOTES[name],
             photo_reference="docs/codex/chronicle-models/handoff/photos/d5_small.jpg" if name in ("acrimsat","cas500_1","khalifasat","kompsat_1") else None)

if __name__=="__main__" and ("--" not in sys.argv or sys.argv[-1] not in ("snapshot","review")):
    old=baseline()
    selected=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else REFS
    for name in selected:
        if STOP.exists(): break
        build(name,old[name])

from mathutils.bvhtree import BVHTree
from mathutils import Quaternion

def bvh(objects):
    verts=[]; faces=[]
    for o in objects:
        if o.type!="MESH": continue
        off=len(verts)
        verts.extend(o.matrix_world@v.co for v in o.data.vertices)
        faces.extend(tuple(off+i for i in p.vertices) for p in o.data.polygons)
    return BVHTree.FromPolygons(verts,faces,all_triangles=False) if faces else None

def set_angle(name,motion,angle):
    o=bpy.data.objects[name]
    o.rotation_mode="QUATERNION"
    o.rotation_quaternion=Quaternion(bvec(motion["axis"]),angle*pi/180)
    bpy.context.view_layer.update()

def check_motion(path):
    source=path.with_suffix(".SOURCE.json")
    motion=json.loads(source.read_text(encoding="utf8")).get("articulation",{}) if source.exists() else {}
    ranges={n:(m["tracking_deg"] if "tracking_deg" in m else [m.get("deployed_deg",0),m.get("retracted_deg",0)])
            for n,m in motion.items() if "axis" in m}
    moving=[bpy.data.objects[n] for n in ranges]
    movable={o for n in moving for o in [n,*n.children_recursive]}
    body=bvh([o for o in bpy.context.scene.objects if o not in movable])
    result={}
    for n,(lo,hi) in ranges.items():
        o=bpy.data.objects[n]
        hits=[]
        for i in range(37):
            ang=lo+(hi-lo)*i/36
            set_angle(n,motion[n],ang)
            leaf=[x for x in o.children_recursive if x.type=="MESH" and "aluminium" not in x.name]
            tree=bvh(leaf)
            if tree and body and tree.overlap(body): hits.append(round(ang,2))
        set_angle(n,motion[n],0)
        result[n]=hits
    if path.stem=="cas500_1":
        leaf_groups={n:[x for x in bpy.data.objects[n].children_recursive if x.type=="MESH" and "aluminium" not in x.name] for n in ranges}
        hits=[]
        for i in range(37):
            angle=90*i/36
            for n in ranges:
                set_angle(n,motion[n],angle)
            trees={n:bvh(g) for n,g in leaf_groups.items()}
            names=list(trees)
            if any(trees[n].overlap(trees[m]) for i,n in enumerate(names) for m in names[i+1:]):
                hits.append(round(angle,2))
        for n in ranges:
            set_angle(n,motion[n],0)
        result["simultaneous_wing_pairs"]=hits
    return result

def photo_render(name,path,folder):
    if name not in ("acrimsat","cas500_1","khalifasat","kompsat_1"): return
    if name=="cas500_1":
        motion=json.loads(path.with_suffix(".SOURCE.json").read_text())["articulation"]
        for n,m in motion.items():
            set_angle(n,m,m["retracted_deg"])
    points=[o.matrix_world@Vector(v) for o in bpy.context.scene.objects if o.type=="MESH" for v in o.bound_box]
    lo,hi=[Vector(tuple(fn(a) for a in zip(*points))) for fn in (min,max)]
    c=(lo+hi)/2
    span=(hi-lo).length
    direction={"acrimsat":(-.6,-.6,2.5),"cas500_1":(1.2,-2.5,-.2),
               "khalifasat":(-1.5,-2,2.8),"kompsat_1":(-1.4,-2.8,2.1)}[name]
    L.render4(folder,views={"photo_angle":(c,Vector(direction)*span,span*1.02)},pixels=600,samples=12)

def review():
    out=Path(tempfile.gettempdir())/"d5-b-review"
    out.mkdir(exist_ok=True)
    before=baseline()
    report={}
    for name,path in PATHS.items():
        if STOP.exists(): break
        after=inspect(path)
        old=before[name]
        semantic={n:v for n,v in old["nodes"].items() if v["type"]!="MESH"}
        discrepancies={n:v for n,v in semantic.items() if n not in after["nodes"] or
                       after["nodes"][n]["parent"]!=v["parent"] or
                       (Vector(after["nodes"][n]["origin"])-Vector(v["origin"])).length>1e-5}
        gltf=L.glb(path)
        triangles=sum(gltf["accessors"][p["indices"]]["count"]//3 for m in gltf["meshes"] for p in m["primitives"])
        report[name]={"before":old["bounds"]["size"],"after":after["bounds"]["size"],"semantic_count":len(semantic),
                      "discrepancies":discrepancies,"nodes_after":{n:v for n,v in after["nodes"].items() if v["type"]!="MESH"},"triangles":triangles,"bytes":path.stat().st_size,"motion_collisions_deg":check_motion(path)}
        print("REVIEW",name,{k:v for k,v in report[name].items() if k!="nodes_after"},flush=True)
        folder=out/name
        folder.mkdir(exist_ok=True)
        # Three orthographic and one oblique render from the imported GLB.
        L.render4(folder,pixels=350,samples=6)
        photo_render(name,path,folder)
        (out/"report.json").write_text(json.dumps(report,indent=2),encoding="utf8")

if __name__=="__main__" and "--" in sys.argv and sys.argv[-1]=="review":
    review()

