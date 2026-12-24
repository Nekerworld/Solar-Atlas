<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { josa } from "../api/chatAttachment";
import { dashboard } from "../planner/api";
import { moveCourse } from "../planner/courses";
import { findNights, findSites, fixedEvent } from "../planner/forecast";
import { clockOf, dayOf } from "../planner/night";

// 예보가 나빠진 계획에 대신 볼 만한 밤(그날 밤에만 볼 수 있는 현상이면 다른 관측지)을 권한다.
const props = defineProps({ plan: { type: Object, required: true }, busy: Boolean });
const emit = defineEmits(["plan", "moved"]);

const several = computed(() => props.plan.items.length > 1);
const event = computed(() => fixedEvent(props.plan));
// 결과에서 저장한 계획만 "조건 충족"으로 저장된다. 직접 추가했거나 예보가 나오기 전에 저장한 계획은 나빠졌다고 말할 수 없다.
const headline = computed(() => props.plan.items.some(item => item.status === "SUITABLE") ? "저장할 때보다 예보가 나빠졌어요." : "지금 예보로는 보기 어려워요.");
const state = ref({ busy: true });
const moving = ref(0);
const failure = ref("");
let gone = false;
onBeforeUnmount(() => { gone = true; });
async function find() {
  state.value = { busy: true };
  let next;
  try {
    next = event.value ? await findSites(props.plan, dashboard.places, dashboard.weather) : await findNights(props.plan, dashboard.weather);
  } catch (cause) { next = { error: cause.message }; }
  if (!gone) state.value = next;
}
onMounted(find);

const nights = computed(() => state.value.nights ?? []);
const sites = computed(() => state.value.sites ?? []);
const [first] = props.plan.items;
const pick = (site, start, end) => ({ id: first.target_id, name: first.target_name, gear: first.equipment, site, start, end });
const lost = rows => { const names = rows.map(item => item.target_name).join(", "); return names + josa(names, "은", "는"); };
async function choose(night) {
  if (!several.value) { emit("plan", pick(first.site, night.window.start, night.window.end)); return; }
  moving.value = night.start;
  failure.value = "";
  try {
    const { skipped } = await moveCourse(props.plan, night);
    emit("moved", `${dayOf(night.start)} 코스로 새로 저장했어요.${skipped.length ? ` ${lost(skipped)} 시간이 맞지 않아 뺐어요.` : ""} 원래 계획은 그대로 두었어요.`);
  } catch (cause) { if (!gone) failure.value = cause.message; }
  finally { moving.value = 0; }
}
const chooseSite = row => emit("plan", { ...pick(row.site, Date.parse(first.observation_start), Date.parse(first.observation_end)), event: { title: event.value } });
</script>

<template>
  <section class="alternatives" aria-label="예보 알림">
    <p class="headline" role="status">{{ headline }}</p>
    <p v-if="state.busy" class="note" role="status">{{ event ? "예보가 나은 근처 관측지를 찾고 있어요…" : "볼 만한 다른 밤을 찾고 있어요…" }}</p>
    <p v-else-if="state.error || !state.checked" class="note">{{ state.error || (event ? "근처 관측지를 찾지 못했어요." : "다른 밤의 예보를 불러오지 못했어요.") }} <button type="button" class="link" @click="find">다시 찾기</button></p>
    <template v-else-if="event">
      <p class="note">{{ event + josa(event, "은", "는") }} 이날 밤에 봐야 해서 날짜 대신 {{ sites.length ? "예보가 나은 근처 관측지를 찾았어요." : "근처 관측지를 확인했는데, 모두 흐려요. 더 먼 곳은 대화 탭에서 관측지를 바꿔 확인해 주세요." }}</p>
      <ul v-if="sites.length">
        <li v-for="row in sites" :key="row.site.name + row.site.latitude"><span><strong>{{ row.site.name }}</strong> 구름 {{ row.cloud }}% · 강수 확률 {{ row.rain }}%</span>
          <button type="button" :disabled="busy" @click="chooseSite(row)">이곳으로 계획<span class="hide">: {{ row.site.name }}</span></button></li>
      </ul>
    </template>
    <template v-else>
      <p class="note">{{ nights.length ? "예보가 맑은 다른 밤이에요." : "앞뒤 일주일 안에는 예보가 맑은 밤이 없어요. 며칠 뒤에 다시 확인해 보세요." }}</p>
      <ul v-if="nights.length">
        <li v-for="night in nights" :key="night.start"><span><strong>{{ dayOf(night.start) }} 밤</strong>
          {{ several ? `${plan.items.length}개 중 ${night.count}개를 볼 수 있어요` : `${clockOf(night.best)}에 가장 잘 보여요` }}</span>
          <button type="button" :disabled="busy || Boolean(moving)" @click="choose(night)">{{ moving === night.start ? "코스를 짜고 있어요…" : several ? "이 밤으로 코스 저장" : "이 밤으로 계획" }}<span class="hide">: {{ dayOf(night.start) }}</span></button></li>
      </ul>
    </template>
    <p v-if="failure" class="alert" role="alert">{{ failure }}</p>
  </section>
</template>

<style scoped>
.alternatives { margin-top: 12px; padding: 12px 14px; border: 1px solid #f6a67759; border-radius: var(--atlas-radius-m); background: #f6a67714; }
p { margin: 0; }
.headline { color: #ffd0a9; font-size: 14px; font-weight: 600; }
.note { margin-top: 3px; color: #c5cede; font-size: 13px; }
.alert { margin-top: 6px; color: #ffc9ad; font-size: 13px; }
ul { margin: 8px 0 0; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; padding: 6px 0; color: #c5cede; font-size: 13px; font-variant-numeric: tabular-nums; }
strong { margin-right: 6px; color: #fff; font-size: 14px; }
button { min-height: 34px; padding: 6px 12px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; color: #e9f3ff; font: inherit; font-size: 13px; cursor: pointer; }
button:hover:enabled { background: #39516b80; }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
.link { min-height: 0; padding: 0; border: 0; color: #a9c8ef; text-decoration: underline; text-underline-offset: 3px; }
.hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media print { button { display: none; } p, li, strong { color: #111 !important; } }
</style>
