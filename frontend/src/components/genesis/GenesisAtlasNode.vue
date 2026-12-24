<script setup>
// 선택기의 노드 하나: 그림과 그 밑의 이름뿐. 연결선은 그림(data-node) 가장자리에 붙는다.
import GenesisAtlasThumb from "./GenesisAtlasThumb.vue";

defineProps({
  node: { type: Object, required: true }, // { story, size }
  title: { type: String, required: true },
  label: { type: String, default: "" }, // 갈래 이름. 있으면 크게 쓰고 title은 그 밑에 작게
  sub: { type: String, default: "" }, // 마우스를 올렸을 때 보이는 한 줄(title 속성)
  category: { type: Object, required: true }, // { label, color }
  thumb: { type: Object, required: true }, // { kind, color?, r? }
  hot: { type: Boolean, default: false },
});
const emit = defineEmits(["open", "hover"]);
</script>

<template>
  <button type="button" class="an" :class="[`an-${node.size}`, { hot }]" :style="{ '--c': category.color }" :title="sub"
    @click="emit('open', node.story)" @mouseenter="emit('hover', node.story)" @mouseleave="emit('hover', null)"
    @focus="emit('hover', node.story)" @blur="emit('hover', null)">
    <span class="an-thumb" :data-node="node.story"><GenesisAtlasThumb v-bind="thumb" /></span>
    <span v-if="label" class="an-names"><b class="an-name an-label">{{ label }}</b><small class="an-rep">{{ title }}</small></span>
    <b v-else class="an-name">{{ title }}</b>
  </button>
</template>

<style scoped>
.an { display: grid; justify-items: center; gap: 6px; width: 100px; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.an-thumb { position: relative; isolation: isolate; width: 58px; height: 58px; border-radius: 50%; transition: transform .25s, filter .25s; }
.an-thumb::before { content: ""; position: absolute; z-index: -1; inset: -35%; border-radius: 50%; background: radial-gradient(closest-side, color-mix(in srgb, var(--c) 32%, transparent), color-mix(in srgb, var(--c) 10%, transparent) 55%, transparent); opacity: 0; transition: opacity .3s; pointer-events: none; }
.an-name { font-size: 12.5px; font-weight: 500; line-height: 1.3; color: #c9cdd6; text-align: center; word-break: keep-all; text-shadow: 0 1px 6px #000; transition: color .25s; }
.an:hover .an-thumb, .an:focus-visible .an-thumb, .an.hot .an-thumb { transform: scale(1.04); filter: drop-shadow(0 0 10px color-mix(in srgb, var(--c) 60%, transparent)); }
.an:hover .an-thumb::before, .an:focus-visible .an-thumb::before, .an.hot .an-thumb::before { opacity: 1; }
.an:hover .an-name, .an:focus-visible .an-name, .an.hot .an-name { color: #fff; }
.an:focus-visible { outline: none; }
.an-names { display: grid; justify-items: center; gap: 2px; }
.an-label { font-size: 15px; font-weight: 650; letter-spacing: .02em; color: #e6e9ef; }
.an-rep { font-size: 11px; line-height: 1.3; color: #8d94a3; text-align: center; word-break: keep-all; white-space: pre; text-shadow: 0 1px 6px #000; transition: color .25s; }
.an:hover .an-rep, .an:focus-visible .an-rep, .an.hot .an-rep { color: #c9cdd6; }
.an:has(.an-names) { width: 124px; }
.an-lg { width: 170px; gap: 8px; }
.an-lg .an-thumb { width: 112px; height: 112px; }
.an-lg .an-name { font-size: 17px; font-weight: 650; letter-spacing: .02em; color: #eef0f4; }
.an-sm .an-thumb { width: 40px; height: 40px; }
.an-sm .an-name { font-size: 11.5px; }
@media (prefers-reduced-motion: reduce) { .an-thumb { transition: none; } .an:hover .an-thumb { transform: none; } }
</style>
