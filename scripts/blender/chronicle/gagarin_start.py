"""Site 1 exterior. Run in background Blender with --python-exit-code 3."""
from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


PATH = L.ASSETS / "library/r7/gagarin_start.glb"
GROUND = -3.54
PIT_FLOOR = GROUND - 45
HINGE = -2.5999999046325684
DIAGONAL = 5.020458221435547
D = sqrt(.5)
DIRECTIONS = [(D, D), (-D, D), (-D, -D), (D, -D)]  # Blender XY
SITES = [
    "https://www.nasa.gov/wp-content/uploads/static/history/SP-4408pt2.pdf#page=422",
    "https://web.astronomicalheritage.net/show-entity?identity=82&idsubentity=1",
    "https://www.russianspaceweb.com/baikonur_r7_1.html",
    "https://www.nasa.gov/image-article/soyuz-launch-pad-baikonur-cosmodrome/",
    "https://www.nasa.gov/image-article/expedition-47-soyuz-raising/",
    "https://www.esa.int/ESA_Multimedia/Images/2011/05/Soyuz_launch_pad_and_support_arms",
]
meaningful = ["gagarin_start", "attach_vehicle", "cable_mast_0", "cable_mast_1",
              *(f"support_arm_{i}" for i in range(4))]
previous = L.nodes(PATH, meaningful) if PATH.exists() else {}
L.reset()
root = L.node("gagarin_start")
L.node("attach_vehicle", parent=root)

concrete = L.pbr("deck_concrete", "a39b88", rough=.94)
concrete_bays = [L.pbr(f"concrete_{i}", c, rough=.95) for i, c in enumerate(
    ["898476", "918775", "8d8678", "97907f"])]
steppe = L.pbr("steppe", "91805e", rough=1)
cut_banks = [L.pbr(f"excavation_{i}", c, rough=1) for i, c in enumerate(
    ["9e8a6b", "88785f", "ae9878", "83705a"])]
road = L.pbr("track_apron", "797267", rough=.99)
seam = L.pbr("expansion_joint", "655f53", rough=.97)
soot = L.pbr("scorched_liner", "362f2b", .28, .83)
steel = L.pbr("worn_steel", "787c77", .57, .51)
green = L.pbr("olive_steel", "59644a", .29, .72)
green_dark = L.pbr("olive_shadow", "414a38", .24, .76)
green_light = L.pbr("olive_edge", "788267", .27, .64)
rail_yellow = L.pbr("rail_yellow", "b09a4f", .20, .68)
rust = L.pbr("mast_steel", "62564b", .28, .75)
rubber = L.pbr("cable_jacket", "3e3c36", .10, .83)

def surface(node, material, *vertices):
    vertices = tuple(dict.fromkeys(vertices))
    L.mesh(node, material, vertices, [tuple(range(len(vertices)))])


def railing(node, material, a, b, bays, height=1.02):
    a, b = Vector(a), Vector(b)
    for i in range(bays + 1):
        p = a.lerp(b, i / bays)
        L.beam(node, material, p, p + Vector((0, 0, height)), .055)
    for z in (height * .52, height):
        rise = Vector((0, 0, z))
        L.beam(node, material, a + rise, b + rise, .046)


# Open towards -Y in Blender (+Z in glTF). The side skirts close the
# excavated ground patch down to the same elevation as its lowest floor.
site = L.node("trench_terrain", parent=root)
extent_x, extent_back = 45, 38
# Station: northing, rim half width, lower bench width, centre grade.
stations = [(19, 14, 9, GROUND), (10, 17, 10.4, -14),
            (0, 19, 12, -32), (-14, 22, 14, PIT_FLOOR),
            (-31, 26, 17, PIT_FLOOR), (-49, 31, 20, PIT_FLOOR),
            (-66, 37, 24, PIT_FLOOR)]
profiles = []
for y, rim, floor, z in stations:
    bench = GROUND + .58 * (z - GROUND)
    profiles.append([(-extent_x, y, GROUND), (-rim, y, GROUND),
                     (-floor - .44*(rim-floor), y, bench), (-floor, y, z),
                     (floor, y, z), (floor + .44*(rim-floor), y, bench),
                     (rim, y, GROUND), (extent_x, y, GROUND)])

for i, (a, b) in enumerate(zip(profiles, profiles[1:])):
    for k in range(7):
        quad = (a[k], b[k], b[k+1], a[k+1])
        if k in (0, 6):
            surface(site, steppe, *quad)
        elif k == 3:
            surface(site, concrete_bays[(i+2) % 4] if i < 3 else cut_banks[1], *quad)
        else:
            surface(site, cut_banks[(i+k) % 4], *quad[:3])
            surface(site, cut_banks[(i+k) % 4], quad[0], quad[2], quad[3])
    for k in (0, 7):
        p, q = a[k], b[k]
        skirt = (p, (p[0], p[1], PIT_FLOOR), (q[0], q[1], PIT_FLOOR), q)
        surface(site, steppe, *(skirt if k == 0 else skirt[::-1]))

front = profiles[-1]
for k in (0, 1, 2, 4, 5, 6):
    a, b = front[k:k+2]
    surface(site, steppe, b, a, (a[0], a[1], PIT_FLOOR),
            (b[0], b[1], PIT_FLOOR))
# The app draws "steppe" as an invisible depth mask so its own ground shows there.
# Close the cropped mouth: a bank facing the pad, the mask facing outwards.
surface(site, cut_banks[2], front[1], front[2], front[3], front[4], front[5], front[6])
surface(site, steppe, *[(x, y-.05, z) for x, y, z in reversed(front[1:7])])
surface(site, steppe, (-45, 19, GROUND), (45, 19, GROUND),
        (45, extent_back, GROUND), (-45, extent_back, GROUND))
for side in (-1, 1):
    x = side * extent_x
    wall = ((x, extent_back, GROUND), (x, 19, GROUND),
            (x, 19, PIT_FLOOR), (x, extent_back, PIT_FLOOR))
    surface(site, steppe, *(wall if side == 1 else wall[::-1]))
surface(site, steppe, (45, extent_back, GROUND), (-45, extent_back, GROUND),
        (-45, extent_back, PIT_FLOOR), (45, extent_back, PIT_FLOOR))

# Deck cut as a true annulus within the old 24 x 26 m envelope. Approach
# bridge reaches the rear rim at y=19. No ground mesh spans the exhaust opening.
deck = L.node("launch_deck", parent=root)
opening = 5.50
deck_bottom = GROUND - 1.05
angles = sorted({i*tau/48 for i in range(48)} |
                {atan2(y, x) % tau for x in (-12, 12) for y in (-13, 13)})
angles.append(tau)


def section(t, z):
    x, y = cos(t), sin(t)
    r = 1 / max(abs(x)/12, abs(y)/13)
    return (opening*x, opening*y, z), (r*x, r*y, z)


for a, b in zip(angles, angles[1:]):
    ia, oa = section(a, GROUND)
    ib, ob = section(b, GROUND)
    ja, pa = section(a, deck_bottom)
    jb, pb = section(b, deck_bottom)
    surface(deck, concrete, ia, oa, ob, ib)
    surface(deck, concrete_bays[0], jb, pb, pa, ja)
    surface(deck, soot, ia, ib, jb, ja)
    surface(deck, concrete_bays[1], oa, pa, pb, ob)

L.plate(deck, concrete, (0, 16, GROUND-.52), (24, 6, 1.04))
L.plate(deck, road, (0, 28.5, GROUND+.018), (18, 19, .035))
for x in (-.76, .76):
    L.plate(deck, steel, (x, 25.65, GROUND+.073), (.09, 24.6, .095))
for i in range(39):
    y = 13.45 + .62*i
    L.plate(deck, seam, (0, y, GROUND+.047), (2.20, .17, .044))
for x in (-11.90, 11.90):
    railing(deck, green_dark, (x, -12.82, GROUND), (x, 18.9, GROUND), 14)
for s in (-1, 1):
    railing(deck, green_dark, (s*.95, -12.8, GROUND), (s*11.9, -12.8, GROUND), 6)

# Reinforced concrete headwall and steel-clad service levels visible from the outlet.
gallery = L.node("trench_service_gallery", parent=root)
for side in (-1, 1):
    x = side*9.5
    L.plate(gallery, concrete_bays[1], (x, -2, -16.0), (4.5, 10, 23))
    L.plate(gallery, concrete_bays[2], (x, -5.8, -11.8), (5.0, 1.8, 14))
    for level in (deck_bottom-.86, -8.75):
        for i in range(7):
            y = -5.65+i*1.22
            L.plate(gallery, soot, (side*7.15, y, level), (.18, 1.18, 1.43))
            L.plate(gallery, steel, (side*7.035, y-.54, level), (.06, .051, 1.28))
    L.plate(gallery, green_dark, (side*6.31, -.7, -11.21), (1.33, 9.2, .25))
    railing(gallery, rail_yellow, (side*5.67, -5.25, -11.08), (side*5.67, 3.8, -11.08), 7)
    for i in range(3):
        y = -.82 + i*.46
        L.tube(gallery, steel, (side*6.76, y-3.7, -10.38), (side*6.76, y+3.1, -10.38), .091)
        L.tube(gallery, steel, (side*6.76, y+3.1, -10.38), (side*6.76, y+3.1, -8.84), .091)
    for i in range(4):
        y = -4.25 + i*2.3
        L.plate(gallery, green, (side*6.75, y, -10.65), (.56, .71, .86))
for i in range(12):
    x = (i-5.5)*1.13
    L.plate(gallery, soot, (x, 5.93, -6.05), (1.09, .24, 2.90))
    L.plate(gallery, steel, (x+.53, 5.79, -6.05), (.035, .045, 2.73))
L.plate(gallery, concrete_bays[1], (0, 7.18, -9.52), (15.8, 2.4, 9.8))

# Four diagonally mounted supports. The tangential pin at each original
# node origin is separate from its stationary, deck-mounted bearing cheeks.
for i, (dx, dy) in enumerate(DIRECTIONS):
    owner = L.node(f"support_arm_{i}", (dx/D*DIAGONAL, dy/D*DIAGONAL, HINGE), root)
    bearing = L.node(f"hinge_bearing_{i}", parent=root)

    def point(r, t, z):
        return (dx*r-dy*t, dy*r+dx*t, z)

    r0 = DIAGONAL / D
    rot = Matrix.Rotation(i*pi/2+pi/4, 3, 'Z')
    for t in (-.83, .83):
        L.plate(bearing, green_dark, point(r0, t, GROUND+.17), (1.25, .42, .34), rot)
        L.plate(bearing, green, point(r0, t, HINGE-.29), (.64, .33, .72), rot)
        L.tube(bearing, steel, point(r0, t-.18, HINGE), point(r0, t+.18, HINGE), .23, 12)
    L.tube(owner, steel, point(r0, -.58, HINGE), point(r0, .58, HINGE), .164, 12)
    L.plate(owner, green_dark, point(r0+.76, 0, HINGE+.34), (.52, 1.13, .4), rot)
    for t in (-.40, .40):
        L.beam(owner, green, point(r0, t, HINGE), point(r0+.79, t, HINGE+.44), .20)

    # Broad, two-chord foot tapering into the small booster-side seat.
    frames = [
              (HINGE+.24, r0-.19, r0+.26, .48),
              (-.70, 5.65, 7.12, .59), (1.55, 4.95, 6.52, .55),
              (3.86, 4.18, 5.74, .47), (6.10, 3.48, 4.74, .38),
              (8.09, 2.55, 3.72, .29), (9.28, 1.94, 2.74, .21),
              (10.00, 1.65, 2.21, .145)]
    for (z, ri, ro, w), (zz, qi, qo, ww) in zip(frames, frames[1:]):
        for sign in (-1, 1):
            t, tt = w*sign, ww*sign
            L.beam(owner, green, point(ri,t,z), point(qi,tt,zz), .21, .15)
            L.beam(owner, green, point(ro,t,z), point(qo,tt,zz), .22, .16)
            L.beam(owner, green_light, point(ri,t,z), point(ro,t,z), .14)
            L.beam(owner, green_dark, point(ro,t,z), point(qi,tt,zz), .123)
        L.beam(owner, green_light, point(ro,-w,z), point(ro,w,z), .115)
        L.beam(owner, green_dark, point(ro,-w,z), point(qo,ww,zz), .092)
    L.plate(owner, green_light, point(1.92,0,10.02), (.74,.43,.25), rot)
    L.plate(owner, steel, point(1.565,0,10.075), (.115,.30,.19), rot)

# Twin fixed umbilical masts, in the original frames. Their heads sit
# between the tulip arms' paths. The high service halves have their own nodes.
for i, side in enumerate((-1, 1)):
    x, y = 6.5*side, 4
    mast = L.node(f"cable_mast_{i}", (x, y, -2), root)
    for u in (0, 1):
        for dy in (-.38,.38):
            L.beam(mast, green_dark, (x+side*u*.56,y+dy,GROUND),
                   (x+side*u*.40,y+dy*.75,18.5), .135)
    for j in range(12):
        z = GROUND + 1.83*j
        for dy in (-.37,.37):
            L.beam(mast, green, (x,y+dy,z), (x+side*.48,y+dy,z), .095)
            L.beam(mast, green_light, (x+side*.48,y+dy,z), (x,y+dy,z+1.81), .076)
    for z in (1.28, 6.60, 15.5, 18.5):
        L.plate(mast, green, (x+side*.14,y,z), (1.04,1.18,.15))
        L.plate(mast, steel, (x-side*.48,y,z+.20), (.74,.32,.28))
    L.tube(mast, rubber, (x+side*.32,y+.37,GROUND), (x+side*.32,y+.37,18.3), .055)

# Inclined two halves of the service gantry, with grated landings and
# stair flights on the external stile. Shown in the partly spread service pose.
for side in (-1, 1):
    owner = L.node("tower" if side == 1 else "service_gantry_west", parent=root)

    def stile(z):
        return side*(4.1 + (z-GROUND)*.178)

    levels = [-2.80, .4, 3.7, 7.05, 10.35, 13.7, 17.0, 20.3, 23.6, 26.9]
    for t in (-.96, .96):
        for shift in (-.73, .73):
            L.beam(owner, green, (stile(GROUND)+shift,t,GROUND+.22),
                   (stile(27.8)+shift,t,27.8), .19)
        for z, zz in zip(levels, levels[1:]):
            L.beam(owner, green_light, (stile(z)-.73,t,z), (stile(z)+.73,t,z), .12)
            L.beam(owner, green_dark, (stile(z)-.73,t,z), (stile(zz)+.73,t,zz), .117)
    for i, z in enumerate(levels):
        x = stile(z)
        L.plate(owner, green_dark, (x-side*.49,0,z), (2.54,2.07,.18))
        for j in range(5):
            L.plate(owner, steel, (x-side*.44, (j-2)*.37,z+.10), (2.39,.045,.035))
        for t in (-1.01,1.01):
            railing(owner, green_light, (x-side*1.72,t,z+.09), (x+side*.74,t,z+.09), 2, .89)
        if i+1 == len(levels):
            continue
        zz = levels[i+1]
        for j in range(12):
            f = (j+.5)/12
            h = z+(zz-z)*f
            y = -1.03+f*2.05 if i%2 == 0 else 1.03-f*2.05
            L.plate(owner, green, (stile(h)+side*.24,y,h), (.76,.23,.065))
        for t in (-.18,.62):
            y = 1 if i%2 else -1
            L.beam(owner, green_dark, (stile(z)+side*t,y,z+.14),
                   (stile(zz)+side*t,-y,zz+.14), .105)
    L.plate(owner, green_dark, (stile(GROUND), 0, GROUND+.36), (2.8, 2.7, .72))

# Four slim steppe silhouettes with crossbars and arresters, based on the
# distant photograph. The dimensions and exact arrangement are approximate.
for i, (x,y,h) in enumerate([(-38,-18,28), (39,-16,31), (-34,25,35), (33,26,33)]):
    mast = L.node(f"outlying_mast_{i}", (x,y,GROUND), root)

    def corner(z, s, t):
        w = 1.90*(1-(z-GROUND)/h)+.31
        return (x+s*w, y+t*w, z)

    for s in (-1,1):
        for t in (-1,1):
            L.beam(mast,rust,corner(GROUND,s,t),corner(GROUND+h,s,t),.085)
            L.plate(mast,concrete,(x+s*2.21,y+t*2.21,GROUND+.14),(.65,.65,.28))
    for j in range(10):
        z, zz = (GROUND+h*k/10 for k in (j,j+1))
        for s in (-1,1):
            L.beam(mast,rust,corner(z,s,-1),corner(z,s,1),.063)
            L.beam(mast,rust,corner(z,-1,s),corner(z,1,s),.063)
            t = 1 if j%2 else -1
            L.beam(mast,rust,corner(z,s,t),corner(zz,s,-t),.06)
            L.beam(mast,rust,corner(z,t,s),corner(zz,-t,s),.06)
    L.tube(mast,steel,(x,y,GROUND+h-1),(x,y,GROUND+h+2),.055,6)
    for j in range(3):
        zz = GROUND+h-1.8-.62*j
        L.beam(mast,rust,(x-.86,y,zz),(x+.86,y,zz),.075)
        for t in (-.74,0,.74):
            L.plate(mast,steel,(x+t,y-.065,zz+.07),(.17,.19,.19))

motion = {
    f"support_arm_{i}": dict(axis=[-dy,0,-dx], closed_deg=0, open_deg=52,
                            starts_s=.2, ends_s=3.2)
    for i,(dx,dy) in enumerate(DIRECTIONS)
}
L.export(
    PATH, asset="Gagarin's Start, Baikonur Site 1, R-7 family launch pad",
    references=SITES, articulation=motion,
    reference_dimensions_m=dict(
        ground_y=GROUND, deck_top_y=GROUND, attach_vehicle_y=0, trench_floor_y=PIT_FLOOR,
        trench_depth=45, reported_full_complex_length=250, reported_full_complex_width=100,
        modelled_site_width=90, modelled_site_length=104, retained_deck_width=24,
        retained_deck_length=26, assumed_exhaust_aperture_diameter=2*opening,
        retained_support_hinge_y=HINGE),
    trench_outlet_gltf_direction=[0,0,1],
    notes=[
        "Original exterior geometry. User-supplied d3_soyuz_gag.jpg bottom row supplied the silhouettes and appearance of the structures, lined trench and service galleries. Modern Soyuz photos inform shared Site 1 geometry, with early-period fittings and colours approximate.",
        "Estimated geometry by area: cropped trench length and width, bank cross-sections, outlet orientation, deck opening and level splits, cladding and maintenance bay below the deck, mast heads and base hardware, service gantry steps and openings, remote tower heights and locations. Underground chambers and most furnishings are omitted.",
        "Estimated finish by area: exact shades and weathering of olive structural steel, blackened liners, concrete joints and wall courses, rail and mast colours, apron paving and soil. The attached colour photos only cover the later Soyuz-era views.",
        "Original vehicle datum, 24 x 26 m deck footprint and hinge/mast frames retained. Bare launch deck and neighbouring steppe top are Y = -3.54 m. Trench floor and outer skirts reach Y = -48.54 m. The app keeps its flat ground at Y = -3.54 m and draws the steppe material (top and outer skirts) as a depth-only mask. The old Trench_wall hide targets are obsolete.",
        "Service towers are baked in a partly spread pose. Umbilical masts are fixed. 0 degrees is the arms' closed position. The four independent lower hinge frames follow the existing app rig."
    ],
)
L.compare(previous, PATH)
