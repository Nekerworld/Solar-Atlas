// 아폴로 11호의 달 비행 경로를 계산해 frontend/src/data/chronicle/apollo11Track.json에 저장한다.
//   node scripts/chronicle/bake-apollo11.mjs
// 앱의 소스를 그대로 쓰므로 rolldown(frontend/node_modules)으로 묶어 실행한다.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../frontend");
const { rolldown } = await import(pathToFileURL(createRequire(path.join(frontend, "package.json")).resolve("rolldown")));
const work = mkdtempSync(path.join(tmpdir(), "apollo11-"));
try {
  const bundle = await rolldown({ input: path.join(here, "apollo11-bake.js"), platform: "node" });
  await bundle.write({ file: path.join(work, "track.mjs"), format: "esm" });
  const { bakeTrack } = await import(pathToFileURL(path.join(work, "track.mjs")));
  const { track, report } = bakeTrack();
  const file = path.join(frontend, "src/data/chronicle/apollo11Track.json");
  writeFileSync(file, `${JSON.stringify(track)}\n`);
  for (const line of report) console.log(line);
  console.log(`저장: ${path.relative(process.cwd(), file)}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
