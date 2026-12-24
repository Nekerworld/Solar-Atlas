"""Build the MER and Pathfinder EDL GLBs with Blender in background mode."""
import json
from math import atan2, cos, degrees, pi, sin, sqrt, tau
from pathlib import Path
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


PRESS = "https://www.jpl.nasa.gov/news/press_kits/merlandings.pdf"
DGB = "https://ntrs.nasa.gov/api/citations/20030064894/downloads/20030064894.pdf"
FLIGHT = "https://ntrs.nasa.gov/api/citations/20060028185/downloads/20060028185.pdf"
MER_ENTRY = "https://ntrs.nasa.gov/api/citations/20040095912/downloads/20040095912.pdf"
PF_LANDING = "https://www.jpl.nasa.gov/news/mars-pathfinder-concludes-primary-science-mission/"
STOP = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
OUTPUT = L.ASSETS / "library/mars_edl"
UP = Vector((0, 0, 1))
LANDER_Z = .395
LANDER_R = 1.105
LANDER_H = .85
MER_GROUND = .35
SEAM = .405
RADIAL = tuple(-pi / 2 + i * tau / 3 for i in range(3))


def polar(radius, angle, height=0):
    return Vector((radius * cos(angle), radius * sin(angle), height))


def gltf(point):
    return [round(float(value), 6) for value in (point[0], point[2], -point[1])]


def palette():
    specs = {
        "alloy": ("b9b8b1", .68, .38), "frame": ("777770", .58, .43),
        "dark": ("25282b", .25, .64), "gold": ("c99536", .63, .48),
        "foil": ("e8c45b", .53, .46), "gold_dark": ("98692b", .62, .51),
        "panel": ("252936", .36, .42), "cell": ("344454", .4, .34),
        "ceramic": ("ddd1b4", .05, .76), "ablator": ("99704f", .06, .79),
        "inner": ("665646", .15, .72), "tire": ("252526", .32, .6),
        "cloth": ("cab692", 0, .89), "cloth_light": ("d4c19f", 0, .91),
        "binding": ("302a25", .02, .84), "stitch": ("a99068", 0, .88),
        "canopy": ("ebe7d8", .02, .81), "canopy_alt": ("ddd7c7", .02, .82),
        "canopy_seam": ("c1b9a7", .02, .85), "cord": ("bbb3a1", .03, .8),
    }
    return {name: L.pbr(name, *spec) for name, spec in specs.items()}


def prism(node, material, points, thickness):
    shift = Vector(thickness)
    if (points[1] - points[0]).cross(points[2] - points[0]).dot(shift) < 0:
        points = points[::-1]
    size = len(points)
    faces = [tuple(reversed(range(size))), tuple(range(size, 2 * size))]
    faces.extend((i, (i + 1) % size, (i + 1) % size + size, i + size) for i in range(size))
    L.mesh(node, material, [p - shift / 2 for p in points] + [p + shift / 2 for p in points], faces)


def strap(node, material, points, width):
    vertices = []
    for i, (position, normal) in enumerate(points):
        tangent = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
        offset = normal.cross(tangent).normalized() * width / 2
        vertices.extend((position - offset, position + offset))
    L.mesh(node, material, vertices, [(i, i + 2, i + 3, i + 1) for i in range(0, len(vertices) - 2, 2)])


def tetrahedron(radius, height, base):
    return [polar(radius, a + pi / 3, base) for a in RADIAL] + [Vector((0, 0, base + height))]


def tetra_faces(corners):
    for indexes in ((0, 2, 1), (2, 0, 3), (0, 1, 3), (1, 2, 3)):
        a, b, c = (corners[i] for i in indexes)
        yield a, b, c, (b - a).cross(c - a).normalized()


def inflated_bags(node, corners, diameter, material, binding, stitching, variant):
    bulbs = []
    for face_index, (a, b, c, normal) in enumerate(tetra_faces(corners)):
        centroid = (a + b + c) / 3
        u = (b - a).normalized()
        v = normal.cross(u)
        spread = (1.53 if variant == "mer" else 1.39) if face_index == 0 else 1.27
        for i, j, k in ((.80, .10, .10), (.10, .80, .10), (.10, .10, .80),
                        (.45, .45, .10), (.45, .10, .45), (.10, .45, .45)):
            contact = centroid.lerp(a * i + b * j + c * k, spread)
            bulbs.append((contact, normal, u, v, face_index))

    bulb_radius = diameter * (.157 if variant == "mer" else .153)
    lift_center = diameter * .135
    base = corners[0].z

    def point(bulb, theta, phi, lift=0):
        contact, normal, u, v, face = bulb
        ripple = 1 + .024 * sin(6 * phi + .7 * face) * sin(theta) ** 2
        along_face = u * cos(phi) + v * sin(phi)
        direction = normal * cos(theta) + along_face * sin(theta)
        tangent_radius = bulb_radius * (1.18 if face == 0 else 1.0)
        position = (contact + normal * (lift_center + .79 * cos(theta) * bulb_radius)
                    + along_face * sin(theta) * tangent_radius * ripple)
        shoulder = min(1, max(0, (position.xy.length - .92) / .77))
        if face == 0:
            position.z += shoulder * (.16 + .49 * max(0, direction.z))
            # The inner shoulder turns down beneath the landing platform.
            inner = min(1, max(0, (1.43 - position.xy.length) / .31))
            position.z -= inner * max(0, position.z - base + .21)
        else:
            position.z -= shoulder * (.13 + .46 * max(0, -direction.z))
            # Open up the inner face around the enclosed equipment.
            radius = position.xy.length
            width = 1.23 if variant == "mer" else 1.14
            height = .15 if variant == "mer" else .49
            falloff = max(0, 1 - max(0, base - .10 - position.z, position.z - base - height) / .37)
            clearance = max(0, width - radius) * falloff
            position += Vector((position.x, position.y, 0)).normalized() * clearance
        return position + direction * lift

    segments, latitudes = 12, 6

    def lobe_vertices(bulb):
        return [point(bulb, 0, 0), *(point(bulb, pi * row / latitudes, tau * col / segments)
                for row in range(1, latitudes) for col in range(segments)), point(bulb, pi, 0)]

    # Recessed fabric joins the cushions beneath their visible contact edges.
    # The middle ring stays outside the enclosed hardware.
    depth = diameter * .20
    side = diameter * .258
    roof = corners[-1].z + diameter * .108
    L.lathe(node, material[0], [(0, base - depth), (side * .87, base - depth),
                               (side, base + .13), (side * .77, roof - .27),
                               (0, roof)], segments, caps=False)
    for index, bulb in enumerate(bulbs):
        verts = lobe_vertices(bulb)
        faces = []
        for j in range(segments):
            nxt = (j + 1) % segments
            faces.append((0, j + 1, nxt + 1))
            for i in range(latitudes - 2):
                lo = i * segments + 1
                faces.append((lo + j, lo + j + segments, lo + nxt + segments, lo + nxt))
            lo = 1 + (latitudes - 2) * segments
            faces.append((lo + j, len(verts) - 1, lo + nxt))
        L.mesh(node, material[(index + index // 6) % 2], verts, faces, True)
        _, normal, u, v, _ = bulb
        for course in range(3):
            phi = tau * (course * 4 + (1 if variant == "mer" else 0)) / segments
            path = []
            for row in range(5):
                theta = pi * row / latitudes
                outward = normal * cos(theta) + (u * cos(phi) + v * sin(phi)) * sin(theta)
                path.append((point(bulb, theta, phi, .008), outward))
            strap(node, binding, path, bulb_radius * .035)
        theta = pi * (2 + index % 2) / latitudes
        path = [(point(bulb, theta, tau * j / segments, .007),
                 normal * cos(theta) + (u * cos(tau * j / segments) + v * sin(tau * j / segments)) * sin(theta))
                for j in range(segments + 1)]
        strap(node, stitching, path, .013)


def packed_bags(node, corners, m, variant):
    for index, (a, b, c, normal) in enumerate(tetra_faces(corners)):
        center = (a + b + c) / 3
        a, b, c = (center.lerp(p, .975) for p in (a, b, c))

        def fabric(i, j):
            k = 1 - i - j
            edge = max(0, min(i, j, k))
            wrinkles = (.016 * sin(49 * i + 13 * j + index)
                        + .012 * sin(51 * j - 31 * i))
            bulge = (.073 if index == 0 else .095) * (min(1, 6 * edge) ** .62)
            distance = .080 if index == 0 else .075
            return a * i + b * j + c * k + normal * (distance + bulge + wrinkles)

        divisions = 10
        verts, grid = [], {}
        for i in range(divisions + 1):
            for j in range(divisions + 1 - i):
                grid[i, j] = len(verts)
                verts.append(fabric(i / divisions, j / divisions))
        faces = []
        for i in range(divisions):
            for j in range(divisions - i):
                faces.append((grid[i, j], grid[i + 1, j], grid[i, j + 1]))
                if i + j < divisions - 1:
                    faces.append((grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]))
        L.mesh(node, m["cloth_light" if index % 2 else "cloth"], verts, faces, True)
        for u, v in (((.06, .06), (.88, .06)), ((.88, .06), (.06, .88)), ((.06, .88), (.06, .06))):
            path = []
            for i in range(17):
                t = i / 16
                a_coord = (u[0] * (1 - t) + v[0] * t) * divisions
                b_coord = (u[1] * (1 - t) + v[1] * t) * divisions
                x, y = int(a_coord), int(b_coord)
                f, g = a_coord - x, b_coord - y
                if f + g <= 1:
                    p = verts[grid[x, y]] * (1 - f - g) + verts[grid[x + 1, y]] * f + verts[grid[x, y + 1]] * g
                else:
                    p = (verts[grid[x + 1, y + 1]] * (f + g - 1) + verts[grid[x, y + 1]] * (1 - f)
                         + verts[grid[x + 1, y]] * (1 - g))
                path.append((p + normal * .008, normal))
            strap(node, m["binding"], path, .033 if variant == "mer" else .043)


def parachute(node, at, nominal, variant, m):
    # NASA AIAA 2003-2129 Table 1, 1.6 Viking and MPF pattern proportions.
    mer = variant == "mer"
    skirt_r = nominal * (.628 if mer else .563) / 2
    disk_r = nominal * (.628 if mer else .624) / 2
    vent = nominal * (.070 if mer else .063) / 2
    skirt_height = sqrt((1.68 * nominal) ** 2 - skirt_r ** 2)
    band_top = skirt_height + nominal * (.194 if mer else .233)
    disk_edge = band_top + nominal * (.042 if mer else .037)
    line_count, subdivisions = 32, 2

    def fabric(profile, crown=False):
        total = line_count * subdivisions
        vertices = []
        for ring, (radius, height) in enumerate(profile):
            for col in range(total):
                a = tau * col / total
                billow = sin(pi * (col % subdivisions) / subdivisions) ** 2
                bulge = billow * sin(pi * ring / (len(profile) - 1))
                vertices.append(at + polar(radius + .048 * bulge, a, height + (.058 * bulge if crown else 0)))
        primary, alternate = [], []
        for gore in range(line_count):
            faces = alternate if gore % 5 == 0 else primary
            for ring in range(len(profile) - 1):
                for k in range(subdivisions):
                    col = gore * subdivisions + k
                    nxt = (col + 1) % total
                    p, q = ring * total, (ring + 1) * total
                    faces.append((p + col, p + nxt, q + nxt, q + col))
        for material, faces in ((m["canopy"], primary), (m["canopy_alt"], alternate)):
            indexes = sorted({i for face in faces for i in face})
            remap = {old: new for new, old in enumerate(indexes)}
            L.mesh(node, material, [vertices[i] for i in indexes],
                   [tuple(remap[i] for i in face) for face in faces], True)

    fabric([(skirt_r, skirt_height), (skirt_r * 1.032, skirt_height + (band_top - skirt_height) * .42),
            (skirt_r, band_top)])
    fabric([(disk_r, disk_edge), (disk_r * .89, disk_edge + nominal * .071),
            (disk_r * .68, disk_edge + nominal * .111), (disk_r * .42, disk_edge + nominal * .131),
            (vent, disk_edge + nominal * .140)], True)
    for i in range(line_count):
        a = tau * i / line_count
        bottom = at + polar(skirt_r, a, skirt_height)
        lip = at + polar(skirt_r, a, band_top)
        edge = at + polar(disk_r, a, disk_edge)
        L.tube(node, m["cord"], at, bottom, .010, 3)
        L.tube(node, m["cord"], lip, edge, .010, 3)
    for radius, height in ((skirt_r, skirt_height), (skirt_r, band_top), (disk_r, disk_edge),
                           (vent, disk_edge + nominal * .14)):
        L.lathe(node, m["canopy_seam"], [(radius + .005, at.z + height - .013),
                (radius + .008, at.z + height + .015)], line_count * subdivisions, xy=at.xy)
    return {"nominal_parachute_diameter": nominal, "projected_canopy_diameter_approx": 2 * max(disk_r, skirt_r * 1.032 + .048),
            "suspension_lines_approx": line_count, "suspension_line_length_approx": round(1.68 * nominal, 4),
            "canopy_top_from_confluence_approx": round(disk_edge + nominal * .14, 4)}


def bridle(node, upper, length, m, variant):
    split = upper - UP * (length - .30)
    L.tube(node, m["binding"], upper, split, .014 if variant == "mer" else .012, 8)
    L.tube(node, m["alloy"], split - UP * .037, split + UP * .037, .042, 10)
    for a in RADIAL:
        eye = upper + polar(.10 if variant == "mer" else .12, a, -length)
        L.tube(node, m["cord"], split, eye, .012, 6)
        L.tube(node, m["alloy"], eye, eye + UP * .043, .022, 8)


def recovery(variant, corners, bag_mount, upper, chute_mount, m):
    mer = variant == "mer"
    bags = L.node("airbags", bag_mount)
    folded = L.node("airbags_deflated", bag_mount)
    inflated_bags(bags, corners, 5.45 if mer else 5.80, (m["cloth"], m["cloth_light"]), m["binding"], m["stitch"], variant)
    packed_bags(folded, corners, m, variant)
    parachute_root = L.node("chute", chute_mount)
    chute_dimensions = parachute(parachute_root, chute_mount, 14.1 if mer else 12.7, variant, m)
    bridle_root = L.node("bridle", upper)
    bridle(bridle_root, upper, 20, m, variant)
    return chute_dimensions


def ring(node, material, radius, z, height, width=.025, steps=36):
    L.lathe(node, material, [(radius - width, z), (radius, z), (radius, z + height),
                            (radius - width, z + height), (radius - width, z)], steps)


def mer_shell(m):
    heatshield = L.node("heatshield", (0, 0, SEAM))
    backshell = L.node("backshell", (0, 0, SEAM))
    outer = [(0, -.074), (.12, -.063), (.235, -.032), (.51, .068), (.88, .202),
             (1.195, .317), (1.286, .352), (1.315, .374), (1.325, .395), (1.325, SEAM)]
    inner = [(1.325, SEAM), (1.300, SEAM), (1.273, .373), (.88, .220), (.51, .106),
             (.235, .008), (.12, -.024), (0, -.035)]
    L.lathe(heatshield, m["ablator"], outer, 36)
    L.lathe(heatshield, m["inner"], inner, 36)
    aft = [(1.300, SEAM + .001), (1.324, SEAM + .001), (1.324, .453), (1.298, .504), (.99, .902),
           (.69, 1.163), (.355, 1.317), (.245, 1.366)]
    L.lathe(backshell, m["ceramic"], aft, 36)
    L.lathe(backshell, m["inner"], [aft[-1], (.222, 1.338), (.338, 1.293), (.667, 1.137),
                                    (.961, .879), (1.268, .490), (1.287, .448), aft[0]], 36)
    L.lathe(backshell, m["alloy"], [(.222, 1.339), (.245, 1.366), (.213, 1.412),
                                    (.115, 1.438), (0, 1.438)], 24)
    for i in range(6):
        a = tau * i / 6
        L.plate(heatshield, m["alloy"], polar(1.249, a, .390), (.058, .075, .025), a)
    for a in RADIAL:
        pos = polar(.73, a, .998)
        L.tube(backshell, m["frame"], pos, pos - UP * .145, .074, 12)
        L.tube(backshell, m["dark"], pos - UP * .164, pos - UP * .143, .052, 12)
        mount = polar(1.08, a + .24, .786)
        L.beam(backshell, m["alloy"], mount, mount + polar(.09, a + .24), .065)
    for a in (.4, 3.2):
        foot = polar(.395, a, 1.293)
        tip = foot + polar(.17, a, .019)
        L.tube(backshell, m["frame"], foot, tip, .015, 8)
        L.tube(backshell, m["alloy"], tip, tip + polar(.14, a, -.05), .006, 6)
    for a in RADIAL:
        L.tube(backshell, m["alloy"], polar(.349, a, 1.304), polar(.390, a, 1.316), .013, 8)
    return backshell


def mer_cruise(m):
    stage = L.node("cruise_stage", (0, 0, 1.330))
    ring(stage, m["alloy"], 1.325, 1.290, .118, .034)
    ring(stage, m["frame"], 1.287, 1.300, .071, .031)
    ring(stage, m["alloy"], .402, 1.330, .122, .036)
    L.lathe(stage, m["alloy"], [(.252, 1.447), (.408, 1.447), (.411, 1.478),
                                 (.255, 1.478), (.252, 1.447)], 32)
    L.cylinder(stage, m["alloy"], .253, 1.439, 1.476, 32)
    L.cylinder(stage, m["frame"], .113, 1.476, 1.484, 24)
    for i in range(12):
        a = tau * i / 12
        for z in (1.347, 1.407):
            L.beam(stage, m["alloy"], polar(.39, a, z), polar(1.297, a, z), .034, .047)
        L.beam(stage, m["frame"], polar(.56, a, 1.333), polar(1.24, a + .18, 1.397), .024)
        L.plate(stage, m["foil" if i % 3 == 0 else "gold_dark"], polar(.76, a + .25, 1.365),
                (.37, .278, .078), a + .25)
        for radius, rows in ((.60, 3), (.84, 4), (1.10, 5)):
            for row in range(rows):
                angle = a + .06 + (row + .5) * .40 / rows
                center = polar(radius, angle, 1.420)
                radial = polar(.1025, angle)
                tangent = polar(radius * .185 / rows, angle + pi / 2)
                L.mesh(stage, m["cell" if (i + row) % 4 else "panel"],
                       [center - radial - tangent, center + radial - tangent,
                        center + radial + tangent, center - radial + tangent], [(0, 1, 2, 3)])
        L.beam(stage, m["foil"], polar(.43, a + .03, 1.331), polar(1.27, a + .03, 1.331), .013)
        L.plate(stage, m["dark"], polar(.36, a, 1.485), (.032, .027, .012), a)
    for a in (.69, .69 + pi):
        p = polar(1.202, a, 1.258)
        L.plate(stage, m["gold"], p + UP * .023, (.235, .128, .118), a)
        for turn in (-.28, .28):
            L.tube(stage, m["alloy"], p, p + polar(.14, a + turn), .044, 10)
    return stage


def mer_rover(lander, m):
    deck = LANDER_Z + .037
    wheels = L.node("rover_stowed", (0, 0, deck), lander)
    L.plate(wheels, m["gold"], (0, .008, deck + .161), (.418, .515, .179))
    L.plate(wheels, m["foil"], (0, .008, deck + .262), (.445, .555, .023))
    for side in (-1, 1):
        axis = Vector((side, 0, 0))
        for i, y in enumerate((-.254, -.012, .218)):
            center = Vector((side * (.252 if i != 2 else .225), y, deck + .123))
            width = .056
            rim = Matrix.Translation(center) @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
            L.lathe(wheels, m["tire"], [(.106, -width / 2), (.123, -width / 2), (.123, width / 2),
                                      (.106, width / 2)], 16, transform=rim)
            L.lathe(wheels, m["foil"], [(.105, -.027), (.104, .029), (.087, .034)], 16, transform=rim)
            L.cylinder(wheels, m["alloy"], .052, .006, .037, 12, transform=rim)
            for j in range(7):
                a = tau * j / 7
                p = [rim @ polar(r, a + da, .032) for r, da in ((.050, -.10), (.088, -.07),
                                                               (.088, .07), (.050, .10))]
                L.mesh(wheels, m["frame"], p, [(0, 1, 2, 3)])
            L.beam(wheels, m["alloy"], center - axis * .043,
                   (side * .174, y * .64, deck + .221), .031)
        for j in range(4):
            L.plate(wheels, m["frame"], (side * .212, -.203 + j * .126, deck + .18), (.013, .054, .068))
    # The folded solar wings are distinct from the lander's three petals.
    for side in (-1, 1):
        pts = [Vector((side * .225, -.200, deck + .276)), Vector((side * .225, .188, deck + .276)),
               Vector((side * .048, .089, deck + .603)), Vector((side * .048, -.098, deck + .603))]
        outward = (pts[1] - pts[0]).cross(pts[3] - pts[0]).normalized() * side
        if side < 0:
            pts.reverse()
        prism(wheels, m["foil"], pts, outward * .015)
        for row in range(7):
            for col in range(5):
                # Local bilinear grid on the outward face of the folded wing.
                t0, t1 = .15 + row * .092, .15 + row * .092 + .086
                u0, u1 = .10 + col * .16, .10 + col * .16 + .15
                a, b, c, d = pts
                p = [a.lerp(b, u).lerp(d.lerp(c, u), t) + outward * .009
                     for u, t in ((u0, t0), (u1, t0), (u1, t1), (u0, t1))]
                L.mesh(wheels, m["gold_dark" if (col + row) % 5 == 0 else "gold"], p, [(0, 1, 2, 3)])
        for a, b in zip(pts, pts[1:] + pts[:1]):
            L.beam(wheels, m["alloy"], a, b, .014)
    L.tube(wheels, m["alloy"], (-.04, -.192, deck + .31), (.064, .205, deck + .344), .028, 10)
    L.plate(wheels, m["dark"], (.064, .205, deck + .344), (.126, .062, .069))
    for x in (-.121, .121):
        L.tube(wheels, m["alloy"], (x, -.29, deck + .21), (x, -.28, deck + .294), .022, 8)
    return wheels


def mer_lander(m, corners):
    lander = L.node("lander")
    base = [p.copy() for p in corners[:3]]
    prism(lander, m["frame"], [p - UP * .020 for p in base], UP * .038)
    prism(lander, m["alloy"], [p * .88 + UP * (LANDER_Z * .12 + .003) for p in base], UP * .009)
    for x in (-.25, .25):
        L.plate(lander, m["frame"], (x, -.012, LANDER_Z + .020), (.043, .57, .034))
    for a in RADIAL:
        bottom = polar(.31, a, MER_GROUND)
        L.cylinder(lander, m["frame"], .062, bottom.z, LANDER_Z - .033, 10, xy=bottom.xy)
    pivots = {}
    close_angle = atan2(LANDER_H, -LANDER_R / 2)
    for i, a in enumerate(RADIAL):
        pivot = polar(LANDER_R / 2, a, LANDER_Z)
        tangent = polar(1, a + pi / 2)
        normal = polar(1, a)
        petal = L.node(f"petal_{i}", pivot, lander)
        width = sqrt(3) * LANDER_R
        length = sqrt(LANDER_H ** 2 + (LANDER_R / 2) ** 2)
        polygon = [(-.5 * width + .085, .027), (.5 * width - .085, .027),
                   (.092 * width, length * .76), (.037 * width, length * .85),
                   (-.037 * width, length * .85), (-.092 * width, length * .76)]
        points = [pivot + normal * along + tangent * across for across, along in polygon]
        prism(petal, m["alloy"], points, UP * .03)
        center = sum(points, Vector()) / len(points)
        gasket = [center.lerp(p, .91) + UP * .017 for p in points]
        prism(petal, m["dark"], gasket, UP * .002)
        for u, v in zip(points, points[1:] + points[:1]):
            L.beam(petal, m["frame"], u - UP * .020, v - UP * .020, .025)
        for j, fraction in enumerate((.24, .48, .68)):
            mid = pivot + normal * (length * fraction) - UP * .025
            w = width * (1 - fraction) * .43
            L.beam(petal, m["foil"] if j == 0 else m["frame"], mid - tangent * w, mid + tangent * w, .017)
        for offset in (-.32, .32):
            a_hinge = pivot + tangent * (offset * width)
            L.tube(lander, m["alloy"], a_hinge - tangent * .027, a_hinge + tangent * .027, .015, 8)
        petal.rotation_mode = "AXIS_ANGLE"
        petal.rotation_axis_angle = (-close_angle, *tangent)
        pivots[petal.name] = {"axis": gltf(tangent), "retracted_deg": 0, "deployed_deg": round(degrees(close_angle), 6)}
    mer_rover(lander, m)
    L.node("attach_rover", (0, 0, LANDER_Z + .0535), lander)
    return lander, pivots


def suppress_roots(path, names):
    # Preserve child transforms by changing the scale after Blender exports,
    # as in capsule-parachutes-2.py.
    original = path.read_bytes()
    size = struct.unpack_from("<I", original, 12)[0]
    doc = L.glb(path)
    roots = {doc["nodes"][i]["name"]: doc["nodes"][i] for i in doc["scenes"][doc["scene"]]["nodes"]}
    for name in names:
        roots[name]["scale"] = [0, 0, 0]
    chunk = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf8")
    chunk += b" " * (-len(chunk) % 4)
    binary = original[20 + size:]
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20 + len(chunk) + len(binary), len(chunk), b"JSON")
                     + chunk + binary)


def build(variant):
    L.reset()
    m = palette()
    mer = variant == "mer"
    if mer:
        corners = tetrahedron(LANDER_R, LANDER_H, LANDER_Z)
        mer_shell(m)
        mer_cruise(m)
        _, articulation = mer_lander(m, corners)
        mount = Vector((0, 0, 0))
        upper = Vector((0, 0, 1.270))
        chute = Vector((0, 0, 1.438))
        hidden = ["chute", "bridle", "airbags"]
        dimensions = {"entry_diameter": 2.65, "cruise_vehicle_height_approx": 1.6,
                      "closed_lander_base_circumradius_approx": LANDER_R,
                      "closed_lander_height_approx": LANDER_H, "landing_ground_y": 0,
                      "deployed_rover_existing_bounds_min": [-1.13, -.0165, -.8615],
                      "deployed_rover_existing_bounds_max": [1.13, 1.655, 1.225]}
        references = [PRESS, MER_ENTRY, DGB, FLIGHT, "https://www.jpl.nasa.gov/news/how-to-land-softly-on-a-hard-planet/",
                      "https://science.nasa.gov/resource/mars-exploration-rovers-rover-1-in-cruise-stage/",
                      "https://www.jpl.nasa.gov/images/pia04852-air-bag-installation/",
                      "https://www.jpl.nasa.gov/images/pia07224-opportunitys-heat-shield-in-color-sol-335/"]
        notes = ("Default MER pose is cruise with folded petals, rover and packed airbags. "
                 "Petals open about the published glTF axis in lander coordinates, adding the angle to the rest quaternion. "
                 "Keep the lander, packed or inflated bags, and separated bridle tip aligned using lander coordinates. "
                 "The deployed rover assets share the same zero anchor. At rover handoff hide rover_stowed. "
                 "attach_rover corrects the measured wheel minimum on the base plate. On the ground use Y=0.0165 for the deployed rover origin.")
        approximations = {
            "cruise_stage": "추정: sector count and internal bay layouts, panel grid and rear thruster cluster dimensions. Frame and central ring follow supplied views.",
            "backshell": "추정: TPS cream shade, equipment openings, cover and antenna details, RAD/TIRS fittings and bracket dimensions.",
            "heatshield": "추정: original TPS color zoning, wall thickness, machined contours, underside details and separation mechanism sizes.",
            "lander_petals": "추정: hinge dimensions, flight clearances, triangular panel tapers, internal dark decks, aprons, mounts and foot support details.",
            "rover_stowed": "추정: exact solar wing shape, angles and exposed cell backing, wheel stowage positions, belly hardware and mast restraint. Six wheels and gold folded surfaces follow supplied photos.",
        }
    else:
        base_radius = 2 * .79
        corners = tetrahedron(base_radius, 1.18, .04)
        corners = [Matrix.Rotation(pi / 2, 3, "Z") @ point for point in corners]
        articulation = {}
        mount = Vector((0, 0, 0))
        upper = Vector((4, 0, 1.47))
        chute = Vector((4, 0, 1.8501))
        hidden = ["chute", "bridle", "airbags", "airbags_deflated"]
        dimensions = {"existing_lander_origin": [0, 0, 0], "existing_lander_foot_y": -.2604,
                      "existing_petal_hinge_radius": .79, "existing_backshell_exploded_origin": [4, .65, 0],
                      "existing_backshell_exploded_crown": [4, 1.8501, 0],
                      "packed_envelope_base_corner_radius_approx": base_radius,
                      "packed_envelope_height_approx": 1.18}
        references = [PF_LANDING, DGB, FLIGHT, "https://science.nasa.gov/mission/mars-pathfinder/",
                      "https://www.jpl.nasa.gov/news/mars-pathfinder-lander-and-rover-fully-integrated/"]
        notes = ("Match to mars_pathfinder_sojourner.glb. The legacy scene displays aeroshell at X=4 m and open lander at X=0 m. "
                 "Use the existing backshell translation delta for chute and bridle when assembling the entry scene. "
                 "For both airbag states use the lander origin and conceal the legacy deployed legs, open petals and rover. "
                 "The legacy lander body is a simplified wider cylinder and has no matching stowed petal pose. "
                 "For the packed state also conceal the legacy lander body and show the packed textile as the visible flight envelope. "
                 "Both bags are alternate states.")
        approximations = {
            "packed_fit": "추정: directly measured legacy hinge radius and phase origin are preserved. The packed tetrahedral flight shape is inferred from the supplied photo and is not a cover for the legacy deployed footprint.",
            "bridle_anchor": "추정: backshell ceiling attachment Y=1.47 m in the exploded source coordinates. Y=1.8501 m is the measured parachute cover top.",
        }
    dimensions.update(recovery(variant, corners, mount, upper, chute, m))
    dimensions.update(lander_bridle_length=20, airbag_groups=4, lobes_per_group=6,
                      inflated_airbag_nominal_diameter=5.45 if mer else 5.8)
    approximations.update({
        "airbags": "추정: MER inflated diameter, individual lobe radii, pressure-flattened shoulders, recessed fabric between groups, and seam and tendon routing. The supplied test photo shows contiguous groups of six lobes, beige fabric and dark restraints.",
        "airbags_deflated": "추정: crease placement, local cloth thickness, folds and fastening pattern. Shape represents packed cloth before inflation.",
        "chute": "추정: canopy fabric color, gore repetition, suspension-line count based on tunnel models, in-flight bulge and line thickness. DGB proportions follow the test report. The short canopy-to-backshell connecting rig is simplified to a direct connection at the crown.",
        "bridle": "추정: strap cross section, swivel and lower bifurcation hardware. Fully extended from the backshell attachment in glTF −Y.",
    })
    lander_attach = corners[-1].copy()
    L.merge()
    # Preserve the measured diameter of the previous inflated geometry,
    # including the raised seams and restraint bands.
    bag_meshes = bpy.data.objects["airbags"].children
    points = np.array([tuple(v.co) for child in bag_meshes for v in child.data.vertices])
    measured = sqrt(max(float(np.max(np.sum((points[i:i + 64, None] - points[None, :]) ** 2, axis=2)))
                        for i in range(0, len(points), 64)))
    span = 5.4575 if mer else 5.8091
    factor = span / measured
    center = corners[0].z
    transform = Matrix.Translation((0, 0, center)) @ Matrix.Scale(factor, 4) @ Matrix.Translation((0, 0, -center))
    for child in bag_meshes:
        child.data.transform(transform)
    dimensions["inflated_airbag_mesh_diameter"] = span
    if mer:
        for child in bpy.data.objects["rover_stowed"].children:
            child.data.transform(Matrix.Diagonal((.88, .88, 1, 1)))
        for name in ("lander", "airbags", "airbags_deflated"):
            for child in bpy.data.objects[name].children:
                child.location.z -= MER_GROUND
        for name in ("heatshield", "backshell", "cruise_stage", "chute", "bridle"):
            bpy.data.objects[name].location.z -= MER_GROUND
        lander_attach.z -= MER_GROUND
    path = OUTPUT / f"{variant}_edl.glb"
    L.export(path, asset="Mars Exploration Rover entry, descent and landing" if mer else "Mars Pathfinder EDL equipment",
             references=references, reference_dimensions_m=dimensions, articulation=articulation, notes=notes,
             approximations=approximations, supplied_photo_references=["mer_pf.jpg"],
             hidden_roots_default=hidden, hidden_root_scale=[0, 0, 0], active_root_scale=[1, 1, 1],
             chute_confluence_origin_local_m=[0, 0, 0], chute_direction_gltf=[0, 1, 0],
             bridle_tip_offset_gltf_m=[0, -20, 0], bridle_attach_lander_gltf_m=gltf(lander_attach))
    suppress_roots(path, hidden)
    print("FINAL", path.name, path.stat().st_size, flush=True)


if __name__ == "__main__":
    for mission in ("mer", "pathfinder"):
        if STOP.exists():
            print(f"STOP present. Skipping {mission}.", flush=True)
            break
        build(mission)
