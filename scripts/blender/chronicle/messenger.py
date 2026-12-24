"""MESSENGER Mercury-orbit exterior. Run with Blender in background mode."""
from math import cos, pi, sin
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from mathutils import Vector

import _lib as L
from _lib import beam, cylinder, lathe, mesh, node, pbr, plate, tube
from _d1 import local_axis, preserve_probe_axes, probe_nodes, propulsion, quilt, replace_asset, solar_panel


def build(path):
    L.reset()
    bus, hga, wings = probe_nodes("messenger", .8695, .7112, 1.35)
    root = bus.parent
    m = dict(foil=pbr("amber_kapton", "cb681d", .54, .37),
             foil_light=pbr("gold_tape", "dda246", .56, .41),
             dark=pbr("carbon_composite", "29292e", .20, .69),
             black=pbr("black_blanket", "353136", .04, .84),
             metal=pbr("machined_alloy", "a6aab3", .59, .36),
             ceramic=pbr("woven_ceramic", "dedbd2", .01, .89),
             seam=pbr("ceramic_binding", "bcbbae", .02, .82),
             radiator=pbr("radiator", "d9d8d1", .19, .50),
             back=pbr("solar_panel_back", "856338", .31, .54),
             rim=pbr("array_frame", "68676a", .52, .41),
             mirror=[pbr("osr_silver", "bccad4", .66, .27), pbr("osr_gray", "a2b2c0", .65, .32)],
             cell=[pbr(f"gaas_{i}", rgb, .30, .31) for i, rgb in
                   enumerate(("222936", "2b3449", "393e4e"))])

    plate(bus, m["dark"], (0, 0, 1.055), (1.42, 1.27, 1.59))
    for z in (.24, 1.85):
        plate(bus, m["metal"], (0, 0, z), (1.47, 1.31, .049))
    for sign in (-1, 1):
        quilt(bus, m["foil"], (sign*.729, 0, 1.04), (0, sign, 0), (0, 0, 1),
              (1.25, 1.55), sign+2)
        plate(bus, m["radiator"], (sign*.756, .27, 1.41), (.039, .43, .65))
        for y in (-.612, .612):
            beam(bus, m["dark"], (sign*.727, y, .25), (sign*.727, y, 1.84), .035)
        tube(bus, m["metal"], (sign*.65, 0, .7112), (sign*.8695, 0, .7112), .102, 20)
    quilt(bus, m["foil"], (0, .650, 1.04), (-1, 0, 0), (0, 0, 1), (1.39, 1.55), 6)
    quilt(bus, m["black"], (0, -.654, 1.04), (1, 0, 0), (0, 0, 1), (1.38, 1.55), 4)
    cylinder(bus, m["dark"], .60, 0, .22, 48)
    cylinder(bus, m["metal"], .632, .012, .064, 48)
    propulsion(bus, m, (.05, .12, 1.86), (0, 0, 1), .155, .24)
    for x, y, radius in ((-.40, .19, .235), (.46, .25, .174)):
        lathe(bus, m["metal"], [(radius*.72, 1.864), (radius, 1.93), (radius, 2.04),
                                (radius*.80, 2.12), (radius*.47, 2.15), (0, 2.16)],
              32, (x, y), caps=True)
        lathe(bus, m["foil_light"], [(radius+.007, 1.96), (radius+.007, 1.99)], 32, (x, y))
    for x in (-.52, .52):
        for y in (-.44, .43):
            plate(bus, m["foil_light"], (x, y, 1.89), (.22, .20, .074))
            propulsion(bus, m, (x, y, 1.92), (0, 0, 1), .036, .08)
    for x in (-.38, -.08):
        plate(bus, m["metal"], (x, .58, 1.92), (.20, .17, .21), .34)
        tube(bus, m["dark"], (x, .57, 1.94), (x-.055, .77, 2.02), .071, 14)
    for x, z, size in ((-.42, .82, .17), (.32, 1.47, .24), (.08, 1.04, .15)):
        plate(bus, m["black"], (x, .708, z), (size*1.3, .15, size))
        propulsion(bus, m, (x, .76, z), (0, 1, 0), size*.32, .06)

    shade = node("sunshade", (0, -.11, .06), root)
    # Keep the soft folds shallow; the panel thickness and edge binding have
    # separate surfaces so the ceramic reads from the spacecraft side too.
    steps, rows = 46, 13
    vertices = []
    for row in range(rows+1):
        v = row/rows
        for col in range(steps+1):
            a = pi+pi*col/steps
            wrinkle = .012*sin(pi*v)*sin(col*1.95+2.5*sin(v*5))
            radius = 1.0+wrinkle
            vertices.append((radius*cos(a), -.11+radius*sin(a), .06+2.50*v))
    faces = [(j*(steps+1)+i, j*(steps+1)+i+1, (j+1)*(steps+1)+i+1, (j+1)*(steps+1)+i)
             for j in range(rows) for i in range(steps)]
    back = [(x*.982, -.11+(y+.11)*.982, z) for x, y, z in vertices]
    count = len(vertices)
    mesh(shade, m["ceramic"], vertices+back,
         faces+[tuple(i+count for i in face[::-1]) for face in faces], smooth=True)
    for z in (.063, .91, 1.73, 2.556):
        lathe(shade, m["seam"], [(1.005, z-.009), (1.005, z+.009)], steps, (0, -.11),
              start=pi, sweep=pi)
    for sign in (-1, 1):
        tube(shade, m["seam"], (sign, -.11, .06), (sign, -.11, 2.56), .016, 8)
        for z in (.34, 2.05):
            beam(shade, m["metal"], (sign*.99, -.125, z), (sign*.69, -.33, min(z, 1.84)), .043)
    for x in (-.31, -.11, .11, .31):
        y = -.125-(1-x*x)**.5
        plate(hga, m["seam"], (x, y, 2.18), (.172, .036, .229), x*.82)
        plate(hga, m["ceramic"], (x, y-.023, 2.18), (.152, .02, .202), x*.82)
    rear_antenna = node("hga_antisun", (0, .68, 1.65), root)
    for x in (-.235, .235):
        plate(rear_antenna, m["radiator"], (x, .727, 1.66), (.43, .085, .095))
        plate(rear_antenna, m["metal"], (x, .756, 1.55), (.31, .118, .068))
    for x in (-.39, -.20, .20, .39):
        y = -.145-(1-x*x)**.5
        plate(shade, m["metal"], (x, y, .59), (.084, .066, .085), x)
        plate(shade, m["dark"], (x, y-.035, .59), (.043, .018, .042), x)

    base = Vector((.33, .71, 1.17))
    direction = Vector((.10, 1, .055)).normalized()
    boom = node("magnetometer_boom", base, root)
    for low, high, radius in ((0, .30, .055), (.27, 1.86, .024), (1.83, 3.56, .017)):
        tube(boom, m["metal"] if low < .27 else m["dark"], base+direction*low,
             base+direction*high, radius, 10)
    tube(boom, m["metal"], base+direction*1.78, base+direction*1.95, .032, 10)
    tip = base+direction*3.60
    plate(boom, m["metal"], tip, (.123, .121, .108))
    plate(boom, m["radiator"], tip+Vector((0, .065, 0)), (.073, .024, .074))

    for i, wing in enumerate(wings):
        sign = 2*i-1
        tube(wing, m["metal"], (sign*.8715, 0, .7112), (sign*1.83, 0, .97), .048, 12)
        for z in (.48, 1.46):
            beam(wing, m["rim"], (sign*1.20, 0, .80), (sign*1.76, 0, z), .029)
        solar_panel(wing, m, (sign*2.565, 0, .97), 1.65, 1.50, striped=True)
    preserve_probe_axes()
    motion = {wing.name: dict(axis=local_axis(wing, (1, 0, 0)), tracking_deg=[-180, 180],
                              deployed_deg=0) for wing in wings}
    motion.update(hga=dict(state="fixed"), hga_antisun=dict(state="fixed"),
                  magnetometer_boom=dict(state="deployed", hinge_travel="unverified"))
    L.export(path, asset="MESSENGER", mission="MESSENGER Mercury orbiter", articulation=motion,
             references=["https://www.jhuapl.edu/sites/default/files/2023-03/MESSENGER_Launch_Press_Kit.pdf#page=29",
                         "https://tfaws.nasa.gov/TFAWS12/Proceedings/TFAWS2012-PT-003.pdf#page=3",
                         "https://cdaweb.gsfc.nasa.gov/misc/NotesM.html"],
             reference_dimensions_m=dict(bus=[1.42, 1.85, 1.27], shade=[2.0, 2.5],
                                         panel=[1.65, 1.50], magnetometer_boom=3.60),
             notes="Deployed Mercury-orbit exterior. Legacy HGA pivot now owns the fixed Sun-facing array area.",
             estimated_details={"shade": "추정: exact curvature, textile seams and attachment brackets.",
                                "arrays": "추정: row pitch, drive arms and rear finish.",
                                "bus": "추정: blanket coverage, radiator boundaries, detailed optics and thruster geometry.",
                                "antennas_and_boom": "추정: radome sizes, aft radiators on the antenna deck, boom inclination and sensor housing."})


if __name__ == "__main__":
    replace_asset(L.ASSETS / "library/delta_ii/messenger.glb", build,
                  ("messenger", "bus", "hga", "array_0", "array_1"))
