<script setup>
// 재생 바: 장(조각)을 길이에 비례한 폭으로 늘어놓는다. 유튜브처럼 커서가 올라간 조각이 굵어지고, 커서 위에 그 순간의 제목과 시각이 뜬다.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps({
  // [{ key, title, seconds, beats: [초…], group?: 묶음 이름(쌍성계), gap?: 앞 조각과의 간격(px) }]
  parts: { type: Array, required: true },
  index: { type: Number, default: 0 },
  progress: { type: Number, default: 0 }, // 지금 조각 안의 진행(0–1)
  unit: { type: String, default: "장" },
  timeAt: { type: Function, default: () => "" }, // (조각 번호, 조각 안의 초) → 시각 문구
});
const emit = defineEmits(["start", "scrub", "end", "jump", "hover"]);

const GAP = 3;
const root = ref(null), tip = ref(null);
const width = ref(0), tipW = ref(0);
const at = ref(null); // 커서 위치(px). null이면 가리키지 않는 중
const dragging = ref(false);

const total = computed(() => props.parts.reduce((a, c) => a + c.seconds, 0) || 1);
// 조각마다 왼쪽 끝과 폭(px). 간격은 고정이고 나머지를 길이(초)대로 나눈다
const boxes = computed(() => {
  const gap = i => i ? props.parts[i].gap ?? GAP : 0;
  const room = Math.max(1, width.value - props.parts.reduce((a, _, i) => a + gap(i), 0));
  let x = 0;
  return props.parts.map((c, i) => {
    const b = { x: x + gap(i), w: room * c.seconds / total.value };
    x = b.x + b.w;
    return b;
  });
});
const marks = c => { let t = 0; return (c.beats ?? []).slice(0, -1).map(s => (t += s) / c.seconds); }; // 자막이 바뀌는 자리(0–1)

function hit(px) {
  let i = boxes.value.findIndex(b => px < b.x + b.w);
  if (i < 0) i = boxes.value.length - 1;
  const b = boxes.value[i];
  return { i, k: Math.min(1, Math.max(0, (px - b.x) / b.w)) };
}
const thumbX = computed(() => { const b = boxes.value[props.index]; return b ? b.x + b.w * props.progress : 0; });
const hover = computed(() => {
  if (at.value == null || !props.parts.length) return null;
  const { i, k } = hit(at.value), c = props.parts[i];
  return { i, k, title: c.title, group: c.group, time: props.timeAt(i, Math.min(k * c.seconds, c.seconds - 0.05)) };
});
const tipX = computed(() => Math.min(Math.max(at.value ?? 0, tipW.value / 2), Math.max(tipW.value / 2, width.value - tipW.value / 2)));
watch(hover, async () => { await nextTick(); if (tip.value) tipW.value = tip.value.offsetWidth; });
watch(() => !!hover.value, v => emit("hover", v));

const place = e => { const r = root.value.getBoundingClientRect(); at.value = Math.min(r.width, Math.max(0, e.clientX - r.left)); };
const seek = () => { const { i, k } = hit(at.value); emit("scrub", i, k * props.parts[i].seconds); };
function down(e) {
  if (e.button) return;
  e.preventDefault(); // 글자 선택을 막는다. 초점은 직접 옮겨 바로 이어서 방향키를 쓸 수 있게 한다
  root.value.querySelector("input").focus({ focusVisible: false });
  root.value.setPointerCapture(e.pointerId);
  dragging.value = true;
  place(e); emit("start"); seek();
}
function move(e) { place(e); if (dragging.value) seek(); }
function up(e) {
  if (!dragging.value) return;
  dragging.value = false;
  emit("end");
  if (!root.value.matches(":hover") || e.type === "pointercancel") at.value = null; // 막대 밖에서 놓으면 제목도 거둔다
}
function leave() { if (!dragging.value) at.value = null; }

// 키보드: 투명한 range가 맡는다(값 = 전체 길이에서 지난 비율)
const before = i => props.parts.slice(0, i).reduce((a, c) => a + c.seconds, 0);
const value = computed(() => (before(props.index) + props.progress * (props.parts[props.index]?.seconds ?? 0)) / total.value);
const valueText = computed(() => { const c = props.parts[props.index]; return c ? [c.group, c.title, props.timeAt(props.index, props.progress * c.seconds)].filter(Boolean).join(", ") : ""; });
function typed(e) {
  let t = Number(e.target.value) * total.value, i = 0;
  while (i < props.parts.length - 1 && t >= props.parts[i].seconds) t -= props.parts[i++].seconds;
  emit("scrub", i, t);
}

let ro;
onMounted(() => { ro = new ResizeObserver(([x]) => { width.value = x.contentRect.width; }); ro.observe(root.value); });
onBeforeUnmount(() => { ro?.disconnect(); if (hover.value) emit("hover", false); });
</script>

<template>
  <div ref="root" class="gx-scrub" :class="{ 'is-drag': dragging }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="leave">
    <ol class="gx-chapters">
      <li v-for="(c, i) in parts" :key="c.key" :class="{ done: i < index, now: i === index, hot: hover?.i === i }" :style="{ left: `${boxes[i].x}px`, width: `${boxes[i].w}px` }">
        <button type="button" :aria-label="`${i + 1}${unit} ${c.title}`" @click="emit('jump', i)">
          <u v-if="hover?.i === i" :style="{ width: `${hover.k * 100}%` }"></u>
          <i v-if="i === index" :style="{ width: `${progress * 100}%` }"></i>
          <template v-if="hover?.i === i"><s v-for="m in marks(c)" :key="m" :style="{ left: `${m * 100}%` }"></s></template>
        </button>
      </li>
    </ol>
    <input class="gx-scrub-input" type="range" min="0" max="1" step="0.0005" :value="value" aria-label="재생 위치" :aria-valuetext="valueText"
      @keydown="e => e.code !== 'Space' && e.code !== 'Tab' && emit('start')" @input="typed" @change="emit('end')" @keyup="e => e.code !== 'Space' && emit('end')" />
    <span class="gx-thumb" :style="{ left: `${thumbX}px` }"></span>
    <div v-if="hover" ref="tip" class="gx-tip" :style="{ left: `${tipX}px` }" aria-hidden="true">
      <span><b>{{ hover.i + 1 }} / {{ parts.length }}</b><em v-if="hover.group">{{ hover.group }}</em><em v-if="hover.time">{{ hover.time }}</em></span>
      <strong>{{ hover.title }}</strong>
    </div>
  </div>
</template>

<style scoped>
.gx-scrub { position: relative; flex: 1; height: 14px; margin: 0 6px; cursor: pointer; touch-action: none; }
.gx-scrub::before { content: ""; position: absolute; inset: -9px 0; } /* 얇은 막대라 위아래로 조금 벗어나도 잡히게 */
.gx-chapters { margin: 0; padding: 0; list-style: none; pointer-events: none; }
.gx-chapters li { position: absolute; top: 0; height: 14px; }
.gx-chapters button { position: relative; display: block; width: 100%; height: 100%; padding: 0; border: 0; background: none; }
.gx-chapters button:focus-visible { outline: 2px solid #fd7e14; outline-offset: 2px; }
.gx-chapters button::before, .gx-chapters i, .gx-chapters u { content: ""; position: absolute; left: 0; top: 5px; height: 4px; border-radius: 2px; transition: top .12s, height .12s, background .12s; }
.gx-chapters button::before { right: 0; background: #ffffff1e; }
.gx-chapters .done button::before { background: #fd7e14aa; }
.gx-chapters i { background: #fd7e14; }
.gx-chapters u { background: #ffffff38; }
.gx-chapters .hot button::before, .gx-chapters .hot i, .gx-chapters .hot u { top: 2px; height: 10px; border-radius: 3px; }
.gx-chapters .hot button::before { background: #ffffff48; }
.gx-chapters .hot.done button::before { background: #fd7e14; }
.gx-chapters s { position: absolute; top: 2px; width: 2px; height: 10px; margin-left: -1px; background: #0b0e16; }
.gx-thumb { position: absolute; top: 1px; width: 12px; height: 12px; margin-left: -6px; box-sizing: border-box; border: 2px solid #fd7e14; border-radius: 50%; background: #fff; box-shadow: 0 0 8px #fd7e1488; pointer-events: none; transition: transform .15s; }
.gx-scrub:hover .gx-thumb, .is-drag .gx-thumb { transform: scale(1.25); }
.gx-scrub-input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
.gx-scrub-input:focus-visible + .gx-thumb { box-shadow: 0 0 0 3px #fd7e1455; }
.gx-tip { position: absolute; bottom: 30px; display: grid; justify-items: center; gap: 3px; width: max-content; padding: 8px 14px 9px; border: 1px solid #ffffff1c; border-radius: 11px; background: #0b0e16ee; transform: translateX(-50%); pointer-events: none; white-space: nowrap; }
.gx-tip span { display: flex; gap: 8px; color: #fd9b4b; font-size: 12px; font-variant-numeric: tabular-nums; }
.gx-tip b { color: #8b93a0; font-weight: 500; }
.gx-tip em { font-style: normal; }
.gx-tip em + em { color: #c4cad3; }
.gx-tip strong { color: #f0f1f4; font-size: 15px; font-weight: 600; }
@media (prefers-reduced-motion: reduce) { .gx-chapters button::before, .gx-chapters i, .gx-chapters u, .gx-thumb { transition: none; } }
</style>
