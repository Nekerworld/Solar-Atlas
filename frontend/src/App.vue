<script setup>
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch, watchEffect, shallowRef } from "vue";
import { isLowQuality, preferences, settingsOpen } from "./data/preferences";
import { onAtlasKey } from "./scene/atlasSky";
import DebugPanel from "./components/DebugPanel.vue";
import GpuContextNotice from "./components/GpuContextNotice.vue";
import GpuAccelerationNotice from "./components/GpuAccelerationNotice.vue";
import ModeTutorialOverlay from "./components/ModeTutorialOverlay.vue";
import { isTutorialActive } from "./data/tutorials";
import AppSettings from "./components/AppSettings.vue";
import AtlasCodex from "./components/AtlasCodex.vue";
import CommunityPanel from "./components/CommunityPanel.vue";
import ExternalLinkDialog from "./components/ExternalLinkDialog.vue";
import AtlasToast from "./components/AtlasToast.vue";
import { accountKey, openCommunity } from "./api/communityApi";
import { pauseVisibleAtlas } from "./scene/atlasSky";
import { canShareScene, captureScene, remixSource, SCENE_MODES } from "./data/sceneShare";
import { useRoute, useRouter } from "vue-router";
import { accountReady } from "./data/accountSync";
import { pageCovered } from "./data/appRoute";

const communityEnabled = import.meta.env.MODE !== "static";
// Constellation(페이지 라우트) 위에서는 유틸 버튼이 Solar Atlas로 돌아가는 버튼이 된다
const onConstellation = computed(() => !!route.meta.page);
const toAtlas = () => import("./constellation/atlasBridge").then(module => module.backToAtlas());
if (!communityEnabled) document.documentElement.style.setProperty("--atlas-community-slot", "0");
import MusicPlayer from "./components/MusicPlayer.vue";
import ModeSwitch from "./components/ModeSwitch.vue";
import ModePreparationNotice from "./components/ModePreparationNotice.vue";
import { backgroundModes, modeComponents, modeStatus, prepareMode } from "./data/modePreparation";
import { startup } from "./data/startup";
import SolarView from "./views/SolarView.vue";
import { chromeHidden, chromePeek, finishUniverseReturn, groundChromeReady, groundCoversUniverse, viewMode, viewTransition } from "./data/viewMode";
import { enterMode, leaveGround, leaveOdyssey, leavePlanner } from "./scene/viewTransitions";
import { playSound } from "./data/sound";

const appReady = computed(() => !startup.loading);
const router = useRouter();
const route = useRoute();
// Constellation이 3D 화면을 덮는 동안 유니버스·천구 렌더를 쉰다(돌아오면 다시 불러오지 않고 바로 이어서 그린다).
watch(pageCovered, covered => { if (viewMode.value === "ground") pauseVisibleAtlas(covered); });
// Constellation이 덮여 있어도 유틸 버튼(음악·코덱스·커뮤니티·설정)은 위에 보이고, 모드 스위치는 서서히 사라진다
watch(pageCovered, covered => document.body.classList.toggle("page-covered", covered), { immediate: true });
const atlasEnabled = import.meta.env.MODE !== "static" && import.meta.env.VITE_ENABLE_ATLAS !== "false";
const ChatDock = atlasEnabled ? defineAsyncComponent(() => import("./components/ChatDock.vue")) : null;
// 아틀라스 챗봇: 유니버스(태양계·성간우주), 플라네타리움, 크로니클 첫 화면에만 둔다.
// 크로니클 3D 재현 중에는 chromeHidden으로 숨고, 플래너는 아스테리아 챗봇을 쓴다.
const atlasModes = new Set(["solar", "ground", "chronicle"]);
const atlasVisible = computed(() => atlasModes.has(viewMode.value));
// Esc로 꺼내 보인 동안(chromePeek)은 숨은 화면 위에 공통 UI를 띄운다
const chromeShown = computed(() => !chromeHidden.value || chromePeek.value);
watchEffect(() => {
  document.body.classList.toggle("chrome-hidden", chromeHidden.value && !chromePeek.value);
  document.body.classList.toggle("chrome-peek", chromeHidden.value && chromePeek.value);
});
const chatVisible = computed(() =>
  atlasVisible.value && !chromeHidden.value && (viewMode.value !== "ground" || groundChromeReady.value));
const atlasClearance = ref(0);
const atlasPanelOpen = ref(false);
watchEffect(() => {
  document.documentElement.style.setProperty("--atlas-label-scale", preferences.labelSize);
  document.documentElement.classList.toggle("atlas-label-contrast", preferences.labelContrast);
  // 초저사양·낮음 품질: 흐림·그림자 같은 CSS 합성 효과를 끈다(저사양 GPU에서 화면 합성이 프레임을 잡아먹는다)
  document.documentElement.classList.toggle("low-fx", isLowQuality());
});
const plannerVisited = ref(viewMode.value === "planner");
watch(viewMode, (mode) => {
  if (mode === "planner") plannerVisited.value = true;
});
const universeCovered = ref(false);
// 플래너는 화면 전체를 불투명하게 덮는다: 진입 연출 중이 아니면 그 아래 유니버스 렌더를 멈춘다(첫 방문은 연출 없이 바로 덮는다).
const plannerEntering = ref(false);
const codexOpen = ref(false);
const screenshotMode = ref(false);
const captureBusy = ref(false);
const pendingCapture = shallowRef(null);
const capturePreview = ref("");
watch(pendingCapture, capture => {
  if (capturePreview.value) URL.revokeObjectURL(capturePreview.value);
  capturePreview.value = capture ? URL.createObjectURL(capture.image) : "";
});
watch(screenshotMode, enabled => { if (!enabled) pendingCapture.value = null; });
watch(viewMode, () => { pendingCapture.value = null; });
function composeSky() {
  const capture = pendingCapture.value;
  if (!capture) return;
  screenshotMode.value = false;
  openCommunity({ kind: "compose", capture });
}
const captureError = ref("");
async function shootSky() {
  captureError.value = "";
  captureBusy.value = true;
  try {
    const mode = viewMode.value;
    const capture = await captureScene();
    if (viewMode.value !== mode || !screenshotMode.value) return;
    pendingCapture.value = capture;
  } catch (error) {
    captureError.value = error.message;
  } finally {
    captureBusy.value = false;
  }
}
// 효과음: 모드 이동은 슈웅, 도감은 열고 닫는 소리, 첫 준비가 끝나면 시작음, 스크린샷 모드는 셔터
watch(viewMode, () => playSound("modeGo"));
watch(codexOpen, (open) => playSound(open ? "open" : "close"));
// 로그인 화면 뒤에서 몰래 끝난 로딩은 완료 소리도 내지 않는다(연출과 함께 조용히)
watch(appReady, (ready) => { if (ready && !document.querySelector(".login-screen")) playSound("ready"); });
// 첫 방문 안내: F11 전체화면(한 번만, 이미 전체화면이거나 터치 기기면 생략)
const fullscreenHint = ref(false);
let fullscreenHintTimer;
function hideFullscreenHint() {
  fullscreenHint.value = false;
  clearTimeout(fullscreenHintTimer);
  window.removeEventListener("keydown", onHintKey, true);
  document.removeEventListener("fullscreenchange", hideFullscreenHint);
}
function onHintKey(event) { if (event.key === "F11") hideFullscreenHint(); }
watch(appReady, (ready) => {
  if (!ready) return;
  let seen = false;
  try { seen = localStorage.getItem("solarAtlas.fullscreenHintSeen") === "1"; } catch {}
  const full = document.fullscreenElement || (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2);
  if (seen || full || matchMedia("(pointer: coarse)").matches) return;
  setTimeout(() => {
    fullscreenHint.value = true;
    try { localStorage.setItem("solarAtlas.fullscreenHintSeen", "1"); } catch {}
    window.addEventListener("keydown", onHintKey, true);
    document.addEventListener("fullscreenchange", hideFullscreenHint);
    fullscreenHintTimer = setTimeout(hideFullscreenHint, 8000);
  }, 3000);
}, { immediate: true });
watch(screenshotMode, (on) => playSound(on ? "open" : "close"));
const screenshotHint = ref(false);
watchEffect(() => {
  const clearance = chatVisible.value && !screenshotMode.value ? atlasClearance.value : 0;
  document.documentElement.style.setProperty("--atlas-chat-clearance", `${clearance}px`);
  // 손잡이만 남은 접힌 상태는 열린 것으로 보지 않는다
  document.documentElement.classList.toggle("atlas-chat-open", clearance > 0 && atlasPanelOpen.value);
});
let hintTimer;
let hintDismissTimer;
let stopAtlasShortcut;
let hintCount = 0;
try { hintCount = Number(localStorage.getItem("solarAtlas.screenshotHintsSeen")) || 0; } catch {}
function scheduleScreenshotHint() {
  clearTimeout(hintTimer);
  if (screenshotHint.value) return;
  if (!appReady.value || !preferences.screenshotHints || hintCount >= 5 || screenshotMode.value || settingsOpen.value || isTutorialActive.value) return;
  hintTimer = setTimeout(() => {
    screenshotHint.value = true;
    hintCount++;
    try { localStorage.setItem("solarAtlas.screenshotHintsSeen", String(hintCount)); } catch {}
    hintDismissTimer = setTimeout(() => { screenshotHint.value = false; }, 4200);
  }, 5000);
}
function toggleScreenshot() {
  if (!appReady.value || document.querySelector("dialog[open]")) return;
  screenshotMode.value = !screenshotMode.value;
  screenshotHint.value = false;
}
function screenshotShortcut(event) {
  const restore = event.key === "Escape" && screenshotMode.value;
  if ((!restore && event.code !== "F8") || event.repeat || event.defaultPrevented || !appReady.value ||
      settingsOpen.value || pageCovered.value || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  if (restore) event.stopImmediatePropagation();
  toggleScreenshot();
}
watch(screenshotMode, enabled => document.documentElement.classList.toggle("atlas-screenshot", enabled), { flush: "sync" });
watch([appReady, () => preferences.screenshotHints, screenshotMode, settingsOpen], () => {
  if (!preferences.screenshotHints || settingsOpen.value) screenshotHint.value = false;
  scheduleScreenshotHint();
});
onMounted(() => {
  window.addEventListener("keydown", screenshotShortcut, true);
  window.addEventListener("pointerdown", scheduleScreenshotHint);
  stopAtlasShortcut = onAtlasKey(({ code }) => { if (code === "F8") toggleScreenshot(); });
});
onUnmounted(() => {
  window.removeEventListener("keydown", screenshotShortcut, true);
  window.removeEventListener("pointerdown", scheduleScreenshotHint);
  stopAtlasShortcut?.();
  clearTimeout(hintTimer);
  clearTimeout(hintDismissTimer);
  document.documentElement.classList.remove("atlas-screenshot");
  document.documentElement.style.removeProperty("--atlas-chat-clearance");
});

const notices = computed(() => backgroundModes.filter((mode) => ["loading", "error"].includes(modeStatus[mode])));

// 화면 전환 연출(scene/viewTransitions.js). 떠나는 화면은 연출이 끝날 때까지 남겨 두고, 들어오는 화면이 그 위(또는 밑)에서 움직인다.
const onEnterMode = (element, done) => enterMode(element, done, viewTransition);
function leaveView(animate, element, done) {
  const transition = { ...viewTransition };
  return animate(element, () => {
    done();
    if (transition.to === "solar") finishUniverseReturn(transition.id);
  }, transition);
}
const onEnterPlanner = (element, done) => {
  element.removeAttribute("inert");
  return onEnterMode(element, done);
};
const onLeavePlanner = (element, done) => leaveView(leavePlanner, element, done);
const onLeaveOdyssey = (element, done) => leaveView(leaveOdyssey, element, done);
const onLeaveGround = (element, done) => leaveView(leaveGround, element, done);
</script>

<template>
  <SolarView :render-paused="universeCovered || pageCovered || (viewMode === 'ground' && groundCoversUniverse) || (viewMode === 'planner' && !plannerEntering)" :codex-open="codexOpen" />
  <Transition :css="false" @before-enter="plannerEntering = true" @enter="onEnterPlanner" @after-enter="plannerEntering = false"
    @enter-cancelled="plannerEntering = false" @leave="onLeavePlanner">
    <component :is="modeComponents.planner" v-if="plannerVisited" v-show="viewMode === 'planner'" />
  </Transition>
  <Transition :css="false" @leave="onLeaveGround">
    <component :is="modeComponents.ground" v-if="viewMode === 'ground'" />
  </Transition>
  <Transition :css="false" @enter="onEnterMode" @leave="onLeaveOdyssey"
    @after-enter="universeCovered = true" @before-leave="universeCovered = false">
    <component :is="modeComponents.odyssey" v-if="viewMode === 'odyssey'" />
  </Transition>
  <Transition :css="false" @enter="onEnterMode" @leave="onLeavePlanner"
    @after-enter="universeCovered = true" @before-leave="universeCovered = false">
    <component :is="modeComponents[viewMode]" v-if="viewMode === 'genesis' || viewMode === 'sandbox' || viewMode === 'chronicle'" :key="viewMode" />
  </Transition>
  <ChatDock v-if="appReady && atlasEnabled" v-show="chatVisible" :key="accountKey()"
    :class="{ 'chat-dock-overlay': viewMode !== 'solar' }" @clearance="atlasClearance = $event" @panel-open="atlasPanelOpen = $event" />
  <Transition name="atlas-controls-intro">
    <ModeSwitch v-if="appReady" v-show="chromeShown" />
  </Transition>
  <div v-if="(appReady || pageCovered) && accountReady" v-show="chromeShown" class="common-chrome">
    <MusicPlayer />
    <AtlasCodex @visibility="codexOpen = $event" />
    <!-- Solar Atlas에서는 Constellation으로, Constellation에서는 Solar Atlas로 가는 버튼 -->
    <button v-if="communityEnabled && !onConstellation" class="community-trigger" type="button" aria-label="Constellation 열기"
      @click="router.push({ name: 'feed' })">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 10.5a7.5 7.5 0 0 1-7.5 7.5H10l-5 3v-4a7.5 7.5 0 0 1-2-5.1C3 7.5 6.5 4 11 4h1.5"/>
        <path d="M18 2v7m-3.5-3.5h7M8 12h6"/>
      </svg>
      <span class="atlas-control-label" aria-hidden="true">Constellation</span>
    </button>
    <button v-else-if="communityEnabled" class="community-trigger" type="button" aria-label="Solar Atlas로 돌아가기" @click="toAtlas">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5"/>
        <ellipse cx="12" cy="12" rx="10" ry="3.6" transform="rotate(-20 12 12)"/>
      </svg>
      <span class="atlas-control-label" aria-hidden="true">Solar Atlas</span>
    </button>
    <AppSettings />
  </div>
  <CommunityPanel v-if="appReady && communityEnabled" />
  <ExternalLinkDialog />
  <AtlasToast />
  <div v-if="communityEnabled && screenshotMode && canShareScene(viewMode)" class="capture-actions">
    <p v-if="remixSource" class="capture-remix">‘{{ remixSource.title }}’에서 출발 · <button type="button" @click="remixSource = null">리믹스 취소</button></p>
    <template v-if="pendingCapture">
      <img class="capture-preview" :src="capturePreview" alt="촬영 미리보기">
      <div class="capture-buttons">
        <button type="button" @click="pendingCapture = null">다시 찍기</button>
        <button class="capture-publish" type="button" @click="composeSky">게시 준비</button>
      </div>
    </template>
    <button v-else type="button" :disabled="captureBusy" @click="shootSky">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/></svg>
      {{ captureBusy ? "촬영 중…" : viewMode === "ground" ? "하늘 촬영" : `${SCENE_MODES[viewMode].label} 장면 촬영` }}
    </button>
    <p v-if="captureError" role="alert">{{ captureError }}</p>
  </div>
  <DebugPanel />
  <GpuContextNotice />
  <GpuAccelerationNotice />
  <ModeTutorialOverlay :codex-open="codexOpen" :atlas-open="chatVisible && atlasPanelOpen" :screenshot-mode="screenshotMode" :planner-entering="plannerEntering" />
  <button v-if="screenshotMode" type="button" class="screenshot-restore" @click="toggleScreenshot">UI 다시 표시 · F8</button>
  <Transition name="preparation-fade">
    <div v-if="screenshotHint && !isTutorialActive" class="screenshot-hint" role="status">
      <kbd>F8</kbd> 화면 UI 숨기기
      <button type="button" @click="preferences.screenshotHints = false">다시 표시 안 함</button>
    </div>
  </Transition>
  <Transition name="preparation-fade">
    <button v-if="fullscreenHint && !chromeHidden && !isTutorialActive" type="button" class="fullscreen-hint" @click="hideFullscreenHint">
      <kbd>F11</kbd> 키를 누르면 전체화면으로 볼 수 있어요
    </button>
  </Transition>
  <aside v-if="appReady" v-show="!chromeHidden" class="mode-preparation" aria-label="모드 준비 상태">
    <Transition name="preparation-fade">
      <div v-if="notices.length" key="notices" class="preparation-notices">
        <ModePreparationNotice
          v-for="mode in notices"
          :key="mode + modeStatus[mode]"
          :mode="mode"
          :status="modeStatus[mode]"
          @retry="prepareMode(mode)"
        />
      </div>
    </Transition>
  </aside>
</template>

<style scoped>
:global(.atlas-screenshot .chat-dock) { visibility: hidden; }
.common-chrome { display: contents; }
/* 3D 재현(z-index 400) 위로 꺼내 보인 공통 UI */
:global(body.chrome-peek :is(.mode-switch, .common-chrome > *, .codex-trigger))  { z-index: 450 !important; animation: chrome-peek-in 200ms ease-in-out; transition: opacity 200ms ease-in-out; }
:global(body.chrome-peek.chrome-peek-leaving :is(.mode-switch, .common-chrome > *, .codex-trigger))  { opacity: 0 !important; }
:global(.mode-switch) { transition: opacity 320ms ease, visibility 0s linear 0s; }
:global(body.page-covered .mode-switch) { opacity: 0 !important; visibility: hidden; pointer-events: none; transition: opacity 320ms ease, visibility 0s linear 320ms; }
:global(body.page-covered :is(.common-chrome > *, .codex-trigger)) { z-index: 1010 !important; }
@keyframes chrome-peek-in { from { opacity: 0; } to { opacity: 1; } }
/* 도감 버튼은 body로 텔레포트된다 */
:global(body.chrome-hidden .codex-trigger) { display: none; }
.screenshot-hint { position: fixed; top: 158px; left: 50%; transform: translateX(-50%); z-index: 312; display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 8px; background: #131821e8; color: #f3f5fb; font-size: 13px; }
.fullscreen-hint { position: fixed; bottom: 34px; left: 50%; transform: translateX(-50%); z-index: 312; display: flex; align-items: center; gap: 8px; padding: 8px 16px; border: 1px solid #ffffff24; border-radius: 999px; background: #131821d0; backdrop-filter: blur(6px); color: #f3f5fb; font: inherit; font-size: 13px; cursor: pointer; }
.fullscreen-hint kbd, .screenshot-hint kbd { padding: 1px 6px; border: 1px solid #ffffff40; border-radius: 4px; background: #ffffff12; font: 600 11.5px/1.4 inherit; }
.screenshot-hint button { border: 0; background: transparent; color: #ffbb91; cursor: pointer; }
.community-trigger {
  position: fixed; z-index: 311; right: calc(var(--atlas-controls-right) + var(--atlas-control-step)); bottom: var(--atlas-controls-bottom);
  display: grid; place-items: center; width: var(--atlas-control-size); height: var(--atlas-control-size);
  padding: 0; border: 1px solid #ffffff38; border-radius: 50%; background: transparent; color: #fff; cursor: pointer;
}
.community-trigger:is(:hover, :focus-visible) { border-color: #ffffffa6; }
.community-trigger svg { width: min(34px, 55%); height: auto; }
.capture-remix { margin: 0; padding: 4px 10px; border-radius: 8px; background: #131821e8; font-size: 12.5px; }
.capture-remix button { border: 0; background: none; color: #9cc0ff; cursor: pointer; }
.capture-actions { position: fixed; bottom: max(24px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); z-index: 312; display: grid; justify-items: center; gap: 9px; color: #edf3ff; }
.capture-actions button { display: inline-flex; align-items: center; gap: 8px; padding: 9px 16px; border: 1px solid #ffffff38; border-radius: 999px; background: #101722df; color: inherit; font: inherit; white-space: nowrap; cursor: pointer; }
.capture-actions button:hover { border-color: #ffb883; }
.capture-actions .capture-publish { color: #1a100c; background: #ffb480; border-color: #ffb480; }
.capture-buttons { display: flex; gap: 6px; }
.capture-preview { width: min(330px, 78vw); max-height: 35dvh; object-fit: contain; background: #080d15; border: 1px solid #ffffff38; border-radius: 12px; box-shadow: 0 12px 32px #0009; }
.screenshot-restore { position: fixed; top: 12px; right: 12px; z-index: 312; opacity: 0; padding: 7px 10px; border: 1px solid #ffffff50; border-radius: 8px; background: #131821; color: #fff; cursor: pointer; }
.screenshot-restore:is(:hover, :focus-visible) { opacity: 1; }
.mode-preparation {
  --notice-left: calc(var(--mode-switch-edge) + var(--mode-switch-size) * var(--mode-switch-scale) + 12px);
  position: fixed;
  z-index: 309;
  left: var(--notice-left);
  bottom: calc(var(--mode-switch-edge) + var(--mode-switch-size) * var(--mode-switch-scale) / 2);
  transform: translateY(50%);
  width: max-content;
  max-width: min(300px, calc(100vw - var(--notice-left) - 12px));
  pointer-events: none;
}


.preparation-notices { display: grid; gap: 6px; }

:global(.atlas-controls-intro-enter-active) {
  animation: atlas-controls-appear 260ms ease-out both;
}

.preparation-fade-enter-active, .preparation-fade-leave-active { transition: opacity 220ms ease-in-out; }
.preparation-fade-enter-from, .preparation-fade-leave-to { opacity: 0; }

@keyframes atlas-controls-appear {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  :global(.atlas-controls-intro-enter-active) { animation: none; }
  .preparation-fade-enter-active, .preparation-fade-leave-active { transition: none; }
}
</style>
