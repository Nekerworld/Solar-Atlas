<script setup>
import { computed } from "vue";
import { sampleTrack } from "../../utils/stellarTrack";
import { ELEMENTS, interiorOf } from "../../utils/stellarInterior";

// 중심핵 연료: 지금 핵의 성분을 도넛으로, 일생 동안의 변화를 아래 얇은 띠로 그린다.
// 띠의 가로축은 아래 타임라인과 같은 u(0~1)라서 나란히 읽을 수 있다. 띠를 누르면 그 시점으로 간다.
const props = defineProps({
  track: { type: Object, required: true },
  timeline: { type: Object, required: true },
  u: { type: Number, required: true },
});
const emit = defineEmits(["seek"]);

const KEYS = ["H", "He", "CO", "ONe", "Si", "Fe", "n"];
const W = 280;
const H = 12;
const N = 180;

function coreAt(u) {
  const s = sampleTrack(props.track, props.timeline.uToAge(u));
  const core = interiorOf(props.track, s).core;
  const sum = KEYS.reduce((a, k) => a + (core[k] || 0), 0);
  return sum > 0 ? Object.fromEntries(KEYS.map(k => [k, (core[k] || 0) / sum])) : null;
}

const samples = computed(() => Array.from({ length: N + 1 }, (_, i) => ({ u: i / N, c: coreAt(i / N) })));
// 원소마다 위·아래 경계를 이어 닫힌 면을 만든다(값이 없는 구간은 끊는다)
const areas = computed(() => KEYS.map((k, ki) => {
  let d = "";
  let run = [];
  const flush = () => {
    if (run.length > 1) {
      d += run.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.top}`).join("") + run.slice().reverse().map(p => `L${p.x} ${p.bot}`).join("") + "Z";
    }
    run = [];
  };
  for (const s of samples.value) {
    if (!s.c || s.c[k] < 0.002) { flush(); continue; }
    const below = KEYS.slice(0, ki).reduce((a, kk) => a + s.c[kk], 0);
    run.push({ x: (s.u * W).toFixed(1), bot: (H - below * H).toFixed(1), top: (H - (below + s.c[k]) * H).toFixed(1) });
  }
  flush();
  return { k, d, color: ELEMENTS[k].color };
}).filter(a => a.d));
const bounds = computed(() => props.timeline.segments.slice(1).map(s => s.u0 * W));

const now = computed(() => coreAt(props.u));
const before = computed(() => coreAt(Math.max(0, props.u - 0.004)));
const main = computed(() => {
  const c = now.value;
  if (!c) return null;
  const k = c.H > 0.004 ? "H" : KEYS.reduce((a, kk) => (c[kk] > c[a] ? kk : a), "He");
  return { k, name: ELEMENTS[k].name, pct: Math.round(c[k] * 100) };
});
const headline = computed(() => !main.value ? "관측 불가" : main.value.k === "H" ? `수소 ${main.value.pct}% 남음` : `${main.value.name} ${main.value.pct}%`);
// 도넛 조각(둘레 길이 기준 dasharray)
const R = 34;
const C = 2 * Math.PI * R;
const slices = computed(() => {
  const c = now.value;
  if (!c) return [];
  let acc = 0;
  return KEYS.filter(k => c[k] >= 0.004).map(k => {
    const len = c[k] * C;
    const slice = { k, color: ELEMENTS[k].color, dash: `${Math.max(0, len - 1.2)} ${C}`, offset: -acc };
    acc += len;
    return slice;
  });
});
const rows = computed(() => {
  const c = now.value;
  const b = before.value;
  if (!c) return [];
  return KEYS.filter(k => c[k] >= 0.004).map(k => {
    const d = b ? c[k] - b[k] : 0;
    return { k, name: ELEMENTS[k].name, color: ELEMENTS[k].color, pct: c[k] >= 0.995 ? "99+" : Math.round(c[k] * 100), trend: d > 0.002 ? "up" : d < -0.002 ? "down" : "" };
  });
});

function onClick(e) {
  const r = e.currentTarget.getBoundingClientRect();
  emit("seek", Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
}
</script>

<template>
  <figure class="gf">
    <div class="gf-head"><span>중심핵 연료</span><b>{{ headline }}</b></div>
    <div class="gf-now">
      <svg viewBox="0 0 90 90" class="gf-donut" role="img" :aria-label="`지금 중심핵 성분: ${rows.map(r => `${r.name} ${r.pct}%`).join(', ') || '관측 불가'}`">
        <circle cx="45" cy="45" :r="R" class="gf-track" />
        <circle v-for="sl in slices" :key="sl.k" cx="45" cy="45" :r="R" class="gf-slice" :style="{ stroke: sl.color, strokeDasharray: sl.dash, strokeDashoffset: sl.offset }" />
        <template v-if="main">
          <text x="45" y="42" class="gf-c1">{{ main.name }}</text>
          <text x="45" y="58" class="gf-c2">{{ main.pct }}%</text>
        </template>
        <text v-else x="45" y="49" class="gf-c1">빛도 못 나옴</text>
      </svg>
      <ul class="gf-rows">
        <li v-for="r in rows" :key="r.k"><i :style="{ background: r.color }"></i><span>{{ r.name }}</span><b>{{ r.pct }}%</b><em :class="r.trend">{{ r.trend === "up" ? "▲" : r.trend === "down" ? "▼" : "" }}</em></li>
      </ul>
    </div>
    <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" class="gf-band" role="img" aria-label="일생 동안의 중심핵 성분 변화. 누르면 그 시점으로 이동" @click="onClick">
      <path v-for="a in areas" :key="a.k" :d="a.d" :style="{ fill: a.color }" />
      <line v-for="(x, i) in bounds" :key="i" :x1="x" :x2="x" y1="0" :y2="H" class="gf-bound" />
      <line :x1="u * W" :x2="u * W" y1="0" :y2="H" class="gf-cur" />
    </svg>
    <figcaption><template v-if="main?.k === 'H' && now.CO >= 0.004">탄소·산소 등 약 {{ Math.round(now.CO * 100) }}%는 태어날 때부터 섞여 있던 것입니다. </template>▼ 태우는 연료 · ▲ 쌓이는 재. 아래 띠는 일생 동안의 변화로, 다 탄 재가 다음 연료가 됩니다.</figcaption>
  </figure>
</template>

<style scoped>
.gf { display: grid; gap: 8px; margin: 0; }
.gf-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; color: #a3a9b8; }
.gf-head b { color: #ffc38f; font-weight: 600; font-variant-numeric: tabular-nums; }
.gf-now { display: grid; grid-template-columns: 92px 1fr; gap: 14px; align-items: center; }
.gf-donut { width: 92px; height: 92px; transform: rotate(-90deg); }
.gf-donut text { transform: rotate(90deg); transform-origin: 45px 45px; text-anchor: middle; }
.gf-track { fill: none; stroke: #ffffff0a; stroke-width: 11; }
.gf-slice { fill: none; stroke-width: 11; transition: stroke-dasharray 400ms ease, stroke-dashoffset 400ms ease; }
.gf-c1 { font-size: 9px; fill: #a3a9b8; }
.gf-c2 { font-size: 15px; font-weight: 600; fill: #f0f1f4; }
.gf-rows { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 11.5px; }
.gf-rows li { display: grid; grid-template-columns: 9px 1fr auto 12px; align-items: center; gap: 6px; color: #c1c6cf; }
.gf-rows i { width: 9px; height: 9px; border-radius: 2px; }
.gf-rows b { color: #f0f1f4; font-weight: 500; font-variant-numeric: tabular-nums; }
.gf-rows em { font-style: normal; font-size: 9px; }
.gf-rows em.up { color: #ffb475; }
.gf-rows em.down { color: #8fc6ff; }
.gf-band { display: block; width: 100%; height: 12px; border-radius: 3px; background: #ffffff06; cursor: crosshair; }
.gf-band path { opacity: .85; }
.gf-bound { stroke: #0b0e16; stroke-width: 1; vector-effect: non-scaling-stroke; }
.gf-cur { stroke: #fff; stroke-width: 2; vector-effect: non-scaling-stroke; }
.gf figcaption { font-size: 10px; line-height: 1.5; color: #7d8592; }
@media (prefers-reduced-motion: reduce) { .gf-slice { transition: none; } }
</style>
