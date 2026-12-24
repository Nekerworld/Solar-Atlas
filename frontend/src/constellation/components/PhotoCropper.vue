<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";

// 사진 자르기: 틀(비율)을 고르고, 끌어서 위치를, 슬라이더·휠로 확대를 맞춘다.
// 사진은 항상 틀을 빈틈없이 덮는다(빈 여백이 생기지 않게 위치와 확대를 제한한다).
const props = defineProps({
  src: { type: String, required: true },
  aspect: { type: Number, default: null }, // null이면 원본 비율
});

const frame = ref(null);
const natural = reactive({ width: 0, height: 0 });
const frameWidth = ref(0);
const zoom = ref(1);
const offset = reactive({ x: 0, y: 0 });
let image = null;

const ratio = computed(() => props.aspect ?? (natural.height ? natural.width / natural.height : 1));
const frameHeight = computed(() => frameWidth.value / ratio.value);
const scale = computed(() => natural.width
  ? Math.max(frameWidth.value / natural.width, frameHeight.value / natural.height) * zoom.value
  : 1);

function clamp() {
  const maxX = Math.max(0, (natural.width * scale.value - frameWidth.value) / 2);
  const maxY = Math.max(0, (natural.height * scale.value - frameHeight.value) / 2);
  offset.x = Math.min(maxX, Math.max(-maxX, offset.x));
  offset.y = Math.min(maxY, Math.max(-maxY, offset.y));
}
watch([zoom, () => props.aspect, frameWidth], clamp);
watch(() => props.aspect, () => { offset.x = 0; offset.y = 0; });

const imageStyle = computed(() => ({
  width: `${natural.width * scale.value}px`,
  height: `${natural.height * scale.value}px`,
  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
}));

function load() {
  image = new Image();
  image.onload = () => {
    natural.width = image.naturalWidth;
    natural.height = image.naturalHeight;
    zoom.value = 1;
    offset.x = offset.y = 0;
  };
  image.src = props.src;
}
watch(() => props.src, load);

let drag = null;
function down(event) {
  drag = { id: event.pointerId, x: event.clientX - offset.x, y: event.clientY - offset.y };
  frame.value.setPointerCapture(event.pointerId);
}
function move(event) {
  if (drag?.id !== event.pointerId) return;
  offset.x = event.clientX - drag.x;
  offset.y = event.clientY - drag.y;
  clamp();
}
function up(event) { if (drag?.id === event.pointerId) drag = null; }
function wheel(event) {
  zoom.value = Math.min(4, Math.max(1, zoom.value * (event.deltaY < 0 ? 1.08 : 1 / 1.08)));
}
function key(event) {
  const step = event.shiftKey ? 40 : 10;
  const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
  if (!moves[event.key]) return;
  event.preventDefault();
  offset.x += moves[event.key][0];
  offset.y += moves[event.key][1];
  clamp();
}

let observer;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { frameWidth.value = entry.contentRect.width; });
  observer.observe(frame.value.parentElement);
  frameWidth.value = frame.value.parentElement.clientWidth;
  load();
});
onBeforeUnmount(() => observer?.disconnect());

/** 지금 틀 안의 영역을 JPEG로 그린다. 긴 변은 maxSide 이하. canvas로 다시 그리므로 EXIF가 모두 빠진다. */
async function render(maxSide = 2048, quality = 0.9) {
  if (!image?.complete || !natural.width) throw new Error("사진을 아직 불러오는 중이에요.");
  const sw = frameWidth.value / scale.value;
  const sh = frameHeight.value / scale.value;
  const sx = natural.width / 2 - offset.x / scale.value - sw / 2;
  const sy = natural.height / 2 - offset.y / scale.value - sh / 2;
  const out = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * out));
  canvas.height = Math.max(1, Math.round(sh * out));
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => (blob ? resolve(blob) : reject(new Error("사진을 만들지 못했어요."))), "image/jpeg", quality));
}
defineExpose({ render });
</script>

<template>
  <div class="cropper">
    <div ref="frame" class="frame" :style="{ height: `${frameHeight}px` }" tabindex="0" role="application"
      aria-label="사진 자르기 영역. 끌거나 화살표 키로 위치를 옮겨요." @pointerdown="down" @pointermove="move" @pointerup="up"
      @pointercancel="up" @wheel.prevent="wheel" @keydown="key">
      <img v-if="natural.width" :src="src" alt="" draggable="false" :style="imageStyle">
      <span class="grid" aria-hidden="true" />
    </div>
    <label class="zoom">확대
      <input v-model.number="zoom" type="range" min="1" max="4" step="0.01" aria-label="확대">
    </label>
  </div>
</template>

<style scoped>
.cropper { display: grid; gap: 8px; }
.frame { position: relative; width: 100%; overflow: hidden; border-radius: 12px; background: #000; cursor: grab; touch-action: none; user-select: none; }
.frame:active { cursor: grabbing; }
.frame:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; }
.frame img { position: absolute; left: 50%; top: 50%; max-width: none; pointer-events: none; }
.grid { position: absolute; inset: 0; pointer-events: none; opacity: .35;
  background:
    linear-gradient(to right, transparent calc(33.33% - .5px), #fff calc(33.33% - .5px), #fff calc(33.33% + .5px), transparent calc(33.33% + .5px), transparent calc(66.66% - .5px), #fff calc(66.66% - .5px), #fff calc(66.66% + .5px), transparent calc(66.66% + .5px)),
    linear-gradient(to bottom, transparent calc(33.33% - .5px), #fff calc(33.33% - .5px), #fff calc(33.33% + .5px), transparent calc(33.33% + .5px), transparent calc(66.66% - .5px), #fff calc(66.66% - .5px), #fff calc(66.66% + .5px), transparent calc(66.66% + .5px)); }
.zoom { display: flex; align-items: center; gap: 10px; color: var(--c-muted); font-size: 13px; }
.zoom input { flex: 1; accent-color: var(--c-accent); }
</style>
