import { watch } from "vue";
import { store } from "./store";
import { viewMode } from "./viewMode";
import { SOLAR_SYSTEM_ID } from "./universeCatalog";
import { bus, ctx, glide, noiseSource, burst, chord, playSound, registerSounds, soundReady, tone } from "./sound";

// Universe 효과음: 천체 선택, 카메라 비행, 스케일 전환(태양계 ↔ 근방 항성 ↔ 은하), 블랙홀 드론
registerSounds({
  bodySelect: () => { tone(1250, 0.06, { type: "square", gain: 0.04 }); tone(1870, 0.14, { type: "sine", gain: 0.05, delay: 0.06 }); },
  flyStart: () => { burst(1.3, { freq: 250, q: 0.7, gain: 0.16, to: 2200, attack: 0.35 }); tone(180, 1.2, { type: "sine", gain: 0.05, to: 420, attack: 0.3 }); },
  flyArrive: () => { tone(660, 0.6, { type: "sine", gain: 0.05 }); tone(990, 0.8, { type: "sine", gain: 0.035, delay: 0.08 }); },
  scaleOut: () => { tone(220, 2.2, { type: "sine", gain: 0.3, to: 40, attack: 0.1 }); burst(2, { freq: 2500, q: 0.6, gain: 0.12, to: 120, attack: 0.2 }); chord([196, 294], 2.5, { type: "triangle", gain: 0.03, delay: 0.5, attack: 0.5 }); },
  scaleIn: () => { tone(40, 2, { type: "sine", gain: 0.3, to: 220, attack: 0.2 }); burst(1.8, { freq: 120, q: 0.6, gain: 0.12, to: 2500, attack: 0.4 }); chord([294, 440], 1.6, { type: "triangle", gain: 0.03, delay: 1.2, attack: 0.2 }); },
  zoomTick: () => tone(1800, 0.025, { type: "sine", gain: 0.015 }),
});

let drone = null;
function blackHoleDrone(on) {
  if (!soundReady()) return;
  if (!drone) {
    const amp = ctx.createGain();
    amp.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    const rumble = noiseSource();
    [32, 32.6, 48].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    });
    rumble.connect(filter);
    rumble.start();
    filter.connect(amp).connect(bus.ambience);
    drone = amp;
  }
  glide(drone.gain, on ? 0.18 : 0, on ? 1.2 : 0.5);
}

// solarScene이 매 프레임 블랙홀 렌즈를 쓰는지 알려 준다
let lensOn = false;
export function setBlackHoleNear(on) {
  if (on === lensOn) return;
  lensOn = on;
  blackHoleDrone(on && viewMode.value === "solar");
}

const LEVELS = ["solar", "stellar", "nearby", "local-arm", "galaxy", "local-group", "universe"];
const rank = (level) => { const index = LEVELS.indexOf(level); return index < 0 ? 2 : index; };

// 한 번 줌하는 동안 여러 단계(근방 → 국부 팔 → 은하 → 국부 은하군)를 지나도 스윕은 한 번만 낸다.
// 같은 방향의 단계 전환이 이어지는 동안(마지막 전환 뒤 1.5초 안)은 다시 울리지 않는다.
const SCALE_QUIET_MS = 1500;
let lastScale = { name: "", at: -Infinity };
function playScale(name) {
  const now = performance.now();
  const quiet = lastScale.name === name && now - lastScale.at < SCALE_QUIET_MS;
  lastScale = { name, at: now };
  if (!quiet) playSound(name);
}

let installed = false;
export function installUniverseSounds() {
  if (installed) return;
  installed = true;
  const active = () => viewMode.value === "solar";
  watch(() => store.userSettings.focusedBody, (name, was) => { if (active() && name && name !== was) playSound("bodySelect"); });
  watch(() => store.universe.selectedId, (id, was) => { if (active() && id !== was) playSound("bodySelect"); });
  watch(() => store.appSettings.focusingBody, (on, was) => {
    if (!active() || !store.appSettings.smoothBodyFocus) return;
    if (on && !was) playSound("flyStart");
    else if (!on && was) playSound("flyArrive");
  });
  // 태양계 ↔ 근방 공간 ↔ 항성계: 나가면 깊어지는 스윕, 들어오면 차오르는 스윕
  watch(() => store.universe.spaceId, (id) => { if (id === SOLAR_SYSTEM_ID) setBlackHoleNear(false); });
  watch(() => store.universe.spaceId, (id, was) => { if (active() && was && id !== was) playScale(id === SOLAR_SYSTEM_ID ? "scaleIn" : "scaleOut"); });
  watch(() => store.universe.interstellarLevel, (level, was) => { if (active() && was && level !== was) playScale(rank(level) > rank(was) ? "scaleOut" : "scaleIn"); });
  watch(() => store.universe.stellarSystemId, (id, was) => { if (active() && id !== was) playScale(id ? "scaleIn" : "scaleOut"); });
  watch(viewMode, (mode) => { if (mode !== "solar") blackHoleDrone(false); else if (lensOn) blackHoleDrone(true); });
}
