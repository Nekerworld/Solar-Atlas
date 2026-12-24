import { applyVolumes, bus, burst, chord, ctx, noiseSource, playSound, registerSounds, tone, unlockSound } from "../../data/sound";
import { assetUrl } from "../../assetUrl";

export const unlockOdysseyAudio = unlockSound;
let loops = null;

// 녹음 효과음(출처는 public/audio/odyssey/NOTICE.md): 엔진·부스터 루프는 유튜브 원본(업로더 허락),
// 이착륙·충돌·부스터 점화 단발음은 Kenney "Sci-fi Sounds"(CC0). 못 불러오면 합성음만 난다.
const SAMPLE_FILES = {
  engine: "engine-loop", boost: "boost-loop", warp: "warp-loop", boostBang: "explosionCrunch_000",
  ignite: "thrusterFire_001", touchdown: "impactMetal_001", gearLock: "impactMetal_000", gearDown: "doorOpen_001", gearUp: "doorClose_001",
  crash: "lowFrequency_explosion_000",
};
const samples = {};
let samplesLoading = false;
function loadSamples() {
  if (samplesLoading) return;
  samplesLoading = true;
  for (const [name, file] of Object.entries(SAMPLE_FILES)) {
    fetch(assetUrl(`/audio/odyssey/${file}.ogg`)).then((res) => res.arrayBuffer()).then((data) => ctx.decodeAudioData(data))
      .then((buffer) => { samples[name] = buffer; if (loops) attachSampleLoop(name); }).catch(() => {});
  }
}
// 단발 재생: 불러왔으면 true
function sample(name, { gain = 0.5, rate = 1, delay = 0 } = {}) {
  const buffer = samples[name];
  if (!buffer || !bus) return false;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(amp).connect(bus.effects);
  src.start(ctx.currentTime + delay);
  return true;
}
// 루프 재생: 각 루프의 gain 노드 아래에 붙인다(음량은 updateOdysseyAudio가 조절)
const sampleLoops = {};
const LOOP_SAMPLES = ["engine", "boost", "warp"];
// 워프 루프는 원본보다 음높이를 약간 올려 재생한다(≈ +1.5반음)
const WARP_LOOP_RATE = 1.09;
function attachSampleLoop(name) {
  if (!LOOP_SAMPLES.includes(name) || sampleLoops[name] || !samples[name]) return;
  const src = ctx.createBufferSource();
  src.buffer = samples[name];
  src.loop = true;
  const amp = ctx.createGain();
  amp.gain.value = 0;
  src.connect(amp).connect(bus.ambience);
  src.start();
  sampleLoops[name] = { src, amp };
}

// 오디세이 효과음: 나머지는 Web Audio로 합성한다.
// 연속음(엔진·바람·워프·열·앰비언트·스캔)은 매 프레임 update(snapshot)로, 단발음은 play(name)로.
const SOUNDS = {
  // HUD·조종석
  select: () => tone(1500, 0.07, { type: "triangle", gain: 0.08 }),
  lockStart: () => tone(1100, 0.06, { type: "square", gain: 0.05 }),
  lock: () => { tone(1320, 0.07, { type: "square", gain: 0.06 }); tone(1760, 0.1, { type: "square", gain: 0.06, delay: 0.09 }); },
  unlock: () => tone(1200, 0.18, { type: "triangle", gain: 0.07, to: 500 }),
  holoOpen: () => { tone(400, 0.35, { type: "sine", gain: 0.06, to: 1600 }); burst(0.3, { freq: 3000, q: 4, gain: 0.03, to: 6000 }); },
  holoClose: () => { tone(1600, 0.3, { type: "sine", gain: 0.06, to: 400 }); burst(0.25, { freq: 5000, q: 4, gain: 0.03, to: 2000 }); },
  mapOpen: () => { chord([520, 780], 0.4, { type: "sine", gain: 0.05, spread: 0.06 }); burst(0.4, { freq: 2000, q: 2, gain: 0.03, to: 5000 }); },
  mapClose: () => { chord([780, 520], 0.3, { type: "sine", gain: 0.05, spread: 0.05 }); burst(0.3, { freq: 5000, q: 2, gain: 0.03, to: 1500 }); },
  // 알림
  // 비행
  boostOn: () => { sample("boostBang", { gain: 0.55, rate: 1.1 }); burst(0.9, { freq: 300, q: 0.8, gain: 0.35, to: 2500, attack: 0.25 }); tone(90, 0.9, { type: "sawtooth", gain: 0.06, to: 220, attack: 0.2 }); },
  boostOff: () => burst(0.8, { freq: 1800, q: 0.8, gain: 0.2, to: 200, attack: 0.02 }),
  thruster: () => burst(0.12, { freq: 4500, q: 0.7, type: "highpass", gain: 0.06 }),
  // 워프 진입: 짧게 빨려 들어가는 역방향 스웰 → 낮은 붐 + 서브 쿵 → 빛나는 잔향. 워프 중에는 터널 굉음 루프가 이어진다
  warpEnter: () => {
    burst(0.45, { freq: 250, q: 0.7, gain: 0.35, to: 7000, attack: 0.4 });
    tone(220, 0.45, { type: "sawtooth", gain: 0.05, to: 1400, attack: 0.4 });
    tone(95, 2.2, { type: "sine", gain: 0.65, to: 26, attack: 0.01, delay: 0.42 });
    burst(1.8, { freq: 900, q: 0.4, type: "lowpass", gain: 0.55, to: 70, delay: 0.42 });
    chord([1318.5, 1975.5, 2637], 1.4, { type: "sine", gain: 0.035, delay: 0.5, spread: 0.05 });
  },
  // 워프 이탈: 빠르게 내려앉는 휙 소리 + 부드러운 쿵 + 내려가는 반짝임
  warpExit: () => {
    burst(1.1, { freq: 5000, q: 0.6, gain: 0.28, to: 180 });
    tone(140, 0.9, { type: "sine", gain: 0.35, to: 40, attack: 0.01, delay: 0.15 });
    tone(2400, 0.9, { type: "sine", gain: 0.04, to: 600 });
  },
  // 행성
  gravityWell: () => { tone(55, 1.6, { type: "sine", gain: 0.45, attack: 0.3 }); tone(110, 1.4, { type: "triangle", gain: 0.08, attack: 0.3 }); chord([660, 990], 0.6, { type: "sine", gain: 0.05, delay: 0.5, spread: 0.12 }); },
  atmosphereEntry: () => { burst(2.5, { freq: 250, q: 0.5, type: "lowpass", gain: 0.6, to: 900, attack: 0.05 }); tone(45, 1.5, { type: "sine", gain: 0.4 }); },
  atmosphereExit: () => burst(1.5, { freq: 900, q: 0.6, gain: 0.15, to: 120 }),
  cloud: () => burst(1.6, { freq: 1200, q: 0.4, gain: 0.18, attack: 0.4 }),
  // 착륙
  altitudeBeep: () => tone(1400, 0.06, { type: "sine", gain: 0.07 }),
  dangerBeep: () => tone(880, 0.09, { type: "square", gain: 0.06 }),
  landRefused: () => { tone(330, 0.12, { type: "square", gain: 0.07 }); tone(260, 0.2, { type: "square", gain: 0.07, delay: 0.13 }); },
  gear: () => { sample("gearDown", { gain: 0.5 }); sample("gearLock", { gain: 0.45, delay: 0.6 }); burst(0.08, { freq: 2500, q: 3, gain: 0.25 }); tone(160, 0.5, { type: "sawtooth", gain: 0.05, to: 240, delay: 0.05, attack: 0.05 }); burst(0.1, { freq: 1800, q: 3, gain: 0.3, delay: 0.6 }); },
  touchdown: () => { sample("touchdown", { gain: 0.8 }); tone(70, 0.6, { type: "sine", gain: 0.7, to: 35 }); burst(0.35, { freq: 300, q: 0.6, type: "lowpass", gain: 0.5 }); burst(0.5, { freq: 900, q: 2, gain: 0.08, delay: 0.1, to: 400 }); tone(220, 1.2, { type: "sawtooth", gain: 0.04, to: 60, delay: 0.25 }); },
  takeoff: () => { sample("ignite", { gain: 0.9 }); sample("gearUp", { gain: 0.4, delay: 0.8 }); burst(0.15, { freq: 2000, q: 1, gain: 0.3 }); burst(1.8, { freq: 200, q: 0.5, type: "lowpass", gain: 0.5, to: 1200, attack: 0.1 }); tone(60, 1.5, { type: "sawtooth", gain: 0.08, to: 140, attack: 0.1 }); },
  // 지형 충돌: 세기(0~1)에 따라 낮은 '쾅'과 금속성 울림, 긁히는 소리
  crash: (strength = 0.5) => {
    const k = Math.max(0.15, Math.min(1, strength));
    sample("crash", { gain: 0.4 + 0.6 * k, rate: 1.15 - 0.3 * k });
    tone(55 + 25 * (1 - k), 0.5 + 0.5 * k, { type: "sine", gain: 0.5 + 0.4 * k, to: 28 });
    burst(0.25 + 0.3 * k, { freq: 220, q: 0.5, type: "lowpass", gain: 0.55 * k + 0.15 });
    burst(0.4 + 0.4 * k, { freq: 1400, q: 3, gain: 0.08 + 0.12 * k, delay: 0.03, to: 500 });
    tone(310, 0.6 * k + 0.1, { type: "sawtooth", gain: 0.03 + 0.04 * k, to: 140, delay: 0.02 });
  },
  // 이륙 가능: 여객기 좌석벨트 알림처럼 은은한 '띵—'(두 음이 겹친 부드러운 종소리, 길게 잦아든다)
  takeoffReady: () => {
    tone(1318.5, 1.6, { type: "sine", gain: 0.09, attack: 0.01 });
    tone(659.3, 1.8, { type: "sine", gain: 0.05, attack: 0.01 });
    tone(2637, 0.5, { type: "sine", gain: 0.012, attack: 0.005 });
  },
  landCancel: () => chord([990, 740], 0.18, { type: "triangle", gain: 0.07, spread: 0.1 }),
  // 탐사
  scanTick: () => tone(2600, 0.04, { type: "sine", gain: 0.04 }),
  scanDone: () => { [1200, 1500, 1800, 2400].forEach((f, i) => tone(f, 0.08, { type: "square", gain: 0.04, delay: i * 0.06 })); tone(2400, 0.4, { type: "sine", gain: 0.05, delay: 0.26 }); },
  discovered: () => { [784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.9, { type: "sine", gain: 0.07, delay: i * 0.09 })); tone(3136, 1.2, { type: "triangle", gain: 0.02, delay: 0.36 }); },
  approached: () => chord([392, 494, 587], 1.2, { type: "sine", gain: 0.07, spread: 0.07 }),
  landed: () => chord([392, 494, 587, 784], 1.4, { type: "sine", gain: 0.07, spread: 0.07 }),
  scanned: () => chord([392, 494, 587, 784, 988], 1.6, { type: "sine", gain: 0.065, spread: 0.07 }),
  mission: () => {
    [[523, 0], [659, 0.14], [784, 0.28], [1047, 0.42]].forEach(([f, d]) => tone(f, 0.5, { type: "triangle", gain: 0.1, delay: d }));
    chord([523, 659, 784, 1047, 1319], 2.8, { type: "sine", gain: 0.07, delay: 0.6, attack: 0.05 });
    tone(131, 2.5, { type: "sine", gain: 0.25, delay: 0.6 });
  },
  viewpoint: () => { chord([294, 440, 554, 659, 880], 4, { type: "sine", gain: 0.06, spread: 0.25, attack: 0.8 }); tone(1760, 3, { type: "sine", gain: 0.015, delay: 1, attack: 1 }); },
  sonar: () => { tone(1250, 0.5, { type: "sine", gain: 0.05 }); tone(1250, 0.6, { type: "sine", gain: 0.015, delay: 0.18 }); },
  // 사진
  photoOn: () => tone(700, 0.3, { type: "sine", gain: 0.05, to: 350 }),
  photoOff: () => tone(350, 0.3, { type: "sine", gain: 0.05, to: 700 }),
  shutter: () => { burst(0.03, { freq: 4000, q: 1, gain: 0.5 }); burst(0.05, { freq: 2500, q: 1.5, gain: 0.35, delay: 0.07 }); tone(180, 0.05, { type: "square", gain: 0.06, delay: 0.07 }); },
};

registerSounds(SOUNDS);
export const playOdysseySound = playSound;

// ── 연속음 ──
function loop(build) {
  const amp = ctx.createGain();
  amp.gain.value = 0;
  const parts = build(amp);
  return { amp, ...parts };
}

function createLoops() {
  // 엔진: 낮은 사인(몸으로 느끼는 저음) + 삼각파 웅웅거림 + 저역 통과 노이즈(럼블).
  // 부스트 때는 대역 통과 노이즈(포효)가 커지고 음높이가 살짝 올라간다(도플러·부하감). 예전의 톱니파 두 개는 거칠게 들렸다.
  const engine = loop((amp) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    filter.Q.value = 0.9;
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = "sine";
    b.type = "triangle";
    a.frequency.value = 38;
    b.frequency.value = 76.4;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.35;
    const rumble = noiseSource();
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 180;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.6;
    const hiss = noiseSource();
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = "bandpass";
    hissFilter.frequency.value = 700;
    hissFilter.Q.value = 0.6;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0;
    a.connect(filter);
    b.connect(bGain).connect(filter);
    rumble.connect(rumbleFilter).connect(rumbleGain).connect(filter);
    filter.connect(amp);
    // 포효는 저역 통과를 거치지 않고 따로 더한다(부스트 때 밝게 들리도록)
    hiss.connect(hissFilter).connect(hissGain).connect(amp);
    amp.connect(bus.ambience);
    a.start(); b.start(); rumble.start(); hiss.start();
    return { filter, a, b, hissGain, hissFilter, rumbleFilter };
  });
  // 활주 배기음: 제트 포효(대역 통과 노이즈) + 터빈 휘파람(톱니파) + 저음 진동.
  // 활주 속력이 이륙 속력에 가까워질수록 음높이·밝기·크기가 함께 올라가 고조된다.
  const exhaust = loop((amp) => {
    const roar = noiseSource();
    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = "bandpass";
    roarFilter.frequency.value = 300;
    roarFilter.Q.value = 0.7;
    const roarGain = ctx.createGain();
    roarGain.gain.value = 1;
    const whine = ctx.createOscillator();
    whine.type = "sawtooth";
    whine.frequency.value = 180;
    const whineFilter = ctx.createBiquadFilter();
    whineFilter.type = "lowpass";
    whineFilter.frequency.value = 900;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.05;
    const thump = ctx.createOscillator();
    thump.type = "sine";
    thump.frequency.value = 42;
    const thumpGain = ctx.createGain();
    thumpGain.gain.value = 0.5;
    roar.connect(roarFilter).connect(roarGain).connect(amp);
    whine.connect(whineFilter).connect(whineGain).connect(amp);
    thump.connect(thumpGain).connect(amp);
    amp.connect(bus.ambience);
    roar.start(); whine.start(); thump.start();
    return { roarFilter, whine, whineFilter, whineGain, thump };
  });
  const wind = loop((amp) => {
    const source = noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.7;
    filter.frequency.value = 500;
    source.connect(filter).connect(amp).connect(bus.ambience);
    source.start();
    return { filter };
  });
  const heat = loop((amp) => {
    const source = noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 400;
    source.connect(filter).connect(amp).connect(bus.ambience);
    source.start(0, 0.7);
    return { filter };
  });
  const warp = loop((amp) => {
    const osc = ctx.createOscillator();
    const shimmer = ctx.createOscillator();
    osc.type = "sine";
    shimmer.type = "triangle";
    osc.frequency.value = 200;
    shimmer.frequency.value = 2400;
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.15;
    const rumble = noiseSource();
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 120;
    osc.connect(amp);
    shimmer.connect(shimmerGain).connect(amp);
    rumble.connect(rumbleFilter).connect(amp);
    amp.connect(bus.ambience);
    osc.start(); shimmer.start(); rumble.start();
    return { osc, shimmer, rumbleFilter };
  });
  const pad = loop((amp) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 700;
    [55, 82.4, 110.3, 164.6].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.05 + Math.random() * 0.08;
      lfoGain.gain.value = freq * 0.004;
      lfo.connect(lfoGain).connect(osc.frequency);
      osc.connect(filter);
      osc.start(); lfo.start();
    });
    filter.connect(amp).connect(bus.ambience);
    return {};
  });
  const scan = loop((amp) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 400;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 9;
    lfoGain.gain.value = 30;
    lfo.connect(lfoGain).connect(osc.frequency);
    osc.connect(amp).connect(bus.effects);
    osc.start(); lfo.start();
    return { osc };
  });
  return { engine, exhaust, wind, heat, warp, pad, scan };
}

function glide(param, value, time = 0.15) {
  param.setTargetAtTime(value, ctx.currentTime, time);
}

// 지난 프레임과 비교해 단발음을 고른다
let last = null;
let beepTimer = 0;
let sonarTimer = 0;
let thrusterTimer = 0;
let lastScanRows = 0;
let refusePlayed = false;

export function updateOdysseyAudio(s, dt) {
  if (!ctx || ctx.state !== "running") return;
  applyVolumes();
  if (!loops) { loops = createLoops(); loadSamples(); LOOP_SAMPLES.forEach(attachSampleLoop); }
  const quiet = s.photo || !s.active;
  // 사진 모드·일시정지·구름 속은 소리가 먹먹해진다
  glide(bus.muffle.frequency, quiet ? 700 : s.inCloud ? 1800 : 20000, 0.2);

  const { engine, exhaust, wind, heat, warp, pad, scan } = loops;
  const thrust = s.landed ? 0.05 : Math.min(1, Math.abs(s.throttle) * 0.7 + (s.boosting ? 0.6 : 0) + Math.min(0.3, s.speed / 3000));
  // 녹음 엔진 루프가 있으면 합성 엔진은 바탕으로만 남긴다
  const synthEngine = sampleLoops.engine ? 0.5 : 1;
  glide(engine.amp.gain, quiet ? 0 : (s.warping ? 0.03 : 0.05 + thrust * 0.16) * (s.landed ? 0.4 : 1) * synthEngine);
  glide(engine.filter.frequency, 180 + thrust * 520);
  glide(engine.rumbleFilter.frequency, 120 + thrust * 260);
  // 부스트: 음높이 +18%(도플러 느낌), 포효 대역이 위로 열린다
  const pitch = s.boosting ? 1.18 : 1;
  glide(engine.a.frequency, (34 + thrust * 16) * pitch, s.boosting ? 0.6 : 0.4);
  glide(engine.b.frequency, (68.4 + thrust * 32) * pitch, s.boosting ? 0.6 : 0.4);
  glide(engine.hissGain.gain, s.landed ? 0 : 0.015 + thrust * 0.04 + (s.boosting ? 0.32 : 0), s.boosting ? 0.25 : 0.5);
  glide(engine.hissFilter.frequency, s.boosting ? 1500 : 650, 0.5);
  // 녹음 엔진 루프: 추력에 따라 크기·재생 속도(음높이)가 오르고, 부스터 루프는 부스트 때만 겹친다
  const sl = sampleLoops;
  const engineOn = !quiet && !s.warping;
  if (sl.engine) { glide(sl.engine.amp.gain, engineOn ? (s.landed ? 0.06 : 0.1 + thrust * 0.25) : 0, 0.3); glide(sl.engine.src.playbackRate, (0.9 + thrust * 0.2) * (s.boosting ? 1.06 : 1), 0.4); }
  if (sl.boost) { glide(sl.boost.amp.gain, engineOn && s.boosting ? 0.3 : 0, s.boosting ? 0.25 : 0.6); glide(sl.boost.src.playbackRate, 0.95 + thrust * 0.1, 0.4); }
  // 활주 배기음: rollRatio = 활주 속력 / 이륙 속력(0~1+), rollPush = 추력(전진 0.4, 부스터 1)
  const rollRatio = Math.min(1.2, s.rollRatio || 0);
  const rollPush = s.rollPush || 0;
  const rolling = !quiet && (rollRatio > 0.01 || rollPush > 0);
  glide(exhaust.amp.gain, rolling ? 0.04 + rollPush * 0.12 + rollRatio * 0.2 : 0, rolling ? 0.25 : 0.8);
  glide(exhaust.roarFilter.frequency, 260 + rollRatio * 1500 + rollPush * 300, 0.3);
  glide(exhaust.whine.frequency, 160 + rollRatio * 720 + rollPush * 120, 0.35);
  glide(exhaust.whineFilter.frequency, 700 + rollRatio * 2600, 0.3);
  glide(exhaust.whineGain.gain, 0.03 + rollRatio * 0.07, 0.3);
  glide(exhaust.thump.frequency, 38 + rollRatio * 22, 0.4);
  // 바람은 공기가 있을 때만
  glide(wind.amp.gain, quiet ? 0 : Math.min(0.5, s.wind * 0.9 + (s.inAtmosphere ? s.density * Math.min(1, s.speed / 400) * 0.12 : 0)), 0.3);
  glide(wind.filter.frequency, 300 + Math.min(2500, s.speed * 1.2));
  glide(heat.amp.gain, quiet ? 0 : Math.min(0.6, s.heat * 0.7), 0.2);
  glide(heat.filter.frequency, 250 + s.heat * 1200);
  // 워프: 차징 중엔 음이 올라가고 순항 중엔 얇은 고음
  const charge = s.warpChargeRatio;
  // 충전: 깊은 회전음이 점점 높아지며 차오른다(60 → 300 Hz, 반짝임 600 → 5000 Hz). 워프 중: 낮은 터널 굉음
  // 녹음 워프 루프(warp-loop.ogg)가 있으면 워프 중 소리는 그것으로, 합성음은 충전에만 쓴다. 없으면 합성 터널 굉음
  const warpSample = sampleLoops.warp;
  if (warpSample) { glide(warpSample.amp.gain, !quiet && s.warping && !s.orbiting ? 0.45 : 0, s.warping ? 0.4 : 0.8); warpSample.src.playbackRate.value = WARP_LOOP_RATE; }
  glide(warp.amp.gain, quiet ? 0 : s.warping ? (warpSample ? 0.02 : 0.11) : charge > 0 ? 0.05 + charge * charge * 0.16 : 0, 0.1);
  glide(warp.osc.frequency, s.warping ? 48 : 60 + charge * 240, 0.12);
  glide(warp.shimmer.frequency, s.warping ? 2600 : 600 + charge * 4400, 0.12);
  if (warp.rumbleFilter) glide(warp.rumbleFilter.frequency, s.warping ? 520 : 120 + charge * 300, 0.3);
  // 우주 공간의 적막: 대기 밖에서만 옅은 패드
  glide(pad.amp.gain, !s.active ? 0 : s.inAtmosphere ? 0.006 : 0.035, 1.5);
  // 스캔 스윕
  glide(scan.amp.gain, s.scanProgress > 0 && s.scanProgress < 1 && !quiet ? 0.035 : 0, 0.05);
  glide(scan.osc.frequency, 400 + s.scanProgress * 1600, 0.05);

  if (last && s.active) {
    if (s.boosting && !last.boosting) playOdysseySound("boostOn");
    if (!s.boosting && last.boosting && !s.warping) playOdysseySound("boostOff");
    if (s.warping && !last.warping) playOdysseySound("warpEnter");
    if (!s.warping && last.warping) playOdysseySound("warpExit");
    if (s.wellName && s.wellName !== last.wellName) playOdysseySound("gravityWell");
    if (s.atmosphereEntry) playOdysseySound("atmosphereEntry");
    if (!s.inAtmosphere && last.inAtmosphere && s.climbing) playOdysseySound("atmosphereExit");
    if (s.inCloud && !last.inCloud) playOdysseySound("cloud");
    if (s.navball !== last.navball) playOdysseySound(s.navball ? "holoClose" : "holoOpen");
    if (s.mapOpen !== last.mapOpen) playOdysseySound(s.mapOpen ? "mapOpen" : "mapClose");
    if (s.photo !== last.photo) playOdysseySound(s.photo ? "photoOn" : "photoOff");
    if (s.lockedId !== last.lockedId) playOdysseySound(s.lockedId ? "lock" : "unlock");
    else if (s.lockProgress > 0 && !(last.lockProgress > 0)) playOdysseySound("lockStart");
    // 착륙 단계
    if (s.landingPhase !== last.landingPhase) {
      if (s.landingPhase === "descend") playOdysseySound("gear");
      else if (s.landingPhase === "landed") playOdysseySound("touchdown");
      else if (s.landingPhase === "ascend") playOdysseySound("takeoff");
      else if (!s.landingPhase && last.landingPhase === "descend") playOdysseySound("landCancel");
    }
    // 착륙 거부: 이유가 있는데 착륙 키를 누르면 한 번
    if (s.landHeld && s.landReason && !refusePlayed) { playOdysseySound("landRefused"); refusePlayed = true; }
    if (!s.landHeld) refusePlayed = false;
    // 스러스터: 자세 입력이 새로 들어올 때 칙
    thrusterTimer -= dt;
    if (s.turning > 0.3 && last.turning <= 0.3 && thrusterTimer <= 0 && !s.warping) { playOdysseySound("thruster"); thrusterTimer = 0.15; }
    // 스캔 줄이 하나씩 드러날 때
    if (s.scanRows > lastScanRows && s.scanProgress < 1) playOdysseySound("scanTick");
  }
  lastScanRows = s.scanRows;

  // 고도 경고: 지면 가까이 내려가는 중이면 낮을수록 빨리
  beepTimer -= dt;
  if (s.active && !s.photo && s.altitude != null && s.altitude < 3000 && s.descentRate > 5 && !s.landingPhase && beepTimer <= 0) {
    const danger = s.descentRate > Math.max(40, s.altitude / 8);
    playOdysseySound(danger ? "dangerBeep" : "altitudeBeep");
    beepTimer = danger ? 0.18 : 0.25 + Math.max(0, s.altitude) / 3000 * 1.1;
  }
  // 목표 지점 소나: 가까울수록 간격이 좁다
  sonarTimer -= dt;
  if (s.active && !s.photo && !s.warping && s.waypointDistance != null && s.waypointDistance < 2000 && sonarTimer <= 0) {
    playOdysseySound("sonar");
    sonarTimer = 0.5 + Math.min(1, s.waypointDistance / 2000) * 3;
  }
  last = s;
}

export function stopOdysseyAudio() {
  last = null;
  if (!loops || !ctx) return;
  for (const part of [...Object.values(loops), ...Object.values(sampleLoops)]) part.amp.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
}

// 디버그용: 오디오가 켜졌는지와 연속음 음량
export function odysseyAudioState() {
  return { state: ctx?.state || "none", samples: Object.keys(samples), sampleLoops: Object.fromEntries(Object.entries(sampleLoops).map(([key, part]) => [key, +part.amp.gain.value.toFixed(3)])), loops: loops ? Object.fromEntries(Object.entries(loops).map(([key, part]) => [key, +part.amp.gain.value.toFixed(3)])) : null };
}
if (import.meta.env.DEV && typeof window !== "undefined") window.__odysseyAudio = odysseyAudioState;
