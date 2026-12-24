"""Exterior of Delta II Pad 17B. Blender +Z up, vehicle datum at zero."""
from math import atan2, cos, pi, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L

OUT = L.ASSETS / "ground/cape_slc17.glb"
VEHICLES = (
    "delta_ii/delta_ii_7925.glb",
    "audit_fixes/delta_ii_7426.glb",
    "audit_fixes/delta_ii_7925h.glb",
)
GRADE = -9.63
DECK = -1.0956
PARK = -70.0
GAUGE = 17.6784
STEPS = (16.1, 24.1, 29.4, 34.5)
TOWER_ORIGIN = (5.75, .20, DECK)


def box(node, material, x0, x1, y0, y1, z0, z1):
    L.plate(node, material, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
            (x1-x0, y1-y0, z1-z0))


def rail(node, material, a, b, count, height=1.02):
    a, b = Vector(a), Vector(b)
    for i in range(count+1):
        p = a.lerp(b, i/count)
        L.beam(node, material, p, p+Vector((0, 0, height)), .066)
    for h in (.49, height):
        shift = Vector((0, 0, h))
        L.beam(node, material, a+shift, b+shift, .057)


def stair(node, steel, yellow, a, b, width, count):
    a, b = Vector(a), Vector(b)
    delta = b-a
    sideways = Vector((-delta.y, delta.x, 0)).normalized()
    forward = Vector((delta.x, delta.y, 0)).normalized()
    step = delta.xy.length/count
    depth = Vector((0, 0, .09))
    for i in range(count):
        p = a.lerp(b, (i+1)/count)
        lip = p-forward*(step/2+.018)
        edge = lip+forward*.049
        back = p+forward*(step/2+.018)
        side = sideways*(width/2)
        L.mesh(node, steel, [edge-side,back-side,back+side,edge+side,
                             back-side-depth,back+side-depth], [(0,1,2,3),(1,4,5,2)])
        L.mesh(node, yellow, [lip-side,edge-side,edge+side,lip+side,
                              lip-side-depth,lip+side-depth], [(0,1,2,3),(0,3,5,4)])
    for side in (-1, 1):
        shift = sideways*(width/2-.07)
        L.beam(node, steel, a+shift-Vector((0, 0, .15)), b+shift-Vector((0, 0, .15)), .16)
        rail(node, yellow, a+shift, b+shift, max(2, count//4))


def duct(node, stone, lining, a, b, width, height):
    """Open-ended concrete box with a separate recessed floor."""
    a, b = Vector(a), Vector(b)
    delta = b-a
    side = Vector((-delta.y, delta.x, 0)).normalized()
    angle = atan2(delta.y,delta.x)
    midpoint = (a+b)/2
    for sign in (-1, 1):
        L.plate(node, stone, midpoint+side*sign*(width/2-.22)+Vector((0, 0, height/2)),
                (delta.length, .44, height), angle)
    L.plate(node, stone, midpoint+Vector((0, 0, height-.22)),
            (delta.length, width-.88, .44), angle)
    L.plate(node, lining, midpoint+Vector((0, 0, .09)),
            (delta.length, width-.88, .18), angle)


GLYPHS = {
    "D": ("1110", "1001", "1001", "1001", "1001", "1001", "1110"),
    "E": ("1111", "1000", "1000", "1110", "1000", "1000", "1111"),
    "L": ("1000", "1000", "1000", "1000", "1000", "1000", "1111"),
    "T": ("11111", "00100", "00100", "00100", "00100", "00100", "00100"),
    "A": ("0110", "1001", "1001", "1111", "1001", "1001", "1001"),
}


def lettering(node, material, y, x, top, pixel):
    for index, letter in enumerate("DELTA"):
        for row, cells in enumerate(GLYPHS[letter]):
            col = 0
            while col < len(cells):
                if cells[col] == "0":
                    col += 1
                    continue
                end = col+1
                while end < len(cells) and cells[end] == "1":
                    end += 1
                width = len(cells)/2
                x0, x1 = x+(col-width)*pixel, x+(end-width)*pixel
                z = top-(index*9+row)*pixel
                L.mesh(node, material, [(x0, y, z-pixel), (x1, y, z-pixel),
                                         (x1, y, z), (x0, y, z)], [(0, 1, 2, 3)])
                col = end


def launcher(concrete, seams, steel, dark, yellow, silver, flue):
    pad = L.node("launch_deck")
    # The launcher building is west of the cantilevered launch deck.
    box(pad, concrete, -22.85, -4.87, -7.62, 7.62, GRADE, DECK-.36)
    box(pad, steel, -22.85, -4.87, -7.62, 7.62, DECK-.36, DECK)
    for x0, x1, y0, y1 in (
        (-4.87, -2.8, -7.62, 7.62), (2.8, 6.7, -7.62, 7.62),
        (-2.8, 2.8, -7.62, -2.8), (-2.8, 2.8, 2.8, 7.62),
    ):
        box(pad, steel, x0, x1, y0, y1, DECK-.35, DECK)
    for y in (-7.35, -4.4, 4.4, 7.35):
        box(pad, dark, -4.86, 6.64, y-.19, y+.19, DECK-1.05, DECK-.36)
        box(pad, steel, -4.84, 6.64, y-.32, y+.32, DECK-1.13, DECK-1.05)
    for side in (-1, 1):
        y = side*7.57
        for start, end in ((-22.75, -13.0), (-13.0, -3.4), (-3.4, 6.64)):
            rail(pad, yellow, (start, y, DECK), (end, y, DECK), 1+int((end-start)/1.65))
        for x in (-20.4, -11.8):
            box(pad, dark, x-.64, x+.64, min(y, side*7.638), max(y, side*7.638),
                GRADE, GRADE+2.41)
            L.plate(pad, seams, (x, side*7.643, GRADE+1.24), (1.12,.032,2.35))
        for x in (-21.4,-16.7,-12.1,-7.4):
            L.plate(pad, seams, (x, side*7.624, GRADE+3.9), (.025,.016,7.78))
        # Return stairs at the service end, inside the mobile tower's rail gauge.
        cy = side*6.42
        landing_z = (DECK+GRADE)/2
        stair(pad, steel, yellow, (-23.85, cy, GRADE+.24), (-29.7, cy, landing_z), 1.20, 22)
        L.plate(pad,concrete,(-23.36,cy,GRADE+.12),(.98,1.24,.24))
        L.plate(pad, steel, (-30.38, side*5.79, landing_z-.10), (1.36,2.5,.20))
        stair(pad, steel, yellow, (-29.7, side*5.17, landing_z), (-23.85, side*5.17, DECK), 1.20, 22)
        L.plate(pad, steel, (-23.35, side*5.17, DECK-.11), (1.0,1.2,.20))
        rail(pad, yellow, (-31.03, side*4.57, landing_z), (-31.03, side*7.02, landing_z), 2)
        for y0 in (side*4.69,side*6.91):
            L.beam(pad, dark, (-30.6,y0,GRADE), (-30.6,y0,landing_z-.15), .17)
        for y0 in (side*4.57,side*5.77):
            rail(pad, yellow, (-23.84,y0,DECK), (-22.85,y0,DECK), 1)
    for y0,y1 in ((-7.56,-5.77),(-4.57,4.57),(5.77,7.56)):
        rail(pad, yellow, (-22.78,y0,DECK), (-22.78,y1,DECK), max(1,int(y1-y0)))
    for a,b in ((-7.56,-5.5),(5.5,7.56)):
        rail(pad,yellow,(6.63,a,DECK),(6.63,b,DECK),2)
    for x, y in ((-4.0,-4.15),(-3.8,4.12),(4.05,-3.35),(3.75,3.6)):
        L.plate(pad, seams, (x,y,DECK+.54), (.86,.64,1.08))
        L.plate(pad, dark, (x,y-.33,DECK+.57), (.60,.035,.74))
    for y in (-6.44, 6.44):
        L.tube(pad, silver, (-20.5,y,DECK+.17), (4.8,y,DECK+.17), .093, 8)
        for x in (-15,-7,2.2):
            L.plate(pad,dark,(x,y,DECK+.074),(.12,.32,.148))

    exhaust = L.node("flame_duct")
    duct(exhaust, concrete, flue, (3.15,0,GRADE), (28.3,0,GRADE), 10.0584, 5.3)
    for side in (-1, 1):
        box(exhaust,concrete,-4.87,3.15,side*4.79-.28,side*4.79+.28,GRADE,DECK-.4)
        duct(exhaust, concrete, flue, (2.7,side*3.28,GRADE), (10.9,side*6.8,GRADE), 2.75, 3.65)
    # Dark refractory surface turns the shaft into the covered east outlet.
    profile = [(-3.85,-2.45),(-3.48,-4.0),(-2.87,-5.52),(-1.87,-6.95),
               (-.48,-8.06),(1.22,-8.83),(3.15,-9.43)]
    verts = [(x,y,z) for x,z in profile for y in (-4.48,4.48)]
    L.mesh(exhaust, flue, verts,
           [(i,i+2,i+3,i+1) for i in range(0, 2*(len(profile)-1), 2)])
    for y in (-3.4,-1.7,1.7,3.4):
        L.tube(exhaust, dark, (3.16,y,-9.31), (26.9,y,-9.31), .048, 6)

    mount = L.node("launch_mount")
    L.lathe(mount, dark, [(3.04,DECK-.015),(3.04,DECK+.15),(2.65,DECK+.15),
                          (2.65,DECK-.015),(3.04,DECK-.015)], 32, smooth=False)
    for i in range(6):
        angle = i*tau/6
        c,s = cos(angle),sin(angle)
        foot = (2.82*c,2.82*s,DECK+.19)
        n = L.node("support_arm_0",foot,mount) if i == 0 else mount
        L.plate(n,steel,foot,(.53,.62,.18),angle)
        L.beam(n,steel,(2.77*c,2.77*s,-.89),(1.28*c,1.28*s,-.34),.24,.29)
        L.plate(n,dark,(1.64*c,1.64*s,-.32),(1.15,.22,.18),angle)
        L.lathe(n,steel,[(1.147,-.40),(1.147,-.0005),(.98,-.0005),(.98,-.40),
                         (1.147,-.40)],3,start=angle-.076,sweep=.152,smooth=False)
        for side in (-1,1):
            t = side*.19
            L.cylinder(n,silver,.053,DECK+.235,DECK+.31,8,(2.8*c-t*s,2.8*s+t*c))


def fixed_tower(grey, seams, steel, dark, silver, yellow, ivory, ink):
    tower = L.node("tower", TOWER_ORIGIN)
    x, y, z = TOWER_ORIGIN
    L.plate(tower, dark, (x,y,z+.13),(2.83,2.95,.26))
    box(tower, grey, 5.04,6.77,-1.06,.61,z+.26,35.7)
    levels = [z+.30,1.75,4.3,6.9,9.5,12.05,14.65,17.2,19.85,22.45,25.0,
              27.5,30.05,32.85,35.64]
    L.tower(tower, dark, (5.90,1.16), (1.88,1.05), levels, .21)
    for h in levels[1:-1]:
        L.plate(tower,seams,(5.905,-1.073,h),(1.71,.029,.042))
        L.plate(tower,steel,(5.93,1.05,h-.12),(1.86,1.82,.16))
    for x0 in (4.99,6.73):
        L.plate(tower,steel,(x0,-.94,17.45),(.09,.15,36.32))
    for x0, y0, radius in ((6.44,1.46,.14),(6.68,1.11,.081),(5.69,1.55,.09)):
        L.tube(tower,silver,(x0,y0,z+.31),(x0,y0,35.33),radius,8)
    for h in (17.18,24.82,29.82,35.65):
        L.plate(tower,steel,(5.98,1.24,h),(2.4,2.22,.16))
        rail(tower,silver,(4.81,2.31,h+.08),(7.15,2.31,h+.08),2,.93)
        rail(tower,silver,(7.15,.26,h+.08),(7.15,2.31,h+.08),2,.93)
    # Rocket-facing exterior brackets and the projecting triangular hoist.
    for h in STEPS:
        L.plate(tower,steel,(4.77,.32,h-.055),(.61,.84,.36))
        L.cylinder(tower,dark,.17,h-.31,h+.27,12,(4.62,.32))
    for a,b in (((6.7,-.45,19.03),(8.85,-.45,19.03)),
                ((6.7,-.45,21.36),(8.85,-.45,19.03)),
                ((6.7,-.45,17.58),(8.85,-.45,19.03))):
        L.beam(tower,steel,a,b,.145)
    L.plate(tower,dark,(8.81,-.45,18.92),(.27,.29,.28))
    L.tube(tower,silver,(8.82,-.45,18.80),(8.82,-.45,17.86),.024,6)
    L.plate(tower,ivory,(5.905,-1.115,31.42),(1.42,.08,5.26))
    lettering(tower,ink,-1.157,5.905,33.71,.105)
    for h,w,ht in ((34.63,1.44,1.00),(27.55,1.36,.93),(22.9,1.36,1.18),(20.98,1.33,1.17)):
        L.plate(tower,steel,(5.905,-1.125,h),(w+.12,.104,ht+.10))
        L.plate(tower,ivory,(5.905,-1.184,h),(w,.031,ht))
    L.tube(tower, silver, (6.4,.94,35.59), (6.4,.94,39.0), .077, 10)
    L.tube(tower, silver, (6.4,.94,39.0), (6.4,.94,43.7), .028, 8)
    for px,py in ((5.26,.05),(6.87,1.64)):
        L.tube(tower,steel,(px,py,35.65),(6.4,.94,37.33),.041,6)

    for i,h in enumerate(STEPS):
        pivot = (4.62,.32,h)
        tip_x = (1.27,1.27,1.29,1.53)[i]
        # Model the connected pose, then rotate the independent roots to park.
        if i in (0,2):
            n = L.node(f"service_arm_{i//2}",pivot,tower)
            end = tip_x+.14
            for side in (-1,1):
                py = .32+side*.23
                L.beam(n,steel,(4.56,py,h),(end,py,h),.11)
                L.beam(n,steel,(4.54,py,h-.43),(end,py,h-.08),.081)
                L.beam(n,steel,(3.15,py,h-.31),(3.15,py,h+.02),.084)
            L.plate(n,seams,((4.56+end)/2,.32,h+.065),(4.56-end,.40,.064))
            for py in (.09,.55):
                rail(n,silver,(4.50,py,h+.10),(end,py,h+.10),2,.49)
        n = L.node(f"umbilical_{i}",pivot,tower)
        for j in range(2):
            py = .27+j*.12
            sag = (.9,1.35,1.15,1.60)[i]+j*.14
            path = [(4.57,py,h),(4.16,py,h-sag*.46),(3.54,py,h-sag*.85),
                    (2.94,py,h-sag),(2.34,py,h-sag*.77),(1.83,py,h-sag*.39),
                    (tip_x,py,h-.12)]
            for a,b in zip(path,path[1:]):
                L.tube(n,yellow if i in (1,3) else silver,a,b,.045 if not j else .033,8)
            L.plate(n,steel,(tip_x+.033,py,h-.12),(.067,.093,.10))
        n.rotation_euler.z = pi/2
        if i in (0,2):
            bpy.data.objects[f"service_arm_{i//2}"].rotation_euler.z = pi/2


def mobile_tower(frame, braces, metal, dark, room, yellow, concrete, amber):
    mst = L.node("mst",(PARK,0,GRADE))
    # Build absolute coordinates in the parked pose. The +X side opens to the vehicle.
    def p(x,y,h):
        return (PARK+x,y,GRADE+h)

    def block(material,x,y,h,dx,dy,dz):
        L.plate(mst,material,p(x,y,h),(dx,dy,dz))

    levels = (1.4,5.8,10.0,14.55,18.85,23.05,27.25,31.45,35.65,39.85,44.05,49.35)
    base = [(-11.5,-GAUGE/2),(3.0,-GAUGE/2),(3.0,GAUGE/2),(-11.5,GAUGE/2)]
    upper = [(-10.0,-7.85),(4.1,-7.85),(4.1,7.85),(-10.0,7.85)]
    rings = []
    for h in levels:
        f = min(1,(h-levels[0])/13.15)
        rings.append([p(a+(c-a)*f,b+(d-b)*f,h) for (a,b),(c,d) in zip(base,upper)])
    for k,(lower,high) in enumerate(zip(rings,rings[1:])):
        for i in range(4):
            j = (i+1)%4
            L.beam(mst,frame,lower[i],high[i],.43,.49)
            if i == 1 or (i == 3 and levels[k]<14.55):
                continue
            L.beam(mst,frame,lower[i],lower[j],.31,.39)
            inward = (Vector(lower[j])-Vector(lower[i])).cross(Vector((0,0,1))).normalized()*.12
            L.beam(mst,braces,Vector(lower[i])+inward,Vector(high[j])+inward,.17)
            L.beam(mst,braces,Vector(lower[j])-inward,Vector(high[i])-inward,.16)
    for i in range(4):
        L.beam(mst,frame,rings[-1][i],rings[-1][(i+1)%4],.41,.52)

    for x,y in base:
        block(dark,x,y,.94,2.48,1.55,1.12)
        block(frame,x,y,1.52,2.03,1.40,.27)
        for offset in (-.76,.76):
            L.tube(mst,metal,p(x+offset,y-.80,.687),p(x+offset,y+.80,.687),.35,12)
    for h in levels[2:]:
        block(frame,-8.5,0,h,2.9,15.53,.24)
        for side in (-1,1):
            block(frame,-1.72,side*5.72,h,13.5,4.0,.24)
            rail(mst,metal,p(-7.65,side*3.74,h+.13),p(4.95,side*3.74,h+.13),4,.92)
            block(dark,2.46,side*3.92,h+.24,4.9,.44,.22)
            for x in (-6.6,-1.2,4.37):
                brace_height = h-.18 if h==levels[2] else h-1.34
                L.beam(mst,braces,p(x,side*7.64,brace_height),p(x,side*4.04,h-.15),.16)
    # Upper payload enclosure, open center below the bridge crane and dark lower decks.
    for side in (-1,1):
        block(room,1.2,side*5.95,42.45,7.36,3.54,9.37)
        for x in (-2.42,-.65,1.12,2.89,4.66):
            block(frame,x,side*7.74,42.45,.078,.10,9.33)
        block(frame,-4.98,side*7.9,34.6,9.54,.23,8.38)
        for h in (31.05,35.4,38.65,44.2,46.1):
            block(braces,-.06,side*7.99,h,12.83,.15,.13)
        for h in (15.2,23.7,31.95,39.65,46.0):
            block(amber,4.98,side*7.99,h,.17,.28,.19)
    block(room,-8.31,0,42.45,3.0,15.52,9.37)
    block(frame,-2.35,0,49.40,15.65,15.76,.31)
    block(dark,-.66,0,49.11,.66,15.45,.38)
    for side in (-1,1):
        rail(mst,metal,p(-10.17,side*7.8,49.56),p(5.38,side*7.8,49.56),8)
        block(dark,-7.65,side*5.55,50.01,2.7,2.32,.92)
        L.tube(mst,metal,p(-6.9,side*5.83,50.44),p(-6.9,side*5.83,52.4),.037,8)
    for x in (-9.5,4.85):
        rail(mst,metal,p(x,-7.78,49.56),p(x,7.78,49.56),8)
    for y in (-5.7,4.9):
        points = [p(-6.8,y,43.1),p(-4.06,y,43.1),p(-3.33,y,42.32),
                  p(-3.33,y,37.02),p(-2.28,y,36.0),p(1.16,y,36.0)]
        for a,b in zip(points,points[1:]):
            L.tube(mst,metal,a,b,.34,10)
    for i,(h0,h1) in enumerate(zip(levels[2:8],levels[3:9])):
        a,b = (-8.0,-2.7) if i%2==0 else (-2.7,-8.0)
        stair(mst,frame,metal,p(a,-6.28,h0+.14),p(b,-6.28,h1+.14),1.06,19)

    apron = L.node("railway")
    for side in (-1,1):
        y = side*GAUGE/2
        box(apron,concrete,-84.25,6.85,y-.83,y+.83,GRADE,GRADE+.16)
        box(apron,dark,-84.25,6.85,y-.11,y+.11,GRADE+.16,GRADE+.28)
        box(apron,metal,-84.25,6.85,y-.062,y+.062,GRADE+.28,GRADE+.337)
        for x in (-82.25,-66.95):
            L.plate(apron,concrete,(x,y+side*1.39,GRADE+.32),(1.35,1.0,.64))
            L.plate(apron,frame,(x,y+side*1.39,GRADE+.69),(.36,.48,.16))


def floodlights(silver, dark, ivory, concrete):
    lights = L.node("floodlights")
    for x,y,h in ((12,-13,9.6),(-30.8,-15.7,10.3),(-48.4,15.8,8.8),(18.6,14.2,9.3)):
        top = GRADE+h
        L.cylinder(lights,concrete,.43,GRADE,GRADE+.33,12,(x,y))
        L.lathe(lights,silver,[(.124,GRADE+.31),(.073,top)],10,xy=(x,y),caps=True)
        L.beam(lights,dark,(x-.67,y,top),(x+.67,y,top),.087)
        for dx in (-.55,.55):
            L.plate(lights,dark,(x+dx,y,top+.13),(.56,.30,.30))
            L.plate(lights,ivory,(x+dx,y-.153,top+.10),(.45,.023,.21))


def build():
    L.reset()
    L.node("attach_vehicle")
    concrete = L.pbr("aged_concrete","b3aea1",rough=.88)
    seams = L.pbr("concrete_seams","89877e",rough=.77)
    steel = L.pbr("grey_steel","7c807b",.46,.63)
    dark = L.pbr("dark_steel","3a3f3c",.42,.61)
    silver = L.pbr("zinc","a9afa8",.56,.53)
    yellow = L.pbr("safety_yellow","dcae43",.11,.53)
    grey = L.pbr("mast_cladding","8f918b",.15,.69)
    ivory = L.pbr("sign_enamel","d8d2bd",.07,.62)
    ink = L.pbr("sign_lettering","292b27",rough=.72)
    flue = L.pbr("refractory","60574d",rough=.91)
    frame = L.pbr("teal_columns","284346",.27,.66)
    braces = L.pbr("teal_bracing","385653",.27,.64)
    room = L.pbr("service_room_panels","324b4d",.19,.7)
    amber = L.pbr("service_lamp_lenses","d8794b",.11,.48)
    launcher(concrete,seams,steel,dark,yellow,silver,flue)
    fixed_tower(grey,seams,steel,dark,silver,yellow,ivory,ink)
    mobile_tower(frame,braces,silver,dark,room,yellow,concrete,amber)
    floodlights(silver,dark,ivory,concrete)

    swivel = dict(type="rotation_from_deployed",axis=[0,1,0],deployed_deg=0,
                  retracted_deg=90,default_deg=90)
    moving = {f"service_arm_{i}":swivel for i in range(2)}
    moving.update({f"umbilical_{i}":swivel for i in range(4)})
    moving["mst"] = dict(type="translation_from_parked",axis=[1,0,0],parked_m=0,
                         service_m=-PARK,default_m=0)
    moving["support_arm_0"] = dict(type="translation_from_seated",axis=[0,-1,0],
                                   seated_m=0,retracted_m=.46,default_m=0)
    L.export(OUT,asset="SLC-17 Delta II launch pad",references=[
        {"title":"HAER FL-8-5, Pad B launcher, mast and mobile service structure, pp. 57–64",
         "url":"https://tile.loc.gov/storage-services/master/pnp/habshaer/fl/fl0400/fl0457/data/fl0457data.pdf#page=58"},
        {"title":"NASA/TM-2013-217910, flame trenches at LC 17A/B",
         "url":"https://ntrs.nasa.gov/api/citations/20130014277/downloads/20130014277.pdf#page=42"},
        {"title":"Boeing Delta II Payload Planners Guide, section 2",
         "url":"https://snebulos.mit.edu/projects/reference/launch_vehicles/Delta/DeltaIIPayloadPlannersGuide2007.pdf#page=39"},
        {"title":"NASA/George Shelton, THEMIS at 17B during MST rollback",
         "url":"https://commons.wikimedia.org/wiki/File:Delta_II_7925-10C_on_pad_17B.jpg"},
        {"title":"NASA/KSC, Genesis at 17A after MST rollback",
         "url":"https://nasa.getarchive.net/media/ksc01padig253-989113"},
        {"title":"NASA/KSC, GLAST departing 17B",
         "url":"https://www.nasa.gov/image-article/glast-thunders-aloft/"},
    ], reference_dimensions_m=dict(
        surrounding_ground_y=GRADE, launch_deck_y=DECK, attach_vehicle_y=0,
        launcher_building_length=17.98,launch_deck_width=15.24,deck_above_grade=8.5344,
        model_vehicle_tip_y=39, fixed_tower_roof_y=35.7,lightning_tip_y=43.7,
        tower_offset_x=TOWER_ORIGIN[0],rail_gauge=GAUGE,
        mst_main_roof_above_grade=49.555,actual_mst_rollback_approx=121.92,
        modeled_mst_rollback=70, main_flame_duct_outer_width=10.0584,
        deck_exhaust_opening_width=5.6),
        articulation=moving,notes=[
            "Single representative post-1997 Pad 17B exterior for both pads. The enclosed main outlet and two auxiliary ducts follow 17B. The real 17A main trench was open.",
            "Vehicle at the attach_vehicle origin, scale 1, no axis correction. Core datum is Y=0. GEM nozzles project below the datum. The fixed tower is on model +X. The HAER describes the actual mast at the deck's southeast corner, the main exhaust east and rollaway northwest; the model layout does not encode a compass azimuth.",
            "GLAST montage vertical pixel rows (tip/base/FUT roof/mast tip) about 67/400/98/25, MAP about 492/783/510–515/453–457. Fixed tower roof and lightning rod heights, mast and front panel widths, cladding seams, rear platforms and ladder/utility details are visual estimates.",
            "Service arms and cables export disconnected at +90 degrees about local +Y. Set local angle to 0 for the connected pose. The cable sag, pad fittings, walkways and parked poses are visual approximations. Retract support_arm_0 before shifting the vehicle upward.",
            "The mobile structure uses the 58 ft rail gauge and a photo-based teal C-frame appearance. Frames, deck levels, closed side rooms, ventilation ducts and roof details are approximated. Rollback is shortened from about 400 ft to 70 m to fit this asset.",
            "The cantilevered deck, deck opening, six support shoes, piping, stair flights, refractory curve, auxiliary duct runs, rail aprons and floodlights are simplified exterior geometry. Return stairs and auxiliary outlets fit inside the MST rail gauge. Agency and mission sign positions use blank plates. Vehicle marks are supplied by the vehicle asset.",
        ])


def load(path):
    prior = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    return set(bpy.context.scene.objects)-prior


def geometry(objects):
    points, faces = [], []
    for obj in sorted(objects,key=lambda ob:ob.name):
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        offset = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(i+offset for i in t.vertices) for t in obj.data.loop_triangles)
    return points,faces


def tree(data,rise=0):
    points,faces = data
    shift = Vector((0,0,rise))
    return BVHTree.FromPolygons([v+shift for v in points],faces,all_triangles=True)


def section(data,z,extent):
    points,faces = data
    for face in faces:
        vertices = [points[i] for i in face]
        if any(all(v[i]*sign>extent[i] for v in vertices)
               for i in (0,1) for sign in (-1,1)):
            continue
        hits = [a.lerp(b,(z-a.z)/(b.z-a.z)) for a,b in zip(vertices,vertices[1:]+vertices[:1])
                if min(a.z,b.z)<=z<max(a.z,b.z)]
        if len(hits)==2:
            yield hits


def write_sections(folder,variants):
    """Vector cross sections of reimported meshes, measured in Blender metres."""
    levels = (-1.12,-.15,-.025,.06,2.0,11.0,16.1,24.0,34.0)
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1100" viewBox="0 0 960 1100">',
           '<rect width="960" height="1100" fill="#f5f3ef"/>',
           '<text x="24" y="24" font-family="sans-serif" font-size="16">SLC-17 reimported sections · blue: vehicle · grey: pad · grid: 1 m</text>']
    for column,(name,pad,rocket) in enumerate(variants):
        for row,z in enumerate(levels):
            dx,dy = 16+column*320,36+row*117
            scale = 12
            svg.append(f'<text x="{dx}" y="{dy+15}" font-family="sans-serif" font-size="13">{name} | Y {z:+.3f} m</text>')
            svg.append(f'<svg x="{dx}" y="{dy+20}" width="270" height="93" viewBox="-93 -46.5 270 93">')
            for n in range(-7,15):
                svg.append(f'<path d="M{n*scale},-47 V47" stroke="#dedbd3" fill="none"/>')
            for n in range(-4,5):
                svg.append(f'<path d="M-93,{n*scale} H177" stroke="#dedbd3" fill="none"/>')
            for data,color in ((pad,"#686960"),(rocket,"#0878aa")):
                paths = " ".join(f"M{a.x*scale:.2f},{-a.y*scale:.2f}L{b.x*scale:.2f},{-b.y*scale:.2f}"
                                 for a,b in section(data,z,(15,4)))
                svg.append(f'<path d="{paths}" stroke="{color}" fill="none" stroke-width=".95"/>')
            svg.append("</svg>")
    svg.append("</svg>")
    (folder/"sections.svg").write_text("\n".join(svg),encoding="utf8")


def review(folder):
    folder.mkdir(parents=True,exist_ok=True)
    variants = []
    for path in VEHICLES:
        name = Path(path).stem.removeprefix("delta_ii_")
        L.reset()
        pad_objects = load(OUT)
        rocket_objects = load(L.ASSETS/"library"/path)
        pad = geometry(pad_objects)
        assert bpy.data.objects["attach_vehicle"].matrix_world.translation.length < 1e-6
        assert abs(min(p.z for p in pad[0])-GRADE)<1e-4
        assert abs(max(p.z for p in pad[0])-43.7)<1e-4
        assert max(p.xy.length for p in pad[0])<100
        pad_tree = tree(pad)
        raw = geometry(rocket_objects)
        assert not pad_tree.overlap(tree(raw)),f"{name} raw GLB overlaps parked pad"
        if name=="7426":
            for obj in [bpy.data.objects[f"booster_{i}"] for i in range(4,9)]:
                for child in obj.children_recursive:
                    child.hide_render = True
                    rocket_objects.discard(child)
        rocket = geometry(rocket_objects)
        variants.append((name,pad,rocket))
        vehicle_tree = tree(rocket)
        for i in range(0,91,5):
            for obj in pad_objects:
                if obj.type=="EMPTY" and obj.name.startswith(("service_arm_","umbilical_")):
                    obj.rotation_mode = "XYZ"
                    obj.rotation_euler.z = i*pi/180
            bpy.context.view_layer.update()
            overlaps = tree(geometry(pad_objects)).overlap(vehicle_tree)
            assert not overlaps, f"{name} cable/arm at {i} degrees: {len(overlaps)} overlaps"
        mst = bpy.data.objects["mst"]
        if name=="7925h":
            travel_meshes = set(mst.children_recursive)
            fixed_objects = pad_objects-travel_meshes
            fixed_objects -= set(bpy.data.objects["railway"].children_recursive)
            fixed_tree = tree(geometry(fixed_objects))
            for distance in range(71):
                mst.location.x = PARK+distance
                bpy.context.view_layer.update()
                assert not tree(geometry(travel_meshes)).overlap(fixed_tree), (
                    f"MST +{distance} m overlaps launch structures")
        for distance in (0,25,50,60,65,68,70):
            mst.location.x = PARK+distance
            bpy.context.view_layer.update()
            overlaps = tree(geometry(mst.children_recursive)).overlap(vehicle_tree)
            assert not overlaps,f"{name} MST +{distance} m: {len(overlaps)} overlaps"
        mst.location.x = PARK
        support = bpy.data.objects["support_arm_0"]
        seat = support.location.z
        for drop in (.10,.25,.46):
            support.location.z = seat-drop
            bpy.context.view_layer.update()
            assert not tree(geometry(support.children_recursive)).overlap(vehicle_tree), (
                f"{name} support at {drop} m retracted")
        bpy.context.view_layer.update()
        moving_tree = tree(geometry(pad_objects))
        for rise in (.025,.16,.5,1,3,6,10,15,25,40,55):
            assert not moving_tree.overlap(tree(rocket,rise)),f"{name} ascent +{rise} m"
        print(f"CHECK {name}: raw and display at datum, 19 arm/cable angles, 7 MST positions, 11 rise heights")
        support.location.z = seat
        bpy.context.view_layer.update()
        L.plate(L.node("review_grade"),L.pbr("review_grade","858a71",rough=.95),
                (-25,0,GRADE-.065),(215,160,.1))
        views = {name+"_mount":((0,0,1.75),(11,-17,7),15.2)}
        if name=="7925h":
            views.update({
                "front":((-28,0,16),(0,-135,0),124),
                "side":((0,0,17),(130,-34,0),66),
                "top":((-28,0,3),(0,0,125),124),
                "oblique":((-29,0,15),(-27,-112,48),120),
                "tower_detail":((2.6,0,29),(5,-22,2),29),
                "duct_detail":((14,0,-5),(33,-18,8),36),
            })
        L.render4(folder,views,pixels=680,samples=8)
    write_sections(folder,variants)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if args[:1] != ["--review-only"]:
        build()
    if args:
        review(Path(args[-1]))
