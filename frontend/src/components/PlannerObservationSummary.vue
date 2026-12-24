<script setup>
import { computed, ref, watch } from "vue";
import { dashboard } from "../planner/api";
import { moonNote, unverifiedLabels } from "../planner/conditions";
import { buildNight } from "../planner/night";
import NightTimeline from "./NightTimeline.vue";
import SkyDome from "./SkyDome.vue";

const props = defineProps({ chart: { type: Object, required: true }, route: Object, canSave: Boolean, preview: Boolean });

const forecastChecks = () => props.chart.checks?.filter(check =>
  ["cloud_cover", "precipitation_probability"].includes(check.field)) ?? [];
function weatherUnconfirmed() {
  return props.chart.weather_unconfirmed === true ||
    props.chart.sources?.some(source => source.kind === "forecast" && source.available === false) ||
    forecastChecks().some(check => check.status === "UNKNOWN" || check.value == null);
}
function clock(iso) {
  return iso ? new Intl.DateTimeFormat("ko-KR", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul",
  }).format(new Date(iso)) : "—";
}
// 결과의 밤 전체를 다시 그린다. 점수는 서버가 계산한 값을 쓰고, 서버가 보지 않은 시각만 같은 식으로 채운다.
const window = computed(() => {
  const { observation_start: start, observation_end: end, visible_windows: windows } = props.chart;
  const row = start && end ? { start, end } : windows?.[0];
  return row ? { start: Date.parse(row.start), end: Date.parse(row.end) } : null;
});
const best = computed(() => Date.parse(props.chart.best_observation?.time) || window.value?.start ||
  Date.parse(props.chart.suitability_timeline?.[0]?.time) || null);
const night = computed(() => {
  if (!best.value) return null;
  const { latitude, longitude } = props.chart.site;
  const whole = buildNight({ latitude, longitude, at: new Date(best.value) });
  if (!whole || (whole.start <= best.value && best.value <= whole.end)) return whole;
  // 낮에 찍는 달처럼 추천 시각이 밤 밖이면 그 앞뒤 6시간을 보여 준다.
  return buildNight({ latitude, longitude, range: { start: best.value - 6 * 3600000, end: best.value + 6 * 3600000 } });
});
const time = ref(0);
watch(best, value => { time.value = value ?? 0; }, { immediate: true });
const hours = ref([]);
watch(night, async (value, _, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  hours.value = [];
  if (!value) return;
  try {
    const data = await dashboard.weather({ latitude: value.latitude, longitude: value.longitude, start: value.start, end: value.end });
    if (current) hours.value = data.hours;
  } catch { /* 구름 줄 없이 고도만 보여 준다. */ }
}, { immediate: true });
const scores = computed(() => (props.chart.suitability_timeline ?? []).filter(point => Number.isFinite(point.score))
  .map(point => ({ time: Date.parse(point.time), score: point.score })));
function serverScore(at) {
  const point = scores.value.reduce((near, item) => !near || Math.abs(item.time - at) < Math.abs(near.time - at) ? item : near, null);
  return point && Math.abs(point.time - at) <= 5 * 60000 ? point.score : null;
}
function compass(azimuth) {
  return ["북", "북동", "동", "남동", "남", "남서", "서", "북서"][Math.round(azimuth / 45) % 8];
}
</script>

<template>
  <section class="observation-summary" aria-label="관측 계획 시각화">
    <h3>{{ chart.target_name }}</h3>
    <p v-if="chart.equipment_check?.message" class="equipment" :class="chart.equipment_check.status">{{ chart.equipment_check.message }}</p>
    <p v-if="weatherUnconfirmed()" class="muted">기상 미확인 · 천체 위치와 하늘 밝기 조건으로 확인한 결과입니다.</p>
    <p v-else-if="chart.weather_difficult" class="muted">기상 조건이 관측에 불리합니다.</p>
    <template v-if="canSave">
        <p><strong>추천 시간대</strong> · {{ clock(chart.observation_start) }} – {{ clock(chart.observation_end) }} KST</p>
        <p class="muted">{{ chart.site.name }}</p>
        <p v-if="chart.best_observation">
          <strong>가장 보기 좋은 시각</strong> · {{ clock(chart.best_observation.time) }}
          <template v-if="Number.isFinite(chart.best_observation.azimuth_deg)"> · {{ compass(chart.best_observation.azimuth_deg) }}쪽</template>
          <template v-if="Number.isFinite(chart.best_observation.altitude_deg)"> · 고도 {{ Math.round(chart.best_observation.altitude_deg) }}°</template>
        </p>
        <p class="muted"><strong>차선 시간대</strong> ·
          <template v-if="chart.alternative_window">{{ clock(chart.alternative_window.start) }} – {{ clock(chart.alternative_window.end) }}</template>
          <template v-else>확인된 다른 시간대 없음</template>
        </p>
      </template>
      <p v-else-if="!preview" class="muted">저장할 수 있는 관측 시간대가 없습니다.</p>
    <p v-if="moonNote(chart)" class="muted">{{ moonNote(chart) }}</p>
    <slot />
    <template v-if="night">
      <SkyDome class="dome" :latitude="chart.site.latitude" :longitude="chart.site.longitude" :time="time" :target-id="chart.target_id" />
      <NightTimeline v-model="time" :night="night" :hours="hours" :target-id="chart.target_id" :window="window" :score="serverScore" />
    </template>
      <p v-if="unverifiedLabels(chart).length" class="muted unverified">확인하지 못한 항목: {{ unverifiedLabels(chart).join(", ") }}. 떠나기 전에 직접 확인해 주세요.</p>
      <p v-if="route?.busy" class="muted" role="status">관측지와 이동 경로 확인 중…</p>
      <p v-else-if="route?.note" class="muted" role="status">{{ route.note }}</p>
      <div v-else-if="route?.item" class="route-summary">
        <strong>추천 관측지까지 가는 길</strong>
        <p>{{ route.item.candidate.site.name }} · 약 {{ Math.ceil(route.item.duration_minutes) }}분</p>
      </div>
  </section>
</template>

<style scoped>
.observation-summary { margin: 12px 0; }
h3 { font-size: 14px; margin: 0 0 6px; }
.dome { max-width: 220px; margin: 8px auto 4px; }
.muted { color: #a9afbc; }
.equipment { color: #c5cede; }
.equipment:is(.no, .hard) { color: #ffc9ad; }
.unverified { margin-top: 8px; font-size: 12px; }
.route-summary { padding: 8px 0; }
.observation-summary a { color: #a9c8ef; }
</style>
