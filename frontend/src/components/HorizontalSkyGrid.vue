<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { atlasFieldOfView } from "../scene/atlasSky";

const props = defineProps({ gaze: { type: Object, required: true } });
const canvas = ref(null);
const rad = Math.PI / 180;
const track = (count, step, point) => Array.from({ length: count }, (_, index) => point(index * step));
const parallels = [0, 15, 30, 45, 60, 75].map(alt => track(121, 3, az => [az, alt]));
const meridians = track(12, 30, az => track(31, 3, alt => [az, alt]));
let handle;
let previous;

function draw() {
  handle = requestAnimationFrame(draw);
  const node = canvas.value;
  const fov = atlasFieldOfView();
  if (!node || !Number.isFinite(fov)) return;
  const width = node.clientWidth, height = node.clientHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const key = [props.gaze.azimuth, props.gaze.altitude, fov, width, height, ratio].join();
  if (key === previous || !width || !height) return;
  previous = key;
  node.width = Math.round(width * ratio);
  node.height = Math.round(height * ratio);
  const ctx = node.getContext("2d");
  ctx.scale(ratio, ratio);
  const pitch = props.gaze.altitude * rad;
  const focal = height / (2 * Math.tan(fov * rad / 2));
  const project = ([az, alt]) => {
    const offset = (az - props.gaze.azimuth) * rad;
    const y = Math.sin(alt * rad), span = Math.cos(alt * rad);
    const z = span * Math.cos(offset);
    const depth = z * Math.cos(pitch) + y * Math.sin(pitch);
    if (depth <= .015) return null;
    return [width / 2 + focal * span * Math.sin(offset) / depth,
      height / 2 - focal * (y * Math.cos(pitch) - z * Math.sin(pitch)) / depth];
  };
  for (const line of [...parallels, ...meridians]) {
    ctx.beginPath();
    let drawing = false;
    for (const point of line) {
      const screen = project(point);
      if (!screen) { drawing = false; continue; }
      if (drawing) ctx.lineTo(...screen);
      else ctx.moveTo(...screen);
      drawing = true;
    }
    ctx.strokeStyle = line === parallels[0] ? "#ffc38f99" : "#c1d7fa77";
    ctx.stroke();
  }
  ctx.font = "12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffc38f";
  for (const [az, text] of [[0, "북"], [90, "동"], [180, "남"], [270, "서"]]) {
    const screen = project([az, 2]);
    if (screen) ctx.fillText(text, ...screen);
  }
}
onMounted(draw);
onBeforeUnmount(() => cancelAnimationFrame(handle));
</script>

<template><canvas ref="canvas" class="horizontal-sky-grid" aria-hidden="true"></canvas></template>

<style scoped>
.horizontal-sky-grid { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
