import { createRouter, createWebHistory } from "vue-router";
import { constellationRoutes } from "./constellation/routes";

// Solar Atlas 전체 주소 체계. 모드와 코덱스는 화면을 그리지 않는 빈 경로이고(3D 화면은 App이 계속 들고 있다),
// 주소가 바뀌면 appRoute.js가 그 주소에 맞게 모드를 바꾸거나 코덱스를 연다. 페이지를 새로 불러오지 않는다.
export const MODE_PATHS = {
  solar: "/universe", ground: "/planetarium", planner: "/planner", odyssey: "/odyssey",
  genesis: "/genesis", sandbox: "/sandbox", chronicle: "/chronicle",
};
const Blank = { name: "AtlasBlank", render: () => null };

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: "/", redirect: to => ({ path: MODE_PATHS.solar, query: to.query }) },
    ...Object.entries(MODE_PATHS).map(([mode, path]) => ({ path, name: `mode-${mode}`, component: Blank, meta: { mode } })),
    // 첫 화면 로그인. 3D 앱은 이 뒤에서 미리 준비된다(bootstrap.js)
    { path: "/login", name: "login-gate", component: Blank, meta: { login: true } },
    { path: "/codex/:path(.*)*", name: "codex", component: Blank, meta: { codex: true } },
    ...constellationRoutes,
    { path: "/:rest(.*)*", redirect: MODE_PATHS.solar },
  ],
  // Constellation은 3D 화면 위의 스크롤 영역이라 창 스크롤 대신 그 영역을 직접 올린다(ConstellationLayout).
  scrollBehavior: () => false,
});
export const isAtlasRouter = r => r.hasRoute("mode-solar");
