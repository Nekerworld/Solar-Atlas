<script setup>
import { computed, ref, watch } from "vue";
import { viewMode } from "../data/viewMode";
import { dashboard } from "../planner/api";
import { CONSTELLATION_IDS, EQUIPMENT_NAMES, buildNight, clockOf, darkSpan, dayOf, nightPicks, pointingText, skyVerdict } from "../planner/night";
import { usePlannerPlace } from "../planner/place";
import NightTimeline from "./NightTimeline.vue";
import PlannerCourse from "./PlannerCourse.vue";
import PlannerPlace from "./PlannerPlace.vue";
import PlannerSiteCompare from "./PlannerSiteCompare.vue";
import SkyDome from "./SkyDome.vue";

const props = defineProps({ site: { type: Object, default: null }, busy: Boolean });
const emit = defineEmits(["plan", "sky"]);

const LAST_NIGHT = 6;
const now = ref(Date.now());
const offset = ref(0);
const at = usePlannerPlace(() => props.site);
const { place } = at;
// 플래너는 숨겨 둘 뿐 없애지 않으므로, 돌아오면 지금 시각으로 다시 고른다.
watch(viewMode, mode => { if (mode === "planner") now.value = Date.now(); });

const night = computed(() => buildNight({ latitude: place.value.latitude, longitude: place.value.longitude, at: new Date(now.value), offset: offset.value }));
const hours = ref([]);
const forecast = ref("loading");
watch(night, async (value, _, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  hours.value = [];
  forecast.value = "loading";
  try {
    const data = await dashboard.weather({ latitude: value.latitude, longitude: value.longitude, start: value.start, end: value.end });
    if (!current) return;
    hours.value = data.hours;
    forecast.value = data.available ? "ready" : "none";
  } catch {
    if (current) forecast.value = "none";
  }
}, { immediate: true });

const title = computed(() => offset.value === 0 ? "오늘 밤" : offset.value === 1 ? "내일 밤" : `${dayOf(night.value.start)} 밤`);
const verdict = computed(() => forecast.value === "loading" ? { key: "unknown", text: "예보를 불러오고 있어요…" } : skyVerdict(night.value, hours.value));
const dark = computed(() => darkSpan(night.value));
const from = computed(() => offset.value ? -Infinity : now.value);
const result = computed(() => nightPicks(night.value, hours.value, from.value));
const figures = computed(() => nightPicks(night.value, hours.value, from.value, CONSTELLATION_IDS).picks);
const FEW = 4;
const allFigures = ref(false);
const shownFigures = computed(() => allFigures.value ? figures.value : figures.value.slice(0, FEW));
const picks = computed(() => result.value.picks.slice(0, 5));
const hidden = computed(() => [...result.value.picks.slice(5).map(item => ({ ...item, reason: `${clockOf(item.best)}쯤 볼 수 있지만 다른 천체가 더 좋아요` })), ...result.value.hidden]);

const pickedId = ref("");
const picked = computed(() => [...picks.value, ...figures.value].find(item => item.id === pickedId.value) ?? picks.value[0] ?? figures.value[0]);
const courseOptions = computed(() => [...result.value.picks, ...figures.value.slice(0, 10)]);
const time = ref(night.value.start);
// 고른 천체나 밤이 바뀌면 가장 보기 좋은 시각으로 옮긴다.
watch(() => [picked.value?.id, picked.value?.best, night.value], () => { time.value = picked.value?.best ?? (night.value.start + night.value.end) / 2; }, { immediate: true });

const request = item => ({
  id: item.id, name: item.name, equipment: item.equipment, start: item.window.start, end: item.window.end,
  site: { name: place.value.name, latitude: place.value.latitude, longitude: place.value.longitude },
});
const cloudAt = computed(() => skyVerdict(night.value, hours.value));
</script>

<template>
  <section class="tonight" aria-labelledby="planner-tonight-title">
    <header>
      <div>
        <h2 id="planner-tonight-title">{{ title }} 하늘 <small>{{ dayOf(night.start) }}</small></h2>
        <PlannerPlace :at="at" :site="site" />
      </div>
      <div class="nights" role="group" aria-label="밤 바꾸기">
        <button type="button" aria-label="하루 앞의 밤" :disabled="offset === 0" @click="offset -= 1">‹</button>
        <button type="button" aria-label="하루 뒤의 밤" :disabled="offset === LAST_NIGHT" @click="offset += 1">›</button>
      </div>
    </header>

    <div class="sky-state">
      <p class="verdict" :class="verdict.key" role="status">{{ verdict.text }}</p>
      <dl>
        <div><dt>일몰</dt><dd>{{ night.sunset ? clockOf(night.sunset) : "없음" }}</dd></div>
        <div><dt>완전히 어두운 시간</dt><dd>{{ dark ? `${clockOf(dark.start)} – ${clockOf(dark.end)}` : "없음" }}</dd></div>
        <div><dt>평균 구름</dt><dd>{{ cloudAt.cloud == null ? "—" : cloudAt.cloud + "%" }}</dd></div>
        <div><dt>강수 확률</dt><dd>{{ cloudAt.rain == null ? "—" : cloudAt.rain + "%" }}</dd></div>
        <div><dt>달의 밝은 면</dt><dd>{{ Math.round(night.moonFraction * 100) }}%</dd></div>
      </dl>
    </div>

    <div class="timeline">
      <NightTimeline v-model="time" :night="night" :hours="hours" :target-id="picked?.id ?? 'moon'" :window="picked?.window" />
      <div v-if="picked" class="actions">
        <button type="button" class="primary" :disabled="busy" @click="emit('plan', request(picked))">{{ picked.name }} 계획 세우기</button>
        <button type="button" @click="emit('sky', { ...request(picked), time })">플라네타리움에서 보기</button>
      </div>
    </div>

    <div class="board">
      <div class="list">
        <h3>볼 만한 천체</h3>
        <p v-if="!picks.length" class="note">남은 시간에 볼 만한 천체가 없어요. 다음 밤을 확인해 보세요.</p>
        <ul v-else>
          <li v-for="item in picks" :key="item.id">
            <button type="button" class="pick" :aria-pressed="picked.id === item.id" @click="pickedId = item.id">
              <span class="pick-head"><strong>{{ item.name }}</strong><b>{{ clockOf(item.best) }}</b></span>
              <span>{{ pointingText(item) }}</span>
              <span class="note">{{ EQUIPMENT_NAMES[item.equipment] }}{{ item.equipment === "naked_eye" ? "으로 볼 수 있어요" : " 필요" }} · {{ item.text }}</span>
            </button>
          </li>
        </ul>
        <details v-if="hidden.length">
          <summary>보기 어려운 천체 {{ hidden.length }}개</summary>
          <ul class="hidden-list"><li v-for="item in hidden" :key="item.id"><strong>{{ item.name }}</strong> {{ item.reason }}</li></ul>
        </details>
      </div>

      <SkyDome class="dome" :latitude="place.latitude" :longitude="place.longitude" :time="time" :target-id="picked?.id" />
    </div>

    <section v-if="figures.length" class="figures" aria-labelledby="planner-figures-title">
      <h3 id="planner-figures-title">볼 만한 별자리</h3>
      <ul>
        <li v-for="item in shownFigures" :key="item.id">
          <button type="button" class="pick" :aria-pressed="picked.id === item.id" @click="pickedId = item.id">
            <span class="pick-head"><strong>{{ item.name }}</strong><b>{{ clockOf(item.best) }}</b></span>
            <span>{{ pointingText(item) }}</span>
            <span class="note">{{ item.text }}</span>
          </button>
        </li>
      </ul>
      <button v-if="figures.length > FEW" type="button" class="link more" :aria-expanded="allFigures" @click="allFigures = !allFigures">
        {{ allFigures ? "별자리 줄여 보기" : `이 밤에 보이는 별자리 ${figures.length}개 모두 보기` }}</button>
    </section>

    <PlannerCourse v-if="courseOptions.length > 1" :night="night" :place="place" :picks="courseOptions" :now="from" @sky="emit('sky', $event)" />
    <PlannerSiteCompare v-if="picked" :night="night" :place="place" :target="picked" :now="from" @plan="emit('plan', $event)" />
  </section>
</template>

<style scoped>
/* 창이 넓지 않으면 왼쪽 아래 모드 휠 자리만큼 비켜 선다. */
.tonight { width: min(1040px, 100% - 150px); margin-inline: max((100% - 1040px) / 2, 150px) auto; padding: 15px 0 calc(var(--atlas-controls-bottom) + var(--mode-switch-size, 112px) + 40px); }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
h2 { margin: 0; font-size: 22px; }
h2 small { color: #a9afbc; font-size: 14px; font-weight: 400; }
h3 { margin: 0 0 8px; color: #a9afbc; font-size: 13px; font-weight: 600; }
p, dl, dd, ul { margin: 0; padding: 0; }
ul { list-style: none; }
.note { color: #a9afbc; font-size: 12px; }
button { font: inherit; color: #e9f3ff; cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
:is(button, summary):focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
.figures { margin-top: 20px; }
.figures ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
.pick { height: 100%; align-content: start; }
.more { margin-top: 8px; }
.link { padding: 4px 2px; border: 0; background: none; color: #a9c8ef; text-decoration: underline; text-underline-offset: 3px; }
.nights { display: flex; gap: 6px; }
.nights button { width: 38px; height: 38px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; font-size: 18px; line-height: 1; }
.nights button:hover:enabled { background: #39516b80; }
.sky-state { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 26px; margin-top: 14px; padding: 13px 16px; border: 1px solid #ffffff1f; border-radius: var(--atlas-radius-l); background: #141922b3; }
.verdict { font-size: 15px; font-weight: 600; }
dl { display: flex; flex-wrap: wrap; gap: 8px 22px; }
dt { color: #a9afbc; font-size: 12px; }
dd { font-size: 14px; font-variant-numeric: tabular-nums; }
.board { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 24px; margin-top: 20px; }
.list ul { display: grid; gap: 8px; }
.pick { display: grid; gap: 2px; width: 100%; padding: 11px 14px; border: 1px solid #ffffff1f; border-radius: var(--atlas-radius-m); background: #141922b3; font-size: 13px; text-align: left; }
.pick:hover { background: #1d2532; }
.pick[aria-pressed=true] { border-color: #f6a677; background: #f6a67718; }
.pick-head { display: flex; justify-content: space-between; font-size: 16px; }
.pick-head b { font-variant-numeric: tabular-nums; font-weight: 600; }
details { margin-top: 12px; color: #a9afbc; font-size: 13px; }
summary { padding: 4px 0; cursor: pointer; }
.list .hidden-list { gap: 4px; }
.hidden-list strong { color: #e7e9f0; }
.timeline { margin-top: 14px; }
.dome { max-width: 380px; margin: 0 auto; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.actions button { min-height: 40px; padding: 8px 16px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; }
.actions button:hover:enabled { background: #39516b80; }
.actions .primary { border-color: #f6a677; background: #f6a677; color: #24140d; font-weight: 650; }
.actions .primary:hover:enabled { background: #ffbc93; }
@media (max-width: 900px) {
  .tonight { width: 100%; margin-inline: 0; padding-bottom: 0; }
  .board { grid-template-columns: minmax(0, 1fr); }
  .dome { order: -1; max-width: min(320px, 100%); }
}
</style>
