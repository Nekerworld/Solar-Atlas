<script setup>
import { computed, ref } from "vue";
import { blackbodyHex } from "../../utils/stellarTrack";

const props = defineProps({
  timeline: { type: Object, required: true },
  u: { type: Number, required: true },
  label: { type: String, default: "" },
  markers: { type: Array, default: () => [] }, // [{ u, name }]
  compareU: { type: Number, default: null },
});
const emit = defineEmits(["update:u", "scrub"]);
const bar = ref(null);

function silhouette(stage) {
  const s = stage.endState;
  if (stage.explosion) return { size: 18, color: "#fff3d6", kind: "burst" };
  if (stage.dark) return { size: 9, color: "#000", kind: "hole" };
  if (stage.key === "cloud") return { size: 16, color: "#8f7a9e", kind: "cloud" };
  if (stage.nebula) return { size: 16, color: "#7fe0d6", kind: "ring" };
  const size = Math.max(4, Math.min(18, 8 + Math.log10(Math.max(s.r, 1e-5)) * 3.3));
  return { size, color: blackbodyHex(s.t), kind: "star" };
}

const segments = computed(() => props.timeline.segments.map((seg, i) => {
  const width = seg.u1 - seg.u0;
  return {
    ...seg, i, width,
    shape: silhouette(seg.stage),
    showLabel: width > 0.075,
    color: seg.stage.dark ? "#3a3f4a" : seg.stage.explosion ? "#ffe2b0" : blackbodyHex(seg.stage.endState.t || 3000),
  };
}));
const activeIndex = computed(() => segments.value.findIndex(s => props.u >= s.u0 && props.u < s.u1 + (s.i === segments.value.length - 1 ? 1e-9 : 0)));

let dragging = false;
function uFromEvent(event) {
  const r = bar.value.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
}
function down(event) {
  dragging = true;
  event.currentTarget.setPointerCapture(event.pointerId);
  emit("scrub", true);
  emit("update:u", uFromEvent(event));
}
function move(event) { if (dragging) emit("update:u", uFromEvent(event)); }
function up() { if (!dragging) return; dragging = false; emit("scrub", false); }
function key(event) {
  const step = event.shiftKey ? 0.05 : 0.005;
  if (event.key === "ArrowRight") emit("update:u", Math.min(1, props.u + step));
  else if (event.key === "ArrowLeft") emit("update:u", Math.max(0, props.u - step));
  else if (event.key === "Home") emit("update:u", 0);
  else if (event.key === "End") emit("update:u", 1);
  else return;
  event.preventDefault();
}
function jumpTo(seg) { emit("update:u", seg.u0 + Math.min(seg.width * 0.02, 0.001)); }
</script>

<template>
  <div class="gt">
    <div class="gt-silhouettes" aria-hidden="true">
      <button v-for="seg in segments" :key="seg.i" type="button" tabindex="-1" class="gt-sil"
        :class="[`is-${seg.shape.kind}`, { 'is-active': seg.i === activeIndex }]"
        :style="{ left: `${(seg.u0 + seg.width / 2) * 100}%`, '--s': `${seg.shape.size}px`, '--c': seg.shape.color }"
        :title="seg.stage.name" @click="jumpTo(seg)">
        <i></i>
      </button>
    </div>
    <div ref="bar" class="gt-bar" role="slider" tabindex="0" aria-label="진화 시점"
      aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(u * 100)" :aria-valuetext="label"
      @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @keydown="key">
      <span v-for="seg in segments" :key="seg.i" class="gt-seg" :class="{ 'is-past': u >= seg.u1, 'is-active': seg.i === activeIndex }"
        :style="{ left: `${seg.u0 * 100}%`, width: `${seg.width * 100}%`, '--c': seg.color }"></span>
      <span class="gt-progress" :style="{ width: `${u * 100}%` }"></span>
      <span v-for="m in markers" :key="m.name" class="gt-marker" :style="{ left: `${m.u * 100}%` }" :title="m.name"></span>
      <span v-if="compareU != null" class="gt-compare" :style="{ left: `${compareU * 100}%` }"></span>
      <span class="gt-head" :style="{ left: `${u * 100}%` }"></span>
    </div>
    <div class="gt-labels">
      <button v-for="seg in segments.filter(s => s.showLabel)" :key="seg.i" type="button" class="gt-label"
        :class="{ 'is-active': seg.i === activeIndex }" :style="{ left: `${(seg.u0 + seg.width / 2) * 100}%` }" @click="jumpTo(seg)">
        {{ seg.stage.short }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.gt { position: relative; padding: 0 6px; }
.gt-silhouettes { position: relative; height: 30px; }
.gt-sil { position: absolute; bottom: 4px; transform: translateX(-50%); display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; background: none; cursor: pointer; opacity: .55; transition: opacity 200ms ease, transform 260ms cubic-bezier(.2,1.5,.4,1); }
.gt-sil:hover, .gt-sil.is-active { opacity: 1; }
.gt-sil.is-active { transform: translateX(-50%) scale(1.25); }
.gt-sil i { width: var(--s); height: var(--s); border-radius: 50%; background: radial-gradient(circle at 40% 38%, #fff, var(--c) 62%); box-shadow: 0 0 calc(var(--s) * .6) color-mix(in srgb, var(--c) 60%, transparent); }
.gt-sil.is-cloud i { background: radial-gradient(circle, #c9b6d9aa, #8f7a9e33 60%, transparent 72%); box-shadow: none; filter: blur(.5px); }
.gt-sil.is-ring i { background: radial-gradient(circle, #fff 0 12%, transparent 16% 42%, #7fe0d6aa 50%, #e48a9f66 62%, transparent 70%); box-shadow: none; }
.gt-sil.is-burst i { background: radial-gradient(circle, #fff 0 18%, #ffe2b0 30%, #ff9a5044 58%, transparent 70%); box-shadow: 0 0 10px #ffd59a; }
.gt-sil.is-hole i { background: #000; box-shadow: 0 0 0 2px #ffb06f88, 0 0 8px #ff9a50aa; }
.gt-bar { position: relative; height: 18px; cursor: pointer; touch-action: none; outline: none; }
.gt-bar::before { content: ""; position: absolute; left: 0; right: 0; top: 7px; height: 4px; border-radius: 4px; background: #373a40; }
.gt-seg { position: absolute; top: 7px; height: 4px; background: var(--c); opacity: .22; border-left: 1px solid #0b0e16; box-sizing: border-box; }
.gt-seg.is-past { opacity: .32; }
.gt-progress { position: absolute; left: 0; top: 7px; height: 4px; border-radius: 4px; background: #fd7e14; pointer-events: none; }
.gt-marker { position: absolute; top: 4px; width: 2px; height: 10px; margin-left: -1px; border-radius: 1px; background: #ffc38f; pointer-events: none; }
.gt-compare { position: absolute; top: 2px; width: 9px; height: 9px; margin-left: -4.5px; border-radius: 50%; border: 2px solid #8fc6ff; background: #0b0e16; pointer-events: none; }
.gt-head { position: absolute; top: 2px; width: 15px; height: 15px; margin-left: -7.5px; border-radius: 50%; border: 2px solid #fd7e14; background: #f3e9df; box-sizing: border-box; pointer-events: none; box-shadow: 0 0 10px #fd7e1466; }
.gt-bar:focus-visible .gt-head { outline: 2px solid #fd7e14; outline-offset: 3px; }
.gt-labels { position: relative; height: 18px; }
.gt-label { position: absolute; top: 2px; transform: translateX(-50%); padding: 0 3px; border: 0; background: none; color: #8d949f; font-size: 10.5px; white-space: nowrap; cursor: pointer; }
.gt-label:hover { color: #e4dfd8; }
.gt-label.is-active { color: #ffc38f; }
@media (prefers-reduced-motion: reduce) { .gt-sil { transition: none; } }
</style>
