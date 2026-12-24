import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// vite.config.js의 가상 모듈(구운 성운 목록)은 테스트에서는 빈 목록으로 대신한다
const virtualStubs = {
  name: "virtual-stubs",
  resolveId(source) {
    if (source === "virtual:baked-nebula-catalog") return "\0virtual:baked-nebula-catalog";
  },
  load(id) {
    if (id === "\0virtual:baked-nebula-catalog") return "export default {}";
  },
};

export default defineConfig({
  plugins: [virtualStubs],
  resolve: { alias: { src: fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/unit/**/*.test.js"], setupFiles: ["tests/setup/atlasCatalog.js"],
    // 전체 성단·근처 항성 목록(14만 개)을 다루는 테스트가 있어 기본 5초보다 넉넉히
    testTimeout: 30000 },
});
