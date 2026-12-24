<script setup>
import { MODE_LABELS } from "../shared";

// 장면을 찍은 Solar Atlas 모드 표시
defineProps({ mode: { type: String, default: "ground" } });
const colors = { ground: "#7aa7ff", solar: "#ffc36b", odyssey: "#6ff0b4", genesis: "#ff8ab3", sandbox: "#c8a6ff", chronicle: "#ff9f6b", photo: "#e8d3a2" };
</script>

<template>
  <span class="mode-badge" :style="{ '--m': colors[mode] ?? '#7aa7ff' }">{{ MODE_LABELS[mode] ?? mode }}</span>
</template>

<style scoped>
.mode-badge { display: inline-block; flex: none; padding: 0 6px; border: 1px solid color-mix(in srgb, var(--m) 50%, transparent); border-radius: 6px; color: var(--m); font-size: 11px; font-weight: 600; line-height: 17px; }
</style>
