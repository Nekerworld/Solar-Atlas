"""Mars Orbiter Mission exterior. Run with Blender in background mode."""
from math import cos, pi, sin
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from mathutils import Vector

import _lib as L
from _lib import beam, cylinder, lathe, node, pbr, plate, tube
from _d1 import frame, local_axis, preserve_probe_axes, probe_nodes, propulsion, quilt, replace_asset, solar_panel


def build(path):
    L.reset()
    bus, hga, wings = probe_nodes("Mangalyaan", .705, .784, 1.48)
    wing = wings[0]
    m = dict(gold=pbr("gold_mli", "c08b38", .62, .38),
             amber=pbr("gold_seam_tape", "e2ad52", .47, .45),
             black=pbr("black_mli", "282529", .05, .79),
             metal=pbr("bare_alloy", "b6b7b9", .67, .36),
             radiator=pbr("silver_radiator", "cecdca", .37, .40),
             dark=pbr("carbon_and_nozzle_lining", "2b292a", .12, .69),
             reflector=pbr("graphite_reflector", "484848", .27, .54),
             rim=pbr("aluminum_array_frame", "9d927d", .48, .44),
             back=pbr("panel_backing", "52443a", .23, .55),
             cell=[pbr(f"cell_{i}", rgb, .28, .33) for i, rgb in
                   enumerate(("263350", "2c3c61", "36426a"))])

    plate(bus, m["dark"], (0, 0, .78), (1.38, 1.42, 1.32))
    for z in (.13, 1.46):
        plate(bus, m["metal"], (0, 0, z), (1.43, 1.48, .050))
    for sign in (-1, 1):
        quilt(bus, m["gold"] if sign < 0 else m["black"],
              (sign*.706, 0, .79), (0, sign, 0), (0, 0, 1), (1.39, 1.28), sign+4)
        quilt(bus, m["gold"], (0, sign*.729, .79), (-sign, 0, 0), (0, 0, 1),
              (1.36, 1.28), sign+6)
        for x in (-.70, .70):
            plate(bus, m["amber"], (x, sign*.724, .78), (.035, .031, 1.31))
        for z in (.52, 1.14):
            plate(bus, m["amber"], (0, sign*.758, z), (1.34, .021, .028))
    quilt(bus, m["black"], (0, 0, 1.493), (1, 0, 0), (0, 1, 0), (1.35, 1.42), 10)
    for x in (-.56, .56):
        plate(bus, m["radiator"], (x, 0, 1.515), (.20, 1.27, .045))
        for y in (-.49, .49):
            plate(bus, m["gold"], (x, y, 1.567), (.20, .18, .105))

    tank = node("propellant_tank", (-.06, -.09, 1.60), bus)
    cylinder(tank, m["metal"], .29, 1.50, 1.67, 36, (-.06, -.09))
    lathe(tank, m["metal"], [(.31*cos(k*pi/20), 1.66+.255*sin(k*pi/20)) for k in range(10)]
          +[(0, 1.915)], 40, (-.06, -.09))
    lathe(tank, m["amber"], [(.31, 1.642), (.322, 1.654), (.318, 1.677), (.311, 1.682)],
          40, (-.06, -.09))
    cylinder(tank, m["gold"], .070, 1.91, 1.97, 16, (-.06, -.09))
    tube(tank, m["amber"], (.00, -.34, 1.76), (.27, -.44, 1.62), .023, 10)
    tube(tank, m["metal"], (.27, -.44, 1.62), (.43, -.44, 1.55), .020, 10)
    mga = node("medium_gain_antenna", (.27, .44, 1.50), bus)
    plate(mga, m["metal"], (.27, .46, 1.66), (.13, .14, .33))
    plate(mga, m["amber"], (.28, .47, 1.88), (.22, .20, .12), .23)
    tube(mga, m["metal"], (.28, .47, 1.88), (.28, .54, 2.04), .024, 10)
    plate(mga, m["radiator"], (.28, .55, 2.044), (.13, .13, .034))

    for label, x, z, width, radius in (("mars_colour_camera", -.37, 1.15, .24, .065),
                                       ("methane_sensor", -.10, 1.00, .18, .045),
                                       ("thermal_infrared", .24, .91, .28, .080)):
        instrument = node(label, (x, .732, z), bus)
        plate(instrument, m["radiator"], (x, .772, z), (width, .085, .19))
        aperture = frame((x, .817, z), (0, 1, 0))
        lathe(instrument, m["metal"], [(radius, 0), (radius, .060), (radius*.72, .060),
                                      (radius*.72, .025)], 20, transform=aperture)
        lathe(instrument, m["dark"], [(0, .029), (radius*.72, .029)], 20, transform=aperture)

    cylinder(bus, m["metal"], .61, .012, .103, 48)
    propulsion(bus, m, (0, 0, .20), (0, 0, -1), .145, .20)
    for sign in (-1, 1):
        for other in (-1, 1):
            x, y = sign*.59, other*.63
            plate(bus, m["gold"], (x, y, .20), (.17, .16, .18))
            propulsion(bus, m, (x, y, .185), (0, 0, -1), .037, .105)
            propulsion(bus, m, (x, y, 1.39), (0, other, .3), .032, .12)

    # Nominally fixed dish. Legacy hga pivot remains in the bus reference frame.
    dish = frame((.90, .03, 1.11), (1, 0, 0))
    profile = [(1.10*i/8, .245*(i/8)**2) for i in range(9)]
    lathe(hga, m["reflector"], [(r, h-.026) for r, h in profile]+profile[::-1], 64,
          transform=dish)
    lathe(hga, m["metal"], [(1.092, .228), (1.10, .228), (1.10, .249), (1.092, .249)],
          64, transform=dish)
    for degrees in (0, 120, 240):
        a = degrees*pi/180
        tube(hga, m["metal"], dish @ Vector((1.02*cos(a), 1.02*sin(a), .21)),
             dish @ Vector((0, 0, .548)), .015, 8)
    lathe(hga, m["amber"], [(.061, .49), (.071, .55), (.042, .59)], 20, caps=True,
          transform=dish)
    for z in (.64, 1.57):
        beam(hga, m["metal"], (.69, .03, z), (1.015, .03, (1.11+z)/2), .068)
    lga = node("low_gain_antenna", (.62, -.67, .25), bus)
    tube(lga, m["metal"], (.62, -.67, .25), (.84, -.79, .25), .020, 10)
    plate(lga, m["amber"], (.85, -.80, .25), (.11, .12, .11))

    start, chord, gap, height = 1.18, 1.40, .036, .84
    tube(bus, m["rim"], (-.68, 0, .784), (-.822, 0, .784), .102, 20)
    tube(wing, m["metal"], (-.834, 0, .784), (-start-.045, 0, height), .068, 16)
    for z in (height-.46, height+.46):
        beam(wing, m["metal"], (-.92, 0, height), (-start-.036, 0, z), .038)
    panels = []
    for i in range(3):
        edge = start+i*(1.80+gap)
        hinge_y = -.060 if i%2 else .060
        panel = node(f"array_0_panel_{i}", (-edge+gap/2, hinge_y, height),
                     panels[-1] if panels else wing)
        panels.append(panel)
        solar_panel(panel, m, (-edge-.90, 0, height), 1.80, chord)
        if i:
            for z in (height-.44, height+.44):
                tube(panel, m["metal"], (-edge+gap/2, hinge_y, z-.07),
                     (-edge+gap/2, hinge_y, z+.07), .032, 10)
                beam(panel, m["rim"], (-edge+gap/2, hinge_y, z), (-edge-.048, 0, z), .029)
    preserve_probe_axes()
    motion = {"array_0": dict(axis=local_axis(wing, (1, 0, 0)), tracking_deg=[-180, 180],
                              deployed_deg=0),
              "array_1": dict(state="empty_legacy_pivot"), "hga": dict(state="fixed")}
    for i, angle in ((1, 180), (2, -180)):
        motion[panels[i].name] = dict(axis=[0, 1, 0], stowed_deg=angle, deployed_deg=0)
    L.export(path, asset="Mangalyaan", mission="Mars Orbiter Mission", articulation=motion,
             references=["https://www.isro.gov.in/media_isro/pdf/Missions/PSLVC25/Mars-atlas-MOM.pdf",
                         "https://www.isro.gov.in/media_isro/pdf/Publications/Brochures/publication%2810%29.pdf",
                         "https://www.ursc.gov.in/interplanetary/html/mars.jsp"],
             reference_dimensions_m=dict(leaf=[1.80, 1.40], leaf_count=3, hga_diameter=2.20),
             notes="Single deployed left wing. To accordion the leaves, set tracking to zero and fold "
                   "the outer leaf first, then the middle leaf. The legacy right wing pivot is empty.",
             estimated_details={"bus": "추정: exact box dimensions, upper tank dimensions and plumbing.",
                                "antenna": "추정: feed tripod, depth, deployment bracket, low-gain mount and material tones.",
                                "instruments": "추정: housing dimensions, offsets, blanket coverage and foil seams.",
                                "solar_drive": "추정: root drive range and accordion hinge dimensions/angles."})


if __name__ == "__main__":
    replace_asset(L.ASSETS / "library/india/mangalyaan.glb", build,
                  ("Mangalyaan", "bus", "hga", "array_0", "array_1"))
