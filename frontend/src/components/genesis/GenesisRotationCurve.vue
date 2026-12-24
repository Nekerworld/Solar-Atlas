<script setup>
// 회전 곡선 체험: 암흑물질의 양을 바꿔 모형 곡선을 관측점(평평한 곡선)에 맞춰 본다.
// 보이는 물질 = 지수 원반(축척 길이 rd), 암흑물질 = 중심이 부드러운 등온 헤일로. 단위는 임의(그림용).
import { computed, ref } from "vue";

const dm = ref(0);
const W = 240;
const H = 100;
const RD = 0.12;
const RC = 0.12;
const vis2 = r => (1 - (1 + r / RD) * Math.exp(-r / RD)) / r * 0.16;
const halo2 = r => 0.55 * (1 - RC / r * Math.atan(r / RC));
const v = (r, k) => Math.sqrt(vis2(r) + k * halo2(r));
const R = Array.from({ length: 60 }, (_, i) => 0.02 + i / 59 * 0.98);
const VMAX = Math.max(...R.map(r => v(r, 2))) * 1.05;
const x = r => 10 + r * (W - 20);
const y = val => H - 10 - val / VMAX * (H - 22);
const path = k => R.map((r, i) => `${i ? "L" : "M"}${x(r).toFixed(1)} ${y(v(r, k)).toFixed(1)}`).join(" ");
const model = computed(() => path(dm.value));
const visible = path(0);
// 관측점: 실제 은하처럼 바깥까지 평평한 곡선(암흑물질 양 1에 해당) + 약간의 흩어짐
const OBS = [0.08, 0.16, 0.26, 0.36, 0.48, 0.6, 0.72, 0.84, 0.96].map((r, i) => ({ cx: x(r), cy: y(v(r, 1) * (1 + 0.03 * Math.sin(i * 2.3))) }));
const fit = computed(() => {
  const err = Math.abs(dm.value - 1);
  return err < 0.15 ? "관측과 맞습니다!" : dm.value < 1 ? "바깥 별이 너무 느립니다. 질량이 모자랍니다" : "바깥 별이 너무 빠릅니다";
});
const ratio = computed(() => {
  // 반지름 1 안의 암흑물질 : 보이는 물질 질량비(v² r 에 비례)
  const r = 1;
  return (dm.value * halo2(r)) / vis2(r);
});
</script>

<template>
  <div class="rc">
    <svg :viewBox="`0 0 ${W} ${H + 12}`" class="rc-svg" aria-hidden="true">
      <path :d="visible" class="rc-vis" />
      <path :d="model" class="rc-model" />
      <circle v-for="(o, i) in OBS" :key="i" :cx="o.cx" :cy="o.cy" r="2.6" class="rc-obs" />
      <text x="10" :y="H + 9">중심</text>
      <text :x="W - 10" :y="H + 9" text-anchor="end">바깥 →</text>
      <text x="12" y="10">공전 속도 ↑</text>
    </svg>
    <label class="rc-field">
      <span>암흑물질의 양 <output>보이는 물질의 {{ ratio.toFixed(1) }}배</output></span>
      <input v-model.number="dm" type="range" min="0" max="2" step="0.01" aria-label="암흑물질의 양">
    </label>
    <p class="rc-fit" :class="{ ok: Math.abs(dm - 1) < 0.15 }">{{ fit }}</p>
    <p class="rc-note">실제 은하의 회전은 보이는 물질보다 몇 배 많은 암흑물질이 있어야 설명됩니다. (점: 관측값, 주황색 선: 모형, 점선: 보이는 물질만 있을 때)</p>
  </div>
</template>

<style scoped>
.rc { display: grid; gap: 8px; }
.rc-svg { width: 100%; height: 112px; }
.rc-svg text { font-size: 9.5px; fill: #8d949f; }
.rc-vis { fill: none; stroke: #9fc4ff; stroke-width: 1.3; stroke-dasharray: 4 3; }
.rc-model { fill: none; stroke: #fd7e14; stroke-width: 2; }
.rc-obs { fill: #f0f1f4; }
.rc-field { display: grid; gap: 6px; font-size: 12px; color: #c1c6cf; }
.rc-field > span { display: flex; justify-content: space-between; }
.rc-field output { color: #ffc38f; }
.rc-field input { width: 100%; accent-color: #fd7e14; }
.rc-fit { margin: 0; font-size: 12px; color: #ffb2a8; }
.rc-fit.ok { color: #5bd08a; }
.rc-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
</style>
