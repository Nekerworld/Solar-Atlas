<script setup>
import { computed } from "vue";
import { domePoint, skyAt, skyColor } from "../planner/night";

// 한 시각의 하늘을 올려다본 작은 지도. 천구 엔진 없이 SVG로만 그린다.
const props = defineProps({
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  time: { type: Number, required: true },
  targetId: { type: String, default: "" },
  mini: Boolean,
});
const sky = computed(() => skyAt(props));
const starOpacity = computed(() => Math.min(1, Math.max(0, (-sky.value.sun - 3) / 11)));
const dots = points => points.map(point => `M${point.x.toFixed(3)} ${point.y.toFixed(3)}h0`).join("");
const lines = computed(() => sky.value.lines.map(([a, b]) => `M${a.x.toFixed(3)} ${a.y.toFixed(3)}L${b.x.toFixed(3)} ${b.y.toFixed(3)}`).join(""));
const bodies = computed(() => {
  const placed = [];
  for (const body of sky.value.bodies) {
    if (props.mini && body.id !== props.targetId && body.id !== "moon") continue;
    // 맨눈으로 보이지 않는 천체는 고른 천체일 때만 표시한다.
    if (["uranus", "neptune"].includes(body.id) && body.id !== props.targetId) continue;
    const point = domePoint(body);
    const crowded = placed.some(other => Math.abs(other.y - point.y) < .11 && Math.abs(other.x - point.x) < .4);
    placed.push({ ...body, ...point, labelY: crowded ? .15 : -.085 });
  }
  return placed;
});
const target = computed(() => sky.value.target ?? bodies.value.find(body => body.id === props.targetId));
const pickedLines = computed(() => (sky.value.target?.lines ?? []).map(([a, b]) => `M${a.x.toFixed(3)} ${a.y.toFixed(3)}L${b.x.toFixed(3)} ${b.y.toFixed(3)}`).join(""));
// 유성우의 복사점: 유성이 퍼져 나오는 것처럼 보이는 자리
const RADIANT = [0, 60, 120, 180, 240, 300].map(turn => turn * Math.PI / 180)
  .map(turn => `M${(.035 * Math.cos(turn)).toFixed(3)} ${(.035 * Math.sin(turn)).toFixed(3)}L${(.1 * Math.cos(turn)).toFixed(3)} ${(.1 * Math.sin(turn)).toFixed(3)}`).join("");
// 달의 밝은 쪽: 북반구에서 차오르는 달은 오른쪽이 밝다.
const moonPath = computed(() => {
  const { fraction, waxing } = sky.value.moon;
  const radius = .055;
  const right = waxing === (props.latitude >= 0);
  return { flip: right ? 1 : -1, radius,
    d: `M0 ${-radius}A${radius} ${radius} 0 0 1 0 ${radius}A${(radius * Math.abs(1 - 2 * fraction)).toFixed(4)} ${radius} 0 0 ${fraction < .5 ? 0 : 1} 0 ${-radius}Z` };
});
const label = computed(() => `하늘 지도. 떠 있는 천체: ${sky.value.bodies.map(body => body.name).join(", ") || "없음"}`);
</script>

<template>
  <svg class="sky-dome" :class="{ mini }" viewBox="-1.2 -1.2 2.4 2.4" role="img" :aria-label="label">
    <circle r="1" :fill="skyColor(sky.sun)" />
    <g v-if="!mini" class="grid"><circle r=".667" /><circle r=".333" /></g>
    <g :opacity="starOpacity">
      <path v-if="!mini" class="figure" :d="lines" />
      <path class="faint" :d="dots(sky.faint)" />
      <path class="bright" :d="dots(sky.bright)" />
      <template v-if="!mini">
        <text v-for="figure in sky.figures" :key="figure.name" class="figure-name" :x="figure.x" :y="figure.y + .08">{{ figure.name }}</text>
      </template>
    </g>
    <circle class="horizon" r="1" />
    <g v-if="sky.target">
      <path v-if="pickedLines" class="picked-figure" :d="pickedLines" />
      <path v-else class="picked-figure" :d="RADIANT" :transform="`translate(${sky.target.x} ${sky.target.y})`" />
      <text v-if="!mini" class="body-name picked" :x="sky.target.x" :y="sky.target.y + (pickedLines ? .03 : .19)">{{ sky.target.name }}</text>
    </g>
    <g v-for="body in bodies" :key="body.id" :transform="`translate(${body.x} ${body.y})`">
      <g v-if="body.id === 'moon'">
        <circle :r="moonPath.radius" fill="#39435a" />
        <path :d="moonPath.d" :transform="`scale(${moonPath.flip} 1)`" fill="#f4f1e4" />
      </g>
      <circle v-else r=".032" class="planet" />
      <circle v-if="body.id === targetId" r=".09" class="ring" />
      <text v-if="!mini" class="body-name" :class="{ picked: body.id === targetId }" :y="body.labelY">{{ body.name }}</text>
    </g>
    <g class="compass">
      <text y="-1.07">북</text><text x="-1.1" y=".035">동</text><text y="1.14">남</text><text x="1.1" y=".035">서</text>
    </g>
    <text v-if="targetId && !target && !mini" class="below" y=".9">고른 천체는 지평선 아래에 있어요</text>
  </svg>
</template>

<style scoped>
.sky-dome { display: block; width: 100%; height: auto; user-select: none; }
.sky-dome circle:first-child { transition: fill .15s; }
text { text-anchor: middle; font-size: .078px; fill: #e7e9f0; }
.grid circle { fill: none; stroke: #ffffff1c; stroke-width: .005; }
.horizon { fill: none; stroke: #8ba0bb; stroke-width: .012; }
.figure { fill: none; stroke: #9fb9dc; stroke-opacity: .45; stroke-width: .007; }
.faint, .bright { fill: none; stroke: #fff; stroke-linecap: round; }
.faint { stroke-width: .013; stroke-opacity: .6; }
.bright { stroke-width: .03; }
.figure-name { fill: #a9bbd4; font-size: .062px; }
.planet { fill: #ffe3b8; }
.picked-figure { fill: none; stroke: #e07b3f; stroke-width: .018; stroke-linecap: round; stroke-linejoin: round; }
.ring { fill: none; stroke: #e07b3f; stroke-width: .016; }
.body-name { paint-order: stroke; stroke: #0a0e1ccc; stroke-width: .022; stroke-linejoin: round; }
.body-name.picked { font-weight: 700; }
.compass text { fill: #b6c5d8; font-size: .09px; }
.mini .compass text { font-size: .16px; }
.mini .faint { stroke-width: .018; }
.mini :is(.ring, .picked-figure) { stroke-width: .035; }
.mini .planet { r: .05; }
@media (prefers-reduced-motion: reduce) { .sky-dome circle:first-child { transition: none; } }
</style>
