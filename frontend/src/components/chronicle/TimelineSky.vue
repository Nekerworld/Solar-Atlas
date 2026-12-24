<script setup>
// 크로니클 타임라인 배경: 희미한 별(가로 스크롤보다 느리게 움직이는 패럴랙스)과 가끔 스쳐 가는 별똥별.
// 글자·노드를 가리지 않도록 아주 옅게, 동작 줄이기 설정이면 별똥별은 끄고, 탭이 안 보이면 멈춘다.
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps({
  scrollX: { type: Number, default: 0 },
  scrollY: { type: Number, default: 0 },
  paused: Boolean,
  // 밝기 배율(크로니클은 1, Constellation 배경은 더 진하게)
  intensity: { type: Number, default: 1 },
  // 별 개수 배율
  density: { type: Number, default: 1 },
});

const canvas = ref(null);
const PARALLAX = [0.06, 0.14, 0.25]; // 먼 별일수록 느리게
const TILE = 1400; // 별 배치를 반복하는 폭(px)
let stars = [];
let meteors = [];
let nextMeteor = 0;
let frame = 0;
let last = 0;
let w = 0;
let h = 0;
let dpr = 1;
const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// 고정 시드 난수: 새로고침해도 같은 하늘
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function makeStars() {
  const rnd = rng(20240613);
  stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const n = Math.round([140, 70, 28][layer] * props.density);
    for (let i = 0; i < n; i += 1) {
      stars.push({
        layer, x: rnd() * TILE, y: rnd(),
        r: [0.5, 0.8, 1.15][layer] * (0.7 + rnd() * 0.6),
        a: [0.22, 0.32, 0.45][layer] * (0.5 + rnd() * 0.5),
        tw: rnd() * Math.PI * 2, // 반짝임 위상
      });
    }
  }
}
function resize() {
  const el = canvas.value;
  if (!el) return;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  w = el.clientWidth;
  h = el.clientHeight;
  el.width = Math.round(w * dpr);
  el.height = Math.round(h * dpr);
  draw(performance.now());
}
function spawnMeteor(now) {
  // 화면 위쪽 2/3에서 시작해 왼쪽 아래로 비스듬히. 가끔 두세 개가 연달아
  const burst = Math.random() < 0.18 ? 2 + Math.floor(Math.random() * 2) : 1;
  for (let i = 0; i < burst; i += 1) {
    const angle = (200 + Math.random() * 18) * Math.PI / 180;
    const speed = 900 + Math.random() * 600; // px/s
    meteors.push({
      x: w * (0.35 + Math.random() * 0.7), y: h * Math.random() * 0.45,
      vx: Math.cos(angle) * speed, vy: -Math.sin(angle) * speed,
      len: 90 + Math.random() * 110, born: now + i * (120 + Math.random() * 260), life: 0.55 + Math.random() * 0.35,
    });
  }
  nextMeteor = now + (4000 + Math.random() * 6000);
}
function draw(now) {
  const el = canvas.value;
  if (!el) return;
  const g = el.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const t = now / 1000;
  // 별: 레이어마다 스크롤의 일부만 따라 움직인다(가로는 반복 배치, 세로는 살짝)
  for (const s of stars) {
    const k = PARALLAX[s.layer];
    let x = (s.x - props.scrollX * k) % TILE;
    if (x < 0) x += TILE;
    const y = ((s.y * h - props.scrollY * k * 0.5) % h + h) % h;
    const a = Math.min(1, s.a * props.intensity) * (reduced ? 1 : 0.75 + 0.25 * Math.sin(t * 0.8 + s.tw));
    g.fillStyle = `rgba(220,230,255,${a.toFixed(3)})`;
    for (let ox = x; ox < w; ox += TILE) {
      g.beginPath();
      g.arc(ox, y, s.r * (1 + (props.intensity - 1) * 0.3), 0, Math.PI * 2);
      g.fill();
    }
  }
  // 별똥별
  for (const m of meteors) {
    const age = (now - m.born) / 1000;
    if (age < 0) continue;
    const f = age / m.life;
    if (f >= 1) continue;
    const hx = m.x + m.vx * age;
    const hy = m.y + m.vy * age;
    const sp = Math.hypot(m.vx, m.vy);
    const tx = hx - m.vx / sp * m.len;
    const ty = hy - m.vy / sp * m.len;
    const fade = Math.sin(Math.PI * Math.min(1, f)) * Math.min(0.9, 0.32 * props.intensity); // 나타났다 사라짐, 최대 32%
    const grad = g.createLinearGradient(hx, hy, tx, ty);
    grad.addColorStop(0, `rgba(255,248,235,${fade})`);
    grad.addColorStop(0.25, `rgba(190,215,255,${fade * 0.55})`);
    grad.addColorStop(1, "rgba(160,190,255,0)");
    g.strokeStyle = grad;
    g.lineWidth = 1.4 * (1 + (props.intensity - 1) * 0.3);
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(tx, ty);
    g.stroke();
  }
  meteors = meteors.filter(m => (now - m.born) / 1000 < m.life);
}
function loop(now) {
  frame = 0;
  if (props.paused || document.hidden) return;
  if (!reduced && now >= nextMeteor) spawnMeteor(now);
  // 별똥별이 없을 때는 반짝임만: 초당 약 12번이면 충분하다
  if (meteors.length || now - last > 80) { last = now; draw(now); }
  frame = requestAnimationFrame(loop);
}
function start() {
  if (frame || props.paused || document.hidden) return;
  frame = requestAnimationFrame(loop);
}
function stop() { cancelAnimationFrame(frame); frame = 0; }
const onVisibility = () => { if (document.hidden) stop(); else start(); };
let observer = null;

onMounted(() => {
  makeStars();
  nextMeteor = performance.now() + 1500 + Math.random() * 2500;
  resize();
  observer = new ResizeObserver(resize);
  observer.observe(canvas.value);
  document.addEventListener("visibilitychange", onVisibility);
  start();
});
onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
  document.removeEventListener("visibilitychange", onVisibility);
});
watch(() => props.paused, p => { if (p) stop(); else start(); });
// 스크롤하면 별 위치를 바로 다시 그린다(애니메이션 루프가 쉬고 있어도)
watch(() => [props.scrollX, props.scrollY], () => draw(performance.now()));
</script>

<template>
  <canvas ref="canvas" class="timeline-sky" aria-hidden="true" />
</template>

<style scoped>
.timeline-sky { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
