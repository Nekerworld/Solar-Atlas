<script setup>
import { accountKey, backendAccountKey } from "../api/communityApi";
import { playSound } from "../data/sound";
import { registerModeDiagnostics } from "../data/debugMetrics";
import { requestUserLocation } from "../data/userLocation";
import { atlasOpenRequested, plannerContext, viewMode } from "../data/viewMode";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { OBSERVATION_TARGETS, showGroundPlan, showSolar, store } from "../data/store";
import { dashboard, newRequestId } from "../planner/api";
import { createChats } from "../planner/chats";
import { DIRECT_ID, missingConditions, searchRange } from "../planner/direct";
import { suitableEquipment } from "../planner/night";
import { refreshPlans, troubledCount } from "../planner/planStore";

import { FIXED, isShower, skyTargetId } from "../planner/targets";
import PlannerChat from "../components/PlannerChat.vue";
import PlannerChatSidebar from "../components/PlannerChatSidebar.vue";
import PlannerConditions from "../components/PlannerConditions.vue";
import PlannerEvents from "../components/PlannerEvents.vue";
import PlannerPlans from "../components/PlannerPlans.vue";
import PlannerResultPanel from "../components/PlannerResultPanel.vue";
import PlannerSiteMap from "../components/PlannerSiteMap.vue";
import PlannerTonight from "../components/PlannerTonight.vue";
import PlaceMap from "../components/PlaceMap.vue";
import VisibilitySchedule from "../components/VisibilitySchedule.vue";
import { TARGET_NAMES_KO, VISIBILITY_RULES } from "../utils/visibility";

function openAtlas(jobId) {
  atlasOpenRequested.value = { draft: prompts.value[jobId] ?? "" };
  showSolar();
}
const target = ref(plannerContext.selectedTargetId || "");
const targets = ref([...Object.values(OBSERVATION_TARGETS).filter(entry => entry.supported).map(entry => ({
  target_id: entry.id, display_name: TARGET_NAMES_KO[entry.id] || entry.id,
})), ...[...FIXED.values()].map(item => ({ target_id: item.id, display_name: item.name }))]);

const site = ref({ name: "", latitude: null, longitude: null });
const date = ref("");
const dateFlexible = ref(false);
const siteFlexible = ref(false);
const endDate = ref("");
const start = ref("");
const end = ref("");
const equipment = ref("naked_eye");
const transport = ref("transit");
const recheckedChart = ref(null);
const placeQuery = ref("");
const places = ref([]);
const message = ref("");
const jobs = ref([]);
const chatOpen = ref(true);
// 대화 목록. 넓은 화면에서는 대화창 옆에 펼쳐 두고, 좁으면 대화창 위에 잠깐 띄운다.
const listKey = "atlas.planner.chat-list";
const roomy = window.matchMedia("(min-width: 1440px)");
const savedList = () => { try { return localStorage.getItem(listKey) !== "closed"; } catch { return true; } };
const listOpen = ref(roomy.matches && savedList());
const trackRoomy = event => { listOpen.value = event.matches && savedList(); };
roomy.addEventListener("change", trackRoomy);
onBeforeUnmount(() => roomy.removeEventListener("change", trackRoomy));
function toggleList(open) {
  listOpen.value = open;
  // 좁은 화면의 목록은 대화창 위에 뜨므로, 접혀 있던 대화창도 함께 펼친다.
  if (open && !roomy.matches) chatOpen.value = true;
  if (!roomy.matches) return;
  try { localStorage.setItem(listKey, open ? "open" : "closed"); }
  catch { /* 이번 화면에서만 기억한다. */ }
}
// 좁은 화면에서는 대화창이 화면 아래에 붙지 않고 이어져 있어서 접지 않는다.
const narrow = window.matchMedia("(max-width: 900px)");
const stacked = ref(narrow.matches);
const trackNarrow = event => { stacked.value = event.matches; };
narrow.addEventListener("change", trackNarrow);
onBeforeUnmount(() => narrow.removeEventListener("change", trackNarrow));
const resultJobId = ref("");
const resultPanel = ref(null);
const siteMap = ref(null);
const chatPanel = ref(null);
const dock = ref(null);
// 화면에 보일 질문. 서버가 남긴 질문이 없는 비로그인 대화는 planner/chats.js가 탭에 기억한다.
const prompts = ref({});
const replyContexts = ref({});
const tab = computed({
  // 예전에 있던 "이전 대화" 탭(logs)은 대화 탭의 사이드바로 합쳤다.
  get: () => store.planner.tab === "logs" ? "chat" : store.planner.tab || "tonight",
  set: (value) => { store.planner.tab = value; },
});
const runBusy = ref(false);
const placeBusy = ref(false);
const sending = ref(false);
// 플래너 효과음은 최소한: 보내기·답변 도착·날씨 확인 완료·삭제
watch(sending, (on, was) => { if (on) playSound("send"); else if (was) playSound("arrive"); });
watch(runBusy, (on, was) => { if (!on && was) playSound("success"); });
const error = ref("");
const conditionFields = { target, date, endDate, start, end, equipment, transport, placeQuery, dateFlexible, siteFlexible };
const placeNote = ref("");
let placeRequest = 0;
const chats = createChats({ api: dashboard, account: backendAccountKey });
// 지금 연 대화의 질문 id. 최근 것이 먼저다.
const chatIds = ref([]);
const openingId = ref("");
let openRequest = 0;
const chatJobs = computed(() => {
  const byId = new Map(jobs.value.map(job => [job.id, job]));
  return chatIds.value.map(id => byId.get(id)).filter(Boolean);
});
// 달력에서 고른 현상. 같은 날 같은 대상을 보는 동안만 결과와 계획 이름에 쓴다.
const planEvent = ref(null);
/** 새 대화를 시작한다. 장소·장비·이동 수단은 대개 그대로라서 남기고, 천체와 날짜는 비운다. */
function newChat() {
  if (sending.value) return;
  flushConditions();
  clearChat();
  chats.setActive("");
}
function clearChat() {
  openRequest += 1;
  openingId.value = "";
  planEvent.value = null;
  graphRequest.value = null;
  recheckedChart.value = null;
  resultJobId.value = "";
  target.value = "";
  date.value = "";
  resetObservationTime();
  dateConfirmed.value = false;
  dateFlexible.value = false;
  siteFlexible.value = false;
  placeRequest += 1;
  placeBusy.value = false;
  placeQuery.value = "";
  places.value = [];
  placeNote.value = "";
  chatIds.value = [];
  batchDraft = null;
  message.value = "";
  error.value = "";
}
function startNewChat() {
  newChat();
  if (!roomy.matches) listOpen.value = false;
  chatOpen.value = true;
  nextTick(() => chatPanel.value?.focus());
}
const dateConfirmed = ref(false);
const graphRequest = ref(null);
const chatVisibility = ref({});
const timePreviews = ref({});
const chatRoutes = ref({});
const planHelp = ref({});
const activeResultId = computed(() => resultJobId.value || graphRequest.value?.id || "");
const panelRoute = computed(() => chatRoutes.value[activeResultId.value]);
const finalResult = computed(() => activeResultId.value
  ? panelRoute.value?.item?.candidate ??
    (activeResultId.value !== graphRequest.value?.id || visibilityInput.value ? chatVisibility.value[activeResultId.value] : null)
  : recheckedChart.value);
const panelResult = computed(() => finalResult.value ??
  (activeResultId.value !== graphRequest.value?.id || discoveryInput.value ? timePreviews.value[activeResultId.value]?.chart : null));
const panelPreview = computed(() => Boolean(panelResult.value && !finalResult.value));
const navigation = ref(null);
const navigationMode = computed(() => panelResult.value?.transport ?? transport.value ?? "driving");
const mapRoute = computed(() => navigation.value?.route ??
  (activeResultId.value === visibilityInput.value?.id || activeResultId.value === discoveryInput.value?.id ? panelRoute.value?.item : null));
watch([panelResult, navigationMode], () => { navigation.value = null; }, { flush: "sync" });

async function drawSiteRoute() {
  const candidate = panelResult.value;
  if (!Number.isFinite(candidate?.site?.latitude) || !Number.isFinite(candidate?.site?.longitude)) return;
  const request = { busy: true };
  const mode = navigationMode.value || "driving";
  navigation.value = request;
  const active = navigation.value;
  try {
    const location = await requestUserLocation();
    if (navigation.value !== active) return;
    if (location.status !== "ok") {
      navigation.value = { error: "현재 위치를 확인하지 못했습니다. 브라우저의 위치 권한을 확인해 주세요." };
      return;
    }
    const origin = { name: "내 현재 위치", latitude: location.latitude, longitude: location.longitude };
    const result = await dashboard.siteRoute({
      origin, destination: candidate.site, transport: mode,
    });
    if (navigation.value !== active) return;
    navigation.value = { route: { ...result, origin, candidate } };
    if (window.matchMedia("(max-width: 900px)").matches) siteMap.value?.revealMap();
  } catch (cause) {
    if (navigation.value === active) navigation.value = { error: cause.message };
  }
}

function toggleChat() {
  chatOpen.value = !chatOpen.value;
  if (chatOpen.value) chatPanel.value?.scrollToEnd();
  listOpen.value = chatOpen.value && roomy.matches && savedList();
}
const dateDisplay = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Seoul" });
const conditionDate = computed(() => dateConfirmed.value && validDate(date.value) ?
  dateDisplay.format(new Date(date.value + "T00:00:00+09:00")) : dateFlexible.value ? "날짜 유연" : "날짜 선택");
const conditionPlace = computed(() => hasSite.value ? (siteFlexible.value ? "출발지 · " : "") + (site.value.name || "선택한 지점")
  : siteFlexible.value ? "출발지 선택" : "관측지 선택");
const conditionTime = computed(() => {
  if (!start.value || !end.value) return "";
  const nextDay = endDate.value && endDate.value !== date.value ? endDate.value + " " : end.value <= start.value ? "다음 날 " : "";
  return start.value + "–" + nextDay + end.value;
});
function changeObservationDate() {
  dateFlexible.value = false;
  dateConfirmed.value = validDate(date.value);
  resetObservationTime();
}
// 천체·장비·날짜를 직접 바꾸면 먼저 고른 시간대는 맞지 않을 수 있어서 다시 찾는다.
function resetObservationTime() {
  endDate.value = "";
  start.value = "";
  end.value = "";
  if (graphRequest.value) delete selectedWindows.value[graphRequest.value.id];
}
function useEquipment(value) {
  equipment.value = value;
  resetObservationTime();
}

function openSiteSearch() {
  nextTick(() => siteMap.value?.focusSearch());
}

function showResult(jobId = "", focus = false) {
  resultJobId.value = jobId;
  if (focus) nextTick(() => resultPanel.value?.focus());
}
const chatPlanSaves = ref({});
const canSaveChatPlan = (candidate) => Boolean(candidate?.id && candidate.observation_start && candidate.observation_end);
const chatVisibilityBusy = ref("");
const chatVisibilityErrors = ref({});
const latestTurn = computed(() => chatJobs.value.find(job => job.result?.mode === "standard"));
const atlasGuidance = "천체의 크기나 과학 정보는 아틀라스가 더 자세히 안내해 드릴 수 있어요. 아래 버튼을 눌러 아틀라스에서 질문해 보시겠어요?";
function handsOffToAtlas(job) {
  if (!job || job.state !== "completed") return false;
  if (job.result?.intent === "knowledge") return true;
  const prompt = prompts.value[job.id] || "";
  return /수성|금성|지구|화성|목성|토성|천왕성|해왕성|태양|달/.test(prompt) &&
    /몇\s*배|얼마나\s*(?:커|크|작|무거|가벼)|(?:크기|질량|지름|반지름|부피)\s*(?:비교|차이)/.test(prompt) &&
    !/관측\s*(?:계획|시간|날짜|장소)|언제\s*(?:볼|보)|보고\s*싶/.test(prompt);
}
const followUp = computed(() => {
  const turn = latestTurn.value;
  if (!turn || turn.state !== "completed" || handsOffToAtlas(turn) || (turn.result.intent && turn.result.intent !== "plan")) return null;
  if (turn.result.follow_up && turn.result.follow_up.field !== "time") return turn.result.follow_up;
  if (!targets.value.some(item => item.target_id === target.value)) {
    return { field: "target", question: "무엇을 관측할까요? 별자리는 이름을 직접 적어 주세요." };
  }
  if (!dateFlexible.value && (!dateConfirmed.value || !validDate(date.value))) {
    return { field: "date", question: "어느 날짜에 관측할까요?" };
  }
  if (!hasSite.value && !placeBusy.value && !places.value.length) {
    return { field: "site", question: "어디에서 관측하거나 출발하시나요? 지도에서 지점을 선택하거나 장소를 입력해 주세요." };
  }
  if ((turn.result.wants_route || siteFlexible.value) && !transport.value) {
    return { field: "transport", question: "어떤 이동 수단을 이용하시나요?" };
  }
  const preview = timePreviews.value[turn.id];
  if ((!validTime(start.value) || !validTime(end.value)) && preview?.windows?.length) {
    return { field: "time", question: "이 시간대에 관측할 수 있어요. 어느 시간대에 보실래요?" };
  }
  return null;
});
const followUpOptions = computed(() => {
  switch (followUp.value?.field) {
    // 별자리는 많아서 태양계 천체만 고르게 하고, 별자리는 직접 적거나 관측 조건에서 고른다.
    case "target": return targets.value.filter(item => !FIXED.has(item.target_id)).map(item => item.display_name);
    case "site": return ["서울역", "수원역", "대전역", "부산역"];
    case "date": return ["오늘", "내일", "이번 주 토요일", "이번 주 일요일"];
    case "time": return timePreviews.value[latestTurn.value.id].windows;
    case "transport": return ["대중교통", "자동차", "도보"];
    default: return [];
  }
});
const followUpChoice = ref("");
const followUpOther = ref("");
const followUpAnswer = computed(() => followUpOther.value.trim() || followUpChoice.value);
watch([() => latestTurn.value?.id, () => followUp.value?.field], () => {
  followUpChoice.value = "";
  followUpOther.value = "";
});
const selectedWindows = ref({});
const timeSelectionError = ref("");
function applyObservationWindow(jobId, window) {
  const from = Date.parse(window?.start);
  const until = Date.parse(window?.end);
  if (!validObservationDuration(until - from)) return false;
  const startKst = new Date(from + kstOffsetMs).toISOString();
  const endKst = new Date(until + kstOffsetMs).toISOString();
  date.value = startKst.slice(0, 10);
  endDate.value = endKst.slice(0, 10) === date.value ? "" : endKst.slice(0, 10);
  start.value = startKst.slice(11, 16);
  end.value = endKst.slice(11, 16);
  dateConfirmed.value = true;
  dateFlexible.value = false;
  selectedWindows.value[jobId] = window;
  showResult(jobId);
  return true;
}

function submitFollowUp(jobId) {
  if (latestTurn.value?.id === jobId && followUp.value) {
    if (followUp.value.field === "time" && followUpChoice.value) {
      timeSelectionError.value = "";
      const window = timePreviews.value[jobId]?.windows.find(item => item.start === followUpChoice.value);
      if (!applyObservationWindow(jobId, window)) {
        timeSelectionError.value = "선택한 시간대를 적용할 수 없어요. 유효한 관측 시간대를 다시 선택해 주세요.";
      }
      return;
    }
    const selectedOnMap = followUp.value.field === "site" && hasSite.value &&
      [mapCoordinates(site.value), mapAddress.value].includes(followUpAnswer.value);
    return submitPrompt(followUpAnswer.value, jobId, selectedOnMap);
  }
}

// 답을 기다리는 동안 바꾼 조건은 답이 덮어쓰지 않게, 보낼 때의 조건을 기억해 둔다.
let batchDraft = null;
const activeStates = new Set(["submitting", "queued", "validating", "in_progress", "finalizing", "cancelling"]);
let timer;
let stopped = false;

function showError(cause) { error.value = cause.message; }
function clock(iso) {
  return iso ? new Intl.DateTimeFormat("ko-KR", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul",
  }).format(new Date(iso)) : "—";
}
const mapAddress = ref("");
function mapCoordinates(place) {
  return "위도: " + place.latitude.toFixed(5) + ", 경도: " + place.longitude.toFixed(5);
}
function pickMap(point) {
  pickPlace({ name: "지도 선택 지점", latitude: point.lat, longitude: point.lng });
  placeQuery.value = "";
}
function applyMapAddress({ lat, lng, address }) {
  if (!hasSite.value || site.value.latitude !== lat || site.value.longitude !== lng || site.value.name !== "지도 선택 지점") return;
  const coordinates = mapCoordinates(site.value);
  const updateAnswer = followUp.value?.field === "site" && !sending.value && followUpOther.value === coordinates;
  mapAddress.value = address + " (" + coordinates + ")";
  site.value.name = address.slice(0, 160);
  site.value.address = address;
  if (updateAnswer) followUpOther.value = mapAddress.value;
}
function pickPlace(place) {
  mapAddress.value = "";
  site.value = { name: place.name, address: place.address, latitude: place.latitude, longitude: place.longitude };
  places.value = [];
  placeNote.value = "";
  if (followUp.value?.field === "site") {
    followUpChoice.value = "";
    const coordinates = mapCoordinates(site.value);
    mapAddress.value = place.address ? place.address + " (" + coordinates + ")" : "";
    followUpOther.value = mapAddress.value || coordinates;
  }
}
async function findPlaces(useUniqueMatch = false) {
  const request = ++placeRequest;
  const query = placeQuery.value.trim();
  const originalSite = JSON.stringify(site.value);
  places.value = [];
  placeNote.value = "";
  placeBusy.value = true;
  try {
    const { items } = await dashboard.places(query);
    if (stopped || request !== placeRequest || query !== placeQuery.value.trim() ||
        JSON.stringify(site.value) !== originalSite) return;
    if (useUniqueMatch && items.length === 1) pickPlace(items[0]);
    else {
      places.value = items;
      placeNote.value = !items.length ? "검색 결과가 없습니다. 다른 장소를 검색하거나 지도에서 지점을 선택하세요." :
        useUniqueMatch ? "검색 결과에서 관측지를 선택하세요." : "";
    }
  } catch (cause) {
    if (!stopped && request === placeRequest && query === placeQuery.value.trim()) placeNote.value = cause.message;
  } finally {
    if (request === placeRequest) placeBusy.value = false;
  }
}
const conditionHint = computed(() => {
  const missing = missingConditions({ target: target.value, site: hasSite.value,
    date: dateFlexible.value || (dateConfirmed.value && validDate(date.value)) });
  // 유성우는 극대인 밤이 아니면 거의 보이지 않는다.
  if (isShower(target.value) && !planEvent.value) return "유성우는 날마다 볼 수 있는 게 아니에요. 달력 탭에서 극대인 밤을 골라 주세요.";
  return missing.length && !graphRequest.value ? missing.join(" · ") + "만 정하면 바로 계산해요." : "";
});
const hasSite = computed(() => Number.isFinite(site.value.latitude) && Math.abs(site.value.latitude) <= 90 &&
  Number.isFinite(site.value.longitude) && Math.abs(site.value.longitude) <= 180);
function windowBounds() {
  const from = new Date(date.value + "T" + start.value + ":00+09:00");
  const until = new Date((endDate.value || date.value) + "T" + end.value + ":00+09:00");
  if (until <= from) until.setUTCDate(until.getUTCDate() + 1);
  return { start: from.toISOString(), end: until.toISOString() };
}
function evaluationInput() {
  return { site: { ...site.value, name: site.value.name || "직접 입력 지점" }, ...windowBounds(),
    target_ids: [target.value], equipment: equipment.value, transport: transport.value || null };
}
async function recommendRoute(id, input, isCurrent) {
  chatRoutes.value[id] = { busy: true };
  try {
    const { item } = await dashboard.recommend(input);
    if (stopped || !isCurrent()) return;
    if (!item) {
      chatRoutes.value[id] = { note: "검색한 후보 중 관측 적합성과 이동 경로를 모두 확인한 장소가 없어요." };
      return;
    }
    chatRoutes.value[id] = { item };
  } catch (cause) {
    if (!stopped && isCurrent()) chatRoutes.value[id] = { note: cause.message };
  }
}
async function recheck(id) {
  runBusy.value = true;
  error.value = "";
  try {
    const result = await dashboard.recheck(id);
    graphRequest.value = null;
    recheckedChart.value = result.items[0] ?? null;
    tab.value = "chat";
    showResult();
  }
  catch (cause) { showError(cause); }
  finally { runBusy.value = false; }
}
async function saveChatPlan(candidate) {
  const state = chatPlanSaves.value[candidate.id];
  if (!canSaveChatPlan(candidate) || state?.pending || state?.saved) return;
  chatPlanSaves.value[candidate.id] = { pending: true };
  try {
    await dashboard.save({
      title: [planEvent.value?.title ?? candidate.target_name, candidate.site.name, clock(candidate.observation_start)].join(" · ").slice(0, 160),
      candidate_ids: [candidate.id],
    });
    chatPlanSaves.value[candidate.id] = { saved: true };
  } catch (cause) {
    chatPlanSaves.value[candidate.id] = { error: cause.message };
  }
}
function observe(item) {
  const forecast = (field) => item.checks?.find(check => check.field === field)?.value;
  showGroundPlan({ targetId: skyTargetId(item.target_id), targetName: item.target_name, placeName: item.site.name,
    latitude: item.site.latitude, longitude: item.site.longitude, start: item.observation_start,
    end: item.observation_end, previewAt: item.best_observation?.time, status: item.status,
    cloud: forecast("cloud_cover"), rain: forecast("precipitation_probability") });
}
async function submitPrompt(text, previousId, selectedOnMap = false) {
  const prompt = text.trim();
  if (!prompt || sending.value || openingId.value) return false;
  const chatId = chatIds.value.length ? chats.state.activeId : newRequestId();
  sending.value = true;
  error.value = "";
  const account = accountKey();
  try {
    const snapshot = Object.fromEntries(Object.entries(conditionFields).map(([name, field]) => [name, field.value]));
    const originalSite = JSON.stringify(site.value);
    const id = newRequestId();
    batchDraft = { id, snapshot, originalSite };
    const job = await dashboard.submit({ id, chat_id: chatId, message: prompt,
      target_id: target.value || null, date: date.value || null, date_confirmed: dateConfirmed.value,
      start: start.value || null, end: end.value || null, has_site: hasSite.value,
      date_flexible: dateFlexible.value, site_flexible: siteFlexible.value,
      place_query: placeQuery.value.trim() || null, equipment: equipment.value, transport: transport.value || null,
      previous_id: previousId, selected_on_map: selectedOnMap });
    if (account !== accountKey()) return false; // 기다리는 사이 계정이 바뀌었으면 앞 계정의 답을 보여 주지 않는다.
    if (["plan_explanation", "departure_summary"].includes(job.result?.intent)) {
      const planId = [...chatJobs.value.map(item => item.id), DIRECT_ID].find(id => canSaveChatPlan(chatVisibility.value[id]));
      planHelp.value[job.id] = summarizePlanHelp(job.result.intent, planId);
    }
    jobs.value = [job, ...jobs.value.filter(item => item.id !== job.id)];
    chatIds.value = [job.id, ...chatIds.value.filter(id => id !== job.id)];
    prompts.value[job.id] = prompt;
    replyContexts.value[job.id] = previousId;
    chats.setActive(chatId);
    chats.record(chatId, { question: prompt, job, answer: assistantText(job) });
    applyCompletedBatch(job);
    queueConditions();
    return true;
  } catch (cause) {
    showError(cause);
    return false;
  }
  finally { sending.value = false; }
}
/** 대화창에서 보낸 글. 고쳐 보낸 질문이면 그 질문이 답하던 물음을 그대로 잇는다. */
const sendMessage = (text, editedId) => submitPrompt(text,
  editedId ? replyContexts.value[editedId] ?? null : followUp.value ? latestTurn.value.id : null);
function summarizePlanHelp(intent, planId) {
  const plan = chatVisibility.value[planId];
  if (!plan) return "이 대화에 완성된 관측 계획이 아직 없어요. 계획을 완성하면 추천 근거와 출발 정보를 알려드릴게요.";
  const best = plan.best_observation;
  const route = chatRoutes.value[planId]?.item;
  const destination = route?.candidate.site;
  const sameDestination = destination?.latitude === plan.site.latitude && destination?.longitude === plan.site.longitude;
  const lines = [plan.target_name + " · " + plan.site.name,
    "관측 시간 · " + clock(plan.observation_start) + " – " + clock(plan.observation_end)];
  if (best) {
    const azimuth = best.azimuth_deg;
    const direction = Number.isFinite(azimuth) ? ["북", "북동", "동", "남동", "남", "남서", "서", "북서"][Math.round(azimuth / 45) % 8] + "쪽" : "";
    lines.push(["추천 시각 · " + clock(best.time), direction,
      Number.isFinite(best.altitude_deg) ? "고도 " + Math.round(best.altitude_deg) + "°" : ""].filter(Boolean).join(" · "));
  }
  if (intent === "plan_explanation") {
    const labels = { altitude: "천체 고도", sun_altitude: "태양 고도", cloud_cover: "구름량", precipitation_probability: "강수 확률" };
    const checks = (plan.checks ?? []).filter(check => labels[check.field] && Number.isFinite(check.value));
    if (checks.length) lines.push("계산 근거 · " + checks.map(check =>
      labels[check.field] + " " + Math.round(check.value) + (check.unit === "deg" ? "°" : "%")).join(" · "));
    if (plan.status === "UNVERIFIED") lines.push("일부 관측 조건은 확인되지 않았어요.");
  } else {
    const equipmentNames = { naked_eye: "맨눈", binocular: "쌍안경", telescope: "망원경", camera: "카메라" };
    const transportNames = { transit: "대중교통", driving: "자동차", walking: "도보" };
    if (plan.equipment) lines.push("장비 · " + (equipmentNames[plan.equipment] || plan.equipment));
    if (plan.transport) lines.push("이동 수단 · " + (transportNames[plan.transport] || plan.transport));
    if (sameDestination && Number.isFinite(route.duration_minutes)) {
      const departure = Date.parse(plan.observation_start) - (route.duration_minutes + 10) * 60000;
      lines.push("권장 출발 · " + clock(new Date(departure)) + " (이동 약 " + route.duration_minutes + "분, 준비 10분 포함)");
    } else {
      lines.push("출발 시각은 계획의 길찾기에서 이동 시간을 확인한 뒤 정해 주세요.");
    }
  }
  return lines.join("\n");
}
function assistantText(job) {
  if (handsOffToAtlas(job)) return atlasGuidance;
  return [planHelp.value[job.id] || job.result?.summary || job.result?.error || job.poll_warning, job.result?.follow_up?.question]
    .filter(Boolean).join("\n\n");
}
async function poll() {
  if (stopped) return;
  const pending = jobs.value.filter(job => activeStates.has(job.state));
  await Promise.allSettled(pending.map(async job => {
    const update = await dashboard.batch(job.id);
    if (stopped) return;
    jobs.value = jobs.value.map(item => item.id === update.id ? update : item);
    applyCompletedBatch(update);
  }));
  if (!stopped) timer = setTimeout(poll, 15000);
}
function applyCompletedBatch(job) {
  if (job.id !== batchDraft?.id || activeStates.has(job.state)) return;
  const draft = batchDraft;
  batchDraft = null;
  if (job.state === "completed" && job.result && !handsOffToAtlas(job) && (!job.result.intent || job.result.intent === "plan")) {
    apply(job, draft);
    resultJobId.value = job.id;
    graphRequest.value = job;
  }
}
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || "") &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const validTime = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || "");
function apply(job, draft) {
  const result = job.result;
  function set(name, value, valid) {
    const field = conditionFields[name];
    if (valid && (!draft || field.value === draft.snapshot[name])) field.value = value;
  }
  if (result.multiple_targets) target.value = "";
  else set("target", result.target_id, targets.value.some(item => item.target_id === result.target_id));
  const dateUnedited = !draft || date.value === draft.snapshot.date;
  if (dateUnedited && typeof result.date_flexible === "boolean") {
    set("dateFlexible", result.date_flexible, true);
    if (result.date_flexible && dateFlexible.value) {
      set("date", "", true);
      set("endDate", "", true);
      set("start", "", true);
      set("end", "", true);
      dateConfirmed.value = false;
    }
  }
  if ((!draft || JSON.stringify(site.value) === draft.originalSite) && typeof result.site_flexible === "boolean") {
    set("siteFlexible", result.site_flexible, true);
  }
  const previousDate = date.value;
  set("date", result.date, !result.date_flexible && validDate(result.date));
  if (date.value !== previousDate) {
    if (!validDate(result.end_date)) set("endDate", "", true);
    if (!validTime(result.start)) set("start", "", true);
    if (!validTime(result.end)) set("end", "", true);
  }
  if (!result.date_flexible && validDate(result.date) && date.value === result.date) dateConfirmed.value = true;
  set("endDate", result.end_date, !result.date_flexible && validDate(result.end_date) && result.end_date >= date.value);
  set("start", result.start, validTime(result.start));
  set("end", result.end, validTime(result.end));
  set("equipment", result.equipment, ["naked_eye", "binocular", "telescope", "camera"].includes(result.equipment));
  set("transport", result.transport, ["driving", "walking", "transit"].includes(result.transport));
  const query = result.place_query?.trim();
  if (query && !result.site_flexible && (!draft || (placeQuery.value === draft.snapshot.placeQuery && JSON.stringify(site.value) === draft.originalSite))) {
    if (query !== placeQuery.value.trim() && query !== site.value.name) {
      site.value = { name: "", latitude: null, longitude: null };
    }
    placeQuery.value = query;
    if (!hasSite.value) void findPlaces(true);
  }
}
const kstOffsetMs = 9 * 60 * 60000;
const validObservationDuration = (duration) => duration >= 30 * 60000 && duration <= 3 * 86400000;
const windowLabel = (window) => clock(window.start) + " – " + clock(window.end);
const kstDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });
const fallbackSearchDays = 7;
const dayMs = 86400000;
const discoveryInput = computed(() => {
  const job = graphRequest.value;
  if (!job || sending.value || placeBusy.value || !hasSite.value ||
      (!dateFlexible.value && (!dateConfirmed.value || !validDate(date.value))) ||
      !targets.value.some(item => item.target_id === target.value) ||
      (siteFlexible.value && !transport.value)) return null;
  const hasTime = validTime(start.value) && validTime(end.value);
  if (hasTime && !siteFlexible.value) return null;
  const firstDay = dateFlexible.value ? kstDay.format(new Date()) : date.value;
  const lastDay = !dateFlexible.value && validDate(endDate.value) && endDate.value >= firstDay ? endDate.value : firstDay;
  const range = searchRange(firstDay, lastDay);
  if (dateFlexible.value) range.end = range.start + 3 * dayMs;
  if (siteFlexible.value && hasTime && !dateFlexible.value) {
    const input = evaluationInput();
    return validObservationDuration(Date.parse(input.end) - Date.parse(input.start))
      ? { id: job.id, input, flexibleSite: true, flexibleDate: false } : null;
  }
  return { id: job.id, flexibleSite: siteFlexible.value, flexibleDate: dateFlexible.value, input: {
    site: { ...site.value, name: site.value.name || "직접 입력 지점" },
    start: new Date(range.start).toISOString(), end: new Date(range.end).toISOString(), target_ids: [target.value],
    equipment: equipment.value, transport: transport.value || null,
  } };
});
watch(discoveryInput, async (request, _, onCleanup) => {
  if (!request) return;
  let current = true;
  onCleanup(() => {
    current = false;
    if (timePreviews.value[request.id]?.busy) delete timePreviews.value[request.id];
  });
  if (request.flexibleSite) {
    onCleanup(() => {
      current = false;
      delete chatRoutes.value[request.id];
    });
    chatRoutes.value[request.id] = { busy: true };
    try {
      const first = Date.parse(request.input.start);
      const limit = request.flexibleDate ? first + fallbackSearchDays * dayMs : Date.parse(request.input.end);
      for (let from = first; from < limit; from += 3 * dayMs) {
        const { item } = await dashboard.recommend({
          ...request.input, start: new Date(from).toISOString(),
          end: new Date(Math.min(from + 3 * dayMs, limit)).toISOString(),
        });
        if (!current || stopped) return;
        if (item) {
          chatRoutes.value[request.id] = { item };
          return;
        }
      }
      chatRoutes.value[request.id] = { note: "추천 기준을 충족하는 관측지를 찾지 못했어요." };
    } catch (cause) {
      if (current && !stopped) chatRoutes.value[request.id] = { note: cause.message };
    }
    return;
  }
  timePreviews.value[request.id] = { busy: true };
  try {
    const { items } = await dashboard.evaluate(request.input);
    if (!current || stopped) return;
    const candidate = items[0];
    if (candidate?.equipment_check?.status === "no") {
      timePreviews.value[request.id] = { note: candidate.equipment_check.message, equipmentBlocked: true };
      return;
    }
    const windows = candidate?.visible_windows ?? [];
    const weatherNote = "고도와 일몰 조건으로 찾은 시간대예요. 기상 조건은 아직 확인되지 않았어요.";
    if (windows.length) {
      timePreviews.value[request.id] = { windows, chart: candidate, note: candidate.visible_windows_verified || "weather_unconfirmed" in candidate ? "" : weatherNote };
      if (windows.length === 1) applyObservationWindow(request.id, windows[0]);
      return;
    }
    if (!candidate?.series?.some(sample => Number.isFinite(sample.altitude_deg) && Number.isFinite(sample.sun_altitude_deg))) {
      timePreviews.value[request.id] = { note: "천체 위치 데이터를 불러오지 못해 관측 가능 시간대를 확인할 수 없어요." };
      return;
    }
    const above = (candidate.above_horizon_windows ?? []).map(windowLabel).join(", ");
    const unavailable = (above ? candidate.target_name + " 지평선 위 시간(근사) · " + above + ". " : "") +
      (candidate.weather_difficult
        ? "구름이나 강수 예보 때문에 관측이 어려워요. 추천할 만한 연속 시간대가 없어요."
        : "선택한 날짜에는 추천할 만한 연속 관측 시간대가 없어요.");
    timePreviews.value[request.id] = { busy: true, searchingNext: true, note: unavailable };
    const nextDay = Date.parse(request.input.end);
    const remainingDays = request.flexibleDate ? fallbackSearchDays - 3 : fallbackSearchDays;
    for (let offset = 0; offset < remainingDays; offset += 3) {
      const start = new Date(nextDay + offset * dayMs).toISOString();
      const end = new Date(nextDay + Math.min(offset + 3, remainingDays) * dayMs).toISOString();
      const next = await dashboard.evaluate({ ...request.input, start, end });
      if (!current || stopped) return;
      const candidate = next.items[0];
      if (!candidate?.series?.some(sample => Number.isFinite(sample.altitude_deg) && Number.isFinite(sample.sun_altitude_deg))) {
        timePreviews.value[request.id] = { note: unavailable + " 이후 날짜의 천체 위치 데이터를 불러오지 못했어요." };
        return;
      }
      const later = candidate.visible_windows ?? [];
      if (!later.length) continue;
      const firstDay = kstDay.format(new Date(later[0].start));
      const windows = later.filter(window => kstDay.format(new Date(window.start)) === firstDay);
      timePreviews.value[request.id] = {
        chart: candidate,
        windows,
        note: [unavailable, "다음 관측 가능 날짜는 " + firstDay + "이에요.",
          candidate.visible_windows_verified || "weather_unconfirmed" in candidate ? "" : weatherNote].filter(Boolean).join(" "),
      };
      if (windows.length === 1) applyObservationWindow(request.id, windows[0]);
      return;
    }
    timePreviews.value[request.id] = {
      note: unavailable + " 이후 7일 안에도 추천 기준을 충족하는 시간대가 없어요. 다른 날짜나 관측지를 알려주세요.",
    };
  } catch (cause) {
    if (current && !stopped) {
      const preview = timePreviews.value[request.id];
      timePreviews.value[request.id] = { note: [preview?.note, cause.message].filter(Boolean).join(" ") };
    }
  }
});
// 채팅 없이도 천체·날짜·관측지가 모두 정해지면 바로 계산한다. 대화를 시작하면 그 대화가 결과를 이어받는다.
const directReady = computed(() => !graphRequest.value && !recheckedChart.value && !sending.value && !placeBusy.value && hasSite.value && !siteFlexible.value &&
  (dateFlexible.value || (dateConfirmed.value && validDate(date.value))) && targets.value.some(item => item.target_id === target.value));
watch(directReady, (ready, _, onCleanup) => {
  if (!ready) return;
  const wait = setTimeout(() => {
    graphRequest.value = { id: DIRECT_ID, result: {} };
  }, 400);
  onCleanup(() => clearTimeout(wait));
});
// 날씨를 다시 확인한 결과를 보고 있을 때는 덮어쓰지 않고, 조건을 바꾸면 그때 다시 계산한다.
watch(() => JSON.stringify([target.value, equipment.value, date.value, dateFlexible.value, site.value]), () => { recheckedChart.value = null; });
watch([target, date], ([id, day]) => { if (planEvent.value && (planEvent.value.id !== id || planEvent.value.day !== day)) planEvent.value = null; });
const activePreview = computed(() => timePreviews.value[activeResultId.value]);
const directPreview = computed(() => activeResultId.value === DIRECT_ID ? activePreview.value : null);
const windowChoices = computed(() => activePreview.value?.windows?.length > 1 ? activePreview.value.windows : []);
const equipmentBlocked = computed(() => panelResult.value ? panelResult.value.equipment_check?.status === "no" : Boolean(activePreview.value?.equipmentBlocked));
const resultPanelOpen = computed(() => Boolean(panelResult.value || panelRoute.value?.busy || panelRoute.value?.note || chatVisibilityBusy.value ||
  chatVisibilityErrors.value[activeResultId.value] || directPreview.value || split.value));

const visibilityInput = computed(() => {
  const job = graphRequest.value;
  if (!job || siteFlexible.value || sending.value || !targets.value.some(item => item.target_id === target.value) || !hasSite.value || !dateConfirmed.value || placeBusy.value ||
      !validDate(date.value) || (endDate.value && (!validDate(endDate.value) || endDate.value < date.value)) ||
      !validTime(start.value) || !validTime(end.value) || (job.result.wants_route && !transport.value)) return null;
  const input = evaluationInput();
  const duration = Date.parse(input.end) - Date.parse(input.start);
  return validObservationDuration(duration) ? { id: job.id, input, wantsRoute: job.result.wants_route } : null;
});
const evaluatedConditions = new Map();
watch(visibilityInput, async (request, _, onCleanup) => {
  if (!request) return;
  let current = true;
  onCleanup(() => {
    current = false;
    if (chatVisibilityBusy.value === request.id) chatVisibilityBusy.value = "";
    delete chatRoutes.value[request.id];
  });
  if (request.wantsRoute) void recommendRoute(request.id, request.input, () => current);
  if (evaluatedConditions.get(request.id) === JSON.stringify(request.input) && chatVisibility.value[request.id]) {
    return;
  }
  delete chatVisibility.value[request.id];
  chatVisibilityBusy.value = request.id;
  delete chatVisibilityErrors.value[request.id];
  try {
    const result = await dashboard.evaluate(request.input);
    if (!current || stopped) return;
    const hasGraph = (item) => item.suitability_timeline?.some(point => Number.isFinite(point.score));
    chatVisibility.value[request.id] = result.items.find(item => canSaveChatPlan(item) && hasGraph(item)) ??
      result.items.find(canSaveChatPlan) ?? result.items.find(hasGraph);
    if (chatVisibility.value[request.id]) {
      evaluatedConditions.set(request.id, JSON.stringify(request.input));
    } else {
      chatVisibilityErrors.value[request.id] = "선택한 시간대의 관측 데이터를 불러오지 못했어요.";
    }
  } catch (cause) {
    if (current && !stopped) chatVisibilityErrors.value[request.id] = cause.message;
  } finally {
    if (current) chatVisibilityBusy.value = "";
  }
});
onMounted(async () => {
  await Promise.allSettled([
    dashboard.targets().then(data => { targets.value = data.items.filter(item => item.supported); }).catch(showError),
    startChats(),
  ]);
  if (!stopped) void poll();
});
onBeforeUnmount(() => { flushConditions(); stopped = true; clearTimeout(timer); });
const plannerSections = [
  { id: "tonight", label: "오늘 밤", icon: "M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z M17 3v4m-2-2h4" },
  { id: "events", label: "달력", icon: "M14.5 9.5 21 3 M16.5 14 21 9.5 M10 7.5 14.5 3 M8.6 10.2l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" },
  { id: "chat", label: "대화", icon: "M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z M8 9h8 M8 13h5" },
  { id: "plans", label: "계획", icon: "M7 3v4m10-4v4M4 10h16 M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M9 15l2 2 4-4" },
];
const sectionTransition = ref("section-forward");
watch(tab, (next, previous) => {
  const index = (id) => plannerSections.findIndex(section => section.id === id);
  sectionTransition.value = index(next) < index(previous) ? "section-backward" : "section-forward";
}, { flush: "sync" });


watch(viewMode, (mode) => {
  // 저장한 계획의 예보가 나빠졌는지 계획 탭을 열지 않아도 알 수 있게, 플래너에 들어올 때 확인한다.
  if (mode === "planner") refreshPlans();
}, { immediate: true });
watch(() => plannerContext.targetRevision, () => {
  const nextTarget = plannerContext.selectedTargetId || "";
  // 다른 모드에서 천체를 고르고 들어오면 바로 그 천체의 일정이 보이는 대화 탭을 연다.
  if (nextTarget) tab.value = "chat";
  if (target.value === nextTarget) return;
  // 이어 가던 대화의 조건을 덮어쓰지 않게 새 대화에서 시작한다.
  if (nextTarget && chatIds.value.length) newChat();
  target.value = nextTarget;
  graphRequest.value = null;
  resultJobId.value = "";
  if (latestTurn.value) delete timePreviews.value[latestTurn.value.id];
});

/** 오늘 밤 보드나 달력에서 고른 대상과 시간대로 바로 계산한다. */
function planFromTonight(pick) {
  // 이어 가던 대화의 조건을 덮어쓰지 않게 새 대화에서 시작한다.
  if (chatIds.value.length) newChat();
  target.value = pick.id;
  equipment.value = suitableEquipment(pick.id, pick.gear ?? equipment.value);
  pickPlace(pick.site);
  placeQuery.value = "";
  siteFlexible.value = false;
  recheckedChart.value = null;
  chatVisibility.value = { ...chatVisibility.value, [DIRECT_ID]: undefined };
  delete timePreviews.value[DIRECT_ID];
  delete chatVisibilityErrors.value[DIRECT_ID];
  graphRequest.value = { id: DIRECT_ID, result: {} };
  applyObservationWindow(DIRECT_ID, { start: new Date(pick.start).toISOString(), end: new Date(pick.end).toISOString() });
  planEvent.value = pick.event ? { ...pick.event, id: pick.id, day: date.value } : null;
  tab.value = "chat";
  // 좁은 화면에서는 결과가 지도와 대화 아래에 있어서, 결과가 보이는 곳까지 내려 준다.
  if (stacked.value) nextTick(() => {
    const panel = resultPanel.value?.$el;
    if (panel) panel.parentElement.scrollTop = panel.offsetTop - 88;
  });
}
function skyFromTonight(pick) {
  showGroundPlan({ targetId: skyTargetId(pick.id), targetName: pick.name, placeName: pick.site.name, latitude: pick.site.latitude, longitude: pick.site.longitude,
    start: new Date(pick.start).toISOString(), end: new Date(pick.end).toISOString(), previewAt: new Date(pick.time).toISOString() });
}

// ── 대화마다 따로 기억하는 관측 조건 ──
const conditions = computed(() => ({
  target_id: target.value, site: { name: (site.value.name || "").slice(0, 200), latitude: site.value.latitude, longitude: site.value.longitude },
  place_query: placeQuery.value.trim().slice(0, 120), date: date.value, end_date: endDate.value, start: start.value, end: end.value,
  equipment: equipment.value, transport: transport.value,
  date_confirmed: dateConfirmed.value, date_flexible: dateFlexible.value, site_flexible: siteFlexible.value,
}));
let savedConditions = "";
let pendingConditions = null;
let conditionsTimer;
function queueConditions() {
  if (!chatIds.value.length) return;
  const text = JSON.stringify(conditions.value);
  clearTimeout(conditionsTimer);
  pendingConditions = text === savedConditions ? null : { id: chats.state.activeId, value: conditions.value, text };
  if (pendingConditions) conditionsTimer = setTimeout(flushConditions, 800);
}
function flushConditions() {
  clearTimeout(conditionsTimer);
  if (!pendingConditions) return;
  const { id, value, text } = pendingConditions;
  pendingConditions = null;
  savedConditions = text;
  // 저장하지 못해도 질문과 답은 남아 있고, 다시 열 때 답에서 조건을 되살린다. 조건을 다시 바꾸면 또 저장한다.
  chats.saveConditions(id, value).catch(() => { savedConditions = ""; });
}
watch(conditions, queueConditions);
function restoreConditions(saved, plans) {
  if (saved) {
    target.value = targets.value.some(item => item.target_id === saved.target_id) ? saved.target_id : "";
    site.value = { name: saved.site?.name ?? "", latitude: saved.site?.latitude ?? null, longitude: saved.site?.longitude ?? null };
    placeQuery.value = saved.place_query ?? "";
    date.value = saved.date ?? "";
    endDate.value = saved.end_date ?? "";
    start.value = saved.start ?? "";
    end.value = saved.end ?? "";
    equipment.value = saved.equipment || "naked_eye";
    transport.value = saved.transport ?? "";
    dateConfirmed.value = Boolean(saved.date_confirmed) && validDate(date.value);
    dateFlexible.value = Boolean(saved.date_flexible);
    siteFlexible.value = Boolean(saved.site_flexible);
    if (!hasSite.value && placeQuery.value) void findPlaces(true);
  } else {
    // 조건을 저장하기 전에 나눈 대화는 답을 차례로 다시 적용해 되살린다.
    for (const job of plans) apply(job, null);
  }
  if (date.value && date.value < kstDay.format(new Date())) {
    date.value = "";
    dateConfirmed.value = false;
    resetObservationTime();
  }
}

/** 대화를 연다. 그때 정한 조건도 되살리고, 날짜가 지났으면 다시 묻는다. 결과는 최신 예보로 다시 계산한다. */
async function openChat(id) {
  if (sending.value || (id === chats.state.activeId && chatIds.value.length)) return;
  const request = ++openRequest;
  openingId.value = id;
  error.value = "";
  try {
    const chat = await chats.open(id);
    if (stopped || request !== openRequest) return;
    newChat();
    for (const job of chat.turns) prompts.value[job.id] = chat.questions[job.id] || job.result?.message || "";
    jobs.value = [...chat.turns].reverse();
    chatIds.value = jobs.value.map(job => job.id);
    chats.setActive(id);
    const plans = chat.turns.filter(job => job.state === "completed" && job.result && !handsOffToAtlas(job) &&
      (!job.result.intent || job.result.intent === "plan"));
    restoreConditions(chat.conditions, plans);
    savedConditions = JSON.stringify(conditions.value);
    if (plans.length) graphRequest.value = plans.at(-1);
  } catch (cause) {
    if (!stopped && request === openRequest) showError(cause);
  } finally {
    if (request === openRequest) openingId.value = "";
  }
}
async function pickChat(id) {
  if (!roomy.matches) listOpen.value = false;
  chatOpen.value = true;
  await openChat(id);
}
function forgetChat(id) {
  if (pendingConditions?.id === id) pendingConditions = null;
  playSound("click");
  if (chats.state.activeId === id) newChat();
}
/** 목록을 불러오고, 보던 대화가 있으면 이어서 연다. 다른 모드에서 천체를 골라 왔으면 새 대화로 둔다. */
async function startChats() {
  await chats.start();
  const last = chats.state.activeId;
  if (stopped || !last || chatIds.value.length || sending.value) return;
  if (plannerContext.selectedTargetId) { chats.setActive(""); return; }
  await openChat(last);
  if (!chatIds.value.length) {
    chats.setActive("");
    error.value = "";
  }
}
// 로그인이나 로그아웃으로 계정이 바뀌면 앞 계정의 대화와 조건을 화면에 남기지 않는다.
watch(accountKey, (_, previous) => {
  pendingConditions = null;
  clearTimeout(conditionsTimer);
  openRequest += 1;
  openingId.value = "";
  if (previous !== "guest" || chatIds.value.length) {
    sending.value = false;
    // 새 계정이 마지막에 보던 대화는 지우지 않고 startChats에서 다시 연다.
    clearChat();
    site.value = { name: "", latitude: null, longitude: null };
  }
  jobs.value = [];
  prompts.value = {};
  void startChats();
});

// ── 대화창에 보여 줄 줄 ──
const chatTitle = computed(() => {
  if (!chatIds.value.length) return "새 대화";
  return chats.state.items.find(item => item.id === chats.state.activeId)?.title || prompts.value[chatIds.value.at(-1)] || "대화";
});
const chatRows = computed(() => [...chatJobs.value].reverse().map(job => {
  const latest = job.id === latestTurn.value?.id;
  const handoff = handsOffToAtlas(job);
  const preview = timePreviews.value[job.id];
  const asking = latest && Boolean(followUp.value);
  const question = !handoff && !asking && job.result?.follow_up?.field !== "time" && job.result?.follow_up?.question;
  const shown = chatVisibility.value[job.id];
  return {
    id: job.id,
    done: job.state === "completed",
    question: prompts.value[job.id] || "",
    status: job.state === "completed" ? "" : batchLabel(job),
    answer: handoff ? atlasGuidance : planHelp.value[job.id] || job.result?.summary || job.result?.error || job.poll_warning || "",
    copyText: assistantText(job),
    handoff,
    asking,
    notes: latest ? [preview?.busy && (preview.searchingNext ? "다음 관측 가능 날짜를 찾고 있어요…" : "선택한 날짜의 관측 가능 시간대를 계산하고 있어요…"), preview?.note].filter(Boolean) : [],
    details: [
      question,
      latest && !hasSite.value && places.value.length > 0 && "관측지 검색 결과에서 장소를 하나 선택해 주세요.",
      job.id === graphRequest.value?.id && !hasSite.value && !places.value.length && placeNote.value,
      selectedWindows.value[job.id] && "선택한 시간대 · " + windowLabel(selectedWindows.value[job.id]),
      chatVisibilityBusy.value === job.id && "가시성 계산 중…",
      chatVisibilityErrors.value[job.id],
    ].filter(Boolean),
    result: job.id !== activeResultId.value && (shown || preview?.chart)
      ? { label: shown?.observation_start ? windowLabel({ start: shown.observation_start, end: shown.observation_end }) + " · KST" : "" } : null,
  };
}));
// 지도 중심과 경로를 대화창과 결과 칸에 가리지 않는 곳에 맞춘다. 좁은 화면에서는 지도가 따로 있어 가리는 것이 없다.
function mapInset() {
  if (stacked.value || !dock.value) return { left: 0, right: 0 };
  return { left: dock.value.offsetLeft + dock.value.offsetWidth, right: Math.min(335, Math.max(215, window.innerWidth * 0.24)) + 16 };
}

const scheduleTarget = computed(() => (VISIBILITY_RULES[store.planner.selectedTargetId] ? store.planner.selectedTargetId : ""));
// 천체를 고른 채 들어오면 대화 탭이 반으로 나뉘어 왼쪽은 대화, 오른쪽은 보이는 일정이 열린다.
const split = computed(() => tab.value === "chat" && Boolean(scheduleTarget.value) && target.value === scheduleTarget.value);
// 계획 탭에서 지도를 열면 오른쪽에 그 장소의 구글 지도가 열린다(화면을 반으로 나눈다).
const mappedPlan = ref(null);
const mapOpen = computed(() => tab.value === "plans" && Boolean(mappedPlan.value));

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const SEOUL_CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// 보이는 일정의 한 구간으로 계획 요청 문장을 채운다. 지역은 사용자가 이어서 말한다.
function draftFromWindow(window) {
  const name = TARGET_NAMES_KO[scheduleTarget.value];
  const hours = Math.min(2, Math.max(1, Math.round((window.end - window.start) / 3600000)));
  const startAt = window.ongoing ? window.peak : window.start;
  message.value = `${SEOUL_DAY.format(startAt)} ${SEOUL_CLOCK.format(startAt)}에 집 앞에서 ${name}을 ${hours}시간 보고 싶어.`;
  tab.value = "chat";
}

function skyFromWindow({ window, location }) {
  showGroundPlan({
    targetId: scheduleTarget.value,
    targetName: TARGET_NAMES_KO[scheduleTarget.value],
    latitude: location.latitude,
    longitude: location.longitude,
    start: window.peak.toISOString(),
    end: window.end.toISOString(),
    placeName: location.isDefault ? "서울(기본값)" : "내 현재 위치",
  });
}

const batchLabel = (job) => activeStates.has(job.state) ? "처리 대기 중" :
  job.state === "completed" ? "조건 해석 완료" : "요청 실패";
watch(tab, (value) => {
  if (value !== "plans") mappedPlan.value = null;
}, { immediate: true });
onBeforeUnmount(registerModeDiagnostics("planner", () => ({ "관측 대상": target.value, "탭": tab.value })));
</script>

<template>
  <main aria-label="관측 플래너" class="planner" :class="{ 'planner-map-view': tab === 'chat' }">
    <Transition name="meteor-rain">
      <div v-show="sending" class="asteria-meteors" aria-hidden="true">
        <span v-for="meteor in 8" :key="meteor"></span>
      </div>
    </Transition>
    <span class="asteria-loading-status" role="status">{{ sending ? "아스테리아가 응답을 준비하고 있어요." : "" }}</span>
    <header class="top">
      <nav class="modes" aria-label="플래너 구역">
        <button v-for="section in plannerSections" :key="section.id" type="button" class="mode"
          :aria-pressed="tab === section.id" @click="tab = section.id">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="section.icon" /></svg>
          <span>{{ section.label }}</span>
          <b v-if="section.id === 'plans' && troubledCount" class="count" :title="`예보가 나빠진 계획 ${troubledCount}개`">{{ troubledCount }}<i>개 계획의 예보가 나빠졌어요</i></b>
        </button>
      </nav>
      <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    </header>

    <div class="section-viewport">
      <Transition :name="sectionTransition">
    <div :key="tab" class="body" :class="{ split: mapOpen, 'map-workspace': tab === 'chat', 'list-open': listOpen, 'chat-folded': !chatOpen }">
      <div v-if="tab === 'chat'" class="planner-map-layer">
        <PlannerSiteMap ref="siteMap" :site="site" :route="mapRoute" :inset="mapInset" @pick="pickMap" @place="pickPlace" @address="applyMapAddress">
          <template #fallback>
          <form class="row" role="search" aria-label="관측지 검색" @submit.prevent="findPlaces()">
            <input v-model="placeQuery" aria-label="장소 검색" placeholder="장소 이름이나 주소" maxlength="120">
            <button :disabled="!placeQuery.trim() || placeBusy">{{ placeBusy ? "검색 중" : "검색" }}</button>
          </form>
          </template>
          <div v-if="places.length" class="place-results" aria-label="장소 검색 결과">
            <button v-for="place in places" :key="place.place_id" type="button" @click="pickPlace(place)">
              <strong>{{ place.name }}</strong>
              <small v-if="place.address">{{ place.address }}</small>
            </button>
          </div>
          <p v-if="placeNote" class="muted" role="status">{{ placeNote }}</p>
        </PlannerSiteMap>
      </div>

      <PlannerResultPanel v-if="tab === 'chat' && resultPanelOpen" ref="resultPanel" class="glass-panel"
        :chart="panelResult" :preview="panelPreview" :route="panelRoute" :direct="directPreview" :equipment-blocked="equipmentBlocked"
        :windows="windowChoices" :window-label="windowLabel" :selected-start="selectedWindows[activeResultId]?.start"
        :evaluating="Boolean(chatVisibilityBusy) && chatVisibilityBusy === activeResultId" :failure="chatVisibilityErrors[activeResultId]"
        :storable="canSaveChatPlan(panelResult)" :savable="Boolean(activeResultId)" :event="planEvent" :save-state="chatPlanSaves[panelResult?.id]" :navigation="navigation"
        @equipment="useEquipment" @window="applyObservationWindow(activeResultId, $event)" @save="saveChatPlan(panelResult)"
        @route="drawSiteRoute" @sky="observe(panelResult)">
        <template v-if="split && !panelResult && !panelRoute?.busy && !chatVisibilityBusy && !chatVisibilityErrors[activeResultId] && !directPreview" #schedule>
          <VisibilitySchedule :target-id="scheduleTarget" @plan="draftFromWindow" @sky="skyFromWindow" />
        </template>
      </PlannerResultPanel>
      <section v-if="tab === 'chat'" ref="dock" class="asteria-dock glass-panel" aria-label="아스테리아">
        <PlannerChatSidebar :chats="chats" :list-open="listOpen" :chat-open="chatOpen" :disabled="sending || Boolean(openingId)"
          @update:list-open="toggleList" @new="startNewChat" @open="pickChat" @removed="forgetChat" @toggle-chat="toggleChat" />
        <PlannerChat v-show="chatOpen || stacked" ref="chatPanel" v-model:message="message" v-model:choice="followUpChoice" v-model:other="followUpOther"
          :title="chatTitle" :rows="chatRows" :sending="sending" :opening="Boolean(openingId)" :rechecked="Boolean(recheckedChart)"
          :follow-up="followUp" :follow-up-options="followUpOptions" :follow-up-error="timeSelectionError" :window-label="windowLabel" :submit="sendMessage"
          @new="startNewChat" @follow-up="submitFollowUp" @result="showResult($event, true)" @rechecked="showResult('', true)" @atlas="openAtlas">
          <template #conditions>
            <PlannerConditions v-model:target="target" v-model:equipment="equipment" v-model:date="date" v-model:transport="transport"
              :targets="targets" :date-text="conditionDate" :time-text="conditionTime" :place-text="conditionPlace" :hint="conditionHint" :fresh="!chatIds.length"
              @search="openSiteSearch" @change="resetObservationTime" @change-date="changeObservationDate">
              <button v-if="followUp?.field === 'site' && followUpOther && hasSite" type="button"
                :disabled="sending" @click="submitFollowUp(latestTurn.id)">이 관측지 사용</button>
            </PlannerConditions>
          </template>
        </PlannerChat>
      </section>
      <div v-if="tab !== 'chat'" class="pane">
        <PlannerTonight v-if="tab === 'tonight'" :site="hasSite ? site : null" :busy="sending" @plan="planFromTonight" @sky="skyFromTonight" />
        <PlannerEvents v-else-if="tab === 'events'" :site="hasSite ? site : null" :busy="sending" @plan="planFromTonight" @sky="skyFromTonight" />
        <PlannerPlans v-else class="plan-content" :targets="targets" :target-id="target" :busy="runBusy" :mapped-id="mappedPlan?.id"
          @chat="tab = 'chat'" @recheck="recheck" @sky="observe" @map="mappedPlan = $event" @plan="planFromTonight" />
      </div>
<aside v-if="mapOpen" class="content" aria-label="장소 지도">
      <PlaceMap :key="mappedPlan.id" :plan="mappedPlan" />
    </aside>
    </div>
      </Transition>
    </div>
  </main>
</template>
<style scoped>
.planner { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; overflow: hidden; background: #0b0e16; color: #e7e9f0; }
.top, .section-viewport { position: relative; z-index: 1; }
.asteria-loading-status { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.asteria-meteors { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
.meteor-rain-enter-active { transition: opacity 260ms ease-out; }
.meteor-rain-leave-active { transition: opacity 360ms ease-in; }
.meteor-rain-enter-from, .meteor-rain-leave-to { opacity: 0; }
.asteria-meteors span {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: clamp(60px, 9vw, 144px);
  height: 3px;
  border-radius: 50%;
  background: linear-gradient(90deg, #f3f8ff, #93c6ffb3 26%, transparent);
  filter: drop-shadow(0 0 4px #7fbaff99);
  opacity: 0;
  animation: asteria-meteor var(--period) linear var(--delay) infinite;
}
.asteria-meteors span:nth-child(1) { --x: 36%; --y: 8%; --period: 3.6s; --delay: -.32s; }
.asteria-meteors span:nth-child(2) { --x: 76%; --y: 9%; --period: 4.2s; --delay: .44s; }
.asteria-meteors span:nth-child(3) { --x: 58%; --y: 34%; --period: 4.8s; --delay: 1.14s; }
.asteria-meteors span:nth-child(4) { --x: 92%; --y: 41%; --period: 4.5s; --delay: 1.82s; }
.asteria-meteors span:nth-child(5) { --x: 30%; --y: 40%; --period: 5s; --delay: 2.54s; }
.asteria-meteors span:nth-child(6) { --x: 65%; --y: 60%; --period: 4.6s; --delay: 3.07s; }
.asteria-meteors span:nth-child(7) { --x: 48%; --y: 18%; --period: 5.4s; --delay: 3.66s; }
.asteria-meteors span:nth-child(8) { --x: 82%; --y: 63%; --period: 5.2s; --delay: 4.25s; }
@keyframes asteria-meteor {
  0% { opacity: 0; transform: translate(0, 0) rotate(-36deg); }
  6% { opacity: .88; }
  27%, 100% { opacity: 0; transform: translate(-22vw, 16vw) rotate(-36deg); }
}
@media (prefers-reduced-motion: reduce), print {
  .asteria-meteors { display: none; }
}
.top { flex: none; display: grid; justify-items: center; gap: 6px; padding: 18px 28px 10px; }
.modes { display: flex; gap: 6px; align-items: flex-start; }
.mode { min-width: 66px; display: flex; flex-direction: column; align-items: center; gap: 5px; position: relative; padding: 9px 12px 10px; white-space: nowrap; border: 1px solid transparent; border-radius: var(--atlas-radius-m); background: transparent; color: #fff; font: inherit; font-size: 11px; line-height: 1.55; cursor: pointer; }
@media (max-width: 420px) { .modes { gap: 0; } .mode { min-width: 58px; padding-inline: 6px; } }
.mode svg { width: 23px; height: 23px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; }
.mode span { opacity: .7; }
.mode:hover span, .mode[aria-pressed=true] span { opacity: 1; }
.mode[aria-pressed=true]::after { content: ""; position: absolute; bottom: 3px; width: 14px; height: 2px; border-radius: 2px; background: currentColor; }
.count { position: absolute; top: 4px; left: calc(50% + 7px); min-width: 17px; box-sizing: border-box; padding: 0 5px; border-radius: 9px; background: #f6a677; color: #24140d; font-size: 11px; font-weight: 700; line-height: 17px; }
.count i { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.mode:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
/* 탭 공통: 천체를 고른 채 들어오면 반으로 나뉘어 왼쪽은 탭 내용, 오른쪽은 일정. 고르지 않으면 전체 폭. */
.section-viewport { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); overflow: clip; }
.section-viewport > .body { grid-area: 1 / 1; min-width: 0; }
.section-forward-enter-active, .section-forward-leave-active,
.section-backward-enter-active, .section-backward-leave-active {
  transition: transform 340ms cubic-bezier(.25, .75, .25, 1);
}
.section-forward-leave-active, .section-backward-leave-active { pointer-events: none; }
.section-forward-enter-from, .section-backward-leave-to { transform: translateX(100%); }
.section-backward-enter-from, .section-forward-leave-to { transform: translateX(-100%); }
@media (prefers-reduced-motion: reduce) {
  .section-forward-enter-active, .section-forward-leave-active,
  .section-backward-enter-active, .section-backward-leave-active { transition: none; }
}
.body { min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); overflow: hidden; }
.body.split { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.pane { min-width: 0; min-height: 0; overflow: auto; padding: 0 28px 16px; }
.content { min-width: 0; min-height: 0; overflow: auto; border-left: 1px solid #ffffff14; }
.content :deep(.schedule) { margin: 0; padding: 20px 28px 12px; border: 0; border-radius: 0; background: transparent; }
/* 출처 문구는 화면 맨 아래 */
button:disabled { cursor: default; }
@media (max-width: 800px) {
  .pane { padding: 0 16px 12px; }
  .body.split { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 40%) minmax(0, 1fr); }
  .body.split .content { order: -1; border-left: 0; border-bottom: 1px solid #ffffff14; }
}

.plan-content { width: min(760px, 100%); margin-inline: auto; }

.row input { flex: 1; }
.place-results { display: grid; gap: 4px; margin-top: 6px; max-height: 140px; overflow-y: auto; overscroll-behavior: contain; }
.place-results button { text-align: left; overflow-wrap: anywhere; }
.place-results small { display: block; color: #a9afbc; }
.muted { color: #a9afbc; }
.feedback { padding: 0 24px; margin: 0 auto; color: #ffc9ad; }
@media print {
  .planner { position: static; display: block; overflow: visible; color: #111; background: white; }
  .planner .section-viewport, .planner .body, .planner .pane { display: block; overflow: visible; }
  .top, .feedback, .content, .planner::after { display: none !important; }
}

.planner-map-view .top { position: absolute; z-index: 3; top: 0; left: 50%; transform: translateX(-50%); padding: 10px 0 0; width: max-content; max-width: 100%; }
/* 지도 글씨와 겹쳐도 탭 이름이 읽히게 뒤를 어둡게 깐다. */
.planner-map-view .modes { padding: 0 4px; border: 1px solid #a8bdd03c; border-radius: var(--atlas-radius-l); background: #111a26e6; backdrop-filter: blur(13px); }
.planner-map-view .top .feedback { max-width: 32ch; background: #191f29; padding: 5px 9px; border-radius: var(--atlas-radius-m); }
.map-workspace { position: relative; isolation: isolate; background: #101923; }
.planner-map-layer { position: absolute; inset: 0; }
.planner-map-layer :deep(.place-results), .planner-map-layer :deep(.row) { background: #18222ef5; border-radius: var(--atlas-radius-m); padding: 8px; }
/* 왼쪽 대화 패널: 도구 줄 · 대화 목록 · 대화창. 위로는 탭, 아래로는 모드 바퀴와 겹치지 않게 둔다. */
.map-workspace {
  --chat-width: clamp(340px, 29vw, 480px);
  --dock-width: calc(54px + var(--chat-width));
  --result-width: clamp(215px, 24vw, 335px);
}
.map-workspace.chat-folded { --dock-width: 54px; }
.glass-panel {
  background: #151f2bea; border: 1px solid #a8bdd03c; border-radius: var(--atlas-radius-l);
  backdrop-filter: blur(13px); box-shadow: 0 8px 30px #070e1740;
}
.asteria-dock {
  position: absolute; z-index: 3; left: 16px; top: 88px; box-sizing: border-box; width: var(--dock-width); overflow: hidden;
  bottom: calc(var(--mode-switch-edge) + var(--mode-switch-size) * var(--mode-switch-scale) + 10px);
  min-height: 300px; display: flex;
}
.asteria-dock .chat { flex: 1; }
.map-workspace.chat-folded .asteria-dock { bottom: auto; min-height: 0; }
@media (min-width: 1440px) {
  .map-workspace.list-open { --dock-width: calc(302px + var(--chat-width)); }
  .map-workspace.list-open.chat-folded { --dock-width: 302px; }
  .map-workspace.list-open.chat-folded .asteria-dock { bottom: calc(var(--mode-switch-edge) + var(--mode-switch-size) * var(--mode-switch-scale) + 10px); }
}
/* 좁으면 목록이 대화창을 밀지 않고 그 위에 잠깐 뜬다. */
@media (min-width: 901px) and (max-width: 1439.98px) {
  .asteria-dock :deep(.side) { position: absolute; z-index: 2; inset: 0 auto 0 52px; width: 248px; box-shadow: 12px 0 30px #0009; }
}
/* 지도 검색은 대화 패널과 결과 칸 사이에 둔다. */
.planner-map-layer :deep(:is(.map-search, .map-search-feedback)) {
  left: calc(16px + var(--dock-width) + 12px); right: calc(var(--result-width) + 28px);
  width: auto; max-width: 390px; margin-inline: auto; transform: none;
}
.planner-map-layer :deep(.map-search) { top: 88px; }
.planner-map-layer :deep(.map-search-feedback) { top: 134px; }
.planner-result {
  --planner-card-top: 16px;
  position: absolute; z-index: 2; top: var(--planner-card-top); right: 16px; box-sizing: border-box; width: var(--result-width);
  max-height: max(0px, calc(100% - var(--planner-card-top) - var(--atlas-controls-bottom) - var(--atlas-control-size) - 12px));
  overflow: auto; overscroll-behavior-y: contain; scrollbar-width: thin;
}

/* 좁은 화면: 지도 → 대화 → 결과 순서로 쌓고, 왼쪽 아래 모드 휠과 오른쪽 아래 버튼에 가리지 않게 끝을 비운다. */
@media (max-width: 900px) {
  .planner { --planner-foot: calc(var(--atlas-controls-bottom) + var(--mode-switch-size, 112px)); }
  .planner::after {
    content: ""; position: absolute; z-index: 2; inset: auto 0 0; height: calc(var(--planner-foot) + 36px); pointer-events: none;
    background: linear-gradient(transparent, #0b0e16f2 34px, #0b0e16);
  }
  .pane { padding-bottom: calc(var(--planner-foot) + 48px); }
  /* 결과가 길어질 때 아래 조건 카드를 붙잡고 화면이 밀리지 않게 스크롤 고정을 끈다. */
  .map-workspace { display: flex; flex-direction: column; gap: 10px; overflow: auto; overflow-anchor: none; padding: 0 12px calc(var(--planner-foot) + 48px); }
  .planner-map-layer { position: relative; inset: auto; flex: 0 0 330px; margin: 0 -12px; }
  .planner-map-layer :deep(:is(.map-search, .map-search-feedback)) { inset-inline: 14px; }
  .planner-result { position: relative; inset: auto; width: 100%; max-height: none; flex-shrink: 0; order: 2; }
  .map-workspace .asteria-dock { position: relative; inset: auto; flex: none; order: 1; flex-direction: column; width: 100%; min-height: 0; }
  .asteria-dock .chat { flex: none; }
  .asteria-dock :deep(.chat-scroll) { max-height: 50dvh; }
}
</style>
