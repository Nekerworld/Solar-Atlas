"""Build the Tianwen-1 disk-gap-band parachute in Blender background mode."""
from argparse import ArgumentParser
from math import cos, sin, sqrt, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from mars_edl import STOP, suppress_roots


ATTACH_Y = 1.9201
PATH = L.ASSETS / "library/mars_edl/tianwen_1_chute.glb"
STEPS = 144
LINES = 48


def panel_surface(root, paint, rings, color):
    faces = [[] for _ in paint]
    for i in range(len(rings) - 1):
        for j in range(STEPS):
            k = (j + 1) % STEPS
            faces[color(i, j)].append((i*STEPS+j, i*STEPS+k,
                                      (i+1)*STEPS+k, (i+1)*STEPS+j))
    vertices = [v for ring in rings for v in ring]
    for material, group in zip(paint, faces):
        if group:
            L.mesh(root, material, vertices, group, True)


def ring(radius, z, scallop=0):
    return [(radius*cos(tau*j/STEPS), radius*sin(tau*j/STEPS),
             z + scallop*(1-cos(tau*j*LINES/STEPS))/2)
            for j in range(STEPS)]


def build():
    L.reset()
    L.node("attach_chute", (0, 0, ATTACH_Y))
    chute = L.node("chute")
    white = L.pbr("ivory_cloth", "e2ded3", rough=.82)
    red = L.pbr("vermilion_cloth", "b63d36", rough=.81)
    blue = L.pbr("blue_edge_tape", "506b8a", rough=.81)
    cord = L.pbr("cord", "c1bab0", rough=.84)
    metal = L.pbr("swivel", "817f76", .72, .34)

    # Keep published lengths along the suspension system. The projected diameter
    # and crown height describe the inflated fabric, with a separate open gap.
    bridle, riser, line = 1.5, 4., 27.15
    radial = 6.3
    skirt = bridle + riser + sqrt(line**2 - radial**2)
    band = [ring(radial, skirt, .19), ring(6.36, skirt+.08, .18),
            ring(6.23, skirt+.72, .10), ring(5.99, skirt+1.48, .12),
            ring(5.93, skirt+1.62, .28), ring(5.88, skirt+1.68, .29)]
    disk = [ring(r, skirt+h, scallop) for r, h, scallop in
            [(5.52, 2.30, .13), (5.49, 2.40, .12), (5.24, 3.05, .08),
             (4.78, 3.62, .05), (4.14, 4.09, .035), (3.30, 4.43, .02),
             (2.41, 4.67, .015), (1.51, 4.81, .005), (.63, 4.88, 0),
             (.56, 4.885, 0)]]
    panel_surface(chute, (white, red, blue), band,
                  lambda i, j: 2 if i in (0, 4) and j//12 % 2 == 0 else j//12 % 2)
    panel_surface(chute, (white, red), disk, lambda i, j: j//12 % 2)
    confluence = (0, 0, bridle + riser)
    for j in range(0, STEPS, STEPS//LINES):
        L.tube(chute, cord, confluence, band[0][j], .018, 5)
        L.tube(chute, cord, band[-1][j], disk[0][j], .024, 5)
    L.cylinder(chute, cord, .035, 0., bridle, 12)
    L.cylinder(chute, cord, .043, bridle, bridle + riser, 12)
    L.lathe(chute, metal, [(.041, bridle-.047), (.067, bridle-.023),
                          (.067, bridle+.023), (.046, bridle+.047)], 16)
    L.export(
        PATH, asset="Tianwen-1 / Zhurong disk-gap-band parachute",
        references=[
            "https://doi.org/10.34133/2022/9805457",
            "https://www.cnsa.gov.cn/n6758823/n6758838/c6812290/content.html",
            "https://htfhyyg.spacejournal.cn/cn/article/pdf/preview/10.3969/j.issn.1009-8518.2022.03.002.pdf#page=2",
            "https://dds.sciengine.com/cfs/files/pdfs/1674-7259/30993F6BD3E4441084EEB7B6418F9F17.pdf#page=10",
        ],
        reference_dimensions_m=dict(entry_diameter=3.408, entry_attachment_y=ATTACH_Y,
                                    nominal_diameter=15.96, vent_diameter=1.12,
                                    flat_disk_diameter=11.53, nominal_gap=.69, nominal_band=1.94,
                                    suspension_line_length=line, riser_length=riser, bridle_length=bridle,
                                    inflated_max_diameter_approx=12.72),
        articulation={"chute": {"rest_scale": [0, 0, 0], "deployed_scale": [1, 1, 1]}},
        nominal_area_m2=200,
        notes="Align the standalone chute root with attach_chute in entry-model coordinates. "
              "The (+Y) riser/bridle starts at the local zero convergence datum, as in the recovery library. "
              "The shroud fan starts 5.5 m above it. Exported chute is hidden by zero root scale.",
        approximations={
            "canopy": "추정: inflated projection, rise, scallop amplitude, and exact number of gores.",
            "paint": "추정: flight textile hues, number and phase of colored sectors, blue tape placement. "
                     "Alternating red and off-white with local blue trim follows the drop-test photo.",
            "suspension": "추정: shroud count and line thickness, swivel shape, and a single central bridle.",
        },
    )
    suppress_roots(PATH, ("chute",))


def verify(review):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(PATH))
    chute = bpy.data.objects["chute"]
    marker = bpy.data.objects["attach_chute"]
    assert chute.scale.length == 0 and chute.location.length == 0 and chute.parent is None
    assert abs(marker.location.z - ATTACH_Y) < 1e-6
    chute.scale = (1, 1, 1)
    chute.location = marker.location
    bpy.context.view_layer.update()
    points = [obj.matrix_world @ v.co for obj in chute.children for v in obj.data.vertices]
    assert abs(min(v.z for v in points) - ATTACH_Y) < 1e-5
    assert abs(2*max(v.xy.length for v in points) - 12.72) < 1e-4
    assert max(v.z for v in points) < ATTACH_Y + 38.
    assert any(abs((v - Vector((0, 0, ATTACH_Y+5.5))).length - 27.15) < 1e-5 for v in points)
    # The two bounds share the attachment plane. All deployed geometry is above it.
    bpy.ops.import_scene.gltf(filepath=str(L.ASSETS / "library/payloads/tianwen_1_entry.glb"))
    cap = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH' and obj.parent != chute]
    assert abs(max((o.matrix_world @ v.co).z for o in cap for v in o.data.vertices) - ATTACH_Y) < .0002
    print("Verified Tianwen-1: hidden root, +Y deployment, suspension length, and entry interface")
    if review:
        review.mkdir(parents=True, exist_ok=True)
        target = (0, 0, 20)
        crown = (0, 0, 35.5)
        L.render4(review, dict(front=(target, (0,-80,0), 43), side=(target, (80,0,0), 43),
                              top=(crown, (0,0,50), 15), oblique=(target, (-25,-70,23), 43),
                              canopy=(crown, (0,-34,-21), 16)), pixels=500, samples=8)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--review-dir", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if not STOP.exists():
        build()
        verify(args.review_dir)
