"""Build the five D2 ascender and return GLBs in their original metre frames."""

from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import sys

from mathutils import Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


PAYLOADS = L.ASSETS / "library/payloads"
CE_TRANSFER = "https://doi.org/10.3390/aerospace10120992"
CE_STRUCTURE = "https://doi.org/10.1360/SST-2021-0137"
CE_CAPTURE = "https://www.xinhuanet.com/politics/2020-12/06/c_1126826816.htm"
CE_ASCENT = "https://www.cnsa.gov.cn/n6758823/n6758844/n6760243/n6760244/c6810747/content.html"
CE_MOON_PHOTO = "https://www.cnsa.gov.cn/english/n6465652/n6465653/c10546977/content.html"
CE_RECOVERY = "https://www.cnsa.gov.cn/english/n6465652/n6465653/c10573115/content.html"
CE5_RECOVERY = "https://www.xinhuanet.com/tech/2021-02/22/c_1127126338.htm"
STARDUST_DRAWING = "https://ntrs.nasa.gov/api/citations/20080013470/downloads/20080013470.pdf#page=3"
STARDUST_PHOTO = "https://science.nasa.gov/photojournal/sample-return-capsule/"
STARDUST_PDS = "https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument%3Asdu.src&version=1.3"


def polar(radius, angle, z):
    return Vector((radius * cos(angle), radius * sin(angle), z))


def quilt(node, material, start, end, normal, bottom, top, seed):
    """Fold a single blanket into irregular raised facets within its seam."""
    rng = Random(seed)
    start, end, normal = map(Vector, (start, end, normal))
    columns, rows = 16, 11
    vertices = []
    for row in range(rows + 1):
        for col in range(columns + 1):
            t, u = col / columns, row / rows
            rise = 0
            if 0 < col < columns and 0 < row < rows:
                t += rng.uniform(-.31, .31) / columns
                u += rng.uniform(-.31, .31) / rows
                crest = abs(sin(13 * t + 9 * u + .5 * sin(17 * u)))
                rise = (.001 + .011 * crest ** 5) * rng.uniform(.55, 1)
            vertices.append(start.lerp(end, t) + normal * rise
                            + Vector((0, 0, bottom + (top - bottom) * u)))
    faces = []
    for row in range(rows):
        for col in range(columns):
            i = row * (columns + 1) + col
            j = i + columns + 1
            faces.extend(((i, i + 1, j + 1), (i, j + 1, j)))
    L.mesh(node, material, vertices, faces)


def deck(node, material, corners, z, opening):
    # Matching angular samples leave a real passage instead of a disk drawn over the deck.
    outer = []
    for i, a in enumerate(corners):
        b = corners[(i + 1) % len(corners)]
        outer.extend(Vector((*a, z)).lerp((*b, z), j / 8) for j in range(8))
    inner = [Vector((v.x, v.y, 0)).normalized() * opening + Vector((0, 0, z)) for v in outer]
    count = len(outer)
    faces = [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
    L.mesh(node, material, outer + inner, faces)


def ascender(stem):
    root = L.node(stem)
    stage = L.node("ascender", parent=root)
    bus = L.node("Ascent vehicle foil-wrapped bus", (0, 0, .41), stage)
    dock = L.node("Docking receptacle", (0, 0, .862), stage)
    transfer = L.node("Sample transfer housing", (.38, -.36, .877), stage)
    thruster = L.node("thruster", (0, 0, .03), stage)
    bell = L.node("Thruster bell", (0, 0, .03), thruster)

    frame = L.pbr("anodized_frame", "8c9291", .60, .39)
    bare = L.pbr("machined_aluminium", "bac1c3", .65, .29)
    foil = L.pbr("amber_multilayer_blanket", "c49340", .58, .39)
    silver = L.pbr("aluminized_blanket", "b9bbb4", .63, .37)
    seam = L.pbr("blanket_seam", "97723e", .42, .52)
    black = L.pbr("dark_thermal_blanket", "303333", .13, .66)
    ceramic = L.pbr("pale_equipment_face", "d0cfc0", .18, .55)
    nozzle = L.pbr("refractory_alloy", "655d56", .64, .39)
    hot_wall = L.pbr("nozzle_inner_wall", "302d2c", .34, .63)

    corners = [(-.519, -.580), (.519, -.580), (.680, -.419), (.680, .419),
               (.519, .580), (-.519, .580), (-.680, .419), (-.680, -.419)]
    ring = [(*p, z) for z in (.044, .797) for p in corners]
    # Keep the wrapped panels inside the reference envelope. The exposed rails define it.
    inset_ring = [(x * .962, y * .962, z) for x, y, z in ring]
    L.mesh(bus, black, inset_ring, [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)])
    for i, a in enumerate(corners):
        b = corners[(i + 1) % 8]
        a, b = Vector((*a, 0)), Vector((*b, 0))
        along = b - a
        normal = Vector((along.y, -along.x, 0)).normalized()
        outside = normal * .014
        quilt(bus, (silver, foil, black, foil, silver, foil, black, foil)[i],
              a.lerp(b, .034) - outside, a.lerp(b, .966) - outside, normal, .105, .747, i + 36)
        for z in (.078, .765):
            offset = Vector((0, 0, z))
            L.tube(bus, seam, a.lerp(b, .045) - outside + offset,
                   a.lerp(b, .955) - outside + offset, .006, 6)
    deck(bus, frame, corners, .047, .245)
    deck(bus, frame, corners, .795, .155)
    # Compartment covers and sensor heads are recessed into selected blanket bays.
    for side in (-1, 1):
        L.plate(bus, ceramic, (side * .669, -.12, .448), (.021, .306, .24))
        for offset in (-.12, .12):
            for z in (.36, .535):
                L.tube(bus, bare, (side * .6795, -.12 + offset, z),
                       (side * .680, -.12 + offset, z), .011, 8)
        L.plate(bus, frame, (side * .469, .328, .816), (.20, .22, .04))
        L.plate(bus, black, (side * .469, .328, .84), (.152, .155, .012))
        L.cylinder(bus, bare, .046, .847, .866, 20, xy=(side * .469, .328))
        L.cylinder(bus, black, .032, .866, .872, 20, xy=(side * .469, .328))
    for x in (-.427, .427):
        L.plate(bus, seam, (x, -.35, .067), (.15, .16, .134))
        L.tube(bus, bare, (x, -.34, .15), (x * .63, -.24, .05), .017, 8)
    L.lathe(transfer, bare, [(.154,.795), (.145,.822), (.131,.846), (.109,.846), (.109,.671)], 48)
    L.cylinder(transfer, black, .107, .665, .672, 40)
    for i in range(3):
        angle = pi / 2 + i * tau / 3
        radial = polar(1, angle, 0)
        tangent = polar(1, angle + pi / 2, 0)
        middle = radial * .414
        for sign in (-1, 1):
            foot = middle + tangent * sign * .106
            L.cylinder(dock, frame, .043, .795, .820, 16, xy=foot.xy)
            L.tube(dock, bare, foot + Vector((0, 0, .818)), foot + Vector((0, 0, .910)), .021, 10)
        L.tube(dock, bare, middle - tangent * .116 + Vector((0, 0, .912)),
               middle + tangent * .116 + Vector((0, 0, .912)), .0175, 16)

    L.lathe(bell, nozzle, [(.180,-.150), (.180,-.142), (.171,-.118), (.14,-.072),
                          (.095,-.026), (.070,.008), (.071,.030)], 64)
    L.lathe(bell, hot_wall, [(.046,.030), (.058,-.011), (.084,-.040), (.126,-.080),
                             (.163,-.134), (.170,-.150), (.180,-.150)], 64)
    for z, r, h in [(-.130,.173,.006), (-.079,.148,.006), (-.012,.089,.008)]:
        L.lathe(bell, bare, [(r, z), (r, z + h)], 48)
    L.cylinder(bell, hot_wall, .046, .028, .030, 32)
    L.lathe(bus, frame, [(.245,.05), (.229,.020), (.116,.020), (.097,.045)], 40)
    L.merge()
    # Restore the legacy +Z glTF half-turn and preserve the assembled nozzle geometry.
    rotation = Quaternion((0, -1, 0), pi)
    for piece in bell.children:
        piece.data.transform(rotation.inverted().to_matrix().to_4x4())
    thruster.rotation_mode = "QUATERNION"
    thruster.rotation_quaternion = rotation
    return dict(references=[CE_TRANSFER, CE_CAPTURE, CE_ASCENT, CE_MOON_PHOTO],
                reference_dimensions_m={"legacy_envelope_xyz": [1.36, 1.0795, 1.16],
                                        "sample_container_diameter": .18, "sample_container_length": .26},
                articulation={},
                notes="Chang’e 5/6 share the exterior. Three passive capture bars around an open sample-transfer "
                      "channel and one downward main bell. The bell is fixed. Estimate: outer bus chamfers, "
                      "blanket color boundaries and folds, the underside and nozzle contour, capture-bar scale, "
                      "cover/optics positions and their local finish. No deployable wings are represented.")


def exterior_point(profile, angle, z, offset):
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if z0 <= z <= z1 and z1 > z0:
            return polar(r0 + (r1 - r0) * (z - z0) / (z1 - z0) + offset, angle, z)
    raise ValueError(f"Point off exterior: {z}")


def patch(node, material, profile, angle, z, angular_radius, height, offset):
    center = exterior_point(profile, angle, z, offset)
    rim = [exterior_point(profile, angle + angular_radius * cos(a), z + height * sin(a), offset)
           for a in (i * tau / 32 for i in range(32))]
    # An interpolated inner ring follows the curved shell instead of spanning across it.
    inner = [exterior_point(profile, angle + angular_radius * .55 * cos(a),
                            z + height * .55 * sin(a), offset)
             for a in (i * tau / 32 for i in range(32))]
    faces = [(0, 1 + i, 1 + (i + 1) % 32) for i in range(32)]
    faces += [(1 + i, 33 + i, 33 + (i + 1) % 32, 1 + (i + 1) % 32) for i in range(32)]
    L.mesh(node, material, [center] + inner + rim, faces, smooth=True)


def china_capsule():
    root = L.node("return_capsule")
    shell = L.node("Blunt return capsule heat shield and backshell", parent=root)
    heatshield = L.node("heatshield", parent=shell)
    backshell = L.node("backshell", (0, 0, .152), shell)
    hatch = L.node("sample_hatch", (0, .286, .737), backshell)
    ablator = L.pbr("dark_ablative_heatshield", "363338", .04, .82)
    shoulder = L.pbr("dark_shoulder_seal", "49413a", .20, .63)
    brown = L.pbr("amber_thermal_protection", "9c7553", .15, .64)
    warm = L.pbr("brown_thermal_protection", "8a643f", .16, .67)
    pale = L.pbr("cap_thermal_protection", "b49774", .20, .59)
    recess = L.pbr("socket_recess", "333134", .22, .66)
    alloy = L.pbr("dull_metal", "a19a8c", .63, .45)
    L.lathe(heatshield, ablator, [(0,0), (.135,.002), (.28,.011), (.424,.026), (.53,.043),
                                 (.604,.066), (.642,.088), (.662,.111), (.670,.136),
                                 (.668,.152)], 112)
    L.lathe(backshell, shoulder, [(.668,.152), (.664,.163), (.660,.171)], 112)
    profile = [(.660,.171), (.652,.196), (.642,.225), (.628,.265), (.612,.304),
               (.595,.345), (.574,.389), (.551,.431), (.525,.477), (.497,.523),
               (.468,.571), (.437,.618), (.404,.663), (.378,.696), (.355,.719),
               (.342,.730), (.327,.735), (.271,.735), (.257,.735), (.248,.719)]
    L.lathe(backshell, brown, profile[:10], 112)
    L.lathe(backshell, warm, profile[9:16], 112)
    L.lathe(backshell, pale, profile[15:], 112)
    L.cylinder(backshell, recess, .246, .703, .715, 72)
    for i in range(12):
        angle = i * tau / 12 + pi / 12
        z = .555 + .042 * (i % 2)
        patch(backshell, warm, profile, angle, z, .070, .031, .0015)
        patch(backshell, alloy, profile, angle, z, .037, .016, .0028)
        patch(backshell, recess, profile, angle, z, .024, .010, .004)
    for i in range(10):
        angle = i * tau / 10
        xy = polar(.304, angle, 0).xy
        L.cylinder(backshell, alloy, .009, .735, .739, 10, xy=xy)
    L.lathe(hatch, shoulder, [(0,.737), (.256,.737), (.263,.741), (.264,.752),
                              (.256,.761)], 80)
    L.lathe(hatch, pale, [(.256,.761), (.246,.766), (.210,.770), (0,.770)], 80)
    for x in (-.094, .094):
        L.tube(backshell, alloy, (x - .033, .286, .7355), (x + .033, .286, .7355), .012, 12)
    return dict(references=[CE_STRUCTURE, CE5_RECOVERY, CE_RECOVERY,
                            "https://www-yufa.kepuchina.cn/article/articleinfo?ar_id=58774&business_type=100&classify=0"],
                reference_dimensions_m={"legacy_envelope_xyz": [1.34, .77, 1.34]},
                articulation={"sample_hatch": {"axis": [1, 0, 0], "closed_deg": 0, "open_deg": -95}},
                notes="Shared closed bell-shaped cap, with the post-return photographs as the surface reference. "
                      "Estimate: pre-entry hues, protection boundaries, the small dark ports and their layout, "
                      "hatch outline, hinge position and motion. The 0.77 m legacy height is retained "
                      "for the scene despite the approximately 1.4 m published returner height. "
                      "Simplified hatch underside, no deployed parachute or flags.")


def stardust():
    root = L.node("stardust")
    capsule = L.node("return_capsule", parent=root)
    old_shell = L.node("Sample return blunt cone", parent=capsule)
    hinge_z = .283 * .32 / .499
    shield = L.node("heatshield", (0, .404, hinge_z), old_shell)
    back = L.node("backshell", (0, 0, hinge_z), old_shell)
    tray = L.node("sample_tray", (0, 0, .176), back)
    pica = L.pbr("charcoal_pica", "41464a", .05, .79)
    edge = L.pbr("worn_shoulder", "555a5d", .08, .71)
    coating = L.pbr("graphite_backshell", "292d30", .07, .72)
    cover = L.pbr("dark_top_cover", "373c3f", .11, .68)
    white = L.pbr("pale_side_marker", "dfdfd2", .00, .67)
    hinge = L.pbr("titanium_hinge", "7d7e79", .62, .42)
    liner = L.pbr("inner_aeroshell", "727067", .24, .64)
    canister = L.pbr("sample_vault", "9f855a", .52, .45)
    cell = L.pbr("collector_tiles", "55635f", .12, .58)

    # Langley section stations, compressed in Y to match the shipped model envelope.
    def section(profile):
        return [(r * .810 / .811, z * .320 / .499) for r, z in profile]

    L.lathe(shield, pica, section([(0,0), (.032,.0023), (.065,.0098), (.097,.0225), (.11,.0296),
                                   (.145,.050), (.198,.081), (.25,.1115), (.302,.142),
                                   (.352,.172), (.385,.193), (.398,.2115), (.4055,.243)]), 112)
    L.lathe(shield, edge, section([(.4055,.243), (.4055,.259), (.404,.273), (.400,.282)]), 112)
    L.lathe(shield, liner, section([(.400,.282), (.369,.282), (.363,.266), (.34,.228),
                                   (.27,.177), (.18,.115), (.088,.070), (0,.051)]), 112)
    profile = section([(.400,.284), (.396,.293), (.384,.310), (.367,.334),
                       (.344,.365), (.320,.398), (.294,.434), (.267,.471),
                       (.251,.492), (.247,.496), (.234,.498)])
    L.lathe(back, coating, profile, 112)
    L.lathe(back, cover, section([(.234,.498), (.219,.499), (.179,.499), (.164,.497), (0,.497)]), 112)
    L.lathe(back, liner, section([(.248,.460), (.319,.352), (.365,.300), (.374,.284),
                                 (.400,.284)]), 112)
    patch(back, white, profile, -pi / 2, .231, .120, .025, .0013)
    for x in (-.052, .052):
        L.tube(back, hinge, (x - .028,.390,hinge_z + .011),
               (x + .028,.390,hinge_z + .011), .009, 12)
    L.cylinder(tray, canister, .243, .184, .203, 72)
    L.cylinder(tray, cell, .204, .1815, .184, 72)
    for i in range(-5, 6):
        for j in range(-5, 6):
            if i * i + j * j <= 28:
                L.plate(tray, canister, (i * .032, j * .032, .181), (.029, .029, .004))
    return dict(references=[STARDUST_DRAWING, STARDUST_PHOTO, STARDUST_PDS],
                reference_dimensions_m={"legacy_envelope_xyz": [.81, .32, .81],
                                        "langley_max_diameter": .811, "langley_height": .499},
                articulation={"heatshield": {"axis": [1, 0, 0], "closed_deg": 0, "open_deg": 95}},
                notes="Closed shell for capsule-release. Charcoal finish and one pale round marker from the "
                      "recovery photo, smooth flight configuration without loose parachute lines or local "
                      "scorching. Langley section compressed axially to retain the 0.32 m scene height. "
                      "Estimate: marker size and azimuth, pre-entry shades, hinge geometry, 95 degree display "
                      "angle and recessed collector tile layout. Interior and collector simplified.")


def main():
    models = [(f"change_{mission}_{phase}", build)
              for mission in (5, 6) for phase, build in
              (("ascent", ascender), ("return", china_capsule))]
    models.append(("stardust_return", stardust))
    stop = Path(__file__).resolve().parents[3] / "docs/codex/chronicle-models/STOP"
    for stem, build in models:
        if stop.exists():
            raise SystemExit("STOP present; finished exports retained")
        L.reset()
        metadata = ascender(stem) if build is ascender else build()
        L.export(PAYLOADS / f"{stem}.glb", asset=stem, **metadata)


if __name__ == "__main__":
    main()
