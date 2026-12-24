"""Build the 1965 Brigitte and 1971 LA-5B exterior sets with Blender in background.
Pass --review DIRECTORY after -- to reimport the exports with their original rockets.
"""
import json
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

STOP = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
SITES = {
    "hammaguir_brigitte": ("diamant_a", -1.65, -1.42, -4.6, 18.0, 21.6),
    "woomera_lc5b": ("black_arrow", -6.65, -2.45, -4.0, 14.0, 15.4),
}

MOULIN = "https://epizodsspace.airbase.ru/bibl/inostr-yazyki/iaa/2001/Moulin_A-1_The_First_French_Satellite.pdf#page=23"
CNES = "https://cnes.fr/actualites/y-60-ans-lavenement-de-france-spatiale-diamant-asterix"
WRE = "https://aventure-des-fusees-europa.blog4ever.com/articles/the-woomera-range-in-1962"
SMG = "https://journal.sciencemuseum.ac.uk/article/black-arrow-r4-the-object-behind-the-screen/"
UKSA = "https://assets.publishing.service.gov.uk/media/5a7e17dfe5274a2e8ab45cc2/space-uk-issue-34.pdf#page=28"


def check_stop():
    if STOP.exists():
        raise SystemExit("STOP")


def box(node, mat, x, y, z):
    L.plate(node, mat, tuple((a + b) / 2 for a, b in (x, y, z)),
            tuple(b - a for a, b in (x, y, z)))


def rail(node, mat, a, b, bays, height=.90):
    a, b = Vector(a), Vector(b)
    up = Vector((0, 0, height))
    for i in range(bays + 1):
        p = a.lerp(b, i / bays)
        L.beam(node, mat, p, p + up, .036)
    for f in (.46, 1):
        L.beam(node, mat, a + up * f, b + up * f, .035)


def ring(node, mat, inner, outer, low, high, steps=32):
    L.lathe(node, mat, [(inner, low), (outer, low), (outer, high),
                        (inner, high), (inner, low)], steps, smooth=False)


def rails(node, steel, concrete, apron, park, gauge):
    for y in (-gauge / 2, gauge / 2):
        box(node, concrete, (park - 4, -1.1), (y - .34, y + .34), (apron - .03, apron + .05))
        for width, low, high in ((.16, .05, .073), (.061, .073, .137), (.108, .137, .16)):
            box(node, steel, (park - 4, -1.1), (y - width / 2, y + width / 2),
                (apron + low, apron + high))
        for i in range(round(-park) + 2):
            x = park - 3 + i
            box(node, steel, (x - .09, x + .09), (y - .12, y + .12),
                (apron + .049, apron + .071))


def mobile(root, steel, deck, dark, rail_top, service, travel, height, british):
    park = service - travel
    node = L.node("mst", (park, 0, rail_top), root)
    half = 1.70 if british else 2.40
    depth = 1.45 if british else 2.06
    gauge = 2 * half
    levels = ((.40, 2.40, 5.05, 7.65, 10.25, 12.75, 14.45) if british else
              (.50, 3.45, 6.55, 9.65, 12.75, 15.80, 18.70, 20.55))
    frames = []
    for i, dz in enumerate(levels):
        shoulder = (.36 if british else .19) if i >= len(levels) - 2 else 0
        flare = .16 if british and i == 0 else 0
        west, east = park - depth + shoulder, park + depth - shoulder
        edge = half - .10 - shoulder + flare
        z = rail_top + dz
        frames.append([Vector((x, y, z)) for x, y in
                       ((west, -edge), (east, -edge), (east, edge), (west, edge))])
        if i > 0:
            box(node, deck, (west + .13, east + .16), (-edge + .12, edge - .12), (z - .12, z))
            lip = min(-travel - 1.36, east + (1.16 if british else .98))
            edge_rail = east + .14
            if lip > east + .16:
                box(node, deck, (east + .142, lip), (-.85, .85), (z - .105, z + .012))
                for y in (-.72, .72):
                    L.beam(node, steel, (east, y, z - .46), (lip - .11, y, z - .09), .065)
                    rail(node, steel, (edge_rail, y, z + .012), (lip - .03, y, z + .012), 1)
                for side in (-1, 1):
                    rail(node, steel, (edge_rail, side * .72, z), (edge_rail, side * (edge - .15), z), 1)
            else:
                rail(node, steel, (edge_rail, -edge + .14, z), (edge_rail, edge - .14, z), 3)
            rail(node, steel, (west + .14, edge - .15, z), (edge_rail, edge - .15, z), 2)
    for i, (base, top) in enumerate(zip(frames, frames[1:])):
        for k in range(4):
            next_k = (k + 1) % 4
            L.beam(node, steel, base[k], top[k], .15 if british else .21)
            L.beam(node, steel, top[k], top[next_k], .15)
            if k != 1:
                # Build the service face open. The sides and rear carry the diagonal web.
                L.beam(node, steel, base[k], top[next_k], .097)
                if not british or i < 2:
                    shift = Vector((0, .065, 0)) if k % 2 == 0 else Vector((.065, 0, 0))
                    L.beam(node, steel, base[next_k] + shift, top[k] + shift, .068)
        a, b = base[3], top[3]
        for shift in (-.29, -.66):
            L.beam(node, steel, a + Vector((shift, -.08, 0)), b + Vector((shift, -.08, 0)), .046)
        for k in range(1, round((b.z - a.z) / .27)):
            p = a + (b - a) * (k * .27 / (b.z - a.z))
            L.beam(node, steel, p + Vector((-.66, -.08, 0)), p + Vector((-.29, -.08, 0)), .030)
    for x in (park - depth + .13, park + depth - .13):
        for y in (-gauge / 2, gauge / 2):
            box(node, steel, (x - .32, x + .32), (y - .24, y + .24),
                (rail_top + .22, rail_top + .61))
            for offset in (-.19, .19):
                L.tube(node, dark, (x + offset, y - .098, rail_top + .15),
                       (x + offset, y + .098, rail_top + .15), .15, 12)
    top = rail_top + height
    west, east = frames[-1][0].x, frames[-1][1].x
    edge = frames[-1][2].y
    if british:
        for y in (-edge, edge):
            L.truss(node, steel, (west, y, frames[-1][0].z), (east, y, frames[-1][0].z),
                    (0, 0, .80), 4, .084)
        box(node, steel, (west, east), (-edge, edge), (top - .14, top))
    else:
        for x in (west, east):
            L.beam(node, steel, (x, -edge, frames[-1][0].z), (x, -edge, top - .23), .16)
            L.beam(node, steel, (x, edge, frames[-1][0].z), (x, edge, top - .23), .16)
        box(node, deck, (west - .18, east + .22), (-edge - .18, edge + .18), (top - .22, top))
    return node


def mount(root, steel, cap, refractory, apron, british):
    node = L.node("launch_mount", parent=root)
    inner, outer = (.84, 1.19) if british else (.49, .88)
    height = .18 if british else .22
    ring(node, cap, inner, outer, -height, 0, 48)
    L.cylinder(node, refractory, 1.08 if british else .78, apron + .006, apron + .028, 32)
    if british:
        # White braced frame. Wide square feet converge to the open support ring.
        lower = [Vector((x, y, apron + .12)) for x, y in
                 ((-1.70, -1.70), (1.70, -1.70), (1.70, 1.70), (-1.70, 1.70))]
        upper = [Vector((x, y, -.15)) for x, y in
                 ((-.76, -.76), (.76, -.76), (.76, .76), (-.76, .76))]
        for i in range(4):
            j = (i + 1) % 4
            a, b, c, d = lower[i], lower[j], upper[i], upper[j]
            box(node, cap, (a.x - .23, a.x + .23), (a.y - .23, a.y + .23),
                (apron + .015, apron + .13))
            L.beam(node, steel, a, c, .13)
            L.beam(node, steel, a, b, .115)
            L.beam(node, steel, c, d, .10)
            L.beam(node, steel, a, d, .078)
            L.beam(node, steel, b.lerp(d, .10), a.lerp(c, .85), .061)
            L.beam(node, steel, a.lerp(c, .50), b.lerp(d, .50), .074)
    else:
        for x, y in ((.92, 0), (0, .92), (-.92, 0), (0, -.92)):
            box(node, cap, (x - .20, x + .20), (y - .20, y + .20),
                (apron + .012, apron + .15))
            L.beam(node, steel, (x, y, apron + .10), (x * .84, y * .84, -.12), .16)
            L.beam(node, steel, (x * 1.02 - y * .35, y * 1.02 + x * .35, apron + .13),
                   (x * .75, y * .75, -.17), .090)


def mast(root, material, base, rubber, apron, british):
    x = 2.30 if british else 1.94
    tower = L.node("tower", (x, 0, apron), root)
    if british:
        stations = ((x, apron + .12, .48), (x + .02, apron + 1.1, .32),
                    (x + .48, 9.52, .13), (x + .56, 10.33, .074))
        for (a, z0, w0), (b, z1, w1) in zip(stations, stations[1:]):
            verts = [(p + i * w / 2, j * w / 2, z)
                     for p, z, w in ((a, z0, w0), (b, z1, w1))
                     for i, j in ((-1,-1), (1,-1), (1,1), (-1,1))]
            faces = [(0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
            if z0 == stations[0][1]:
                faces.append((0,3,2,1))
            if z1 == stations[-1][1]:
                faces.append((4,5,6,7))
            L.mesh(tower, material, verts, faces)
        hinge = (2.64, 0, 9.54)
        cable = [(2.62, 0, 9.53), (2.36, 0, 9.39), (2.00, 0, 8.98),
                 (1.65, 0, 8.72), (1.26, 0, 8.68), (.95, 0, 8.87), (.745, 0, 9.20)]
        tip_angle = 88
    else:
        L.tower(tower, material, (x, 0), (.42, .51),
                [apron + .12, .75, 2.85, 4.95, 7.05, 9.15, 10.95], .064)
        for z in range(10):
            L.beam(tower, material, (x - .12, -.31, z), (x + .12, -.31, z), .044)
        hinge = (1.67, 0, 8.96)
        cable = [(1.66, 0, 8.95), (1.34, 0, 8.76), (1.04, 0, 8.72), (.752, 0, 8.85)]
        tip_angle = 87
    box(tower, base, (x - .34, x + .34), (-.35, .35), (apron + .004, apron + .17))
    arm = L.node("service_arm_0", hinge, tower)
    L.cylinder(arm, base, .058, hinge[2] - .10, hinge[2] + .10, 16, xy=hinge[:2])
    L.beam(arm, material, hinge, (hinge[0] - .31, 0, hinge[2] - .10), .041)
    for a, b in zip(cable, cable[1:]):
        L.tube(arm, rubber, a, b, .020, 10)
    return hinge, tip_angle


def shelf(root, apron, ground, rock, ledge, soil):
    # A local plateau above the runtime terrain. Every section of the outer wall
    # reaches ground, so the apron never hangs above the plane from the GLB bound.
    rim = [(-25,-10), (-3,-10), (4,-9), (7,-5.8), (6,-.9), (6.3,2.9),
           (4.4,7.9), (.7,10.4), (-9,11.5), (-25,10.2)]
    layers = []
    for level, spread in ((ground, 1.12), (ground + 1.12, 1.08),
                          (apron - 1.10, 1.03), (apron - .016, 1)):
        layers.append([(x * spread, y * spread, level) for x, y in rim])
    for i, (low, high) in enumerate(zip(layers, layers[1:])):
        for j in range(len(rim)):
            k = (j + 1) % len(rim)
            L.mesh(root, (rock, ledge, rock)[i], [low[j], low[k], high[k], high[j]],
                   [(0, 1, 2), (0, 2, 3)])
    top = layers[-1]
    for j in range(len(rim)):
        k = (j + 1) % len(rim)
        L.mesh(root, soil, [(-8, 0, top[0][2]), top[j], top[k]], [(0, 1, 2)])


def brigitte_apron(root, concrete, ground, apron, park):
    x_edges = (park - 4.8, -19, -12, -5, 1, 7, 12.8)
    y_edges = (-8.7, -4.4, 0, 4.4, 8.7)
    for i, (a, b) in enumerate(zip(x_edges, x_edges[1:])):
        for j, (c, d) in enumerate(zip(y_edges, y_edges[1:])):
            box(root, concrete[(i + j * 2) % len(concrete)],
                (a + .009, b - .009), (c + .009, d - .009), (ground, apron))


def build(site):
    L.reset()
    vehicle, ground, apron, service, travel, height = SITES[site]
    british = vehicle == "black_arrow"
    root = L.node(site)
    L.node("attach_vehicle", parent=root)
    concrete = [L.pbr("concrete_" + str(i), color, rough=.88) for i, color in
                enumerate(("aaa79c","b1ab9d","a4a299"))]
    dark = L.pbr("worn_steel", "393a37", .44, .66)
    tread = L.pbr("work_decks", "747973", .26, .74)
    frame = L.pbr("gantry_steel", "7b827b" if british else "656a64", .33, .69)
    pale = L.pbr("pale_painted_steel", "dbddd0", .16, .68)
    heat = L.pbr("weathered_refractory", "766456", rough=.92)
    rubber = L.pbr("umbilical_sheath", "4d4942", rough=.81)
    base = L.node("apron", parent=root)
    park = service - travel
    if british:
        rock = L.pbr("rust_brown_rock", "95684e", rough=.96)
        ledge = L.pbr("rock_bedding", "ab8163", rough=.93)
        soil = L.pbr("ochre_topsoil", "9a6a48", rough=.95)
        shelf(base, apron, ground, rock, ledge, soil)
        box(base, concrete[0], (-5.3, 4), (-3.9, 3.9), (apron - .43, apron))
        box(base, concrete[1], (-23, -5.314), (-3.45, 3.45), (apron - .20, apron))
        # Low open exhaust path toward the escarpment, under the support ring.
        for y in (-1.51, 1.51):
            box(base, concrete[2], (1.47, 3.99), (y - .12, y + .12), (apron + .006, apron + .38))
        for sign in (-1, 1):
            rail(base, dark, (3.79, sign * 3.7, apron), (3.79, sign * 1.77, apron), 2)
            rail(base, dark, (3.79, sign * 3.7, apron), (1.45, sign * 3.7, apron), 2)
    else:
        brigitte_apron(base, concrete, ground, apron, park)
        for y in (-2.8, 2.8):
            box(base, concrete[2], (2.8, 7.8), (y - .22, y + .22), (apron + .008, apron + .09))
    rails(base, dark, concrete[2], apron, park, 3.4 if british else 4.8)
    rail_top = apron + .16
    mobile(root, frame, tread, dark, rail_top, service, travel, height, british)
    mount(root, pale if british else dark, tread, heat, apron, british)
    hinge, angle = mast(root, pale if british else frame, tread, rubber, apron, british)
    cabinet_x, cabinet_y = (2.45, 2.31) if british else (3.65, -2.31)
    for i in range(2):
        x = cabinet_x + i * .52
        box(base, tread, (x - .22, x + .22), (cabinet_y - .22, cabinet_y + .22),
            (apron + .006, apron + .61 + .14 * i))
        box(base, dark, (x - .18, x + .18), (cabinet_y - .245, cabinet_y - .221),
            (apron + .16, apron + .55))
    path = L.ASSETS / "ground" / (site + ".glb")
    refs = [WRE, SMG, UKSA, "https://space.skyrocket.de/doc_lau_det/black_arrow.htm"] if british else [
        MOULIN, CNES, "https://fr.scribd.com/document/538068958/005251813",
        "https://centrespatialguyanais.cnes.fr/index.php/en/diamant"]
    estimate = {
        "civil": ("추정 — 절벽 윤곽·단차, 콘크리트 범위, 낮은 화염 통로와 난간."
                  if british else "추정 — 콘크리트 구획, 줄눈, 레일 폭과 길이. 평탄한 사막 부지를 표현."),
        "mount": ("추정 — 전시 사진에서 격자 받침 폭·높이 및 밝은 도색을 참고. "
                  "접촉 링과 발판 상세는 GLB에 맞춤. 전시 원판 제외." if british else
                  "추정 — 발사 받침의 네 다리, 상단 개구부, 강재 색과 받침 높이. 접촉 링은 GLB에 맞춤."),
        "tower_and_arm": ("추정 — 전시 사진의 마스트 높이·완만한 기울기·밝은 도색 및 상부 연결선 하나를 참고. "
                          "실물 접속 높이, 암의 경첩과 회전량 미확인." if british else
                          "추정 — 마스트 격자 폭·높이·색, 연결선 한 개와 그 높이, 경첩과 회전량."),
        "mst": ("추정 — LA-5 계열의 레일식 정비탑을 반영. LA-5B 1971년 프레임 폭·상단 폭·작업층·색·이동거리."
                if british else "추정 — 레일식 개방 격자탑 실루엣. 높이·폭·작업층·상단 형태·색·이동거리."),
        "service_cabinets": "추정 — 전원 설비 외함의 위치·색상·형상.",
    }
    L.export(path, asset=("Woomera LA-5B | Black Arrow R3 / Prospero, 1971" if british else
                          "Hammaguir Brigitte | Diamant A / Astérix, 1965"),
             references=refs, reference_dimensions_m={
                 "vehicle_glb_height_from_stage1_origin": 13.04 if british else 18.95,
                 "vehicle_nominal_first_stage_diameter": 2.0 if british else 1.4,
                 "apron_y": apron, "runtime_ground_y": ground, "mount_top_y": 0,
                 "mst_height_estimate": height, "mst_rail_gauge_estimate": 3.4 if british else 4.8,
                 "mast_top_y_estimate": 10.33 if british else 10.95,
             },
             articulation={
                 "mst": {"axis": [-1,0,0], "service_m": 0, "parked_m": travel,
                         "default_m": travel, "origin_reference": "parked rail contact center",
                         "service_offset_from_file_m": [travel,0,0]},
                 "service_arm_0": {"axis": [0,1,0], "connected_deg": 0, "retracted_deg": angle,
                                   "default_deg": 0, "pivot_gltf_m": [hinge[0], hinge[2], -hinge[1]]},
             },
             launcher_glb="launchers/hangar/" + vehicle + ".glb", ground_y_m=ground, apron_y_m=apron,
             notes="Place the launcher at attach_vehicle without rotation or offset. Nozzle tips pass into the open "
                   "ring below Y=0. Fixed mast +X. Parked tower on -X. No hide nodes. Retract the umbilical before "
                   "liftoff. Model azimuth not surveyed. Independent erection hardware is not established by the references.",
             estimates=estimate,
             supplied_reference="User attachment, lower-left Black Arrow display model; no exhibit pedestal included."
             if british else None)
def load(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.context.scene.objects) - before


def geometry(objects):
    points, faces = [], []
    for obj in sorted(objects, key=lambda item: item.name):
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        faces.extend(tuple(v + len(points) for v in triangle.vertices) for triangle in obj.data.loop_triangles)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    return points, faces


def tree(data, dz=0):
    points, faces = data
    offset = Vector((0, 0, dz))
    return BVHTree.FromPolygons([p + offset for p in points], faces, all_triangles=True)


def section(data, z):
    points, faces = data
    lines = []
    for face in faces:
        tri = [points[i] for i in face]
        cuts = [a.lerp(b, (z - a.z) / (b.z - a.z)) for a, b in zip(tri, tri[1:] + tri[:1])
                if min(a.z, b.z) <= z < max(a.z, b.z)]
        if len(cuts) == 2 and any(abs(p.x) < 8 and abs(p.y) < 5 for p in cuts):
            lines.append([[round(p.x, 4), round(p.y, 4)] for p in cuts])
    return lines


def review(site, out):
    L.reset()
    vehicle, ground, apron, service, travel, height = SITES[site]
    folder = out / site
    folder.mkdir(parents=True, exist_ok=True)
    pad_path = L.ASSETS / "ground" / (site + ".glb")
    pad = load(pad_path)
    rocket = load(L.ASSETS / "launchers/hangar" / (vehicle + ".glb"))
    root, attach, mst, arm, mount_obj, tower = (
        bpy.data.objects[k] for k in (site, "attach_vehicle", "mst", "service_arm_0", "launch_mount", "tower"))
    assert attach.parent == root and attach.matrix_world.translation.length < 1e-6
    assert arm.parent == tower and mst.parent == root
    assert abs(min(p.z for p in geometry(pad)[0]) - ground) < 1e-5
    meta = json.loads(pad_path.with_suffix(".SOURCE.json").read_text(encoding="utf8"))
    assert 5000 <= meta["triangles"] <= 12000, meta["triangles"]
    vehicle_data = geometry(rocket)
    vehicle_tree = tree(vehicle_data)
    assert abs(max(p.z for p in vehicle_data[0]) -
               meta["reference_dimensions_m"]["vehicle_glb_height_from_stage1_origin"]) < .025
    pad_data = geometry(pad)
    contact = tree(pad_data).overlap(vehicle_tree)
    # Only the mount's top plane can contact the launcher. The nozzles extend below zero.
    for i, _ in contact:
        zs = [pad_data[0][v].z for v in pad_data[1][i]]
        assert max(zs) < 1e-6 and max(zs) > -1e-6, (site, zs)
    assert contact, "No support-ring contact at vehicle datum"
    moving_tower = set(mst.children_recursive)
    apron_parts = set(bpy.data.objects["apron"].children_recursive)
    fixed_above_rails = tree(geometry(pad - moving_tower - apron_parts))
    park = mst.location.x
    for i in range(round(travel * 4) + 1):
        mst.location.x = park + i / 4
        bpy.context.view_layer.update()
        moving = tree(geometry(moving_tower))
        assert not moving.overlap(vehicle_tree), (site, "mst/rocket", i)
        assert not moving.overlap(fixed_above_rails), (site, "mst/fixed", i)
    mst.location.x = park
    arm_mesh = set(arm.children_recursive)
    angle = meta["articulation"]["service_arm_0"]["retracted_deg"]
    bpy.context.view_layer.update()
    rest = arm.matrix_world.copy()
    pivot = rest.translation
    for i in range(angle + 1):
        arm.matrix_world = (Matrix.Translation(pivot) @ Matrix.Rotation(radians(i), 4, "Z")
                            @ Matrix.Translation(-pivot) @ rest)
        bpy.context.view_layer.update()
        assert not tree(geometry(arm_mesh)).overlap(vehicle_tree), (site, "arm/vehicle", i)
    parked_data = geometry(pad)
    parked = tree(parked_data)
    for i in range(251):
        rise = .025 + i * .10
        hits = parked.overlap(tree(vehicle_data, rise))
        assert not hits, (site, "ascent", rise, [tuple(parked_data[0][v]) for v in parked_data[1][hits[0][0]]])
    arm.matrix_world = rest
    mst.location.x = service
    bpy.context.view_layer.update()
    near = geometry(pad)
    heights = [-.075, .002, .58, 2.15, 5.5, 6.94, 8.87, 9.54, 10.7, 12.15]
    if vehicle == "diamant_a":
        heights.extend((14.5, 16.45, 18.1))
    (folder / "sections.json").write_text(json.dumps({
        z: {"pad": section(near, z), "rocket": section(vehicle_data, z)} for z in heights
    }), encoding="utf8")
    mst.location.x = park
    bpy.context.view_layer.update()
    mid = (park / 2, 0, 8)
    width = 45 if vehicle == "diamant_a" else 37
    views = {
        "front": (mid, (0,-65,3), width),
        "side": ((0,0,7), (70,-19,2), 30),
        "top": (mid, (0,0,67), width),
        "oblique": (mid, (31,-57,27), width),
        "base": ((.4,0,1.0), (10,-27,7.5), 11),
    }
    if vehicle == "black_arrow":
        views["museum_angle"] = ((.9,0,4.7), (1,-45,5.7), 18.5)
    preview = L.node("runtime_terrain_preview")
    terrain = L.pbr("runtime_terrain_preview", "a98668" if vehicle == "black_arrow" else "b5a186", rough=.94)
    L.mesh(preview, terrain, [(-1800,-1800,ground-.005), (1800,-1800,ground-.005),
                              (1800,1800,ground-.005), (-1800,1800,ground-.005)], [(0,1,2,3)])
    L.render4(folder, views, pixels=680, samples=6)
    print(site, "validated", len(contact), "contact triangle pairs,", len(heights), "sections,", flush=True)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in (args[2:] or SITES):
        check_stop()
        if args:
            review(name, Path(args[1]))
        else:
            build(name)




