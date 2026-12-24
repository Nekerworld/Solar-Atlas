"""Build the three D4 recovery facilities with their legacy landing datums."""
import argparse
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


ASSETS = {
    "hornet": "ground/uss-hornet",
    "ocisly": "library/falcon/ocisly_recovery",
    "jrti": "library/falcon/jrti_recovery",
}
HORN_PHOTO = "https://commons.wikimedia.org/wiki/File:USS_Hornet_(CVS-12)_underway_in_1969.jpg"
THAICOM = "https://commons.wikimedia.org/wiki/File:THAICOM_8_first-stage_arriving_in_port_(26814484893).jpg"
MARMAC = "https://www.mcdonoughmarine.com/ocean-barges.html"


def stack(owner, levels, sides, top, bottom=None):
    """Loft equal-length CCW outlines, using the last ring as the deck plane."""
    count = len(levels[0][1])
    rings = [[(x, y, z) for x, y in outline] for z, outline in levels]
    for lower, upper, material in zip(rings, rings[1:], sides):
        L.mesh(owner, material, lower + upper,
               [(i, (i+1) % count, (i+1) % count+count, i+count) for i in range(count)])
    L.mesh(owner, top, rings[-1], [range(count)])
    L.mesh(owner, bottom or sides[0], rings[0], [range(count-1, -1, -1)])


def rectangle(x, y, width, length, cut):
    left, right = x-width/2, x+width/2
    aft, bow = y-length/2, y+length/2
    return [(left+cut, aft), (right-cut, aft), (right, aft+cut), (right, bow-cut),
            (right-cut, bow), (left+cut, bow), (left, bow-cut), (left, aft+cut)]


def surface(owner, mat, points, z):
    # Top-only paint strips stand a few millimetres proud of the deck.
    area = sum(a[0]*b[1]-a[1]*b[0] for a, b in zip(points, points[1:] + points[:1]))
    pts = points if area > 0 else points[::-1]
    L.mesh(owner, mat, [(x, y, z) for x, y in pts], [range(len(pts))])


def stripe(owner, mat, a, b, width, z):
    dx, dy = b[0]-a[0], b[1]-a[1]
    scale = width / (2*(dx*dx + dy*dy)**.5)
    offset = (-dy*scale, dx*scale)
    surface(owner, mat, [(x + side*offset[0], y + side*offset[1])
                        for (x, y), side in [(a,-1), (b,-1), (b,1), (a,1)]], z)


def rail(owner, mat, points, base, step=4, height=1, width=.09):
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        count = max(1, round((b-a).length/step))
        for i in range(count):
            x, y = a.lerp(b, i/count)
            L.plate(owner, mat, (x,y,base+height/2), (width,width,height))
        for z in (base+height*.52, base+height):
            L.beam(owner, mat, (*a,z), (*b,z), width)


def stencil(owner, mat, value, center, height, width=None, transform=None):
    """Tessellate Blender's built-in lettering as original flat geometry."""
    data = bpy.data.curves.new("stencil_source", "FONT")
    data.body = value
    data.align_x = "CENTER"
    data.align_y = "CENTER"
    obj = bpy.data.objects.new("stencil_source", data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    coords = [v.co.copy() for v in mesh.vertices]
    lo = Vector(map(min, zip(*coords)))
    hi = Vector(map(max, zip(*coords)))
    scale = height/(hi.y-lo.y)
    stretch = width/(hi.x-lo.x) if width else scale
    pivot = (hi+lo)/2
    points = [Vector(((p.x-pivot.x)*stretch, (p.y-pivot.y)*scale, 0)) for p in coords]
    if transform is not None:
        points = [transform @ p for p in points]
    L.mesh(owner, mat, [Vector(center)+p for p in points], [p.vertices[:] for p in mesh.polygons])
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(data)


def legacy(name, origin, parent=None):
    x, y, z = origin
    return L.node(name, (x,-z,y), parent)


def airframe(owner, location, heading, sea_king, paints, number=None):
    light, dark, glass, tire = paints
    turn = Matrix.Rotation(radians(heading), 3, 'Z')
    center = Vector(location)

    def point(x, y, z):
        return center + turn @ Vector((x,y,z))

    def body(material, sections):
        rings = [[point(w*cos(i*pi/5), y, middle+h*sin(i*pi/5))
                  for i in range(10)] for y, w, middle, h in sections]
        faces = [(i, 10+i, 10+(i+1)%10, (i+1)%10) for i in range(10)]
        for a, b in zip(rings, rings[1:]):
            L.mesh(owner, material, a+b, faces)
        L.mesh(owner, material, rings[0], [range(10)])
        L.mesh(owner, material, rings[-1], [range(9,-1,-1)])

    def box(material, at, size, rotation=0):
        L.plate(owner, material, point(*at), size, turn @ Matrix.Rotation(rotation,3,'Z'))

    def bar(material, a, b, width, depth=None):
        L.beam(owner, material, point(*a), point(*b), width, depth)

    def pipe(material, a, b, radius):
        L.tube(owner, material, point(*a), point(*b), radius, 8)

    if sea_king:
        body(light, [(-9.3,.19,3.0,.23),(-6,.42,2.85,.38),(-3,1.15,2.5,1.12),
                     (1.7,1.56,2.42,1.25),(4.9,1.42,2.27,1.1),(6.8,1.05,1.87,.73),
                     (7.25,.47,1.7,.42)])
        body(dark, [(0,.7,3.48,.43),(1.9,1.05,3.56,.6),(3.9,.75,3.57,.4)])
        for side in (-1,1):
            L.mesh(owner, glass, [point(side*x,y,z) for x,y,z in
                   [(.12,6.97,2.54),(.15,5.51,3.24),(.94,5.3,3.09),(1.17,6.32,2.59)]],
                   [(0,1,2,3),(3,2,1,0)])
            for y in (-.25,1.2,2.68):
                box(glass,(side*1.47,y,2.62),(.18,.86,.57))
            bar(light,(side*1.0,1.23,2.5),(side*2.35,1.23,1.37),.47)
            box(light,(side*2.25,1.28,1.25),(.73,3.05,.83))
            pipe(tire,(side*2.07,1.6,.38),(side*2.48,1.6,.38),.38)
        bar(light,(0,-8.7,3.05),(0,-10.1,5.22),.45,.88)
        pipe(tire,(-.18,-7.5,.28),(.18,-7.5,.28),.27)
        bar(dark,(0,1.44,3.82),(0,1.44,4.92),.26)
        pipe(light,(0,1.44,4.69),(0,1.44,4.98),.33)
        for i in range(5):
            a = radians(254 + i*13)
            bar(dark,(0,1.44,4.89),(8.4*cos(a),1.44+8.4*sin(a),4.53+i*.12),.23,.056)
        pipe(dark,(.1,-9.63,4.59),(.64,-9.63,4.59),.19)
        for i in range(4):
            a = i*pi/2+.39
            bar(dark,(.59,-9.63,4.59),(.59,-9.63+1.12*cos(a),4.59+1.12*sin(a)),.11)
        # The actual painted numbers face out from each cabin side.
        if number:
            for side in (-1,1):
                facing = Matrix(((0,0,side),(side,0,0),(0,1,0)))
                stencil(owner, dark, number, point(side*1.584,1.1,1.97), .63,
                        transform=turn @ facing)
    else:
        body(light,[(-6.3,.18,1.68,.23),(-3.9,.63,1.75,.6),(-.4,1.22,1.87,.93),
                    (3.4,1.25,1.86,.9),(5.8,.77,1.75,.58),(6.55,.19,1.67,.23)])
        for side in (-1,1):
            box(glass,(side*.8,4.54,2.55),(.54,1.35,.32),side*.13)
            body_pos = side*2.2
            pipe(light,(body_pos,-1.9,1.89),(body_pos,3.94,1.89),.68)
            pipe(dark,(body_pos,3.89,1.89),(body_pos,4.33,1.89),.27)
            pipe(tire,(body_pos-.24,.9,.42),(body_pos+.24,.9,.42),.42)
            bar(dark,(body_pos,4.31,.65),(body_pos,4.31,3.14),.14)
            bar(light,(side*.95,1.17,2.48),(side*3.37,1.02,2.55),1.42,.21)
            bar(light,(side*3.35,1.02,2.55),(side*3.42,-4.81,4.15),1.42,.19)
            bar(light,(side*1.48,-5.15,2.13),(side*1.52,-5.55,3.91),.17,1.07)
        box(light,(0,-5.06,2.31),(3.35,1.55,.17))
        pipe(tire,(-.27,-5.7,.28),(.25,-5.7,.28),.28)
        if number == "radome":
            for y in (-1.7,1.7):
                bar(dark,(0,y,2.59),(0,y,4.02),.47)
            rings = [(-3.8,.23,4.07,.11),(-3,2.05,4.19,.24),
                     (0,2.65,4.25,.35),(3,2.05,4.19,.24),(3.8,.23,4.09,.11)]
            body(light,rings)


def hornet():
    navy = L.pbr("naval_haze_gray", "656f75", .16, .64)
    navy_dark = L.pbr("boot_topping", "2f363c", .08, .78)
    red = L.pbr("antifouling", "644446", .06, .75)
    deck_mat = L.pbr("worn_flight_deck", "8a8982", .04, .86)
    strip_mat = L.pbr("landing_non_skid", "525b59", .04, .91)
    edge_mat = L.pbr("deck_edge_steel", "767d7a", .23, .68)
    fitting = L.pbr("deck_fittings", "565c5a", .24, .73)
    white = L.pbr("worn_ivory_paint", "e4decb", 0, .77)
    yellow = L.pbr("muted_yellow_paint", "c8a56a", 0, .76)
    glass = L.pbr("bridge_glazing", "2e4348", .32, .28)
    shadow = L.pbr("hangar_recess", "292f34", 0, .88)
    aircraft_light = L.pbr("aircraft_gull_gray", "b8b9ad", .06, .64)
    aircraft_dark = L.pbr("aircraft_rotor_gray", "444b48", .12, .70)
    tire = L.pbr("rubber", "323537", 0, .91)

    root = L.node("uss-hornet")
    hull = L.node("hull", parent=root)
    deck = L.node("deck", (0,0,10), root)
    island = L.node("island", (15,-22,13), root)

    # The bow is -Z in the GLB, as in the original model.
    stations = [(-131,8.8),(-123,13.8),(-100,15.4),(-72,15.8),(-35,16),
                (20,16),(62,15.2),(92,12.8),(113,8.2),(125,4.6),(133,.48)]
    def hull_outline(width, length):
        right = [(x*width,y*length) for y,x in stations]
        return right+[(-x,y) for x,y in reversed(right)]
    stack(hull, [(z,hull_outline(w,l)) for z,w,l in [(-7,.63,.86),(-4,.88,.953),
          (-1.2,1,.99),(.85,1,1),(3.8,.985,1),(7.35,.98,1),(9.0,.99,1)]],
          [red,red,navy_dark,navy,navy,navy],navy)

    outline = [(-22.7,-133),(10,-133),(14,-129),(15.6,-72),(17,-45),
               (27,-43),(28,-38),(28,-17),(24,-12),(22,15),(21,38),(19,71),
               (17,103),(15.5,122),(11,131),(8,133),(-9,133),(-14,130),(-17,120),
               (-17,73),(-16,35),(-17,-8),(-21.7,-39),(-23,-73),(-23,-118)]
    stack(deck,[(8.84,[(x*.994,y*.998) for x,y in outline]),(9.78,outline),(10,outline)],
          [navy,edge_mat],deck_mat)
    # Port quarter angled recovery strip and the two bow catapult tracks.
    center_at = lambda y: -5.3+.079*(y+40)
    surface(deck,strip_mat,[(center_at(y)+side*w,y) for y,side,w in
            [(-130,-1,6.6),(-130,1,6.6),(27,1,6.6),(27,-1,6.6)]],10.007)
    for xoffset in (-6.55,6.55):
        stripe(deck,white,(center_at(-130)+xoffset,-130),(center_at(27)+xoffset,27),.51,10.017)
    for i in range(18):
        y = 112-12*i
        n = L.node("landing_centerline" if not i else f"landing_centerline.{i:03}",
                   (-13.056+.756*i,-y,10.055),deck)
        if i < 13:
            start = -130+i*12
            stripe(n,white,(center_at(start),start),(center_at(start+12),start+12),.58,10.022)
    for y in range(-124,27,10):
        for offset in (-8.2,8.2):
            xc = center_at(y)+offset
            stripe(deck,white,(xc-.85,y),(xc+.85,y),.41,10.016)
    for x in (-5.5,5.5):
        for offset in (-.34,.34):
            stripe(deck,fitting,(x+offset,39),(x+offset,124),.22,10.012)
        stripe(deck,yellow,(x+1.35,47),(x+1.35,120),.19,10.014)
    safety = L.node("starboard_safety_line", (10,0,10.055), deck)
    stripe(safety,yellow,(11.5,-109),(11.5,-51),.28,10.013)
    stripe(safety,yellow,(6,21),(12.4,106),.26,10.014)
    for y in (-94,-85,-76,-67):
        xc = center_at(y)
        L.tube(deck,fitting,(xc-6.15,y,10.049),(xc+6.15,y+.85,10.049),.041,6)
    stencil(deck,white,"12",(0,123,10.026),6.2)

    for name, pivot, center, size in [
        ("bow_elevator",(0,78,10.045),(0,78),(13.5,14.1)),
        ("port_elevator",(-16,-43,10.045),(-16,-43),(10.2,14)),
        ("starboard_elevator",(21.9,-28,10),(21.9,-28),(10.8,17.5)),
    ]:
        n = L.node(name,pivot,deck)
        border = rectangle(*center,*size,.46)
        for a,b in zip(border,border[1:]+border[:1]):
            stripe(n,shadow,a,b,.15,10.027)
        for y in (center[1]-size[1]/2+1,center[1]+size[1]/2-1):
            for x in (-.31,.31):
                stripe(n,yellow,(center[0]+size[0]*x-.9,y),(center[0]+size[0]*x+.9,y),.21,10.03)
    for a,b in [((-15,112),(-15,80)),((-15,51),(-16,8)),((-18,-13),(-20,-32)),
                ((17,71),(20,35)),((20,26),(22,1)),((14,-71),(13,-120))]:
        rail(deck,fitting,[a,b],10,3.9,.86,.10)

    # Hangar-deck galleries, dark roller-door openings and hull openings.
    for s in (-1,1):
        for y in (-83,-32,22,63,87):
            x = s*(15.25 if abs(y)<70 else 13.9)
            L.plate(hull, fitting, (x,y,6.93),(2.55,11.25,.43))
            L.plate(hull, shadow, (x+s*.89,y,5.49),(.21,8.7,2.47))
            L.plate(hull, edge_mat, (x+s*1.04,y,4.36),(.53,9.65,.23))
            for dy in (-4.58,4.58):
                L.beam(hull,navy,(x+s*.26,y+dy,4.3),(x+s*1.17,y+dy,7.0),.24)
            rail(hull,edge_mat,[(x+s*1.07,y-4.8),(x+s*1.07,y+4.8)],4.48,1.72,.82,.07)
        for y in range(-112,108,6):
            if -68 < y < 75:
                x=s*15.65
                L.plate(hull,shadow,(x,y,3.1),(.25,.76,.34))
        for x,y in ((9.7,101),(6.3,117)):
            L.plate(hull,shadow,(s*x,y,7.35),(.6,2,1.25))

    stack(island,[(z,rectangle(x,y,w,l,c)) for z,x,y,w,l,c in
          [(10,15,-22,8.9,30,2),(12.2,15,-22,9.2,30,2),
           (15.4,15,-21.3,7.4,26,1),(16.25,15,-22,7.0,24,1)]],
          [navy,navy,edge_mat],navy)
    bridge = L.node("bridge",(15,-18,17),island)
    stack(bridge,[(z,rectangle(x,y,w,l,c)) for z,x,y,w,l,c in
          [(15.8,15,-15.5,8.9,13.7,1.2),(16.75,15,-15.5,9.1,14.0,1.3),
           (18.15,15,-15.3,8.8,13.8,1.3),(18.36,15,-15.3,9.15,14.1,1.4)]],
          [edge_mat,navy,edge_mat],navy)
    for i,x in enumerate((12.1,13.25,14.42,15.58,16.75,17.9)):
        n = L.node("bridge_glazing" if not i else f"bridge_glazing.{i:03}", (x,-9.97,17.15),island)
        L.plate(n,glass,(x,-8.43,17.55),(.91,.12,.71))
    for s in (-1,1):
        for y in (-12,-13.4,-14.8,-16.2,-17.6,-19):
            L.plate(bridge,glass,(15+s*4.43,y,17.58),(.15,1.06,.68))
        for level,start,end in [(12.41,-35,-9),(15.63,-31,-22),(18.37,-20,-10)]:
            x = 15+s*(4.64 if level < 13 else 4.45)
            L.plate(island,edge_mat,(x,(start+end)/2,level),(.83,end-start,.17))
            rail(island,edge_mat,[(x+s*.32,start),(x+s*.32,end)],level+.085,2.5,.8,.072)
        side_text = Matrix(((0,0,s),(s,0,0),(0,1,0)))
        stencil(island,white,"12",(15+s*4.28,-25.3,14.18),2.6,transform=side_text)

    funnel = L.node("funnel",(15,-30,18.4),island)
    stack(funnel,[(z,rectangle(x,-29.7,w,l,.95)) for z,x,w,l in
          [(15.75,15,5.7,8.6),(17.3,15.15,5.1,7.5),(20.75,15.7,4,6.0),
           (21.25,15.7,4.13,6.12)]],[navy,navy,navy_dark],shadow)
    for x in (14.5,16.6):
        for y in (-30.9,-28.9):
            L.cylinder(funnel,navy_dark,.56,21.25,21.58,10,(x,y))
    mast = L.node("radar_mast",(15.75,-21,17.2),island)
    L.tower(mast,navy,(15.75,-21),(2.75,3.0),[18.2,20.9,23.9,26.5],.21)
    L.cylinder(mast,navy_dark,.27,25.8,30.71,12,(15.75,-21))
    L.cylinder(mast,fitting,.13,30.64,30.875,10,(15.75,-21))
    for z,w in ((24.5,5.5),(27.5,7.3),(29.3,4.6)):
        L.beam(mast,navy_dark,(15.75-w/2,-21,z),(15.75+w/2,-21,z),.21)
        for x in (15.75-w/2+.15,15.75+w/2-.15):
            L.tube(mast,navy,(x,-21,z),(x,-21,z+.85),.038,7)
    radar = L.node("search_radar",(15.75,-21,30.15),island)
    # Open lattice bedstead, with a separate smaller aft dish.
    for x in (12.45,18.8):
        L.beam(radar,navy,(x,-20.68,23.18),(x,-20.68,24.05),.13)
    for z in (23.2,23.99):
        L.beam(radar,navy,(12.45,-20.68,z),(18.8,-20.68,z),.14)
    for i in range(1,17):
        x = 12.45+i*.365
        L.beam(radar,edge_mat,(x,-20.68,23.2),(x+.28,-20.68,23.99),.061)
    L.tube(radar,navy,(17.1,-30.5,20.3),(18.8,-31,24.26),.21,10)
    for r,z in ((.45,23.6),(.89,24.0),(1.26,24.5)):
        L.cylinder(radar,navy_dark,r,z,z+.19,14,(18.8,-31))

    parked = L.node("parked_aircraft",parent=deck)
    paints = (aircraft_light,aircraft_dark,glass,tire)
    for x,y,angle,heli,number in [
        (10,49,4,True,"66"), (12,27,-8,True,None), (9,68,12,True,None),
        (-10,48,177,True,None), (11,88,8,True,None),
        (-9,116,-7,False,"radome"),(-10,98,3,False,"radome"),
        (-10,79,8,False,None),(8,110,-7,False,None),
    ]:
        airframe(parked,(x,y,10),angle,heli,paints,number)
    return dict(asset="USS Hornet (CVS-12), 1969 recovery cruise",
        references=[HORN_PHOTO,"https://uss-hornet.org/history/",
            "https://uss-hornet.org/wp-content/uploads/2024/07/EDU-S2S-Teacher-Guide.pdf",
            "https://www.history.navy.mil/about-us/leadership/director/directors-corner/h-grams/h-gram-033/h-033-4.html",
            "https://www.history.navy.mil/our-collections/artifacts/ephemera/certificates/apollo-11-recovery-hornet.html"],
        reference_dimensions_m=dict(actual_length=272.4912, actual_extreme_beam=58.5216,
            actual_mast_above_waterline=57.912, legacy_length=266, legacy_max_beam=51,
            flight_deck_y=10, root_waterline_y=0, legacy_keel_y=-7, legacy_mast_top_y=30.875),
        articulation={}, notes="Apollo 11-era exterior with parked fixed aircraft, shared with Apollo 12.",
        estimates={"flight_deck": "Stripe spacing, exact paint color, elevator outlines and deck fixtures.",
            "island": "Bridge glazing, platform profiles and antenna layouts. The historical museum dimensions exceed the legacy envelope; the original length, width and mast top are retained.",
            "hull": "Hull sections, hangar openings, porthole spacing and paint colors.",
            "air_group": "Type-by-type parking order and count visible in the photo; folded blade geometry and aircraft number placement simplified."})


def container(owner, mat, trim, x, y, w, length, h):
    stack(owner,[(.07,rectangle(x,y,w,length,.13)),(h,rectangle(x,y,w,length,.13))],
          [mat],mat)
    for s in (-1,1):
        for i in range(9):
            dy=(i-4)*length/10
            L.plate(owner,mat,(x+s*(w/2+.032),y+dy,h*.51),(.095,.105,h*.84))
        for dx in (-w*.34,w*.34):
            L.plate(owner,trim,(x+dx,y+s*(length/2+.011),h*.51),(.067,.087,h*.79))
    for dx in (-w/2+.12,w/2-.12):
        for dy in (-length/2+.13,length/2-.13):
            L.plate(owner,trim,(x+dx,y+dy,h+.035),(.24,.28,.13))


def ring(owner, mat, radius, width, z, start=0, end=2*pi, steps=96):
    pts = [(r*cos(start+(end-start)*i/steps),r*sin(start+(end-start)*i/steps),z)
           for i in range(steps+1) for r in (radius-width/2,radius+width/2)]
    L.mesh(owner,mat,pts,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(steps)])


def barge(jrti):
    black = L.pbr("black_hull_paint", "353c3f", .13, .75)
    bottom = L.pbr("submerged_antifouling", "44383a", .09, .86)
    edge = L.pbr("deck_edge_steel", "555b5b", .24, .69)
    nonskid = L.pbr("landing_deck_non_skid", "525554", .04, .88)
    patch = L.pbr("heat_stained_landing_deck", "474a48", .04, .94)
    blue = L.pbr("blue_equipment", "345a68", .1, .7)
    yellow = L.pbr("safety_yellow", "e2ad36", .06, .69)
    white = L.pbr("warm_white_paint", "e5dfd0", 0, .74)
    cream = L.pbr("equipment_covers", "b6b6a9", .11, .71)
    rubber = L.pbr("fender_rubber", "303639", 0, .92)
    red = L.pbr("port_beacon", "a45349", .02, .38)
    green = L.pbr("starboard_beacon", "50846f", .02, .38)

    root = L.node("landing_zone")
    L.node("recovery_contact",parent=root)
    legacy("attach_landed_stage",(0,.045,0),root)
    hull = legacy("Ocean landing barge hull",(0,-3.7,0),root)
    deck = legacy("Recovery deck",(0,-.35,0),root)
    circle = legacy("Painted central landing circle",(0,.011,0),root)
    target = legacy("Crossbar",(0,.029,0),root)
    bars = [legacy("Landing target bars" + (".001" if i else ""), (x,.029,0),root)
            for i,x in enumerate((-4.5,4.5))]
    warning = [legacy("Deck warning line" + (".001" if i else ""), (x,.02,0),root)
               for i,x in enumerate((-24.4,24.4))]
    title = "JUST READ THE INSTRUCTIONS" if jrti else "OF COURSE I STILL LOVE YOU"
    label = legacy(title,(0,.025,27),root)

    # The extended wing decks span 51 m; the Marmac central hull is 100 ft wide.
    stack(hull,[(z,rectangle(0,0,w,l,c)) for z,w,l,c in
          [(-7,29.05,76,2.8),(-5.55,30.48,82,2.2),
           (-2.5,30.48,89,2),(-.55,30.48,90.7,1.8)]],
          [bottom,black,black],black)
    outline = [(-14.25,-45.5),(14.25,-45.5),(15.4,-44.3),(15.4,-37.4),
               (22.9,-37.4),(25.5,-34.8),(25.5,34.9),(22.9,37.4),
               (15.4,37.4),(15.4,44.15),(14.25,45.5),(-14.25,45.5),
               (-15.4,44.15),(-15.4,37.4),(-22.9,37.4),(-25.5,34.9),
               (-25.5,-34.8),(-22.9,-37.4),(-15.4,-37.4),(-15.4,-44.3)]
    if jrti:
        outline = [(x, y-(1.7 if y>30 else -1.7) if abs(x)>20 else y) for x,y in outline]
    stack(deck,[(-.8,[(x*.99,y*.996) for x,y in outline]),(-.22,outline),(0,outline)],
          [black,edge],nonskid)
    for s in (-1,1):
        for y in range(-32,34,4):
            L.beam(hull,black,(s*15.1,y,-3.0),(s*24.95,y,-.72),.46,1.07)
        L.plate(hull,edge,(s*25.31,0,-.81),(.27,65,.55))
        for y in range(-33,35,5):
            L.plate(hull,rubber,(s*25.38,y,-.79),(.24,.40,1.16))
        for y in (-39.5,39.5):
            x = s*17.55
            index = (2 if s>0 else 0)+(1 if y>0 else 0)
            name = "Station-keeping thruster pontoon" + (f".{index:03}" if index else "")
            thrusters = legacy(name,(s*17.5,-2.9,35 if y<0 else -35),root)
            stack(thrusters,[(z,rectangle(x,y,w,l,.7)) for z,w,l in
                 [(-4.68,4.69,6.2),(-3.55,5.4,7.1),(-.62,5.4,7.1),(.07,5.28,6.8)]],
                 [black,black,edge],edge)
            L.tube(thrusters,black,(x,y,-3.35),(x,y,-5.31),1.14,14)
            L.tube(thrusters,edge,(x+s*.68,y,-4.89),(x+s*2.12,y,-4.89),.87,14)
            L.tube(thrusters,rubber,(x+s*2.12,y,-4.89),(x+s*2.2,y,-4.89),.63,14)
            for j in (-1,0,1):
                L.beam(thrusters,edge,(x+s*2.215,y+j*.28,-5.39),(x+s*2.215,y+j*.28,-4.39),.085)
            L.plate(thrusters,yellow,(x,y,.27),(4.25,5.2,.51))
            lift = 1.72 if jrti else 1.38
            for dx in (-1.79,1.79):
                for dy in (-2.05,2.05):
                    L.beam(thrusters,yellow,(x+dx,y+dy,.49),(x+dx,y+dy,lift),.17)
                L.beam(thrusters,yellow,(x+dx,y-2.08,lift),(x+dx,y+2.08,lift),.14)
            L.plate(thrusters,cream if jrti else black,(x,y,.86),(2.52,3.09,.68))

    for a,b in zip(outline,outline[1:]+outline[:1]):
        p = (.974*a[0],.988*a[1])
        q = (.974*b[0],.988*b[1])
        stripe(warning[int(a[0]+b[0]>0)],yellow,p,q,.32,.009)
    for s in (-1,1):
        for j,old_z in enumerate((41,31,21,-21,-31,-41)):
            i = (6 if s>0 else 0)+j
            suffix = f".{i:03}" if i else ""
            bollard = legacy("Deck bollard"+suffix,(s*24.4,.24,old_z),root)
            beacon = legacy("Deck beacon"+suffix,(s*24.4,.54,old_z),root)
            y = -old_z
            x = s*(12.0 if abs(y)>34 else 23.35)
            L.plate(bollard,black,(x,y,.17),(1.15,.77,.34))
            for dx in (-.32,.32):
                L.cylinder(bollard,edge,.158,.32,.65,10,(x+dx,y))
            L.cylinder(beacon,black,.19,0,.54,12,(x,y+1.0))
            L.cylinder(beacon,red if s<0 else green,.14,.54,.63,12,(x,y+1.0))

    for y in (-32.5,32.5):
        s = 1 if y>0 else -1
        for x in (-23.5,23.5):
            rail(deck,yellow,[(x,y-2.3),(x,y+2.3)],.02,1.15,1.12,.085)
        rail(deck,yellow,[(-12.9,s*43),(-3.6,s*43)],.015,1.6,1.1,.085)
        rail(deck,yellow,[(3.6,s*43),(12.9,s*43)],.015,1.6,1.1,.085)
        for x in (-20.4,-17.7,17.7,20.4):
            L.plate(deck,black,(x,y-s*3.8,.095),(.22,5.1,.19))

    # Distinguish 2016 OCISLY's mixed end equipment from the upgraded Atlantic JRTI.
    outfits = ([(-10,-37,3.2,9,3.0,blue),(-5.8,-37,3.5,9,3.1,cream),
               (9,-37,3.3,8.2,2.7,cream),(10.1,37,3.6,9.4,3.12,blue),
               (-8.8,37,3.6,9.4,3.05,cream),(-4.5,37,2.9,8.8,2.8,cream)]
               if jrti else [(-9.1,-38.1,3.1,8.7,2.61,blue),(-5.8,-38.1,2.55,7.9,2.45,yellow),
               (-2.65,-38.1,2.45,8.3,2.62,cream),(8.6,37.8,2.6,8.4,2.56,cream),
               (11.7,37.8,2.4,7.7,2.46,blue)])
    equipment = L.node("end_equipment",parent=root)
    for x,y,w,length,h,mat in outfits:
        container(equipment,mat,edge,x,y,w,length,h)
    for y in (-29.7,29.7):
        s = 1 if y>0 else -1
        for x in ((-11.2,11.2) if jrti else (-11.7,11.7)):
            w = 12.4 if jrti else 11.4
            height = 3.05 if jrti else 2.8
            L.plate(equipment,black,(x,y,height/2),(w,.32,height))
            for dx in (-w/2+.3,-w/4,0,w/4,w/2-.3):
                L.beam(equipment,edge,(x+dx,y+s*1.7,.1),(x+dx,y+s*.2,height-.12),.15)
            L.plate(equipment,yellow,(x,y,height),(w+.08,.41,.16))
    for x,y in ([(-11.9,-41),(12.2,41)] if jrti else [(10.7,-42),(-10,41)]):
        L.cylinder(equipment,edge,.109,.16,2.95 if jrti else 2.75,10,(x,y))
        L.beam(equipment,edge,(x-.53,y,2.45),(x+.53,y,2.45),.09)
        L.cylinder(equipment,cream,.16,2.76,3.24 if jrti else 2.94,10,(x,y))
        L.beam(equipment,edge,(x,y,2.42),(x-.7,y+1.15,.28),.067)
    # The early ship's camera / communications station rises behind its blast screen.
    x,y = (0,39) if jrti else (-10,36.5)
    L.plate(equipment,cream,(x,y,1.08),(2.7,3.5,2.15))
    L.plate(equipment,black,(x,y-1.77,1.6),(2.25,.09,.52))
    L.tube(equipment,edge,(x,y,2.15),(x,y,5.7),.18,12)
    L.plate(equipment,cream,(x,y,5.18),(1.08,.85,.58))
    for dx in (-1.9,1.9):
        L.tube(equipment,edge,(x+dx,y+1.75,.18),(x,y,4.7),.047,8)
    L.beam(equipment,edge,(x-.65,y,5.59),(x+.65,y,5.59),.075)
    if jrti:
        # Octagrabber waits beyond the landing area until the stage touches down.
        robot = L.node("octagrabber_stowed",parent=root)
        L.plate(robot,yellow,(0,-37,.44),(3.3,4.4,.88))
        L.plate(robot,black,(0,-37,1.05),(2.3,2.6,.42))
        for sx in (-1,1):
            for sy in (-1,1):
                L.plate(robot,black,(sx*1.45,-37+sy*1.42,.39),(.56,1.03,.65))
                L.plate(robot,edge,(sx*.67,-37+sy*.87,1.44),(.81,.71,.52))
    # Welded deck plates and painted target are kept beneath the contact marker.
    for x in (-21,-17,-13,13,17,21):
        stripe(deck,edge,(x,-33),(x,33),.024,.004)
    for y in (-24,-18,-13,13,18,24):
        stripe(deck,edge,(-24.2,y),(24.2,y),.028,.003)
    surface(circle,patch,[(10.45*cos(i*pi/48),10.45*sin(i*pi/48)) for i in range(96)],.006)
    ring(circle,white,10.81,.55,.013)
    for i in range(4):
        a = i*pi/2 + .11
        ring(bars[int(cos(a+.625)>0)],yellow,11.59,.48,.014,a,a+1.25,20)
    # Original mesh interpretation of the swept central X.
    surface(target,white,[(-4.05,-2.15),(-2.70,-2.15),(3.91,2.17),(2.30,2.17)],.019)
    surface(target,white,[(-3.7,2.14),(-2.13,2.14),(3.92,-2.15),(2.34,-2.15)],.020)
    stencil(label,white,title.title(),(0,-16.1,.019),1.3,32.9,
            transform=Matrix.Rotation(pi,3,'Z'))
    return dict(asset=title.title()+" autonomous spaceport drone ship",
        references=[MARMAC]+(["https://www.youtube.com/watch?v=3pv01sSq44w",
            "https://www.nasa.gov/blogs/commercialresupply/2021/12/21/successful-landing-for-falcon-9-first-stage/",
            "https://space-offshore.com/just-read-the-instructions"] if jrti else
            [THAICOM,"https://www.flickr.com/photos/spacex/19128420045/",
             "https://www.flickr.com/photos/spacex/25788014884/"]),
        reference_dimensions_m=dict(marmac_hull_nominal_length=91.44,
            marmac_hull_nominal_beam=30.48, marmac_hull_nominal_depth=6.0198,
            legacy_deck_length=91, legacy_deck_beam=51, legacy_keel_y=-7,
            landing_deck_y=0, stage_attach_y=.045, legacy_scene_freeboard=2.3),
        articulation={}, notes=("2021 Atlantic fit shared by Inspiration4." if jrti else
             "2016 early Atlantic fit, based on Thaicom 8 imagery and shared by the app's OCISLY missions."),
        estimates={"deck": "Wing transitions, target dimensions, typography, worn steel and stencil colors.",
            "equipment": "Exact end container count, positions, dimensions, louvers, colors, guardrails, camera mast, lights and stowed Octagrabber shape/location on JRTI.",
            "thrusters": "Submerged nozzle geometry, support sections, placement and machinery covers.",
            "height": "Above-deck machinery raises the mesh envelope; legacy deck datum, X/Z envelope and keel retained."})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--render-dir", type=Path)
    parser.add_argument("model", choices=ASSETS, nargs="*")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    for key in args.model or ASSETS:
        path = L.ASSETS/(ASSETS[key]+".glb")
        old_names = [n["name"] for n in L.glb(path)["nodes"] if not n["name"].startswith("Cube")]
        L.reset()
        metadata = hornet() if key=="hornet" else barge(key=="jrti")
        old = L.nodes(path, [n for n in old_names if n in bpy.data.objects])
        L.export(path, **metadata)
        L.compare(old,path)
        if args.render_dir:
            L.reset()
            bpy.ops.import_scene.gltf(filepath=str(path))
            folder = args.render_dir/key
            folder.mkdir(parents=True,exist_ok=True)
            size = 280 if key=="hornet" else 109
            z = 11 if key=="hornet" else -1
            match = (-175,310,76) if key=="hornet" else (-160,-83,36)
            L.render4(folder,views={
                "front": ((0,0,z),(0,2*size,0),size*.55),
                "side": ((0,0,z),(-2*size,0,0),size),
                "top": ((0,0,z),(0,0,2*size),size),
                "photo": ((0,12 if key=="hornet" else 0,z),match,size,65 if key=="hornet" else 62),
            },pixels=560,samples=10)


if __name__ == "__main__":
    main()

