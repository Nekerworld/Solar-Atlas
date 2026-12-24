import { ref } from "vue";
import { watchGpuContext } from "./gpuContext";

// 디버그 모드(코나미 코드로 여는 DebugPanel)가 켜져 있는지. 바디피커의 이스터에그 카테고리 등이 따라간다.
export const debugModeActive = ref(false);
const renderers = new Map();
const modeReaders = new Map();
export let collectingRenderMetrics = false;

export function registerModeDiagnostics(mode, read) {
  modeReaders.set(mode, read);
  return () => { if (modeReaders.get(mode) === read) modeReaders.delete(mode); };
}

// 모드별 디버그 도구: 켜고 끄는 항목(toggles: { label, get, set })과 버튼(actions: { label, run })
const modeTools = new Map();
export function registerModeTools(mode, read) {
  modeTools.set(mode, read);
  return () => { if (modeTools.get(mode) === read) modeTools.delete(mode); };
}
export function readModeTools(mode) {
  return modeTools.get(mode)?.() ?? null;
}

export function readModeDiagnostics(mode) {
  return modeReaders.get(mode)?.() ?? {};
}

function releaseQueries(record) {
  for (const { query } of record.pending) record.gl.deleteQuery(query);
  record.pending.length = 0;
  record.gpuSample = null;
}

export function setRenderMetricsEnabled(enabled) {
  collectingRenderMetrics = enabled;
  if (!enabled) for (const record of renderers.values()) {
    record.sample = null;
    releaseQueries(record);
  }
}

function readGpu(record, frame) {
  const { gl, timer, pending } = record;
  if (!timer || !pending.length) return;
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
    releaseQueries(record);
    return;
  }
  // Publish only completed frames, with all their render passes available.
  while (pending.length && pending[0].frame !== frame) {
    const first = pending[0].frame;
    const batch = pending.filter(item => item.frame === first);
    if (!batch.every(({ query }) => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))) return;
    let ms = 0;
    for (const { query } of batch) {
      ms += gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(query);
    }
    pending.splice(0, batch.length);
    record.gpuSample = { frame: first, ms };
  }
}

const renderCounters = ["calls", "triangles", "points", "lines"];
export function trackDebugRenderer(renderer, label) {
  const canvas = renderer.domElement;
  const record = { label, pending: [], contextLost: 0, nextGpuFrame: 0 };
  renderers.set(renderer, record);
  function onLost() {
    record.contextLost++;
    record.pending.length = 0;
    record.gpuSample = null;
    record.sample = null;
    record.gl = null;
  }
  canvas.addEventListener?.("webglcontextlost", onLost);
  // 끊김 복구 처리(품질 낮추기, 안내)는 디버그 패널과 상관없이 항상 켠다
  const unwatchGpu = watchGpuContext(renderer, label);
  const { render, dispose } = renderer;
  renderer.render = function (...args) {
    if (!collectingRenderMetrics) return render.apply(this, args);
    const frame = document.timeline.currentTime ?? performance.now();
    if (record.sample?.frame !== frame) {
      const gl = renderer.getContext?.();
      if (gl && !gl.isContextLost() && gl !== record.gl) {
        record.gl = gl;
        record.timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        record.device = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null;
        record.api = gl.getParameter(gl.VERSION);
      }
      if (gl && !gl.isContextLost()) readGpu(record, frame);
      const measureGpu = Boolean(record.timer && gl && !gl.isContextLost()
        && !record.pending.length && frame >= record.nextGpuFrame);
      if (measureGpu) record.nextGpuFrame = frame + 250;
      record.sample = { frame, scenes: new Set(), cpuMs: 0, measureGpu, calls: 0, triangles: 0, points: 0, lines: 0 };
    }
    const sample = record.sample;
    const { gl, timer } = record;
    const query = sample.measureGpu && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) ? gl.createQuery() : null;
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    const start = performance.now();
    try {
      return render.apply(this, args);
    } finally {
      sample.cpuMs += performance.now() - start;
      if (query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        if (record.gl === gl) record.pending.push({ query, frame });
      }
      if (args[0]?.traverseVisible) sample.scenes.add(args[0]);
      for (const key of renderCounters) sample[key] += this.info.render[key];
    }
  };
  // 장면 촬영(Constellation): 다음 프레임을 다 그린 직후(합성 전) 캔버스를 복사한다.
  // 한 프레임에 여러 번 그리는 화면(후처리 등)도 마지막 그림이 담기도록 마이크로태스크에서 읽는다.
  const tracked = renderer.render;
  renderer.render = function (...args) {
    const result = tracked.apply(this, args);
    if (record.capture && !record.captureQueued) {
      record.captureQueued = true;
      queueMicrotask(() => {
        const done = record.capture;
        record.capture = null;
        record.captureQueued = false;
        try { done.resolve(copyCanvas(canvas)); } catch (error) { done.reject(error); }
      });
    }
    return result;
  };
  renderer.dispose = function (...args) {
    record.capture?.reject(new Error("화면이 닫혀 촬영하지 못했습니다."));
    record.capture = null;
    releaseQueries(record);
    canvas.removeEventListener?.("webglcontextlost", onLost);
    unwatchGpu();
    renderers.delete(renderer);
    return dispose.apply(this, args);
  };
  return renderer;
}

function inspectScenes(scenes) {
  const objects = new Set();
  const visible = new Set();
  const buffers = new Set();
  function include(object, collection) {
    if (!object.geometry || collection.has(object)) return;
    collection.add(object);
    const { geometry } = object;
    for (const attribute of [geometry.index, ...Object.values(geometry.attributes ?? {})]) {
      const array = attribute?.data?.array ?? attribute?.array;
      if (array) buffers.add(array.buffer);
    }
  }
  for (const scene of scenes) {
    scene.traverse(object => include(object, objects));
    scene.traverseVisible(object => include(object, visible));
  }
  return {
    objects: objects.size, visibleObjects: visible.size,
    estimatedGeometryBytes: [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0),
  };
}

export function readRenderMetrics() {
  const frame = document.timeline.currentTime ?? performance.now();
  return [...renderers].filter(([, { sample }]) => sample && frame - sample.frame < 750)
    .map(([renderer, record]) => {
      const { label, sample, gpuSample } = record;
      const { calls, triangles, points, lines, cpuMs } = sample;
      return {
        label, calls, triangles, points, lines, cpuMs,
        gpuMs: gpuSample && frame - gpuSample.frame < 1500 ? gpuSample.ms : null,
        gpuTimer: Boolean(record.timer), api: record.api, gpuModel: record.device, contextLost: record.contextLost,
        textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
        programs: renderer.info.programs?.length ?? null, dpr: renderer.getPixelRatio?.() ?? null,
        width: renderer.domElement.width, height: renderer.domElement.height,
        ...inspectScenes(sample.scenes),
      };
    });
}

export function readContextLosses() {
  return [...renderers.values()].reduce((sum, record) => sum + record.contextLost, 0);
}

const patterns = [
  "ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight KeyB KeyA Enter",
  "KeyW KeyW KeyS KeyS KeyA KeyD KeyA KeyD KeyB KeyA Enter",
].map(pattern => pattern.split(" "));

export function createDebugShortcut() {
  let keys = [];
  let last = 0;
  return (code, now) => {
    if (now - last > 3000) keys = [];
    last = now;
    keys.push(code);
    while (keys.length && !patterns.some(pattern => keys.every((key, index) => key === pattern[index]))) keys.shift();
    if (!patterns.some(pattern => keys.length === pattern.length)) return false;
    keys = [];
    return true;
  };
}

function copyCanvas(source, maxSide = 1920) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const image = document.createElement("canvas");
  image.width = Math.round(source.width * scale);
  image.height = Math.round(source.height * scale);
  const context = image.getContext("2d");
  context.fillStyle = "#000";
  context.fillRect(0, 0, image.width, image.height);
  context.drawImage(source, 0, 0, image.width, image.height);
  return image;
}

/** 이름(label)이 같은 렌더러 중 화면에 보이는 것의 다음 프레임을 캔버스로 받는다. */
export function captureRendererFrame(label, timeoutMs = 3000) {
  const candidates = [...renderers].filter(([renderer, record]) => record.label === label && renderer.domElement?.isConnected);
  const visible = candidates.find(([renderer]) => renderer.domElement.getBoundingClientRect().width > 0) ?? candidates[0];
  if (!visible) return Promise.reject(new Error("촬영할 화면이 아직 준비되지 않았습니다."));
  const record = visible[1];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      record.capture = null;
      reject(new Error("화면의 다음 프레임을 촬영하지 못했습니다."));
    }, timeoutMs);
    record.capture = {
      resolve: value => { clearTimeout(timer); resolve(value); },
      reject: error => { clearTimeout(timer); reject(error); },
    };
  });
}
