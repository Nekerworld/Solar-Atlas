<script setup>
// 사이드패널의 접히는 한 줄: 접혀 있어도 이름과 값이 읽히고, 한 번에 하나만 펼친다.
defineProps({
  label: { type: String, required: true },
  value: { type: String, default: "" },
  open: { type: Boolean, default: false },
});
const emit = defineEmits(["toggle"]);
</script>

<template>
  <section class="gr" :class="{ open }">
    <button type="button" class="gr-head" :aria-expanded="open" @click="emit('toggle')">
      <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l4 3-4 3" /></svg>
      <span class="gr-label"><slot name="label">{{ label }}</slot></span>
      <b class="gr-value">{{ value }}</b>
    </button>
    <div v-if="open" class="gr-body"><slot /></div>
  </section>
</template>

<style scoped>
.gr { border-top: 1px solid #ffffff0d; }
.gr-head { display: grid; grid-template-columns: 10px auto 1fr; align-items: baseline; gap: 8px; width: 100%; padding: 9px 2px; border: 0; background: none; color: #a3a9b8; font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
.gr-head:hover { color: #e4dfd8; }
.gr-head svg { width: 9px; height: 9px; fill: none; stroke: currentColor; stroke-width: 1.6; transition: transform 200ms ease; }
.open .gr-head svg { transform: rotate(90deg); }
.open .gr-head { color: #f0f1f4; }
.gr-value { overflow: hidden; color: #ffc38f; font-weight: 500; font-size: 12px; font-variant-numeric: tabular-nums; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
.gr-body { display: grid; gap: 6px; padding: 0 2px 12px 18px; font-size: 12px; animation: gr-in 220ms ease; }
@keyframes gr-in { from { opacity: 0; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .gr-body { animation: none; } }
</style>
