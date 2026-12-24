<script setup>
// Constellation 배경의 성운: 스크롤을 따라 천천히 움직이고, 내려갈수록 무작위 모양·색의 성운이 가끔씩 새로 나타난다.
// 위치·모양은 구간 번호로 정해지는 고정 난수라 다시 올라와도 같은 성운이 같은 자리에 있다. 아주 옅게 그린다.
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps({ scrollY: { type: Number, default: 0 } });
const canvas = ref(null);
const PARALLAX = 0.35; // 별보다 가깝지만 글보다 느리게
const SEGMENT = 760; // 성운 하나가 나올지 정하는 구간 높이(성운 좌표계 px)
const HUES = [215, 235, 262, 288, 318, 190, 170, 20];
const cache = new Map();
let w = 0;
let h = 0;
let dpr = 1;
let frame = 0;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
// 구간 k의 성운(없으면 null): 겹친 얼룩 여러 개로 불규칙한 모양을 만든다
function nebula(k) {
  if (cache.has(k)) return cache.get(k);
  // 이웃 구간끼리 비슷해지지 않도록 구간 번호를 섞어서 시드로 쓴다
  let x = Math.imul(k ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  const rnd = rng(x);
  let value = null;
  if (k > 0 && rnd() < 0.42) {
    const hue = HUES[Math.floor(rnd() * HUES.length)];
    const radius = 220 + rnd() * 260;
    const blobs = Array.from({ length: 3 + Math.floor(rnd() * 4) }, () => ({
      dx: (rnd() - 0.5) * radius * 1.3, dy: (rnd() - 0.5) * radius * 0.9,
      r: radius * (0.35 + rnd() * 0.5), hue: hue + (rnd() - 0.5) * 40, a: 0.022 + rnd() * 0.02,
    }));
    value = { x: rnd(), y: k * SEGMENT + rnd() * SEGMENT, blobs };
  }
  cache.set(k, value);
  return value;
}
function draw() {
  frame = 0;
  const el = canvas.value;
  if (!el) return;
  const g = el.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const top = props.scrollY * PARALLAX;
  g.globalCompositeOperation = "lighter";
  for (let k = Math.floor((top - 500) / SEGMENT); k <= Math.floor((top + h + 500) / SEGMENT); k += 1) {
    const n = nebula(k);
    if (!n) continue;
    const cx = n.x * w;
    const cy = n.y - top;
    for (const b of n.blobs) {
      const x = cx + b.dx;
      const y = cy + b.dy;
      const grad = g.createRadialGradient(x, y, 0, x, y, b.r);
      grad.addColorStop(0, `hsla(${b.hue},70%,60%,${b.a})`);
      grad.addColorStop(0.5, `hsla(${b.hue},70%,50%,${b.a * 0.45})`);
      grad.addColorStop(1, `hsla(${b.hue},70%,45%,0)`);
      g.fillStyle = grad;
      g.fillRect(x - b.r, y - b.r, b.r * 2, b.r * 2);
    }
  }
  g.globalCompositeOperation = "source-over";
}
const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
function resize() {
  const el = canvas.value;
  if (!el) return;
  dpr = Math.min(1.5, window.devicePixelRatio || 1);
  w = el.clientWidth;
  h = el.clientHeight;
  el.width = Math.round(w * dpr);
  el.height = Math.round(h * dpr);
  draw();
}
let observer;
onMounted(() => { resize(); observer = new ResizeObserver(resize); observer.observe(canvas.value); });
onBeforeUnmount(() => { cancelAnimationFrame(frame); observer?.disconnect(); });
watch(() => props.scrollY, schedule);
</script>

<template>
  <canvas ref="canvas" class="nebula-sky" aria-hidden="true" />
</template>

<style scoped>
.nebula-sky { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
