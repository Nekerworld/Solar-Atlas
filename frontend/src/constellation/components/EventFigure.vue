<script setup>
import { computed } from "vue";
import { hashUnit } from "../starMap";

// 천문 이벤트 그림: 유성우는 복사점에서 뻗는 유성, 일식·월식은 그 식의 모양. SVG 하나라 가볍다.
const props = defineProps({ event: { type: Object, required: true } });
const key = computed(() => props.event.key);
const shape = computed(() => ["total-solar", "annular-solar", "partial-solar", "total-lunar", "partial-lunar"].find(name => key.value.includes(name)) ?? "meteor");
const stars = computed(() => Array.from({ length: 34 }, (_, i) => ({ x: hashUnit(`x${i}-${key.value}`) * 320, y: hashUnit(`y${i}-${key.value}`) * 180, r: .4 + hashUnit(`r${i}-${key.value}`) * .9 })));
// 복사점은 이벤트마다 다른 자리, 유성은 복사점에서 멀수록 길다
const radiant = computed(() => ({ x: 90 + hashUnit(`rx-${key.value}`) * 140, y: 30 + hashUnit(`ry-${key.value}`) * 45 }));
const meteors = computed(() => Array.from({ length: 11 }, (_, i) => {
  const angle = (i + hashUnit(`a${i}-${key.value}`) * .7) / 11 * Math.PI * 2;
  const near = 18 + hashUnit(`n${i}-${key.value}`) * 60, length = 10 + near * .55;
  const at = d => [radiant.value.x + Math.cos(angle) * d, radiant.value.y + Math.sin(angle) * d];
  const [x1, y1] = at(near), [x2, y2] = at(near + length);
  return { x1, y1, x2, y2, w: .7 + near / 70 };
}));
const uid = computed(() => `ev-${key.value}`);
</script>

<template>
  <svg class="event-figure" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient :id="`${uid}-corona`"><stop offset=".34" stop-color="#fff" stop-opacity=".95" /><stop offset=".5" stop-color="#cfe0ff" stop-opacity=".32" /><stop offset="1" stop-color="#8fb0ff" stop-opacity="0" /></radialGradient>
      <radialGradient :id="`${uid}-red`" cx=".4" cy=".35"><stop offset="0" stop-color="#d9764a" /><stop offset="1" stop-color="#5a1c14" /></radialGradient>
      <radialGradient :id="`${uid}-moon`" cx=".4" cy=".35"><stop offset="0" stop-color="#f1ead9" /><stop offset="1" stop-color="#a59d8c" /></radialGradient>
      <clipPath :id="`${uid}-disc`"><circle cx="160" cy="90" r="42" /></clipPath>
      <linearGradient v-for="(m, i) in shape === 'meteor' ? meteors : []" :id="`${uid}-m${i}`" :key="i" gradientUnits="userSpaceOnUse" :x1="m.x1" :y1="m.y1" :x2="m.x2" :y2="m.y2"><stop offset="0" stop-color="#bcd2ff" stop-opacity="0" /><stop offset="1" stop-color="#fff" /></linearGradient>
    </defs>
    <circle v-for="(star, i) in stars" :key="i" :cx="star.x" :cy="star.y" :r="star.r" fill="#dfe8ff" opacity=".55" />
    <template v-if="shape === 'meteor'">
      <line v-for="(m, i) in meteors" :key="i" :x1="m.x1" :y1="m.y1" :x2="m.x2" :y2="m.y2" :stroke="`url(#${uid}-m${i})`" :stroke-width="m.w" stroke-linecap="round" />
    </template>
    <template v-else-if="shape === 'total-solar'">
      <circle cx="160" cy="90" r="120" :fill="`url(#${uid}-corona)`" /><circle cx="160" cy="90" r="41" fill="#020308" />
    </template>
    <template v-else-if="shape === 'annular-solar'">
      <circle cx="160" cy="90" r="110" :fill="`url(#${uid}-corona)`" opacity=".35" /><circle cx="160" cy="90" r="42" fill="#ffd27a" /><circle cx="160" cy="90" r="36.5" fill="#020308" />
    </template>
    <template v-else-if="shape === 'partial-solar'">
      <circle cx="160" cy="90" r="42" fill="#ffd27a" /><circle cx="186" cy="74" r="41" fill="#020308" />
    </template>
    <circle v-else-if="shape === 'total-lunar'" cx="160" cy="90" r="42" :fill="`url(#${uid}-red)`" />
    <template v-else>
      <circle cx="160" cy="90" r="42" :fill="`url(#${uid}-moon)`" />
      <circle cx="206" cy="56" r="74" fill="#3c1712" opacity=".88" :clip-path="`url(#${uid}-disc)`" />
    </template>
  </svg>
</template>

<style scoped>
.event-figure { display: block; width: 100%; height: 100%; background: linear-gradient(#070b18, #111a33); }
</style>
