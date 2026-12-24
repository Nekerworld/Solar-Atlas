"""Progress MS from the A7 Progress M exterior. Run with Blender in background mode."""
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Quaternion, Vector

import _lib as L
from _lib import beam, lathe, node, pbr, plate, tube
from _d1 import frame, replace_asset
import soyuz_family as family


def build(path):
    baseline = path.with_name("progress_m.glb")
    metadata = json.loads(baseline.with_suffix(".SOURCE.json").read_text(encoding="utf8"))
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(baseline))
    front = bpy.data.objects["orbital_module"]
    rear = bpy.data.objects["service_module"]
    dock = bpy.data.objects["dock"]
    for i in range(3):
        whip = bpy.data.objects[f"rendezvous_whip_{i}"]
        for item in [*whip.children, whip]:
            bpy.data.objects.remove(item, do_unlink=True)

    # Index the inherited nodes for the same absolute-coordinate builders
    # used in soyuz_family.py for Progress M.
    for owner in (front, rear, dock):
        L._origins[owner] = owner.matrix_world.translation.copy()
    dock_rotation = dock.rotation_quaternion.copy()
    dock_children = [(child, child.matrix_world.copy()) for child in dock.children]
    dock.rotation_quaternion = Quaternion()
    bpy.context.view_layer.update()
    for child, world in dock_children:
        child.matrix_world = world
    bpy.context.view_layer.update()

    m = {key: bpy.data.materials[value] for key, value in
         (("steel", "alloy"), ("engine", "nozzle_alloy"), ("dark", "recess"),
          ("radiator", "radiator"), ("reflector", "kurs_reflector"))}
    tan = pbr("kurs_na_antenna_cover", "c4ac83", .10, .62)
    white = pbr("sfok_led_diffuser", "dcded3", .12, .30)
    polar = family.polar
    base = polar(1.36, 1.18, 4.72)
    tip = polar(1.36, 1.63, 5.13)
    ao = node("kurs_na_ao753a", base, front)
    tube(ao, m["steel"], base, tip, .045, 12)
    for tangent in (-.105, .105):
        beam(ao, m["engine"], base+polar(1.36, 0, .06, tangent),
             tip+polar(1.36, 0, 0, tangent), .030)
    trans = frame(tip, polar(1.36, .69, 1))
    plate(ao, m["steel"], trans @ Vector((0, 0, 0)), (.39, .30, .062), trans.to_3x3())
    plate(ao, tan, trans @ Vector((0, 0, .037)), (.349, .259, .022), trans.to_3x3())
    for x in (-.145, .145):
        for y in (-.10, .10):
            tube(ao, m["engine"], trans @ Vector((x, y, .041)),
                 trans @ Vector((x, y, .054)), .011, 8)

    ekts = node("ekts_antenna", polar(-1.88, 1.18, .62), rear)
    transform = frame(polar(-1.88, 1.20, .62), polar(-1.88, 1, 0))
    for material, center, size in ((m["steel"], .00, (.34, .37, .091)),
                                    (m["dark"], .059, (.30, .33, .032)),
                                    (m["radiator"], .079, (.26, .29, .018))):
        plate(ekts, material, transform @ Vector((0, 0, center)), size, transform.to_3x3())
    for i, angle in enumerate((.80, 2.36, 3.94, 5.48)):
        base = polar(angle, 1.30, -.24)
        antenna = node(f"gnss_antenna_{i}", base, rear)
        trans = frame(base, polar(angle, 1, .1))
        plate(antenna, m["steel"], trans @ Vector((0, 0, .026)), (.138, .14, .075), trans.to_3x3())
        plate(antenna, m["radiator"], trans @ Vector((0, 0, .072)), (.096, .098, .016), trans.to_3x3())

    do = family.DOCK
    drive = node("backup_docking_drive", polar(-.59, .42, do-.17), dock)
    trans = frame(polar(-.59, .46, do-.15), polar(-.59, 1, 0))
    plate(drive, m["steel"], trans @ Vector((0, 0, .019)), (.125, .162, .085), trans.to_3x3())
    for side in (-1, 1):
        tube(drive, m["engine"], trans @ Vector((side*.044, -.062, .058)),
             trans @ Vector((side*.044, .064, .058)), .020, 10)
    led = node("sfok_docking_light", polar(.65, .74, 5.38), front)
    trans = frame(polar(.65, .78, 5.41), polar(.65, .28, 1))
    lathe(led, m["engine"], [(.087, 0), (.088, .069), (.067, .069), (.067, .048)], 20,
          transform=trans)
    lathe(led, white, [(0, .049), (.067, .049)], 20, transform=trans)
    L.merge()
    children = [(child, child.matrix_world.copy()) for child in dock.children]
    dock.rotation_quaternion = dock_rotation
    bpy.context.view_layer.update()
    for child, world in children:
        child.matrix_world = world
    bpy.context.view_layer.update()

    motion = metadata["articulation"]
    for i in range(2):
        # The inherited outboard hinge barrels hit the service skirt above
        # this pose when the compact stack rotates about the root.
        motion[f"array_{i}"]["stowed_deg"] = (2*i-1)*70
    metadata["array_configuration"]["sequence"] = (
        "Fold the outer leaf, then the middle leaf, then turn the wing root. Unfold in reverse."
    )
    motion["kurs_na_ao753a"] = dict(state="deployed", hinge_travel="unverified")
    L.export(path, asset="Progress_MS", mission="Progress MS ISS resupply", articulation=motion,
             references=[*metadata["references"],
                         "https://www.nasa.gov/history/45-years-ago-progress-1-begins-the-era-of-space-station-resupply/",
                         "https://russianspaceweb.com/progress-ms.html",
                         "https://russianspaceweb.com/soyuz-ms.html"],
             reference_dimensions_m=metadata["reference_dimensions_m"],
             docking={**metadata["docking"], "baseline": baseline.name},
             array_configuration=metadata["array_configuration"],
             notes="Progress M geometry authored by soyuz_family.py, with MS Kurs-NA, EKTS, GNSS, "
                   "docking illumination and backup drive exterior details.",
             estimated_details={**metadata["estimated_details"],
                                "ms_avionics": "추정: AO-753A, retained reflector and EKTS/GNSS mount details.",
                                "docking_drive": "추정: exposed package, electrical-drive shape and azimuth."})


if __name__ == "__main__":
    replace_asset(L.ASSETS / "library/iss_additional/progress_ms.glb", build,
                  ("Progress_MS", "orbital_module", "cargo_module", "service_module", "dock", "array_0", "array_1"))
