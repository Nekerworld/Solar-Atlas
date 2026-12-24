<script setup>
import { computed, ref, watch } from "vue";
import { targetGroups } from "../planner/targets";

// 대화창 위의 관측 조건. 한 줄로 요약해 두고 누르면 펼쳐서 고친다. 값은 PlannerView가 가지고 있고, 여기서는 보여 주고 고치기만 한다.
const props = defineProps({
  targets: { type: Array, required: true },
  dateText: { type: String, required: true },
  timeText: { type: String, default: "" },
  placeText: { type: String, required: true },
  hint: { type: String, default: "" },
  // 아직 질문이 없는 새 대화에서는 조건부터 고를 수 있게 펼쳐 둔다.
  fresh: Boolean,
});
const target = defineModel("target", { type: String });
const equipment = defineModel("equipment", { type: String });
const date = defineModel("date", { type: String });
const transport = defineModel("transport", { type: String });
defineEmits(["search", "change", "change-date"]);
const groups = computed(() => targetGroups(props.targets, target.value));
const open = ref(props.fresh);
watch(() => props.fresh, fresh => { open.value = fresh; });
const EQUIPMENT = { naked_eye: "맨눈", binocular: "쌍안경", telescope: "망원경", camera: "카메라" };
const TRANSPORT = { driving: "자동차", walking: "도보", transit: "대중교통" };
const summary = computed(() => [
  props.targets.find(item => item.target_id === target.value)?.display_name ?? "천체 선택",
  [props.dateText, props.timeText].filter(Boolean).join(" "),
  props.placeText, EQUIPMENT[equipment.value], TRANSPORT[transport.value],
].filter(Boolean).join(" · "));
</script>

<template>
  <aside class="conditions-stack" aria-label="관측 조건">
    <button type="button" class="summary" :aria-expanded="open" aria-controls="asteria-conditions" @click="open = !open">
      <span class="label">관측 조건</span>
      <span class="values" :title="summary">{{ summary }}</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path :d="open ? 'm4 10 4-4 4 4' : 'm4 6 4 4 4-4'" /></svg>
    </button>
    <div v-show="open" id="asteria-conditions" class="condition-editor">
      <button type="button" class="condition-place" @click="$emit('search')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/></svg>
        <span>{{ placeText }}</span>
        <span aria-hidden="true">›</span>
      </button>
      <div class="fields">
        <label>관측 후보<select v-model="target" required @change="$emit('change')"><option value="" disabled>천체나 별자리 선택</option><optgroup v-for="group in groups" :key="group.label" :label="group.label"><option v-for="item in group.items" :key="item.target_id" :value="item.target_id">{{ item.display_name }}</option></optgroup></select></label>
        <label>장비<select v-model="equipment" @change="$emit('change')"><option value="naked_eye">맨눈</option><option value="binocular">쌍안경</option><option value="telescope">망원경</option><option value="camera">카메라</option></select></label>
        <label>관측 날짜<input v-model="date" type="date" required @change="$emit('change-date')"></label>
        <label>이동 수단<select v-model="transport"><option value="">미지정</option><option value="driving">자동차</option><option value="walking">도보</option><option value="transit">대중교통</option></select></label>
      </div>
      <p v-if="hint" class="hint">{{ hint }}</p>
      <slot />
    </div>
  </aside>
</template>

<style scoped>
.conditions-stack { flex: 0 1 auto; min-height: 0; overflow: auto; border-block: 1px solid #ffffff14; scrollbar-width: thin; }
.summary { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 14px; border: 0; background: #1a2533; color: #e7e9f0; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.summary:hover { background: #223042; }
.summary .label { flex: none; color: #a9b7c9; font-size: 12px; }
.summary .values { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.summary svg { flex: none; width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.summary:focus-visible { outline: 2px solid #ea996a; outline-offset: -2px; }
.condition-place {
  display: grid; grid-template-columns: 16px 1fr auto; align-items: center; gap: 7px;
  width: 100%; padding: 9px 0; border: 0;
  background: transparent; color: #eef2fa; font: inherit; text-align: left; cursor: pointer;
}
.condition-place svg { width: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; }
.condition-place > span { overflow-wrap: anywhere; }
.condition-place:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
.condition-editor { padding: 2px 14px 14px; }
.fields { padding-top: 6px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.fields label { display: grid; gap: 5px; font-size: 13px; color: #c5cede; }
.condition-editor :deep(:is(button, input, select)) {
  width: 100%; min-width: 0; min-height: 39px; box-sizing: border-box; padding: 8px 10px; border: 1px solid #364254;
  border-radius: var(--atlas-radius-m); background: #171e2a; color: inherit; font: inherit; color-scheme: dark; transition: border-color .15s, background .15s;
}
.condition-editor :deep(button) { margin-top: 8px; cursor: pointer; }
.condition-editor :deep(button:disabled) { opacity: .45; cursor: default; }
.condition-editor :deep(button:hover:enabled) { background: #282d37; }
.condition-editor :deep(:is(button, input, select):focus-visible) { border-color: #ea996a; outline: none; }
.hint { margin: 10px 0 0; color: #ffd0a9; font-size: 12px; }
</style>
