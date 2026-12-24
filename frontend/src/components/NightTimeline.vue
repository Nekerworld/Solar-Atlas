<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId } from "vue";
import { STEP_MINUTES, clockOf, locate, pointingText, scoreAt, skyColor, sunAt, weatherAt } from "../planner/night";
import { targetName } from "../planner/targets";
import { skyPhase } from "../utils/visibility";

// 하룻밤의 하늘 밝기 위에 천체와 달의 고도, 구름을 겹친 시간표. 손잡이로 시각을 고른다.
const props = defineProps({
  night: { type: Object, required: true },
  hours: { type: Array, default: () => [] },
  targetId: { type: String, required: true },
  modelValue: { type: Number, required: true },
  window: { type: Object, default: null },
  /** 서버가 계산한 점수가 있으면 그 값을 먼저 보여 준다: (time) => number|null */
  score: { type: Function, default: null },
});
const emit = defineEmits(["update:modelValue"]);

// 손잡이(range input)의 폭 절반만큼 양쪽을 비워 두면 손잡이 가운데와 그래프의 시각이 정확히 겹친다.
const EDGE = 12;
const CLOUD_Y = 6;
const TOP = 24;
const BOTTOM = 138;
const HEIGHT = 160;
const HOUR = 3600000;
const id = useId();
const box = ref(null);
const width = ref(520);
let observer;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width) width.value = Math.round(entry.contentRect.width); });
  observer.observe(box.value);
});
onBeforeUnmount(() => observer?.disconnect());

const x = time => EDGE + (width.value - 2 * EDGE) * (time - props.night.start) / (props.night.end - props.night.start);
const y = altitude => BOTTOM - (BOTTOM - TOP) * Math.max(-10, altitude) / 90;
const stops = computed(() => props.night.times.map((time, index) => ({
  at: (time - props.night.start) / (props.night.end - props.night.start), color: skyColor(props.night.sun[index]) })));
const curve = body => props.night.bodies[body].altitude.map((altitude, index) =>
  `${index ? "L" : "M"}${x(props.night.times[index]).toFixed(1)} ${y(altitude).toFixed(1)}`).join("");
const clouds = computed(() => props.hours.map(hour => {
  const at = Date.parse(hour.time);
  const from = Math.max(props.night.start, at - HOUR / 2);
  const to = Math.min(props.night.end, at + HOUR / 2);
  return to > from && Number.isFinite(hour.cloud_cover_pct)
    ? { key: hour.time, x: x(from), width: Math.max(1, x(to) - x(from) - 2), opacity: .08 + .82 * hour.cloud_cover_pct / 100 } : null;
}).filter(Boolean));
const ticks = computed(() => {
  const every = width.value < 420 ? 3 : 2;
  const first = Math.ceil(props.night.start / HOUR);
  const rows = [];
  for (let hour = first; hour * HOUR <= props.night.end; hour += 1) {
    // 한국 시각으로 짝수 시(좁으면 3시간마다)에만 적는다.
    if ((hour + 9) % every === 0 && x(hour * HOUR) > 20 && x(hour * HOUR) < width.value - 20) rows.push({ x: x(hour * HOUR), text: clockOf(hour * HOUR) });
  }
  return rows;
});
const span = computed(() => {
  if (!props.window) return null;
  const from = Math.max(props.night.start, props.window.start);
  const to = Math.min(props.night.end, props.window.end);
  return to > from ? { x: x(from), width: x(to) - x(from) } : null;
});

const now = computed(() => Math.min(props.night.end, Math.max(props.night.start, props.modelValue)));
const target = computed(() => locate(props.night, props.targetId, now.value));
const moon = computed(() => locate(props.night, "moon", now.value));
const phase = computed(() => skyPhase(sunAt(props.night, now.value)).label);
const cloud = computed(() => weatherAt(props.hours, now.value)?.cloud_cover_pct);
const points = computed(() => props.score?.(now.value) ?? scoreAt(props.night, props.targetId, now.value, props.hours));
const name = computed(() => targetName(props.targetId));
const facts = computed(() => [
  phase.value,
  Number.isFinite(cloud.value) ? `구름 ${Math.round(cloud.value)}%` : "구름 예보 없음",
  props.targetId !== "moon" && (moon.value.altitude > 0 ? `달 고도 ${Math.round(moon.value.altitude)}°` : "달 없음"),
  `적합도 ${points.value}점`,
].filter(Boolean));
const spoken = computed(() => `${clockOf(now.value)}, ${name.value} ${pointingText(target.value)}, ${facts.value.join(", ")}`);
</script>

<template>
  <figure class="night-timeline">
    <figcaption aria-hidden="true">
      <strong>{{ clockOf(now) }}</strong>
      <span>{{ name }} {{ pointingText(target) }}</span>
      <small>{{ facts.join(" · ") }}</small>
    </figcaption>
    <div ref="box" class="plot">
      <svg :viewBox="`0 0 ${width} ${HEIGHT}`" :height="HEIGHT" aria-hidden="true">
        <defs>
          <linearGradient :id="id + 'sky'"><stop v-for="stop in stops" :key="stop.at" :offset="stop.at" :stop-color="stop.color" /></linearGradient>
          <clipPath :id="id + 'plot'"><rect :x="EDGE" :y="TOP" :width="width - 2 * EDGE" :height="BOTTOM - TOP" rx="4" /></clipPath>
        </defs>
        <rect v-for="item in clouds" :key="item.key" :x="item.x" :y="CLOUD_Y" :width="item.width" height="10" rx="2" fill="#dfe6f0" :opacity="item.opacity" />
        <g :clip-path="`url(#${id}plot)`">
          <rect :x="EDGE" :y="TOP" :width="width - 2 * EDGE" :height="BOTTOM - TOP" :fill="`url(#${id}sky)`" opacity=".72" />
          <rect v-if="span" :x="span.x" :y="TOP" :width="span.width" :height="BOTTOM - TOP" fill="#ffffff17" />
          <path class="grid" :d="`M${EDGE} ${y(30)}H${width - EDGE}M${EDGE} ${y(60)}H${width - EDGE}`" />
          <template v-if="targetId !== 'moon'"><path class="case" :d="curve('moon')" /><path class="moon" :d="curve('moon')" /></template>
          <path class="case" :d="curve(targetId)" /><path class="target" :d="curve(targetId)" />
          <rect v-if="span" :x="span.x" :y="BOTTOM - 4" :width="span.width" height="4" fill="#e07b3f" />
        </g>
        <g class="axis">
          <text :x="EDGE + 4" :y="y(30) - 3">30°</text><text :x="EDGE + 4" :y="y(60) - 3">60°</text>
          <text v-for="tick in ticks" :key="tick.x" :x="tick.x" :y="HEIGHT - 6" text-anchor="middle">{{ tick.text }}</text>
        </g>
        <path class="cursor" :d="`M${x(now)} 2V${BOTTOM}`" />
        <circle v-if="target.altitude > 0" class="dot" :cx="x(now)" :cy="y(target.altitude)" r="5" />
      </svg>
      <input type="range" :min="night.start" :max="night.end" :step="STEP_MINUTES * 60000" :value="now"
        aria-label="하늘을 볼 시각" :aria-valuetext="spoken" @input="emit('update:modelValue', Number($event.target.value))">
    </div>
    <ul class="legend">
      <li><i class="line target-key"></i>{{ name }} 고도</li>
      <li v-if="targetId !== 'moon'"><i class="line moon-key"></i>달 고도</li>
      <li v-if="clouds.length"><i class="cloud-key"></i>구름(밝을수록 많음)</li>
      <li v-if="span"><i class="window-key"></i>보기 좋은 시간</li>
    </ul>
  </figure>
</template>

<style scoped>
.night-timeline { margin: 0; min-width: 0; }
figcaption { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-height: 44px; font-size: 13px; color: #e7e9f0; }
figcaption strong { font-size: 18px; font-variant-numeric: tabular-nums; }
figcaption small { flex-basis: 100%; color: #a9afbc; font-size: 12px; font-variant-numeric: tabular-nums; }
.plot { position: relative; margin-top: 6px; }
svg { display: block; width: 100%; }
.grid { stroke: #ffffff1f; fill: none; }
.case, .target, .moon { fill: none; stroke-linejoin: round; }
.case { stroke: #0a0e1c; stroke-width: 5; stroke-opacity: .55; }
.target { stroke: #e07b3f; stroke-width: 2.5; }
.moon { stroke: #5b9fe6; stroke-width: 2; stroke-dasharray: 5 4; }
.axis text { fill: #a9afbc; font-size: 11px; font-variant-numeric: tabular-nums; }
.cursor { stroke: #fff; stroke-width: 1.5; }
.dot { fill: #e07b3f; stroke: #fff; stroke-width: 2; }
input { position: absolute; inset: 0; width: 100%; height: 138px; margin: 0; appearance: none; background: transparent; cursor: ew-resize; touch-action: pan-y; }
input::-webkit-slider-runnable-track { height: 138px; background: transparent; }
input::-webkit-slider-thumb { appearance: none; width: 24px; height: 138px; border: 0; background: radial-gradient(circle at 12px 131px, #fff 6px, transparent 6.5px); }
input::-moz-range-track { height: 138px; background: transparent; }
input::-moz-range-thumb { width: 24px; height: 138px; border: 0; border-radius: 0; background: radial-gradient(circle at 12px 131px, #fff 6px, transparent 6.5px); }
input:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; border-radius: 4px; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 4px 0 0; padding: 0 12px; list-style: none; color: #a9afbc; font-size: 12px; }
.legend li { display: flex; align-items: center; gap: 6px; }
.legend i { display: block; width: 16px; }
.line { border-top: 2.5px solid #e07b3f; }
.moon-key { border-top: 2px dashed #5b9fe6; }
.cloud-key { height: 8px; border-radius: 2px; background: linear-gradient(90deg, #dfe6f022, #dfe6f0); }
.window-key { height: 4px; background: #e07b3f; }
</style>
