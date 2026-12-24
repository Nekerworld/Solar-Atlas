<script setup>
// 제네시스 첫 화면: 볼 이야기를 고른다.
// 배경은 왼쪽 위(우주의 시작)에서 오른쪽 아래(우주의 끝)로 팽창하는 우주. 앞쪽은 초기 우주(우주배경복사·암흑시대),
// 뒤로 갈수록 은하가 성겨지는 미래 우주를 옅게 깐다. 이야기들은 그 안에 놓이고, 연결선은 없다.
// 좁은 화면에서는 위(시작) → 아래(끝) 지그재그로 바뀐다.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { FUNNEL, spread } from "../../data/genesis/atlas";
import { STORY_NODES } from "../../data/genesis/atlasNodes";
import GenesisAtlasNode from "./GenesisAtlasNode.vue";

const emit = defineEmits(["open"]);

const nodes = computed(() => STORY_NODES);
const byId = computed(() => Object.fromEntries(nodes.value.map(n => [n.story, n])));

// 좁은 화면: 위에서 아래로, 배치 순서(order) 그대로
const vertical = ref(false);
const shown = computed(() => vertical.value ? [...nodes.value].sort((a, b) => a.order - b.order) : nodes.value);

// 배경 깔때기: 안전 영역 크기에 맞춰 픽셀로 그린다
const field = ref(null);
const funnel = ref(null);
const scale = ref(1); // 큰 화면에서 노드를 키운다
function rand(seed) { let x = seed; return () => (x = (x * 16807) % 2147483647) / 2147483647; }
function layoutFunnel() {
  if (!field.value) return;
  const { width: W, height: H } = field.value.getBoundingClientRect();
  if (!W || !H) return;
  const p = { x: FUNNEL.from.x / 100 * W, y: FUNNEL.from.y / 100 * H };
  // 입구: 오른쪽 아래에 붙은 우주의 끝 그림의 실제 중심
  const endEl = field.value.querySelector('[data-node="cosmic-end"]');
  const fr = field.value.getBoundingClientRect();
  const er = endEl?.getBoundingClientRect();
  const q = er && er.width ? { x: er.left + er.width / 2 - fr.left, y: er.top + er.height / 2 - fr.top } : { x: FUNNEL.to.x / 100 * W, y: FUNNEL.to.y / 100 * H };
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  const u = { x: (q.x - p.x) / L, y: (q.y - p.y) / L };
  const nv = { x: -u.y, y: u.x };
  const half = FUNNEL.width * L;
  const at = (s, k) => {
    const w = half * spread(s) * k;
    return [p.x + u.x * s * L + nv.x * w, p.y + u.y * s * L + nv.y * w];
  };
  const S = Array.from({ length: 61 }, (_, i) => (i / 60) * 1.06);
  const pts = (k, from = 0, to = 1.06) => S.filter(s => s >= from && s <= to).map(s => at(s, k).map(v => v.toFixed(1)).join(" "));
  const band = (a, b) => `M${pts(1, a, b).join(" L")} L${pts(-1, a, b).reverse().join(" L")} Z`;
  const insetBand = f => `M${pts(f).join(" L")} L${pts(-f).reverse().join(" L")} Z`;
  const angle = Math.atan2(u.y, u.x) * 180 / Math.PI;
  const ring = s => { const [cx, cy] = at(s, 0); const ry = half * spread(s); return { cx, cy, ry, rx: Math.max(2, ry * 0.14) }; };
  // 별·은하 점: 초기에는 거의 없다가(암흑시대) 늘어나 한가운데에서 가장 많고, 끝으로 갈수록 다시 줄어든다.
  // 앞쪽은 작고 푸르고, 뒤로 갈수록 붉고 노랗게 늙어 가며 흐려진다.
  const r = rand(7);
  const dots = [];
  const density = s => Math.exp(-(((s - 0.48) / 0.26) ** 2)) * (s < 0.1 ? Math.max(0, (s - 0.06) / 0.04) : 1);
  const want = Math.round(W * H / 1400);
  for (let tries = 0; dots.length < want && tries < want * 12; tries++) {
    const s = 0.06 + r() * 1.0;
    if (r() > density(s)) continue;
    const k = (r() * 2 - 1) * 0.92;
    const [x, y] = at(s, k);
    const late = Math.min(1, s);
    const fade = s > 0.75 ? 1 - (s - 0.75) * 1.8 : 1;
    const hue = r();
    dots.push({
      x, y, r: 0.5 + r() * (0.5 + late * 1.4),
      // 깔때기 가장자리로 갈수록 흐려진다(흐린 마스크를 층마다 씌우면 모드 전환 때 다시 그리느라 화면이 멈춘다)
      o: (0.3 + r() * 0.55) * Math.max(0.15, fade) * Math.min(1, Math.max(0, (0.95 - Math.abs(k)) / 0.35)),
      c: hue < late * 0.55 ? (late > 0.8 && hue < 0.25 ? "#ffb48a" : "#ffe2b0") : hue < 0.6 ? "#a8c6ff" : "#d6c8ff",
      // 제자리 근처를 천천히 떠도는 움직임: 경로 4가지 중 하나, 길이·시작 시점·방향은 점마다 다르다
      // 제자리 근처를 천천히 떠도는 움직임: 점마다 진폭·주기·위상이 다른 리사주 곡선
      ax: 1.5 + r() * 3, ay: 1.5 + r() * 3, fx: (2 * Math.PI) / (7 + r() * 10), fy: (2 * Math.PI) / (7 + r() * 10), px: r() * 7, py: r() * 7,
    });
  }
  scale.value = Math.min(1.5, Math.max(1, H / 740));
  funnel.value = {
    outline: band(0, 1.06), inner: insetBand(0.9), early: band(0, 0.2),
    cmbRing: ring(0.045), lines: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(j => `M${pts(Math.cos(j * Math.PI / 8)).join(" L")}`),
    rings: [0.04, 0.09, 0.16, 0.25, 0.35, 0.46, 0.58, 0.71, 0.85, 1].map(ring),
    angle, p, q, dots, endR: half * spread(1) * 1.1,
  };
}

// 별 점 캔버스
const dotCanvas = ref(null);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let raf = 0;
function drawDots(now) {
  raf = requestAnimationFrame(drawDots);
  const cv = dotCanvas.value, f = funnel.value;
  if (!cv || !f || vertical.value || document.hidden) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const t = cv.closest(".low-fx") || reduceMotion.matches ? 0 : now / 1000; // 저사양 모드에서는 멈춘 점
  for (const d of f.dots) {
    ctx.globalAlpha = d.o * 0.55;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x + Math.sin(t * d.fx + d.px) * d.ax, d.y + Math.sin(t * d.fy + d.py) * d.ay, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

let ro;
let mq;
const onMq = () => { vertical.value = mq.matches; };
onMounted(() => {
  mq = window.matchMedia("(max-width: 1100px), (max-height: 620px)");
  onMq();
  mq.addEventListener("change", onMq);
  ro = new ResizeObserver(() => layoutFunnel());
  ro.observe(field.value);
  layoutFunnel();
  raf = requestAnimationFrame(drawDots);
});
onBeforeUnmount(() => { cancelAnimationFrame(raf); ro?.disconnect(); mq?.removeEventListener("change", onMq); });

const placeStyle = n => vertical.value || n.dock ? null : { left: `${n.x}%`, top: `${n.y}%` };
</script>

<template>
  <section class="ga" :class="{ vertical }" :style="{ '--ga-scale': scale }" aria-label="제네시스 이야기 고르기">
    <div ref="field" class="ga-field">
      <svg v-if="funnel" class="ga-bg" aria-hidden="true">
        <defs>
          <linearGradient id="ga-funnel-fill" gradientUnits="userSpaceOnUse" :x1="funnel.p.x" :y1="funnel.p.y" :x2="funnel.q.x" :y2="funnel.q.y">
            <stop offset="0" stop-color="#e8f0ff" stop-opacity=".22" />
            <stop offset=".1" stop-color="#7fb4e8" stop-opacity=".06" />
            <stop offset=".5" stop-color="#7a6fc4" stop-opacity=".05" />
            <stop offset="1" stop-color="#2a3160" stop-opacity=".03" />
          </linearGradient>
          <radialGradient id="ga-funnel-glow">
            <stop offset="0" stop-color="#ffffff" stop-opacity=".45" /><stop offset=".4" stop-color="#bcd6ff" stop-opacity=".12" /><stop offset="1" stop-color="#9cc4ff" stop-opacity="0" />
          </radialGradient>
          <!-- 우주배경복사처럼 얼룩덜룩한 청록·노랑 무늬 -->
          <filter id="ga-cmb" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" />
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.4 0 0 0 -.35" result="m" />
            <feFlood flood-color="#4fb8a8" />
            <feComposite in2="m" operator="in" />
          </filter>
          <!-- 우주배경복사·암흑시대는 축을 따라 부드럽게 나타났다 사라진다 -->
          <linearGradient id="ga-cmb-band" gradientUnits="userSpaceOnUse" :x1="funnel.p.x" :y1="funnel.p.y" :x2="funnel.q.x" :y2="funnel.q.y">
            <stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset=".025" stop-color="#fff" stop-opacity=".9" />
            <stop offset=".055" stop-color="#fff" stop-opacity=".6" /><stop offset=".11" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
          <linearGradient id="ga-dark-band" gradientUnits="userSpaceOnUse" :x1="funnel.p.x" :y1="funnel.p.y" :x2="funnel.q.x" :y2="funnel.q.y">
            <stop offset=".06" stop-color="#000" stop-opacity="0" /><stop offset=".11" stop-color="#000" stop-opacity=".4" /><stop offset=".19" stop-color="#000" stop-opacity="0" />
          </linearGradient>
          <mask id="ga-cmb-mask" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000"><path :d="funnel.early" fill="url(#ga-cmb-band)" /></mask>
          <!-- 우주의 끝: 입구 둘레가 가장 어둡다 -->
          <radialGradient id="ga-end-dark"><stop offset="0" stop-color="#000" stop-opacity=".55" /><stop offset="1" stop-color="#000" stop-opacity="0" /></radialGradient>
          <clipPath id="ga-funnel-clip"><path :d="funnel.outline" /></clipPath>
          <!-- 경계는 선 없이 흐리게 사라진다 -->
          <filter id="ga-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="28" /></filter>
          <mask id="ga-fade" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000">
            <path :d="funnel.inner" fill="#fff" filter="url(#ga-soft)" />
          </mask>
        </defs>
        <circle :cx="funnel.p.x" :cy="funnel.p.y" r="150" fill="url(#ga-funnel-glow)" />
        <g class="ga-fade-layer" mask="url(#ga-fade)">
        <path :d="funnel.outline" fill="url(#ga-funnel-fill)" />
        <g mask="url(#ga-cmb-mask)" opacity=".16">
          <rect :x="funnel.p.x - 20" :y="funnel.p.y - 400" width="800" height="800" fill="#1d4f6e" />
          <rect class="ga-cmb-noise" :x="funnel.p.x - 20" :y="funnel.p.y - 400" width="800" height="800" filter="url(#ga-cmb)" />
        </g>
        <path :d="funnel.early" fill="url(#ga-dark-band)" />
        <path v-for="(d, i) in funnel.lines" :key="`l${i}`" :d="d" class="ga-funnel-grid" />
        <ellipse v-for="(r, i) in funnel.rings" :key="`r${i}`" :cx="r.cx" :cy="r.cy" :rx="r.rx" :ry="r.ry"
          :transform="`rotate(${funnel.angle} ${r.cx} ${r.cy})`" class="ga-funnel-grid" />
          <circle :cx="funnel.q.x" :cy="funnel.q.y" :r="funnel.endR" fill="url(#ga-end-dark)" />
        </g>
      </svg>
      <!-- 별 점: 무리마다 따로 된 층이라 브라우저가 다시 그리지 않고 통째로 옮긴다. 가장자리 흐림은 점의 불투명도에 미리 넣었다 -->
      <!-- 별 점은 캔버스에 매 프레임 소수 픽셀 위치로 그린다(CSS 이동은 정수 픽셀로 맞춰져 뚝뚝 끊겨 보였다) -->
      <canvas v-show="funnel && !vertical" ref="dotCanvas" class="ga-bg" aria-hidden="true" />

      <ol class="ga-nodes">
        <li v-for="(n, i) in shown" :key="n.story" class="ga-slot" :class="[`s-${n.size}`, { right: vertical && i % 2, dock: n.dock }]" :style="placeStyle(n)">
          <GenesisAtlasNode :node="n" :title="n.title" :label="n.label" :sub="n.sub" :category="n.category" :thumb="n.thumb" @open="id => emit('open', id)" />
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.ga { position: absolute; inset: 0; z-index: 30; overflow: hidden; background: #04060c; }
/* 안전 영역: 아래쪽 모드 휠·버튼을 피한다 */
.ga-field { position: absolute; top: 32px; left: 64px; right: 64px; bottom: 128px; }
.ga-bg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ga-funnel-grid { fill: none; stroke: #b9cdf0; stroke-opacity: .06; stroke-width: 1; }
.ga-nodes { margin: 0; padding: 0; list-style: none; }
.ga-slot { position: absolute; z-index: 1; transform: translate(-50%, -50%) scale(var(--ga-scale, 1)); }
/* 도감(가운데)·설정(오른쪽) 버튼 사이의 위: 버튼 중심이 화면 오른쪽에서 180px·92px, 위쪽 끝이 아래에서 130px */
.ga-slot.dock { right: calc(136px - 64px); bottom: 64px; transform: translateX(50%) scale(var(--ga-scale, 1)); transform-origin: 50% 100%; }

/* 좁은 화면: 위 → 아래 지그재그, 배경은 숨긴다 */
.ga.vertical { overflow-y: auto; }
.ga.vertical .ga-bg { display: none; }
.ga.vertical .ga-field { position: relative; inset: auto; width: min(420px, calc(100% - 40px)); margin: 0 auto; padding: 56px 0 150px; }
.ga.vertical .ga-nodes { display: grid; gap: 22px; }
.ga.vertical .ga-slot, .ga.vertical .ga-slot.dock { position: relative; right: auto; bottom: auto; transform: none; justify-self: start; }
.ga.vertical .ga-slot.right { justify-self: end; }
.ga.vertical .ga-slot.s-lg { justify-self: center; }
/* 낮음 품질: 노이즈·가우시안 흐림 필터를 끈다(별 점 떠돌기는 캔버스 쪽에서 멈춘다) */
:global(.low-fx .ga-cmb-noise) { display: none; }
:global(.low-fx .ga-fade-layer) { mask: none; }
</style>
