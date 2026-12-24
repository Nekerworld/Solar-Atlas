"""Build the reusable Soyuz and Shenzhou parachutes. Optional --review-dir PATH."""

from argparse import ArgumentParser
from dataclasses import dataclass
import json
from math import ceil, cos, isclose, pi, radians, sin, sqrt, tau
from pathlib import Path
import struct
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


@dataclass(frozen=True)
class Canopy:
    name: str
    area: float
    radius: float
    rise: float
    line_length: float
    gores: int
    cord_radius: float
    fabric_color: str
    colored_bands: tuple
    slots: tuple = ()
    riser_length: float = 0
    crown_angle: float = 5
    skirt_angle: float = 101

    @property
    def skirt_height(self):
        return self.riser_length + sqrt(self.line_length ** 2 - self.radius ** 2)


CANOPIES = (
    Canopy("soyuz_drogue", 24, 2.25, 2.05, 5.2, 16, .009, "E67533",
           ((0, .34), (.44, 1)), riser_length=3.8, crown_angle=7, skirt_angle=96),
    Canopy("soyuz_main", 1000, 13.5, 12.5, 44.0, 64, .017, "ED864E",
           ((0, .31), (.44, .55), (.67, .80)), riser_length=4.8, skirt_angle=93),
    Canopy("shenzhou_drogue", 25, 2.35, 2.40, 9.2, 16, .009, "BA3337",
           ((.18, .42), (.61, .81)), (.25, .42, .59, .76, .9)),
    Canopy("shenzhou_main", 1200, 14.8, 10.7, 50.0, 96, .016, "C5343F",
           ((0, .14), (.30, .49), (.64, .82), (.94, 1)), (.22, .52, .66, .78, .90)),
)

REFERENCES = [
    "https://www.nasa.gov/wp-content/uploads/2023/06/expedition12-presskit.pdf#page=41",
    "https://ntrs.nasa.gov/api/citations/19780025197/downloads/19780025197.pdf#page=3",
    "https://www.rostec.ru/media/news/parashyutnye-sistemy-tekhnodinamiki-pomogut-gagarinu-vernutsya-na-zemlyu/",
    "https://www.esa.int/ESA_Multimedia/Images/2016/06/Landing_of_the_Soyuz_TMA-19M_spacecraft3",
    "https://www.flickr.com/photos/nasa2explore/53639339992",
    "https://www.cnsa.gov.cn/n6758968/n6758973/c6772248/content.html",
    "https://www.cmse.gov.cn/kpjy/htzs/xtfc/202006/t20200605_46699.html",
    "https://www.cast.cn/3g/news/7710",
    "https://www.cast.cn/news/7580",
    "https://paper.people.com.cn/rmrbhwb/html/2013-06/27/content_1260077.htm",
    "https://news.sina.com.cn/c/2003-11-23/04122190344.shtml",
]

NOTES = {
    "soyuz_drogue": "NASA Expedition 12 uses 24 m² for the primary drogue. An early Soyuz translation "
    "gives 14 m² and Rostec gives 16 m² for the TMA reserve-system drogue. "
    "User-supplied descent photos show predominantly orange fabric, one white band, an apex vent, "
    "and a single line below the shroud-line fan. 추정: inflated dimensions, full band and vent "
    "dimensions, cord count and length, and full riser length beyond the frame.",
    "soyuz_main": "Nominal cloth area is 1000 m². ESA TMA-19M and NASA MS-24 descent photography "
    "document the orange/white scheme. User-supplied descent photos establish the broad white skirt, "
    "band proportions, dome silhouette and short riser below the shroud-line fan. "
    "추정: crown fabric beyond the visible angle, inflated dimensions, gore and cord counts, "
    "absolute cord and riser dimensions.",
    "shenzhou_drogue": "Public landing descriptions identify this as the drogue extracted by the "
    "pilot chutes. 추정: 25 m² provisional sizing, inflated dimensions, ribbon and vent layout, "
    "colors, cord count and length.",
    "shenzhou_main": "Nominal cloth area is 1200 m². CAST and CMSE document 96 suspension lines at 50 m. "
    "Shenzhou 3/10/15 sources document red/white. A 2003 exhibition account for Shenzhou 5 also names "
    "blue. 추정: the full band boundaries and crown pattern, the Shenzhou 5 in-flight color layout, "
    "inflated dimensions, vent and slot positions, and cord width. Visible ringsail openings stand "
    "in for the much finer full-scale panel construction.",
}


def fabric_point(spec, t, column, subdivisions):
    angle = tau * column / (spec.gores * subdivisions)
    crown, skirt = radians(spec.crown_angle), radians(spec.skirt_angle)
    polar = radians(spec.crown_angle + (spec.skirt_angle - spec.crown_angle) * t)
    fullness = sin(pi * (column % subdivisions) / subdivisions) ** 2
    # A radial seam stays on the nominal meridian. Cloth between seams bows
    # outward and the unrestrained skirt edge dips between the line tabs.
    bulge_factor = {16: .15, 64: .13, 96: .23}[spec.gores]
    bulge = bulge_factor * tau * spec.radius / spec.gores * sin(polar) * fullness
    radius = spec.radius * sin(polar) / sin(skirt)
    radius += bulge * sin(polar) * (1 - .55 * t ** 8)
    height = spec.skirt_height + spec.rise * (cos(polar) - cos(skirt)) / (cos(crown) - cos(skirt))
    height += bulge * cos(polar) - .42 * bulge * t ** 10
    return radius * cos(angle), radius * sin(angle), height


def fabric_grid(spec):
    opening = .012 if spec.name.endswith("_main") else .035
    slots = tuple((start, start + opening) for start in spec.slots)
    boundaries = {0, 1}
    for start, end in spec.colored_bands + slots:
        boundaries.update((start, end))
    boundaries = sorted(boundaries)
    levels = [0]
    for start, end in zip(boundaries, boundaries[1:]):
        steps = ceil((end - start) / .08)
        levels.extend(start + (end - start) * i / steps for i in range(1, steps))
        levels.append(end)
    subdivisions = {16: 8, 64: 5, 96: 3}[spec.gores]
    return subdivisions, levels, slots


def make_fabric(root, spec, white, signal):
    subdivisions, levels, slots = fabric_grid(spec)
    columns = spec.gores * subdivisions
    bridge = max(1, subdivisions // 4)
    vertices = [fabric_point(spec, t, j, subdivisions) for t in levels for j in range(columns)]
    faces, colors = [], []
    for row, (start, end) in enumerate(zip(levels, levels[1:])):
        t = (start + end) / 2
        vented = any(lo < t < hi for lo, hi in slots)
        colored = any(lo <= t < hi for lo, hi in spec.colored_bands)
        for j in range(columns):
            if vented and bridge <= j % subdivisions < subdivisions - bridge:
                continue
            nxt = (j + 1) % columns
            lower, upper = row * columns, (row + 1) * columns
            faces.append((lower + j, upper + j, upper + nxt, lower + nxt))
            colors.append(int(colored))
    fabric = L.node(root.name + "_fabric", parent=root)
    L.mesh(fabric, white, vertices, faces, smooth=True)
    return fabric, signal, colors, vertices[-columns::subdivisions]


def make_line(node, start, end, radius, cord):
    end = Vector(end)
    span = end - start
    axis = span.normalized()
    tangent = axis.cross(Vector((0, 0, 1)))
    if not tangent.length_squared:
        tangent = axis.cross(Vector((1, 0, 0)))
    tangent.normalize()
    normal = axis.cross(tangent)
    offsets = [
        radius * (cos(tau * i / 6) * tangent + sin(tau * i / 6) * normal)
        for i in range(6)
    ]
    # Both ends meet the neighboring parts at an exact point.
    vertices = [start]
    vertices.extend(start + span * .008 + v for v in offsets)
    vertices.extend(start + span * .997 + v for v in offsets)
    vertices.append(end)
    faces = []
    for j in range(6):
        nxt = (j + 1) % 6
        faces.extend(((0, 1 + nxt, 1 + j),
                      (1 + j, 1 + nxt, 7 + nxt, 7 + j),
                      (7 + j, 7 + nxt, 13)))
    L.mesh(node, cord, vertices, faces, smooth=True)


def build():
    L.reset()
    white = L.pbr("ivory_nylon", "EEE7DD", rough=.78)
    cord = L.pbr("braided_cord", "B8A88E", rough=.85)
    soyuz_cord = L.pbr("soyuz_braided_cord", "DBCEB4", rough=.85)
    children, fabrics = [], []
    for spec in CANOPIES:
        root = L.node(spec.name)
        signal = L.pbr(spec.name + "_signal_nylon", spec.fabric_color, rough=.76)
        fabric, signal, colors, attachments = make_fabric(root, spec, white, signal)
        fabrics.append((fabric, signal, colors))
        children.append(fabric)
        convergence = Vector((0, 0, spec.riser_length))
        suspension_material = soyuz_cord if spec.riser_length else cord
        # Preserve the existing sixteen named line nodes. Adjacent lines
        # share a mesh within each node to limit draw calls at full scale.
        lines_per_node = spec.gores // 16
        for i in range(16):
            node = L.node(f"{spec.name}_line_{i:02d}", parent=root)
            children.append(node)
            for end in attachments[i * lines_per_node:(i + 1) * lines_per_node]:
                make_line(node, convergence, end, spec.cord_radius, suspension_material)
        if spec.riser_length:
            riser = L.node(spec.name + "_riser", parent=root)
            children.append(riser)
            make_line(riser, Vector(), convergence, spec.cord_radius * 3, soyuz_cord)
    L.merge()
    for fabric, signal, colors in fabrics:
        data = fabric.children[0].data
        data.materials.append(signal)
        for polygon, color in zip(data.polygons, colors, strict=True):
            polygon.material_index = color
    # Promote the batched meshes into the legacy direct-child names.
    for holder in children:
        name = holder.name
        child = holder.children[0]
        child.parent = holder.parent
        bpy.data.objects.remove(holder, do_unlink=True)
        child.name = name
        child.data.name = name


def dimensions(spec):
    subdivisions, levels, _ = fabric_grid(spec)
    result = {
        "nominal_cloth_area_m2": spec.area,
        "canopy_max_diameter_m_approx": round(
            2 * max(Vector(fabric_point(spec, t, subdivisions // 2, subdivisions)).xy.length
                    for t in levels), 1),
        "skirt_height_m_approx": round(spec.skirt_height, 3),
        "canopy_rise_m_approx": spec.rise,
        "suspension_line_length_m": spec.line_length,
        "suspension_lines": spec.gores,
    }
    if spec.riser_length:
        result["riser_length_m_approx"] = spec.riser_length
    return result


def collapse_roots(path):
    # A singular parent transform prevents Blender from exporting correct
    # child transforms. Apply the legacy hidden scale to the exported roots.
    original = path.read_bytes()
    json_size = struct.unpack_from("<I", original, 12)[0]
    doc = L.glb(path)
    for index in doc["scenes"][doc["scene"]]["nodes"]:
        doc["nodes"][index]["scale"] = [0, 0, 0]
    chunk = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf8")
    chunk += b" " * (-len(chunk) % 4)
    binary = original[20 + json_size:]
    header = struct.pack("<4sIII4s", b"glTF", 2, 20 + len(chunk) + len(binary), len(chunk), b"JSON")
    path.write_bytes(header + chunk + binary)


def validate_export(path):
    doc = L.glb(path)
    nodes = doc["nodes"]
    roots = {nodes[i]["name"]: nodes[i] for i in doc["scenes"][doc["scene"]]["nodes"]}
    assert roots.keys() == {spec.name for spec in CANOPIES}
    for spec in CANOPIES:
        root = roots[spec.name]
        assert "mesh" not in root and root["scale"] == [0, 0, 0]
        assert root.get("translation", [0, 0, 0]) == [0, 0, 0]
        assert root.get("rotation", [0, 0, 0, 1]) == [0, 0, 0, 1]
        children = {nodes[i]["name"]: nodes[i] for i in root["children"]}
        expected = {spec.name + "_fabric", *(f"{spec.name}_line_{i:02d}" for i in range(16))}
        if spec.riser_length:
            expected.add(spec.name + "_riser")
        assert children.keys() == expected
        for child in children.values():
            assert child.get("translation", [0, 0, 0]) == [0, 0, 0]
            assert child.get("rotation", [0, 0, 0, 1]) == [0, 0, 0, 1]
            assert child.get("scale", [1, 1, 1]) == [1, 1, 1]
            primitives = doc["meshes"][child["mesh"]]["primitives"]
            min_y = min(doc["accessors"][p["attributes"]["POSITION"]]["min"][1] for p in primitives)
            if child["name"].endswith("_fabric"):
                assert len(primitives) == 2 and min_y > spec.skirt_height - .4
            elif child["name"].endswith("_riser"):
                assert len(primitives) == 1 and min_y == 0
            else:
                assert len(primitives) == 1 and isclose(min_y, spec.riser_length, abs_tol=1e-6)


def verify_import_and_render(path, folder):
    for spec in CANOPIES:
        L.reset()
        bpy.ops.import_scene.gltf(filepath=str(path))
        scene = bpy.context.scene
        root = scene.objects[spec.name]
        assert tuple(root.scale) == (0, 0, 0)
        for obj in list(scene.objects):
            if obj != root and obj.parent != root:
                bpy.data.objects.remove(obj, do_unlink=True)
        root.scale = (1, 1, 1)
        bpy.context.view_layer.update()
        fabric = scene.objects[spec.name + "_fabric"]
        points = [fabric.matrix_world @ v.co for v in fabric.data.vertices]
        canopy_surface = BVHTree.FromPolygons(points, [p.vertices[:] for p in fabric.data.polygons])
        assert isclose(max(2 * p.xy.length for p in points),
                       dimensions(spec)["canopy_max_diameter_m_approx"], abs_tol=.08)
        assert isclose(max(p.z for p in points), spec.skirt_height + spec.rise, abs_tol=.05)
        convergence = Vector((0, 0, spec.riser_length))
        if spec.riser_length:
            riser = scene.objects[spec.name + "_riser"]
            vertices = [riser.matrix_world @ v.co for v in riser.data.vertices]
            assert Vector() in vertices and convergence in vertices
            assert min(v.z for v in vertices) == 0 and max(v.z for v in vertices) == convergence.z
        for i in range(16):
            obj = scene.objects[f"{spec.name}_line_{i:02d}"]
            vertices = [obj.matrix_world @ v.co for v in obj.data.vertices]
            assert convergence in vertices and min(v.z for v in vertices) == convergence.z
            ends = [v for v in vertices if isclose((v - convergence).length, spec.line_length, abs_tol=1e-5)]
            assert len({tuple(v) for v in ends}) == spec.gores // 16
            assert all(min((end - p).length for p in points) < 1e-5 for end in ends)
            for end in ends:
                span = end - convergence
                hit, _, _, _ = canopy_surface.ray_cast(convergence, span.normalized(), span.length - .001)
                assert hit is None, f"{obj.name} crosses canopy before its attachment"
        print(f"Verified {spec.name}: origin, axis, bounds, all cord endpoints", flush=True)
        if folder:
            height = max(p.z for p in points)
            width = max(height, 2 * spec.radius) * 1.08
            center = (0, 0, height / 2)
            views = {
                spec.name + "_front": (center, (0, -2 * width, 0), width),
                spec.name + "_side": (center, (2 * width, 0, 0), width),
                spec.name + "_top": ((0, 0, height), (0, 0, 2 * width), 2.35 * spec.radius),
                spec.name + "_oblique": (center, (-width, -2 * width, .95 * width), width),
            }
            if spec.riser_length:
                views[spec.name + "_photo"] = (center, (0, -2 * width, -.39 * width), width)
            L.render4(folder, views=views, pixels=420, samples=8)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--review-dir", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    repo = Path(__file__).resolve().parents[3]
    path = repo / ("frontend/public/assets/models/chronicle/library/recovery/"
                   "capsule_parachutes_2.glb")
    if args.review_dir:
        args.review_dir.mkdir(parents=True, exist_ok=True)
    build()
    with TemporaryDirectory(prefix="capsule-parachutes-2-") as temp:
        staged = Path(temp) / path.name
        L.export(
            staged, asset="Soyuz and Shenzhou capsule parachutes", references=REFERENCES,
            reference_dimensions_m={spec.name: dimensions(spec) for spec in CANOPIES},
            articulation={},
            notes="Each scene root is independently cloneable. The capsule attachment is at its origin "
                  "and the inflated canopy is on glTF +Y. Soyuz risers run from the origin to the "
                  "shroud-line convergence point. The shipped zero scale hides all roots. "
                  "Meshes show the inflated state with no reefing, pilot chutes or reserve canopies.",
            approximations=NOTES,
            supplied_photo_references=["soyuz_chute_wide.jpg", "soyuz_chute_zoom.jpg"],
        )
        collapse_roots(staged)
        validate_export(staged)
        verify_import_and_render(staged, None)
        path.write_bytes(staged.read_bytes())
        path.with_suffix(".SOURCE.json").write_bytes(staged.with_suffix(".SOURCE.json").read_bytes())
    if args.review_dir:
        verify_import_and_render(path, args.review_dir)


if __name__ == "__main__":
    main()
