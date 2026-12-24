import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createServer } from "vite";
import viteConfig from "../vite.config.js";

const output = process.argv[2];
const imageCoverage = process.argv.includes("--image-coverage");
if (!output) throw new Error("Usage: node frontend/scripts/export-codex-catalog.mjs <output.json>");
const frontend = fileURLToPath(new URL("..", import.meta.url));
const read = async name => JSON.parse(await readFile(new URL(`../../catalog/sqlite/${name}.json`, import.meta.url), "utf8"));
const [clusters, compact, exoplanets, surface] = await Promise.all(
  ["clusters", "compact", "exoplanets", "surface"].map(read),
);
const server = await createServer({
  root: frontend,
  configFile: false,
  plugins: viteConfig.plugins,
  cacheDir: join(dirname(resolve(output)), ".vite-codex"),
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false },
});
try {
  globalThis.fetch = async url => {
    if (!new URL(url).pathname.endsWith("/api/atlas/catalog/")) throw new Error(`Unexpected request: ${url}`);
    return Response.json({ clusters, compact, exoplanets });
  };
  const load = path => server.ssrLoadModule(`/src/${path}`);
  const { loadAtlasCatalog } = await load("api/atlas.js");
  await loadAtlasCatalog();
  const { createCodex, codexCategories } = await load("data/atlasCodex.js");
  const { realSolarSystemData } = await load("data/astronomicalBodyData.js");
  const { flattenBodies } = await load("data/bodyCatalog.js");
  const { createSolarCatalog } = await load("data/universeCatalog.js");
  const { SKY_OBJECTS } = await load("data/skyCatalog.js");
  const { galacticLandmarks } = await load("scene/galacticLandmarks.js");
  const { default: members } = await load("data/stellarMembers.json");
  const { koreanStellarName } = await load("data/stellarNames.js");
  const { codexArticle } = await load("data/codexArticles.js");
  const { describeCodexEntry } = await load("data/codexDescriptions.js");
  const { entries, children } = createCodex(createSolarCatalog(realSolarSystemData),
    flattenBodies(realSolarSystemData), SKY_OBJECTS, surface.map(([, place]) => place),
    galacticLandmarks, members.systems, koreanStellarName);
  if (imageCoverage) {
    const { codexSurfaceImage, codexSurveyImage } = await load("data/codexSurvey.js");
    const { default: images } = await load("data/codexImages.json");
    const summary = {};
    for (const entry of entries.values()) {
      if (entry.egg) continue;
      const counts = summary[entry.category] ??= { total: 0, archive: 0, survey: 0, surface: 0, other: 0 };
      counts.total += 1;
      if ((entry.key === entry.id && images[entry.id]) || codexArticle(entry)?.image) counts.archive += 1;
      else if (codexSurfaceImage(entry)) counts.surface += 1;
      else if (codexSurveyImage(entry)) counts.survey += 1;
      else counts.other += 1;
    }
    await writeFile(output, JSON.stringify(summary, null, 2) + "\n");
  } else {
    await writeCatalog();
  }

  async function writeCatalog() {
    const rows = [...entries.values()].map(entry => {
      const { id, key, title, type, parentKey, category, egg, record } = entry;
      return {
        id, key, title, type, parentKey, category, egg, name: record.name,
        aliases: (record.aliases ?? []).filter(alias => typeof alias === "string"),
        article: !egg && key === id ? codexArticle(entry) : null,
        description: egg ? "" : describeCodexEntry(entry, entries.get(parentKey), children.get(key)?.length),
      };
    });
    await writeFile(output, JSON.stringify({ categories: codexCategories, entries: rows }));
  }
} finally {
  await server.close();
}
