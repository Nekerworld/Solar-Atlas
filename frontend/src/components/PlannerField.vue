<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId } from "vue";
import { hasCoordinates } from "../planner/maps";
import { checkedItems, checklist, fieldState, leftText, saveChecked } from "../planner/field";
import { clockOf, dayOf, placeAt, pointingText } from "../planner/night";
import { planTargets } from "../planner/record";
import PlannerRecord from "./PlannerRecord.vue";
import SkyDome from "./SkyDome.vue";

// 관측지에서 보는 화면. 어둠에 익은 눈을 지키려고 전체를 붉게 덮고, 지금 볼 대상 하나만 크게 보여 준다.
const props = defineProps({
  plan: { type: Object, required: true },
  recordState: { type: String, default: "" },
});
const emit = defineEmits(["close", "record", "retry"]);
const dialog = ref(null);
const titleId = useId();
const red = ref(true);

const now = ref(Date.now());
const clock = setInterval(() => { now.value = Date.now(); }, 10000);
const state = computed(() => fieldState(props.plan.items, now.value));
const shown = computed(() => state.value.shown.item);
const site = computed(() => props.plan.items[0].site);
const located = computed(() => hasCoordinates(site.value));
const pointing = row => placeAt({ latitude: site.value.latitude, longitude: site.value.longitude, time: row.at, id: row.id });
const direction = computed(() => pointing({ id: shown.value.target_id, at: state.value.at }));
const HEAD = { before: "처음 볼 대상", now: "지금 볼 대상", between: "다음에 볼 대상", after: "마지막으로 본 대상" };
const timing = computed(() => {
  const { phase, current, next } = state.value;
  if (phase === "now") return `${clockOf(current.end)}까지 · ${leftText(current.end - now.value)} 남았어요`;
  if (phase === "after") return "계획한 관측이 모두 끝났어요. 어땠는지 남겨 보세요.";
  return `${clockOf(next.start)}에 시작 · ${leftText(next.start - now.value)} 남았어요`;
});
const upcoming = computed(() => state.value.current ? state.value.next : null);
const nextDirection = computed(() => upcoming.value && located.value ? pointingText(pointing({ id: upcoming.value.item.target_id, at: upcoming.value.start })) : "");
const started = computed(() => planTargets(props.plan).filter(target => props.plan.items.some(item => item.target_id === target.target_id && Date.parse(item.observation_start) <= now.value)));

const gear = computed(() => checklist(props.plan.items[0].equipment));
const checked = ref(checkedItems(props.plan.id));
const ready = computed(() => gear.value.filter(([id]) => checked.value.includes(id)).length);
function toggle(id) {
  checked.value = checked.value.includes(id) ? checked.value.filter(item => item !== id) : [...checked.value, id];
  saveChecked(props.plan.id, checked.value);
}

// 화면이 저절로 꺼지지 않게 한다. 다른 앱에 다녀오면 풀리므로 돌아올 때 다시 켠다.
const awake = ref(null);
let lock = null;
let closed = false;
async function keepAwake() {
  if (document.visibilityState !== "visible") return;
  try {
    const next = await navigator.wakeLock.request("screen");
    if (closed) { void next.release(); return; }
    lock = next;
    awake.value = true;
  } catch { awake.value = false; }
}
onMounted(() => {
  dialog.value.showModal();
  void keepAwake();
  document.addEventListener("visibilitychange", keepAwake);
});
onBeforeUnmount(() => {
  closed = true;
  clearInterval(clock);
  document.removeEventListener("visibilitychange", keepAwake);
  void lock?.release().catch(() => {});
});
</script>

<template>
  <dialog ref="dialog" class="field" :class="{ red }" :aria-labelledby="titleId" @close="emit('close')" @keydown.stop>
    <div class="scroll">
      <header>
        <h2 :id="titleId">{{ plan.title }}</h2>
        <div class="tools">
          <button type="button" :aria-pressed="red" @click="red = !red">붉은 화면</button>
          <button type="button" @click="dialog.close()">나가기</button>
        </div>
      </header>

      <div class="main">
        <section class="now" aria-live="polite">
          <p class="head">{{ HEAD[state.phase] }}</p>
          <h3>{{ shown.target_name }}</h3>
          <p class="timing">{{ timing }}</p>
          <template v-if="direction && state.phase !== 'after'">
            <p class="direction">{{ pointingText(direction) }}</p>
            <p class="note">{{ state.phase === "now" ? "지금" : clockOf(state.at) }} 기준이에요. {{ direction.altitude < 0 ? "하늘에 떠 있지 않아서 볼 수 없어요." : "팔을 쭉 뻗은 주먹 하나가 약 10°예요." }}</p>
          </template>
          <p v-else-if="!located" class="note">장소의 좌표가 없어서 방향을 알려 드릴 수 없어요.</p>
          <p v-if="upcoming" class="next">다음은 {{ clockOf(upcoming.start) }} {{ upcoming.item.target_name }} · {{ leftText(upcoming.start - now) }} 뒤<small v-if="nextDirection">{{ nextDirection }}</small></p>
        </section>
        <figure v-if="located" class="sky">
          <SkyDome :latitude="site.latitude" :longitude="site.longitude" :time="state.at" :target-id="shown.target_id" />
          <figcaption>{{ state.phase === "now" ? "지금" : `${dayOf(state.at)} ${clockOf(state.at)}` }} 하늘 · 남쪽을 보고 서서 머리 위로 들면 방향이 맞아요</figcaption>
        </figure>
      </div>

      <PlannerRecord v-if="started.length" :targets="started" :record="plan.record" :state="recordState" @change="emit('record', $event)" @retry="emit('retry')" />

      <details class="gear" :open="state.phase === 'before'">
        <summary>준비물 {{ ready }}/{{ gear.length }}</summary>
        <ul>
          <li v-for="[id, name, tip] in gear" :key="id"><label><input type="checkbox" :checked="checked.includes(id)" @change="toggle(id)"><span>{{ name }}<small>{{ tip }}</small></span></label></li>
        </ul>
      </details>
      <p class="note foot">눈이 어둠에 익는 데 20분쯤 걸리는데, 흰 화면을 보면 금방 풀려요. 붉은빛은 영향이 적어서 화면을 붉게 덮어 두었어요. 화면 밝기도 가장 낮게 줄여 주세요.
        <template v-if="awake">이 화면을 보는 동안에는 화면이 저절로 꺼지지 않아요.</template>
        <template v-else-if="awake === false">화면이 저절로 꺼질 수 있으니 기기 설정에서 화면 꺼짐 시간을 늘려 주세요.</template></p>
    </div>
  </dialog>
</template>

<style scoped>
.field { position: fixed; inset: 0; box-sizing: border-box; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden; background: #07080c; color: #fff; }
.field::backdrop { background: #000; }
/* 곱하기로 덮어서 초록과 파랑을 모두 지운다. 흐린 글씨는 붉게 바뀌면 더 어두워져서 아래에서 밝게 바꾼다. */
.field.red::after { content: ""; position: absolute; inset: 0; z-index: 10; background: #ff1a00; mix-blend-mode: multiply; pointer-events: none; }
.scroll { box-sizing: border-box; height: 100%; overflow: auto; padding: 18px max(20px, (100% - 980px) / 2) 40px; }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
h2 { min-width: 0; margin: 6px 0 0; color: #e4e6ec; font-size: 15px; font-weight: 500; overflow-wrap: anywhere; }
.tools { display: flex; flex: none; gap: 8px; }
p { margin: 0; }
button { min-height: 40px; padding: 8px 14px; border: 1px solid #ffffff99; border-radius: var(--atlas-radius-m); background: transparent; color: #fff; font: inherit; font-size: 14px; cursor: pointer; }
button[aria-pressed=true] { border-color: #fff; background: #ffffff2e; }
:is(button, summary, input):focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.main { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 400px); align-items: center; gap: 28px; margin-top: 20px; }
.head { color: #e4e6ec; font-size: 14px; }
h3 { margin: 2px 0 6px; font-size: clamp(34px, 6vw, 56px); line-height: 1.15; }
.timing { font-size: 18px; font-variant-numeric: tabular-nums; }
.direction { margin-top: 20px; font-size: clamp(20px, 3vw, 26px); font-weight: 650; }
.note, figcaption { color: #e4e6ec; font-size: 13px; }
.direction + .note { margin-top: 4px; }
.next { margin-top: 22px; padding-top: 14px; border-top: 1px solid #ffffff40; font-size: 16px; font-variant-numeric: tabular-nums; }
.next small { display: block; margin-top: 2px; color: #e4e6ec; font-size: 13px; }
.sky { margin: 0; text-align: center; }
figcaption { margin-top: 4px; word-break: keep-all; }
.gear { margin-top: 20px; }
.gear summary { padding: 8px 0; font-size: 16px; cursor: pointer; }
.gear ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 4px 20px; margin: 0; padding: 0; list-style: none; }
.gear label { display: flex; gap: 10px; padding: 8px 0; font-size: 15px; cursor: pointer; }
.gear input { flex: none; width: 20px; height: 20px; margin: 1px 0 0; accent-color: #fff; }
.gear small { display: block; color: #e4e6ec; font-size: 13px; }
.foot { margin-top: 18px; }
.field :deep(.record) { margin-top: 24px; }
.field :deep(.record :is(h5, label, .state)) { color: #e4e6ec; }
.field :deep(.record .choices button) { min-height: 44px; border-color: #ffffff99; color: #fff; }
.field :deep(.record .choices button[aria-pressed=true]) { border-color: #fff; background: #fff; color: #000; }
.field :deep(.record textarea) { border-color: #ffffff99; color: #fff; }
.field :deep(.record textarea::placeholder) { color: #ffffffb3; }
.field :deep(.record .link) { color: #fff; }
/* 돔에서 고른 대상만 가장 밝게 남긴다. */
.red :deep(:is(.picked-figure, .ring)) { stroke: #fff; }
.red :deep(.planet) { fill: #fff; }
.red :deep(:is(.compass text, .figure-name)) { fill: #fff; }
.red :deep(.horizon) { stroke: #fff; }
@media (max-width: 760px) {
  .main { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .sky { width: min(320px, 100%); margin: 0 auto; }
  .field :deep(.record .choices) { width: 100%; }
  .field :deep(.record .choices button) { flex: 1; padding-inline: 4px; }
}
</style>
