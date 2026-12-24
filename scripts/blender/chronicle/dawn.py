"""Dawn in flight, with black HGA, radiator decks and three ion engines."""
import sys
from pathlib import Path
from math import pi
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mathutils import Matrix
import _lib as L
from _d2_spacecraft import Exterior, palette, wrapped_box, wing, dish, ion_engine

craft=Exterior("library/delta_ii/dawn.glb",("dawn","bus","array_0","array_1","hga"))
m=palette()
root,bus=craft["dawn"],craft["bus"]

# Carbon composite spacecraft, gold patches low on the bus, white radiators
# with segmented equipment covers and exposed structural fasteners.
wrapped_box(bus,m,(0,0,1.02),(1.40,1.22,1.53),'black_mli','dark_alloy',seed=33)
L.plate(bus,m['alloy'],(0,0,.245),(1.52,1.24,.09))
L.plate(bus,m['alloy'],(0,0,1.80),(1.56,1.24,.08))
for x in (-.745,.745):
    for y in (-.58,.58):
        L.plate(bus,m['alloy'],(x,y,1.02),(.15,.09,1.48))
for y in (-.631,.631):
    for row,z in enumerate((.67,.99,1.31,1.63)):
        L.plate(bus,m['white_radiator'],(0,y,z),(1.29,.029,.29))
        for x in (-.52,-.15,.22,.55):
            L.plate(bus,m['dark_alloy'],(x,y*1.028,z-.11),(.035,.015,.026))
        if row in (0,2):
            L.plate(bus,m['alloy'],(.44,y*1.036,z+.022),(.21,.018,.075))
    L.plate(bus,m['gold_mli'],(0,y,.43),(1.20,.045,.15))
for sign,name in ((-1,"array_0"),(1,"array_1")):
    # The old pivot sits slightly inside the original body envelope. A
    # recessed drive bay leaves the rotating shaft outside the radiator.
    L.tube(bus,m['alloy'],(sign*.675,0,.9856),(sign*.781,0,.9856),.102,24)
    L.plate(bus,m['white_radiator'],(sign*.711,0,1.46),(.023,1.08,.53))
    L.plate(bus,m['dark_alloy'],(sign*.715,.25,.65),(.035,.39,.38))
    wing(craft[name],m,craft.frame(name),9.105,1.075,5,root_gap=.49,rows=18,cols=9)

# Three NSTAR thrusters. Mounting platform stays above the pivot plane so
# the nested gimballed nozzles have clearance all around their mouths.
motion={}
for i,(x,y) in enumerate(((-.39,-.29),(.39,-.29),(0,.36))):
    pivot=(x,y,.205)
    engine=L.node(f"ion_engine_{i}",pivot,bus)
    L.cylinder(bus,m['alloy'],.165,.205,.252,24,(x,y))
    ion_engine(engine,m,Matrix.Translation(pivot)@Matrix.Rotation(pi,4,'X'),.145,.205)
    motion[engine.name]=dict(axis=[1,0,0],min_deg=-8,max_deg=8,deployed_deg=0)

# Fixed 1.52 m reflector, with black composite surface and central feed.
dish(craft["hga"],m,craft.frame("hga"),.76,.27,'dish_black',base=.02,feed=.5092)
for x,y in ((-.51,.43),(.54,.43),(.40,-.48)):
    L.cylinder(bus,m['alloy'],.047,1.822,1.86,14,(x,y))
    L.cylinder(bus,m['ceramic'],.024,1.86,2.03,12,(x,y))
# Framing camera, spectrometer and gamma-ray instrument boxes on the deck.
for x,y in ((-.46,-.42),(.46,-.40)):
    L.plate(bus,m['alloy'],(x,y,1.754),(.22,.23,.14))
    L.cylinder(bus,m['carbon'],.064,1.82,1.895,20,(x,y))
L.tube(bus,m['alloy'],(.48,-.61,.42),(.48,-.805741,.28),.012,8)
motion.update({name:dict(axis=[0,1,0],min_deg=-180,max_deg=180,deployed_deg=0)
               for name in ("array_0","array_1")})
motion["hga"]=dict(action="fixed",diameter_m=1.52)
craft.export(asset="Dawn",references=[
    "https://science.nasa.gov/mission/dawn/technology/spacecraft/",
    "https://science.nasa.gov/mission/dawn/technology/ion-propulsion/",
    "https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument_host%3Aspacecraft.dawn&version=1.2"],
    reference_dimensions_m=dict(bus=[1.64,1.77,1.27],hga_diameter=1.52,actual_span=19.7,
                                actual_wing=[8.3,2.3],legacy_span=19.711222,legacy_wing_width=1.08),
    articulation=motion,notes="In-flight exterior. Legacy span, narrow wing width and node pivots retained. "
    "Black reflector, white radiators and lower thrusters from supplied photograph, three thrusters and fixed HGA from NASA. "
    "Thruster arrangement, gimbal range, rear radiator panel seams, fittings, gold foil positions and "
    "cell grid count are approximated. Array articulation describes solar tracking in the deployed configuration.")
