<script setup>
import { askConfirm } from "../data/confirmDialog";
import { registerModeDiagnostics } from "../data/debugMetrics";
import SandboxScenarioPicker from "../components/sandbox/SandboxScenarioPicker.vue";
import SandboxHistoryGraphs from "../components/sandbox/SandboxHistoryGraphs.vue";
import SandboxShelf from "../components/sandbox/SandboxShelf.vue";
import { cardsFor, knownMoons, shelfCards } from "../data/sandbox/cards";
import SandboxViewMenu from "../components/sandbox/SandboxViewMenu.vue";
import SandboxTimeBar from "../components/sandbox/SandboxTimeBar.vue";
import SandboxInspector from "../components/sandbox/SandboxInspector.vue";
import SandboxSettingsDialog from "../components/sandbox/SandboxSettingsDialog.vue";
import SandboxDialog from "../components/sandbox/SandboxDialog.vue";
import AtlasConfirmDialog from "../components/AtlasConfirmDialog.vue";
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from "vue";
import { catalogBodyTemplate, circularSpeed, guides, kinds, makeBody, presetRate, presets, presetView, setLabStar, STEP } from "../data/sandbox/presets";
import { preferences, settingsOpen } from "../data/preferences";
import { escapeInterceptors, openGenesis, sandboxCatalogTarget, sandboxStarTarget } from "../data/viewMode";
import { acceptsPauseShortcut } from "../utils/simulationControls";
import { replayModeTutorial } from "../data/tutorials";
import { BODY_LIMITS, createPhysics, diagnostics, MAX_LEAP, tidalDiagnostics } from "../scene/sandbox/physics";
import { fetchSandboxSlots, saveSandboxSlot, deleteSandboxSlot } from "../api/atlas";
import { createSandboxScene } from "../scene/sandbox/scene";
import { predictPlacement } from "../scene/sandbox/prediction";
import { readSnapshot } from "../scene/sandbox/snapshot";
import { markModeReady, resetModeReady } from "../scene/modeReady";
import { AU_METERS, SOLAR_MASS_KG, defaultThermal, defaultComposition, materialRadius, MAX_GREENHOUSE, normalizedComposition, validThermal } from "../scene/sandbox/thermal";
import { genesisTrack, STELLAR_TRACK, stellarState, trackFor, validStellar } from "../scene/sandbox/stellar";
import { playSound } from "../data/sound";
import { hillRadius, orbitElements, orbitPoints, primaryOf } from "../scene/sandbox/orbit";
import { extrapolate } from "../scene/sandbox/extrapolate";
import { bodyMassText, bodyRadiusText, delta, format, formatGap, massText, periodText, radiusText, rateLabel } from "../scene/sandbox/format";
import { currentLagrangeSnap, findLagrangeSnap, gap, hillExtent, launchVelocity, orbitVelocity } from "../scene/sandbox/placementMath";
import { formatYears } from "../utils/stellarTrack";
import "../data/sandboxSounds";
import { registerScene, sandboxRecipeRequest } from "../data/sceneShare";

const host = ref(null);
const preset = ref(savedSession?.preset ?? "solar");
let physics = createPhysics(savedSession?.bodies ?? presets[preset.value].create(), savedSession);
const bodies = shallowRef([]);
const stats = shallowRef(diagnostics(physics.bodies));
let lastPhysicsMs = null;
let collisionCount = 0;
let initialEnergy = stats.value.energy;
let initialMomentum = stats.value.momentum;
const elapsed = ref(savedSession?.elapsedYears ?? 0);
const collision = ref(savedSession?.physicsSettings.collision ?? "merge");
const gravity = ref(savedSession?.physicsSettings.gravity ?? "direct");
const tidalBreakup = ref(savedSession?.physicsSettings.tidalBreakup ?? true);
const changed = ref(savedSession?.changed ?? false);
// 시뮬레이션 속도: 실제 1초에 흐르는 시뮬레이션 초. +/−는 20%씩, 1초/s ~ 1,000년/s, 시작은 시나리오마다 다르다(presets의 rate)
const YEAR_SECONDS = 31557600;
const MIN_RATE = 1;
const MAX_RATE = 1000 * YEAR_SECONDS;
// 이보다 빠르면 물리가 큰 걸음으로 건너뛴다(physics.js의 leap). 느릴 때는 늘 같은 기본 스텝이라 결과가 배속과 무관하다
const LEAP_RATE = YEAR_SECONDS;
const rate = ref(Math.min(MAX_RATE, savedSession?.rate ?? presetRate(preset.value)));
function toggleAdd() {
  if (side.value === "add" || tool.value) {
    side.value = "";
    chooseTool("");
    activeCardName.value = "";
  } else toggleSide("add");
}
function changeRate(direction) {
  rate.value = Math.min(MAX_RATE, Math.max(MIN_RATE, rate.value * 1.2 ** direction));
  playSound("click");
}
const playing = ref(false);
const delayed = ref(false);
const dragging = ref(false);
const draft = ref(null);
const selected = ref(null);
const follow = ref(null);
const tool = ref("");
const placement = ref({ mass: 0, radius: 0, reference: null, mode: "orbit", retrograde: false });
const previewStatus = ref("");
let placementPoint;
let placementVelocity;
let lastPrediction = -Infinity;
let predictionRequest = 0;
let predictionPending = false;
let lastPredictionInput;
const panel = ref("");
const error = ref("");
const recent = ref("");
const unavailable = ref(false);
// 화면 전환 연출은 첫 프레임을 그린 뒤 시작한다(scene/modeReady.js)
resetModeReady("sandbox");
let firstFrameShown = false;
let warmFrames = 0;
const mountedAt = performance.now();
const display = ref({ trails: true, grid: true, zones: true, labels: true, vectors: false, addOrbits: true, cinema: true });
const topView = ref(false);
const modelScale = ref(1);
const gridSpacing = ref(presetView(preset.value) / 10);
watch(topView, value => scene?.topView(value));
const displayLabels = { trails: "궤적", grid: "격자", zones: "구역", labels: "라벨", vectors: "벡터", cinema: "연출 카메라" };
const ICONS = {
  select: "M5 3l13 7-6 1.5L9.5 18z",
  star: "M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z",
  planet: "M12 6a6 6 0 100 12 6 6 0 000-12zM3 14c3 2.5 15 0 18-4",
  moon: "M15 4a8 8 0 100 16 7 7 0 010-16z",
  blackHole: "M12 9a3 3 0 100 6 3 3 0 000-6zM3 12c2-3 16-3 18 0-2 3-16 3-18 0z",
  pulsar: "M12 10.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM8 4l8 16M16 4L8 20",
  comet: "M16 8a3 3 0 100 6 3 3 0 000-6zM14 12L3 19M13.5 10L4 13M15 14l-6 7",
  topView: "M4 4h16v16H4zM4 12h16M12 4v16",
  trails: "M4 18c4-10 12-10 16-4M17 14a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0",
  grid: "M3 8h18M3 16h18M8 3v18M16 3v18",
  cinema: "M4 7h11v10H4zM15 10.5l5-3v9l-5-3",
  zones: "M12 7a5 5 0 100 10 5 5 0 000-10zM12 3a9 9 0 100 18 9 9 0 000-18z",
  labels: "M4 7h10l4 5-4 5H4z",
  vectors: "M5 19L19 5M19 5h-6M19 5v6",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  add: "M12 5v14M5 12h14",
  settings: "M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-1-3-2 .3-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2.3L6 8.7 4 8.3 3 11l2 1-2 1 1 3 2-.3 1.5 1.5L7 19l3 1 1-2h2l1 2 3-1-.5-2.2 1.5-1.5 2 .4 1-3z",
  scenarios: "M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z",
};

const side = ref("");
const inspectorTab = ref("props");
const savedBodies = shallowRef([]);
const bodyLibraryKey = "atlas-sandbox-bodies-v1";
try {
  const saved = JSON.parse(localStorage.getItem(bodyLibraryKey) ?? "[]");
  if (Array.isArray(saved)) savedBodies.value = saved.filter(body => kinds[body?.kind] && body.name && body.mass > 0 && body.radius > 0);
} catch {}
const shelfCategory = ref("행성");
const shelfPanel = ref("method");
const activeCardName = ref("");
const featured = computed(() => cardsFor(shelfCategory.value, savedBodies.value));
function patchPlacement(patch) { Object.assign(placement.value, patch); }
let placementTemplate = null;
const cardDrag = shallowRef(null);
let lastCardDrag = 0;
function previewCardDrag(event) {
  if (!event.dataTransfer?.types.includes("application/x-atlas-sandbox-card")) return;
  event.preventDefault();
  if (performance.now() - lastCardDrag < 70) return;
  lastCardDrag = performance.now();
  cardDrag.value = { x: event.clientX + 12, y: event.clientY + 15 };
}
let liveEdit = null;
let liveEditBefore = null;
function saveBodyTemplate() {
  const body = physics.bodies.find(item => item.id === selected.value);
  if (!body) return;
  savedBodies.value = [...savedBodies.value.filter(item => item.name !== body.name).slice(-23), { ...structuredClone(body), id: null }];
  try { localStorage.setItem(bodyLibraryKey, JSON.stringify(savedBodies.value)); } catch {}
}
function chooseCard(body) {
  chooseTool(body.kind);
  placementTemplate = structuredClone(toRaw(body));
  activeCardName.value = body.name;
  placement.value.mass = body.mass;
  placement.value.radius = body.radius;
  if (shelfCategory.value === "발사") placement.value.mode = "drag";
}
function dropCard(event) {
  cardDrag.value = null;
  const index = Number(event.dataTransfer?.getData("application/x-atlas-sandbox-card") || -1);
  const card = featured.value[index];
  if (!card || draft.value || gesture) return;
  chooseCard(card);
  const hit = placementPointAt(event);
  if (!hit) return;
  if (commit(placementCandidate(hit.point, defaultVelocity(hit.point)))) tool.value = "";
}
function queueLiveEdit(key, value, section = null) {
  const id = selected.value;
  if (id == null || !Number.isFinite(value)) return;
  if (!liveEditBefore) {
    liveEditBefore = sceneSnapshot();
    rememberEdit(liveEditBefore);
  }
  if (liveEdit?.id !== id) liveEdit = { id, fields: {}, nested: {} };
  if (section) (liveEdit.nested[section] ??= {})[key] = value;
  else liveEdit.fields[key] = value;
}
function flushLiveEdit() {
  if (!liveEdit || pending) return;
  const { id, fields, nested } = liveEdit;
  liveEdit = null;
  const body = physics.bodies.find(item => item.id === id);
  if (!body) return;
  const candidate = { ...body, ...fields };
  for (const [section, patch] of Object.entries(nested)) {
    candidate[section] = Array.isArray(body[section])
      ? Object.assign(body[section].slice(), patch)
      : { ...(section === "composition" ? defaultComposition : section === "thermal" ? defaultThermal : {}), ...body[section], ...patch };
  }
  if (candidate.thermal && !validThermal(candidate.thermal)) return;
  if (candidate.composition) {
    candidate.composition = normalizedComposition(candidate.composition);
    if (!candidate.composition) return;
    if (candidate.composition.mode === "density") candidate.radius = materialRadius(candidate.mass, candidate.composition);
  }
  const workerCandidate = worker ? structuredClone(candidate) : null;
  error.value = physics.edit(candidate);
  if (error.value) return;
  changed.value = true;
  if (nested.position) paths.delete(id);
  if (!playing.value) publish();
  if (worker) {
    pending = true;
    worker.postMessage({ type: "edit", revision, candidate: workerCandidate });
  }
}
function finishLiveEdit() { liveEditBefore = null; }
const showSettings = ref(false);
const showView = ref(false);
const leftOpen = ref(true);
const rightOpen = ref(true);
const hover = shallowRef(null);
const contextMenu = shallowRef(null);
let lastHover = 0;
let lastDragPrediction = 0;
// 우클릭: 배치 중이면 배치를 끝낸다(오른쪽 버튼으로 끌어 시점을 돌린 경우는 제외)
let rightDown = null;
function rightPointerDown(event) { if (event.button === 2) rightDown = [event.clientX, event.clientY]; }
function bodyContext(event) {
  if (tool.value && !draft.value) {
    const moved = rightDown ? Math.hypot(event.clientX - rightDown[0], event.clientY - rightDown[1]) : 0;
    rightDown = null;
    if (moved < 6) { chooseTool(""); activeCardName.value = ""; }
    return;
  }
  if (tool.value || draft.value || gesture) return;
  const id = scene?.pick(event);
  if (id == null) return;
  select(id);
  hover.value = null;
  contextMenu.value = { x: Math.min(event.clientX, innerWidth - 210), y: Math.min(event.clientY, innerHeight - 240) };
}
function duplicateSelected() {
  const body = physics.bodies.find(item => item.id === selected.value);
  if (!body || playing.value) return;
  const position = body.position.slice();
  position[0] += Math.max(body.radius * 3, 0.005);
  commit({ ...structuredClone(body), id: null, position, name: (body.name.slice(0, 35) + " 복제") });
}
const showFiles = ref(false);
const showKeys = ref(false);
const undoEdits = shallowRef([]);
const redoEdits = shallowRef([]);
function restoreEdit(from, to) {
  if (draft.value || gesture || !from.value.length) return;
  const saved = from.value.at(-1);
  const current = sceneSnapshot();
  const undo = from.value.slice(0, -1);
  const redo = [...to.value.slice(-23), current];
  const id = selected.value;
  restoreSnapshot(saved, true);
  from.value = undo;
  to.value = redo;
  if (physics.bodies.some(body => body.id === id)) select(id);
}
const undoSceneEdit = () => restoreEdit(undoEdits, redoEdits);
const redoSceneEdit = () => restoreEdit(redoEdits, undoEdits);
function rememberEdit(before) {
  undoEdits.value = [...undoEdits.value.slice(-23), before];
  redoEdits.value = [];
}
function toggleSide(id) { side.value = side.value === id ? "" : id; playSound("click"); }
const orbit = computed(() => {
  if (!activeBody.value) return null;
  const primary = primaryOf(activeBody.value, bodies.value);
  const elements = orbitElements(activeBody.value, primary);
  return elements && { ...elements, hill: hillRadius(activeBody.value, primary, elements) };
});
const massSlider = computed({
  // 로그 눈금 1e−20 ~ 1e4 M☉(BODY_LIMITS)
  get: () => Math.round((Math.log10(Math.max(BODY_LIMITS.mass[0], Number(placement.value.mass) || BODY_LIMITS.mass[0])) + 20) / 24 * 1000),
  set: value => { placement.value.mass = Number((10 ** (value / 1000 * 24 - 20)).toPrecision(3)); },
});
function applyOrbitSpeed(kind) {
  const body = activeBody.value;
  const o = orbit.value;
  if (!body || !o) return;
  const primary = bodies.value.find(item => item.id === o.primaryId);
  const r = body.position.map((v, i) => v - primary.position[i]);
  const rl = Math.hypot(...r);
  const relative = body.velocity.map((v, i) => v - primary.velocity[i]);
  // 현재 진행 방향을 유지하되 궤도면 안에서 반경에 수직이 되도록
  const radial = r.map(x => x / rl);
  const along = relative.map((v, i) => v - radial[i] * relative.reduce((acc, w, k) => acc + w * radial[k], 0));
  let al = Math.hypot(...along);
  let dir = al > 1e-12 ? along.map(x => x / al) : [-radial[2], 0, radial[0]];
  const target = kind === "escape" ? o.escapeSpeed * 1.02 : o.circularSpeed;
  const candidate = structuredClone(toRaw(physics.bodies.find(item => item.id === body.id)));
  candidate.velocity = dir.map((d, i) => primary.velocity[i] + d * target);
  commit(candidate);
}
const vectorLabels = { position: "위치 (AU)", velocity: "속도 (AU/yr)" };
const activeBody = computed(() => bodies.value.find(body => body.id === selected.value));
// 오른쪽 패널은 천체를 고르거나 편집할 때만 저절로 열리고, 선택을 풀면 접힌다(손잡이로 언제든 직접 열고 닫을 수 있음)
watch(() => Boolean(activeBody.value || draft.value), shown => { rightOpen.value = shown; });
const bodyMeasures = computed(() => {
  if (!activeBody.value) return null;
  const mass = activeBody.value.mass * SOLAR_MASS_KG;
  const radius = activeBody.value.radius * AU_METERS;
  const volume = 4 * Math.PI * radius ** 3 / 3;
  const surfaceGravity = 6.6743e-11 * mass / radius ** 2;
  return { volume, density: mass / volume, surfaceGravity, escape: Math.sqrt(2 * surfaceGravity * radius) / 1000 };
});
const tides = computed(() => {
  if (!activeBody.value) return null;
  const primary = bodies.value.reduce((best, body) => body.mass > activeBody.value.mass &&
    (!best || body.mass > best.mass) ? body : best, null);
  return primary && { name: primary.name, ...tidalDiagnostics(primary, activeBody.value) };
});
const energyText = computed(() => {
  const delta = stats.value.energy - initialEnergy;
  return Math.abs(initialEnergy) < 1e-12 ? format(delta) : `${format(delta / Math.abs(initialEnergy) * 100)}%`;
});
const paths = new Map();
let scene;
let raf;
let lastTime;
let lastRender;
let lastPublish = 0;
let steps = Math.round(elapsed.value / STEP);
let debt = 0;
let delayedFrames = 0;
let gesture;
let resumeEdit;
let showGuides = !savedSession || !savedSession.changed && !savedSession.elapsedYears;
let worker;
let revision = 0;
let pending = false;
let pendingCount = 0;
let lastRate;
const actualRate = ref(0);
const history = shallowRef([]);
const experimentLog = shallowRef([]);
const energyHistory = shallowRef([]);
const comparison = shallowRef(null);
const gpuStatus = ref("");
const comparisonRows = computed(() => {
  if (!comparison.value) return [];
  const other = new Map(bodies.value.map(body => [body.id, body]));
  return comparison.value.bodies.flatMap(a => {
    const b = other.get(a.id);
    if (!b) return [{ id: a.id, name: a.name, a: a.mass, b: null }];
    const speedDelta = Math.hypot(...a.velocity.map((value, axis) => value - b.velocity[axis]));
    return a.mass === b.mass && speedDelta < 1e-10 ? [] : [{ id: a.id, name: a.name, a: a.mass, b: b.mass, speedDelta }];
  }).slice(0, 12);
});
let initialState;

async function runGpuProbe() {
  gpuStatus.value = "WebGPU 가속도 비교 중";
  try {
    const { compareGpuAcceleration } = await import("../scene/sandbox/gpuProbe");
    const result = await compareGpuAcceleration(structuredClone(physics.bodies));
    gpuStatus.value = result
      ? `Float32 가속도 상대 RMS 오차 ${format(result.rmsRelativeError * 100)}% · 읽기 포함 ${format(result.milliseconds)} ms · 재생은 CPU`
      : "WebGPU를 사용할 수 없습니다. CPU로 재생합니다.";
  } catch {
    gpuStatus.value = "WebGPU 비교를 완료하지 못했습니다. CPU로 재생합니다.";
  }
}

function restartExperiment() {
  if (!initialState) return;
  playSound("rewind");
  restoreSnapshot(initialState, true);
  record("동일한 초기 상태에서 재실험");
}



function publish() {
  bodies.value = structuredClone(physics.bodies);
  stats.value = diagnostics(physics.bodies);
  // 느린 배속: 다음 스텝 전까지 쌓인 시간(debt)도 경과 시간에 보여 준다
  elapsed.value = (steps + (playing.value || pauseAfterBatch ? (debt < 1 ? debt + (pending ? pendingCount : 0) : 0) : driftDebt())) * STEP;
  if (energyHistory.value.at(-1)?.step !== steps || energyHistory.value.at(-1)?.energy !== stats.value.energy) {
    energyHistory.value = [...energyHistory.value.slice(-63), {
      step: steps, energy: stats.value.energy,
      event: experimentLog.value.some(event => event.step > (energyHistory.value.at(-1)?.step ?? -1)),
    }];
  }
}

function clearPaths() {
  const baseline = diagnostics(physics.bodies);
  initialEnergy = baseline.energy;
  initialMomentum = baseline.momentum;
  paths.clear();
}

function togglePanel(id) {
  panel.value = panel.value === id ? "" : id;
}

// 일시정지해도 '다음 스텝까지 쌓인 시간'과 워커가 계산 중인 묶음을 버리지 않는다.
// (예전에는 둘 다 버려서, 조금 흘린 뒤 멈추면 천체와 시각이 이전으로 되돌아갔다)
let pauseAfterBatch = false;
let pausedDrift = null; // { ref: 멈춘 순간의 physics, debt: 한 스텝 미만의 남은 진행 }
function settlePause() {
  pausedDrift = debt > 0 && debt < (leaping() ? MAX_LEAP * 2 : 1) ? { ref: physics, debt } : null;
  debt = 0;
  reloadWorker();
  flushLiveEdit();
  publish();
}
function driftDebt() {
  return pausedDrift && pausedDrift.ref === physics ? pausedDrift.debt : 0;
}
function togglePlayback() {
  if (draft.value || gesture) return;
  playing.value = !playing.value;
  playSound(playing.value ? "play" : "pause");
  delayed.value = false;
  delayedFrames = 0;
  lastTime = undefined;
  if (playing.value) {
    // 멈췄던 자리에서 그대로 이어 간다(그사이 편집·되감기로 상태가 바뀌었으면 버림)
    if (!pending) refreshCheckpoint();
    debt = pauseAfterBatch ? debt : driftDebt();
    pauseAfterBatch = false;
    pausedDrift = null;
  } else if (pending) pauseAfterBatch = true; // 계산 중인 묶음이 도착하면 그 결과까지 반영하고 멈춘다
  else settlePause();
}

function track(id) {
  select(id);
  follow.value = follow.value === id ? null : id;
  const target = physics.bodies.find(body => body.id === follow.value);
  if (target) scene?.center(target);
}

function select(id) {
  if (draft.value) return;
  selected.value = id;
  if (id !== null) panel.value = "info";
}

function stopGesture(restore = true) {
  if (!gesture) return;
  const current = gesture;
  if (current.direct) scene?.setDragControls(true);
  gesture = undefined;
  dragging.value = false;
  scene?.preview(null);
  clearPlacementPreview();
  if (scene?.canvas.hasPointerCapture(current.id)) scene.canvas.releasePointerCapture(current.id);
  if (restore) playing.value = current.resume;
  lastTime = undefined;
}

// keepView: 되돌리기·되감기처럼 같은 실험 안에서 상태만 바꿀 때. 배속·시점·따라가던 천체를 그대로 둔다
function reset(id, keepView = false) {
  const kept = keepView ? { selected: selected.value, follow: follow.value } : null;
  liveEdit = liveEditBefore = null;
  hover.value = contextMenu.value = null;
  undoEdits.value = [];
  redoEdits.value = [];
  playSound("rewind");
  stopGesture(false);
  preset.value = id;
  physics = createPhysics(presets[id].create());
  steps = debt = delayedFrames = 0;
  collisionCount = 0;
  lastPhysicsMs = null;
  playing.value = delayed.value = changed.value = false;
  draft.value = null;
  selected.value = kept ? kept.selected : defaultFocusId();
  follow.value = kept ? kept.follow : defaultFocusId();
  tool.value = panel.value = error.value = recent.value = "";
  collision.value = "merge";
  gravity.value = "direct";
  tidalBreakup.value = true;
  clearPaths();
  showGuides = true;
  scene?.clear(keepView);
  if (!keepView) {
    rate.value = presetRate(id);
    scene?.frame(presetView(id));
    gridSpacing.value = presetView(id) / 10;
  }
  publish();
  history.value = [];
  experimentLog.value = [];
  energyHistory.value = [];
  initialState = sceneSnapshot(false);
  reloadWorker();
}

const slots = shallowRef([]);
const slotName = ref("");
const chosenSlot = ref("");
const slotBusy = ref(false);
const slotMessage = ref("");

function sceneSnapshot(withInitial = true) {
  return { version: 2, scenarioId: preset.value, bodies: structuredClone(physics.bodies),
    elapsedYears: steps * STEP, changed: changed.value,
    physicsSettings: { collision: collision.value, gravity: gravity.value, tidalBreakup: tidalBreakup.value },
    nextBodyId: physics.nextBodyId, randomSeed: physics.randomSeed ?? 626,
    ...(withInitial && initialState ? { initialState } : {}) };
}

function reloadWorker() {
  revision++;
  pending = false;
  pendingCount = 0;
  predictionPending = false;
  lastPredictionInput = null;
  worker?.postMessage({ type: "load", revision, step: steps, mode: collision.value, ...sceneSnapshot(false) });
}

function record(type, data = {}) {
  const eventStep = data.step ?? steps;
  const event = { step: eventStep, elapsedYears: eventStep * STEP,
    type, affectedIds: data.oldIds ?? [], position: data.position ?? null, data };
  experimentLog.value = [...experimentLog.value.slice(-127), event];
}

// 재생 중 되감기 지점: 128스텝마다, 빠른 배속에서는 현실 시간 0.25초마다 하나씩
let lastCheckpoint = { steps: 0, at: 0 };
function keepCheckpoint() {
  const now = performance.now();
  if (steps >= lastCheckpoint.steps && (steps - lastCheckpoint.steps < 128 || now - lastCheckpoint.at < 250)) return;
  lastCheckpoint = { steps, at: now };
  checkpoint();
  detectEscapes();
}

function checkpoint() {
  if (history.value.at(-1)?.elapsedYears === steps * STEP) return;
  // 최근 24개는 촘촘히, 오래된 것은 고른 간격으로 남겨 긴 실험도 되감을 수 있게 한다
  let list = [...history.value, sceneSnapshot(false)];
  if (list.length > 64) {
    // 오래된 구간에서 이웃 간격이 가장 좁은 체크포인트 하나를 지워 고르게 분포시킨다
    let drop = 1;
    let gap = Infinity;
    for (let i = 1; i < list.length - 24; i++) {
      const width = list[i + 1].elapsedYears - list[i - 1].elapsedYears;
      if (width < gap) { gap = width; drop = i; }
    }
    list.splice(drop, 1);
  }
  history.value = list;
}

// 재생을 시작하는 상태를 되감기 지점으로 남긴다. 같은 시각의 체크포인트가 편집 전 상태면 새것으로 바꾼다
function refreshCheckpoint() {
  history.value = history.value.filter(item => item.elapsedYears < steps * STEP);
  checkpoint();
}

function rewind(target = steps * STEP - 1e-12) {
  const index = history.value.findLastIndex(item => item.elapsedYears <= target);
  if (index < 0) return;
  const earlier = history.value.slice(0, index + 1);
  const timeline = experimentLog.value.filter(event => event.elapsedYears <= earlier.at(-1).elapsedYears);
  const origin = initialState;
  restoreSnapshot(earlier.at(-1), true);
  history.value = earlier;
  experimentLog.value = timeline;
  initialState = origin;
  record("분기");
}

function exportSnapshot() {
  playSound("save");
  const url = URL.createObjectURL(new Blob([JSON.stringify(sceneSnapshot(), null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "solar-atlas-sandbox.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importSnapshot(event) {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 1_000_000) throw new Error("1 MB 이하의 저장 파일을 선택하세요.");
    restoreSnapshot(JSON.parse(await file.text()));
    slotMessage.value = "JSON 장면을 불러왔습니다.";
  } catch (failure) {
    slotMessage.value = failure.message;
  }
}

async function syncSlots(action, message = "") {
  slotBusy.value = true;
  slotMessage.value = "";
  try {
    slots.value = (await action()).slots;
    slotMessage.value = message;
    return true;
  } catch {
    slotMessage.value = "저장 슬롯에 연결하지 못했습니다.";
    return false;
  } finally {
    slotBusy.value = false;
  }
}

async function saveSlot() {
  const name = slotName.value.trim();
  if (!name || slotBusy.value) return;
  playSound("save");
  if (slots.value.some(slot => slot.name === name) && !await askConfirm({ title: `“${name}” 저장을 덮어쓸까요?`, message: "지금 장면으로 바뀌고, 이전 저장은 되돌릴 수 없어요.", confirm: "덮어쓰기" })) return;
  if (await syncSlots(() => saveSandboxSlot(name, sceneSnapshot()), "장면을 저장했습니다.")) chosenSlot.value = name;
}

const sceneReplacement = shallowRef(null);

function replaceScene(message, apply) {
  if (changed.value || draft.value) sceneReplacement.value = { message, apply };
  else apply();
}

function confirmSceneReplacement() {
  const request = sceneReplacement.value;
  sceneReplacement.value = null;
  request?.apply();
}

function restoreSlot() {
  const snapshot = slots.value.find(slot => slot.name === chosenSlot.value)?.snapshot;
  if (!snapshot) return;
  playSound("rewind");
  replaceScene("저장한 장면으로 교체할까요?", () => {
    try {
      restoreSnapshot(snapshot);
      slotMessage.value = "저장한 장면을 불러왔습니다.";
    } catch (failure) {
      slotMessage.value = failure.message;
    }
  });
}

function restoreSnapshot(raw, keepView = false) {
  const snapshot = readSnapshot(raw);
  reset(snapshot.scenarioId, keepView);
  steps = Math.round(snapshot.elapsedYears / STEP);
  collision.value = snapshot.physicsSettings.collision;
  gravity.value = snapshot.physicsSettings.gravity ?? "direct";
  tidalBreakup.value = snapshot.physicsSettings.tidalBreakup ?? true;
  physics = createPhysics(snapshot.bodies, snapshot);
  changed.value = snapshot.changed;
  showGuides = !snapshot.changed && !steps;
  if (!physics.bodies.some(body => body.id === selected.value)) selected.value = keepView ? null : defaultFocusId();
  if (!physics.bodies.some(body => body.id === follow.value)) follow.value = keepView ? null : defaultFocusId();
  initialState = snapshot.initialState ?? sceneSnapshot(false);
  clearPaths();
  publish();
  checkpoint();
  reloadWorker();
}

async function deleteSlot() {
  const name = chosenSlot.value;
  if (!name || slotBusy.value || !await askConfirm({ title: `“${name}” 저장을 삭제할까요?`, message: "삭제한 저장은 되돌릴 수 없어요.", confirm: "삭제", danger: true })) return;
  if (await syncSlots(() => deleteSandboxSlot(name), "저장을 삭제했습니다.")) chosenSlot.value = "";
}

const elapsedText = computed(() => {
  const days = elapsed.value * 365.25;
  if (days * 24 < 1) return `${Math.floor(days * 1440)}분`;
  if (days < 2) return `${(days * 24).toFixed(1)}시간`;
  return days < 730 ? `${days.toFixed(days < 10 ? 2 : 1)}일` : `${format(elapsed.value)}년`;
});
function stellarStageText(body) {
  const s = body.stellar;
  if (!s) return "—";
  return s.stageName ?? s.remnant ?? "주계열";
}
// 탈출: 주천체에 묶이지 않고(e≥1) 장면 크기의 4배 넘게 멀어진 천체
function detectEscapes() {
  const list = physics.bodies;
  if (list.length > 64) return;
  const gone = new Set(experimentLog.value.filter(event => event.type === "탈출").flatMap(event => event.affectedIds));
  const far = presets[preset.value].frame * 4;
  for (const body of list) {
    if (gone.has(body.id)) continue;
    const primary = primaryOf(body, list);
    const elements = primary && orbitElements(body, primary);
    if (elements && !elements.bound && elements.distance > far) {
      record("탈출", { oldIds: [body.id], position: body.position.slice(), body: { name: body.name } });
      recent.value = `탈출 · ${body.name}`;
    }
  }
}

// 어떤 질량의 항성이든 Genesis 진화 트랙을 켠다
function enableEvolution() {
  const body = physics.bodies.find(item => item.id === selected.value);
  if (!body || body.kind !== "star" || body.stellar) return;
  const candidate = structuredClone(body);
  candidate.stellar = stellarState(Math.min(40, Math.max(0.1, body.mass)),
    { gyrPerYear: body.mass > 8 ? 0.0004 : body.mass > 2 ? 0.005 : 0.05 });
  commit(candidate);
}
function viewInGenesis(body) {
  const s = body.stellar;
  openGenesis({ mass: s?.initialMass ?? body.mass, z: s?.z, ageGyr: s?.track === STELLAR_TRACK ? s.ageGyr : s?.ageGyr ?? null });
}

function choosePresetId(id) {
  playSound("click");
  replaceScene("현재 장면을 새 시나리오로 교체할까요?", () => {
    reset(id);
    side.value = "";
    // 고른 시나리오는 바로 움직인다(빈 장면은 직접 놓은 뒤 재생)
    if (id === "empty") return;
    scene?.intro();
    togglePlayback();
  });
}
function choosePreset(event) {
  const id = event.target.value;
  event.target.value = preset.value;
  replaceScene("현재 장면을 새 시나리오로 교체할까요?", () => reset(id));
}

function frameAll() {
  follow.value = null;
  const frame = Math.max(0.004, presets[preset.value].frame, ...physics.bodies.map(body =>
    Math.hypot(...body.position) + (body.halo ? body.cloud?.outer ?? body.radius : body.radius)));
  scene?.frame(frame);
  gridSpacing.value = frame / 10;
}

function beginEdit(body) {
  resumeEdit = playing.value;
  playing.value = false;
  reloadWorker();
  tool.value = "";
  draft.value = structuredClone(physics.bodies.find(item => item.id === body.id) ?? toRaw(body));
  draft.value.thermal ??= { ...defaultThermal };
  draft.value.composition ??= { ...defaultComposition };
  error.value = "";
  panel.value = "info";
}

function beginAdd() {
  beginEdit(makeBody(null, tool.value || "planet", undefined, undefined, { name: "새 천체" }));
}

function beginCatalogAdd() {
  const template = sandboxCatalogTarget.value;
  const initialDistance = Math.max(1, ...physics.bodies.map(body => Math.abs(body.position[0]) + body.radius)) + 0.15;
  const position = [Math.min(49, initialDistance), 0, 0];
  beginEdit({ ...structuredClone(toRaw(template)), position, velocity: defaultVelocity(position) });
}

function changeKind() {
  const { mass, radius, color } = kinds[draft.value.kind];
  Object.assign(draft.value, { mass, radius, color });
}

function cancelEdit() {
  draft.value = null;
  playing.value = resumeEdit;
  lastTime = undefined;
  error.value = "";
  clearPlacementPreview();
}

function commit(candidate) {
  const before = sceneSnapshot();
  error.value = physics.edit(candidate);
  if (error.value) { playSound("warn"); return false; }
  rememberEdit(before);
  playSound("spawn");
  changed.value = true;
  showGuides = false;
  clearPaths();
  reloadWorker();
  record("편집", { oldIds: [candidate.id], position: candidate.position.slice() });
  publish();
  if (!before.bodies.some(body => body.id === candidate.id) && scene?.crowdedBy(candidate)) frameAll();
  // 배치 중에는 포커스(오른쪽 패널)를 바꾸지 않는다
  if (!tool.value) select(candidate.id);
  return true;
}

// 포커스: 더블클릭으로만 바뀐다. 선택 + 카메라 따라가기
function focusBody(id) {
  const body = physics.bodies.find(item => item.id === id);
  if (!body || draft.value) return;
  selected.value = id;
  follow.value = id;
  scene?.center(body, true);
}
// 가까이 보기: 천체가 화면에 크게 들어오는 거리까지 다가간다
function approachBody(id) {
  const body = physics.bodies.find(item => item.id === id);
  if (!body || draft.value) return;
  selected.value = id;
  follow.value = id;
  // 화면 세로의 약 40%(블랙홀은 원반까지 들어오게 더 멀리서). 카메라가 다가갈 수 있는 최소 거리(2e−6 AU)보다는 멀게
  scene?.center(body, true, Math.max(2.5e-6, body.halo && body.cloud ? body.cloud.outer * 2.6 : body.radius * (body.ring ? body.ring.outer * 3.4 : body.kind === "blackHole" ? 26 : 6)));
}
// 더블클릭: 처음에는 포커스만 옮기고, 이미 따라가는 천체를 다시 더블클릭하면 다가간다
function focusOrApproach(id) {
  if (follow.value === id && selected.value === id) approachBody(id);
  else focusBody(id);
}
function focusAt(event) {
  if (tool.value || draft.value) return;
  const id = scene?.pick(event);
  if (id != null) focusOrApproach(id);
}
// 기본 포커스: 시나리오가 정한 천체(null이면 장면 가운데), 없으면 가장 무거운 항성(없으면 가장 무거운 천체)
function defaultFocusId() {
  const { focus } = presets[preset.value];
  if (focus === null) return null;
  const list = physics.bodies.filter(body => !body.particle);
  const named = focus && list.find(body => body.name === focus);
  if (named) return named.id;
  const stars = list.filter(body => body.kind === "star");
  const pool = stars.length ? stars : list;
  return pool.reduce((best, body) => !best || body.mass > best.mass ? body : best, null)?.id ?? null;
}

// "위성 추가": 행성 이름에 맞는 실제 주요 위성을 원궤도로 붙인다(궤도면은 행성 기준 수평면)
const activeMoons = computed(() => activeBody.value ? knownMoons(activeBody.value.name)
  .filter(moon => !bodies.value.some(body => body.name === moon.name)) : []);
function addKnownMoons() {
  const host = physics.bodies.find(body => body.id === selected.value);
  if (!host || draft.value) return;
  const moons = knownMoons(host.name).filter(moon => !physics.bodies.some(body => body.name === moon.name));
  moons.forEach((moon, index) => {
    const angle = index * 2.399963; // 황금각으로 흩어 놓아 서로 겹치지 않게
    const r = moon.distance;
    const position = [host.position[0] + r * Math.cos(angle), host.position[1], host.position[2] + r * Math.sin(angle)];
    const speed = circularSpeed(host.mass + moon.mass, r) * (moon.retrograde ? -1 : 1);
    const velocity = [host.velocity[0] - Math.sin(angle) * speed, host.velocity[1], host.velocity[2] + Math.cos(angle) * speed];
    commit(makeBody(null, "moon", position, velocity, { name: moon.name, mass: moon.mass, radius: moon.radius }));
  });
  selected.value = host.id;
}

function apply() {
  const candidate = structuredClone(toRaw(draft.value));
  if (candidate.stellar && !validStellar(candidate.stellar)) {
    error.value = "Genesis 항성 시간은 0–500 Gyr/시뮬레이션 년 범위입니다.";
    return;
  }
  if (candidate.kind !== "star") {
    if (!validThermal(candidate.thermal)) {
      error.value = "환경 수치의 입력 범위를 확인하세요.";
      return;
    }
    candidate.composition = normalizedComposition(candidate.composition);
    if (!candidate.composition) {
      error.value = "재질 비율은 음수가 될 수 없고 합계가 0보다 커야 합니다.";
      return;
    }
    if (candidate.composition.mode === "density") candidate.radius = materialRadius(candidate.mass, candidate.composition);
  } else {
    delete candidate.thermal;
    delete candidate.composition;
  }
  if (!commit(candidate)) return;
  cancelEdit();
  select(candidate.id);
}

function removeSelected() {
  if (!activeBody.value || draft.value || gesture) return;
  rememberEdit(sceneSnapshot());
  playSound("vanish");
  physics.remove(selected.value);
  record("삭제", { oldIds: [selected.value] });
  reloadWorker();
  if (follow.value === selected.value) follow.value = null;
  selected.value = null;
  changed.value = true;
  showGuides = false;
  clearPaths();
  publish();
}

function chooseTool(id) {
  placementTemplate = null;
  if (draft.value) return;
  tool.value = id;
  error.value = "";
  if (id) {
    const { mass, radius } = kinds[id];
    placement.value = { ...placement.value, mass, radius };
  }
}

watch(tool, value => {
  stopGesture();
  clearPlacementPreview();
  scene?.preview(null);
  scene?.setTool(Boolean(value));
});

function clearPlacementPreview() {
  placementPoint = placementVelocity = null;
  previewStatus.value = "";
  predictionRequest++;
  predictionPending = false;
  lastPredictionInput = null;
  scene?.prediction(null);
  scene?.guide(null);
}

function showPrediction(result) {
  scene?.prediction(result.error ? null : result);
  previewStatus.value = result.error || (result.collision ? "첫 충돌 · 주황색 표시"
    : `예상 경로 ${(result.steps * STEP * 365.25).toFixed(1)}일 · 흰 점에서 계산 종료`);
}

function requestPrediction(now) {
  if (predictionPending || now - lastPrediction < (physics.bodies.length > 64 ? 180 : 100)) return;
  if (!draft.value && !(tool.value && placementPoint && placementVelocity)) return;
  lastPrediction = now;
  const candidate = draft.value ? structuredClone(toRaw(draft.value))
    : placementCandidate(placementPoint, placementVelocity);
  if (draft.value && candidate.kind !== "star" && candidate.composition?.mode === "density") {
    const composition = normalizedComposition(candidate.composition);
    if (composition) candidate.radius = materialRadius(candidate.mass, composition);
  }
  const reference = referenceBody()?.id;
  const referenceId = reference === candidate.id ? null : reference;
  const input = JSON.stringify([steps, candidate, referenceId]);
  if (input === lastPredictionInput) return;
  lastPredictionInput = input;
  if (worker) {
    predictionPending = true;
    worker.postMessage({ type: "predict", revision, request: ++predictionRequest, candidate, referenceId });
  } else {
    showPrediction(predictPlacement(physics.bodies, candidate, referenceId, collision.value, 256, 6,
      { step: steps, randomSeed: physics.randomSeed, nextBodyId: physics.nextBodyId,
        physicsSettings: { gravity: gravity.value, tidalBreakup: tidalBreakup.value } }));
  }
}

const energyBars = computed(() => {
  const values = energyHistory.value;
  if (!values.length) return [];
  const low = Math.min(...values.map(value => value.energy));
  const span = Math.max(1e-28, Math.max(...values.map(value => value.energy)) - low);
  return values.map(value => ({ ...value, height: 10 + 90 * (value.energy - low) / span }));
});

function referenceBody() {
  return physics.bodies.find(body => body.id === placement.value.reference)
    ?? physics.bodies.find(body => body.id === placementRefId)
    ?? physics.bodies.reduce((best, body) => !best || body.mass > best.mass ? body : best, null);
}

// ── 배치 기준 천체: 커서 점을 품은 가장 안쪽 힐 구의 천체(목성 근처면 목성, 목성의 위성 근처면 그 위성)
// 힐 구 경계에서 기준이 깜빡이지 않도록 지금 기준은 1.1배까지 유지하고 새 기준은 0.9배 안에서만 잡는다
let placementRefId = null;
let placementPointer = null;
function placementReferenceAt(point) {
  const fixed = physics.bodies.find(body => body.id === placement.value.reference);
  if (fixed) return (placementRefId = fixed.id, fixed);
  const mass = Number(placement.value.mass) || 0;
  let list = physics.bodies.filter(body => !body.particle && body.mass > mass);
  if (!list.length) return (placementRefId = null, null);
  // 수백 천체 장면에서도 커서 이동마다 가볍게: 무거운 천체 상위 48개만 기준 후보
  if (list.length > 48) list = list.slice().sort((a, b) => b.mass - a.mass).slice(0, 48);
  let best = null;
  let bestHill = Infinity;
  for (const body of list) {
    const hill = hillExtent(body, physics.bodies);
    if (hill < bestHill && gap(point, body.position) < hill * (body.id === placementRefId ? 1.1 : 0.9)) {
      best = body;
      bestHill = hill;
    }
  }
  best ??= list.reduce((a, b) => b.mass > a.mass ? b : a);
  placementRefId = best.id;
  return best;
}
// 기준 천체의 높이(y)를 지나는 수평면에서 커서 점을 구한다
function placementPointAt(pointer) {
  // 먼저 카메라가 보는 높이의 평면에서 찾는다. 예전에는 직전 기준 천체(대개 태양, y≈0) 높이를 써서,
  // 궤도가 기울어 y가 수십만 km 떨어진 토성 근처를 확대해 보면 광선이 그 평면에 닿지 않아 배치가 전혀 안 됐다
  const height = scene?.focusHeight() ?? physics.bodies.find(body => body.id === placementRefId)?.position[1] ?? 0;
  let point = scene?.planePoint(pointer, height);
  if (!point) return null;
  const ref = placementReferenceAt(point);
  if (ref && ref.position[1] !== height) point = scene.planePoint(pointer, ref.position[1]) ?? point;
  return { point, ref };
}
// 기준 천체를 도는 원궤도 속도(placementMath.orbitVelocity에 지금 배치 설정을 넣는다)
function orbitVelocityAt(point, ref, tilt = 0) {
  return orbitVelocity(point, ref, placement.value.mass, { retrograde: placement.value.retrograde, tilt });
}
// L4·L5 스냅(placementMath.findLagrangeSnap)
let placementSnap = null;
function lagrangeSnapAt(point, ref) {
  return findLagrangeSnap(point, ref, physics.bodies, Number(placement.value.mass) || 0);
}
function lagrangeSnapNow(snap) {
  return currentLagrangeSnap(snap, physics.bodies);
}
// 발사: 기준 천체 중심을 향해 탈출 속도로 쏜다
function launchVelocityAt(point, ref) {
  return launchVelocity(point, ref, placement.value.mass);
}
function defaultVelocityAt(point, ref) {
  const mode = placement.value.mode;
  return mode === "rest" ? [0, 0, 0] : mode === "drag" ? launchVelocityAt(point, ref) : orbitVelocityAt(point, ref);
}
function hoverPlacement() {
  const hit = placementPointer && placementPointAt(placementPointer);
  placementSnap = hit && placement.value.mode === "orbit" ? lagrangeSnapAt(hit.point, hit.ref) : null;
  if (placementSnap) return updatePlacementPreview(placementSnap.point, placementSnap.velocity);
  updatePlacementPreview(hit?.point ?? null, hit ? defaultVelocityAt(hit.point, hit.ref) : null);
}
// 누르는 동안의 후보: 기준 천체를 따라 움직이는 상대 위치 + 경사/발사 속도
function gestureCandidate() {
  const ref = physics.bodies.find(body => body.id === gesture.refId);
  const snap = gesture.lagrange && lagrangeSnapNow(gesture.lagrange);
  placementSnap = snap;
  if (snap) {
    if (placement.value.mode === "drag" && gesture.launch) {
      return { position: snap.point, velocity: gesture.launch.map((value, axis) => (ref?.velocity[axis] ?? 0) + value) };
    }
    return { position: snap.point, velocity: snap.velocity };
  }
  const position = ref ? gesture.offset.map((value, axis) => ref.position[axis] + value) : gesture.position;
  if (placement.value.mode === "rest") return { position, velocity: [0, 0, 0] };
  if (placement.value.mode === "drag" && gesture.launch) {
    return { position, velocity: gesture.launch.map((value, axis) => (ref?.velocity[axis] ?? 0) + value) };
  }
  if (placement.value.mode === "drag") return { position, velocity: launchVelocityAt(position, ref) };
  return { position, velocity: orbitVelocityAt(position, ref, gesture.tilt) };
}

function placementCandidate(position, velocity) {
  return makeBody(null, tool.value, position, velocity, {
    ...placementTemplate, id: null, position, velocity,
    mass: placement.value.mass, radius: placement.value.radius,
    name: placementTemplate?.name ?? `${kinds[tool.value].label} ${steps + physics.bodies.length + 1}`,
  });
}

// 배치 가이드: 기준 천체 중심까지 거리선, 기준 천체의 가장 가까운 위성까지 거리선, 공전 원
function placementGuide(position, velocity) {
  const ref = position && physics.bodies.find(body => body.id === (gesture?.refId ?? placementRefId));
  if (!ref) return null;
  const rel = position.map((value, axis) => value - ref.position[axis]);
  const r = Math.hypot(...rel);
  if (!(r > 0)) return null;
  const snapped = placementSnap ? ` · ${placementSnap.name} L${placementSnap.index + 1}` : "";
  const lines = [{ from: ref.position, to: position, text: formatGap(r) + snapped }];
  // 가장 가까운 위성: 기준 천체의 힐 구 안에 있는 더 가벼운 천체. 커서보다 1.5배 이상 멀면 표시하지 않는다(소프트 캡)
  const hill = hillExtent(ref, physics.bodies);
  let moon = null;
  let moonGap = Infinity;
  for (const body of physics.bodies) {
    if (body.id === ref.id || body.particle || body.mass >= ref.mass) continue;
    if (gap(body.position, ref.position) > hill) continue;
    const d = gap(body.position, position);
    if (d < moonGap) [moon, moonGap] = [body, d];
  }
  if (moon && moonGap < r * 1.5) lines.push({ from: moon.position, to: position, text: `${moon.name} · ${formatGap(moonGap)}` });
  let ring = null;
  if (velocity && placement.value.mode === "orbit") {
    const v = velocity.map((value, axis) => value - ref.velocity[axis]);
    const normal = [rel[1] * v[2] - rel[2] * v[1], rel[2] * v[0] - rel[0] * v[2], rel[0] * v[1] - rel[1] * v[0]];
    ring = { center: ref.position, point: position, radius: r, normal: Math.hypot(...normal) > 0 ? normal : [0, 1, 0] };
  }
  // 로슈 한계: 놓을 천체가 기준 천체에 찢기는 거리와, 반대로 (목성을 수성 곁에 놓을 때처럼) 기준 천체가 놓을 천체에 찢기는 거리 중 큰 쪽
  let roche = null;
  const mass = Number(placement.value.mass) || 0;
  const size = Number(placement.value.radius) || 0;
  if (mass > 0 && size > 0 && ref.radius > 0) {
    const density = (m, radius) => m / radius ** 3;
    const placedTorn = 2.44 * ref.radius * Math.cbrt(density(ref.mass, ref.radius) / density(mass, size));
    const refTorn = 2.44 * size * Math.cbrt(density(mass, size) / density(ref.mass, ref.radius));
    const limit = Math.max(placedTorn, refTorn);
    if (limit > ref.radius + size) {
      roche = { center: ref.position, radius: limit, normal: ring?.normal ?? [0, 1, 0],
        text: `로슈 한계 · ${formatGap(limit)}${refTorn > placedTorn ? ` · ${ref.name} 붕괴` : ""}` };
    }
  }
  return { ring, lines, roche };
}

function updatePlacementPreview(position, velocity) {
  placementPoint = position;
  placementVelocity = velocity;
  scene?.preview(position, velocity, false, placement.value.radius);
  scene?.guide(position && velocity ? placementGuide(position, velocity) : null);
  if (!position || !velocity) clearPlacementPreview();
}

// 호버 강조 원: 커서 아래 천체, 배치 중에는 지금 기준 천체
let labelHoverId = null;
function labelHover(event) { labelHoverId = event.detail; }
function labelFocus(event) { if (!tool.value) focusOrApproach(event.detail); }
function updateHoverRing() {
  const id = tool.value && !draft.value && placementPoint ? placementRefId : labelHoverId ?? hover.value?.body?.id;
  const body = id != null && physics.bodies.find(item => item.id === id);
  // 위치는 장면이 실제로 그린 천체(앞당겨 그린 위치)에서 가져온다: 물리 위치를 쓰면 느린 배속·일시정지 중
  // 빠르게 도는 위성은 화면의 천체와 최대 한 스텝(약 2시간)만큼 어긋난 빈 곳에 강조 원이 떴다
  scene?.hover(body ? { id: body.id, position: body.position, radius: body.radius } : null);
  refreshHoverTip();
}
// 툴팁 실시간 갱신: 마우스를 올려 둔 채여도 질량(가스 유출 등)·속도·거리가 바뀌는 대로 다시 읽는다(초당 약 6번)
let lastHoverTip = 0;
function refreshHoverTip() {
  const tip = hover.value;
  if (!tip || performance.now() - lastHoverTip < 160) return;
  lastHoverTip = performance.now();
  const body = physics.bodies.find(item => item.id === tip.body.id);
  if (!body) return (hover.value = null);
  const primary = primaryOf(body, physics.bodies);
  hover.value = { ...tip, body: { ...body }, distance: primary ? Math.hypot(...body.position.map((v, i) => v - primary.position[i])) : null };
}

function placementWheel(event) {
  if (!tool.value || draft.value || !event.shiftKey || !event.deltaY) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const mass = Number(placement.value.mass) || kinds[tool.value].mass;
  placement.value.mass = Number(Math.min(BODY_LIMITS.mass[1], Math.max(BODY_LIMITS.mass[0], mass * 10 ** (-Math.sign(event.deltaY) / 10))).toPrecision(6));
}

function advance() {
  const collisions = physics.step(collision.value);
  if (!collisions) {
    playing.value = false;
    error.value = "계산 범위를 벗어나 직전 상태에서 멈췄습니다.";
    publish();
    return false;
  }
  steps++;
  showGuides = false;
  handleCollisions(collisions);
  if (steps % 32 === 0) appendPaths(physics.bodies.map(body => [body.id, body.position]));
  keepCheckpoint();
  if (collisions.length) publish();
  return true;
}

// 충돌음: 한 번에 여러 건이면 가장 큰 것만, 너무 잦으면 건너뛴다
let lastImpactAt = 0;
function impactSound(collisions) {
  const now = performance.now();
  if (now - lastImpactAt < 90) return;
  const loudest = collisions.filter(event => event.type !== "백색왜성" && !event.gas && (!event.stellar || event.explosion)).sort((a, b) => (b.body?.mass || 0) - (a.body?.mass || 0))[0];
  if (!loudest) return;
  lastImpactAt = now;
  playSound("impact", loudest.type ?? "합체", loudest.body?.mass || 0, loudest.impactEnergy || 0);
}
// 연출 카메라: 큰 사건이면 다가가 보여 준다. 배치·편집·끌기 중이거나 입자가 많은 장면에서는 끼어들지 않는다
function direct(body, shot) {
  if (!display.value.cinema || !scene || tool.value || draft.value || gesture || !playing.value || physics.bodies.length > 64) return;
  scene.direct(body, shot);
}
// 초신성을 앞둔 별이 터지기까지 남은 시간(지금 배속 기준 초). 터질 별이 없으면 null
function nextExplosion() {
  let next = null;
  for (const body of physics.bodies) {
    const state = body.stellar;
    if (body.kind !== "star" || state?.track !== STELLAR_TRACK || !(state.gyrPerYear > 0)) continue;
    const blast = trackFor(state.initialMass, state.z ?? undefined).stages.find(stage => stage.explosion);
    if (!blast) continue;
    const seconds = (blast.start / 1e9 - state.ageGyr) / state.gyrPerYear * YEAR_SECONDS / rate.value;
    if (seconds >= 0 && (!next || seconds < next.seconds)) next = { body, seconds };
  }
  return next;
}
const PRELUDE = 2.2;
let doom = null;
function watchExplosion() {
  doom = nextExplosion();
  if (doom && doom.seconds < PRELUDE && !preferences.reduceMotion) direct(doom.body, { distance: doom.body.radius * 7, hold: 9 });
}
function handleCollisions(collisions) {
  impactSound(collisions);
  collisionCount += collisions.filter(event => event.type !== "백색왜성" && !event.stellar && !event.gas).length;
  for (const event of collisions) {
    const { oldIds, body } = event;
    if (oldIds?.length) scene?.adoptCloud(oldIds, body.id);
    record(event.type ?? "합체", event);
    if (event.stellar) {
      if (event.explosion) {
        const reach = scene?.supernova({ ...body, position: event.position });
        if (reach) direct(body, { distance: reach * 2.3, hold: 9 });
        if (!preferences.reduceMotion) slowMotion = { start: performance.now(), length: 6500 };
      }
      recent.value = `${event.type} · ${body.name}`;
      initialEnergy = diagnostics(physics.bodies).energy;
      continue;
    }
    if (event.type !== "반발" && event.type !== "백색왜성") {
      if (oldIds.includes(selected.value)) selected.value = body.id;
      if (oldIds.includes(follow.value)) follow.value = body.id;
      oldIds.forEach(id => paths.delete(id));
    }
    if (event.ring) {
      // 로슈 붕괴: 위성이 사라지고 주천체에 고리가 생긴다
      if (oldIds.includes(selected.value)) selected.value = body.id;
      if (oldIds.includes(follow.value)) follow.value = body.id;
      oldIds.forEach(id => paths.delete(id));
      scene?.tidalBreak(event);
      direct(body, { distance: body.radius * (body.ring?.outer ?? 3) * 4, hold: 5.5 });
      if (!preferences.reduceMotion) slowMotion = { start: performance.now(), length: 2600 };
    } else if (event.impact && !event.impact.capture) {
      scene?.impact(event);
      // 큰 충돌은 잠깐 슬로모션으로 보여 준다(질량비가 클수록 길게)
      if (!preferences.reduceMotion && event.impact.ratio > 0.003) {
        slowMotion = { start: performance.now(), length: 1400 + Math.min(2200, Math.sqrt(event.impact.ratio) * 6000) };
        direct(body, { distance: body.radius * (body.kind === "star" ? 11 : 9), hold: body.kind === "star" ? 8 : 5 });
      }
    } else if (event.type !== "백색왜성" && !event.gas) scene?.flash({ ...body, position: event.position ?? body.position });
    recent.value = `${event.type ?? "합체"} · ${body.name}`;
    initialEnergy = diagnostics(physics.bodies).energy;
  }
}

function appendPaths(samples) {
    for (const [id, position] of samples) {
      let path = paths.get(id);
      if (!path) {
        path = { points: new Float64Array(512 * 3), head: 0, count: 0, version: 0 };
        paths.set(id, path);
      }
      path.points.set(position, path.head * 3);
      path.head = (path.head + 1) % 512;
      path.count = Math.min(512, path.count + 1);
      path.version++;
    }
}

function manualStep() {
  if (playing.value || draft.value || gesture || pending) return;
  playSound("step");
  refreshCheckpoint();
  if (worker) {
    pending = true;
    worker.postMessage({ type: "step", revision, count: 1 });
    return;
  }
  advance();
  publish();
}


// 슬로모션: 충돌 순간 시간이 거의 멈췄다가 원래 배속으로 부드럽게 돌아온다
let slowMotion = null;
function slowFactor(now) {
  // 폭발 직전에는 시간이 차츰 느려진다
  if (!slowMotion) return doom && doom.seconds < PRELUDE && !preferences.reduceMotion ? Math.max(0.35, doom.seconds / PRELUDE) : 1;
  const t = (now - slowMotion.start) / slowMotion.length;
  if (t >= 1) {
    slowMotion = null;
    return 1;
  }
  return 0.03 + 0.97 * t * t * (3 - 2 * t);
}
const leaping = () => rate.value > LEAP_RATE && !slowMotion;
function animate(now) {
  if (document.hidden) {
    lastTime = undefined;
  } else {
    flushLiveEdit();
    // 재생 중 배치: 기준 천체가 움직이므로 미리보기를 매 프레임 다시 붙인다
    if (tool.value && !draft.value && playing.value) {
      if (gesture?.placing) {
        const candidate = gestureCandidate();
        updatePlacementPreview(candidate.position, candidate.velocity);
      } else if (!gesture) hoverPlacement();
    }
    if (playing.value) watchExplosion();
    requestPrediction(now);
    updateHoverRing();
    if (playing.value && lastTime !== undefined) {
      const perSecond = rate.value * slowFactor(now) / YEAR_SECONDS / STEP;
      const leap = leaping();
      // 못 따라간 시간은 0.1초어치까지만 쌓아 둔다(그 이상은 버려서, 배속을 낮추면 바로 따라온다).
      // GPU 입자가 있으면 한 프레임에 입자가 정확히 따라올 수 있는 만큼만 흐른다
      const room = Math.min(Math.max(128, perSecond * 0.1), (scene?.particleReach() ?? Infinity) / STEP);
      debt = Math.min(room, debt + (now - lastTime) / 1000 * perSecond);
      // 큰 걸음은 32스텝 경계에 맞춰 보내야 배속이 달라도 같은 걸음으로 계산된다
      const ready = leap ? Math.floor((steps % MAX_LEAP + debt) / MAX_LEAP) * MAX_LEAP - steps % MAX_LEAP : Math.floor(debt);
      if (worker && !pending && ready >= 1) {
        pendingCount = ready;
        debt -= pendingCount;
        pending = true;
        worker.postMessage({ type: "play", revision, count: pendingCount, leap, budget: 12 });
      }
      for (let count = 0; !worker && debt >= 1 && count < (physics.bodies.length > 32 ? 4 : 24); count++) {
        if (!advance()) {
          debt = 0;
          break;
        }
        debt--;
      }
      delayedFrames = debt >= (leap ? MAX_LEAP * 2 : 1) ? delayedFrames + 1 : 0;
      delayed.value = delayedFrames >= 2;
      if (now - lastPublish >= 200) {
        lastPublish = now;
        publish();
      }
    }
    lastTime = now;
    if (scene && !unavailable.value && (!preferences.fps || lastRender === undefined || now - lastRender >= 1000 / preferences.fps - 1)) {
      if (!tool.value) scene.preview(null);
      // 느린 배속에서는 한 스텝(약 2시간)이 여러 프레임에 걸치므로, 남은 시간만큼 속도로 앞당겨 그려 부드럽게 움직인다
      const ahead = (playing.value || pauseAfterBatch ? debt + (pending ? pendingCount : 0) : driftDebt()) * STEP;
      const fill = ahead > 0 && ahead < STEP * (leaping() ? MAX_LEAP * 2 : 2) ? ahead : 0;
      const drawn = fill ? extrapolate(physics.bodies, fill) : physics.bodies;
      const renderStart = performance.now();
      scene.render(drawn, paths, { ...display.value, placing: Boolean(tool.value && !draft.value), selected: selected.value, follow: follow.value,
        acceleration: display.value.vectors ? physics.accelerationOf(selected.value) : null,
        modelScale: modelScale.value, playing: playing.value, time: (steps * STEP) + fill, guides: showGuides && preset.value === "system" });
      lastRender = now;
      // 화면 전환 연출은 셰이더 컴파일이 끝난 뒤에 시작한다. 실제 컴파일은 첫 렌더가 아니라 천체가 처음 그려지는
      // 프레임(대개 두 번째)에서 1초 넘게 걸리므로, 가벼운 프레임이 두 번 이어질 때를 '준비됨'으로 본다
      if (!firstFrameShown) {
        warmFrames = performance.now() - renderStart < 40 ? warmFrames + 1 : 0;
        if (warmFrames >= 2 || now - mountedAt > 4000) {
          firstFrameShown = true;
          requestAnimationFrame(() => {
            scene?.intro();
            markModeReady("sandbox");
          });
        }
      }
    }
  }
  raf = requestAnimationFrame(animate);
}

function defaultVelocity(position) {
  if (placement.value.mode === "rest") return [0, 0, 0];
  return orbitVelocityAt(position, placementReferenceAt(position));
}

function pointerdown(event) {
  if (!event.isPrimary) {
    stopGesture();
    return;
  }
  if (event.button !== 0 || draft.value) return;
  contextMenu.value = null;
  hover.value = null;
  const hit = tool.value ? placementPointAt(event) : null;
  if (tool.value && !hit) return;
  const placing = Boolean(tool.value);
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, position: hit?.point ?? null, placing, resume: playing.value,
    refId: hit?.ref?.id ?? null, offset: hit?.ref ? hit.point.map((value, axis) => value - hit.ref.position[axis]) : null, tilt: 0, launch: null,
    lagrange: hit && placing && placement.value.mode === "orbit" ? lagrangeSnapAt(hit.point, hit.ref) : null };
  if (placing) {
    // 재생은 멈추지 않는다: 미리보기는 기준 천체를 따라 움직이고, 놓는 순간의 상대 위치로 만든다
    dragging.value = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const candidate = gestureCandidate();
    updatePlacementPreview(candidate.position, candidate.velocity);
  }
}

function pointermove(event) {
  if (!gesture || event.pointerId !== gesture.id) {
    if (!tool.value && !draft.value && !contextMenu.value && event.pointerType === "mouse" && performance.now() - lastHover > 60) {
      lastHover = performance.now();
      const id = scene?.pick(event);
      const body = physics.bodies.find(item => item.id === id);
      const primary = body && primaryOf(body, physics.bodies);
      hover.value = body ? { body, distance: primary ? Math.hypot(...body.position.map((v, i) => v - primary.position[i])) : null,
        x: Math.min(event.clientX + 14, innerWidth - 195), y: Math.min(event.clientY + 14, innerHeight - 110) } : null;
    }
    if (tool.value && !gesture && !draft.value && event.pointerType === "mouse") {
      placementPointer = { clientX: event.clientX, clientY: event.clientY };
      hoverPlacement();
    }
    return;
  }
  if (gesture.blocked) {
    return;
  }
  if (gesture.direct) {
    if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 6) return;
    const point = scene.planePoint(event, gesture.body.position[1]);
    if (!point) return;
    const { body, point: start, velocityHandle } = gesture;
    const delta = point.map((v, i) => v - start[i]);
    gesture.candidate = { ...body,
      position: velocityHandle ? body.position : body.position.map((v, i) => v + delta[i]),
      velocity: velocityHandle ? body.velocity.map((v, i) => v + delta[i] * 12) : body.velocity };
    dragging.value = true;
    if (performance.now() - lastDragPrediction > 100) {
      lastDragPrediction = performance.now();
      const others = physics.bodies.filter(item => item.id !== body.id);
      scene.prediction(predictPlacement(physics.bodies, gesture.candidate, primaryOf(body, others)?.id, collision.value, 96, 4,
        { physicsSettings: { gravity: gravity.value, tidalBreakup: tidalBreakup.value } }));
    }
    return;
  }
  if (!gesture.placing) return;
  placementPointer = { clientX: event.clientX, clientY: event.clientY };
  const distance = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y);
  if (placement.value.mode === "orbit") {
    // 누른 채 위로 끌면 궤도가 위로 기운다(200px ≈ 90°)
    gesture.tilt = Math.max(-Math.PI, Math.min(Math.PI, (gesture.y - event.clientY) / 200 * Math.PI / 2));
  } else if (placement.value.mode === "drag") {
    const end = distance >= 6 && scene.planePoint(event, gesture.position[1]);
    if (end) {
      const delta = end.map((value, axis) => value - gesture.position[axis]);
      const length = Math.hypot(...delta);
      gesture.launch = delta.map(value => value * (length ? Math.min(12, 40 / length) : 0));
    } else gesture.launch = null;
  }
  const candidate = gestureCandidate();
  updatePlacementPreview(candidate.position, candidate.velocity);
}

function pointerup(event) {
  if (!gesture || event.pointerId !== gesture.id) return;
  if (gesture.direct) {
    pointermove(event);
    if (gesture.candidate) commit(gesture.candidate);
  } else if (gesture.placing) {
    pointermove(event);
    const candidate = gestureCandidate();
    // 같은 카드가 선택된 채로 남아 연속 배치된다
    commit(placementCandidate(candidate.position, candidate.velocity));
  }
  stopGesture();
}

function cancelPointer(event) {
  if (event.pointerId === gesture?.id) stopGesture();
}

function pointerleave() {
  hover.value = null;
  if (!gesture) placementPointer = null;
  if (gesture && !gesture.placing && !gesture.direct) stopGesture();
  if (!gesture) {
    scene?.preview(null);
    clearPlacementPreview();
  }
}

// Esc: 진행 중인 것을 하나씩 취소하고, 더 취소할 것이 없으면 false를 돌려 공통 설정(+ 공통 UI)이 열리게 한다
function cancelOnEscape() {
  if (settingsOpen.value || document.querySelector("dialog[open]")) return false;
  if (gesture) stopGesture();
  else if (contextMenu.value) contextMenu.value = null;
  else if (draft.value) cancelEdit();
  else if (tool.value) { chooseTool(""); activeCardName.value = ""; }
  else if (side.value) side.value = "";
  else if (showView.value) showView.value = false;
  else if (selected.value != null) { selected.value = null; follow.value = null; }
  else return false;
  return true;
}
function keydown(event) {
  if (settingsOpen.value || document.querySelector('dialog[open]')) return;
  if (event.code === "Escape") return;
  if (acceptsPauseShortcut(event)) {
    event.preventDefault();
    togglePlayback();
  } else if (!event.isComposing && !event.target?.closest?.("input, textarea, select, [contenteditable]") && !event.altKey && !event.metaKey) {
    const key = event.key.toLowerCase();
    if (event.ctrlKey && key === "z") {
      if (event.shiftKey) restoreEdit(redoEdits, undoEdits);
      else restoreEdit(undoEdits, redoEdits);
    } else if (event.ctrlKey) return;
    else if (key === "," || key === "-" || key === "_") changeRate(-1);
    else if (key === "." || key === "+" || key === "=") changeRate(1);
    else if (key === "f" && activeBody.value && follow.value !== activeBody.value.id) track(activeBody.value.id);
    else if (key === "delete" || key === "backspace") removeSelected();
    else if (key === "a") leftOpen.value = !leftOpen.value;
    else if (key === "h") frameAll();
    else if (key === "?") showKeys.value = true;
    else return;
    event.preventDefault();
  }
}
const bindings = { pointerdown, pointermove, pointerup, pointercancel: cancelPointer, lostpointercapture: cancelPointer, pointerleave };
let resumeContext = false;
function lostContext(event) {
  event.preventDefault();
  stopGesture();
  resumeContext = playing.value;
  playing.value = false;
  reloadWorker();
  unavailable.value = true;
}

function restoredContext() {
  unavailable.value = false;
  if (!draft.value) playing.value = resumeContext;
  lastTime = undefined;
}

function changePhysics() {
  changed.value = true;
  physics = createPhysics(physics.bodies, { ...sceneSnapshot(false), step: steps });
  reloadWorker();
  record("계산 방식 변경");
}

function blur() {
  stopGesture();
  lastTime = undefined;
}

onMounted(() => {
  escapeInterceptors.add(cancelOnEscape);
  void syncSlots(fetchSandboxSlots);
  initialState = savedSession?.initialState ?? sceneSnapshot(false);
  if (selected.value == null) selected.value = follow.value = defaultFocusId();
  rightOpen.value = selected.value != null;
  checkpoint();
  try {
    worker = new Worker(new URL("../scene/sandbox/engine.worker.js", import.meta.url), { type: "module" });
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      pending = false;
      predictionPending = false;
      recent.value = "이 브라우저에서 저부하 계산을 사용합니다.";
    };
    worker.onmessage = ({ data }) => {
      if (data.revision !== revision) {
        // 오래된 예측 응답이라도 대기 상태는 풀어야 다음 예측이 나간다
        if (data.type === "predict" && data.request === predictionRequest) {
          predictionPending = false;
          lastPredictionInput = null;
        }
        return;
      }
      if (data.type === "predict") {
        if (data.request === predictionRequest) {
          predictionPending = false;
          showPrediction(data.prediction);
        }
        return;
      }
      if (data.type === "edit") {
        pending = false;
        error.value = data.error ?? "";
        if (!data.error) {
          physics = createPhysics(data.bodies, data);
          changed.value = true;
          if (!playing.value) publish();
        }
        return;
      }
      if (!["step", "play"].includes(data.type)) return;
      pending = false;
      const now = performance.now();
      if (lastRate !== undefined && data.type === "play") {
        actualRate.value = (data.step - steps) * STEP * YEAR_SECONDS * 1000 / Math.max(1, now - lastRate);
      }
      lastRate = now;
      // 시간 안에 다 계산하지 못한 몫은 다음 묶음으로 넘긴다
      if (data.type === "play" && !data.error) debt += Math.max(0, pendingCount - (data.step - steps));
      steps = data.step;
      if (Number.isFinite(data.physicsMs)) lastPhysicsMs = data.physicsMs;
      physics = createPhysics(data.bodies, data);
      showGuides = false;
      for (const sample of data.samples) appendPaths(sample);
      handleCollisions(data.events);
      if (data.type === "play") keepCheckpoint();
      if (data.error) {
        error.value = data.error;
        playing.value = false;
      }
      if (pauseAfterBatch && !playing.value) {
        pauseAfterBatch = false;
        settlePause();
      } else if (data.type === "step" || data.events.length || now - lastPublish >= 200 || data.error) {
        lastPublish = now;
        publish();
      }
    };
    reloadWorker();
  } catch {
    recent.value = "이 브라우저에서 저부하 계산을 사용합니다.";
  }
  publish();
  try {
    scene = createSandboxScene(host.value);
    host.value.addEventListener("sandbox-label-hover", labelHover);
    host.value.addEventListener("sandbox-label-focus", labelFocus);
    // 연출 도중 사용자가 시점을 잡으면 보던 천체를 이어서 따라간다
    host.value.addEventListener("sandbox-shot-taken", event => {
      if (physics.bodies.some(body => body.id === event.detail)) follow.value = event.detail;
    });
    scene.frame(presetView(preset.value));
    for (const [name, handler] of Object.entries(bindings)) scene.canvas.addEventListener(name, handler);
    scene.canvas.addEventListener("wheel", placementWheel, { capture: true, passive: false });
    scene.canvas.addEventListener("dblclick", focusAt);
    scene.canvas.addEventListener("webglcontextlost", lostContext);
    scene.canvas.addEventListener("webglcontextrestored", restoredContext);
  } catch {
    unavailable.value = true;
    markModeReady("sandbox"); // 3D를 못 띄우면 기다리지 않는다
  }
  if (sandboxStarTarget.value) {
    setLabStar(sandboxStarTarget.value);
    sandboxStarTarget.value = null;
    reset("stellarLab");
    recent.value = "Genesis에서 가져온 별로 실험을 시작합니다.";
  }
  window.addEventListener("keydown", keydown);
  window.addEventListener("blur", blur);
  document.addEventListener("visibilitychange", blur);
  raf = requestAnimationFrame(animate);
  // Constellation 레시피: 장면 상태로 지금 실험을 공유하고, 받은 레시피를 그대로 불러온다
  releaseScene = registerScene("sandbox", () => ({ ...sceneSnapshot(false), preset: preset.value }));
  applyRecipe();
});
let releaseScene;
function applyRecipe() {
  const recipe = sandboxRecipeRequest.value;
  if (!recipe || !scene) return;
  sandboxRecipeRequest.value = null;
  restoreSnapshot(recipe);
}
watch(sandboxRecipeRequest, applyRecipe);

onBeforeUnmount(() => {
  releaseScene?.();
  resetModeReady("sandbox");
  escapeInterceptors.delete(cancelOnEscape);
  savedSession = { ...sceneSnapshot(), preset: preset.value, rate: rate.value };
  worker?.terminate();
  cancelAnimationFrame(raf);
  stopGesture(false);
  window.removeEventListener("keydown", keydown);
  window.removeEventListener("blur", blur);
  document.removeEventListener("visibilitychange", blur);
  if (scene) {
    for (const [name, handler] of Object.entries(bindings)) scene.canvas.removeEventListener(name, handler);
    scene.canvas.removeEventListener("wheel", placementWheel, true);
    scene.canvas.removeEventListener("dblclick", focusAt);
    scene.canvas.removeEventListener("webglcontextlost", lostContext);
    scene.canvas.removeEventListener("webglcontextrestored", restoredContext);
    scene.dispose();
  }
});
onBeforeUnmount(registerModeDiagnostics("sandbox", () => ({ "시나리오": preset.value, "천체 수": bodies.value.length, "물리 틱": steps, "최근 워커 배치 (ms)": lastPhysicsMs, "충돌 이벤트": collisionCount, "경과 (년)": elapsed.value, "물리 처리율": actualRate.value, "에너지 드리프트": energyText.value, "운동량 편차 (M☉·AU/yr)": format(Math.hypot(...stats.value.momentum.map((value, axis) => value - initialMomentum[axis]))), "충돌 처리": collision.value, "중력 계산": gravity.value })));
</script>

<script>
let savedSession;
</script>

<template>
  <main class="sandbox-view" aria-label="샌드박스">
    <div ref="host" class="sandbox-scene" @dragover="previewCardDrag" @dragleave="cardDrag = null" @drop.prevent="dropCard" @pointerdown.capture="rightPointerDown" @contextmenu.prevent="bodyContext"></div>


    <!-- 왼쪽 사이드패널: 시나리오·파일·천체 추가(유니버스 샌드박스식). 모서리 사다리꼴 손잡이로 접고 편다 -->
    <div class="sx-dockside sx-dockside-left" :class="{ 'is-closed': !leftOpen }">
      <aside class="sx-glass sx-panel" aria-label="시나리오와 천체 추가" :inert="!leftOpen">
        <div class="sx-panel-head">
          <button type="button" class="sx-btn" @click="side = 'scenarios'">시나리오</button>
          <button type="button" class="sx-btn" @click="showFiles = true">파일</button>
        </div>
        <template v-if="!draft">
      <SandboxShelf :category="shelfCategory" :cards="featured"
        :active-name="tool ? activeCardName : ''" :blocked="dragging" :panel="shelfPanel" :placement="placement"
        :mass-text="massText" :format="format" :bodies="bodies" :display="display"
        @category="shelfCategory = $event" @card="chooseCard" @panel="shelfPanel = $event" @placement="patchPlacement"
        @display="display[$event] = !display[$event]" @drag-end="cardDrag = null"
        :all-cards="[...shelfCards, ...savedBodies]" @focus="focusBody" />
      <div v-if="tool && !draft" class="sx-place" aria-label="배치 설정">
        <label class="sx-field sx-place-mass">질량 <output>{{ massText(placement.mass) }}</output>
          <input v-model.number="massSlider" class="sx-range" type="range" min="0" max="1000" step="1"
            :style="{ '--range-progress': `${massSlider / 10}%` }" aria-label="배치 질량">
        </label>
        <p class="sx-note">우클릭으로 배치 끝내기 · Shift+휠 질량 · {{ previewStatus || { rest: "클릭한 자리에 멈춘 채로 놓입니다", orbit: "커서 거리로 궤도 반지름 · 누른 채 위아래로 끌면 궤도 경사", drag: "누른 채 끌어 처음 속도를 정합니다" }[placement.mode] }}</p>
      </div>
      <div v-else class="sx-row">
        <button type="button" class="sx-btn" @click="beginAdd(); side = ''">좌표로 추가</button>
        <button v-if="sandboxCatalogTarget" type="button" class="sx-btn" @click="beginCatalogAdd(); side = ''">유니버스의 {{ sandboxCatalogTarget.name }} 가져오기</button>
      </div>
        </template>
      </aside>
      <button type="button" class="sx-handle" :aria-expanded="leftOpen" :aria-label="leftOpen ? '왼쪽 패널 접기' : '왼쪽 패널 펴기'" @click="leftOpen = !leftOpen">
        <svg viewBox="0 0 10 13" aria-hidden="true"><path d="M7 1L2 6.5 7 12" /></svg>
      </button>
    </div>
    <SandboxScenarioPicker v-if="side === 'scenarios' && !sceneReplacement" :presets="presets" :guides="guides"
      :active="preset" @close="side = ''" @select="side = ''; choosePresetId($event)" />

    <!-- 오른쪽 사이드패널: 보기(항상 열림) | 정보, 맨 아래 단축키 -->
    <div class="sx-dockside sx-dockside-right" :class="{ 'is-closed': !rightOpen }">
      <aside class="sx-glass sx-panel" aria-label="보기와 천체 정보" :inert="!rightOpen">
    <SandboxViewMenu :top-view="topView" :display="display" :display-labels="displayLabels"
      :icons="ICONS" :model-scale="modelScale"
      @top="topView = !topView" @display="display[$event] = !display[$event]" @scale="modelScale = $event"
      @guide="replayModeTutorial('sandbox')" />

        <hr class="sx-panel-divider">
    <SandboxInspector v-if="draft || activeBody" :inspector-tab="inspectorTab" :star="activeBody?.kind === 'star'" @tab="inspectorTab = $event">
      <template v-if="!draft && activeBody" #heading>
        <p class="sx-eyebrow">{{ activeBody.halo ? "은하" : kinds[activeBody.kind].label }}<span v-if="orbit"> · {{ orbit.primaryName }} 주위</span></p>
        <h2><i class="sx-dot" :style="{ background: activeBody.color }"></i>{{ activeBody.name }}</h2>
      </template>
      <template v-if="draft" #tabs></template>
      <form v-if="draft" novalidate @submit.prevent="apply">
        <p class="sx-eyebrow">{{ draft.id == null ? "천체 추가" : "천체 편집" }}</p>
        <h2>{{ draft.name || "새 천체" }}</h2>
        <p v-if="draft.catalogRef" class="sx-note">출처 {{ draft.catalogRef.source }} · 위치와 속도는 가상 초기 조건</p>
        <label class="sx-field">이름 <input v-model="draft.name" maxlength="40"></label>
        <div class="sx-field">유형
          <div class="sx-seg">
            <button v-for="(item, id) in kinds" :key="id" type="button" :aria-pressed="draft.kind === id" @click="draft.kind = id; changeKind()">{{ item.label }}</button>
          </div>
        </div>
        <label class="sx-field">질량 (M☉) <input v-model.number="draft.mass" type="number" step="any"><small>{{ massText(draft.mass) }}</small></label>
        <label class="sx-field">반경 (AU) <input v-model.number="draft.radius" type="number" step="any"
          :disabled="draft.kind !== 'star' && draft.composition.mode === 'density'"></label>
        <fieldset v-for="(label, key) in vectorLabels" :key="key" class="sx-vector">
          <legend>{{ label }}</legend>
          <label v-for="(axis, i) in ['X', 'Y', 'Z']" :key="axis">{{ axis }}
            <input v-model.number="draft[key][i]" type="number" step="any" :aria-label="label + ' ' + axis">
          </label>
        </fieldset>
        <details v-if="draft.kind !== 'star'" class="sx-details">
          <summary>환경 및 조성</summary>
          <label class="sx-field">반사율 (0–1) <input v-model.number="draft.thermal.albedo" type="number" min="0" max="1" step="any"></label>
          <label class="sx-field">방사율 (0.01–1) <input v-model.number="draft.thermal.emissivity" type="number" min="0.01" max="1" step="any"></label>
          <label class="sx-field">온실 계수 (0–120) <input v-model.number="draft.thermal.greenhouse" type="number" min="0" max="120" step="any"></label>
          <label class="sx-field">수분량 (0–1) <input v-model.number="draft.thermal.water" type="number" min="0" max="1" step="any"></label>
          <label class="sx-field">열용량 (J/m²/K) <input v-model.number="draft.thermal.heatCapacity" type="number" min="1" max="1000000000000" step="any"></label>
          <div class="sx-field">반경 계산
            <div class="sx-seg">
              <button type="button" :aria-pressed="draft.composition.mode === 'radius'" @click="draft.composition.mode = 'radius'">직접 입력</button>
              <button type="button" :aria-pressed="draft.composition.mode === 'density'" @click="draft.composition.mode = 'density'">재질로 계산</button>
            </div>
          </div>
          <label class="sx-field">암석 비율 <input v-model.number="draft.composition.rock" type="number" min="0" step="any"></label>
          <label class="sx-field">철 비율 <input v-model.number="draft.composition.iron" type="number" min="0" step="any"></label>
          <label class="sx-field">얼음 비율 <input v-model.number="draft.composition.ice" type="number" min="0" step="any"></label>
        </details>
        <label v-if="draft.stellar" class="sx-field">항성 시간 (Gyr/시뮬레이션 년)
          <input v-model.number="draft.stellar.gyrPerYear" type="number" min="0" max="500" step="any">
        </label>
        <p v-if="error" class="sx-error" role="alert">{{ error }}</p>
        <p v-if="previewStatus" class="sx-note">{{ previewStatus }}</p>
        <div class="sx-row">
          <button type="submit" class="sx-btn is-accent">적용</button>
          <button type="button" class="sx-btn" @click="cancelEdit()">취소</button>
        </div>
      </form>

      <template v-else-if="activeBody">
        <dl v-if="inspectorTab === 'props'" class="sx-metrics">
          <div><dt>질량</dt><dd>{{ massText(activeBody.mass) }}</dd></div>
          <div><dt>반경</dt><dd>{{ radiusText(activeBody.radius) }}</dd></div>
          <div><dt>평균 밀도</dt><dd>{{ format(bodyMeasures.density) }} kg/m³</dd></div>
          <div><dt>표면 중력</dt><dd>{{ format(bodyMeasures.surfaceGravity) }} m/s²</dd></div>
          <div><dt>탈출 속도</dt><dd>{{ format(bodyMeasures.escape) }} km/s</dd></div>
          <div><dt>속력</dt><dd>{{ format(Math.hypot(...activeBody.velocity) * 4.7405) }} km/s</dd></div>
        </dl>
        <template v-else-if="inspectorTab === 'physics'">
          <label class="sx-field">질량 · {{ bodyMassText(activeBody) }}
            <input type="range" min="-20" max="4" step="0.01" :value="Math.log10(activeBody.mass)"
              @input="queueLiveEdit('mass', 10 ** Number($event.target.value))" @change="finishLiveEdit">
          </label>
          <label class="sx-field">반경 · {{ bodyRadiusText(activeBody) }}
            <input type="range" min="-10" max="1" step="0.01" :value="Math.log10(activeBody.radius)"
              :disabled="activeBody.composition?.mode === 'density'"
              @input="queueLiveEdit('radius', 10 ** Number($event.target.value))" @change="finishLiveEdit">
          </label>
          <details class="sx-details">
            <summary>정밀 입력</summary>
            <label v-for="(label, axis) in ['X', 'Y', 'Z']" :key="'position-' + axis" class="sx-field">위치 {{ label }} (AU)
              <input type="number" step="any" :value="activeBody.position[axis]"
                @change="queueLiveEdit(axis, $event.target.valueAsNumber, 'position'); finishLiveEdit()">
            </label>
            <label v-for="(label, axis) in ['X', 'Y', 'Z']" :key="'velocity-' + axis" class="sx-field">속도 {{ label }} (AU/년)
              <input type="number" step="any" :value="activeBody.velocity[axis]"
                @change="queueLiveEdit(axis, $event.target.valueAsNumber, 'velocity'); finishLiveEdit()">
            </label>
            <button class="sx-btn" type="button" @click="beginEdit(activeBody)">이름·유형 및 고급 편집</button>
          </details>
        </template>
        <template v-else-if="inspectorTab === 'composition'">
          <p v-if="activeBody.composition" class="sx-note">조성 설정 · {{ activeBody.composition.mode === 'density' ? '밀도로 반경 계산' : '반경 직접 지정' }}</p>
          <template v-if="activeBody.kind !== 'star'">
            <label v-for="(label, key) in { rock: '암석', iron: '철', ice: '얼음' }" :key="key" class="sx-field">{{ label }}
              <input type="range" min="0" max="1" step="0.01" :value="(activeBody.composition ?? defaultComposition)[key]"
                @input="queueLiveEdit(key, Number($event.target.value), 'composition')" @change="finishLiveEdit">
            </label>
            <button class="sx-btn" type="button" @click="beginEdit(activeBody)">밀도 계산 방식 변경</button>
          </template>
          <p v-else class="sx-note">항성의 변화는 별 진화 탭에서 조작합니다.</p>
        </template>
        <template v-else-if="inspectorTab === 'orbit'">
          <dl v-if="orbit" class="sx-metrics">
            <div><dt>상태</dt><dd :class="orbit.bound ? '' : 'is-warn'">{{ orbit.bound ? (orbit.e < 0.05 ? "거의 원궤도" : "타원 궤도") : "탈출 궤도" }}</dd></div>
            <div><dt>거리</dt><dd>{{ format(orbit.distance) }} AU</dd></div>
            <div v-if="orbit.bound"><dt>장반경</dt><dd>{{ format(orbit.a) }} AU</dd></div>
            <div><dt>이심률</dt><dd>{{ format(orbit.e) }}</dd></div>
            <div v-if="orbit.bound"><dt>공전 주기</dt><dd>{{ periodText(orbit.period) }}</dd></div>
            <div v-if="orbit.bound"><dt>근점 · 원점</dt><dd>{{ format(orbit.periapsis) }} · {{ format(orbit.apoapsis) }} AU</dd></div>
            <div><dt>상대 속력</dt><dd>{{ format(orbit.speed * 4.7405) }} km/s</dd></div>
            <div><dt>원궤도 · 탈출</dt><dd>{{ format(orbit.circularSpeed * 4.7405) }} · {{ format(orbit.escapeSpeed * 4.7405) }} km/s</dd></div>
            <div v-if="orbit.hill"><dt>힐 구 반경</dt><dd>{{ format(orbit.hill) }} AU</dd></div>
            <div v-if="tides"><dt>로슈 한계</dt><dd>{{ format(tides.roche) }} AU</dd></div>
          </dl>
          <p v-else class="sx-note">붙잡고 있는 더 무거운 천체가 없습니다.</p>
          <div v-if="orbit" class="sx-row">
            <button type="button" class="sx-btn" :disabled="playing" @click="applyOrbitSpeed('circular')">원궤도로 맞추기</button>
            <button type="button" class="sx-btn" :disabled="playing" @click="applyOrbitSpeed('escape')">탈출 속도로</button>
          </div>
        </template>
        <template v-else>
          <label v-for="key in activeBody.thermal ? ['albedo', 'greenhouse', 'water'] : []" :key="key" class="sx-field">
            {{ { albedo: '반사율', greenhouse: '온실 계수', water: '수분' }[key] }}
            <input type="range" min="0" max="1" step="0.01" :value="key === 'greenhouse' ? Math.cbrt(activeBody.thermal[key] / MAX_GREENHOUSE) : activeBody.thermal[key]"
              @input="queueLiveEdit(key, key === 'greenhouse' ? Number($event.target.value) ** 3 * MAX_GREENHOUSE : Number($event.target.value), 'thermal')" @change="finishLiveEdit">
          </label>
          <dl v-if="activeBody.thermal" class="sx-metrics">
            <div><dt>평형 온도</dt><dd>{{ format(activeBody.thermal.equilibrium) }} K · {{ format(activeBody.thermal.equilibrium - 273.15) }} ℃</dd></div>
            <div><dt>현재 온도</dt><dd>{{ format(activeBody.thermal.temperature) }} K</dd></div>
            <div v-if="activeBody.thermal.flux === 0"><dt>별빛</dt><dd>없음 · 식는 중</dd></div>
            <div><dt>물</dt><dd>{{ format(activeBody.thermal.water * 100) }}% · {{ { dry: '건조', ice: '얼음', water: '액체', vapor: '수증기' }[activeBody.thermal.phase] }}</dd></div>
          </dl>
          <dl v-else-if="activeBody.stellar" class="sx-metrics">
            <div><dt>광도</dt><dd>{{ activeBody.stellar.luminosity == null ? '—' : format(activeBody.stellar.luminosity) + ' L☉' }}</dd></div>
            <div><dt>표면 온도</dt><dd>{{ activeBody.stellar.temperature == null ? '—' : format(activeBody.stellar.temperature) + ' K' }}</dd></div>
            <div><dt>진화</dt><dd>{{ stellarStageText(activeBody) }}</dd></div>
            <div v-if="activeBody.stellar.track === STELLAR_TRACK"><dt>나이</dt><dd>{{ formatYears(activeBody.stellar.ageGyr * 1e9) }} · 초기 {{ format(activeBody.stellar.initialMass) }} M☉</dd></div>
          </dl>
          <p v-else-if="activeBody.kind === 'star'" class="sx-note">이 항성은 질량이 변하지 않습니다. 진화를 켜면 Genesis 트랙을 따라 거성·초신성·잔해로 바뀝니다.</p>
          <div v-if="activeBody.stellar || activeBody.kind === 'star'" class="sx-row">
            <button v-if="activeBody.kind === 'star' && !activeBody.stellar" type="button" class="sx-btn is-accent"
              :disabled="playing || activeBody.mass < 0.1 || activeBody.mass > 40" @click="enableEvolution">별 진화 켜기</button>
            <button type="button" class="sx-btn" @click="viewInGenesis(activeBody)">Genesis에서 일생 보기</button>
          </div>
          <p v-if="!activeBody.thermal && !activeBody.stellar && activeBody.kind !== 'star'" class="sx-note">이 천체에는 환경 정보가 없습니다.</p>
        </template>
        <SandboxHistoryGraphs v-if="inspectorTab === 'props'" :snapshots="history" :body-id="activeBody.id" />
        <p v-if="display.vectors" class="sx-note">하늘색 속도 · 주황색 가속도</p>
        <p v-if="activeBody.catalogRef" class="sx-note">{{ activeBody.catalogRef.source }} · {{ activeBody.catalogRef.id }}</p>
        <div class="sx-row">
          <button type="button" class="sx-btn" @click="saveBodyTemplate">내 천체 저장</button>
          <button v-if="activeMoons.length" type="button" class="sx-btn" :title="activeMoons.map(moon => moon.name).join(', ')" @click="addKnownMoons">위성 추가 ({{ activeMoons.length }})</button>
          <button type="button" class="sx-btn" :aria-pressed="follow === selected" @click="track(selected)">따라가기</button>
          <button type="button" class="sx-btn" @click="approachBody(selected)">가까이 보기</button>
          <button type="button" class="sx-btn" @click="removeSelected">삭제</button>
          <button type="button" class="sx-btn" @click="selected = null">닫기</button>
        </div>
      </template>

    </SandboxInspector>
        <p v-if="!draft && !activeBody" class="sx-note">천체를 고르면 정보가 여기에 나옵니다.</p>
        <div class="sx-panel-foot">
          <button type="button" class="sx-btn" @click="showSettings = true">물리 설정</button>
          <button type="button" class="sx-btn" aria-label="단축키" title="단축키" @click="showKeys = true">?</button>
        </div>
      </aside>
      <button type="button" class="sx-handle" :aria-expanded="rightOpen" :aria-label="rightOpen ? '오른쪽 패널 접기' : '오른쪽 패널 펴기'" @click="rightOpen = !rightOpen">
        <svg viewBox="0 0 10 13" aria-hidden="true"><path d="M3 1l5 5.5L3 12" /></svg>
      </button>
    </div>

    <SandboxSettingsDialog v-if="showSettings" @close="showSettings = false">
        <div class="sx-field">충돌
          <div class="sx-seg">
            <button v-for="(label, id) in { merge: '합체', pass: '통과', bounce: '반발', fragment: '파편화' }" :key="id" type="button"
              :aria-pressed="collision === id" :disabled="!!draft || dragging" @click="collision = id; changePhysics()">{{ label }}</button>
          </div>
        </div>
        <label class="sx-field">표시 크기 <input v-model.number="modelScale" class="sx-range" type="range" min="0" max="3" step="0.1"
          :style="{ '--range-progress': `${modelScale / 3 * 100}%` }"></label>
        <p v-if="display.grid" class="sx-note">격자 간격 {{ format(gridSpacing) }} AU · 무거운 천체일수록 깊게 꺼집니다</p>
        <p v-if="display.zones" class="sx-note">초록 고리 생명가능지대 · 점선 궤도 · 하늘색 힐 구 · 빨강 로슈 한계</p>
        <details class="sx-details">
          <summary>보존량 진단</summary>
          <div class="sx-energy" aria-hidden="true">
            <i v-for="(sample, index) in energyBars" :key="index" :class="{ event: sample.event }" :style="{ height: sample.height + '%' }"></i>
          </div>
          <dl class="sx-dl">
            <div><dt>에너지 변화</dt><dd>{{ energyText }}</dd></div>
            <div><dt>총질량</dt><dd>{{ format(stats.mass) }} M☉</dd></div>
            <div><dt>총 에너지</dt><dd>{{ format(stats.energy) }} M☉·AU²/yr²</dd></div>
            <div><dt>각운동량</dt><dd>{{ format(Math.hypot(...stats.angularMomentum)) }}</dd></div>
            <div><dt>총선운동량</dt><dd>{{ format(Math.hypot(...stats.momentum)) }}</dd></div>
            <div><dt>질량중심</dt><dd>{{ stats.centerOfMass.map(format).join(' / ') }}</dd></div>
            <div v-if="stats.nearest !== null"><dt>최근접 쌍</dt><dd>{{ format(stats.nearest) }} AU</dd></div>
          </dl>
        </details>
        <details class="sx-details">
          <summary>A/B 비교</summary>
          <div class="sx-row">
            <button type="button" class="sx-btn" @click="comparison = sceneSnapshot()">현재 결과를 A로 보관</button>
            <button type="button" class="sx-btn" :disabled="playing || !!draft || dragging" @click="restartExperiment">처음부터 재실험</button>
          </div>
          <table v-if="comparison" class="sx-table">
            <thead><tr><th scope="col">결과</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
            <tbody>
              <tr><th scope="row">경과 (일)</th><td>{{ format(comparison.elapsedYears * 365.25) }}</td><td>{{ format(elapsed * 365.25) }}</td></tr>
              <tr><th scope="row">천체 수</th><td>{{ comparison.bodies.length }}</td><td>{{ bodies.length }}</td></tr>
              <tr v-for="item in comparisonRows" :key="item.id"><th scope="row">{{ item.name }}</th>
                <td>{{ format(item.a) }}</td><td>{{ item.b === null ? '—' : format(item.b) }}
                  <small v-if="item.speedDelta">Δv {{ format(item.speedDelta) }} AU/년</small></td></tr>
            </tbody>
          </table>
        </details>
        <details class="sx-details">
          <summary>고급 계산</summary>
          <div class="sx-field">중력 계산
            <div class="sx-seg">
              <button type="button" :aria-pressed="gravity === 'direct'" :disabled="!!draft || dragging" @click="gravity = 'direct'; changePhysics()">직접 (정확)</button>
              <button type="button" :aria-pressed="gravity === 'tree'" :disabled="!!draft || dragging" @click="gravity = 'tree'; changePhysics()">Barnes–Hut</button>
            </div>
          </div>
          <label class="sx-check"><input v-model="tidalBreakup" type="checkbox" :disabled="!!draft || dragging" @change="changePhysics">
            로슈 한계를 계속 넘으면 분해 (실험)</label>
          <button type="button" class="sx-btn" :disabled="gpuStatus === 'WebGPU 가속도 비교 중'" @click="runGpuProbe">WebGPU 가속도 비교</button>
          <p class="sx-note" role="status">{{ gpuStatus }}</p>
        </details>
        <details class="sx-details">
          <summary>모델과 출처</summary>
          <p>3D 뉴턴 중력 · Velocity Verlet · 완화 길이 0.001 AU. 스텝 안의 충돌은 선형 근사로 검출합니다. 화면의 천체 크기는 보기 쉽게 확대합니다.</p>
          <a href="https://github.com/nordinbelkacemi/orbital-playground" target="_blank" rel="noopener noreferrer">Orbital Playground</a>
          · <a href="https://gravitas-kappa.vercel.app/" target="_blank" rel="noopener noreferrer">Gravitas</a>
        </details>
      </SandboxSettingsDialog>
    <SandboxDialog v-if="showFiles && !sceneReplacement" label="파일" @close="showFiles = false">
      <button class="sx-btn" type="button" @click="choosePresetId('empty'); showFiles = false">새 장면</button>
        <div>
          <h2>저장과 불러오기</h2>
          <form class="sx-row" @submit.prevent="saveSlot">
            <input v-model="slotName" class="sx-input" maxlength="80" aria-label="저장 이름" placeholder="저장 이름">
            <button type="submit" class="sx-btn" :disabled="slotBusy || !slotName.trim() || !!draft || dragging">저장</button>
          </form>
          <ul class="sx-list sx-slots">
            <li v-for="slot in slots" :key="slot.name">
              <button type="button" :aria-pressed="chosenSlot === slot.name" @click="chosenSlot = slot.name">{{ slot.name }}</button>
            </li>
          </ul>
          <div class="sx-row">
            <button type="button" class="sx-btn" :disabled="slotBusy || !chosenSlot" @click="restoreSlot">불러오기</button>
            <button type="button" class="sx-btn" :disabled="slotBusy || !chosenSlot" @click="deleteSlot">삭제</button>
            <button type="button" class="sx-btn" :disabled="slotBusy" @click="syncSlots(fetchSandboxSlots)">새로고침</button>
          </div>
          <p v-if="slotMessage" class="sx-note" role="status">{{ slotMessage }}</p>
          <div class="sx-row">
            <button type="button" class="sx-btn" @click="exportSnapshot">JSON 내보내기</button>
            <label class="sx-btn sx-file">JSON 불러오기 <input type="file" accept=".json,application/json" :disabled="!!draft || dragging" @change="importSnapshot"></label>
          </div>
        </div>

    </SandboxDialog>
    <SandboxDialog v-if="showKeys" label="단축키" @close="showKeys = false">
      <p>Space 재생 · 쉼표/마침표 배속 · F 따라가기 · Delete 삭제</p>
      <p>Ctrl+Z 되돌리기 · Ctrl+Shift+Z 다시하기 · Shift+휠 배치 질량</p>
      <p>A 왼쪽 패널 · H 전체 보기 · Esc 닫기 · ? 단축키</p>
      <p>천체 더블클릭 포커스 · 한 번 더 더블클릭하면 가까이 보기</p>
      <button type="button" class="sx-btn" @click="showKeys = false; replayModeTutorial('sandbox')">안내 다시 보기</button>
    </SandboxDialog>
    <div v-if="cardDrag" class="sx-glass sx-hover" :style="{ left: cardDrag.x + 'px', top: cardDrag.y + 'px' }">
      {{ { drag: '발사', orbit: '공전', rest: '고정' }[placement.mode] }}
    </div>
    <div v-if="hover && !dragging" class="sx-glass sx-hover" :style="{ left: hover.x + 'px', top: hover.y + 'px' }">
      <strong>{{ hover.body.name }}</strong> · {{ hover.body.halo ? "은하" : kinds[hover.body.kind].label }}<br>
      {{ massText(hover.body.mass) }} · {{ format(Math.hypot(...hover.body.velocity)) }} AU/년<br>
      <span v-if="hover.distance !== null">주천체 거리 {{ format(hover.distance) }} AU</span>
    </div>
    <div v-if="contextMenu && activeBody" class="sx-glass sx-context" :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
      role="group" aria-label="천체 빠른 조작" @click="contextMenu = null">
      <button class="sx-btn" type="button" @click="track(selected)">따라가기</button>
      <button class="sx-btn" type="button" @click="approachBody(selected)">가까이 보기</button>
      <button class="sx-btn" type="button" :disabled="playing" @click="duplicateSelected">복제</button>
      <button class="sx-btn" type="button" @click="removeSelected">삭제</button>
      <button class="sx-btn" type="button" :disabled="playing || !orbit" @click="applyOrbitSpeed('circular')">원궤도로 맞추기</button>
      <button class="sx-btn" type="button" :disabled="playing || !orbit" @click="applyOrbitSpeed('escape')">탈출 속도로</button>
      <button v-if="activeBody.kind === 'star'" class="sx-btn" type="button" :disabled="playing || !!activeBody.stellar" @click="enableEvolution">별 진화 켜기</button>
      <button v-if="activeBody.kind === 'star'" class="sx-btn" type="button" @click="viewInGenesis(activeBody)">Genesis에서 보기</button>
    </div>
    <!-- 아래 가운데: 배치 설정 + 시간 막대 -->
    <SandboxTimeBar :playing="playing" :blocked="!!draft || dragging" :can-rewind="history.some(item => item.elapsedYears < elapsed)"
      :elapsed-text="elapsedText" :actual-rate="actualRate" :rate-text="rateLabel(rate)" :lag-text="playing && actualRate > 0 && actualRate < rate * 0.7 ? rateLabel(actualRate) : ''"
      :worker-active="!!worker" :delayed="delayed"
      @rewind="rewind()" @play="togglePlayback" @step="manualStep" @frame="frameAll" @reset="reset(preset)"
      @slower="changeRate(-1)" @faster="changeRate(1)">
      <p v-if="unavailable" class="sx-note" role="status">3D를 사용할 수 없습니다. 좌표 편집은 계속 사용할 수 있습니다.</p>
      <p v-if="error && !draft" class="sx-error" role="alert">{{ error }}</p>
    </SandboxTimeBar>
    <!-- 루트를 <main> 하나로 유지해야 화면 전환 연출(<Transition>)이 붙는다 -->
    <AtlasConfirmDialog v-if="sceneReplacement" :message="sceneReplacement.message"
      confirm-label="교체" @confirm="confirmSceneReplacement" @cancel="sceneReplacement = null" />
  </main>
</template>

<style>
/* Universe·Planetarium·Genesis와 같은 유리 패널: 투명 + #ffffff75 테두리 + blur, 강조색 #fd7e14 */
.sandbox-view { --glass-border: 1px solid #ffffff75; position: fixed; inset: 0; z-index: 60; color: #c1c6cf; background: radial-gradient(ellipse at 50% 52%, #0d1424, #03050a 72%); font-size: 14px; line-height: 1.45; }
.sandbox-view .sandbox-scene { position: absolute; inset: 0; overflow: hidden; }
.sandbox-view .sandbox-scene canvas { display: block; touch-action: none; }
.sandbox-view .sandbox-scene .sandbox-body-label { position: absolute; transform: translate(-50%, -100%); pointer-events: auto; cursor: default; user-select: none; white-space: nowrap; border-radius: 6px; padding: 2px 6px; color: #d7d9e2; background: #0b0e16a8; border: 1px solid #ffffff1a; font-size: calc(11.5px * var(--atlas-label-scale, 1)); }
.sandbox-view .sandbox-scene .sandbox-guide-label { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap; border-radius: 6px; padding: 1px 6px; color: #ffe3c8; background: #0b0e16c8; border: 1px solid #ffd2a840; font-size: calc(11px * var(--atlas-label-scale, 1)); font-variant-numeric: tabular-nums; }
.sandbox-view .sandbox-scene .sandbox-guide-label.is-lagrange { padding: 0; background: none; border: 0; color: #c8d4ff99; font-size: calc(9px * var(--atlas-label-scale, 1)); transform: translate(-50%, -100%); }
.sandbox-view .sandbox-scene .sandbox-guide-label.is-roche { color: #ffc2b8; border-color: #ff7b6b66; transform: translate(-50%, -100%); }
.sandbox-view .sandbox-scene .sandbox-hover-ring { position: absolute; transform: translate(-50%, -50%); pointer-events: none; border-radius: 50%; border: 1.5px solid #8ff4ffcc; box-shadow: 0 0 8px #8ff4ff55; }
.sandbox-view .sandbox-scene .sandbox-body-label.is-selected { border-color: #fd7e1499; color: #ffc38f; }
.sandbox-view button, .sandbox-view input, .sandbox-view select { font: inherit; color: inherit; }
.sandbox-view button { cursor: pointer; }
.sandbox-view button:disabled { cursor: default; opacity: .35; }
.sandbox-view :where(button, select, input, summary, label):focus-visible { outline: 2px solid #fd7e14; outline-offset: 2px; }
.sandbox-view h1, .sandbox-view h2 { margin: 0; }
.sandbox-view .sx-eyebrow { margin: 0; font-size: 10px; letter-spacing: .2em; color: #fd9b4b; }
.sandbox-view .sx-glass { border: var(--glass-border); border-radius: 18px; background: #0b0e16b0; backdrop-filter: blur(14px); box-sizing: border-box; }
.sandbox-view .sx-note { margin: 8px 0 0; font-size: 12px; color: #8d949f; }
.sandbox-view .sx-error { margin: 8px 0 0; font-size: 12px; color: #ffad96; }
.sandbox-view .sx-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.sandbox-view .sx-btn { height: 30px; padding: 0 11px; border: 1px solid #ffffff16; border-radius: 9px; background: #ffffff06; color: #d7d9e2; font-size: 12px; display: inline-flex; align-items: center; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.sandbox-view .sx-btn:hover:enabled, .sandbox-view .sx-btn[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1450; }
.sandbox-view .sx-btn.is-accent { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.sandbox-view .sx-file { position: relative; overflow: hidden; cursor: pointer; }
.sandbox-view .sx-file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }

.sandbox-view .sx-sub { margin: 0; color: #8d949f; font-size: 12px; font-variant-numeric: tabular-nums; }

.sandbox-view .sx-toolbar { position: absolute; z-index: 3; left: max(16px, env(safe-area-inset-left)); top: 50%; transform: translateY(-50%); display: grid; gap: 4px; width: 68px; padding: 8px 6px; box-sizing: border-box; border: var(--glass-border); border-radius: 18px; backdrop-filter: blur(5px); background: #0b0e1640; }
.sandbox-view .sx-tool { display: grid; justify-items: center; gap: 2px; padding: 6px 2px; border: 1px solid transparent; border-radius: 11px; background: none; color: #a3a9b8; font-size: 10px; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.sandbox-view .sx-tool svg, .sandbox-view .sx-display svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.sandbox-view .sx-tool span { white-space: nowrap; }
.sandbox-view .sx-tool:hover:enabled { color: #e4dfd8; border-color: #ffffff30; }
.sandbox-view .sx-tool[aria-pressed="true"] { color: #171a22; background: #eeeff4; border-color: #eeeff4; }
.sandbox-view .sx-divider { height: 1px; margin: 3px 6px; background: #ffffff1e; }

.sandbox-view .sx-side { position: absolute; z-index: 3; left: 96px; top: 50%; transform: translateY(-50%); width: 296px; max-height: min(70dvh, calc(100dvh - 320px)); overflow: auto; padding: 14px; scrollbar-width: thin; }
.sandbox-view .sx-side h2, .sandbox-view .sx-inspector h2 { margin: 6px 0 10px; color: #f0f1f4; font-size: 17px; font-weight: 500; display: flex; align-items: center; gap: 8px; }
.sandbox-view .sx-side h2 { margin-top: 0; font-size: 15px; }
.sandbox-view .sx-cards { display: grid; grid-template-columns: 1fr; gap: 6px; }
.sandbox-view .sx-card { display: grid; gap: 6px; }
.sandbox-view .sx-card-main { display: grid; gap: 3px; width: 100%; min-height: 46px; padding: 8px 10px; border: 1px solid #ffffff10; border-radius: 12px; background: #ffffff05; color: #c1c6cf; text-align: left; font-size: 12px; cursor: pointer; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.sandbox-view .sx-card-main:hover { color: #e4dfd8; border-color: #ffffff45; }
.sandbox-view .sx-card-main[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.sandbox-view .sx-card-cat { color: #fd9b4b; font-size: 10px; letter-spacing: 0.08em; }
.sandbox-view .sx-card-q { color: #9aa1ad; font-size: 11.5px; }
.sandbox-view .sx-card-obs { color: #ffc38f; font-size: 11px; }
.sandbox-view .sx-card-actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 2px 4px; }
.sandbox-view .sx-chip { padding: 4px 9px; border-radius: 999px; border: 1px solid #ffffff40; background: #ffffff08; color: #e4dfd8; font-size: 11px; cursor: pointer; }
.sandbox-view .sx-chip:hover { border-color: #fd7e14; color: #ffc38f; }
.sandbox-view .sx-q { color: #e4dfd8; font-weight: 500; }
.sandbox-view .sx-card-old { min-height: 46px; padding: 8px 10px; border: 1px solid #ffffff10; border-radius: 12px; background: #ffffff05; color: #c1c6cf; text-align: left; font-size: 12px; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.sandbox-view .sx-card strong { font-weight: 500; }
.sandbox-view .sx-card:hover { color: #e4dfd8; border-color: #ffffff45; }
.sandbox-view .sx-card[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.sandbox-view .sx-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
.sandbox-view .sx-list button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 9px; border: 1px solid transparent; border-radius: 9px; background: #ffffff04; color: #d1d5dd; font-size: 12.5px; text-align: left; }
.sandbox-view .sx-list button:hover { border-color: #ffffff30; }
.sandbox-view .sx-list button[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1450; }
.sandbox-view .sx-list i, .sandbox-view .sx-dot { flex: none; width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.sandbox-view .sx-list small { margin-left: auto; color: #6f7684; font-size: 10.5px; }
.sandbox-view .sx-slots { margin-top: 8px; max-height: 160px; overflow: auto; }

.sandbox-view .sx-display { position: absolute; z-index: 3; top: 20px; right: 20px; display: flex; gap: 4px; padding: 6px; border: var(--glass-border); border-radius: 18px; backdrop-filter: blur(5px); background: #0b0e1640; }
.sandbox-view .sx-display button { display: grid; justify-items: center; gap: 2px; width: 50px; padding: 6px 0 5px; border: 1px solid #ffffff08; border-radius: 11px; background: #ffffff03; color: #a3a9b8; font-size: 10px; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.sandbox-view .sx-display button:hover { color: #e4dfd8; border-color: #ffffff45; }
.sandbox-view .sx-display button[aria-pressed="true"] { color: #171a22; background: #eeeff4; border-color: #eeeff4; }

.sandbox-view .sx-inspector { position: absolute; z-index: 2; top: 92px; right: 20px; width: 318px; max-height: calc(100dvh - 330px); overflow: auto; padding: 16px; scrollbar-width: thin; }
.sandbox-view .sx-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; margin-bottom: 10px; border-radius: 12px; background: #ffffff06; }
.sandbox-view .sx-tabs button { height: 28px; border: 0; border-radius: 9px; background: none; color: #a3a9b8; font-size: 12px; }
.sandbox-view .sx-tabs button[aria-selected="true"] { color: #171a22; background: #eeeff4; }
.sandbox-view .sx-metrics, .sandbox-view .sx-dl { display: grid; gap: 2px; margin: 0; }
.sandbox-view .sx-metrics div { display: flex; justify-content: space-between; gap: 10px; padding: 7px 10px; border-radius: 10px; background: #ffffff05; border: 1px solid #ffffff09; }
.sandbox-view .sx-metrics dt, .sandbox-view .sx-dl dt { color: #8d949f; font-size: 12px; }
.sandbox-view .sx-metrics dd, .sandbox-view .sx-dl dd { margin: 0; color: #e4e6ea; font-size: 12.5px; font-variant-numeric: tabular-nums; text-align: right; }
.sandbox-view .sx-metrics dd.is-warn { color: #ffb475; }
.sandbox-view .sx-dl div { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; }
.sandbox-view .sx-field { display: grid; gap: 5px; margin-top: 9px; font-size: 11.5px; color: #8d949f; }
.sandbox-view .sx-field small { color: #6f7684; }
.sandbox-view .sx-field output { color: #ffc38f; font-weight: 600; font-variant-numeric: tabular-nums; }
.sandbox-view .sx-field input:not([type="range"]), .sandbox-view .sx-input, .sandbox-view .sx-select, .sandbox-view .sx-vector input { min-width: 0; height: 30px; padding: 0 10px; border: 1px solid #ffffff16; border-radius: 9px; background: #ffffff06; color: #e4e6ea; font-size: 12.5px; box-sizing: border-box; }
.sandbox-view .sx-input { flex: 1; }
.sandbox-view .sx-select { appearance: none; padding-right: 24px; background: #ffffff06 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23a3a9b8' stroke-width='1.4'/%3E%3C/svg%3E") no-repeat right 9px center / 9px; cursor: pointer; font-size: 12px; }
.sandbox-view .sx-select option { background: #171b22; }
.sandbox-view .sx-vector { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin: 10px 0 0; padding: 6px 8px 8px; border: 1px solid #ffffff12; border-radius: 12px; font-size: 11px; color: #8d949f; }
.sandbox-view .sx-vector label { display: grid; gap: 3px; }
.sandbox-view .sx-vector input { width: 100%; padding: 0 6px; }
.sandbox-view .sx-seg { display: flex; flex-wrap: wrap; gap: 4px; }
.sandbox-view .sx-seg button { height: 28px; padding: 0 10px; border: 1px solid #ffffff10; border-radius: 9px; background: #ffffff05; color: #a3a9b8; font-size: 11.5px; }
.sandbox-view .sx-seg button:hover:enabled { color: #e4dfd8; border-color: #ffffff45; }
.sandbox-view .sx-seg button[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.sandbox-view .sx-check { display: flex; gap: 8px; align-items: center; margin-top: 10px; font-size: 12px; }
.sandbox-view .sx-check input { accent-color: #fd7e14; }
.sandbox-view .sx-details { margin-top: 12px; padding-top: 10px; border-top: 1px solid #ffffff12; font-size: 12px; color: #a3a9b8; }
.sandbox-view .sx-details summary { cursor: pointer; color: #c1c6cf; }
.sandbox-view .sx-details a { color: #ffb475; }
.sandbox-view .sx-energy { display: flex; align-items: end; height: 42px; gap: 1px; margin-top: 8px; border-bottom: 1px solid #ffffff1a; }
.sandbox-view .sx-energy i { flex: 1; max-width: 8px; background: #8d949f88; border-radius: 1px 1px 0 0; }
.sandbox-view .sx-energy i.event { background: #fd7e14; }
.sandbox-view .sx-table { width: 100%; margin-top: 8px; border-collapse: collapse; text-align: right; font-variant-numeric: tabular-nums; }
.sandbox-view .sx-table th:first-child { text-align: left; font-weight: 400; color: #8d949f; }
.sandbox-view .sx-table th, .sandbox-view .sx-table td { padding: 4px; border-bottom: 1px solid #ffffff12; }
.sandbox-view .sx-table small { display: block; color: #8d949f; }
.sandbox-view .sx-range { appearance: none; width: 100%; height: 5px; margin: 4px 0; padding: 0; border: 0; border-radius: 5px; background: linear-gradient(to right, #fd7e14 var(--range-progress), #373a40 var(--range-progress)); cursor: pointer; }
.sandbox-view .sx-range::-webkit-slider-thumb { appearance: none; width: 15px; height: 15px; border: 2px solid #fd7e14; background: #f3e9df; border-radius: 50%; }
.sandbox-view .sx-range::-moz-range-thumb { width: 11px; height: 11px; border: 2px solid #fd7e14; background: #f3e9df; border-radius: 50%; }

.sandbox-view .sx-dock { position: absolute; z-index: 2; left: 50%; transform: translateX(-50%); bottom: max(18px, env(safe-area-inset-bottom), calc(var(--atlas-chat-clearance, 0px) + 8px)); width: min(640px, calc(100% - 260px)); display: grid; gap: 6px; padding: 10px 14px 12px; }
.sandbox-view .sx-place { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; align-items: end; padding-bottom: 8px; border-bottom: 1px solid #ffffff12; }
.sandbox-view .sx-dock:has(.sx-shelf) { width: min(860px, calc(100% - 260px)); }
.sandbox-view .sx-shelf { display: grid; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #ffffff12; min-width: 0; }
.sandbox-view .sx-shelf-head { display: flex; gap: 8px; align-items: center; justify-content: space-between; min-width: 0; }
.sandbox-view .sx-shelf-cats { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
.sandbox-view .sx-chip { flex: none; height: 24px; padding: 0 9px; border: 1px solid #ffffff10; border-radius: 12px; background: none; color: #a3a9b8; font-size: 11px; white-space: nowrap; }
.sandbox-view .sx-chip:hover { color: #e4dfd8; border-color: #ffffff40; }
.sandbox-view .sx-chip[aria-selected="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.sandbox-view .sx-shelf-tabs { flex: none; flex-wrap: nowrap; }
.sandbox-view .sx-shelf-search { flex: 0 1 150px; min-width: 90px; height: 26px; padding: 0 10px; border: 1px solid #ffffff16; border-radius: 13px; background: #ffffff08; color: #e4dfd8; font-size: 11.5px; }
.sandbox-view .sx-shelf-search:focus { outline: none; border-color: #fd7e1480; }
.sandbox-view .sx-shelf-found { display: flex; gap: 4px; align-items: center; overflow-x: auto; font-size: 11px; color: #8a90a0; }
.sandbox-view .sx-shelf-cards { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: thin; min-height: 74px; align-items: stretch; }
.sandbox-view .sx-shelf-card { flex: none; width: 76px; display: grid; justify-items: center; align-content: center; gap: 5px; padding: 8px 4px; border: 1px solid #ffffff10; border-radius: 11px; background: #ffffff06; color: #c1c6cf; font-size: 11px; transition: border-color 160ms ease, background 160ms ease; }
.sandbox-view .sx-shelf-card span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sandbox-view .sx-shelf-card:hover:enabled { border-color: #ffffff40; background: #ffffff0d; }
.sandbox-view .sx-shelf-card[aria-pressed="true"] { border-color: #ffa864; background: #432c21; color: #ffe3c2; }
.sandbox-view .sx-shelf-panel { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
.sandbox-view .sx-shelf-panel .sx-check { margin-top: 0; }
.sx-shelf-tip { position: fixed; z-index: 90; transform: translate(-50%, calc(-100% - 8px)); display: grid; gap: 1px; padding: 6px 9px; border-radius: 8px; background: #0b0e16e8; border: 1px solid #ffffff30; color: #d7d9e2; font-size: 11.5px; pointer-events: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
.sx-shelf-tip strong { color: #ffe3c2; font-weight: 600; }
.sandbox-view .sx-place .sx-field { margin: 0; }
.sandbox-view .sx-place .sx-select { grid-column: 1 / -1; }
.sandbox-view .sx-place .sx-note { grid-column: 1 / -1; margin: 0; }
.sandbox-view .sx-dock-row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; }
.sandbox-view .sx-dock-row .sx-row { margin: 0; }
.sandbox-view .sx-transport { display: flex; align-items: center; gap: 6px; }
.sandbox-view .sx-step { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 1px solid #ffffff16; border-radius: 7px; background: #ffffff06; color: #d7d9e2; font-size: 19px; line-height: 1; }
.sandbox-view .sx-step:hover:enabled { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1440; }
.sandbox-view .sx-step svg, .sandbox-view .sx-play svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.sandbox-view .sx-play { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 1px solid #fd7e1460; border-radius: 50%; background: #fd7e1418; color: #ffc38f; }
.sandbox-view .sx-play svg { width: 16px; height: 16px; fill: currentColor; stroke-width: 2.2; }
.sandbox-view .sx-play:hover:enabled { background: #fd7e1430; }
.sandbox-view .sx-readout { display: grid; min-width: 0; }
.sandbox-view .sx-readout strong { color: #f0f1f4; font-weight: 500; font-variant-numeric: tabular-nums; }
.sandbox-view .sx-readout span { color: #8d949f; font-size: 11.5px; }
.sandbox-view .sx-readout em { font-style: normal; color: #ffb475; }
.sandbox-view .sx-speed { display: grid; grid-template-columns: 28px 96px 28px; justify-content: center; align-items: center; gap: 8px; }
.sandbox-view .sx-speed-status { display: grid; place-items: center; height: 26px; border-radius: 7px; background: #fd7e1418; color: #ffc38f; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.sandbox-view .sx-speed-status.is-paused { background: #ffffff0b; color: #b4b7c5; }

@media (max-width: 1100px) {
  .sandbox-view .sx-dock { width: calc(100% - 140px); left: calc(50% + 40px); }
  .sandbox-view .sx-inspector { width: 290px; }
}
@media (max-width: 900px) {
  .sandbox-view .sx-inspector { top: auto; bottom: calc(var(--atlas-chat-clearance, 0px) + 190px); max-height: 38dvh; }
  .sandbox-view .sx-display span { display: none; }
  .sandbox-view .sx-display button { width: 36px; }
}
@media (max-width: 680px) {
  .sandbox-view .sx-toolbar { top: 96px; transform: none; display: flex; width: auto; right: 12px; overflow-x: auto; }
  .sandbox-view .sx-divider { width: 1px; height: auto; margin: 4px 2px; }
  .sandbox-view .sx-side { left: 12px; right: 12px; width: auto; top: 170px; transform: none; }
  .sandbox-view .sx-display { top: auto; bottom: calc(var(--atlas-controls-bottom, 130px) + 150px); right: 12px; }
  .sandbox-view .sx-dock { left: 50%; width: calc(100% - 24px); bottom: max(calc(var(--atlas-controls-bottom, 130px) + 12px + env(safe-area-inset-bottom)), calc(var(--atlas-chat-clearance, 0px) + 8px)); }
  .sandbox-view .sx-inspector { left: 12px; right: 12px; width: auto; }
}

.sandbox-view .sx-primary, .sandbox-view .sx-menu { position: absolute; z-index: 4; top: 18px; display: flex; gap: 6px; align-items: center; }
.sandbox-view .sx-primary { left: max(16px, env(safe-area-inset-left)); }
.sandbox-view .sx-menu { right: max(16px, env(safe-area-inset-right)); }
.sandbox-view .sx-primary .sx-tool { display: flex; align-items: center; gap: 5px; }
.sandbox-view .sx-tool { font-size: 11px; }
.sandbox-view .sx-tool[aria-pressed="true"] { background: #432c21; color: #ffe3c2; border-color: #ffa864; }
.sandbox-view .sx-add-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.sandbox-view .sx-add-grid .sx-tool { padding: 10px; background: #ffffff08; }
.sandbox-view .sx-side { left: 16px; top: 64px; bottom: auto; transform: none; max-height: calc(100dvh - 64px - var(--mode-switch-caption-top, 260px) - 10px); }
/* 왼쪽 사이드바: 위 도구줄 아래부터, 모드 스위치(호버로 커졌을 때) 이름 글자 바로 위까지. 아래 모서리는 페이드 */
.sandbox-view .sx-addbar { width: 320px; height: calc(100dvh - 64px - var(--mode-switch-caption-top, 260px) - 10px); max-height: none; display: flex; flex-direction: column; gap: 10px; padding-bottom: 40px;
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 56px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 56px), transparent); }
.sandbox-view .sx-addbar .sx-shelf-head { flex-wrap: wrap; }
.sandbox-view .sx-addbar .sx-shelf-cats { flex-wrap: wrap; overflow: visible; }
.sandbox-view .sx-addbar .sx-shelf-search { flex: 1 1 100%; }
.sandbox-view .sx-addbar .sx-shelf-cards { flex-wrap: wrap; overflow: visible; min-height: 0; }
.sandbox-view .sx-addbar .sx-shelf-card { width: calc((100% - 18px) / 4); }
.sandbox-view .sx-addbar .sx-place { display: grid; gap: 8px; }
/* 오른쪽 열: 보기 패널과 정보 패널을 겹치지 않게 위아래로 쌓는다 */
.sandbox-view .sx-right { position: absolute; z-index: 3; top: 64px; right: max(16px, env(safe-area-inset-right)); bottom: 150px; width: 318px; display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
.sandbox-view .sx-right > * { pointer-events: auto; position: static; max-height: none; }
.sandbox-view .sx-right .sx-inspector { width: auto; min-height: 0; flex: 0 1 auto; overflow: auto; }
.sandbox-view .sx-right .sx-view-items { flex: none; }
.sandbox-view .sx-view-items { z-index: 5; display: grid; grid-template-columns: repeat(3, 1fr); }
.sandbox-view .sx-view-items span { display: inline; }
.sandbox-view .sx-view-items button { width: auto; min-width: 56px; font-size: 11px; }
.sandbox-view .sx-view-items .sx-field { grid-column: 1 / -1; }
@media (max-width: 720px) {
  .sandbox-view .sx-menu { top: 59px; }
  .sandbox-view .sx-view-items { top: 100px; }
}
.sandbox-view .sx-card-body { display: block; width: 22px; height: 22px; border-radius: 50%; background: radial-gradient(circle at 33% 27%, #fffd, var(--body-color) 45%, #080c16 92%); }
.sandbox-view .sx-card-body.has-ring { position: relative; }
.sandbox-view .sx-card-body.has-ring::after { content: ""; position: absolute; inset: 5px -8px; border: 2px solid #e0cfa6; border-radius: 50%; transform: rotate(-18deg); clip-path: polygon(0 45%, 24% 45%, 24% 62%, 76% 62%, 76% 45%, 100% 45%, 100% 100%, 0 100%); }
.sandbox-view .sx-card-body + span { white-space: normal; }

.sandbox-view .sx-hover, .sandbox-view .sx-context { position: fixed; z-index: 8; padding: 10px; color: #e9eef7; }
.sandbox-view .sx-hover { pointer-events: none; font-size: 12px; }
.sandbox-view .sx-context { display: grid; gap: 4px; min-width: 164px; }

/* 좌우 사이드패널: 화면 위아래 끝까지, 좌우 모서리에 딱 붙인다. 아래쪽(모드 스위치·음악 버튼 자리)은 위로 갈수록
   흐려지는 글래스 막으로 덮어 버튼 뒤 내용을 흐리고, 스크롤은 마지막 내용이 그 막 위로 올라올 때까지 된다 */
.sandbox-view { --sx-side-w: clamp(260px, 15vw, 300px); --sx-side-veil: calc(var(--mode-switch-caption-top, 260px) + 12px); }
.sandbox-view .sx-dockside { position: absolute; z-index: 3; top: 0; bottom: 0; width: var(--sx-side-w); transition: transform 380ms cubic-bezier(.4, 0, .2, 1); }
.sandbox-view .sx-dockside-left { left: 0; }
.sandbox-view .sx-dockside-right { right: 0; }
.sandbox-view .sx-dockside-left.is-closed { transform: translateX(-100%); }
.sandbox-view .sx-dockside-right.is-closed { transform: translateX(100%); }
.sandbox-view .sx-panel { position: absolute; inset: 0 0 var(--sx-side-veil) 0; display: flex; flex-direction: column; gap: 10px; padding: 16px 16px 56px; -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 72px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 72px), transparent); overflow: auto; scrollbar-width: thin; border-radius: 0; border-top: 0; border-bottom: 0; }
.sandbox-view .sx-dockside .sx-panel { border: 0; background: linear-gradient(#0b0e1661, #0b0e1661); backdrop-filter: blur(18px) saturate(1.2); -webkit-backdrop-filter: blur(18px) saturate(1.2); }
/* 경계는 선 대신 장면 쪽으로 옅게 사라지는 그림자로 */
.sandbox-view .sx-dockside-left .sx-panel { box-shadow: inset -1px 0 0 #ffffff0a; }
.sandbox-view .sx-dockside-right .sx-panel { box-shadow: inset 1px 0 0 #ffffff0a; }
.sandbox-view .sx-dockside::after { content: none; }
.sandbox-view .sx-panel-head, .sandbox-view .sx-panel-foot { display: flex; gap: 6px; flex: none; }
.sandbox-view .sx-panel-foot { margin-top: auto; justify-content: flex-end; }
.sandbox-view .sx-panel-divider { flex: none; width: 100%; height: 1px; margin: 2px 0; border: 0; background: #ffffff1c; }
.sandbox-view .sx-panel .sx-shelf-head { flex-wrap: wrap; }
.sandbox-view .sx-panel .sx-shelf-cats { flex-wrap: wrap; overflow: visible; }
.sandbox-view .sx-panel .sx-shelf-search { flex: 1 1 100%; }
.sandbox-view .sx-panel .sx-shelf-cards { flex-wrap: wrap; overflow: visible; min-height: 0; }
.sandbox-view .sx-panel .sx-shelf-card { width: calc((100% - 12px) / 3); }
.sandbox-view .sx-panel .sx-place { display: grid; gap: 8px; }
.sandbox-view .sx-panel .sx-view-items { position: static; display: grid; grid-template-columns: repeat(3, 1fr); padding: 0; border: 0; background: none; backdrop-filter: none; flex: none; }
.sandbox-view .sx-panel .sx-inspector { position: static; width: auto; max-height: none; overflow: visible; padding: 0; border: 0; background: none; box-shadow: none; backdrop-filter: none; flex: none; }
/* 아틀라스 챗봇 손잡이처럼 생긴 세로 사다리꼴 버튼(패널 바깥 모서리에 붙어 같이 움직인다) */
.sandbox-view .sx-handle { position: absolute; top: 50%; width: 22px; height: 76px; margin-top: -38px; display: grid; place-items: center; padding: 0; border: 0; background: #555965; color: #dadce5; cursor: pointer; transition: color 160ms ease, background-color 160ms ease; }
.sandbox-view .sx-handle::before { content: ""; position: absolute; inset: 1px 1px 1px 0; background: #181a20; clip-path: inherit; }
.sandbox-view .sx-dockside-left .sx-handle { right: -22px; clip-path: polygon(0 0, 100% 18%, 100% 82%, 0 100%); }
.sandbox-view .sx-dockside-right .sx-handle { left: -22px; clip-path: polygon(0 18%, 100% 0, 100% 100%, 0 82%); }
.sandbox-view .sx-dockside-right .sx-handle::before { inset: 1px 0 1px 1px; }
.sandbox-view .sx-handle svg { position: relative; width: 10px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: transform 380ms cubic-bezier(.4, 0, .2, 1); }
.sandbox-view .is-closed .sx-handle svg { transform: scaleX(-1); }
.sandbox-view .sx-handle:hover, .sandbox-view .sx-handle:focus-visible { color: #fff; background: #e6a96f; }
@media (prefers-reduced-motion: reduce) { .sandbox-view .sx-dockside, .sandbox-view .sx-handle svg { transition: none; } }
/* 저사양(low-fx)에서는 서랍 패널의 블러 대신 불투명에 가까운 배경을 써서 합성 비용을 줄인다 */
html.low-fx .sandbox-view .sx-dockside .sx-panel { background: #0b0e16e8; }
</style>
