"""Build BEAM in its expanded 2016 configuration."""
import sys
from math import cos, pi, sin, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import _lib as L
from soyuz_ms import DOCK_ROTATION, orient


def build():
    L.reset()
    root = L.node("BEAM")
    shell = L.node("pressure_shell", parent=root)
    aft = L.node("attach_aft", parent=root)
    fore = L.node("attach_fore", (0, 0, 4), root)
    fabric = L.pbr("beta_cloth", "d7d4c8", .015, .89)
    seam = L.pbr("blanket_overlap", "c5c4b9", .02, .85)
    lip = L.pbr("blanket_edging", "aaa99d", .05, .79)
    alloy = L.pbr("bulkhead_alloy", "a5a6a3", .50, .43)
    steel = L.pbr("machined_metal", "c2c4bf", .65, .35)
    recess = L.pbr("recess", "43494b", .26, .71)
    mounts = L.pbr("restraint_hardware", "6f7270", .28, .63)

    # A tensioned barrel with narrow fabric overlap lines and folds at the shoulders.
    profile = [(1.05,.31), (1.23,.36), (1.36,.44), (1.47,.57), (1.55,.75),
               (1.58,.89), (1.60,1.10), (1.595,1.31), (1.590,1.59), (1.596,1.88),
               (1.60,2.16), (1.595,2.43), (1.60,2.70), (1.58,2.98),
               (1.54,3.19), (1.47,3.36), (1.36,3.50), (1.22,3.59), (1.05,3.64)]
    steps = 80
    vertices = []
    for j, (radius, z) in enumerate(profile):
        for i in range(steps):
            a = i*tau/steps
            shoulder = max(0, 1-min(j, len(profile)-1-j)/7)
            pleat = (.005+.027*shoulder)*sin(10*a+.30*sin(j*.79))**4
            channel = .008 if i % 10 == 1 else 0
            r = radius-pleat-channel
            vertices.append((r*cos(a), r*sin(a), z))
    cloth_faces, seam_faces = [], []
    for j in range(len(profile)-1):
        for i in range(steps):
            k = (i+1)%steps
            face = (j*steps+i, j*steps+k, (j+1)*steps+k, (j+1)*steps+i)
            (seam_faces if i % 10 == 0 or j in (4, 13) else cloth_faces).append(face)
    for material, faces in ((fabric, cloth_faces), (seam, seam_faces)):
        used = sorted({i for face in faces for i in face})
        index = {v: i for i, v in enumerate(used)}
        L.mesh(shell, material, [vertices[i] for i in used],
               [tuple(index[i] for i in face) for face in faces], smooth=True)
    L.lathe(shell, lip, [(1.048,.29), (1.067,.30), (1.083,.319)], 48)
    L.lathe(shell, lip, [(1.087,3.628), (1.061,3.648), (1.045,3.663)], 48)
    for i in range(8):
        angle = (i+.5)*tau/8
        for z in (.57, 3.36):
            radius = 1.47
            c, s = cos(angle), sin(angle)
            L.plate(shell, mounts, (radius*c,radius*s,z), (.040,.13,.17), angle)
            L.plate(shell, lip, ((radius+.014)*c,(radius+.014)*s,z), (.016,.20,.10), angle)

    # Station end: the bolted Common Berthing Mechanism and its recessed hatch.
    L.lathe(aft, alloy, [(.81,0), (1.012,0), (1.035,.055), (1.035,.25),
                        (1.054,.29), (1.054,.32)], 48)
    L.lathe(aft, steel, [(.81,.10), (.795,.065), (.795,0), (.81,0)], 48)
    L.cylinder(aft, recess, .796, .097, .111, 48)
    L.plate(aft, alloy, (0,0,.090), (1.04,1.04,.018), pi/4)
    for i in range(16):
        angle = i*tau/16
        L.cylinder(aft, steel, .033, .002, .023, 8, (.928*cos(angle), .928*sin(angle)))
        if i % 4 == 0:
            L.plate(aft, recess, (.845*cos(angle),.845*sin(angle),.027), (.065,.16,.052), angle)

    # Free end: a closed bulkhead. Keep the existing attachment marker for compatibility.
    L.lathe(fore, alloy, [(1.053,3.621), (1.044,3.71), (.98,3.81),
                         (.89,3.90), (.83,3.936), (0,3.936)], 48)
    L.lathe(fore, steel, [(.92,3.874), (.935,3.902), (.90,3.924), (.86,3.923)], 48)
    L.cylinder(fore, recess, .239, 3.937, 3.965, 32)
    L.cylinder(fore, steel, .135, 3.964, 4, 24)
    for i in range(8):
        a = i*tau/8
        c, s = cos(a), sin(a)
        L.plate(fore, mounts, (.70*c,.70*s,3.949), (.27,.045,.024), a)
        L.cylinder(fore, steel, .033, 3.936, 3.971, 8, (.80*c,.80*s))
        angle = a+pi/8
        L.tube(fore, steel, (.52*cos(angle),.52*sin(angle),3.931),
               (.74*cos(angle),.74*sin(angle),3.959), .017, 6)

    L.merge()
    orient(aft, (0, 0, 1, 0))
    orient(fore, DOCK_ROTATION)
    L.export(
        L.ASSETS / "library/iss_additional/beam.glb", asset="BEAM",
        references=["https://www.nasa.gov/international-space-station/bigelow-expandable-activity-module-beam/",
                    "https://www.nasa.gov/image-article/bigelow-expandable-aerospace-module-beam/",
                    "https://www.nasa.gov/image-article/space-stations-expandable-habitat/"],
        reference_dimensions_m=dict(expanded_length=4.02336, expanded_diameter=3.23088,
                                    legacy_envelope_xyz=[3.2, 4, 3.2]),
        articulation={},
        estimated_details={
            "softgoods": "추정: 봉제선 개수와 간격, 띠의 색, 어깨 주름 깊이와 외장 고정구 배치.",
            "bulkheads": "추정: 자유단의 하드웨어·볼트 개수와 CBM 안쪽 해치 세부.",
        },
        notes="Expanded on-orbit exterior. The station interface is attach_aft at Y=0. "
              "attach_fore retains its legacy marker at Y=4 on the closed free bulkhead. Inflation is not rigged.",
    )


if __name__ == "__main__":
    if not (L.ASSETS.parents[4] / "docs/codex/chronicle-models/STOP").exists():
        build()
