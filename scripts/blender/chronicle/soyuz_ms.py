"""Build the metre-scale Soyuz MS exterior with hardware from soyuz_family."""
import sys
from math import pi, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Matrix, Quaternion, Vector

import _lib as L
import soyuz_family as family

DEST = L.ASSETS / "library/iss_additional/soyuz_ms.glb"
ARRAY_ROTATIONS = ((.5, -.5, .5, .5), (.5, .5, -.5, .5))
DOCK_ROTATION = (0, -1, 0, 0)
MATING_Y = 6.98
SERVICE_INTERFACE_Y = 2.50
ORBITAL_INTERFACE_Y = 4.63
WING_HALF_SPAN = 5.35


def orient(owner, xyzw):
    """Change the local basis while preserving assembled child transforms."""
    basis = Matrix.Rotation(pi/2, 3, 'X')
    x, y, z, w = xyzw
    children = [(child, child.matrix_world.copy()) for child in owner.children]
    owner.rotation_mode = 'QUATERNION'
    owner.rotation_quaternion = (basis @ Quaternion((w, x, y, z)).to_matrix()
                                 @ basis.inverted()).to_quaternion()
    bpy.context.view_layer.update()
    for child, matrix in children:
        child.matrix_world = matrix
    bpy.context.view_layer.update()


def wing_motion(owner, index, travel):
    axis = owner.rotation_quaternion.inverted() @ Vector((0, 0, 1))
    return dict(axis=[round(axis.x), round(axis.z), round(-axis.y)],
                deployed_deg=0, stowed_deg=(2*index-1)*travel)


def solar_leaf(owner, sign, x0, x1, z, chord, mats, columns, rows):
    """Rigid panel with individual glass cells and a rear interconnect grid."""
    rail, substrate, back, trace, cells = mats
    mid = sign*(x0+x1)/2
    width = x1-x0
    L.plate(owner, substrate, (mid, 0, z), (width, .040, chord))
    for edge in (-1, 1):
        L.plate(owner, rail, (mid, 0, z+edge*(chord/2-.016)), (width, .052, .032))
        L.plate(owner, rail, (mid+edge*(width/2-.014), 0, z), (.028, .051, chord-.064))
    corners = [(sign*x0, .021, z-chord/2), (sign*x0, .021, z+chord/2),
               (sign*x1, .021, z+chord/2), (sign*x1, .021, z-chord/2)]
    L.mesh(owner, back, corners, [(0, 1, 2, 3) if sign > 0 else (3, 2, 1, 0)])
    dx, dz = (width-.09)/columns, (chord-.09)/rows
    left, bottom = x0+.045, z-chord/2+.045
    for i in range(columns):
        for j in range(rows):
            x, y = left+i*dx, bottom+j*dz
            quad = [(sign*x, -.022, y), (sign*(x+dx-.008), -.022, y),
                    (sign*(x+dx-.008), -.022, y+dz-.009), (sign*x, -.022, y+dz-.009)]
            tone = (i*7+j*5) % 17
            L.mesh(owner, cells[0 if tone < 12 else 1 if tone < 16 else 2],
                   quad, [(0, 1, 2, 3) if sign > 0 else (3, 2, 1, 0)])
    for i in range(columns+1):
        L.plate(owner, trace, (sign*(left+i*dx), .023, z), (.010, .004, chord-.10))
    for j in range(rows+1):
        L.plate(owner, trace, (mid, .022, bottom+j*dz), (width-.10, .004, .008))


def build():
    L.reset()
    m = {}
    colors = dict(cloth=("2d3030", .03, .89), accent=("434542", .04, .82),
                  steel=("b8b8b0", .51, .39), white_radiator=("dbd9cf", .04, .66),
                  engine=("81766b", .52, .51), dark=("22292b", .12, .72),
                  shield=("4f4841", .12, .83), glass=("263840", .32, .19),
                  reflector=("d4d5cc", .17, .46))
    for name, properties in colors.items():
        m[name] = L.pbr(name, *properties)
    m["wrinkled_cloth"] = True
    root = L.node("Soyuz_MS")
    service = L.node("service_module", parent=root)
    capsule = L.node("descent_module", (0, 0, 3.32), root)
    orbital = L.node("orbital_module", (0, 0, 5.72), root)
    dock = L.node("dock", (0, 0, family.DOCK), orbital)

    # The white radiator covers a long, tapered skirt. Cut back two short
    # sectors at the hinge stations so the wing roots can sweep clear.
    skirt = [(1.27, .18), (1.36, .32), (1.34, .55), (1.29, 1.08),
             (1.26, 1.58), (1.22, 1.82), (1.14, 1.94)]
    L.lathe(service, m["steel"], [(0, .26), (1.16, .26), skirt[0]], 48)
    for half in range(2):
        a = half*pi
        L.lathe(service, m["white_radiator"], skirt, 32, start=a+.20, sweep=pi-.40)
        L.lathe(service, m["steel"],
                [(1.27, .18), (1.34, .32), (1.32, .55), (1.20, 1.04),
                 (1.20, 1.58), (1.20, 1.82), (1.14, 1.94)],
                8, start=a-.20, sweep=.40)
    family.blanket(service, [(1.14, 1.936), (1.14, 1.98), (1.10, 2.13),
                            (1.03, 2.32), (.97, SERVICE_INTERFACE_Y-.09), (.93, SERVICE_INTERFACE_Y-.084)], m)
    family.nozzle(service, (0, 0, .26), (0, 0, -1), .34, .26, m)
    for i in range(12):
        a = (i+.5)*tau/12
        L.lathe(service, m["steel"], [(1.348, .48), (1.292, 1.08), (1.263, 1.58),
                                     (1.233, 1.76)], 1, start=a, sweep=.016)
        L.beam(service, m["engine"], family.polar(a, .51, .254),
               family.polar(a, 1.14, .254), .028)
    for a in (.53, 2.61, 3.67, 5.75):
        family.thruster_pod(service, a, 1.16, 1.92, m)

    family.return_section(capsule, False, SERVICE_INTERFACE_Y, ORBITAL_INTERFACE_Y, m)
    # Use an elongated rounded shell with a short mating collar at the nose.
    profile = [(.42, ORBITAL_INTERFACE_Y+.027), (.58, 4.75), (.79, 4.89), (.95, 5.10),
               (1.06, 5.34), (1.10, 5.60), (1.10, 5.85), (1.06, 6.09),
               (.96, 6.33), (.80, 6.53), (.62, 6.69), (.47, 6.83)]
    family.blanket(orbital, profile, m, socket=True)
    family.band(orbital, m["steel"], .51, 6.81, .065)
    hatch = family.radial_frame(-1.45, 1.05, 5.72)
    L.lathe(orbital, m["accent"], [(.37, 0), (.36, .071), (.33, .103), (0, .109)],
            32, transform=hatch)
    L.lathe(orbital, m["steel"], [(.37, .068), (.352, .108), (.331, .11)], 32, transform=hatch)
    family.window(orbital, -2.35, 1.06, 5.49, .15, m)
    for a in (-.93, -1.98, .9, 2.3):
        family.handrail(orbital, a, 1.095, 5.49, 5.88, m)

    motion = {}
    family.docking(dock, {"id": "soyuz_ms"}, m, motion)
    for i, (a, reach, size) in enumerate(((.55, 1.50, .23), (2.68, 1.49, .19))):
        base = family.polar(a, .99, 5.92+i*.09)
        antenna = L.node(("kurs_tracking_antenna", "kurs_range_antenna")[i], base, orbital)
        family.kurs_disc(antenna, m, base, family.polar(a, reach, 6.50),
                         family.polar(a, .38, 1), size)
    camera = L.node("docking_camera", (.69, -.36, 6.38), orbital)
    L.plate(camera, m["steel"], (.69, -.36, 6.49), (.20, .18, .22))
    L.cylinder(camera, m["glass"], .064, 6.60, 6.633, 20, (.69, -.36))
    for i, a in enumerate((-.38, 1.64, 3.4)):
        foot = family.polar(a, .79, 6.36)
        aerial = L.node(f"rendezvous_whip_{i}", foot, orbital)
        L.tube(aerial, m["steel"], foot, family.polar(a, 1.06, 6.89), .015, 8)

    backing = L.pbr("cell_back", "62655e", .18, .63)
    trace = L.pbr("rear_interconnect", "aaa491", .29, .56)
    cells = [L.pbr(f"cell_{i}", color, .27, .42) for i, color in
             enumerate(("293b4b", "344657", "485261"))]
    wings = []
    hinge_y = 1.33
    for i, sign in enumerate((-1, 1)):
        wing = L.node(f"array_{i}", (sign*1.33, 0, hinge_y), service)
        wings.append(wing)
        L.beam(service, m["steel"], (sign*1.19, 0, hinge_y), (sign*1.29, 0, hinge_y), .076)
        L.cylinder(wing, m["steel"], .045, hinge_y-.06, hinge_y+.06, 16, (sign*1.33, 0))
        L.tube(wing, m["steel"], (sign*1.36, 0, hinge_y), (sign*1.71, 0, hinge_y), .038)
        for edge in (-1, 1):
            L.beam(wing, m["steel"], (sign*1.45, 0, hinge_y),
                   (sign*1.75, 0, hinge_y+edge*.57), .028)
        for leaf in range(3):
            start = 1.72+leaf*1.21
            solar_leaf(wing, sign, start, WING_HALF_SPAN if leaf == 2 else start+1.195,
                       hinge_y, 1.65, (m["steel"], m["dark"], backing, trace, cells), 9, 12)

    L.merge()
    # The Soyuz-family docking helper authors its meshes at the original face.
    dock.location.z += MATING_Y-family.DOCK
    bpy.context.view_layer.update()
    orient(dock, DOCK_ROTATION)
    for i, wing in enumerate(wings):
        orient(wing, ARRAY_ROTATIONS[i])
        motion[wing.name] = wing_motion(wing, i, 78)
    motion.update(orbital_module={"action": "separate", "world_axis": [0, 1, 0]},
                  service_module={"action": "separate", "world_axis": [0, -1, 0]},
                  heatshield={"action": "retain_for_entry"})
    L.export(
        DEST, asset="Soyuz_MS",
        references=["https://iss.jaxa.jp/iss/jaxa_exp/kanai/material/kanai_press-kit_00_1207.pdf",
                    "https://www.nasa.gov/international-partner-rockets-and-spacecraft/",
                    "https://ntrs.nasa.gov/api/citations/20160014851/downloads/20160014851.pdf#page=94",
                    "https://commons.wikimedia.org/wiki/File:Soyuz_MS-12_spacecraft_approaching_the_docking_port_(1).jpg"],
        reference_dimensions_m=dict(length=MATING_Y, diameter=2.72, wing_span=2*WING_HALF_SPAN,
                                    service_diameter=2.72, descent_diameter=2.20, orbital_diameter=2.20,
                                    mating_y=MATING_Y, service_interface_y=SERVICE_INTERFACE_Y,
                                    orbital_interface_y=ORBITAL_INTERFACE_Y,
                                    estimated_module_axial_lengths=dict(service=2.50, descent=2.13, orbital=2.35)),
        articulation=motion,
        estimated_details={
            "module_lengths": "추정: JAXA는 전장과 모듈별 지름을 제시한다. 축 구간은 NASA 계열 도면과 비행 사진을 바탕으로 배분했다.",
            "blankets": "추정: 주름 깊이, 솔기·해치 각도와 보이지 않는 면의 색.",
            "service_equipment": "추정: 방열판 이음매, 노즐 세부와 추력기 방위.",
            "rendezvous_equipment": "추정: Kurs 반사판 직경·방위, 카메라 및 휩 안테나 위치.",
            "arrays": "추정: 셀 피치와 뒷면 배선, 루트의 표시용 회전 범위. 실제 발사 접힘 순서는 생략.",
        },
        notes="Deployed orbital state. JAXA overall dimensions, with the aft origin at zero and the dock face at +6.98 m. "
              "Approach probe slides along +world Y (dock local Y); move it back before mating. "
              "Retain descent_module alone for capsule entry. Fixed orbital antennas have no authored hinge travel.",
    )


if __name__ == "__main__":
    if not (L.ASSETS.parents[4] / "docs/codex/chronicle-models/STOP").exists():
        build()
