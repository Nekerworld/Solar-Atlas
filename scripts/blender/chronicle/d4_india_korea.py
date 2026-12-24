"""Rebuild the four D4 pads. Run with Blender in background mode.

Use -- --render <folder> to reimport the final GLBs and render review views.
"""
from itertools import product
from math import cos, radians, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


GROUND = -8.7
MATERIALS = {
    "concrete": ("b6b3a9", 0, .91), "concrete_alt": ("afaea7", 0, .93),
    "retaining": ("918d83", 0, .91), "trench_lining": ("695e55", 0, .93),
    "blast_tile": ("86756a", 0, .91), "joint": ("6f6c66", 0, .91),
    "dark_steel": ("354249", .38, .66), "steel": ("7f8a88", .42, .60),
    "light_steel": ("b2b8b6", .44, .57), "grating": ("45494a", .32, .76),
    "pipe": ("717f83", .58, .49), "rail_yellow": ("ca9b49", .18, .63),
    "primer": ("a35e42", .23, .68), "white_paint": ("e5e4dc", .14, .61),
    "offwhite": ("c4c9c6", .20, .71), "orange": ("dd6a33", .14, .63),
    "yellow": ("e1ad3e", .15, .61), "green": ("288964", .23, .67),
    "dark_green": ("215744", .24, .70), "mint": ("8baba0", .22, .66),
    "blue": ("2b6596", .22, .58), "blue_dark": ("23465d", .28, .68),
    "rubber": ("31373a", .05, .81), "beacon": ("a74135", .15, .45),
}
ISRO = "https://www.isro.gov.in/"
KARI = "https://www.kari.re.kr/"
FLP_PHOTO = ISRO + "mission_ASTROSAT_Gallery.html"
SLP_REPORT = ISRO + "media_isro/pdf/ResourcesPdf/SpaceIndia/publication%289%29.pdf#page=9"
ATTACHMENT = "docs/codex/chronicle-models/handoff/photos/d4_in_kr.jpg"
ASSETS = {
    "sriharikota_flp": ("india", "Sriharikota_FLP", 9.3999996185, 35.0999984741),
    "sriharikota_slp": ("india", "Sriharikota_SLP", 9.3999996185, 47.4500007629),
    "naro_lc1": ("south_korea", "Naro_LC1", 10.1000003815, 16.8999996185),
    "naro_lc2": ("south_korea", "Naro_LC2", 9.3999996185, 30.5499992371),
}
REVIEW_VEHICLES = {"sriharikota_flp":"pslv_xl", "sriharikota_slp":"lvm3",
                   "naro_lc1":"naro_kslv_i", "naro_lc2":"nuri_kslv_ii"}


def box(owner, paint, center, size, angle=None):
    L.plate(owner, palette[paint], center, size, angle)


def bar(owner, paint, a, b, width, depth=None):
    L.beam(owner, palette[paint], a, b, width, depth)


def round_bar(owner, paint, a, b, radius, sides=8):
    L.tube(owner, palette[paint], a, b, radius, sides)


def slab(owner, paint, x0, x1, y0, y1, low, top):
    box(owner, paint, ((x0+x1)/2, (y0+y1)/2, (low+top)/2),
        (x1-x0, y1-y0, top-low))


def rail(owner, paint, start, end, count, height=.88):
    a, b = Vector(start), Vector(end)
    raised = Vector((0, 0, height))
    bar(owner, paint, a+raised, b+raised, .065)
    bar(owner, paint, a+raised*.52, b+raised*.52, .045)
    for index in range(count+1):
        foot = a.lerp(b, index/count)
        bar(owner, paint, foot, foot+raised, .076)


def apron(root, bounds, level, channel, blast_width):
    """Break the concrete deck around a visible, recessed flame outlet."""
    x0, x1, y0, y1 = bounds
    edge = blast_width/2
    outlet = L.node("flame_trench", parent=root)
    deck = L.node("apron", parent=root)
    xs = sorted({x0, x1, -edge, edge, (x0-edge)/2, (x1+edge)/2})
    ys = sorted({y0, y1, channel[0], channel[1], (y0+channel[0])/2, (y1+channel[1])/2})
    for row, (a, b) in enumerate(zip(xs, xs[1:])):
        for col, (c, d) in enumerate(zip(ys, ys[1:])):
            if a == -edge and channel[0] <= c < channel[1]:
                continue
            slab(deck, ("concrete", "concrete_alt", "concrete")[(row+col)%3],
                 a+.038, b-.038, c+.038, d-.038, level-.24, level)
    slab(deck, "joint", x0, x1, y0, channel[0], GROUND, level-.20)
    slab(deck, "joint", x0, x1, channel[1], y1, GROUND, level-.20)
    slab(deck, "retaining", x0, -edge, channel[0], channel[1], GROUND, level-.23)
    slab(deck, "retaining", edge, x1, channel[0], channel[1], GROUND, level-.23)
    slab(outlet, "trench_lining", -edge, edge, *channel, GROUND, GROUND+.18)
    for side in (-1, 1):
        x = side*(edge-.23)
        box(outlet, "retaining", (x, sum(channel)/2, (GROUND+level)/2),
            (.46, channel[1]-channel[0], level-GROUND))
        rail(outlet, "steel", (side*(edge+.32), -14, level),
             (side*(edge+.32), channel[1]-.6, level), 7)
    # Refractory deflector segments ascend beneath the thrust opening.
    for index in range(6):
        y = -.8-index*1.24
        z = GROUND+.2+(index/5)**2*3.0
        box(outlet, "blast_tile" if index%2 else "trench_lining", (0,y,z),
            (blast_width-.96, 1.18, .32))
    for x in (-edge+.65, edge-.65):
        round_bar(outlet, "pipe", (x,-5,level-.36), (x,channel[1]-.4,level-.36), .17)
        for y in range(-4, int(channel[1]), 3):
            round_bar(outlet, "light_steel", (x,y,level-.36), (x*.85,y,level-.53), .09, 6)


def mount(root, level, dimensions, opening, mobile=False, erector_bay=False):
    name = "mobile_launch_pedestal" if mobile else "launch_mount"
    body = L.node(name, parent=root)
    width, length = (d/2 for d in dimensions)
    hole = opening/2
    finish = "white_paint" if mobile else "retaining"
    portions = [(-width,-hole,-length,length), (hole,width,-length,length),
                (-hole,hole,-length,-hole), (-hole,hole,hole,length)]
    if erector_bay:
        portions[0:1] = [(-width,-hole,3.2,length),(-3.84,-hole,-length,3.2)]
    for x0, x1, y0, y1 in portions:
        slab(body, finish, x0, x1, y0, y1, level+.16, -.48)
        slab(body, "steel", x0, x1, y0, y1, -.48, -.16)
    for sx, sy in product((-1,1), repeat=2):
        x, y = sx*(hole+.41), sy*(hole+.41)
        box(body, "dark_steel", (x,y,-.30), (.9, .9, .58), sx*sy*.22)
        box(body, "grating", (x,y,-.07), (.64, .62, .14))
    for y in (-length+.26, length-.26):
        for x in ((width-.7,) if erector_bay else (-width+.7,width-.7)):
            rail(body, "rail_yellow", (x,y,-.16), (x*.53,y,-.16), 3)
    return body


def lattice(owner, center, base, top, widths, bays, paint, chord, section_paint=None):
    corners = [(1,1), (-1,1), (-1,-1), (1,-1)]
    for bay in range(bays):
        lo, hi = bay/bays, (bay+1)/bays
        def ring(t):
            width = widths[0]+(widths[1]-widths[0])*t
            return [Vector((center[0]+sx*width/2, center[1]+sy*width/2,
                            base+(top-base)*t)) for sx, sy in corners]
        radius = chord*(1-.58*lo) if widths[0] != widths[1] else chord
        lower, upper = ring(lo), ring(hi)
        color = section_paint(bay) if section_paint else paint
        for i in range(4):
            a, b = lower[i], lower[(i+1)%4]
            c, d = upper[i], upper[(i+1)%4]
            bar(owner, color, a, c, radius)
            bar(owner, color, c, d, radius*.62)
            bar(owner, color, a, d, radius*.53)
            if widths[0] == widths[1]:
                inset = Vector((center[0]-(a.x+b.x)/2, center[1]-(a.y+b.y)/2, 0)).normalized()
                bar(owner, color, b+inset*radius*.32, c+inset*radius*.32, radius*.47)


def mast_ring_cage(owner, x, y, z, mast_radius):
    """Open steel basket around the mast, with radial and diagonal bracing."""
    count = 12
    rings = []
    for radius, offset in ((1.38,-.50),(1.82,-.08),(1.82,.58)):
        rings.append([Vector((x+radius*cos(radians(i*360/count)),
                              y+radius*sin(radians(i*360/count)),z+offset))
                      for i in range(count)])
        L.lathe(owner,palette["light_steel"],
                [(radius-.045,z+offset-.045),(radius+.045,z+offset-.045),
                 (radius+.045,z+offset+.045),(radius-.045,z+offset+.045),
                 (radius-.045,z+offset-.045)],count,(x,y),smooth=False)
    for i in range(count):
        j = (i+1)%count
        bar(owner,"steel",rings[1][i],rings[2][j if i%2==0 else i],.075)
        if i%2 == 0:
            bar(owner,"steel",rings[0][i],rings[1][i],.085)
            a = radians(i*360/count)
            inner = Vector((x+mast_radius*cos(a),y+mast_radius*sin(a),z-.59))
            bar(owner,"steel",inner,rings[0][i],.11)


def lightning(root, points, level, height, color=None, links=False, ring_cages=False):
    for i, (x,y) in enumerate(points):
        owner = L.node(f"lightning_tower_{i}", (x,y,level), root)
        z = level+height
        if color is None:
            lattice(owner, (x,y), level+.40, z-5, (11.6,1.3), 10,
                    "steel", .31, lambda bay: "primer" if bay in (3,4,7,9) else "steel")
            for sx, sy in product((-1,1),repeat=2):
                box(owner,"concrete", (x+sx*5.8,y+sy*5.8,level+.22), (2,2,.44))
            for h in (.32,.64,.88):
                box(owner,"grating", (x,y,level+height*h), (2.5,2.5,.16))
        else:
            box(owner, "retaining", (x,y,level+.38), (3.6,3.6,.76))
            for band in range(6):
                lo, hi = band/6, (band+1)/6
                base = level+.76
                profile = [(1.06-.79*lo,base+(z-4-base)*lo),
                           (1.06-.79*hi,base+(z-4-base)*hi)]
                L.lathe(owner,palette[color if band%2==0 else "white_paint"], profile,
                        10,(x,y),caps=False)
            if ring_cages:
                for h in (.52,.77,.89):
                    mid = level+height*h
                    mast_radius = 1.06-.79*(mid-.76-level)/(height-4-.76)
                    mast_ring_cage(owner,x,y,mid,mast_radius)
            else:
                for h in (.49,.79):
                    mid = level+height*h
                    L.lathe(owner,palette["steel"],[(.52,mid-.28),(.88,mid-.28),
                             (.88,mid),(.52,mid),(.52,mid-.28)],10,(x,y))
                    round_bar(owner,"steel",(x-.6,y,mid),(x-1.6,y,mid+.6),.07,6)
        round_bar(owner,"light_steel",(x,y,z-5.2),(x,y,z-.38), .14, 8)
        L.cylinder(owner,palette["beacon"],.22,z-.60,z-.35,8,(x,y))
        L.cylinder(owner,palette["steel"],.038,z-.36,z,8,(x,y))
    if links:
        cable = L.node("lightning_catenary", parent=root)
        for a,b in zip(points, points[1:]+points[:1]):
            last = (*a,level+height-5)
            for i in range(1,13):
                t = i/12
                point = (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t,
                         level+height-5-4*7.5*t*(1-t))
                round_bar(cable,"dark_steel",last,point,.035,6)
                last = point


def service_tower(owner, center, bottom, height, width, paint, levels, enclosed=False):
    x,y = center
    half = width/2
    top = bottom+height
    lattice(owner,center,bottom+.32,top-.24,(width,width),round(height/4.8),paint,.43)
    for ix,iy in product((-1,1),repeat=2):
        box(owner,"retaining",(x+ix*half,y+iy*half,bottom+.24),(1.6,1.6,.48))
    box(owner, "dark_steel" if enclosed else "dark_green", (x+1.6,y, (top+bottom)/2),
        (1.55,1.72,height-.30))
    for level in levels+[top-.22]:
        box(owner,"grating",(x,y,level-.22),(width-.21,width-.20,.30))
        rail(owner,"rail_yellow" if enclosed else "mint", (x-half+.25,y-half+.2,level),
             (x+half-.25,y-half+.2,level),4)
        if enclosed:
            box(owner,"dark_steel",(x+half-.1,y+.45,level+1.1),(.18,2.2,2.34))
    for i in range(6 if enclosed else 4):
        pipe_y = y+(i-2.5)*.47
        pipe_x = x+.35 if enclosed else x-half+.72
        end = min(top-.8,levels[i%len(levels)]+2.0)
        round_bar(owner,"pipe",(pipe_x,pipe_y,bottom+.24),(pipe_x,pipe_y,end),.12+.023*(i%3))
        round_bar(owner,"light_steel",(pipe_x,pipe_y,end),(x+half-.55,pipe_y,end),.1)
    for i in range(2):
        for lo, hi in zip(levels[:-1], levels[1:]):
            local_y = y+half-.55-i*.7
            bar(owner, "steel", (x-half+1,local_y,lo), (x+half-1,local_y,hi), .19)


def swing(owner, pivot, length, width, side, parked, finish, articulation,
          end_angle=86, travel=None):
    """Build in the reference launch pose with a zero exported rotation."""
    angle = radians(end_angle if parked else 0)
    along = Vector((-cos(angle), side*sin(angle), 0))
    across = Vector((side*sin(angle), cos(angle), 0))
    origin = Vector(pivot)
    def point(s,t,h):
        return origin+along*s+across*t+Vector((0,0,h))
    plate_angle = radians(-side*end_angle) if parked else 0
    long_platform = length > 8
    bottom = -1.32 if long_platform else -.74
    box(owner,"grating",point((length+.40)/2,0,-.17),(length-.40,width,.25),plate_angle)
    for edge in (-width/2,width/2):
        L.truss(owner,palette[finish],point(.60,edge,bottom),point(length,edge,bottom),
                (0,0,-.16-bottom),5,.19 if long_platform else .15)
        rail(owner,"rail_yellow" if finish == "steel" else "mint",
             point(.58,edge,-.02),point(length,edge,-.02),5)
        if long_platform:
            bar(owner,"primer",point(1.1,edge,-.29),point(6.1,edge,-.29),.13)
        if finish=="green":
            bar(owner,finish,point(.58,edge,-2.2),point(length*.85,edge,-.43),.25)
            bar(owner,finish,point(.60,edge,-2.2),point(.60,edge,-.24),.22)
    round_bar(owner,finish,point(.20,0,-.63),point(.20,0,.50),.27,10)
    box(owner,"offwhite" if finish=="steel" else finish,point(length-.36,0,.19),
        (.56,width*.84,.68),plate_angle)
    # Open motion continues toward +/- Blender Y. In glTF up is +Y.
    travel = end_angle if travel is None else travel
    delta = side*travel if parked else -side*travel
    articulation[owner.name] = {"axis":[0,1,0], "rest_deg":0,
                                "connected_deg":delta if parked else 0,
                                "retracted_deg":0 if parked else delta}


def naro_umbilical(owner, pivot, articulation):
    """Deep, bent box truss with a narrower lowered head at the vehicle."""
    ox, oy, oz = pivot
    # Distance from the hinge, lateral offset, top, bottom, half width.
    # The final bay curves down and inward, as seen in the erected Nuri photo.
    stations = [
        (.42,0,.65,-2.0,.43),
        (1.35,0,.70,-2.38,.67),
        (2.55,0,.44,-2.22,.80),
        (3.65,0,-.12,-2.10,.78),
        (4.75,-.24,-1.05,-2.67,.73),
        (5.80,-.75,-1.86,-3.03,.61),
        (6.73,-1.30,-2.02,-2.84,.43),
    ]
    rings = [
        [Vector((ox-s,oy+shift+sign*w,oz+h))
         for h,sign in ((lower,-1),(lower,1),(upper,1),(upper,-1))]
        for s,shift,upper,lower,w in stations
    ]
    for ring in rings:
        for i in range(4):
            bar(owner,"green",ring[i],ring[(i+1)%4],.19)
    for index,(a,b) in enumerate(zip(rings,rings[1:])):
        for i in range(4):
            j = (i+1)%4
            bar(owner,"green",a[i],b[i],.24)
            start,end = (a[i],b[j]) if (index+i)%2==0 else (a[j],b[i])
            bar(owner,"green",start,end,.15)
        # A thin continuous deck above the lower chord follows the slope.
        deck = [a[0],a[1],b[1],b[0]]
        deck = [p+Vector((0,0,.16)) for p in deck]
        L.mesh(owner,palette["grating"],deck+[
            p+Vector((0,0,.10)) for p in deck],
            [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
        for j in (0,1):
            rail(owner,"mint",deck[j]+Vector((0,0,.10)),
                 deck[3-j]+Vector((0,0,.10)),1,.63)
    round_bar(owner,"green",(ox+.02,oy,oz-1.90),(ox+.02,oy,oz+.68),.31,12)
    bar(owner,"green",(ox,oy,oz-.95),(ox-.52,oy,oz-.95),.48)
    # The coupling stops just clear of the vehicle's swept envelope.
    box(owner,"green",(ox-6.94,oy-1.30,oz-2.42),(.56,.86,.79))
    box(owner,"offwhite",(ox-7.34,oy-1.30,oz-2.42),(.30,.61,.52))
    articulation[owner.name] = {"axis":[0,1,0],"rest_deg":0,
                                "connected_deg":0,"retracted_deg":86}


def movable_service_tower(root, level, articulation):
    x = 53
    owner = L.node("mst",(x,2,level),root)
    for y in (-12,16):
        lattice(owner,(x,y),level+.98,level+74.6,(7,7),12,"dark_green",.50)
        for dx in (-3.2,3.2):
            box(owner,"dark_steel",(x+dx,y,level+.96),(2.55,2.1,.82))
            for wheel_x,wheel_y in product((-.74,.74),(-.63,.63)):
                round_bar(owner,"steel",(x+dx+wheel_x,y+wheel_y-.18,level+.58),
                          (x+dx+wheel_x,y+wheel_y+.18,level+.58),.33,12)
        for z in (18,30,42,54,65):
            box(owner,"offwhite",(x+3.65,y,level+z),( .35,6.7,6.2))
            box(owner,"mint",(x-3.65,y,level+z),(.35,6.7,6.2))
        for z in (22,34,46,58,67):
            box(owner,"offwhite",(x,y+(3.66 if y>0 else -3.66),level+z),(6.7,.42,7.0))
    box(owner,"dark_green",(x,2,level+72.8),(7.6,35,4.4))
    for dx in (-3.9,3.9):
        L.truss(owner,palette["green"],(x+dx,-12,level+67),(x+dx,16,level+67),
                (0,0,3.0),8,.26)
    fixed = L.node("mst_railway",parent=root)
    for y in (-12,16):
        box(fixed,"retaining",(34.5,y,level+.05),(59,2.8,.18))
        for dy in (-.63,.63):
            box(fixed,"steel",(34.5,y+dy,level+.19),(59,.14,.11))
    articulation["mst"] = {"axis":[-1,0,0],"parked_m":0,"integration_m":42}


def erector(root, level, height, blue, articulation):
    x = -5.80
    y = 1.1
    z = level+3.32
    owner = L.node("erector",(x,y,z),root)
    bearing = L.node("erector_bearings",parent=root)
    finish = "blue" if blue else "white_paint"
    support = "blue_dark" if blue else "blue"
    for dx in (-1.79,1.79):
        box(bearing,"retaining",(x+dx,y,level+1.02),(1.10,4.8,2.04))
        span = Vector((x+dx,y,z))
        transform = Matrix.Translation(span-Vector((.36,0,0))) @ Matrix.Rotation(radians(90),4,"Y")
        L.lathe(bearing,palette["steel"],[(.43,0),(.62,0),(.62,.72),(.43,.72),(.43,0)],
                12,transform=transform)
        bar(bearing,support,(x+dx,y,z-.49),(x+dx,y,level+1.75),.57)
    round_bar(owner,finish,(x-1.89,y,z),(x+1.89,y,z),.37,12)
    for dx in (-.83,.83):
        bar(owner,finish,(x+dx,y,z+.21),(x+dx*.53,y,z+height),.51,.87)
        bar(owner,support,(x+dx,y+.90,z+.5),(x+dx*.53,y+.21,z+height-1),.41)
        for index in range(9):
            t = index/9
            h = z+2+(height-4)*t
            cross = dx*(1-.42*t)
            bar(owner,support,(x+cross,y+.13,h),(x+cross,y+.84-.55*t,h+1.7),.24)
            bar(owner,finish,(x-.84+.33*t,y,h),(x+.84-.33*t,y,h),.34)
    for t in (.20,.41,.63,.83):
        h = z+height*t
        box(owner,"light_steel" if blue else "white_paint",(x-.15,y-.41,h),(.74,.79,1.75))
        bar(owner,"pipe",(x-.13,y+.58,h-1.4),(x-.13,y+.58,h+1.2),.14)
    for t0,t1 in ((.03,.24),(.26,.49),(.51,.73),(.75,.97)):
        x0 = x-.90+.48*t0
        x1 = x-.90+.48*t1
        depth0,depth1 = 1.10-.62*t0,1.10-.62*t1
        lower,upper = z+height*t0,z+height*t1
        corners = [(x0-.12,y-depth0,lower),(x0+.26,y-depth0,lower),
                   (x0+.26,y+.32,lower),(x0-.12,y+.32,lower),
                   (x1-.12,y-depth1,upper),(x1+.26,y-depth1,upper),
                   (x1+.26,y+.26,upper),(x1-.12,y+.26,upper)]
        L.mesh(owner,palette[finish],corners,[(3,2,1,0),(4,5,6,7),(0,1,5,4),
               (1,2,6,5),(2,3,7,6),(3,0,4,7)])
    box(owner,finish,(x,y,z+height-1.4),(1.2,.76,3))
    articulation["erector"] = {"axis":[1,0,0],"erected_deg":0,"lowered_deg":87}


def build(key):
    global palette
    L.reset()
    palette = {name:L.pbr(name,*values) for name,values in MATERIALS.items()}
    country,title,px,pz = ASSETS[key]
    root = L.node(title)
    L.node("attach_vehicle",parent=root)
    tower = L.node("tower",(12,2,0),root)
    pivot = (px,2,pz)
    crew = L.node("crew_access_arm",pivot,tower)
    moves = {}
    dims = {"ground_y":GROUND,"vehicle_attach_y":0}
    if key == "sriharikota_slp":
        level = -5.45
        apron(root,(-65,64,-64,65),level,(-14,32),15)
        body = mount(root,level,(19.5,19.5),12.0,mobile=True)
        track = L.node("pedestal_railway",parent=root)
        for y in (-8.15,8.15):
            for dy in (-.44,.44):
                box(track,"steel",(-36,y+dy,level+.17),(55,.14,.14))
            for x in range(-62, -8, 2):
                box(track,"retaining",(x,y,level+.04),(.32,1.9,.19))
            for x in (-8,-5,5,8):
                box(body,"dark_steel",(x,y,level+.49),(1.26,1.3,.75))
        service_tower(tower,(15.4,2),level,70,10,"dark_steel",[8,21,32,42,pz,56],True)
        for index, height in enumerate((8,27,39,pz,56)):
            for side in (-1,1):
                old = height == pz and side == 1
                at = pivot if old else (9.4,2+side*3.5,height)
                arm = crew if old else L.node(f"service_arm_{index*2+(side+1)//2}",at,tower)
                length = (11.4,9.0,10.8,11.3,9.4)[index]
                swing(arm,at,length,1.55,side,True,"steel",moves,end_angle=80,travel=45)
                bar(tower,"steel",(at[0]+.33,at[1],height-.46),
                    (10.71,at[1],height-.46),.32)
        bar(tower,"primer",(10.7,2,60),(2.8,2,60.6),.56)
        lightning(root,[(-53,-50),(50,-49),(51,50),(-51,51)],level,120,links=True)
        dims.update(apron_surface_y=level,umbilical_tower_height=70,umbilical_tower_width=10,
                    mobile_pedestal_width=19.5,mobile_pedestal_length=19.5,lightning_tower_height=120)
        refs = [SLP_REPORT,ISRO+"launchservices.html",ISRO+"Chandrayaan3_Details.html"]
        notes = ("Photo: dark pipe tower, paired platforms open to both sides, white railway pedestal, "
                 "four tapered lightning towers. Estimated: arm levels, hinge sizes, angular limits, "
                 "trench section and direction, mast footprint and paint sequence, span and sag of cables. "
                 "The articulated SLP range is a partial ramp approach from launch pose, as the final docking geometry is unconfirmed.")
    elif key == "sriharikota_flp":
        level = -5.65
        apron(root,(-35,69,-38,40),level,(-13,27),10)
        mount(root,level,(12,13),7)
        service_tower(tower,(13.7,2),level,59.7,6.8,"steel",[6,14,23,pz,42],True)
        for index,height in enumerate((10,23,pz)):
            at = (px,2,height)
            arm = crew if height==pz else L.node(f"service_arm_{index}",at,tower)
            swing(arm,at,6.25,1.38,1,True,"steel",moves,81)
        movable_service_tower(root,level,moves)
        lightning(root,[(-24,-28),(-22,30),(34,30)],level,52,"offwhite")
        refs = [FLP_PHOTO,ISRO+"launchservices.html",
                ISRO+"media_isro/pdf/Publications/Brochures/pslv_c1_publication.pdf#page=6"]
        dims.update(apron_surface_y=level,mobile_service_tower_height=75,
                    fixed_tower_height_estimated=59.7)
        notes = ("ISRO shows vehicle integration on-pad and the service enclosure withdrawn for launch. "
                 "Estimated: three perimeter masts, white-gray mast finish and height, exact gantry cladding, "
                 "park position and rail directions, fixed tower platforms, trench geometry and arm angles.")
    else:
        second = key=="naro_lc2"
        color = "orange" if second else "yellow"
        level = -5.18 if second else -5.55
        bounds = (-52,53,-44,56) if second else (-34,35,-35,40)
        apron(root,bounds,level,(-13,31) if second else (-12,25),10 if second else 8)
        mount(root,level,(14,14) if second else (12,12),7 if second else 5.5,erector_bay=True)
        erector(root,level,39 if second else 31,second,moves)
        if second:
            service_tower(tower,(13.8,2),level,45.6,6.9,"green",[3,11,20,pz,36.5])
            for index,height in enumerate((12,21,pz,36.5)):
                at = (px,2,height)
                arm = crew if height==pz else L.node(f"umbilical_{index}",at,tower)
                naro_umbilical(arm,at,moves)
                # Stationary hinge shoes bridge the stand-off from the tower face.
                for offset in (-1.90,.68):
                    bar(tower,"green",(px+.36,2,height+offset),
                        (10.64,2,height+offset),.20,.24)
            dims["umbilical_tower_height"] = 45.6
            points = [(-42,-32),(41,-30),(39,40),(-40,38)]
        else:
            # The short hinged access piece belongs to the rear service frame.
            # The photographed upright beside the vehicle is the separate erector.
            lattice(tower,(13.25,2),level+.3,pz-.46,(3.2,3.2),5,"steel",.24)
            box(tower,"grating",(12.84,2,pz-.37),(2.82,3.15,.29))
            bar(tower,"steel",(10.46,2,pz-.46),(11.85,2,pz-.46),.25)
            swing(crew,pivot,3.10,1.06,1,True,"steel",moves,74)
            points = [(-26,-24),(25,-20),(-22,24)]
        lightning(root,points,level,49 if second else 39,color,ring_cages=second)
        refs = [KARI+"KOR/contents/58",KARI+"kor/contents/56"]
        dims["apron_surface_y"] = level
        notes = ("Photo: green tower with deep downward-curving box-truss arms, blue erector, "
                 "orange-white perimeter poles with three open circular lattice cages, and recessed outlet. "
                 "Estimated: pole count in plan, spacing and heights; cage dimensions, placement and bracing; "
                 "arm section dimensions, bend, head position, coupling clearance and travel; erector geometry; "
                 "trench profile, water pipes and deck layout." if second else
                 "Photo: white erector with blue hardware and three visible yellow-white perimeter poles. "
                 "Estimated: exact pole spacing/height, rear service frame and legacy walkway, blast outlet, "
                 "erector dimensions and lowering range.")
    return L.ASSETS/"library"/country/(key+".glb"), title, dims, moves, notes, refs


def review(path, folder):
    L.reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    vertices = [o.matrix_world @ v.co for o in bpy.context.scene.objects if o.type=="MESH"
                for v in o.data.vertices]
    low, high = [Vector(tuple(f(values) for values in zip(*vertices))) for f in (min,max)]
    center = (low+high)/2
    width = max(high-low)*1.13
    is_slp = path.stem=="sriharikota_slp"
    folder.mkdir(parents=True,exist_ok=True)
    L.render4(folder,{
        "front": (center,(-2*width,0,0),width),
        "side": (center,(0,-2*width,0),width),
        "top": (center,(0,0,2*width),width),
        "oblique": (center,(-width,-width,width*.9),width*1.20),
    },pixels=540,samples=5)
    # Context for comparing camera angles. The vehicle appears only in review renders.
    bpy.ops.import_scene.gltf(filepath=str(path.with_name(REVIEW_VEHICLES[path.stem]+".glb")))
    cameras = {
        "sriharikota_flp": ((6,1,27),(-37,-95,-12),60,57),
        "sriharikota_slp": ((8,1,43),(-135,-10,-29),98,48),
        "naro_lc1": ((-3,0,16),(-13,-55,-14),49,59),
        "naro_lc2": ((5,0,19),(5,74,-19),62,47),
    }
    target,offset,frame,lens = cameras[path.stem]
    L.render4(folder,{"photo":(target,offset,frame,lens)},pixels=630,samples=7)
    if path.stem=="naro_lc2":
        L.render4(folder,{"photo_aerial":((0,4,7),(-84,82,92),104,46)},pixels=630,samples=7)
        L.render4(folder,{"arm_detail":((7,1,26),(-4,66,-11),43),
                          "cage_detail":((-42,-32,31),(-16,-35,4),28)},
                  pixels=850,samples=8)


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args[:1] == ["--render"]:
        for key in args[2:] or ASSETS:
            country,*_ = ASSETS[key]
            path = L.ASSETS/"library"/country/(key+".glb")
            review(path,Path(args[1])/key)
        return
    for key in args or ASSETS:
        if (L.ASSETS.parents[4]/"docs/codex/chronicle-models/STOP").exists():
            print("STOP before",key)
            return
        path,title,dims,moves,notes,refs = build(key)
        L.export(path,asset=title,model=title,references=refs,reference_dimensions_m=dims,
                 articulation=moves,notes=notes,reference_photo=ATTACHMENT if key!="sriharikota_flp" else FLP_PHOTO,
                 ground_y=GROUND)


if __name__ == "__main__":
    main()
