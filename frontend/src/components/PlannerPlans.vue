<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { accountKey } from "../api/communityApi";
import { askConfirm } from "../data/confirmDialog";
import { playSound } from "../data/sound";
import { dashboard, savePlan } from "../planner/api";
import { daysLeft, splitPlans } from "../planner/direct";
import { hasCoordinates } from "../planner/maps";
import { forgetPlan, isTroubled, itemForecast, loadPlans, plans, plansState, recordStates, retryRecord, saveRecord } from "../planner/planStore";
import { planTargets, shareDraft } from "../planner/record";
import { stashShare } from "../planner/share";
import { targetGroups } from "../planner/targets";
import PlannerAlternatives from "./PlannerAlternatives.vue";
import PlannerField from "./PlannerField.vue";
import PlannerPlanItem from "./PlannerPlanItem.vue";
import PlannerRecord from "./PlannerRecord.vue";

const props = defineProps({ targets: { type: Array, default: () => [] }, targetId: String, busy: Boolean, mappedId: String });
const emit = defineEmits(["chat", "recheck", "sky", "map", "plan"]);

const router = useRouter();
const loading = computed(() => plansState.loading);
const actionError = ref("");
const error = computed(() => actionError.value || plansState.error);
const notice = ref("");
const pending = ref("");
// 관측이 시작되면 기록 칸이 나오고 끝나면 지난 계획으로 옮겨 가야 해서, 1분마다 시각을 다시 본다.
const now = ref(Date.now());
const clock = setInterval(() => { now.value = Date.now(); }, 60000);
const groups = computed(() => splitPlans(plans.value, now.value));
const sections = computed(() => [
  { key: "upcoming", items: groups.value.upcoming },
  { key: "past", items: groups.value.past },
]);

onMounted(loadPlans);
onBeforeUnmount(() => clearInterval(clock));
watch(accountKey, () => { actionError.value = ""; notice.value = ""; emit("map", null); });

async function act(id, work) {
  if (pending.value) return;
  pending.value = id;
  actionError.value = "";
  notice.value = "";
  try { await work(); }
  catch (cause) { actionError.value = cause.message; }
  finally { pending.value = ""; }
}

const editingId = ref("");
const editTitle = ref("");
async function startRename(plan, event) {
  editingId.value = plan.id;
  editTitle.value = plan.title;
  const card = event.currentTarget.closest("article");
  await nextTick();
  card?.querySelector(".rename input")?.select();
}
const rename = plan => act(plan.id, async () => {
  const saved = await dashboard.rename(plan.id, editTitle.value.trim());
  plan.title = saved.title;
  editingId.value = "";
});
async function remove(plan) {
  if (!await askConfirm({ title: "이 계획을 삭제할까요?", message: `"${plan.title}" 계획을 지워요. 지우면 되돌릴 수 없어요.`, confirm: "삭제", danger: true })) return;
  await act(plan.id, async () => {
    playSound("danger");
    await dashboard.remove(plan.id);
    forgetPlan(plan.id);
    if (props.mappedId?.startsWith(plan.id + ":")) emit("map", null);
  });
}
// 코스는 항목마다 결과가 달라서, 결과 화면으로 넘기지 않고 카드 안에서 바로 알려 준다.
const rechecked = ref({});
const recheck = plan => plan.items.length < 2 ? emit("recheck", plan.id) : act(plan.id, async () => {
  const { items } = await dashboard.recheck(plan.id);
  rechecked.value = { ...rechecked.value, [plan.id]: items };
});
const calendar = plan => act(plan.id, async () => {
  const url = URL.createObjectURL(await dashboard.calendar(plan.id));
  const link = document.createElement("a");
  link.href = url;
  link.download = "solar-atlas.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

const itemKey = (plan, item) => plan.id + ":" + (item.candidate_id || item.target_id);
function toggleMap(plan, item) {
  const id = itemKey(plan, item);
  emit("map", props.mappedId === id ? null : { id, ...item.site, place_name: item.site.name });
}
const printPlans = () => window.print();

const fieldId = ref("");
const fieldPlan = computed(() => plans.value.find(plan => plan.id === fieldId.value));
const noticeLine = ref(null);
/** 다른 밤으로 코스를 새로 저장했으면 목록을 다시 불러온다. 누른 카드가 아래쪽일 수 있어서 안내가 보이는 곳까지 올려 준다. */
async function moved(text) {
  await loadPlans();
  notice.value = text;
  await nextTick();
  noticeLine.value?.scrollIntoView({ block: "center" });
}

const started = plan => Date.parse(plan.items[0].observation_start) <= now.value;
/** 관측 기록을 들고 Constellation의 사진 올리기 화면으로 간다. */
function sharePhoto(plan) {
  if (!stashShare(shareDraft(plan))) { actionError.value = "브라우저 저장 공간을 쓸 수 없어서 기록을 넘기지 못했어요."; return; }
  void router.push({ name: "upload", query: { plan: "1" } });
}
const openPost = id => router.push({ name: "post", params: { id: String(id) } });

const kstDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

const today = kstDay.format(new Date());
const manual = reactive({ target_id: "", place_name: "", start_at: today + "T20:00", end_at: today + "T21:00" });
const manualBox = ref(null);
watch(() => [props.targetId, props.targets], () => {
  if (!manual.target_id) manual.target_id = props.targetId || props.targets[0]?.target_id || "";
}, { immediate: true });
const kst = value => new Date(value + ":00+09:00");
async function addManual() {
  if (!(kst(manual.end_at) > kst(manual.start_at))) {
    actionError.value = "끝나는 시각은 시작 시각보다 뒤로 정해 주세요.";
    return;
  }
  await act("manual", async () => {
    const saved = await savePlan({ target_id: manual.target_id, place_name: manual.place_name.trim(),
      start_at: kst(manual.start_at).toISOString(), end_at: kst(manual.end_at).toISOString(), status: "UNVERIFIED" });
    notice.value = saved.warnings?.length ? "저장했어요. 같은 시간대에 다른 계획이 있어요." : "저장했어요.";
    manual.place_name = "";
    manualBox.value.open = false;
    await loadPlans();
  });
}
</script>

<template>
  <section class="plans" aria-labelledby="planner-plans-title">
    <header>
      <h2 id="planner-plans-title">관측 계획</h2>
      <button v-if="plans.length" type="button" class="quiet-action" @click="printPlans">인쇄 / PDF 저장</button>
    </header>
    <p v-if="error" role="alert" class="alert">{{ error }}</p>
    <p v-if="notice" ref="noticeLine" role="status" class="note">{{ notice }}</p>

    <p v-if="loading && !plans.length" class="note" role="status">계획을 불러오고 있어요…</p>
    <div v-else-if="!plans.length" class="empty">
      <p>아직 저장한 계획이 없어요.</p>
      <p class="note">천체와 날짜, 관측지를 고르면 결과가 나와요. 결과에서 "이 계획 저장"을 누르면 여기에 모여요.</p>
      <button type="button" @click="emit('chat')">조건 고르러 가기</button>
    </div>

    <template v-for="group in sections" :key="group.key">
      <h3 v-if="group.key === 'past' && group.items.length">지난 계획</h3>
      <article v-for="plan in group.items" :key="plan.id" :class="{ past: group.key === 'past' }" :aria-busy="pending === plan.id">
        <form v-if="editingId === plan.id" class="rename" @submit.prevent="rename(plan)">
          <input v-model="editTitle" aria-label="계획 이름" maxlength="160" required @keydown.esc.stop="editingId = ''" />
          <button type="submit" :disabled="!editTitle.trim() || !!pending">저장</button>
          <button type="button" class="quiet-action" @click="editingId = ''">취소</button>
        </form>
        <h4 v-else>
          <span>{{ plan.title }}</span>
          <small v-if="group.key === 'upcoming' && daysLeft(plan.items[0].observation_start)" class="days">{{ daysLeft(plan.items[0].observation_start) }}</small>
        </h4>
        <PlannerAlternatives v-if="group.key === 'upcoming' && isTroubled(plan)" :plan="plan" :busy="busy || !!pending" @plan="emit('plan', $event)" @moved="moved" />
        <PlannerPlanItem v-for="(item, index) in plan.items" :key="itemKey(plan, item)" :item="item" :upcoming="group.key === 'upcoming'"
          :forecast="group.key === 'upcoming' ? itemForecast(plan, item) : null"
          :mapped="mappedId === itemKey(plan, item)" :rechecked="rechecked[plan.id]?.[index]" @sky="emit('sky', $event)" @map="toggleMap(plan, item)" />
        <PlannerRecord v-if="started(plan)" :targets="planTargets(plan)" :record="plan.record" :state="recordStates[plan.id]"
          @change="saveRecord(plan, $event)" @retry="retryRecord(plan)">
          <div class="actions share">
            <button v-if="plan.record?.shot_id" type="button" @click="openPost(plan.record.shot_id)">올린 사진 보기</button>
            <button v-else type="button" @click="sharePhoto(plan)">Constellation에 사진 올리기</button>
          </div>
        </PlannerRecord>
        <div class="actions manage">
          <button v-if="group.key === 'upcoming'" type="button" @click="fieldId = plan.id">현장 모드</button>
          <button v-if="group.key === 'upcoming'" type="button" class="quiet-action" :disabled="busy || !!pending || !hasCoordinates(plan.items[0].site)" @click="recheck(plan)">{{ pending === plan.id && plan.items.length > 1 ? "확인 중…" : "날씨 다시 확인" }}</button>
          <button type="button" class="quiet-action" :disabled="!!pending" @click="calendar(plan)">캘린더 파일(ICS)</button>
          <button type="button" class="quiet-action" :disabled="!!pending" @click="startRename(plan, $event)">이름 수정</button>
          <button type="button" class="quiet-action danger" :disabled="!!pending" @click="remove(plan)">삭제</button>
        </div>
      </article>
    </template>

    <details ref="manualBox" class="manual">
      <summary>계획 직접 추가</summary>
      <form @submit.prevent="addManual">
        <label>천체<select v-model="manual.target_id" required><optgroup v-for="group in targetGroups(targets, manual.target_id)" :key="group.label" :label="group.label"><option v-for="item in group.items" :key="item.target_id" :value="item.target_id">{{ item.display_name }}</option></optgroup></select></label>
        <label>장소 이름<input v-model="manual.place_name" required maxlength="200" placeholder="예: 서울숲" /></label>
        <label>시작(한국 시각)<input v-model="manual.start_at" type="datetime-local" required /></label>
        <label>끝(한국 시각)<input v-model="manual.end_at" type="datetime-local" required /></label>
        <p class="note">직접 추가한 계획은 날씨와 고도를 확인하지 않고 저장해요.</p>
        <button type="submit" :disabled="!!pending || !manual.place_name.trim()">{{ pending === "manual" ? "저장 중…" : "저장" }}</button>
      </form>
    </details>
    <PlannerField v-if="fieldPlan" :plan="fieldPlan" :record-state="recordStates[fieldPlan.id]" @close="fieldId = ''" @record="saveRecord(fieldPlan, $event)" @retry="retryRecord(fieldPlan)" />
  </section>
</template>

<style scoped>
.plans { padding: 15px 0 40px; }
header, h4, .actions, .rename { display: flex; align-items: center; gap: 8px; }
header { justify-content: space-between; }
h2 { margin: 0; font-size: 17px; }
h3 { margin: 26px 0 0; color: #a9afbc; font-size: 13px; font-weight: 600; }
h4 { margin: 0; color: #fff; font-size: 16px; font-weight: 600; }
h4 span { min-width: 0; overflow-wrap: anywhere; }
p { margin: 0; }
article, .empty, .manual { margin-top: 12px; padding: 16px; border: 1px solid #ffffff1f; border-radius: var(--atlas-radius-l); background: #141922b3; }
article.past { background: transparent; }
.days { flex: none; padding: 2px 8px; border-radius: var(--atlas-radius-s); background: #f6a67724; color: #ffc9ad; font-size: 12px; font-variant-numeric: tabular-nums; }
.note { margin-top: 4px; color: #a9afbc; font-size: 13px; }
.alert { margin-top: 10px; color: #ffc9ad; }
.actions { flex-wrap: wrap; margin-top: 10px; }
.share { margin-top: 0; }
.manage { padding-top: 10px; border-top: 1px solid #ffffff14; }
.empty button { margin-top: 12px; }
button {
  min-height: 34px; padding: 6px 12px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m);
  background: transparent; color: #e9f3ff; font: inherit; font-size: 13px; cursor: pointer;
}
button:hover:enabled { background: #39516b80; }
button:disabled { opacity: .45; cursor: default; }
button[aria-pressed=true] { border-color: #f6a677; background: #f6a67724; }
.quiet-action { padding-inline: 8px; border-color: transparent; color: #c5cede; }
.danger { color: #ffb4a6; }
:is(button, input, select, summary):focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
.rename input { flex: 1; }
input, select {
  min-width: 0; min-height: 34px; box-sizing: border-box; padding: 6px 10px; border: 1px solid #ffffff2e;
  border-radius: var(--atlas-radius-m); background: #0b0e16; color: inherit; font: inherit; color-scheme: dark;
}
.manual summary { cursor: pointer; font-size: 14px; }
.manual form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
.manual label { display: grid; gap: 5px; color: #c5cede; font-size: 13px; }
.manual form > :is(p, button) { grid-column: 1 / -1; justify-self: start; }
@media (max-width: 640px) { .manual form { grid-template-columns: minmax(0, 1fr); } }
@media print {
  header button, .actions, .manual, .rename, .empty { display: none !important; }
  article { break-inside: avoid; border-color: #999; background: white; }
  .plans :is(h2, h3, h4, p, small) { color: #111; }
}
</style>
