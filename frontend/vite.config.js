import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import { COMMUNITY_PREFIX, communityProxy, communityTarget } from "./communityProxy.js";
import { fileURLToPath, URL } from "node:url";

// Public textures are served as-is; only their small catalog is bundled.
function bakedNebulaCatalog() {
  const id = "virtual:baked-nebula-catalog";
  const root = fileURLToPath(new URL("./public/assets/baked-nebulae/", import.meta.url));
  const positive = values => Array.isArray(values) && values.length === 3 &&
    values.every(value => Number.isFinite(value) && value > 0);
  return {
    name: "baked-nebula-catalog",
    resolveId(source) {
      if (source === id) return "\0" + id;
    },
    configureServer(server) {
      let reloadTimer;
      server.watcher.add(root);
      server.watcher.on("all", (event, filename) => {
        if (!["add", "change", "unlink"].includes(event)) return;
        const asset = relative(root, filename).replaceAll("\\", "/");
        if (!/^[a-z0-9-]+\/(layout\.json|overview\.png)$/.test(asset)) return;
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => {
          const graph = server.environments.client.moduleGraph;
          const module = graph.getModuleById("\0" + id);
          if (module) graph.invalidateModule(module);
          server.ws.send({ type: "full-reload", path: "*" });
        }, 100);
      });
    },
    load(source) {
      if (source !== "\0" + id) return;
      const catalog = {};
      if (!existsSync(root)) return "export default {}";
      for (const folder of readdirSync(root, { withFileTypes: true })) {
        if (!folder.isDirectory() || !/^[a-z0-9-]+$/.test(folder.name)) continue;
        const directory = join(root, folder.name);
        const layout = join(directory, "layout.json");
        if (!existsSync(layout) || !existsSync(join(directory, "overview.png"))) continue;
        this.addWatchFile(layout);
        try {
          const metadata = JSON.parse(readFileSync(layout, "utf8"));
          const grid = metadata.grids?.overview;
          const span = grid?.max?.map((value, index) => value - grid.min?.[index]);
          if (!positive(span) || !positive(grid.size) || grid.size.some(value => !Number.isInteger(value)) ||
              grid.tiles?.length !== 2 || !grid.tiles.every(value => Number.isInteger(value) && value > 0) ||
              grid.tiles[0] * grid.tiles[1] < grid.size[2] ||
              ![metadata.densityRange, metadata.emissionRange, metadata.emissionStrength].every(value => Number.isFinite(value) && value >= 0) ||
              (metadata.halfExtentPc !== undefined && !positive(metadata.halfExtentPc))) {
            throw new Error("invalid volume layout");
          }
          // An uncalibrated atlas uses a 1 pc proxy radius for navigation.
          const halfExtentPc = metadata.halfExtentPc ?? span.map(value => value / Math.max(...span));
          catalog[folder.name] = halfExtentPc;
        } catch (error) {
          this.warn(`Ignoring nebula bake ${folder.name}: ${error.message}`);
        }
      }
      return `export default ${JSON.stringify(catalog)}`;
    },
  };
}

const envDir = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ command, mode, isPreview }) => {
  // 개발 서버의 Constellation은 배포 서버의 글과 계정을 쓴다. VITE_COMMUNITY_API_URL=local이면 로컬 백엔드를 쓴다
  // (node scripts/dev.mjs --local-community). 배포 빌드에는 영향이 없다.
  const community = command === "serve" && !isPreview
    ? communityTarget(loadEnv(mode, envDir, "VITE_COMMUNITY_API_URL").VITE_COMMUNITY_API_URL) : null;
  return {
  define: { "import.meta.env.VITE_COMMUNITY_PROXY": JSON.stringify(community ? COMMUNITY_PREFIX : "") },
  server: { proxy: communityProxy(community) },
  // 로컬 개발과 GitHub Pages는 /Solar-Atlas/ 아래에서 돈다. Cloudflare Pages는 루트(/)에서 서빙하므로
  // 배포 빌드에서 VITE_BASE_PATH=/ 를 준다(.github/workflows/frontend-deploy.yml).
  base: process.env.VITE_BASE_PATH || "/Solar-Atlas/",
  // 키 파일은 저장소 루트 .env 하나로 쓴다. Vite는 그중 VITE_로 시작하는 값만 브라우저 코드에 넣으므로
  // 같은 파일의 서버 키(GMS_KEY 등)는 번들에 들어가지 않는다.
  envDir,
  // 빌드 산출물(해시가 붙은 JS·CSS)을 public/assets(해시 없는 미디어)와 다른 폴더에 둔다.
  // 그래야 _headers에서 산출물만 오래 캐시하고, 이름이 그대로인 미디어는 매번 갱신 여부를 확인하게 할 수 있다.
  build: {
    assetsDir: "_app",
    rollupOptions: {
      output: {
        // 변경 빈도가 낮은 대용량 벤더(three·vue·astronomy-engine)를 별도 청크로 분리해 브라우저 캐시 적중률을 높인다.
        // 런타임 품질 프리셋 전환 시에도 코어 청크를 다시 받지 않도록 순수 라이브러리 단위로만 나눈다.
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (/node_modules[\\/](three|three-stdlib|postprocessing)[\\/]/.test(id)) return "vendor-three";
          if (/node_modules[\\/](vue|vue-router|@vue)[\\/]/.test(id)) return "vendor-vue";
          if (/node_modules[\\/]astronomy-engine[\\/]/.test(id)) return "vendor-astro";
        },
      },
    },
  },
  plugins: [vue(), bakedNebulaCatalog()],
  resolve: { alias: { src: fileURLToPath(new URL("./src", import.meta.url)) } },
  };
});
