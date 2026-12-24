<script setup>
const { topView, display, displayLabels, icons: ICONS, modelScale } = defineProps({
  topView: Boolean, display: Object, displayLabels: Object, icons: Object, modelScale: Number,
});
defineEmits(["top", "display", "scale", "guide"]);
</script>

<template>
<div class="sx-display sx-view-items" role="group" aria-label="표시">
      <button type="button" :aria-pressed="topView" title="평면 보기" @click="$emit('top')">
        <svg viewBox="0 0 24 24"><path :d="ICONS.topView" /></svg><span>평면</span>
      </button>
      <button v-for="(label, key) in displayLabels" :key="key" type="button" :aria-pressed="display[key]" :title="label"
        @click="$emit('display', key)">
        <svg viewBox="0 0 24 24"><path :d="ICONS[key]" /></svg><span>{{ label }}</span>
      </button>
      <label class="sx-field">표시 크기 <input  :value="modelScale" @input="$emit('scale', $event.target.valueAsNumber)" type="range" min="0" max="3" step="0.1"></label>
      <button type="button" @click="$emit('guide')">안내 다시 보기</button>
    </div>
</template>
