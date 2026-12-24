<script setup>
import { computed } from "vue";
import { store, universeCatalog } from "../data/store";
import { formatObservationDistance, NEARBY_SPACE_ID } from "../data/universeCatalog";
import { canExploreStellarSystem } from "../scene/stellarSystemLayer";
import { interstellarZoomDistance, interstellarZoomPosition, zoomPosition, zoomDistance } from "../scene/zoomScale";
import { COSMIC_MAX_MPC, COSMIC_MIN_MPC } from "../scene/cosmicLayer";
const nearby = computed(() => store.universe.spaceId === NEARBY_SPACE_ID);
const canEnterStellar = computed(() => canExploreStellarSystem(universeCatalog.get(store.universe.selectedId)));
const zoomDisabled = computed(() => store.universe.transitioning || (!nearby.value && store.appSettings.focusingBody));
const stellar = computed(() => Boolean(store.universe.stellarSystemId));
// 관측 가능한 우주 단계(국부 은하군 너머): 거리 단위가 Mpc인 별도 줌 단계
const cosmic = computed(() => nearby.value && store.universe.interstellarLevel === "universe");
const cosmicAt = mpc => zoomPosition(mpc, COSMIC_MIN_MPC, COSMIC_MAX_MPC);
const position = computed(() => {
  const { cameraDistance, zoomMinDistance, zoomMaxDistance } = store.appSettings;
  if (cosmic.value) return cosmicAt(cameraDistance);
  return nearby.value && !stellar.value ? interstellarZoomPosition(cameraDistance, zoomMinDistance)
    : zoomPosition(cameraDistance, zoomMinDistance, zoomMaxDistance);
});
// Four evenly spaced logarithmic landmarks, not visibility/category toggles.
const solarStops = [
  { position:0, label:"근접 관찰", icon:"artifact" },
  { position:1/3, label:"위성 관찰 범위", icon:"moon" },
  { position:2/3, label:"행성계 관찰 범위", icon:"planet" },
  { position:1, label:"태양계 최대 축소 · 성간우주로 이동", icon:"sun" },
];
const stops = computed(() => cosmic.value ? [
  { position: 0, label: "국부은하군으로 복귀", icon: "group" },
  { position: cosmicAt(12), label: "근방 은하 (처녀자리 은하단까지)", icon: "galaxy" },
  { position: cosmicAt(250), label: "초은하단 (라니아케아·섀플리)", icon: "cluster" },
  { position: cosmicAt(3000), label: "우주 거대 구조", icon: "web" },
  { position: 1, label: "관측 가능한 우주 전체", icon: "universe" },
] : stellar.value ? [
  { position: 0, label: "항성 가까이", icon: "sun" },
  { position: 0.55, label: "항성계 시야", icon: "planet" },
  { position: 1, label: "성간우주로 복귀", icon: "stars" },
] : nearby.value ? [
  { position: 0, label: canEnterStellar.value ? "선택한 항성계로 진입" : "성간우주 최대 확대", icon: "sun" },
  { position: 1/4, label: "근방 항성계", icon: "stars" },
  { position: 2/4, label: "오리온자리–백조자리 팔", icon: "arm" },
  { position: 3/4, label: "우리은하 전체", icon: "galaxy" },
  { position: 1, label: "국부은하군 최대 축소 · 관측 가능한 우주로 이동", icon: "group" },
] : solarStops);
const paths = {
  cluster: ["M8 9a2 2 0 1 0 0 .1M15 7a1.6 1.6 0 1 0 0 .1M16 15a2.4 2.4 0 1 0 0 .1M9 17a1.4 1.4 0 1 0 0 .1M12 12a1 1 0 1 0 0 .1"],
  web: ["M4 6l6 4 7-5 3 7-6 6-8-2zM10 10l2 8M17 5l-5 13M4 6l2 10"],
  universe: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M7 9h.1M15 7h.1M16 14h.1M9 16h.1M12 11h.1"],
  group: ["M9 8a4 2-25 1 0 8 0a4 2-25 1 0-8 0M3 15a3 1.5-25 1 0 6 0a3 1.5-25 1 0-6 0M14 18a4 2-25 1 0 8 0a4 2-25 1 0-8 0"],
  arm: ["M3 18C6 8 12 4 21 4M5 21C9 12 14 8 22 8"],
  galaxy: ["M12 12c4-2 5 3 1 5-5 2-10-2-8-7 2-6 11-8 16-4M12 12c-4 2-5-3-1-5 5-2 10 2 8 7-2 6-11 8-16 4"],
  stars: ["m8 2 1.5 4.5L14 8l-4.5 1.5L8 14l-1.5-4.5L2 8l4.5-1.5Z","m17 11 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"],
  artifact:["m9 8 7 7-3 3-7-7z","m3 2 4 4-3 3-4-4z","m18 15 5 5-3 3-5-5z","m16 4 4-2-2 4-3 1-1 3-2-2 3-1z"],
  moon:["M20 15.1A8.5 8.5 0 0 1 8.9 4a8.5 8.5 0 1 0 11.1 11.1Z"],
  planet:["M17.9 9a6.5 6.5 0 0 0-12.1 4.7","M6.1 15a6.5 6.5 0 0 0 12.1-4.7","M3 15.8c-4.1-.3.4-4.7 7.4-7.3S24 5.8 21 9.4c-2.4 2.8-8.9 6-14.1 6.6-1.7.2-3 .1-3.9-.2Z"],
  sun:["M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1","M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z"],
};
function setZoom(value) {
  store.appSettings.zoomRequest = { position:value };
}
const distanceLabel = computed(() => store.userSettings.actualScale && !stellar.value
  ? `${formatObservationDistance(store.appSettings.cameraDistance * (cosmic.value ? 1e6 : 1), nearby.value ? "pc" : "km")}`
  : "관찰 거리");
function stopTitle(stop) {
  if (!store.userSettings.actualScale || stellar.value) return stop.label;
  if (cosmic.value) return `${stop.label} · ${formatObservationDistance(zoomDistance(stop.position, COSMIC_MIN_MPC, COSMIC_MAX_MPC) * 1e6, "pc", 1)}`;
  const distance = nearby.value ? interstellarZoomDistance(stop.position, store.appSettings.zoomMinDistance)
    : zoomDistance(stop.position, store.appSettings.zoomMinDistance, store.appSettings.zoomMaxDistance);
  return `${stop.label} · ${formatObservationDistance(distance, nearby.value ? "pc" : "km", 1)}`;
}
</script>

<template>
  <aside :key="cosmic ? 'cosmic' : stellar ? 'stellar' : nearby" class="zoom-control" :aria-label="cosmic ? '관측 가능한 우주 확대 및 축소' : nearby ? '성간우주 확대 및 축소' : '태양계 확대 및 축소'" @pointerdown.stop @click.stop @wheel.stop>
    <span class="zoom-caption" aria-hidden="true"></span>
    <div class="zoom-rail">
      <div class="zoom-ticks" aria-hidden="true"></div>
      <div class="zoom-track" aria-hidden="true"><span :style="{height:`${position*100}%`}"></span></div>
      <input type="range" class="zoom-input" min="0" max="1000" step="1"
        :value="Math.round(position*1000)" aria-label="관찰 거리: 위로 확대, 아래로 축소" aria-orientation="vertical"
        :title="distanceLabel" :aria-valuetext="`${Math.round((1-position)*100)}% 확대 · ${distanceLabel}`" :disabled="zoomDisabled"
        @input="setZoom(Number($event.target.value)/1000)" />
      <button v-for="stop in stops" :key="stop.icon" class="zoom-landmark"
        :style="{top:`${stop.position*100}%`}" :title="stopTitle(stop)" :aria-label="stopTitle(stop)"
        :disabled="zoomDisabled" @click="setZoom(stop.position)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path v-for="path in paths[stop.icon]" :key="path" :d="path" />
        </svg>
      </button>
    </div>
    <span class="zoom-direction" aria-hidden="true">−</span>
  </aside>
</template>
