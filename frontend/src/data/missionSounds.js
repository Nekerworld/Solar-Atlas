import { burst, chord, playSound, registerSounds, tone } from "./sound";

// Chronicle · 아폴로 미션 효과음: 사건 종류마다 다른 소리
registerSounds({
  launch: () => {
    [0, 1, 2].forEach((i) => tone(880, 0.08, { type: "sine", gain: 0.05, delay: i * 0.25 }));
    burst(0.2, { freq: 1500, q: 1, gain: 0.25, delay: 0.75 });
    burst(3, { freq: 150, q: 0.4, type: "lowpass", gain: 0.6, to: 600, delay: 0.8, attack: 0.3 });
    tone(45, 3, { type: "sawtooth", gain: 0.08, to: 70, delay: 0.8, attack: 0.4 });
  },
  staging: () => { tone(60, 0.5, { type: "sine", gain: 0.5, to: 30 }); burst(0.4, { freq: 800, q: 0.6, gain: 0.35, to: 150 }); burst(0.1, { freq: 3000, q: 2, gain: 0.12, delay: 0.05 }); },
  burn: () => { burst(1.6, { freq: 200, q: 0.5, type: "lowpass", gain: 0.3, to: 500, attack: 0.25 }); tone(70, 1.5, { type: "sawtooth", gain: 0.05, attack: 0.25 }); },
  orbit: () => { tone(110, 1.6, { type: "sine", gain: 0.3, attack: 0.2 }); chord([440, 660], 1.2, { type: "sine", gain: 0.04, delay: 0.4, spread: 0.15 }); },
  flyby: () => { tone(500, 1.4, { type: "sine", gain: 0.08, to: 140, attack: 0.3 }); burst(1.4, { freq: 3000, q: 1, gain: 0.1, to: 300, attack: 0.5 }); },
  dock: () => { burst(0.05, { freq: 2200, q: 4, gain: 0.3 }); tone(300, 0.2, { type: "square", gain: 0.03, delay: 0.05 }); burst(0.06, { freq: 1600, q: 4, gain: 0.25, delay: 0.25 }); },
  touchdown: () => { tone(70, 0.6, { type: "sine", gain: 0.6, to: 35 }); burst(0.4, { freq: 300, q: 0.6, type: "lowpass", gain: 0.4 }); },
  surface: () => chord([262, 330, 392, 523], 2.4, { type: "sine", gain: 0.05, spread: 0.15, attack: 0.4 }),
  reentry: () => { burst(2.5, { freq: 300, q: 0.5, type: "lowpass", gain: 0.5, to: 1200, attack: 0.2 }); burst(0.15, { freq: 2000, q: 1, gain: 0.15, delay: 2.2 }); },
  splashdown: () => { burst(0.6, { freq: 1200, q: 0.5, gain: 0.35, to: 300 }); burst(1.5, { freq: 600, q: 0.4, type: "lowpass", gain: 0.2, delay: 0.2 }); chord([523, 659, 784], 1.8, { type: "sine", gain: 0.05, delay: 0.6, spread: 0.1 }); },
  missionEvent: () => tone(1600, 0.12, { type: "sine", gain: 0.05 }),
});

// 아폴로 11 챕터 id → 소리
const APOLLO = {
  prepare: "missionEvent", launch: "launch", staging: "staging", parking: "orbit", tli: "burn", extract: "dock",
  outbound: "flyby", loi: "burn", undock: "dock", landing: "touchdown", eva: "surface", ascent: "burn",
  rendezvous: "dock", return: "burn", splashdown: "splashdown",
};
export function playChapterSound(id) {
  playSound(APOLLO[id] || "missionEvent");
}

// Chronicle 사건: 제목·id의 낱말로 종류를 고른다
const RULES = [
  [/재진입|대기권 진입|reentry|atmosphere-entry|-entry$/i, "reentry"], [/착수|splash/i, "splashdown"], [/착륙|landing|touchdown|lands?\b/i, "touchdown"],
  [/발사|launch|liftoff|이륙/i, "launch"], [/도킹|dock|랑데부/i, "dock"], [/분리|staging|separation/i, "staging"],
  [/궤도 ?진입|orbit|선회/i, "orbit"], [/근접|플라이바이|flyby|통과|swing/i, "flyby"],
  [/점화|burn|감속|가속/i, "burn"], [/탐사|표면|eva|보행|walk/i, "surface"],
];
export function playEventSound(item) {
  const text = `${item?.id || ""} ${item?.title || ""}`;
  playSound(RULES.find(([pattern]) => pattern.test(text))?.[1] || "missionEvent");
}
