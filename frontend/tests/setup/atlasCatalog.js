// 앱은 시작할 때 백엔드(/api/atlas/catalog/)에서 성단·외계행성·밀집성 목록을 받아 온다.
// 유닛 테스트는 백엔드 없이 돌므로, 백엔드가 쓰는 같은 시드 파일(catalog/sqlite/*.json)을 읽어 미리 채워 둔다.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadAtlasCatalog } from "../../src/api/atlas";

const seed = kind => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../catalog/sqlite/${kind}.json`, import.meta.url)), "utf8"));
const realFetch = globalThis.fetch;
globalThis.fetch = async () => ({ ok: true, json: async () => ({ clusters: seed("clusters"), exoplanets: seed("exoplanets"), compact: seed("compact") }) });
try {
  await loadAtlasCatalog();
} finally {
  globalThis.fetch = realFetch;
}
