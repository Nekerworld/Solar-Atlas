<script setup>
import { registerModeDiagnostics } from "../data/debugMetrics";
import { preferences } from "../data/preferences";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from "vue";
import { playSound, registerSounds, tone } from "../data/sound";

// 플라네타리움 효과음: 천체는 반짝, 별자리는 화음
registerSounds({
  starPick: () => { tone(1760, 0.5, { type: "sine", gain: 0.05 }); tone(2637, 0.7, { type: "sine", gain: 0.025, delay: 0.05 }); },
  constellation: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.2, { type: "sine", gain: 0.04, delay: i * 0.07 })),
});
import { Illumination } from "astronomy-engine";
import { postSky } from "../api/planner";
import { atlasContext, atlasLinkRequest, groundChromeReady, groundCoversUniverse, plannerContext, viewMode, viewTransition } from "../data/viewMode";
import { cancelAtlasHide, cancelGroundEntry, groundLeaveMs, hideAtlasAfter, playGroundEntry, reducedMotion, runClockJump } from "../scene/viewTransitions";
import { OBSERVATION_TARGETS, focusBody, openPlannerFor, openSurfacePlanetarium, showSolar, store, universeCatalog } from "../data/store";
import { effectiveLocation, requestUserLocation, userLocation } from "../data/userLocation";
import { aimAtlas, setAtlasCaptureSubject, beginSharedSkyDisplay, endSharedSkyDisplay, atlasFieldOfView, atlasObjectScreenPosition, atlasObjectWorldPosition, atlasReady, atlasStarScreenPosition, atlasSurfacePosition, onAtlasGaze, onAtlasPick, onAtlasPointerDown, onAtlasTime, pauseVisibleAtlas, setAtlasClock, setAtlasConstellationStyle, setAtlasView, setAtlasZoomTarget, showAtlas, skyGridMode } from "../scene/atlasSky";
import { surfaceObserverGroups, surfaceObservers, surfaceTargets } from "../data/surfaceObservers";
import { isSkyIdHidden, skyVisibility } from "../scene/skyVisibility";
import { ensureSkyBodies, skyBodyInfo, skyBodyState, startSkyBodies, stopSkyBodies } from "../scene/skyBodies";
import { skyPhase, sunAltitudeDeg, TARGET_NAMES_KO, TWILIGHT_HELP, TWILIGHT_HELP_NOTE } from "../utils/visibility";
import { DAY_SLIDER_STEP, LAST_DAY_STEP, MINUTES_PER_DAY, seoulInput, useGroundTime } from "./useGroundTime";
import { SKY_SPEEDS } from "../utils/skySpeed";
import SkyControls from "../components/SkyControls.vue";
import ObjectRecordButton from "../components/ObjectRecordButton.vue";
import { loadObjectRecords, visitObject } from "../data/objectRecords";
import SkyPicker from "../components/SkyPicker.vue";
import { constellationCenter, constellationFrame, directionName, locateSkyObject, SKY_OBJECTS, skyConstellationMembers } from "../data/skyCatalog";
import { dailySkyEvents, daylightGradient, localDayBands, parentPhases, phaseLitPath } from "../data/observationTimeline";
import { formatDayLength, hasObserverDay, localMeanHours, localMidnight, observerDayInfo, observerDayMs } from "../data/observerDay";
import constellationArt from "../../sky/constellationArt.json";
import HorizontalSkyGrid from "../components/HorizontalSkyGrid.vue";
import ObservationGlobe from "../components/ObservationGlobe.vue";
import TardisModel from "../components/TardisModel.vue";
import { discoverSurfaceEgg, isUndiscoveredSurfaceEgg, tardisEgg } from "../data/easterEggs";
import { loadSavedSites, removeObservationSite, saveObservationSite } from "../data/observationSites";

const plan = computed(() => plannerContext.plan);
const sharedDisplayActive = ref(false);
function restorePersonalSkyDisplay() {
  endSharedSkyDisplay();
  sharedDisplayActive.value = false;
}
function applySharedSkyDisplay(shared) {
  if (!shared?.display) { restorePersonalSkyDisplay(); return; }
  beginSharedSkyDisplay(shared.display);
  sharedDisplayActive.value = true;
}
const root = ref(null);
const timelineRoot = ref(null);
const timelineHeight = ref(0);
const timelineTop = ref(0);
let timelineResize;
// 시계 점프 연출 중과 그 직후에는 천구가 알려 주는 시각을 무시한다(앞서 보낸 시각의 보고가 늦게 도착해 끝 시각을 덮지 않게).
let ignoreTimeUntil = 0;
let skyRequest = 0;
let disposed = false;
const { time, simNow, isoTime, currentDate, clockText, panelDate, panelTime, daySlider, minutesOfDay,
  startDayDrag, moveDayDrag, endDayDrag, syncDayPointerLock } = useGroundTime({
  pushView, stopPlaying,
  deferTimeSync: () => { ignoreTimeUntil = Math.max(ignoreTimeUntil, performance.now() + 200); },
  localDay: () => localDay.value,
});
const latitude = ref("37.5665");
const longitude = ref("126.9780");
const elevation = ref("0");
const placeName = ref("");
const places = ref([]);
// 천구 iframe 초기 시선(북반구·남쪽 방위 180° · 고도 30°)과 맞춰, 진입 직후 gaze 기본값으로 다시 조준하며 튀지 않게 한다.
const gaze = ref({ azimuth: 180, altitude: 30 });
let gazeReady = false;
const message = ref("");
const loading = ref(false);
const stepIndex = ref(0);
const ORION_NEBULA = "nebula:m42";
let planReplayEnd = null;
const fovHud = ref("");
let fovHudTimer;
let lastFov = NaN;
let fovPoll = 0;
const conditionsDialog = ref(null);
const conditionsTrigger = ref(null);
const conditionsRevealed = ref(false);
const conditionsGlobeMounted = ref(false);
let conditionsOpenFrame;
let conditionsGlobeTimer;
const observationGlobe = ref(null);
let conditionsCloseTimer;
const draft = ref(null);
const placeFeedback = ref("");
const placeSearching = ref(false);
let placeSearchVersion = 0;
const ELEVATION_MIN = -500;
const ELEVATION_MAX = 9000;
const LOCATION_PRESETS = [
  ["서울", 37.5665, 126.978], ["도쿄", 35.6762, 139.6503], ["그리니치", 51.4826, 0.0077],
  ["뉴욕", 40.7128, -74.006], ["시드니", -33.8688, 151.2093], ["케이프타운", -33.9249, 18.4241],
];
const cities = LOCATION_PRESETS;
const storedSites = ref(loadSavedSites());
const observerBody = computed(() => store.planner.observerBody || "earth");
const earthObserver = computed(() => observerBody.value === "earth");
const surfaceLanded = ref(null);
// 천구가 새 시각을 적용할 때마다 오른다. 시간이 멈춰 있으면 simNow가 그대로라, 이 값으로 옮겨 간 천체 위치를 다시 읽는다
const surfaceTick = ref(0);
const fixedSkyTargets = SKY_OBJECTS.filter(target => Number.isFinite(target.raDeg) && Number.isFinite(target.dec));
const observerTargets = computed(() => [
  ...surfaceTargets.filter(target => target.id !== observerBody.value),
  ...fixedSkyTargets,
]);
// 천구 엔진이 직접 그리는 위성(프로테우스, 야누스, 히페리온 …)은 관측 대상 목록에 없다. 그 이름표를 누르면
// 대상을 못 찾아 시선을 옮기지도, 콜아웃을 붙이지도 못했다. 엔진 천체 이름으로 임시 대상을 만들어 같은 길로 보낸다.
function engineBodyTarget(value) {
  if (value?.kind !== "body" || !value.name) return null;
  const id = value.name.toLowerCase();
  return { id, en: value.name[0].toUpperCase() + value.name.slice(1), ko: value.label || value.name, skyId: id,
    category: "satellite", aliases: [], engineOnly: true };
}
const savedSites = computed(() => storedSites.value.filter(site => site.body === observerBody.value));
const artPreviewBroken = ref(false);
const pick = ref(null);
watch(pick, (value, was) => { if (value && value !== was) playSound("starPick"); });
const pickedRecordId = computed(() => {
  const object = pickedObject.value;
  if (!object) return null;
  const solar = `sol:${object.en}`;
  if (universeCatalog.has(solar)) return solar;
  if (object.category !== "bright") return object.id;
  return [...universeCatalog.values()].find(item =>
    item.kind === "system" && (item.name === object.en || item.aliases?.includes(object.en)))?.id ?? object.id;
});
onMounted(loadObjectRecords);
const selectedConstellation = ref(null);
const constellationGlows = shallowRef([]);
const glowProgress = new Map();
const GLOW_FADE_MS = 230;
let hoverFrame = null;
let hoverHip = null;
let glowFrameTime = 0;

function paintConstellationHighlights(now) {
  const step = reducedMotion() ? 1 : (now - glowFrameTime) / GLOW_FADE_MS;
  glowFrameTime = now;
  const visible = [];
  for (const [hip, progress] of glowProgress) {
    const active = hip === hoverHip;
    const next = Math.max(0, Math.min(1, progress + (active ? step : -step)));
    if (next === 0 && !active) {
      glowProgress.delete(hip);
      continue;
    }
    glowProgress.set(hip, next);
    const point = atlasStarScreenPosition(hip);
    if (point) visible.push({ hip, ...point, opacity: next * next * (3 - 2 * next) });
  }
  constellationGlows.value = visible;
  hoverFrame = glowProgress.size ? requestAnimationFrame(paintConstellationHighlights) : null;
}

function highlightConstellationStar(member) {
  hoverHip = member.hip;
  if (!glowProgress.has(hoverHip)) glowProgress.set(hoverHip, 0);
  if (hoverFrame === null) {
    glowFrameTime = performance.now();
    hoverFrame = requestAnimationFrame(paintConstellationHighlights);
  }
}

function clearConstellationHighlight(member) {
  if (!member || member.hip === hoverHip) hoverHip = null;
}

watch(selectedConstellation, () => clearConstellationHighlight(), { flush: "sync" });
// 숨긴 천체의 정보 카드가 떠 있으면 닫는다.
watch(() => [skyVisibility.categories, skyVisibility.bodies], () => {
  const value = pick.value;
  if (value && isSkyIdHidden(value.name)) pick.value = null;
  const constellation = selectedConstellation.value;
  if (constellation && isSkyIdHidden(`con:${constellation.name}`)) selectedConstellation.value = null;
}, { deep: true });
let stopGaze;
let stopPick;
let stopTime;
let lastTimeSync = 0;

const observerPanelOpen = ref(false);
const observerPanel = ref(null);
const observerToggle = ref(null);
// 관측 천체 창은 창 밖을 누르면 닫는다. 화면 곳곳의 패널이 pointerdown을 막으므로 캡처 단계에서 본다.
// 하늘(천구 iframe)을 누르면 이 문서에는 이벤트가 오지 않는다. 천구 캔버스가 초점 이동도 막아 blur도 오지 않을 때가
// 많으므로 iframe 안의 pointerdown을 직접 받는다(onAtlasPointerDown). blur는 키보드로 초점이 옮겨 갈 때를 위해 남긴다.
function closeObserverPanelOutside(event) {
  if (!observerPanelOpen.value) return;
  const target = event.target;
  if (observerPanel.value?.contains(target) || observerToggle.value?.contains(target)) return;
  observerPanelOpen.value = false;
}
function closeObserverPanelOnFrameFocus() {
  if (observerPanelOpen.value && document.activeElement?.tagName === "IFRAME") observerPanelOpen.value = false;
}
let stopFramePointer;
onMounted(() => {
  document.addEventListener("pointerdown", closeObserverPanelOutside, true);
  window.addEventListener("blur", closeObserverPanelOnFrameFocus);
  stopFramePointer = onAtlasPointerDown(() => { observerPanelOpen.value = false; });
});
onBeforeUnmount(() => {
  stopFramePointer?.();
  document.removeEventListener("pointerdown", closeObserverPanelOutside, true);
  window.removeEventListener("blur", closeObserverPanelOnFrameFocus);
});
const siteSavedNotice = ref(false);
let siteSavedTimer;
const speedText = computed(() => (stepIndex.value > 0 ? SKY_SPEEDS[stepIndex.value].name : "일시정지"));
const observerLabel = computed(() => surfaceObservers.get(observerBody.value)?.label || "지구");
// 아틀라스 맥락: 천구에서 고른 별·천체·별자리가 있으면 그것, 없으면 지금 서 있는 관측 천체
watchEffect(() => {
  const label = selectedConstellation.value?.label || pick.value?.label || pick.value?.object?.ko;
  atlasContext.ground = { name: label || observerLabel.value };
});
onBeforeUnmount(() => { atlasContext.ground = null; });
// 아틀라스 답변의 링크: 천구가 열린 뒤 그 대상으로 시선을 돌린다(별자리는 별자리 선택).
watch([() => atlasLinkRequest.ground, groundChromeReady], ([request, ready]) => {
  if (!request || !ready) return;
  atlasLinkRequest.ground = null;
  const objects = earthObserver.value ? [...SKY_OBJECTS, ...skyBodyState.objects] : observerTargets.value;
  const object = objects.find(entry => (request.id && entry.id === request.id) || entry.ko === request.label);
  if (object) aimAt({ object });
}, { immediate: true });

const coordinates = computed(() => {
  const lat = Number(latitude.value);
  const lon = Number(longitude.value);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
});

// 지구가 아닌 관측지는 타임라인을 그 천체의 현지 하루(평균 태양일)로 맞춘다. 지구는 KST 하루.
const localDay = computed(() => {
  const id = observerBody.value;
  if (!hasObserverDay(id) || !coordinates.value) return null;
  const { lon } = coordinates.value;
  return { id, dayMs: observerDayMs(id), midnight: (ms) => localMidnight(id, ms, lon) };
});
const localDayInfo = computed(() => localDay.value && observerDayInfo(localDay.value.id));
// 화면의 현재 시각(천구가 알려 준 시각)
const viewMs = computed(() => {
  void simNow.value;
  void time.value;
  return currentDate().getTime();
});
const localMidnightMs = computed(() => localDay.value && localDay.value.midnight(viewMs.value));
// 현지 자정이 바뀔 때(하루를 넘어갈 때)만 띠를 다시 계산한다
const localDayKey = computed(() => localDay.value && coordinates.value
  ? `${localDay.value.id}|${coordinates.value.lat}|${coordinates.value.lon}|${Math.round(localMidnightMs.value / 60000)}` : "");
const localClockText = computed(() => {
  if (!localDay.value || !coordinates.value) return "";
  const hours = localMeanHours(localDay.value.id, viewMs.value, coordinates.value.lon);
  const minutes = Math.round(hours * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});
const kstCompareText = computed(() => localDay.value ? clockText.value.slice(0, 16) : "");
const localBands = ref({ gradient: "", eclipses: [] });
const localParent = ref(null);
watch(localDayKey, (key) => {
  if (!key) {
    localBands.value = { gradient: "", eclipses: [] };
    localParent.value = null;
    return;
  }
  const { id } = localDay.value;
  const { lat, lon } = coordinates.value;
  localBands.value = localDayBands(id, localMidnightMs.value, lat, lon);
  localParent.value = parentPhases(id, localMidnightMs.value, lat, lon);
}, { immediate: true });

const coordinateText = computed(() => {
  if (!coordinates.value) return "";
  const { lat, lon } = coordinates.value;
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? "S" : "N"} · ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? "W" : "E"}`;
});

// 태양 고도로 낮·박명·밤을 보여 준다. 하늘의 밝기는 천구 엔진이 같은 시각의 태양 위치로 그린다.
const twilightTip = ref(null);
const twilightAnchor = ref(null);
const twilightPosition = ref(null);

function positionTwilightTip() {
  if (!twilightTip.value || !twilightAnchor.value) return;
  const gap = 8;
  const anchor = twilightAnchor.value.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = twilightTip.value;
  const below = anchor.bottom + gap;
  twilightPosition.value = {
    left: Math.max(gap, Math.min(anchor.left, window.innerWidth - width - gap)) + "px",
    top: Math.max(gap, Math.min(
      below + height + gap <= window.innerHeight ? below : anchor.top - height - gap,
      window.innerHeight - height - gap,
    )) + "px",
  };
}

// 진입 연출이 끝나 천구가 화면을 덮으면 그 아래 유니버스 렌더를 멈춘다(App.vue). 떠날 때는 viewMode가 바뀌며 곧바로 다시 그린다.
function coverUniverseAfter(entry) {
  const cover = () => { if (!disposed) groundCoversUniverse.value = true; };
  entry.then(cover, cover);
}
async function showTwilightTip(event) {
  twilightAnchor.value = event.currentTarget;
  twilightPosition.value = { visibility: "hidden" };
  await nextTick();
  positionTwilightTip();
}

function hideTwilightTip() {
  twilightAnchor.value = null;
  twilightPosition.value = null;
}

const sun = computed(() => {
  if (!earthObserver.value) {
    const position = locateFromSurface({ id: "sun" });
    // 다른 천체도 지구와 같은 태양 고도 기준으로 낮·박명·밤을 보여 준다(박명이면 ? 풀이도 함께)
    return position && { altitude: position.altitude, phase: skyPhase(position.altitude) };
  }
  const at = new Date(isoTime());
  if (!coordinates.value || Number.isNaN(at.getTime())) return null;
  const altitude = sunAltitudeDeg(at, coordinates.value.lat, coordinates.value.lon);
  return { altitude, phase: skyPhase(altitude) };
});

/** 태양이 낮을수록 패널을 살짝 투명하게 해 밤하늘 몰입을 높인다. */
const chromeTone = computed(() => {
  const altitude = sun.value?.altitude ?? -20;
  if (altitude > 0) return { alpha: 0.42, contrast: 1 };
  if (altitude > -6) return { alpha: 0.34, contrast: 0.96 };
  if (altitude > -12) return { alpha: 0.28, contrast: 0.92 };
  if (altitude > -18) return { alpha: 0.22, contrast: 0.9 };
  return { alpha: 0.16, contrast: 0.88 };
});

const weatherHint = computed(() => {
  if (!earthObserver.value) return null;
  const weather = plan.value?.weather;
  if (!weather) return null;
  const cloud = weather.cloud ?? weather.clouds;
  const precip = weather.precip ?? weather.rain;
  if (cloud == null && precip == null) return null;
  const parts = [];
  if (cloud != null) parts.push(`운량 ${Math.round(Number(cloud))}%`);
  if (precip != null && Number(precip) > 0) parts.push(`강수 ${Number(precip)}%`);
  return parts.length ? parts.join(" · ") : null;
});

const constellationArtEntry = computed(() => {
  const name = selectedConstellation.value?.name;
  return name ? constellationArt[name] ?? null : null;
});

watch([sun, selectedConstellation], ([lighting, selection]) => {
  setAtlasConstellationStyle(lighting?.altitude ?? -12, selection?.name ?? null);
}, { immediate: true });
watch(constellationArtEntry, () => {
  artPreviewBroken.value = false;
});

function pushView(at = currentDate(), extra = {}) {
  if (!coordinates.value || Number.isNaN(at.getTime())) return;
  skyRequest++;
  loading.value = false;
  simNow.value = at.getTime();
  setAtlasView({
    latitude: coordinates.value.lat,
    longitude: coordinates.value.lon,
    elevation: Number(elevation.value) || 0,
    time: at,
    ...extra,
  });
}

function fillFromPlan(value) {
  store.planner.observerBody = value?.observerBody || "earth";
  if (value?.start) {
    const parsed = new Date(value.start);
    if (!Number.isNaN(parsed.getTime())) time.value = seoulInput(parsed);
  } else if (!time.value) time.value = seoulInput(new Date());
  if (hasCoordinates(value)) {
    latitude.value = String(value.latitude);
    longitude.value = String(value.longitude);
  }
  if (value?.sharedSky) elevation.value = String(value.sharedSky.alt);
  if (value?.placeName) placeName.value = value.placeName;
}

function hasCoordinates(value) {
  return value?.latitude != null && value?.longitude != null &&
    Number.isFinite(Number(value.latitude)) && Number.isFinite(Number(value.longitude));
}

function checkedNumbers(values = { latitude: latitude.value, longitude: longitude.value, elevation: elevation.value, time: time.value }) {
  const lat = values.latitude.trim() === "" ? NaN : Number(values.latitude);
  const lon = values.longitude.trim() === "" ? NaN : Number(values.longitude);
  const elev = values.elevation.trim() === "" ? NaN : Number(values.elevation);
  if (!Number.isFinite(Date.parse(`${values.time}:00+09:00`))) return "시각을 입력해 주세요.";
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return "위도는 -90에서 90 사이여야 합니다.";
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return "경도는 -180에서 180 사이여야 합니다.";
  if (!Number.isFinite(elev) || elev < -500 || elev > 9000) return "고도는 -500m에서 9000m 사이여야 합니다.";
  return { lat, lon, elev };
}

function untilIso() {
  if (!plan.value?.end) return null;
  const end = new Date(plan.value.end);
  const start = new Date(isoTime());
  if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime()) || end <= start) return null;
  return end.toISOString();
}

function planPreviewTime(value) {
  const start = new Date(value?.start);
  if (!Number.isFinite(start.getTime())) return null;
  const best = new Date(value?.previewAt);
  const end = new Date(value?.end);
  return best >= start && best <= end ? best : start;
}

function focusPlanTarget(view) {
  const id = plan.value?.targetId;
  if (!id) return false;
  const object = [...SKY_OBJECTS, ...skyBodyState.objects].find(entry => entry.id === id);
  const position = object && locateSkyObject(object, { ...view, date: view.time });
  if (!position) return false;
  aimAt({ object, ...position }, { useSurfacePosition: false, instant: true });
  return true;
}

async function applySky(aim = true, orientation, at = currentDate()) {
  const request = ++skyRequest;
  const checked = checkedNumbers();
  if (typeof checked === "string") {
    message.value = checked;
    return;
  }
  if (!atlasReady()) {
    message.value = "천구를 불러오지 못했습니다. 개발 서버를 확인한 뒤 새로고침해 주세요.";
    return;
  }
  const view = {
    latitude: checked.lat, longitude: checked.lon, elevation: checked.elev, time: at,
    body: store.planner.observerBody || "earth", ...orientation,
  };
  simNow.value = view.time.getTime();
  // 별·행성·태양·달은 천구 엔진이 이 시각·위치에서 바로 그린다.
  setAtlasView(view);
  if (!earthObserver.value) {
    loading.value = false;
    message.value = "";
    return;
  }
  const focused = aim && focusPlanTarget(view);
  // 크로니클 "그날의 하늘": 향한 천체가 없으면 발사 방위를 바라본다
  if (aim && !focused && !plan.value?.targetId && plan.value?.gaze) aimAtlas({ ...plan.value.gaze, instant: true });
  loading.value = true;
  message.value = "Horizons에서 대상 천체의 고도를 확인하는 중입니다.";
  try {
    const data = await postSky({
      time: view.time.toISOString(),
      latitude: checked.lat,
      longitude: checked.lon,
      elevation_m: checked.elev,
      until: untilIso(),
      target_id: plan.value?.targetId || plannerContext.selectedTargetId || null,
      purpose: "sky",
    });
    if (request !== skyRequest) return;
    if (!data.ok) {
      message.value = data.error?.message || "대상 천체의 고도를 확인하지 못했습니다. 하늘은 Solar Atlas 계산으로 표시합니다.";
      return;
    }
    const target = data.bodies.find((body) => body.target_id === data.target_id);
    if (target && aim && !focused) aimAtlas({ azimuth: target.azimuth_deg, altitude: target.altitude_deg });
    message.value = "";
  } catch (error) {
    if (request === skyRequest) message.value = `${error.message} 하늘은 Solar Atlas 계산으로 표시합니다.`;
  } finally {
    if (request === skyRequest) loading.value = false;
  }
}

function conditionsMotionMs() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 90 : 200;
}

function openConditions() {
  if (conditionsDialog.value?.open || conditionsCloseTimer) return;
  clearSkySelection();
  draft.value = { latitude: latitude.value, longitude: longitude.value, elevation: elevation.value,
    time: time.value, name: placeName.value, query: "" };
  places.value = [];
  placeFeedback.value = "";
  conditionsRevealed.value = false;
  conditionsGlobeMounted.value = false;
  pauseVisibleAtlas(true);
  conditionsDialog.value.showModal();
  conditionsOpenFrame = requestAnimationFrame(() => {
    conditionsOpenFrame = requestAnimationFrame(() => {
      if (!conditionsDialog.value?.open || conditionsCloseTimer) return;
      conditionsRevealed.value = true;
      // Let the dialog fade before synchronous WebGL setup can block a frame.
      conditionsGlobeTimer = setTimeout(() => {
        if (conditionsDialog.value?.open && conditionsRevealed.value) conditionsGlobeMounted.value = true;
      }, conditionsMotionMs() + 32);
    });
  });
}

function requestCloseConditions() {
  if (!conditionsDialog.value?.open || conditionsCloseTimer) return;
  cancelAnimationFrame(conditionsOpenFrame);
  clearTimeout(conditionsGlobeTimer);
  conditionsRevealed.value = false;
  conditionsCloseTimer = setTimeout(() => {
    conditionsCloseTimer = undefined;
    conditionsDialog.value?.close();
  }, conditionsMotionMs());
}

function closeConditions() {
  if (conditionsDialog.value?.open) return;
  placeSearchVersion++;
  placeSearching.value = false;
  draft.value = null;
  conditionsRevealed.value = false;
  pauseVisibleAtlas(false);
  conditionsTrigger.value?.focus();
}

function applyConditions() {
  const values = draft.value;
  const checked = checkedNumbers(values);
  if (typeof checked === "string") { placeFeedback.value = checked; return; }
  stopPlaying();
  time.value = values.time;
  latitude.value = values.latitude;
  longitude.value = values.longitude;
  elevation.value = values.elevation;
  placeName.value = values.name;
  requestCloseConditions();
  applySky(false);
}

function elevationLabel(meters) {
  const value = Number(meters);
  if (!Number.isFinite(value)) return "";
  if (value < 0) return "해수면 아래";
  if (value < 200) return "저지대 · 해수면 근처";
  if (value < 1500) return "구릉 · 낮은 산지";
  if (value < 4000) return "고산";
  return "극고산";
}

function applySavedSiteToDraft(site) {
  if (!draft.value) return;
  draft.value.name = site.name;
  draft.value.latitude = String(site.latitude);
  draft.value.longitude = String(site.longitude);
  draft.value.elevation = site.elevation ?? 0;
  nextTick(() => observationGlobe.value?.centerOnSelection?.());
}

function applyLocationPreset([name, lat, lon]) {
  pickMapPoint({ latitude: String(lat), longitude: String(lon) });
  draft.value.name = name;
  nextTick(() => observationGlobe.value?.centerOnSelection());
}

function draftDay() {
  return draft.value?.time?.split("T")[0] || "";
}

function draftMinute() {
  const clock = draft.value?.time?.split("T")[1] || "00:00";
  const [hour, minute] = clock.split(":").map(Number);
  return hour * 60 + minute;
}

function setDraftDay(day) {
  if (!draft.value || !day) return;
  draft.value.time = `${day}T${(draft.value.time.split("T")[1] || "00:00").slice(0, 5)}`;
}

function setDraftMinute(total) {
  if (!draft.value) return;
  const minutes = Math.min(LAST_DAY_STEP, Math.max(0, Math.round(Number(total) / DAY_SLIDER_STEP) * DAY_SLIDER_STEP));
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  draft.value.time = `${draft.value.time.split("T")[0]}T${clock}`;
}

function shiftDraftDay(delta) {
  if (!draft.value) return;
  const at = new Date(`${draft.value.time}:00+09:00`);
  if (Number.isNaN(at.getTime())) return;
  at.setDate(at.getDate() + delta);
  draft.value.time = seoulInput(at);
}

function chooseDraftNow() {
  if (!draft.value) return;
  draft.value.time = seoulInput(new Date());
}

const draftDayGradient = computed(() => {
  if (!draft.value) return "";
  const lat = Number(draft.value.latitude);
  const lon = Number(draft.value.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "";
  return daylightGradient(draftDay(), lat, lon);
});

function pickMapPoint(coordinates) {
  placeSearchVersion++;
  placeSearching.value = false;
  places.value = [];
  Object.assign(draft.value, coordinates, { name: "" });
  placeFeedback.value = "";
}

async function searchPlace() {
  if (!earthObserver.value) return;
  const query = draft.value.query.trim();
  if (!query) {
    placeFeedback.value = "도시 이름을 입력해 주세요.";
    return;
  }
  const version = ++placeSearchVersion;
  places.value = [];
  const local = cities.filter(([name]) => name.includes(query));
  if (local.length) {
    placeSearching.value = false;
    places.value = local.map(([name, latitude, longitude]) => ({ name, latitude, longitude }));
    if (places.value.length === 1) choosePlace(places.value[0]);
    return;
  }
  placeSearching.value = true;
  placeFeedback.value = "";
  try {
    const data = await postSky({
      time: isoTime() || `${seoulInput(new Date())}:00+09:00`,
      place_query: query,
      purpose: "place",
    });
    if (version !== placeSearchVersion) return;
    if (!data.ok) {
      places.value = [];
      placeFeedback.value = data.error?.message || "장소를 찾지 못했습니다.";
      return;
    }
    places.value = data.places || [];
    if (places.value.length === 1) choosePlace(places.value[0]);
    else placeFeedback.value = places.value.length ? "목록에서 관측 장소를 선택하세요." : "장소를 찾지 못했습니다.";
  } catch (error) {
    if (version === placeSearchVersion) placeFeedback.value = "도시 검색에 실패했습니다. 지도에서 위치를 고를 수 있습니다.";
  } finally {
    if (version === placeSearchVersion) placeSearching.value = false;
  }
}

function choosePlace(place) {
  if (place.latitude == null || place.longitude == null) {
    placeFeedback.value = "이 후보의 좌표를 확인할 수 없습니다.";
    return;
  }
  pickMapPoint({ latitude: String(place.latitude), longitude: String(place.longitude) });
  draft.value.name = place.name || draft.value.query;
  nextTick(() => observationGlobe.value?.centerOnSelection());
}

function locateFromSurface(object) {
  void surfaceTick.value;
  // A new site is posted to the iframe asynchronously. Re-read after landing and at each time report.
  if ((!earthObserver.value && surfaceLanded.value !== observerBody.value) || !coordinates.value || !simNow.value) return null;
  const { lat, lon } = coordinates.value;
  const target = object.skyId ?? object.engine?.toLowerCase() ?? object.hip ?? object.id;
  const position = target == null ? null : atlasSurfacePosition(observerBody.value, target, lat, lon);
  if (position) return position;
  if (Number.isFinite(object.raDeg) && Number.isFinite(object.dec) &&
      (!earthObserver.value || object.id === ORION_NEBULA || object.category === "constellation")) {
    return atlasSurfacePosition(observerBody.value, object, lat, lon);
  }
  return null;
}

// 시간 흐름: 속도 단계(stepIndex)를 천구에 배율로 알려 주면 천구가 프레임마다 직접 시간을 흘리고,
// 앱은 천구가 알려 주는 시각(onAtlasTime)을 표시만 한다. 앱이 시간을 대신 흘리면 메시지와 화면 갱신이
// 천구의 그리기와 같은 스레드에서 끼어들어 프레임이 끊긴다.
function stopPlaying() {
  planReplayEnd = null;
  stepIndex.value = 0;
}

/** 천구가 다음에 알려 주는 시각을 기다린다(멈춘 순간의 정확한 시각을 받으려고). */
function nextTimeReport(timeoutMs = 400) {
  return new Promise((resolve) => {
    const stop = onAtlasTime(() => { stop(); clearTimeout(timer); resolve(); });
    const timer = setTimeout(() => { stop(); resolve(); }, timeoutMs);
  });
}

// 지구가 아닌 관측지에서는 속도 눈금(1시간/초 등)을 현지 시간으로 읽는다
const clockScale = computed(() => (localDay.value ? localDay.value.dayMs / 86400000 : 1));
watch(clockScale, (scale) => {
  if (stepIndex.value > 0) setAtlasClock(SKY_SPEEDS[stepIndex.value].factor * scale);
});

watch(stepIndex, async (value, before) => {
  playSound(value === 0 ? "pause" : "tick");
  setAtlasClock(SKY_SPEEDS[value].factor * clockScale.value);
  // 멈춘 시각의 대상 고도·날씨를 다시 확인한다.
  if (value === 0 && before > 0) {
    maybeShowTardis(before);
    planReplayEnd = null;
    const request = skyRequest;
    await nextTimeReport();
    if (!disposed && stepIndex.value === 0 && request === skyRequest) applySky(false);
  }
});

// 이스터에그 타디스: 시간을 빠르게(1초에 1시간 이상) 돌리다 멈추면 가끔 지평선 가까이에 나타난다.
// 문을 누르면 같은 자리의 하늘을 다른 시각으로 잠깐 보여 주고(프리뷰), 닫히면 원래 시각으로 돌아온다.
const tardis = ref(null); // { x } 지평선 위 가로 위치(%)
const tardisTrip = ref("");
let tardisTimer;
let tardisOpeningTimer;
let tardisReturnTimer;
function maybeShowTardis(previousStep) {
  if (!earthObserver.value || tardis.value || tardisTrip.value || SKY_SPEEDS[previousStep]?.factor < 3600) return;
  if (Math.random() > (isUndiscoveredSurfaceEgg(tardisEgg) ? 0.35 : 0.12)) return;
  tardis.value = { x: 18 + Math.random() * 64, ready: false, opening: false };
  clearTimeout(tardisTimer);
  tardisTimer = setTimeout(() => { tardis.value = null; }, 9000);
}
function enterTardis() {
  if (!tardis.value || tardis.value.opening) return;
  clearTimeout(tardisTimer);
  tardis.value.opening = true;
  if (tardis.value.ready && !reducedMotion()) tardisOpeningTimer = setTimeout(finishTardisEntry, 900);
  else void finishTardisEntry();
}
async function finishTardisEntry() {
  if (disposed) return;
  tardis.value = null;
  void discoverSurfaceEgg(tardisEgg);
  const home = time.value;
  const now = currentDate();
  const years = (Math.random() < 0.5 ? -1 : 1) * Math.round(80 + Math.random() * 900);
  const there = new Date(now);
  there.setFullYear(now.getFullYear() + years);
  tardisTrip.value = `${there.getFullYear() < 1 ? `기원전 ${1 - there.getFullYear()}` : there.getFullYear()}년 ${there.getMonth() + 1}월 ${there.getDate()}일의 하늘`;
  time.value = seoulInput(there);
  await applySky(false, undefined, there);
  if (disposed) return;
  tardisReturnTimer = setTimeout(async () => {
    tardisTrip.value = "";
    time.value = home;
    await applySky(false, undefined, currentDate());
  }, 6000);
}

function clearSkySelection() {
  pick.value = null;
  selectedConstellation.value = null;
}

function syncChatContext(selection) {
  if (!selection) return;
  const object = selection.object;
  if (object?.en && universeCatalog.has(`sol:${object.en}`)) {
    store.universe.selectedId = `sol:${object.en}`;
    focusBody(object.en, null, { smooth: false });
    return;
  }
  if (pickedRecordId.value && universeCatalog.has(pickedRecordId.value)) {
    store.universe.selectedId = pickedRecordId.value;
    const record = universeCatalog.get(pickedRecordId.value);
    if (record?.name) focusBody(record.name, null, { smooth: false });
  }
}

/** 탐색에서 천체를 고르면 그 방향으로 시선을 돌린다. */
function aimAt({ object, azimuth, altitude }, { useSurfacePosition = true, instant = false } = {}) {
  if (object?.category === "constellation") {
    selectConstellation(object.en, object.ko);
    return;
  }
  selectedConstellation.value = null;
  pick.value = object ? { name: object.skyId ?? object.en, label: object.ko, kind: object.category === "bright" ? "star" : "body", sky: Boolean(object.skyId), object } : null;
  syncChatContext(pick.value);
  const orion = object?.id === ORION_NEBULA;
  const position = useSurfacePosition && object && locateFromSurface(object);
  aimAtlas({ azimuth: position?.azimuth ?? azimuth, altitude: position?.altitude ?? altitude, instant,
    fov: orion ? Math.min(atlasFieldOfView() ?? 2.5, 2.5) : undefined });
}

function selectConstellation(name, label) {
  const members = skyConstellationMembers(name);
  if (!members.length) return;
  pick.value = null;
  selectedConstellation.value = { name, label, members, center: constellationCenter(members) };
  playSound("constellation");
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const { lat, lon } = coordinates.value;
  const frame = constellationFrame(members, site.value, aspect, site.value ? undefined
    : member => atlasSurfacePosition(observerBody.value, member.hip, lat, lon));
  const center = resolveTrackingPosition();
  if (frame) aimAtlas({ ...frame, ...center });
}

function refocusConstellation() {
  const current = selectedConstellation.value;
  if (!current) return;
  selectConstellation(current.name, current.label);
}

const calloutAnchor = shallowRef(null);

// 유니버스 콜아웃처럼 제목을 끌어 카드를 옮긴다. 옮긴 자리는 같은 천체를 보는 동안 유지하고, 지시선은 계속 천체를 가리킨다.
const calloutCard = ref(null);
const calloutPinned = ref(null);
const calloutDrag = ref(null);
// 카드의 실제 높이. 시간 막대가 카드 아래쪽 버튼을 덮지 않게 자리를 잡는 데 쓴다
const calloutHeight = ref(300);
const calloutResize = new ResizeObserver(([entry]) => { calloutHeight.value = entry.target.offsetHeight; });
watch(calloutCard, (card) => { calloutResize.disconnect(); if (card) calloutResize.observe(card); });
onBeforeUnmount(() => calloutResize.disconnect());
const CALLOUT_MARGIN = 12;
const clampCallout = (value, available) => Math.max(CALLOUT_MARGIN, Math.min(available - CALLOUT_MARGIN, value));

const calloutBox = computed(() => {
  const anchor = calloutAnchor.value;
  const width = Math.min(320, window.innerWidth - 24);
  const pinned = calloutPinned.value;
  if (pinned) {
    const left = clampCallout(pinned.left, window.innerWidth - width);
    const top = clampCallout(pinned.top, window.innerHeight - pinned.height);
    if (!anchor) return { left, top, width };
    return { left, top, width, elbowX: anchor.x < left + width / 2 ? left : left + width, elbowY: top + 28, anchorX: anchor.x, anchorY: anchor.y };
  }
  if (!anchor) return pick.value ? { left: Math.max(12, window.innerWidth - 336), top: 220, width } : null;
  const height = calloutHeight.value;
  const margin = 16;
  const bottom = timelineTop.value || window.innerHeight;
  let left = anchor.x + 36;
  let top = anchor.y + 28;
  if (left + width > window.innerWidth - margin) left = anchor.x - width - 36;
  if (left < margin) left = margin;
  top = Math.min(top, bottom - margin - height);
  if (top < margin) top = margin;
  const elbowX = left > anchor.x ? left : left + width;
  const elbowY = top + 28;
  return { left, top, width, elbowX, elbowY, anchorX: anchor.x, anchorY: anchor.y };
});

// 고른 천체를 덮지 않게 속이 빈 고리로 두르고, 지시선은 고리 가장자리에서 시작한다
const CALLOUT_RING = 14;
const leaderStart = computed(() => {
  const { anchorX: x, anchorY: y, elbowX, elbowY } = calloutBox.value;
  const reach = Math.max(CALLOUT_RING, Math.hypot(elbowX - x, elbowY - y));
  return { x: x + (elbowX - x) * CALLOUT_RING / reach, y: y + (elbowY - y) * CALLOUT_RING / reach };
});

function startCalloutDrag(event) {
  if (!event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
  const box = calloutBox.value;
  if (!box || !calloutCard.value) return;
  calloutDrag.value = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.left, top: box.top,
    height: calloutCard.value.offsetHeight };
  event.currentTarget.setPointerCapture(event.pointerId);
}
function moveCalloutDrag(event) {
  const origin = calloutDrag.value;
  if (event.pointerId !== origin?.id) return;
  calloutPinned.value = {
    left: origin.left + event.clientX - origin.x,
    top: origin.top + event.clientY - origin.y,
    height: origin.height,
  };
}
function endCalloutDrag(event) {
  if (event.pointerId === calloutDrag.value?.id) calloutDrag.value = null;
}

function exploreConstellationMember(member) {
  if (viewMode.value !== "ground") return;
  store.universe.focusRequest = { id: member.universeId, afterModeReturn: true };
  showSolar();
}

function nowAt(location) {
  stopPlaying();
  latitude.value = String(location.latitude);
  longitude.value = String(location.longitude);
  elevation.value = "0";
  time.value = seoulInput(new Date());
}

// 내 현재 위치와 현재 시각을 가져와 지금 그 자리의 하늘을 보여 준다.
async function useMyLocationNow() {
  if (!earthObserver.value) return;
  const request = skyRequest;
  message.value = userLocation.message;
  await requestUserLocation({ force: true });
  if (disposed || !earthObserver.value || request !== skyRequest) return;
  const location = effectiveLocation();
  nowAt(location);
  placeName.value = "";
  await applySky();
  if (userLocation.status !== "ok") message.value = userLocation.message;
}

const site = computed(() => {
  if (!earthObserver.value) return null;
  const at = new Date(isoTime());
  return coordinates.value && !Number.isNaN(at.getTime())
    ? { date: at, latitude: coordinates.value.lat, longitude: coordinates.value.lon, elevation: Number(elevation.value) || 0 }
    : null;
});
const pickedObject = computed(() => {
  const selected = pick.value;
  if (!selected) return null;
  if (selected.object) return selected.object;
  const name = selected.name.toLowerCase();
  const objects = earthObserver.value ? [...SKY_OBJECTS, ...skyBodyState.objects] : observerTargets.value;
  return objects.find(object =>
    [object.en, object.ko, object.id, object.skyId].some(key => key?.toLowerCase() === name)) ?? null;
});
watch(pickedRecordId, visitObject);
// 다른 천체를 고르거나 카드를 닫으면 옮긴 자리를 풀고 천체 옆 기본 자리로 돌아간다
watch(() => pick.value?.name ?? null, () => { calloutPinned.value = null; calloutDrag.value = null; });
watch(pickedRecordId, setAtlasCaptureSubject, { immediate: true });

const observationDay = computed(() => time.value.split("T")[0]);
const dayGradient = computed(() => {
  if (localDay.value) return localBands.value.gradient;
  return earthObserver.value && coordinates.value
    ? daylightGradient(observationDay.value, coordinates.value.lat, coordinates.value.lon) : "";
});
const targetEvents = computed(() => earthObserver.value && coordinates.value ? dailySkyEvents(observationDay.value, {
  latitude: coordinates.value.lat, longitude: coordinates.value.lon, elevation: Number(elevation.value) || 0,
}, pickedObject.value) : []);
const targetPosition = computed(() => pickedObject.value && (earthObserver.value && pickedObject.value.id !== ORION_NEBULA
  ? (site.value && locateSkyObject(pickedObject.value, site.value)) : locateFromSurface(pickedObject.value)));

let lastFovHudCheck = -Infinity;
function pollFieldOfView() {
  if (disposed || viewMode.value !== "ground") return;
  fovPoll = requestAnimationFrame(pollFieldOfView);
  if (document.hidden) return;
  const anchor = pickedObject.value ? atlasObjectScreenPosition(pickedObject.value, pick.value) : null;
  if (anchor?.x !== calloutAnchor.value?.x || anchor?.y !== calloutAnchor.value?.y) calloutAnchor.value = anchor;
  if (!earthObserver.value && surfaceLanded.value !== observerBody.value && coordinates.value &&
      atlasSurfacePosition(observerBody.value, "sun", coordinates.value.lat, coordinates.value.lon)) {
    surfaceLanded.value = observerBody.value;
  }
  const now = performance.now();
  if (now - lastFovHudCheck < 45) return;
  lastFovHudCheck = now;
  const fov = atlasFieldOfView();
  if (!Number.isFinite(fov)) return;
  if (Number.isFinite(lastFov) && Math.abs(fov - lastFov) > Math.min(0.15, fov * 0.005)) {
    fovHud.value = fov < 1 / 60 ? `${(fov * 3600).toFixed(1)}″`
      : fov < 1 ? `${(fov * 60).toFixed(1)}′` : `${fov.toFixed(1)}°`;
    clearTimeout(fovHudTimer);
    fovHudTimer = setTimeout(() => { fovHud.value = ""; }, 900);
  }
  lastFov = fov;
}
const radiiKm = { Sun: 695700, Moon: 1737.4, Mercury: 2439.7, Venus: 6051.8, Mars: 3389.5,
  Jupiter: 69911, Saturn: 58232, Uranus: 25362, Neptune: 24622, Pluto: 1188.3 };
const targetMetrics = computed(() => {
  const object = pickedObject.value;
  const position = targetPosition.value;
  if (!object || !position) return [];
  if (!earthObserver.value) return [
    ["고도", `${position.altitude.toFixed(1)}°`, "이 관측지의 지평선에서 위아래로 재는 각도입니다."],
    ["방위각", `${position.azimuth.toFixed(1)}°`, "북쪽 0°부터 동쪽으로 재는 각도입니다."],
    ["각지름", position.angularDiameter == null ? "—" : `${(position.angularDiameter * 60).toFixed(2)}′`, "천구 모델의 천체 반경과 거리에서 계산합니다."],
  ];
  if (!site.value) return [];
  const engine = object.engine;
  const magnitude = engine === "Sun" ? -26.74 : engine
    ? Illumination(engine, site.value.date).mag : skyBodyInfo(object.skyId)?.magnitude ?? object.magnitude;
  const angle = engine && radiiKm[engine] && position.distanceAu
    ? (2 * Math.atan(radiiKm[engine] / (position.distanceAu * 149597870.7))) * 10800 / Math.PI : null;
  const transit = targetEvents.value.find(event => event.label === "남중");
  return [
    ["고도", `${position.altitude.toFixed(1)}°`, "지평선에서 위아래로 얼마나 떨어져 있는지 나타냅니다."],
    ["방위각", `${position.azimuth.toFixed(1)}°`, "북쪽을 0°로 두고 동쪽으로 재는 각도입니다."],
    ["적경", `${position.ra.toFixed(2)} h`, "관측일 기준 하늘의 경도에 해당합니다."],
    ["적위", `${position.dec.toFixed(2)}°`, "관측일 기준 하늘의 위도에 해당합니다."],
    ["겉보기등급", Number.isFinite(magnitude) ? magnitude.toFixed(1) : "—", "지구에서 보이는 밝기입니다. 숫자가 작을수록 밝습니다."],
    ["각지름", angle ? `${angle.toFixed(2)}′` : "—", "하늘에서 보이는 천체 지름입니다. 단위는 각분입니다."],
    ["남중 시각", transit ? minuteLabel(transit.minute) : "—", "이날 천체가 가장 높게 보이는 추정 시각입니다."],
  ].filter(([, value]) => value !== "—");
});

function minuteLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

function chooseMinute(minute, eventLabel) {
  stopPlaying();
  minutesOfDay.value = minute;
  const object = pickedObject.value;
  if (!object || !site.value) {
    if (eventLabel) message.value = eventLabel;
    return;
  }
  const located = locateSkyObject(object, {
    date: currentDate(),
    latitude: site.value.latitude,
    longitude: site.value.longitude,
    elevation: site.value.elevation,
  });
  if (located) aimAtlas({ azimuth: located.azimuth, altitude: located.altitude });
  message.value = eventLabel
    ? `${object.ko} · ${eventLabel} ${minuteLabel(minute)}`
    : `${object.ko} · ${minuteLabel(minute)}`;
}

function shiftObservationDay(days) {
  const at = currentDate();
  if (Number.isNaN(at.getTime())) return;
  stopPlaying();
  playSound("rewind");
  // 지구가 아닌 관측지는 현지 하루 단위로 넘긴다
  const next = new Date(at.getTime() + days * (localDay.value?.dayMs ?? 86400000));
  time.value = seoulInput(next);
  pushView(next);
}

function chooseNow() {
  playSound("rewind");
  stopPlaying();
  const now = new Date();
  time.value = seoulInput(now);
  pushView(now);
}

function showPickedInCodex() {
  window.dispatchEvent(new CustomEvent("atlas:open-codex", {
    detail: { id: pickedRecordId.value, title: pickInfo.value?.title },
  }));
}

function showPickedInUniverse() {
  const object = pickedObject.value;
  if (!object) return;
  stopPlaying();
  if (object.en && universeCatalog.has(`sol:${object.en}`)) {
    store.universe.focusRequest = { id: `sol:${object.en}`, showCallout: true, afterModeReturn: true };
    showSolar();
    return;
  }
  if (pickedRecordId.value && universeCatalog.has(pickedRecordId.value)) {
    store.universe.focusRequest = { id: pickedRecordId.value, afterModeReturn: true };
    showSolar();
  }
}

function rememberCurrentSite() {
  if (!coordinates.value) return;
  try {
    playSound("save");
    storedSites.value = saveObservationSite({
      body: observerBody.value,
      name: placeName.value || `${coordinates.value.lat.toFixed(2)}°, ${coordinates.value.lon.toFixed(2)}°`,
      latitude: coordinates.value.lat,
      longitude: coordinates.value.lon,
      elevation: Number(elevation.value) || 0,
    });
    clearTimeout(siteSavedTimer);
    siteSavedNotice.value = true;
    siteSavedTimer = setTimeout(() => { siteSavedNotice.value = false; }, 3000);
  } catch {
    message.value = "이 브라우저에 관측지를 저장하지 못했습니다.";
  }
}

function forgetSavedSite(name) {
  try {
    playSound("danger");
    storedSites.value = removeObservationSite(name, observerBody.value);
  } catch {
    placeFeedback.value = "저장 관측지를 삭제하지 못했습니다.";
  }
}

function switchObserverBody(body) {
  if (observerBody.value === body.id) return;
  openSurfacePlanetarium(body.name, null);
}

function formatDistance(au) {
  if (!Number.isFinite(au)) return "";
  if (au < 0.01) return `${(au * 149597870.7).toLocaleString("ko-KR", { maximumFractionDigits: 0 })} km`;
  return `${au.toLocaleString("ko-KR", { maximumFractionDigits: au < 10 ? 2 : 1 })} AU`;
}

// 천구에서 고른 소천체(Horizons)의 거리·밝기. 거리는 받아 온 표의 첫 시각 기준이다.
function skyBodyDetail(id) {
  const info = skyBodyInfo(id);
  if (!info) return "";
  const parts = [];
  if (info.distanceAu != null) parts.push(`지구와의 거리 약 ${formatDistance(info.distanceAu)}`);
  parts.push(info.magnitude != null ? `겉보기 등급 약 ${info.magnitude.toFixed(1)}` : "밝기 정보 없음");
  return `${parts.join(" · ")} (JPL Horizons)`;
}

const pickInfo = computed(() => {
  if (!pick.value) return null;
  const id = pick.value.name.toLowerCase();
  const key = id ? id[0].toUpperCase() + id.slice(1) : "";
  const entry = pick.value.kind === "body" ? OBSERVATION_TARGETS[key] : null;
  const surface = pick.value.kind === "body" && surfaceObservers.has(id);
  const names = { ...TARGET_NAMES_KO, sun: "태양", earth: "지구" };
  const detail = pick.value.sky && earthObserver.value ? skyBodyDetail(pick.value.name) : "";
  return {
    title: pick.value.label || (pick.value.kind === "body" && (names[id] || key)) || pick.value.name,
    key,
    supported: Boolean(entry?.supported),
    surface,
    detail,
  };
});

function observePicked() {
  const key = pickInfo.value?.key;

  pick.value = null;
  stopPlaying();
  if (!key) return;
  openSurfacePlanetarium(key, null);
}

async function playPlanSpan() {
  const endValue = plan.value?.end;
  const start = plan.value?.start ? new Date(plan.value.start) : null;
  const end = endValue ? new Date(endValue) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    message.value = "재생할 관측 계획 구간이 없습니다.";
    return;
  }
  stopPlaying();
  await jumpToPlanTime(start);
  if (disposed || !earthObserver.value || plan.value?.end !== endValue) return;
  const spanMs = end.getTime() - start.getTime();
  const factor = Math.min(86400, Math.max(60, spanMs / 12000));
  planReplayEnd = end.getTime();
  stepIndex.value = SKY_SPEEDS.findIndex((item) => item.factor >= factor);
  message.value = "관측 계획 구간을 재생 중입니다.";
}

function dismissPick(event) {
  if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
  clearSkySelection();
}

// 시각은 이 화면 안에서만 바뀐다. 계획 시각에서 멈춘 채 화면을 떠나면, 다음에 일반으로 들어올 때는 다시 현재 시각에서 시작한다.
async function jumpToPlanTime(target) {
  const start = new Date();
  ignoreTimeUntil = Infinity;
  time.value = seoulInput(start);
  pushView(start);
  const arrived = await runClockJump({
    from: start.getTime(),
    to: target.getTime(),
    onFrame(at) {
      time.value = seoulInput(at);
      pushView(at);
    },
  });
  ignoreTimeUntil = performance.now() + 600;
  if (!arrived) return;
  time.value = seoulInput(target);
  pushView(target);
  ensureSkyBodies(target.getTime());
  await applySky(true, undefined, target);
}

function resolveTrackingPosition(timeMs) {
  const object = pickedObject.value ?? selectedConstellation.value?.center;
  if (!object) {
    return pick.value ? locateFromSurface({ id: pick.value.name }) : null;
  }
  const native = locateFromSurface(object);
  if (native) return native;
  if (!site.value) return null;
  const date = Number.isFinite(timeMs) ? new Date(timeMs) : site.value.date;
  return locateSkyObject(object, { ...site.value, date });
}

onMounted(async () => {
  setAtlasZoomTarget(resolveTrackingPosition, () => atlasObjectWorldPosition(pickedObject.value, pick.value));
  timelineResize = new ResizeObserver(([entry]) => {
    timelineHeight.value = Math.ceil(entry.target.offsetHeight);
    timelineTop.value = entry.target.getBoundingClientRect().top;
  });
  timelineResize.observe(timelineRoot.value);
  cancelAtlasHide();
  window.addEventListener("keydown", dismissPick);
  document.addEventListener("pointerlockchange", syncDayPointerLock);
  setAtlasClock(0);
  fillFromPlan(plan.value);
  const hasPlanLocation = Boolean(coordinates.value) && hasCoordinates(plan.value);
  stopGaze = onAtlasGaze((value) => { gaze.value = value; gazeReady = true; });
  stopTime = onAtlasTime(({ timeMs }) => {
    // 시각을 받은 다음 프레임에 천체가 옮겨 가 있다
    requestAnimationFrame(() => requestAnimationFrame(() => { surfaceTick.value++; }));
    if (performance.now() < ignoreTimeUntil) return;
    if (planReplayEnd !== null && timeMs >= planReplayEnd) {
      const end = new Date(planReplayEnd);
      stopPlaying();
      time.value = seoulInput(end);
      pushView(end);
      message.value = "관측 계획 재생이 끝났습니다.";
      return;
    }
    simNow.value = timeMs;
    ensureSkyBodies(timeMs);
    const now = performance.now();
    // 폼의 시각(분 단위)과 그에 딸린 계산은 흐르는 동안 초당 한 번만 고친다.
    if (stepIndex.value === 0 || now - lastTimeSync > 1000) {
      lastTimeSync = now;
      time.value = seoulInput(new Date(timeMs));
    }
  });
  fovPoll = requestAnimationFrame(pollFieldOfView);
  stopPick = onAtlasPick(({ pick: value, x, y }) => {
    if (!value) {
      clearSkySelection();
      return;
    }
    if (value.kind === "asterism") {
      selectConstellation(value.name, value.label || value.name);
      return;
    }
    selectedConstellation.value = null;
    const objects = earthObserver.value ? [...SKY_OBJECTS, ...skyBodyState.objects] : observerTargets.value;
    const object = objects.find(entry =>
      [entry.en, entry.ko, entry.id, entry.skyId].some(key => key?.toLowerCase() === value.name.toLowerCase()))
      ?? engineBodyTarget(value);
    pick.value = { ...value, x, y, object };
    syncChatContext(pick.value);
    if (object) {
      const located = earthObserver.value ? (site.value && locateSkyObject(object, site.value)) : locateFromSurface(object);
      if (located) aimAtlas({ azimuth: located.azimuth, altitude: located.altitude });
    }
  });
  const startingLocation = effectiveLocation();
  if (!hasPlanLocation) nowAt(earthObserver.value ? startingLocation : { latitude: 0, longitude: 0 });
  const target = planPreviewTime(plan.value);
  const shared = plan.value?.sharedSky;
  applySharedSkyDisplay(shared);
  const clockJump = !shared && hasPlanLocation && viewTransition.from === "planner" &&
    target && !reducedMotion();
  const entryGaze = { azimuth: gaze.value.azimuth, altitude: gaze.value.altitude };
  // setAtlasView는 applySky의 첫 await 전에 동기 반영된다. Horizons는 막지 않고, 천구·연출을 먼저 연다.
  if (clockJump) {
    const skyWork = applySky(false, entryGaze);
    if (disposed) return;
    showAtlas(true);
    startSkyBodies(currentDate().getTime());
    groundChromeReady.value = true;
    const entry = playGroundEntry({ from: viewTransition.from, root: root.value });
  coverUniverseAfter(entry);
    await Promise.all([jumpToPlanTime(target), entry, skyWork]);
    return;
  }
  if (hasPlanLocation && target) time.value = seoulInput(target);
  const skyWork = applySky(hasPlanLocation && !shared, shared ? { azimuth: shared.azimuth, altitude: shared.altitude } : entryGaze, hasPlanLocation && target ? target : currentDate());
  if (shared) aimAtlas({ azimuth: shared.azimuth, altitude: shared.altitude, fov: shared.fov, instant: true });
  if (disposed) return;
  showAtlas(true);
  startSkyBodies(currentDate().getTime());
  groundChromeReady.value = true;
  const entry = playGroundEntry({ from: viewTransition.from, root: root.value });
  coverUniverseAfter(entry);
  if (hasPlanLocation) {
    await Promise.all([entry, skyWork]);
    return;
  }
  if (!earthObserver.value || !startingLocation.isDefault) {
    await Promise.all([entry, skyWork]);
    return;
  }

  const initialRequest = skyRequest;
  await Promise.all([entry, requestUserLocation(), skyWork]);
  if (disposed || skyRequest !== initialRequest) return;
  const location = effectiveLocation();
  if (location.latitude === startingLocation.latitude && location.longitude === startingLocation.longitude) return;
  if (Number(latitude.value) !== startingLocation.latitude || Number(longitude.value) !== startingLocation.longitude) return;
  latitude.value = String(location.latitude);
  longitude.value = String(location.longitude);
  // 시선은 iframe이 보고한 값을 쓰고, 아직이면 생략해 applyView가 현재 시선을 유지하게 한다.
  await applySky(false, gazeReady ? gaze.value : undefined);
});

watch(plan, (value, previous) => {
  applySharedSkyDisplay(value?.sharedSky);
  if (!value) return;
  const changedBody = (previous?.observerBody || "earth") !== (value.observerBody || "earth");
  if (changedBody) {
    surfaceLanded.value = null;
    cancelGroundEntry();
    clearSkySelection();
    stopPlaying();
    message.value = "";
    const location = value.observerBody && value.observerBody !== "earth"
      ? { latitude: 0, longitude: 0 } : effectiveLocation();
    latitude.value = String(location.latitude);
    longitude.value = String(location.longitude);
    elevation.value = "0";
    placeName.value = "";
  }
  fillFromPlan(value);
  const target = planPreviewTime(value);
  if (target) time.value = seoulInput(target);
  const shared = value.sharedSky;
  if (shared) {
    stopPlaying();
    clearSkySelection();
  }
  applySky(!shared && earthObserver.value && Boolean(value.targetId),
    shared ? { azimuth: shared.azimuth, altitude: shared.altitude } : undefined, target ?? currentDate());
  if (shared) aimAtlas({ azimuth: shared.azimuth, altitude: shared.altitude, fov: shared.fov, instant: true });
});

onBeforeUnmount(() => {
  restorePersonalSkyDisplay();
  setAtlasCaptureSubject(null);
  clearTimeout(siteSavedTimer);
  clearTimeout(tardisTimer);
  clearTimeout(tardisOpeningTimer);
  clearTimeout(tardisReturnTimer);
  setAtlasZoomTarget(null);
  timelineResize?.disconnect();
  cancelAnimationFrame(conditionsOpenFrame);
  clearTimeout(conditionsGlobeTimer);
  clearTimeout(conditionsCloseTimer);
  disposed = true;
  skyRequest += 1;
  cancelAnimationFrame(fovPoll);
  clearTimeout(fovHudTimer);
  endDayDrag();
  document.removeEventListener("pointerlockchange", syncDayPointerLock);
  if (hoverFrame !== null) cancelAnimationFrame(hoverFrame);
  setAtlasConstellationStyle(-12, null);
  window.removeEventListener("keydown", dismissPick);
  cancelGroundEntry();
  setAtlasClock(0);
  stopTime?.();
  stopGaze?.();
  stopPick?.();
  stopSkyBodies();
  // 태양계로 가면 올라가는 연출이, 플래너로 가면 플래너가 열리는 연출이 끝날 때까지 하늘을 남겨 둔다.
  hideAtlasAfter(groundLeaveMs(viewTransition));
});
onBeforeUnmount(registerModeDiagnostics("ground", () => ({ "관찰 대상": pickedObject.value?.id, "관측 시각": clockText.value, "재생 속도": speedText.value })));
</script>

<template>
  <section ref="root" class="ground-view"
    :class="{ 'sky-chrome-ready': groundChromeReady }"
    :style="{
      '--chrome-alpha': chromeTone.alpha,
      '--chrome-contrast': chromeTone.contrast,
    }"
    aria-label="지상 천구">
    <Transition name="horizontal-grid">
      <HorizontalSkyGrid v-if="skyGridMode.value === 'horizontal'" :gaze="gaze" />
    </Transition>
    <SkyPicker :key="observerBody" :site="site" :objects="earthObserver ? null : observerTargets"
      :locate="earthObserver ? null : locateFromSurface" @aim="aimAt" />
    <div v-for="glow in constellationGlows" :key="glow.hip" class="constellation-star-glow"
         :style="{ opacity: glow.opacity, transform: `translate(${glow.x}px, ${glow.y}px)` }"
         aria-hidden="true"></div>
    <button v-if="tardis" type="button" class="tardis" :class="{ 'tardis-ready': tardis.ready }"
      :style="{ left: `${tardis.x}%` }" :disabled="tardis.opening" aria-label="지평선 위의 파란 부스" @click="enterTardis">
      <TardisModel :model-url="tardisEgg.model" :opening="tardis.opening" @ready="tardis.ready = true" /><i aria-hidden="true" />
    </button>
    <div v-if="tardisTrip" class="tardis-trip" role="status">◆ 타디스 · {{ tardisTrip }}</div>
    <div class="ground-right-rail">
      <SkyControls v-model="stepIndex" />
      <Transition name="constellation-list" mode="out-in">
        <aside v-if="selectedConstellation" :key="selectedConstellation.name" class="constellation-members"
               :style="{ '--list-enter-time': `${240 + selectedConstellation.members.length * 38}ms` }"
               aria-labelledby="constellation-members-title"
               @pointerdown.stop @click.stop @wheel.stop>
          <header>
            <div class="constellation-heading">
              <button type="button" id="constellation-members-title" class="constellation-refocus"
                :title="preferences.tooltips ? '이 별자리로 다시 줌·포커스' : undefined"
                @click="refocusConstellation">{{ selectedConstellation.label }}</button>
              <p>별 이름을 클릭해 은하에서 탐색</p>
              <img v-if="constellationArtEntry && !artPreviewBroken"
                class="constellation-art-preview"
                :src="`/constellation-art/${constellationArtEntry.file}`"
                :alt="`${selectedConstellation.label} 삽화`"
                @error="artPreviewBroken = true" />
            </div>
            <button type="button" aria-label="구성 천체 목록 닫기" @click="selectedConstellation = null">×</button>
          </header>
          <ul>
            <li v-for="(member, index) in selectedConstellation.members" :key="member.hip"
                :style="{ '--member-order': index + 1 }">
              <button type="button" :aria-label="`${member.label} ${member.secondary} · ${member.identifier}`"
                      @click="exploreConstellationMember(member)"
                      @pointerenter="highlightConstellationStar(member)" @pointerleave="clearConstellationHighlight(member)"
                      @focus="highlightConstellationStar(member)" @blur="clearConstellationHighlight(member)">
                <span v-if="member.bayer" class="bayer-badge"
                      :style="{ '--bayer-hue': 28 + member.bayer.order * 12 }">
                  {{ member.bayer.symbol }}{{ member.bayer.suffix }} · {{ member.bayer.korean }}성
                </span>
                <span class="constellation-member-name">
                  <span>{{ member.label }}</span><small v-if="member.label !== member.secondary">{{ member.secondary }}</small>
                </span>
              </button>
            </li>
          </ul>
        </aside>
      </Transition>
    </div>
    <div v-if="pickInfo && calloutBox" class="sky-callout" aria-label="선택한 천체 상세 정보">
      <svg v-if="calloutAnchor" class="callout-leader" aria-hidden="true">
        <circle :cx="calloutBox.anchorX" :cy="calloutBox.anchorY" :r="CALLOUT_RING" />
        <path :d="`M ${leaderStart.x} ${leaderStart.y} L ${calloutBox.elbowX} ${calloutBox.elbowY}`" />
      </svg>
      <aside ref="calloutCard" class="pick-card callout-card" :style="{ left: `${calloutBox.left}px`, top: `${calloutBox.top}px`, width: `${calloutBox.width}px` }"
        :aria-label="`${pickInfo.title} 관측 정보`" @pointerdown.stop @click.stop @wheel.stop>
        <header class="callout-grip" :class="{ dragging: calloutDrag }"
          @pointerdown="startCalloutDrag" @pointermove="moveCalloutDrag" @lostpointercapture="endCalloutDrag">
          <strong>{{ pickInfo.title }}</strong>
          <ObjectRecordButton :object-id="pickedRecordId" :label="pickInfo.title" />
          <button type="button" aria-label="천체 카드 닫기" @click="clearSkySelection">×</button>
        </header>
        <p v-if="targetPosition" class="target-direction">
          {{ directionName(targetPosition.azimuth) }} · 고도 {{ targetPosition.altitude.toFixed(1) }}°
          · {{ targetPosition.altitude >= 0 ? "지평선 위" : "지평선 아래" }}
        </p>
        <details v-if="targetMetrics.length" open>
          <summary>좌표와 관측 정보</summary>
          <dl>
            <template v-for="[label, value, help] in targetMetrics" :key="label">
              <dt :title="preferences.tooltips ? help : undefined" :tabindex="preferences.tooltips ? 0 : undefined"
                :aria-label="preferences.tooltips ? `${label}. ${help}` : undefined">{{ label }}</dt><dd>{{ value }}</dd>
            </template>
          </dl>
        </details>
        <p v-if="pickInfo.detail" class="detail">{{ pickInfo.detail }}</p>
        <div class="target-actions">
          <button v-if="pickedRecordId" type="button" @click="showPickedInCodex">도감에서 보기</button>
          <button v-if="pickedRecordId && universeCatalog.has(pickedRecordId)" type="button"
            @click="showPickedInUniverse">유니버스에서 보기</button>
          <button v-if="pickInfo.surface" type="button" class="primary" @click="observePicked">표면에서 관측</button>
          <button v-if="pickInfo.supported" type="button" @click="openPlannerFor(pickInfo.key)">플래너에서 보기</button>
        </div>
      </aside>
    </div>
    <div class="ground-panel-layout" :style="{ '--timeline-height': `${timelineHeight}px` }" @pointerdown.stop @click.stop @wheel.stop>
      <aside class="ground-panel" aria-label="관측 조건" @pointerdown.stop @click.stop @wheel.stop @scroll="hideTwilightTip">
        <button v-if="sharedDisplayActive" type="button" class="community-action" @click="restorePersonalSkyDisplay">내 하늘 표시 설정으로 돌아가기</button>
        <div class="ground-clock">
          <div class="ground-date">
            <span>{{ panelDate }}</span>
            <span class="clock-status" :data-running="stepIndex > 0">
              <span aria-hidden="true">{{ stepIndex > 0 ? '▶' : '⏸' }}</span>
              <span v-if="stepIndex > 0">{{ speedText }}</span>
              <span v-else class="clock-status-label">{{ speedText }}</span>
            </span>
          </div>
          <strong role="timer" aria-label="천구 시뮬레이션 시각">{{ panelTime }}</strong>
          <div v-if="sun" class="sun-row">
            <span class="sun" :data-phase="sun.phase.key"><span aria-hidden="true">{{ sun.phase.key === 'night' ? '☾' : sun.phase.key === 'day' ? '☀' : '◒' }}</span> {{ sun.phase.label }}</span>
            <!-- 박명 단계에서만: 낯선 용어라 물음표에 올리면 세 단계 풀이를 보여 준다. -->
            <span v-if="preferences.tooltips && TWILIGHT_HELP.some((item) => item.key === sun.phase.key)" class="help">
              <button type="button" class="help-mark" aria-label="박명 설명" aria-describedby="twilight-help"
                @pointerenter="showTwilightTip" @pointerleave="hideTwilightTip"
                @focus="showTwilightTip" @blur="hideTwilightTip" @keydown.esc.stop="hideTwilightTip">?</button>
              <Teleport to="body">
                <span v-if="twilightPosition" id="twilight-help" ref="twilightTip" class="help-tip"
                  role="tooltip" :style="twilightPosition">
                <span v-for="item in TWILIGHT_HELP" :key="item.key" class="help-item" :class="{ current: item.key === sun.phase.key }">
                  <strong>{{ item.title }}</strong>{{ item.text }}
                </span>
                  <span class="help-note">{{ TWILIGHT_HELP_NOTE }}</span>
                </span>
              </Teleport>
            </span>
            <span class="sun-altitude">태양의 고도 {{ sun.altitude.toFixed(1) }}°</span>
          </div>
        </div>
        <div class="ground-title">
          <button ref="observerToggle" type="button" class="observer-toggle" :aria-expanded="observerPanelOpen"
            aria-controls="ground-observer-panel" @click="observerPanelOpen = !observerPanelOpen">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>
            <span><strong>{{ placeName || observerLabel }}</strong><small v-if="coordinateText">{{ coordinateText }}</small></span>
            <svg class="observer-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>
          </button>
          <span>방위 {{ gaze.azimuth.toFixed(1) }}° · 고도 {{ gaze.altitude.toFixed(1) }}°</span>
        </div>
        <p v-if="message && !loading" class="ground-feedback" role="status">{{ message }}</p>
        <div class="ground-nav">
          <button ref="conditionsTrigger" type="button" aria-haspopup="dialog"
            :title="preferences.tooltips ? '세계 지구본에서 관측 위치·고도·시각을 고릅니다' : undefined"
            @click="openConditions"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/><path d="M8 3v6m8 0v6m-6 0v6"/></svg><span>관측 조건 수정</span></button>
          <button v-if="earthObserver" type="button" :title="preferences.tooltips ? '현재 위치와 지금 시각으로 봅니다' : undefined"
            @click="useMyLocationNow()"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></svg><span>내 위치 · 시간</span></button>
          <button type="button" :disabled="!coordinates"
            :title="preferences.tooltips ? '현재 좌표를 즐겨찾기에 저장' : undefined"
            @click="rememberCurrentSite"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 20V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v14l-6-4z"/></svg><span>관측지 저장</span></button>
        </div>
      </aside>
      <aside v-show="observerPanelOpen" id="ground-observer-panel" ref="observerPanel" class="ground-observer-panel" aria-label="관측 천체 선택">
        <strong>관측 천체</strong>
        <div v-for="group in surfaceObserverGroups" :key="group.label" class="observer-group" role="group" :aria-label="group.label">
          <small>{{ group.label }}</small>
          <div class="observer-chips">
            <button v-for="body in group.bodies" :key="body.id" type="button"
              :aria-pressed="observerBody === body.id"
              :class="{ 'is-active': observerBody === body.id }"
              @click="switchObserverBody(body)">{{ body.label }}</button>
          </div>
        </div>
        <p v-if="weatherHint" class="weather-hint" role="status">날씨 힌트 · {{ weatherHint }}</p>
        <p v-if="!earthObserver" class="weather-hint">표면 천구 시뮬레이션 · 좌표는 궤도 모델 기준</p>
      </aside>
    </div>
    <Transition name="site-toast">
      <div v-if="siteSavedNotice" class="site-save-toast" role="status">관측지를 저장했습니다</div>
    </Transition>
    <div v-if="fovHud" class="fov-hud" aria-live="polite">{{ fovHud }}</div>
    <aside ref="timelineRoot" class="observation-timeline" aria-label="하루 타임라인">
      <header :class="{ 'local-day': localDay }">
        <!-- 가운데 칸(현지 시각·날짜)이 상자 한가운데 오도록 양옆 칸 너비를 같게 둔다 -->
        <div class="header-side start">
          <button type="button" :aria-label="localDay ? '이전 현지 하루' : '전날'" @click="shiftObservationDay(-1)">‹</button>
          <small v-if="localDay" class="local-name">{{ localDayInfo?.label }} 현지시</small>
        </div>
        <strong v-if="localDay" class="local-time" aria-live="off">{{ localClockText }}</strong>
        <strong v-else class="header-day">{{ observationDay }} <span>KST</span></strong>
        <div class="header-side end">
          <small v-if="localDay" class="day-length">{{ localDayInfo?.dayName }} = {{ formatDayLength(localDay.dayMs) }}</small>
          <span class="header-actions">
            <button type="button" :aria-label="localDay ? '다음 현지 하루' : '다음 날'" @click="shiftObservationDay(1)">›</button>
            <button type="button" :title="preferences.tooltips ? '현재 시각으로 점프' : undefined" @click="chooseNow">지금</button>
            <button v-if="plan?.start && plan?.end" type="button" class="plan-play"
              :title="preferences.tooltips ? '아스테리아 관측 계획 구간을 재생합니다' : undefined"
              @click="playPlanSpan">계획 재생</button>
          </span>
        </div>
      </header>
      <p v-if="localDay" class="kst-compare" title="비교용 한국 표준시">{{ kstCompareText }} <b>KST</b></p>
      <label class="slider">
        <input ref="daySlider" v-model.number="minutesOfDay" type="range" min="0"
               :max="LAST_DAY_STEP" :step="DAY_SLIDER_STEP" aria-label="하루 중 시각" @input="stopPlaying()"
               :aria-valuetext="minuteLabel(minutesOfDay)" :style="{ background: dayGradient }"
               @pointerdown="startDayDrag" @pointermove="moveDayDrag" @pointerup="endDayDrag"
               @pointercancel="endDayDrag" />
      </label>
      <div v-if="targetEvents.length" class="timeline-markers" aria-hidden="true">
        <i v-for="event in targetEvents" :key="`${event.label}-${event.minute}`"
          :style="{ left: `${event.minute / MINUTES_PER_DAY * 100}%` }"></i>
      </div>
      <div v-if="localBands.eclipses.length" class="timeline-eclipses" aria-hidden="true">
        <i v-for="band in localBands.eclipses" :key="band.start"
          :style="{ left: `${band.start * 100}%`, width: `${Math.max(0.4, (band.end - band.start) * 100)}%` }"></i>
      </div>
      <div class="timeline-ticks" aria-hidden="true"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
      <div v-if="localParent" class="timeline-parent">
        <template v-if="localParent.visible">
          <span class="parent-label">{{ localDayInfo?.parent?.label }} 위상</span>
          <div class="parent-phases" aria-hidden="true">
            <svg v-for="phase in localParent.phases" :key="phase.at" viewBox="0 0 12 12" width="12" height="12"
              :style="{ left: `${phase.at * 100}%` }">
              <circle cx="6" cy="6" r="5.5" class="phase-dark" />
              <path :d="phaseLitPath(phase.fraction, phase.waxing)" class="phase-lit" />
            </svg>
          </div>
        </template>
        <span v-else class="parent-label">이 경도에서는 {{ localDayInfo?.parent?.label }}이(가) 지평선 아래에 있어 보이지 않습니다</span>
        <span v-if="localBands.eclipses.length" class="eclipse-legend"><i></i>{{ localDayInfo?.parent?.label }} 식</span>
      </div>
      <div v-if="targetEvents.length" class="timeline-events">
        <button v-for="event in targetEvents" :key="`${event.label}-${event.minute}`" type="button"
          @click="chooseMinute(event.minute, event.label)">
          {{ event.label }} {{ minuteLabel(event.minute) }}
        </button>
      </div>
    </aside>
    <Teleport to="body">
      <dialog ref="conditionsDialog" class="observation-modal atlas-modal" :class="{ revealed: conditionsRevealed }"
        aria-labelledby="observation-conditions-title" aria-modal="true"
        @close="closeConditions" @cancel.prevent="requestCloseConditions" @click.self="requestCloseConditions">
        <form v-if="draft" class="observation-form" @submit.prevent="applyConditions">
          <header>
            <h2 id="observation-conditions-title">관측 조건</h2>
            <button type="button" aria-label="관측 조건 닫기" @click="requestCloseConditions">×</button>
          </header>
          <div class="observation-modal-content">
            <ObservationGlobe v-if="conditionsGlobeMounted" :key="observerBody" ref="observationGlobe" :body="observerBody" :latitude="draft.latitude" :longitude="draft.longitude" @select="pickMapPoint" />
            <div v-else class="globe-placeholder" aria-hidden="true"></div>
            <div class="observation-fields">
              <label v-if="earthObserver">도시 검색<input v-model="draft.query" type="search" placeholder="예: 서울" @keydown.enter.prevent="searchPlace" /></label>
              <button v-if="earthObserver" type="button" :disabled="placeSearching" @click="searchPlace">{{ placeSearching ? "찾는 중…" : "도시 찾기" }}</button>
              <ul v-if="places.length > 1" class="places">
                <li v-for="place in places" :key="place.place_id ?? place.name"><button type="button" @click="choosePlace(place)">{{ place.name }}</button></li>
              </ul>
              <div v-if="earthObserver" class="preset-row" aria-label="주요 도시 프리셋">
                <button v-for="preset in LOCATION_PRESETS" :key="preset[0]" type="button" @click="applyLocationPreset(preset)">{{ preset[0] }}</button>
              </div>
              <section v-if="savedSites.length" class="modal-saved-sites" aria-label="저장한 관측지">
                <strong>저장한 관측지</strong>
                <div class="preset-row">
                  <div v-for="site in savedSites" :key="site.name" class="modal-saved-site">
                    <button type="button" @click="applySavedSiteToDraft(site)">{{ site.name }}</button>
                    <button type="button" :aria-label="site.name + ' 삭제'" @click="forgetSavedSite(site.name)">×</button>
                  </div>
                </div>
              </section>
              <p v-if="draft.name" class="selected-place">{{ draft.name }}</p>
              <div class="coordinate-fields">
                <label title="지구본의 주황 고리로도 조정할 수 있습니다">위도 (°)<input v-model="draft.latitude" inputmode="decimal" @input="draft.name = ''" /></label>
                <label title="지구본의 파란 고리로도 조정할 수 있습니다">경도 (°)<input v-model="draft.longitude" inputmode="decimal" @input="draft.name = ''" /></label>
              </div>
              <div class="elevation-control">
                <div class="elevation-head">
                  <strong>관측 고도</strong>
                  <span>{{ Number(draft.elevation || 0).toLocaleString("ko-KR") }} m</span>
                </div>
                <input v-model="draft.elevation" type="range" :min="ELEVATION_MIN" :max="ELEVATION_MAX" step="10"
                  aria-label="관측 고도 미터" />
                <small>{{ elevationLabel(draft.elevation) }}</small>
              </div>
              <div class="draft-time" aria-label="관측 시각 한국 표준시">
                <div class="draft-time-day">
                  <button type="button" aria-label="전날" @click="shiftDraftDay(-1)">‹</button>
                  <input :value="draftDay()" type="date" aria-label="관측 날짜" @input="setDraftDay($event.target.value)" />
                  <button type="button" aria-label="다음 날" @click="shiftDraftDay(1)">›</button>
                  <button type="button" @click="chooseDraftNow">지금</button>
                </div>
                <label class="draft-time-slider">
                  <span>시각 · {{ minuteLabel(draftMinute()) }}</span>
                  <input type="range" min="0" :max="LAST_DAY_STEP" :step="DAY_SLIDER_STEP"
                    :value="draftMinute()" aria-label="관측 시각"
                    :style="{ background: draftDayGradient }"
                    @input="setDraftMinute($event.target.value)" />
                </label>
                <div class="timeline-ticks" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
              </div>
              <p v-if="placeFeedback" class="ground-feedback" role="status">{{ placeFeedback }}</p>
            </div>
          </div>
          <footer>
            <button type="submit" class="apply-conditions">이 위치와 시각으로 보기</button>
          </footer>
        </form>
      </dialog>
    </Teleport>
    <div class="sky-space" aria-hidden="true"></div>
  </section>
</template>

<style scoped>
/* 천구(천구 엔진 iframe)가 화면 전체 뒤에 깔리고, 이 화면은 조작부만 그 위에 얹는다.
   탐색(SkyPicker)과 속도·표시(SkyControls)는 태양계 화면과 같은 위치·디자인이다. */
.ground-view {
  --chrome-alpha: 0.35; --chrome-contrast: 1;
  position: fixed; inset: 0; z-index: 80; display: flex; flex-direction: column; color: #e7e9f2; pointer-events: none;
}
.horizontal-grid-enter-active,
.horizontal-grid-leave-active { transition: opacity 240ms ease-in-out; }
.horizontal-grid-enter-from,
.horizontal-grid-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .horizontal-grid-enter-active,
  .horizontal-grid-leave-active { transition: none; }
}
/* 천구·진입 연출 전에는 관측 UI를 숨긴다(유니버스 위에만 떠 보이는 어색함 방지). */
.ground-view :deep(.body-navigation),
.ground-view .ground-panel-layout,
.ground-view .observation-timeline,
.ground-view .ground-right-rail {
  opacity: 0;
  pointer-events: none !important;
  transition: opacity 280ms ease;
}
.ground-view.sky-chrome-ready :deep(.body-navigation),
.ground-view.sky-chrome-ready .ground-panel-layout,
.ground-view.sky-chrome-ready .observation-timeline,
.ground-view.sky-chrome-ready .ground-right-rail {
  opacity: 1;
}
.ground-view.sky-chrome-ready .ground-panel-layout > aside,
.ground-view.sky-chrome-ready .observation-timeline,
.ground-view.sky-chrome-ready .ground-right-rail :deep(.simulation-controls) { pointer-events: auto !important; }
.ground-view.sky-chrome-ready :deep(.body-navigation) { pointer-events: auto !important; }
@media (prefers-reduced-motion: reduce) {
  .ground-view :deep(.body-navigation),
  .ground-view .ground-panel-layout,
  .ground-view .observation-timeline,
  .ground-view .ground-right-rail { transition: none; }
}
.ground-panel-layout {
  --panel-top: 18px;
  position: fixed; top: var(--panel-top); left: 20px; z-index: 90;
  width: min(534px, calc(100vw - 40px));
  max-height: max(52px, calc(100dvh - var(--panel-top) - var(--atlas-chat-clearance, 0px) - 12px));
  display: flex; align-items: flex-start; gap: 10px;
}
.ground-panel, .ground-observer-panel {
  max-height: inherit; box-sizing: border-box; overflow: auto; align-content: start;
  display: grid; gap: 9px; padding: 13px; border: 1px solid #ffffff75; border-radius: var(--atlas-radius-l);
  background: rgba(11, 14, 22, var(--chrome-alpha)); backdrop-filter: blur(5px);
  filter: contrast(var(--chrome-contrast));
}
.ground-panel { flex: 0 0 min(320px, 100%); min-width: 0; }
.ground-observer-panel { width: 204px; min-width: 0; }
.ground-observer-panel > strong, .modal-saved-sites > strong { font-size: 13px; }
.observer-group { display: grid; gap: 4px; }
.observer-group small { color: #c5cad6; font-size: 11px; }
.observer-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.observer-chips button { padding: 4px 8px; font-size: 11px; }
.modal-saved-sites { display: grid; gap: 5px; }
.modal-saved-site { display: inline-flex; gap: 2px; }
.site-save-toast {
  position: fixed; z-index: 97; left: 50%; transform: translateX(-50%);
  bottom: max(84px, calc(var(--atlas-chat-clearance, 0px) + 16px));
  width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box;
  padding: 9px 16px; border: 1px solid #ffffff50; border-radius: var(--atlas-radius-m);
  background: var(--atlas-panel); backdrop-filter: blur(10px); color: #fff; font-size: 13px;
}
.site-toast-enter-active, .site-toast-leave-active { transition: opacity 180ms ease; }
.site-toast-enter-from, .site-toast-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .site-toast-enter-active, .site-toast-leave-active { transition: none; }
}
.observer-chips button.is-active {
  color: #ffc38f; border-color: #fd7e1466; background: #fd7e1418;
}
.weather-hint { margin: 2px 0 0; color: #9eb6d4; font-size: 11px; }
.constellation-art-preview {
  display: block; width: min(100%, 180px); margin: 6px 0 0 auto; border-radius: var(--atlas-radius-m);
  background: #0b0e16aa; object-fit: contain; max-height: 120px;
}
.ground-clock { display: grid; gap: 9px; padding: 2px 0 13px; border-bottom: 1px solid #ffffff26; }
.ground-date { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #c5cad6; font-size: 13px; }
.ground-clock > strong { font-size: 34px; line-height: 1.1; font-variant-numeric: tabular-nums; color: #fff; }
.clock-status { display: flex; gap: 5px; font-size: 11px; }
.clock-status[data-running="true"] { color: #ffc38f; }
.clock-status-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.ground-nav { display: flex; gap: 4px; padding-top: 9px; border-top: 1px solid #ffffff26; }
.ground-nav button, .ground-panel .observer-toggle { display: flex; align-items: center; gap: 5px; background: transparent; border: 1px solid transparent; }
.ground-nav button { flex: 1; justify-content: center; padding: 7px 2px; white-space: nowrap; font-size: 11px; }
.ground-nav button:hover:not(:disabled), .ground-panel .observer-toggle:hover { background: #ffffff12; }
.ground-nav svg, .observer-toggle svg { width: 17px; height: 17px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.ground-panel .observer-toggle { width: 100%; padding: 4px 0; gap: 9px; text-align: left; }
.observer-toggle > span { display: grid; flex: 1; min-width: 0; gap: 3px; }
.observer-toggle strong { color: #eef2fa; font-size: 17px; overflow-wrap: anywhere; }
.observer-toggle small { font-size: 11px; font-variant-numeric: tabular-nums; }
.fov-hud {
  position: fixed; left: 50%; top: 46%; transform: translate(-50%, -50%); z-index: 96;
  padding: 6px 12px; border-radius: 999px; border: 1px solid #ffffff40;
  background: #0b0e16a8; color: #ffc38f; font-variant-numeric: tabular-nums; font-size: 14px;
  pointer-events: none; backdrop-filter: blur(6px);
}
.ground-title { display: grid; gap: 3px; }
.ground-title span, .ground-feedback, label { color: #c5cad6; font-size: 12px; }
label { display: flex; flex-direction: column; gap: 4px; }
.observation-timeline {
  position: fixed; z-index: 94; left: 50%; transform: translateX(-50%);
  bottom: var(--timeline-bottom);
  width: min(580px, calc(100vw - 24px));
  box-sizing: border-box; padding: 10px 14px; border: 1px solid #ffffff75; border-radius: var(--atlas-radius-l);
  background: rgba(11, 14, 22, calc(var(--chrome-alpha) * 0.85)); backdrop-filter: blur(5px); pointer-events: auto;
  transition: bottom 340ms cubic-bezier(.25, .1, .25, 1);
}
@media (max-width: 1260px) {
  .ground-panel-layout { max-height: max(52px, calc(100dvh - var(--panel-top) - var(--timeline-bottom) - var(--timeline-height) - 12px)); }
}
/* 아틀라스가 열려 있으면 사다리꼴 손잡이와 겹쳐 보이지 않게 넉넉히 띄운다 */
.ground-view { --timeline-bottom: max(18px, env(safe-area-inset-bottom), calc(var(--atlas-chat-clearance, 0px) + 24px)); }
@media (max-width: 700px) {
  .ground-view { --timeline-bottom: max(calc(var(--atlas-controls-bottom, 20px) + var(--atlas-control-size, 36px) + 10px), calc(var(--atlas-chat-clearance, 0px) + 24px)); }
}
@media (prefers-reduced-motion: reduce) {
  .observation-timeline { transition: none; }
}
/* 아틀라스가 열린 동안은 막대와 이동 버튼만 남긴 얇은 띠로 접는다 */
:global(.atlas-chat-open .observation-timeline) { width: min(460px, calc(100vw - 24px)); padding: 6px 12px 8px; }
:global(.atlas-chat-open .observation-timeline .kst-compare),
:global(.atlas-chat-open .observation-timeline .local-name),
:global(.atlas-chat-open .observation-timeline .day-length),
:global(.atlas-chat-open .observation-timeline .plan-play),
:global(.atlas-chat-open .observation-timeline .timeline-parent) { display: none; }
:global(.atlas-chat-open .observation-timeline header.local-day .local-time),
:global(.atlas-chat-open .observation-timeline header strong) { font-size: 14px; }
:global(.atlas-chat-open .observation-timeline header + .slider) { margin-top: 4px; }
/* 화면이 넉넉하면 채팅창을 접힌 타임라인 높이만큼 줄여 둘 다 보이게 하고,
   낮은 화면에서는 아틀라스가 주 화면이므로 열려 있는 동안 타임라인을 숨긴다 */
@media (min-height: 900px) and (min-width: 701px) {
  :global(:root:has(.ground-view .observation-timeline)) { --atlas-dock-reserve: 150px; }
}
@media (max-height: 899.98px), (max-width: 700px) {
  :global(.atlas-chat-open .ground-view .observation-timeline) { opacity: 0; visibility: hidden; pointer-events: none; }
}
.observation-timeline header {
  display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px;
}
.observation-timeline header strong { text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
.observation-timeline .header-side { display: flex; align-items: center; gap: 8px; min-width: 0; }
.observation-timeline .header-side.start { justify-content: space-between; }
.observation-timeline .header-side.end { justify-content: space-between; }
.observation-timeline .header-side.end .header-actions { display: flex; gap: 8px; margin-left: auto; }
.observation-timeline header span:not(.header-actions), .timeline-ticks { color: #bec9da; font-size: 11px; }
/* 지구가 아닌 관측지: 한 줄에 '달 현지시(작게) 21:05(크게, 한가운데) 하루 = 지구 29.5일', 그 아래 가운데에 비교용 KST */
.observation-timeline header.local-day .local-time {
  line-height: 1.05; font-size: 24px; font-weight: 700; letter-spacing: .02em; color: #ffe1c8;
}
.observation-timeline header.local-day .local-name {
  font-size: 11px; font-weight: 500; color: #ffc38f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.observation-timeline header.local-day .day-length {
  font-size: 11px; font-weight: 400; color: #9aa6bb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
/* 지구 관측지: 머리줄 바로 아래 슬라이더 */
.observation-timeline header + .slider { margin-top: 8px; }
.observation-timeline .kst-compare {
  margin: 2px 0 6px; text-align: center; color: #aeb8c9; font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.observation-timeline .kst-compare b { font-weight: 600; color: #7f8a9d; font-size: 10px; }
.timeline-eclipses { position: relative; height: 3px; margin: 2px 7px 0; }
.timeline-eclipses i { position: absolute; top: 0; height: 3px; border-radius: 2px; background: #e0607e; }
.timeline-parent { display: flex; align-items: center; gap: 8px; margin-top: 4px; color: #aeb8c9; font-size: 11px; }
.timeline-parent .parent-label { white-space: nowrap; }
.parent-phases { position: relative; flex: 1; height: 12px; margin-inline: 6px; }
.parent-phases svg { position: absolute; top: 0; transform: translateX(-50%); overflow: visible; }
.phase-dark { fill: #1b2130; stroke: #ffffff40; stroke-width: .6; }
.phase-lit { fill: #f1e3c4; }
.eclipse-legend { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.eclipse-legend i { width: 10px; height: 3px; border-radius: 2px; background: #e0607e; }
.slider input { appearance: none; width: 100%; height: 12px; box-sizing: border-box; padding: 0; margin: 0; touch-action: none; }
.slider input::-webkit-slider-thumb { appearance: none; width: 16px; height: 16px; border: 2px solid #ed9359; border-radius: 50%; background: #ffe1c8; }
.slider input::-moz-range-thumb { width: 12px; height: 12px; border: 2px solid #ed9359; border-radius: 50%; background: #ffe1c8; }
.timeline-ticks { display: flex; justify-content: space-between; padding-top: 4px; }
.timeline-markers { position: relative; height: 5px; margin-inline: 7px; }
.timeline-markers i { position: absolute; width: 1px; height: 5px; background: #ffc38f; }
.timeline-events { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
.timeline-events button { padding: 4px 7px; }
input, select { border: 1px solid #ffffff33; border-radius: var(--atlas-radius-m); background: #12141c; color: #fff; padding: 6px 8px; }
button { border: 1px solid #ffffff33; border-radius: var(--atlas-radius-m); background: #12141c; color: #fff; padding: 7px 8px; font-size: 12px; }
button:hover:enabled { color: #ffc38f; border-color: #fd7e1466; }
.observation-modal { padding: 0; color: #e7eaf2; background: var(--atlas-panel); border: 1px solid #ffffff2c; border-radius: var(--atlas-radius-l); overflow: hidden; }
.observation-modal, .observation-modal::backdrop { opacity: 0; transition: opacity 200ms ease; }
.observation-modal.revealed, .observation-modal.revealed::backdrop { opacity: 1; }
.observation-modal::backdrop { background: #03060b66; backdrop-filter: blur(15px); }
@media (prefers-reduced-motion: reduce) {
  .observation-modal, .observation-modal::backdrop { transition-duration: 90ms; }
}
.observation-form { display: grid; height: 100%; min-height: 0; grid-template-rows: auto minmax(0, 1fr) auto; }
.observation-form header, .observation-form footer { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; }
.observation-form h2 { margin: 0; font-size: 20px; }
.observation-form header button { border: 0; background: transparent; font-size: 22px; }
.observation-form footer { justify-content: center; border-top: 1px solid #ffffff19; }
.observation-form footer .apply-conditions {
  min-width: min(320px, 100%); padding: 12px 18px; border-radius: var(--atlas-radius-m); background: #eceef4; color: #141821;
  font-size: 16px; font-weight: 700; letter-spacing: 0.01em;
}
.target-actions .primary { background: #eceef4; color: #141821; }
.observation-modal-content {
  display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(260px, 1fr); align-items: stretch;
  gap: 18px; padding: 12px 16px; overflow: auto; min-height: 0;
}
.observation-fields { min-width: 0; display: grid; gap: 10px; align-content: start; }
.globe-placeholder { min-height: 220px; border: 1px solid #ffffff30; border-radius: var(--atlas-radius-m); background: #0b1220; }
.observation-fields input { width: 100%; min-width: 0; box-sizing: border-box; }
.coordinate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.selected-place { color: #ffc38f; margin: 0; }
.preset-row { display: flex; flex-wrap: wrap; gap: 6px; }
.preset-row button { padding: 5px 8px; font-size: 11px; }
.elevation-control { display: grid; gap: 6px; padding: 10px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); background: #0f141fd9; }
.elevation-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.elevation-head strong { font-size: 13px; }
.elevation-head span { color: #ffc38f; font-variant-numeric: tabular-nums; }
.elevation-control input[type="range"] {
  appearance: none; width: 100%; height: 10px; margin: 0; border: 0; border-radius: 999px;
  background: linear-gradient(90deg, #1d3a5c, #ff9c55);
}
.elevation-control input[type="range"]::-webkit-slider-thumb {
  appearance: none; width: 16px; height: 16px; border: 2px solid #ed9359; border-radius: 50%; background: #ffe1c8;
}
.elevation-control small { color: #bec9da; font-size: 11px; }
.draft-time { display: grid; gap: 6px; padding: 10px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); background: #0f141fd9; }
.draft-time-day { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 6px; align-items: center; }
.draft-time-day input[type="date"] { min-width: 0; }
.draft-time-slider { display: grid; gap: 4px; color: #ffc38f; font-size: 12px; }
.draft-time-slider input[type="range"] {
  appearance: none; width: 100%; height: 12px; margin: 0; border: 0; border-radius: 999px;
}
.draft-time-slider input[type="range"]::-webkit-slider-thumb {
  appearance: none; width: 16px; height: 16px; border: 2px solid #ed9359; border-radius: 50%; background: #ffe1c8;
}
.sun-row { display: flex; align-items: center; gap: 6px; }
.sun { color: #cdd6fb; font-size: 13px; }
.sun-altitude { margin-inline-start: auto; color: #c5cad6; font-size: 13px; font-variant-numeric: tabular-nums; }
.help { position: relative; display: inline-flex; }
.help-mark { width: 18px; height: 18px; padding: 0; border-radius: 50%; border: 1px solid #ffffff80; background: #ffffff1f; color: #fff; font-size: 11px; line-height: 1; cursor: help; }
.help-tip { position: fixed; z-index: 100; display: grid; gap: 8px; box-sizing: border-box; width: min(320px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow: auto; padding: 12px 14px; border: 1px solid #ffffff44; border-radius: var(--atlas-radius-m); background: #0b1020f5; box-shadow: 0 8px 24px #0009; font-size: 12px; line-height: 1.6; color: #c5cad6; }
.help-item strong { display: block; color: #fff; font-size: 12px; }
.help-item { opacity: 0.7; }
.help-item.current { opacity: 1; }
.help-item.current strong { color: #ffc38f; }
.help-note { padding-top: 8px; border-top: 1px solid #ffffff2e; color: #9aa3b5; }
.sun[data-phase="day"] { color: #ffd791; }
.sun[data-phase="civil"] { color: #d6baf7; }
.sun[data-phase="nautical"] { color: #c6c8ff; }
.sun[data-phase="astronomical"], .sun[data-phase="night"] { color: #bac9ef; }
.places { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.sky-space { flex: 1; min-height: 0; }
.sky-callout { position: fixed; inset: 0; z-index: 93; pointer-events: none; }
.callout-leader { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.callout-leader circle { fill: none; stroke: #ffc38f; stroke-width: 1.5; }
.callout-leader path { fill: none; stroke: #ffc38f99; stroke-width: 1.5; }
.pick-card {
  pointer-events: auto; width: min(320px, 100%); box-sizing: border-box; min-height: 0; overflow: auto;
  display: grid; gap: 8px; padding: 12px 14px; border: 1px solid #ffffff66; border-radius: var(--atlas-radius-l);
  background: rgba(11, 14, 22, calc(0.55 + var(--chrome-alpha) * 0.35)); color: #e7e9f2; backdrop-filter: blur(10px);
  box-shadow: 0 12px 40px #000a, inset 0 1px 0 #ffffff22;
}
.target-actions { flex-wrap: wrap; }
.callout-card { position: fixed; max-height: min(42vh, 360px); }
.callout-grip { cursor: grab; touch-action: none; user-select: none; }
.callout-grip.dragging { cursor: grabbing; }
.callout-grip button { cursor: pointer; }
.pick-card header strong, .pick-card .target-direction, .pick-card summary, .pick-card dt, .pick-card dd { color: inherit; }
.pick-card .target-direction { color: #ffc38f !important; }
.pick-card .detail { color: #ffd9a8 !important; }
.pick-card button { background: #ffffff10; color: #e7e9f2; border-color: #ffffff33; }
.pick-card button.primary, .pick-card .primary { background: #eeeff4; color: #171a22; border-color: #eeeff4; }
.constellation-refocus {
  display: block; width: 100%; margin: 0; padding: 0; border: 0; background: transparent; color: inherit;
  font: inherit; font-size: clamp(20px, 5vw, 28px); line-height: 1.15; text-align: right; cursor: pointer;
}
.constellation-refocus:hover { color: #ffc38f; }
.pick-card header, .target-actions { display: flex; align-items: center; gap: 8px; }
.pick-card header strong { flex: 1; overflow-wrap: anywhere; }
.pick-card header button { padding: 2px 6px; }
.pick-card dl { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin: 6px 0; font-size: 12px; }
.pick-card dd { margin: 0; font-variant-numeric: tabular-nums; }
.pick-card summary { cursor: pointer; font-size: 13px; }
.pick-card .target-direction { color: #ffc38f; }
.pick-card p { margin: 0; color: #c5cad6; font-size: 13px; }
.pick-card .detail { color: #ffd9a8; }
.ground-feedback { margin: 0; line-height: 1.4; }
.constellation-star-glow {
  position: fixed; top: -20px; left: -20px; width: 40px; height: 40px; pointer-events: none;
  background: radial-gradient(circle, #fff 0 7%, #ffddb0 12%, #ffb35f8c 27%, #ff963600 68%);
}
.ground-right-rail {
  --rail-inset: max(20px, env(safe-area-inset-right));
  position: fixed; top: 18px; right: var(--rail-inset);
  bottom: max(calc(var(--atlas-music-panel-bottom) + var(--atlas-music-panel-space, 0px)), calc(var(--atlas-chat-clearance, 0px) + 8px)); z-index: 95;
  width: min(500px, calc(100vw - 40px));
  display: flex; flex-direction: column; align-items: flex-end; gap: 14px;
}
.ground-right-rail :deep(.simulation-controls) { position: static; flex: none; }
.constellation-members {
  --heading-height: 56px;
  --list-padding: 8px;
  box-sizing: border-box; flex: 1; min-height: 0; width: 100%;
  display: flex; flex-direction: column;
  padding: var(--list-padding) 8px;
  border: 0; background: transparent; text-shadow: 0 1px 5px #000, 0 1px 2px #000;
}
.constellation-members header {
  flex: 0 0 var(--heading-height); display: flex; align-items: center; justify-content: flex-end; gap: 10px;
}
.constellation-heading { text-align: right; }
.constellation-members h2, .constellation-refocus { margin: 0; font-size: clamp(20px, 5vw, 28px); line-height: 1.15; }
.constellation-heading p { margin: 4px 0 0; color: #c7cddd; font-size: 12px; line-height: 1.2; }
.constellation-members button { pointer-events: auto; border: 0; background: transparent; text-shadow: inherit; }
.constellation-members header button { padding: 2px 6px; font-size: 28px; line-height: 1; }
.constellation-members ul {
  width: max-content; max-width: 100%; min-height: 0; margin: 0 0 0 auto; padding: 0; list-style: none;
  overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; pointer-events: auto;
}
.constellation-members li button {
  box-sizing: border-box; width: 100%; min-height: 40px; padding: 6px;
  display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 5px;
  font-size: 18px; line-height: 1;
  text-align: right; white-space: nowrap;
}
.constellation-member-name { display: flex; align-items: baseline; gap: 8px; min-width: 0; max-width: 100%; }
/* 말줄임(overflow: hidden) 상자는 줄 높이만큼만 그려, line-height 1이면 한글 글자 위쪽이 잘렸다. 줄 높이를 넉넉히 준다 */
.constellation-member-name > span { overflow: hidden; text-overflow: ellipsis; line-height: 1.3; }
.bayer-badge {
  padding: 3px 6px; border-radius: var(--atlas-radius-s); font-size: 10px; font-weight: 650; line-height: 1;
  color: hsl(var(--bayer-hue) 92% 88%);
  background: linear-gradient(115deg, hsl(var(--bayer-hue) 58% 30%), hsl(calc(var(--bayer-hue) + 17) 49% 23%));
  text-shadow: none;
}
.constellation-members button:hover { background: #ffffff13; }
.constellation-members small { flex-shrink: 0; color: #adb7c9; font-size: .8em; }
@media (max-width:1100px) {
  .ground-panel-layout { --panel-top: 112px; }
  .ground-right-rail { top: 112px; }
}
@media (max-width:700px) {
  .ground-right-rail { --rail-inset: max(12px, env(safe-area-inset-right)); top: 214px; }
  .ground-panel-layout { --panel-top: 101px; left: 12px; width: min(496px, calc(100vw - 46px)); }
  .ground-panel { flex-basis: min(282px, 100%); }
  .ground-panel { padding: 9px; gap: 7px; }
  .ground-clock { gap: 6px; padding-bottom: 8px; }
  .ground-clock > strong { font-size: 25px; }
  .ground-nav { padding-top: 5px; }
  .ground-nav button { flex-direction: column; gap: 3px; }
  .ground-nav svg { width: 14px; height: 14px; }
  .observation-modal-content { grid-template-columns: minmax(0, 1fr); }
  .observation-globe, :deep(.observation-globe) { max-height: 42dvh; }
  .observation-timeline {
    bottom: max(
      calc(var(--atlas-controls-bottom, 20px) + var(--atlas-control-size, 36px) + 10px),
      calc(var(--atlas-chat-clearance, 0px) + 8px)
    );
  }
}
@media (max-width: 560px) {
  .ground-panel-layout { display: grid; grid-template-rows: auto minmax(0, 1fr); width: min(282px, calc(100vw - 46px)); }
  .ground-observer-panel { width: 100%; }
}
@media (max-height:550px) {
  .ground-right-rail { gap: 6px; }
  .constellation-members { --heading-height: 50px; --list-padding: 4px; }
}

.constellation-list-enter-active { animation: constellation-list-in var(--list-enter-time); }
@keyframes constellation-list-in { from, to { opacity: 1; } }
.constellation-list-enter-active header,
.constellation-list-enter-active li {
  animation: constellation-row-in 240ms ease-in backwards;
  animation-delay: calc(var(--member-order, 0) * 38ms);
}
.constellation-list-leave-active { transition: transform 220ms ease-in; }
.constellation-list-leave-active button,
.constellation-list-leave-active ul { pointer-events: none; }
.constellation-list-leave-to { transform: translateX(calc(100% + var(--rail-inset))); }
@keyframes constellation-row-in {
  from { transform: translateX(calc(100% + var(--rail-inset) + 8px)); }
  to { transform: translateX(0); }
}
@media (prefers-reduced-motion: reduce) {
  .constellation-list-enter-active,
  .constellation-list-enter-active header,
  .constellation-list-enter-active li { animation: none; }
  .constellation-list-leave-active { transition: none; }
}
.tardis { position: absolute; bottom: 24%; z-index: 4; width: 14px; height: 26px; padding: 0; border: 0; border-radius: 2px 2px 0 0; background: linear-gradient(#1b3f8f, #0f2a66); box-shadow: 0 0 8px #6aa0ff66; cursor: pointer; animation: tardis-in 2.4s ease-out; }
.tardis-ready { width: 45px; height: 64px; background: transparent; box-shadow: none; margin-left: -15px; }
.tardis-ready i { display: none; }
.tardis i { position: absolute; top: -4px; left: 5px; width: 4px; height: 4px; border-radius: 1px; background: #e8f2ff; box-shadow: 0 0 6px #fff; animation: tardis-lamp 1.2s infinite; }
.tardis-trip { position: absolute; top: 110px; left: 50%; transform: translateX(-50%); z-index: 6; padding: 6px 14px; border: 1px solid #6aa0ff66; border-radius: 999px; background: #0d1a33d8; color: #cfe0ff; font-size: 13px; }
@keyframes tardis-in { 0%, 30%, 60% { opacity: 0; } 15%, 45%, 100% { opacity: 1; } }
@keyframes tardis-lamp { 50% { opacity: .3; } }
</style>
