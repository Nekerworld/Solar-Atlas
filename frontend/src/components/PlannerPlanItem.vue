<script setup>
import { computed, ref } from "vue";
import { requestUserLocation } from "../data/userLocation";
import { dashboard } from "../planner/api";
import { PREPARE_MINUTES, departureTime } from "../planner/direct";
import { hasCoordinates } from "../planner/maps";
import { clockOf, dayKey, dayOf, pointingText } from "../planner/night";
import SkyDome from "./SkyDome.vue";

const props = defineProps({ item: { type: Object, required: true }, upcoming: Boolean, mapped: Boolean,
  /** 이 시간대의 최신 예보(planner/planStore.js itemForecast) */
  forecast: { type: Object, default: null },
  /** 코스에서 "날씨 다시 확인"을 누른 뒤의 이 항목 평가 */
  rechecked: { type: Object, default: null } });
const emit = defineEmits(["sky", "map"]);

const STATUS = { SUITABLE: "조건 충족", UNVERIFIED: "확인 필요", UNSUITABLE: "조건 미달" };
const AGAIN = { SUITABLE: "지금 예보로도 볼 수 있어요.", UNVERIFIED: "아직 예보를 확인하지 못했어요.", UNSUITABLE: "지금 예보로는 보기 어려워요." };
const located = computed(() => hasCoordinates(props.item.site));
const start = computed(() => Date.parse(props.item.observation_start));
const end = computed(() => Date.parse(props.item.observation_end));
const best = computed(() => Date.parse(props.item.best_observation?.time) || (start.value + end.value) / 2);
const span = computed(() => `${dayOf(start.value)} ${clockOf(start.value)} – ${dayKey(start.value) === dayKey(end.value) ? "" : dayOf(end.value) + " "}${clockOf(end.value)}`);

const NO_FORECAST = { loading: "최신 예보를 확인하고 있어요…", far: "예보는 관측일이 가까워지면 보여 드려요.", none: "지금은 예보를 불러오지 못했어요." };
const forecastText = computed(() => {
  if (!props.upcoming || !located.value || !props.forecast) return "";
  const { state, cloud, rain } = props.forecast;
  return NO_FORECAST[state] ?? (cloud == null || rain == null ? NO_FORECAST.none : `최신 예보: 구름 ${cloud}% · 강수 확률 ${rain}%`);
});

const TRANSPORT = { transit: "대중교통", driving: "자동차", walking: "도보" };
const departure = ref(null);
async function findDeparture() {
  departure.value = { busy: true };
  try {
    const location = await requestUserLocation();
    if (location.status !== "ok") throw new Error("현재 위치를 확인하지 못했어요. 브라우저의 위치 권한을 확인해 주세요.");
    const transport = props.item.transport || "driving";
    const route = await dashboard.siteRoute({ transport, destination: props.item.site,
      origin: { name: "내 현재 위치", latitude: location.latitude, longitude: location.longitude } });
    const leave = departureTime(start.value, route.duration_minutes);
    departure.value = leave < Date.now() ? { text: "지금 출발해도 시작 시각보다 늦어요", note: `${TRANSPORT[transport]} 약 ${Math.ceil(route.duration_minutes)}분` } : { text: `${dayKey(leave) === dayKey(start.value) ? "" : dayOf(leave) + " "}${clockOf(leave)}에 출발하세요`,
      note: `지금 위치에서 ${TRANSPORT[transport]} 약 ${Math.ceil(route.duration_minutes)}분, 준비 ${PREPARE_MINUTES}분 포함` };
  } catch (cause) { departure.value = { error: cause.message }; }
}
</script>

<template>
  <div class="item">
    <SkyDome v-if="located" class="dome" mini :latitude="item.site.latitude" :longitude="item.site.longitude" :time="best" :target-id="item.target_id" />
    <div class="copy">
      <p class="when">{{ span }}</p>
      <p class="note">{{ item.target_name }} · {{ item.site.name }}<template v-if="STATUS[item.status]"> · 저장할 때 {{ STATUS[item.status] }}</template></p>
      <p v-if="Number.isFinite(item.best_observation?.altitude_deg) && Number.isFinite(item.best_observation?.azimuth_deg)" class="note">
        {{ clockOf(best) }}에 가장 잘 보여요 · {{ pointingText({ altitude: item.best_observation.altitude_deg, azimuth: item.best_observation.azimuth_deg }) }}</p>
      <p v-if="forecastText" class="note" role="status">{{ forecastText }}</p>
      <p v-if="AGAIN[rechecked?.status]" class="leave" role="status">{{ AGAIN[rechecked.status] }}</p>
      <p v-if="departure?.text" class="leave" role="status">{{ departure.text }} <small>{{ departure.note }}</small></p>
      <p v-if="departure?.error" class="alert" role="alert">{{ departure.error }}</p>
      <div class="actions">
        <button type="button" :disabled="!located" @click="emit('sky', item)">플라네타리움에서 보기</button>
        <button type="button" :aria-pressed="mapped" @click="emit('map')">{{ mapped ? "지도 닫기" : "지도" }}</button>
        <button v-if="upcoming" type="button" :disabled="!located || departure?.busy" @click="findDeparture">{{ departure?.busy ? "경로 확인 중…" : "출발 시각 계산" }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.item { display: flex; align-items: flex-start; gap: 16px; margin-top: 10px; }
.dome { flex: none; width: 124px; }
.copy { flex: 1; min-width: 0; }
p { margin: 0; }
.when { color: #e9f3ff; font-size: 14px; font-variant-numeric: tabular-nums; }
.note { margin-top: 4px; color: #a9afbc; font-size: 13px; }
.leave { margin-top: 6px; color: #ffd0a9; font-size: 14px; font-variant-numeric: tabular-nums; }
.leave small { color: #a9afbc; font-size: 12px; }
.alert { margin-top: 6px; color: #ffc9ad; font-size: 13px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
button { min-height: 34px; padding: 6px 12px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; color: #e9f3ff; font: inherit; font-size: 13px; cursor: pointer; }
button:hover:enabled { background: #39516b80; }
button:disabled { opacity: .45; cursor: default; }
button[aria-pressed=true] { border-color: #f6a677; background: #f6a67724; }
button:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
@media (max-width: 520px) { .dome { width: 84px; } .item { gap: 10px; } }
@media print { .actions { display: none; } p, small { color: #111 !important; } }
</style>
