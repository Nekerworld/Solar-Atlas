<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import packageInfo from "../../package.json";
import { createDebugShortcut, debugModeActive, readContextLosses, readModeDiagnostics, readModeTools, readRenderMetrics, setRenderMetricsEnabled } from "../data/debugMetrics";
import { modePreparationMs } from "../data/modePreparation";
import { preferences } from "../data/preferences";
import { store } from "../data/store";
import { SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import { viewMode } from "../data/viewMode";

const shortcut = createDebugShortcut();
const open = ref(false);
watch(open, value => { debugModeActive.value = value; });
const panel = ref(null);
const position = shallowRef(null);
let drag;

function movePanel(left, top) {
  const { width, height } = panel.value.getBoundingClientRect();
  const clamp = (value, available) => Math.min(Math.max(8, available - 8), Math.max(8, value));
  position.value = { left: clamp(left, innerWidth - width), top: clamp(top, innerHeight - height) };
}

function beginDrag(event) {
  if (drag || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
  const { left, top } = panel.value.getBoundingClientRect();
  drag = { id: event.pointerId, x: event.clientX - left, y: event.clientY - top };
  event.currentTarget.setPointerCapture(event.pointerId);
  event.preventDefault();
}

function dragPanel(event) {
  if (event.pointerId === drag?.id) movePanel(event.clientX - drag.x, event.clientY - drag.y);
}

function endDrag(event) {
  if (event.pointerId === drag?.id) drag = null;
}

function fitPanel() {
  if (open.value && position.value && panel.value) movePanel(position.value.left, position.value.top);
}
const destination = shallowRef("body");
const samples = ref([]);
const rendering = ref([]);
const heap = ref(null);
const modeDetails = ref({});
const modeTools = ref(null);
const recentRequests = ref([]);
const longTasks = ref(null);
const contextLosses = ref(0);
const screenDpr = ref(window.devicePixelRatio);
let longTaskObserver;
const modeNames = { solar: "유니버스", ground: "플라네타리움", planner: "플래너",
  odyssey: "오디세이", genesis: "제네시스", chronicle: "크로니클", sandbox: "샌드박스" };
const modeTitle = computed(() => modeNames[viewMode.value] ?? viewMode.value);
const activeRenderer = computed(() => rendering.value.find(item => item.label === modeTitle.value)
  ?? rendering.value.find(item => item.label === "아폴로" && viewMode.value === "chronicle"));
const copyStatus = ref("");
let frames = [];
let previousFrame;
let lastRefresh;
let frameRequest;
let observer;

const metrics = computed(() => {
  const times = samples.value.map(frame => frame.duration);
  if (!times.length) return null;
  const average = times.reduce((sum, value) => sum + value, 0) / times.length;
  const sorted = [...times].sort((a, b) => a - b);
  const percentile = ratio => sorted[Math.ceil(sorted.length * ratio) - 1];
  const low = sorted.slice(-Math.ceil(sorted.length * .01));
  return { fps: 1000 / average, averageMs: average, latestMs: times.at(-1),
    p95Ms: percentile(.95), p99Ms: percentile(.99),
    lowFps: 1000 * low.length / low.reduce((sum, value) => sum + value, 0) };
});
const graph = computed(() => {
  const bars = Array(80).fill(0);
  const latest = samples.value.at(-1)?.time;
  for (const { time, duration } of samples.value) {
    const index = Math.max(0, Math.min(79, Math.floor(79 - (latest - time) / 125)));
    bars[index] = Math.max(bars[index], duration);
  }
  return bars;
});
const scene = computed(() => ({
  mode: viewMode.value,
  space: viewMode.value === "solar" ? store.universe.spaceId : null,
  target: viewMode.value === "solar"
    ? (store.appSettings.surfacePlace?.id ?? (store.universe.stellarSystemId || (store.universe.spaceId === SOLAR_SYSTEM_ID ? store.userSettings.focusedBody : store.universe.selectedId)))
    : null,
  quality: preferences.quality,
  cameraDistance: viewMode.value === "solar" ? store.appSettings.cameraDistance : null,
  transitioning: viewMode.value === "solar" && store.universe.transitioning,
}));
const number = value => value == null ? "—" : value.toLocaleString("ko-KR", { maximumFractionDigits: 1 });
const mib = value => number(value / 1048576) + " MiB";

function measure(time) {
  if (previousFrame !== undefined) frames.push({ time, duration: time - previousFrame });
  previousFrame = time;
  if (lastRefresh === undefined || time - lastRefresh >= 250) {
    lastRefresh = time;
    frames = frames.filter(frame => frame.time > time - 10000);
    samples.value = frames.slice();
    rendering.value = readRenderMetrics();
    modeDetails.value = { ...readModeDiagnostics(viewMode.value) };
    modeTools.value = readModeTools(viewMode.value);
    const preparation = modePreparationMs[viewMode.value];
    if (preparation != null) modeDetails.value["모드 준비 (ms)"] = preparation;
    contextLosses.value = readContextLosses();
    screenDpr.value = window.devicePixelRatio;
    recentRequests.value = performance.getEntriesByType("resource").filter(entry =>
      /\/api\//.test(entry.name) && ["fetch", "xmlhttprequest"].includes(entry.initiatorType))
      .slice(-5).map(entry => ({
        path: new URL(entry.name).pathname, durationMs: entry.duration, status: entry.responseStatus || null,
      }));
    fitPanel();
    const memory = performance.memory;
    heap.value = Number.isFinite(memory?.usedJSHeapSize) ? { used: memory.usedJSHeapSize, allocated: memory.totalJSHeapSize } : null;
  }
  frameRequest = requestAnimationFrame(measure);
}
function resetFrames() {
  frames = [];
  previousFrame = lastRefresh = undefined;
  samples.value = [];
}
async function placePanel() {
  const modal = [...document.querySelectorAll("dialog:modal")].at(-1);
  destination.value = modal ?? "body";
  await nextTick();
  if (open.value && panel.value && !panel.value.matches(":popover-open")) {
    panel.value.showPopover?.();
    fitPanel();
  }
}
function closePanel() {
  open.value = false;
  drag = null;
  observer?.disconnect();
  observer = undefined;
  cancelAnimationFrame(frameRequest);
  setRenderMetricsEnabled(false);
  longTaskObserver?.disconnect();
  longTaskObserver = undefined;
}
function keydown(event) {
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (!shortcut(event.code, performance.now())) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (open.value) {
    void placePanel();
    return;
  }
  open.value = true;
  copyStatus.value = "";
  rendering.value = [];
  resetFrames();
  setRenderMetricsEnabled(true);
  longTasks.value = null;
  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) {
    longTasks.value = 0;
    longTaskObserver = new PerformanceObserver(list => { longTasks.value += list.getEntries().length; });
    longTaskObserver.observe({ type: "longtask" });
  }
  frameRequest = requestAnimationFrame(measure);
  observer = new MutationObserver(() => { void placePanel(); });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
  void placePanel();
}
async function copyDiagnostics() {
  const report = {
    version: packageInfo.version,
    capturedAt: new Date().toISOString(),
    scene: scene.value,
    frame: metrics.value,
    modeDetails: modeDetails.value,
    modeTools: modeTools.value && Object.fromEntries([...(modeTools.value.toggles ?? []), ...(modeTools.value.selects ?? [])].map(item => [item.label, item.get()])),
    events: { longTasks: longTasks.value, contextLosses: contextLosses.value },
    recentRequests: recentRequests.value,
    jsHeapBytes: heap.value,
    renderers: rendering.value,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
  };
  try {
    await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    copyStatus.value = "진단 정보를 복사했습니다";
  } catch {
    copyStatus.value = "클립보드에 복사하지 못했습니다";
  }
}
onMounted(() => {
  window.addEventListener("keydown", keydown, true);
  window.addEventListener("resize", fitPanel);
  document.addEventListener("visibilitychange", resetFrames);
});
onUnmounted(() => {
  window.removeEventListener("keydown", keydown, true);
  window.removeEventListener("resize", fitPanel);
  document.removeEventListener("visibilitychange", resetFrames);
  closePanel();
});
</script>

<template>
  <Teleport :to="destination">
    <aside v-if="open" ref="panel" popover="manual" class="debug-panel" aria-label="개발자 패널"
      :style="position && { left: position.left + 'px', top: position.top + 'px', right: 'auto' }"
      @keydown.esc.stop.prevent="closePanel">
      <header @pointerdown.stop="beginDrag" @pointermove.stop="dragPanel" @pointerup.stop="endDrag"
        @pointercancel="endDrag" @lostpointercapture="endDrag">
        <strong>개발자 패널</strong>
        <small class="debug-mode">DEV · {{ modeTitle }}</small>
        <button type="button" aria-label="개발자 패널 닫기" @click="closePanel">×</button>
      </header>
      <details open>
        <summary>성능</summary>
        <dl class="debug-values">
          <div><dt>FPS</dt><dd>{{ number(metrics?.fps) }}</dd></div>
          <div><dt>1% Low FPS</dt><dd>{{ number(metrics?.lowFps) }}</dd></div>
          <div><dt>평균 / 현재 프레임</dt><dd>{{ number(metrics?.averageMs) }} / {{ number(metrics?.latestMs) }} ms</dd></div>
          <div><dt>p95 / p99</dt><dd>{{ number(metrics?.p95Ms) }} / {{ number(metrics?.p99Ms) }} ms</dd></div>
          <div><dt>CPU 렌더 제출</dt><dd>{{ number(activeRenderer?.cpuMs) }} ms</dd></div>
          <div><dt>GPU 렌더</dt><dd>{{ activeRenderer?.gpuMs == null ? "측정값 없음" : number(activeRenderer.gpuMs) + " ms" }}</dd></div>
        </dl>
        <div class="debug-graph" role="img" aria-label="최근 10초 프레임 시간 그래프와 60 FPS 기준선">
          <i v-for="(duration, index) in graph" :key="index"
            :class="{ slow: duration > 33.3 }" :style="{ height: Math.min(100, duration / 50 * 100) + '%' }" />
        </div>
        <small>최근 10초 · 60 FPS 기준선 (16.7 ms)</small>
      </details>
      <details open>
        <summary>렌더링 부하</summary>
        <p v-if="!rendering.length">활성 WebGL 렌더러 지표 없음</p>
        <section v-for="item in rendering" :key="item.label">
          <strong>{{ item.label }}</strong> · {{ item.width }} × {{ item.height }}
          <p>렌더 DPR {{ number(item.dpr) }} · 렌더 스케일 {{ item.dpr == null ? "—" : number(item.dpr / screenDpr * 100) + "%" }}<br />
            드로 콜 {{ number(item.calls) }} · 삼각형 {{ number(item.triangles) }}<br />
            점 {{ number(item.points) }} · 선 {{ number(item.lines) }}<br />
            셰이더 프로그램 {{ number(item.programs) }} · 장면 오브젝트 {{ number(item.objects) }}<br />
            가시 플래그 통과 {{ number(item.visibleObjects) }}개</p>
        </section>
      </details>
      <details open>
        <summary>현재 장면</summary>
        <p>{{ modeTitle }}<template v-if="scene.space"> · {{ scene.space }}</template>
          <template v-if="scene.target"> · {{ scene.target }}</template><br />
          <template v-if="scene.cameraDistance !== null">카메라 거리 {{ number(scene.cameraDistance) }} (장면 단위)<br /></template>
          렌더 품질 {{ scene.quality }}<template v-if="scene.transitioning"> · 전환 중</template></p>
      </details>
      <details v-if="Object.keys(modeDetails).length || scene.space" open>
        <summary>{{ modeTitle }} 진단</summary>
        <dl class="debug-rows">
          <div v-if="scene.space"><dt>공간 ID</dt><dd>{{ scene.space }}</dd></div>
          <div v-for="(value, key) in modeDetails" :key="key"><dt>{{ key }}</dt>
            <dd>{{ typeof value === "number" ? number(value) : value || "—" }}</dd></div>
        </dl>
      </details>
      <details v-if="modeTools" open>
        <summary>{{ modeTitle }} 도구</summary>
        <div class="debug-tools">
          <label v-for="item in modeTools.toggles ?? []" :key="item.label">
            <input type="checkbox" :checked="item.get()" @change="item.set($event.target.checked)" /> {{ item.label }}
          </label>
          <label v-for="item in modeTools.selects ?? []" :key="item.label">{{ item.label }}
            <select :value="item.get()" @change="item.set($event.target.value)">
              <option v-for="option in item.options" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
          <div class="debug-actions">
            <button v-for="item in modeTools.actions ?? []" :key="item.label" type="button" :disabled="item.disabled?.()" @click="item.run()">{{ item.label }}</button>
          </div>
        </div>
      </details>
      <details open>
        <summary>메모리 및 리소스</summary>
        <p>JS 힙 {{ heap ? mib(heap.used) : "측정 불가" }}</p>
        <p v-for="item in rendering" :key="item.label">
          {{ item.label }} · 텍스처 {{ number(item.textures) }} · 지오메트리 {{ number(item.geometries) }}<br />
          지오메트리 버퍼 추정 {{ mib(item.estimatedGeometryBytes) }}
        </p>
      </details>
      <details>
        <summary>시스템 환경</summary>
        <p>화면 DPR {{ number(screenDpr) }}</p>
        <p v-for="item in rendering" :key="item.label">
          {{ item.label }} · {{ item.api || "API 정보 없음" }}<br />
          {{ item.gpuModel || "GPU 모델 정보 없음" }}<br />
          GPU 타이머 {{ item.gpuTimer ? "지원" : "미지원" }}
        </p>
      </details>
      <details>
        <summary>오류 및 이벤트</summary>
        <p>Long Tasks {{ longTasks ?? "측정 불가" }} · Context Lost {{ contextLosses }}</p>
        <p v-for="(entry, index) in recentRequests" :key="index">
          {{ entry.path }} · {{ entry.status ?? "상태 미제공" }} · {{ number(entry.durationMs) }} ms
        </p>
      </details>
      <button type="button" @click="copyDiagnostics">진단 정보 복사</button>
      <small role="status">{{ copyStatus }}</small>
    </aside>
  </Teleport>
</template>

<style scoped>
.debug-tools { display: grid; gap: 4px; font-size: 12px; }
.debug-tools label { display: flex; gap: 6px; align-items: center; }
.debug-tools select { background: #0b1018; color: inherit; border: 1px solid #ffffff28; border-radius: 4px; }
.debug-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.debug-panel {
  position: fixed; inset: 16px 16px auto auto; margin: 0; z-index: 1000;
  width: min(440px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); overflow: auto;
  box-sizing: border-box; padding: 18px; border: 1px solid #ffffff35; border-radius: 12px;
  background: #121a26f5; color: #edf3fb; font: 14px/1.5 system-ui; box-shadow: 0 10px 32px #0007;
  font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}
.debug-panel header { display: flex; align-items: center; justify-content: space-between; cursor: grab; touch-action: none; user-select: none; }
.debug-panel header:active { cursor: grabbing; }
.debug-panel header strong { font-size: 16px; }
.debug-panel button { background: #ffffff12; color: inherit; border: 1px solid #ffffff28; border-radius: 6px; padding: 4px 8px; cursor: pointer; }
.debug-panel details { border-top: 1px solid #ffffff19; padding: 8px 0; }
.debug-panel summary { cursor: pointer; font-weight: 600; }
.debug-panel header { gap: 8px; margin-bottom: 10px; }
.debug-mode { margin-inline-start: auto; }
.debug-rows { margin: 6px 0; }
.debug-rows div { display: flex; justify-content: space-between; gap: 8px; }
.debug-rows dd { margin: 0; text-align: end; }
.debug-panel p { margin: 3px 0 8px; }
.debug-panel small, .debug-values dt { color: #aebed2; }
.debug-panel small[role="status"] { margin-inline-start: 8px; }
.debug-values { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; margin: 8px 0; }
.debug-values dd { margin: 0; font-size: 18px; }
.debug-graph { position: relative; height: 64px; display: flex; align-items: end; gap: 1px; padding: 2px; background: #090f18; }
.debug-graph::after { content: ""; position: absolute; inset: auto 2px 33.4%; border-top: 1px dashed #ffffff70; pointer-events: none; }
.debug-graph i { flex: 1; background: #80caff; }
.debug-graph i.slow { background: #ffad73; }
</style>
