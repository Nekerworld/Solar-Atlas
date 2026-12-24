<script setup>
import { playSound } from "../data/sound";
import { computed, ref, watch } from "vue";
import { isSuperLowQuality, preferences } from "../data/preferences";
import { prepareMode } from "../data/modePreparation";
import { openChronicle, openGenesis, openOdyssey, openSandbox, viewMode } from "../data/viewMode";
import { openSurfacePlanetarium, showPlanner, showSolar, store, universeCatalog } from "../data/store";
import { surfaceObservers } from "../data/surfaceObservers";
import { SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import { catalogBodyTemplate } from "../data/sandbox/presets";
import { modeTransitionMs, reducedMotion } from "../scene/viewTransitions";

const surfaceTarget = computed(() => {
  if (viewMode.value !== "solar" || store.universe.spaceId !== SOLAR_SYSTEM_ID) return null;
  const focusedBody = store.userSettings.focusedBody;
  return surfaceObservers.get(focusedBody?.toLowerCase()) ?? null;
});
const surfaceHint = computed(() => surfaceTarget.value ? `${surfaceTarget.value.label} 표면에서\n하늘을 관측하세요` : undefined);
const surfaceIconColor = computed(() => surfaceTarget.value
  ? `#${surfaceTarget.value.color.toString(16).padStart(6, "0")}` : undefined);

function openPlanetarium() {
  if (surfaceTarget.value) openSurfacePlanetarium(surfaceTarget.value.name);
  else openSurfacePlanetarium("Earth", null);
}

const modes = [
  { id: "solar", label: "Universe", description: "태양계부터 은하 저 너머까지\n광활한 우주를 탐험하세요", open: showSolar, icon: [
    "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z",
    "M2 15C-2 20 7 22 17 15S26 3 20 5l-1 2c4-1 2 3-4 7S3 19 4 16Z",
  ] },
  { id: "ground", label: "Planetarium", description: "언제 어디서든\n밤하늘을 관측하세요", open: openPlanetarium, icon: [
    "m2 11 5-3 2.3 4-5 3L2 11Zm5.7-4.2L18 1l3.5 6.1-10.3 5.8-3.5-6.1Z",
    "M12 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-1 3h2v2l5.2 4.7-1.4 1.5L13 19.7V23h-2v-3.3l-3.8 3.5-1.4-1.5L11 17v-2Z",
  ] },
  { id: "planner", label: "Planner", description: "별을 만날 시간과\n장소를 계획하세요", open: showPlanner, icon: [
    "M7 2h2v2h6V2h2v2h2.5A1.5 1.5 0 0 1 21 5.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20.5v-15A1.5 1.5 0 0 1 4.5 4H7V2ZM5 10v10h14V10H5Zm2 2h4v4H7v-4Z",
  ] },
  { id: "odyssey", label: "Odyssey", description: "우주선을 타고\n별들 사이를 항해하세요", open: openOdyssey, icon: [
    "M12 1.5c3.4 2.2 5.2 5.6 5.2 9.6 0 1.6-.3 3.1-.8 4.5H7.6c-.5-1.4-.8-2.9-.8-4.5 0-4 1.8-7.4 5.2-9.6Zm0 5.2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
    "M6.6 14.6 3.5 17.7c-.3.3-.4.7-.2 1.1l1 1.9 4-4-1.7-2.1Zm10.8 0 3.1 3.1c.3.3.4.7.2 1.1l-1 1.9-4-4 1.7-2.1ZM9.3 17.5h5.4L12 22.9l-2.7-5.4Z",
  ] },
  { id: "genesis", label: "Genesis", description: "우주의 탄생부터 종말까지\n장대한 여정을 따라가세요", open: openGenesis, icon: [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 7a6 6 0 0 1 6.5-1.1 8 8 0 0 0-7.8 7.8A6 6 0 0 1 8 7Z",
  ] },
  { id: "sandbox", label: "Sandbox", description: "나만의 우주를 창조하고\n가능성을 탐구하세요", open: () => {
    const selection = universeCatalog.get(store.universe.selectedId);
    const target = selection?.id === "system:sol" ? universeCatalog.get(`sol:${store.userSettings.focusedBody}`) : selection;
    openSandbox(viewMode.value === "solar" ? catalogBodyTemplate(target) : null);
  }, icon: [
    "M2 12h20l-2 10H4Zm2.5 2 1.2 6h12.6l1.2-6ZM7 19l2.5-2 2.5 1 2.5-1 3.5 2Z",
    "m15.2 2.5 3 2.5-2.2 2.7-1-.8-3.1 3.8 1.4 1.1-1.9 2.4-3.2.3-.3-3.2 1.9-2.4 1 .8 3.1-3.8-1-.8Zm.2 1.8-.9 1.1 1 .8.9-1.1Z",
  ] },
  { id: "chronicle", label: "Chronicle", description: "지구를 떠난 인류의\n꿈과 도전을 돌아보세요", open: openChronicle, icon: [
    "M3 3h6c1.9 0 2.8.7 3 1 .2-.3 1.1-1 3-1h6v16h-6c-1.7 0-2.6.7-3 1.5-.4-.8-1.3-1.5-3-1.5H3Zm2 2v12h4c.8 0 1.5.1 2 .4V5.9C10.7 5.4 10 5 9 5Zm8 .9v11.5c.5-.3 1.2-.4 2-.4h4V5h-4c-1 0-1.7.4-2 .9Z",
  ] },
];

const center = [50, 50];
const sectorCount = modes.length - 1;
const sectorStep = 360 / sectorCount;
function wheelPoint(angle, radius) {
  const radians = angle * Math.PI / 180;
  return [50 + Math.sin(radians) * radius, 50 - Math.cos(radians) * radius];
}
const outer = Array.from({ length: sectorCount }, (_, i) => wheelPoint(i * sectorStep, 35));
const dividerAngles = outer.map((_, i) => (i - 0.5) * sectorStep);
const sectors = outer.map((_, i) => {
  const angle = i * sectorStep;
  const edge = [wheelPoint(angle - sectorStep / 2, 80), wheelPoint(angle + sectorStep / 2, 80)];
  return `polygon(50% 50%, ${edge.map(([x, y]) => `${x}% ${y}%`).join(", ")})`;
});
const wheel = ref();
const wheelModes = ref(modes.filter(({ id }) => id !== viewMode.value));
const swapMs = ref(0);
let switchAfter = 0;

function moveIcon(id, start, end, duration) {
  const icon = wheel.value?.querySelector(`[data-mode-icon="${id}"]`);
  if (!icon) return;
  for (const animation of icon.getAnimations()) {
    if (animation.id === "mode-position") animation.cancel();
  }
  const [x, y] = start;
  const [nextX, nextY] = end;
  // Opposite arcs keep the two icons apart while they trade places.
  const motion = icon.animate([
    { left: `${x}%`, top: `${y}%` },
    { left: `${(x + nextX) / 2 - (nextY - y) / 3}%`, top: `${(y + nextY) / 2 + (nextX - x) / 3}%` },
    { left: `${nextX}%`, top: `${nextY}%` },
  ], { duration, easing: "ease-in-out" });
  motion.id = "mode-position";
}

watch(viewMode, (next, previous) => {
  const index = wheelModes.value.findIndex(({ id }) => id === next);
  if (index === -1) return;
  const duration = modeTransitionMs(previous, next);
  switchAfter = performance.now() + duration + (duration ? 50 : 0);
  swapMs.value = reducedMotion() ? 0 : duration;
  if (swapMs.value) {
    moveIcon(previous, center, outer[index], swapMs.value);
    moveIcon(next, outer[index], center, swapMs.value);
  }
  wheelModes.value[index] = modes.find(({ id }) => id === previous);
}, { flush: "sync" });

const hoveredMode = ref(null);
const shownMode = computed(() => modes.find(({ id }) => id === hoveredMode.value));

function showHoveredMode(event, id) {
  if (event.pointerType === "touch") return;
  hoveredMode.value = id;
  // 초저사양에서는 사용자가 모드 휠에 포인터를 올리는 순간 해당 모드 코드 청크를 미리 받아 둔다(일괄 백그라운드 로딩 대체).
  if (isSuperLowQuality() && id !== "solar" && id !== "ground") void prepareMode(id);
}

function hideHoveredMode(id) {
  if (hoveredMode.value !== id) return;
  hoveredMode.value = null;
}
watch(viewMode, () => { hoveredMode.value = null; });
watch(hoveredMode, (id) => { if (id) playSound("modeHover"); });
const iconPositions = computed(() => Object.fromEntries([
  [viewMode.value, center],
  ...wheelModes.value.map(({ id }, index) => [id, outer[index]]),
]));

function switchMode(mode) {
  if (performance.now() < switchAfter) return;
  mode.open();
}
</script>

<template>
  <nav ref="wheel" class="mode-switch" :class="{ 'reduce-motion': preferences.reduceMotion }" aria-label="모드 전환" :style="{ '--swap-duration': swapMs + 'ms' }">
    <Transition name="mode-name-fade">
      <div v-if="shownMode" :key="shownMode.id"
        class="mode-switch-name" aria-hidden="true">
        <span>{{ shownMode.label }}</span>
        <small>{{ (shownMode.id === 'ground' && surfaceHint) || shownMode.description }}</small>
      </div>
    </Transition>
    <div class="mode-switch-wheel">
      <span v-for="angle in dividerAngles" :key="angle" class="sector-divider"
        :style="{ transform: `rotate(${angle}deg)` }" aria-hidden="true" />
      <button
        v-for="(mode, index) in wheelModes"
        :key="mode.id"
        type="button"
        class="sector"
        :class="'sector-' + index"
        :style="{ clipPath: sectors[index] }"
        :aria-label="mode.label"
        :aria-description="mode.id === 'ground' ? surfaceHint : undefined"
        @pointerenter="showHoveredMode($event, mode.id)"
        @pointerleave="hideHoveredMode(mode.id)"
        @click="switchMode(mode)"
      />
      <span
        v-for="mode in modes"
        :key="mode.id"
        class="mode-icon"
        :class="{ 'current-mode': viewMode === mode.id }"
        :aria-current="viewMode === mode.id ? 'page' : undefined"
        :aria-label="viewMode === mode.id ? mode.label : undefined"
        :aria-hidden="viewMode !== mode.id ? 'true' : undefined"
        :data-mode-icon="mode.id"
        @pointerenter="viewMode === mode.id && showHoveredMode($event, mode.id)"
        @pointerleave="hideHoveredMode(mode.id)"
        :data-slot="wheelModes.findIndex(({ id }) => id === mode.id)"
        :style="{ left: iconPositions[mode.id][0] + '%', top: iconPositions[mode.id][1] + '%' }"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"
          :class="{ 'surface-tinted': mode.id === 'ground' && surfaceIconColor }"
          :style="mode.id === 'ground' && surfaceIconColor ? { '--surface-icon-color': surfaceIconColor } : undefined">
          <g class="preview-effects">
            <template v-if="mode.id === 'solar'">
              <ellipse class="orbit-trail" cx="12" cy="12" rx="13" ry="5" transform="rotate(-33 12 12)" />
              <circle class="orbit-moon" cx="12" cy="12" r="1.8" />
            </template>
            <path v-else-if="mode.id === 'ground'" class="target-star" d="M22 0l1 2.5L25.5 3.5 23 4.5 22 7 21 4.5 18.5 3.5 21 2.5Z" />
            <path v-else-if="mode.id === 'odyssey'" class="flight-stars" d="M1 4h2M2 3v2m17-2h4m-2-2v4m-20 14h3m-1.5-1.5v3" />
          </g>
          <g class="preview-symbol">
            <g class="icon-body">
              <path v-for="path in mode.icon" :key="path" :d="path" />
              <path v-if="mode.id === 'planner'" class="calendar-page" d="M5 10h14v10H5z" />
              <path v-if="mode.id === 'planner'" class="calendar-check" d="m12 16 2 2 3-4" />
              <path v-if="mode.id === 'odyssey'" class="rocket-trail" d="M12 21v8m-3-7v4m6-4v4" />
            </g>
          </g>
          <g class="preview-scene">
            <g v-if="mode.id === 'solar'">
              <circle cx="12" cy="12" r="2.8" />
              <circle class="scene-line" cx="12" cy="12" r="6" />
              <circle class="scene-line scene-trace" cx="12" cy="12" r="10" pathLength="1" />
              <g class="scene-orbit">
                <circle cx="18" cy="12" r="1.55" />
                <circle cx="12" cy="2" r="1.2" />
              </g>
            </g>
            <g v-else-if="mode.id === 'ground'">
              <path class="scene-line scene-trace" pathLength="1" d="m3 17 5-10 6 5 6-8m-6 8 5 6" />
              <circle cx="3" cy="17" r="1.35" />
              <circle cx="8" cy="7" r="1.6" />
              <circle cx="14" cy="12" r="1.4" />
              <circle cx="20" cy="4" r="1.5" />
              <circle cx="19" cy="18" r="1.2" />
            </g>
            <g v-else-if="mode.id === 'planner'">
              <rect class="scene-line" x="3" y="4" width="18" height="16" rx="2" />
              <path class="scene-line" d="M3 9h18m-12 0v11m6-11v11M3 14.5h18" />
              <rect class="scene-date" x="15.8" y="15.3" width="4.4" height="3.9" rx=".6" />
            </g>
            <g v-else-if="mode.id === 'odyssey'">
              <path class="scene-line scene-trace" pathLength="1" d="M2 20Q10 18 16 8" />
              <path class="scene-line" d="M17 3v10m-5-5h10" />
              <circle class="scene-line" cx="17" cy="8" r="4" />
              <path class="scene-ship" d="m13 14-3.5 6-.5-2.2-2.2-.5Z" />
            </g>
          </g>
          <g v-if="mode.id === 'genesis'" class="mode-story">
            <g class="story-part giant-star">
              <circle cx="12" cy="12" r="8"/>
              <path class="star-surface" d="M6 10q4 2 7-2t5 1M6 14q4 3 9-1"/>
            </g>
            <circle class="story-part supernova-ring" cx="12" cy="12" r="8"/>
            <circle class="story-part supernova-ring secondary-shock" cx="12" cy="12" r="6"/>
            <path class="story-part supernova-rays" d="M12 1v4m0 14v4M1 12h4m14 0h4M4.2 4.2 7 7m10 10 2.8 2.8m0-15.6L17 7M7 17l-2.8 2.8"/>
            <g class="story-part black-hole">
              <g transform="rotate(-25 12 12)">
                <ellipse cx="12" cy="12" rx="10" ry="3.4"/>
                <circle class="accretion-knot" cx="12" cy="12" r="1.35"/>
              </g>
              <path d="M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Zm0 1.4a4.1 4.1 0 1 1 0 8.2 4.1 4.1 0 0 1 0-8.2Z"/>
            </g>
          </g>
          <g v-else-if="mode.id === 'sandbox'" class="mode-story">
            <path class="story-part sand-trails" pathLength="1"
              d="M12 14Q2 13 3 8T10 4Q19 3 18 9T9 19M7 16Q15 22 20 16T21 7Q19 1 13 4T5 13M18 16Q23 12 17 9T8 8Q5 10 11 14T21 20"/>
            <circle class="story-part sand-point sand-a" cx="12" cy="14" r="1.7"/>
            <circle class="story-part sand-point sand-b" cx="7" cy="16" r="1.4"/>
            <circle class="story-part sand-point sand-c" cx="18" cy="16" r="1.15"/>
          </g>
          <g v-else-if="mode.id === 'chronicle'" class="mode-story">
            <path class="story-part launch-line" pathLength="1" d="M12 24V0"/>
            <path class="story-part rocket-exhaust" d="M10 20v3m2-3v6m2-6v3"/>
            <g class="story-part goddard">
              <path d="M11 7h2v9h-2zM8 17h8v1H8z"/>
              <path class="rocket-support" d="m9 17 3-9 3 9m-5-4h4"/>
            </g>
            <g class="story-part saturn">
              <path d="m12 2 2 4v4l1 2v5H9v-5l1-2V6Z"/>
              <path class="saturn-stage" d="M9 17h6v4H9zm0 2-1 2h1m6-2 1 2h-1"/>
            </g>
            <g class="story-part falcon">
              <path d="m12 2 2 4v14h-4V6Z"/>
              <path class="booster booster-left" d="m7 6 1.5 3v11h-3V9Z"/>
              <path class="booster booster-right" d="m17 6 1.5 3v11h-3V9Z"/>
            </g>
          </g>
        </svg>
      </span>
    </div>
  </nav>
</template>

<style scoped>
:global(:root) {
  --mode-switch-size: clamp(112px, 6.7vw, 176px);
  --mode-switch-edge: max(32px, env(safe-area-inset-left), env(safe-area-inset-bottom) + 18px);
  --mode-switch-scale: 1.4;
  --mode-switch-reserve: calc(var(--mode-switch-size) * (var(--mode-switch-scale) - 1) / 2);
  --mode-switch-name-gap: 8px;
  --mode-switch-name-line: 15.6px;
  --mode-switch-description-gap: 3px;
  --mode-switch-description-line: 13.5px;
  --mode-switch-caption-top: calc(var(--mode-switch-edge) +
    (var(--mode-switch-size) + var(--mode-switch-name-gap) + var(--mode-switch-name-line) +
      var(--mode-switch-description-gap) + 2 * var(--mode-switch-description-line)) * var(--mode-switch-scale));
}

.mode-switch {
  --wheel-outline: 1px solid #ffffff38;
  --wheel-center-size: 33%;
  position: fixed;
  z-index: 310;
  left: calc(var(--mode-switch-edge) + var(--mode-switch-reserve));
  bottom: calc(var(--mode-switch-edge) + var(--mode-switch-reserve));
  width: var(--mode-switch-size);
  aspect-ratio: 1;
  border: var(--wheel-outline);
  border-radius: 50%;
  background: transparent;
  transform-origin: center;
  transition: transform 220ms ease-in-out;
}

.mode-switch-name {
  position: absolute;
  left: 50%;
  bottom: calc(100% + var(--mode-switch-name-gap));
  transform: translateX(-50%);
  color: #f1f4fa;
  font: 600 13px/var(--mode-switch-name-line) system-ui, sans-serif;
  width: 146px;
  text-align: center;
  text-shadow: 0 1px 4px #000;
  pointer-events: none;
}

.mode-switch-name small {
  display: block;
  margin-top: var(--mode-switch-description-gap);
  color: #c3ccdb;
  font: 400 10px/var(--mode-switch-description-line) system-ui, sans-serif;
  white-space: pre-line;
  word-break: keep-all;
}

.mode-name-fade-enter-active, .mode-name-fade-leave-active { transition: opacity 200ms ease-in-out; }
.mode-name-fade-enter-from, .mode-name-fade-leave-to { opacity: 0; }
.reduce-motion :is(.mode-name-fade-enter-active, .mode-name-fade-leave-active) { transition: none; }

.mode-switch-wheel {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  overflow: hidden;
}

@media (hover: hover) and (pointer: fine) {
  .mode-switch:not(.reduce-motion):hover { transform: scale(var(--mode-switch-scale)); }
}

@media (prefers-reduced-motion: reduce) {
  .mode-switch, .mode-name-fade-enter-active, .mode-name-fade-leave-active { transition: none; }
  .mode-switch:not(.reduce-motion):hover { transform: none; }
}

.sector-divider {
  position: absolute;
  inset: 0 auto 0 50%;
  pointer-events: none;
}
.sector-divider::before {
  content: "";
  position: absolute;
  top: 0;
  height: calc((100% - var(--wheel-center-size)) / 2);
  border-inline-start: var(--wheel-outline);
  transform: translateX(-50%);
}

.sector {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.mode-icon {
  --story-disabled: none;
  position: absolute;
  width: 14%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  color: #a2a5ae;
  background: transparent;
  pointer-events: none;
  transition-property: width, color, background-color;
  transition-duration: var(--swap-duration);
  transition-timing-function: ease-in-out;
}

.mode-icon svg {
  display: block;
  width: 100%;
  fill: currentColor;
  fill-rule: evenodd;
  transition: width var(--swap-duration) ease-in-out, color var(--icon-color-duration, 0ms) ease-in-out, filter var(--icon-color-duration, 0ms) ease-in-out;
}

.mode-icon svg.surface-tinted {
  color: color-mix(in srgb, var(--surface-icon-color), white 22%);
  filter: drop-shadow(0 0 1px #080c14) drop-shadow(0 0 1px #080c14);
}
.current-mode {
  width: var(--wheel-center-size);
  z-index: 1;
  pointer-events: auto;
  color: #111318;
  background: #fff;
}

.current-mode svg { width: 60%; }

.sector-0:is(:hover, :focus-visible) ~ .mode-icon:not(.current-mode)[data-slot="0"],
.sector-1:is(:hover, :focus-visible) ~ .mode-icon:not(.current-mode)[data-slot="1"],
.sector-2:is(:hover, :focus-visible) ~ .mode-icon:not(.current-mode)[data-slot="2"],
.sector-3:is(:hover, :focus-visible) ~ .mode-icon:not(.current-mode)[data-slot="3"],
.sector-4:is(:hover, :focus-visible) ~ .mode-icon:not(.current-mode)[data-slot="4"],
.sector-5:is(:hover, :focus-visible) ~ .mode-icon:not(.current-mode)[data-slot="5"] {
  color: #fff;
}

.current-mode:hover,
.sector-0:is(:hover, :focus-visible) ~ .mode-icon[data-slot="0"],
.sector-1:is(:hover, :focus-visible) ~ .mode-icon[data-slot="1"],
.sector-2:is(:hover, :focus-visible) ~ .mode-icon[data-slot="2"],
.sector-3:is(:hover, :focus-visible) ~ .mode-icon[data-slot="3"],
.sector-4:is(:hover, :focus-visible) ~ .mode-icon[data-slot="4"],
.sector-5:is(:hover, :focus-visible) ~ .mode-icon[data-slot="5"] {
  --preview: var(--mode-preview);
  --effects-opacity: 1;
  --scene-reveal: mode-switch-scene-reveal;
  --symbol-return: var(--symbol-animation, mode-switch-symbol-return);
  /* Start a new CSS animation on hover, even after the wheel has been idle. */
  --story-disabled: initial;
  --story-fill: both;
  --story-duration: 5400ms;
  --scene-trace: mode-switch-scene-trace;
  --scene-orbit: mode-switch-scene-orbit;
  --scene-date: mode-switch-scene-date;
  --scene-ship: mode-switch-scene-ship;
  --orbit-trail: mode-switch-preview-trail;
  --star-flare: mode-switch-target-flare;
  --star-drift: mode-switch-stars-pass;
  --thrust: mode-switch-preview-trail;
  --check: mode-switch-reveal-check;
}

.mode-icon svg { overflow: visible; }
.preview-effects, .calendar-page, .calendar-check, .rocket-trail { opacity: 0; }
.preview-effects { opacity: var(--effects-opacity, 0); transition: opacity 180ms ease-out; }
.icon-body, .orbit-moon, .calendar-page {
  transform-box: view-box;
  transform-origin: 12px 12px;
}
.mode-icon[data-mode-icon="solar"] { --mode-preview: mode-switch-solar-orbit; --preview-duration: 5800ms; }
.mode-icon[data-mode-icon="ground"] { --mode-preview: mode-switch-telescope-scan; --preview-duration: 6200ms; --icon-color-duration: 1s; }
.mode-icon[data-mode-icon="planner"] { --mode-preview: mode-switch-page-turn; --preview-duration: 5600ms; }
.mode-icon[data-mode-icon="odyssey"] { --mode-preview: mode-switch-rocket-flight; --preview-duration: 6000ms; }
.orbit-moon, .mode-icon[data-mode-icon="odyssey"] .icon-body,
.mode-icon[data-mode-icon="ground"] .icon-body > path:first-child, .calendar-page {
  animation: var(--preview, none) var(--preview-duration) ease-in-out both;
}
.mode-icon[data-mode-icon="ground"] .icon-body > path:first-child {
  transform-box: view-box;
  transform-origin: 12px 13px;
}
.orbit-trail, .flight-stars, .rocket-trail, .calendar-check {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.25;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.orbit-trail, .target-star, .flight-stars, .rocket-trail, .calendar-check {
  opacity: 0;
  animation: none var(--preview-duration) ease-out both;
}
.mode-icon { --orbit-trail: none; --star-flare: none; --star-drift: none; --thrust: none; --check: none; }
.orbit-trail { animation-name: var(--orbit-trail); }
.target-star { animation-name: var(--star-flare); }
.flight-stars { animation-name: var(--star-drift); }
.rocket-trail { animation-name: var(--thrust); }
.calendar-check { animation-name: var(--check); transition: opacity 180ms ease-out; }

.mode-icon:is([data-mode-icon="genesis"], [data-mode-icon="sandbox"], [data-mode-icon="chronicle"]) {
  --preview-duration: 5400ms;
  --symbol-animation: mode-switch-story-symbol;
}
.mode-story {
  transform: scale(1.2);
  transform-origin: 12px 12px;
  animation: var(--story-disabled, mode-switch-story-end) var(--story-duration, 0s) ease-in-out var(--story-fill, none);
}
.mode-icon[data-mode-icon="sandbox"] { --symbol-animation: mode-switch-sandbox-box; }
.story-part {
  opacity: 0;
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: var(--story-disabled, var(--story-name)) var(--story-duration, 0s) ease-in-out var(--story-fill, none);
}
.giant-star { --story-name: mode-switch-giant; fill: #ffad70; }
.supernova-ring { --story-name: mode-switch-supernova-ring; fill: none; stroke: #ffc395; stroke-width: 1.5; }
.secondary-shock { --story-name: mode-switch-secondary-shock; }
.star-surface { fill: none; stroke: #803e24; stroke-width: 1; }
.supernova-rays { --story-name: mode-switch-supernova-rays; fill: none; stroke: #fff3df; stroke-width: 1.25; }
.black-hole { --story-name: mode-switch-black-hole; }
.black-hole ellipse, .sand-trails, .launch-line, .rocket-support { fill: none; stroke: currentColor; stroke-width: 1; }
.black-hole ellipse { stroke-width: 1.4; }
.accretion-knot { fill: #ffab70; animation: var(--story-disabled, mode-switch-accretion) var(--story-duration, 0s) linear var(--story-fill, none); }
.sand-trails { --story-name: mode-switch-sand-trails; stroke-dasharray: 1; }
.sand-a { --story-name: mode-switch-sand-a; }
.sand-b { --story-name: mode-switch-sand-b; }
.sand-c { --story-name: mode-switch-sand-c; }
.launch-line { --story-name: mode-switch-launch-line; stroke-dasharray: 1; }
.rocket-exhaust { --story-name: mode-switch-rocket-exhaust; fill: none; stroke: #ffab70; stroke-width: 1.2; stroke-linecap: round; }
.goddard { --story-name: mode-switch-goddard; }
.saturn { --story-name: mode-switch-saturn; }
.falcon { --story-name: mode-switch-falcon; }
.saturn-stage, .booster { animation-duration: var(--story-duration, 0s); animation-fill-mode: var(--story-fill, none); }
.saturn-stage { animation-name: var(--story-disabled, mode-switch-saturn-stage); }
.booster-left { animation-name: var(--story-disabled, mode-switch-booster-left); }
.booster-right { animation-name: var(--story-disabled, mode-switch-booster-right); }

.preview-symbol { animation: var(--symbol-return, none) var(--preview-duration) ease-in-out both; }
.preview-scene { opacity: 0; animation: var(--scene-reveal, none) var(--preview-duration) ease-in-out both; }
.scene-line { fill: none; stroke: currentColor; stroke-width: 1; stroke-linecap: round; opacity: .85; }
.scene-trace {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: var(--scene-trace, none) var(--preview-duration) ease-out both;
}
.scene-orbit { transform-origin: 12px 12px; animation: var(--scene-orbit, none) var(--preview-duration) linear both; }
.scene-date { opacity: 0; animation: var(--scene-date, none) var(--preview-duration) ease-in-out both; }
.scene-ship { animation: var(--scene-ship, none) var(--preview-duration) ease-out both; }

.reduce-motion .mode-icon svg *, .reduce-motion .mode-icon svg { animation: none !important; transition: none; }
@media (prefers-reduced-motion: reduce) {
  .mode-icon svg *, .mode-icon svg { animation: none !important; transition: none; }
}
</style>

<style>
@keyframes mode-switch-solar-orbit {
  0% { opacity: 0; transform: translate(-11px, 6px); }
  7% { opacity: 1; transform: translate(-11px, 6px); }
  19% { transform: translate(-7px, -5px); }
  31% { transform: translate(5px, -8px); }
  41%, 100% { opacity: 0; transform: translate(11px, -3px); }
}
@keyframes mode-switch-preview-trail {
  0%, 44%, 100% { opacity: 0; }
  15%, 31% { opacity: .65; }
}
@keyframes mode-switch-telescope-scan {
  0% { transform: rotate(0); }
  11%, 17% { transform: rotate(-34deg); }
  26% { transform: rotate(14deg); }
  35%, 87% { transform: rotate(-10deg); }
  100% { transform: rotate(0); }
}
@keyframes mode-switch-target-flare {
  0%, 31%, 47%, 100% { opacity: 0; }
  38% { opacity: 1; }
}
@keyframes mode-switch-page-turn {
  0% { opacity: 0; transform: none; }
  10% { opacity: .85; transform: none; }
  23%, 26% { opacity: 0; transform: translateY(-5px) scaleY(.08); }
  27% { opacity: 0; transform: none; }
  33% { opacity: .85; transform: none; }
  45%, 100% { opacity: 0; transform: translateY(-5px) scaleY(.08); }
}
@keyframes mode-switch-reveal-check {
  0%, 87% { opacity: 0; stroke-dasharray: 9; stroke-dashoffset: 9; }
  91% { opacity: 1; }
  100% { opacity: 1; stroke-dasharray: 9; stroke-dashoffset: 0; }
}
@keyframes mode-switch-rocket-flight {
  0% { transform: none; }
  9%, 17% { transform: translate(-2px, 3px) rotate(24deg); }
  28% { transform: translate(1px, -1px) rotate(30deg); }
  43% { transform: translate(4px, -6px) rotate(25deg); }
  64%, 100% { transform: none; }
}
@keyframes mode-switch-stars-pass {
  0%, 13%, 49%, 100% { opacity: 0; }
  23% { opacity: .9; transform: translate(4px, -5px); }
  41% { opacity: .45; transform: translate(-5px, 5px); }
}
@keyframes mode-switch-scene-reveal {
  0%, 39%, 94%, 100% { opacity: 0; }
  51%, 82% { opacity: 1; }
}
@keyframes mode-switch-symbol-return {
  0%, 39%, 94%, 100% { opacity: 1; }
  49%, 83% { opacity: 0; }
}
@keyframes mode-switch-scene-trace {
  0%, 47% { stroke-dashoffset: 1; }
  76%, 100% { stroke-dashoffset: 0; }
}
@keyframes mode-switch-scene-orbit {
  0%, 43% { transform: rotate(0); }
  90%, 100% { transform: rotate(235deg); }
}
@keyframes mode-switch-scene-date {
  0%, 56% { opacity: 0; }
  63% { opacity: .45; }
  74%, 100% { opacity: 1; }
}
@keyframes mode-switch-scene-ship {
  0%, 45% { transform: translate(-3px, 2px); }
  77%, 100% { transform: translate(6px, -9px); }
}
@keyframes mode-switch-story-end {
  0%, 92% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes mode-switch-story-symbol {
  0%, 8% { opacity: 1; }
  22%, 92% { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes mode-switch-giant {
  0%, 8% { opacity: 0; transform: scale(.72); }
  16% { opacity: 1; transform: scale(1); }
  27% { opacity: 1; transform: scale(1.38) rotate(18deg); }
  32% { opacity: 1; transform: scale(.72) rotate(-12deg); }
  36% { opacity: 1; transform: scale(.14); }
  39%, 100% { opacity: 0; transform: scale(.08); }
}
@keyframes mode-switch-supernova-ring {
  0%, 35% { opacity: 0; transform: scale(.14); }
  40% { opacity: 1; transform: scale(.46); }
  52% { opacity: .85; transform: scale(1.3); }
  65%, 100% { opacity: 0; transform: scale(1.87); }
}
@keyframes mode-switch-secondary-shock {
  0%, 41% { opacity: 0; transform: scale(.2); }
  48% { opacity: .8; transform: scale(.75); }
  68%, 100% { opacity: 0; transform: scale(2.04); }
}
@keyframes mode-switch-supernova-rays {
  0%, 35% { opacity: 0; transform: scale(.15) rotate(-20deg); }
  42% { opacity: 1; transform: scale(.8) rotate(3deg); }
  60%, 100% { opacity: 0; transform: scale(1.45) rotate(22deg); }
}
@keyframes mode-switch-black-hole {
  0%, 47% { opacity: 0; transform: scale(.3) rotate(-35deg); }
  58% { opacity: 1; transform: scale(.55) rotate(-15deg); }
  83%, 100% { opacity: 1; transform: scale(1); }
}
@keyframes mode-switch-accretion {
  0%, 57% { transform: translate(-10px, 0); }
  66% { transform: translate(0, -3.4px); }
  75% { transform: translate(10px, 0); }
  84% { transform: translate(0, 3.4px); }
  94%, 100% { transform: translate(-10px, 0); }
}
@keyframes mode-switch-sandbox-box {
  0%, 13% { opacity: 1; transform: none; }
  20% { opacity: .85; transform: translateY(3px); }
  30%, 92% { opacity: 0; transform: translateY(8px); }
  100% { opacity: 1; transform: none; }
}
@keyframes mode-switch-sand-a {
  0%, 9% { opacity: 0; transform: translateY(2px); }
  17% { opacity: 1; transform: none; }
  33% { transform: translate(-9px, -6px); }
  48% { transform: translate(-2px, -10px); }
  64% { transform: translate(6px, -5px); }
  85%, 100% { opacity: 1; transform: translate(-3px, 5px); }
}
@keyframes mode-switch-sand-b {
  0%, 10% { opacity: 0; transform: translateY(2px); }
  17% { opacity: 1; transform: none; }
  32% { transform: translate(13px, 0); }
  49% { transform: translate(14px, -9px); }
  64% { transform: translate(6px, -12px); }
  86%, 100% { opacity: 1; transform: translate(-2px, -3px); }
}
@keyframes mode-switch-sand-c {
  0%, 10% { opacity: 0; transform: translateY(2px); }
  17% { opacity: 1; transform: none; }
  35% { transform: translate(-1px, -7px); }
  55% { transform: translate(-10px, -8px); }
  68% { transform: translate(-7px, -2px); }
  86%, 100% { opacity: 1; transform: translate(3px, 4px); }
}
@keyframes mode-switch-sand-trails {
  0%, 20% { opacity: 0; stroke-dashoffset: 1; }
  30% { opacity: .7; }
  87%, 100% { opacity: .7; stroke-dashoffset: 0; }
}
@keyframes mode-switch-launch-line {
  0%, 7% { opacity: 0; stroke-dashoffset: 1; }
  17% { opacity: .65; }
  65% { opacity: .55; stroke-dashoffset: 0; }
  88%, 100% { opacity: 0; stroke-dashoffset: 0; }
}
@keyframes mode-switch-rocket-exhaust {
  0%, 9%, 28%, 36%, 58%, 66%, 90%, 100% { opacity: 0; transform: translateY(5px) scaleY(.45); }
  14%, 42%, 72% { opacity: .9; transform: translateY(3px) scaleY(1); }
  22%, 51%, 82% { opacity: .7; transform: translateY(-5px) scaleY(1.2); }
}
@keyframes mode-switch-goddard {
  0%, 6% { opacity: 0; transform: translateY(9px); }
  13% { opacity: 1; transform: translateY(7px); }
  26% { opacity: 1; transform: translateY(-7px); }
  34%, 100% { opacity: 0; transform: translateY(-16px); }
}
@keyframes mode-switch-saturn {
  0%, 28% { opacity: 0; transform: translateY(12px); }
  35% { opacity: 1; transform: translateY(8px); }
  51% { opacity: 1; transform: translateY(-4px); }
  62%, 100% { opacity: 0; transform: translateY(-14px); }
}
@keyframes mode-switch-saturn-stage {
  0%, 42% { transform: none; opacity: 1; }
  52% { transform: translate(-3px, 8px); opacity: 1; }
  62%, 100% { transform: translate(-5px, 17px); opacity: 0; }
}
@keyframes mode-switch-falcon {
  0%, 57% { opacity: 0; transform: translateY(12px); }
  65% { opacity: 1; transform: translateY(8px); }
  83%, 100% { opacity: 1; transform: none; }
}
@keyframes mode-switch-booster-left {
  0%, 74% { transform: none; }
  94%, 100% { transform: translate(-4px, 4px) rotate(-10deg); }
}
@keyframes mode-switch-booster-right {
  0%, 74% { transform: none; }
  94%, 100% { transform: translate(4px, 4px) rotate(10deg); }
}
</style>
