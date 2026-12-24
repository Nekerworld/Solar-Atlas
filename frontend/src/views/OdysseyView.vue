<script setup>
import { registerModeDiagnostics, registerModeTools } from "../data/debugMetrics";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { boundKey as key } from "../data/keyNames";
import { preferences, settingsOpen, settingsRequests } from "../data/preferences";
import { viewMode } from "../data/viewMode";
import { consumeHandoff } from "../data/handoff";
import { registerScene } from "../data/sceneShare";
import { odysseyBridge, replayModeTutorial, resetOdysseyBridge } from "../data/tutorials";
import MultivacConsole from "../components/MultivacConsole.vue";
import { openPlaceHistory } from "../data/modeLinks";
import { bodyMissions, placeMissions } from "../data/chronicle/exploration";
import { startOdysseyScene } from "../scene/odyssey/odysseyScene";
import { createShipPreview } from "../scene/odyssey/shipPreview";
import { SHIPS, shipById } from "../scene/odyssey/shipDesigns";
import { playOdysseySound } from "../scene/odyssey/odysseyAudio";
import { LEO_ALTITUDE_KM } from "../scene/odyssey/flightSpace";
import { odysseyProgress, STAGES } from "../data/odysseyProgress";

const canvas = ref();
const labels = ref();
const telemetry = ref({ speed: 0, altitude: LEO_ALTITUDE_KM, moonRange: null, mouseX: 0, mouseY: 0, boosting: false, boostReady: false, boostProgress: 0, warpCountdown: 0, warping: false, gamepad: false, lockProgress: 0, lockedName: "" });
// Constellation: 지금 바라보는(락온한) 천체와 착륙지로 장면을 공유한다. 받은 장면은 그 천체에 락온한 채 열린다.
onBeforeUnmount(registerScene("odyssey", () => {
  const value = telemetry.value;
  return { lock: value.focus?.id ?? null, name: value.focus?.name || value.lockedName || "", landing: value.landing?.name || "" };
}));
const captured = ref(false);
const unavailable = ref(false);
const menuOpen = ref(false);
const catalogOpen = ref(false);
// 격납고: 함선 세 종 미리보기와 교체. 성능은 모두 같고 해금도 없다.
const hangarOpen = ref(false);
const hangarCanvas = ref(null);
const hangarPick = ref(preferences.odysseyShip || "sparrow");
let hangarPreview = null;
function openHangar() {
  flight?.releaseControls();
  hangarPick.value = preferences.odysseyShip || "sparrow";
  menuOpen.value = false;
  hangarOpen.value = true;
  menuOpenedAt = performance.now();
}
watch(hangarOpen, async (open) => {
  if (!open) { hangarPreview?.dispose(); hangarPreview = null; return; }
  await nextTick();
  if (!hangarCanvas.value) return;
  hangarPreview = createShipPreview(hangarCanvas.value);
  hangarPreview.setShip(hangarPick.value);
});
watch(hangarPick, (id) => hangarPreview?.setShip(id));
const currentShip = computed(() => preferences.odysseyShip || "sparrow");
function chooseShip() {
  preferences.odysseyShip = hangarPick.value;
  notify(`${shipById(hangarPick.value).name}(으)로 교체했어요`, "success");
}
const catalogQuery = ref("");
const catalogGroups = ref([]);
const catalogLimits = ref({});
const lockNotice = ref("");
const catalogSearch = ref();
const mapOpen = ref(false);
const mapFocus = ref("기체");
const mapLabels = ref();
// 탐사: 카탈로그 탭, 목표 지점, 알림, 미션 완료 카드, 사진 모드
const catalogTab = ref("bodies");
const waypointList = ref([]);
const activeWaypointId = ref(null);
const missionCard = ref(null);
const photoMode = ref(false);
const photoFlash = ref(0);
const photoLook = ref({ filter: "원본", filterIndex: 0, filters: [], exposure: 0 });
const exposureText = computed(() => `${photoLook.value.exposure > 0 ? "+" : photoLook.value.exposure < 0 ? "−" : "±"}${Math.abs(photoLook.value.exposure).toFixed(1)} EV`);
const STAGE_LABELS = { discovered: "발견", approached: "근접", landed: "착륙", scanned: "스캔" };
let flight;
const isActive = () => viewMode.value === "odyssey";

const keyboardGuide = computed(() => [
  [preferences.odysseyThrottle === "hold" ? "스로틀 올리기 · 내리기 (유지)" : "전진 · 후진", `${key("forward")} / ${key("reverse")}`],
  ["좌우 이동", `${key("left")} / ${key("right")}`],
  ["상승 · 하강", `${key("rise")} / ${key("descend")}`],
  ["피치", `${key("pitchUp")} / ${key("pitchDown")} · 마우스 위아래`],
  ["요", `${key("yawLeft")} / ${key("yawRight")} · 마우스 좌우`],
  ["롤", `${key("rollLeft")} / ${key("rollRight")}`],
  ["정밀 조종 (누르는 동안 회전 40%)", key("precision")],
  ["부스터", key("boost")],
  ["락온 + 워프 (천체를 조준하고 길게)", key("warp")],
  ["제동 · 워프 취소", key("brake")],
  ["천체 라벨", key("labels")],
  ["천체 카탈로그", key("catalog")],
  ["둘러보기 (누른 채 마우스)", `마우스 오른쪽 · ${key("freeLook")}`],
  ["1인칭 · 3인칭 전환", key("view")],
  ["지도", key("map")],
  ["사진 모드", key("photo")],
  ["비행 메뉴", "Esc"],
]);
const gamepadGuide = computed(() => [
  ...(preferences.gamepadLayout === "steer"
    ? [["조향", "왼쪽 스틱"], ["롤", "LB / RB"]]
    : [["피치 · 롤", "왼쪽 스틱"], ["요", "LB / RB"]]),
  ["카메라 둘러보기", "오른쪽 스틱"], ["추력 · 후진", "RT / LT"],
  ["부스터", "A"], ["락온 + 워프 (조준하고 길게)", "X"], ["제동", "B"], ["천체 라벨", "Y"], ["1인칭 · 3인칭 전환", "오른쪽 스틱 누르기"],
  ["지도", "보기 버튼"], ["비행 메뉴", "메뉴 버튼"],
]);
// 공용 튜토리얼 오버레이(ModeTutorialOverlay) 연동 브릿지:
// 기존 오디세이 단독 튜토리얼 대신 전 모드 공용 튜토리얼 체계로 통합한다.
function startTutorial() {
  flight?.returnToAirfield();
  menuOpen.value = false;
  replayModeTutorial("odyssey", { odysseyPhase: "main" });
}
watch([menuOpen, catalogOpen, hangarOpen, mapOpen, photoMode], ([menu, catalog, hangar, map, photo]) => {
  odysseyBridge.menuOpen = menu;
  odysseyBridge.catalogOpen = catalog;
  odysseyBridge.hangarOpen = hangar;
  odysseyBridge.mapOpen = map;
  odysseyBridge.photoMode = photo;
}, { immediate: true });
let climbed = false; // 이륙 직후 잠깐 내려가는 것을 착륙으로 보지 않도록 1 km 위로 올라간 적이 있는지 본다
watch(telemetry, t => {
  if (t.flightHud?.onGround || t.landing?.phase === "landed") climbed = false;
  else if (!t.well || t.well.ground > 1) climbed = true;
  odysseyBridge.approachActive = climbed && t.approach?.phase === "approach"; // 활주 중(rollout)은 빼고 떠 있을 때만
  odysseyBridge.descending = (t.approach?.sink ?? 0) > 1;
  odysseyBridge.inSpaceWarpReady = Boolean(
    t.landing?.phase !== "landed" &&
    !t.approach &&
    (!t.well || t.well.altitude > t.well.atmosphereTop) // 대기권 안에서는 워프가 충전되지 않는다
  );
  odysseyBridge.thrusting = t.throttle > 0;
  odysseyBridge.boosting = Boolean(t.boosting);
  // 비행 HUD는 땅이나 대기 가까이에서만 나온다. 없으면 착륙해 있거나 우주다
  odysseyBridge.airborne = t.flightHud ? !t.flightHud.onGround && (t.flightHud.radar ?? Infinity) > 8 : Boolean(t.landing && !t.landing.phase);
  odysseyBridge.warping = Boolean(t.warping && !t.orbiting); // 조준 없이 워프하면 궤도 비행이 된다
});

// 활강 착륙 HUD: 접근 중 속력·침하율·활공각과 거친 접지 경고
const approach = computed(() => telemetry.value.approach || null);
// 이륙 가능 인디케이터: 활주 속력이 이륙 속력을 넘으면 상단에 뜬다
// 워프 표시 문구: "Q 워프" 하나로 단순하게(패드를 쓰면 X)
const warpCue = computed(() => (!mapOpen.value && !photoMode.value && telemetry.value.warpCue) || null);
const warpCueAction = computed(() => (warpCue.value ? `${telemetry.value.padInput ? "X" : key("warp")} 워프` : ""));
// 비행 HUD
const hud = computed(() => telemetry.value.flightHud || null);
const sinkTone = computed(() => {
  const h = hud.value;
  if (!h || h.vs >= 0) return "";
  if (-h.vs > 7) return "danger";
  return -h.vs > 4 && (h.radar ?? Infinity) < 150 ? "caution" : "";
});
// 1인칭 HUD는 앞유리(콕핏에 가리지 않는 영역) 안에만 그린다
const hudClip = computed(() => {
  const g = hud.value?.glass;
  if (!g) return null;
  const inset = `${g.top * 100}% ${g.right * 100}% ${g.bottom * 100}% ${g.left * 100}%`;
  return { clipPath: `inset(${inset})`, "--glass-top": `${g.top * 100}%`, "--glass-bottom": `${g.bottom * 100}%` };
});
const hudTone = computed(() => (hud.value?.hard || sinkTone.value === "danger" && (hud.value?.radar ?? Infinity) < 300 ? "danger" : ""));
// 받음각 눈금: -5°(아래) ~ 20°(위)를 0~100%로, 초록 띠는 접근에 알맞은 4~10°
const aoaPosition = computed(() => {
  const aoa = hud.value?.aoa ?? 0;
  return 100 - (Math.max(-5, Math.min(20, aoa)) + 5) / 25 * 100;
});
const takeoffCue = computed(() => {
  if (!telemetry.value.landing?.takeoffReady) return "";
  return telemetry.value.padInput ? (preferences.gamepadInvertPitch ? "왼쪽 스틱을 당겨 기수를 드세요" : "왼쪽 스틱을 밀어 기수를 드세요") : `${key("pitchUp")} 또는 마우스를 위로 · 기수를 들어 이륙`;
});
const landPrompt = computed(() => {
  const landing = telemetry.value.landing;
  const vtol = telemetry.value.padInput ? "D-패드 ↓" : key("land");
  if (telemetry.value.warpBlocked) return "대기권 안에서는 워프할 수 없어요 · 대기권 위로 올라가세요";
  if (!landing) return "";
  if (landing.phase === "descend") return `${landing.name}에 착륙하는 중… · ${vtol} 길게 눌러 취소`;
  if (landing.phase === "ascend") return "이륙하는 중…";
  if (landing.phase === "landed" && landing.vtolOnly) return `${vtol} 길게 눌러 VTOL 이륙`;
  if (landing.phase === "landed" && landing.runway) return `${landing.name} · 전진하여 활주로 이륙`;
  if (landing.phase === "landed") return `${landing.name}에 착륙함 · ${vtol} 길게 눌러 VTOL 이륙`;
  if (landing.canLand) return `낮게 활공해 착륙하거나 ${vtol} 길게 눌러 VTOL 착륙`;
  return landing.reason ? `착륙 불가 · ${landing.reason}` : "";
});
// 각도계: 지평선 기준 10°마다 눈금. 화면 세로 위치는 tan(각 - 피치) / tan(화각/2)
const ladderLines = computed(() => {
  const ladder = telemetry.value.ladder;
  if (!ladder) return [];
  const half = Math.tan(ladder.fov * Math.PI / 360);
  const lines = [];
  for (let angle = -80; angle <= 80; angle += 10) {
    const offset = angle - ladder.pitch;
    if (Math.abs(offset) > 26) continue;
    const y = 50 - Math.tan(offset * Math.PI / 180) / half * 50;
    lines.push({ angle, top: `${y}%`, label: angle === 0 ? "" : `${angle.toFixed(1)}`, horizon: angle === 0, below: angle < 0 });
  }
  return lines;
});
const ladderStyle = computed(() => ({ transform: `rotate(${-(telemetry.value.ladder?.roll || 0)}deg)` }));
const markerStyle = computed(() => {
  const marker = telemetry.value.landingMarker;
  return marker ? { left: `${marker.x * 100}%`, top: `${marker.y * 100}%` } : null;
});
const markerDistance = computed(() => {
  const distance = telemetry.value.landingMarker?.distance || 0;
  return distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
});
const lockDash = computed(() => `${(telemetry.value.lockProgress || 0) * 113.1} 113.1`);
const showCssCockpit = computed(() => (
  preferences.odysseyCockpit === "css"
  && !unavailable.value
  && !telemetry.value.photo
  && !telemetry.value.thirdPerson
  && !mapOpen.value
  && !menuOpen.value
  && !catalogOpen.value
  && !hangarOpen.value
));
function toggleCockpitMode() {
  preferences.odysseyCockpit = preferences.odysseyCockpit === "css" ? "3d" : "css";
}
function formatHudDistance(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value >= 1e8) return `${(value / 149597870.7).toFixed(2)} AU`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M km`;
  if (value >= 1000) return `${Math.round(value).toLocaleString("ko-KR")} km`;
  if (value >= 1) return `${value.toFixed(1)} km`;
  return `${Math.max(0, Math.round(value * 1000)).toLocaleString("ko-KR")} m`;
}
const cssCockpitTarget = computed(() => telemetry.value.focus || telemetry.value.aimTarget || null);
const cssCockpitRadar = computed(() => (telemetry.value.radarContacts || []).slice(0, 3));
const showProjectedCockpit = computed(() => (
  preferences.odysseyCockpit !== "css"
  && !unavailable.value
  && !telemetry.value.photo
  && !telemetry.value.thirdPerson
  && !mapOpen.value
));
// 투영된 HTML 계기판 DOM 참조는 반응형 추적 없이 직접 스타일만 갱신해 시점 이동/흔들림 중 리렌더 비용을 없앤다.
const projectedEls = {};
function setProjectedEl(kind, el) {
  if (el) projectedEls[kind] = el;
  else delete projectedEls[kind];
}
function applyProjectedScreens(screens) {
  for (const kind of ["Info", "Speed", "Destination", "Range", "Music"]) {
    const el = projectedEls[kind];
    if (!el) continue;
    const info = screens?.[kind];
    if (!info?.visible || !info.transform) {
      if (el.style.display !== "none") el.style.display = "none";
      continue;
    }
    el.style.width = `${info.width}px`;
    el.style.height = `${info.height}px`;
    el.style.transform = info.transform;
    if (el.style.display !== "flex") el.style.display = "flex";
  }
}
function formatGroundDistance(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value >= 10) return formatHudDistance(value);
  return `${Math.max(0, Math.round(value * 1000)).toLocaleString("ko-KR")} m`;
}
function formatEtaSeconds(value) {
  if (value == null || !Number.isFinite(value)) return "";
  const s = Math.max(0, Math.round(value));
  if (s >= 60) return `${Math.floor(s / 60)}분 ${s % 60}초`;
  return `${s}초`;
}
const projectedDestination = computed(() => (
  telemetry.value.warping ? { name: telemetry.value.warpTarget } : telemetry.value.aimTarget
));
const projectedWarpStatus = computed(() => {
  const t = telemetry.value;
  if (t.warping) return "워프 중";
  if (t.warpBlocked) return "대기권 이탈 후 워프";
  if (t.warpCountdown) return `워프까지 ${t.warpCountdown}`;
  if (t.boostReady) return "워프 준비";
  if (t.boosting) return "부스터";
  return "순항";
});
const projectedWellMessage = computed(() => {
  const t = telemetry.value;
  const well = t.well;
  if (!well) return "";
  if (t.landing?.phase === "landed") return `◉ ${t.landing.name || well.name}에 착륙함`;
  if (well.atmosphereTop > 0 && well.altitude < well.atmosphereTop) return "◉ 대기 재진입 중...";
  return `◉ ${well.name} 중력장 진입`;
});
const projectedRangeTop = computed(() => {
  const t = telemetry.value;
  if (t.well) return { label: `${t.well.name} 지면까지`, value: formatGroundDistance(t.well.ground) };
  const near = t.radarContacts?.[0];
  if (near) return { label: `${near.name} 표면까지`, value: formatHudDistance(Math.max(0, near.distance - near.bodyRadius)) };
  return { label: "가장 가까운 천체", value: "—" };
});
const projectedRangeBottom = computed(() => {
  const t = telemetry.value;
  if (t.descentRate !== null && t.descentRate !== undefined) {
    const falling = t.descentRate > 0.5;
    const abs = Math.abs(t.descentRate);
    return {
      label: falling ? "하강률" : "상승률",
      value: `${abs >= 100 ? Math.round(abs).toLocaleString("ko-KR") : abs.toFixed(1)} m/s`,
      tone: falling && t.descentRate > 150 ? "danger" : falling ? "accent" : "soft",
    };
  }
  const second = t.radarContacts?.[1];
  if (t.lockedName) return { label: `◆ ${t.lockedName}까지`, value: formatHudDistance(t.lockedDistance), tone: "accent" };
  if (second) return { label: `${second.name}까지`, value: formatHudDistance(Math.max(0, second.distance - second.bodyRadius)), tone: "soft" };
  return null;
});
function descentSeconds(kmVal, tau) {
  const metres = Math.max(0, kmVal) * 1000;
  const minSpeed = 100 / 3.6;
  const knee = minSpeed * tau;
  return metres <= knee ? metres / minSpeed : tau * (Math.log(metres / knee) + 1);
}
const projectedAltimeter = computed(() => {
  const well = telemetry.value.well;
  if (!well) return null;
  const tau = well.tau || 2;
  const total = descentSeconds(well.reach, tau);
  const air = well.atmosphereTop > 0;
  const airTime = air ? descentSeconds(well.atmosphereTop, tau) : 0;
  const scale = (kmVal) => {
    if (!air) return descentSeconds(kmVal, tau) / Math.max(1e-6, total);
    if (kmVal <= well.atmosphereTop) return 0.9 * descentSeconds(kmVal, tau) / Math.max(1e-6, airTime);
    return 0.9 + 0.1 * (descentSeconds(kmVal, tau) - airTime) / Math.max(1e-6, total - airTime);
  };
  return {
    air,
    needlePct: Math.min(100, Math.max(0, scale(Math.max(0, well.ground)) * 100)),
    inAir: well.density > 0.001,
  };
});

let menuOpenedAt = 0;
function openMenu() {
  flight?.releaseControls();
  // 사진 모드에서 Esc로 메뉴를 열면 이 화면이 Esc를 먼저 처리해 장면이 사진 모드를 끄지 못했다: 메뉴를 열 때 끈다
  flight?.setPhoto(false);
  menuOpen.value = true;
  menuOpenedAt = performance.now();
}
function returnToAirfield() {
  flight?.returnToAirfield();
  resumeFlight();
}
function resumeFlight() {
  menuOpen.value = false;
  catalogOpen.value = false;
  hangarOpen.value = false;
  canvas.value?.focus({ preventScroll: true });
}

const CATALOG_PAGE = 60;
const normalize = (text) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const filteredCatalog = computed(() => {
  const query = normalize(catalogQuery.value);
  return catalogGroups.value.map(group => {
    const items = query ? group.items.filter(item => normalize(item.name).includes(query) || normalize(item.kind).includes(query)) : group.items;
    return { ...group, items, shown: items.slice(0, catalogLimits.value[group.title] ?? CATALOG_PAGE) };
  }).filter(group => group.items.length);
});
function openCatalog() {
  flight?.releaseControls();
  catalogGroups.value = flight?.catalog() ?? [];
  waypointList.value = flight?.waypoints() ?? [];
  activeWaypointId.value = flight?.activeWaypoint() ?? null;
  catalogLimits.value = {};
  catalogQuery.value = "";
  menuOpen.value = false;
  catalogOpen.value = true;
  menuOpenedAt = performance.now();
  nextTick(() => catalogSearch.value?.focus());
}
function showMore(title) {
  catalogLimits.value = { ...catalogLimits.value, [title]: (catalogLimits.value[title] ?? CATALOG_PAGE) + 200 };
}
let noticeTimer;
// sound: 알림 효과음(info·success·warn). 락온·탐사 알림은 장면 쪽에서 이미 소리를 내므로 null.
function notify(text, sound = "info") {
  if (sound) playOdysseySound(sound);
  lockNotice.value = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { lockNotice.value = ""; }, 2500);
}
// 기록부: 태양계 천체(인공물 제외)의 단계별 수
const solarItems = computed(() => catalogGroups.value.filter(group => group.title !== "인공물").flatMap(group => group.items).filter(item => item.id.startsWith("sol:")));
const logSummary = computed(() => {
  const total = solarItems.value.length;
  const counts = Object.fromEntries(STAGES.map(stage => [stage, solarItems.value.filter(item => odysseyProgress.bodies[item.id]?.[stage]).length]));
  const missions = waypointList.value.filter(item => odysseyProgress.missions[item.id]).length;
  return { total, counts, missions, missionTotal: waypointList.value.length, photos: odysseyProgress.photos };
});
const logBodies = computed(() => solarItems.value.filter(item => odysseyProgress.bodies[item.id]));
const stagesOf = (id) => STAGES.filter(stage => odysseyProgress.bodies[id]?.[stage]);
const missionGroups = computed(() => {
  const groups = new Map();
  for (const item of waypointList.value) {
    const title = item.kind === "view" ? "현상 관측 지점" : `명소 착륙 · ${item.bodyName}`;
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(item);
  }
  return [...groups].map(([title, items]) => ({ title, items }));
});
function chooseWaypoint(item) {
  const name = flight?.lockBody(item.id);
  if (name) notify(`◇ 목표: ${name}`, null);
  resumeFlight();
}
function clearWaypoint() {
  flight?.clearWaypoint();
  activeWaypointId.value = null;
}
// 장면에서 오는 탐사 알림
const EVENT_TEXT = {
  discovered: (event) => `✧ 새 천체 발견 · ${event.name}`,
  approached: (event) => `◉ 첫 근접 · ${event.name} 중력장`,
  landed: (event) => `▼ 첫 착륙 · ${event.name}`,
  scanned: (event) => `⌁ 스캔 완료 · ${event.name}`,
};
const improbable = ref(false);
const borgScan = ref(false);
const multivacOpen = ref(false);
const multivacMonologue = ref(false);
const multivacConsole = ref(null);
let cardTimer;
function onFlightEvent(event) {
  if (event.type === "photoMode") {
    photoMode.value = event.active;
    return;
  }
  if (event.type === "photo") {
    photoFlash.value++;
    return;
  }
  if (event.type === "photoLook") {
    photoLook.value = event;
    return;
  }
  if (event.type === "mission") {
    missionCard.value = { ...event.waypoint, first: event.first };
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { missionCard.value = null; }, 12000);
    return;
  }
  // 이스터에그 앵커(eggAnchors.js)
  if (event.type === "egg" || event.type === "egg-note") {
    notify(event.text, event.type === "egg" ? "success" : "info");
    if (event.effect === "improbability") {
      improbable.value = true;
      setTimeout(() => { improbable.value = false; }, 4200);
    }
    if (event.effect === "borg-scan") {
      borgScan.value = true;
      setTimeout(() => { borgScan.value = false; }, 3000);
    }
    if (event.effect === "multivac") {
      flight?.releaseControls();
      multivacOpen.value = true;
    }
    return;
  }
  const text = EVENT_TEXT[event.type]?.(event);
  if (text) notify(text, null);
}
function togglePhoto() {
  flight?.setPhoto(!photoMode.value);
  menuOpen.value = false;
  canvas.value?.focus({ preventScroll: true });
}
const waypointStyle = computed(() => {
  const waypoint = telemetry.value.waypoint;
  return waypoint ? { left: `${waypoint.x * 100}%`, top: `${waypoint.y * 100}%` } : null;
});
const waypointDistance = computed(() => {
  const distance = telemetry.value.waypoint?.distance || 0;
  return distance >= 1e6 ? `${(distance / 1e6).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}백만 km`
    : distance >= 10 ? `${Math.round(distance).toLocaleString("ko-KR")} km` : `${(distance * 1000).toLocaleString("ko-KR", { maximumFractionDigits: 0 })} m`;
});
function lockFromCatalog(item) {
  const name = flight?.lockBody(item.id);
  if (name) notify(`◆ ${name} 락온`, null);
  resumeFlight();
}
function setMap(open) {
  mapOpen.value = open;
  flight?.setMapOpen(open);
  if (!open) canvas.value?.focus({ preventScroll: true });
}
function openSettings() {
  settingsRequests.value++;
}
// 비행 화면에 포커스가 없을 때의 Esc. 조종 중 Esc는 odysseyScene의 onExit로 들어온다.
function onKey(event) {
  if (event.repeat || event.defaultPrevented || !isActive() || settingsOpen.value) return;
  const overlay = catalogOpen.value || hangarOpen.value || menuOpen.value;
  if (event.code === preferences.bindings.catalog && !overlay) {
    event.preventDefault();
    openCatalog();
    return;
  }
  if (event.code === preferences.bindings.map && !overlay) {
    event.preventDefault();
    setMap(!mapOpen.value);
    return;
  }
  if (event.code !== "Escape") return;
  event.preventDefault();
  if (mapOpen.value && !overlay) {
    setMap(false);
    return;
  }
  // 마우스 잠금 해제와 같은 Esc가 뒤따라 들어와 메뉴를 바로 닫지 않게 한다
  if ((menuOpen.value || catalogOpen.value || hangarOpen.value) && performance.now() - menuOpenedAt < 300) return;
  if (catalogOpen.value || hangarOpen.value) {
    catalogOpen.value = false;
    hangarOpen.value = false;
    menuOpen.value = true;
  } else if (menuOpen.value) resumeFlight();
  else openMenu();
}

onMounted(() => {
  window.addEventListener("keydown", onKey);
  try {
    flight = startOdysseyScene(canvas.value, {
      isVisible: isActive,
      isActive: () => isActive() && !settingsOpen.value && !menuOpen.value && !catalogOpen.value && !hangarOpen.value,
      labelHost: labels.value,
      mapLabelHost: mapLabels.value,
      onMapFocus: (name) => { mapFocus.value = name; },
      onMapLock: (name) => { if (name) notify(`◆ ${name} 락온`, null); },
      onPadMap: () => {
        if (settingsOpen.value || menuOpen.value || catalogOpen.value || hangarOpen.value) return;
        setMap(!mapOpen.value);
      },
      onPadMenu: () => {
        if (settingsOpen.value) return;
        if (catalogOpen.value || hangarOpen.value || menuOpen.value) resumeFlight();
        else {
          if (mapOpen.value) setMap(false);
          openMenu();
        }
      },
      onTelemetry: (value) => { telemetry.value = value; },
      onCockpitScreens: applyProjectedScreens,
      onEvent: onFlightEvent,
      onCapture: (value) => { captured.value = value; },
      onExit: openMenu,
    });
    odysseyBridge.ready = true;
    if (isActive()) setTimeout(takeHandoff, 600);
  } catch (error) {
    unavailable.value = true;
    console.error("Odyssey renderer initialization failed", error);
  }
});
// 크로니클 "이 임무 직접 날아보기": 경유지를 차례로 락온하고, 그 천체의 중력장에 들어서면 체크포인트를 알린다
const route = ref(null); // { title, legs, index, outro, missionId }
function startRoute(next) {
  route.value = { ...next, index: 0 };
  lockRouteLeg();
}
function lockRouteLeg() {
  const leg = route.value?.legs[route.value.index];
  if (!leg) return;
  const name = flight?.lockBody(leg.target);
  notify(`◇ ${route.value.title} · ${route.value.index + 1}/${route.value.legs.length} ${leg.label}${name ? "" : " (목표를 찾지 못함)"}`, "info");
}
function endRoute() { route.value = null; }
watch(() => telemetry.value.well?.id, id => {
  const trip = route.value;
  const leg = trip?.legs[trip.index];
  if (!leg || id !== leg.target) return;
  playOdysseySound("success");
  missionCard.value = { kind: "route", name: leg.label, bodyName: `${trip.title} · 체크포인트 ${trip.index + 1}/${trip.legs.length}`, text: leg.note };
  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => { missionCard.value = null; }, 9000);
  trip.index += 1;
  if (trip.index < trip.legs.length) setTimeout(lockRouteLeg, 1200);
  else setTimeout(() => {
    missionCard.value = { kind: "route", name: "경로 완주", bodyName: trip.title, text: trip.outro, missionIds: [trip.missionId] };
    route.value = null;
  }, 9500);
});
function takeHandoff() {
  const handoff = consumeHandoff("odyssey");
  if (handoff?.route) startRoute(handoff.route);
  else if (handoff?.egg) {
    const name = flight?.flyToEgg(handoff.egg);
    notify(name ? `◆ ${name} 근처로 이동했습니다` : "신호를 찾지 못했습니다", name ? null : "info");
  } else if (handoff?.lock) {
    const name = flight?.lockBody(handoff.lock);
    if (name) notify(`◆ ${name} 락온`, null);
  }
}
watch(viewMode, mode => { if (mode === "odyssey" && flight) setTimeout(takeHandoff, 600); });

// "이곳의 역사": 지금 중력장 천체 · 착륙한 명소의 크로니클 임무
const LAND_PLACES = {
  "land:apollo11": ["apollo-11"], "land:apollo17": ["apollo-17"], "land:change4": ["change-4"],
  "land:curiosity": ["curiosity"], "land:perseverance": ["perseverance"],
  "land:naro": placeMissions({ body: "Earth", name: "Naro Space Center" }),
  "land:ksc": placeMissions({ body: "Earth", name: "Kennedy Space Center" }),
  "land:baikonur": placeMissions({ body: "Earth", name: "Baikonur Cosmodrome" }),
};
const landMissions = id => LAND_PLACES[id] ?? [];
const hereHistory = computed(() => {
  const well = telemetry.value.well;
  if (!well?.id?.startsWith("sol:")) return null;
  const key = well.id.slice(4);
  const ids = key === "Earth" ? [] : bodyMissions(key);
  return ids.length ? { name: well.name, ids } : null;
});

// 오디세이에 들어올 때마다 캐노피가 열리는 연출을 다시 재생한다
const canopyRun = ref(isActive() ? 1 : 0);
watch(viewMode, (mode, previous) => {
  if (mode === "odyssey" && previous !== "odyssey") canopyRun.value++;
});
watch(viewMode, () => {
  if (!isActive()) {
    flight?.releaseControls();
    menuOpen.value = false;
    catalogOpen.value = false;
    hangarOpen.value = false;
    if (mapOpen.value) setMap(false);
  }
}, { flush: "sync" });
onBeforeUnmount(() => {
  resetOdysseyBridge();
  window.removeEventListener("keydown", onKey);
  flight?.dispose();
});
const fixed = (value, digits = 2) => value == null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
onBeforeUnmount(registerModeDiagnostics("odyssey", () => {
  const rows = { "속도 (km/h)": telemetry.value.speed, "고도 (km)": telemetry.value.altitude, "워프": telemetry.value.warping ? "진행 중" : "대기", "워프 카운트다운": telemetry.value.warpCountdown };
  const debug = flight?.debug;
  if (!debug) return rows;
  // 프레임 안 단계별 JS 시간(지수 평균, ms). 렌더 "제출"은 CPU 쪽만이고 GPU 시간은 위 성능 칸에 있다.
  for (const [key, value] of Object.entries(debug.perf)) rows[`⏱ ${key} (ms)`] = fixed(value);
  for (const item of debug.terrainStats()) {
    rows[`지형 ${item.name}`] = `패치 ${item.drawn} · 단계 ${item.deepest}/${item.maxLevel} · 바위 ${item.rocks} · 노드 ${item.nodes}`;
    rows[`지형 ${item.name} 생성`] = `대기 ${item.inFlight} · 누적 ${item.built} · 워커 ${fixed(item.buildMs, 1)} ms · 올리기 ${fixed(item.uploadMs, 2)} ms · 갱신 ${fixed(item.updateMs, 2)} ms`;
    rows[`지형 ${item.name} 지면 높이 호출`] = item.groundCalls;
  }
  if (debug.benchmarking) rows["벤치마크"] = `진행 중 · ${debug.benchmarking}`;
  for (const result of debug.benchResults) {
    rows[`벤치 ${result.name}`] = `${fixed(result.fps, 0)} fps · p95 ${fixed(result.p95, 1)} ms · 1% ${fixed(result.low1, 0)} fps · 최악 ${fixed(result.worst, 0)} ms · JS ${fixed(result.cpu, 2)} ms · GPU ${fixed(result.gpu, 2)} ms`;
    const top = Object.entries(result.stages).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key, value]) => `${key} ${fixed(value, 2)}`).join(" · ");
    rows[`벤치 ${result.name} 상위 단계`] = top;
  }
  return rows;
}));
onBeforeUnmount(registerModeTools("odyssey", () => {
  const debug = flight?.debug;
  if (!debug) return null;
  const flag = (label, target, key) => ({ label, get: () => target[key], set: (value) => { target[key] = value; } });
  return {
    toggles: [
      flag("지형", debug.terrain, "visible"),
      flag("지형 바위", debug.terrain, "rocks"),
      flag("지형 무늬 셰이더", debug.terrain, "detail"),
      flag("조종석", debug.flags, "cockpit"),
      flag("구름", debug.flags, "clouds"),
      flag("천체 라벨", debug.flags, "labels"),
      { label: "3인칭", get: () => debug.thirdPerson, set: (value) => debug.setThirdPerson(value) },
    ],
    selects: [
      { label: "렌더 배율", get: () => String(debug.flags.renderScale), set: (value) => { debug.flags.renderScale = Number(value); },
        options: [{ value: "0", label: "설정값" }, ...[0.5, 0.75, 1, 1.5, 2].map((value) => ({ value: String(value), label: `${value}×` }))] },
      { label: "바위 거리", get: () => String(debug.terrain.rockRange), set: (value) => { debug.terrain.rockRange = Number(value); },
        options: [100, 300, 600, 1200].map((value) => ({ value: String(value), label: `${value} m` })) },
    ],
    actions: [
      { label: "벤치마크 실행 (약 50초)", run: () => debug.startBenchmark(), disabled: () => Boolean(debug.benchmarking) },
      { label: "천체별 벤치마크 (약 100초)", run: () => debug.startBenchmark("bodies"), disabled: () => Boolean(debug.benchmarking) },
      { label: "화성 지면으로", run: () => debug.teleport("Mars", 60) },
      { label: "이오 지면으로", run: () => debug.teleport("Io", 60) },
      { label: "달 지면으로", run: () => debug.teleport("Moon", 60) },
      { label: "지구 고도 400 km", run: () => debug.teleport("Earth", 400000) },
    ],
  };
}));
</script>

<template>
  <main class="odyssey-view" :class="{ immersive: !settingsOpen && !menuOpen && !catalogOpen && !hangarOpen, 'photo-mode': photoMode, improbable }" aria-label="Odyssey">
    <canvas ref="canvas" class="flight-canvas" tabindex="0" aria-label="Odyssey 조종 화면" />
    <div v-if="canopyRun && !preferences.reduceMotion" :key="canopyRun" class="canopy-shutter" aria-hidden="true">
      <div class="shutter shutter-top"><span>ATLAS V</span></div>
      <div class="shutter shutter-bottom" />
    </div>
    <div ref="labels" class="body-labels odyssey-labels" aria-hidden="true"></div>
    <div ref="mapLabels" class="map-labels" hidden></div>
    <!-- 하이브리드 3D 콕핏: 3D 조종석의 사각형 계기판 5곳에 100% 네이티브 해상도 HTML 계기판을 원근 투영 -->
    <div v-show="showProjectedCockpit" class="cockpit-projected-layer" aria-hidden="true">
      <div :ref="(el) => setProjectedEl('Info', el)" class="projected-screen">
        <div class="ps-title">천체 정보</div>
        <template v-if="telemetry.focus">
          <div class="ps-main">{{ telemetry.focus.name }}</div>
          <div class="ps-sub-row">
            <span class="ps-label">{{ telemetry.focus.kind || "" }}</span>
            <span v-if="telemetry.focus.scan && telemetry.focus.scan.progress > 0 && !telemetry.focus.scan.scanned" class="ps-cyan">스캔 {{ Math.round(telemetry.focus.scan.progress * 100) }}%</span>
          </div>
          <template v-if="telemetry.focus.scan && telemetry.focus.scan.progress > 0">
            <div v-if="!telemetry.focus.scan.scanned" class="ps-bar ps-bar-thin"><b class="cyan" :style="{ width: `${telemetry.focus.scan.progress * 100}%` }" /></div>
            <div class="ps-scan-rows">
              <div v-for="([rowLabel, rowValue], idx) in telemetry.focus.scan.rows" :key="rowLabel" class="ps-scan-row">
                <template v-if="telemetry.focus.scan.scanned || telemetry.focus.scan.progress >= (idx + 1) / (telemetry.focus.scan.rows.length + 1)">
                  <span class="ps-label">{{ rowLabel }}</span>
                  <span class="ps-val">{{ rowValue }}</span>
                </template>
                <span v-else class="ps-skeleton" :style="{ width: `${45 + idx * 10}%` }" />
              </div>
            </div>
          </template>
          <template v-else>
            <div class="ps-metrics">
              <div v-if="telemetry.focus.bodyRadius">반경 {{ formatHudDistance(telemetry.focus.bodyRadius) }}</div>
              <div>거리 {{ formatHudDistance(Math.max(0, telemetry.focus.distance - (telemetry.focus.bodyRadius || 0))) }}</div>
            </div>
            <div v-if="telemetry.focus.scan" class="ps-hint">조준점에 2.5초 두면 스캔해요</div>
          </template>
        </template>
        <div v-else class="ps-empty">주변에 천체가 없어요</div>
      </div>

      <div :ref="(el) => setProjectedEl('Speed', el)" class="projected-screen">
        <div class="ps-title">속도 · 워프</div>
        <div class="ps-speed">{{ telemetry.warping ? (telemetry.warpSpeedDigits || "999,999") : (telemetry.speed ?? 0).toLocaleString("ko-KR") }}</div>
        <div class="ps-label ps-unit">km/h</div>
        <div class="ps-bar"><b class="orange" :style="{ width: `${telemetry.boostProgress || 0}%` }" /></div>
        <div class="ps-status" :class="{ accent: telemetry.warping || telemetry.warpCountdown }">부스터 {{ telemetry.boostProgress || 0 }}% · {{ projectedWarpStatus }}</div>
      </div>

      <div :ref="(el) => setProjectedEl('Destination', el)" class="projected-screen ps-dest">
        <div class="ps-dest-safe">
          <div class="ps-title">목적지</div>
          <template v-if="projectedDestination?.name">
            <div class="ps-dest-grid">
              <div class="ps-dest-name">{{ projectedDestination.name }}</div>
              <div class="ps-dest-meta">
                <div class="ps-label">거리</div>
                <div class="ps-val-lg">{{ projectedDestination.distance !== undefined ? formatHudDistance(projectedDestination.distance) : "—" }}</div>
                <div v-if="projectedDestination.eta" class="ps-eta">워프 예상 {{ formatEtaSeconds(projectedDestination.eta) }}</div>
              </div>
            </div>
            <div class="ps-dest-foot">
              <span :class="telemetry.warpCountdown || telemetry.warping ? 'ps-accent' : 'ps-label'">{{ telemetry.warping ? "워프 중" : telemetry.warpCountdown ? `워프까지 ${telemetry.warpCountdown}초` : projectedDestination.locked ? "워프 키를 길게 눌러 출발" : "락온 키를 길게 눌러 고정" }}</span>
              <span v-if="projectedDestination.locked" class="ps-orange">◆ 락온</span>
            </div>
          </template>
          <div v-else class="ps-empty">락온한 천체가 없어요 · 천체를 조준하고 워프 키</div>
          <div v-if="projectedWellMessage" class="ps-well-banner">{{ projectedWellMessage }}</div>
        </div>
      </div>

      <div :ref="(el) => setProjectedEl('Range', el)" class="projected-screen">
        <div class="ps-title">거리 · 고도</div>
        <div class="ps-range-body" :class="{ 'has-alt': projectedAltimeter }">
          <div class="ps-range-text">
            <div class="ps-label">{{ projectedRangeTop.label }}</div>
            <div class="ps-range-val">{{ projectedRangeTop.value }}</div>
            <template v-if="projectedRangeBottom">
              <div class="ps-label ps-mt" :class="{ 'ps-orange': telemetry.descentRate == null && telemetry.lockedName }">{{ projectedRangeBottom.label }}</div>
              <div class="ps-range-sub" :class="projectedRangeBottom.tone">{{ projectedRangeBottom.value }}</div>
            </template>
          </div>
          <div v-if="projectedAltimeter" class="ps-alt">
            <div class="ps-alt-track">
              <div v-if="projectedAltimeter.air" class="ps-alt-air" />
              <div class="ps-alt-needle" :class="{ air: projectedAltimeter.inAir }" :style="{ bottom: `${projectedAltimeter.needlePct}%` }" />
            </div>
            <span v-if="projectedAltimeter.air" class="ps-alt-label">ATM</span>
          </div>
        </div>
      </div>

      <div :ref="(el) => setProjectedEl('Music', el)" class="projected-screen">
        <div class="ps-title">음악</div>
        <div class="ps-music-head">
          <div class="ps-music-icon">♪</div>
          <div class="ps-music-meta">
            <div class="ps-music-title">{{ telemetry.music?.title || "재생 대기" }}</div>
            <div class="ps-label">{{ telemetry.music?.artist || "" }}</div>
          </div>
        </div>
        <div class="ps-bar ps-bar-thin ps-mt-auto"><b class="cyan" :style="{ width: `${Math.min(100, Math.max(0, (telemetry.music?.progress || 0) * 100))}%` }" /></div>
        <div class="ps-cyan ps-play">{{ telemetry.music?.playing ? "❚❚  재생 중" : "▶  일시정지" }}</div>
      </div>
    </div>
    <div v-if="unavailable" class="flight-error" role="alert">3D 비행 화면을 시작하지 못했어요.</div>
    <template v-else>

      <div v-if="telemetry.warpExit" class="warp-exit" role="status">{{ telemetry.warpExit }} 접근 · 워프 해제</div>
      <div v-show="!telemetry.lookingAround && !mapOpen" class="aim" :class="{ locked: telemetry.lockedName }" aria-hidden="true">
        <svg class="lock-gauge" viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="18" class="lock-track" />
          <circle cx="22" cy="22" r="18" class="lock-fill" :style="{ strokeDasharray: lockDash }" />
        </svg>
        <span class="stick" :style="{ transform: `translate(${telemetry.mouseX * 44}px, ${telemetry.mouseY * 44}px)` }" />
      </div>
      <section v-if="mapOpen" class="map-panel" aria-label="지도">
        <p>ATLAS V · 지도</p>
        <h2>태양계 지도</h2>
        <dl>
          <dt>초점</dt><dd>{{ mapFocus }}</dd>
          <dt>락온</dt><dd>{{ telemetry.lockedName || "없음" }}</dd>
          <dt>속도</dt><dd>{{ telemetry.speed?.toLocaleString("ko-KR") }} km/h</dd>
        </dl>
        <p class="map-hint">드래그 회전 · 휠 확대 · 이름 클릭 초점 · 더블클릭 락온</p>
        <div class="map-actions">
          <button type="button" class="primary" @click="setMap(false)">닫기 ({{ key("map") }})</button>
        </div>
      </section>
      <div v-if="ladderLines.length && !mapOpen" class="pitch-ladder-mask" aria-hidden="true">
        <div class="pitch-ladder" :style="ladderStyle">
          <div v-for="line in ladderLines" :key="line.angle" class="rung" :class="{ horizon: line.horizon, below: line.below }" :style="{ top: line.top }">
            <span v-if="line.label">{{ line.label }}</span>
          </div>
        </div>
      </div>
      <div v-if="markerStyle && !mapOpen" class="landing-marker" :class="{ blocked: !telemetry.landingMarker.ok }" :style="markerStyle" aria-hidden="true">
        <svg viewBox="0 0 40 40"><path d="M20 3 L37 20 L20 37 L3 20 Z" /><circle cx="20" cy="20" r="3" /></svg>
        <span>{{ telemetry.landingMarker.ok ? markerDistance : telemetry.landingMarker.reason }}</span>
      </div>
      <!-- 비행 HUD(화면 중앙): 비행경로 표지·받음각 눈금·속력·전파 고도·수직 속도. 지면 가까이·대기 안에서만 -->
      <div v-if="hud && !mapOpen && !photoMode && (hud.thirdPerson || hud.glass)" class="flight-hud" :class="[hudTone, hud.thirdPerson ? 'third' : 'first']" :style="hudClip" aria-hidden="true">
        <div v-if="hud.fpm" class="fpm" :class="{ clamped: hud.fpm.clamped }" :style="{ left: `${hud.fpm.x * 100}%`, top: `${hud.fpm.y * 100}%` }">
          <svg viewBox="-34 -20 68 40"><circle r="7" /><path d="M-26 0 H-7 M7 0 H26 M0 -7 V-16" /></svg>
          <div v-if="!hud.airless && !hud.onGround" class="aoa-scale">
            <i class="band" /><i class="caret" :style="{ top: `${aoaPosition}%` }" />
          </div>
        </div>
        <div class="hud-box left">
          <span>속력</span><strong>{{ hud.speedKmh }}</strong><small>km/h</small>
          <div v-if="hud.vrKmh && hud.onGround" class="vr-bar"><i :style="{ width: `${Math.min(100, hud.speedKmh / hud.vrKmh * 100)}%` }" /><em>V<sub>R</sub> {{ hud.vrKmh }}</em></div>
        </div>
        <div class="hud-box right">
          <span>전파 고도</span><strong>{{ hud.radar ?? "—" }}</strong><small>m</small>
          <div class="vs" :class="sinkTone"><span>수직 속도</span><b>{{ hud.vs > 0 ? "+" : "" }}{{ hud.vs.toFixed(1) }}</b><small>m/s</small></div>
          <div class="sink-bar"><i :style="{ height: `${Math.min(100, Math.max(0, -hud.vs) / 10 * 100)}%` }" /><hr /></div>
        </div>
      </div>
      <div v-if="takeoffCue && !mapOpen && !photoMode" class="takeoff-cue" role="status" aria-live="polite">
        <strong>V<sub>R</sub> · 이륙 가능</strong>
        <span>{{ takeoffCue }}</span>
      </div>
      <div v-if="landPrompt && !mapOpen" class="land-prompt" role="status">
        <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" class="track" /><circle cx="22" cy="22" r="18" class="fill" :style="{ strokeDasharray: `${(telemetry.landing?.hold || 0) * 113.1} 113.1` }" /></svg>
        <span>{{ landPrompt }}</span>
      </div>
      <div v-if="waypointStyle && !mapOpen && !photoMode" class="waypoint-marker" :class="[telemetry.waypoint.kind, { edge: !telemetry.waypoint.onScreen }]" :style="waypointStyle" aria-hidden="true">
        <svg v-if="telemetry.waypoint.onScreen" viewBox="0 0 40 40"><path d="M20 4 L36 20 L20 36 L4 20 Z" /><path d="M20 12 L28 20 L20 28 L12 20 Z" class="inner" /></svg>
        <svg v-else viewBox="0 0 40 40" :style="{ transform: `rotate(${-telemetry.waypoint.angle}deg)` }"><path d="M8 8 L34 20 L8 32 L14 20 Z" /></svg>
        <span><b>{{ telemetry.waypoint.name }}</b>{{ waypointDistance }}</span>
      </div>
      <Transition name="flight-fade">
        <section v-if="missionCard && !photoMode" class="mission-card" role="status">
          <p>{{ missionCard.kind === "land" ? "명소 착륙 완료" : missionCard.kind === "route" ? "임무 경로" : "관측 지점 도착" }}<small v-if="missionCard.first"> · 기록부에 추가됨</small></p>
          <h2>{{ missionCard.name }}</h2>
          <span>{{ missionCard.bodyName }}</span>
          <div>{{ missionCard.text }}</div>
          <button v-if="(missionCard.missionIds ?? landMissions(missionCard.id)).length" type="button" class="history" @click="openPlaceHistory(missionCard.missionIds ?? landMissions(missionCard.id))">이곳의 역사</button>
          <button type="button" @click="missionCard = null">확인</button>
        </section>
      </Transition>
      <!-- 사진 모드 뷰파인더: 모서리 괄호, 삼분할선, 가운데 초점 표시, 필터·노출 표시 -->
      <div v-if="photoMode" class="viewfinder" aria-hidden="true">
        <i class="vf-corner tl" /><i class="vf-corner tr" /><i class="vf-corner bl" /><i class="vf-corner br" />
        <i class="vf-third v1" /><i class="vf-third v2" /><i class="vf-third h1" /><i class="vf-third h2" />
        <i class="vf-focus" />
        <div class="vf-readout">
          <span class="vf-rec">● 사진</span>
          <span>{{ photoLook.filter }}</span>
          <span>{{ exposureText }}</span>
        </div>
        <div class="vf-filters">
          <span v-for="(name, index) in photoLook.filters" :key="name" :class="{ on: index === photoLook.filterIndex }">{{ index + 1 }} {{ name }}</span>
        </div>
      </div>
      <div v-if="photoMode" class="photo-hud" role="status">
        <strong>사진 모드</strong>
        <span>마우스 · {{ key("pitchUp") }}{{ key("pitchDown") }}{{ key("yawLeft") }}{{ key("yawRight") }} 시점</span>
        <span>{{ key("forward") }}{{ key("left") }}{{ key("reverse") }}{{ key("right") }} · {{ key("rise") }}/{{ key("descend") }} 이동 ({{ key("boost") }} 빠르게 · {{ key("precision") }} 느리게)</span>
        <span>1~5 필터 · [ ] 노출</span>
        <span>{{ key("brake") }} 찍기 · {{ key("photo") }} 또는 Esc 끝내기</span>
      </div>
      <div v-if="photoFlash" :key="photoFlash" class="photo-flash" aria-hidden="true" />
      <div v-if="photoFlash && !preferences.reduceMotion" :key="`iris-${photoFlash}`" class="photo-iris" aria-hidden="true">
        <i v-for="n in 6" :key="n" :style="{ '--a': `${n * 60}deg` }" />
      </div>
      <!-- 워프 표시: 조준점에 들어온 천체의 라벨 자체에 붙는 원. 워프 키 = 락온 + 워프 충전 -->
      <Teleport v-if="warpCue" :to="warpCue.label">
        <div class="warp-cue" :class="[warpCue.status, { locked: warpCue.locked }]" aria-hidden="true">
          <svg viewBox="-50 -50 100 100"><circle v-for="n in 3" :key="n" r="30" class="ripple" :style="{ animationDelay: `${(n - 1) * 0.6}s` }" /><circle r="38" class="charge" :style="{ strokeDasharray: `${warpCue.charge * 238.8} 238.8` }" /></svg>
          <div class="warp-cue-text">
            <span>{{ formatHudDistance(warpCue.distance) }}</span>
            <em>{{ warpCueAction }}</em>
          </div>
        </div>
      </Teleport>
      <div v-if="lockNotice" class="lock-notice" role="status">{{ lockNotice }}</div>
      <div v-if="borgScan" class="borg-scan" aria-hidden="true" />
      <!-- CSS 1인칭 콕핏 HUD 오버레이: 3D 계기판 대신 초선명 HTML/CSS 계기 패널 표시 -->
      <section v-if="showCssCockpit" class="css-cockpit-hud" aria-label="1인칭 계기판 HUD">
        <article class="css-cockpit-panel">
          <header><span>TARGET · SCAN</span><small>{{ cssCockpitTarget?.kind || "대기" }}</small></header>
          <strong>{{ cssCockpitTarget?.name || "조준 대상 없음" }}</strong>
          <dl>
            <div><dt>거리</dt><dd>{{ formatHudDistance(cssCockpitTarget?.distance) }}</dd></div>
            <div>
              <dt>스캔</dt>
              <dd v-if="telemetry.focus?.scan?.scanned" class="ok">완료</dd>
              <dd v-else-if="telemetry.focus?.scan?.progress">{{ Math.round(telemetry.focus.scan.progress * 100) }}%</dd>
              <dd v-else>대기</dd>
            </div>
          </dl>
        </article>
        <article class="css-cockpit-panel">
          <header><span>SPEED · DRIVE</span><small :class="{ hot: telemetry.boosting || telemetry.warping }">{{ telemetry.warping ? "WARP" : telemetry.boosting ? "BOOST" : telemetry.boostReady ? "READY" : `${telemetry.boostProgress || 0}%` }}</small></header>
          <strong>{{ telemetry.warping && telemetry.warpSpeedDigits ? telemetry.warpSpeedDigits : Math.abs(telemetry.speed || 0).toLocaleString("ko-KR") }} <small>{{ telemetry.warping ? "WARP" : "km/h" }}</small></strong>
          <div class="hud-bars">
            <label><span>THR</span><i class="track"><b :style="{ width: `${Math.min(100, Math.abs(telemetry.throttle || 0) * 100)}%` }" :class="{ rev: (telemetry.throttle || 0) < 0 }" /></i></label>
            <label><span>BST</span><i class="track"><b class="boost" :style="{ width: `${telemetry.boostProgress || 0}%` }" /></i></label>
          </div>
        </article>
        <article class="css-cockpit-panel">
          <header><span>DESTINATION</span><small>{{ telemetry.lockedName ? "LOCKED" : "FREE" }}</small></header>
          <strong>{{ telemetry.lockedName || telemetry.warpTarget || "목표 미지정" }}</strong>
          <dl>
            <div><dt>남은 거리</dt><dd>{{ formatHudDistance(telemetry.lockedDistance ?? telemetry.aimTarget?.distance) }}</dd></div>
            <div><dt>중력권</dt><dd :class="{ warn: (telemetry.well?.density || 0) > 0.01 }">{{ telemetry.well ? `${telemetry.well.name}${telemetry.well.density > 0.01 ? " · 대기" : ""}` : "심우주" }}</dd></div>
          </dl>
        </article>
        <article class="css-cockpit-panel">
          <header><span>ALTITUDE · V/S</span><small>{{ telemetry.orbiting ? "ORBIT" : telemetry.landing?.phase === "landed" ? "LANDED" : "SPACE" }}</small></header>
          <strong>{{ formatHudDistance(telemetry.altitude) }}</strong>
          <dl>
            <div><dt>강하율</dt><dd :class="{ warn: (telemetry.descentRate || 0) > 12 }">{{ telemetry.descentRate != null ? `${telemetry.descentRate.toFixed(1)} m/s` : "—" }}</dd></div>
            <div><dt>최근접 달</dt><dd>{{ formatHudDistance(telemetry.moonRange) }}</dd></div>
          </dl>
        </article>
        <article class="css-cockpit-panel">
          <header><span>RADAR · AUDIO</span><small>{{ telemetry.music?.playing ? "PLAY" : "RADIO" }}</small></header>
          <ul v-if="cssCockpitRadar.length" class="hud-radar">
            <li v-for="contact in cssCockpitRadar" :key="contact.name"><span>{{ contact.name }}</span><b>{{ formatHudDistance(contact.distance) }}</b></li>
          </ul>
          <p v-else class="hud-empty">근접 레이더 반경 내 천체 없음</p>
          <p class="hud-track" :title="telemetry.music?.title || ''">{{ telemetry.music?.title || "무음 순항 중" }}</p>
        </article>
      </section>
      <!-- 멀티백 조작석이 열린 동안에는 뒤의 조종 화면(캔버스)에 마우스 입력이 가지 않게 막는다 -->
      <!-- 독백 동안에는 막을 클릭해도 다음 줄로 넘어가고, 막이 천천히 검게 변해 조작석에 집중하게 한다 -->
      <div v-if="multivacOpen" class="modal-shield" :class="{ dim: multivacMonologue }" aria-hidden="true" @pointerdown.stop.prevent @mousedown.stop.prevent
        @click.stop.prevent="multivacConsole?.skipMonologueLine()" @dblclick.stop.prevent @wheel.stop.prevent @contextmenu.stop.prevent />
      <MultivacConsole v-if="multivacOpen" ref="multivacConsole" @monologue="on => multivacMonologue = on"
        @close="multivacOpen = false; multivacMonologue = false; canvas?.focus({ preventScroll: true })"
        @discovered="first => notify(first ? '▤ 멀티백 · 이스터에그 발견 — 코덱스에 기록됨' : '▤ 멀티백 · 이미 기록된 대답', first ? 'success' : 'info')" />
      <div v-if="!mapOpen && !photoMode && (route || hereHistory)" class="link-chips">
        <div v-if="route" class="route-chip" role="status">
          <b>{{ route.title }}</b>
          <span v-for="(leg, i) in route.legs" :key="leg.target" :class="{ done: i < route.index, now: i === route.index }">{{ leg.label }}</span>
          <button type="button" aria-label="경로 그만 따라가기" @click="endRoute">×</button>
        </div>
        <button v-if="hereHistory" type="button" class="history-chip" @click="openPlaceHistory(hereHistory.ids)">{{ hereHistory.name }} · 이곳의 역사 {{ hereHistory.ids.length }}건</button>
      </div>
      <div v-if="!captured && !menuOpen && !catalogOpen && !hangarOpen && !mapOpen" class="flight-controls">
        <strong>화면을 클릭해 조종 시작 · Esc 비행 메뉴</strong>
      </div>

      <Transition name="flight-fade">
        <div v-if="menuOpen || catalogOpen || hangarOpen" class="flight-backdrop" aria-hidden="true" @click="resumeFlight" />
      </Transition>
      <Transition name="flight-fade">
      <section v-if="menuOpen" class="flight-menu flight-main-menu" role="dialog" aria-modal="false" aria-labelledby="flight-menu-title">
        <header>
          <p>ATLAS V</p>
          <h2 id="flight-menu-title">비행 메뉴</h2>
        </header>
        <div class="flight-menu-body">
          <div class="key-group">
            <h3>키보드 · 마우스</h3>
            <dl><template v-for="[label, value] in keyboardGuide" :key="label"><dt>{{ label }}</dt><dd><kbd>{{ value }}</kbd></dd></template></dl>
          </div>
          <div class="key-group">
            <h3>게임패드 <small v-if="telemetry.gamepad">연결됨</small></h3>
            <dl><template v-for="[label, value] in gamepadGuide" :key="label"><dt>{{ label }}</dt><dd><kbd>{{ value }}</kbd></dd></template></dl>
          </div>
        </div>
        <footer class="menu-footer">
          <div class="menu-links">
            <button type="button" @click="openCatalog">천체 카탈로그</button>
            <button type="button" @click="openHangar">격납고</button>
            <button type="button" @click="startTutorial">튜토리얼</button>
            <button type="button" @click="returnToAirfield">아틀라스 비행장으로 귀환</button>
          </div>
          <button type="button" class="primary" @click="resumeFlight">비행 계속</button>
        </footer>
      </section>
      </Transition>
      <Transition name="flight-fade">
      <section v-if="hangarOpen" class="flight-menu flight-hangar" role="dialog" aria-modal="false" aria-labelledby="flight-hangar-title">
        <header>
          <p>ATLAS V</p>
          <h2 id="flight-hangar-title">격납고</h2>
        </header>
        <div class="hangar-body">
          <div class="hangar-stage">
            <canvas ref="hangarCanvas" class="hangar-canvas" aria-label="함선 미리보기. 끌어서 돌려 보고 휠로 확대해요." />
            <p class="hangar-hint">끌어서 돌리기 · 휠로 확대</p>
          </div>
          <ul class="hangar-list" role="radiogroup" aria-label="함선">
            <li v-for="ship in SHIPS" :key="ship.id">
              <button type="button" role="radio" :aria-checked="hangarPick === ship.id" :class="{ picked: hangarPick === ship.id }" @click="hangarPick = ship.id">
                <span class="hangar-name">{{ ship.name }} <small>{{ ship.role }}</small><em v-if="currentShip === ship.id">사용 중</em></span>
                <span class="hangar-summary">{{ ship.summary }}</span>
                <span class="hangar-size">전장 {{ ship.size[0] }} m · 전폭 {{ ship.size[1] }} m · 높이 {{ ship.size[2] }} m</span>
              </button>
            </li>
          </ul>
        </div>
        <p class="catalog-note">세 함선의 성능은 모두 같아요. 고른 함선은 조종석, 3인칭, 사진 모드에 모두 반영돼요.</p>
        <footer>
          <button type="button" @click="hangarOpen = false; menuOpen = true">비행 메뉴</button>
          <button type="button" :disabled="currentShip === hangarPick" @click="chooseShip">이 함선으로 교체</button>
          <button type="button" class="primary" @click="resumeFlight">닫기</button>
        </footer>
      </section>
      </Transition>
      <Transition name="flight-fade">
      <section v-if="catalogOpen" class="flight-menu flight-catalog" role="dialog" aria-modal="false" aria-labelledby="flight-catalog-title">
        <header>
          <p>ATLAS V</p>
          <h2 id="flight-catalog-title">천체 카탈로그</h2>
        </header>
        <nav class="catalog-tabs" role="tablist">
          <button v-for="[id, label] in [['bodies', '천체'], ['missions', '미션 · 명소'], ['log', '탐사 기록부']]" :key="id" type="button" role="tab" :aria-selected="catalogTab === id" :class="{ active: catalogTab === id }" @click="catalogTab = id">{{ label }}</button>
        </nav>
        <div v-if="catalogTab === 'missions'" class="catalog-list mission-list">
          <p class="catalog-note">목표로 정하면 그 천체(관측 지점은 그 자리)로 락온하고, 화면에 목표 표시가 떠요. 착륙 미션은 표시된 곳 근처에 착륙하면 완료돼요.</p>
          <p v-if="activeWaypointId" class="catalog-note">지금 목표: <b>{{ waypointList.find(item => item.id === activeWaypointId)?.name }}</b> <button type="button" class="catalog-more" @click="clearWaypoint">목표 해제</button></p>
          <section v-for="group in missionGroups" :key="group.title">
            <h3>{{ group.title }} <small>{{ group.items.filter(item => odysseyProgress.missions[item.id]).length }}/{{ group.items.length }}</small></h3>
            <ul>
              <li v-for="item in group.items" :key="item.id">
                <button type="button" class="mission-item" :class="{ done: odysseyProgress.missions[item.id], active: item.id === activeWaypointId }" :title="item.text" @click="chooseWaypoint(item)">
                  <span>{{ odysseyProgress.missions[item.id] ? "✓" : item.kind === "land" ? "◇" : "✦" }} {{ item.name }}</span>
                  <small>{{ odysseyProgress.missions[item.id] ? "완료" : item.bodyName }}</small>
                </button>
              </li>
            </ul>
          </section>
        </div>
        <div v-else-if="catalogTab === 'log'" class="catalog-list log-list">
          <dl class="log-summary">
            <template v-for="stage in STAGES" :key="stage"><dt>{{ STAGE_LABELS[stage] }}</dt><dd>{{ logSummary.counts[stage] }}<small>/{{ logSummary.total }}</small></dd></template>
            <dt>미션</dt><dd>{{ logSummary.missions }}<small>/{{ logSummary.missionTotal }}</small></dd>
            <dt>사진</dt><dd>{{ logSummary.photos }}</dd>
          </dl>
          <p class="catalog-note">천체 가까이 가면 발견, 중력장에 들어가면 근접, 내려앉으면 착륙으로 기록돼요. 조준점에 천체를 2.5초 두면 스캔해요.</p>
          <ul>
            <li v-for="item in logBodies" :key="item.id" class="log-body">
              <span>{{ item.name }}</span>
              <span class="stages"><i v-for="stage in STAGES" :key="stage" :class="{ on: stagesOf(item.id).includes(stage) }">{{ STAGE_LABELS[stage] }}</i></span>
            </li>
          </ul>
          <p v-if="!logBodies.length" class="catalog-empty">아직 기록이 없어요. 가까운 달부터 가 보세요.</p>
        </div>
        <template v-else>
        <input ref="catalogSearch" v-model="catalogQuery" type="search" class="catalog-search" placeholder="달, 화성, 타이탄" aria-label="천체 검색" />
        <div class="catalog-list">
          <section v-for="group in filteredCatalog" :key="group.title">
            <h3>{{ group.title }} <small>{{ group.items.length.toLocaleString("ko-KR") }}</small></h3>
            <ul>
              <li v-for="item in group.shown" :key="item.id">
                <button type="button" @click="lockFromCatalog(item)"><span>{{ item.name }} <i v-if="stagesOf(item.id).length" class="stage-dots" :title="stagesOf(item.id).map(stage => STAGE_LABELS[stage]).join(' · ')"><b v-for="stage in STAGES" :key="stage" :class="{ on: stagesOf(item.id).includes(stage) }" /></i></span><small>{{ item.kind }}</small></button>
              </li>
            </ul>
            <button v-if="group.shown.length < group.items.length" type="button" class="catalog-more" @click="showMore(group.title)">
              {{ (group.items.length - group.shown.length).toLocaleString("ko-KR") }}개 더 보기
            </button>
          </section>
          <p v-if="!filteredCatalog.length" class="catalog-empty">찾는 천체가 없어요.</p>
        </div>
        </template>
        <footer>
          <button type="button" @click="catalogOpen = false; menuOpen = true">비행 메뉴</button>
          <button type="button" class="primary" @click="resumeFlight">닫기</button>
        </footer>
      </section>
      </Transition>
    </template>
  </main>
</template>

<style scoped>
.odyssey-view {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: #070b14;
  color: #e6f5ff;
}
.odyssey-view:has(.flight-hangar) { z-index: 320; }
.canopy-shutter { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.shutter {
  position: absolute; left: 0; right: 0; height: 50.5%;
  background: linear-gradient(180deg, #121a28, #0a0f18 60%, #1a2333);
  animation: canopy-open 1.25s cubic-bezier(.7, 0, .25, 1) .35s both;
}
.shutter-top { top: 0; border-bottom: 2px solid #ff9a4a; box-shadow: 0 0 22px #ff9a4a88; display: grid; place-items: end center; }
.shutter-top span { margin-bottom: 18px; color: #ff9a4a; letter-spacing: .5em; font: 600 14px/1 system-ui, sans-serif; opacity: .85; }
.shutter-bottom { bottom: 0; border-top: 2px solid #ff9a4a; box-shadow: 0 0 22px #ff9a4a88; --dir: 1; }
.shutter-top { --dir: -1; }
@keyframes canopy-open {
  0% { transform: translateY(0); }
  12% { transform: translateY(calc(var(--dir) * -0.6%)); }
  100% { transform: translateY(calc(var(--dir) * 102%)); }
}
.flight-canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.flight-canvas:focus-visible { outline: 2px solid #71d9ee; outline-offset: -2px; }
.flight-controls {
  position: absolute;
  top: 20px;
  display: grid;
  gap: 5px;
  color: #bfd0e4;
  text-shadow: 0 1px 3px #000;
  pointer-events: none;
  font-size: 13px;
}
.flight-controls { right: 20px; text-align: right; }
.flight-controls kbd { font: inherit; color: #eef8ff; }
.odyssey-labels :deep(.canvas-body-object) { pointer-events: none; }
.odyssey-labels :deep(p) { margin: 0; transform: translate(-50%, -50%); }
.warp-exit {
  position: absolute;
  top: calc(50% + 34px);
  left: 50%;
  transform: translateX(-50%);
  color: #ffd79a;
  font: 500 14px/1.3 system-ui, sans-serif;
  text-shadow: 0 1px 3px #000;
  pointer-events: none;
}
.aim {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 16px;
  height: 16px;
  transform: translate(-50%, -50%);
  pointer-events: none;
  border: 1px solid #a8dbf5bb;
  border-radius: 50%;
}
.stick { position: absolute; inset: 5px; border-radius: 50%; background: #b5f1ff; }
.pitch-ladder { position: absolute; inset: 0; pointer-events: none; transform-origin: 50% 50%; }
/* 조종석 계기 위로는 그리지 않는다: 아래쪽은 계기판 윗선 전에 흐려진다 */
.pitch-ladder-mask { position: absolute; inset: 0; pointer-events: none; overflow: hidden; -webkit-mask-image: linear-gradient(to bottom, transparent 6%, #000 16%, #000 50%, transparent 60%); mask-image: linear-gradient(to bottom, transparent 6%, #000 16%, #000 50%, transparent 60%); }
.pitch-ladder .rung { position: absolute; left: 50%; width: 300px; margin-left: -150px; height: 0; border-top: 1px solid rgba(210, 225, 240, 0.45); }
.pitch-ladder .rung.below { border-top-style: dashed; }
.pitch-ladder .rung.horizon { width: 520px; margin-left: -260px; border-top-color: rgba(230, 240, 250, 0.7); }
.pitch-ladder .rung span { position: absolute; left: calc(100% + 40px); top: -0.7em; color: rgba(210, 225, 240, 0.7); font: 500 15px "JetBrains Mono", Consolas, monospace; }
.landing-marker { position: absolute; width: 34px; height: 34px; transform: translate(-50%, -50%); pointer-events: none; color: #6ff0b4; }
.landing-marker svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 2.5; filter: drop-shadow(0 0 4px currentColor); }
.landing-marker circle { fill: currentColor; stroke: none; }
.landing-marker span { position: absolute; left: 50%; top: 100%; transform: translateX(-50%); margin-top: 4px; white-space: nowrap; font: 600 12px Pretendard, "Segoe UI", sans-serif; text-shadow: 0 0 4px #000; }
.landing-marker.blocked { color: #ff7a5c; }
.photo-mode .aim, .photo-mode .lock-name, .photo-mode .land-prompt, .photo-mode .approach-hud, .photo-mode .landing-marker, .photo-mode .pitch-ladder-mask, .photo-mode .flight-controls, .photo-mode .warp-exit { display: none !important; }
.photo-hud { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); display: flex; gap: 14px; align-items: center; padding: 8px 16px; border-radius: 999px; background: rgba(4, 10, 18, 0.55); color: #d8e8f5; font-size: 13px; pointer-events: none; white-space: nowrap; }
.photo-hud strong { color: #ffb877; }
.photo-flash { position: absolute; inset: 0; background: #fff; pointer-events: none; animation: photo-flash 0.45s ease-out forwards; }
.viewfinder { position: absolute; inset: 7vh 7vw; pointer-events: none; color: #f3f6fb; }
.vf-corner { position: absolute; width: 44px; height: 44px; border: 2px solid currentColor; opacity: .85; }
.vf-corner.tl { left: 0; top: 0; border-right: 0; border-bottom: 0; }
.vf-corner.tr { right: 0; top: 0; border-left: 0; border-bottom: 0; }
.vf-corner.bl { left: 0; bottom: 0; border-right: 0; border-top: 0; }
.vf-corner.br { right: 0; bottom: 0; border-left: 0; border-top: 0; }
.vf-third { position: absolute; background: #ffffff2e; }
.vf-third.v1, .vf-third.v2 { top: 0; bottom: 0; width: 1px; }
.vf-third.h1, .vf-third.h2 { left: 0; right: 0; height: 1px; }
.vf-third.v1 { left: 33.333%; } .vf-third.v2 { left: 66.666%; }
.vf-third.h1 { top: 33.333%; } .vf-third.h2 { top: 66.666%; }
.vf-focus { position: absolute; left: 50%; top: 50%; width: 64px; height: 42px; transform: translate(-50%, -50%); border: 1.5px solid #ffffffb0; border-radius: 4px; }
.vf-readout { position: absolute; left: 56px; top: 10px; display: flex; gap: 14px; font: 600 12px/1 ui-monospace, monospace; letter-spacing: .04em; text-shadow: 0 1px 3px #000a; }
.vf-rec { color: #ff6b5b; }
.vf-filters { position: absolute; right: 56px; top: 10px; display: flex; gap: 8px; font-size: 11px; text-shadow: 0 1px 3px #000a; }
.vf-filters span { opacity: .45; }
.vf-filters span.on { opacity: 1; color: #ffb877; }
/* 조리개 애니메이션: 여섯 장의 날개가 닫혔다가 열린다 */
.photo-iris { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.photo-iris i { position: absolute; left: 50%; top: 50%; width: 150vmax; height: 150vmax; background: #05070b; transform-origin: 0 0;
  transform: rotate(var(--a)) translate(62vmax, -75vmax); animation: iris-blade 0.42s cubic-bezier(.5, 0, .3, 1) forwards; }
@keyframes iris-blade {
  0% { transform: rotate(var(--a)) translate(62vmax, -75vmax); }
  45% { transform: rotate(var(--a)) translate(-1vmax, -75vmax); }
  100% { transform: rotate(var(--a)) translate(62vmax, -75vmax); }
}
@keyframes photo-flash { from { opacity: 0.85; } to { opacity: 0; } }
.waypoint-marker { position: absolute; width: 30px; height: 30px; transform: translate(-50%, -50%); pointer-events: none; color: #c9a2ff; }
.waypoint-marker.view { color: #ffd27a; }
.waypoint-marker svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 2.5; filter: drop-shadow(0 0 4px currentColor); }
.waypoint-marker .inner { fill: currentColor; opacity: 0.35; stroke: none; }
.waypoint-marker.edge svg { fill: currentColor; stroke: none; }
.waypoint-marker span { position: absolute; left: 50%; top: 100%; transform: translateX(-50%); margin-top: 4px; display: flex; flex-direction: column; align-items: center; white-space: nowrap; font: 500 12px Pretendard, "Segoe UI", sans-serif; text-shadow: 0 0 4px #000; }
.waypoint-marker span b { font-weight: 700; }
.mission-card { position: absolute; right: 28px; top: 90px; width: min(360px, 80vw); padding: 18px 20px; border: 1px solid rgba(201, 162, 255, 0.5); border-radius: 14px; background: rgba(8, 10, 22, 0.88); color: #e6ecf5; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.45); }
.mission-card p { margin: 0; color: #c9a2ff; font-size: 12px; letter-spacing: 0.06em; }
.mission-card p small { color: #8fa2b8; }
.mission-card h2 { margin: 6px 0 2px; font-size: 22px; }
.mission-card > span { color: #8fa2b8; font-size: 13px; }
.mission-card div { margin: 12px 0 14px; font-size: 14px; line-height: 1.6; }
.mission-card button { padding: 6px 16px; border: 1px solid #c9a2ff; border-radius: 999px; background: transparent; color: #e6ecf5; cursor: pointer; }
.catalog-tabs { display: flex; gap: 6px; margin: 0 0 12px; }
.catalog-tabs button { flex: 1; padding: 8px 0; border: 1px solid rgba(127, 182, 204, 0.3); border-radius: 8px; background: transparent; color: #9fb8cc; cursor: pointer; }
.catalog-tabs button.active { border-color: #5fd4f0; color: #e9f6ff; background: rgba(95, 212, 240, 0.12); }
.catalog-note { margin: 0 0 10px; color: #8fa2b8; font-size: 13px; line-height: 1.5; }
.mission-item.done span { color: #6ff0b4; }
.mission-item.active { outline: 1px solid #c9a2ff; }
.stage-dots { display: inline-flex; gap: 3px; margin-left: 6px; vertical-align: middle; }
.stage-dots b { width: 6px; height: 6px; border-radius: 50%; background: rgba(127, 182, 204, 0.25); }
.stage-dots b.on { background: #6ff0b4; }
.log-summary { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin: 0 0 12px; text-align: center; }
.log-summary dt { grid-row: 1; color: #8fa2b8; font-size: 12px; }
.log-summary dd { grid-row: 2; margin: 0; color: #e9f6ff; font: 600 20px "JetBrains Mono", Consolas, monospace; }
.log-summary dd small { color: #6c8094; font-size: 12px; }
.log-body { display: flex; justify-content: space-between; gap: 10px; padding: 6px 2px; border-bottom: 1px solid rgba(127, 182, 204, 0.12); color: #d8e8f5; }
.log-body .stages { display: flex; gap: 4px; }
.log-body i { padding: 1px 6px; border-radius: 6px; font-style: normal; font-size: 11px; color: #5c7086; border: 1px solid rgba(127, 182, 204, 0.2); }
.log-body i.on { color: #0b1a14; background: #6ff0b4; border-color: #6ff0b4; }
.map-labels :deep(.map-waypoint) { color: #c9a2ff; }
.map-labels :deep(.map-waypoint.view) { color: #ffd27a; }
.map-labels :deep(.map-waypoint.done) { opacity: 0.6; }
.map-labels :deep(.map-waypoint.active) { color: #fff; background: #3a2a5ae0; }
.land-prompt { position: absolute; left: 50%; bottom: 14%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 10px; border: 1px solid rgba(95, 212, 240, 0.5); border-radius: 999px; background: rgba(4, 12, 20, 0.62); color: #cfefff; font-size: 14px; letter-spacing: 0.02em; pointer-events: none; }
.takeoff-cue { position: absolute; left: 50%; top: 9%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 22px; border: 1px solid rgba(120, 240, 170, 0.6); border-radius: 10px; background: rgba(4, 20, 12, 0.66); color: #c9ffe0; font-size: 13px; pointer-events: none; animation: takeoff-cue-in 0.35s ease-out; }
.takeoff-cue strong { color: #7dffb4; font-size: 17px; letter-spacing: 0.12em; }
@keyframes takeoff-cue-in { from { opacity: 0; transform: translate(-50%, -6px); } to { opacity: 1; transform: translateX(-50%); } }
@media (prefers-reduced-motion: reduce) { .takeoff-cue { animation: none; } }
.land-prompt svg { width: 26px; height: 26px; transform: rotate(-90deg); }
.flight-hud { position: absolute; inset: 0; pointer-events: none; --hud: #7dffb4; color: var(--hud); font: 600 13px "JetBrains Mono", Consolas, monospace; text-shadow: 0 0 6px rgba(0, 0, 0, 0.7); }
.flight-hud.danger { --hud: #ff7a6b; }
.flight-hud .fpm { position: absolute; width: 68px; height: 40px; margin: -20px 0 0 -34px; }
.flight-hud .fpm svg { width: 100%; height: 100%; overflow: visible; fill: none; stroke: var(--hud); stroke-width: 2; filter: drop-shadow(0 0 3px rgba(0, 0, 0, 0.8)); }
.flight-hud .fpm.clamped { opacity: 0.45; }
.flight-hud .aoa-scale { position: absolute; left: 80px; top: -38px; width: 6px; height: 116px; border: 1px solid color-mix(in srgb, var(--hud) 60%, transparent); }
.flight-hud .aoa-scale .band { position: absolute; left: 0; right: 0; top: 40%; height: 24%; background: color-mix(in srgb, var(--hud) 35%, transparent); }
.flight-hud .aoa-scale .caret { position: absolute; left: -7px; width: 0; height: 0; margin-top: -5px; border: 5px solid transparent; border-left: 7px solid var(--hud); }
.flight-hud .hud-box { position: absolute; top: 50%; display: grid; gap: 2px; min-width: 112px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--hud) 55%, transparent); background: rgba(2, 14, 8, 0.35); transform: translateY(-50%); }
.flight-hud .hud-box.left { right: calc(50% + 250px); text-align: right; }
.flight-hud .hud-box.right { left: calc(50% + 250px); }
.flight-hud .hud-box > span, .flight-hud .vs span { font-size: 10px; font-weight: 500; opacity: 0.75; }
.flight-hud .hud-box strong { font-size: 24px; line-height: 1.1; font-variant-numeric: tabular-nums; }
.flight-hud .hud-box small { font-size: 10px; opacity: 0.75; }
.flight-hud .vr-bar { position: relative; height: 6px; margin-top: 4px; border: 1px solid color-mix(in srgb, var(--hud) 55%, transparent); }
.flight-hud .vr-bar i { position: absolute; inset: 0 auto 0 0; background: var(--hud); }
.flight-hud .vr-bar em { position: absolute; right: 0; top: 8px; font-size: 10px; font-style: normal; }
.flight-hud .vs { display: flex; align-items: baseline; gap: 4px; margin-top: 6px; }
.flight-hud .vs b { font-size: 16px; font-variant-numeric: tabular-nums; }
.flight-hud .vs.caution { color: #ffd36b; }
.flight-hud .vs.danger { color: #ff7a6b; }
.flight-hud .sink-bar { position: absolute; right: -14px; top: 4px; bottom: 4px; width: 6px; border: 1px solid color-mix(in srgb, var(--hud) 55%, transparent); }
.flight-hud .sink-bar i { position: absolute; left: 0; right: 0; top: 0; background: var(--hud); }
.flight-hud .sink-bar hr { position: absolute; left: -4px; right: -4px; top: 70%; margin: 0; border: 0; border-top: 2px solid #ff7a6b; }
.flight-hud.first { color: var(--hud); }
.flight-hud.first .hud-box { min-width: 0; padding: 2px 6px; border: 0; border-left: 2px solid color-mix(in srgb, var(--hud) 70%, transparent); background: none; }
.flight-hud.first .hud-box.left { right: calc(50% + 120px); border-left: 0; border-right: 2px solid color-mix(in srgb, var(--hud) 70%, transparent); }
.flight-hud.first .hud-box.right { left: calc(50% + 120px); }
.flight-hud.first .hud-box strong { font-size: 20px; }
.flight-hud.first .sink-bar { right: -10px; }
.warp-cue { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; color: #9fe8ff; font: 600 12px "JetBrains Mono", Consolas, monospace; text-shadow: 0 0 6px #000c; }
.warp-cue svg { position: absolute; left: -32px; top: -32px; width: 64px; height: 64px; overflow: visible; fill: none; stroke: currentColor; filter: drop-shadow(0 0 4px #39c6ffaa); animation: warp-cue-in .25s ease-out; }
.warp-cue .ripple { stroke-width: 2; transform-box: fill-box; transform-origin: center; animation: warp-cue-ripple 1.8s ease-out infinite; opacity: 0; }
.warp-cue .charge { stroke: #ffffff; stroke-width: 3; transform: rotate(-90deg); }
.warp-cue-text { position: absolute; left: 38px; top: 8px; display: grid; gap: 1px; white-space: nowrap; }
.warp-cue-text em { font-style: normal; font-weight: 500; color: #ffd27a; }
.warp-cue.ready, .warp-cue.charging { color: #6fffd2; }
.warp-cue.charging .ripple { animation-duration: .9s; }
.warp-cue.locked svg { stroke: #ff9a4a; }
@keyframes warp-cue-in { from { transform: scale(1.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes warp-cue-ripple { 0% { transform: scale(.35); opacity: .9; } 100% { transform: scale(1.35); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .warp-cue svg, .warp-cue .ripple { animation: none !important; } .warp-cue .ripple { opacity: .8; } }
.photo-mode .warp-cue { display: none !important; }
.land-prompt .track { fill: none; stroke: rgba(95, 212, 240, 0.25); stroke-width: 4; }
.land-prompt .fill { fill: none; stroke: #5fd4f0; stroke-width: 4; }
.lock-gauge { position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; transform: translate(-50%, -50%) rotate(-90deg); overflow: visible; }
.lock-track { fill: none; stroke: #ffffff1f; stroke-width: 2; }
.lock-fill { fill: none; stroke: #ffb054; stroke-width: 2.5; stroke-linecap: round; filter: drop-shadow(0 0 3px #ff9a4a); }
.aim.locked { border-color: #ffb054; }
.aim.locked .lock-track { stroke: #ffb05499; }
.lock-name {
  position: absolute; top: calc(50% + 30px); left: 50%; transform: translateX(-50%);
  color: #ffc98a; font: 600 13px/1.3 system-ui, sans-serif; text-shadow: 0 1px 3px #000; pointer-events: none;
}
.flight-backdrop { position: absolute; inset: 0; background: #02050b55; backdrop-filter: blur(6px); }
.flight-fade-enter-active, .flight-fade-leave-active { transition: opacity 220ms ease; }
.flight-fade-enter-from, .flight-fade-leave-to { opacity: 0; }
.lock-notice {
  position: absolute; top: calc(50% - 64px); left: 50%; transform: translateX(-50%);
  padding: 6px 14px; border-radius: 999px; background: #0b1220cc; color: #ffd2a6;
  font: 600 14px/1.3 system-ui, sans-serif; pointer-events: none;
}
.flight-hangar { width: min(880px, calc(100vw - 48px)); grid-template-rows: auto minmax(0, 1fr) auto auto; height: min(620px, calc(100vh - 160px)); overflow: hidden; }
.hangar-body { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(240px, 1fr); gap: 16px; min-height: 0; }
.hangar-stage { position: relative; min-height: 260px; border: 1px solid #ffffff1f; border-radius: 14px; background: radial-gradient(ellipse at 50% 70%, #1d2a36 0%, #0a1018 75%); overflow: hidden; }
.hangar-canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; touch-action: none; }
.hangar-canvas:active { cursor: grabbing; }
.hangar-hint { position: absolute; left: 12px; bottom: 8px; margin: 0; color: #7f97aa; font-size: 12px; pointer-events: none; }
.hangar-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; align-content: start; overflow: auto; }
.hangar-list button { width: 100%; display: grid; gap: 4px; text-align: left; padding: 12px 14px; border: 1px solid #ffffff1f; border-radius: 12px; background: #ffffff08; color: #d8e8f5; font: inherit; cursor: pointer; }
.hangar-list button:hover { background: #ffffff12; }
.hangar-list button.picked { border-color: #ff9a4a; background: #ff9a4a1a; }
.hangar-name { font-weight: 600; font-size: 15px; display: flex; align-items: baseline; gap: 6px; }
.hangar-name small { color: #8fa6b8; font-weight: 400; font-size: 12px; }
.hangar-name em { margin-left: auto; font-style: normal; font-size: 11px; color: #ffc98a; border: 1px solid #ffb05466; border-radius: 999px; padding: 1px 8px; }
.hangar-summary { font-size: 13px; color: #a9bccb; line-height: 1.45; }
.hangar-size { font-size: 12px; color: #7f97aa; }
@media (max-width: 720px) { .hangar-body { grid-template-columns: 1fr; } .hangar-stage { min-height: 200px; } }
.flight-catalog { width: min(720px, calc(100vw - 48px)); grid-template-rows: auto auto minmax(0, 1fr) auto; height: calc(100vh - 160px); overflow: hidden; }
.catalog-search { width: 100%; box-sizing: border-box; padding: 10px 14px; border: 1px solid #ffffff2e; border-radius: 12px; background: #ffffff0d; color: #e6f5ff; font: inherit; }
.catalog-list { overflow: auto; display: grid; gap: 14px; align-content: start; padding-right: 4px; }
.catalog-list h3 small { margin-left: 6px; color: #7f97aa; font-weight: 400; }
.catalog-list ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 4px; }
.catalog-list li button { width: 100%; display: flex; justify-content: space-between; gap: 8px; padding: 6px 10px; border: 1px solid transparent; border-radius: 8px; background: #ffffff08; color: #e6f5ff; font: inherit; text-align: left; cursor: pointer; }
.catalog-list li button:hover { border-color: #ff9a4a88; background: #ff9a4a1a; }
.catalog-list li span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.catalog-list li small { flex: none; color: #7fb6cc; }
.catalog-more { margin-top: 6px; padding: 4px 10px; border: 0; background: none; color: #ffb877; font: inherit; cursor: pointer; }
.catalog-empty { color: #b7d0e2; }
.map-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.map-labels :deep(.map-label) {
  position: absolute; left: 0; top: 0; margin: 10px 0 0 8px; padding: 1px 6px;
  border: 0; border-radius: 6px; background: #0b1220b3; color: #cfe3f2;
  font: 12px/1.4 system-ui, sans-serif; white-space: nowrap; cursor: pointer; pointer-events: auto;
}
.map-labels :deep(.map-label:hover) { color: #fff; background: #1b2a40e0; }
.map-labels :deep(.map-label.focused) { color: #9fe6f7; }
.map-labels :deep(.map-label.locked) { color: #ffb877; }
.map-panel {
  position: absolute; top: 20px; left: 20px; width: 260px; padding: 16px 18px;
  border: 1px solid #ffffff26; border-radius: 14px; background: #0b1220d9; backdrop-filter: blur(10px);
  color: #e6f5ff; font: 13px/1.5 system-ui, sans-serif;
}
.map-panel > p:first-child { margin: 0; color: #ff9a4a; letter-spacing: .25em; font-size: 11px; }
.map-panel h2 { margin: 2px 0 10px; font-size: 18px; font-weight: 600; }
.map-panel dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 0 0 10px; }
.map-panel dt { color: #7fb6cc; }
.map-panel dd { margin: 0; text-align: right; }
.map-hint { margin: 0 0 10px; color: #9fb4c6; font-size: 12px; }
.map-actions { display: flex; gap: 8px; justify-content: flex-end; }
.map-actions button { padding: 6px 12px; border: 1px solid #ffffff33; border-radius: 9px; background: #ffffff0f; color: #e6f5ff; font: inherit; cursor: pointer; }
.map-actions button.primary { border-color: #ff9a4a; background: #ff9a4a26; color: #ffd2a6; }
.flight-menu {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  width: min(820px, calc(100vw - 48px)); max-height: calc(100vh - 120px); overflow: auto;
  display: grid; gap: 14px; padding: 20px 26px;
  border: 1px solid #ffffff26; border-radius: 18px;
  background: #0b1220e0; backdrop-filter: blur(14px);
  color: #e6f5ff; font: 13px/1.45 system-ui, sans-serif;
}
.flight-menu header p { margin: 0; color: #ff9a4a; letter-spacing: .3em; font-size: 12px; }
.flight-menu h2 { margin: 2px 0 0; font-size: 22px; font-weight: 600; }
.flight-menu h3 { margin: 0 0 8px; color: #7fb6cc; font-size: 13px; font-weight: 600; }
.flight-menu h3 small { margin-left: 6px; color: #9ee2b8; font-weight: 500; }
.flight-menu-body { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
.flight-menu dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 14px; margin: 0 0 12px; }
.flight-menu dt { color: #b7d0e2; }
.flight-menu dd { margin: 0; text-align: right; }
.flight-menu kbd { padding: 1px 7px; border: 1px solid #ffffff2e; border-radius: 6px; background: #ffffff0d; font: 12px/1.6 system-ui, sans-serif; color: #f1f8ff; }
.flight-menu ul { margin: 0; padding-left: 18px; display: grid; gap: 4px; color: #cfe0ee; }
.flight-menu footer { display: flex; gap: 10px; justify-content: flex-end; }
.flight-menu button { padding: 8px 16px; border: 1px solid #ffffff33; border-radius: 10px; background: #ffffff0f; color: #e6f5ff; font: inherit; cursor: pointer; }
.flight-menu button:hover { background: #ffffff1f; }
.flight-menu button.primary { border-color: #ff9a4a; background: #ff9a4a26; color: #ffd2a6; }
@media (max-width: 720px) { .flight-menu-body { grid-template-columns: 1fr; } }
/* 비행 메뉴: 조작 키 두 묶음 + 아래 버튼 줄 */
.flight-main-menu { width: min(760px, calc(100vw - 48px)); gap: 18px; padding: 24px 28px; }
.flight-main-menu .flight-menu-body { gap: 16px; align-items: start; }
.flight-main-menu .key-group { padding: 14px 16px; border: 1px solid #ffffff14; border-radius: 12px; background: #ffffff06; }
.flight-main-menu .key-group h3 { margin-bottom: 10px; }
.flight-main-menu dl { gap: 0; margin: 0; }
.flight-main-menu dt, .flight-main-menu dd { padding: 5px 0; border-top: 1px solid #ffffff0d; }
.flight-main-menu dl > dt:first-of-type, .flight-main-menu dl > dd:first-of-type { border-top: 0; }
.flight-main-menu .menu-footer { justify-content: space-between; align-items: center; padding-top: 14px; border-top: 1px solid #ffffff14; }
.flight-main-menu .menu-links { display: flex; gap: 8px; flex-wrap: wrap; }
.flight-main-menu button { white-space: nowrap; }
.flight-main-menu button.primary { padding: 9px 22px; }
.flight-error { position: absolute; top: 50%; width: 100%; text-align: center; }
/* 하이브리드 3D 콕핏: 네이티브 100% 해상도 HTML 계기판 원근 투영 레이어 (backdrop-filter 미사용) */
.cockpit-projected-layer { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.projected-screen {
  position: absolute; left: 0; top: 0; display: none; flex-direction: column;
  box-sizing: border-box; padding: 14px 18px; transform-origin: 0 0; overflow: hidden;
  border-radius: 6px;
  background: linear-gradient(180deg, #0b2030, #061420);
  color: #f4fbff;
  font-family: Pretendard, "Segoe UI", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: geometricPrecision;
  will-change: transform;
}
/* 중앙 목적지 화면은 3D 홀로그램/항법구 돔을 가리지 않도록 배경을 투명하게 두고 상단 60% 안전 영역에만 텍스트를 배치한다 */
.projected-screen.ps-dest { background: transparent; padding-top: 12px; padding-bottom: 0; }
.ps-dest-safe { height: 60%; display: flex; flex-direction: column; overflow: hidden; }
.ps-dest-safe .ps-title { margin-bottom: 5px; padding-bottom: 4px; }
.ps-dest-safe .ps-dest-name { font-size: 22px; }
.ps-dest-safe .ps-empty { margin-top: 6px; font-size: 15px; line-height: 1.3; }
.ps-dest-safe .ps-dest-foot { margin-top: 4px; }
.ps-dest-safe .ps-well-banner { margin-top: 6px; padding: 4px 8px; font-size: 12.5px; }
.ps-title {
  flex: 0 0 auto; padding-bottom: 6px; margin-bottom: 8px;
  border-bottom: 2px solid #1e3e58;
  color: #8cd9ee; font-size: 16px; font-weight: 600; line-height: 1.1; letter-spacing: 0.02em;
}
.ps-main { font-size: 32px; font-weight: 700; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-sub-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 4px; font-size: 16px; }
.ps-label { color: #8cd9ee; font-size: 15px; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-val { color: #f4fbff; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-val-lg { color: #f4fbff; font: 700 18px/1.2 "JetBrains Mono", Consolas, monospace; font-variant-numeric: tabular-nums; }
.ps-metrics { margin-top: auto; display: grid; gap: 6px; color: #c6e4ef; font: 500 17px/1.25 "JetBrains Mono", Consolas, monospace; font-variant-numeric: tabular-nums; }
.ps-hint { margin-top: 8px; color: #8cd9ee; font-size: 13px; }
.ps-empty { margin-top: 12px; color: #c6e4ef; font-size: 17px; line-height: 1.4; }
.ps-scan-rows { margin-top: 6px; display: grid; gap: 4px; }
.ps-scan-row { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; align-items: center; }
.ps-skeleton { display: block; height: 8px; border-radius: 2px; background: #1c3a52; }
.ps-speed { margin-top: 4px; font: 700 44px/1.05 "JetBrains Mono", Consolas, monospace; font-variant-numeric: tabular-nums; color: #f4fbff; }
.ps-unit { margin-top: 4px; margin-bottom: 10px; }
.ps-bar { width: 100%; height: 11px; background: #18324a; border-radius: 2px; overflow: hidden; }
.ps-bar.ps-bar-thin { height: 7px; margin: 6px 0; }
.ps-bar b { display: block; height: 100%; }
.ps-bar b.orange { background: #ff9a4a; }
.ps-bar b.cyan { background: #5fd4f0; }
.ps-status { margin-top: 10px; font-size: 16px; font-weight: 600; color: #c6e4ef; }
.ps-status.accent, .ps-accent { color: #ffb877; }
.ps-orange { color: #ff9a4a; font-weight: 700; }
.ps-cyan { color: #5fd4f0; font-weight: 600; }
.ps-dest-grid { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.ps-dest-name { color: #ffb877; font-size: 26px; font-weight: 700; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-dest-meta { text-align: right; flex: 0 0 auto; }
.ps-eta { color: #c6e4ef; font: 500 13px/1.25 "JetBrains Mono", Consolas, monospace; }
.ps-dest-foot { margin-top: auto; display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
.ps-well-banner {
  margin-top: 8px; padding: 5px 10px; border: 1px solid #5fd4f080; border-radius: 4px;
  background: rgba(14, 40, 56, 0.9); color: #d8f4ff; font-size: 13px; font-weight: 600; text-align: center;
}
.ps-range-body { flex: 1 1 auto; display: flex; gap: 12px; min-height: 0; }
.ps-range-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
.ps-range-val { color: #f4fbff; font: 700 28px/1.15 "JetBrains Mono", Consolas, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ps-range-sub { font: 700 21px/1.15 "JetBrains Mono", Consolas, monospace; font-variant-numeric: tabular-nums; color: #c6e4ef; }
.ps-range-sub.accent { color: #ffb877; }
.ps-range-sub.danger { color: #ff6b5a; }
.ps-mt { margin-top: 12px; }
.ps-mt-auto { margin-top: auto; }
.ps-alt { flex: 0 0 28px; display: flex; align-items: stretch; gap: 4px; }
.ps-alt-track { position: relative; width: 16px; border: 1px solid #4a6b88; background: linear-gradient(180deg, #03060c, #0b1a2a); }
.ps-alt-air { position: absolute; left: 0; right: 0; bottom: 0; height: 90%; border-top: 2px solid #cfe9ff; background: linear-gradient(180deg, rgba(40,80,150,0.18), rgba(130,205,255,0.88)); }
.ps-alt-needle { position: absolute; left: -6px; right: 0; height: 3px; background: #fff; }
.ps-alt-needle.air { background: #ffb877; }
.ps-alt-label { writing-mode: vertical-rl; font-size: 9px; color: #cfe9ff; text-align: center; align-self: center; letter-spacing: 0.08em; }
.ps-music-head { display: flex; align-items: center; gap: 12px; margin-top: 6px; }
.ps-music-icon { flex: 0 0 54px; height: 54px; display: grid; place-items: center; border-radius: 4px; background: #18324a; color: #5fd4f0; font-size: 28px; font-weight: 700; }
.ps-music-meta { min-width: 0; }
.ps-music-title { font-size: 20px; font-weight: 700; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-play { margin-top: 6px; font-size: 16px; }
.css-cockpit-hud {
  position: absolute; left: 16px; right: 16px; bottom: 14px;
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px;
  pointer-events: none;
  font-family: Pretendard, "Segoe UI", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: geometricPrecision;
}
.css-cockpit-panel {
  display: grid; gap: 5px; padding: 9px 12px;
  border: 1px solid rgba(111, 217, 240, 0.36); border-radius: 11px;
  background: rgba(6, 17, 30, 0.8); backdrop-filter: blur(8px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(190, 238, 255, 0.14);
  color: #f4fbff;
}
.css-cockpit-panel header { display: flex; justify-content: space-between; align-items: center; gap: 6px; font: 700 10.5px/1 "JetBrains Mono", Consolas, monospace; letter-spacing: 0.08em; color: #8cd9ee; }
.css-cockpit-panel header small { font-size: 10px; color: #b7d9e6; }
.css-cockpit-panel header small.hot { color: #ffb877; }
.css-cockpit-panel strong { font: 700 16px/1.2 "JetBrains Mono", Consolas, Pretendard, sans-serif; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85); }
.css-cockpit-panel strong small { font-size: 11px; font-weight: 500; color: #8cd9ee; }
.css-cockpit-panel dl { display: grid; gap: 2px; margin: 0; font-size: 11.5px; font-variant-numeric: tabular-nums; }
.css-cockpit-panel dl div { display: flex; justify-content: space-between; gap: 8px; }
.css-cockpit-panel dt { color: #8bb4c7; }
.css-cockpit-panel dd { margin: 0; color: #e8f7ff; font-weight: 600; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.css-cockpit-panel dd.ok { color: #6ff0b4; }
.css-cockpit-panel dd.warn { color: #ffb877; }
.hud-bars { display: grid; gap: 4px; margin-top: 2px; }
.hud-bars label { display: grid; grid-template-columns: 28px 1fr; align-items: center; gap: 6px; font: 600 10px/1 "JetBrains Mono", Consolas, monospace; color: #8cd9ee; }
.hud-bars .track { position: relative; height: 5px; border-radius: 999px; background: rgba(140, 217, 238, 0.16); overflow: hidden; }
.hud-bars .track b { display: block; height: 100%; border-radius: 999px; background: #5fd4f0; }
.hud-bars .track b.rev { background: #ff9a4a; }
.hud-bars .track b.boost { background: linear-gradient(90deg, #5fd4f0, #ffb877); }
.hud-radar { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: 11px; font-variant-numeric: tabular-nums; }
.hud-radar li { display: flex; justify-content: space-between; gap: 8px; }
.hud-radar span { color: #cde6f2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hud-radar b { color: #8cd9ee; font-weight: 600; }
.hud-empty, .hud-track { margin: 0; font-size: 11px; color: #8bb4c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hud-track { color: #ffb877; margin-top: auto; }
.odyssey-view:has(.css-cockpit-hud) .land-prompt { bottom: 138px; }
.odyssey-view.photo-mode .css-cockpit-hud { display: none; }
:global(html.low-fx) .css-cockpit-panel { backdrop-filter: none; background: rgba(7, 19, 32, 0.92); }
@media (max-width: 1080px) { .css-cockpit-hud { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 600px) {
  .flight-controls { top: 72px; left: 20px; right: auto; text-align: left; }
}
</style>

<style>
/* 패드로 조종하는 동안은 마우스 커서를 숨긴다 (마우스를 움직이면 다시 보인다) */
html.gamepad-active, html.gamepad-active * { cursor: none !important; }
/* 비행 중에는 공통 인터페이스를 숨기고, Esc로 설정 모달이 열리면 다시 보인다 */
body:has(.odyssey-view.immersive) :is(.mode-switch, .music-anchor, .music-player, .codex-trigger, .settings-trigger, .community-trigger, .chat-dock) {
  visibility: hidden;
  pointer-events: none;
}
.link-chips { position: absolute; top: 150px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 6px; z-index: 6; pointer-events: none; }
.link-chips > * { pointer-events: auto; }
.route-chip { display: flex; align-items: center; gap: 8px; padding: 6px 8px 6px 14px; border: 1px solid #7fd1ff55; border-radius: 999px; background: #0d1520d0; color: #cfe6ff; font-size: 12.5px; }
.route-chip span { opacity: .5; }
.route-chip span::before { content: "◇ "; }
.route-chip span.done { opacity: .8; color: #8fe0a8; }
.route-chip span.done::before { content: "◆ "; }
.route-chip span.now { opacity: 1; color: #fff; }
.route-chip button { border: 0; background: none; color: inherit; font-size: 16px; cursor: pointer; padding: 0 6px; }
.history-chip { padding: 6px 14px; border: 1px solid #ffb45a66; border-radius: 999px; background: #1a1610d8; color: #ffd9a8; font: inherit; font-size: 12.5px; cursor: pointer; }
.history-chip:hover { color: #fff; }
.mission-card button.history { margin-right: 8px; border-color: #ffb45a88; color: #ffd9a8; }
/* 하트 오브 골드: 무한 불가능 확률 — 잠깐 색·방향이 엉뚱하게 */
.improbable canvas { animation: improbable 4.2s ease-in-out; }
@keyframes improbable {
  0% { filter: none; transform: none; }
  20% { filter: hue-rotate(140deg) saturate(2.5); transform: rotate(18deg) scale(1.05); }
  45% { filter: hue-rotate(260deg) invert(.15); transform: rotate(-160deg) scale(.92); }
  70% { filter: hue-rotate(40deg) saturate(.4); transform: rotate(200deg) scaleX(-1); }
  100% { filter: none; transform: none; }
}
/* 보그 큐브가 이쪽을 스캔: 녹색 주사선이 화면을 훑는다 */
.borg-scan { position: absolute; inset: 0; pointer-events: none; z-index: 5; background: linear-gradient(180deg, transparent 0 45%, #3dff6a55 50%, transparent 55%); background-size: 100% 220%; animation: borg-scan 1.5s linear 2; mix-blend-mode: screen; }
@keyframes borg-scan { from { background-position: 0 100%; } to { background-position: 0 -100%; } }
.modal-shield { position: absolute; inset: 0; z-index: 19; background: transparent; cursor: default; transition: background-color 6s ease-in; }
/* 독백: 약 6초에 걸쳐 거의 검게 덮는다(조작석은 z-index 20이라 위에 남는다) */
.modal-shield.dim { background-color: rgb(0 0 0 / .94); }
</style>
