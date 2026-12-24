"""Replace the four D2 flight exteriors with original procedural meshes.

Run with Blender in background mode. Pass asset IDs after -- to rebuild a subset.
The destination GLBs supply the compatibility frames, including on repeat runs.
"""
from math import cos, pi, radians, sin, tau
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mathutils import Matrix, Vector
import _lib as L
from _d2_spacecraft import Exterior, blanket, dish, palette, wing


def radial(a, r, z, xy=(0, 0)):
    return (xy[0] + r * cos(a), xy[1] + r * sin(a), z)


def frame(origin, direction):
    return Matrix.Translation(origin) @ Vector(direction).to_track_quat('Z', 'Y').to_matrix().to_4x4()


def motion_axis(craft, name, world):
    x, y, z = craft.frame(name).to_3x3().inverted() @ Vector(world)
    return [round(x, 6), round(z, 6), round(-y, 6)]


def foil_barrel(owner, mat, seam, profile, *, bays=12, xy=(0, 0), subdivisions=(5, 4), depth=.018):
    """Segmented blankets fitted to the corners of an insulated vessel."""
    for j, ((r0, z0), (r1, z1)) in enumerate(zip(profile, profile[1:])):
        for i in range(bays):
            a, b = tau * i / bays, tau * (i + 1) / bays
            quad = [radial(a, r0, z0, xy), radial(b, r0, z0, xy),
                    radial(b, r1, z1, xy), radial(a, r1, z1, xy)]
            blanket(owner, mat, quad, *subdivisions, depth, seed=j * bays + i)
            L.beam(owner, seam, quad[0], quad[3], .009)


def grid(owner, mats, quad, cols, rows, *, reverse=False):
    a, b, c, d = map(Vector, quad)

    def point(u, v):
        return a.lerp(b, u).lerp(d.lerp(c, u), v)

    for row in range(rows):
        v0, v1 = (row + .054) / rows, (row + .946) / rows
        for col in range(cols):
            u0, u1 = (col + .045) / cols, (col + .955) / cols
            color = mats['cell_light' if (col * 3 + row) % 9 == 0 else 'cell_dark']
            L.mesh(owner, color, [point(u0, v0), point(u1, v0), point(u1, v1), point(u0, v1)],
                   [(3, 2, 1, 0) if reverse else (0, 1, 2, 3)])


def nozzle(owner, mats, at, direction, scale=1):
    f = frame(at, direction)
    L.lathe(owner, mats['dark_alloy'],
            [(r * scale, h * scale) for r, h in
             ((.038, 0), (.026, .035), (.057, .082), (.046, .082), (.016, .037), (0, .026))],
            16, transform=f)


def flat_wings(craft, mats, tip, width, panels, clearance, rows):
    art = {}
    for i, sign in enumerate((-1, 1)):
        label = f'array_{i}'
        root = craft.frame(label).translation
        orientation = Matrix(((0, 0, sign), (-sign, 0, 0), (0, -1, 0))).to_4x4()
        wing(craft[label], mats, Matrix.Translation(root) @ orientation, tip - abs(root.x) - .010,
             width, panels, root_gap=clearance, rows=rows, cols=11)
        art[label] = dict(axis=motion_axis(craft, label, (sign, 0, 0)), deployed_deg=0,
                          tracking_deg=[-180, 180])
    return art


def stardust(sampling=False):
    L.reset()
    m = palette()
    root = L.node('stardust')
    bus = L.node('bus', parent=root)
    main_shield = L.node('whipple_shield', (.959, 0, .33), bus)
    L.plate(bus, m['dark_alloy'], (0,0,.33), (1.700,.650,.650))
    for i, (a,b) in enumerate(zip((-.855,-.4275,0,.4275),(-.4275,0,.4275,.855))):
        for sign in (-1,1):
            y = sign*.33
            q = [(a,y,.005),(b,y,.005),(b,y,.658),(a,y,.658)]
            blanket(bus,m['gold_mli'],q if sign<0 else q[::-1],9,7,.019, i+sign*10)
            L.beam(bus,m['gold_tape'],q[0],q[3],.008)
        blanket(bus,m['gold_mli'],[(a,-.33,.66),(b,-.33,.66),(b,.33,.66),(a,.33,.66)],
                8,7,.016, i+5)
    L.plate(bus,m['gold_mli'],(-.855,0,.33),(.022,.643,.643))
    L.plate(bus,m['alloy'],(.855,0,.33),(.022,.627,.63))
    for side in (-1,1):
        for x in (-.71,.71):
            nozzle(bus,m,(x,side*.31,.095),(0,side,-.25),.73)
        for j in range(6):
            L.plate(bus,m['white_radiator'],(-.60+j*.105,side*.34,.29),(.098,.019,.30))
    L.lathe(main_shield,m['dark_alloy'],[(.23,0),(.302,.07),(.302,.096)],32,
            transform=frame((.867,0,.33),(1,0,0)),caps=True)
    L.plate(main_shield,m['dark_alloy'],(.962,0,.33),(.035,.645,.639))
    blanket(main_shield,m['ceramic'],[(.982,-.324,.009),(.982,.324,.009),(.982,.324,.651),
                                     (.982,-.324,.651)],12,10,.012)

    for i, side in enumerate((-1,1)):
        at = (0,side*.358,.516)
        array = L.node(f'array_{i}',at,root)
        orientation = Matrix(((side,0,0),(0,0,side),(0,-1,0))).to_4x4()
        wing(array,m,Matrix.Translation(at)@orientation,2.40-abs(at[1])-.010,
             1.70,2,root_gap=.068,rows=14,cols=16)
        # The narrow leading edge carries a separate standoff bumper.
        bumper = L.node(f'array_bumper_{i}',(.87,side*1.06,.525),array)
        for y in (side*.67,side*1.53):
            L.tube(bumper,m['alloy'],(.80,y,.516),(.915,y,.523),.012)
        L.plate(bumper,m['dark_alloy'],(.927,side*1.10,.523),(.038,1.22,.131))
        L.plate(bumper,m['ceramic'],(.952,side*1.10,.523),(.014,1.19,.122))

    hga = L.node('hga',(.505,0,.666),root)
    dish(hga,m,frame((.505,0,.706),(0,0,1)),.30,.084,'white_radiator',
         base=.036,feed=.246,steps=48)
    L.cylinder(hga,m['alloy'],.052,.668,.744,24,(.505,0))
    instrument = frame((.807,-.327,.46),(0,-1,0))
    L.lathe(bus,m['alloy'],[(.066,0),(.066,.075),(.047,.075),(.044,.035)],24,transform=instrument)
    L.cylinder(bus,m['carbon'],.044,.032,.035,24,transform=instrument)

    cap_at = (-.901,0,.331)
    capsule = L.node('return_capsule',cap_at,root)
    cap_frame = frame(cap_at,(-1,0,0))
    carbon = L.pbr('phenolic_heatshield','34373a',.05,.8)
    backshell = L.pbr('backshell_fabric','4e5457',.13,.65)
    L.lathe(bus,m['alloy'],[(.223,-.042),(.242,-.020),(.240,-.003)],40,
            transform=cap_frame,caps=True)
    rear = [(0,0),(.236,0),(.286,.076),(.395,.193),(.4055,.226)]
    heat = [(.4055,.226),(.404,.247),(.377,.287),(.289,.370),
            (.194,.443),(.096,.483),(0,.499)]
    heat_frame = cap_frame
    if sampling:
        # Hinge on the upper lip and flip the heatshield back off the aperture.
        hinge = Vector((cap_at[0]-.226,.4055,cap_at[2]))
        heat_frame = (Matrix.Translation(hinge) @ Matrix.Rotation(radians(-142),4,'Z') @
                      Matrix.Translation(-hinge) @ cap_frame)
        L.cylinder(capsule,m['dark_alloy'],.360,.197,.206,44,transform=cap_frame)
        L.lathe(capsule,m['alloy'],[(.405,.219),(.405,.225),(.365,.225),(.365,.205)],
                48,transform=cap_frame)
    L.lathe(capsule,backshell,rear,64,transform=cap_frame)
    L.lathe(capsule,carbon,heat,64,transform=heat_frame)
    L.lathe(capsule,m['dark_alloy'],[(.400,.221),(.406,.226),(.405,.232)],
            64,transform=heat_frame)

    collector_at=(-1.152,0,.377)
    collector=L.node('aerogel_collector',collector_at,root)
    if sampling:
        tray_center=Vector((-.875,0,1.15))
        elbow=(-1.198,0,.912)
        L.beam(collector,m['alloy'],collector_at,elbow,.039)
        L.beam(collector,m['alloy'],elbow,tray_center,.038)
        rot=Vector((.39,0,.92)).to_track_quat('Z','Y').to_matrix()
        L.plate(collector,m['alloy'],tray_center,(.235,.385,.025),rot)
        for i in range(5):
            for j in range(8):
                v=Vector((-.09+i*.045,-.16+j*.046,.016))
                L.plate(collector,m['white_radiator'],tray_center+rot@v,(.040,.041,.008),rot)

    key='stardust_sampling' if sampling else 'stardust'
    articulation={} if sampling else {'return_capsule': dict(axis=[-1,0,0],separation_m=[0,1])}
    L.export(L.ASSETS/f'library/payloads/{key}.glb',
        asset='Stardust Wild 2 sampling spacecraft' if sampling else 'Stardust cruise spacecraft',
        references=['https://science.nasa.gov/photojournal/stardust-spacecraft-artists-concept/',
                    'https://www.jpl.nasa.gov/news/press_kits/stardustflyby.pdf#page=29',
                    'https://www.jpl.nasa.gov/news/press_kits/Stardust-NExT-PressKit.pdf#page=4',
                    'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=SDU-C-NAVCAM-3-RDR-WILD2-V3.0',
                    'https://discovery.larc.nasa.gov/discovery/PDF_FILES/Discovery1.pdf#page=3',
                    'https://ntrs.nasa.gov/api/citations/20080013470/downloads/20080013470.pdf'],
        reference_dimensions_m=dict(bus=[1.71,.66,.66],array_span=4.8,high_gain_dish=.60,
                                   capsule_diameter=.811,capsule_height=.499),
        articulation=articulation,
        notes=['Long axis runs toward the three Whipple bumpers. The deployed arrays and dish are fixed.',
               'Sampling asset is a baked pose. Estimated: hinge pose, collector linkage and tray cell pitch, wing bumper limits, panel color and avionics placement.'])


def gaia():
    panels = [f'sunshield_{i}' for i in range(12)]
    patches = ['Solar array patch' + (f'.{i:03}' if i else '') for i in range(12)]
    ports = ['Telescope viewing aperture', 'Telescope viewing aperture.001']
    names = ['gaia', 'service_module'] + panels + patches + ports
    craft = Exterior('library/payloads/gaia.glb', names)
    m = palette()
    root, srv = craft['gaia'], craft['service_module']
    foil_barrel(srv, m['gold_mli'], m['gold_tape'], [(2.12, .043), (2.15, .15), (2.15, .632),
                                                   (2.04, .704)])
    for z in (.08, .663):
        L.cylinder(srv, m['dark_alloy'], 2.124, z, z+.022, 12, smooth=False)
    # The upper cover has two recessed sightlines; build the opening edges
    # into the shell so the baffles are visible against a dark interior.
    L.lathe(root, m['dark_alloy'], [(1.64, .69), (1.65, 1.98), (1.48, 2.21), (1.11, 2.282)],
            48, caps=True)
    for i in range(24):
        a, b = tau*i/24, tau*(i+1)/24
        is_port = i in (14, 15, 20, 21)
        for j, (r0, r1, z0, z1) in enumerate(((1.94, 1.95, .706, 1.223),
                                              (1.95, 1.95, 1.223, 1.89),
                                              (1.95, 1.51, 1.89, 2.30))):
            if is_port and j == 1:
                continue
            q = [radial(a, r0, z0), radial(b, r0, z0), radial(b, r1, z1), radial(a, r1, z1)]
            blanket(root, m['silver_mli'], q, 4, 4, .008, seed=4*i+j)
    L.cylinder(root, m['silver_mli'], 1.511, 2.282, 2.300, 48)
    for name in ports:
        p = craft.frame(name).translation
        normal = Vector((p.x, p.y, 0)).normalized()
        rot = Vector((p.x, p.y, 0)).to_track_quat('Y', 'Z').to_matrix()
        center = Vector((0, 0, 1.559)) + normal*1.82
        o = craft[name]
        L.plate(o, m['carbon'], center, (.707, .248, .587), rot)
        for sign in (-1, 1):
            L.plate(o, m['alloy'], center + rot @ Vector((sign*.36, 0, 0)),
                    (.039,.27,.61), rot)
            L.plate(o, m['alloy'], center + Vector((0,0,sign*.30)),
                    (.72,.27,.030), rot)
        L.plate(o, m['dish_black'], center - normal*.119, (.64,.024,.51), rot)

    for i, label in enumerate(panels):
        a = tau*i/12
        n = craft[label]

        def at(r, t, z):
            return (r*cos(a) - t*sin(a), r*sin(a) + t*cos(a), z)

        hi = 4.840129
        q = [at(2.13,-.534,.015), at(hi,-.534,.015), at(hi,.534,.015), at(2.13,.534,.015)]
        blanket(n, m['silver_mli'], q, 12, 6, .012, seed=i)
        # A triangular membrane fills the gap between adjacent rectangular frames.
        tip = at(hi, -.542, .016)
        b = a - tau/12
        far = radial(b, hi, .016)
        end = (far[0]-.542*sin(b), far[1]+.542*cos(b), .016)
        base = at(2.14, -.542, .016)
        top = [Vector(p) for p in (base,end,tip)]
        vertices = top + [top[0].lerp(top[1],.52),top[1].lerp(top[2],.42),
                          top[2].lerp(top[0],.53),sum(top,Vector())/3 + Vector((0,0,.008))]
        rim = [0,3,1,4,2,5]
        L.mesh(n,m['silver_mli'],vertices,[(k,rim[(j+1)%6],6) for j,k in enumerate(rim)])
        under = [Vector(p)-Vector((0,0,.027)) for p in q]
        L.mesh(n, m['gold_mli'], under, [(3,2,1,0)])
        L.mesh(n, m['gold_mli'], [(p[0],p[1],-.013) for p in top], [(2,1,0)])
        for side in (-1, 1):
            L.tube(n, m['alloy'], at(2.126,side*.526,.003), at(4.827,side*.526,.003), .012, 6)
        for r in (2.14, 3.29, 4.815):
            L.tube(n, m['alloy'], at(r,-.52,.002),at(r,.52,.002), .011, 6)
        if i % 2 == 0:
            p = craft[patches[i]]
            card = [at(2.20,-.48,-.022), at(3.47,-.48,-.022), at(3.47,.48,-.022),
                    at(2.20,.48,-.022)]
            L.mesh(p, m['cell_back'], card, [(3,2,1,0)])
            grid(p, m, [(x,y,-.029) for x,y,_ in card], 11, 7, reverse=True)

    radio = L.node('phased_array_antenna', (0,0,.07), srv)
    L.lathe(radio, m['alloy'], [(.38,.013), (.45,.108), (.61,.36)], 6, caps=True, smooth=False)
    for i in range(6):
        a = tau*i/6
        w0, w1 = a-.36, a+.36
        support = [radial(w0,.63,.037),radial(w0,2.10,.037),
                   radial(w1,2.10,.037),radial(w1,.63,.037)]
        L.mesh(srv, m['cell_back'], support, [(3,2,1,0)])
        grid(srv, m, [(x,y,.031) for x,y,_ in support], 10, 7, reverse=True)
        f = frame(radial(a, 1.99, .38), (cos(a),sin(a),-.2))
        L.cylinder(srv, m['alloy'], .049, 0,.15,16, transform=f)

    craft.export(asset='Gaia deployed astrometric observatory',
        references=['https://www.esa.int/ESA_Multimedia/Videos/2013/06/Gaia_sunshade_deployment',
                    'https://www.esa.int/nb/articles/about-us/directorates/operations/gaia-operations',
                    'https://blogs.esa.int/gaia/2013/10/10/installing-the-gaia-sunshield/',
                    'https://www.esa.int/ESA_Multimedia/Images/2013/08/Artist_s_impression_of_Gaia4'],
        reference_dimensions_m=dict(spacecraft_diameter=4.3, spacecraft_height=2.3,
                                   sunshield_diameter_approx=10, legacy_sunshield_width=9.68026),
        articulation={},
        notes=['Deployed sunshield with twelve rigid frames and twelve flexible gores. The original center-pivot nodes are retained for identification. A separate baked asset represents the stowed spacecraft.',
               'Estimated: tent facet and opening geometry, foil colors and seams, solar panel distribution and cell pitch, underside antenna and thruster details.'])


def herschel():
    L.reset()
    m = palette()
    root = L.node('Herschel')
    srv = L.node('service_module',parent=root)
    cryo = L.node('telescope',(0,0,.92),root)
    primary = L.node('primary_mirror',(0,0,4.80),cryo)
    L.lathe(srv, m['dark_alloy'], [(.64,0),(.92,.07),(1.11,.17),(1.11,.91)],
            12, caps=True, smooth=False)
    foil_barrel(srv, m['silver_mli'], m['silver_seam'], [(1.15,.17),(1.15,.88)], bays=12)
    for i in range(12):
        a = tau*i/12
        rot = Matrix.Rotation(a-pi/2, 3, 'Z')
        if i % 3 != 0:
            L.plate(srv, m['white_radiator'], radial(a,1.121,.52), (.34,.08,.47),rot)
            L.plate(srv, m['alloy'], radial(a,1.168,.505), (.26,.018,.033),rot)
        nozzle(srv, m, radial(a,1.11,.215), (cos(a), sin(a), -.27), .57)
    for i in range(3):
        a = 1.5 + i*2.08
        f = frame(radial(a,1.10,.81), (cos(a),sin(a),.34))
        L.cylinder(srv, m['ceramic'], .085 if i == 0 else .037, 0,.13,24,transform=f)
    L.lathe(cryo, m['dark_alloy'], [(.94,.88),(1.152,1.19),(1.152,4.22),(.81,4.56)],
            48,caps=True)
    foil_barrel(cryo, m['silver_mli'], m['silver_seam'], [(1.00,.906),(1.225,1.20),(1.225,2.43),
                                                        (1.225,4.24),(1.14,4.40),(.85,4.58)], depth=.047)
    for z, r in ((1.21,1.239),(2.44,1.239),(4.26,1.224)):
        L.lathe(cryo, m['alloy'], [(r-.017,z-.024),(r,z-.024),(r,z+.024),(r-.017,z+.024)],48)
    for i in range(6):
        a = tau*i/6
        L.beam(cryo, m['silver_seam'],radial(a,1.014,.91),radial(a,1.174,.36),.042)
        L.tube(cryo, m['alloy'],radial(a,1.23,3.25),radial(a,1.23,3.90),.026)

    # One curved sandwich panel, lower photovoltaic skin and upper OSRs.
    shade = L.node('sunshade', (0,-2.01,.22), root)
    reflector = L.pbr('optical_solar_reflectors','c9cdd2',.71,.28)
    radius, half_angle = 2.01, radians(64)

    def on_shade(a, z, offset=0):
        return ((radius+offset)*sin(a), -(radius+offset)*cos(a), z)

    for i in range(16):
        a,b = ((2*j/16-1)*half_angle for j in (i,i+1))
        bottom, split = .24, 3.63
        z0,z1 = (7.49-.74*(abs(t)/half_angle)**2 for t in (a,b))
        shell=[on_shade(a,bottom),on_shade(b,bottom),on_shade(b,z1),on_shade(a,z0)]
        inside=[on_shade(a,bottom,-.028),on_shade(b,bottom,-.028),
                on_shade(b,z1,-.028),on_shade(a,z0,-.028)]
        L.mesh(shade,m['carbon'],shell+inside,[(0,1,2,3),(7,6,5,4),(3,2,6,7),(0,4,5,1)])
        outer=[on_shade(a,bottom+.025,.004),on_shade(b,bottom+.025,.004),
               on_shade(b,split-.018,.004),on_shade(a,split-.018,.004)]
        grid(shade,m,outer,2,22)
        L.mesh(shade,reflector,[on_shade(a,split,.004),on_shade(b,split,.004),
                               on_shade(b,z1-.012,.004),on_shade(a,z0-.012,.004)],[(0,1,2,3)])
        for j in range(1,9):
            v=j/9
            line0,line1=split+(z0-split)*v,split+(z1-split)*v
            L.mesh(shade,m['silver_seam'],[on_shade(a,line0,.006),on_shade(b,line1,.006),
                   on_shade(b,line1+.006,.006),on_shade(a,line0+.006,.006)],[(0,1,2,3)])
        foil=[on_shade(b,bottom,-.033),on_shade(a,bottom,-.033),
              on_shade(a,z0,-.033),on_shade(b,z1,-.033)]
        blanket(shade,m['silver_mli'],foil,2,9,.012,seed=i)
        L.beam(shade,m['alloy'],on_shade(a,z0,-.014),on_shade(b,z1,-.014),.028)
        if i % 4 == 0:
            for z in (.43,2.48,4.61):
                L.beam(shade,m['alloy'],on_shade(a,z,-.032),on_shade(a,z-.11,-.855),.044)
    for a in (-half_angle,half_angle):
        L.beam(shade,m['alloy'],on_shade(a,.24,-.014),on_shade(a,6.75,-.014),.030)

    L.lathe(cryo,m['alloy'],[(.79,4.54),(.70,4.675),(.62,4.797)],40,caps=True)
    for i in range(6):
        a = i*tau/6
        L.beam(cryo,m['dark_alloy'],radial(a,.92,4.53),radial(a,1.07,4.92),.054)
    mirror = L.pbr('aluminized_silicon_carbide','b9bdc2',.86,.19)
    rings = [(1.75*i/12,4.84+.425*(i/12)**2) for i in range(2,13)]
    L.lathe(primary, m['dark_alloy'], [(r,z-.075) for r,z in rings], 64)
    L.lathe(primary, mirror, rings, 64)
    L.lathe(primary, m['alloy'], [(1.75,5.19),(1.75,5.265),(1.735,5.267)],64)
    L.lathe(primary, m['carbon'], [(.218,4.764),(.218,4.846),(.201,4.846),(.201,4.783)],48)
    for i in range(12):
        a = i*tau/12
        L.beam(primary,m['alloy'],radial(a,.34,4.784),radial(a,1.58,5.109),.042)
    secondary = L.node('secondary_mirror', (0,0,6.14), primary)
    L.lathe(secondary,mirror,[(0,6.115),(.105,6.118),(.157,6.146),(.157,6.180),
                             (.126,6.215),(.06,6.2625),(0,6.2625)],48)
    for i in range(3):
        a = tau*i/3 + pi/6
        L.beam(primary,m['dark_alloy'],radial(a,1.43,5.119),radial(a,.11,6.177),.046)
        L.plate(primary,m['alloy'],radial(a,1.43,5.132),(.119,.13,.04),a)

    L.export(L.ASSETS/'library/new_missions/herschel.glb',asset='Herschel flight observatory',
        references=['https://www.esa.int/Science_Exploration/Space_Science/Herschel/Vital_stats',
                    'https://www.esa.int/ESA_Multimedia/Images/2007/09/Herschel_s_solar_array_and_sunshade',
                    'https://www.esa.int/articles/about-us/directorates/science/herschel/herschel-spacecraft-assembly-complete',
                    'https://www.oan.es/hifi/documents/ao/herschel_om.pdf#page=10',
                    'https://courses.edx.org/asset-v1%3ADelftX%2BAEASM1x%2B1T2022%2Btype%40asset%2Bblock/Ariane5_Users-Manual_October2016_Red.pdf#page=208'],
        reference_dimensions_m=dict(observatory_height_approx=7.5, observatory_width_approx=4,
                                   primary_mirror_diameter=3.5, upper_sunshade_height=7.504,
                                   upper_sunshade_circumscribed_diameter=4.03214,
                                   ariane5_upper_usable_diameter=4.48),
        articulation={},
        notes=['Flight state, cryostat cover open and omitted; the fixed side solar array also functions as the sunshade.',
               'Flight envelope retains the original Herschel–Planck stack dimensions and the 3.5 m primary. The cryostat/shade stack is compressed vertically.',
               'Estimated: shade facets and brackets, foil seams, cell pitch, service bay panels, antenna mounts, and mirror support cross sections.'])


def mirror_modules(owner, mats, xy, separation, radius, z, count, gold=False):
    nickel = mats['gold_tape'] if gold else mats['alloy']
    for i in range(7):
        p = xy if i == 0 else radial((i-1)*tau/6, separation, z, xy)[:2]
        L.cylinder(owner,mats['carbon'],radius*.91,z-.19,z-.079,24,p)
        L.lathe(owner,mats['alloy'],[(radius,z-.112),(radius,z),(radius*.918,z),
                                     (radius*.918,z-.108)],24,p)
        for j in range(count):
            r = radius*(.86-.59*j/(count-1))
            h = z-.012-j*.004
            L.lathe(owner,nickel,[(r*.91,h-.106),(r,h)],16,p)
        for a in (pi/2,pi/2+tau/3,pi/2+2*tau/3):
            L.beam(owner,mats['dark_alloy'],radial(a,radius*.15,z-.014,p),
                   radial(a,radius*.91,z-.014,p),radius*.044)


def spektr():
    craft = Exterior('library/new_missions/spektr_rg.glb',
                     ['Spektr_RG','bus','array_0','array_1','hga','instrument_deck'])
    m = palette()
    bus, deck = craft['bus'], craft['instrument_deck']
    L.lathe(bus,m['dark_alloy'],[(.68,0),(.91,.118),(.897,.25),(.906,1.74),(.911,1.91)],
            12,caps=True,smooth=False)
    foil_barrel(bus,m['black_mli'],m['dark_alloy'],[(.92,.20),(.945,.312),(.945,.95),(.945,1.73)])
    for x in (-1,1):
        L.tube(bus,m['alloy'],(x*.875,0,1.848),(x*1.158,0,1.848),.059)
        for y in (-.57,.57):
            nozzle(bus,m,(x*.65,y,.344),(x,y,-.18),1.05)
    for s in (-1,1):
        L.plate(bus,m['white_radiator'],(.39*s,-.888,1.18),(.305,.075,.91))
        for j in range(7):
            L.plate(bus,m['alloy'],(.39*s,-.928,.80+j*.127),(.283,.016,.014))
        L.plate(bus,m['gold_mli'],(.39*s,.875,1.13),(.36,.077,.61))
    for i in range(3):
        L.tube(bus,m['alloy'],(-.56+i*.51,.53,1.76),(-.56+i*.51,.53,2.19),.042)
    L.plate(deck,m['dark_alloy'],(0,.18,1.96),(1.84,1.38,.14))
    for x in (-.83,-.42,.42,.83):
        L.beam(deck,m['alloy'],(x,.18,1.98),(x*.94,.19,2.39),.063)
        L.beam(deck,m['silver_seam'],(x,-.40,1.98),(x*.94,.19,2.39),.036)

    xy=(.51,.245)
    ero=L.node('erosita',(*xy,2.18),deck)
    L.lathe(ero,m['carbon'],[(.54,2.15),(.667,2.39),(.690,3.59),(.725,3.71)],
            8,xy,caps=True,smooth=False)
    foil_barrel(ero,m['black_mli'],m['dark_alloy'],[(.695,2.4),(.719,3.57)],bays=8,xy=xy)
    L.lathe(ero,m['silver_mli'],[(.725,3.59),(.744,3.71),(.75,3.854),(.722,3.854),(.705,3.72)],
            8,xy,smooth=False)
    mirror_modules(ero,m,xy,.433,.202,3.803,6)
    for a in (radians(164),radians(207)):
        x,y = radial(a,.845,3.78,xy)[:2]
        L.beam(ero,m['alloy'],radial(a,.67,3.73,xy),(x,y,3.73),.046)
        L.cylinder(ero,m['ceramic'],.046,3.736,3.95,20,(x,y))
    for i in range(6):
        a=i*tau/6
        L.beam(ero,m['alloy'],radial(a,.54,2.15,xy),radial(a,.65,2.66,xy),.038)

    lid_axis = (1.269,xy[1],3.904)
    cover = L.node('erosita_cover',lid_axis,ero)
    L.lathe(cover,m['carbon'],[(0,3.884),(.717,3.884),(.742,3.902),(.742,3.923),
            (.717,3.94),(0,3.94)],8,(2*lid_axis[0]-xy[0],xy[1]),smooth=False)
    for y in (-.011,.451):
        L.tube(ero,m['alloy'],(1.253,y,3.885),(1.253,y+.033,3.885),.022,12)

    xyart=(-.77,.55)
    art = L.node('art_xc',(*xyart,2.13),deck)
    L.lathe(art,m['carbon'],[(.27,2.06),(.321,2.36),(.324,3.55),(.376,3.60)],
            24,xyart,caps=True)
    foil_barrel(art,m['silver_mli'],m['silver_seam'],[(.357,2.36),(.356,3.56)],bays=8,xy=xyart)
    L.lathe(art,m['dark_alloy'],[(.375,3.585),(.411,3.69),(.412,3.755),(.388,3.755),(.378,3.65)],
            24,xyart)
    mirror_modules(art,m,xyart,.225,.105,3.717,4,gold=True)
    for a in (pi/2,pi*1.18,pi*1.85):
        L.beam(art,m['alloy'],radial(a,.28,2.08,xyart),radial(a,.38,2.50,xyart),.035)

    dish(craft['hga'],m,frame((-.12,-.922,3.385),(0,-1,0)),.37,.112,'dish_black',
         base=.036,feed=.3305,steps=42)
    L.tube(craft['hga'],m['alloy'],(-.072,-.316,3.38),(-.12,-.937,3.385),.036)
    L.beam(deck,m['dark_alloy'],(0,-.296,2.03),(0,-.296,3.325),.068)
    L.cylinder(deck,m['alloy'],.051,3.30,3.335,20,(0,-.296))
    art_values = flat_wings(craft,m,5.2373886,1.6718,3,.32,10)
    art_values['hga'] = dict(axis=motion_axis(craft,'hga',(0,0,1)),deployed_deg=0,
                             tracking_deg=[-12,12])
    art_values['erosita_cover'] = dict(axis=[0,0,-1],deployed_deg=0,closed_deg=-180,
                                      sweep_deg=[-180,0])
    craft.export(asset='Spektr-RG with eROSITA and ART-XC',
        references=['https://www.mpe.mpg.de/455799/instrument',
                    'https://www.mpe.mpg.de/7604815/gallery',
                    'https://www.mpe.mpg.de/~am/public/talks/Merloni_eROSITA_Ringberg_2016_web.pdf'],
        reference_dimensions_m=dict(erosita_actual_diameter_approx=1.9, erosita_actual_height_approx=3.2,
                                   legacy_total_span=10.47478, legacy_height=3.95),
        articulation=art_values,
        notes=['Flight pose with both arrays deployed and the eROSITA cover open. Both co-aligned instruments have seven separate inlets.',
               'Estimated: optical bench proportions within the legacy envelope, open cover angle and hinge system, ART-XC shroud and colors, and antenna/radiator locations and travel.',
               'The concentric shells are sampled for exterior appearance. Flight eROSITA has 54 nested shells per module.'])


if __name__ == '__main__':
    builders = dict(stardust=stardust, stardust_sampling=lambda: stardust(sampling=True),
                    gaia=gaia, herschel=herschel, spektr_rg=spektr)
    requested = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else builders
    stop = L.ASSETS.parents[4] / 'docs/codex/chronicle-models/STOP'
    for name in requested:
        if stop.exists():
            raise SystemExit('STOP present')
        builders[name]()
