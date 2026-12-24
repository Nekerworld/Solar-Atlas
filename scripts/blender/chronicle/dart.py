"""DART cruise spacecraft with deployed roll-out solar arrays."""
import sys
from pathlib import Path
from math import pi, cos, sin, tau

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L
from _lib import mesh, plate, lathe, cylinder, tube, beam, node
from mathutils import Quaternion
from hayabusa import (materials, bus_blankets, foil, aperture, oriented_lathe,
                      radiator, hinge_node, solar_cells, restore_rotations)


def rosa(root,bus,m):
    rotations=[]
    half_width=1.20
    for i,s in enumerate((-1,1)):
        px,z=.6016,.7
        wing,q=hinge_node(root,i,(s*px,0,z))
        rotations.append((wing,q))
        near=.92
        far=9.107825
        tube(bus,m["steel"],(s*.58,0,z),(s*.79,0,z),.072,20)
        tube(wing,m["silver"],(s*.80,0,z),(s*near,0,z),.06,16)
        # ROSA's flexible photovoltaic blanket is supported by two rollable
        # composite edge booms with root and tip spreaders.
        plate(wing,m["black"],(s*(near+far-.10)/2,0,z),(far-.10-near,2*half_width,.012))
        solar_cells(wing,m,s*(near+.035),s*(far-.135),z+.007,
                    2*half_width-.10,60,8,black=True)
        for y in (-half_width,half_width):
            tube(wing,m["black"],(s*near,y,z-.016),(s*(far-.03),y,z-.016),.026,12)
            beam(wing,m["grid"],(s*near,y*.982,z+.016),(s*(far-.06),y*.982,z+.016),.009)
            beam(wing,m["steel"],(s*.81,0,z),(s*(near+.05),y,z),.032)
        for x,r in ((near,.082),(far-.075,.075)):
            # Retained cylindrical roll core and exposed silver end fittings.
            oriented_lathe(wing,m["black"],(s*x,-half_width,z),(0,1,0),[(r,0),(r,2*half_width)],28,True)
            for y in (-half_width,half_width):
                oriented_lathe(wing,m["silver"],(s*x,y,z),(0,1,0),[(r*.90,-.018),(r*.90,.018)],20,True)
            for y in (-.75,-.25,.25,.75):
                oriented_lathe(wing,m["grid"],(s*x,y,z),(0,1,0),[(r+.001,-.010),(r+.001,.010)],20)
        # A few non-cell strips and seam conductors on the continuous blanket.
        for j in range(1,9):
            x=near+(far-near-.1)*j/9
            plate(wing,m["grid"],(s*x,0,z+.008),(.010,2*half_width-.05,.004))
    return rotations


def build():
    L.reset()
    m=materials()
    root=node("DART")
    bus=node("bus",parent=root)
    bus_blankets(bus,m,.64,.60,1.25,dark_faces=(1,))
    # White thermal-control panels interrupt the gold insulation.
    radiator(bus,m,-.36,-.636,.63,.43,1.08,-1)
    radiator(bus,m,.33,.638,.88,.48,.59,1)
    plate(bus,m["white"],(.64,-.33,.90),(.035,.35,.59))
    plate(bus,m["white"],(-.64,.30,.95),(.035,.44,.49))
    for z in (.09,1.19):
        for x in (-.62,.62):
            beam(bus,m["silver"],(x,-.58,z),(x,.58,z),.04)
        for y in (-.58,.58):
            beam(bus,m["silver"],(-.62,y,z),(.62,y,z),.04)
    # Exposed avionics rack and wiring on the dark equipment face.
    for z in (.28,.61,.99):
        plate(bus,m["steel"],(-.25,.635,z),(.49,.075,.19))
        plate(bus,m["black"],(-.25,.679,z),(.42,.023,.14))
        for x in (-.47,-.04):
            beam(bus,m["silver"],(x,.70,z-.083),(x,.70,z+.083),.016)
    for x in (-.53,.02):
        beam(bus,m["silver"],(x,.657,.13),(x,.657,1.14),.022)
    for side in (-1,1):
        points=[(side*.50,-.634,.20),(side*.48,-.68,.33),(side*.39,-.70,.45),
                (side*.40,-.69,.56),(side*.52,-.64,.65)]
        for a,b in zip(points,points[1:]):
            tube(bus,m["white"],a,b,.012,8)
    # Launch-adapter ring on the lower face.
    lathe(bus,m["silver"],[(.45,0),(.55,0),(.55,.055),(.51,.085),
                            (.46,.085),(.46,.018),(.45,0)],64)
    for i in range(24):
        a=i*tau/24
        cylinder(bus,m["steel"],.011,.001,.019,10,(.515*cos(a),.515*sin(a)))
    # NEXT-C propulsion aperture on the aft face and nearby thruster hardware.
    next_c=node("next_c",(.10,.60,.39),bus)
    aperture(next_c,m,(.10,.62,.39),(0,1,0),.19,.115)
    for x in (-.48,.48):
        for z in (.15,1.10):
            oriented_lathe(bus,m["steel"],(x,.61,z),(0,1,.25 if z>1 else -.25),
                           [(.032,0),(.045,.028),(.055,.10),(.038,.10),(.022,.03)],18)
    # DRACO has a deep optical tube and a dark circular entrance, on the target-facing deck.
    draco=node("draco",(-.32,-.38,1.25),bus)
    cylinder(draco,m["silver"],.18,1.25,1.34,32,(-.32,-.38))
    cylinder(draco,m["white"],.155,1.34,1.61,40,(-.32,-.38))
    for z in (1.35,1.58):
        lathe(draco,m["steel"],[(.163,z),(.168,z+.024),(.163,z+.036)],32,(-.32,-.38))
    aperture(draco,m,(-.32,-.38,1.60),(0,0,1),.143,.08)
    # Cylindrical top-hat cover and support deck seen in the assembly image.
    cylinder(bus,m["white"],.28,1.26,1.68,48,(.22,.21))
    for z in (1.27,1.64):
        cylinder(bus,m["silver"],.292,z,z+.035,48,(.22,.21))
    lathe(bus,m["gold"],[(.29,1.68),(.275,1.71),(0,1.71)],48,(.22,.21),True)
    # Flat radio-line-slot array on the forward face; retain the old HGA frame.
    hga=node("hga",(0,0,1.33),root)
    at=(.30,-.672,.80)
    oriented_lathe(hga,m["silver"],at,(0,-1,0),[(.22,0),(.24,.025),(.24,.044)],48,True)
    oriented_lathe(hga,m["white"],at,(0,-1,0),[(.225,.044),(.225,.051)],48,True)
    for r in (.048,.089,.13,.172,.205):
        for i in range(12):
            a=i*tau/12
            p=(at[0]+r*cos(a),at[1]-.053,at[2]+r*sin(a))
            beam(hga,m["grid"],(p[0]-.008*sin(a),p[1],p[2]+.008*cos(a)),
                 (p[0]+.008*sin(a),p[1],p[2]-.008*cos(a)),.004)
    # LICIACube deployment enclosure, silver rails and dark door.
    deployer=node("liciacube_deployer",(.34,-.64,.25),bus)
    plate(deployer,m["gold"],(.34,-.72,.25),(.31,.23,.40))
    plate(deployer,m["black"],(.34,-.846,.25),(.27,.025,.36))
    for x in (.19,.49):
        beam(deployer,m["silver"],(x,-.846,.055),(x,-.846,.445),.024)
    for z in (.05,.45):
        beam(deployer,m["silver"],(.19,-.846,z),(.49,-.846,z),.024)
    for s in (-1,1):
        tube(bus,m["silver"],(s*.57,-.48,1.18),(s*.77,-.62,1.44),.012,12)
    rotations=rosa(root,bus,m)
    rotations.append((hga,Quaternion((0,0,0,-1))))
    restore_rotations(rotations)
    path=L.ASSETS/"library/early_missions/dart.glb"
    L.export(path,asset="DART cruise spacecraft, deployed ROSA",
             references=["https://assets.science.nasa.gov/content/dam/science/cds/researchers/nac/pac/2021/06-PDCO-L.Johnson_Tagged.pdf",
                         "https://www.nasa.gov/wp-content/uploads/2023/11/02-adams-dart-scarf-230323.pdf",
                         "https://www.nasa.gov/science-research/planetary-science/dart-gets-its-cubesat-companion-its-last-major-piece/",
                         "https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument_host%3Aspacecraft.dart&version=1.2"],
             reference_dimensions_m=dict(bus=[1.28,1.20,1.25],deployed_span=18.21565,rosa_blanket_width=2.4),
             articulation={f"array_{i}":dict(axis=[0,1,0],tracking_deg=[-180,180],deployed_deg=0,
                                            deployment="ROLLED blanket represented in deployed configuration") for i in range(2)},
             notes=["Original bus base, root, array pivots and HGA pivot retained. Flat RLSA is fixed. DRACO, NEXT-C and LICIACube deployer are separate semantic nodes.",
                    "Reference photos establish dark composite rolled blankets, white radiators, gold MLI, metallic mounting ring. NASA and PDS establish subsystem identities and dimensions. Array chord corrected to 2.4 m; span retained.",
                    "Estimated: exact DRACO barrel and cover shape, top-hat finish, RLSA face slots, LICIACube enclosure position/details, thruster pattern, radiator borders, blanket seam and cell pitch. ROSA tip/root cores shown deployed; continuous roll-up deformation is not animated."])
    return path


if __name__ == "__main__":
    build()
