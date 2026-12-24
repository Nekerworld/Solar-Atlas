<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AssistantSprite from "./AsteriaSprite.vue";
import { gpuContext } from "../data/gpuContext";
import { startup } from "../data/startup";
import { store } from "../data/store";
import { settingsOpen } from "../data/preferences";
import { atlasContext, chromeHidden, groundChromeReady, viewMode } from "../data/viewMode";
import { pageCovered } from "../data/appRoute";
import { onAtlasGaze, onAtlasKey, onAtlasPick, onAtlasPointerDown } from "../scene/atlasSky";
import { timeShortcutForCode, timeShortcutForEvent } from "../utils/simulationControls";
import {
  TUTORIAL_AVOID_SELECTORS,
  activeScenario,
  activeStep,
  completeTutorialAction,
  finishTutorial,
  isTutorialActive,
  isTutorialDone,
  isTutorialSupportedMode,
  nextTutorialStep,
  odysseyBridge,
  pauseTutorial,
  prevTutorialStep,
  replayModeTutorial,
  resetTutorials,
  resolveModeTutorialId,
  setTutorialsDisabled,
  startTutorial,
  tutorialState,
  tryStartTutorial,
} from "../data/tutorials";

const props = defineProps({
  codexOpen: Boolean,
  atlasOpen: Boolean, // 아틀라스 대화창이 실제로 보이며 펼쳐져 있는지
  screenshotMode: Boolean,
  plannerEntering: Boolean,
});

// 어느 모드에서나 카드가 가리지 않을 곳
const COMMON_AVOID = [".chat-dock-handle", ".mode-switch", ".music-trigger", ".codex-trigger", ".community-trigger", ".settings-trigger"];

// 누르거나 값을 바꾸면 해 본 것으로 치는 곳: { 단계의 action: 선택자 }
const TOUCH_TARGETS = {
  "universe-mode-switch": ".mode-switch",
  "ground-timeline": ".observation-timeline",
  "planner-conditions": ".conditions-stack",
  "genesis-timeline": ".genesis-view .gx-docbar",
  "genesis-panel": ".genesis-view .gx-handle",
  "sandbox-time": ".sandbox-view .sx-dock",
  "sandbox-pick-card": ".sandbox-view .sx-shelf-cards",
  "sandbox-place-body": ".sandbox-view .sandbox-scene",
  "chronicle-chapter": ".mission-stage .chapters",
  "chronicle-camera": ".mission-stage .stage-tools .seg",
};
const CODEX_ENTRY = ".atlas-codex[open] .codex-hero, .atlas-codex[open] .codex-entry-overview, .atlas-codex[open] .codex-article";
// 글을 적는 도중이 아니라 보냈을 때 해 본 것으로 치는 곳
const SUBMIT_TARGETS = {
  "planner-asteria": ".asteria-dock .composer",
  "atlas-ask": "#atlas-chat-stack .chat-search",
};
// 시간 단축키(스페이스바·숫자)로도 해 볼 수 있는 단계
const TIME_KEY_ACTIONS = ["ground-timeline", "genesis-timeline", "sandbox-time"];

const step = activeStep;
const loginVisible = ref(Boolean(document.querySelector(".login-screen")));

// === 모드 안의 하위 상태: 안내를 고르고, 자리를 벗어난 안내를 멈추는 데 쓴다 ===
const plannerTab = ref("tonight");
const plannerResultOpen = ref(false);
const genesisStageOpen = ref(false);
const chronicleStageOpen = ref(false);
const communityPostOpen = ref(false);

function refreshSubStates() {
  const has = selector => Boolean(document.querySelector(selector));
  const planner = viewMode.value === "planner";
  plannerTab.value = store.planner.tab || "tonight";
  plannerResultOpen.value = planner && plannerTab.value === "chat" && isOnScreen(document.querySelector(".planner .planner-result"));
  genesisStageOpen.value = viewMode.value === "genesis" && has(".genesis-view .gx-back");
  chronicleStageOpen.value = viewMode.value === "chronicle" && has(".mission-stage");
  communityPostOpen.value = pageCovered.value && has(".c-shell article.detail");
}

const context = () => ({
  universe: store.universe,
  observerBody: store.planner.observerBody,
  plannerTab: plannerTab.value,
  plannerResultOpen: plannerResultOpen.value,
  genesisStageOpen: genesisStageOpen.value,
  chronicleStageOpen: chronicleStageOpen.value,
  communityPostOpen: communityPostOpen.value,
});

// 지금 안내할 대상. 도감과 커뮤니티는 화면을 덮으므로 열려 있으면 늘 그 모드다.
// 아틀라스 창은 화면을 덮지 않아, 아틀라스 안내를 마친 뒤에는 원래 모드의 안내를 잇는다.
const effectiveMode = computed(() => {
  if (props.codexOpen) return "codex";
  if (pageCovered.value) return "community";
  if (props.atlasOpen && !settingsOpen.value && (tutorialState.activeId === "atlas:main" || !isTutorialDone("atlas:main"))) return "atlas";
  return viewMode.value;
});

const screenReady = computed(() => {
  const mode = effectiveMode.value;
  // Constellation은 3D를 준비하는 동안에도 읽을 수 있다
  if ((startup.loading && !pageCovered.value) || loginVisible.value || props.screenshotMode || settingsOpen.value || gpuContext.slowNotice) return false;
  if (chromeHidden.value && !(mode === "chronicle" && chronicleStageOpen.value)) return false;
  if (mode === "ground") return groundChromeReady.value;
  if (mode === "planner") return !props.plannerEntering;
  if (mode === "odyssey") return odysseyBridge.ready && !odysseyBridge.menuOpen && !odysseyBridge.hangarOpen;
  return isTutorialSupportedMode(mode);
});

const visible = computed(() => screenReady.value && activeScenario.value?.mode === effectiveMode.value);

// 안내마다 띄워 둘 수 있는 상태. 여기 없는 안내는 모드가 같으면 계속 둔다
const atScale = id => () => resolveModeTutorialId("solar", context()) === id;
const PLACES = {
  "solar:interstellar": atScale("solar:interstellar"),
  "solar:stellar": atScale("solar:stellar"),
  "solar:cosmic": atScale("solar:cosmic"),
  "ground:exoSurface": () => resolveModeTutorialId("ground", context()) === "ground:exoSurface",
  "planner:main": () => plannerTab.value === "tonight",
  "planner:chat": () => plannerTab.value === "chat",
  "planner:events": () => plannerTab.value === "events",
  "planner:plans": () => plannerTab.value === "plans",
  "planner:results": () => plannerResultOpen.value,
  "genesis:main": () => !genesisStageOpen.value,
  "genesis:stage": () => genesisStageOpen.value,
  "chronicle:main": () => !chronicleStageOpen.value,
  "chronicle:stage": () => chronicleStageOpen.value,
  "community:main": () => !communityPostOpen.value,
  "community:post": () => communityPostOpen.value,
  "odyssey:spaceWarp": () => tutorialState.actionDone || (odysseyBridge.inSpaceWarpReady && !odysseyBridge.photoMode),
  "odyssey:approach": () => odysseyBridge.approachActive && !odysseyBridge.photoMode,
  "odyssey:photoMode": () => odysseyBridge.photoMode,
};
// 이 상태로 넘어갔다면 안내의 목적을 이룬 것이다
const REACHED = {
  "genesis:main": () => genesisStageOpen.value,
  "chronicle:main": () => chronicleStageOpen.value,
  "atlas:main": () => !props.atlasOpen && (tutorialState.actionDone || step.value?.id === "atlas-fold"),
  "odyssey:approach": () => performance.now() - shownAt > 4000,
};

let startTimer = 0;
let shownAt = 0;

function leaveIfGone() {
  const id = tutorialState.activeId;
  if (!id) return;
  const mode = effectiveMode.value;
  const sameMode = activeScenario.value?.mode === mode;
  if (sameMode && (PLACES[id]?.() ?? true)) return;
  if (id === "community:main") completeTutorialAction("community-open-post");
  if (REACHED[id]?.() || (id === "solar:main" && step.value.id === "mode-switch" && !["codex", "community", "atlas"].includes(mode))) finishTutorial();
  else pauseTutorial({ advance: !sameMode && step.value.handoff === mode });
}

// 오디세이에 들어올 때 워프할 수 있는 상태가 잠깐 켜지므로 한동안 이어질 때만 안내한다
function scheduleStart() {
  clearTimeout(startTimer);
  if (!screenReady.value) return;
  startTimer = setTimeout(() => {
    if (!screenReady.value) return;
    refreshSubStates();
    const id = resolveModeTutorialId(effectiveMode.value, context(), { preferMainIfUndone: true });
    if (id) tryStartTutorial(id);
  }, viewMode.value === "odyssey" && odysseyBridge.inSpaceWarpReady && isTutorialDone("odyssey:main") ? 2500 : 700);
}

watch(
  [
    screenReady, isTutorialActive, effectiveMode, plannerTab, plannerResultOpen, genesisStageOpen, chronicleStageOpen, communityPostOpen,
    () => props.atlasOpen,
    () => store.universe.spaceId, () => store.universe.interstellarLevel, () => store.universe.stellarSystemId,
    () => store.planner.observerBody,
    () => odysseyBridge.photoMode, () => odysseyBridge.approachActive, () => odysseyBridge.descending, () => odysseyBridge.inSpaceWarpReady,
  ],
  () => {
    nextTick(syncModeObserver);
    leaveIfGone();
    scheduleStart();
  },
  { immediate: true },
);

// body의 직계 자식(로그인 화면·모달)과 지금 모드의 컨테이너만 지켜본다. 성간우주 이름표는 매 프레임 바뀌어 전체를 보면 느려진다
const MODE_ROOTS = { planner: ".planner", genesis: ".genesis-view", chronicle: ".chronicle-view", sandbox: ".sandbox-view", community: ".c-shell" };
let bodyObserver;
let modeObserver;
let observedRoot = null;

function syncModeObserver() {
  const root = document.querySelector(MODE_ROOTS[pageCovered.value ? "community" : viewMode.value] ?? "#none");
  refreshSubStates();
  if (root === observedRoot) return;
  modeObserver?.disconnect();
  observedRoot = root;
  if (!root) return;
  modeObserver = new MutationObserver(() => {
    refreshSubStates();
    if (visible.value) scheduleMeasure();
  });
  modeObserver.observe(root, { childList: true, subtree: true });
}

// === 단계 이동 ===
const stepCount = computed(() => activeScenario.value?.steps.length ?? 0);
const isFirst = computed(() => tutorialState.stepIndex === 0);
const isLast = computed(() => tutorialState.stepIndex >= stepCount.value - 1);
const showDone = computed(() => Boolean(tutorialState.actionDone && step.value?.done));
const heading = computed(() => (showDone.value && step.value.doneTitle) || step.value?.title);
const bodyLines = computed(() => ((showDone.value ? step.value.done : step.value?.body) || "").split("\n"));
const nextLabel = computed(() => step.value?.next ?? (isLast.value ? (stepCount.value > 1 ? "마치기" : "알겠어요") : "다음"));
const available = item => !item?.requires || Boolean(document.querySelector(item.requires));

// 화면에 없는 것을 설명하는 단계는 건너뛴다
function goNext() {
  do nextTutorialStep(); while (step.value && !available(step.value));
}
function goPrev() {
  const steps = activeScenario.value.steps.slice(0, tutorialState.stepIndex);
  if (steps.some(available)) do prevTutorialStep(); while (!available(step.value));
}

// 해 본 단계는 손을 멈추면 넘어간다. 계속 만지는 동안은 기다리되 너무 오래 붙들지 않는다
const QUIET_MS = 1300;
const LONGEST_MS = 5000;
let advanceTimer = 0;
let doneAt = 0;
let pointerHeld = false;

function armAdvance() {
  clearTimeout(advanceTimer);
  if (!tutorialState.actionDone || !visible.value || step.value?.done || step.value?.handoff) return;
  const left = Math.max(0, doneAt + LONGEST_MS - performance.now());
  advanceTimer = setTimeout(() => (pointerHeld && left > 0 ? armAdvance() : goNext()), Math.min(QUIET_MS, left));
}

watch([visible, () => tutorialState.actionDone, () => tutorialState.activeId, () => tutorialState.stepIndex], ([, done], [, wasDone] = []) => {
  if (done && !wasDone) doneAt = performance.now();
  armAdvance();
});

// === 강조와 카드 위치 ===
const CARD_WIDTH = 372;
const spots = ref([]);
const tracking = ref(false);
const layerRef = ref(null);
const cardRef = ref(null);
const cardPos = ref({ left: 24, top: 24, width: CARD_WIDTH });
const dragging = ref(false);
let dragged = false;
let layoutFrame = 0;
let trackFrame = 0;
let trackUntil = 0;
let settleTimers = [];

const cardStyle = computed(() => Object.fromEntries(Object.entries(cardPos.value).map(([key, value]) => [key, `${Math.round(value)}px`])));
const highLayer = computed(() => props.codexOpen || pageCovered.value);

function isOnScreen(el) {
  if (!el || el.closest("[inert]")) return false;
  const box = el.getBoundingClientRect();
  if (box.width < 4 || box.height < 4 || box.bottom <= 0 || box.top >= innerHeight || box.right <= 0 || box.left >= innerWidth) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0;
}

function rectsOf(selectors, { pad = 8, firstMatchOnly = false } = {}) {
  const rects = [];
  for (const selector of selectors ?? []) {
    for (const el of document.querySelectorAll(selector)) {
      if (!isOnScreen(el)) continue;
      const box = el.getBoundingClientRect();
      const left = Math.max(4, box.left - pad);
      const top = Math.max(4, box.top - pad);
      const width = Math.min(innerWidth - 4, box.right + pad) - left;
      const height = Math.min(innerHeight - 4, box.bottom + pad) - top;
      const round = parseFloat(getComputedStyle(el).borderTopLeftRadius) >= (getComputedStyle(el).borderTopLeftRadius.endsWith("%") ? 45 : Math.min(box.width, box.height) * 0.45);
      rects.push({ left, top, width, height, radius: round || el.classList.contains("mode-switch") ? Math.min(width, height) / 2 : 14 });
    }
    if (rects.length && firstMatchOnly) break;
  }
  return rects;
}

function joinRects(rects) {
  const left = Math.min(...rects.map(r => r.left));
  const top = Math.min(...rects.map(r => r.top));
  return {
    left, top, radius: 22,
    width: Math.max(...rects.map(r => r.left + r.width)) - left,
    height: Math.max(...rects.map(r => r.top + r.height)) - top,
  };
}

const overlap = (a, b) =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

function measure(moveCard = true) {
  if (!visible.value) {
    spots.value = [];
    return;
  }
  const panel = tutorialState.actionDone && step.value.panelSelector ? rectsOf([step.value.panelSelector]) : [];
  const found = panel.length ? panel : rectsOf(step.value.selectors, step.value);
  const next = step.value.joined && found.length ? [joinRects(found)] : found;
  if (JSON.stringify(next) !== JSON.stringify(spots.value)) spots.value = next;
  if (moveCard) placeCard();
}

function placeCard() {
  const width = Math.min(CARD_WIDTH, innerWidth - 24);
  const height = cardRef.value?.offsetHeight || 190;
  const edge = 16;
  const gap = 18;
  const fit = (left, top) => ({
    left: Math.max(edge, Math.min(innerWidth - width - edge, left)),
    top: Math.max(edge, Math.min(innerHeight - height - edge, top)),
    width,
    height,
  });
  if (dragged) {
    cardPos.value = { ...fit(cardPos.value.left, cardPos.value.top), height: undefined };
    return;
  }
  const centerX = (innerWidth - width) / 2;
  const centerY = (innerHeight - height) / 2;
  const low = innerHeight - height - 116;
  const right = innerWidth - width - 24;
  const rects = spots.value;
  const obstacles = [...rectsOf([...(props.codexOpen ? [] : COMMON_AVOID), ...TUTORIAL_AVOID_SELECTORS[activeScenario.value.mode]], { pad: 6 }), ...rects];
  // 화면 아래 가운데에 재생 막대 같은 것이 있으면 그 바로 위에 놓는다
  const barTop = Math.min(innerHeight, ...obstacles
    .filter(rect => rect.top > innerHeight * 0.6 && rect.left < centerX + width && rect.left + rect.width > centerX)
    .map(rect => rect.top));
  const spot = {
    "bottom-center": [centerX, Math.min(low, barTop - height - 12)],
    "bottom-left": [Math.max(110, innerWidth * 0.12), low],
    "bottom-right": [right, low],
    "top-right": [right, 24],
    "middle-right": [right, centerY],
    "middle-left": [24, centerY],
    center: [centerX, centerY],
  };
  if (rects.length) {
    const minX = Math.min(...rects.map(r => r.left));
    const minY = Math.min(...rects.map(r => r.top));
    const maxX = Math.max(...rects.map(r => r.left + r.width));
    const maxY = Math.max(...rects.map(r => r.top + r.height));
    // 패널의 한 줄만 강조했으면 그 줄이 아니라 패널 아래에 놓는다
    const panelBottom = Math.max(maxY, ...obstacles.filter(rect => rects.some(r => overlap(rect, r))).map(rect => rect.top + rect.height));
    Object.assign(spot, {
      right: [maxX + gap, (minY + maxY - height) / 2],
      left: [minX - width - gap, (minY + maxY - height) / 2],
      top: [(minX + maxX - width) / 2, minY - height - gap],
      bottom: [(minX + maxX - width) / 2, panelBottom + gap],
    });
  }
  // 원하는 자리를 먼저 보고, 무언가를 가리면 가장 덜 가리는 자리로 옮긴다
  const wanted = spot[step.value.placement] ?? spot["bottom-center"];
  const candidates = [wanted, ...Object.values(spot)].map(([left, top]) => fit(left, top));
  const hidden = candidates.map(item => obstacles.reduce((sum, rect) => sum + overlap(item, rect), 0));
  const best = candidates[hidden.indexOf(Math.min(...hidden))];
  cardPos.value = { left: best.left, top: best.top, width };
}

function scheduleMeasure() {
  if (layoutFrame) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = 0;
    measure();
  });
}

// 창이 열리고 접히는 동안 자리가 바뀌므로 움직임이 끝날 때까지 몇 번 더 잰다
function settle() {
  nextTick(scheduleMeasure);
  settleTimers.forEach(clearTimeout);
  settleTimers = [160, 420, 800].map(ms => setTimeout(scheduleMeasure, ms));
}

// 모드 전환 버튼은 마우스를 올리면 커진다. 커지는 동안 강조도 같이 키운다
function onModeSwitchMove(event) {
  if (visible.value && step.value.selectors?.includes(".mode-switch") && event.target.closest?.(".mode-switch")) track(320);
}

// 움직이는 것은 매 프레임 따라간다
function track(ms) {
  trackUntil = performance.now() + ms;
  tracking.value = true;
  if (trackFrame) return;
  const tick = now => {
    measure(false);
    trackFrame = visible.value && now < trackUntil ? requestAnimationFrame(tick) : 0;
    if (!trackFrame) tracking.value = false;
  };
  trackFrame = requestAnimationFrame(tick);
}

// 단계를 시작할 때의 상태. 해 보았는지는 여기서 얼마나 달라졌는지로 안다
let baseline = {};
let dragStart = null;
let gazeStart = null;
let gaze = null;

// 도감은 최상위 층의 <dialog>라 바깥 요소를 누를 수 없다. 카드를 도감 안에 두고 popover로 띄운다
const inCodex = computed(() => visible.value && props.codexOpen);
const teleportTarget = computed(() => (inCodex.value && document.querySelector(".atlas-codex[open]") ? ".atlas-codex[open]" : "body"));

function syncPopover() {
  const layer = layerRef.value;
  if (!layer?.showPopover) return;
  const open = layer.matches(":popover-open");
  if (inCodex.value && !open) layer.showPopover();
  else if (!inCodex.value && open) layer.hidePopover();
}

watch([visible, inCodex, () => tutorialState.activeId, () => tutorialState.stepIndex], () => {
  dragged = false;
  if (visible.value && !shownAt) shownAt = performance.now();
  if (!visible.value) shownAt = 0;
  if (visible.value && !available(step.value)) {
    goNext();
    return;
  }
  document.body.classList.toggle("tutorial-show-labels", Boolean(visible.value && step.value.showLabels));
  captureBaseline();
  nextTick(syncPopover);
  settle();
}, { immediate: true });

// 해 본 뒤에 열린 창은 천체를 따라 움직이기도 한다
watch(() => visible.value && tutorialState.actionDone && Boolean(step.value.panelSelector), moving => {
  if (moving) track(Infinity);
  else trackUntil = 0;
});

watch(
  [
    () => tutorialState.actionDone, () => props.atlasOpen,
    () => store.appSettings.solarCalloutBody, () => store.appSettings.nearbyCalloutId, () => atlasContext.ground?.name,
  ],
  settle,
);

let cardDrag = null;
function onCardDown(event) {
  if (event.button !== 0 || event.target.closest("button")) return;
  event.preventDefault();
  dragged = true;
  dragging.value = true;
  cardDrag = { x: event.clientX - cardPos.value.left, y: event.clientY - cardPos.value.top };
  event.currentTarget.setPointerCapture(event.pointerId);
}
function onCardMove(event) {
  if (!cardDrag) return;
  cardPos.value = { ...cardPos.value, left: event.clientX - cardDrag.x, top: event.clientY - cardDrag.y };
  placeCard();
}
function onCardUp() {
  cardDrag = null;
  dragging.value = false;
}

// === 해 보았는지 알아보기 ===
function captureBaseline() {
  dragStart = null;
  gazeStart = null;
  baseline = {
    distance: store.appSettings.cameraDistance,
    ground: atlasContext.ground?.name,
  };
}

function did(action) {
  if (visible.value && step.value.action === action) completeTutorialAction(action);
}

watch(() => [store.appSettings.cameraDistance, store.appSettings.zoomRequest, store.universe.spaceId, store.universe.interstellarLevel],
  ([distance, request, space], [, , lastSpace]) => {
    if (request || space !== lastSpace || Math.abs(distance - baseline.distance) / Math.max(baseline.distance, 1e-6) >= 0.12) did("universe-zoom");
  });
watch(() => [store.userSettings.focusedBody, store.appSettings.solarCalloutBody, store.universe.selectedId, store.appSettings.nearbyCalloutId],
  (now, before) => { if (now.some((value, i) => value && value !== before[i])) did("universe-select-body"); });
watch(() => [store.userSettings.timeSpeedModifier, store.universe.nearbySpeed], () => did("universe-speed"));
watch(() => props.atlasOpen, open => did(open ? "atlas-open-chat" : "atlas-fold-chat"), { flush: "sync" });
watch(() => atlasContext.ground?.name, name => { if (name && name !== baseline.ground) nextTick(() => did("ground-pick")); });

const ODYSSEY_STATES = { "odyssey-thrust": "thrusting", "odyssey-boost": "boosting", "odyssey-takeoff": "airborne", "odyssey-warp": "warping" };
watch(() => visible.value && Boolean(odysseyBridge[ODYSSEY_STATES[step.value?.action]]), doing => { if (doing) did(step.value.action); });

const inCard = target => Boolean(cardRef.value?.contains(target));

function touch(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!visible.value || !target || inCard(target)) return;
  const selector = TOUCH_TARGETS[step.value.action];
  if (selector && target.closest(selector)) did(step.value.action);
  armAdvance();
}

function onSubmit(event) {
  const selector = SUBMIT_TARGETS[step.value?.action];
  if (selector && event.target.matches(selector)) did(step.value.action);
}
// 도감 자료는 누른 뒤 조금 늦게 그려지고, 천체 카드에서 열면 처음부터 나와 있다
let codexObserver;
function noticeCodexEntry() {
  if (document.querySelector(CODEX_ENTRY)) did("codex-open-entry");
}
watch(() => inCodex.value && step.value.action === "codex-open-entry" && !tutorialState.actionDone, waiting => {
  codexObserver?.disconnect();
  const dialog = waiting && document.querySelector(".atlas-codex[open]");
  if (!dialog) return;
  codexObserver = new MutationObserver(noticeCodexEntry);
  codexObserver.observe(dialog, { childList: true, subtree: true });
  noticeCodexEntry();
}, { flush: "post" });
function onClick(event) {
  if (event.target.closest?.("#atlas-chat-stack .chat-suggestions button")) did("atlas-ask");
}

function onPointerDown(event) {
  if (inCard(event.target)) return;
  pointerHeld = true;
  touch(event);
  if (event.button === 0 && event.target.closest?.(".solar-viewport, canvas")) dragStart = { x: event.clientX, y: event.clientY };
  if (visible.value) settle();
}
function onPointerMove(event) {
  if (dragStart && Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y) > 36) {
    dragStart = null;
    did("drag-view");
  }
}
function onPointerUp() {
  pointerHeld = false;
  dragStart = null;
  armAdvance();
}
function onWheel(event) {
  if (inCard(event.target)) return;
  did("universe-zoom");
  armAdvance();
}

function onKeyDown(event) {
  if (!visible.value) return;
  const typing = event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]");
  // 조종 중에는 마우스가 잠겨 카드를 누를 수 없으므로 Enter로 넘긴다
  if (viewMode.value === "odyssey" && event.code === "Enter" && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey &&
      !odysseyBridge.catalogOpen && !typing && !event.target.closest?.("button")) {
    event.preventDefault();
    goNext();
    return;
  }
  // 두 대화창은 Enter를 submit 없이 직접 처리한다
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && typing && event.target.value?.trim() && event.target.form?.matches(SUBMIT_TARGETS[step.value.action] ?? "#none")) {
    did(step.value.action);
  }
  if (timeShortcutForEvent(event) !== undefined) onTimeKey();
  armAdvance();
}
function onTimeKey() {
  if (TIME_KEY_ACTIONS.includes(step.value?.action)) did(step.value.action);
}

const listeners = [
  ["resize", scheduleMeasure],
  ["keydown", onKeyDown],
  ["input", touch],
  ["change", touch],
  ["pointerdown", onPointerDown],
  ["pointermove", onPointerMove],
  ["pointerup", onPointerUp],
  ["pointercancel", onPointerUp],
  ["wheel", onWheel],
  ["pointerover", onModeSwitchMove],
  ["pointerout", onModeSwitchMove],
  ["transitionrun", onModeSwitchMove],
  ["submit", onSubmit],
  ["click", onClick],
];
const listenerOptions = { capture: true, passive: true };
let unsubscribe = [];

onMounted(() => {
  bodyObserver = new MutationObserver(() => {
    loginVisible.value = Boolean(document.querySelector(".login-screen"));
    if (visible.value) scheduleMeasure();
  });
  bodyObserver.observe(document.body, { childList: true });
  for (const [type, listener] of listeners) window.addEventListener(type, listener, type === "keydown" ? true : listenerOptions);
  // 플라네타리움의 하늘은 iframe이라 끌기와 선택을 따로 알려 준다
  unsubscribe = [
    onAtlasPick(({ pick }) => { if (pick) did("ground-pick"); }),
    onAtlasKey(({ code, key }) => { if (timeShortcutForCode(code, key) !== undefined) onTimeKey(); }),
    onAtlasPointerDown(() => { gazeStart = gaze; }),
    onAtlasGaze(now => {
      gaze = now;
      if (gazeStart && Math.abs(((now.azimuth - gazeStart.azimuth + 540) % 360) - 180) + Math.abs(now.altitude - gazeStart.altitude) > 6) {
        gazeStart = null;
        did("drag-view");
      }
    }),
  ];
  if (import.meta.env.DEV) {
    window.__solarTutorial = {
      start: (id = "solar:main") => startTutorial(id, { force: true }),
      replay: () => replayModeTutorial(effectiveMode.value, context()),
      reset: () => resetTutorials(),
      state: tutorialState,
    };
  }
});

onBeforeUnmount(() => {
  document.body.classList.remove("tutorial-show-labels");
  bodyObserver?.disconnect();
  codexObserver?.disconnect();
  modeObserver?.disconnect();
  unsubscribe.forEach(stop => stop());
  [startTimer, advanceTimer, ...settleTimers].forEach(clearTimeout);
  cancelAnimationFrame(layoutFrame);
  cancelAnimationFrame(trackFrame);
  for (const [type, listener] of listeners) window.removeEventListener(type, listener, true);
});
</script>

<template>
  <Teleport :to="teleportTarget">
    <div v-if="visible" ref="layerRef" :popover="inCodex ? 'manual' : undefined" class="tutorial-layer"
      :class="{ 'is-high-layer': highLayer, 'is-tracking': tracking }">
      <svg v-if="step.dim" class="tutorial-dim" aria-hidden="true">
        <mask id="tutorial-holes">
          <rect width="100%" height="100%" fill="#fff" />
          <rect v-for="(spot, i) in spots" :key="i" :x="spot.left" :y="spot.top" :width="spot.width" :height="spot.height" :rx="spot.radius" fill="#000" />
        </mask>
        <rect width="100%" height="100%" mask="url(#tutorial-holes)" />
      </svg>
      <div v-for="(spot, i) in spots" :key="`${tutorialState.activeId}-${step.id}-${i}`" class="tutorial-spot" aria-hidden="true"
        :style="{ left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px`, borderRadius: `${spot.radius}px` }" />

      <aside ref="cardRef" class="tutorial-card" :class="{ 'is-dragging': dragging }" :style="cardStyle" role="dialog" :aria-label="activeScenario.label"
        @pointerdown="onCardDown" @pointermove="onCardMove" @pointerup="onCardUp" @lostpointercapture="onCardUp">
        <AssistantSprite :key="`${step.id}-${tutorialState.actionDone}`" character="atlas" motion="reply" class="tutorial-face" />
        <div class="tutorial-text" aria-live="polite">
          <h3>{{ heading }}</h3>
          <p v-for="line in bodyLines" :key="line">{{ line }}</p>
        </div>
        <footer>
          <button type="button" class="t-quiet" @click="finishTutorial" v-if="stepCount > 1 && !isLast">건너뛰기</button>
          <button type="button" class="t-quiet" title="설정의 일반에서 다시 켤 수 있어요" @click="setTutorialsDisabled(true)" v-if="isFirst">안내 모두 끄기</button>
          <span v-if="stepCount > 1" class="t-count" :aria-label="`${stepCount}단계 중 ${tutorialState.stepIndex + 1}단계`">{{ tutorialState.stepIndex + 1 }} / {{ stepCount }}</span>
          <button v-if="!isFirst" type="button" class="t-back" @click="goPrev">이전</button>
          <button type="button" class="t-next" :class="{ 'is-done': tutorialState.actionDone }" @click="goNext">
            <svg v-if="tutorialState.actionDone" viewBox="0 0 12 10" aria-label="해 봤어요"><path d="M1 5l3.5 3.5L11 1.5" /></svg>{{ nextLabel }}<kbd v-if="viewMode === 'odyssey'">Enter</kbd>
          </button>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.tutorial-layer { position: fixed; inset: 0; z-index: 360; pointer-events: none; }
.tutorial-layer.is-high-layer { z-index: 1200; }
.tutorial-layer[popover] { width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: visible; }

.tutorial-dim { position: absolute; inset: 0; width: 100%; height: 100%; animation: tutorial-fade 240ms ease both; }
.tutorial-dim > rect { fill: #04081299; }

.tutorial-spot { position: absolute; border: 2px solid #ffb475; box-shadow: 0 0 20px #ffa86455; transition: left 220ms ease, top 220ms ease, width 220ms ease, height 220ms ease;
  animation: tutorial-fade 240ms ease both, tutorial-glow 2s ease-in-out 240ms infinite; }
.is-tracking .tutorial-spot { transition: none; }

.tutorial-card { position: absolute; box-sizing: border-box; display: grid; grid-template-columns: 58px 1fr; gap: 0 12px; padding: 16px 16px 12px 14px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-l);
  background: var(--atlas-panel); box-shadow: 0 18px 46px #000a; color: #eceef3; pointer-events: auto; cursor: grab; user-select: none; touch-action: none;
  transition: left 220ms ease, top 220ms ease; animation: tutorial-rise 260ms cubic-bezier(.2, .8, .3, 1) both; }
.tutorial-card.is-dragging { cursor: grabbing; transition: none; }
.tutorial-face { --asteria-sprite-width: 58px; align-self: start; }
.tutorial-text { min-height: 74px; }
.tutorial-text h3 { margin: 0 0 6px; color: #fff; font-size: 16px; font-weight: 700; line-height: 1.4; word-break: keep-all; }
.tutorial-text p { margin: 0; color: #cdd2dd; font-size: 14px; line-height: 1.6; word-break: keep-all; overflow-wrap: anywhere; }
.tutorial-text p + p { margin-top: 6px; }

.tutorial-card footer { grid-column: 1 / -1; display: flex; align-items: center; gap: 6px; margin-top: 12px; }
.tutorial-card footer button { flex: none; height: 32px; padding: 0 10px; border: 0; border-radius: var(--atlas-radius-m); background: none; color: #9aa3b3; font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer; }
.tutorial-card footer button:hover { color: #fff; background: #ffffff14; }
.tutorial-card footer button:focus-visible { outline: 2px solid #ffb475; outline-offset: 2px; }
.tutorial-card footer .t-quiet { padding: 0 6px; font-size: 12.5px; }
.t-count { margin-left: auto; color: #858d9c; font-size: 12px; font-variant-numeric: tabular-nums; }
.tutorial-card footer .t-next { display: inline-flex; align-items: center; gap: 6px; padding: 0 16px; background: #ffb475; color: #1c1207; font-weight: 700; }
.tutorial-card footer .t-next:hover { background: #ffc794; color: #1c1207; }
.t-count + .t-next, .t-quiet:last-of-type + .t-next { margin-left: 4px; }
.tutorial-card footer .t-next:first-child, .t-quiet + .t-next { margin-left: auto; }
.t-next svg { width: 12px; height: 10px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; animation: tutorial-fade 200ms ease both; }
.t-next kbd { padding: 1px 5px; border-radius: var(--atlas-radius-s); background: #1c120722; font: inherit; font-size: 11px; }

@keyframes tutorial-fade { from { opacity: 0; } }
@keyframes tutorial-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes tutorial-glow { 50% { box-shadow: 0 0 30px #ffa864aa; } }

@media (prefers-reduced-motion: reduce) {
  .tutorial-dim, .tutorial-spot, .tutorial-card, .t-next svg { transition: none; animation: none; }
}
</style>

<style>
/* 버튼 이름은 마우스를 올려야 보인다. 버튼을 소개하는 단계에서는 늘 보여 준다 */
.tutorial-show-labels .atlas-control-label { opacity: 1; }
</style>
