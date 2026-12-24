<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { viewMode } from "../data/viewMode";
import { daysLeft } from "../planner/direct";
import { KINDS, eventNote, findEvents } from "../planner/events";
import { clockOf, dayOf, pointingText } from "../planner/night";
import { usePlannerPlace } from "../planner/place";
import PlannerPlace from "./PlannerPlace.vue";
import SkyDome from "./SkyDome.vue";

// 앞으로 1년 동안 이 위치에서 볼 수 있는 유성우, 행성 근접, 월식
const props = defineProps({ site: { type: Object, default: null }, busy: Boolean });
const emit = defineEmits(["plan", "sky"]);
const at = usePlannerPlace(() => props.site);
const { place } = at;

const events = ref([]);
const working = ref(true);
let timer;
let steps;
// 한 단계(가장 길어도 수십 ms)씩 계산하고 화면에 양보한다. 이름만 바뀐 같은 위치는 다시 계산하지 않는다.
const DAY = 86400000;
const day = ref(Math.floor(Date.now() / DAY));
watch(viewMode, mode => { if (mode === "planner") day.value = Math.floor(Date.now() / DAY); });
watch(() => [place.value.latitude, place.value.longitude, day.value].join(), () => {
  clearTimeout(timer);
  events.value = [];
  working.value = true;
  steps = findEvents({ latitude: place.value.latitude, longitude: place.value.longitude });
  const found = [];
  const step = () => {
    const until = performance.now() + 12;
    do {
      const { done, value } = steps.next();
      if (value) found.push(value);
      if (done) {
        events.value = found.sort((a, b) => a.best - b.best);
        working.value = false;
        return;
      }
    } while (performance.now() < until);
    timer = setTimeout(step);
  };
  timer = setTimeout(step);
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(timer));

const monthOf = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long" });
const kind = ref("");
const kinds = computed(() => Object.keys(KINDS).filter(key => events.value.some(event => event.kind === key)));
const months = computed(() => {
  const groups = new Map();
  for (const event of events.value.filter(item => !kinds.value.includes(kind.value) || item.kind === kind.value)) {
    const key = monthOf.format(event.best);
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups];
});
const request = event => ({
  id: event.targetId, name: event.title, equipment: "naked_eye", start: event.start, end: event.end, time: event.best,
  event: { title: event.title, note: eventNote(event) },
  site: { name: place.value.name, latitude: place.value.latitude, longitude: place.value.longitude },
});
</script>

<template>
  <section class="events" aria-labelledby="planner-events-title">
    <header>
      <h2 id="planner-events-title">천문 현상 달력</h2>
      <PlannerPlace :at="at" :site="site" />
      <p class="note">앞으로 1년 동안 여기서 볼 수 있는 유성우, 행성 근접, 월식이에요. 1년 안에 볼 수 있는 월식이 없으면 그다음 월식을 보여 드려요.</p>
    </header>
    <p v-if="working" class="note" role="status">날짜를 계산하고 있어요…</p>
    <p v-else-if="!events.length" class="note">이 위치에서 볼 수 있는 현상을 찾지 못했어요.</p>
    <div v-if="kinds.length > 1" class="actions" role="group" aria-label="현상 종류">
      <button v-for="key in ['', ...kinds]" :key="key" type="button" :aria-pressed="kind === key" @click="kind = key">{{ KINDS[key] ?? "전체" }}</button>
    </div>
    <section v-for="[month, items] in months" :key="month">
      <h3>{{ month }}</h3>
      <article v-for="event in items" :key="event.id">
        <SkyDome class="dome" mini :latitude="place.latitude" :longitude="place.longitude" :time="event.best" :target-id="event.targetId" />
        <div class="copy">
          <h4>{{ event.title }} <small class="kind">{{ KINDS[event.kind] }}</small> <small v-if="daysLeft(event.best)" class="days">{{ daysLeft(event.best) }}</small></h4>
          <p class="when">{{ dayOf(event.best) }} {{ clockOf(event.best) }} <span>{{ pointingText(event) }}</span></p>
          <p class="note">{{ clockOf(event.start) }} – {{ clockOf(event.end) }}에 볼 수 있어요. {{ eventNote(event) }}</p>
          <div class="actions">
            <button v-if="event.plannable" type="button" class="primary" :disabled="busy" @click="emit('plan', request(event))">계획 세우기</button>
            <button type="button" @click="emit('sky', request(event))">플라네타리움에서 보기</button>
          </div>
        </div>
      </article>
    </section>
    <p v-if="!working && events.length" class="note source">유성우 자료: 국제유성기구(IMO) 2027년 유성우 달력. 행성과 월식은 Astronomy Engine으로 계산했어요. 날씨는 계획을 세울 때 확인해요.</p>
  </section>
</template>

<style scoped>
.events { width: min(820px, 100% - 150px); margin-inline: max((100% - 820px) / 2, 150px) auto; padding: 15px 0 calc(var(--atlas-controls-bottom) + var(--mode-switch-size, 112px) + 40px); }
h2 { margin: 0; font-size: 22px; }
h3 { margin: 24px 0 0; color: #a9afbc; font-size: 13px; font-weight: 600; }
h4 { margin: 0; font-size: 16px; font-weight: 600; }
p { margin: 0; }
.note { margin-top: 4px; color: #a9afbc; font-size: 13px; }
.source { margin-top: 24px; font-size: 12px; }
article { display: flex; align-items: flex-start; gap: 16px; margin-top: 10px; padding: 14px 16px; border: 1px solid #ffffff1f; border-radius: var(--atlas-radius-l); background: #141922b3; }
.dome { flex: none; width: 96px; }
.copy { flex: 1; min-width: 0; }
small { padding: 2px 8px; border-radius: var(--atlas-radius-s); font-size: 12px; font-weight: 400; white-space: nowrap; }
.kind { border: 1px solid #ffffff2e; color: #c5cede; }
.days { background: #f6a67724; color: #ffc9ad; font-variant-numeric: tabular-nums; }
.when { margin-top: 4px; font-size: 14px; font-variant-numeric: tabular-nums; }
.when span { color: #c5cede; font-size: 13px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
button { min-height: 36px; padding: 6px 14px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; color: #e9f3ff; font: inherit; font-size: 13px; cursor: pointer; }
button:hover:enabled { background: #39516b80; }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
button[aria-pressed=true] { border-color: #f6a677; background: #f6a67724; }
.primary { border-color: #f6a677; background: #f6a677; color: #24140d; font-weight: 650; }
.primary:hover:enabled { background: #ffbc93; }
@media (max-width: 900px) { .events { width: 100%; margin-inline: 0; padding-bottom: 0; } }
@media (max-width: 520px) { article { gap: 10px; padding: 12px; } .dome { width: 72px; } }
</style>
