<script setup>
import { computed, ref } from "vue";
import { MAX_MASS, T_SUN, blackbodyHex, zamsLuminosity, zamsRadius } from "../../utils/stellarTrack";

const props = defineProps({
  tracks: { type: Array, default: () => [] }, // [{ points, current, color, label, seekable }]
  showStars: { type: Boolean, default: true },
  compact: { type: Boolean, default: false },
  plain: { type: Boolean, default: false }, // 처음 보는 사람용 축 설명 // 하단 계기판용: 글자를 줄인다
  siblings: { type: Object, default: null }, // { stars:[{t,l,m}], turnoff:{t,l} } 같은 날 태어난 형제 별
});
const emit = defineEmits(["seek"]);

const W = props.compact ? 420 : 280; // 계기판에서는 가로로 넓게
const H = 196;
const pad = { l: 30, r: 8, t: 20, b: 22 };
const tMax = 5.25; // log10 K (왼쪽, 고온)
const tMin = 3.4;
const lMin = -5;
const lMax = 6.5;
const x = t => pad.l + (tMax - Math.log10(Math.max(t, 10))) / (tMax - tMin) * (W - pad.l - pad.r);
const y = l => pad.t + (lMax - Math.log10(Math.max(l, 1e-9))) / (lMax - lMin) * (H - pad.t - pad.b);
const inside = p => p.t > 10 ** tMin * 0.98 && p.t < 10 ** tMax && p.l > 10 ** lMin && p.l < 10 ** lMax;

function pathOf(points) {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (!inside(p)) { pen = false; continue; }
    d += `${pen ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.l).toFixed(1)}`;
    pen = true;
  }
  return d;
}

const zams = computed(() => {
  const pts = [];
  for (let lm = -1; lm <= Math.log10(MAX_MASS) + 1e-6; lm += 0.05) {
    const m = 10 ** lm;
    const l = zamsLuminosity(m);
    pts.push({ l, t: T_SUN * (l / zamsRadius(m) ** 2) ** 0.25 });
  }
  return pathOf(pts);
});

// 같은 반경을 잇는 등반경선(L ∝ R²T⁴): 크기를 도표에서 읽게 한다.
const radiusLines = [0.01, 1, 100].map(r => {
  const pts = [];
  for (let lt = tMin; lt <= tMax + 1e-6; lt += 0.05) pts.push({ t: 10 ** lt, l: r * r * (10 ** lt / T_SUN) ** 4 });
  return { r, d: pathOf(pts), label: r === 1 ? "1 R☉" : r < 1 ? "0.01 R☉" : "100 R☉" };
});

// 분광형 경계(대략적 유효 온도)
const SPECTRAL = [
  { k: "O", t0: 178000, t1: 33000 }, { k: "B", t0: 33000, t1: 10000 }, { k: "A", t0: 10000, t1: 7300 },
  { k: "F", t0: 7300, t1: 6000 }, { k: "G", t0: 6000, t1: 5300 }, { k: "K", t0: 5300, t1: 3900 }, { k: "M", t0: 3900, t1: 2400 },
].map(s => {
  const x0 = Math.max(pad.l, x(s.t0));
  const x1 = Math.min(W - pad.r, x(s.t1));
  return { ...s, x0, x1, color: blackbodyHex(Math.sqrt(Math.min(s.t0, 40000) * s.t1)) };
});

// 영역 이름
const REGIONS = [
  { name: "초거성", t: 9000, l: 3e5 },
  { name: "거성", t: 4300, l: 300 },
  { name: "백색왜성", t: 22000, l: 3e-3 },
];

// 실제 별(대략적인 유효 온도·광도). 같은 도표 위에서 실제 하늘의 별과 비교한다.
const STARS = [
  { name: "태양", t: 5772, l: 1 }, { name: "시리우스 A", t: 9940, l: 25 }, { name: "시리우스 B", t: 25000, l: 0.056 },
  { name: "베가", t: 9600, l: 40 }, { name: "프록시마 센타우리", t: 3040, l: 0.0016 }, { name: "바너드 별", t: 3200, l: 0.0035 },
  { name: "알파 센타우리 B", t: 5260, l: 0.5 }, { name: "아르크투루스", t: 4290, l: 170 }, { name: "알데바란", t: 3900, l: 440 },
  { name: "베텔게우스", t: 3600, l: 1.2e5 }, { name: "안타레스", t: 3570, l: 7.5e4 }, { name: "리겔", t: 12100, l: 1.2e5 },
  { name: "데네브", t: 8500, l: 2e5 }, { name: "스피카", t: 22400, l: 2e4 }, { name: "프로키온 B", t: 7740, l: 5.5e-4 },
  { name: "북극성", t: 6000, l: 1260 }, { name: "카펠라", t: 4970, l: 79 }, { name: "레굴루스", t: 12460, l: 290 },
  { name: "40 에리다니 B", t: 16500, l: 0.013 }, { name: "고리 성운 중심별", t: 125000, l: 200 },
];
const hover = ref(null);

const lines = computed(() => props.tracks.map(track => ({ ...track, d: pathOf(track.points) })));
const sup = n => (n < 0 ? "⁻" : "") + String(Math.abs(n)).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
const ticksL = [-4, -2, 0, 2, 4, 6];
const ticksT = [{ t: 40000, label: "40k" }, { t: 10000, label: "10k" }, { t: 5772, label: "☉" }, { t: 3000, label: "3k K" }];

// 클릭한 곳에서 가장 가까운 경로 점의 나이로 이동
const svg = ref(null);
function onClick(event) {
  const track = props.tracks.find(tr => tr.seekable);
  if (!track || !svg.value) return;
  const rect = svg.value.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width * W;
  const py = (event.clientY - rect.top) / rect.height * H;
  let best = null;
  let bestD = 18 ** 2;
  for (const p of track.points) {
    if (!inside(p) || p.age == null) continue;
    const d = (x(p.t) - px) ** 2 + (y(p.l) - py) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) emit("seek", best.age);
}
</script>

<template>
  <figure class="hr-wrap" :class="{ compact }">
    <svg ref="svg" class="hr-chart" :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="H–R 도표: 가로축 표면 온도, 세로축 광도. 진화 경로와 실제 별. 경로를 누르면 그 시점으로 이동합니다." @click="onClick">
      <rect :x="pad.l" :y="pad.t" :width="W - pad.l - pad.r" :height="H - pad.t - pad.b" class="hr-frame" />
      <!-- 분광형 띠 -->
      <g class="hr-spectral">
        <g v-for="s in SPECTRAL" :key="s.k">
          <rect :x="s.x0" :y="pad.t - 12" :width="Math.max(0, s.x1 - s.x0)" height="3" :style="{ fill: s.color }" />
          <text v-if="s.x1 - s.x0 > 6" :x="(s.x0 + s.x1) / 2" :y="pad.t - 3" text-anchor="middle">{{ s.k }}</text>
        </g>
      </g>
      <g class="hr-grid">
        <line v-for="v in ticksL" :key="`l${v}`" :x1="pad.l" :x2="W - pad.r" :y1="y(10 ** v)" :y2="y(10 ** v)" />
        <line v-for="v in ticksT" :key="`t${v.t}`" :y1="pad.t" :y2="H - pad.b" :x1="x(v.t)" :x2="x(v.t)" />
      </g>
      <g class="hr-radius">
        <path v-for="r in radiusLines" :key="r.r" :d="r.d" />
      </g>
      <text v-for="v in ticksL" :key="`tl${v}`" class="hr-tick" :x="pad.l - 4" :y="y(10 ** v) + 3" text-anchor="end">10{{ sup(v) }}</text>
      <text v-for="v in ticksT" :key="`tt${v.t}`" class="hr-tick" :x="x(v.t)" :y="H - 8" text-anchor="middle">{{ v.label }}</text>
      <text class="hr-axis" x="4" :y="pad.t + 7">{{ plain ? "밝음↑" : "L☉" }}</text>
      <path :d="zams" class="hr-zams" />
      <text v-if="!compact" class="hr-region" :x="x(30000) + 6" :y="y(zamsLuminosity(15)) + 12">주계열</text>
      <text v-for="r in (compact ? [] : REGIONS)" :key="r.name" class="hr-region" :x="x(r.t)" :y="y(r.l)" text-anchor="middle">{{ r.name }}</text>
      <g v-if="showStars" class="hr-stars">
        <circle v-for="s in STARS" :key="s.name" :cx="x(s.t)" :cy="y(s.l)" r="2.1" :style="{ fill: blackbodyHex(s.t) }"
          @mouseenter="hover = s" @mouseleave="hover = null">
          <title>{{ s.name }}</title>
        </circle>
      </g>
      <g v-if="siblings" class="hr-sib">
        <circle v-for="(st, i) in siblings.stars.filter(inside)" :key="i" :cx="x(st.t)" :cy="y(st.l)" :r="Math.max(0.9, Math.min(2.6, 1 + Math.log10(st.m + 0.5)))" :style="{ fill: blackbodyHex(st.t) }" />
        <circle v-if="siblings.turnoff && inside(siblings.turnoff)" class="hr-turnoff" :cx="x(siblings.turnoff.t)" :cy="y(siblings.turnoff.l)" r="6" />
      </g>
      <g v-for="(track, i) in lines" :key="i">
        <path :d="track.d" class="hr-track" :class="{ seekable: track.seekable }" :style="{ stroke: track.color }" />
        <circle v-if="track.current && inside(track.current)" :cx="x(track.current.t)" :cy="y(track.current.l)" r="7" class="hr-halo" :style="{ fill: track.color }" />
        <circle v-if="track.current && inside(track.current)" :cx="x(track.current.t)" :cy="y(track.current.l)" r="3.6" class="hr-dot" :style="{ fill: track.color }">
          <title>{{ track.label }}</title>
        </circle>
      </g>
      <text v-if="hover" class="hr-hover" :x="Math.min(W - pad.r - 2, Math.max(pad.l + 2, x(hover.t)))" :y="y(hover.l) - 6"
        :text-anchor="x(hover.t) > W - 70 ? 'end' : x(hover.t) < 80 ? 'start' : 'middle'">{{ hover.name }}</text>
    </svg>
    <div v-if="plain" class="hr-plain"><span>← 뜨거움</span><span>표면 온도</span><span>차가움 →</span></div>
    <figcaption v-if="!compact && !plain"><slot name="caption">점: 실제 별 · 점선: 같은 반경 · 경로를 누르면 그 시점으로 이동</slot></figcaption>
  </figure>
</template>

<style scoped>
.hr-wrap { margin: 0; }
.hr-plain { display: flex; justify-content: space-between; margin-top: 2px; padding-left: 30px; font-size: 10.5px; color: #a3a9b8; }
.compact .hr-chart { height: 100%; width: auto; max-width: 100%; margin: 0 auto; }
.compact { height: 100%; }
.hr-wrap figcaption { margin-top: 3px; font-size: 10px; color: #7d8592; }
.hr-chart { display: block; width: 100%; height: auto; cursor: crosshair; }
.hr-frame { fill: #ffffff04; stroke: #ffffff1c; }
.hr-grid line { stroke: #ffffff0d; }
.hr-radius path { fill: none; stroke: #ffffff22; stroke-width: 0.8; stroke-dasharray: 2 3; }
.hr-spectral rect { opacity: .75; }
.hr-spectral text { font-size: 8px; fill: #a3a9b8; font-weight: 600; }
.hr-tick { font-size: 8.5px; fill: #7d8592; font-variant-numeric: tabular-nums; }
.hr-axis { font-size: 9px; fill: #8d949f; }
.hr-region { font-size: 9px; fill: #8d949f99; pointer-events: none; }
.hr-zams { fill: none; stroke: #ffffff2a; stroke-width: 6; stroke-linecap: round; }
.hr-stars circle { opacity: .55; stroke: #0008; stroke-width: .5; cursor: default; }
.hr-stars circle:hover { opacity: 1; }
.hr-hover { font-size: 9px; fill: #e4e6ea; paint-order: stroke; stroke: #0b0e16; stroke-width: 3px; pointer-events: none; }
.hr-sib circle { opacity: .5; pointer-events: none; }
.hr-sib .hr-turnoff { fill: none; stroke: #fd7e14; stroke-width: 1.2; stroke-dasharray: 2 2; opacity: 1; }
.hr-track { fill: none; stroke-width: 1.4; stroke-linejoin: round; opacity: .85; }
.hr-track.seekable { stroke-width: 1.8; }
.hr-halo { opacity: .22; pointer-events: none; }
.hr-dot { stroke: #fff; stroke-width: 1.2; pointer-events: none; }
</style>
