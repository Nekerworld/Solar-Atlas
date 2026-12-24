import { computed, reactive, ref, watch } from "vue";
import { accountKey } from "../api/communityApi";
import { dashboard } from "./api";
import { forecastRange, splitPlans } from "./direct";
import { judgeItem } from "./forecast";
import { hasCoordinates } from "./maps";
import { dropRecord, keepRecord, keptRecords, recordBody, sendRecord } from "./record";

// 저장한 계획과 그 예보. 계획 탭의 카드와 위쪽 탭의 알림 개수가 함께 쓴다.
export const plans = ref([]);
export const plansState = reactive({ loading: false, error: "" });
const forecasts = ref({});
/** 계획 id → saving(저장 중), saved(저장함), error(아직 못 보냄) */
export const recordStates = ref({});

const FRESH = 10 * 60000;
let loadNumber = 0;
let loadedAt = 0;
export async function loadPlans() {
  const request = ++loadNumber;
  plansState.loading = true;
  plansState.error = "";
  try {
    const { items } = await dashboard.schedules();
    if (request !== loadNumber) return;
    // 아직 서버에 닿지 않은 기록이 있으면 그 내용을 보여 주고 다시 보낸다.
    const kept = keptRecords();
    plans.value = items.map(plan => kept[plan.id] ? { ...plan, record: kept[plan.id] } : plan);
    loadedAt = Date.now();
    for (const id of Object.keys(kept)) if (items.some(plan => plan.id === id)) void flush(id);
    void loadForecasts();
  } catch (cause) {
    if (request === loadNumber) plansState.error = cause.message;
  } finally {
    if (request === loadNumber) plansState.loading = false;
  }
}
/** 플래너로 돌아왔을 때 부른다. 방금 불러왔으면 그대로 쓴다. */
export function refreshPlans() { if (Date.now() - loadedAt > FRESH) void loadPlans(); }

export function forgetPlan(id) {
  plans.value = plans.value.filter(plan => plan.id !== id);
  dropRecord(id);
}
// 로그인·로그아웃하면 볼 수 있는 계획이 달라진다.
watch(accountKey, () => {
  plans.value = [];
  forecasts.value = {};
  recordStates.value = {};
  void loadPlans();
});

// ── 예보 ────────────────────────────────────────────────────────────────
// 계획마다 한 번만 받아서 항목들이 나눠 쓴다. 계획이 많아도 예보 서버에 몰리지 않게 하나씩 부른다.
let forecastNumber = 0;
async function loadForecasts() {
  const run = ++forecastNumber;
  for (const plan of splitPlans(plans.value).upcoming) {
    const { site } = plan.items[0];
    if (!hasCoordinates(site) || Date.now() - (forecasts.value[plan.id]?.at ?? 0) < FRESH) continue;
    const range = forecastRange(Date.parse(plan.items[0].observation_start), Math.max(...plan.items.map(item => Date.parse(item.observation_end))));
    let next = { state: "far", hours: [] };
    if (range) {
      try {
        const { hours } = await dashboard.weather({ latitude: site.latitude, longitude: site.longitude, ...range });
        next = hours.length ? { state: "ready", hours, at: Date.now() } : { state: "none", hours: [] };
      } catch { next = { state: "none", hours: [] }; }
    }
    if (run !== forecastNumber) return;
    forecasts.value = { ...forecasts.value, [plan.id]: next };
  }
}
/** 한 항목의 예보. state는 loading, far(아직 이름), none(못 받음), ready이고 ready일 때 판정이 함께 온다. */
export function itemForecast(plan, item) {
  const row = forecasts.value[plan.id];
  if (!row) return { state: "loading" };
  return row.state === "ready" ? { state: "ready", ...judgeItem(plan, item, row.hours) } : { state: row.state };
}
/** 지금 예보로는 보기 어려운 계획인가 */
export const isTroubled = plan => forecasts.value[plan.id]?.state === "ready" && plan.items.some(item => itemForecast(plan, item).status === "bad");
export const troubledCount = computed(() => splitPlans(plans.value).upcoming.filter(isTroubled).length);

// ── 관측 기록 ───────────────────────────────────────────────────────────
async function flush(id, owner = accountKey()) {
  recordStates.value = { ...recordStates.value, [id]: "saving" };
  try {
    const saved = await sendRecord(id, dashboard.record, owner);
    if (!saved) return;
    const plan = plans.value.find(row => row.id === id);
    if (plan) plan.record = saved.record;
    recordStates.value = { ...recordStates.value, [id]: "saved" };
  } catch { recordStates.value = { ...recordStates.value, [id]: "error" }; }
}
/** 결과나 메모를 고친다. 화면에 먼저 반영하고, 서버에 못 닿으면 이 브라우저에 남겨 다음에 보낸다. */
export function saveRecord(plan, change) {
  plan.record = { ...plan.record, ...recordBody({ ...recordBody(plan.record), ...change }) };
  keepRecord(plan.id, plan.record);
  return flush(plan.id);
}
export const retryRecord = plan => flush(plan.id);
/** Constellation에 사진을 올린 뒤 게시물 번호를 계획에 남긴다. 그사이 로그인했어도 계획의 원래 주인 자격으로 저장한다. */
export function attachShot(draft, shotId) {
  const record = { ...draft.record, shot_id: shotId };
  keepRecord(draft.planId, record, draft.owner);
  const plan = plans.value.find(row => row.id === draft.planId);
  if (plan) plan.record = { ...plan.record, ...record };
  return flush(draft.planId, draft.owner);
}
if (typeof window !== "undefined") window.addEventListener("online", () => { for (const id of Object.keys(keptRecords())) void flush(id); });
