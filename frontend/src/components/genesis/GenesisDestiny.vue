<script setup>
import { computed, ref } from "vue";
import { MAX_MASS as MAX, MIN_MASS as MIN, formatYears, mainSequenceGyr } from "../../utils/stellarTrack";

// 질량이 운명을 정한다: 초기 질량 축 위에서 최후가 갈라지는 분기도. 축을 누르면 그 질량의 별로 바뀐다.
const props = defineProps({ mass: { type: Number, required: true }, compact: { type: Boolean, default: false } });
const emit = defineEmits(["pick", "close"]);

const pos = m => (Math.log10(m) - Math.log10(MIN)) / (Math.log10(MAX) - Math.log10(MIN));
const massAt = p => 10 ** (Math.log10(MIN) + p * (Math.log10(MAX) - Math.log10(MIN)));

const BRANCHES = [
  { from: 0.1, to: 0.5, name: "적색왜성", color: "#ff9a6b", path: ["주계열 (수조 년)", "청색왜성", "헬륨 백색왜성"], end: "헬륨 백색왜성",
    note: "완전 대류로 수소를 모두 쓰며 우주 나이보다 오래 삽니다. 아직 죽은 적색왜성은 하나도 없습니다." },
  { from: 0.5, to: 8, name: "태양형·중간 질량", color: "#ffd98a", path: ["주계열", "적색거성", "헬륨 연소", "AGB", "행성상 성운"], end: "백색왜성",
    note: "외층을 부드럽게 벗어 행성상 성운을 남기고, 탄소·산소 핵이 백색왜성이 됩니다. 남는 핵이 찬드라세카르 한계(1.4 M☉)보다 가볍기 때문입니다." },
  { from: 8, to: 25, name: "무거운 별", color: "#9fd0ff", path: ["주계열", "청색 초거성", "적색 초거성", "양파 껍질 핵"], end: "초신성 → 중성자별",
    note: "탄소부터 철까지 태운 뒤 철 핵이 1.4 M☉를 넘으면 붕괴합니다. 중성자 축퇴압이 남은 핵을 붙잡습니다." },
  { from: 25, to: MAX, name: "초대질량 별", color: "#c3a4ff", path: ["주계열", "LBV 분출", "볼프-레이에"], end: "초신성 → 블랙홀",
    note: "남은 핵이 중성자 축퇴압의 한계(약 2~3 M☉)도 넘어 블랙홀이 됩니다. 경계 질량은 금속함량과 자전에 따라 크게 달라집니다." },
];
const branches = computed(() => BRANCHES.map(b => ({ ...b, x0: pos(b.from) * 100, x1: pos(b.to) * 100, active: props.mass >= b.from && (props.mass < b.to || b.to === MAX) })));
const current = computed(() => branches.value.find(b => b.active) ?? branches.value[0]);
const TICKS = [0.1, 0.5, 1, 2, 8, 25, 60, 150];

const hover = ref(null);
const axis = ref(null);
function massFromEvent(e) {
  const r = axis.value.getBoundingClientRect();
  return Number(massAt(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))).toPrecision(2));
}
function onMove(e) { hover.value = massFromEvent(e); }
function onPick(e) { emit("pick", massFromEvent(e)); }
const life = m => formatYears(mainSequenceGyr(m) * 1e9);
</script>

<template>
  <section class="gx-destiny" :class="{ compact }" aria-label="질량과 운명">
    <header v-if="!compact">
      <div>
        <span class="gd-eyebrow">질량이 운명을 정한다</span>
        <h2>초기 질량에 따른 별의 최후</h2>
      </div>
      <button type="button" class="gd-close" aria-label="닫기" @click="emit('close')">×</button>
    </header>

    <div ref="axis" class="gd-axis" role="slider" tabindex="0" aria-label="초기 질량 고르기" :aria-valuenow="mass" :aria-valuemin="MIN" :aria-valuemax="MAX"
      @pointermove="onMove" @pointerleave="hover = null" @click="onPick"
      @keydown.right.prevent="emit('pick', Number(Math.min(MAX, mass * 1.25).toPrecision(2)))" @keydown.left.prevent="emit('pick', Number(Math.max(MIN, mass / 1.25).toPrecision(2)))">
      <div v-for="b in branches" :key="b.name" class="gd-band" :class="{ active: b.active }" :style="{ left: `${b.x0}%`, width: `${b.x1 - b.x0}%`, '--c': b.color }">
        <span>{{ b.name }}</span>
      </div>
      <span class="gd-now" :style="{ left: `${pos(mass) * 100}%` }" aria-hidden="true"></span>
      <span v-if="hover" class="gd-hover" :style="{ left: `${pos(hover) * 100}%` }">{{ hover }} M☉ · 주계열 {{ life(hover) }}</span>
    </div>
    <div class="gd-ticks" aria-hidden="true">
      <i v-for="t in (compact ? [0.1, 1, 8, 150] : TICKS)" :key="t" :style="{ left: `${pos(t) * 100}%` }">{{ t }}</i>
    </div>
    <p v-if="!compact" class="gd-hint">축을 누르면 그 질량의 별로 바뀝니다 · 지금 {{ mass }} M☉ · 주계열 {{ life(mass) }}</p>

    <div v-if="!compact" class="gd-rows">
      <button v-for="b in branches" :key="b.name" type="button" class="gd-row" :class="{ active: b.active }" :style="{ '--c': b.color }"
        @click="emit('pick', Number(Math.sqrt(b.from * b.to).toPrecision(2)))">
        <span class="gd-range">{{ b.from }}–{{ b.to }} M☉</span>
        <span class="gd-path">
          <template v-for="(s, i) in b.path" :key="s"><em>{{ s }}</em><i v-if="i < b.path.length - 1">→</i></template>
          <i>→</i><strong>{{ b.end }}</strong>
        </span>
      </button>
    </div>
    <p v-if="compact" class="gd-end"><span>최후</span><b :style="{ color: current.color }">{{ current.end }}</b><small>{{ current.path.join(" → ") }}</small></p>
    <p v-else class="gd-note"><strong>{{ current.name }}:</strong> {{ current.note }}</p>
    <p v-if="!compact" class="gd-foot">무거울수록 연료는 많지만 훨씬 빨리 태웁니다. 수명은 대략 질량의 2.5제곱에 반비례해, 10 M☉ 별은 태양보다 약 300배 짧게 삽니다. 경계 질량은 태양 금속함량 기준 근사값입니다.</p>
  </section>
</template>

<style scoped>
.gx-destiny { display: grid; gap: 8px; }
header { display: flex; justify-content: space-between; align-items: flex-start; }
.gd-eyebrow { font-size: 10px; letter-spacing: .2em; color: #fd9b4b; }
h2 { margin: 4px 0 0; color: #f0f1f4; font-size: 18px; font-weight: 500; }
.gd-close { width: 28px; height: 28px; border: 1px solid #ffffff20; border-radius: 8px; background: #ffffff06; color: #c1c6cf; font-size: 18px; line-height: 1; cursor: pointer; }
.gd-axis { position: relative; height: 44px; margin-top: 8px; border-radius: 10px; background: #ffffff06; cursor: pointer; outline-offset: 3px; }
.gd-axis:focus-visible { outline: 2px solid #fd7e14; }
.gd-band { position: absolute; top: 0; bottom: 0; display: grid; place-items: center; border-right: 1px solid #0b0e16; background: color-mix(in srgb, var(--c) 22%, transparent); color: var(--c); font-size: 11.5px; overflow: hidden; white-space: nowrap; transition: background 200ms ease; }
.gd-band.active { background: color-mix(in srgb, var(--c) 40%, transparent); color: #fff; }
.gd-now { position: absolute; top: -5px; bottom: -5px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: #fd7e14; box-shadow: 0 0 8px #fd7e14; pointer-events: none; }
.gd-hover { position: absolute; top: -24px; transform: translateX(-50%); padding: 2px 7px; border-radius: 6px; background: #10141ef2; border: 1px solid #ffffff30; color: #e4e6ea; font-size: 10.5px; white-space: nowrap; pointer-events: none; }
.gd-ticks { position: relative; height: 14px; }
.gd-ticks i { position: absolute; transform: translateX(-50%); font-style: normal; font-size: 10px; color: #8d949f; }
.gd-ticks i:first-child { transform: none; }
.gd-ticks i:last-child { transform: translateX(-100%); }
.gd-hint { margin: 0; font-size: 11px; color: #8d949f; }
.gd-rows { display: grid; gap: 4px; }
.gd-row { display: grid; grid-template-columns: 84px 1fr; gap: 8px; align-items: center; padding: 7px 10px; border: 1px solid #ffffff0c; border-left: 3px solid var(--c); border-radius: 9px; background: #ffffff04; color: #c1c6cf; font: inherit; font-size: 11.5px; text-align: left; cursor: pointer; }
.gd-row:hover { background: #ffffff0b; }
.gd-row.active { background: color-mix(in srgb, var(--c) 12%, transparent); border-color: color-mix(in srgb, var(--c) 40%, transparent); border-left-color: var(--c); }
.gd-range { color: var(--c); font-variant-numeric: tabular-nums; }
.gd-path { display: flex; flex-wrap: wrap; gap: 3px 5px; align-items: center; }
.gd-path em { font-style: normal; }
.gd-path i { font-style: normal; color: #6f7684; }
.gd-path strong { color: #f0f1f4; font-weight: 600; }
.gd-note { margin: 2px 0 0; font-size: 12px; line-height: 1.6; color: #c1c6cf; }
.gd-note strong { color: #ffc38f; font-weight: 600; }
.compact { gap: 4px; }
.compact .gd-axis { height: 30px; margin-top: 0; }
.compact .gd-band { font-size: 9.5px; }
.compact .gd-band span { overflow: hidden; text-overflow: ellipsis; padding: 0 2px; }
.gd-end { display: flex; flex-wrap: wrap; gap: 2px 8px; align-items: baseline; margin: 0; font-size: 11px; color: #8d949f; }
.gd-end b { font-weight: 600; font-size: 12px; }
.gd-end small { flex-basis: 100%; font-size: 10.5px; color: #8d949f; }
.gd-foot { margin: 0; font-size: 11px; line-height: 1.55; color: #8d949f; }
</style>
