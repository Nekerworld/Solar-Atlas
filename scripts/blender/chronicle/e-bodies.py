"""Build the seven natural-body GLBs from measured proportions and image landmarks."""
from hashlib import sha256
from html import escape
import json
from math import pi
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _lib as L


ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "frontend/public/assets/models/natural"
PHOTO = "docs/codex/chronicle-models/handoff/photos/e_bodies.jpg"
DART = "https://www.nature.com/articles/s41586-023-05810-5"
DART_GEOLOGY = "https://www.nature.com/articles/s41467-024-50146-x"
LUCY = "https://www.nature.com/articles/s41586-024-07378-0"
LUCY_GEOLOGY = "https://iopscience.iop.org/article/10.3847/PSJ/ae1968"

# Each pit is (image-right, image-up, facing, width, height, depth, rim).
# Facing -1 is the reference view, +1 the reverse. Sizes use the unit template.
BODIES = {
    "Didymos": dict(
        axes=(849, 851, 620), refs=[DART, DART_GEOLOGY], credit="NASA/Johns Hopkins APL DART imaging and Daly et al.",
        color=(.24, .225, .21), grain=.013, rocks=(105, .022, .085, .39),
        pits=[(-.39,.43,-1,.31,.25,.06,.017), (.56,-.48,-1,.34,.25,.075,.013),
              (-.43,-.68,-1,.22,.15,.035,.008), (.27,.57,1,.16,.13,.026,.007)],
        surface="Broad, rounded, wavy equatorial shoulder, smoother lower latitudes, rough polar terrain and degraded depressions. Large blocks are concentrated away from the smooth belt. The rounded crest follows the DART imagery and smooth low-latitude terrain described in the geology study.",
        unseen="Estimates: far-side equatorial relief, polar hollows and rock distributions. The lowland belt tapers around the back; the visible craters are not mirrored.",
    ),
    "Dimorphos": dict(
        axes=(177, 174, 116), refs=[DART, DART_GEOLOGY], credit="NASA/Johns Hopkins APL DART/DRACO and Daly et al.",
        color=(.27, .255, .236), grain=.011, rocks=(445, .021, .078, .88),
        pits=[(-.43,.13,-1,.115,.09,.038,.012), (.39,-.40,-1,.13,.10,.04,.01),
              (.45,.35,1,.10,.082,.027,.006)],
        surface="Pre-impact DART target. Slightly asymmetric end profile over the observed oblate axis ratios, with embedded angular rubble, two subdued lineaments and shallow pits.",
        unseen="Estimates: far-side lobe outline, fracture continuation, boulder positions, pit locations and the exact positions of blocks in the DRACO image. No DART impact crater.",
    ),
    "Tempel1": dict(
        axes=(7600, 5000, 4900), refs=[
            "https://www.jpl.nasa.gov/news/press_kits/Stardust-NExT-PressKit.pdf",
            "https://www.sciencedirect.com/science/article/abs/pii/S0019103507003946",
            "https://science.nasa.gov/image-article/apod-2005-july-6-the-landscape-on-comet-tempel-1/",
            "https://scixplorer.org/abs/2013Icar..222..453T/abstract",
        ], credit="NASA/JPL-Caltech Deep Impact and Stardust-NExT imaging; Thomas et al.",
        color=(.135, .126, .116), grain=.013, rocks=(42, .021, .057, .34),
        pits=[(-.24,.11,-1,.115,.118,.055,.015), (-.04,.25,-1,.113,.108,.053,.015),
              (.32,.56,-1,.23,.19,.067,.017), (-.64,-.30,-1,.15,.12,.04,.01),
              (.58,.14,-1,.16,.11,.033,.009), (-.35,-.51,1,.18,.12,.034,.008)],
        surface="Deep Impact-era nucleus. Paired rounded depressions near mid-face, a smooth flow tongue with a low, stepped scarp, and scalloped rough ground. No impact plume or artificial crater.",
        unseen="Estimates: 5.0 km intermediate axis, approximate registration of the flow margin and paired depressions, and unlit outlines and terrain. Broad rear lowlands have subdued relief with sparse shallow pits.",
    ),
    "Wild2": dict(
        axes=(5500, 4000, 3300), refs=[
            "https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2004JE002316",
            "https://www.jpl.nasa.gov/news/nasa-spacecraft-reveals-surprising-anatomy-of-a-comet/",
            "https://pds.nasa.gov/ds-view/pds/viewDataset.jsp?dsid=SDU-C-NAVCAM-5-WILD2-SHAPE-MODEL-V2.1",
        ], credit="NASA/JPL-Caltech Stardust NAVCAM and the Stardust science team; Duxbury et al.",
        color=(.153, .143, .131), grain=.016, rocks=(47, .018, .053, .44),
        pits=[(-.58,-.36,-1,.28,.28,.158,.027), (.30,.19,-1,.26,.25,.134,.021),
              (.62,.46,-1,.22,.24,.105,.016), (-.09,.49,-1,.18,.20,.099,.017),
              (-.10,-.24,-1,.17,.14,.086,.018), (.44,-.42,-1,.17,.20,.092,.011),
              (-.56,.41,-1,.15,.16,.084,.010), (.59,-.04,-1,.12,.16,.074,.014),
              (.16,-.11,1,.22,.18,.072,.014), (-.53,.45,1,.16,.16,.052,.014)],
        surface="Stardust encounter nucleus. Concentrated flat-floored hollows, ragged outer scarps and a recessed inner pit within a halo; sharp crests break the limb.",
        unseen="Estimates: pit-floor depths, cliff profiles, image-to-body rotation and exact planforms. On the unlit hemisphere, the envelope continues with lower-amplitude scarps and a few shallow hollows.",
    ),
    "Dinkinesh": dict(
        axes=(910, 870, 716), refs=[LUCY_GEOLOGY, LUCY], credit="NASA/Goddard/SwRI/Johns Hopkins APL Lucy imaging and shape analysis",
        color=(.285, .239, .20), grain=.011, rocks=(117, .018, .050, .38),
        pits=[(-.45,.46,-1,.15,.13,.041,.01), (.42,-.41,-1,.14,.10,.024,.008),
              (-.53,-.34,1,.14,.11,.023,.007)],
        surface="Uneven top silhouette, broad rounded Fab Dorsum equatorial ridge, and Sumak Fossa longitudinal trough crossing the visible disk. The ridge varies in height with longitude, following the Lucy geology study (Figs. 13-14). Slightly granular lower shelves.",
        unseen="Estimates: far-side ridge continuity and underside, trough endpoints and depths, minor hollows and clast positions. The groove tapers before wrapping onto the reverse.",
    ),
    "Selam": dict(
        axes=(500, 220, 210), refs=[LUCY, LUCY_GEOLOGY], credit="NASA/Goddard/SwRI/Johns Hopkins APL Lucy imaging; Levison et al.",
        color=(.252, .221, .185), grain=.015, rocks=(68, .020, .047, .38),
        pits=[(-.49,.21,-1,.16,.13,.052,.009), (.46,-.28,-1,.18,.17,.062,.014)],
        surface="Angular, unequal lobes with continuous surface at the contact and a shallow ridge on the outer lobe. The inner lobe is approximately 240 × 200 × 200 m; the outer lobe is approximately 280 × 220 × 210 m.",
        unseen="Estimates: combined 500 m length, neck width, offset and shadowed contact surface, individual clasts and far-side depressions.",
    ),
    "Donaldjohanson": dict(
        axes=(8800, 4400, 3100), refs=[
            "https://ora.ox.ac.uk/objects/uuid%3A1b5b32c4-41d7-4ea5-aeff-61dd2b374dae",
            "https://svs.gsfc.nasa.gov/5628",
            "https://www.swri.org/newsroom/press-releases/features-asteroid-visited-swri-led-lucy-spacecraft-given-official-names",
        ], credit="NASA/Goddard/SwRI/Johns Hopkins APL Lucy/L’LORRI imaging; Marchi et al.",
        color=(.164, .153, .14), grain=.011, rocks=(53, .017, .042, .32),
        pits=[(-.58,.29,-1,.19,.165,.070,.016), (-.37,-.27,-1,.18,.165,.058,.014),
              (-.77,-.21,-1,.19,.146,.068,.017), (.66,.23,-1,.18,.145,.075,.015),
              (.60,-.38,-1,.17,.128,.057,.013), (-.58,.28,1,.19,.14,.047,.013),
              (.61,.39,1,.16,.15,.052,.010)],
        surface="Unequal cratered lobes and a narrower, smoother asymmetrical neck with sloping flanks. The short model axis is a display pole for Lucy’s tumbling target.",
        unseen="Estimates: rear bowl positions and depths, hidden neck cross-section and banding. The neck profile and major lobes use the public Lucy image sequence; the local handoff montage omits this body.",
    ),
}


def smoothstep(lo, hi, x):
    t = np.clip((x-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)


def shell_grid(frequency=40):
    """Build an almost uniform triangulation with shared geodesic edges."""
    base = bmesh.new()
    bmesh.ops.create_icosphere(base, subdivisions=1, radius=1)
    points = []
    faces = []
    ids = {}
    for face in base.faces:
        a,b,c = [np.array(v.co,dtype=np.float64) for v in face.verts]
        grid = {}
        for i in range(frequency+1):
            for j in range(frequency+1-i):
                p = ((frequency-i-j)*a+i*b+j*c)/frequency
                key = tuple(np.round(p,10))
                idx = ids.setdefault(key,len(points))
                if idx == len(points):
                    points.append(p)
                grid[i,j] = idx
        for i in range(frequency):
            for j in range(frequency-i):
                faces.append((grid[i,j],grid[i+1,j],grid[i,j+1]))
                if i+j < frequency-1:
                    faces.append((grid[i+1,j],grid[i+1,j+1],grid[i,j+1]))
    base.free()
    points = np.asarray(points)
    points /= np.linalg.norm(points,axis=1)[:,None]
    jitter = np.random.default_rng(17).normal(0,.12/frequency,points.shape)
    points += np.clip(jitter,-.24/frequency,.24/frequency)
    return points/np.linalg.norm(points,axis=1)[:,None], np.asarray(faces)


def landmark(right, up, facing):
    return np.array((right, facing*np.sqrt(max(.09, 1-right*right-up*up)), up))


def footprint(directions, center, width, height, angle=0):
    center = center/np.linalg.norm(center)
    east = np.cross((0,0,1), center)
    east /= np.linalg.norm(east)
    north = np.cross(center, east)
    tangent = np.stack((np.cos(angle)*east + np.sin(angle)*north,
                        -np.sin(angle)*east + np.cos(angle)*north))
    u, v = (directions @ tangent.T / (width,height)).T
    return u, v, directions @ center


def groove(x, y, z, reverse=False):
    center = .04 + .48*z + .16*z*z
    length = 1 - smoothstep(.47, .83, np.abs(z+.09))
    facing = smoothstep(.1, .67, y if reverse else -y)
    distance = (x-center)/(.10 + .026*np.sin(13*z))
    return facing*length*np.exp(-distance**4)


def value_noise(points, scale):
    """Interpolate deterministic lattice values in three dimensions."""
    p = points*scale + (23.81,34.63,28.39)
    cell = np.floor(p).astype(np.int64)
    t = p - cell
    t = t*t*(3-2*t)
    result = np.zeros(len(p))
    for corner in np.ndindex(2,2,2):
        i,j,k = (cell+corner).T
        hashed = ((i*73856093) ^ (j*19349663) ^ (k*83492791)) & 0xffffffff
        hashed = (hashed ^ (hashed >> 13))*1274126177 & 0xffffffff
        value = hashed/2147483648-1
        weights = np.where(corner,t,1-t).prod(axis=1)
        result += value*weights
    return result


def ground(name, directions):
    x, y, z = directions.T
    azimuth = np.arctan2(y, x)
    coarse = (.037*np.sin(5*x+3*y)*np.cos(5*z-2*x)
              + .025*np.sin(8*y-3*z)*np.sin(6*x+3*z) + .026*np.cos(7*x*z-4*y))
    beveled = value_noise(directions,16)
    texture = value_noise(directions,43) + .52*value_noise(directions,75)
    patch = value_noise(directions,5)
    relief = coarse + .012*beveled
    grain_mask = np.ones_like(x)
    shade = .19*patch + .12*beveled + .13*texture
    if name == "Didymos":
        belt = 1-smoothstep(.13,.34,np.abs(z-.027*np.sin(4*azimuth)))
        # Rounded crest and broad flanks follow the smooth equatorial bulge in DART images.
        ridge = np.exp(-((z-.035*np.sin(3*azimuth))/.40)**2)
        relief = coarse + (.115 + .027*np.cos(5*azimuth+.7))*ridge
        relief += (.040*beveled + .018*value_noise(directions,30))*(1-.89*belt)
        relief -= .043*groove(x,y,z)
        grain_mask -= .85*belt
        shade -= .15*belt
    elif name == "Dimorphos":
        relief = .65*coarse - .057*x + .022*x*z + .015*beveled
        relief -= .034*groove(x,y,z)+.017*groove(-x,y,-z)
    elif name == "Tempel1":
        relief += .105*x*z - .052*x - .024*np.cos(11*x+6*z)
        u, v, facing = footprint(directions, landmark(-.08,-.48,-1), .51,.23,.35)
        distance = np.sqrt((u+.12*np.sin(3*v))**2+v*v)*(1+.085*np.sin(9*u+4*v))
        tongue = (1-smoothstep(.82,1.04,distance))*smoothstep(.15,.65,facing)
        bench = (1-smoothstep(1.01,1.19,distance))*smoothstep(.15,.65,facing)
        relief = relief*(1-.78*tongue) - .040*tongue + .021*bench
        grain_mask -= .91*tongue
        shade += .145*tongue
    elif name == "Wild2":
        relief += .035*np.sin(8*x+2*z)*np.cos(7*y+z)
        relief += .091*np.maximum(0,value_noise(directions,11))**2
    elif name == "Dinkinesh":
        ridge_lat = .10*np.sin(azimuth+.65) + .035*np.sin(4*azimuth)
        # Fab Dorsum has a rounded cross-section with relief varying by longitude.
        ridge = np.exp(-((z-ridge_lat)/.39)**2)
        trough = groove(x,y,z)
        relief = coarse + (.155 + .037*np.sin(azimuth*2+.49))*ridge*(1-.64*trough)
        relief += .082*x*z - .135*trough + .015*beveled
        shade -= .10*trough
    elif name == "Selam":
        relief = .7*coarse + .019*beveled + .047*np.exp(-np.abs((z-.13+.24*x)/.17))*(x>0)
    else:
        neck = 1-smoothstep(.13,.37,np.abs(x-.18))
        relief *= 1-.69*neck
        grain_mask -= .75*neck
        shade = shade*(1-.7*neck) + .10*neck
    return relief, shade, texture*grain_mask


def carve(name, directions, relief, shade, pits):
    for i, (right, up, side, width, height, depth, rim) in enumerate(pits):
        u, v, facing = footprint(directions, landmark(right, up, side), width, height, i*.91)
        angle = np.arctan2(v,u)
        r = np.hypot(u,v) * (1 + .10*np.sin(5*angle+i) + .05*np.cos(8*angle-i))
        visible = smoothstep(0,.45,facing)
        floor = 1-smoothstep(.63,1.04,r) if name == "Wild2" else np.maximum(0,1-r*r)**1.3
        crest = np.exp(-((r-1.03)/.16)**2)*(.77+.23*np.cos(4*angle+i))
        relief += visible*(-depth*floor+rim*crest)
        shade += visible*(-.105*floor+.042*crest)
        if name == "Wild2" and i in (0, 1):
            inner = 1-smoothstep(.20,.50,np.hypot(u+.13,v-.12))
            relief -= visible*.047*inner
            shade -= visible*.08*inner


def embed_rocks(name, directions, relief, shade, spec, rng):
    count, small, large, height = spec
    centers = rng.normal(size=(count,3))
    centers /= np.linalg.norm(centers,axis=1)[:,None]
    if name == "Dimorphos":
        # Largest blocks along the top rim, with a mid-face group and small cobbles between.
        centers[:8] = [landmark(x,z,-1) for x,z in
                       [(-.58,.70),(-.22,.88),(.29,.79),(.54,.58),(-.35,.22),
                        (.51,-.25),(.28,-.63),(-.53,-.44)]]
    for i, c in enumerate(centers):
        if name == "Didymos" and abs(c[2]) < .30:
            continue
        if name == "Donaldjohanson" and abs(c[0]-.18) < .29:
            continue
        radius = small+(large-small)*rng.random()**3.6
        if name == "Dimorphos" and i < 8:
            radius = rng.uniform(.055,.090)
        if name == "Didymos" and i%19 == 0:
            radius *= 1.66
        u, v, facing = footprint(directions,c,radius,radius*rng.uniform(.60,1.14),rng.uniform(0,pi))
        angle = np.arctan2(v,u)
        # Intersect three planes for the block's crown, and taper its buried flanks.
        r = np.hypot(u,v)*(1+.19*np.sin(3*angle+i)+.11*np.cos(5*angle-i))
        flank = 1-smoothstep(.72,1.25,r)
        crown = np.clip(np.minimum(.67+.52*u-.20*v, .92-.48*u+.49*v), .18,1)
        block = flank*crown*(facing > .50)
        relief += height*radius*block
        shade += rng.uniform(-.24,.49)*block


def section(x, stations):
    """Shape-preserving Hermite interpolation of squared cross-section radii."""
    u, radius = np.array(stations).T
    q = radius**2
    gap = np.diff(u)
    rate = np.diff(q)/gap
    slope = np.zeros_like(q)
    slope[0], slope[-1] = rate[0], rate[-1]
    for i in range(1,len(q)-1):
        a,b = rate[i-1:i+1]
        if a*b > 0:
            slope[i] = 2*a*b/(a+b)
    k = np.clip(np.searchsorted(u,x,side="right")-1,0,len(q)-2)
    t = (x-u[k])/gap[k]
    qx = ((1+2*t)*(1-t)**2*q[k] + t*(1-t)**2*gap[k]*slope[k]
          + t*t*(3-2*t)*q[k+1] + t*t*(t-1)*gap[k]*slope[k+1])
    return np.sqrt(np.maximum(qx,0))


def body_shape(name, directions, relief):
    x,y,z = directions.T
    if name not in ("Selam","Donaldjohanson"):
        return directions*(1+relief[:,None])
    if name == "Selam":
        profile = [(-1,0),(-.89,.60),(-.70,.86),(-.52,.92),(-.33,.84),(-.13,.63),
                   (-.005,.47),(.11,.63),(.28,.86),(.49,1),(.69,.92),(.86,.69),(1,0)]
        angular = .045*np.cos(4*np.arctan2(z,y)+1.3*x)
        bend = .085*x + .05*np.sin(3*x)
    else:
        profile = [(-1,0),(-.87,.64),(-.73,.87),(-.52,1),(-.28,.88),(-.08,.70),
                   (.11,.52),(.25,.43),(.42,.57),(.58,.72),(.77,.65),(.91,.44),(1,0)]
        angular = .055*np.cos(3*np.arctan2(z,y)+1.7*x)
        bend = .16*np.sin(2.2*x)-.035*x
    phase = np.arctan2(z,y)
    radius = section(x,profile)*(1+relief+angular)
    return np.column_stack((x, radius*np.cos(phase)+.045*np.sin(4*x),
                            radius*np.sin(phase)+bend))


def mass_properties(vertices, faces):
    a,b,c = vertices[faces].transpose(1,0,2)
    volume = np.einsum("ij,ij->i", a,np.cross(b,c))/6
    return volume.sum(), np.sum((a+b+c)*volume[:,None],axis=0)/(4*volume.sum())


def create(name, spec, seed, directions, faces):
    L.reset()
    relief, shade, grain = ground(name,directions)
    carve(name,directions,relief,shade,spec["pits"])
    embed_rocks(name,directions,relief,shade,spec["rocks"],np.random.default_rng(seed))
    relief += spec["grain"]*grain
    shade += .055*grain
    vertices = body_shape(name,directions,relief)
    vertices *= np.array(spec["axes"])/np.ptp(vertices,axis=0)
    volume, center = mass_properties(vertices,faces)
    assert volume > 0
    radius = np.cbrt(volume*3/(4*pi))
    vertices = (vertices-center)/radius
    anchor = L.node("body")
    material = L.pbr("regolith", (1.,1.,1.), rough=.96)
    L.mesh(anchor,material,vertices,faces,smooth=True)
    L.merge()
    obj = bpy.data.objects["body_regolith"]
    colors = obj.data.color_attributes.new(name="albedo",type="BYTE_COLOR",domain="POINT")
    rgb = np.clip(np.asarray(spec["color"])[None,:]*(1+shade[:,None]),.035,.72)
    colors.data.foreach_set("color",np.column_stack((rgb,np.ones(len(rgb)))).astype(np.float32).ravel())
    tree = material.node_tree
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = colors.name
    tree.links.new(attr.outputs["Color"],tree.nodes.get("Principled BSDF").inputs["Base Color"])
    folder = OUT/name
    folder.mkdir(exist_ok=True)
    path = folder/"scene.glb"
    bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",export_yup=True,export_apply=True,
                              export_animations=False,export_cameras=False,export_materials="EXPORT",
                              export_vertex_color="ACTIVE")
    glb = L.glb(path)
    primitive, = glb["meshes"][0]["primitives"]
    assert len(glb["meshes"]) == 1 and "COLOR_0" in primitive["attributes"]
    count = glb["accessors"][primitive["indices"]]["count"]//3
    assert 20_000 <= count <= 40_000 and path.stat().st_size <= 2_000_000
    description = {
        "name":name, "source":spec["refs"][0], "credit":spec["credit"],
        "terms":"Original exterior meshes and vertex colors by Solar Atlas project.",
        "surface":spec["surface"]+" Brightness and tint are illustrative estimates throughout.",
        "changes":"Original reconstruction. +Y north or display pole; X reference axis; Z remaining equatorial axis. Volume centroid at origin and volume-equivalent radius 1.",
        "model":"scene.glb", "download":None, "retrieved":None,
        "files":[{"path":"scene.glb","bytes":path.stat().st_size,"sha256":sha256(path.read_bytes()).hexdigest()}],
        "author":"Solar Atlas project", "license":"Original exterior meshes.", "triangles":count,
        "references":spec["refs"], "reference_dimensions_m":dict(zip("XZY",spec["axes"])),
        "reference_photo":PHOTO if name != "Donaldjohanson" else spec["refs"][1],
        "unobserved_surface":spec["unseen"], "reconstruction_equivalent_radius_m":round(float(radius),3),
        "nodes_local_gltf":L.nodes(path,["body","body_regolith"]), "articulation":{},
    }
    (folder/"SOURCE.json").write_text(json.dumps(description,indent=2,ensure_ascii=False)+"\n",encoding="utf8")
    fields = ("name","source","credit","terms","surface","changes","model","reference_photo",
              "reference_dimensions_m","unobserved_surface")
    (folder/"ATTRIBUTION.txt").write_text("\n".join(f"{key}: {description[key]}" for key in fields)
                                          +"\nreferences:\n"+"\n".join(spec["refs"])+"\n",encoding="utf8")
    print(f"{name}: {count} triangles, {path.stat().st_size} bytes, fitted R = {radius:.2f} m",flush=True)


def credit_page():
    path = OUT/"CREDITS.html"
    content = path.read_bytes()
    newline = b"\r\n" if b"\r\n" in content else b"\n"
    marker = b'<section id="chronicle-e-bodies">'
    rows = [marker.decode(), "<h2>크로니클 소천체 7종</h2>",
            "<p>Solar Atlas project 자체 제작 메시와 정점 색. 관측 사진과 축 비율을 참조했습니다. "
            "체적 중심은 원점, 체적 등가 반지름은 1, +Y는 북극입니다. 도널드조핸슨의 +Y는 표시용입니다.</p>",
            "<table><thead><tr><th>Body</th><th>Observation</th><th>Unobserved surface (estimates)</th>"
            "<th>Assets and terms</th></tr></thead><tbody>"]
    for name,spec in BODIES.items():
        url = escape(spec["refs"][0],quote=True)
        rows.append(f'<tr><td>{name}</td><td><a href="{url}">{escape(spec["credit"])}</a></td>'
                    f'<td>{escape(spec["unseen"])}</td><td>Original exterior meshes. '
                    f'<a href="{name}/scene.glb">GLB</a> · <a href="{name}/SOURCE.json">source</a> · '
                    f'<a href="{name}/ATTRIBUTION.txt">credit</a></td></tr>')
    rows.append("</tbody></table></section>")
    if marker in content:
        start = content.index(marker)
        end = content.index(b"</section>",start)+len(b"</section>")
        content = content[:start]+content[end:].lstrip(b"\r\n")
    insertion = newline.join(row.encode() for row in rows)+newline
    path.write_bytes(content.replace(b"</html>", insertion+b"</html>",1))


def main(selected=None):
    directions,faces = shell_grid()
    for seed,(name,spec) in enumerate(BODIES.items(), start=205):
        if selected is not None and name not in selected:
            continue
        if (ROOT/"docs/codex/chronicle-models/STOP").exists():
            raise SystemExit("STOP: no new body started")
        create(name,spec,seed,directions,faces)
    if selected is None:
        credit_page()


if __name__ == "__main__":
    selected = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if set(selected) - BODIES.keys():
        raise ValueError("Unknown body: "+", ".join(sorted(set(selected)-BODIES.keys())))
    main(selected or None)
