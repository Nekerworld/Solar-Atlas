"""BepiColombo cruise stack, with legacy display dimensions and pivots."""
import sys
from pathlib import Path
from math import cos, sin, pi, tau

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mathutils import Matrix,Vector
import _lib as L
from _d2_spacecraft import Exterior, palette, wrapped_box, wing, dish, ion_engine, blanket

craft = Exterior("library/new_missions/bepicolombo.glb",
                 ("BepiColombo","mtm","array_0","array_1","mpo","array_0.001","mio","mpo_hga"))
m=palette()
root,mtm,mpo,mio = (craft[k] for k in ("BepiColombo","mtm","mpo","mio"))

# MTM: silver flight blankets, dark openings around four electric thrusters,
# exposed metallic mounting ring and five rigid panels per wing.
wrapped_box(mtm,m,(0,0,.665),(2.00,1.94,.89),'silver_mli','silver_seam')
L.plate(mtm,m['dark_alloy'],(0,0,.225),(1.98,1.96,.06))
L.plate(mtm,m['alloy'],(0,0,1.112),(2.02,2.00,.036))
for x in (-.53,.53):
    for y in (-.48,.48):
        f=Matrix.Translation((x,y,.205))@Matrix.Rotation(pi,4,'X')
        ion_engine(mtm,m,f,.175,.205)
        L.cylinder(mtm,m['alloy'],.20,.195,.24,24,(x,y))
for x in (-.975,.975):
    for y in (-.935,.935):
        L.plate(mtm,m['alloy'],(x,y,.66),(.065,.065,.87))
for y in (-.98,.98):
    for z in (.35,.97):
        L.plate(mtm,m['silver_seam'],(0,y,z),(1.89,.018,.035))
for x in (-.78,.78):
    L.plate(mtm,m['dark_alloy'],(x,-.99,.83),(.22,.026,.23))
    L.plate(mtm,m['white_radiator'],(x,-1.004,.83),(.185,.012,.18))
for sign,name in ((-1,"array_0"),(1,"array_1")):
    L.tube(mtm,m['alloy'],(sign*.99,0,.61),(sign*1.065,0,.61),.08,16)
    wing(craft[name],m,craft.frame(name),5.822,1.10,5,root_gap=.22,rows=12,cols=8)

# MPO: separate silver MLI-wrapped octagonal stack interface, black equipment
# apertures, radiator fins, and its own independently driven wing.
wrapped_box(mpo,m,(0,0,1.72),(2.02,1.66,1.14),'silver_mli','silver_seam',seed=9)
L.plate(mpo,m['alloy'],(0,0,1.15),(2.05,1.70,.04))
L.plate(mpo,m['alloy'],(0,0,2.282),(2.04,1.70,.056))
L.plate(mpo,m['white_radiator'],(.13,.855,1.74),(1.59,.045,.99))
for i in range(13):
    L.plate(mpo,m['alloy'],(-.62+i*.12,.888,1.74),(.036,.038,.94))
for x in (-.76,.74):
    L.plate(mpo,m['dark_alloy'],(x,-.848,1.47),(.27,.026,.30))
    L.plate(mpo,m['alloy'],(x,-.867,1.47),(.19,.016,.22))
for x in (-.73,.69):
    L.plate(mpo,m['silver_seam'],(x,-.852,1.95),(.24,.035,.19))
    L.plate(mpo,m['carbon'],(x,-.874,1.95),(.145,.013,.12))
L.tube(mpo,m['alloy'],(-1.0,0,1.74),(-1.065,0,1.74),.082,16)
wing(craft["array_0.001"],m,craft.frame("array_0.001"),5.272,1.02,3,root_gap=.23,rows=17,cols=8)

# The sunshield is a detachable hollow octagonal enclosure. Mio is visible
# through its open top and remains separately removable along the stack axis.
mosif=L.node("mosif",(0,0,2.31),root)
L.lathe(mosif,m['alloy'],[(.81,2.31),(.96,2.33),(.96,2.38),(.89,2.38),
                         (.89,2.355),(.81,2.355)],8)
L.lathe(mosif,m['black_mli'],[(.895,2.38),(.895,3.405)],8,smooth=False)
for i in range(8):
    a,b=i*tau/8,(i+1)*tau/8
    p=(.953*cos(a),.953*sin(a)); q=(.953*cos(b),.953*sin(b))
    blanket(mosif,m['silver_mli'],[(*p,2.38),(*q,2.38),(*q,3.405),(*p,3.405)],6,10,.019,21+i)
    L.beam(mosif,m['silver_seam'],(*p,2.38),(*p,3.41),.014)
L.lathe(mosif,m['alloy'],[(.895,3.405),(.961,3.405),(.961,3.43),(.895,3.43),(.895,3.405)],8)
L.cylinder(mio,m['gold_mli'],.855,2.38,3.34,8)
for i in range(8):
    a,b=i*tau/8,(i+1)*tau/8
    p=(.861*cos(a),.861*sin(a)); q=(.861*cos(b),.861*sin(b))
    for j in range(6):
        low=2.44+j*.135
        L.mesh(mio,m['cell_dark'],[(*p,low),(*q,low),(*q,low+.115),(*p,low+.115)],[(0,1,2,3)])
L.cylinder(mio,m['alloy'],.84,3.34,3.37,8)
L.cylinder(mio,m['dark_alloy'],.32,3.37,3.405,24)
L.cylinder(mio,m['silver_mli'],.27,3.405,3.43,24)

# Side-mounted MPO antenna. Its existing pivot is intentionally kept on root
# because the application extracts it separately when displaying MPO alone.
hga=craft["mpo_hga"]
dish(hga,m,craft.frame("mpo_hga"),.56,.123,'white_radiator',base=.115,feed=.345)
L.tube(mpo,m['alloy'],(0,-.81,2.11),(0,-.889,2.11),.066,20)

motion={name:dict(axis=[0,1,0],deployed_deg=0,min_deg=-180,max_deg=180)
        for name in ("array_0","array_1","array_0.001")}
motion["mpo_hga"]=dict(axis=[0,0,-1],deployed_deg=0,min_deg=-10,max_deg=10)
motion.update({name:dict(axis=[0,direction,0],action="separate")
               for name,direction in (("mtm",-1),("mio",1),("mosif",1),("mpo",1))})
craft.export(asset="BepiColombo", references=[
    "https://www.esa.int/cs/articles/about-us/directorates/science/bepicolombo/bepicolombo-factsheet",
    "https://www.esa.int/ESA_Multimedia/Images/2017/06/Mercury_Transfer_Module_solar_wing_deployment",
    "https://www.esa.int/ESA_Multimedia/Images/2018/03/BepiColombo_cruise_configuration2",
    "https://www.esa.int/media/bepicolombo-exploded-view",
    "https://www.esa.int/articles/about-us/directorates/operations/end-of-the-blue-glow-bepicolombo-turns-off-solar-electric-propulsion-for-mercury-arrival"],
    reference_dimensions_m=dict(legacy_span=13.764,legacy_height=3.430017,
                                actual_cruise_span=30,actual_stack=[3.9,6.3,3.6],
                                actual_mpo_wing=7.5,actual_mtm_wing=15),
    articulation=motion,notes="Cruise configuration. Legacy dimensions and transforms preserved; actual ESA stack and wing sizes differ. "
    "Provided photographs establish silver insulation and dark segmented cells. Unseen MLI folds, radiator fin layout, "
    "Mio equipment, shield wall thickness, thruster mounting, and antenna feed/range are approximations. "
    "Panel segments and short yokes simplified. Detach MTM downward; remove Mio upward before translating MOSIF upward. "
    "MPO extraction includes separately rooted mpo_hga.")
