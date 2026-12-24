"""아틀라스 5호 함선 세 종(스패로·툰드라·오르비터) 외형 생성 스크립트.

blender -b --python scripts/blender/build_ships.py -- --out <폴더> [--ship sparrow|tundra|orbiter] [--render 1]

좌표계: 블렌더 Z 위, 기수 +Y(glTF로 내보내면 three.js -Z 기수), 단위 m, 착륙 발판 바닥 z = 0.
형태 기준은 frontend/src/scene/odyssey/shipDesigns.js(삼면도)와 같다.

앱이 찾는 이름 규칙
  Cam_Cockpit        조종사 눈 위치(빈 오브젝트). 1인칭이면 이 점이 카메라다
  Cam_Chase          3인칭 기본 카메라 위치(빈 오브젝트)
  Cockpit_*          조종석을 둘러싼 외형(캐노피 유리·틀). 1인칭에서는 숨긴다
  Gear_*             착륙 다리 묶음(빈 오브젝트). 위쪽 경첩이 원점이고, 접을 때 앱이 세로로 줄인다
  Glow_Main_*        주 엔진 노즐 발광(스로틀·부스트로 밝기 조절)
  Glow_Vtol_*        수직 이착륙 노즐 발광(착륙·이륙 때)
  Glow_Nav_L / _R    항법등(깜빡임)
  Glow_*             그 밖의 발광(워프선 등, 워프 충전 때 밝아진다)
  Exhaust_Main_* / Exhaust_Vtol_*   불꽃이 나오는 점(빈 오브젝트). 주 엔진은 뒤(-Y), 수직은 아래(-Z)
  Scanner            스캔 중 회전하는 부품(빈 오브젝트)
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv) - 1, 2)}
OUT = opt.get("out", ".")


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


# ---------------------------------------------------------------- 공통 도구
class Builder:
    def __init__(self, ship_id, palette):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.root = bpy.data.collections.new(ship_id)
        self.scene.collection.children.link(self.root)
        self.M = {}
        for key, (color, metal, rough, emit) in palette.items():
            mat = bpy.data.materials.new(f"{ship_id}_{key}")
            mat.use_nodes = True
            mat.use_backface_culling = False  # 얇은 판(날개·지느러미)이 한쪽에서 사라지지 않게 양면으로
            bsdf = mat.node_tree.nodes["Principled BSDF"]
            bsdf.inputs["Base Color"].default_value = (*srgb(color), 1)
            bsdf.inputs["Metallic"].default_value = metal
            bsdf.inputs["Roughness"].default_value = rough
            if emit:
                bsdf.inputs["Emission Color"].default_value = (*srgb(color), 1)
                bsdf.inputs["Emission Strength"].default_value = emit
            self.M[key] = mat

    def link(self, obj, mat=None, parent=None):
        self.root.objects.link(obj)
        if mat:
            obj.data.materials.append(self.M[mat] if isinstance(mat, str) else mat)
        if parent:
            obj.parent = parent
        return obj

    def empty(self, name, loc, parent=None, size=0.3):
        obj = bpy.data.objects.new(name, None)
        obj.empty_display_size = size
        obj.location = loc
        self.root.objects.link(obj)
        if parent:
            obj.parent = parent
            obj.location = Vector(loc) - parent.location
        return obj

    def mesh(self, name, verts, faces, mat, smooth=False, parent=None, split=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata([Vector(v) for v in verts], [], faces)
        me.validate()
        me.update()
        for poly in me.polygons:
            poly.use_smooth = smooth
        obj = self.link(bpy.data.objects.new(name, me), mat)
        if split:
            mod = obj.modifiers.new("Split", "EDGE_SPLIT")
            mod.split_angle = math.radians(split)
        if parent:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_basis.inverted()
        return obj

    def bevel(self, obj, width=0.03, segments=2):
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = width
        mod.segments = segments
        mod.limit_method = "ANGLE"
        return obj

    # 축 정렬 상자(회전 행렬 선택)
    def box(self, name, center, size, mat, rot=None, bevel=0.03, parent=None):
        sx, sy, sz = (s / 2 for s in size)
        verts = [(x, y, z) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        obj = self.mesh(name, verts, faces, mat)
        m = Matrix.Translation(center)
        if rot:
            m = m @ rot
        obj.matrix_world = m
        if bevel:
            self.bevel(obj, min(bevel, min(size) * 0.3))
        if parent:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_basis.inverted()
        return obj

    # 단면을 이어 만든 몸체. sections = [(y, cx, cz, rx, rz, 지수)], 지수 2 = 타원, 클수록 각진 사각
    def loft(self, name, sections, mat, n=40, cap=True, smooth=True, axis="y", parent=None, split=50):
        verts, faces = [], []
        for (t, ca, cb, ra, rb, p) in sections:
            for k in range(n):
                a = 2 * math.pi * k / n
                ca_, sa_ = math.cos(a), math.sin(a)
                u = ra * math.copysign(abs(ca_) ** (2 / p), ca_)
                v = rb * math.copysign(abs(sa_) ** (2 / p), sa_)
                if axis == "y":
                    verts.append((ca + u, t, cb + v))
                elif axis == "z":
                    verts.append((ca + u, cb + v, t))
                else:
                    verts.append((t, ca + u, cb + v))
        rings = len(sections)
        for r in range(rings - 1):
            for k in range(n):
                a, b = r * n + k, r * n + (k + 1) % n
                faces.append((a, b, b + n, a + n))
        if cap:
            faces.append(tuple(range(n))[::-1])
            faces.append(tuple((rings - 1) * n + k for k in range(n)))
        obj = self.mesh(name, verts, faces, mat, smooth=smooth, split=split)
        # 축 방향에 따라 면이 안쪽을 보면 뒤집는다
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        if parent:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_basis.inverted()
        return obj

    def tube(self, name, a, b, r1, r2, mat, n=32, p=2, parent=None, cap=True):
        """a→b 원통(a 쪽 반지름 r1, b 쪽 r2)."""
        a, b = Vector(a), Vector(b)
        length = (b - a).length
        obj = self.loft(name, [(0, 0, 0, r1, r1, p), (length, 0, 0, r2, r2, p)], mat, n=n, axis="z", cap=cap)
        quat = (b - a).normalized().to_track_quat("Z", "Y")
        obj.matrix_world = Matrix.Translation(a) @ quat.to_matrix().to_4x4()
        if parent:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_basis.inverted()
        return obj

    def disc(self, name, center, radius, normal, mat, n=40, parent=None):
        verts = [(radius * math.cos(2 * math.pi * k / n), radius * math.sin(2 * math.pi * k / n), 0) for k in range(n)]
        obj = self.mesh(name, verts, [tuple(range(n))], mat)
        quat = Vector(normal).normalized().to_track_quat("Z", "Y")
        obj.matrix_world = Matrix.Translation(center) @ quat.to_matrix().to_4x4()
        if parent:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_basis.inverted()
        return obj

    def ring(self, name, center, r_out, r_in, normal, mat, n=48, depth=0.04):
        """노즐 테두리 같은 납작한 고리."""
        verts, faces = [], []
        for z in (0, depth):
            for r in (r_out, r_in):
                for k in range(n):
                    a = 2 * math.pi * k / n
                    verts.append((r * math.cos(a), r * math.sin(a), z))
        def idx(layer, inner, k):
            return layer * 2 * n + inner * n + k % n
        for k in range(n):
            faces.append((idx(0, 0, k), idx(0, 0, k + 1), idx(0, 1, k + 1), idx(0, 1, k)))
            faces.append((idx(1, 0, k), idx(1, 1, k), idx(1, 1, k + 1), idx(1, 0, k + 1)))
            faces.append((idx(0, 0, k), idx(1, 0, k), idx(1, 0, k + 1), idx(0, 0, k + 1)))
            faces.append((idx(0, 1, k), idx(0, 1, k + 1), idx(1, 1, k + 1), idx(1, 1, k)))
        obj = self.mesh(name, verts, faces, mat, smooth=True, split=60)
        quat = Vector(normal).normalized().to_track_quat("Z", "Y")
        obj.matrix_world = Matrix.Translation(center) @ quat.to_matrix().to_4x4()
        return obj

    def plate(self, name, outline, z_top, thickness, mat, bevel=0.04):
        """XY 평면 다각형을 두께만큼 세운 판(날개·지느러미)."""
        n = len(outline)
        verts = [(x, y, z_top) for x, y in outline] + [(x, y, z_top - thickness) for x, y in outline]
        faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
        faces += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        obj = self.mesh(name, verts, faces, mat)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        if bevel:
            self.bevel(obj, bevel)
        return obj

    def text(self, name, body, matrix, size, mat):
        curve = bpy.data.curves.new(name, "FONT")
        curve.body = body
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        curve.size = size
        curve.extrude = 0.004
        obj = bpy.data.objects.new(name, curve)
        self.root.objects.link(obj)
        obj.matrix_world = matrix
        bpy.context.view_layer.objects.active = obj
        for o in bpy.context.view_layer.objects:
            o.select_set(o == obj)
        bpy.ops.object.convert(target="MESH")
        obj = bpy.context.view_layer.objects.active
        obj.data.materials.clear()
        obj.data.materials.append(self.M[mat])
        return obj

    def mirror(self, obj):
        """X 대칭 사본. 이름의 _R을 _L로 바꾼다."""
        mod = obj.modifiers.new("Mirror", "MIRROR")
        mod.use_axis[0] = True
        mod.mirror_object = None
        return obj

    # 노즐: 바깥 깔때기 + 안쪽 원뿔 + 발광 원판 + 테두리 고리. 방향 dir은 불꽃이 나가는 쪽
    def nozzle(self, tag, center, radius, direction, depth=0.6):
        c, d = Vector(center), Vector(direction).normalized()
        self.tube(f"Nozzle_{tag}", c - d * depth * 0.2, c + d * depth, radius * 0.86, radius, "metal", cap=False)
        self.tube(f"NozzleIn_{tag}", c - d * depth * 0.1, c + d * depth * 0.55, radius * 0.8, radius * 0.25, "dark")
        self.ring(f"NozzleRim_{tag}", c + d * depth, radius * 1.06, radius * 0.9, d, "metal")
        glow = self.disc(f"Glow_{tag}", c + d * depth * 0.5, radius * 0.78, d, "glow")
        ex = self.empty(f"Exhaust_{tag}", c + d * depth)
        return glow, ex

    # 착륙 다리: 경첩(빈 오브젝트) 아래로 지주·피스톤·발판
    def gear(self, tag, hinge, length, foot=0.9, strut=0.16):
        root = self.empty(f"Gear_{tag}", hinge, size=0.4)
        h = Vector(hinge)
        bottom = h - Vector((0, 0, length))
        parts = [
            self.tube(f"GearStrut_{tag}", h, h - Vector((0, 0, length * 0.55)), strut, strut * 0.92, "metal"),
            self.tube(f"GearPiston_{tag}", h - Vector((0, 0, length * 0.5)), bottom + Vector((0, 0, 0.12)), strut * 0.62, strut * 0.62, "chrome"),
            self.tube(f"GearRod_{tag}", h + Vector((strut * 1.6, 0, -0.1)), h + Vector((strut * 1.2, 0, -length * 0.75)), strut * 0.28, strut * 0.28, "chrome"),
            self.box(f"GearCollar_{tag}", h - Vector((0, 0, length * 0.55)), (strut * 2.6, strut * 2.6, 0.12), "accent", bevel=0.02),
            self.box(f"GearFoot_{tag}", bottom + Vector((0, 0, 0.07)), (foot, foot * 1.15, 0.14), "dark", bevel=0.04),
            self.box(f"GearFootStripe_{tag}", bottom + Vector((0, foot * 0.5, 0.11)), (foot * 0.9, 0.06, 0.08), "accent", bevel=0.0),
            self.box(f"GearHinge_{tag}", h, (strut * 3, strut * 3.2, strut * 2.2), "dark", bevel=0.03),
        ]
        for part in parts:
            part.parent = root
            part.matrix_parent_inverse = root.matrix_basis.inverted()
        return root


def finish(b, ship_id, eye, chase, render=False):
    b.empty("Cam_Cockpit", eye, size=0.2)
    b.empty("Cam_Chase", chase, size=0.5)
    bpy.context.view_layer.update()
    out = f"{OUT}/{ship_id}"
    bpy.ops.wm.save_as_mainfile(filepath=f"{out}.blend")
    bpy.ops.export_scene.gltf(filepath=f"{out}.glb", export_format="GLB", use_selection=False,
                              export_cameras=False, export_lights=False, export_apply=True, export_extras=True)
    if render:
        scene = b.scene
        world = bpy.data.worlds.new("Hangar")
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs["Color"].default_value = (*srgb("#1a2230"), 1)
        world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
        scene.world = world
        sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
        sun.data.energy = 3.5
        sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
        scene.collection.objects.link(sun)
        fill = bpy.data.objects.new("Fill", bpy.data.lights.new("Fill", "SUN"))
        fill.data.energy = 0.8
        fill.data.color = srgb("#ff9a4a")
        fill.rotation_euler = (math.radians(120), 0, math.radians(150))
        scene.collection.objects.link(fill)
        cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
        cam.data.lens = 50
        scene.collection.objects.link(cam)
        scene.camera = cam
        scene.render.engine = "BLENDER_EEVEE"
        scene.render.resolution_x, scene.render.resolution_y = 1280, 720
        scene.view_settings.view_transform = "AgX"
        pts = [o.matrix_world @ Vector(c) for o in b.root.objects if o.type == "MESH" for c in o.bound_box]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        size = (hi - lo).length * 0.5
        target = (hi + lo) / 2
        for label, (yaw, pitch, dist) in {"front34": (35, 18, 2.2), "rear34": (205, 16, 2.2), "side": (90, 2, 2.4), "top": (0, 85, 2.6)}.items():
            r = size * dist
            yaw_r, pitch_r = math.radians(yaw), math.radians(pitch)
            cam.location = target + Vector((math.sin(yaw_r) * math.cos(pitch_r) * r, math.cos(yaw_r) * math.cos(pitch_r) * r, math.sin(pitch_r) * r))
            cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = f"{out}-{label}.png"
            bpy.ops.render.render(write_still=True)
    print("SHIP_DONE", ship_id, len(b.root.objects))


COMMON = {
    "metal": ("#8b96a1", 0.85, 0.32, 0),
    "chrome": ("#c9d1d9", 1.0, 0.15, 0),
    "glass": ("#0b2633", 0.2, 0.05, 0),
    "navR": ("#ff3b3b", 0, 0.4, 6),
    "navG": ("#3bff6e", 0, 0.4, 6),
    "decal": ("#e8ecef", 0, 0.5, 0),
}


# ---------------------------------------------------------------- 1. 스패로 (파이터)
def build_sparrow(render):
    b = Builder("sparrow", {**COMMON,
        "hull": ("#3a434d", 0.55, 0.42, 0), "hull2": ("#2f373f", 0.5, 0.5, 0), "dark": ("#1c2127", 0.4, 0.55, 0),
        "accent": ("#e8662a", 0.2, 0.45, 0), "glow": ("#7fd8ff", 0, 0.3, 8), "glow2": ("#7fd8ff", 0, 0.3, 3)})
    EYE = (0, 2.2, 3.05)
    # 동체: 꼬리에서 바늘 기수까지. 조종석 부분은 눈보다 낮다
    b.loft("Hull", [
        (-5.6, 0, 2.05, 0.75, 0.62, 2.6), (-4.4, 0, 2.1, 0.95, 0.78, 2.6), (-1.5, 0, 2.1, 1.0, 0.82, 2.4),
        (1.2, 0, 2.05, 0.92, 0.72, 2.3), (3.4, 0, 2.05, 0.66, 0.5, 2.2), (6.0, 0, 2.05, 0.34, 0.28, 2.0),
        (7.9, 0, 2.08, 0.06, 0.06, 2.0)], "hull")
    b.loft("NoseTip", [(7.4, 0, 2.08, 0.15, 0.13, 2), (8.6, 0, 2.1, 0.01, 0.01, 2)], "accent")
    b.loft("NoseStripe", [(5.2, 0, 2.05, 0.43, 0.36, 2.1), (5.5, 0, 2.05, 0.41, 0.34, 2.1)], "accent")
    # 등뼈와 조종석 뒤 혹
    b.loft("Spine", [(-5.2, 0, 2.6, 0.32, 0.18, 3), (-1.0, 0, 2.78, 0.45, 0.25, 3), (0.9, 0, 2.86, 0.52, 0.28, 3)], "hull2")
    # 조종석: 캐노피 유리와 틀(1인칭에서 숨김)
    b.loft("Cockpit_Tub", [(0.5, 0, 2.6, 0.82, 0.32, 2.6), (2.2, 0, 2.62, 0.8, 0.32, 2.6), (3.6, 0, 2.45, 0.55, 0.25, 2.4)], "hull")
    b.loft("Cockpit_Canopy", [(0.6, 0, 2.95, 0.55, 0.32, 2), (1.3, 0, 3.1, 0.7, 0.52, 2), (2.6, 0, 3.05, 0.68, 0.5, 2),
                              (3.6, 0, 2.8, 0.42, 0.28, 2), (4.1, 0, 2.62, 0.08, 0.06, 2)], "glass")
    for i, y in enumerate((1.25, 2.55)):
        b.loft(f"Cockpit_Frame{i}", [(y - 0.06, 0, 2.98, 0.72, 0.54, 2), (y + 0.06, 0, 2.98, 0.72, 0.54, 2)], "dark", cap=False)
    # 전진익: 뿌리는 뒤, 끝은 앞으로 꺾인다
    wing = [(0.75, -1.4), (4.1, 0.2), (4.6, 0.9), (4.4, 1.5), (0.75, 0.7)]
    for side in (1, -1):
        pts = [(x * side, y) for x, y in wing]
        if side < 0:
            pts = pts[::-1]
        b.plate(f"Wing_{'R' if side > 0 else 'L'}", pts, 1.98, 0.16, "hull", 0.03)
        b.plate(f"WingTip_{'R' if side > 0 else 'L'}", [(4.1 * side, 0.2), (4.6 * side, 0.9), (4.4 * side, 1.5), (3.9 * side, 0.95)][:: side], 2.0, 0.18, "accent", 0.02)
        b.box(f"WingFlap_{'R' if side > 0 else 'L'}", (2.4 * side, -0.55, 1.9), (2.4, 0.5, 0.06), "dark", rot=Matrix.Rotation(math.radians(-25 * side), 4, "Z"), bevel=0.01)
        b.box(f"Glow_Nav_{'R' if side > 0 else 'L'}", (4.55 * side, 1.3, 1.95), (0.14, 0.24, 0.1), "navG" if side > 0 else "navR", bevel=0.02)
        # 꼬리 지느러미: 뒤로 젖히고 바깥으로 기운다
        fin = b.plate(f"Fin_{'R' if side > 0 else 'L'}", [(-5.4, 0), (-3.4, 0), (-4.6, 2.5), (-5.6, 2.6)], 0.08, 0.16, "hull", 0.02)
        fin.matrix_world = Matrix.Translation((0.85 * side, 0, 2.6)) @ Matrix.Rotation(math.radians(-12 * side), 4, "Y") @ Matrix.Rotation(math.radians(90), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
        fin_tip = b.plate(f"FinTip_{'R' if side > 0 else 'L'}", [(-4.75, 2.3), (-4.45, 2.3), (-4.6, 2.5), (-5.6, 2.6), (-5.55, 2.35)], 0.09, 0.18, "accent", 0.0)
        fin_tip.matrix_world = fin.matrix_world.copy()
        # 엔진 나셀
        x = 1.15 * side
        b.loft(f"Engine_{'R' if side > 0 else 'L'}", [(-6.5, x, 2.0, 0.58, 0.58, 2), (-5.5, x, 2.0, 0.62, 0.62, 2), (-3.2, x, 2.0, 0.6, 0.6, 2), (-2.2, x, 2.0, 0.42, 0.45, 2)], "dark")
        for k, y in enumerate((-5.8, -4.6, -3.6)):
            b.loft(f"EngineBand_{'R' if side > 0 else 'L'}{k}", [(y - 0.05, x, 2.0, 0.64, 0.64, 2), (y + 0.05, x, 2.0, 0.64, 0.64, 2)], "accent" if k == 0 else "metal")
        b.box(f"Intake_{'R' if side > 0 else 'L'}", (x, -2.0, 2.05), (0.7, 0.4, 0.7), "dark", bevel=0.08)
        b.nozzle(f"Main_{'R' if side > 0 else 'L'}", (x, -6.5, 2.0), 0.5, (0, -1, 0), 0.55)
    # 워프선: 등을 따라 꼬리까지
    b.loft("Glow_WarpLine", [(-5.0, 0, 2.79, 0.04, 0.02, 2), (0.6, 0, 3.15, 0.04, 0.02, 2)], "glow2", n=8)
    # 스캐너와 안테나
    scanner = b.empty("Scanner", (0, -2.6, 3.05))
    b.tube("ScannerBase", (0, -2.6, 2.75), (0, -2.6, 3.0), 0.16, 0.12, "metal", parent=scanner)
    dish = b.loft("ScannerDish", [(3.0, 0, -2.6, 0.05, 0.05, 2), (3.18, 0, -2.6, 0.42, 0.42, 2)], "metal", axis="z", cap=True)
    dish.parent = scanner
    dish.matrix_parent_inverse = scanner.matrix_basis.inverted()
    b.tube("Antenna", (0.3, -4.2, 2.8), (0.3, -4.2, 3.6), 0.03, 0.02, "chrome")
    # 착륙 다리 3개
    b.gear("Front", (0, 4.0, 1.5), 1.45, 0.65, 0.11)
    b.gear("RearR", (1.3, -3.0, 1.5), 1.45, 0.75, 0.13)
    b.gear("RearL", (-1.3, -3.0, 1.5), 1.45, 0.75, 0.13)
    # 표기
    for side in (1, -1):
        rot = Matrix.Rotation(math.radians(90 * side), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
        b.text(f"Decal_Name_{side}", "ATLAS V", Matrix.Translation((0.96 * side, -0.8, 2.15)) @ rot, 0.32, "decal")
        b.text(f"Decal_Num_{side}", "AV-05", Matrix.Translation((0.9 * side, -4.8, 2.3)) @ rot, 0.22, "accent")
    finish(b, "sparrow", EYE, (0, -22, 7), render)


# ---------------------------------------------------------------- 2. 툰드라 (운반선)
def build_tundra(render):
    b = Builder("tundra", {**COMMON,
        "hull": ("#8a6a32", 0.45, 0.5, 0), "hull2": ("#7a5d2b", 0.45, 0.55, 0), "dark": ("#3f3118", 0.35, 0.6, 0),
        "accent": ("#e8662a", 0.2, 0.45, 0), "glow": ("#fac775", 0, 0.3, 8), "glow2": ("#fac775", 0, 0.3, 3),
        "stripe": ("#1c1c1c", 0.2, 0.6, 0)})
    EYE = (0, 9.6, 3.35)
    # 판 모양 선체: 각진 단면을 길게
    b.loft("Hull", [(-9.2, 0, 2.6, 3.7, 0.9, 6), (-8.6, 0, 2.6, 4.0, 1.0, 7), (6.8, 0, 2.6, 4.0, 1.0, 7), (8.2, 0, 2.55, 3.6, 0.92, 6)], "hull", split=35)
    # 조종실 블록(기수): 위로 솟고 앞은 비스듬히 깎였다
    b.loft("Cockpit_Block", [(8.0, 0, 2.8, 2.6, 1.15, 5), (9.4, 0, 2.95, 2.5, 1.05, 5), (10.6, 0, 2.85, 2.0, 0.85, 4), (11.1, 0, 2.6, 1.4, 0.5, 3)], "hull2", split=35)
    b.box("Cockpit_Window", (0, 10.75, 3.25), (2.8, 0.1, 0.62), "glass", rot=Matrix.Rotation(math.radians(-38), 4, "X"), bevel=0.02)
    for x in (-0.95, 0, 0.95):
        b.box(f"Cockpit_Mullion{int(x * 10)}", (x, 10.78, 3.26), (0.08, 0.14, 0.66), "dark", rot=Matrix.Rotation(math.radians(-38), 4, "X"), bevel=0.0)
    b.box("ChinPlate", (0, 10.4, 1.95), (3.6, 1.4, 0.4), "dark", rot=Matrix.Rotation(math.radians(20), 4, "X"))
    # 옆 레일·위 손잡이·화물 해치
    for side in (1, -1):
        s = "R" if side > 0 else "L"
        b.box(f"Rail_{s}", (4.15 * side, 0, 2.6), (0.35, 15.5, 0.55), "dark", bevel=0.05)
        for y in (-5.5, 4.5):
            b.tube(f"HandleA_{s}{y}", (2.8 * side, y - 0.9, 3.55), (2.8 * side, y - 0.9, 4.0), 0.07, 0.07, "dark")
            b.tube(f"HandleB_{s}{y}", (2.8 * side, y + 0.9, 3.55), (2.8 * side, y + 0.9, 4.0), 0.07, 0.07, "dark")
            b.tube(f"HandleC_{s}{y}", (2.8 * side, y - 0.95, 4.0), (2.8 * side, y + 0.95, 4.0), 0.07, 0.07, "dark")
        for k in range(6):
            b.box(f"Hazard_{s}{k}", (4.02 * side, 7.2 + k * 0.35, 2.6), (0.08, 0.16, 0.8), "stripe", rot=Matrix.Rotation(math.radians(30), 4, "X"), bevel=0)
        b.box(f"Glow_Nav_{s}", (4.38 * side, 6.9, 2.6), (0.12, 0.3, 0.16), "navG" if side > 0 else "navR", bevel=0.02)
    b.box("Hatch", (0, -1.5, 3.57), (5.0, 8.0, 0.1), "hull2", bevel=0.04)
    for y in (-5.2, -1.5, 2.2):
        b.box(f"HatchSeam{y}", (0, y, 3.63), (5.1, 0.06, 0.04), "dark", bevel=0)
    b.box("Band", (0, 6.6, 2.6), (8.12, 0.5, 2.06), "accent", bevel=0.03)
    # 수직 이착륙 포드 3개(아래)
    for tag, (x, y) in {"Vtol_F": (0, 5.0), "Vtol_R": (2.6, -4.0), "Vtol_L": (-2.6, -4.0)}.items():
        b.loft(f"Pod_{tag}", [(1.65, x, y, 1.0, 1.0, 2), (1.2, x, y, 1.05, 1.05, 2), (0.95, x, y, 0.92, 0.92, 2)], "dark", axis="z")
        b.loft(f"PodBand_{tag}", [(1.35, x, y, 1.08, 1.08, 2), (1.45, x, y, 1.08, 1.08, 2)], "accent", axis="z")
        b.nozzle(tag, (x, y, 1.0), 0.72, (0, 0, -1), 0.3)
    # 순항 노즐 2기(뒤)
    for side in (1, -1):
        s = "R" if side > 0 else "L"
        b.loft(f"Engine_{s}", [(-10.2, 2.4 * side, 2.6, 0.75, 0.75, 2), (-9.0, 2.4 * side, 2.6, 0.82, 0.82, 2)], "dark", axis="y")
        b.nozzle(f"Main_{s}", (2.4 * side, -10.2, 2.6), 0.6, (0, -1, 0), 0.45)
    b.loft("Glow_WarpLine", [(-8.6, 0, 3.66, 0.05, 0.02, 2), (5.5, 0, 3.66, 0.05, 0.02, 2)], "glow2", n=8)
    scanner = b.empty("Scanner", (2.2, -7.2, 3.9))
    b.tube("ScannerMast", (2.2, -7.2, 3.6), (2.2, -7.2, 3.95), 0.14, 0.1, "metal", parent=scanner)
    dish = b.loft("ScannerDish", [(3.95, 2.2, -7.2, 0.06, 0.06, 2), (4.15, 2.2, -7.2, 0.6, 0.6, 2)], "metal", axis="z")
    dish.parent = scanner
    dish.matrix_parent_inverse = scanner.matrix_basis.inverted()
    b.tube("Antenna", (-2.4, -7.2, 3.6), (-2.4, -7.2, 4.9), 0.04, 0.025, "chrome")
    # 착륙 다리 4개
    for tag, (x, y) in {"FR": (3.3, 6.0), "FL": (-3.3, 6.0), "RR": (3.3, -6.0), "RL": (-3.3, -6.0)}.items():
        b.gear(tag, (x, y, 1.62), 1.62, 1.3, 0.2)
    for side in (1, -1):
        rot = Matrix.Rotation(math.radians(90 * side), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
        b.text(f"Decal_Name_{side}", "ATLAS V", Matrix.Translation((4.33 * side, -2.5, 2.6)) @ rot, 0.42, "decal")
        b.text(f"Decal_Num_{side}", "AV-05 · CARGO", Matrix.Translation((4.33 * side, 2.8, 2.6)) @ rot, 0.26, "accent")
    finish(b, "tundra", EYE, (0, -30, 9), render)


# ---------------------------------------------------------------- 3. 오르비터 (탐사선)
def build_orbiter(render):
    b = Builder("orbiter", {**COMMON,
        "hull": ("#24484a", 0.5, 0.45, 0), "hull2": ("#2e5557", 0.5, 0.45, 0), "dark": ("#13272a", 0.4, 0.55, 0),
        "accent": ("#e8662a", 0.2, 0.45, 0), "glow": ("#5dcaa5", 0, 0.3, 8), "glow2": ("#9fe1cb", 0, 0.3, 4)})
    EYE = (0, 5.3, 4.75)
    # 엔진 다발 2×2
    for (x, z) in ((1.6, 2.6), (-1.6, 2.6), (1.6, 5.4), (-1.6, 5.4)):
        tag = f"{'R' if x > 0 else 'L'}{'Lo' if z < 4 else 'Hi'}"
        b.loft(f"Engine_{tag}", [(-7.5, x, z, 1.22, 1.22, 2), (-6.8, x, z, 1.3, 1.3, 2), (0.6, x, z, 1.3, 1.3, 2), (1.5, x, z, 1.0, 1.0, 2)], "hull")
        for k, y in enumerate((-6.0, -3.0, 0.0)):
            b.loft(f"EngineBand_{tag}{k}", [(y - 0.2, x, z, 1.36, 1.36, 2), (y + 0.2, x, z, 1.36, 1.36, 2)], "accent" if k == 2 else "dark")
        # 패널 덮개
        b.box(f"EnginePanel_{tag}", (x * 1.55, -3.6, z), (0.18, 2.2, 0.9), "hull2", bevel=0.04)
        b.nozzle(f"Main_{tag}", (x, -7.5, z), 1.05, (0, -1, 0), 0.75)
    # 가운데 코어와 격벽
    b.box("Bulkhead", (0, 1.0, 4.0), (4.6, 1.2, 4.6), "dark", bevel=0.12)
    b.box("Glow_Core", (0, -4.0, 4.0), (0.9, 5.0, 0.9), "glow2", bevel=0.05)
    for k in range(5):
        b.box(f"CoreClamp{k}", (0, -6.0 + k * 1.0, 4.0), (1.2, 0.15, 1.2), "metal", bevel=0.02)
    # 목과 조종 캡슐
    b.loft("Neck", [(1.4, 0, 4.1, 0.95, 0.95, 2.4), (3.2, 0, 4.15, 0.8, 0.8, 2.4)], "dark")
    b.loft("Cockpit_Capsule", [(2.6, 0, 4.2, 1.3, 1.25, 2.2), (3.4, 0, 4.2, 1.7, 1.6, 2.2), (5.0, 0, 4.25, 1.75, 1.6, 2.2),
                               (6.6, 0, 4.15, 1.25, 1.15, 2.1), (7.6, 0, 4.0, 0.3, 0.3, 2)], "hull2")
    b.loft("Cockpit_Canopy", [(3.9, 0, 4.95, 0.95, 0.6, 2), (4.8, 0, 5.2, 1.12, 0.78, 2), (6.0, 0, 5.0, 1.0, 0.65, 2), (6.8, 0, 4.6, 0.5, 0.3, 2)], "glass")
    b.loft("Cockpit_Visor", [(6.85, 0, 4.2, 0.9, 0.12, 4), (7.2, 0, 4.15, 0.7, 0.1, 4)], "accent")
    b.loft("NoseTip", [(7.5, 0, 4.0, 0.32, 0.32, 2), (8.3, 0, 4.0, 0.02, 0.02, 2)], "accent")
    # 보조 날개
    for side in (1, -1):
        s = "R" if side > 0 else "L"
        wing = b.plate(f"Wing_{s}", [(0, 0.3), (2.7, -0.2), (2.7, -2.4), (0, -2.8)][:: side], 0.1, 0.2, "dark", 0.03)
        wing.matrix_world = Matrix.Translation((2.7 * side, 2.0, 4.0)) @ Matrix.Rotation(math.radians(20 * side), 4, "Y")
        if side < 0:
            wing.matrix_world = Matrix.Translation((-2.7, 2.0, 4.0)) @ Matrix.Rotation(math.radians(-20), 4, "Y") @ Matrix.Scale(-1, 4, (1, 0, 0))
        tip = b.box(f"WingTip_{s}", (5.15 * side, 0.9, 4.95), (0.4, 2.4, 0.26), "accent", rot=Matrix.Rotation(math.radians(20 * side), 4, "Y"), bevel=0.04)
        b.box(f"Glow_Nav_{s}", (5.42 * side, 1.9, 5.05), (0.12, 0.24, 0.12), "navG" if side > 0 else "navR", bevel=0.02)
    # 등: 안테나·스캐너
    b.tube("AntennaMast", (0, -2.0, 6.7), (0, -2.0, 8.6), 0.06, 0.04, "chrome")
    b.loft("AntennaBall", [(8.45, 0, -2.0, 0.01, 0.01, 2), (8.65, 0, -2.0, 0.2, 0.2, 2), (8.85, 0, -2.0, 0.01, 0.01, 2)], "accent", axis="z")
    scanner = b.empty("Scanner", (0, -5.0, 6.95))
    b.tube("ScannerMast", (0, -5.0, 6.7), (0, -5.0, 6.95), 0.16, 0.12, "metal", parent=scanner)
    dish = b.loft("ScannerDish", [(6.95, 0, -5.0, 0.06, 0.06, 2), (7.15, 0, -5.0, 0.62, 0.62, 2)], "metal", axis="z")
    dish.parent = scanner
    dish.matrix_parent_inverse = scanner.matrix_basis.inverted()
    b.loft("Glow_WarpLine", [(-6.5, 0, 6.78, 0.06, 0.03, 2), (0.4, 0, 6.78, 0.06, 0.03, 2)], "glow2", n=8)
    # 착륙 다리 3개
    b.gear("Front", (0, 4.4, 2.75), 2.75, 1.1, 0.16)
    b.gear("RearR", (1.6, -5.0, 1.35), 1.35, 1.1, 0.2)
    b.gear("RearL", (-1.6, -5.0, 1.35), 1.35, 1.1, 0.2)
    for side in (1, -1):
        rot = Matrix.Rotation(math.radians(90 * side), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
        b.text(f"Decal_Name_{side}", "ATLAS V", Matrix.Translation((2.93 * side, -3.4, 5.4)) @ rot, 0.45, "decal")
        b.text(f"Decal_Num_{side}", "AV-05", Matrix.Translation((2.93 * side, -3.4, 2.6)) @ rot, 0.32, "accent")
    finish(b, "orbiter", EYE, (0, -28, 10), render)


SHIPS = {"sparrow": build_sparrow, "tundra": build_tundra, "orbiter": build_orbiter}
wanted = [opt["ship"]] if "ship" in opt else list(SHIPS)
for ship in wanted:
    SHIPS[ship](opt.get("render") == "1")
