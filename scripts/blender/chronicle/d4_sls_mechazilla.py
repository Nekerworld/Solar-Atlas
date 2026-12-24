"""Build the Artemis ML1 and the Flight 5 Starbase pad variants in background Blender."""
import sys
from math import cos, radians, sin, sqrt, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mathutils import Vector
import _lib as L
from _lib import beam, cylinder, lathe, mesh, node, plate, pbr, truss, tube

FT = .3048
ROOT = Path(__file__).resolve().parents[3]
STOP = ROOT / "docs/codex/chronicle-models/STOP"
ML = "https://www.nasa.gov/humans-in-space/exploration-ground-systems/mobile-launcher/"
GUIDE = "https://www.nasa.gov/wp-content/uploads/2023/05/artemis-i-reference-guide-inter.pdf#page=73"
LIGHTNING = "https://www.nasa.gov/missions/artemis/lightning-towers-stand-tall-at-nasa-kennedys-launch-pad-39b/"
FLIGHT = "https://www.spacex.com/launches/starship-flight-5"
FAA = "https://www.faa.gov/sites/faa.gov/files/space/stakeholder_engagement/spacex_starship/Appendix_D_Biological_Resources.pdf#page=26"
ARMS = "https://www.teslarati.com/spacex-starship-launch-tower-mechazilla-catch-arm-installation/"
LIFTOFF = "https://www.johnkrausphotos.com/Galleries/Launches/Starship-Flight-5/i-vHvVChD"


def materials():
    return {
        "steel": pbr("galvanized_steel", "8d9697", .42, .53),
        "dark": pbr("charcoal_painted_steel", "464b50", .32, .61),
        "silver": pbr("brushed_metal_panels", "bcc4c4", .55, .4),
        "deck": pbr("grated_and_painted_deck", "676e70", .3, .72),
        "white": pbr("equipment_enamel", "deded4", .13, .48),
        "glass": pbr("smoked_glazing", "36444d", .39, .21),
        "concrete": pbr("concrete", "aaa598", 0, .91),
        "soot": pbr("heat_darkened_metal", "303234", .33, .77),
        "yellow": pbr("safety_yellow", "bc942c", .12, .55),
    }


def railing(owner, material, start, end, bays, h=1):
    a, b = Vector(start), Vector(end)
    up = Vector((0, 0, h))
    beam(owner, material, a + up, b + up, .073)
    beam(owner, material, a + up * .53, b + up * .53, .049)
    for i in range(bays + 1):
        p = a.lerp(b, i / bays)
        beam(owner, material, p, p + up, .072)


def lattice(owner, material, corners, levels, post, diagonal, alternating=False):
    for a, b in zip(corners, corners[1:] + corners[:1]):
        beam(owner, material, (*a, levels[0]), (*a, levels[-1]), post)
        for h in levels:
            beam(owner, material, (*a, h), (*b, h), post * .66)
        for index, (lo, hi) in enumerate(zip(levels, levels[1:])):
            if alternating:
                start, end = (a, b) if index % 2 == 0 else (b, a)
                beam(owner, material, (*start, lo), (*end, hi), diagonal)
            else:
                normal = Vector((b[1] - a[1], a[0] - b[0], 0)).normalized() * diagonal * .38
                beam(owner, material, Vector((*a, lo)) + normal, Vector((*b, hi)) + normal, diagonal)
                beam(owner, material, Vector((*b, lo)) - normal, Vector((*a, hi)) - normal, diagonal)


def deck_with_opening(owner, m, top, bottom):
    # The long exhaust opening follows the diagonal of the exported SLS booster pair.
    hx, hy = 32 * FT, 17 * FT
    a, b = -20.6, 165 * FT - 20.6
    w = 67.5 * FT
    outer = [(b, w), (0, w), (a, w), (a, 0), (a, -w), (0, -w), (b, -w), (b, 0)]
    inner_local = [(hx, hy), (0, hy), (-hx, hy), (-hx, 0),
                   (-hx, -hy), (0, -hy), (hx, -hy), (hx, 0)]
    # Start on the first-quadrant outer corner and order both loops CCW.
    inner_local = inner_local[-1:] + inner_local[:-1]
    inner = [((x-y)/sqrt(2), (x+y)/sqrt(2)) for x, y in inner_local]
    verts = [(*p, z) for z in (top, bottom) for p in outer + inner]
    for i in range(8):
        j = (i + 1) % 8
        mesh(owner, m["deck"], verts, [(i, j, j+8, i+8), (i+16, i+24, j+24, j+16)])
        mesh(owner, m["soot"], verts, [(i+8, j+8, j+24, i+24)])
        mesh(owner, m["steel"], verts, [(i, i+16, j+16, j)])
    return a, b, w


def ml_arm(tower, m, name, hinge, length, width, cabin=False, bracket_length=1.02):
    arm = node(name, hinge, tower)
    x, y, z = hinge
    cylinder(arm, m["dark"], .52, z - .55, z + .72, 12, xy=(x, y))
    plate(arm, m["deck"], (x-length/2, y, z), (length, width, .24))
    for s in (-1, 1):
        yy = y + s * width * .44
        truss(arm, m["steel"], (x-.3, yy, z-.93), (x-length+.25, yy, z-.93), (0, 0, .79), 4, .15)
        railing(arm, m["steel"], (x-.35, yy, z+.13), (x-length+.15, yy, z+.13), 4)
    if cabin:
        plate(arm, m["white"], (x-length+.96, y, z+1.18), (1.94, width+.36, 2.08))
        plate(arm, m["glass"], (x-length+.96, y-width/2-.184, z+1.44), (.84, .027, .52))
        plate(arm, m["dark"], (x-length-.06, y, z+.89), (.16, width*.78, 1.64))
    else:
        plate(arm, m["white"], (x-length+.24, y, z+.03), (.50, width*.8, .88))
        for s in (-1, 1):
            for k in range(2):
                yy = y + s * (.19+k*.13)
                tube(arm, m["dark"], (x-.50, yy, z+.18), (x-length+.53, yy, z+.18), .064, 6)
    # Keep the fixed bracket below the plane swept by the walkway and truss.
    plate(tower, m["dark"], (x+.30+bracket_length/2, y, z-1.26),
          (bracket_length, .72, .49))
    cylinder(tower, m["steel"], .27, z-1.24, z-.55, 12, xy=(x, y))
    return arm


def sls():
    L.reset()
    m = materials()
    root = node("ml_sls")
    node("attach_vehicle", parent=root)
    tower = node("tower", (12, 2, 0), root)
    base = node("mobile_launcher_base", parent=root)
    grade, top = -47 * FT, (380 - 47) * FT
    a, b, w = deck_with_opening(base, m, 0, -25 * FT)

    # Six pad pedestals below the two-story deck, with open air between them.
    for x in (a+5.2, 3.9, b-5.2):
        for y in (-15.2, 15.2):
            plate(base, m["concrete"], (x, y, grade+.62), (4.25, 3.9, 1.24))
            plate(base, m["dark"], (x, y, (grade-25*FT)/2+.45), (2.7, 2.5, -25*FT-grade- .9))
            plate(base, m["steel"], (x, y, -25*FT-.19), (3.8, 3.4, .38))
    for y in (-w+.16, w-.16):
        railing(base, m["steel"], (a+.35, y, .06), (b-.35, y, .06), 20)
        for x in range(-18, 29, 3):
            plate(base, m["dark"], (x, y*1.009, -3.83), (.18, .28, 7.46))
            plate(base, m["silver"], (x+.74, y*1.012, -2.17), (1.02, .19, .63))
        for z in (-.64, -4.27, -7.28):
            beam(base, m["dark"], (a+.12, y*1.011, z), (b-.12, y*1.011, z), .27)
    for x in (a+.2, b-.2):
        railing(base, m["steel"], (x, -w+.4, .06), (x, w-.4, .06), 15)
    for x, y in ((-13.5, -14.2), (-12, 14.5), (23.8, -13.7), (24.7, 13.7)):
        plate(base, m["dark"], (x, y, 1.15), (4.8, 3.1, 2.3))
        plate(base, m["silver"], (x, y, 2.35), (4.91, 3.22, .1))
        for i in range(4):
            plate(base, m["deck"], (x-1.65+i*1.10, y-1.56, 1.1), (.81, .08, 1.34))
    for s in (-1, 1):
        for dx, dy in ((1.9, -.9), (-.9, 1.9), (1.85, 1.15), (-1.15, -1.85)):
            x, y = s*4.239 + dx, s*4.239 + dy
            plate(base, m["steel"], (x, y, -.62), (.87, .87, 1.20))
        for t in (-1, 1):
            x, y = s*7.1, t*3.6
            if s != t:
                plate(base, m["white"], (x, y, 2.04), (1.24, 1.42, 4.08))
                plate(base, m["dark"], (x-s*.65, y, 3.1), (.12, .96, 1.13))

    corners = [(22, 6.6), (11.55, 6.6), (11.55, -2.6), (22, -2.6)]
    feet = [(26.7, 12.5), (10.45, 11.55), (10.45, -8.5), (26.7, -8.5)]
    lower = 17.2
    for i, (foot, p) in enumerate(zip(feet, corners)):
        nxt = (i + 1) % 4
        plate(tower, m["dark"], (*foot, .32), (1.76, 1.77, .64))
        beam(tower, m["steel"], (*foot, .32), (*p, lower), .95)
        beam(tower, m["steel"], (*foot, 1), (*corners[nxt], lower), .55)
        beam(tower, m["steel"], (*feet[nxt], 1.35), (*p, lower), .51)
    levels = [lower] + [20*FT*i for i in range(3, 17) if 20*FT*i < top-1] + [top-.41]
    lattice(tower, m["steel"], corners, levels, .76, .28)
    for i, z in enumerate(levels[1:-1]):
        plate(tower, m["deck"], (16.75, 2, z+.31), (10.9, 9.6, .25))
        if i % 2 == 0:
            railing(tower, m["steel"], (11.25, -2.75, z+.45), (22.19, -2.75, z+.45), 6)
            plate(tower, m["white"], (20.25, 5.42, z+1.35), (2.35, 1.62, 1.8))
        for y in (-1.50, -.82, -.4):
            tube(tower, m["silver"], (21.57, y, z-.75), (20.08, y, z-.75), .105, 6)
    plate(tower, m["dark"], (20.87, 3.88, (lower+top)/2-.3), (1.94, 2.56, top-lower-.9))
    for i, y in enumerate((5.28, 5.67, 6.05)):
        tube(tower, m["silver"], (19.57+i*.31, y, 1.1), (19.57+i*.31, y, top-.89), .13, 8)
    plate(tower, m["deck"], (16.78, 2, top-.20), (11.42, 9.85, .40))
    ml_arm(tower, m, "crew_access_arm", (9.4, 2, 70.85), 5.85, 1.65,
           cabin=True, bracket_length=2.49)
    for i, (z, y, length) in enumerate(((61.1, 1.45, 5.07), (50.4, 1.03, 5.03), (35.5, 1.66, 4.71))):
        ml_arm(tower, m, f"umbilical_{i}", (9.4, y, z), length, 1.02, bracket_length=2.49)
    articulation = {
        n: dict(axis=[0, 1, 0], connected_deg=0, retracted_deg=83)
        for n in ("crew_access_arm", "umbilical_0", "umbilical_1", "umbilical_2")
    }
    L.export(L.ASSETS/"library/sls_orion/sls_mobile_launcher.glb",
             asset="Mobile Launcher 1 at LC-39B, Artemis I / II",
             references=[ML, GUIDE, LIGHTNING],
             reference_dimensions_m=dict(height_above_pad=380*FT, base_length=165*FT,
                 base_width=135*FT, base_height=25*FT, deck_above_pad=47*FT,
                 exhaust_opening=[34*FT, 64*FT], ground_y=grade),
             articulation=articulation,
             notes=[
                 "Attach point remains at the launcher deck. Tower placement follows the existing +X scene convention.",
                 "Estimated: exact truss subdivisions, room and conduit locations, steel finish tones, stack support and pedestal details, arm elevations for added nodes and retracted angles. The legacy crew pivot is preserved.",
                 "The attached photo's crawler and the three fixed LC-39B lightning masts are site context. This asset depicts the mobile unit on pad pedestals; no crawler, site lightning protection or deep pad flame trench.",
             ])


def mount(owner, m, grade):
    lathe(owner, m["silver"], [(5.93, -1.98), (6.4, -1.53), (6.4, -.36),
                               (6.10, -.12), (4.68, -.12), (4.68, -2.0), (5.93, -1.98)],
          48, smooth=False)
    lathe(owner, m["dark"], [(5.96, -2.23), (6.30, -2.04), (6.30, -1.92)], 48, smooth=False)
    for i in range(6):
        angle = tau * (i+.5) / 6
        c, s = cos(angle), sin(angle)
        # Each steel jacket is a tapered, inclined box with a broad lower shoe.
        points = [(r*c-t*s, r*s+t*c, z)
                  for z, radius, depth, width in ((grade, 8.21, 2.5, 2.43), (-2.12, 5.28, 1.73, 1.88))
                  for dr, t in ((-depth/2, -width/2), (depth/2, -width/2),
                                (depth/2, width/2), (-depth/2, width/2))
                  for r in (radius+dr,)]
        mesh(owner, m["soot"], points, [(3,2,1,0), (4,5,6,7), (0,1,5,4),
                                       (1,2,6,5), (2,3,7,6), (3,0,4,7)])
        plate(owner, m["concrete"], (8.21*c, 8.21*s, grade+.29), (3.14, 3.02, .58), angle)
        plate(owner, m["dark"], (5.21*c, 5.21*s, -2.17), (2.5, 2.18, .55), angle)
        plate(owner, m["steel"], (5.67*c, 5.67*s, .06), (.64, .89, .35), angle)
    for i in range(12):
        angle = tau*i / 12
        c, s = cos(angle), sin(angle)
        beam(owner, m["dark"], (6.408*c, 6.408*s, -1.52), (6.408*c, 6.408*s, -.43), .082)
        plate(owner, m["dark"], (4.90*c, 4.90*s, -.06), (.33, .42, .11), angle)
    # Exterior service ladder, deck and pipework on one quadrant.
    for x in (-1.42, -2.19):
        beam(owner, m["steel"], (x, 6.75, grade+.67), (x, 6.07, -1.7), .084)
    for i in range(33):
        t = i/32
        y, z = 6.75-.68*t, grade+.73+(-1.84-grade-.73)*t
        beam(owner, m["steel"], (-2.19, y, z), (-1.42, y, z), .071)
    for z in (grade+1.1, -2.5):
        plate(owner, m["deck"], (-1.8, 6.61, z), (2.31, 1.81, .24))
        railing(owner, m["steel"], (-2.93, 7.45, z+.13), (-.67, 7.45, z+.13), 3)


def catch_arm(arm, m, y, side, z):
    x = 9.6
    cylinder(arm, m["dark"], .40, z-.57, z+.83, 16, xy=(x, y))
    start = Vector((x-.15, y, z-.59))
    end = Vector((x-35.8, y+1.86*side, z-.42))
    for offset in (-.20, .20):
        d = Vector((0, offset, 0))
        truss(arm, m["dark"], start+d, end+d, (0, 0, 1.27), 16, .19)
    # The outer web is deeper near the carriage and tapers toward the tip.
    web_start = start.lerp(end, .074)
    web_top = web_start + Vector((0, .23*side, 1.24))
    web_bottom = web_start + Vector((0, .92*side, -1.63))
    tail_top = end + Vector((0, .23*side, 1.24))
    tail_bottom = end + Vector((0, .48*side, -.14))
    beam(arm, m["dark"], web_bottom, tail_bottom, .24)
    for i in range(9):
        u, v = i/9, (i+1)/9
        beam(arm, m["steel"], web_bottom.lerp(tail_bottom, u), web_top.lerp(tail_top, u), .19)
        beam(arm, m["dark"], web_bottom.lerp(tail_bottom, u), web_top.lerp(tail_top, v), .17)
    for i in range(17):
        p = start.lerp(end, i/16)
        for height in (0, 1.27):
            beam(arm, m["steel"], p+Vector((0, -.24, height)), p+Vector((0, .24, height)), .13)
    beam(arm, m["dark"], start+Vector((0, 0, 1.34)), end+Vector((0, 0, 1.34)), .36, .38)
    for t in (.53, .68, .83):
        p = start.lerp(end, t)
        plate(arm, m["silver"], (p.x, p.y, z+1.55), (1.47, .39, .14), -.052*side)
    # At the existing catch yaw the anvil reaches under the booster pin.
    plate(arm, m["dark"], (x-6.30, y+.30*side, z+1.24), (1.05, .91, .32))
    plate(arm, m["silver"], (x-6.30, y+.17*side, z+1.739), (1.12, 1.02, .18))
    plate(arm, m["yellow"], (end.x+.25, end.y, z+.96), (.46, .46, .11))


def starbase(recovery):
    L.reset()
    m = materials()
    root = node("mechazilla")
    node("attach_vehicle", parent=root)
    olm = node("olm", parent=root)
    tower = node("tower", (12, 2, 0), root)
    if recovery:
        node("recovery_contact", (3.6, 2, 74.33), root)
    grade = -20.0
    roof = grade + 480*FT
    mount(olm, m, grade)
    plate(tower, m["concrete"], (14.45, 2.12, grade+.61), (9.45, 11.95, 1.22))
    plate(tower, m["dark"], (14.7, 2, grade+3.07), (8.69, 9.26, 3.72))
    corners = [(18.62, 6.55), (10.63, 6.55), (10.63, -2.55), (18.62, -2.55)]
    levels = [grade+1.31] + [grade+5 + i*(roof-grade-5.58)/16 for i in range(17)]
    lattice(tower, m["steel"], corners, levels, .90, .46, alternating=True)
    for i, z in enumerate(levels[1:-1]):
        plate(tower, m["deck"], (14.64, 2, z+.33), (7.91, 8.97, .23))
        if i % 2 == 0:
            railing(tower, m["steel"], (10.31, 6.58, z+.46), (18.85, 6.58, z+.46), 5)
        plate(tower, m["dark"], (17.48, 1.7, z+.85), (1.42, 2.22, 1.1))
    for y in (-1.41, 5.41):
        beam(tower, m["dark"], (10.15, y, grade+3), (10.15, y, roof-.60), .29, .25)
    for i in range(4):
        x, y = 17.73+i*.19, -1.31+i*.38
        tube(tower, m["silver"], (x, y, grade+1.24), (x, y, roof-3.92), .115, 8)
    plate(tower, m["dark"], (14.66, 2, roof-1.34), (9.1, 9.97, 2.32))
    plate(tower, m["steel"], (14.66, 2, roof-.09), (9.23, 10.11, .18))
    cylinder(tower, m["silver"], .092, roof, roof+10*FT, 10, xy=(17.4, 4.72))
    # Render the launch carriage higher on the tower rails. The legacy app pivots
    # stay at Y=72.5 in both files, and yaw is independent of this vertical offset.
    carriage_y = 72.5 if recovery else 100.0
    launch_yaw = 58
    carriage = node("catch_carriage", (10.54, 2, carriage_y), tower)
    plate(carriage, m["dark"], (10.54, 2, carriage_y-.50), (.74, 7.48, 3.5))
    for y in (-.75, 4.75):
        plate(carriage, m["dark"], (10.17, y, carriage_y-.05), (.37, 1.34, 1.17))
        tube(carriage, m["steel"], (10.17, y, carriage_y-.71), (9.68, y, carriage_y-.40), .178, 8)
    for name, y, sign in (("chopstick_L", -.75, 1), ("chopstick_R", 4.75, -1)):
        arm = node(name, (9.6, y, 72.5), tower)
        catch_arm(arm, m, y, -sign, carriage_y)
        if not recovery:
            arm.rotation_euler.z = radians(sign*launch_yaw)

    # The legacy walkway pivot represents the ship quick-disconnect assembly here.
    qd = ml_arm(tower, m, "crew_access_arm", (9.4, 2, 92.95), 5.65, 1.24)
    qd.rotation_euler.z = radians(-68)
    if recovery:
        moves = {
            "chopstick_L": dict(axis=[0, 1, 0], open_deg=48, catch_deg=22),
            "chopstick_R": dict(axis=[0, 1, 0], open_deg=-48, catch_deg=-22),
        }
    else:
        moves = {
            "chopstick_L": dict(axis=[0, 1, 0], parked_deg=launch_yaw),
            "chopstick_R": dict(axis=[0, 1, 0], parked_deg=-launch_yaw),
        }
    moves["crew_access_arm"] = dict(axis=[0, 1, 0], parked_deg=-68, runtime_control=False)
    suffix = "_recovery" if recovery else ""
    L.export(L.ASSETS/f"library/starship/mechazilla{suffix}.glb",
             asset=f"Starbase Pad A Flight 5 {'recovery' if recovery else 'launch'}",
             references=[FLIGHT, FAA, ARMS, LIFTOFF,
                 "https://www.faa.gov/sites/faa.gov/files/2022-06/Final_PEA_Executive_Summary.pdf#page=18"],
             reference_dimensions_m=dict(tower_planning_height=480*FT, lightning_rod_planning_height=10*FT,
                 launch_ring_outer_diameter_estimated=12.8, ring_above_grade_estimated=-grade,
                 ground_y=grade, roof_y=roof, lightning_rod_tip_y=roof+10*FT,
                 arm_span_pivot_to_tip_estimated=35.85, carriage_axis_y=carriage_y),
             articulation=moves,
             notes=[
                 "The two variants share the fixed tower and mount meshes. Launch carriage height (+100 m) and yaw (+/-58 degrees) are estimates from the attached staging silhouette and clearance. The phase-specific as-flown launch yaw and height are unverified. Preserved semantic arm pivots stay at +72.50 m; the launch carriage and arm geometry are vertically offset.",
                 "Recovery arms are exported at neutral yaw, with app motion at +/-48 degrees open and +/-22 degrees at catch.",
                 "Arm reach is estimated from the installation report's approximately 36 m tip-to-tower measurement and the attached view of the 9 m booster. The near tower face is the approximate measurement plane; the carriage wrapping around the tower is separate. Exact endpoints and cross sections are unverified.",
                 "Estimated: ring diameter and depth, six steel jacket sections and foot spacing, line routing, ladder and steel jacket finishes, tower bracing, top cap and quick-disconnect shell. Deluge plate, pad paving and tank farm are outside this model.",
                 "The crew_access_arm name is the legacy app-facing pivot retained for the ship quick-disconnect, parked at -68 degrees in both files.",
             ])


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    builds = (lambda: starbase(False), lambda: starbase(True))
    if "--starbase-only" not in args:
        builds = (sls, *builds)
    for build in builds:
        if STOP.exists():
            raise SystemExit("STOP exists. No further models exported.")
        build()
