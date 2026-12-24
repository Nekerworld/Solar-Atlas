"""Build the planetary Proton-K with the common Proton-K station lower stages."""
import ast
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from atlas_centaur import split_shell

OUTPUT = L.ASSETS / "library/early_missions/proton_k.glb"
SEAT = 40.70
TIP = 58.06
PAYLOAD = 47.02


class LowerStageGeometry:
    """Use a 40k-triangle budget for the shared geometry plus Block D."""
    def __getattr__(self, name):
        return getattr(L, name)

    def lathe(self, node, material, profile, steps=32, *args, **kwargs):
        L.lathe(node, material, profile, self.rings(steps), *args, **kwargs)

    def cylinder(self, node, material, radius, bottom, top, steps=32, *args, **kwargs):
        L.cylinder(node, material, radius, bottom, top, self.rings(steps), *args, **kwargs)

    @staticmethod
    def rings(steps):
        # Keep quadrants and the sixfold pod layout on the tessellation grid.
        return max(12, round(steps * .52 / 12) * 12)

def load_lower_stages():
    # The station script builds and exports at module scope. Load its definitions
    # before the first scene reset so executing this script cannot export the station.
    path = Path(__file__).with_name("proton_k_station.py")
    program = ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
    for index, statement in enumerate(program.body):
        if (isinstance(statement, ast.Expr)
                and ast.unparse(statement.value) == "L.reset()"):
            break
    else:
        raise RuntimeError("Station script build boundary is missing")
    definitions = ast.Module(body=program.body[:index], type_ignores=[])
    namespace = {"__file__": str(path)}
    exec(compile(definitions, str(path), "exec"), namespace)
    return namespace


def build():
    L.reset()
    common = load_lower_stages()
    white = L.pbr("white_paint", "e4e4dd", .12, .4)
    gray = L.pbr("gray_band", "838688", .18, .46)
    cover = L.pbr("panel", "c3c6c6", .28, .42)
    alloy = L.pbr("alloy", "a9afb5", .47, .37)
    bell_metal = L.pbr("nozzle", "9b938b", .46, .4)
    liner = L.pbr("liner", "53545a", .28, .60)
    blanket = L.pbr("upper_stage_blanket", "d6c6a5", .16, .65)
    dark = L.pbr("casing_dark", "373c4a", .13, .49)
    common.update(L=LowerStageGeometry(), white=white, gray=gray, cover=cover, alloy=alloy, bell_metal=bell_metal,
                  liner=liner)
    root = L.node("Proton_K")
    common["first_stage"](root)
    common["upper_stages"](root)
    objects = L.bpy.data.objects
    xyz = common["xyz"]
    tau = common["TAU"]

    # Close the exposed hot-stage interiors behind the nozzle recesses.
    L.cylinder(objects["stage1"], alloy, 1.81, 19.46, 19.50, 72)
    L.cylinder(objects["stage2"], alloy, 1.78, 33.47, 33.51, 72)
    L.cylinder(objects["stage3"], alloy, 1.94, 34.91, 34.95, 72)
    # The pad is keyed to Y=0 at the six lower tank shoes. Extend only the
    # existing pods' aft rings; the nozzle datum and stage/booster pivots stay fixed.
    for i in range(6):
        pod = objects[f"booster_{i}"]
        xy = tuple(pod.location[:2])
        L.lathe(pod, gray, [(.755, 0), (.755, .105), (.71, .50)], 48, xy=xy)
        L.lathe(pod, liner, [(.71, .497), (.667, .105), (.667, 0), (.755, 0)], 48, xy=xy)

    fourth = L.node("stage4", (0, 0, SEAT), root)
    engine = L.node("engine_s3_0", (0, 0, SEAT-.55), fourth)
    # The legacy engine marker sits in the third-stage interface. The bell
    # itself is recessed into the Block D base above that stage's upper deck.
    common["bell"](engine, (0, 0), 40.76, .55, 1.43)
    L.lathe(fourth, alloy, [(1.40, 40.72), (1.48, 40.85), (1.46, 41.05),
                            (1.29, 41.30), (1.27, 42.20), (1.49, 42.36)], 72)
    L.lathe(fourth, liner, [(.66, 41.99), (.66, 40.72), (1.40, 40.72)], 72)
    L.cylinder(fourth, alloy, 1.28, 42.10, 42.22, 72)
    # Annular lower tank and the larger spherical upper tank.
    L.lathe(fourth, blanket, [(1.03, 41.50), (1.37, 41.58), (1.57, 41.80),
                              (1.62, 42.13), (1.52, 42.45), (1.33, 42.61),
                              (.97, 42.68), (.77, 42.51), (.71, 42.18),
                              (.77, 41.83), (1.03, 41.50)], 72)
    tank = [(0, 42.48), (.49, 42.56), (.96, 42.81), (1.30, 43.16),
            (1.51, 43.57), (1.56, 44.05), (1.51, 44.52), (1.30, 44.98),
            (.95, 45.31), (.49, 45.54), (0, 45.63)]
    L.lathe(fourth, blanket, tank, 72)
    for angle in (tau*i/8 for i in range(8)):
        L.beam(fourth, cover, xyz(1.48, angle, 42.21), xyz(1.62, angle, 44.08), .059)
        L.beam(fourth, cover, xyz(1.62, angle, 44.08), xyz(1.21, angle, 45.69), .059)
    for angle in (tau/4, 3*tau/4):
        xy = xyz(1.38, angle, 0)[:2]
        L.lathe(fourth, cover, [(.16, 41.00), (.193, 41.18), (.193, 42.27),
                               (.13, 42.47), (0, 42.60)], 32, xy=xy)
        common["bell"](fourth, xy, 40.83, .14, .40)
    L.lathe(fourth, cover, [(0, 45.63), (1.18, 45.63), (1.32, 45.81),
                            (1.02, 46.09), (1.15, 46.87), (1.17, PAYLOAD),
                            (0, PAYLOAD)], 72)
    L.node("payload", (0, 0, PAYLOAD), root)

    profile = [(2.05, SEAT), (2.05, 40.84), (1.865, 41.28), (1.865, 44.70),
               (1.865, 44.76), (2.11, 45.70), (2.22, 46.30), (2.22, 52.18),
               (2.209, 53.26), (2.14, 54.07), (1.94, 54.62), (.10, 57.99),
               (.044, 58.045), (0, TIP)]
    inner = [(r-.061, z) for r, z in profile[:-3]] + [(.075, 57.83), (.03, 57.90), (0, 57.915)]
    bands = [(gray, 0, 3), (white, 2, 4), (dark, 3, 5), (white, 4, 9),
             (cover, 8, 10), (white, 9, len(profile))]

    def panels(node, sign):
        for angle in ((.37, -.64) if sign == 1 else (2.54, 3.81)):
            common["access_panel"](node, angle, 47.18, .52, .59, 2.22)
            common["access_panel"](node, angle, 51.19, .42, .67, 2.22)
        mid = 0 if sign == 1 else tau/2
        for i in range(-4, 5):
            angle = mid + .25*i
            L.beam(node, cover, xyz(1.861, angle, 41.38), xyz(1.861, angle, 44.64), .043, .044)
            L.beam(node, cover, xyz(2.218, angle, 46.40), xyz(2.218, angle, 47.96), .043, .043)

    motion = split_shell(root, profile, inner, bands, liner, cover, panels)
    for i in range(1, 5):
        motion[f"stage{i}"] = {"type": "axial_separation", "axis": [0, 1, 0]}

    L.export(OUTPUT, asset="Proton-K / Block D planetary launcher", references=[
        "https://bis-space.com/shop/wp-content/uploads/2021/05/2000.53.197.pdf#page=2",
        "https://sma.nasa.gov/LaunchVehicle/assets/proton-kd.pdf",
        "https://astronautix.com/p/proton-kd-1.html",
        "https://space.skyrocket.de/doc_lau_det/proton-k_blok-d-1.htm",
        "https://space.skyrocket.de/doc_stage/blok-d.htm",
        *common["REFERENCES"],
    ], reference_dimensions_m={
        "overall_length": 58.2, "nozzle_exit": -.14, "nose_tip": TIP, "core_diameter": 4.1,
        "stage2_joint": 20.2, "stage3_joint": 34.2, "stage4_joint": SEAT,
        "fairing_seat": SEAT, "fairing_max_diameter": 4.44,
        "lower_casing_diameter_reference": 3.7, "lower_casing_length_reference": 3.996,
        "payload_mount": PAYLOAD, "payload_test_diameter": 3, "payload_test_height": 5,
        "variant_D1_height_reference": 57,
    }, articulation=motion, notes=[
        "Common visual for Luna 16, Lunokhod 1, Mars 3, Venera 9 and 13, and Vega 1. Stage1 and booster_0…5 (integral tanks and engines) separate together. engine_s0_0 is a legacy empty without a central nozzle.",
        "The actual Block D casing was discarded separately from the payload fairing. The cylindrical casing and wider payload fairing are modeled as a single pair of hollow halves for the application's release animation.",
        "Estimated: fit of the shared 58.2 m height to these missions, cover/ogive contour and seams, internal Block D proportions and finish, tank supports, adapters, nozzle profile, and variant panel placement.",
    ])


if __name__ == "__main__":
    build()
