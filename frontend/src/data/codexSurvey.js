const tileWidth = 512;
const faceWidth = tileWidth * 4;
const skyCategories = new Set(["stars", "clusters", "nebulae", "compact", "galaxy", "constellations", "exoplanets"]);

const nasaImagePolicy = "https://www.nasa.gov/nasa-brand-center/images-and-media/";
const surfaceMosaics = {
  Moon: ["moon", "달 LRO 표면 모자이크", "NASA SVS · Ernie Wright · LROC", "https://svs.gsfc.nasa.gov/4720/"],
  Mars: ["mars", "화성 바이킹 궤도선 표면 모자이크", "NASA / JPL / USGS", "https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m"],
  Venus: ["venus", "금성 마젤란 레이더 표면 모자이크", "JPL/Caltech", "https://maps.jpl.nasa.gov/tmaps/venus.html",
    "https://www.jpl.nasa.gov/jpl-image-use-policy/"],
  Mercury: ["mercury", "수성 메신저 표면 모자이크", "NASA · MESSENGER MDIS · USGS Astrogeology",
    "https://trek.nasa.gov/tiles/apidoc/trekAPI.html?body=mercury"],
  Earth: ["earth", "지구 Blue Marble 위성 관측 모자이크", "NASA Earth Observatory · Blue Marble Next Generation",
    "https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/"],
};

export function codexSurfaceImage(entry) {
  if (entry.egg || entry.category !== "places" || !Object.hasOwn(surfaceMosaics, entry.record.body)) return null;
  const { latitude, longitude } = entry.record;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude)) return null;
  const [file, alt, credit, source, license = nasaImagePolicy] = surfaceMosaics[entry.record.body];
  return { path: `/assets/codex/image/solar_system/surface-${file}.jpg`, alt, credit, source, license,
    xFraction: ((longitude + 180) % 360 + 360) % 360 / 360, yFraction: (90 - latitude) / 180 };
}

export const allwiseAttribution = {
  source: "https://www.ipac.caltech.edu/doi/10.26131/IRSA151",
  credit: "NASA/WISE · NASA/IPAC IRSA · CDS HiPS",
  license: "https://irsa.ipac.caltech.edu/data_use_terms.html",
};

// HEALPix NESTED coordinates at order 11 (order 2 tile + 9 pixel bits).
function healpixFace(ra, dec) {
  const z = Math.sin(dec * Math.PI / 180);
  const longitude = ((ra % 360 + 360) % 360) / 90;
  if (Math.abs(z) <= 2 / 3) {
    const ascending = Math.floor(faceWidth * (0.5 + longitude - 0.75 * z));
    const descending = Math.floor(faceWidth * (0.5 + longitude + 0.75 * z));
    const a = Math.floor(ascending / faceWidth);
    const b = Math.floor(descending / faceWidth);
    const face = a === b ? (a % 4) + 4 : a < b ? a % 4 : b % 4 + 8;
    return [face, descending % faceWidth, faceWidth - 1 - ascending % faceWidth];
  }
  const quadrant = Math.floor(longitude);
  const t = longitude - quadrant;
  const radius = faceWidth * Math.sqrt(3 * (1 - Math.abs(z)));
  const a = Math.min(faceWidth - 1, Math.floor(t * radius));
  const b = Math.min(faceWidth - 1, Math.floor((1 - t) * radius));
  return z >= 0 ? [quadrant, faceWidth - 1 - b, faceWidth - 1 - a] : [quadrant + 8, a, b];
}

export function codexSurveyImage(entry) {
  if (entry.egg || !skyCategories.has(entry.category)) return null;
  const r = entry.record;
  let ra = r.hostRaDeg ?? r.raDeg ?? r.ra;
  let dec = r.hostDecDeg ?? r.decDeg ?? r.dec;
  if ((!Number.isFinite(ra) || !Number.isFinite(dec)) &&
      r.positionReference === "heliocentric-equatorial" && Array.isArray(r.positionPc)) {
    const [x, y, z] = r.positionPc;
    if (Math.hypot(x, y, z) > 0) {
      // The renderer stores equatorial Cartesian axes as [X, Z, -Y].
      ra = Math.atan2(-z, x) * 180 / Math.PI;
      dec = Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI;
    }
  }
  if (!Number.isFinite(ra) || !Number.isFinite(dec) || Math.abs(dec) > 90) return null;
  const [face, x, y] = healpixFace(ra, dec);
  const u = x >> 9;
  const v = y >> 9;
  const index = face * 16 + (u & 1) + 2 * (v & 1) + 4 * (u >> 1) + 8 * (v >> 1);
  return {
    ...allwiseAttribution,
    path: `/assets/codex/image/allwise/Npix${index}.jpg`,
    // HiPS JPEG arrays transpose the nested face axes.
    x: y % tileWidth,
    y: x % tileWidth,
    alt: r.kind === "exoplanet" ? "AllWISE 적외선 영상 · 모항성 방향" : "AllWISE 적외선 영상 · 항목 좌표 주변",
  };
}
