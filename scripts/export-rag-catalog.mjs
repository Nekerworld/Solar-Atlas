import { createWriteStream, readFileSync, readdirSync } from "node:fs";
import { once } from "node:events";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "../frontend/node_modules/vite/dist/node/index.js";
import viteConfig from "../frontend/vite.config.js";

const root = fileURLToPath(new URL("../frontend/", import.meta.url));
const publicSky = join(root, "public", "sky");
const server = await createServer({
  root, configFile: false, plugins: viteConfig.plugins,
  server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const atlasFetch = globalThis.fetch;
  try {
    const catalogRoot = join(root, "..", "catalog", "sqlite");
    const snapshot = Object.fromEntries(["clusters", "compact", "exoplanets"].map(kind =>
      [kind, JSON.parse(readFileSync(join(catalogRoot, `${kind}.json`), "utf8"))]));
    globalThis.fetch = async url => {
      if (!new URL(url).pathname.endsWith("/api/atlas/catalog/")) throw new Error(`Unexpected request: ${url}`);
      return Response.json(snapshot);
    };
    const { loadAtlasCatalog } = await server.ssrLoadModule("/src/api/atlas.js");
    await loadAtlasCatalog();
  } finally {
    globalThis.fetch = atlasFetch;
  }
  const [universe, solar, landmarks, sky, surfaces, missions] = await Promise.all([
    "/src/data/universeCatalog.js", "/src/data/astronomicalBodyData.js", "/src/scene/galacticLandmarks.js",
    "/src/data/skyCatalog.js", "/src/data/surfacePlaces.js", "/src/data/chronicle/catalog.js",
  ].map(path => server.ssrLoadModule(path)));
  const catalog = universe.createSolarCatalog(solar.realSolarSystemData);
  for (const entry of landmarks.galacticLandmarks) if (!catalog.has(entry.id)) catalog.set(entry.id, entry);
  for (const entry of sky.SKY_OBJECTS.filter(object => object.kind === "constellation" || object.category === "constellation")) {
    const id = entry.id;
    catalog.set(id, { ...entry, id, name: `${entry.en} (constellation)`, displayName: entry.ko, decDeg: entry.dec, kind: "constellation" });
  }
  for (const body of surfaces.surfacePlaceBodies) {
    for (const place of await surfaces.loadSurfacePlaces(body)) catalog.set(place.id,
      { ...place, parentId: `sol:${body}` });
  }
  for (const file of readdirSync(join(publicSky, "data"), { recursive: true }).filter(name => name.endsWith("places.json"))) {
    const body = dirname(file).split(/[\\/]/).at(-1);
    const name = body[0].toUpperCase() + body.slice(1);
    const data = JSON.parse(readFileSync(join(publicSky, "data", file), "utf8"));
    for (const place of data.places ?? []) {
      const id = `surface-place:${name}:${place.n}`;
      if (place.n) catalog.set(id, {
        id, kind: "surface-place", name: place.n, body: name, parentId: `sol:${name}`,
        latitude: place.lat, longitude: place.lng, ...catalog.get(id),
        featureType: place.k, source: data._attribution?.includes("Gazetteer") && place.k !== "landing"
          ? "https://planetarynames.wr.usgs.gov/Nomenclature" : undefined,
      });
    }
  }
  for (const mission of missions.missions) catalog.set(`mission:${mission.id}`, {
    ...mission, id: `mission:${mission.id}`, kind: "mission", name: mission.title, displayName: mission.title,
  });
  const keys = ["id", "kind", "name", "displayName", "aliases", "parentId", "clusterId", "raDeg", "decDeg",
    "distancePc", "distanceReference", "spectralType", "membership", "gMag", "bpRp", "catalog", "referenceRow",
    "periodDays", "latitude", "longitude", "classification", "body", "timelineDate", "summary", "source",
    "provenance", "structureReference", "hasProperName", "featureType"];
  const stream = createWriteStream(process.argv[2], { encoding: "utf8" });
  for (const item of catalog.values()) {
    const record = Object.fromEntries(keys.map(key => [key, item[key]]));
    if (!stream.write(JSON.stringify(record) + "\n")) await once(stream, "drain");
  }
  stream.end();
  await once(stream, "finish");
  console.log(`Exported ${catalog.size} catalog entries`);
} finally {
  await server.close();
}
