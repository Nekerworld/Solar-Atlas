"""H-IIA Yoshinobu LP2 exterior, in launch configuration."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


GROUND = -8.7
APRON = -5.9
GUIDE = "https://global.jaxa.jp/countdown/f11/presskit/tnsc_guide_e.pdf#page=14"


def box(node, material, x, y, z):
    L.plate(node, material, tuple((a + b) / 2 for a, b in (x, y, z)),
            tuple(b - a for a, b in (x, y, z)))


def lightning_tower(root, name, x, y, red, white, concrete):
    foot, top = -8.442757, 66.057243
    node = L.node(name, (x, y, foot), root)
    levels = [foot + h for h in (0, 5, 11, 17, 23, 29, 35, 41, 47, 53, 59, 65, 70, 72)]
    widths = [4.55, 3.52, 2.72, 2.13, 1.68, 1.32, 1.10, .96, .85, .74, .66, .53, .39, .23]
    rings = [[(x + a * width, y + b * width, z) for a, b in
              ((-1, -1), (1, -1), (1, 1), (-1, 1))] for width, z in zip(widths, levels)]
    for px, py, _ in rings[0]:
        box(node, concrete, (px - .84, px + .84), (py - .84, py + .84), (GROUND, foot))
    bands = (white, white, red, red, white, red, red, white, white, red, red, white, red)
    for lower, upper, paint in zip(rings, rings[1:], bands):
        for i in range(4):
            j = (i + 1) % 4
            L.beam(node, paint, lower[i], upper[i], .18)
            L.beam(node, paint, lower[i], lower[j], .122)
            L.beam(node, paint, lower[i], upper[j], .11)
            L.beam(node, paint, lower[j], upper[i], .092)
    L.cylinder(node, red, .12, levels[-1], top, 8, xy=(x, y))


def build():
    L.reset()
    root = L.node("Tanegashima_Yoshinobu")
    L.node("attach_vehicle", parent=root)
    tower = L.node("tower", (12, 2, 0), root)
    L.node("crew_access_arm", (9.4, 2, 42.900002), tower)
    concrete = L.pbr("apron_concrete", "aaa79e", rough=.91)
    road = L.pbr("transporter_lane", "8a8c84", rough=.91)
    liner = L.pbr("sooted_refractory", "665c53", rough=.93)
    joint = L.pbr("expansion_joint", "676965", rough=.94)
    red = L.pbr("aviation_red", "ad372c", metal=.16, rough=.61)
    white = L.pbr("aviation_off_white", "e1dfd2", metal=.14, rough=.65)
    paint = L.pbr("launcher_gray", "a4a9a7", metal=.25, rough=.61)
    steel = L.pbr("galvanized_steel", "777e80", metal=.52, rough=.51)
    pipe = L.pbr("insulated_pipe", "c7cac4", metal=.26, rough=.57)
    dark = L.pbr("launcher_underframe", "535b5d", metal=.31, rough=.66)
    rail = L.pbr("safety_rail", "b6994f", metal=.22, rough=.55)

    # The recessed flame channel runs to the rear apron edge.
    for x, y in (((-27.5, -5.25), (-32.45, 32.45)), ((5.25, 27.5), (-32.45, 32.45)),
                 ((-5.25, 5.25), (-32.45, -5.4))):
        box(root, concrete, x, y, (GROUND, APRON))
    box(root, liner, (-5.25, 5.25), (-5.4, 32.45), (GROUND, GROUND + .26))
    for x in (-5.22, 5.22):
        box(root, liner, (x - .035, x + .035), (-5.39, 32.44), (GROUND + .26, APRON - .1))
    for side in (-1, 1):
        x = side * 8.0
        box(root, road, (x - 1.4, x + 1.4), (-32.44, -8), (APRON, APRON + .027))
        for y in (-24, -16, -8, 0, 8, 16, 24):
            span = sorted((side * 11, side * 27.35))
            box(root, joint, span, (y - .025, y + .025), (APRON, APRON + .016))

    deck = L.node("mobile_launcher", (0, 0, -1.15), root)
    for x, y in (((-10.5, -4.2), (-11, 11)), ((4.2, 10.5), (-11, 11)),
                 ((-4.2, 4.2), (-11, -4.1)), ((-4.2, 4.2), (4.1, 11))):
        box(deck, paint, x, y, (-2.68, -1.15))
    for x in (-8.8, 8.8):
        box(deck, dark, (x - .65, x + .65), (-10.55, 10.55), (-3.6, -2.68))
        for y in (-8.8, 8.8):
            box(deck, concrete, (x - 1.02, x + 1.02), (y - 1.14, y + 1.14), (APRON, -4.6))
            box(deck, steel, (x - .69, x + .69), (y - .8, y + .8), (-4.6, -3.6))
        for y in range(-9, 10, 2):
            L.beam(deck, steel, (x * .62, y, -2.69), (x, y + .7, -3.56), .17)
    for x in (-2.75, 2.75):
        for y in (-4.57, 4.57):
            box(deck, dark, (x - .7, x + .7), (y - .46, y + .46), (-1.15, -.23))
            box(deck, steel, (x - .35, x + .35), (y - .21, y + .21), (-.23, 0))
    for x in (-10.37, 10.37):
        for y in range(-10, 11, 2):
            box(deck, rail, (x - .036, x + .036), (y - .04, y + .04), (-1.15, .01))
        for z in (-.55, -.023):
            box(deck, rail, (x - .038, x + .038), (-10, 10), (z, z + .023))

    # The two pipe-carrying uprights share crossheads on the launch deck.
    for i, (x, y, top) in enumerate(((7.4, 2, 64.35), (7.4, -4.9, 46.6))):
        mast = L.node(f"umbilical_mast_{i}", (x, y, -1.15), tower)
        profile = ((-1.15, 1.38), (7.8, .96), (15.6, .68), (31.6, .47),
                   (44, .36), (55.8, .25), (top, .23))
        for (z0, half), (z1, _) in zip(profile, profile[1:]):
            if z0 < top:
                box(mast, paint, (x - half, x + half), (y - half, y + half), (z0, min(z1, top)))
        for offset, radius, end in ((-.49, .105, 31.6), (-.23, .075, 56), (.12, .13, 63.7)):
            end = min(end, top - .36)
            px = x + 1.05
            L.tube(mast, pipe, (px + 1.05, y + offset, -.73), (px, y + offset, 1.8), radius)
            L.tube(mast, pipe, (px, y + offset, 1.8), (px, y + offset, end), radius)
            for z in range(3, int(end), 3):
                L.beam(mast, steel, (x + .12, y, z), (px + radius, y + offset, z), .08)
        for z in (5.2, 14.4, 26.6, 37.5, 49.2, 57.4):
            if z < top:
                half = 1.20 - z * .011
                box(mast, steel, (x - half, x + 1.16), (y - half, y + half), (z, z + .19))
    for z in (7.8, 31.6, 44):
        box(tower, paint, (7.02, 7.78), (-4.65, 1.78), (z, z + .47))

    lightning_tower(root, "lightning_tower_0", -21.8, -15.9, red, white, concrete)
    lightning_tower(root, "lightning_tower_1", 21.8, 14.9, red, white, concrete)
    L.export(L.ASSETS / "library/japan/tanegashima_yoshinobu.glb",
             asset="Tanegashima Yoshinobu LP2 (H-IIA)", model="Tanegashima_Yoshinobu",
             references=[GUIDE, "docs/codex/chronicle-models/handoff/photos/d4_jp_cn_ela2.jpg"],
             reference_dimensions_m={"lightning_tower_height": 74.5, "mobile_launcher_height": 65.5,
                                     "mobile_launcher_width": 22, "mobile_launcher_depth": 21},
             ground_y_m=GROUND, apron_y_m=APRON, articulation={},
             notes=["Final launch configuration after the transport dollies leave.",
                    "The legacy crew_access_arm pivot is retained as an empty. The H-IIA does not use a crew walkway.",
                    "Estimated: tower spacing, bracing and color-band boundaries; exact placement of the twin mast uprights, exposed piping and platforms; deck underside, support stools, trench profile and site orientation."])


if __name__ == "__main__":
    build()
