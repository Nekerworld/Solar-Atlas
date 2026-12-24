<script setup>
// 코덱스 '무지개 라이카' 항목의 움직이는 그림: 별 사이를 달리는 도트 라이카와 흐르는 무지개 꼬리
import { onBeforeUnmount, onMounted, ref } from "vue";
import { LAIKA_COLS, LAIKA_ROWS, LAIKA_TAIL_COL, LAIKA_TRAIL_ROW, makeLaikaFrames, RAINBOW } from "../data/easterEggs";

const canvas = ref(null);
const W = 360, H = 202;
let frame = 0;
const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

onMounted(() => {
  const el = canvas.value;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  el.width = W * dpr;
  el.height = H * dpr;
  const g = el.getContext("2d");
  g.imageSmoothingEnabled = false;
  const p = 4;
  const sprites = makeLaikaFrames(p);
  const sx = Math.round(W / 2 - (LAIKA_COLS * p) / 2 + 30);
  const sy = Math.round(H / 2 - (LAIKA_ROWS * p) / 2);
  // 고정 시드 별
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const stars = Array.from({ length: 46 }, () => ({ x: rnd() * W, y: rnd() * H, s: rnd() < 0.2 ? 2 : 1, v: 0.3 + rnd() * 0.9, tw: rnd() * 6 }));
  const draw = now => {
    const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#0b0e18";
    g.fillRect(0, 0, W, H);
    for (const star of stars) {
      const x = ((star.x - t * 60 * star.v) % W + W) % W; // 라이카가 오른쪽으로 달리니 별은 왼쪽으로 흐른다
      g.fillStyle = `rgba(220,230,255,${(0.45 + 0.4 * Math.sin(t * 3 + star.tw)).toFixed(2)})`;
      g.fillRect(Math.round(x), Math.round(star.y), star.s, star.s);
      if (star.s === 2 && Math.sin(t * 2 + star.tw) > 0.7) { // 반짝이는 별에 십자 빛
        g.fillRect(Math.round(x) - 2, Math.round(star.y) + 0.5, 6, 1);
        g.fillRect(Math.round(x) + 0.5, Math.round(star.y) - 2, 1, 6);
      }
    }
    const bob = Math.round(Math.sin(t * 9)) * 2;
    const tail = sx + LAIKA_TAIL_COL * p;
    const seg = p * 4;
    const shift = Math.floor(t * 8);
    for (let k = 0; k * seg < tail + seg; k += 1) {
      const x = tail - (k + 1) * seg;
      const wave = (k + shift) % 2 ? 2 : -2;
      RAINBOW.forEach((color, i) => {
        g.fillStyle = color;
        g.fillRect(x, sy + LAIKA_TRAIL_ROW * p + wave + (i - RAINBOW.length / 2) * p + bob * 0.5, seg, p);
      });
    }
    g.drawImage(sprites[Math.floor(t * 8) % 2], sx, sy + bob);
    if (!reduced) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
});
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <figure class="laika-animation">
    <canvas ref="canvas" role="img" aria-label="우주 헬멧을 쓴 도트 라이카가 무지개 꼬리를 남기며 별 사이를 달리는 그림" />
  </figure>
</template>

<style scoped>
.laika-animation { margin: 0; border-radius: 12px; overflow: hidden; border: 1px solid #ffffff1c; }
.laika-animation canvas { display: block; width: 100%; aspect-ratio: 360 / 202; image-rendering: pixelated; }
</style>
