import { reactive, shallowReactive } from "vue";
import { onAtlasRelease, preloadAtlas } from "../scene/atlasSky";
import { isLowQuality } from "./preferences";
import { ensureSkyBodies } from "../scene/skyBodies";
import { MODE_LOAD_STAGES, STARTUP_MODE_ORDER } from "./startupStages";

const loadView = {
  planner: () => import("../views/PlannerView.vue"),
  chronicle: () => import("../views/ChronicleView.vue"),
  genesis: () => import("../views/GenesisView.vue"),
  ground: () => import("../views/GroundView.vue"),
  sandbox: () => import("../views/SandboxView.vue"),
  odyssey: () => import("../views/OdysseyView.vue"),
};

export const backgroundModes = STARTUP_MODE_ORDER.filter((mode) => Object.hasOwn(loadView, mode));
export const modeStatus = reactive(Object.fromEntries(backgroundModes.map(mode => [mode, "idle"])));
export const modeComponents = shallowReactive({});
export const modePreparationMs = reactive({});
const pending = new Map();
let watchingRelease = false;
// 천구가 메모리를 비우면 다음 진입 때 다시 준비한다(순환 import를 피해 처음 불러올 때 건다).
function watchAtlasRelease() {
  if (watchingRelease) return;
  watchingRelease = true;
  onAtlasRelease(() => {
    if (modeStatus.ground === "ready") modeStatus.ground = "idle";
  });
}

function paint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

export function modeIsReady(mode) {
  return mode === "solar" || modeStatus[mode] === "ready";
}

/**
 * @param {string} mode
 * @param {(stageKey: string) => void} [onProgress]
 * @param {AbortSignal} [signal]
 */
async function loadModeSteps(mode, onProgress, signal) {
  const steps = MODE_LOAD_STAGES[mode];
  if (!steps?.length) return false;

  const report = (index) => {
    if (!signal?.aborted) onProgress?.(steps[index].key);
  };

  report(0);
  await paint();

  if (mode === "ground") {
    watchAtlasRelease();
    const viewPromise = loadView.ground();
    report(1);
    const atlasReady = await preloadAtlas((atlasStage) => {
      if (signal?.aborted) return;
      if (atlasStage === "engine") onProgress?.(steps[1].key);
      else if (atlasStage === "earth") onProgress?.(steps[2].key);
      else if (atlasStage === "sky") onProgress?.(steps[3].key);
      else if (atlasStage === "warm") onProgress?.(steps[4].key);
    });
    const view = await viewPromise;
    report(steps.length - 1);
    await paint();
    if (!atlasReady) return false;
    modeComponents.ground = view.default;
    // 진입 직후 위성·혜성이 늦게 뜨지 않게 소천체 표를 미리 받는다.
    ensureSkyBodies(Date.now());
    return true;
  }

  const viewPromise = loadView[mode]();
  report(1);
  await paint();
  const view = await viewPromise;
  report(steps.length - 1);
  await paint();
  modeComponents[mode] = view.default;
  return true;
}

/**
 * @param {string} mode
 * @param {(stageKey: string) => void} [onProgress]
 * @param {AbortSignal} [signal]
 */
export function prepareMode(mode, onProgress, signal) {
  if (modeIsReady(mode)) return Promise.resolve(true);
  if (!Object.hasOwn(loadView, mode)) return Promise.resolve(false);
  if (pending.has(mode)) return pending.get(mode);
  modeStatus[mode] = "loading";
  const start = performance.now();
  const prepare = loadModeSteps(mode, onProgress, signal)
    .catch(() => false)
    .then((ready) => {
      modePreparationMs[mode] = performance.now() - start;
      pending.delete(mode);
      modeStatus[mode] = ready ? "ready" : "error";
      return ready;
    });
  pending.set(mode, prepare);
  return prepare;
}

/**
 * 초저사양 모드에서 첫 화면 진입 후 유휴 시간에 가벼운 모드 코드 청크만 조용히 받아 두어
 * 이후 모드를 처음 열 때의 네트워크 대기를 줄인다(VRAM을 잡는 천구는 제외).
 *
 * @param {AbortSignal} [signal]
 */
export async function prefetchModeChunksIdle(signal) {
  const scheduleIdle = () => new Promise((resolve) => {
    if (typeof globalThis.requestIdleCallback === "function") {
      globalThis.requestIdleCallback(() => setTimeout(resolve, 350), { timeout: 1500 });
    } else {
      setTimeout(resolve, 450);
    }
  });
  for (const mode of backgroundModes) {
    if (signal?.aborted) return;
    if (mode === "ground" || modeIsReady(mode)) continue;
    await scheduleIdle();
    if (signal?.aborted) return;
    await prepareMode(mode, undefined, signal);
  }
}

/**
 * 플래너 → 크로니클 → 제네시스 → 플라네타리움 → 샌드박스 → 오디세이 순으로,
 * 모드마다 여러 단계 문구를 올리며 준비한다.
 *
 * @param {AbortSignal} [signal]
 * @param {(stageKey: string) => void} [onProgress]
 */
export async function prepareStartupModes(signal, onProgress) {
  for (const mode of backgroundModes) {
    if (signal?.aborted) return;
    // 초저사양·낮음 품질에서는 플라네타리움을 처음 들어갈 때 불러온다(숨긴 천구가 그래픽 메모리를 계속 차지한다).
    if (mode === "ground" && isLowQuality()) continue;
    await prepareMode(mode, onProgress, signal);
  }
}
