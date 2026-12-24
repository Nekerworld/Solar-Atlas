import { cp } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";

export async function buildFixture(outDir, name) {
  await build({
    base: "/", publicDir: false, logLevel: "error",
    build: { outDir, emptyOutDir: true, rollupOptions: { input: path.resolve("tests/ui", name + ".html") } },
  });
  await cp("public/assets/atlas", path.join(outDir, "assets/atlas"), { recursive: true });
}
