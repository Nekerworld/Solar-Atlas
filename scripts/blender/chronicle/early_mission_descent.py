"""Build the Venera 9, Venera 13 and Mars 3 entry and descent GLBs."""
from argparse import ArgumentParser
from itertools import combinations
from math import acos, cos, pi, radians, sin, sqrt, tau
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from mars_edl import STOP, suppress_roots


OUTPUT = L.ASSETS / "library/early_missions"
LAVOCHKIN = "https://www.laspace.ru/upload/iblock/24f/wg05do81d9x51crg73qpj1fzi3sw3ttx.pdf"
MARS_BOOK = "https://www.nasa.gov/wp-content/uploads/2023/04/sp-4515.pdf"
MARS_CATALOG = "https://www.lpi.usra.edu/vexag/russian_plan_miss.pdf#page=71"
PETAL_DEGREES = 100


def polar(a, radius, height):
    return (radius*cos(a), radius*sin(a), height)


def annulus(node, material, inner, outer, lower, upper, steps=48):
    L.lathe(node, material, [(inner, lower), (outer, lower), (outer, upper),
                            (inner, upper), (inner, lower)], steps)


def sphere(radius, center, low, high, rings):
    return [(0 if a in (0,pi) else radius*sin(a), center + radius*cos(a))
            for a in [low+(high-low)*i/rings for i in range(rings+1)]]


def dome(node, at, center, radius, skirt_height, rise, gores, cloth, alternate, cord):
    """Round vented canopy with shaped gores and lines terminating at the skirt."""
    subdivisions = 3
    bands = 7
    segments = gores * subdivisions
    apex_angle = acos(sqrt(1-.09**2))
    vertices = []
    faces = [[], []]
    for row in range(bands+1):
        latitude = pi/2 + (apex_angle-pi/2)*row/bands
        for j in range(segments):
            a = tau*j/segments
            belly = (1-cos(a*gores))/2
            r = radius*sin(latitude)*(1 - .027*belly)
            z = skirt_height + rise*cos(latitude) + .09*belly*sin(latitude)
            vertices.append((center[0]+r*cos(a), center[1]+r*sin(a), z))
    for row in range(bands):
        for j in range(segments):
            k = (j+1) % segments
            faces[(j//subdivisions) % 4 == 0].append(
                (row*segments+j, row*segments+k, (row+1)*segments+k, (row+1)*segments+j))
    for material, group in zip((cloth, alternate), faces):
        L.mesh(node, material, vertices, group, True)
    for j in range(0, segments, subdivisions):
        # Start each shroud in a shared eye above the mount face. The leg
        # under the eye remains on the axis, with its base at the local origin.
        L.tube(node, cord, (at[0],at[1],at[2]+.035), vertices[j], .013, 5)


def palette():
    return dict(
        shield=L.pbr("phenolic_shield", "936142", .04, .68),
        shoulder=L.pbr("warmer_phenolic", "ad7c57", .04, .65),
        liner=L.pbr("inner_liner", "b2aca1", .39, .53),
        trim=L.pbr("oxidized_seal", "4c463d", .42, .54),
        frame=L.pbr("bare_alloy", "aea9a1", .65, .41),
        white=L.pbr("warm_insulation", "d9d9cc", .08, .62),
        equipment=L.pbr("dark_equipment", "333b3b", .29, .56),
        gold=L.pbr("foil_and_brass", "ae8650", .49, .5),
        cloth=L.pbr("plain_cloth", "e3ddd0", 0., .87),
        alternate=L.pbr("cloth_panels", "d5cdbd", 0., .87),
        cord=L.pbr("suspension_cord", "a9a198", 0., .83),
        glass=L.pbr("camera_window", "384c53", .47, .26),
    )


def venus_shell(radius, equator, m, later):
    top = L.node("shell_top", (0, 0, equator))
    bottom = L.node("shell_bottom", (0, 0, equator))
    inner = radius-.038
    top_edge, bottom_edge = equator+.002, equator-.002
    upper_out = sphere(radius, equator, acos(.002/radius), 0, 12)
    lower_out = sphere(radius, equator, pi, acos(-.002/radius), 12)
    upper_in = sphere(inner, equator, 0, acos(.002/inner), 10)
    lower_in = sphere(inner, equator, acos(-.002/inner), pi, 10)
    steps = 48
    L.lathe(top, m["shoulder" if later else "shield"], upper_out, steps)
    L.lathe(bottom, m["shield"], lower_out, steps)
    L.lathe(top, m["liner"], upper_in, steps)
    L.lathe(bottom, m["liner"], lower_in, steps)
    L.lathe(top, m["trim"], [(upper_in[-1][0], top_edge), (upper_out[0][0], top_edge)], steps)
    L.lathe(bottom, m["frame"], [(lower_out[-1][0], bottom_edge), (lower_in[0][0], bottom_edge)], steps)
    # The separation hardware sits just inboard of the lip. Keep both halves free.
    for i in range(16):
        a = tau*i/16
        for n, z in ((top, equator+.044), (bottom, equator-.052)):
            L.plate(n, m["trim"], polar(a, inner+.033, z), (.014,.082,.044), a)
            L.tube(n, m["frame"], polar(a, radius+.002, z), polar(a, radius+.012, z), .010, 8)
    L.lathe(top, m["trim"], [(.189, equator+radius-.015), (.167, equator+radius-.009),
                            (.139, equator+radius+.013), (.128, equator+radius+.013)], 40)
    L.lathe(top, m["frame"], [(.128, equator+radius+.013), (.117, equator+radius+.019),
                             (0, equator+radius+.019)], 40)
    return top, bottom


def venus_lander(later, m):
    lander = L.node("lander")
    foot_radius = .747 if later else .770
    L.lathe(lander, m["frame"], [(.55,0), (.60,.012), (foot_radius-.023,.105),
                                (foot_radius,.17), (foot_radius-.018,.22), (.66,.245),
                                (.49,.236), (.45,.19), (.46,.08), (.52,.012), (.55,0)], 60)
    L.lathe(lander, m["equipment"], [(.23,.16), (.36,.23), (.42,.34), (.455,.51), (.45,.68),
                                    (.39,.84), (.28,.96), (.17,1.01)], 48, caps=True)
    L.lathe(lander, m["gold"], [(.448,.46), (.458,.5), (.455,.61), (.448,.64)], 48)
    L.lathe(lander, m["frame"], [(.25,.89), (.24,1.17), (.28,1.28), (.17,1.36)], 36, caps=True)
    L.lathe(lander, m["white"], [(.24,1.20), (.37,1.232), (.65,1.279), (.92,1.326),
                                (.931,1.348), (.920,1.36), (.65,1.316),
                                (.37,1.271), (.24,1.239), (.24,1.20)], 60)
    L.lathe(lander, m["trim"], [(.931,1.348), (.934,1.348), (.929,1.36),
                               (.920,1.36)], 60)
    L.lathe(lander, m["white"], [(.175,1.351), (.186,1.39), (.168,1.56),
                                (.113,1.64)], 40, caps=True)
    for z in (1.407, 1.451, 1.495, 1.539):
        r = .186 -(z-1.39)*.106
        L.lathe(lander, m["frame"], [(r-.005,z-.009), (r+.005,z), (r-.005,z+.009)], 36)
    L.lathe(lander, m["equipment"], [(.117,1.64), (.128,1.68), (.118,1.83),
                                    (.071,1.89)], 40, caps=True)
    L.lathe(lander, m["frame"], [(.069,1.89), (.076,1.915), (.048,1.935),
                                (0,1.933)], 32)

    for i in range(8):
        a = tau*i/8
        L.plate(lander, m["liner"], polar(a,.515,.29), (.135,.16,.135), a)
        L.tube(lander, m["frame"], polar(a,.64,.219), polar(a,.44,.6), .019)
        L.tube(lander, m["gold"], polar(a+.17,.58,.31), polar(a+.17,.43,.79), .012, 6)
        L.tube(lander, m["frame"], polar(a,.248,1.162), polar(a,.677,1.275), .012, 6)
        if i in (1, 5):
            L.tube(lander, m["frame"], polar(a,.44,.54), polar(a,.596,.54), .071, 16)
            L.tube(lander, m["glass"], polar(a,.596,.54), polar(a,.604,.54), .052, 16)
    if later:
        L.plate(lander, m["equipment"], (.536,0,.506), (.18,.27,.25))
        L.tube(lander, m["frame"], (.57,-.042,.56), (.77,-.042,.32), .047, 12)
        L.tube(lander, m["gold"], (.77,-.042,.32), (.803,-.042,.263), .022, 10)
    attachment = (0, 0, 1.935)
    L.node("attach_chute", attachment, lander)
    L.node("attach_lander", parent=lander)
    return attachment


def venus(number):
    m = palette()
    later = number == 13
    radius = 1.17 if later else 1.20
    equator = .94
    venus_shell(radius, equator, m, later)
    at = venus_lander(later, m)
    chute = L.node("chute", at)
    L.cylinder(chute, m["cord"], .023, at[2], at[2]+.042, 10)
    if later:
        dome(chute, at, (0,0), 2.26, at[2]+6.4, 1.56, 24,
             m["cloth"], m["alternate"], m["cord"])
    else:
        for i in range(3):
            a = tau*i/3+pi/2
            center = polar(a,4.26,0)[:2]
            # Keep the three crowns clear of each other above a common attachment.
            dome(chute, at, center, 3.56, at[2]+12.8, 2.40, 16,
                 m["cloth"], m["alternate"], m["cord"])
    path = OUTPUT / f"venera_{number}_descent.glb"
    L.export(
        path, asset=f"Venera {number} descent assembly",
        references=[LAVOCHKIN+"#page=56", LAVOCHKIN+"#page=57", *(
            ["https://www.laspace.ru/ru/press/news/vzglyad-s-drugoy-planety-40-let-ams-venera-13/",
             "https://www.laspace.ru/upload/iblock/ee5/gz11clc8u3ude0r31dutqyzpkm1scu5n.pdf#page=47",
             "https://djvu.online/file/ZIvjFNCiut7Ip"]
            if later else ["https://ntrs.nasa.gov/api/citations/20170002533/downloads/20170002533.pdf"])],
        reference_dimensions_m=dict(shell_diameter=2*radius, shell_joint_y=equator,
                                    previous_surface_height=2.0193,
                                    previous_surface_width=2.2395 if later else 2.0,
                                    packed_chute_attachment_y=at[2],
                                    projected_canopy_diameter_approx=4.52 if later else 7.12),
        main_parachute_count=1 if later else 3,
        **({"modeled_braking_parachute_area_m2_approx": 24} if later else {"main_parachute_area_m2": 180}),
        articulation={
            "shell_top": {"axis": [0,1,0], "translation_m": [0,2.45]},
            "shell_bottom": {"axis": [0,-1,0], "translation_m": [0,2.45]},
            "chute": {"rest_scale": [0,0,0], "deployed_scale": [1,1,1]},
        },
        notes="Separate the upper shell before revealing the recovery chute. The bottom shell "
              "translates down. Use the packed lander for entry and parachute descent. After shell "
              "and parachute separation, swap lander for the existing surface asset at attach_lander "
              "(ground datum Y=0). Hide the outgoing lander node and keep the locator's transform.",
        approximations={
            "shell": "추정: finish, inner liner, seal segments, fasteners and top hatch. "
                     "13 shell diameter follows the existing 2.34 m entry asset.",
            "lander": "추정: dimensions of the descent-fitted landing torus, compact instrument decks, "
                      "antenna, fittings and tucked sample-drill mount. These fit inside the measured shell "
                      "and preserve the existing surface asset's attachment datum.",
            "canopy": ("추정: 13 single canopy modeled with a 24 m² nominal area based on the earlier "
                       "braking stage; exact area is unverified. " if later else
                       "Lavochkin documents three canopies and 180 m² total. ") +
                      "추정: inflated projection, silhouette, fabric hue, gore and cord count, and line lengths.",
            "omitted": "Pilot and shell extraction stages are omitted. " +
                       ("" if later else "The 24 m² braking chute precedes the modeled triple main."),
        },
    )
    suppress_roots(path, ("chute",))
    return path


def mars_shield(m):
    bottom = L.node("shell_bottom", (0,0,.19))
    shield = L.node("heatshield", (0,0,.19), bottom)
    L.lathe(shield, m["shield"], [(0,-.61), (.22,-.568), (.42,-.433), (.74,-.246),
                                (1.10,-.047), (1.38,.115), (1.428,.151)], 72)
    L.lathe(shield, m["gold"], [(1.428,.151), (1.450,.166), (1.450,.206),
                              (1.429,.224), (1.371,.224), (1.361,.205)], 72)
    L.lathe(shield, m["white"], [(1.361,.205), (1.325,.174), (1.10,.052), (.77,-.134),
                               (.45,-.277), (.258,-.320), (0,-.320)], 72)
    annulus(shield, m["trim"], .315,.391,-.307,-.269)
    annulus(shield, m["frame"], .365,.435,-.267,-.235)
    for i in range(16):
        a = tau*i/16
        L.beam(shield, m["liner"], polar(a,.47,-.253), polar(a,1.304,.169), .020,.015)
        L.plate(shield, m["trim"], polar(a,1.333,.193), (.085,.070,.017), a)
    # Three inward cradle feet stop short of the capsule at the landing datum.
    for i in range(3):
        a = tau*i/3
        L.beam(shield, m["frame"], polar(a,.40,-.245), polar(a,.217,-.029), .065)
        L.plate(shield, m["trim"], polar(a,.201,-.018), (.150,.155,.033), a)


def mars_lander(m):
    lander = L.node("lander")
    L.node("attach_lander", parent=lander)
    L.lathe(lander, m["white"], [(0,0), (.22,0), (.31,.033), (.41,.09), (.473,.149)], 48)
    L.lathe(lander, m["equipment"], [(.473,.149), (.484,.168), (.490,.188)], 48)
    L.lathe(lander, m["white"], [(.490,.188), (.524,.30), (.537,.44), (.505,.59),
                                (.446,.72), (.37,.817), (.269,.876), (.15,.905), (0,.918)], 48)
    annulus(lander, m["liner"], .218,.309,.017,.045,32)
    for a in (pi/4, 3*pi/4, 5*pi/4, 7*pi/4):
        L.plate(lander, m["frame"], polar(a,.341,.79), (.074,.094,.030), a)
        L.tube(lander, m["equipment"], polar(a,.335,.815), polar(a,.335,.839), .027, 10)
    L.plate(lander, m["equipment"], (0,0,.927), (.240,.214,.049), .15)
    for i in range(3):
        a = tau*i/3+.3
        L.plate(lander, m["equipment"], polar(a,.178,.893), (.15,.105,.067), a)
        L.beam(lander, m["frame"], polar(a,.289,.867), polar(a,.414,.765), .018)
        L.tube(lander, m["trim"], polar(a+.12,.272,.890), polar(a+.12,.449,.730), .011,6)
    for i in range(4):
        a = tau*i/4
        pivot = polar(a,.510,.163)
        petal = L.node(f"petal_{i}", pivot, lander)
        sweep = pi/2-.036
        low = acos((.893-.44)/.60)
        high = acos((.163-.44)/.60)
        profile = sphere(.60,.44,high,low,11)
        inner = [(r-.021,z) for r,z in reversed(profile)]
        L.lathe(petal, m["white"], profile+inner+[profile[0]], 16, start=a-sweep/2, sweep=sweep)
        for side in (-1,1):
            edge = a+side*sweep/2
            vertices = [polar(edge,r,z) for r,z in profile+inner]
            last = len(vertices)-1
            quads = [(i,i+1,last-i-1,last-i) for i in range(len(profile)-1)]
            L.mesh(petal, m["liner"], vertices, quads if side == -1 else [f[::-1] for f in quads])
            for (r,z), (nr,nz) in zip(profile[::3], profile[3::3]):
                L.beam(petal, m["liner"], polar(edge,r-.010,z), polar(edge,nr-.010,nz), .009)
        for side in (-1,1):
            L.tube(petal, m["frame"], polar(a+side*.10,.511,.163),
                   polar(a+side*.29,.511,.163), .012, 10)
    return lander


def mars():
    m = palette()
    mars_shield(m)
    mars_lander(m)
    top = L.node("shell_top", (0,0,.963))
    L.lathe(top, m["white"], [(.438,.963), (.412,.987), (.372,1.023), (.309,1.06),
                             (.232,1.09), (.144,1.108), (0,1.112)], 56)
    L.lathe(top, m["liner"], [(0,1.095), (.142,1.087), (.222,1.069), (.297,1.041),
                             (.358,1.004), (.403,.970), (.415,.963), (.438,.963)], 56)
    retro = L.node("retrorocket", (0,0,1.112))
    L.lathe(retro, m["frame"], [(.112,1.114), (.142,1.132), (.218,1.185), (.249,1.262),
                               (.249,1.396), (.196,1.455), (.149,1.467)], 40, caps=True)
    annulus(retro, m["equipment"], .244,.258,1.301,1.375,40)
    L.lathe(retro, m["liner"], [(.145,1.467), (.133,1.502), (.066,1.531), (0,1.542)], 36)
    for i in range(4):
        a = tau*i/4+pi/4
        L.tube(retro, m["frame"], polar(a,.246,1.325), polar(a,.345,1.223), .042, 10)
        L.tube(retro, m["equipment"], polar(a,.344,1.224), polar(a,.359,1.207), .032, 10)
    at = (0,0,1.544)
    L.node("attach_chute", at, retro)
    chute = L.node("chute", at)
    L.cylinder(chute, m["cord"], .023, at[2], at[2]+.042, 10)
    dome(chute, at, (0,0), 4.42, at[2]+13.5, 2.55, 36,
         m["cloth"], m["alternate"], m["cord"])
    path = OUTPUT / "mars_3_descent.glb"
    motion = {
        "shell_bottom": {"axis": [0,-1,0], "translation_m": [0,2.5]},
        "shell_top": {"axis": [0,1,0], "translation_m": [0,1.4], "requires": "retrorocket_clear"},
        "retrorocket": {"axis": [0,1,0], "translation_m": [0,1.8], "carries": "chute"},
        "chute": {"rest_scale": [0,0,0], "deployed_scale": [1,1,1]},
    }
    for i in range(4):
        a = tau*i/4
        motion[f"petal_{i}"] = {"axis": [round(-sin(a),6),0,round(-cos(a),6)],
                               "retracted_deg": 0, "deployed_deg": PETAL_DEGREES,
                               "requires": "shells_and_retrorocket_clear"}
    L.export(
        path, asset="Mars 3 entry, parachute and landing assembly",
        references=[MARS_CATALOG, MARS_BOOK+"#page=41", MARS_BOOK+"#page=51",
                    "https://www.jpl.nasa.gov/images/pia16920-could-this-be-the-mars-soviet-3-lander/",
                    "https://www.nasa.gov/wp-content/uploads/2023/04/1971.pdf#page=348"],
        supplied_photo_references=["mars3_stsat_osiris.jpg (top pair)"],
        reference_dimensions_m=dict(heatshield_diameter=2.9, nominal_capsule_diameter=1.2,
                                    design_cone_angle_deg=120, existing_lander_sphere_center_y=.44,
                                    existing_lander_open_width=2.44, published_spread_chute_diameter=11,
                                    inflated_chute_diameter_approx=8.84),
        articulation=motion,
        notes="shell_bottom is the detachable braking cone, with all shield geometry under heatshield. "
              "Animate either pivot for the cone. The retrorocket represents the parachute/instrument "
              "assembly and its terminal engine; carry chute with it on separation. The cover shell_top "
              "is retained over the capsule until final descent/landing. Open the petals after the "
              "cone, cover and rocket clear, or swap lander for the existing deployed mesh at attach_lander.",
        approximations={
            "shield": "추정: back finish, rib and mount layout. The photograph supports the pale inner "
                      "bowl and ochre rim. Adopted the 2.9 m mission-catalog diameter; the development "
                      "study cites a 3.2 m cone and a 120-degree vertex angle.",
            "capsule": "추정: closed petal seam width, hinge geometry, capsule cover depth, instrument fit "
                       "and the visualization rotation limit. Cover and capsule have separate pivots.",
            "retro": "추정: external shape, casing finish, nozzle count and placement. "
                     "The terminal engine and its instrument module are combined in one movable assembly.",
            "chute": "추정: inflated span and crown, seams, cords, and cloth color. JPL gives 11 m "
                     "fully spread on the surface. Perminov cites a 140 m² main in the design study. "
                     "Auxiliary chute, reefing, and terminal chain payout are omitted.",
        },
    )
    suppress_roots(path, ("chute",))
    return path


def mesh_group(owner, exclude=()):
    return [o for o in owner.children_recursive
            if o.type == 'MESH' and not any(o == p or o in p.children_recursive for p in exclude)]


def surface(objects):
    vertices, faces = [], []
    for obj in objects:
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(offset+i for i in p.vertices) for p in obj.data.polygons)
    return vertices, BVHTree.FromPolygons(vertices, faces, epsilon=0)


def check_clear(groups, moving):
    bpy.context.view_layer.update()
    _, a = surface(groups[moving])
    for name, objects in groups.items():
        if name != moving:
            _, b = surface(objects)
            assert not a.overlap(b), f"{moving} intersects {name}"


def visibility(owner, visible):
    for obj in mesh_group(owner):
        obj.hide_render = not visible


def verify(path, review):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    is_mars = path.stem.startswith("mars")
    objs = bpy.data.objects
    chute, top, bottom, lander = (objs[name] for name in ("chute","shell_top","shell_bottom","lander"))
    petals = [objs[f"petal_{i}"] for i in range(4)] if is_mars else []
    retro = objs.get("retrorocket")
    bpy.context.view_layer.update()
    assert chute.parent is None and chute.scale.length == 0
    assert (chute.location - objs["attach_chute"].matrix_world.translation).length < 1e-6
    assert objs["attach_lander"].matrix_world.translation.length < 1e-6
    groups = {p.name: mesh_group(p) for p in [top, bottom, *petals]}
    groups["lander"] = mesh_group(lander, petals)
    if retro:
        groups[retro.name] = mesh_group(retro)
    for (name, first), (other, second) in combinations(groups.items(), 2):
        assert not surface(first)[1].overlap(surface(second)[1]), f"{name} intersects {other}"
    points, _ = surface(groups["shell_bottom"])
    diameter = 2*max(v.xy.length for v in points)
    assert abs(diameter - (2.9 if is_mars else 2.34 if "13" in path.stem else 2.4)) < .025
    if not is_mars:
        center = Vector((0,0,.94))
        points, _ = surface(groups["lander"])
        inner_radius = (1.17 if "13" in path.stem else 1.20)-.038
        assert max((p-center).length for p in points) < inner_radius
    separations = [(bottom,-2.5),(retro,1.8),(top,1.4)] if is_mars else [(bottom,-2.45),(top,2.45)]
    for owner, distance in separations:
        initial = owner.location.z
        for step in range(1, 41):
            owner.location.z = initial+distance*step/40
            check_clear(groups, owner.name)
    for step in range(0, 41):
        if not petals:
            break
        for i, petal in enumerate(petals):
            a = tau*i/4
            petal.rotation_mode = 'QUATERNION'
            petal.rotation_quaternion = Quaternion((-sin(a),cos(a),0), radians(PETAL_DEGREES)*step/40)
        for petal in petals:
            check_clear(groups, petal.name)
    for owner, z in [(bottom,.19 if is_mars else .94), (top,.963 if is_mars else .94)]:
        owner.location.z = z
    for petal in petals:
        petal.rotation_quaternion = Quaternion()
    if retro:
        retro.location.z = 1.112
    chute.scale = (1,1,1)
    bpy.context.view_layer.update()
    points, chute_bvh = surface(mesh_group(chute))
    assert abs(min(v.z for v in points)-chute.location.z) < .015
    # Deployment follows shell-top separation on Venera. On Mars the parachute
    # extends without traversing the cover or the braking cone.
    visible = ("shell_bottom","lander") if not is_mars else groups.keys()
    for name in visible:
        assert not chute_bvh.overlap(surface(groups[name])[1]), f"chute intersects {name}"
    print(f"Verified {path.stem}: dimensions, node pivots, assembly, separation and chute")
    if not review:
        return
    folder = review / path.stem
    folder.mkdir(parents=True, exist_ok=True)
    visibility(chute, False)
    target = (0,0,.63 if is_mars else 1.03)
    width = 3.22 if is_mars else 2.72
    L.render4(folder, dict(front=(target,(0,-8,0),width), side=(target,(8,0,0),width),
                          top=(target,(0,0,8),width), oblique=(target,(-4,-8,4),width)),
              pixels=480, samples=8)
    visibility(top, False)
    visibility(bottom, is_mars)
    if retro:
        visibility(retro, False)
    close = dict(interior=((0,0,.42),(.4,-3.2,5.1),3.17) if is_mars
                 else ((0,0,.64),(1.2,-4,2.3),2.36))
    L.render4(folder, close, pixels=510, samples=8)
    visibility(bottom, False)
    if is_mars:
        for i, petal in enumerate(petals):
            a = tau*i/4
            petal.rotation_quaternion = Quaternion((-sin(a),cos(a),0), radians(PETAL_DEGREES))
        L.render4(folder, dict(petal_photo=((0,0,.39),(1.1,-5,1.5),2.80)),
                  pixels=510, samples=8)
        for petal in petals:
            petal.rotation_quaternion = Quaternion()
        visibility(retro, True)
    visibility(chute, True)
    target = (0,0,max(v.z for v in points)*.5)
    width = max(v.z for v in points)*1.14
    L.render4(folder, dict(chute=(target,(0,-40,10),width),
                          chute_top=(target,(0,0,40),width)),
              pixels=480, samples=8)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--review-dir", type=Path)
    parser.add_argument("--mission", choices=("venera_9","venera_13","mars_3"))
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    for mission in ("venera_9","venera_13","mars_3"):
        if STOP.exists():
            break
        if args.mission and args.mission != mission:
            continue
        L.reset()
        verify(mars() if mission == "mars_3" else venus(int(mission.split("_")[1])), args.review_dir)
