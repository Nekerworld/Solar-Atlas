"""Build Tiangong-1 as flown with two deployed solar wings."""
import sys
from math import tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import _lib as L
import soyuz_family as family
from soyuz_ms import ARRAY_ROTATIONS, DOCK_ROTATION, orient, solar_leaf, wing_motion


def build():
    L.reset()
    root = L.node("tiangong_1")
    lab = L.node("laboratory", parent=root)
    service = L.node("resource_module", parent=root)
    z_dock = 10.44
    dock = L.node("port_dock", (0, 0, z_dock), root)
    white = L.pbr("warm_white_thermal_surface", "ddd9cc", .045, .67)
    ivory = L.pbr("radiator_panels", "e5e2d6", .08, .52)
    dark = L.pbr("charcoal_insulation", "363a37", .025, .86)
    seam = L.pbr("raised_blanket_seam", "464b45", .04, .79)
    metal = L.pbr("aluminium", "b0ada1", .54, .42)
    recess = L.pbr("recess", "292d2f", .15, .76)
    bronze = L.pbr("propulsion_alloy", "7e7567", .53, .55)
    backing = L.pbr("panel_back", "536465", .18, .66)
    trace = L.pbr("rear_grid", "81928b", .26, .56)
    cells = [L.pbr(f"cell_{i}", color, .26, .41) for i, color in
             enumerate(("24454f", "2d4f59", "3d6169"))]
    m = {"steel": metal, "dark": recess, "engine": bronze,
         "glass": L.pbr("optics", "314951", .28, .24),
         "cloth": dark, "accent": seam, "wrinkled_cloth": True}

    L.lathe(service, metal, [(0,.26), (.94,.26), (1.16,.37), (1.21,.51)], 48)
    L.lathe(service, white, [(1.21,.51), (1.23,.58), (1.23,4.57), (1.19,4.71)], 48)
    L.lathe(service, metal, [(1.19,4.71), (1.19,4.91), (1.08,5.02)], 48)
    for i in range(4):
        a = (i+.5)*tau/4
        family.nozzle(service, family.polar(a,.62,.26), (0,0,-1), .125, .26, m)
        family.thruster_pod(service, a, 1.215, .69, m)
        for j in range(2):
            start = a-.42+j*.40
            L.lathe(service, ivory, [(1.235,1.22), (1.235,3.94)], 6, start=start, sweep=.36)
        family.handrail(service, a+.50, 1.23, 3.87, 4.43, m)

    # Characteristic narrow service cylinder, stepped shoulder and wide experiment cabin.
    family.blanket(lab, [(1.08,4.98), (1.18,5.09), (1.40,5.27), (1.58,5.53),
                         (1.674,5.76), (1.669,6.76), (1.68,6.91)], m)
    L.lathe(lab, white, [(1.68,6.91), (1.68,8.12)], 48)
    family.blanket(lab, [(1.68,8.12), (1.669,8.22), (1.675,8.61), (1.666,9.03),
                         (1.598,9.22), (1.45,9.38), (1.19,9.56), (.85,9.73),
                         (.61,9.91), (.58,10.02)], m)
    for i in range(12):
        a = (i+.5)*tau/12
        L.lathe(lab, seam, [(1.675,8.20), (1.673,9.04), (1.605,9.22),
                            (1.46,9.38), (1.199,9.56)], 1, start=a, sweep=.014)
        if i in (1, 4, 7, 10):
            family.handrail(lab, a, 1.575, 8.26, 8.68, m)
    for angle in (-1.57, .56):
        family.window(lab, angle, 1.525, 8.61, .105, m)

    L.lathe(dock, metal, [(.56,9.99), (.63,10.06), (.63,10.17), (.53,10.23),
                         (.53,z_dock), (.435,z_dock), (.435,10.24)], 48)
    L.cylinder(dock, recess, .436, 10.226, 10.240, 48)
    L.cylinder(dock, ivory, .332, 10.239, 10.251, 36)
    for i in range(3):
        angle = i*tau/3
        L.plate(dock, metal, family.polar(angle,.47,10.41), (.118,.16,.06), angle)
        L.plate(dock, metal, family.polar(angle+.28,.49,10.13), (.12,.17,.16), angle+.28)
    for i, angle in enumerate((.23, 2.93)):
        foot = family.polar(angle, 1.23, 4.11)
        antenna = L.node(f"service_antenna_{i}", foot, service)
        tip = family.polar(angle, 1.58, 4.45)
        L.tube(antenna, metal, foot, tip, .023, 8)
        L.plate(antenna, metal, tip, (.043,.35,.11), angle)
    camera = L.node("rendezvous_camera", (0,-.69,9.82), lab)
    L.plate(camera, metal, (0,-.69,9.95), (.17,.16,.21))
    L.cylinder(camera, m["glass"], .058, 10.048, 10.07, 20, (0,-.69))

    wings = []
    for i, sign in enumerate((-1, 1)):
        owner = L.node(f"array_{i}", (sign*1.41, 0, 2.75), root)
        wings.append(owner)
        L.beam(service, metal, (sign*1.21,0,2.75), (sign*1.34,0,2.75), .12)
        L.cylinder(owner, metal, .066, 2.68, 2.82, 16, (sign*1.41,0))
        L.tube(owner, metal, (sign*1.45,0,2.75), (sign*1.83,0,2.75), .059)
        for edge in (-1, 1):
            L.beam(owner, metal, (sign*1.50,0,2.75), (sign*1.86,0,2.75+edge*1.02), .043)
        for leaf in range(4):
            start = 1.84+leaf*1.64
            solar_leaf(owner, sign, start, 8.382 if leaf == 3 else start+1.62,
                       2.75, 2.91, (metal, recess, backing, trace, cells), 11, 16)

    L.merge()
    orient(dock, DOCK_ROTATION)
    motion = {}
    for i, wing in enumerate(wings):
        orient(wing, ARRAY_ROTATIONS[i])
        motion[wing.name] = wing_motion(wing, i, 80)
    L.export(
        L.ASSETS / "library/new_missions/tiangong_1.glb", asset="Tiangong_1",
        references=["https://en.cmse.gov.cn/news/201504/t20150402_44592.html",
                    "https://en.cmse.gov.cn/multimedia/images/201509/t20150930_45245.html",
                    "https://blogs.esa.int/rocketscience/2018/03/26/tiangong-1-frequently-asked-questions-2/"],
        reference_dimensions_m=dict(length=10.4, maximum_diameter=3.35,
                                    wing_approx_span=7, wing_approx_chord=3,
                                    legacy_envelope_xyz=[16.764,10.44,3.36], mating_y=10.44),
        articulation=motion,
        estimated_details={
            "laboratory": "추정: 어두운 단열 구역의 뒷면 범위, 솔기 수, 손잡이와 광학창의 방위.",
            "resource_module": "추정: 방열 패널 경계, 추력기 수·방위와 안테나 위치.",
            "docking": "추정: 가이드 두께와 카메라 외피.",
            "arrays": "추정: 패널 분할 수, 셀 피치와 배선, 표시용 회전 범위. 발사 적재 상태 생략.",
        },
        notes="Deployed station state. +Y points toward the Shenzhou mating face. "
              "Existing bounds and docking offset are retained.",
    )


if __name__ == "__main__":
    if not (L.ASSETS.parents[4] / "docs/codex/chronicle-models/STOP").exists():
        build()
