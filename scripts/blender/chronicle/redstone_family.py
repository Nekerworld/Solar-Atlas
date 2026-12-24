"""Freedom 7 Mercury-Redstone and Explorer I Juno I; all dimensions in metres."""
from pathlib import Path
import sys
import json
import struct
from math import sin, cos, pi, tau
import bpy
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

BASE = L.ASSETS / "library/early_missions"
STOP = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
R = .889
TAIL = 2.8255
FIN = 1.8288
MR_TOP = 25.4142
JUNO_PAYLOAD = 20.91 - 2.03
REFERENCES = [
    "https://www.nasa.gov/history/mercury-redstone-launch-vehicle/",
    "https://www.nasa.gov/wp-content/uploads/2023/02/SP-4201.pdf",
    "https://ntrs.nasa.gov/api/citations/20160014630/downloads/20160014630.pdf",
    "https://mail.enginehistory.org/Rockets/RPE04/RPE04-1.shtml",
    "docs/codex/chronicle-models/handoff/photos/rk_redstone.jpg",
]


def materials():
    return {name: L.pbr(name, *args) for name, args in {
        "white": ("ece8da", .12, .54),
        "black": ("202322", .12, .58),
        "metal": ("b5b3a8", .42, .4),
        "steel": ("858981", .4, .48),
        "hot": ("79736a", .35, .62),
        "inside": ("323330", .2, .7),
        "red": ("b74230", .17, .48),
        "letter": ("a9372c", .05, .6),
        "capsule": ("343b3f", .25, .55),
        "rib": ("4b5357", .25, .52),
        "glass": ("263e4a", .2, .19),
    }.items()}


def radial(a, r, z, t=0):
    return (r*cos(a)-t*sin(a), r*sin(a)+t*cos(a), z)


def band(n, m, r, z0, z1, sectors=1, start=0, sweep=tau):
    L.lathe(n, m, [(r,z0),(r,z1)], max(4,96//sectors),
            start=start, sweep=sweep)


def patterned(n, m, profile, count, start=0):
    for i in range(count):
        L.lathe(n, m["black" if i%2==0 else "white"], profile,
                96//count, start=start+i*tau/count, sweep=tau/count)


def blade(n, mat, a, outline, thickness):
    verts = [radial(a,r,z,t) for t in (-thickness/2,thickness/2) for r,z in outline]
    count = len(outline)
    faces = [tuple(range(count-1,-1,-1)),tuple(range(count,2*count))]
    faces.extend((i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count))
    L.mesh(n,mat,verts,faces)


def common(stage, engine, m, mercury):
    # The launch support shoes end at Z=0. The nozzle extends into their open center.
    L.lathe(stage,m["metal"],[(.61,0),(.82,0)],96)
    if mercury:
        patterned(stage,m,[(.82,0),(.82,.17),(.849,1.20)],4,pi/4)
        patterned(stage,m,[(.849,1.20),(.889,2.65)],4,pi/4+pi/2)
        L.lathe(stage,m["white"],[(.889,2.65),(.889,TAIL)],96)
    else:
        L.lathe(stage,m["black"],[(.82,0),(.82,.17),(.849,1.20),(.889,2.65)],96)
        L.lathe(stage,m["white"],[(.889,2.65),(.889,TAIL)],96)
    L.lathe(stage,m["inside"],[(.35,1.05),(.40,.85),(.57,.43),(.61,.10),(.61,0)],96)
    L.cylinder(stage,m["metal"],.57,.88,.95,64)
    for i in range(4):
        a=i*pi/2
        # Swept fixed fin, and split trailing aerodynamic rudder with visible hinge.
        blade(stage,m["white"],a,[(.83,.03), (1.51,.03),(1.62,.68),(.887,TAIL)],.105)
        blade(stage,m["white"],a,[(1.51,.03),(FIN,.03),(FIN,.57),(1.62,.68)],.078)
        L.tube(stage,m["metal"],radial(a,1.51,.04),radial(a,1.62,.67),.027,12)
        L.beam(stage,m["metal"],radial(a,.88,.24),radial(a,.89,2.68),.055)
        for side in (-1,1):
            L.beam(stage,m["white"],radial(a,.87,.23,side*.085),
                   radial(a,.89,2.55,side*.085),.035)
        # Graphite jet vane extending inward beneath the nozzle lip, held by a steel arm.
        L.beam(engine,m["steel"],radial(a,.73,.14),radial(a,.40,.025),.055)
        blade(engine,m["inside"],a,[(.39,-.12),(.23,-.12),(.24,.10),(.41,.17)],.039)
        L.tube(engine,m["metal"],radial(a,.74,.14),radial(a,.56,.14),.041,12)
    L.lathe(engine,m["hot"],[(.48,-.14),(.53,-.14),(.54,-.08),(.48,.12),
        (.38,.34),(.25,.55),(.20,.70),(.21,.84),(.31,1.0)],96)
    L.lathe(engine,m["inside"],[(.48,-.14),(.44,-.06),(.35,.17),(.23,.43),
        (.145,.68),(.145,.78), (0,.78)][::-1],96)
    for z,r in ((-.08,.54),(.09,.49),(.55,.25),(.84,.22)):
        L.lathe(engine,m["metal"],[(r,z),(r+.014,z+.025),(r,z+.05)],64)
    for i in range(12):
        a=i*tau/12
        L.tube(engine,m["steel"],radial(a,.32,.95),radial(a,.22,.66),.018,8)
    for a in (0,pi):
        L.tube(engine,m["metal"],radial(a,.22,.69),radial(a,.42,1.02),.048,16)
        L.tube(engine,m["metal"],radial(a,.42,1.02),radial(a,.55,1.12),.048,16)


def plain_body(stage, m, top):
    L.lathe(stage,m["white"],[(R,TAIL),(R,top)],96)
    for z in (TAIL, 6.2, 10.4, 14.7):
        if z < top:
            L.lathe(stage,m["white"],[(R,z-.018),(R+.008,z),(R,z+.018)],96)
    # Shallow longitudinal raceway, tapered ends, and fastener rows.
    a=pi/2
    race=[(.88,2.95),(.958,3.13),(.958,top-.42),(.88,top-.21)]
    blade(stage,m["white"],a,race,.17)
    for z in (3.2,5.5,8.0,11.0,13.9):
        if z<top-.5:
            for t in (-.07,.07):
                L.tube(stage,m["metal"],radial(a,.950,z,t),radial(a,.968,z,t),.015,8)
    for a in (pi/4,pi*5/4):
        L.plate(stage,m["metal"],radial(a,.89,3.03),(.032,.19,.12),a)


GLYPHS = {
    "U": [(0,1,0,.13),(0,.13,.20,0),(.20,0,.80,0),(.80,0,1,.13),(1,.13,1,1)],
    "N": [(0,0,0,1),(0,1,1,0),(1,0,1,1)],
    "I": [(.5,0,.5,1),(0,0,1,0),(0,1,1,1)],
    "T": [(0,1,1,1),(.5,1,.5,0)],
    "E": [(0,0,0,1),(0,1,1,1),(0,.5,.83,.5),(0,0,1,0)],
    "D": [(0,0,0,1),(0,1,.68,1),(.68,1,1,.73),(1,.73,1,.27),(1,.27,.68,0),(.68,0,0,0)],
    "S": [(1,1,.18,1),(.18,1,0,.8),(0,.8,0,.65),(0,.65,1,.35),(1,.35,1,.13),(1,.13,.82,0),(.82,0,0,0)],
    "A": [(0,0,.5,1),(.5,1,1,0),(.22,.44,.78,.44)],
}


def stroke(n, mat, a, z, letter, width=.32, height=.45, offset=0, radius=R+.025):
    for x0,y0,x1,y1 in GLYPHS[letter]:
        # Following the barrel curvature keeps the stroke above the painted skin.
        def p(x,y):
            return radial(a+(offset+(x-.5)*width)/radius,radius,z+(y-.5)*height)
        L.beam(n,mat,p(x0,y0),p(x1,y1),.045,.019)


def preserve_capsule(path):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    capsule=bpy.data.objects["mercury_capsule"]
    recovery_names={"attach_drogue","attach_main","heat_shield","landing_bag",
                    "parachute_bay_cover","Open Mercury parachute well",
                    "Recovered capsule aft bulkhead","Mercury conical heat shield and capsule",
                    "escape_tower"}
    keep={capsule,capsule.parent}
    keep.update(o for o in capsule.children if o.name in recovery_names)
    keep.update(bpy.data.objects["landing_bag"].children_recursive)
    # Zero-scale landing bag collapses the local transforms during Blender's
    # glTF export; retain the source transforms independently of the mesh data.
    originals={n["name"]:n for n in L.glb(path)["nodes"] if n["name"] in {o.name for o in keep}}
    for o in list(bpy.context.scene.objects):
        if o not in keep:
            bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.objects["Mercury conical heat shield and capsule"].data.materials.clear()
    for data_blocks in (bpy.data.meshes, bpy.data.materials):
        for data in list(data_blocks):
            if data.users == 0:
                data_blocks.remove(data)
    for o in keep:
        L._origins[o]=o.matrix_world.translation.copy()
    return capsule.parent,capsule,bpy.data.objects["escape_tower"],originals


def restore_transforms(path, originals):
    """Replace only exported node TRS; keep GLB binary mesh data intact."""
    data=path.read_bytes()
    length=struct.unpack_from("<I",data,12)[0]
    model=json.loads(data[20:20+length])
    for node in model["nodes"]:
        if node["name"] not in originals:
            continue
        original=originals[node["name"]]
        for key in ("matrix","translation","rotation","scale"):
            node.pop(key,None)
            if key in original:
                node[key]=original[key]
    chunk=json.dumps(model,separators=(",",":"),ensure_ascii=False).encode("utf8")
    chunk+=b" "*((-len(chunk))%4)
    binary=data[20+length:]
    path.write_bytes(struct.pack("<4sIII4s",b"glTF",2,20+len(chunk)+len(binary),len(chunk),b"JSON")+chunk+binary)
    source=path.with_suffix(".SOURCE.json")
    meta=json.loads(source.read_text(encoding="utf8"))
    meta["nodes_local_gltf_m"]=L.nodes(path)
    meta["recovery_node_origins_m"]=L.nodes(path,originals)
    source.write_text(json.dumps(meta,indent=2,ensure_ascii=False)+"\n",encoding="utf8")


def capsule_detail(capsule, tower, m):
    body=bpy.data.objects["Mercury conical heat shield and capsule"]
    body.data.materials.append(m["capsule"])
    profile=[(.940,18.708),(.760,19.252),(.460,20.85)]
    # Narrow raised shingles follow the two conical slopes.
    for i in range(72):
        a=tau*i/72
        if min(abs((a-b+pi)%tau-pi) for b in (-pi/2,pi/2))<.15:
            split=[(18.75,19.52),(19.88,20.78)]
        else:
            split=[(18.75,20.78)]
        def radius(z):
            if z<19.252:
                return .94+(.76-.94)*(z-18.708)/(.544)
            return .76+(.46-.76)*(z-19.252)/1.598
        for bottom,top in split:
            levels=[bottom]+([19.252] if bottom<19.252<top else [])+[top]
            L.lathe(capsule,m["rib"],[(radius(z)+.013,z) for z in levels],2,
                    start=a-.012,sweep=.024)
    for z,r in ((18.75,.926),(19.252,.764),(20.31,.565),(20.78,.473)):
        L.lathe(capsule,m["capsule"],[(r+.009,z-.025),(r+.018,z),(r+.009,z+.025)],96)
    # Freedom 7's two circular portholes, normal to the sloped cabin skin.
    for a in (-pi/2,pi/2):
        normal=Vector((cos(a),sin(a),.188)).normalized()
        center=Vector(radial(a,.704,19.64))
        L.tube(capsule,m["metal"],center-normal*.035,center+normal*.025,.115,32)
        L.tube(capsule,m["glass"],center+normal*.024,center+normal*.032,.091,32)
        for k in range(8):
            t=k*tau/8
            v=center+normal*.028+Vector((-sin(a),cos(a),0))*(.103*cos(t))+normal.cross(Vector((-sin(a),cos(a),0)))*(.103*sin(t))
            L.tube(capsule,m["steel"],v,v+normal*.012,.009,8)
    # Three-legged lattice, escape motor with three canted exhaust outlets and tip.
    levels=[(21.65,.32),(22.40,.28),(23.05,.235),(23.70,.19)]
    for i in range(3):
        a=i*tau/3
        b=(i+1)*tau/3
        for (z,r),(top,rt) in zip(levels,levels[1:]):
            L.tube(tower,m["red"],radial(a,r,z),radial(a,rt,top),.029,12)
            L.tube(tower,m["red"],radial(a,r,z),radial(b,r,z),.021,10)
            L.tube(tower,m["red"],radial(a,r,z),radial(b,rt,top),.019,10)
            L.tube(tower,m["red"],radial(b,r,z),radial(a,rt,top),.019,10)
        L.tube(tower,m["red"],radial(a,.19,23.7),radial(b,.19,23.7),.024,10)
        L.tube(tower,m["hot"],radial(a,.10,24.10),radial(a,.23,23.85),.075,16)
        L.tube(tower,m["inside"],radial(a,.21,23.87),radial(a,.245,23.83),.048,16)
        L.tube(tower,m["metal"],radial(a,.30,21.65),radial(a,.39,21.56),.04,12)
    L.lathe(tower,m["red"],[(.17,23.65),(.22,23.84),(.20,24.14),(.145,24.3),
        (.145,24.97),(.11,25.09),(.04,25.15)],64,caps=True)
    L.lathe(tower,m["metal"],[(.148,24.62),(.148,24.75)],64)
    L.lathe(tower,m["red"],[(.045,25.13),(.035,25.29),(.006,MR_TOP)],32,caps=True)


def mercury():
    path=BASE/"mercury_redstone.glb"
    root,capsule,tower,originals=preserve_capsule(path)
    m=materials()
    stage=L.node("stage1",parent=root)
    engine=L.node("engine_s0_0",parent=stage)
    L.node("payload",(0,0,18.3),root)
    common(stage,engine,m,True)
    plain_body(stage,m,15.15)
    band(stage,m["black"],R+.003,10.18,10.41)
    patterned(stage,m,[(R,15.15),(R,15.27)],24)
    patterned(stage,m,[(R,15.27),(R,18.13)],12)
    patterned(stage,m,[(R,18.13),(R,18.30)],24,pi/12)
    L.cylinder(stage,m["metal"],R,18.285,18.30,96)
    # Capsule base is wider than Redstone, meeting the adapter at its existing origin.
    for a,word in ((-pi/2,"UNITED"),(0,"STATES"),(pi/2,"UNITED"),(pi,"STATES")):
        for i,c in enumerate(word):
            stroke(stage,m["letter"],a,14.35-i*.56,c)
    capsule_detail(capsule,tower,m)
    recovery={"parachute_bay_cover":"parachute_bay_cover","landing_bag":"landing_bag",
              "heat_shield":"heat_shield","shield_translation_gltf_m":[0,-1.2192,0],
              "notes":"Lower shield while expanding bag; original recovery nodes and meshes retained."}
    L.export(path,asset="Mercury-Redstone (Freedom 7)",references=REFERENCES,
             reference_dimensions_m={"height":MR_TOP,"body_diameter":2*R,"fin_span":2*FIN,"tail_height":TAIL},
             articulation={},recovery=recovery,
             notes="Freedom 7. Estimated tail sector colors, hidden roll-pattern count, typography azimuth, raceway, vane and lattice fittings. Original recovery geometry and local origins retained.")
    restore_transforms(path,originals)


def juno():
    L.reset()
    m=materials()
    root=L.node("Juno_I")
    stage=L.node("stage1",parent=root)
    engine=L.node("engine_s0_0",parent=stage)
    second=L.node("stage2",(0,0,17.8),root)
    cluster=L.node("engine_s1_0",(0,0,17.25),second)
    L.node("payload",(0,0,JUNO_PAYLOAD),root)
    common(stage,engine,m,False)
    plain_body(stage,m,15.28)
    band(stage,m["black"],R+.003,10.55,10.76)
    band(stage,m["black"],R+.003,14.9,15.12)
    # Painted inverted V identification mark. Two opposite readable faces.
    for a in (-pi/2,pi/2):
        for side in (-1,1):
            steps, segments = 30, 6
            verts, faces = [], []
            for i in range(steps+1):
                f = i/steps
                angle = .93*f
                inner, outer = max(0, angle-.09), angle+.09
                start, end = (inner,outer) if side>0 else (-outer,-inner)
                for j in range(segments+1):
                    # Clear the raised circumferential seam at Z=14.7 as well.
                    verts.append(radial(a+start+(end-start)*j/segments,R+.010,14.86-2.75*f))
            stride = segments+1
            for i in range(steps):
                for j in range(segments):
                    k = i*stride+j
                    faces.append((k,k+stride,k+stride+1,k+1))
            L.mesh(stage,m["black"],verts,faces)
        stroke(stage,m["black"],a,12.95,"U",.22,.36,-.15)
        stroke(stage,m["black"],a,12.95,"E",.22,.36,.15)
    L.lathe(stage,m["white"],[(R,15.28),(R,15.65),(.76,16.1),(.40,17.44),(.37,17.62)],96)
    L.lathe(stage,m["black"],[(.37,17.62),(.37,17.71)],96)
    L.lathe(stage,m["metal"],[(.37,17.71),(.39,17.8),(0,17.8)],96)
    # Spin tub encloses eleven outer and three inner scaled Sergeant motors.
    L.lathe(second,m["white"],[(.39,17.8),(.39,17.93),(.37,17.99),(.37,18.69),(.38,18.78)],96)
    L.lathe(second,m["metal"],[(.38,18.78),(.38,JUNO_PAYLOAD),(0,JUNO_PAYLOAD)],96)
    L.lathe(second,m["steel"],[(.39,17.8),(.345,17.8),(.345,17.91)],96)
    L.cylinder(second,m["steel"],.367,17.92,17.96,96)
    for count,r,rr in ((11,.274,.062),(3,.116,.063)):
        for i in range(count):
            a=i*tau/count
            xy=(r*cos(a),r*sin(a))
            L.lathe(cluster,m["hot"],[(rr,17.8),(rr,17.83),(.034,17.90),
                  (.042,17.96)],24,xy=xy)
            L.lathe(cluster,m["inside"],[(rr-.009,17.8),(.026,17.90),(0,17.91)],24,xy=xy)
            L.cylinder(second,m["metal"],rr,17.96,18.72,24,xy=xy)
    for i in range(12):
        a=i*tau/12
        L.tube(second,m["metal"],radial(a,.376,18.03),radial(a,.376,18.66),.012,8)
    L.export(BASE/"juno_i.glb",asset="Juno I (Explorer 1)",references=REFERENCES+[
                "https://www.nasa.gov/history/sputnik/expinfo.html"],
             reference_dimensions_m={"height_with_explorer_1":20.91,"body_diameter":2*R,
                 "fin_span":2*FIN,"tail_height":TAIL,"spin_tub_base":17.8,
                 "spin_tub_diameter_estimate_range":[.74,.78],"payload_height":JUNO_PAYLOAD},
             articulation={},notes="Fairingless Juno I. Spin tub with 11 outer and 3 inner solid motors; detailed underside of cluster estimated. Annular V marking, raceway, band heights and hidden azimuths estimated. Explorer 1 asset includes fourth stage and is mounted on +Y.")


if __name__=="__main__":
    for build in (mercury,juno):
        if STOP.exists():
            raise SystemExit("STOP requested")
        build()

