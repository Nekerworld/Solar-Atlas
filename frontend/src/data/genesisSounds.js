import { bus, burst, chord, ctx, glide, playSound, registerSounds, soundReady, tone } from "./sound";

// Genesis 효과음: 별 상태에 따라 바뀌는 드론 + 진화 단계 전환음
registerSounds({
  stage: () => chord([330, 495, 660], 1.4, { type: "sine", gain: 0.05, spread: 0.08, attack: 0.1 }),
  leaveMain: () => { tone(330, 1.6, { type: "sine", gain: 0.06, to: 220 }); tone(495, 1.6, { type: "sine", gain: 0.04, to: 330 }); },
  engulf: () => { tone(60, 2.2, { type: "sine", gain: 0.6, to: 25 }); burst(2, { freq: 600, q: 0.5, type: "lowpass", gain: 0.45, to: 60, attack: 0.02 }); burst(0.6, { freq: 2500, q: 1, gain: 0.08, to: 600, delay: 0.05 }); },
  redGiant: () => { tone(55, 3, { type: "sawtooth", gain: 0.06, attack: 0.8 }); chord([110, 138.6, 165], 3, { type: "sine", gain: 0.08, attack: 0.8 }); },
  supernova: () => { burst(3.5, { freq: 900, q: 0.4, type: "lowpass", gain: 0.7, to: 40, attack: 0.005 }); tone(48, 4, { type: "sine", gain: 0.7, to: 18 }); burst(1.2, { freq: 4000, q: 0.8, gain: 0.12, to: 500, delay: 0.02 }); },
  collapse: () => { tone(140, 2.4, { type: "sine", gain: 0.12, to: 40, attack: 0.3 }); },
  pulsar: () => { [0, 0.18, 0.36, 0.54].forEach(d => tone(2200, 0.05, { type: "square", gain: 0.03, delay: d })); },
  whiteDwarf: () => { [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 2.4, { type: "sine", gain: 0.035, delay: i * 0.12, attack: 0.05 })); },
});

// 단계 전환음은 쓰지 않는다(거슬려서 모두 뺐다). 부르는 곳이 남아 있어 빈 함수로 둔다
export function playGenesisStage() {}

// 드론: 별이 클수록 낮고 붉게, 백색왜성은 맑고 차가운 고음
let drone = null;
function build() {
  const amp = ctx.createGain();
  amp.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 600;
  const oscs = [1, 1.5, 2.01].map((ratio) => {
    const osc = ctx.createOscillator();
    osc.type = ratio === 1 ? "sawtooth" : "sine";
    osc.connect(filter);
    osc.start();
    return { osc, ratio };
  });
  const shimmer = ctx.createOscillator();
  const shimmerGain = ctx.createGain();
  shimmer.frequency.value = 2400;
  shimmerGain.gain.value = 0;
  shimmer.connect(shimmerGain).connect(amp);
  shimmer.start();
  filter.connect(amp).connect(bus.ambience);
  return { amp, filter, oscs, shimmerGain };
}

export function updateGenesisDrone(on, radius = 0.16, speed = 1) {
  if (!soundReady()) return;
  drone ??= build();
  const size = Math.max(0.05, radius) / 0.16; // 지금 태양 = 1
  const base = Math.min(220, 82 / size ** 0.6) * (0.97 + Math.min(speed, 8) * 0.01);
  for (const { osc, ratio } of drone.oscs) glide(osc.frequency, base * ratio, 0.4);
  glide(drone.filter.frequency, size > 1.5 ? 350 : size < 0.5 ? 1800 : 700, 0.6);
  glide(drone.shimmerGain.gain, size < 0.5 ? 0.25 : 0, 0.8);
  glide(drone.amp.gain, on ? 0.06 : 0, on ? 0.8 : 0.3);
}
