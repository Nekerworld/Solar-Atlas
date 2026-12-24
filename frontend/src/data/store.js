import { boundNebulaStars, createSolarCatalog, NEARBY_SPACE_ID, SOLAR_SYSTEM_ID } from "./universeCatalog";
import { reactive, watch } from "vue";
import { clampSpeed } from "../utils/simulationControls";
import {
  realSolarSystemData,
  toonSolarSystemData,
} from "./astronomicalBodyData";
import { VISIBILITY_PRESETS, DEFAULT_CATEGORY_VISIBILITY, createDefaultBodyVisibility, flattenBodies, isBodyVisible, isNewGiantMoon } from "./bodyCatalog";
import { openGround, openPlanner, openSolar, universeNavigationLocked } from "./viewMode";
import { surfaceObservers } from "./surfaceObservers";

const DEFAULT_USER_SETTINGS = {
  categoryVisibility: DEFAULT_CATEGORY_VISIBILITY,
  bodyVisibility: createDefaultBodyVisibility(realSolarSystemData),
  hiddenUniverseObjects: {},
  showLabels: true,
  showOrbitPaths: true,
  // 3D 이름표 옆에 Constellation 기록(장면·감상 수) 배지를 단다
  showRecords: true,
  showDebugInfo: false,
  actualScale: false,
  timeSpeedModifier: 0.25,
  focusedBody: "Earth",
};
const boundNebulaStarIds = new Set(boundNebulaStars.map(star => star.id));
const supportsUniverseVisibility = id => /^(cluster|nebula):/.test(id) || boundNebulaStarIds.has(id);

function load(key) {
  let value;
  try { value = JSON.parse(localStorage.getItem(key) || "null"); } catch { value = null; }
  if (key === "bodyVisibility") {
    const bodies = flattenBodies(realSolarSystemData);
    const names = new Set(bodies.map(body => body.name));
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ...DEFAULT_USER_SETTINGS.bodyVisibility };
    const newMoonDefaults = Object.fromEntries(bodies.filter(isNewGiantMoon).map(body => [body.name, false]));
    const saved = Object.entries(value).filter(([name, visible]) => name !== "Sun" && names.has(name) && typeof visible === "boolean");
    return { ...newMoonDefaults, ...Object.fromEntries(saved) };
  }
  if (key === "hiddenUniverseObjects") {
    return value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).filter(([id, hidden]) =>
        supportsUniverseVisibility(id) && typeof hidden === "boolean")) : {};
  }
  if (key === "categoryVisibility") {
    return Object.fromEntries(Object.entries(DEFAULT_CATEGORY_VISIBILITY).map(([category, fallback]) =>
      [category, typeof value?.[category] === "boolean" ? value[category] : fallback]));
  }
  if (key === "timeSpeedModifier") return clampSpeed(value ?? DEFAULT_USER_SETTINGS[key]);
  return value ?? DEFAULT_USER_SETTINGS[key];
}
export const OBSERVATION_TARGETS = {
  Sun: { supported: false, reason: "태양은 야간 행성·달 관측 계획 대상이 아닙니다." },
  Mercury: { id: "mercury", supported: true, surface: true },
  Venus: { id: "venus", supported: true, surface: true },
  Earth: { id: "earth", supported: false, ground: true, surface: true, reason: "지구는 관측자 위치입니다." },
  Moon: { id: "moon", supported: true, surface: true },
  Mars: { id: "mars", supported: true, surface: true },
  Jupiter: { id: "jupiter", supported: true },
  Saturn: { id: "saturn", supported: true },
  Uranus: { id: "uranus", supported: true },
  Neptune: { id: "neptune", supported: true },
};

export const universeCatalog = createSolarCatalog(realSolarSystemData);

export const store = reactive({
  universe: { spaceId: SOLAR_SYSTEM_ID, selectedId: SOLAR_SYSTEM_ID, nearbySpeed: 0, nearbyElapsedSeconds: 0, interstellarLevel: "nearby", stellarSystemId: null, transitioning: false, returnRequest: 0, focusRequest: null },
  planner: {
    mode: "solar",
    selectedTargetId: null,
    selectedTargetName: "",
    groundPlan: null,
    observerBody: "earth",
    unsupportedReason: "",
    // 플래너를 나갔다 돌아와도 보던 탭(tonight | events | chat | plans)을 유지한다.
    tab: "tonight",
  },
  appSettings: {
    timeStepModifier: 0,
    timeStep: 0,
    focusingBody: false,
    smoothBodyFocus: false,
    solarCalloutBody: null,
    nearbyCalloutId: null,
    cameraDistance: 1,
    zoomMinDistance: 1,
    zoomMaxDistance: 15000000,
    zoomRequest: null,
  },
  userSettings: {
    categoryVisibility: load("categoryVisibility"),
    bodyVisibility: load("bodyVisibility"),
    hiddenUniverseObjects: load("hiddenUniverseObjects"),
    showLabels: load("showLabels"),
    showOrbitPaths: load("showOrbitPaths"),
    showRecords: load("showRecords"),
    showDebugInfo: load("showDebugInfo"),
    actualScale: load("actualScale"),
    timeSpeedModifier: load("timeSpeedModifier"),
    focusedBody: load("focusedBody"),
  },
});
// Three objects and static body data stay outside Vue's deep reactive proxy.
export const solarSystemData = {
  real: realSolarSystemData,
  toon: toonSolarSystemData,
};
for (const key of Object.keys(DEFAULT_USER_SETTINGS)) {
  watch(
    () => store.userSettings[key],
    (value) => {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage unavailable: keep the current in-memory view usable. */ }
    },
    { flush: "sync", deep: ["categoryVisibility", "bodyVisibility"].includes(key), immediate: ["categoryVisibility", "bodyVisibility"].includes(key) },
  );
}
export function setUniverseObjectVisibility(ids, visible) {
  const hidden = { ...store.userSettings.hiddenUniverseObjects };
  for (const id of ids) {
    if (!supportsUniverseVisibility(id)) continue;
    hidden[id] = !visible;
  }
  store.userSettings.hiddenUniverseObjects = hidden;
  if (hidden[store.appSettings.nearbyCalloutId]) store.appSettings.nearbyCalloutId = null;
}

let resumeSpeed = store.userSettings.timeSpeedModifier || DEFAULT_USER_SETTINGS.timeSpeedModifier;
watch(() => store.userSettings.timeSpeedModifier, value => {
  if (value > 0) resumeSpeed = value;
}, { flush: "sync" });
let nearbyResumeSpeed = DEFAULT_USER_SETTINGS.timeSpeedModifier;
export function setSimulationSpeed(value) {
  if (store.universe.spaceId === NEARBY_SPACE_ID) {
    store.universe.nearbySpeed = clampSpeed(value);
    if (store.universe.nearbySpeed > 0) nearbyResumeSpeed = store.universe.nearbySpeed;
    return;
  }
  store.userSettings.timeSpeedModifier = clampSpeed(value);
}
export function toggleSimulationPause() {
  const nearby = store.universe.spaceId === NEARBY_SPACE_ID;
  const speed = nearby ? store.universe.nearbySpeed : store.userSettings.timeSpeedModifier;
  setSimulationSpeed(speed > 0 ? 0 : nearby ? nearbyResumeSpeed : resumeSpeed);
}
export function updateUserSetting(key, value) {
  store.userSettings[key] = value;
}
export function focusBody(name, surfacePlace = null, { smooth = true, showCallout = false } = {}) {
  if (store.universe.spaceId === NEARBY_SPACE_ID && universeNavigationLocked.value) return;
  const body = flattenBodies(solarSystemData.real).find((entry) => entry.name === name);
  if (!body || !isBodyVisible(body, store.userSettings.categoryVisibility, store.userSettings.bodyVisibility)) return;
  store.universe.spaceId = SOLAR_SYSTEM_ID;
  store.userSettings.focusedBody = name;
  store.appSettings.solarCalloutBody = showCallout ? name : null;
  store.appSettings.surfacePlace = surfacePlace?.body === name ? surfacePlace : null;
  store.appSettings.smoothBodyFocus = smooth;
  store.appSettings.focusingBody = true;
}
function revealBodies(names) {
  const bodies=flattenBodies(solarSystemData.real);
  const wanted=new Set(names);
  const settings=store.userSettings;
  const categories={...settings.categoryVisibility};
  for (const body of bodies.filter(entry=>wanted.has(entry.name))) {
    for (const category of [body.category, ...(body.ancestorCategories || [])]) {
      if (category in categories) categories[category]=true;
    }
  }
  // Opening a category/ancestor must not reveal unrelated hidden bodies.
  // Record those overrides BEFORE opening the category so sync watchers and
  // the scene never observe an intermediate all-visible state.
  const individual={...settings.bodyVisibility};
  for (const body of bodies) {
    if (wanted.has(body.name)) individual[body.name]=true;
    else if (!isBodyVisible(body,settings.categoryVisibility,settings.bodyVisibility)
      && isBodyVisible(body,categories,settings.bodyVisibility)) individual[body.name]=false;
  }
  settings.bodyVisibility=individual;
  settings.categoryVisibility=categories;
}
export function revealBody(name) {
  if (flattenBodies(solarSystemData.real).some(body=>body.name===name)) revealBodies([name]);
}
export function applyVisibilityPreset(id) {
  const preset = VISIBILITY_PRESETS.find(option => option.id === id);
  if (!preset) return;
  const settings = store.userSettings;
  settings.categoryVisibility = Object.fromEntries(Object.keys(DEFAULT_CATEGORY_VISIBILITY).map(key => [key, true]));
  settings.bodyVisibility = Object.fromEntries(flattenBodies(solarSystemData.real)
    .filter(body => body.name !== "Sun").map(body => [body.name, preset.includes(body)]));
}

export function setCategoryVisibility(category,visible) {
  if (!(category in store.userSettings.categoryVisibility)) return;
  if (visible) revealBodies(flattenBodies(solarSystemData.real).filter(body=>body.category===category).map(body=>body.name));
  else store.userSettings.categoryVisibility[category]=false;
}
export function toggleBodyVisibility(name) {
  if (name === "Sun") return;
  const body=flattenBodies(solarSystemData.real).find(entry=>entry.name===name);
  if (!body) return;
  if (isBodyVisible(body,store.userSettings.categoryVisibility,store.userSettings.bodyVisibility)) store.userSettings.bodyVisibility[name]=false;
  else revealBody(name);
}
function ensureVisibleFocus() {
  const body = flattenBodies(solarSystemData.real).find((entry) => entry.name === store.userSettings.focusedBody);
  if (!body || !isBodyVisible(body, store.userSettings.categoryVisibility, store.userSettings.bodyVisibility)) {
    const fallback=flattenBodies(solarSystemData.real).find(entry=>isBodyVisible(entry,store.userSettings.categoryVisibility,store.userSettings.bodyVisibility));
    if (fallback) focusBody(fallback.name);
  }
}
watch(() => [store.userSettings.categoryVisibility, store.userSettings.bodyVisibility], ensureVisibleFocus, { deep: true, flush: "sync" });
ensureVisibleFocus();
export function openObservation(bodyName, { surface = false } = {}) {
  if (surface) return openSurfacePlanetarium(bodyName);
  const entry = OBSERVATION_TARGETS[bodyName];
  store.planner.unsupportedReason = "";
  if (!entry || (!entry.ground && !entry.supported)) {
    store.planner.unsupportedReason = entry?.reason || "이 천체는 관측 플래너 대상이 아닙니다.";
    return;
  }
  // Planetarium(ModeSwitch Earth) 또는 표면 관측 요청.
  if (entry.ground) return openSurfacePlanetarium(bodyName, null);
  store.planner.selectedTargetId = entry.id;
  store.planner.selectedTargetName = bodyName;
  store.planner.mode = "planner";
  openPlanner(entry.id);
}

/** 천체 표면 플라네타리움으로 바로 진입한다. */
export function openSurfacePlanetarium(bodyName, place = store.appSettings.surfacePlace) {
  const observer = surfaceObservers.get(bodyName?.toLowerCase());
  if (!observer) return;
  const position = place?.body === observer.name ? place : null;
  store.planner.unsupportedReason = "";
  store.planner.selectedTargetId = null;
  store.planner.selectedTargetName = "";
  store.planner.groundPlan = null;
  store.planner.mode = "ground";
  store.planner.observerBody = observer.id;
  openGround({
    observerBody: observer.id, latitude: position?.latitude, longitude: position?.longitude,
    placeName: position?.displayName || (observer.id === "earth" ? "" : `${observer.label} 표면`),
  });
}

export function canPlanObservation(bodyName) {
  const entry = OBSERVATION_TARGETS[bodyName];
  return Boolean(entry?.supported && !entry.ground);
}

/** 선택한 천체가 관측 대상일 때 플래너를 연다. */
export function openPlannerFor(bodyName) {
  if (canPlanObservation(bodyName)) openObservation(bodyName);
}

export function showGroundPlan(plan) {
  store.planner.groundPlan = plan;
  store.planner.mode = "ground";
  openGround({
    observerBody: "earth",
    targetId: plan?.targetId || store.planner.selectedTargetId,
    targetName: plan?.targetName || plan?.placeName || plan?.name || "",
    latitude: plan?.latitude,
    longitude: plan?.longitude,
    start: plan?.start || plan?.observation_start,
    end: plan?.end || plan?.observation_end,
    previewAt: plan?.previewAt,
    placeName: plan?.placeName || plan?.name || plan?.place_name || "",
    status: plan?.status || "",
    weather: plan?.weather || { cloud: plan?.cloud ?? null, precip: plan?.rain ?? null },
  });
}

export function showSolar() {
  store.planner.mode = "solar";
  openSolar();
}

export function showPlanner() {
  store.planner.mode = "planner";
  openPlanner();
}

export function resetUserSettings() {
  store.appSettings.focusingBody = store.universe.spaceId === SOLAR_SYSTEM_ID;
  store.userSettings = { ...DEFAULT_USER_SETTINGS, categoryVisibility: { ...DEFAULT_CATEGORY_VISIBILITY }, bodyVisibility: {...DEFAULT_USER_SETTINGS.bodyVisibility} };
}
export default store;
