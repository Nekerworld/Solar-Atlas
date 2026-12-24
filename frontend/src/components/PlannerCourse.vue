<script setup>
import { computed, ref, watch } from "vue";
import { dashboard } from "../planner/api";
import { saveCourse } from "../planner/courses";
import { EQUIPMENT_NAMES, clockOf, pointingText } from "../planner/night";

// 한 밤에 여러 천체를 차례로 보는 코스. 순서와 시각은 서버가 정하고, 하나의 계획으로 저장한다.
const props = defineProps({
  night: { type: Object, required: true },
  place: { type: Object, required: true },
  /** 이 밤에 볼 수 있는 대상(추천 순) */
  picks: { type: Array, required: true },
  now: { type: Number, required: true },
});
const emit = defineEmits(["sky"]);
const MOST = 6;
const STAY = [30, 45, 60];

const chosen = ref([]);
const minutes = ref(30);
const equipment = ref("naked_eye");
const state = ref({});
const save = ref({});
// 밤이나 위치가 바뀌면 처음부터 다시 고른다. 처음에는 태양계 천체 두 개와 별자리 두 개를 담아 둔다.
const start = computed(() => Math.max(props.night.start, props.now));
const reset = () => { state.value = {}; save.value = {}; };
watch(() => props.picks.map(item => item.id).join() + props.night.start + props.place.latitude + props.place.longitude, () => {
  const solar = props.picks.filter(item => !item.id.includes(":"));
  chosen.value = [...solar.slice(0, 2), ...props.picks.filter(item => item.id.includes(":")).slice(0, 2)].map(item => item.id);
  reset();
}, { immediate: true });
watch([minutes, equipment], reset);
function toggle(id) {
  chosen.value = chosen.value.includes(id) ? chosen.value.filter(item => item !== id) : [...chosen.value, id];
  reset();
}

async function build() {
  state.value = { busy: true };
  const mine = state.value;
  save.value = {};
  let next;
  try {
    next = { course: await dashboard.course({
      site: { name: props.place.name, latitude: props.place.latitude, longitude: props.place.longitude },
      start: new Date(start.value).toISOString(), end: new Date(props.night.end).toISOString(),
      target_ids: chosen.value, minutes: minutes.value, equipment: equipment.value }) };
  } catch (cause) { next = { error: cause.message }; }
  if (state.value === mine) state.value = next;
}
const items = computed(() => state.value.course?.items ?? []);
async function store() {
  save.value = { busy: true };
  const mine = save.value;
  let next;
  try {
    await saveCourse(items.value);
    next = { done: true };
  } catch (cause) { next = { error: cause.message }; }
  if (save.value === mine) save.value = next;
}
const sky = item => emit("sky", { id: item.target_id, name: item.target_name, site: item.site, start: Date.parse(item.observation_start),
  end: Date.parse(item.observation_end), time: Date.parse(item.best_observation?.time ?? item.observation_start) });
</script>

<template>
  <section class="course" aria-labelledby="planner-course-title">
    <h3 id="planner-course-title">관측 코스</h3>
    <p class="note">보고 싶은 대상을 {{ MOST }}개까지 고르면, 이 밤에 겹치지 않게 순서를 짜 드려요.</p>
    <div class="chips" role="group" aria-label="코스에 담을 대상">
      <button v-for="item in picks" :key="item.id" type="button" :aria-pressed="chosen.includes(item.id)"
        :disabled="state.busy || (!chosen.includes(item.id) && chosen.length >= MOST)" @click="toggle(item.id)">{{ item.name }}</button>
    </div>
    <div class="options">
      <label>한 대상을 보는 시간<select v-model="minutes" :disabled="state.busy"><option v-for="value in STAY" :key="value" :value="value">{{ value }}분</option></select></label>
      <label>장비<select v-model="equipment" :disabled="state.busy"><option v-for="(name, key) in EQUIPMENT_NAMES" :key="key" :value="key">{{ name }}</option></select></label>
      <button type="button" class="primary" :disabled="state.busy || chosen.length < 2" @click="build">{{ state.busy ? "코스를 짜고 있어요…" : "코스 만들기" }}</button>
    </div>
    <p v-if="chosen.length < 2" class="note">두 개 이상 골라 주세요.</p>
    <p v-if="state.error" class="alert" role="alert">{{ state.error }}</p>
    <div v-if="state.course" role="status">
      <p v-if="!items.length" class="note">이 밤에는 고른 대상으로 코스를 만들 수 없어요.</p>
      <ol v-else>
        <li v-for="item in items" :key="item.id">
          <b>{{ clockOf(item.observation_start) }} – {{ clockOf(item.observation_end) }}</b>
          <span><strong>{{ item.target_name }}</strong>{{ " " }}
            <template v-if="item.best_observation">{{ pointingText({ altitude: item.best_observation.altitude_deg, azimuth: item.best_observation.azimuth_deg }) }}</template>
            <small v-if="item.status === 'UNVERIFIED'">날씨 미확인</small>
            <small v-if="item.equipment_check.message" class="tip">{{ item.equipment_check.message }}</small></span>
          <button type="button" class="link" @click="sky(item)">하늘 보기<span class="hide">: {{ item.target_name }}</span></button>
        </li>
      </ol>
      <ul v-if="state.course.skipped.length" class="skipped">
        <li v-for="item in state.course.skipped" :key="item.target_id"><strong>{{ item.target_name }}</strong> {{ item.reason }}</li>
      </ul>
      <button v-if="items.length > 1" type="button" class="save" :disabled="save.busy || save.done" @click="store">{{ save.done ? "계획에 저장했어요" : save.busy ? "저장 중…" : "이 코스 저장" }}</button>
      <p v-if="save.error" class="alert" role="alert">{{ save.error }}</p>
    </div>
  </section>
</template>

<style scoped src="./plannerBlock.css"></style>
<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.chips button { min-height: 34px; padding: 5px 12px; font-size: 13px; }
ol, ul { margin: 12px 0 0; padding: 0; list-style: none; }
ol li { display: grid; grid-template-columns: 112px 1fr auto; align-items: baseline; gap: 4px 12px; padding: 9px 0; border-top: 1px solid #ffffff1f; font-size: 13px; }
b { font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
ol strong { font-size: 15px; }
small { color: #ffd0a9; font-size: 12px; }
.tip { display: block; color: #a9afbc; }
.skipped { color: #a9afbc; font-size: 13px; }
.skipped strong { color: #e7e9f0; }
.save { margin-top: 12px; }
@media (max-width: 520px) { ol li { grid-template-columns: 1fr auto; } ol b { grid-column: 1 / -1; } }
</style>
