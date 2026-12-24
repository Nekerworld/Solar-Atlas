<script setup>
import { computed, ref, watch } from "vue";
import { RESULTS, recordBody } from "../planner/record";

// 관측을 마친 뒤 대상마다 결과를 고르고 메모를 남긴다. 고르면 바로 저장한다. 계획 카드와 현장 모드가 함께 쓴다.
const props = defineProps({
  /** 결과를 남길 대상 [{ target_id, target_name }] */
  targets: { type: Array, required: true },
  record: { type: Object, default: null },
  /** saving, saved, error */
  state: { type: String, default: "" },
});
const emit = defineEmits(["change", "retry"]);
const results = computed(() => props.record?.results ?? {});
const note = ref("");
watch(() => props.record?.note ?? "", value => { note.value = value; }, { immediate: true });

function choose(id, value) {
  const { [id]: before, ...rest } = results.value;
  emit("change", { results: before === value ? rest : { ...rest, [id]: value } });
}
function saveNote() {
  if (note.value.trim() !== recordBody(props.record).note) emit("change", { note: note.value.trim() });
}
</script>

<template>
  <section class="record" aria-label="관측 기록">
    <h5>관측 기록</h5>
    <div v-for="target in targets" :key="target.target_id" class="row" role="group" :aria-label="`${target.target_name} 관측 결과`">
      <span class="name">{{ target.target_name }}</span>
      <span class="choices">
        <button v-for="[value, label] in RESULTS" :key="value" type="button" :aria-pressed="results[target.target_id] === value" @click="choose(target.target_id, value)">{{ label }}</button>
      </span>
    </div>
    <label>메모<textarea v-model="note" rows="2" maxlength="500" placeholder="하늘 상태, 쓴 장비, 다음에 챙길 것" @change="saveNote"></textarea></label>
    <p class="state" role="status">
      <template v-if="state === 'saving'">저장하고 있어요…</template>
      <template v-else-if="state === 'saved'">저장했어요.</template>
      <template v-else-if="state === 'error'">서버에 연결하지 못해서 이 브라우저에 적어 두었어요. 연결되면 다시 보내요. <button type="button" class="link" @click="emit('retry')">지금 보내기</button></template>
    </p>
    <slot />
  </section>
</template>

<style scoped>
.record { margin-top: 14px; padding: 12px 14px; border-radius: var(--atlas-radius-m); background: #ffffff0a; }
h5 { margin: 0 0 4px; color: #c5cede; font-size: 13px; font-weight: 600; }
.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; padding: 6px 0; }
.name { font-size: 14px; }
.choices { display: flex; gap: 6px; }
button { min-height: 36px; padding: 6px 12px; border: 1px solid #8cabc24d; border-radius: var(--atlas-radius-m); background: transparent; color: #e9f3ff; font: inherit; font-size: 13px; cursor: pointer; }
button:hover:enabled { background: #39516b80; }
button[aria-pressed=true] { border-color: #f6a677; background: #f6a67724; }
:is(button, textarea):focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
label { display: grid; gap: 5px; margin-top: 6px; color: #c5cede; font-size: 13px; }
textarea { box-sizing: border-box; width: 100%; padding: 8px 10px; border: 1px solid #ffffff2e; border-radius: var(--atlas-radius-m); background: #0b0e16; color: #e7e9f0; font: inherit; font-size: 14px; resize: vertical; color-scheme: dark; }
.state { min-height: 1.5em; margin: 4px 0 0; color: #a9afbc; font-size: 12px; }
.link { min-height: 0; padding: 0; border: 0; color: #a9c8ef; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; }
@media print { button:not([aria-pressed=true]), .state { display: none; } .record, .record * { color: #111 !important; } }
</style>
