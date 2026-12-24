"""Atlas V 조종석 생성 스크립트.

blender -b --python scripts/blender/build_atlas_v.py -- --blend <out.blend> [--render <out.png>] [--glb <out.glb>]

좌표계: 블렌더 Z 위, 조종사 눈은 원점, 정면은 +Y (glTF로 내보내면 three.js의 -Z 정면이 된다).
앱이 찾는 이름 규칙
  Screen_Info / Screen_Speed / Screen_Destination / Screen_Range / Screen_Music : 화면 평면 (UV 0~1, 조종사 기준 정방향)
  Screen_GaugeL / Screen_GaugeR : 팔각 디지털 계기 (왼쪽 스로틀, 오른쪽 부스터)
  Screen_Top  : 룸미러 위치의 기체명 표시판. "ATLAS V" 글자는 모델에 포함된 발광 메시다
  Holo_Anchor : 홀로그램 구 중심 (빈 오브젝트)
  Glow_*      : 앱에서 밝기를 조절하는 발광 부품
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv) - 1, 2)}

EYE = Vector((0, 0, 0))
FOV_DEG = 65

# ---------------------------------------------------------------- 초기화
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
root = bpy.data.collections.new("AtlasV")
scene.collection.children.link(root)


def material(name, color, metallic=0.0, roughness=0.5, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


M = {
    "hull": material("Hull", srgb("#222c3e"), 0.55, 0.42),
    "hull_dark": material("HullDark", srgb("#121824"), 0.4, 0.55),
    "frame": material("Frame", srgb("#0e131c"), 0.6, 0.35),
    "edge": material("Edge", srgb("#45556f"), 0.8, 0.3),
    "bezel": material("Bezel", srgb("#0b0f17"), 0.3, 0.6),
    "screen": material("Screen", srgb("#061420"), 0.0, 0.25, srgb("#0d2233"), 1.0),
    "screen_center": material("ScreenCenter", srgb("#0a0f18"), 0.0, 0.25, srgb("#140c08"), 1.0),
    "orange": material("GlowOrange", srgb("#ff9a4a"), 0.0, 0.4, srgb("#ff8a3a"), 3.0),
    "red": material("GlowRed", srgb("#ff4a2a"), 0.0, 0.4, srgb("#ff4a2a"), 5.0),
    "rim_red": material("RimRed", srgb("#c94a2a"), 0.0, 0.4, srgb("#c94a2a"), 2.5),
    "rim_violet": material("RimViolet", srgb("#7a52c9"), 0.0, 0.4, srgb("#7a52c9"), 2.5),
    "arch_glow": material("GlowArch", srgb("#bfefff"), 0.0, 0.3, srgb("#9fe6f7"), 4.0),
    "vent": material("VentGlow", srgb("#1a0a06"), 0.0, 0.6, srgb("#ff4a2a"), 0.25),
}


def link(obj, mat=None):
    root.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def mesh_from(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector(v) for v in verts], [], faces)
    me.update()
    return link(bpy.data.objects.new(name, me), mat)


def bevel(obj, width=0.004, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    return obj


def box(name, size, mat, matrix=Matrix.Identity(4)):
    sx, sy, sz = (s / 2 for s in size)
    verts = [(x, y, z) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    obj = mesh_from(name, verts, faces, mat)
    obj.matrix_world = matrix
    return obj


def beam(name, a, b, width, depth, mat, up=Vector((0, 0, 1))):
    """a→b 방향으로 뻗은 사각 단면 기둥. width는 화면 쪽 폭, depth는 시선 방향 두께."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(up)
    if side.length < 1e-4:
        side = axis.cross(Vector((0, 1, 0)))
    side.normalize()
    normal = side.cross(axis).normalized()
    rot = Matrix((side, axis, normal)).transposed().to_4x4()
    mid = (a + b) / 2
    return box(name, (width, (b - a).length, depth), mat, Matrix.Translation(mid) @ rot)


def polyline(prefix, points, width, depth, mat, up=Vector((0, 0, 1))):
    for i in range(len(points) - 1):
        a, b = Vector(points[i]), Vector(points[i + 1])
        ext = (b - a).normalized() * width * 0.5
        bevel(beam(f"{prefix}_{i}", a - ext, b + ext, width, depth, mat, up), 0.003)


def facing(center, tilt_deg=0.0):
    """원점(눈)을 바라보는 회전 행렬. 로컬 +Z가 눈 방향, +Y가 위."""
    c = Vector(center)
    quat = (EYE - c).to_track_quat("Z", "Y")
    m = quat.to_matrix().to_4x4()
    return Matrix.Translation(c) @ m @ Matrix.Rotation(math.radians(tilt_deg), 4, "X")


def plane(name, w, h, mat, matrix):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in ((-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0))]
    face = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new("UVMap")
    for loop, coord in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = coord
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me), mat)
    obj.matrix_world = matrix
    return obj


def disc(name, radius, segments, mat, matrix):
    """조종사를 향한 다각형 화면. UV는 외접 사각형 기준 0~1."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((radius * math.cos(2 * math.pi * k / segments + math.pi / segments),
                        radius * math.sin(2 * math.pi * k / segments + math.pi / segments), 0)) for k in range(segments)]
    face = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new("UVMap")
    for loop in face.loops:
        loop[uv].uv = (loop.vert.co.x / (2 * radius) + 0.5, loop.vert.co.y / (2 * radius) + 0.5)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me), mat)
    obj.matrix_world = matrix
    return obj


def prism(name, radius, segments, depth, mat, matrix):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=depth)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / segments, 3, "Z"))
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me), mat)
    obj.matrix_world = matrix
    return obj


def project(px, py, depth):
    """시안(1600x900, 수직 FOV 65°)의 픽셀 좌표를 해당 깊이의 3D 점으로 변환."""
    f = 450 / math.tan(math.radians(FOV_DEG / 2))
    return Vector(((px - 800) / f * depth, depth, -(py - 450) / f * depth))


# ---------------------------------------------------------------- 캐노피 창틀
D_FRAME = 1.45
frame_pts = [(330, -10), (470, 210), (470, 470), (540, 545), (1060, 545), (1130, 470), (1130, 210), (1270, -10)]
pts = [project(x, y, D_FRAME) for x, y in frame_pts]
# 위쪽 끝은 머리 위로 휘어 넘어가게
pts[0] = project(330, -10, D_FRAME) + Vector((0, -0.55, 0.35))
pts[-1] = project(1270, -10, D_FRAME) + Vector((0, -0.55, 0.35))
# 중앙 U자 창틀은 전방 시야를 가려 넣지 않는다.

# 머리 위를 감싸는 캐노피 아치: 양 끝은 측벽 아래, 정점은 화면 위쪽 가장자리
ARCH_D = 1.12
arch_top = project(800, 34, ARCH_D)
arch_end = project(40, 640, ARCH_D)
arch_rx, arch_rz, arch_z0 = abs(arch_end.x), arch_top.z - arch_end.z, arch_end.z
arch = [Vector((arch_rx * math.cos(t), ARCH_D, arch_z0 + arch_rz * math.sin(t))) for t in (math.pi * k / 40 for k in range(41))]
polyline("Canopy_Arch", arch, 0.075, 0.07, M["hull"], Vector((0, -1, 0)))
arch_outer = [Vector(((arch_rx + 0.045) * math.cos(t), ARCH_D + 0.01, arch_z0 + (arch_rz + 0.045) * math.sin(t))) for t in (math.pi * k / 40 for k in range(41))]
polyline("Glow_ArchRim", arch_outer, 0.008, 0.02, M["arch_glow"], Vector((0, -1, 0)))
arch_inner = [Vector(((arch_rx - 0.04) * math.cos(t), ARCH_D - 0.02, arch_z0 + (arch_rz - 0.04) * math.sin(t))) for t in (math.pi * (6 + k) / 40 for k in range(29))]
polyline("Glow_ArchInner", arch_inner, 0.01, 0.03, M["arch_glow"], Vector((0, -1, 0)))
# 아치 위 표시등 줄
for k, t in enumerate((0.62, 0.66, 2.48, 2.52)):
    p = Vector((arch_rx * math.cos(t), ARCH_D - 0.04, arch_z0 + arch_rz * math.sin(t)))
    box(f"Glow_ArchLamp{k}", (0.024, 0.006, 0.012), M["orange"], facing(p))

# 위쪽 보조 화면: 아치 정점 아래에 매달린 작은 화면
top_c = project(800, 86, ARCH_D - 0.06)
top_m = facing(top_c, -12)
bevel(box("Bezel_Top", (0.25, 0.085, 0.035), M["hull_dark"], top_m @ Matrix.Translation((0, 0, -0.02))), 0.006)
plane("Screen_Top", 0.22, 0.06, M["screen"], top_m)
# 기체명: 아틀라스 5호. 고정 문구라 발광 글자 메시로 모델에 넣는다
name_curve = bpy.data.curves.new("ShipName", "FONT")
name_curve.body = "ATLAS  V"
name_curve.align_x = "CENTER"
name_curve.align_y = "CENTER"
name_curve.size = 0.032
name_curve.space_character = 1.25
name_obj = bpy.data.objects.new("Glow_ShipName", name_curve)
root.objects.link(name_obj)
name_obj.matrix_world = top_m @ Matrix.Translation((0, 0.004, 0.0015))
bpy.context.view_layer.objects.active = name_obj
for o in bpy.context.view_layer.objects:
    o.select_set(o == name_obj)
bpy.ops.object.convert(target="MESH")
name_obj = bpy.context.view_layer.objects.active
name_obj.data.materials.clear()
name_obj.data.materials.append(M["orange"])
bevel(beam("Mount_Top", top_m @ Vector((-0.06, 0.04, -0.03)), arch_top + Vector((-0.06, 0, -0.02)), 0.02, 0.02, M["hull_dark"]), 0.002)
bevel(beam("Mount_Top2", top_m @ Vector((0.06, 0.04, -0.03)), arch_top + Vector((0.06, 0, -0.02)), 0.02, 0.02, M["hull_dark"]), 0.002)

for side in (-1, 1):
    s = lambda x: x if side < 0 else 1600 - x
    side_pts = [project(s(40), 330, 1.05), project(s(300), 330, 1.05), project(s(380), 410, 1.05), project(s(380), 600, 1.05)]
    side_pts[0] += Vector((0, -0.4, 0))
    polyline(f"Canopy_Side{'L' if side < 0 else 'R'}", side_pts, 0.04, 0.05, M["frame"], Vector((0, -1, 0)))

    # 좌우 위쪽 장갑판: 바깥 위에서 안쪽 아래로 비스듬히 내려오는 두꺼운 판
    a = project(s(0), 60, 0.55) + Vector((side * 0.15, -0.1, 0.1))
    b = project(s(360), 335, 0.95)
    armor = beam(f"Armor_{'L' if side < 0 else 'R'}", a, b, 0.12, 0.045, M["hull"], Vector((0, -1, 0)))
    bevel(armor, 0.008)
    edge_dir = (b - a).normalized().cross(Vector((0, -1, 0))).normalized()
    if edge_dir.z < 0:
        edge_dir.negate()
    beam(f"Glow_ArmorStripe{'L' if side < 0 else 'R'}", a + edge_dir * 0.062, b + edge_dir * 0.062, 0.01, 0.048, M["orange"], Vector((0, -1, 0)))
    for i, t in enumerate((0.3, 0.42)):
        p = a.lerp(b, t) + Vector((0, -0.03, 0))
        box(f"Glow_ArmorLight{'L' if side < 0 else 'R'}{i}", (0.03, 0.006, 0.008), M["red"], facing(p))

    # 측벽 표시등
    for i in range(2):
        p = project(s(90 + i * 28), 430, 1.0) + Vector((0, 0, 0))
        obj = plane(f"Glow_SideLamp{'L' if side < 0 else 'R'}{i}", 0.016, 0.016, M["red"], facing(p))

    # 측벽 패널
    wall = [project(s(0), 600, 0.5), project(s(70), 640, 0.6), project(s(75), 900, 0.5), project(s(0), 900, 0.4)]
    wall_obj = mesh_from(f"SideWall_{'L' if side < 0 else 'R'}", wall + [v + Vector((side * 0.05, 0.02, 0)) for v in wall], [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], M["hull_dark"])
    if side > 0:
        wall_obj.data.flip_normals()

# ---------------------------------------------------------------- 대시보드
front_edge = [project(60, 860, 0.62), project(330, 650, 0.95), project(1270, 650, 0.95), project(1540, 860, 0.62)]
back_edge = [v.copy() for v in front_edge]
for v in back_edge:
    v.y *= 0.45
    v.z = -0.8
bottom_front = [v + Vector((0, 0.05, -0.35)) for v in front_edge]
verts = front_edge + back_edge + bottom_front
faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6),  # 상판
         (8, 9, 1, 0), (9, 10, 2, 1), (10, 11, 3, 2)]  # 앞면
dash = mesh_from("Dash_Top", verts, faces, M["hull"])
for poly in dash.data.polygons:
    poly.use_smooth = False
polyline("Dash_Edge", front_edge, 0.012, 0.012, M["edge"])
edge_glow = [front_edge[1] + Vector((0.04, -0.01, -0.004)), front_edge[2] + Vector((-0.04, -0.01, -0.004))]
bevel(beam("Glow_DashStripe", edge_glow[0], edge_glow[1], 0.006, 0.004, M["orange"], Vector((0, -1, 0))), 0.001)

# 2단 상판: 앞 가장자리 바로 뒤에 한 단 높은 띠를 둔다 (조종사 쪽에서 보면 계단처럼 보인다)
tier_f = [v + Vector((0, -0.03, 0.025)) for v in front_edge]
tier_b = [v.lerp(b, 0.22) + Vector((0, 0, 0.025)) for v, b in zip(front_edge, back_edge)]
tier_low = [v.lerp(b, 0.22) for v, b in zip(front_edge, back_edge)]
tv = tier_f + tier_b + tier_low
tf = [(0, 1, 5, 4), (2, 3, 7, 6), (4, 5, 9, 8), (6, 7, 11, 10)]  # 중앙 구간은 목적지 화면을 가려 비운다
mesh_from("Dash_Tier", tv, tf, M["hull_dark"])
polyline("Dash_TierEdgeL", tier_b[:2], 0.006, 0.006, M["edge"])
polyline("Dash_TierEdgeR", tier_b[2:], 0.006, 0.006, M["edge"])

# 기수: 대시보드 너머로 뻗은 선체. 끝은 하우징 위로 살짝 보인다
nose_rear_l, nose_rear_r = project(330, 655, 1.0) + Vector((0, 0, -0.03)), project(1270, 655, 1.0) + Vector((0, 0, -0.03))
nose_tip = project(800, 505, 4.2)
nose_ridge = project(800, 600, 1.4)
nose_low_l, nose_low_r = nose_rear_l + Vector((-0.1, 0.4, -0.25)), nose_rear_r + Vector((0.1, 0.4, -0.25))
nv = [nose_rear_l, nose_ridge, nose_rear_r, nose_tip, nose_low_l, nose_low_r]
nf = [(0, 3, 1), (1, 3, 2), (0, 4, 3), (2, 3, 5)]
mesh_from("Nose", nv, nf, M["hull"])
beam("Seam_NoseRidge", nose_ridge + Vector((0, 0, 0.004)), nose_tip + Vector((0, 0, 0.004)), 0.01, 0.006, M["frame"])
for side in (-1, 1):
    a = nose_ridge.lerp(nose_rear_l if side < 0 else nose_rear_r, 0.35)
    beam(f"Glow_NoseStripe{side}", a.lerp(nose_tip, 0.1) + Vector((0, 0, 0.006)), a.lerp(nose_tip, 0.55) + Vector((0, 0, 0.006)), 0.012, 0.004, M["orange"])

# ---------------------------------------------------------------- 중앙 하우징 + 목적지 모니터
H_DEPTH = 0.86
h_top = project(800, 560, H_DEPTH).z
h_half = abs(project(990, 560, H_DEPTH).x)
housing_profile = [(-h_half, -0.62), (-h_half, h_top - 0.035), (-h_half + 0.035, h_top), (h_half - 0.035, h_top), (h_half, h_top - 0.035), (h_half, -0.62)]
hv = [(x, H_DEPTH, z) for x, z in housing_profile] + [(x, H_DEPTH + 0.22, z) for x, z in housing_profile]
n = len(housing_profile)
hf = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
hf += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
housing = bevel(mesh_from("Housing", hv, hf, M["hull"]), 0.006)
crown_w = abs(project(880, 540, H_DEPTH).x) * 2
box("Housing_Crown", (crown_w, 0.16, 0.03), M["hull_dark"], Matrix.Translation((0, H_DEPTH + 0.08, h_top + 0.012)))
for side in (-1, 1):
    bevel(beam(f"Glow_HousingRail{'L' if side < 0 else 'R'}", (side * (h_half - 0.004), H_DEPTH - 0.006, h_top - 0.06), (side * (h_half - 0.004), H_DEPTH - 0.006, -0.6), 0.008, 0.006, M["orange"], Vector((0, -1, 0))), 0.001)

s_tl, s_br = project(655, 582, H_DEPTH), project(945, 738, H_DEPTH)
sw, sh = s_br.x - s_tl.x, s_tl.z - s_br.z
sc = Vector((0, H_DEPTH - 0.004, (s_tl.z + s_br.z) / 2))
box("Bezel_Destination", (sw + 0.03, 0.02, sh + 0.03), M["bezel"], Matrix.Translation(sc + Vector((0, 0.008, 0))))
plane("Screen_Destination", sw, sh, M["screen_center"], Matrix.Translation(sc + Vector((0, -0.003, 0))) @ Matrix.Rotation(math.radians(90), 4, "X"))  # 법선이 조종사(-Y)를 향하게

# ---------------------------------------------------------------- 홀로그램 프로젝터
holo = project(800, 712, 0.72)
anchor = bpy.data.objects.new("Holo_Anchor", None)
anchor.empty_display_type = "SPHERE"
anchor.empty_display_size = 0.075
anchor.location = holo
root.objects.link(anchor)
base_z = project(800, 818, 0.72).z
base = [(-0.1, -0.02), (-0.07, 0.02), (0.07, 0.02), (0.1, -0.02)]
bv = [(x, 0.72 - 0.05, base_z + z) for x, z in base] + [(x, 0.72 + 0.08, base_z + z) for x, z in base]
bevel(mesh_from("Holo_Base", bv, [(0, 1, 2, 3)[::-1], (4, 5, 6, 7), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], M["hull_dark"]), 0.004)
emitter = bpy.data.meshes.new("Glow_HoloEmitter")
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, segments=48, radius=0.05)
ring = bmesh.ops.extrude_edge_only(bm, edges=bm.edges[:])
for v in [e for e in ring["geom"] if isinstance(e, bmesh.types.BMVert)]:
    v.co.xy *= 0.8
bmesh.ops.contextual_create(bm, geom=[])
bm.to_mesh(emitter)
bm.free()
em = link(bpy.data.objects.new("Glow_HoloEmitter", emitter), M["orange"])
em.location = (0, 0.735, base_z + 0.024)
for i, x in enumerate((-0.045, -0.015, 0.015, 0.045)):
    p = Vector((x, 0.72 - 0.052, base_z - 0.002))
    box(f"Glow_HoloVent{i}", (0.014, 0.004, 0.022), M["red"], Matrix.Translation(p))

# ---------------------------------------------------------------- 좌우 모니터 4개
MONITORS = [
    # 이름, 시안 화면 중심(px, py), 깊이, 폭, 높이, 테두리 재질, 뒤로 젖힘
    ("Info", (225, 812), 0.66, 0.165, 0.125, "rim_violet", 16),
    ("Speed", (480, 700), 0.76, 0.19, 0.135, "rim_red", 8),
    ("Range", (1120, 700), 0.76, 0.19, 0.135, "rim_red", 8),
    ("Music", (1375, 812), 0.66, 0.165, 0.125, "rim_violet", 16),
]
for name, (px, py), depth, w, h, rim, tilt in MONITORS:
    c = project(px, py, depth)
    m = facing(c, tilt)
    back = m @ Matrix.Translation((0, 0, -0.022))
    bevel(box(f"Bezel_{name}", (w + 0.03, h + 0.03, 0.03), M["bezel"], back), 0.005)
    # 상자형 하우징: 베젤 뒤로 깊게 들어간 몸체
    bevel(box(f"Pod_{name}", (w + 0.05, h + 0.045, 0.09), M["hull"], m @ Matrix.Translation((0, -0.004, -0.075))), 0.008)
    # 차양: 위쪽 판이 화면 앞으로 살짝 나온다
    bevel(box(f"Hood_{name}", (w + 0.056, 0.012, 0.03), M["hull"], m @ Matrix.Translation((0, h / 2 + 0.022, 0.0))), 0.003)
    # 뒤 통풍판: 하우징 뒤에 서 있는 판과 가로 슬릿
    vent_m = m @ Matrix.Translation((0, h * 0.18, -0.14))
    bevel(box(f"VentPlate_{name}", (w + 0.09, h + 0.12, 0.012), M["hull_dark"], vent_m), 0.004)
    for k in range(6):
        oy = h / 2 + 0.02 + k * 0.009
        for sx in (-1, 1):
            box(f"Vent_{name}{k}{sx}", (w * 0.32, 0.0035, 0.004), M["vent"], vent_m @ Matrix.Translation((sx * w * 0.26, oy, 0.007)))
    # 발광 테두리 (위·아래·좌·우 얇은 띠)
    for edge, (ox, oy, ew, eh) in {"T": (0, h / 2 + 0.011, w + 0.022, 0.005), "B": (0, -h / 2 - 0.011, w + 0.022, 0.005),
                                   "L": (-w / 2 - 0.011, 0, 0.005, h + 0.022), "R": (w / 2 + 0.011, 0, 0.005, h + 0.022)}.items():
        box(f"Glow_Rim{name}{edge}", (ew, eh, 0.004), M[rim], m @ Matrix.Translation((ox, oy, -0.004)))
    plane(f"Screen_{name}", w, h, M["screen"], m)
    # 받침: 화면 아래에서 대시보드로 내려가는 지지대
    foot = m @ Vector((0, 0, -0.05))
    bevel(beam(f"Mount_{name}", foot, foot + Vector((0, 0.04, -0.16)), 0.06, 0.03, M["hull_dark"]), 0.003)
    # 상단 헤더: 베젤 위에 붙은 얇은 블록과 상태 LED 줄 (화면 평면보다 뒤에 있어 가리지 않는다)
    header = m @ Matrix.Translation((0, h / 2 + 0.03, -0.02))
    bevel(box(f"Header_{name}", (w * 0.9, 0.022, 0.026), M["hull_dark"], header), 0.003)
    for k in range(8):
        lit = M["orange"] if k < 5 else M["edge"]
        box(f"Glow_Led{name}{k}", (0.008, 0.005, 0.004), lit, header @ Matrix.Translation((-w * 0.3 + k * 0.014, 0, 0.0135)))
    for sx in (-1, 1):
        box(f"Rivet_{name}{sx}", (0.006, 0.006, 0.004), M["edge"], m @ Matrix.Translation((sx * (w / 2 + 0.008), -h / 2 - 0.008, -0.002)))

# ---------------------------------------------------------------- 보조 원형 계기 2개 (홀로 받침 양옆)
for side, name in ((-1, "GaugeL"), (1, "GaugeR")):
    c = project(800 + side * 175, 838, 0.58)
    m = facing(c, 18)
    prism(f"Bezel_{name}", 0.044, 8, 0.03, M["bezel"], m @ Matrix.Translation((0, 0, -0.017)))
    prism(f"Pod_{name}", 0.05, 8, 0.05, M["hull"], m @ Matrix.Translation((0, 0, -0.05)))
    prism(f"Glow_Rim{name}", 0.047, 8, 0.004, M["rim_red"], m @ Matrix.Translation((0, 0, -0.006)))
    disc(f"Screen_{name}", 0.037, 8, M["screen"], m)

# ---------------------------------------------------------------- 표면 디테일
def dash_point(seg, t, s, lift=0.0012):
    """대시보드 상판 위의 점. seg: 0~2 구간, t: 구간 내 좌→우, s: 앞(0)→조종사 쪽(1)."""
    f = front_edge[seg].lerp(front_edge[seg + 1], t)
    b = back_edge[seg].lerp(back_edge[seg + 1], t)
    p = f.lerp(b, s)
    return p + Vector((0, 0, lift))


# 상판 이음새: 앞 가장자리와 평행한 홈 + 조종사 쪽으로 뻗는 홈
for seg in range(3):
    beam(f"Seam_DashA{seg}", dash_point(seg, 0.02, 0.12), dash_point(seg, 0.98, 0.12), 0.003, 0.002, M["frame"])
    beam(f"Seam_DashB{seg}", dash_point(seg, 0.02, 0.4), dash_point(seg, 0.98, 0.4), 0.003, 0.002, M["frame"])
for seg, t in ((0, 0.55), (1, 0.18), (1, 0.82), (2, 0.45)):
    beam(f"Seam_DashR{seg}{t}", dash_point(seg, t, 0.12), dash_point(seg, t, 0.75), 0.003, 0.002, M["frame"])
# 앞 가장자리 리벳
for seg in range(3):
    for k in range(1, 9):
        p = dash_point(seg, k / 9, 0.05, 0.002)
        box(f"Rivet_Dash{seg}_{k}", (0.006, 0.006, 0.003), M["edge"], Matrix.Translation(p))
# 대시보드 위 작은 스위치 뱅크 (모니터 받침 사이)
for side in (-1, 1):
    for k in range(4):
        p = dash_point(0 if side < 0 else 2, 0.62 if side < 0 else 0.38, 0.24 + k * 0.05, 0.006)
        bevel(box(f"Switch_{'L' if side < 0 else 'R'}{k}", (0.022, 0.012, 0.01), M["hull_dark"], Matrix.Translation(p)), 0.002)
        box(f"Glow_Switch{'L' if side < 0 else 'R'}{k}", (0.006, 0.004, 0.004), M["red"] if k % 2 else M["orange"], Matrix.Translation(p + Vector((0, -0.004, 0.006))))

# 하우징: 상단 돌출부의 표시등 두 개와 정면 패널선
crown_front = Vector((0, H_DEPTH - 0.002, h_top + 0.012))
for sx in (-1, 1):
    box(f"Glow_CrownLamp{sx}", (0.016, 0.004, 0.008), M["orange"], Matrix.Translation(crown_front + Vector((sx * 0.04, 0, 0))))
beam("Seam_HousingTop", (-h_half + 0.04, H_DEPTH - 0.002, s_tl.z + 0.026), (h_half - 0.04, H_DEPTH - 0.002, s_tl.z + 0.026), 0.003, 0.002, M["frame"], Vector((0, -1, 0)))
for sx in (-1, 1):
    for k in range(3):
        box(f"Rivet_Housing{sx}{k}", (0.006, 0.004, 0.006), M["edge"], Matrix.Translation((sx * (h_half - 0.018), H_DEPTH - 0.003, s_tl.z - 0.02 - k * 0.05)))

# 장갑판: 길이 방향 리벳 줄과 아랫면 덩어리
for side in (-1, 1):
    a = project(800 + side * 800, 60, 0.55) + Vector((side * 0.15, -0.1, 0.1))
    b = project(800 + side * 440, 335, 0.95)
    axis = (b - a).normalized()
    for k in range(1, 7):
        p = a.lerp(b, k / 7) + Vector((0, -0.024, 0))
        box(f"Rivet_Armor{side}{k}", (0.007, 0.004, 0.007), M["edge"], Matrix.Translation(p))
    for k, (t0, t1) in enumerate(((0.55, 0.7), (0.76, 0.86))):
        p0, p1 = a.lerp(b, t0) + Vector((0, 0.005, -0.07)), a.lerp(b, t1) + Vector((0, 0.005, -0.07))
        bevel(beam(f"Greeble_Armor{side}{k}", p0, p1, 0.035, 0.03, M["hull_dark"], Vector((0, -1, 0))), 0.003)

# 측벽: 가로 패널선과 통풍 슬롯
for side in (-1, 1):
    s = (lambda x: x) if side < 0 else (lambda x: 1600 - x)
    for k, py in enumerate((700, 760, 820)):
        beam(f"Seam_Wall{side}{k}", project(s(5), py, 0.48) + Vector((0, -0.002, 0)), project(s(60), py + 6, 0.56) + Vector((0, -0.002, 0)), 0.003, 0.002, M["frame"], Vector((0, -1, 0)))

# ---------------------------------------------------------------- 실내 확장: 옆·뒤를 돌아봐도 선실이 이어진다
# 눈(원점) 뒤쪽(-Y)과 옆에만 둔다. 앞쪽 시야와 화면은 가리지 않는다(아래 가림 검사로 확인).
T = Matrix.Translation
CAB_W, FLOOR, CEIL, BACK = 1.15, -0.78, 0.72, -1.9
# 바닥: 격자 판과 가운데 발광 통로선
bevel(box("Cabin_Floor", (CAB_W * 2, 2.3, 0.05), M["hull_dark"], T((0, BACK + 1.15, FLOOR))), 0.01)
for k in range(7):
    box(f"Seam_Floor{k}", (CAB_W * 2 - 0.1, 0.012, 0.004), M["frame"], T((0, BACK + 0.15 + k * 0.3, FLOOR + 0.027)))
for sx in (-1, 1):
    box(f"Glow_FloorStrip{sx}", (0.02, 2.0, 0.006), M["orange"], T((sx * 0.32, BACK + 1.1, FLOOR + 0.028)))
# 천장: 눈 뒤쪽만 덮는다(앞은 캐노피)
bevel(box("Cabin_Ceiling", (CAB_W * 2, 1.75, 0.06), M["hull"], T((0, BACK + 0.875, CEIL))), 0.012)
for k in range(3):
    y = BACK + 0.35 + k * 0.5
    bevel(box(f"CeilingPanel{k}", (0.7, 0.32, 0.03), M["hull_dark"], T((0, y, CEIL - 0.04))), 0.006)
    box(f"Glow_CeilingLamp{k}", (0.5, 0.05, 0.01), M["arch_glow"], T((0, y, CEIL - 0.058)))
# 옆벽: 갈비뼈 같은 보강재와 배관
for side in (-1, 1):
    tag = "L" if side < 0 else "R"
    bevel(box(f"Cabin_Wall{tag}", (0.06, 2.0, CEIL - FLOOR), M["hull_dark"], T((side * CAB_W, BACK + 1.0, (CEIL + FLOOR) / 2))), 0.01)
    for k in range(4):
        y = BACK + 0.2 + k * 0.5
        bevel(box(f"Cabin_Rib{tag}{k}", (0.08, 0.07, CEIL - FLOOR - 0.04), M["hull"], T((side * (CAB_W - 0.05), y, (CEIL + FLOOR) / 2))), 0.01)
    for k, z in enumerate((0.42, 0.5)):
        beam(f"Pipe_{tag}{k}", (side * (CAB_W - 0.1), BACK + 0.05, z), (side * (CAB_W - 0.1), 0.05, z), 0.03, 0.03, M["edge"])
    # 벽 사물함과 표시등
    bevel(box(f"Locker_{tag}", (0.05, 0.55, 0.8), M["hull"], T((side * (CAB_W - 0.06), BACK + 0.55, -0.2))), 0.01)
    box(f"Glow_Locker{tag}", (0.006, 0.4, 0.012), M["red"], T((side * (CAB_W - 0.09), BACK + 0.55, 0.22)))
    # 옆 콘솔: 팔걸이 높이, 눈보다 낮고 조금 앞까지
    bevel(box(f"Console_{tag}", (0.32, 0.95, 0.42), M["hull"], T((side * 0.62, -0.25, -0.62))), 0.02)
    con_top = Matrix.Translation((side * 0.62, -0.2, -0.40)) @ Matrix.Rotation(math.radians(-side * 12), 4, "Y")
    bevel(box(f"Console_Top{tag}", (0.3, 0.8, 0.02), M["hull_dark"], con_top), 0.005)
    plane(f"Screen_Console{tag}", 0.2, 0.26, M["screen"], con_top @ T((0, 0.15, 0.012)) @ Matrix.Rotation(math.radians(180), 4, "Z"))
    for k in range(6):
        box(f"Glow_ConsoleKey{tag}{k}", (0.03, 0.022, 0.008), M["orange"] if k % 3 else M["red"], con_top @ T(((k % 3 - 1) * 0.07, -0.12 - (k // 3) * 0.05, 0.014)))
    # 조종간·스로틀 손잡이
    stick = Vector((side * 0.55, -0.12, -0.38))
    beam(f"Stick_{tag}", stick, stick + Vector((0, 0.03, 0.13)), 0.03, 0.03, M["frame"])
    bevel(box(f"StickGrip_{tag}", (0.045, 0.05, 0.08), M["hull_dark"], T(stick + Vector((0, 0.035, 0.17)))), 0.01)
    box(f"Glow_StickButton{tag}", (0.014, 0.014, 0.008), M["red"], T(stick + Vector((0, 0.035, 0.215))))
# 뒤 격벽: 해치 문과 경고 줄무늬
bevel(box("Cabin_Bulkhead", (CAB_W * 2, 0.08, CEIL - FLOOR), M["hull"], T((0, BACK, (CEIL + FLOOR) / 2))), 0.012)
bevel(box("Hatch_Door", (0.8, 0.04, 1.2), M["hull_dark"], T((0, BACK + 0.05, FLOOR + 0.62))), 0.02)
box("Hatch_Seam", (0.008, 0.045, 1.15), M["frame"], T((0, BACK + 0.06, FLOOR + 0.62)))
for sx in (-1, 1):
    box(f"Glow_HatchFrame{sx}", (0.02, 0.01, 1.22), M["orange"], T((sx * 0.42, BACK + 0.07, FLOOR + 0.62)))
box("Glow_HatchSign", (0.3, 0.01, 0.05), M["red"], T((0, BACK + 0.07, FLOOR + 1.32)))
for k in range(8):
    box(f"Hazard_Hatch{k}", (0.05, 0.012, 0.18), M["orange"] if k % 2 else M["frame"], T((-0.35 + k * 0.1, BACK + 0.07, FLOOR + 0.1)) @ Matrix.Rotation(math.radians(30), 4, "Y"))
# 캐노피 잇기: 앞 아치(y≈1.1)와 선실(y=-0.15) 사이를 뒤 아치·세로 창틀·아래 벽으로 잇는다
ARCH_A, ARCH_B, ARCH_Z = 1.22, 0.94, -0.25  # 앞 아치를 타원으로 근사(가로 반지름, 세로 반지름, 중심 높이)
JOIN_Y, FRONT_Y = -0.15, 1.08


def arch_point(deg, y, grow=1.0):
    t = math.radians(deg)
    return Vector((ARCH_A * grow * math.cos(t), y, ARCH_Z + ARCH_B * grow * math.sin(t)))


# 뒤 아치 틀과, 그 바깥에서 선실 천장·벽까지 막는 격벽 고리
rear_arch = [arch_point(d, JOIN_Y) for d in range(0, 181, 10)]
polyline("Canopy_RearArch", rear_arch, 0.1, 0.09, M["hull"], Vector((0, -1, 0)))
polyline("Glow_RearArchRim", [arch_point(d, JOIN_Y - 0.05, 0.97) for d in range(0, 181, 10)], 0.008, 0.02, M["arch_glow"], Vector((0, -1, 0)))
ring_v, ring_f = [], []
for d in range(0, 181, 10):
    inner = arch_point(d, JOIN_Y)
    t = math.radians(d)
    dx, dz = math.cos(t), math.sin(t)
    # 같은 방향으로 선실 단면 사각형(가로 ±1.18, 높이 ARCH_Z~CEIL+0.03)의 경계까지
    k = min(1.18 / abs(dx) if abs(dx) > 1e-4 else 99, (CEIL + 0.03 - ARCH_Z) / dz if dz > 1e-4 else 99)
    outer = Vector((dx * k, JOIN_Y, ARCH_Z + dz * k))
    ring_v += [inner, outer]
for i in range(len(ring_v) // 2 - 1):
    a = i * 2
    ring_f.append((a, a + 2, a + 3, a + 1))
mesh_from("Canopy_RearRing", ring_v, ring_f, M["hull_dark"]).data.flip_normals()
ring_back = mesh_from("Canopy_RearRingB", ring_v, ring_f, M["hull_dark"])
# 세로 창틀: 뒤 아치에서 앞 아치까지
for d in (12, 48, 90, 132, 168):
    a, b = arch_point(d, JOIN_Y, 1.0), arch_point(d, FRONT_Y, 1.0)
    bevel(beam(f"Canopy_Rail{d}", a, b, 0.06, 0.05, M["frame"], (a - Vector((0, a.y, ARCH_Z))).normalized()), 0.004)
    if d == 90:
        beam("Glow_RailTop", a + Vector((0, 0, -0.03)), b + Vector((0, 0, -0.03)), 0.012, 0.006, M["orange"])
# 아래 벽: 아치 발치 아래는 막힌 선체
for side in (-1, 1):
    tag = "L" if side < 0 else "R"
    bevel(box(f"Cabin_LowerWall{tag}", (0.06, FRONT_Y - JOIN_Y, ARCH_Z - FLOOR + 0.05), M["hull_dark"], T((side * 1.2, (FRONT_Y + JOIN_Y) / 2, (ARCH_Z + FLOOR) / 2))), 0.01)
    bevel(box(f"Cabin_Sill{tag}", (0.14, FRONT_Y - JOIN_Y, 0.06), M["hull"], T((side * 1.17, (FRONT_Y + JOIN_Y) / 2, ARCH_Z + 0.02))), 0.01)
    box(f"Glow_Sill{tag}", (0.01, FRONT_Y - JOIN_Y - 0.1, 0.01), M["orange"], T((side * 1.1, (FRONT_Y + JOIN_Y) / 2, ARCH_Z + 0.055)))

# 조종석 의자: 등받이·머리 받침·좌판·옆 날개
SEAT_Y = -0.42
bevel(box("Seat_Back", (0.56, 0.12, 0.85), M["hull_dark"], T((0, SEAT_Y, -0.28)) @ Matrix.Rotation(math.radians(-10), 4, "X")), 0.03)
bevel(box("Seat_Head", (0.36, 0.12, 0.24), M["hull_dark"], T((0, SEAT_Y - 0.06, 0.25))), 0.03)
bevel(box("Seat_Pan", (0.56, 0.55, 0.12), M["hull_dark"], T((0, SEAT_Y + 0.28, -0.72))), 0.03)
for sx in (-1, 1):
    bevel(box(f"Seat_Wing{sx}", (0.08, 0.16, 0.7), M["hull"], T((sx * 0.3, SEAT_Y + 0.02, -0.3))), 0.02)
    box(f"Glow_SeatStripe{sx}", (0.01, 0.01, 0.6), M["orange"], T((sx * 0.345, SEAT_Y + 0.08, -0.3)))
bevel(box("Seat_Base", (0.24, 0.3, 0.2), M["frame"], T((0, SEAT_Y + 0.25, FLOOR + 0.1))), 0.02)

# ---------------------------------------------------------------- 조명, 카메라, 월드
cam_data = bpy.data.cameras.new("PilotEye")
cam_data.sensor_fit = "VERTICAL"
cam_data.angle_y = math.radians(FOV_DEG)
cam_data.clip_start = 0.01
cam = bpy.data.objects.new("PilotEye", cam_data)
cam.rotation_euler = (math.radians(90), 0, 0)
root.objects.link(cam)
scene.camera = cam


def light(name, kind, loc, energy, color, size=0.3):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "AREA":
        data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    scene.collection.objects.link(obj)
    return obj


light("Key_Moon", "SUN", (0, 0, 0), 2.2, (0.75, 0.82, 1.0)).rotation_euler = (math.radians(35), math.radians(-25), 0)
light("Fill_Holo", "POINT", (0, 0.6, -0.2), 1.5, srgb("#ff9a4a"))
light("Fill_Cabin", "AREA", (0, 0.1, 0.25), 25, (0.55, 0.65, 0.9), 1.2).rotation_euler = (math.radians(180), 0, 0)

world = bpy.data.worlds.new("Space")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (*srgb("#0b1424"), 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.2
scene.world = world

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
try:
    scene.eevee.use_bloom = True
except AttributeError:
    pass

# 화면 가림 검사: 눈에서 각 화면의 격자점으로 광선을 쏴서 화면보다 먼저 맞는 물체를 찾는다.
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in [o for o in root.objects if o.name.startswith("Screen_")]:
    blocked = {}
    total = 0
    for i in range(9):
        for j in range(7):
            local = Vector(((i / 8 - 0.5) * 0.98, (j / 6 - 0.5) * 0.98, 0))
            w, h = obj.dimensions.x, obj.dimensions.y
            target = obj.matrix_world @ Vector((local.x * w, local.y * h, 0))
            direction = (target - EYE).normalized()
            hit, loc, _, _, hit_obj, _ = scene.ray_cast(depsgraph, EYE, direction, distance=(target - EYE).length + 0.001)
            total += 1
            if hit and hit_obj.name != obj.name and not hit_obj.name.startswith("Glow_ShipName"):
                blocked[hit_obj.name] = blocked.get(hit_obj.name, 0) + 1
    print("OCCLUSION", obj.name, f"{sum(blocked.values())}/{total}", blocked)

if "blend" in opt:
    bpy.ops.wm.save_as_mainfile(filepath=opt["blend"])
if "render" in opt:
    scene.render.filepath = opt["render"]
    bpy.ops.render.render(write_still=True)
if "glb" in opt:
    cam.hide_render = True
    bpy.ops.export_scene.gltf(filepath=opt["glb"], export_format="GLB", use_selection=False, export_cameras=False, export_lights=False, export_extras=True)
print("ATLAS_V_DONE", len(root.objects))
