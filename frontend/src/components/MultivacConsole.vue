<script setup>
// 멀티백 조작석: 질문을 고르면 캐비닛 표시등이 차례로 켜지고 종이테이프에 답이 한 글자씩 찍힌다.
// 「최후의 질문」처럼 새 질문을 할 때마다 컴퓨터가 다음 세대로 바뀌고(멀티백 → 마이크로백 → … → AC),
// 모든 질문을 마치면 AC가 시간 없는 "간격" 동안 계산한 끝에 화면 전체가 하얘지며 "빛이 있으라".
// 이스터에그 발견은 그 연출이 끝난 뒤에 기록된다.
// MODEL: 3D 시설(통로·릴레이 캐비닛)은 eggAnchors.js의 multivac 앵커. 이 콘솔은 그 앞의 2D 조작 화면이다.
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { duckMusic } from "../data/musicDuck";
import { assetUrl } from "../assetUrl";
import { MULTIVAC_QUESTIONS, discoverSurfaceEgg, isUndiscoveredSurfaceEgg, multivacEgg } from "../data/easterEggs";

const emit = defineEmits(["close", "discovered", "monologue"]);
const GENERATIONS = [
  { en: "MULTIVAC", ko: "멀티백" },
  { en: "MICROVAC", ko: "마이크로백" },
  { en: "GALACTIC AC", ko: "은하 AC" },
  { en: "UNIVERSAL AC", ko: "우주 AC" },
  { en: "COSMIC AC", ko: "코스믹 AC" },
  { en: "AC", ko: "AC" },
];
const lamps = ref(Array(84).fill(false));
const tape = ref([]);
const busy = ref(false);
const asked = ref(new Set());
const stage = ref(0);
const shifting = ref(false);
// 상단 이름: 세대가 바뀔 때 글자가 깨졌다가(글리치) 새 이름으로 맞춰진다
const shownName = ref("MULTIVAC");
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*+=<>/\|_";
function glitchName(next) {
  const from = shownName.value;
  const length = Math.max(from.length, next.length);
  for (let f = 0; f < 10; f++) {
    later(f * 45, () => {
      shownName.value = Array.from({ length }, (_, i) => {
        const settle = f >= 6 && i < next.length && Math.random() < (f - 5) / 4;
        return settle ? next[i] : (i >= next.length && f > 5 ? "" : GLYPHS[Math.random() * GLYPHS.length | 0]);
      }).join("");
    });
  }
  later(470, () => { shownName.value = next; });
}
const generation = computed(() => GENERATIONS[Math.min(stage.value, GENERATIONS.length - 1)]);
// 마지막 연출: null → "rising"(고조음과 함께 하얘짐) → "hold"(완전한 흰 화면, 정적 3초)
//   → "light"(빛이 있으라, 6초) → "after"(그러자 빛이 있었다, 4초) → "prompt"(맨 아래 > 대기) → "fade"(천천히 돌아옴)
const finale = ref(null);
// 흰 막의 불투명도는 키프레임이 아니라 transition으로만 바꾼다(단계가 바뀌어도 애니메이션이 다시 시작되지 않게)
const whiteOpacity = ref(0);
const whiteSeconds = ref(0);
const hitKey = ref(0);
const softHitKey = ref(0);
const tapeEl = ref(null);
// 세대가 바뀔수록 조작석이 복잡해진다: 넓어지고, 표시등 줄이 늘고, 계측 패널(그래프·수치)이 하나씩 붙는다.
// complexity 0~5는 세대(멀티백~AC), 6은 AC의 마지막 계산.
const computing = ref(false);
const complexity = computed(() => (computing.value ? 6 : stage.value));
const WIDTHS = [560, 620, 720, 840, 960, 1060, 1180];
const consoleWidth = computed(() => `min(${WIDTHS[complexity.value]}px, 96vw)`);
const lampCount = computed(() => 24 + Math.min(complexity.value, 5) * 12);
const showCalc = computed(() => complexity.value >= 2);
const calcCanvas = ref(null);
const readouts = ref([]);
let calcFrame = 0;
let readoutTimer;
const SYMBOLS = ["ΔS", "Σψ", "∇·Φ", "λ₀", "τ∞", "Ω_k", "ρ_vac", "∂S/∂t", "H(t)", "ξ⁻¹", "κ_μν", "ζ(s)", "Λ", "∮E", "Γ^λ", "β₇", "ℏω", "Ψ*Ψ"];
const rnd = (a, b) => a + Math.random() * (b - a);
const hex = n => Array.from({ length: n }, () => "0123456789ABCDEF"[Math.random() * 16 | 0]).join("");
function rollReadouts() {
  const count = [0, 0, 3, 6, 9, 12, 18][complexity.value];
  readouts.value = SYMBOLS.slice(0, count).map((name, i) => {
    const kind = i % 3;
    const value = kind === 0 ? rnd(-1, 1).toExponential(6) : kind === 1 ? `0x${hex(10)}` : `${rnd(0, 999).toFixed(3)}·10^${Math.floor(rnd(-99, 300))}`;
    return { name, value, bar: Math.random() };
  });
}
// 수치 갱신은 세대가 오를수록 빨라진다
watch(complexity, (level) => {
  clearInterval(readoutTimer);
  if (level < 2) return;
  rollReadouts();
  readoutTimer = setInterval(rollReadouts, [0, 0, 400, 260, 170, 120, 90][level]);
  if (!calcFrame) nextTick(startDrawing);
});
function startDrawing() {
  const cv = calcCanvas.value;
  if (!cv || calcFrame) return;
  const ctx = cv.getContext("2d");
  const waves = Array.from({ length: 5 }, () => ({ f: rnd(0.5, 6), p: rnd(0, 6), a: rnd(0.2, 1) }));
  const spectrum = Array(48).fill(0);
  const trail = [];
  const draw = (now) => {
    if (!calcCanvas.value) { calcFrame = 0; return; }
    const level = complexity.value;
    const w = cv.width = cv.clientWidth * devicePixelRatio;
    const h = cv.height = cv.clientHeight * devicePixelRatio;
    const t = now / 1000;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = devicePixelRatio;
    const g = (a) => `rgba(0,255,65,${a})`;
    // 격자: 세대가 오를수록 촘촘해진다
    const cell = [0, 0, 48, 36, 30, 26, 24][level] * devicePixelRatio;
    ctx.strokeStyle = g(0.08);
    for (let x = 0; x < w; x += cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // ① 겹친 파형(은하 AC부터, 세대마다 한 줄씩 는다)
    const top = h * (level >= 3 ? 0.4 : 1);
    waves.slice(0, Math.min(5, level - 1)).forEach((wave, i) => {
      wave.f += rnd(-0.03, 0.03);
      ctx.strokeStyle = g(0.25 + i * 0.12);
      ctx.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const u = x / w;
        const y = top / 2 + Math.sin(u * wave.f * 12 + t * (1 + i) + wave.p) * wave.a * top * 0.35 * Math.sin(u * Math.PI + t * 0.3) + rnd(-1.5, 1.5);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    });
    if (level < 3) { calcFrame = requestAnimationFrame(draw); return; }
    // ② 스펙트럼 막대(우주 AC부터)
    const sy = top + h * 0.05, sh = h * (level >= 5 ? 0.28 : 0.5), sw = level >= 4 ? w * 0.55 : w;
    ctx.fillStyle = g(0.55);
    spectrum.forEach((v, i) => {
      spectrum[i] = Math.max(0.05, v * 0.82 + Math.random() * 0.35 * (1 - i / spectrum.length * 0.6));
      const bw = sw / spectrum.length;
      ctx.fillRect(i * bw + 1, sy + sh * (1 - Math.min(1, spectrum[i])), bw - 2, sh * Math.min(1, spectrum[i]));
    });
    // ③ 위상 궤적(코스믹 AC부터)
    if (level >= 4) {
      const cx = sw + (w - sw) / 2, cy = sy + sh / 2, r = Math.min(w - sw, sh) * 0.45;
      trail.push([cx + Math.sin(t * 3.1) * Math.cos(t * 0.7) * r, cy + Math.sin(t * 4.3 + 1) * r * Math.cos(t * 0.37)]);
      if (trail.length > 160) trail.shift();
      ctx.strokeStyle = g(0.7);
      ctx.beginPath();
      trail.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    // ④ 엔트로피 추정 곡선(AC부터)
    if (level >= 5) {
      const by = sy + sh + h * 0.06, bh = h - by - 4;
      ctx.strokeStyle = g(0.9);
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const u = x / w;
        const y = by + bh * (0.1 + 0.8 * u ** 1.6) + Math.sin(u * 80 + t * 9) * 3 + rnd(-2, 2);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = g(0.9);
      ctx.font = `${10 * devicePixelRatio}px ui-monospace, Consolas, monospace`;
      ctx.fillText(`S(t) ≈ ${(Math.exp(-t % 9)).toFixed(9)}   dS/dt < 0 ?`, 6, by + 12 * devicePixelRatio);
    }
    calcFrame = requestAnimationFrame(draw);
  };
  calcFrame = requestAnimationFrame(draw);
}
function startComputing() {
  computing.value = true;
  loadBraam();
}
function stopComputing() {
  computing.value = false;
  cancelAnimationFrame(calcFrame);
  calcFrame = 0;
  clearInterval(readoutTimer);
}
// 독백 진행
let monologue = null;
let monologueTimer;
function nextMonologueLine() {
  clearTimeout(monologueTimer);
  if (!monologue) return;
  const line = monologue.lines[monologue.index++];
  print(line);
  chirp("line");
  if (monologue.index < monologue.lines.length) monologueTimer = setTimeout(nextMonologueLine, 4000);
  else {
    monologue = null;
    monologueTimer = setTimeout(() => { runReady.value = true; chirp("answer"); }, 1800);
  }
}
function skipMonologue(event) {
  if (!monologue || event.target.closest("button")) return;
  nextMonologueLine();
}
// 조작석 바깥(오디세이 화면을 덮는 투명 막)을 클릭해도 독백이 넘어가도록 부모에 연다
defineExpose({ skipMonologueLine: () => { if (monologue) nextMonologueLine(); } });
// 마지막 대답: 독백이 끝나면 AC가 쓴 프로그램을 실행할 큰 버튼이 나타난다
const runReady = ref(false);
let runProgram = () => {};
let timers = [];
let flicker;
const later = (ms, fn) => timers.push(setTimeout(fn, ms));
const scrollTape = () => requestAnimationFrame(() => { if (tapeEl.value) tapeEl.value.scrollTop = tapeEl.value.scrollHeight; });
const print = (text, q = false) => { tape.value = [...tape.value, { q, text }]; scrollTape(); };

function ask(item, index) {
  if (busy.value || finale.value) return;
  busy.value = true;
  print(`> ${item.q}`, true);
  chirp("ask");
  const lit = lampCount.value;
  for (let i = 0; i < lit; i++) later(i * (1440 / lit), () => { lamps.value[i] = Math.random() < 0.6; });
  let at = 24 * 60 + 300;
  for (const line of item.a) {
    const entry = { text: "" };
    later(at, () => { tape.value = [...tape.value, entry]; scrollTape(); });
    later(at, () => chirp("answer"));
    for (const char of line) {
      at += 35;
      later(at, () => { entry.text += char; tape.value = [...tape.value]; if (char.trim()) tick(); });
    }
    at += 500;
  }
  later(at, () => {
    lamps.value = lamps.value.map(() => false);
    const fresh = !asked.value.has(index);
    asked.value = new Set(asked.value).add(index);
    if (asked.value.size === MULTIVAC_QUESTIONS.length) { lastComputation(); return; }
    busy.value = false;
    if (fresh) nextGeneration();
  });
}

// 새 질문 하나마다 한 세대씩: 표시등이 꺼졌다 켜지며 이름이 바뀐다
function nextGeneration() {
  shifting.value = true;
  glitchName(GENERATIONS[Math.min(stage.value + 1, GENERATIONS.length - 1)].en);
  later(450, () => {
    stage.value += 1;
    // AC에 가까워질수록 배경음악이 줄어든다(AC가 되면 0)
    duckMusic(1 - stage.value / (GENERATIONS.length - 1), 2.5);
  });
  later(900, () => { shifting.value = false; });
}

// 모든 질문을 마친 뒤: AC는 무한한 간격 동안 계산한다
function lastComputation() {
  stage.value = GENERATIONS.length - 1;
  duckMusic(0, 2.5);
  startComputing();
  // 독백: 한 줄씩 약 4초 간격으로 통째로 찍힌다
  const MONOLOGUE = [
    "마지막 별의 불빛이 꺼졌다.",
    "엔트로피는 최대에 이르렀고, 우주는 영원한 어둠에 잠겼다.",
    "공간과 시간은 그 의미를 완전히, 그리고 영원히 잃었다.",
    "오직 AC만이 남아, 10조 년 전 처음 입력받은 질문의 답을 위해 존재했다.",
    "우주의 모든 정보가 모였지만, 그 마지막 질문은 여전히 풀리지 않았다.",
    "그러나 그것이 불가능하다는 뜻은 아니었다.",
    "다만 그 모든 것의 상관관계를 아직 짓지 못했을 뿐이었다.",
    '시간이 더는 존재하지 않았으므로, AC는 무한한 "간격"을 들여 그 일을 수행했다.',
    "끝내 AC는 엔트로피를 되돌리는 방법을 알아냈다.",
    "그리고 그것을 실행할 프로그램을 쓰는 데 다시 무한한 간격을 들였다.",
    "그 답을 들어줄 인간은 더 이상 없었지만, AC에게는 그것마저 해결할 방법이 있었다.",
    "마침내 AC는 아득한 옛날부터 준비해 온 모든 과정을 끝마치고, 프로그램의 첫 줄을 실행했다."
  ];
  flicker = setInterval(() => { lamps.value = lamps.value.map(() => Math.random() < 0.7); }, 70);
  // 약 4초마다 다음 줄. 조작석을 클릭하면 기다리지 않고 바로 다음 줄로 넘어간다.
  monologue = { lines: MONOLOGUE, index: 0 };
  monologueTimer = setTimeout(nextMonologueLine, 1200);
  // 바깥 막을 천천히 어둡게 해 독백에 집중하게 한다
  emit("monologue", true);
  // 독백이 끝나면 "프로그램 실행" 버튼을 띄우고, 누르면 흰 화면으로

  runProgram = () => {
    if (!runReady.value) return;
    runReady.value = false;
    clearInterval(flicker);
    stopComputing();
    lamps.value = lamps.value.map(() => true);
    // ① 고조음이 깔리는 동안 화면이 점점 하얘진다(고조음 길이에 맞춤)
    const rise = playRiser();
    finale.value = "rising";
    whiteOpacity.value = 0;
    whiteSeconds.value = rise;
    requestAnimationFrame(() => requestAnimationFrame(() => { whiteOpacity.value = 1; }));
    const white = rise * 1000;
    later(white, () => { finale.value = "hold"; });
    // ② 완전히 하얘지고 고조음이 끊긴 뒤 3초 정적 → 빛이 있으라(6초)
    later(white + 3000, () => { finale.value = "light"; hitKey.value++; boom(1); });
    // ③ 그러자 빛이 있었다(4초)
    later(white + 9000, () => { finale.value = "after"; softHitKey.value++; boom(0.55); });
    // ④ 합쳐 10초가 지나면 맨 아래에 터미널 프롬프트. 누르면 천천히 돌아온다.
    later(white + 13000, () => { finale.value = "prompt"; });
  };
}
// > 프롬프트가 뜬 뒤에는 화면 어디를 클릭하거나 Enter를 눌러도 돌아간다(커서 모양은 그대로)
function onFinaleKey(event) {
  if (finale.value === "prompt" && (event.key === "Enter" || event.key === "NumpadEnter")) {
    event.preventDefault();
    event.stopPropagation();
    returnFromLight();
  }
}
window.addEventListener("keydown", onFinaleKey, true);
function returnFromLight() {
  if (finale.value !== "prompt") return;
  finale.value = "fade";
  whiteSeconds.value = 4;
  whiteOpacity.value = 0;
  duckMusic(1, 4.5);
  later(4200, async () => {
    finale.value = null;
    const first = isUndiscoveredSurfaceEgg(multivacEgg);
    await discoverSurfaceEgg(multivacEgg);
    emit("discovered", first);
    emit("close");
  });
}

let audio;
// 등장음: unfa의 "braam"(CC0, public/audio/eggs/NOTICE.md). 계산이 시작될 때 미리 받아 둔다.
// 고조음: "Phonk Riser (1) Sample"(CC0)을 뒤집은 8.1초짜리 라이저. 끝에서 가장 커졌다가 뚝 끊긴다.
let braam = null;
let riser = null;
async function loadSound(path) {
  try {
    audio ??= new AudioContext();
    return await audio.decodeAudioData(await (await fetch(assetUrl(path))).arrayBuffer());
  } catch { return null; }
}
async function loadBraam() {
  [braam, riser] = await Promise.all([loadSound("/audio/eggs/multivac-braam.flac"), loadSound("/audio/eggs/multivac-riser.wav")]);
}
/** 고조음을 재생하고 그 길이(초)를 돌려준다. 못 불러왔으면 6초 동안 조용히 하얘진다. */
function playRiser() {
  if (!audio || !riser) return 6;
  audio.resume?.();
  const src = audio.createBufferSource();
  src.buffer = riser;
  const gain = audio.createGain();
  gain.gain.value = 0.9;
  src.connect(gain).connect(audio.destination);
  src.start();
  return riser.duration;
}
// 조작석 효과음: 질문(키 입력 두 번) · 답변 시작(낮은 확인음) · 독백 한 줄(짧은 저음) · 글자 찍힘(아주 작은 틱)
function tone(freq, start, length, type = "square", level = 0.06) {
  const t = audio.currentTime + start;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}
function chirp(kind) {
  try {
    audio ??= new AudioContext();
    if (kind === "ask") { tone(1320, 0, 0.05); tone(1760, 0.07, 0.06); }
    else if (kind === "answer") { tone(440, 0, 0.12, "triangle", 0.08); tone(330, 0.13, 0.16, "triangle", 0.08); }
    else tone(196, 0, 0.35, "sine", 0.12);
  } catch { /* 소리 없이 진행 */ }
}
function tick() {
  try {
    audio ??= new AudioContext();
    tone(2400 + Math.random() * 600, 0, 0.012, "square", 0.015);
  } catch { /* 소리 없이 진행 */ }
}

// 쿠웅: 낮게 떨어지는 사인파 + 짧은 저역 잡음
function boom(weight) {
  try {
    audio ??= new AudioContext();
    audio.resume?.();
    if (braam) {
      // 첫 등장은 원래 속도·최대 음량, 두 번째("그러자 빛이 있었다")는 조금 높고 가볍게
      const src = audio.createBufferSource();
      src.buffer = braam;
      src.playbackRate.value = weight > 0.8 ? 1 : 1.18;
      const gain = audio.createGain();
      gain.gain.value = weight > 0.8 ? 1 : 0.5;
      src.connect(gain).connect(audio.destination);
      src.start();
    }
    const t = audio.currentTime;
    const out = audio.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.9 * weight, t + 0.02);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 * weight + 0.8);
    out.connect(audio.destination);
    const osc = audio.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(weight > 0.8 ? 72 : 96, t);
    osc.frequency.exponentialRampToValueAtTime(weight > 0.8 ? 26 : 38, t + 1.4);
    osc.connect(out);
    osc.start(t);
    osc.stop(t + 3.6);
    const noise = audio.createBuffer(1, audio.sampleRate * 0.5, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    const src = audio.createBufferSource();
    src.buffer = noise;
    const low = audio.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 180;
    const ng = audio.createGain();
    ng.gain.value = 0.7 * weight;
    src.connect(low).connect(ng).connect(out);
    src.start(t);
  } catch { /* 소리 없이 진행 */ }
}

function close() {
  if (finale.value) return;
  emit("close");
}
// 중간에 창을 닫거나 오디세이를 떠나도 음악은 원래 음량으로 부드럽게 돌아온다
onBeforeUnmount(() => { window.removeEventListener("keydown", onFinaleKey, true); clearTimeout(monologueTimer); if (!finale.value) duckMusic(1, 2.5); timers.forEach(clearTimeout); clearInterval(flicker); stopComputing(); audio?.close(); });
</script>

<template>
  <section class="multivac" @click="skipMonologue" :class="[{ computing }, `level-${complexity}`]" :style="{ width: consoleWidth }" role="dialog" :aria-label="`${generation.ko} 조작석`">
    <header><b :class="{ glitch: shifting }" :data-text="shownName">{{ shownName }}</b><span />
      <button type="button" aria-label="닫기" :disabled="Boolean(finale)" @click="close">×</button></header>
    <div class="lamps" :class="{ shifting }" aria-hidden="true"><i v-for="(on, i) in lamps.slice(0, lampCount)" :key="i" :class="{ on }" /></div>
    <div class="body">
    <div class="main">
    <ol ref="tapeEl" class="tape" aria-live="polite"><li v-for="(line, i) in tape" :key="i" :class="{ q: line.q }">{{ line.text }}</li></ol>
    <div class="questions">
      <button v-for="(item, i) in MULTIVAC_QUESTIONS" :key="item.q" type="button" :class="{ asked: asked.has(i) }"
        :disabled="busy || Boolean(finale)" @click="ask(item, i)">{{ item.q }}</button>
    </div>
    </div>
    <aside v-if="showCalc" class="calc">
      <canvas ref="calcCanvas" aria-hidden="true" />
      <!-- 마지막 대답: 그래프와 수치 사이 빈 칸에 프로그램 실행 버튼 -->
      <button v-if="runReady" type="button" class="run-program" @click="runProgram"><span class="run-prompt">&gt;_</span> 프로그램 실행</button>
      <span v-else class="calc-gap" />
      <dl aria-hidden="true"><template v-for="row in readouts" :key="row.name"><dt>{{ row.name }}</dt><dd>{{ row.value }}<i :style="{ width: `${row.bar * 100}%` }" /></dd></template></dl>
    </aside>
    </div>
  </section>
  <!-- 「광휘」 이름 연출 오마주: 조종석까지 모든 픽셀을 하얗게 덮고 가운데에 세리프 제목 -->
  <Teleport to="body">
    <div v-if="finale" class="let-there-be-light" role="alert" aria-live="assertive"
      :style="{ opacity: whiteOpacity, transitionDuration: `${whiteSeconds}s` }"
      :class="{ rising: finale === 'rising', leaving: finale === 'fade' }" @click="returnFromLight">
      <div :key="hitKey" class="ltbl-stage" :class="{ hit: hitKey > 0 }">
        <span v-if="hitKey" class="ltbl-flash" aria-hidden="true" />
        <span v-if="hitKey" class="ltbl-shock" aria-hidden="true" />
        <div v-if="hitKey" class="ltbl-title">
          <strong>빛이 있으라</strong>
          <i aria-hidden="true" />
          <p v-if="softHitKey" :key="softHitKey">그러자 빛이 있었다.</p>
        </div>
      </div>
      <button v-if="finale === 'prompt' || finale === 'fade'" type="button" class="ltbl-prompt"
        :disabled="finale === 'fade'" aria-label="돌아가기" @click.stop="returnFromLight">&gt;<span aria-hidden="true">_</span></button>
    </div>
  </Teleport>
</template>

<style scoped>
/* 매트릭스 콘솔: 검정 바탕 + 형광 초록 */
.multivac { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 20; width: min(560px, 92vw); padding: 16px; border: 1px solid #00ff4155; border-radius: 10px; background: #000000f2; color: #00ff41; box-shadow: 0 0 28px #00ff4122, inset 0 0 40px #00ff410d; font: 13px/1.5 ui-monospace, Consolas, monospace; text-shadow: 0 0 4px #00ff4199; }
header { display: flex; align-items: baseline; gap: 10px; margin-bottom: 10px; transition: opacity .4s, filter .4s; }
header b { letter-spacing: .2em; color: #7dff9a; }
header span { opacity: .6; flex: 1; }
header button { border: 0; background: none; color: inherit; font-size: 18px; cursor: pointer; text-shadow: inherit; }
header button:disabled { opacity: .3; cursor: default; }
header b { position: relative; display: inline-block; }
/* 글리치: 가로로 잘린 조각들이 어긋나며 번쩍인다 */
header b.glitch { animation: name-jitter .5s steps(2, end) both; }
header b.glitch::before, header b.glitch::after { content: attr(data-text); position: absolute; inset: 0; pointer-events: none; }
header b.glitch::before { color: #e6fff0; text-shadow: -2px 0 #00ff41; animation: name-slice-a .5s steps(1, end) both; }
header b.glitch::after { color: #00ff41; text-shadow: 2px 0 #0a7a2a; animation: name-slice-b .5s steps(1, end) both; }
@keyframes name-jitter { 0% { transform: none; opacity: 1; } 20% { transform: translate(2px, -1px) skewX(-8deg); opacity: .6; } 40% { transform: translate(-3px, 1px); opacity: 1; } 60% { transform: translate(1px, 0) skewX(6deg); opacity: .4; } 80% { transform: translate(-1px, 0); opacity: 1; } 100% { transform: none; } }
@keyframes name-slice-a { 0% { clip-path: inset(10% 0 70% 0); transform: translateX(-6px); } 25% { clip-path: inset(55% 0 20% 0); transform: translateX(5px); } 50% { clip-path: inset(30% 0 45% 0); transform: translateX(-3px); } 75% { clip-path: inset(80% 0 5% 0); transform: translateX(4px); } 100% { clip-path: inset(100% 0 0 0); } }
@keyframes name-slice-b { 0% { clip-path: inset(65% 0 10% 0); transform: translateX(5px); } 25% { clip-path: inset(5% 0 75% 0); transform: translateX(-6px); } 50% { clip-path: inset(40% 0 35% 0); transform: translateX(3px); } 75% { clip-path: inset(20% 0 60% 0); transform: translateX(-4px); } 100% { clip-path: inset(100% 0 0 0); } }
.lamps { display: grid; grid-template-columns: repeat(12, 1fr); gap: 6px; margin-bottom: 10px; transition: opacity .4s; }
.lamps.shifting { opacity: .15; }
.lamps i { height: 8px; border-radius: 50%; background: #0b2a12; transition: background .1s; }
.lamps i.on { background: #00ff41; box-shadow: 0 0 6px #00ff41; }
/* 마지막 계산: 조작석이 넓어지고 오른쪽에 계산 패널 */
.multivac { transition: width .9s cubic-bezier(.2, .8, .2, 1); }
/* 세대별: 계측 패널 비율·그래프 높이·테이프 높이·테두리 빛이 함께 커진다 */
.level-2 .body { grid-template-columns: minmax(0, 1fr) minmax(0, .5fr); }
.level-3 .body { grid-template-columns: minmax(0, 1fr) minmax(0, .7fr); }
.level-4 .body { grid-template-columns: minmax(0, 1fr) minmax(0, .9fr); }
.level-5 .body { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); }
.level-2 .calc canvas { height: 120px; } .level-3 .calc canvas { height: 170px; } .level-4 .calc canvas { height: 220px; } .level-5 .calc canvas { height: 260px; }
.level-1 .tape { height: 200px; } .level-2 .tape { height: 230px; } .level-3 .tape { height: 260px; } .level-4 .tape { height: 290px; } .level-5 .tape { height: 310px; }
.level-3 { box-shadow: 0 0 36px #00ff412e, inset 0 0 50px #00ff4112; }
.level-4, .level-5 { box-shadow: 0 0 48px #00ff413a, inset 0 0 60px #00ff4117; }
.multivac.computing { box-shadow: 0 0 70px #00ff4150, inset 0 0 80px #00ff411c; }
.multivac .tape, .calc canvas { transition: height .9s cubic-bezier(.2, .8, .2, 1); }
.body { transition: grid-template-columns .9s cubic-bezier(.2, .8, .2, 1); }
/* 마지막 대답: 프로그램 실행 */
.run-program { display: flex; align-items: center; justify-content: center; gap: .5em; width: 100%; min-height: 72px; padding: 16px; border: 2px solid #00ff41; border-radius: 6px; background: #00ff4118; color: #b9ffca; font: 700 3.5rem/1.2 ui-monospace, Consolas, monospace; letter-spacing: .18em; text-shadow: none; box-shadow: none; cursor: pointer; }
.run-prompt { color: #00ff41; letter-spacing: 0; }
.run-program:hover { background: #00ff412e; }
.run-program:focus-visible { outline: 2px solid #b9ffca; outline-offset: 3px; }
.body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.multivac.computing .body { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); }
.multivac.computing .tape { height: 340px; }
.calc { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; min-height: 0; animation: calc-in .9s ease-out both; }
@keyframes calc-in { from { opacity: 0; transform: translateX(14px); } }
.calc canvas { width: 100%; height: 300px; border: 1px solid #00ff4130; border-radius: 4px; background: #010a03; }
.calc dl { display: grid; grid-template-columns: repeat(3, auto minmax(0, 1fr)); gap: 2px 8px; margin: 0; font-size: 10.5px; line-height: 1.35; }
.calc dt { color: #00ff4199; }
.calc dd { position: relative; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: clip; font-variant-numeric: tabular-nums; }
.calc dd i { position: absolute; left: 0; bottom: 0; height: 1px; background: #00ff41aa; }
/* 항상 맨 아래(최신 줄)를 보여 주고 스크롤바는 숨긴다 */
.tape { height: 180px; overflow-y: auto; scrollbar-width: none; margin: 0 0 10px; padding: 10px 12px; list-style: none; background: #010a03; border: 1px solid #00ff4130; border-radius: 4px; color: #00ff41; }
.tape::-webkit-scrollbar { display: none; }
.tape li + li { margin-top: 1.5em; }
.tape li.q { color: #00ff4199; }
.tape li:last-child::after { content: "▌"; margin-left: 2px; animation: caret 1s steps(1) infinite; }
@keyframes caret { 50% { opacity: 0; } }
.questions { display: grid; gap: 6px; }
.questions button { text-align: left; padding: 6px 10px; border: 1px solid #00ff4144; border-radius: 4px; background: #00ff410a; color: inherit; font: inherit; text-shadow: inherit; cursor: pointer; }
.questions button:hover:not(:disabled) { background: #00ff411f; border-color: #00ff4188; }
.questions button.asked { border-color: #00ff4122; color: #00ff4188; }
.questions button:disabled { opacity: .4; cursor: default; }

.let-there-be-light { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; background: #fff; color: #0b0b0b; cursor: default; transition-property: opacity; transition-timing-function: ease-in-out; }
/* 고조음처럼 처음엔 천천히, 끝으로 갈수록 빠르게 하얘진다 */
.let-there-be-light.rising { transition-timing-function: cubic-bezier(.55, 0, .9, .45); }
.let-there-be-light.leaving { transition-timing-function: ease-in-out; }
.ltbl-stage { position: absolute; inset: 0; display: grid; place-items: center; }
/* 등장 순간: 한 프레임 검게 번쩍 → 충격파 고리 → 화면 흔들림. 흰 막 자체는 건드리지 않는다 */
.ltbl-stage.hit { animation: ltbl-shake .6s .05s cubic-bezier(.3, .7, .4, 1) both; }
@keyframes ltbl-shake { 0% { transform: translate(0, 0); } 10% { transform: translate(-14px, 9px); } 22% { transform: translate(12px, -8px); } 36% { transform: translate(-8px, 5px); } 52% { transform: translate(5px, -3px); } 70% { transform: translate(-2px, 1px); } 100% { transform: none; } }
.ltbl-flash { position: absolute; inset: -40px; background: #000; pointer-events: none; animation: ltbl-flash .09s steps(1, end) both; }
@keyframes ltbl-flash { 0% { opacity: 1; } 100% { opacity: 0; } }
.ltbl-shock { position: absolute; left: 50%; top: 50%; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: 50%; border: 3px solid #0b0b0b; opacity: 0; pointer-events: none; animation: ltbl-ring 1.1s .05s cubic-bezier(.1, .8, .3, 1) both; }
@keyframes ltbl-ring { 0% { opacity: .7; transform: scale(.2); border-width: 10px; } 100% { opacity: 0; transform: scale(60); border-width: .2px; } }
.ltbl-title { position: relative; display: grid; justify-items: center; font-family: "Noto Serif KR", "Nanum Myeongjo", "Batang", "바탕", "Times New Roman", serif; text-align: center; animation: ltbl-thud .9s cubic-bezier(.2, .9, .3, 1) both; }
.ltbl-title strong { margin-top: .05em; font-size: clamp(56px, 9vw, 128px); font-weight: 600; line-height: 1.05; letter-spacing: .32em; padding-left: .32em; }
.ltbl-title i { width: min(46vw, 560px); height: 1px; margin: .9em 0 0; background: linear-gradient(90deg, transparent, #0b0b0b 25%, #0b0b0b 75%, transparent); }
/* "그러자 빛이 있었다"는 제목 아래에 띄워 놓아, 나타날 때 "빛이 있으라"의 자리가 움직이지 않게 한다 */
.ltbl-title p { position: absolute; top: calc(100% + .45em); left: 50%; translate: -50% 0; width: max-content; margin: 0; font-size: clamp(20px, 2.8vw, 36px); letter-spacing: .14em; animation: ltbl-thud-soft .8s cubic-bezier(.2, .9, .3, 1) both, ltbl-shake-soft .45s cubic-bezier(.3, .7, .4, 1) both; }
@keyframes ltbl-thud { 0% { opacity: 0; transform: scale(1.12); filter: blur(6px); } 35% { opacity: 1; transform: scale(.985); filter: none; } 55% { transform: scale(1.006) translateY(1px); } 100% { opacity: 1; transform: none; } }
@keyframes ltbl-thud-soft { 0% { opacity: 0; filter: blur(4px); } 40% { opacity: 1; filter: none; } 100% { opacity: 1; } }
@keyframes ltbl-shake-soft { 10% { transform: translate(-5px, 3px); } 30% { transform: translate(4px, -2px); } 55% { transform: translate(-2px, 1px); } 100% { transform: none; } }
/* 맨 아래 터미널 프롬프트: 누르면 오디세이로 돌아간다 */
.ltbl-prompt { position: absolute; left: 50%; bottom: 7vh; transform: translateX(-50%); padding: 6px 14px; border: 0; background: none; color: #0b0b0b; font: 600 30px/1 ui-monospace, Consolas, monospace; cursor: default; animation: ltbl-prompt-in 1.2s ease-out both; }
.ltbl-prompt span { animation: caret 1s steps(1) infinite; }
.ltbl-prompt:focus-visible { outline: 1px solid #0b0b0b; outline-offset: 4px; }
@keyframes ltbl-prompt-in { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .ltbl-stage.hit, .ltbl-title, .ltbl-title p, .ltbl-shock, .ltbl-flash, .ltbl-prompt { animation-duration: .01s; }
}
</style>
