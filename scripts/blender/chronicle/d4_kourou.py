"""Rebuild the three Kourou pads with background Blender; metres, Blender Z up."""
from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


def palette():
    colors = {
        "concrete": ("aaa398", 0, .93), "wall": ("8b867b", 0, .88),
        "joint": ("65625b", 0, .95), "liner": ("51483f", .10, .91),
        "deck": ("777870", .32, .76), "steel": ("83878a", .68, .43),
        "frame": ("88867a", .35, .65), "dark": ("454a47", .30, .77),
        "cream": ("d4cfb8", .19, .63), "white": ("dfded5", .16, .68),
        "yellow": ("c5a14f", .25, .65), "rust": ("a65a45", .21, .68),
        "green": ("819587", .20, .65), "blue": ("36687e", .27, .66),
        "blue_edge": ("548498", .29, .61), "cable": ("363a38", .18, .74),
    }
    return {name: L.pbr(name, *args) for name, args in colors.items()}


def block(owner, material, xmin, xmax, ymin, ymax, zmin, zmax):
    L.plate(owner, material, ((xmin+xmax)/2, (ymin+ymax)/2, (zmin+zmax)/2),
            (xmax-xmin, ymax-ymin, zmax-zmin))


def guard(owner, material, a, b, bays):
    x0, y0, z = a
    x1, y1, _ = b
    for h in (.48, 1.02):
        L.beam(owner, material, (x0,y0,z+h), (x1,y1,z+h), .065)
    for i in range(bays+1):
        x, y = x0+(x1-x0)*i/bays, y0+(y1-y0)*i/bays
        L.beam(owner, material, (x,y,z), (x,y,z+1.06), .078)


def tracks(owner, mat, start, end, axis, gauges, z, tie_spacing=1.9):
    def point(u, v, height):
        return (u,v,height) if axis == "x" else (v,u,height)

    for gauge in gauges:
        L.beam(owner, mat["joint"], point(start,gauge,z), point(end,gauge,z), .53, .08)
        L.beam(owner, mat["steel"], point(start,gauge,z+.10), point(end,gauge,z+.10), .12)
        for i in range(0, int((end-start)/tie_spacing)+1):
            u = start+i*tie_spacing
            L.beam(owner, mat["steel"], point(u,gauge-.16,z+.04),
                   point(u,gauge+.16,z+.04), .10, .055)


def lightning(root, mat, points, ground, height, levels=13):
    for i, (x,y) in enumerate(points):
        mast = L.node(f"lightning_mast_{i}", (x,y,ground), root)
        foot = 1.75
        L.plate(mast, mat["concrete"], (x,y,ground+.30), (4.4,4.4,.60))
        lattice_top = height*.85

        def corner(k, a, b):
            width = foot-(foot-.33)*k/levels
            return (x+a*width, y+b*width, ground+.60+lattice_top*k/levels)

        corners = [(1,1),(-1,1),(-1,-1),(1,-1)]
        for a,b in zip(corners, corners[1:]+corners[:1]):
            L.beam(mast, mat["steel"], corner(0,*a), corner(levels,*a), .16)
            for k in range(levels):
                color = mat["rust"] if k >= levels-2 else mat["steel"]
                L.beam(mast, color, corner(k,*a), corner(k,*b), .096)
                p,q = (a,b) if k%2 else (b,a)
                L.beam(mast, color, corner(k,*p), corner(k+1,*q), .086)
        L.cylinder(mast, mat["white"], .15, ground+lattice_top+.45, ground+height-1.1, 10, (x,y))
        L.cylinder(mast, mat["rust"], .105, ground+height-1.1, ground+height, 10, (x,y))


def open_deck(root, mat, name, half_x, half_y, bottom, top, radius):
    """Rectangular slab with an unobstructed exhaust opening and visible inner wall."""
    slab = L.node(name, parent=root)
    corners = {atan2(y,x) % tau for x in (-half_x,half_x) for y in (-half_y,half_y)}
    angles = sorted(corners | {k*tau/44 for k in range(44)}) + [tau]
    for a,b in zip(angles,angles[1:]):
        def rings(angle):
            x,y = cos(angle),sin(angle)
            outer = 1/max(abs(x)/half_x,abs(y)/half_y)
            return [(x*r,y*r,z) for r,z in ((radius,top),(outer,top),(outer,bottom),(radius,bottom))]

        p,q = rings(a),rings(b)
        L.mesh(slab, mat["deck"], (p[0],p[1],q[1],q[0]), [(0,1,2,3)])
        L.mesh(slab, mat["wall"], (p[1],p[2],q[2],q[1]), [(0,1,2,3)])
        L.mesh(slab, mat["wall"], (p[2],p[3],q[3],q[2]), [(0,1,2,3)])
        L.mesh(slab, mat["liner"], (p[3],p[0],q[0],q[3]), [(0,1,2,3)])
    return slab


def curved_roof(owner, mat, x, half_x, half_y, soffit, rise):
    span = 12
    arc = [(half_y*cos(pi*j/span), soffit+rise*sin(pi*j/span)) for j in range(span+1)]
    for (y,z),(yy,zz) in zip(arc,arc[1:]):
        v = [(x+u,v,w) for u,v,w in ((-half_x,y,z),(-half_x,yy,zz),
                                     (half_x,yy,zz),(half_x,y,z))]
        L.mesh(owner, mat["cream"], v, [(0,1,2,3)])
    for j in range(4):
        xx = x-half_x+.22+(2*half_x-.44)*j/3
        for (y,z),(yy,zz) in zip(arc,arc[1:]):
            L.beam(owner, mat["steel"], (xx,y,z+.04), (xx,yy,zz+.04), .085)


def gantry(root, mat, x, base, top, els=False):
    body = L.node("parked_mobile_gantry", (x,0,0), root)
    roof = L.node("weather_roof", (x,0,0), body)
    # Leave the inward face open. The rear return is the elevator and utilities spine.
    width = 18.9
    side_y = 8.6
    levels = [base+1.3+(top-base-4.15)*k/10 for k in range(11)]
    for sign in (-1,1):
        y = side_y*sign
        for i in range(5):
            xx = x+(i-2)*4.60
            L.plate(body, mat["frame"], (xx,y,(base+top-2.4)/2),
                    (.38,.40,top-base-2.4))
        for i,(z,zz) in enumerate(zip(levels,levels[1:])):
            L.beam(body, mat["frame"], (x-9.18,y,z), (x+9.18,y,z), .27, .43)
            for j in range(4):
                xx = x+(j-2)*4.6
                L.beam(body, mat["frame"], (xx,y,z), (xx+4.6,y,zz), .19)
            if not els or i in (0, 2, 4, 6, 8):
                L.plate(body, mat["deck"], (x,y-sign*1.27,z), (width,2.45,.25))
                guard(body, mat["yellow"], (x-9.35,y-sign*2.42,z+.13),
                      (x+9.35,y-sign*2.42,z+.13), 4)
            if els or i > 4:
                color = mat["green"] if els and i%3 == 1 else mat["cream"]
                if not els:
                    color = mat["white"] if i%2 else mat["cream"]
                L.plate(body, color, (x,y+sign*.27,(z+zz)/2), (width,.25,zz-z-.11))
                for j in range(7):
                    L.plate(body, mat["frame"], (x-9.15+j*3.05,y+sign*.43,(z+zz)/2),
                            (.062,.075,zz-z-.19))
        for xx in (x-7,x+7):
            L.plate(body, mat["dark"], (xx,y,base+.64), (2.7,1.38,1.03))
            for shift in (-.73,.73):
                L.tube(body, mat["steel"], (xx+shift,y-.70,base+.39),
                       (xx+shift,y+.70,base+.39), .33, 12)
    for z in (levels[::2] if els else levels):
        L.plate(body, mat["deck"], (x+8.36,0,z), (2.06,16.8,.31))
        guard(body, mat["yellow"], (x+7.37,-8.25,z+.15), (x+7.37,8.25,z+.15), 4)
    L.plate(body, mat["cream"], (x+9.45,-5.9,(base+top-2.65)/2),
            (.43,4.1,top-base-2.65))
    for z in levels[1:]:
        L.plate(body, mat["dark"], (x+9.68,-5.9,z+.56), (.06,1.52,1.03))
    if els:
        curved_roof(roof, mat, x, 9.70, 9.12, top-2.62, 2.55)
    else:
        L.plate(roof, mat["cream"], (x,0,top-.35), (20,18.45,.70))
        for xx in (x-9.1,x+9.1):
            L.plate(roof, mat["frame"], (xx,0,top-.86), (.25,18.8,.68))
        for y in (-9,9):
            L.plate(roof, mat["frame"], (x,y,top-.94), (19,.34,.60))


def deflector(owner, mat, start, ridge, end, half_width):
    for a,b in ((start,ridge),(ridge,end)):
        L.mesh(owner, mat["liner"], ((a[0],-half_width,a[1]), (b[0],-half_width,b[1]),
                                     (b[0],half_width,b[1]), (a[0],half_width,a[1])), [(0,1,2,3)])


def ela3(root, mat, floor):
    apron = L.node("concrete_apron", parent=root)
    surface = -2.70
    # Two booster ducts run side by side. The core exhaust exits laterally.
    for i,(a,b) in enumerate(((-42,-11.5),(-3.5,3.5),(11.5,44))):
        block(apron, mat["wall"], a,b,-42,-4.5,floor,surface)
        block(apron, mat["concrete"], a,b,-42,-4.5,surface,surface+.21)
    for a,b,left in ((-4.5,3.5,-3.5),(3.5,42,-42)):
        block(apron, mat["wall"], left,44,a,b,floor,surface)
        block(apron, mat["concrete"], left,44,a,b,surface,surface+.21)
    block(apron, mat["wall"], -42,-3.5,-4.5,-3.0,floor,surface)
    block(apron, mat["wall"], -42,-3.5,2.0,3.5,floor,surface)
    trench = L.node("flame_ducts", parent=root)
    for x in (-7.5,7.5):
        block(trench, mat["liner"], x-4,x+4,-42,-4.5,floor,floor+.17)
        for j in range(10):
            y = -40+j*3.5
            L.plate(trench, mat["joint"], (x,y,floor+.18), (7.9,.075,.03))
        for xx in (x-4,x+4):
            guard(trench, mat["yellow"], (xx,-40,surface+.21),(xx,-14,surface+.21), 9)
    block(trench, mat["liner"], -42,-3.5,-3,2,floor,floor+.17)
    deflector(trench, mat, (-13,floor+.20), (-6,-4.00), (-3.5,floor+.17), 1.73)
    table = open_deck(root, mat, "mobile_launch_platform", 10.5,12.5,-1.78,-.55,6.0)
    for y in (-5.95,5.95):
        L.plate(table, mat["yellow"], (0,y,-.28), (3.7,.44,.55))
    for x in (-9.1,9.1):
        for y in (-10.4,10.4):
            L.plate(table, mat["dark"], (x,y,-2.17), (2.2,2.4,.68))
            for j in (-.64,.64):
                L.tube(table, mat["steel"], (x-1.1,y+j,-2.22), (x+1.1,y+j,-2.22), .26, 12)
        for y in (-11.3,11.3):
            L.plate(table, mat["yellow"], (x,y,-.34), (1.65,1.37,.33))
        for j in range(5):
            y = -9+j*4.45
            L.beam(table, mat["frame"], (x,y,-1.77), (x,y+3.3,-.61), .26)
    for x in (-10.38,10.38):
        guard(table, mat["yellow"], (x,-12.35,-.53),(x,12.35,-.53), 13)
    for sign in (-1,1):
        y = sign*12.47
        guard(table, mat["yellow"], (-10.2,y,-.53),(10.2,y,-.53), 10)
    rack = L.node("table_access_racks", parent=table)
    for sign in (-1,1):
        x = sign*8.2
        for y in (-11.4,-7.3):
            L.beam(rack, mat["frame"], (x-sign*1.0,y,-.52),(x,y,4.0),.24)
            L.beam(rack, mat["frame"], (x+sign*1.55,y,-.52),(x+sign*1.25,y,4.0),.24)
            L.beam(rack, mat["steel"], (x-sign*1.0,y,-.52),(x+sign*1.25,y,4.0),.16)
            L.beam(rack, mat["steel"], (x+sign*1.55,y,-.52),(x,y,4.0),.16)
        L.plate(rack, mat["deck"], (x+sign*.62,-9.35,4.01), (1.52,4.28,.19))
        guard(rack, mat["yellow"], (x+sign*1.33,-11.48,4.11),
              (x+sign*1.33,-7.22,4.11), 4)
        for j in range(13):
            z = -.34+j*.33
            L.plate(rack, mat["steel"], (x+sign*1.30,-12.3+j*.23,z), (.92,.26,.10))
    tracks(apron, mat, 12.6,42,"y",(-9.2,-8.9,8.9,9.2),surface+.24)
    tower = L.node("tower", (12,2,0), root)
    # Kept as a named legacy pivot; there was no crew-access bridge on Ariane 5.
    L.node("crew_access_arm", (9.4,2,35.1), tower)
    L.plate(table, mat["frame"], (11.80,2,-1.10), (4.20,6.1,1.33))
    # The two-part mobile mast has a broad lower housing and a narrower extension.
    L.plate(tower, mat["cream"], (12.0,2,18.0), (3.7,5.5,37.08))
    L.plate(tower, mat["white"], (12.0,-.80,18.0), (3.36,.10,36.9))
    L.plate(tower, mat["white"], (13.91,2,18.0), (.10,5.23,36.9))
    L.plate(tower, mat["cream"], (12.0,2,46.54), (3.2,3.0,20.0))
    L.plate(tower, mat["white"], (12.0,.45,46.54), (2.92,.10,19.78))
    L.plate(tower, mat["white"], (13.66,2,46.54), (.10,2.77,19.78))
    for bottom,top,half in ((-.54,36.54,2.75),(36.54,56.54,1.50)):
        for y in (2-half,2+half):
            for x in (12-(1.85 if bottom<0 else 1.60),12+(1.85 if bottom<0 else 1.60)):
                L.beam(tower, mat["yellow"], (x,y,bottom),(x,y,top), .23)
    for i in range(12):
        z = 1.2+i*4.65
        half = 2.75 if z < 36.54 else 1.50
        L.plate(tower, mat["frame"], (12,2-half-.11,z),
                (3.7 if z<36.54 else 3.2,.066,.15))
        L.plate(tower, mat["deck"], (10.4,2,z), (1.80,2*half+.2,.23))
        L.plate(tower, mat["dark"], (9.51,2,z+.67), (.08,.83,1.37))
        guard(tower, mat["yellow"], (9.52,2-half,z+.12),(9.52,2+half,z+.12), 3)
    for j in range(4):
        y = .03+j*.35
        L.tube(tower, mat["steel"], (10.04,y,-.40), (10.04,y,50-j*.57), .095, 8)
    for z in (26.6,34.9,41.8):
        for y in (1.31,2.77):
            L.beam(tower, mat["frame"], (9.9,y,z), (5.25,y-.55,z+.12), .13)
    L.plate(tower, mat["yellow"], (11.95,2,56.67), (3.60,3.40,.26))
    L.cylinder(tower, mat["rust"], .09, 56.80,57.45, 10,(12,2))

    # Cazes wind shield and fluid-interface tower are fixed in the launch zone.
    # The panel width, depth and placement are estimates from photographs;
    # the 40 m height is documented by CNES.
    cazes = L.node("cazes_tower", (19.65,2,surface+.21), root)
    grade = surface+.21
    base_top = grade+3.4
    roof = grade+40.0
    block(cazes, mat["wall"], 15.05,24.25,-4.2,8.2,grade,base_top)
    block(cazes, mat["concrete"], 15.02,24.28,-4.23,8.23,base_top-.3,base_top)
    block(cazes, mat["dark"], 15.55,23.75,-3.4,7.4,base_top,roof-.65)
    # Broad continuous light-coloured wind baffles with fine vertical ribs.
    # Gold-ochre structural edges are visible on the user's photograph.
    for x in (15.25,24.03):
        L.plate(cazes, mat["white"], (x,2,(base_top+roof-.55)/2),
                (.20,10.65,roof-.55-base_top))
        for j in range(19):
            y = -3.12+j*.57
            L.plate(cazes, mat["cream"], (x+(.12 if x>19 else -.12),y,(base_top+roof-.55)/2),
                    (.038,.043,roof-.55-base_top-.12))
    for y in (-3.63,7.63):
        L.plate(cazes, mat["white"], (19.65,y,(base_top+roof-.55)/2),
                (8.55,.20,roof-.55-base_top))
        for j in range(15):
            x = 15.55+j*.58
            L.plate(cazes, mat["cream"], (x,y+(.12 if y>2 else -.12),(base_top+roof-.55)/2),
                    (.043,.038,roof-.55-base_top-.12))
    for x in (15.27,24.03):
        for y in (-3.64,7.64):
            L.beam(cazes, mat["yellow"], (x,y,base_top),(x,y,roof-.37),.42)
    L.plate(cazes, mat["frame"], (19.65,2,roof-.29), (9.15,11.8,.58))
    for x in (16.02,23.35):
        guard(cazes, mat["yellow"], (x,-3.2,roof),(x,7.2,roof), 5)
    for y in (-3.20,7.20):
        for x in (16.05,18.25,20.45,22.65):
            L.plate(cazes, mat["dark"], (x,y,base_top-.92), (.90,.09,1.25))
    for y in (-2.6,6.6):
        L.tube(cazes, mat["steel"], (15.04,y,grade+.54), (15.04,y,base_top+7.6), .15, 12)
    plumbing = L.node("deluge_manifold", parent=root)
    for x in (-12.2,12.2):
        L.tube(plumbing, mat["steel"], (x,8,surface+.62), (x,23,surface+.62), .31, 12)
        for y in (8,11.4,14.8,18.2,21.6):
            L.plate(plumbing, mat["wall"], (x,y,surface+.47), (1,.49,.52))
    lightning(root, mat, ((-37,-34),(38,-34),(38,35),(-36,35)), surface+.21, 100)
    return {}


def ela2(root, mat, floor):
    grade = -2.03
    apron = L.node("concrete_apron", parent=root)
    # Paired exhaust outlets in a U-shaped cut, below the ends of the rail bridge.
    for a,b in ((-34.5,-13.4),(13.4,41)):
        block(apron, mat["wall"], a,b,-28.29,28.29,floor,grade-.22)
        block(apron, mat["concrete"], a,b,-28.29,28.29,grade-.22,grade)
    for a,b in ((-28.29,-5.0),(5.0,28.29)):
        block(apron, mat["wall"], -5.3,5.3,a,b,floor,grade)
    block(apron, mat["liner"], -5.3,5.3,-5.0,5.0,floor,floor+.18)
    deflector(apron, mat, (-5.2,floor+.19), (0,-3.02), (5.2,floor+.19), 4.76)
    for x in (-9.35,9.35):
        block(apron, mat["liner"], x-4.05,x+4.05,-28.29,28.29,floor,floor+.18)
        for y in (-16.5,18.5):
            L.plate(apron, mat["concrete"], (x,y,grade-.32), (8.1,6,.64))
        for xx in (x-4.05,x+4.05):
            guard(apron, mat["yellow"], (xx,-26,grade),(xx,-20,grade), 3)
    platform = L.node("mobile_launch_platform", parent=root)
    for x in (-7.82,7.82):
        L.plate(platform, mat["cream"], (x,0,-.90), (5.04,15.1,1.52))
        for y in (-5.5,5.5):
            L.plate(platform, mat["dark"], (x,y,grade+.28), (2.62,2.91,.55))
        for j in range(6):
            y = -6.55+j*2.56
            L.plate(platform, mat["frame"], (x+2.58,y,-.93), (.09,.25,1.37))
        guard(platform, mat["yellow"], (x+(2.42 if x>0 else -2.42),-7.5,-.14),
              (x+(2.42 if x>0 else -2.42),7.5,-.14), 8)
    for y in (-6.28,6.28):
        L.plate(platform, mat["deck"], (0,y,-.54), (10.6,2.52,.84))
        guard(platform, mat["yellow"], (-5.25,y+(.98 if y>0 else -.98),-.12),
              (5.25,y+(.98 if y>0 else -.98),-.12), 7)
    for x in (-4.86,4.86):
        L.plate(platform, mat["frame"], (x,0,-.25), (.55,6.75,.45))
    for y in (-9.3,9.3):
        tracks(apron, mat, 13.41,40.98,"x",(y-.14,y+.14),grade+.06)
        tracks(apron, mat, -34.45,-13.43,"x",(y-.14,y+.14),grade+.06)
    for y in (-8.7,8.7):
        L.plate(apron, mat["wall"], (9.35,y,grade-.49), (8.1,1.8,.98))
        tracks(apron, mat, 5.33,13.38,"x",(y-.14,y+.14),grade+.06)
    gantry(root, mat, 31, grade+.10, 62.000256)

    tower = L.node("ariane_fixed_umbilical", (-8.65,2.2,0), root)
    L.plate(tower, mat["concrete"], (-8.65,2.2,(grade+55.2)/2), (3.68,5.18,55.2-grade))
    L.plate(tower, mat["cream"], (-8.65,-.46,27.08), (3.39,.19,54.03))
    L.plate(tower, mat["cream"], (-10.56,2.2,27.08), (.14,4.96,54.03))
    L.plate(tower, mat["white"], (-8.65,4.84,27.42), (3.4,.13,54.68))
    L.tower(tower, mat["frame"], (-6.03,2.2), (.64,4.59),
            [grade+.22+i*4.6 for i in range(13)], .17)
    for i in range(12):
        z = .65+i*4.65
        L.plate(tower, mat["joint"], (-8.65,-.57,z), (3.40,.047,.07))
        L.plate(tower, mat["deck"], (-6.20,2.2,z), (1.24,4.74,.19))
        guard(tower, mat["yellow"], (-5.55,-.13,z+.10),(-5.55,4.52,z+.10), 3)
        L.plate(tower, mat["dark"], (-6.78,2.2,z+.61), (.10,.72,1.2))
    L.plate(tower, mat["frame"], (-8.35,2.2,55.38), (4.48,5.54,.42))
    L.cylinder(tower, mat["rust"], .085,55.48,58.6,12,(-8.56,2.2))
    motion = {}
    for i,z in enumerate((26.2,34.9,42.1)):
        name = f"umbilical_{i}"
        pivot = (-4.91,.35,z)
        arm = L.node(name, pivot, tower)
        L.plate(tower, mat["frame"], (-5.23,.35,z-.46), (.77,.54,.24))
        L.cylinder(tower, mat["steel"], .18,z-.35,z-.225,12,(-4.91,.35))
        for y in (.02,.68):
            L.truss(arm, mat["frame"], (pivot[0],y,z-.16), (-3.37,y,z-.16),
                    (0,0,.39), 4,.10)
        L.plate(arm, mat["deck"], (-4.13,.35,z-.12), (1.34,.61,.12))
        L.tube(arm, mat["steel"], (-4.88,.35,z+.31), (-3.25,.35,z+.31), .105)
        motion[name] = dict(axis=[0,1,0], connected_deg=0, retracted_deg=90)
    return motion


def tulip(root, mat):
    # Two tapered chords and diagonal webs adapted from gagarin_start.py.
    motion = {}
    h = -.12
    diagonal = 4.985103
    r0 = sqrt(2)*diagonal
    for i,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        dx,dy = sx/sqrt(2),sy/sqrt(2)

        def point(r,t,z):
            return (r*dx-t*dy,r*dy+t*dx,z)

        name = f"support_arm_{i}"
        owner = L.node(name, (sx*diagonal,sy*diagonal,h), root)
        bearing = L.node(f"hinge_bearing_{i}", parent=root)
        rot = atan2(dy,dx)
        for t in (-.93,.93):
            L.plate(bearing, mat["blue"], point(r0,t,h-.47), (.74,.26,.95), rot)
            L.tube(bearing, mat["steel"], point(r0,t-.12,h), point(r0,t+.12,h), .17, 12)
        L.tube(owner, mat["steel"], point(r0,-.72,h), point(r0,.72,h), .139, 12)
        frames = [(h+.16,r0-.23,r0+.34,.49),
                  (1.45,5.95,7.23,.55),(3.75,5.15,6.61,.52),
                  (5.81,4.48,5.72,.43),(7.64,3.70,4.76,.34),
                  (9.02,3.30,4.08,.26),(9.79,2.85,3.56,.17),(10.2,2.68,3.12,.12)]
        for (z,inner,outer,w),(zz,ii,oo,ww) in zip(frames,frames[1:]):
            for sign in (-1,1):
                L.beam(owner, mat["blue"], point(inner,sign*w,z),point(ii,sign*ww,zz),.21,.15)
                L.beam(owner, mat["blue"], point(outer,sign*w,z),point(oo,sign*ww,zz),.23,.16)
                L.beam(owner, mat["blue_edge"], point(inner,sign*w,z),point(outer,sign*w,z),.14)
                L.beam(owner, mat["blue"], point(outer,sign*w,z),point(ii,sign*ww,zz),.12)
            L.beam(owner, mat["blue_edge"], point(outer,-w,z),point(outer,w,z),.11)
            L.beam(owner, mat["blue"], point(outer,-w,z),point(oo,ww,zz),.10)
        L.plate(owner, mat["blue_edge"], point(2.89,0,10.2), (.47,.37,.24), rot)
        L.plate(owner, mat["steel"], point(2.585,0,10.22), (.14,.25,.18), rot)
        motion[name] = dict(axis=[-dy,0,-dx], closed_deg=0, open_deg=52,
                            current_app_fallback=dict(axis=[0,1,0], closed_deg=0, open_deg=77.4))
    return motion


def els(root, mat, floor):
    grade = -1.68
    apron = L.node("concrete_apron", parent=root)
    for a,b in ((-44,-12.8),(12.8,75)):
        block(apron, mat["wall"], a,b,-36.08,36.08,floor,grade-.19)
        block(apron, mat["concrete"], a,b,-36.08,36.08,grade-.19,grade)
    block(apron, mat["wall"], -12.8,12.8,12.25,36.08,floor,grade)
    block(apron, mat["liner"], -12.8,12.8,-36.08,12.25,floor,floor+.15)
    deck = open_deck(root, mat, "launch_deck", 12.8,12.25,-1.68,-.60,5.38)
    for sign in (-1,1):
        x = sign*10.92
        L.plate(deck, mat["wall"], (x,-5.48,-3.06), (3.76,15.53,2.72))
        for j in range(7):
            y = -11.55+j*1.68
            L.plate(deck, mat["dark"], (sign*9.013,y,-2.51), (.075,1.21,.86))
            L.plate(deck, mat["steel"], (sign*8.964,y-.36,-2.49), (.043,.07,.82))
        guard(deck, mat["yellow"], (sign*12.59,-12.1,-.59),
              (sign*12.59,12.1,-.59), 12)
    for x in (-8,-3.9,3.9,8):
        L.plate(deck, mat["wall"], (x,-12.25,-3.035), (.69,.65,2.67))
    for y in (-12.05,12.05):
        guard(deck, mat["yellow"], (-12.65,y,-.59),(12.65,y,-.59), 14)
    for x in (-12.46,12.46):
        guard(apron, mat["yellow"], (x,-35,grade),(x,-13.65,grade), 12)
    for j in range(12):
        L.plate(apron, mat["joint"], (0,-33+j*1.8,floor+.165), (25.50,.068,.025))
    for a,b in ((-7.8,-5.65),(5.65,7.8)):
        L.plate(deck, mat["deck"], ((a+b)/2,0,-.53), (b-a,6.8,.17))
    tracks(apron, mat, 12.85,74.9,"x",(-8.78,-8.43,8.43,8.78),grade+.10, 3.8)
    tracks(apron, mat, 13.0,74.9,"x",(-.756,.756),grade+.12, 3.8)
    gantry(root, mat, 65, grade+.17, grade+52, els=True)
    motion = tulip(root, mat)
    for i,(x,y) in enumerate(((-10.15,-2.95),(-10.15,2.95))):
        mast = L.node(f"cable_mast_{i}", (x,y,-.6), root)
        top = (22.3,29.8)[i]
        L.plate(mast, mat["blue"], (x,y,-.40), (1.67,1.10,.39))
        L.tower(mast, mat["blue"], (x,y), (.69,.83),
                [-.19+(top+.19)*j/5 for j in range(6)],.147)
        for z in (4.1,10.8,17.8,top-.6):
            L.beam(mast, mat["blue_edge"], (x,y,z-.44),(x+.89,y*.81,z),.13)
            L.plate(mast, mat["steel"], (x+.89,y*.81,z+.08), (.39,.41,.27))
        L.tube(mast, mat["cable"], (x-.44,y+.32,0), (x-.44,y+.32,top-.25), .075, 8)
    lightning(root, mat, ((-39,-31),(37,-31),(-39,31),(37,31)), grade, 53.45, levels=8)
    return motion


MODELS = {
    "ela3": (ela3, "ariane_5/ela3", -6.5, ("tower","crew_access_arm"), {
        "references": [
            "https://cnes.fr/projets/ariane-5/assemblage-lancement",
            "https://centrespatialguyanais.cnes.fr/en/ariane-5",
            "https://www.esa.int/articles/about-us/directorates/space-transportation/europe-s-spaceport/overview-of-europe-s-spaceport",
            "https://www.esa.int/esapub/bulletin/bullet79/dalmau79.htm",
            "https://www.esa.int/ESA_Multimedia/Images/1998/01/ELA-3_launch_complex",
            "https://www.esa.int/ESA_Multimedia/Images/2008/03/Ariane_5_ES-ATV_launcher_arrives_at_ZL-3",
        ],
        "dims": dict(table_length=25, table_width=21, umbilical_mast_height=58,
                     estimated_mast_lower_width=5.5, estimated_mast_upper_width=3.0,
                     cazes_tower_height=40, estimated_cazes_panel_width=10.65,
                     estimated_cazes_panel_depth=8.55,
                     lightning_mast_height=100, apron_y=-2.49),
        "notes": [
            "References: user mosaics d4_jp_cn_ela2.jpg lower right and d4_a5_slc41_misc.jpg upper left and upper centre. Ariane 5-era mobile table, slab-sided white/cream umbilical, twin booster ducts and separate core duct.",
            "Estimated: apron and duct dimensions and headings, mast spacing and orientation, sills, cladding seams, access platforms, tower fittings, pale paint shades and deluge plumbing. Four lattice masts expand the original footprint. Remote water tower, vegetation, logos and surrounding facilities omitted.",
            "ESA gives a 25 x 21 m table, CNES rounds the width to 20 m. The legacy crew_access_arm is an empty compatibility node; the fixed mast connections are represented as short, fixed lines.",
            "Review correction: the original rebuild omitted the separate fixed Cazes wind shield, conflating it with the 58 m mobile umbilical mast. CNES confirms Cazes stands 40 m high at ZL3. Added the wide white ribbed shield with ochre edges; the mobile mast is shaped as a wider lower housing and a slimmer upper extension. Widths, depth, cladding details and relative placement are estimated from the supplied photographs. Logo artwork omitted.",
        ],
    }),
    "kourou_ela2": (ela2, "payloads/kourou_ela2", -4.575,
                   ("ariane_fixed_umbilical","mobile_launch_platform","parked_mobile_gantry","weather_roof"), {
        "references": [
            "https://www.esa.int/ESA_Multimedia/Images/2001/06/ELA_2_launch_complex_at_Europe_s_spaceport_in_Kourou_French_Guyana",
            "https://www.esa.int/ESA_Multimedia/Images/1998/01/First_roll-out_at_ELA-2_launch_complex2",
            "https://videotheque.cnes.fr/index.php?id_doc=25275&id_panier=&rang=1&urlaction=doc",
            "https://europeanspaceflight.com/wp-content/uploads/2023/03/reference-13-download.pdf#page=75",
        ],
        "dims": dict(legacy_umbilical_x=-8.65, legacy_gantry_x=31, apron_y=-2.03,
                     mobile_gantry_width=20, reference_mobile_gantry_height=80, model_gantry_top_y=62.000256),
        "notes": [
            "Reference mosaic: d4_jp_cn_ela2.jpg, bottom centre. Parked tall broad gantry and slimmer fixed tower are separate, with the shape and height constrained by the legacy scene envelope. The historical technical reference gives an 80 m mobile gantry; the model retains the old 62 m top datum.",
            "Estimated: weather cladding segmentation, late Ariane 4 tower finishes, upper boom positions/length and rotation, exact railing layout, dual duct cross-sections and simplified straight channel runs, rail routing outside the pad. The moving booms are exposed in the connected pose with visual clearance.",
        ],
    }),
    "kourou_els": (els, "payloads/kourou_els", -4.575,
                  ("parked_mobile_gantry","weather_roof",*(f"support_arm_{i}" for i in range(4))), {
        "references": [
            "https://www.esa.int/ESA_Multimedia/Images/2010/11/Soyuz_launch_site3",
            "https://www.esa.int/ESA_Multimedia/Images/2011/03/Soyuz_launch_site15",
            "https://www.esa.int/ESA_Multimedia/Images/2011/05/Soyuz_launch_pad_and_support_arms",
            "https://www.esa.int/ESA_Multimedia/Images/2009/06/Soyuz_launch_pad",
        ],
        "dims": dict(apron_y=-1.68, mobile_gantry_height=52, model_gantry_parked_x=65,
                     reference_gantry_park_distance=80, model_exhaust_opening_diameter=10.76),
        "notes": [
            "2011-era ESA dry-run photos inform the blue tulip steel, paired cable masts, four lattice protection towers, and curved beige/green gantry. The legacy shallow flame pit and nominal 65 m parked centre are retained; ESA reports an 80 m parking distance.",
            "Estimated: lattice mast dimensions and spacing, arm profiles and travel, umbilical mast positions/heads, and steel/concrete finish. Gallery and deep flame pit are compressed to the legacy scene depth. The modeled tulip heads leave extra clearance for the app's vertical-axis fallback.",
            "Tulip structure adapted from gagarin_start.py with the original Kourou pivot coordinates. Cable masts and parked gantry are static. SOURCE records the tangential hinge axes and the current generic application's vertical-axis fallback.",
        ],
    }),
}


def main():
    picks = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else list(MODELS)
    for name in picks:
        build, relative, floor, nodes, meta = MODELS[name]
        path = L.ASSETS/"library"/f"{relative}.glb"
        original = L.nodes(path, (name,"attach_vehicle",*nodes))
        L.reset()
        root = L.node(name)
        L.node("attach_vehicle", parent=root)
        motion = build(root, palette(), floor)
        L.export(path, asset=name, references=meta["references"], articulation=motion,
                 reference_dimensions_m=dict(ground_y=floor, attach_vehicle_y=0, **meta["dims"]),
                 notes=meta["notes"])
        L.compare(original, path)


if __name__ == "__main__":
    main()
