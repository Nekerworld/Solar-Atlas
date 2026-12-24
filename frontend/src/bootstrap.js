import { createApp, h, onMounted, shallowRef, Transition, watch } from "vue";
import { loadAtlasCatalog } from "./api/atlas";
import LoadingScreen from "./components/LoadingScreen.vue";
import LoginScreen from "./components/LoginScreen.vue";
import HandheldNotice from "./components/HandheldNotice.vue";
import { communitySession, restoreCommunitySession } from "./api/communityApi";
import { accountReady, enterAsGuest, forgetAccount, hydrateAccount, isGuest } from "./data/accountSync";
import { restartStartup, startup } from "./data/startup";
import { ALL_STARTUP_STAGES } from "./data/startupStages";
import { handheldNoticeDue, handheldNoticeSeen } from "./utils/handheld";
import { RouterView } from "vue-router";
import { router } from "./router";
import "./style.css";

// Constellation도 주소로 바로 들어오면 3D 앱을 먼저 띄운 뒤 그 위에 연다: 유틸 버튼(음악·코덱스·커뮤니티·설정)이 함께 보이고,
// 장면 열기·리믹스가 바로 동작한다(router.js의 Constellation 경로가 3D 위에 페이지를 띄운다).
createApp({
  setup() {
    const app = shallowRef(null);
    // 첫 화면(/login): 로그인 파이프라인과 3D 로딩 파이프라인을 나눈다.
    // 로그인 창이 떠 있는 동안에는 천체 카탈로그만 미리 내려받고, 앱 코드 실행과 3D 앱을 띄우는 무거운 초기화
    // (텍스처·궤도·성간우주·모드 준비)는 로그인이나 게스트 시작으로 창이 닫힌 뒤에 시작한다.
    // 함께 돌리면 메인 스레드가 한 번에 1초 가까이 묶여 아이디·비밀번호 입력이 끊긴다.
    // 계정 기록을 읽는 UI(음악·코덱스 등)는 로그인이 끝나 기록이 채워진 뒤에 뜬다(accountReady).
    const gate = shallowRef("checking"); // checking | login | open
    let target = null; // 로그인 뒤에 갈 주소
    // 휴대폰·태블릿 안내: 로그인 여부와 상관없이 가장 먼저 띄운다. 뒤에서 로딩은 그대로 진행한다
    const notice = shallowRef(handheldNoticeDue());
    // 로그인 창에 입력하는 동안 뒤에 있는 앱의 단축키(Esc·F8·시간 조절 등)가 반응하지 않게 막는다.
    // 앱보다 먼저 등록한 캡처 단계 리스너라 가장 먼저 받는다. 기본 동작(글자 입력·Enter 제출)은 그대로 둔다
    const holdKeys = event => { if (gate.value !== "open") event.stopImmediatePropagation(); };
    for (const type of ["keydown", "keyup"]) window.addEventListener(type, holdKeys, true);

    // 로그인 창이 닫히길 기다린다(이미 열려 있으면 바로)
    const gateOpen = () => gate.value === "open" ? Promise.resolve()
      : new Promise(resolve => { const stop = watch(gate, value => { if (value === "open") { stop(); resolve(); } }); });

    async function load() {
      try {
        await loadAtlasCatalog("clusters");
        // 앱 코드를 처음 실행(모듈 평가)하는 데만 메인 스레드가 1초 넘게 묶이므로 이것도 로그인 창이 닫힌 뒤에 한다
        await gateOpen();
        app.value = (await import("./main")).default;
        startup.stage = "textures";
      } catch (error) {
        console.error(error);
        startup.error = true;
      }
    }

    function retry() {
      restartStartup(app.value ? "textures" : "catalog");
      if (!app.value) void load();
    }

    async function open(signedIn) {
      if (signedIn) {
        try { await hydrateAccount(); } catch (error) { console.error(error); }
        // 로그아웃하면 이 계정의 기록을 브라우저에서 지우고 첫 화면으로
        let had = true;
        watch(communitySession, session => {
          if (had && !session) { forgetAccount(); location.reload(); }
          had = Boolean(session);
        });
      } else enterAsGuest();
      accountReady.value = true;
      gate.value = "open";
      if (router.currentRoute.value.meta.login) void router.replace(target ?? "/universe");
    }

    // 파이프라인 분리: 페이지(Constellation) 주소로 들어오면 페이지의 첫 내용(피드·첫 사진)이 먼저 뜨게 하고,
    // 그 뒤에 3D 로딩을 시작해 뒤에서 계속 돌린다. 둘이 동시에 시작하면 텍스처 내려받기·초기화가 피드를 붙잡는다.
    function startLoad() {
      if (!onPage()) { void load(); return; }
      let started = false;
      const go = () => {
        if (started) return;
        started = true;
        window.removeEventListener("atlas:page-ready", go);
        void load();
      };
      window.addEventListener("atlas:page-ready", go);
      setTimeout(go, 5000); // 페이지가 알리지 않아도 늦어도 이때는 시작한다
    }

    onMounted(async () => {
      startLoad();
      try { await restoreCommunitySession(); } catch { /* 서버가 꺼져 있으면 로그인 화면에서 게스트로 시작할 수 있다 */ }
      if (communitySession.value) void open(true);
      else if (isGuest()) void open(false);
      else {
        await router.isReady();
        const route = router.currentRoute.value;
        target = route.meta.login ? null : route.fullPath;
        if (!route.meta.login) void router.replace({ name: "login-gate" });
        gate.value = "login";
      }
    });

    // 3D 준비가 끝나기 전에 페이지(Constellation·그 위 코덱스)에서 모드로 나가려 하면, 로딩 화면 대신
    // 지금 화면을 그대로 둔 채 작은 진행 알림을 띄우고, 준비가 끝나면 그때 이동한다.
    const pendingLeave = shallowRef(null);
    router.beforeEach((to, from) => {
      if (!startup.loading || gate.value !== "open" || !from.meta.page || to.meta.page || to.meta.login) return true;
      pendingLeave.value = { path: to.fullPath, mode: Boolean(to.meta.mode) };
      return false;
    });
    watch(() => startup.loading, async loading => {
      const leave = pendingLeave.value;
      if (loading || !leave) return;
      pendingLeave.value = null;
      // 기다리는 동안 코덱스의 '우주에서 보기' 등으로 모드가 바뀌었을 수 있으니 모드 주소는 지금 모드로 다시 정한다
      const { modePath } = await import("./data/appRoute");
      void router.push(leave.mode ? modePath() : leave.path);
    });
    const progress = () => {
      const index = ALL_STARTUP_STAGES.findIndex(stage => stage.key === startup.stage);
      return Math.round(100 * Math.max(0, index) / Math.max(1, ALL_STARTUP_STAGES.length - 1));
    };

    // 페이지(Constellation) 주소는 3D 앱 준비를 기다리지 않고 바로 띄운다(새로고침해도 로딩 화면이 보이지 않는다).
    // 3D 앱은 그 뒤에서 계속 준비되고, 끝나면 유틸 버튼이 나타난다. 모드·코덱스 주소는 빈 화면이다.
    // 라우터가 첫 주소를 읽기 전에도 페이지 주소면 로딩 화면을 그리지 않도록 주소를 직접 본다
    const pagePath = /^\/constellation(\/|$)/;
    // 주소로 바로 들어왔을 때는 겹쳐 열 화면이 없으니 연출 없이 띄운다
    let coverMotion = false;
    router.afterEach((to, from) => { coverMotion = from.matched.length > 0; });
    const onPage = () => router.currentRoute.value.meta.page
      || pagePath.test(location.pathname.slice(import.meta.env.BASE_URL.length - 1));
    return () => [
      app.value && h(app.value),
      // Constellation은 3D 화면 위에 덮는 페이지라, 열고 닫을 때 서서히 겹치게만 한다(같은 레이아웃 안의 이동에는 걸리지 않는다)
      gate.value === "open" && h(RouterView, null, {
        default: ({ Component }) => h(Transition, {
          name: "page-cover",
          // 테마 색은 닫히는 연출이 끝난 뒤에 걷는다. 그사이 다시 열렸으면 그대로 둔다
          onAfterLeave: () => { if (!document.querySelector(".c-shell")) document.documentElement.classList.remove("constellation-page"); },
          css: coverMotion,
        }, () => (Component ? h(Component) : null)),
      }),
      h(Transition, {
        name: "launch",
        css: false,
        // 로딩 화면이 직접 끝내기 연출을 재생하고 끝나면 알린다
        onLeave: (el, done) => (el.__playExit && gate.value === "open" ? el.__playExit(done, el) : done()),
      // 로그인 창 아래에는 로딩 화면을 그리지 않는다(같은 배경을 로그인 창이 직접 그린다)
      }, () => startup.loading && gate.value !== "login" && !onPage() ? h(LoadingScreen, {
        stage: startup.stage,
        error: startup.error,
        onRetry: retry,
      }) : null),
      pendingLeave.value && startup.loading && h("div", { class: "leave-progress", role: "status" }, [
        h("span", "우주를 준비하고 있어요 · " + progress() + "%"),
        h("i", { style: { transform: `scaleX(${progress() / 100})` } }),
        h("button", { type: "button", onClick: () => { pendingLeave.value = null; } }, "취소"),
      ]),
      gate.value === "login" && h(LoginScreen, { onSignedIn: () => open(true), onGuest: () => open(false) }),
      notice.value && h(HandheldNotice, { onClose: () => { notice.value = false; handheldNoticeSeen(); } }),
    ];
  },
}).use(router).mount("#root");
