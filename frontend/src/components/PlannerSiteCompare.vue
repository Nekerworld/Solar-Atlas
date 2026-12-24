<script setup>
import { computed, ref, watch } from "vue";
import { userLocation } from "../data/userLocation";
import { dashboard } from "../planner/api";
import { clockOf } from "../planner/night";
import { LIGHT_TEXT } from "../planner/conditions";

// 관측지 2~3곳을 같은 밤, 같은 대상으로 견준다.
const props = defineProps({
  night: { type: Object, required: true },
  place: { type: Object, required: true },
  target: { type: Object, required: true },
  now: { type: Number, required: true },
});
const emit = defineEmits(["plan"]);
const MOST = 3;

const added = ref([]);
const here = computed(() => ({ name: props.place.name, latitude: props.place.latitude, longitude: props.place.longitude }));
const same = (a, b) => Math.abs(a.latitude - b.latitude) < .001 && Math.abs(a.longitude - b.longitude) < .001;
const others = computed(() => added.value.filter(site => !same(site, here.value)));
const sites = computed(() => [here.value, ...others.value]);
const query = ref("");
const search = ref({});
const state = ref({});
watch(() => [props.target.id, props.night.start, sites.value.map(site => [site.latitude, site.longitude]).join()].join("|"), () => { state.value = {}; });

const known = place => sites.value.some(site => same(site, place));
async function find(text, near) {
  search.value = { busy: true };
  const mine = search.value;
  let next;
  try {
    const { items } = await dashboard.places(text, near);
    const fresh = items.filter(place => !known(place));
    next = fresh.length ? { items: fresh } : { note: "더할 만한 장소를 찾지 못했어요. 다른 이름으로 검색해 보세요." };
  } catch (cause) { next = { note: cause.message }; }
  if (search.value === mine) search.value = next;
}
function add(place) {
  added.value = [...others.value, { name: place.name, latitude: place.latitude, longitude: place.longitude }].slice(0, MOST - 1);
  search.value = added.value.length < MOST - 1 ? { items: search.value.items.filter(item => item !== place) } : {};
}
async function compare() {
  state.value = { busy: true };
  const mine = state.value;
  let next;
  try {
    const mineLocation = userLocation.status === "ok";
    next = { result: await dashboard.compareSites({
      sites: sites.value, target_id: props.target.id, equipment: props.target.equipment,
      // Google 지도는 한국의 자동차·도보 경로를 주지 않아 대중교통만 묻는다.
      transport: "transit",
      start: new Date(Math.max(props.night.start, props.now)).toISOString(), end: new Date(props.night.end).toISOString(),
      origin: mineLocation ? { name: "내 위치", latitude: userLocation.latitude, longitude: userLocation.longitude } : null }) };
  } catch (cause) { next = { error: cause.message }; }
  if (state.value === mine) state.value = next;
}
const items = computed(() => state.value.result?.items ?? []);
const winner = computed(() => state.value.result?.recommended);
const minutesText = minutes => minutes < 60 ? `약 ${Math.ceil(minutes)}분` : `약 ${Math.floor(minutes / 60)}시간 ${Math.round(minutes % 60)}분`;
const located = computed(() => userLocation.status === "ok");
/** 내 위치에서 잰 직선거리(km) */
function distance(site) {
  const rad = Math.PI / 180;
  const h = Math.sin((site.latitude - userLocation.latitude) * rad / 2) ** 2 +
    Math.cos(site.latitude * rad) * Math.cos(userLocation.latitude * rad) * Math.sin((site.longitude - userLocation.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const rows = computed(() => [
  { label: "적합도", cell: item => item.score == null ? "보기 어려움" : `${item.score}점`, key: "score" },
  { label: "가장 좋은 시각", cell: item => item.candidate.best_observation ? clockOf(item.candidate.best_observation.time) : "—" },
  { label: "밤 평균 구름", cell: item => item.cloud_cover_pct == null ? "예보 없음" : `${item.cloud_cover_pct}%` },
  { label: "주변 불빛", cell: item => LIGHT_TEXT[item.light?.level] ?? "확인 못 함" },
  ...(located.value ? [
    { label: "직선거리", cell: item => distance(item.site) < .1 ? "바로 여기" : `약 ${Math.max(1, Math.round(distance(item.site)))}km` },
    { label: "대중교통", cell: item => item.travel_minutes === 0 ? "—" : item.travel_minutes == null ? "경로 없음" : minutesText(item.travel_minutes) },
  ] : []),
]);
const choose = item => emit("plan", { id: props.target.id, name: props.target.name, equipment: props.target.equipment, site: item.site,
  start: Date.parse(item.candidate.observation_start), end: Date.parse(item.candidate.observation_end) });
</script>

<template>
  <section class="compare" aria-labelledby="planner-compare-title">
    <h3 id="planner-compare-title">관측지 비교</h3>
    <p class="note">이 밤에 {{ target.name }} 보기 좋은 곳을 {{ MOST }}곳까지 견줘 보세요.</p>
    <ul class="sites">
      <li>{{ here.name }}</li>
      <li v-for="site in others" :key="site.name + site.latitude">{{ site.name }}
        <button type="button" class="link" :disabled="state.busy" :aria-label="site.name + ' 빼기'" @click="added = added.filter(item => item !== site)">빼기</button></li>
    </ul>
    <template v-if="sites.length < MOST">
      <form class="options" role="search" aria-label="비교할 장소 검색" @submit.prevent="find(query.trim())">
        <input v-model="query" aria-label="비교할 장소" placeholder="장소 이름이나 주소" maxlength="120">
        <button type="submit" :disabled="!query.trim() || search.busy">{{ search.busy ? "찾는 중…" : "검색" }}</button>
        <button type="button" :disabled="search.busy" @click="find('천문대 별 관측', here)">근처 천문대 찾기</button>
      </form>
      <ul v-if="search.items?.length" class="found" aria-label="장소 검색 결과">
        <li v-for="place in search.items" :key="place.place_id"><button type="button" @click="add(place)"><strong>{{ place.name }}</strong><small v-if="place.address">{{ place.address }}</small></button></li>
      </ul>
      <p v-if="search.note" class="note" role="status">{{ search.note }}</p>
    </template>
    <div class="options">
      <button type="button" class="primary" :disabled="state.busy || sites.length < 2" @click="compare">{{ state.busy ? "비교하고 있어요…" : "비교하기" }}</button>
    </div>
    <p v-if="sites.length < 2" class="note">비교할 장소를 하나 이상 더해 주세요.</p>
    <p v-if="state.error" class="alert" role="alert">{{ state.error }}</p>
    <div v-if="items.length" class="result" role="status">
      <table>
        <thead><tr><td></td><th v-for="(item, index) in items" :key="index" scope="col" :class="{ best: index === winner }">{{ item.site.name }}<small v-if="index === winner">추천</small></th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.label"><th scope="row">{{ row.label }}</th>
            <td v-for="(item, index) in items" :key="index" :class="{ best: index === winner }">{{ row.cell(item) }}</td></tr>
          <tr><th scope="row"></th><td v-for="(item, index) in items" :key="index" :class="{ best: index === winner }">
            <button type="button" :disabled="!item.candidate.observation_start" @click="choose(item)">이곳으로 계획<span class="hide">: {{ item.site.name }}</span></button></td></tr>
        </tbody>
      </table>
      <p class="note">적합도에는 천체 높이, 어둡기, 구름, 달빛, 주변 불빛이 들어가요. 주변 불빛은 NASA의 2016년 야간 위성 사진으로 어림한 값이라 지금과 다를 수 있어요.
        {{ located ? "대중교통 시간은 지금 출발할 때 기준이에요. 자동차 시간은 확인할 수 없어서 거리로 견줘 주세요." : "‘내 위치로 보기’를 누르면 거리와 대중교통 시간도 견줘 드려요." }}
        건물이나 산에 가리는지, 밤에 들어갈 수 있는지는 직접 확인해 주세요.</p>
    </div>
  </section>
</template>

<style scoped src="./plannerBlock.css"></style>
<style scoped>
ul { margin: 10px 0 0; padding: 0; list-style: none; }
.sites { display: flex; flex-wrap: wrap; gap: 6px; }
.sites li { display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 0 12px; border: 1px solid #ffffff2e; border-radius: var(--atlas-radius-m); font-size: 13px; }
.options input { flex: 1 1 180px; }
.found { display: grid; gap: 6px; }
.found button { display: grid; gap: 2px; width: 100%; text-align: left; }
small { color: #a9afbc; font-size: 12px; font-weight: 400; }
.result { margin-top: 14px; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 14px; }
:is(th, td) { padding: 8px 6px; border-bottom: 1px solid #ffffff1a; text-align: left; vertical-align: top; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
thead th small { display: inline-block; margin-left: 6px; padding: 1px 7px; border-radius: var(--atlas-radius-s); background: #f6a67724; color: #ffc9ad; }
tbody th { color: #a9afbc; font-size: 13px; font-weight: 400; }
.best { background: #f6a67712; }
td button { padding: 6px 8px; }
</style>
