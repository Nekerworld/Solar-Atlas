import { preferences } from "./preferences";

// 앱 공용 효과음 엔진: 파일 없이 Web Audio로 합성한다.
// 모드마다 registerSounds({ 이름: () => {...} })로 소리를 등록하고 playSound(이름)으로 낸다.
// 버스: effects(효과음) · ambience(엔진·환경음) → muffle(먹먹하게 하는 필터) → 출력
export let ctx = null;
export let bus = null;
let noiseBuffer = null;
const sounds = {};

function context() {
  if (ctx) return ctx;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  ctx = new AudioContextClass();
  const muffle = ctx.createBiquadFilter();
  muffle.type = "lowpass";
  muffle.frequency.value = 20000;
  muffle.connect(ctx.destination);
  const effects = ctx.createGain();
  const ambience = ctx.createGain();
  effects.connect(muffle);
  ambience.connect(muffle);
  bus = { effects, ambience, muffle };
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  applyVolumes();
  return ctx;
}

export function applyVolumes() {
  if (!bus) return;
  const off = preferences.effectsMuted ? 0 : 1;
  const master = (preferences.masterVolume ?? 100) / 100;
  bus.effects.gain.value = off * master * (preferences.effectsVolume ?? 80) / 100;
  bus.ambience.gain.value = off * master * (preferences.ambienceVolume ?? 70) / 100;
}

// 브라우저 정책: 사용자가 처음 누르거나 클릭한 뒤에야 소리를 낼 수 있다
export function unlockSound() {
  const audio = context();
  if (audio && audio.state === "suspended") audio.resume();
}

export function soundReady() {
  return Boolean(ctx && ctx.state === "running");
}

export function noiseSource() {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  return source;
}

// ── 단발음 재료 ──
export function tone(freq, duration, { type = "sine", gain = 0.2, to = null, delay = 0, attack = 0.005, out = null } = {}) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(amp).connect(out || bus.effects);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

export function burst(duration, { freq = 1000, q = 1, type = "bandpass", gain = 0.3, to = null, delay = 0, attack = 0.005 } = {}) {
  const t = ctx.currentTime + delay;
  const source = noiseSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + duration);
  filter.Q.value = q;
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.connect(filter).connect(amp).connect(bus.effects);
  source.start(t, Math.random());
  source.stop(t + duration + 0.05);
}

export function chord(freqs, duration, options = {}) {
  freqs.forEach((freq, index) => tone(freq, duration, { ...options, delay: (options.delay || 0) + index * (options.spread ?? 0) }));
}

export function glide(param, value, time = 0.15) {
  param.setTargetAtTime(value, ctx.currentTime, time);
}

export function registerSounds(map) {
  Object.assign(sounds, map);
}

// UI 소리(클릭·호버·틱)는 「UI 효과음」을 끄면 나지 않는다
const UI_SOUNDS = new Set(["click", "hover", "tick", "open", "close"]);
let specificAt = -1;
export function playSound(name, ...args) {
  if (!UI_SOUNDS.has(name)) specificAt = performance.now();
  if (!soundReady() || !sounds[name]) return;
  if (UI_SOUNDS.has(name) && preferences.uiSounds === false) return;
  applyVolumes();
  sounds[name](...args);
}

// ── 공용 소리 ──
registerSounds({
  click: () => tone(1500, 0.06, { type: "triangle", gain: 0.06 }),
  hover: () => tone(3200, 0.02, { type: "sine", gain: 0.012 }),
  tick: () => tone(2400, 0.03, { type: "square", gain: 0.022 }),
  open: () => { tone(500, 0.22, { type: "sine", gain: 0.05, to: 1100 }); burst(0.2, { freq: 3000, q: 3, gain: 0.02, to: 5000 }); },
  close: () => { tone(1100, 0.2, { type: "sine", gain: 0.05, to: 500 }); burst(0.18, { freq: 5000, q: 3, gain: 0.02, to: 2500 }); },
  info: () => tone(1050, 0.25, { type: "sine", gain: 0.08 }),
  success: () => chord([880, 1320], 0.35, { type: "sine", gain: 0.08, spread: 0.08 }),
  warn: () => { tone(620, 0.14, { type: "square", gain: 0.05 }); tone(620, 0.14, { type: "square", gain: 0.05, delay: 0.18 }); },
  danger: () => tone(300, 0.3, { type: "triangle", gain: 0.09, to: 180 }),
  send: () => burst(0.25, { freq: 1200, q: 1.5, gain: 0.12, to: 5000, attack: 0.03 }),
  arrive: () => { tone(1320, 0.3, { type: "sine", gain: 0.07 }); tone(1760, 0.45, { type: "sine", gain: 0.06, delay: 0.1 }); },
  modeHover: () => tone(2000, 0.03, { type: "sine", gain: 0.02 }),
  modeOpen: () => { chord([392, 587], 0.4, { type: "sine", gain: 0.05, spread: 0.05 }); burst(0.35, { freq: 1500, q: 2, gain: 0.03, to: 4000 }); },
  modeClose: () => { chord([587, 392], 0.3, { type: "sine", gain: 0.05, spread: 0.04 }); },
  modeGo: () => { burst(0.9, { freq: 300, q: 0.7, gain: 0.25, to: 3500, attack: 0.15 }); tone(220, 0.9, { type: "sine", gain: 0.08, to: 660, attack: 0.1 }); },
  ready: () => { [523, 784, 1047].forEach((f, i) => tone(f, 0.7, { type: "sine", gain: 0.06, delay: i * 0.1 })); },
  page: () => { burst(0.12, { freq: 2500, q: 0.8, gain: 0.08, to: 900 }); tone(1800, 0.05, { type: "sine", gain: 0.02, delay: 0.05 }); },
  rewind: () => { tone(300, 0.45, { type: "sawtooth", gain: 0.03, to: 1600 }); burst(0.45, { freq: 800, q: 2, gain: 0.06, to: 4000 }); },
  save: () => chord([660, 990], 0.25, { type: "triangle", gain: 0.06, spread: 0.06 }),
  play: () => { tone(880, 0.08, { type: "triangle", gain: 0.06 }); tone(1320, 0.12, { type: "triangle", gain: 0.06, delay: 0.07 }); },
  pause: () => { tone(1320, 0.08, { type: "triangle", gain: 0.06 }); tone(880, 0.12, { type: "triangle", gain: 0.06, delay: 0.07 }); },
});

// 버튼 공통: 누르면 딸깍, 탭은 틱, 마우스를 올리면 아주 작은 틱.
// data-sound="none"이면 생략, data-sound="이름"이면 그 소리.
let hovered = null;
export function installGlobalSounds() {
  window.addEventListener("pointerdown", unlockSound, true);
  window.addEventListener("keydown", unlockSound, true);
  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("button, [role=tab], summary, input[type=checkbox], select");
    if (!button || button.disabled) return;
    const own = button.closest("[data-sound]")?.dataset.sound;
    if (own === "none") return;
    if (own) return playSound(own);
    // 버튼이 자기 소리(재생·저장 등)를 내면 공통 딸깍은 생략한다
    const clickedAt = performance.now();
    setTimeout(() => {
      if (specificAt >= clickedAt) return;
      playSound(button.getAttribute("role") === "tab" || button.type === "checkbox" ? "tick" : "click");
    }, 0);
  }, true);
  document.addEventListener("mouseover", (event) => {
    const button = event.target.closest?.("button");
    if (button && button !== hovered && !button.disabled && button.closest("[data-sound]")?.dataset.sound !== "none") playSound("hover");
    hovered = button;
  });
}
