<script setup>
import { computed, ref } from "vue";
import PlannerObservationSummary from "./PlannerObservationSummary.vue";

// 대화 탭 오른쪽의 관측 결과. 계산은 PlannerView가 하고, 여기서는 진행 상태와 결과, 다음 행동을 보여 준다.
const props = defineProps({
  chart: { type: Object, default: null },
  preview: Boolean,
  route: { type: Object, default: null },
  /** 조건만으로 계산한 결과의 진행 상태 { busy, searchingNext, note } */
  direct: { type: Object, default: null },
  equipmentBlocked: Boolean,
  windows: { type: Array, default: () => [] },
  windowLabel: { type: Function, required: true },
  selectedStart: { type: String, default: "" },
  evaluating: Boolean,
  failure: { type: String, default: "" },
  storable: Boolean,
  savable: Boolean,
  saveState: { type: Object, default: null },
  navigation: { type: Object, default: null },
  /** 달력에서 고른 천문 현상 { title, note } */
  event: { type: Object, default: null },
});
defineEmits(["equipment", "window", "save", "route", "sky"]);

const heading = ref(null);
defineExpose({ focus: () => heading.value?.focus() });
const ready = computed(() => !props.preview && props.storable);
const progress = computed(() => props.direct?.busy
  ? (props.direct.searchingNext ? "다음 관측 가능 날짜를 찾고 있어요…" : "관측 가능 시간대를 계산하고 있어요…")
  : props.evaluating ? "관측 적합도를 계산하고 있어요…" : props.route?.busy ? "추천 관측지와 이동 경로를 확인하고 있어요…" : "");
</script>

<template>
  <aside class="planner-result" aria-labelledby="planner-result-title">
    <h2 id="planner-result-title" ref="heading" tabindex="-1">관측 결과</h2>
    <p v-if="event" class="event"><strong>{{ event.title }}</strong> {{ event.note }}</p>
    <slot name="schedule">
      <p v-if="direct?.note" role="status">{{ direct.note }}</p>
      <div v-if="equipmentBlocked" class="choices" role="group" aria-label="장비 바꾸기">
        <button type="button" @click="$emit('equipment', 'binocular')">쌍안경으로 바꾸기</button>
        <button type="button" @click="$emit('equipment', 'telescope')">망원경으로 바꾸기</button>
      </div>
      <div v-if="windows.length" class="choices" role="group" aria-label="관측 시간대 선택">
        <button v-for="item in windows" :key="item.start" type="button"
          :aria-pressed="selectedStart === item.start" @click="$emit('window', item)">{{ windowLabel(item) }}</button>
      </div>
      <p v-if="progress" role="status">{{ progress }}</p>
      <p v-else-if="!chart && failure" role="alert">{{ failure }}</p>
      <PlannerObservationSummary v-else-if="chart" :chart="chart" :route="route" :can-save="ready" :preview="preview">
        <p v-if="route?.item && !route.item.encoded_polyline" class="muted">이동 경로선을 표시할 수 없어요. 길찾기에서 확인해 주세요.</p>
        <div v-if="ready" class="actions">
          <button v-if="savable" type="button" class="save"
            :disabled="route?.busy || saveState?.pending || saveState?.saved" @click="$emit('save')">
            {{ saveState?.saved ? "저장됨" : saveState?.pending ? "저장 중…" : "이 계획 저장" }}
          </button>
          <button type="button" class="action" :disabled="navigation?.busy" @click="$emit('route')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 21 3l-8 18-2-8z"/></svg>
            <span>{{ navigation?.busy ? "경로 확인 중…" : "관측지 길찾기" }}</span>
          </button>
          <button type="button" class="action sky" @click="$emit('sky')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 12-5 2 5-12 5zM15 6l3-1 2 5-3 1m-7 3-2 6m2-6 5 6"/></svg>
            <span>플라네타리움에서 보기</span>
          </button>
        </div>
        <p v-if="navigation?.error" role="alert">{{ navigation.error }}</p>
        <div v-else-if="navigation?.route" class="travel-time" role="status">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>
          <span>내 위치에서</span>
          <strong>약 {{ Math.ceil(navigation.route.duration_minutes) }}분</strong>
        </div>
        <p v-if="saveState?.error" role="alert">{{ saveState.error }}</p>
      </PlannerObservationSummary>
      <p v-else-if="!direct" class="muted">{{ route?.note || "표시할 관측 결과가 없어요." }}</p>
    </slot>
  </aside>
</template>

<style scoped>
.planner-result { padding: 12px; overflow: auto; overscroll-behavior-y: contain; scrollbar-width: thin; }
h2 { margin: 0 0 7px; font-size: 14px; font-weight: 600; }
.planner-result :deep(.observation-summary), .planner-result :deep(.schedule) { margin: 0; }
.muted { color: #a9afbc; }
.event { margin: 0 0 8px; padding: 8px 10px; border-radius: var(--atlas-radius-m); background: #f6a67718; font-size: 13px; }
.actions { display: grid; gap: 7px; margin-top: 10px; }
.save { padding: 9px 14px; border: 0; border-radius: var(--atlas-radius-m); background: #f6a677; color: #24140d; font: inherit; font-weight: 600; cursor: pointer; }
.save:hover:enabled { background: #ffbc93; }
.save:disabled { opacity: .55; cursor: default; }
.action {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  min-width: 0; padding: 8px 10px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m);
  background: #24354a99; color: #e9f3ff; font: inherit; font-size: 12px; cursor: pointer;
}
.action:hover:enabled { background: #39516bb3; border-color: #a6c7e5a8; }
.action:disabled { opacity: .55; cursor: wait; }
.sky { background: #22293eac; }
button:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
.action svg, .travel-time svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.travel-time { display: flex; align-items: center; gap: 7px; margin-top: 8px; padding: 7px 9px; border-radius: var(--atlas-radius-m); background: #eea36e14; color: #ffd0a9; font-size: 12px; }
.travel-time strong { margin-inline-start: auto; font-variant-numeric: tabular-nums; }
.choices { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.choices button { padding: 7px 10px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; color: #e9f3ff; font: inherit; font-size: 12px; font-variant-numeric: tabular-nums; cursor: pointer; }
.choices button:hover { background: #39516b80; }
.choices button[aria-pressed=true] { border-color: #f6a677; background: #f6a67724; }
</style>
