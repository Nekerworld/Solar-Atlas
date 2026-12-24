<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ALL_STARTUP_STAGES } from "../data/startupStages";
import { discoverSurfaceEgg, laikaEgg, laikaRoll, playLaika } from "../data/easterEggs";
import LaunchMeteors from "./LaunchMeteors.vue";

const props = defineProps({ stage: { type: String, default: "textures" }, error: { type: Boolean, default: false } });
defineEmits(["retry"]);

const steps = ALL_STARTUP_STAGES;
const index = computed(() => Math.max(0, steps.findIndex((step) => step.key === props.stage)));
// 단계마다 실제로 걸리는 시간(초, 측정값 기준)으로 진행 막대를 나눈다
const STAGE_SECONDS = { catalog: 3, textures: 0.3, models: 0.8, scene: 1.4, interstellar: 4, frame: 0.4, ready: 0.7 };
const weightOf = step => STAGE_SECONDS[step.key] ?? 0.38;
const totalWeight = steps.reduce((sum, step) => sum + weightOf(step), 0);
// 단계가 시작되면 그 단계 끝의 90%까지 예상 시간 동안 천천히 차오른다(멈춘 느낌 방지)
const progress = computed(() => {
  const before = steps.slice(0, index.value).reduce((sum, step) => sum + weightOf(step), 0);
  const weight = weightOf(steps[index.value]);
  return { value: Math.min(1, (before + weight * 0.9) / totalWeight), seconds: weight };
});
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const reducedMotion = ref(motionPreference.matches);
const syncMotionPreference = (event) => { reducedMotion.value = event.matches; };
onMounted(() => motionPreference.addEventListener("change", syncMotionPreference));
onBeforeUnmount(() => motionPreference.removeEventListener("change", syncMotionPreference));

// Keep the apex fixed and give every outline the same path commands.
const poses = [
  {
    left: "M80 26 L33 126 L53 117 L68 85 L80 60 Z",
    right: "M80 26 L127 126 L107 117 L92 85 L80 60 Z",
    accent: "M25 109 C32 85 69 67 128 72",
    accentColor: "#ffa875", accentWidth: 6,
    ringRadius: 42, ringOpacity: 0,
    dotX: 128, dotY: 72, dotRadius: 6,
    rightColor: "#edf0f6",
  },
  {
    left: "M80 26 L28 119 L58 104 L72 95 L80 90 Z",
    right: "M80 26 L132 119 L102 104 L88 95 L80 90 Z",
    accent: "M34 134 C62 123 98 123 126 134",
    accentColor: "#edf0f6", accentWidth: 3.5,
    ringRadius: 46, ringOpacity: 0,
    dotX: 80, dotY: 73, dotRadius: 5,
    rightColor: "#c9cfdb",
  },
  {
    left: "M80 26 L46 105 L61 99 L73 92 L80 89 Z",
    right: "M80 26 L114 105 L99 99 L87 92 L80 89 Z",
    accent: "M22 75 C61 75 99 75 138 75",
    accentColor: "#edf0f6", accentWidth: 4,
    ringRadius: 58, ringOpacity: 1,
    dotX: 80, dotY: 75, dotRadius: 7,
    rightColor: "#edf0f6",
  },
  { // Solar Atlas
    left: "M80 26 L35 124 L53 124 L67 87 L80 59 Z",
    right: "M80 26 L125 124 L107 124 L93 87 L80 59 Z",
    accent: "M57 91 C70 91 90 91 103 91",
    accentColor: "#edf0f6", accentWidth: 6,
    ringRadius: 42, ringOpacity: 0,
    dotX: 80, dotY: 91, dotRadius: 0,
    rightColor: "#edf0f6",
  },
  { // Odyssey
    left: "M80 26 L25 114 L55 107 L71 88 L80 104 Z",
    right: "M80 26 L135 114 L105 107 L89 88 L80 104 Z",
    accent: "M67 125 C74 132 86 132 93 125",
    accentColor: "#ffa875", accentWidth: 4,
    ringRadius: 40, ringOpacity: 0,
    dotX: 80, dotY: 137, dotRadius: 5,
    rightColor: "#d0d5df",
  },
  { // Genesis
    left: "M80 26 L38 119 L56 113 L70 80 L80 63 Z",
    right: "M80 26 L122 119 L104 113 L90 80 L80 63 Z",
    accent: "M49 91 C65 60 95 60 111 91",
    accentColor: "#ffa875", accentWidth: 3,
    ringRadius: 33, ringOpacity: 0.56,
    dotX: 80, dotY: 78, dotRadius: 10,
    rightColor: "#edf0f6",
  },
  { // Chronicle
    left: "M80 26 L32 122 L50 117 L67 82 L80 59 Z",
    right: "M80 26 L128 122 L110 117 L93 82 L80 59 Z",
    accent: "M19 100 C62 100 98 100 141 100",
    accentColor: "#edf0f6", accentWidth: 3,
    ringRadius: 42, ringOpacity: 0,
    dotX: 105, dotY: 100, dotRadius: 6,
    rightColor: "#edf0f6",
  },
  { // Sandbox
    left: "M80 26 L27 111 L43 118 L71 92 L80 66 Z",
    right: "M80 26 L133 111 L117 118 L89 92 L80 66 Z",
    accent: "M35 115 C58 62 97 132 128 100",
    accentColor: "#ffa875", accentWidth: 3,
    ringRadius: 51, ringOpacity: 0.28,
    dotX: 95, dotY: 97, dotRadius: 7,
    rightColor: "#d0d5df",
  },
  { // Atlas AI
    left: "M80 26 L42 121 L55 112 L70 77 L80 56 Z",
    right: "M80 26 L118 121 L105 112 L90 77 L80 56 Z",
    accent: "M51 100 C69 111 91 111 109 100",
    accentColor: "#edf0f6", accentWidth: 4,
    ringRadius: 19, ringOpacity: 0.9,
    dotX: 80, dotY: 75, dotRadius: 6,
    rightColor: "#edf0f6",
  },
  { // Eclipse
    left: "M80 26 L37 116 L51 117 L68 85 L80 59 Z",
    right: "M80 26 L120 116 L106 117 L92 85 L80 59 Z",
    accent: "M29 95 C57 128 109 125 130 92",
    accentColor: "#ffae79", accentWidth: 4,
    ringRadius: 46, ringOpacity: 0.68,
    dotX: 114, dotY: 47, dotRadius: 8,
    rightColor: "#a3abbd",
  },
];
const [orbitPose] = poses;
const moving = computed(() => !props.error && !reducedMotion.value);
const logoCanvas = ref(null);
const workerReady = ref(false);

let activeWorker = null;
let settled = null;
const root = ref(null);

// 끝내기 연출(부모 Transition의 leave 훅이 부른다)
//  1) 로고가 기본 모양(주황 궤도)으로 돌아온다
//  2) 주황 위성이 A를 한 바퀴 돌며 커져 화면을 가득 메운다
//  3) 위성이 지나가며 걷히면 우주 화면이 드러난다
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function playExit(done, host) {
  const el = host ?? root.value;
  if (!el || !moving.value || !el.querySelector(".loading-satellite")) {
    el?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: "ease-out" }).finished.then(done, done);
    return;
  }
  el.classList.add("exiting"); // 언마운트 중이라 반응형 클래스는 갱신되지 않는다
  // 1) 기본 로고로 보간
  if (activeWorker && workerReady.value) {
    const settledNow = new Promise(resolve => { settled = resolve; });
    activeWorker.postMessage({ type: "exit", duration: 650 });
    await Promise.race([settledNow, wait(900)]);
  } else await wait(200);
  await wait(120);

  // 2) 위성 점을 화면 요소로 넘겨받는다
  const canvasBox = el.querySelector(".loading-symbol").getBoundingClientRect();
  const unit = canvasBox.width / 160;
  const toScreen = (x, y) => [canvasBox.left + x * unit, canvasBox.top + y * unit];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const r0 = 6 * unit;
  const sat = el.querySelector(".loading-satellite"); // 언마운트 중이라 템플릿 ref는 이미 비어 있다
  sat.style.display = "block";
  activeWorker?.postMessage({ type: "hideDot" });
  const place = (x, y, r) => {
    sat.style.transform = `translate(${x - r}px, ${y - r}px)`;
    sat.style.width = sat.style.height = `${2 * r}px`;
  };
  const animate = (ms, frame) => new Promise(resolve => {
    const t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms);
      frame(t);
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });

  // 위성은 로딩 화면 밖(body)으로 옮긴다: 로딩 화면을 위성 뒤쪽부터 잘라 내도 위성은 온전히 보이게
  document.body.appendChild(sat);
  sat.style.zIndex = "10001";

  // 2-a) 로고 궤도(기울어진 타원)를 따라 오른쪽 위로 올라가 A 뒤를 돌아 왼쪽 아래로 나온다
  const [cx, cy] = toScreen(78, 88);
  const tilt = -0.36;
  const rx = 55 * unit, ry = 16 * unit;
  const onOrbit = angle => {
    const lx = Math.cos(angle) * rx, ly = Math.sin(angle) * ry;
    return [cx + lx * Math.cos(tilt) - ly * Math.sin(tilt), cy + lx * Math.sin(tilt) + ly * Math.cos(tilt)];
  };
  // 점의 시작 각도: 로고 점(128, 72)과 가장 가까운 궤도 위 지점
  const [dotX, dotY] = toScreen(128, 72);
  let a0 = 0;
  for (let k = -40; k <= 40; k += 1) {
    const ang = k / 100;
    if (Math.hypot(...onOrbit(ang).map((v, i) => v - [dotX, dotY][i])) < Math.hypot(...onOrbit(a0).map((v, i) => v - [dotX, dotY][i]))) a0 = ang;
  }
  const a1 = -Math.PI; // 왼쪽 끝
  await animate(1100, t => {
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const ang = a0 + (a1 - a0) * e; // 각도가 줄어드는 쪽 = 화면 위로 올라가 뒤로 도는 방향
    const [x, y] = onOrbit(ang);
    const back = Math.max(0, -Math.sin(ang)); // 궤도 뒤쪽일수록 멀어져 작아지고 A 뒤로 숨는다
    place(x, y, r0 * (1 - 0.25 * back));
    const behind = back > 0.05;
    const parent = behind ? el : document.body;
    if (sat.parentNode !== parent) parent.appendChild(sat);
    sat.style.zIndex = behind ? "1" : "10001";
  });
  if (sat.parentNode !== document.body) document.body.appendChild(sat);
  sat.style.zIndex = "10001";

  // 2-b) 점화: 다음 궤도는 앞쪽(화면 가까이)으로 휘어 다가오다가 왼쪽 모서리 너머로 빠져나간다
  sat.classList.add("burn");
  const [lx0, ly0] = onOrbit(a1);
  const rOut = Math.min(vw, vh) * 0.09; // 화면 밖으로 나갈 때의 크기(가까이 왔지만 화면을 덮지는 않는다)
  const exitPoint = [-rOut * 1.6, vh * 0.58];
  const ctrl = [lx0 + vw * 0.04, ly0 + vh * 0.32]; // A 아래 앞쪽으로 내려왔다가 왼쪽으로 휘어 나간다
  const curve = u => [0, 1].map(i => (1 - u) ** 2 * [lx0, ly0][i] + 2 * u * (1 - u) * ctrl[i] + u * u * exitPoint[i]);
  await animate(1500, t => {
    const u = t ** 1.2; // 다가올수록 빨라진다
    const [x, y] = curve(u);
    place(x, y, r0 * (rOut / r0) ** (u * u));
  });
  sat.style.display = "none";
  await wait(380);

  // 이스터에그(2%): 위성 대신 무지개 라이카가 지나가고, 무지개 꼬리와 함께 로딩 화면이 서서히 걷힌다
  if (laikaRoll()) {
    sat.remove();
    await playLaika(el);
    done();
    discoverSurfaceEgg(laikaEgg);
    return;
  }

  // 3) 잠시 뒤 위성이 좌하단에서 우상단으로 화면을 크게 훑고 지나가고, 지나간 자리부터 우주 화면이 드러난다
  const diag = Math.hypot(vw, vh);
  const dir = [vw / diag, -vh / diag]; // 좌하단 → 우상단
  const R = diag * 0.62;
  const from = [-dir[0] * R, vh - dir[1] * R];
  const to = [vw + dir[0] * R, dir[1] * R]; // 우상단 모서리 바깥
  // 위성 중심을 지나 진행 방향에 수직인 선의 앞쪽(아직 지나가지 않은 쪽)만 로딩 화면을 남긴다
  const corners = [[0, 0], [vw, 0], [vw, vh], [0, vh]];
  const ahead = (x, y) => {
    const side = ([qx, qy]) => (qx - x) * dir[0] + (qy - y) * dir[1];
    const out = [];
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4];
      const sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) {
        const k = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
      }
    });
    return out.length ? `polygon(${out.map(([qx, qy]) => `${qx.toFixed(1)}px ${qy.toFixed(1)}px`).join(", ")})` : "polygon(0 0, 0 0, 0 0)";
  };
  sat.classList.remove("burn");
  sat.classList.add("sweep"); // 화면을 덮는 동안만 어둡게: 어두운 로딩 → 어두운 유니버스 사이에 눈부시지 않게
  sat.style.display = "block";
  await animate(1150, t => {
    const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    const x = from[0] + (to[0] - from[0]) * e;
    const y = from[1] + (to[1] - from[1]) * e;
    place(x, y, R);
    el.style.clipPath = ahead(x, y);
  });
  sat.remove();
  done();
}
onMounted(() => { if (root.value) root.value.__playExit = playExit; });

watch(logoCanvas, (canvas, _, onCleanup) => {
  if (!canvas?.transferControlToOffscreen || typeof Worker !== "function") return;

  let worker;
  function stop() {
    if (activeWorker === worker) activeWorker = null;
    worker?.terminate();
    workerReady.value = false;
  }
  // 언마운트 직후에도 끝내기 연출이 워커를 쓰므로 조금 뒤에 정리한다
  onCleanup(() => { const w = worker; setTimeout(() => { if (worker === w) stop(); }, 5000); });

  try {
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = canvas.height = Math.round(176 * scale);
    worker = new Worker(new URL("./loadingLogo.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data === "ready") workerReady.value = true;
      if (data === "settled") settled?.();
    };
    activeWorker = worker;
    worker.onerror = stop;
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: offscreen, poses }, [offscreen]);
  } catch {
    stop();
  }
}, { flush: "post" });
</script>

<template>
  <section ref="root" class="loading-screen" aria-label="Solar Atlas 준비 중">
    <span class="loading-satellite" aria-hidden="true"></span>
    <div class="loading-stars" aria-hidden="true"></div>
    <div class="loading-stars far" aria-hidden="true"></div>
    <LaunchMeteors v-if="!error" />
    <div class="loading-content">
      <div class="loading-symbol" aria-hidden="true">
        <svg class="loading-symbol-static" :class="{ hidden: workerReady }" viewBox="0 0 160 160" focusable="false">
          <path :d="orbitPose.left" fill="#edf0f6" />
          <path :d="orbitPose.right" :fill="orbitPose.rightColor" />
          <path :d="orbitPose.accent" fill="none" stroke="#0c0c15" stroke-width="11" stroke-linecap="round" />
          <path :d="orbitPose.accent" fill="none" :stroke="orbitPose.accentColor"
            :stroke-width="orbitPose.accentWidth" stroke-linecap="round" />
          <circle :cx="orbitPose.dotX" :cy="orbitPose.dotY" :r="orbitPose.dotRadius" fill="#ffac79" />
        </svg>
        <canvas v-if="moving" ref="logoCanvas" class="loading-symbol-canvas"
          :class="{ ready: workerReady }"></canvas>
      </div>
      <h1 class="loading-brand">SOLAR ATLAS</h1>
      <p class="loading-tagline">우주 탐사를 준비하고 있어요</p>
      <div v-if="!error" class="loading-status" role="status" aria-live="polite" aria-atomic="true">
        <div class="loading-progress" aria-hidden="true">
          <span :style="{ transform: `scaleX(${progress.value})`, transitionDuration: `${progress.seconds}s` }"></span>
        </div>
        <p>{{ steps[index].text }}</p>
      </div>
      <div v-else class="loading-error" role="alert">
        <p>탐사를 준비하지 못했어요.<br />연결 상태를 확인하고 다시 시도해주세요.</p>
        <button type="button" @click="$emit('retry')">다시 시도</button>
      </div>
    </div>
    <span class="loading-footer" aria-hidden="true">A LITTLE CLOSER TO THE UNIVERSE</span>
  </section>
</template>


<style scoped>
.loading-symbol { position: relative; aspect-ratio: 1; }
.loading-symbol > svg, .loading-symbol-canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.loading-symbol-canvas { opacity: 0; }
.loading-symbol-canvas.ready { opacity: 1; }
.loading-symbol-static.hidden { opacity: 0; }
.loading-satellite { display: none; position: fixed; left: 0; top: 0; z-index: 3; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle at 38% 35%, #ffd2b0, #ffac79 45%, #f08a50); box-shadow: 0 0 24px #ffac7999; will-change: transform, width, height; }
.loading-content { z-index: 2; }
.exiting :is(.loading-brand, .loading-tagline, .loading-status, .loading-error) { opacity: 0; transform: translateY(6px); transition: opacity .35s ease, transform .35s ease; }
.exiting .loading-footer { opacity: 0; transition: opacity .35s ease; }
.loading-satellite.sweep { background: radial-gradient(circle at 38% 35%, #6e4a38, #4a3024 45%, #2c1c16); box-shadow: none; }
.loading-satellite.burn { animation: satellite-burn .5s ease-out; }
@keyframes satellite-burn { 30% { box-shadow: 0 0 22px 8px #ffd2b0cc, 0 0 60px 20px #ffac7966; } }
.loading-screen.exiting { z-index: 10000; } /* 연출 동안은 앱 버튼까지 덮는다 */
.revealing { background: transparent !important; }
.revealing :is(.loading-stars, .loading-meteors, .loading-content) { opacity: 0; }
</style>
