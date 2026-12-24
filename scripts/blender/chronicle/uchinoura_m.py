"""Uchinoura M Center exterior staged for Hayabusa's M-V-5."""
from pathlib import Path
import runpy
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

historical = runpy.run_path(str(Path(__file__).with_name("ela1-m3s2.py")))
block = historical["block"]
guard = historical["guard"]
sloped_slab = historical["sloped_slab"]
ring = historical["ring"]

GROUND = historical["MU_GROUND"]
APRON = -4.8
TOP = 31.056751


def mu_civil(root, concrete, liner, rail, steel):
    """Adapt the M-3SII terrace, open exhaust cut and carriage race to the M-V scene."""
    node = L.node("launch_deck", (0, 0, APRON), root)
    for x0, x1, y0, y1 in ((-15, 15, -28, -3.27), (-15, 15, 3.27, 28),
                            (-15, -5.29, -3.27, 3.27), (4.3, 15, -3.27, 3.27)):
        block(node, concrete, x0, x1, y0, y1, GROUND, APRON)
    block(node, liner, -5.29, 4.3, -3.27, 3.27, GROUND, -8.4)
    sloped_slab(node, liner, -3.19, 3.19,
                [(-4.74, -8.4), (2.82, -8.4), (2.82, -5.65), (-.36, -6.55)])
    for y in (-3.3, 3.3):
        guard(node, rail, (1.95, y, APRON), (4.22, y, APRON), 3, .86)
    ring(node, rail, (-2.9, 0), (4.37, 4.49), APRON + .022, APRON + .085, 56)
    for x in (-12.9, -7.7):
        block(node, steel, x - .13, x + .13, -20, 11, APRON, APRON + .09)
        block(node, rail, x - .043, x + .043, -20, 11, APRON + .09, APRON + .15)
        for y in (-19.85, 10.7):
            block(node, steel, x - .27, x + .27, y - .13, y + .13, APRON + .15, APRON + .5)
    for y in (-22, -16, -10, 10, 16, 22):
        block(node, liner, -14.95, -13.05, y - .015, y + .015, APRON, APRON + .009)
        block(node, liner, -7.5, 14.95, y - .015, y + .015, APRON, APRON + .009)


def mu_tower(tower, frame, skin, pale, dark, rail):
    """Use the M-3SII tower's bay, frame and setback floor layout at M-V scene scale."""
    left, right = 7.72, 14.86
    front, back = -3.35, 7.35
    block(tower, dark, left, right, front, back, APRON, -2.8)
    block(tower, skin, right - .28, right, front, back, -2.8, TOP - .28)
    for y in (front, back - .24):
        block(tower, skin, left, right - .28, y, y + .24, -2.8, TOP - .28)
        for x in (left, 10.5, 13.45):
            block(tower, frame, x - .13, x + .13, y - .068, y + .27, APRON, TOP - .28)
        for level in range(8):
            z = -2.5 + level * 4.01
            outer_y = y - .078 if y == front else y + .31
            for x in (9.4, 11.6, 13.8):
                block(tower, dark, x - .4, x + .4, outer_y - .024, outer_y + .024, z + 1.47, z + 2.04)
            block(tower, pale, left + .13, right, outer_y - .022, outer_y + .022, z, z + .18)
    for level in range(8):
        z = -2.5 + level * 4.01
        block(tower, frame, left + .23, right - .28, front + .25, back - .25, z - .19, z)
        guard(tower, rail, (left + .31, front + .32, z), (left + .31, back - .31, z), 6, .87)
        L.beam(tower, frame, (left + .48, front + .37, z),
               (right - .40, front + .37, z + 2.86), .12)
    block(tower, frame, left - .15, 15, front - .12, back + .12, TOP - .28, TOP)
    block(tower, pale, left, left + .23, front + .22, back - .22, 28.15, TOP - .28)


def rolling_shelter(node, skin, shade, trim, glass, steel):
    left, right = -14.42, -6.12
    front, back = .5, 9.5
    low, high, lintel = -3.22, 22.6, 18.45
    # Side windows sit in a hole in the siding. The +X face is open below the lintel.
    window_left, window_right = -13.78, -8.37
    window_low, window_high = -2.38, 11.0
    for x0, x1, z0, z1 in ((left, window_left, low, high), (window_right, right, low, high),
                            (window_left, window_right, low, window_low),
                            (window_left, window_right, window_high, high)):
        block(node, skin, x0, x1, front, front + .16, z0, z1)
    block(node, skin, left, right, back - .18, back, low, high)
    block(node, skin, left, left + .17, front + .18, back - .18, low, high)
    block(node, skin, right - .18, right, front + .18, back - .18, lintel, high)
    block(node, shade, left, right, front, back, high, high + .18)
    for x in (left + .018, right - .018):
        for y in (front + .045, back - .045):
            block(node, trim, x - .065, x + .065, y - .064, y + .064, low, high)
    for z in (low + .06, 15.5, high - .13):
        block(node, trim, left, right, front - .073, front, z, z + .12)
    block(node, trim, right - .10, right + .06, front, back, lintel - .16, lintel)
    for i in range(36):
        x = left + .17 + i * .224
        block(node, shade, x, x + .038, back, back + .052, low, high - .14)
        for z0, z1 in ((low, window_low), (window_high, high - .14)):
            block(node, shade, x, x + .036, front - .049, front, z0, z1)
        if x < window_left - .05 or x > window_right:
            block(node, shade, x, x + .036, front - .049, front, window_low, window_high)
    for i in range(38):
        y = front + .19 + i * .228
        block(node, shade, left - .05, left, y, y + .039, low, high - .14)
        block(node, shade, right, right + .055, y, y + .036, lintel, high - .14)
    cell_width = (window_right - window_left) / 4
    cell_height = (window_high - window_low) / 5
    for col in range(4):
        x0 = window_left + col * cell_width
        for row in range(5):
            z0 = window_low + row * cell_height
            block(node, glass, x0 + .04, x0 + cell_width - .014,
                  front + .05, front + .10, z0 + .04, z0 + cell_height - .014)
        block(node, steel, x0 - .018, x0 + .045, front - .072, front + .129, window_low, window_high)
    block(node, steel, window_right - .04, window_right + .027, front - .072, front + .129,
          window_low, window_high)
    for row in range(6):
        z = window_low + row * (window_high - window_low) / 5
        block(node, steel, window_left, window_right, front - .062, front + .10, z - .032, z + .044)
    for y in (2.3, 4.25, 6.2, 8.05):
        L.beam(node, trim, (left + .28, y, low), (left + .28, y, high), .139)
        L.beam(node, trim, (left + .29, y, high - .38), (right - .21, y, high - .38), .18)
    for z in (1.2, 8.1, 14.4):
        L.beam(node, trim, (right - .46, back - .27, z),
               (left + .30, back - .27, z + 4), .17)
        L.beam(node, trim, (left + .30, back - .26, z),
               (right - .46, back - .26, z + 4), .17)
    for x in (-13.35, -11.5):
        block(node, steel, x - .49, x + .49, front - .07, front - .047, 20.15, 21.09)
        block(node, glass, x - .39, x + .39, front - .088, front - .075, 20.25, 20.99)
    for x in (-12.9, -7.7):
        for y in (1.15, 8.89):
            block(node, trim, x - .57, x + .57, y - .48, y + .48, -4.24, -3.64)
            L.beam(node, trim, (x, y, -3.65), (x, y, low), .34)
            L.tube(node, steel, (x - .23, y, -4.35), (x + .23, y, -4.35), .30, 12)


def build():
    L.reset()
    root = L.node("Uchinoura_M")
    L.node("attach_vehicle", parent=root)
    guide = L.node("launch_rail", (-3.4, 0, 0), root)
    shelter = L.node("Rolling launcher shelter", (-11, 5, 0), root)
    tower = L.node("tower", (12, 2, 0), root)
    L.node("crew_access_arm", (9.4, 2, 20.15), tower)
    concrete = L.pbr("concrete_terrace", "ada99e", rough=.91)
    liner = L.pbr("trench_liner", "776b5e", rough=.95)
    steel = L.pbr("steel", "777875", metal=.50, rough=.49)
    rail = L.pbr("galvanized", "a1a39d", metal=.44, rough=.48)
    trim = L.pbr("shelter_vermilion", "af422e", metal=.25, rough=.62)
    green = L.pbr("green_siding", "849a8a", metal=.19, rough=.64)
    seam = L.pbr("green_rib", "72897d", metal=.19, rough=.64)
    glass = L.pbr("smoky_window", "687571", metal=.15, rough=.33)
    frame = L.pbr("service_tower_frame", "946965", metal=.28, rough=.64)
    skin = L.pbr("service_tower_siding", "b8a59a", rough=.76)
    pale = L.pbr("service_tower_bands", "d0c3b3", rough=.73)
    dark = L.pbr("service_tower_recess", "544e4a", rough=.81)

    mu_civil(root, concrete, liner, rail, steel)
    mu_tower(tower, frame, skin, pale, dark, rail)
    rolling_shelter(shelter, green, seam, trim, glass, steel)
    # Launcher frame, narrowing toward the top. Keep the rocket datum on the open cut.
    for i in range(7):
        z0, z1 = -.95 + 4 * i, 3.05 + 4 * i
        width = .63 - .047 * i
        for y in (-width, width):
            L.beam(guide, frame, (-3.55, y, z0), (-3.55, y, z1), .17)
            L.beam(guide, rail, (-2.09, y, z0), (-2.09, y, z1), .12)
            L.beam(guide, frame, (-3.55, y, z0), (-2.09, y, z1), .12)
        block(guide, steel, -3.62, -2.02, -width, width, z1 - .13, z1)
    for y in (-.87, .87):
        block(guide, concrete, -4.98, -3.88, y - .42, y + .42, -8.4, -5.25)
        block(guide, dark, -4.93, -2.21, y - .37, y + .37, -5.25, -4.03)
        L.beam(guide, frame, (-4.2, y, -4.03), (-3.55, y * .61, 2.2), .29)
        L.beam(guide, rail, (-2.56, y, -4.03), (-2.09, y * .61, -.95), .25)
    for y in (-2.92, 2.92):
        block(root, dark, -2.48, 2.48, y - .3, y + .3, -2.2, -1.75)
        for x in (-1.15, 1.15):
            apron_y = y * 1.24
            block(root, concrete, x - .31, x + .31, apron_y - .29, apron_y + .29, APRON, -4.24)
            L.beam(root, steel, (x, apron_y, -4.24), (x, y, -2.2), .29)
            L.beam(root, steel, (x, y, -1.76), (x, y * .65, -.08), .18)

    L.export(L.ASSETS / "library/japan/uchinoura_m.glb",
             asset="Uchinoura M Center (Hayabusa, M-V-5)", model="Uchinoura_M",
             ground_y_m=GROUND, apron_y_m=APRON,
             references=["https://www.isas.jaxa.jp/j/japan_s_history/chapter09/06/03.shtml",
                         "https://edu.jaxa.jp/contents/other/spaceinf/hayabusa/photo/satellite03.html",
                         "https://www.isas.jaxa.jp/en/about/facilities/uchinoura.html",
                         "https://stage.tksc.jaxa.jp/shisetsu/business/uchinoura/M_rocket/",
                         "docs/codex/chronicle-models/handoff/photos/d4_a5_slc41_misc.jpg"],
             reference_dimensions_m={"apron_width": 30, "apron_depth": 56,
                                     "tower_height_above_apron_estimated": TOP - APRON,
                                     "shelter_width_estimated": 8.3, "shelter_depth_estimated": 9,
                                     "shelter_height_estimated": 27.43},
             articulation={"Rolling launcher shelter": {"axis": [0, 0, 1], "travel_m": [0, 6],
                                                         "default_m": 0, "estimated": True}},
             notes=["The pictured green enclosure is represented by the legacy rolling shelter. The adjacent main M assembly hall is outside this scene.",
                    "Estimated: green enclosure depth, window grid, backing and travel; fixed tower cladding, hue and floor count; launcher rail detail, site geometry and orientation.",
                    "The retained crew_access_arm is an empty compatibility pivot. The guide rail is in the vertical scene pose. The optional shelter travel is a local Z translation in glTF."])


if __name__ == "__main__":
    build()
