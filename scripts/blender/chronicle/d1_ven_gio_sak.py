"""Rebuild the five D1 lander and Halley assets with Blender 5.3 in background mode."""

import sys
from math import cos, pi, radians, sin, tau
from pathlib import Path

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


IK = 'https://iki.cosmos.ru/sites/default/files/publications/2015booklet_iki50.pdf#page=48'
LAV = 'https://www.laspace.ru/ru/press/news/40-let-so-dnya-myagkoy-posadki-ams-venera-13-i-venera-14/'
VEN_CAM = 'https://file.scirp.org/Html/7-4500130_29456.htm'
VEN_PHOTO = 'https://www.laspace.ru/ru/press/news/vzglyad-s-drugoy-planety-40-let-ams-venera-13/'
LUND = 'https://www.scribd.com/document/769915257/Thomas-Lund-Springer-Praxis-Books-Spacecraft-That-Explored-The-Inner-Planets-Venus-and-Mercury-Springer-Praxis-2023'
ESA_GIO = 'https://www.esa.int/esapub/achievements/Sc72s4.pdf#page=12'
ESA_DOSSIER = 'https://archives.esac.esa.int/psa/ftp/GIOTTO/JPA/GIO-C-JPA-4-DDR-HALLEY-MERGE-V1.0/DOCUMENT/GIOTTO.PDF#page=14'
JAXA_SAK = 'https://darts.isas.jaxa.jp/en/missions/sakigake'
JAXA_SUI = 'https://darts.isas.jaxa.jp/en/missions/suisei'
SAK_DRAWING = 'https://jda.jaxa.jp/result.php?id=b68eb8c4a3189e921019554dce0ab25b'
SAK_ESA = 'https://www.esa.int/ESA_Multimedia/Images/2004/01/Sakigake'
UCL = 'https://discovery.ucl.ac.uk/id/eprint/10107353/1/The_interaction_between_a_come.pdf#page=35'


def palette():
    finishes = {
        'alloy': ('b4b5b1', .72, .36), 'steel': ('6b7377', .68, .45),
        'silver_foil': ('c7c8c2', .66, .41), 'graphite': ('26292b', .17, .68),
        'ivory': ('dddcd0', .06, .43), 'glass': ('394d56', .54, .18),
        'gold_foil': ('b98b43', .64, .37), 'copper': ('aa623f', .64, .42),
        'ceramic': ('91816a', .27, .59), 'red': ('8c4034', .32, .63),
        'substrate': ('252a3e', .32, .49), 'busbar': ('898792', .67, .36),
        'cell_a': ('303958', .39, .31), 'cell_b': ('394267', .40, .34),
        'cell_c': ('454d71', .40, .34),
    }
    return {name: L.pbr(name, *params) for name, params in finishes.items()}


def polar(angle, radius, height, tangent=0):
    return Vector((radius*cos(angle)-tangent*sin(angle),
                   radius*sin(angle)+tangent*cos(angle), height))


def radial_box(node, mat, angle, radius, height, size, tangent=0):
    L.plate(node, mat, polar(angle, radius, height, tangent), size, angle)


def hollow_port(node, mat, dark, start, end, radius, steps=16):
    axis = Vector(end) - Vector(start)
    depth = axis.length
    transform = Matrix.Translation(start) @ axis.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    L.lathe(node, mat, [(radius*.9, 0), (radius, depth*.72), (radius, depth),
                         (radius*.73, depth), (radius*.73, depth*.43)], steps,
            transform=transform)
    L.lathe(node, dark, [(radius*.736, depth*.42), (0, depth*.42)], steps,
            transform=transform)


def cable(node, mat, points, radius, sides=6):
    """One continuous tube along an open curve, with a cross-section at each point."""
    points = [Vector(point) for point in points]
    verts = []
    for i, center in enumerate(points):
        axis = (points[min(len(points)-1, i+1)] - points[max(0, i-1)]).normalized()
        u = axis.cross(Vector((0, 0, 1))).normalized()
        v = axis.cross(u)
        verts.extend(center + radius*(u*cos(tau*j/sides)+v*sin(tau*j/sides))
                     for j in range(sides))
    faces = [(i+j, i+(j+1)%sides, i+sides+(j+1)%sides, i+sides+j)
             for i in range(0, len(verts)-sides, sides) for j in range(sides)]
    L.mesh(node, mat, verts, faces, smooth=True)


def foil(node, mat, profile, steps, amplitude, center=(0,0,0)):
    """Offset alternating crease ridges along a tailored thermal blanket."""
    verts = []
    for k, (radius, height) in enumerate(profile):
        for j in range(steps):
            angle = tau*j/steps
            offset = amplitude*(.63*cos(angle*13+k*.95)+.37*sin(angle*23-k*1.71))
            verts.append(Vector(center)+polar(angle, radius+offset, height))
    faces = [(i+j, i+(j+1)%steps, i+steps+(j+1)%steps, i+steps+j)
             for i in range(0, len(verts)-steps, steps) for j in range(steps)]
    L.mesh(node, mat, verts, faces, smooth=True)


def cells(node, m, r, bottom, top, columns, rows, omitted=(), hue=0):
    """Body-mounted cells with open seams, pale conductors and grouped panel breaks."""
    height = (top-bottom)/rows
    step = tau/columns
    colors = [m['cell_a'], m['cell_b'], m['cell_c']]
    for col in range(columns):
        if col in omitted:
            continue
        a = col*step
        half = step*(.41 if col%4 in (0, 3) else .46)
        for row in range(rows):
            z = bottom + (row+.5)*height
            left, right = a-half, a+half
            low, high = z-height*.457, z+height*.457
            quad = [polar(left,r,low), polar(right,r,low), polar(right,r,high), polar(left,r,high)]
            phase = (col*7+row*3+col//4+hue)%11
            L.mesh(node, colors[0 if phase < 5 else 1 if phase < 10 else 2], quad, [(0,1,2,3)])
            # The strip sits on the same flat cell chord, offset outward by 0.25 mm.
            stripe = [quad[0].lerp(quad[1], t) + polar(a,.00025,d)
                      for t,d in ((.08,.001),(.92,.001),(.92,.0025),(.08,.0025))]
            L.mesh(node, m['busbar'], stripe, [(0,1,2,3)])


def reflector(node, mat, rim, origin, rx, ry, depth, angle, back, steps=56):
    """Thin dish shell with an elliptical aperture and a rolled metal edge."""
    world = Matrix.Translation(origin) @ Matrix.Rotation(angle, 4, 'Y')
    elliptic = Matrix.Diagonal((1, ry/rx, 1, 1))
    profile = [(rx*i/8, depth*(i/8)**2) for i in range(9)]
    L.lathe(node, mat, profile, steps, transform=world @ elliptic)
    L.lathe(node, back, [(r,z-.009) for r,z in reversed(profile)], steps, transform=world @ elliptic)
    L.lathe(node, rim, [(rx-.009,depth-.013),(rx+.003,depth-.012),
                       (rx+.003,depth+.004),(rx-.009,depth+.004)], steps, transform=world @ elliptic)
    return world


def dish_feed(node, m, world, height, radius):
    L.tube(node, m['steel'], world @ Vector((0,0,.012)), world @ Vector((0,0,height)), radius*.36, 12)
    L.lathe(node, m['alloy'], [(radius*.56,height*.89),(radius,height),
                               (radius*.70,height+.006),(radius*.51,height*.94)], 16,
            transform=world)


def lander(root_name, newer):
    L.reset()
    m = palette()
    root = L.node(root_name)
    body = L.node('surface_lander', parent=root)
    ring = L.node('impact_ring', parent=body)
    aero = L.node('aerobrake', (0,0,1.37), body)
    antenna = L.node('upper_antenna', (0,0,1.49), body)
    metal, dark, gray = m['alloy'], m['graphite'], m['steel']
    L.lathe(ring, gray if newer else m['ceramic'], [(.828,.029),(.863,0),(.971,0),(.992,.023),(1,.071),
                        (.985,.113),(.954,.142),(.878,.145),(.838,.112),(.828,.077),(.828,.029)], 64)
    L.lathe(ring, metal, [(.976,.109),(.98,.116),(.952,.146),(.875,.149),(.859,.138)], 64)
    for i in range(36):
        a = tau*i/36
        radial_box(ring, dark, a,.989,.066,(.010,.028,.035))
        if newer:
            radial_box(ring, metal, a,.902,.153,(.102,.038,.021))
    for i in range(12):
        a = tau*i/12
        radial_box(ring, gray, a,.899,.153,(.111,.090,.037))
        L.tube(body, metal, polar(a,.908,.17), polar(a,.391,.61), .024, 10)
        if i%2 == 0:
            L.tube(body, gray, polar(a+.14,.846,.162),polar(a,.363,.557),.013,8)
    # Insulated pressure vessel plus visible equatorial seam and lower band.
    hull = [(.20,.31),(.343,.347),(.468,.452),(.523,.581),(.526,.705),
            (.504,.843),(.449,.963),(.372,1.089),(.315,1.203),(.337,1.298),(.353,1.34)]
    L.lathe(body, gray, hull, 48, caps=True)
    foil(body, m['silver_foil'], [(r+.011,z) for r,z in hull[1:]], 72, .010 if newer else .014)
    L.lathe(body, metal, [(.533,.644),(.548,.654),(.548,.676),(.532,.685)], 64)
    for i in range(20):
        a = tau*i/20
        radial_box(body, gray, a,.544,.668,(.012,.019,.015))
    disk_r = 1.02 if newer else 1.05
    L.lathe(aero, gray, [(0,1.318),(.393,1.32),(.964,1.348),(disk_r-.012,1.348),
                        (disk_r,1.369),(disk_r,1.386),(disk_r-.013,1.397)], 72)
    L.lathe(aero, m['ivory'], [(disk_r-.013,1.397),(.66,1.399),(.30,1.400),(0,1.400)], 72)
    for i in range(12):
        a = tau*i/12
        L.beam(aero, metal, polar(a,.422,1.318),polar(a,disk_r-.081,1.352),.027,.019)
        L.beam(aero, metal, polar(a,.407,1.402),polar(a,disk_r-.029,1.400),.005,.003)
    L.lathe(body, metal, [(0,1.398),(.319,1.399),(.336,1.417),(.318,1.481),(.28,1.491)], 48)
    L.lathe(antenna, dark, [(.278,1.447),(.339,1.465),(.358,1.521),(.358,1.914),
                           (.344,1.95),(.320,1.965),(0,1.965)], 64, caps=True)
    for i in range(12):
        a = tau*i/12
        radial_box(antenna, gray, a,.359,1.71,(.014,.027,.434))
    # Thin continuous ribbon, following the helical antenna instead of stacked hoops.
    ribbon = []
    turns, segments = (6.25, 240) if newer else (6.0, 240)
    for i in range(segments+1):
        a = tau*turns*i/segments
        z = 1.521+.427*i/segments
        ribbon.extend([polar(a,.372,z-.017),polar(a,.372,z+.017)])
    faces = [(i,i+2,i+3,i+1) for i in range(0,len(ribbon)-2,2)]
    L.mesh(antenna, metal, ribbon, faces, smooth=True)
    L.lathe(antenna, m['ceramic'], [(.305,1.957),(.330,1.958),(.325,1.968),(.295,1.971)],48)
    pod_xy = (-.169,.102) if not newer else (-.114,.120)
    L.lathe(antenna, metal, [(0,1.961),(.097,1.961),(.094,1.992),
                             (.076,2.010),(.036,2.0193),(0,2.0193)], 24,pod_xy)

    cam_z = .90 if newer else .82
    facing = -pi/3
    for i in (0,1):
        a = facing+i*pi
        camera = L.node(f'camera_{i}', polar(a,.479,cam_z), body)
        hollow_port(camera, metal, m['glass'], polar(a,.429,cam_z+.13),
                    polar(a,.626,cam_z), .105 if newer else .093, 24)
        L.tube(camera, metal, polar(a,.474,cam_z+.088),polar(a,.581,cam_z+.016),.106,20)
        # Light calibration target visible near the bottom of the camera's field.
        radial_box(body, m['ivory'], a,.788,.172,(.12,.24,.025))
        for j in range(4):
            radial_box(body, (gray,m['ceramic'],dark,metal)[j], a,.788,.187,
                       (.112,.049,.007), (j-1.5)*.053)
    for i,a in enumerate((-.14,.76,2.12,3.55,4.16)):
        radial_box(body, gray, a,.728,.216,(.160,.135,.088))
        radial_box(body, m['ceramic'] if i==3 else metal, a,.727,.272,(.126,.117,.049))
        L.tube(body,gray,polar(a,.727,.283),polar(a,.576,.465),.015)
    cable(body,m['steel'],[polar(-.82+.12*i,.546+.011*i,.64-.02*i) for i in range(17)],.019)

    motion = {}
    if newer:
        group = L.node('sample_arm', parent=body)
        drill = L.node('drill_slide', (1.097,0,.119), group)
        L.beam(group, metal, (.60,.078,.498),(1.096,.078,.400),.052)
        L.beam(group, gray, (.770,.078,.216),(1.096,.078,.404),.039)
        L.plate(group, gray, (1.144,.118,.426),(.191,.146,.095))
        xy = (1.097,0)
        L.lathe(group,metal,[(.031,.320),(.053,.320),(.057,.377),(.054,.435),
                           (.031,.435),(.031,.320)],20,xy)
        L.cylinder(drill,gray,.024,.141,.427,16,xy)
        L.lathe(drill,metal,[(0,.119),(.025,.131),(.032,.174),(.031,.221),
                           (.023,.247)],20,xy)
        cable(drill,m['ceramic'],[(xy[0]+.032*cos(tau*i/14),.032*sin(tau*i/14),
                                    .145+.085*i/56) for i in range(57)],.0035)
        motion['drill_slide'] = dict(axis=[0,-1,0], rest_m=0, travel_m=[0,.119])

    name = 'venera_13' if newer else 'venera_9_lander'
    L.export(L.ASSETS/f'library/new_missions/{name}.glb',
             asset=f'{root_name} surface configuration', model=root_name,
             references=[IK,LAV,VEN_CAM,VEN_PHOTO] if newer else [IK,LUND,VEN_CAM],
             reference_dimensions_m=dict(landing_ring_diameter=2, overall_height_approx=2.0193,
                                         aerobrake_diameter=disk_r*2, camera_window_height=cam_z),
             articulation=motion,
             notes=['Ground contact: glTF y=0 at impact ring. Fixed aerodynamic brake and helical antenna. Camera caps have already separated.',
                    '추정: 착륙 고리 지름과 전고는 기존 파일 기준. 지주 간격, 둥근 압력용기의 외부 단열재 주름, 실링과 하부 계기 세부는 근사.',
                    '추정: 베네라 13 제동판 지름, 고리 톱니 개수, 샘플러 외함 색·정확한 방위, 드릴 이동거리. 베네라 9는 첨부 모형의 색과 실루엣을 사용.'])


def giotto():
    L.reset()
    m = palette()
    root = L.node('Giotto')
    bus = L.node('bus', parent=root)
    hga = L.node('hga', (0,0,1.28), root)
    support = L.node('antenna_tripod', (0,0,1.47), bus)
    shield = L.node('dust_shield', parent=bus)
    metal, dark, gray = m['alloy'],m['graphite'],m['steel']
    r = .9335
    L.cylinder(shield, m['ivory'], r,0,.0011,96)
    L.lathe(shield, m['ivory'], [(.917,.0011),(.932,.0011),(.932,.022),(.910,.027)], 64)
    L.cylinder(shield, m['ceramic'], .918,.2311,.2456,96)
    L.cylinder(bus, gray, .906,.26,.306,64)
    L.cylinder(bus, dark, .647,.293,.693,64)
    for i in range(12):
        a = tau*i/12
        L.tube(shield,metal,polar(a,.830,.019),polar(a,.830,.232),.019)
        radial_box(bus, gray, a,.763,.455,(.267,.195,.266), .036)
        radial_box(bus, dark, a,.903,.457,(.022,.157,.212), .035)
        L.tube(bus, metal,polar(a,.841,.301,-.088),polar(a,.841,.638,-.088),.014)
        if i%3 == 0:
            hollow_port(bus,metal,dark,polar(a,.878,.486),polar(a,1.058,.486),.073)
        elif i%3 == 2:
            foil(bus,m['gold_foil'],[(.045,-.098),(.079,-.065),(.094,-.025),(.093,.019),
                                    (.071,.058),(.032,.081)],20,.008,polar(a,.851,.491,-.053))
        else:
            radial_box(bus,m['red'] if i%4==1 else metal,a,.923,.442,(.047,.088,.102),-.056)
    L.cylinder(bus,m['substrate'],.925,.632,1.437,96)
    cells(bus,m,.930,.677,1.409,96,10)
    for z in (.647,.678,1.414,1.442):
        L.lathe(bus,gray,[(.925,z-.008),(r,z-.006),(r,z+.006),(.925,z+.008)],96)
    L.cylinder(bus,m['ivory'],.916,1.444,1.466,72)
    foil(bus,m['gold_foil'],[(.50,1.465),(.483,1.493),(.389,1.512),(.286,1.514),(.16,1.510)],64,.011)
    for i in range(4):
        a = (i+.5)*tau/4
        radial_box(bus,gray,a,.62,1.493,(.22,.206,.057))
        radial_box(bus,m['silver_foil'],a,.62,1.530,(.173,.177,.022))
    # Above the dish's widest sweep the hollow carbon-fibre tripod turns in to its apex.
    for i in range(3):
        a = -.23+i*tau/3
        points = [polar(a,.824,1.452),polar(a,.903,1.629),polar(a,.853,2.05),
                  polar(a,.760,2.351),polar(a,.620,2.505),polar(a,.513,2.611),
                  polar(a,.262,2.728),polar(a,.082,2.763)]
        radial_box(bus,metal,a,.824,1.463,(.160,.135,.021))
        for p,q in zip(points,points[1:]):
            L.beam(support,dark,p,q,.064,.045)
        for p in points[1:-1]:
            L.plate(support,gray,p,(.058,.054,.046),a)
    L.cylinder(support, metal,.081,2.744,2.786,24)
    L.lathe(support,m['ivory'],[(0,2.787),(.045,2.788),(.045,2.820),(.031,2.848),(0,2.848)],24)
    mag = L.node('magnetometer', (0,0,2.76), support)
    L.plate(mag,gray,(.116,0,2.771),(.069,.047,.046))
    L.cylinder(bus, gray,.107,1.471,1.649,32)
    L.cylinder(hga, metal,.072,1.652,1.956,24)
    origin = (0,0,1.976)
    dish = reflector(hga,m['ivory'],metal,origin,.735,.735,.127,radians(-44.3),m['ivory'])
    dish_feed(hga,m,dish,.239,.044)
    L.export(L.ASSETS/'library/early_missions/giotto.glb', asset='Giotto, Halley flyby',
             model='Giotto', references=[ESA_GIO,ESA_DOSSIER],
             reference_dimensions_m=dict(bus_diameter=1.867,overall_height=2.848,hga_effective_diameter=1.47,
                                         shield_spacing=.23,front_shield_aluminium_thickness=.001),
             articulation=dict(hga=dict(axis=[0,1,0], tracking_deg=[0,360], rest_deg=0, cant_deg=44.3)),
             notes=['Flight state with cylindrical solar sleeve installed and kick-motor shield closed. The white front sheet and the Kevlar rear sheet are separate. The HGA is canted 44.3 deg and despun in azimuth.',
                    '추정: 삼각 지지대의 꺾이는 위치 및 단면, 은색·금색 단열재 배치, 계기 베이와 센서의 정확한 방위, 태양전지 셀 수 및 반사면 곡률. 갈라진 노즐 실드와 배선은 단순화.'])


def japanese(root_name, is_sak):
    L.reset()
    m = palette()
    root = L.node(root_name)
    bus = L.node('bus', parent=root)
    hga = L.node('hga', (0,0,.8), root)
    dark, gray, gold, metal = m['graphite'],m['steel'],m['gold_foil'],m['alloy']
    for key, color in zip(('cell_a','cell_b','cell_c'),('252936','292e40','34384a')):
        m[key] = L.pbr(f'{key}_silicon',color,.38,.36)
    L.cylinder(bus,dark,.694,.056,.661,96)
    for z in (.056,.646):
        L.lathe(bus,metal,[(.665,z-.022),(.698,z-.015),(.70,z+.005),(.690,z+.020),(.660,z+.023)],96)
    panel_cutouts = (0,1,2,3,4,39,40,41) if is_sak else (11,12,13,17,18,67)
    cells(bus,m,.698,.080,.626,80,9,omitted=panel_cutouts,hue=1 if is_sak else 3)
    L.cylinder(bus,gray,.674,.627,.700,72)
    L.cylinder(bus,gray,.671,.019,.100,72)
    for i in range(16):
        a = tau*i/16
        radial_box(bus,metal,a,.683,.661,(.017,.026,.024))
        radial_box(bus,gray,a,.675,.064,(.023,.028,.026))
    collar = [(0,0),(.272,0),(.272,.020),(.471,.020),(.496,.035),(.496,.049)]
    L.lathe(bus,metal,collar,48)
    foil(bus,gold,[(.647,.704),(.632,.719),(.573,.725),(.504,.715),(.428,.731),
                   (.365,.721),(.287,.734),(.213,.718),(.116,.716)],72,.016)
    for i in range(4):
        a = pi/4+i*tau/4
        hollow_port(bus,metal,dark,polar(a,.560,.086),polar(a,.691,.116),.034,12)
        radial_box(bus,gold,a,.478,.755,(.164,.15,.065))
        radial_box(bus,gray,a,.475,.789,(.154,.130,.018))
    low = L.node('low_gain_antenna', (0,0,.703), bus)
    L.cylinder(low,gray,.051,.704,.794,16)
    L.cylinder(hga,metal,.046,.799,.905,20)
    center_z = .925 if is_sak else .947
    if is_sak:
        # The mesh reflector is explicit lightweight geometry. Its seams remain open.
        frame = Matrix.Translation((0,0,center_z)) @ Matrix.Rotation(radians(-12),4,'Y')
        rx,ry,depth = .40,.337,.077
        def mesh_point(r, a):
            return frame @ Vector((rx*r*cos(a),ry*r*sin(a),depth*r*r))
        wire = m['copper']
        for i in range(10):
            r = (i+1)/10
            detail = 40 if i>=5 else 24
            points = [mesh_point(r,tau*j/detail) for j in range(detail+1)]
            cable(hga,wire,points,.0045 if i==9 else .0025,5)
        for i in range(24):
            cable(hga,wire,[mesh_point(k/8,i*tau/24+k*.038) for k in range(9)],.002,5)
        dish_feed(hga,m,frame,.125,.034)
    else:
        frame = reflector(hga,m['ivory'],metal,(0,0,center_z),.40,.32,.087,radians(-13),m['silver_foil'],48)
        dish_feed(hga,m,frame,.146,.035)

    motion = {'hga':dict(axis=[0,1,0], tracking_deg=[0,360],rest_deg=0)}
    if is_sak:
        sow = L.node('solar_wind_cup', (.647,.071,.391), bus)
        facing = .13
        hollow_port(sow,metal,dark,polar(facing,.646,.39),polar(facing,.785,.39),.104,24)
        hollow_port(sow,gray,gold,polar(facing,.724,.39),polar(facing,.774,.39),.063,20)
        boom = L.node('instrument_boom', (-.7124,0,.3744), root)
        radial_box(bus,metal,pi,.688,.374,(.045,.092,.109))
        sleeve_world = Matrix.Translation((-.7124,0,.3744)) @ Matrix.Rotation(-pi/2,4,'Y')
        L.lathe(boom,gray,[(.015,0),(.021,0),(.021,.6766),(.015,.6766),(.015,0)],
                12,transform=sleeve_world)
        mid = L.node('boom_extension', (-1.365,0,.3744), boom)
        tip = L.node('boom_tip', (-2.0224,0,.3744), mid)
        sleeve_world = Matrix.Translation((-1.365,0,.3744)) @ Matrix.Rotation(-pi/2,4,'Y')
        L.lathe(mid,metal,[(.0085,0),(.012,0),(.012,.675),(.0085,.675),(.0085,0)],
                12,transform=sleeve_world)
        L.tube(tip,gray,(-2.0224,0,.3744),(-2.6684,0,.3744),.006,8)
        L.plate(tip,dark,(-2.6894,0,.3744),(.046,.044,.042))
        motion['boom_extension'] = dict(axis=[1,0,0], deployed_m=0, retracted_m=.64)
        motion['boom_tip'] = dict(axis=[1,0,0], deployed_m=0, retracted_m=.62)
        for i,a in enumerate((pi/2,3*pi/2)):
            pwp = L.node(f'plasma_wave_antenna_{i}', polar(a,.688,.314),bus)
            radial_box(bus,gray,a,.692,.314,(.037,.077,.082))
            L.tube(pwp,metal,polar(a,.715,.314),polar(a,1.507,.314),.0032,8)
            L.tube(pwp,gray,polar(a,.716,.314),polar(a,.786,.314),.013,10)
    else:
        deck = L.node('instrument_deck', (0,0,.97),root)
        uvi = L.node('ultraviolet_imager', (.296,-.444,.805),deck)
        a = -pi/3
        radial_box(uvi,metal,a,.508,.768,(.236,.232,.128))
        radial_box(uvi,m['ivory'],a,.514,.851,(.236,.226,.038))
        hollow_port(uvi,gray,m['glass'],polar(a,.527,.798),polar(a,.771,.816),.095,28)
        for i in range(2):
            a = 1.03+i*.55
            esp = L.node(f'particle_analyzer_{i}', polar(a,.660,.345+.18*i),deck)
            radial_box(esp,gray,a,.673,.345+.18*i,(.119,.184,.10))
            radial_box(esp,dark,a,.738,.345+.18*i,(.018,.132,.045))
            for j in range(3):
                radial_box(esp,metal,a,.739,.345+.18*i+.013*(j-1),(.015,.139,.004))
    name = root_name.lower()
    L.export(L.ASSETS/f'library/new_missions/{name}.glb',asset=f'{root_name}, Halley cruise',
             model=root_name,references=[JAXA_SAK,SAK_DRAWING,SAK_ESA,UCL] if is_sak else
                 [JAXA_SUI, 'https://www.isas.jaxa.jp/missions/spacecraft/past/suisei.html',SAK_DRAWING,UCL],
             reference_dimensions_m=dict(bus_diameter=1.40,bus_height=.70,hga_major_diameter=.80,
                                         **({'magnetometer_boom_length':2.0} if is_sak else {})),
             articulation=motion,
             notes=['Panels follow the spin-stabilized cylinder and are static. The export is the cruise configuration.',
                    '추정: 셀 수와 밝기, 금색 단열재 위치와 접힌 모양, 데크·바닥의 배선/배관 및 안테나 방위, 접시 각도·단축 길이·피드 치수.',
                    '추정: 파동 안테나의 길이, IMF 붐의 텔레스코픽 형상과 수납 이동거리, SOW 외장과 접시 세부.' if is_sak else
                    '추정: UVI 배플, ESP 두 센서의 외장·방위와 안테나 표면 마감. UVI는 단일 광학계로 표현.'])


if __name__ == '__main__':
    models = {'venera_9_lander': (lander, ('Venera_9_Lander',False)),
              'venera_13': (lander, ('Venera_13',True)),
              'giotto': (giotto, ()),
              'sakigake': (japanese, ('Sakigake',True)),
              'suisei': (japanese, ('Suisei',False))}
    selected = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    stop = Path(__file__).resolve().parents[3]/'docs/codex/chronicle-models/STOP'
    for name in selected or models:
        if stop.exists():
            raise SystemExit('Chronicle STOP is present')
        build, args = models[name]
        build(*args)
