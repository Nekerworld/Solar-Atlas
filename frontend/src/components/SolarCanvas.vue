<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { universeNavigationLocked, viewMode, viewTransition } from "../data/viewMode";
import { focusBody, revealBody, store, universeCatalog } from "../data/store";
import { SolarScene } from "../scene/solarScene";
import { setUniversePilot } from "../scene/universeFlight";
import { SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import SolarBodyCallout from "./SolarBodyCallout.vue";
import PlaceMissionCallout from "./PlaceMissionCallout.vue";
const props = defineProps({ renderPaused: Boolean, codexOpen: Boolean });
const emit = defineEmits(["loaded", "progress", "failed"]);
const host = ref();
const labels = ref();
const anchor = shallowRef(null);
const calloutBody = computed(() => {
  if (universeNavigationLocked.value || !anchor.value) return null;
  if (store.universe.spaceId !== SOLAR_SYSTEM_ID) {
    return anchor.value.body?.id === store.appSettings.nearbyCalloutId ? anchor.value.body : null;
  }
  const name = store.appSettings.solarCalloutBody;
  return name === anchor.value.name ? universeCatalog.get(`sol:${name}`) : null;
});
function closeCallout() {
  if (document.activeElement?.closest(".solar-callout-card")) host.value?.focus({ preventScroll: true });
  store.appSettings.solarCalloutBody = null;
  store.appSettings.nearbyCalloutId = null;
}
function projectCallout(point) {
  const current = anchor.value;
  if (point === current || (point && current && point.name === current.name && point.body?.id === current.body?.id && point.width === current.width &&
      point.height === current.height && Math.abs(point.x - current.x) < .2 && Math.abs(point.y - current.y) < .2 && Math.abs((point.radius ?? 0) - (current.radius ?? 0)) < .5)) return;
  anchor.value = point;
}
watch([() => store.universe.spaceId, viewMode], ([space, mode]) => {
  if (mode !== "solar") closeCallout();
  else if (space === SOLAR_SYSTEM_ID) store.appSettings.nearbyCalloutId = null;
  else store.appSettings.solarCalloutBody = null;
});
let scene;
let unmounted = false;
let resumeDrawFrame;
let paintAfterCloseFrame;
function syncCodexCoverage(open) {
  cancelAnimationFrame(resumeDrawFrame);
  cancelAnimationFrame(paintAfterCloseFrame);
  if (!scene) return;
  if (open) scene.codexCoversScene = true;
  else resumeDrawFrame = requestAnimationFrame(() => {
    paintAfterCloseFrame = requestAnimationFrame(() => { if (scene) scene.codexCoversScene = false; });
  });
}
// 태양계 천체(sol:이름)는 은하 지도의 태양계 점이 아니라 그 천체로 간다
const solarBodyOf = request => request?.solarBody ?? request?.surfacePlace?.body ?? (request?.id?.startsWith("sol:") ? request.id.slice(4) : null);
function syncRenderPause() {
  if (!scene) return;
  const returningFromGround = viewMode.value === "solar" && viewTransition.from === "ground" && universeNavigationLocked.value;
  const request = store.universe.focusRequest;
  if (returningFromGround && request?.afterModeReturn && request.id && !solarBodyOf(request) && !request.enterSystem && scene.prepareNearbyReturn(request.id)) {
    store.universe.focusRequest = null;
  }
  if (viewMode.value !== "solar" || props.renderPaused || universeNavigationLocked.value) clearRollKeys();
  const groundCoversNearby = scene.nearbyActive && (viewMode.value === "ground" || returningFromGround);
  if (groundCoversNearby) scene.nearby.zoomDestination = null;
  scene.setRenderPaused(props.renderPaused || groundCoversNearby);
}
function rollKeyDown(event) {
  if (event.code !== "KeyQ" && event.code !== "KeyE") return;
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
      props.renderPaused || viewMode.value !== "solar" || universeNavigationLocked.value ||
      !scene?.nearbyActive || scene.stellar || scene.spaceTransition || scene.nearby.scaleLevel !== "nearby") return;
  if (event.composedPath().some(element => element?.isContentEditable || element?.closest?.(
    'input, textarea, select, [role="textbox"], [role="combobox"], [inert]')) ||
      document.querySelector('dialog[open]')) return;
  event.preventDefault();
  scene.rollKeys.add(event.code);
}
function rollKeyUp(event) { scene?.rollKeys.delete(event.code); }
function clearRollKeys() { scene?.rollKeys.clear(); }
onMounted(async () => {
  window.addEventListener("keydown", rollKeyDown);
  window.addEventListener("keyup", rollKeyUp);
  window.addEventListener("blur", clearRollKeys);
  try {
    // Paint the loading screen before creating the WebGL context.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (unmounted) return;
    scene = new SolarScene(host.value, labels.value, () => { if (!unmounted) emit("loaded"); }, projectCallout);
    if (import.meta.env.DEV) window.__solar = scene; // 개발 중 상태 확인용
    scene.codexCoversScene = props.codexOpen;
    setUniversePilot(scene);
    syncRenderPause();
    await scene.load(stage => { if (!unmounted) emit("progress", stage); });
  } catch (error) {
    scene?.dispose();
    console.error("Solar scene initialization failed", error);
    if (!unmounted) emit("failed");
  }
});
watch(universeNavigationLocked, (locked) => {
  if (locked) scene?.cancelSpaceTransition();
}, { flush: "sync" });
watch([() => props.renderPaused, viewMode, universeNavigationLocked], syncRenderPause, { flush: "sync" });
watch(() => props.codexOpen, syncCodexCoverage, { flush: "sync" });
watch(
  () => store.userSettings.actualScale,
  () => scene?.updateScale(),
);
watch(
  () => [store.userSettings.showOrbitPaths, store.userSettings.showDebugInfo, store.userSettings.categoryVisibility, store.userSettings.bodyVisibility],
  () => scene?.updateVisibility(),
  { deep: true },
);
watch(() => store.appSettings.zoomRequest, request => {
  if (request) scene?.setZoom(request.position);
});
watch([() => store.universe.focusRequest, universeNavigationLocked], ([request, locked], [previous]) => {
  if (!request || locked || (request === previous && !request.afterModeReturn)) return;
  const body = solarBodyOf(request);
  if (body) {
    revealBody(body);
    focusBody(body, request.surfacePlace, { showCallout: request.showCallout });
  } else if (request.frameImmediately) {
    scene?.prepareNearbyReturn(request.id);
  } else {
    scene?.focusNearby(request.id, { adjustZoom: request.adjustZoom, componentIndex: request.componentIndex, showCallout: request.showCallout, enterSystem: request.enterSystem });
  }
  if (request.afterModeReturn) store.universe.focusRequest = null;
}, { flush: "post" });
watch(() => store.universe.returnRequest, () => {
  if (scene?.cosmicActive) void scene.transitionCosmic(false);
  else if (scene?.stellar) void scene.transitionStellar(false);
  else if (scene?.nearbyActive) void scene.transitionSpace(false);
});
onBeforeUnmount(() => {
  unmounted = true;
  cancelAnimationFrame(resumeDrawFrame);
  cancelAnimationFrame(paintAfterCloseFrame);
  window.removeEventListener("keydown", rollKeyDown);
  window.removeEventListener("keyup", rollKeyUp);
  window.removeEventListener("blur", clearRollKeys);
  setUniversePilot(null);
  scene?.dispose();
});
</script>

<template>
  <div
    ref="host"
    class="solar-viewport"
    aria-label="Solar system visualization" tabindex="-1"
  >
    <div ref="labels" class="body-labels"></div>
    <div class="body-labels nearby-labels"></div>
  </div>
  <SolarBodyCallout v-if="calloutBody" :key="calloutBody.id" :body="calloutBody" :anchor="anchor" :interstellar="store.universe.spaceId !== SOLAR_SYSTEM_ID" @close="closeCallout" />
  <PlaceMissionCallout v-if="viewMode === 'solar' && !universeNavigationLocked" />
</template>
