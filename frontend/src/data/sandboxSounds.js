import { burst, registerSounds, tone } from "./sound";

// Sandbox 효과음. 질량은 태양질량 단위: 지구(3e-6)=0, 태양≈5.5, 달≈-2
const size = (mass) => Math.max(-3, Math.min(6, Math.log10(Math.max(mass, 1e-12) / 3e-6)));

registerSounds({
  // 충돌: 작으면 "탁", 크면 깊은 폭발음. 반발은 튕기는 소리, 파편화는 부서지는 잔향, 포획은 낮은 화음
  impact(type, mass) {
    const k = (size(mass) + 3) / 9; // 0~1
    const low = 220 - k * 180;
    if (type === "반발") {
      tone(900 - k * 500, 0.18, { type: "triangle", gain: 0.12, to: 300 - k * 150 });
      burst(0.08, { freq: 2500 - k * 1500, q: 2, gain: 0.15 });
      return;
    }
    tone(low, 0.4 + k * 1.6, { type: "sine", gain: 0.25 + k * 0.4, to: Math.max(25, low * 0.3) });
    burst(0.2 + k * 1.5, { freq: 3000 - k * 2600, q: 0.5, type: "lowpass", gain: 0.2 + k * 0.4, to: 80 });
    if (type === "파편화") for (let i = 0; i < 5; i++) burst(0.06, { freq: 1500 + Math.random() * 3000, q: 3, gain: 0.08, delay: 0.1 + i * 0.07 + Math.random() * 0.05 });
    if (type === "포획") { tone(330, 1.2, { type: "sine", gain: 0.05, delay: 0.2 }); tone(495, 1.2, { type: "sine", gain: 0.04, delay: 0.3 }); }
  },
  spawn: () => { tone(500, 0.18, { type: "sine", gain: 0.1, to: 1400 }); tone(1400, 0.2, { type: "triangle", gain: 0.04, delay: 0.12 }); },
  vanish: () => { tone(1200, 0.3, { type: "sine", gain: 0.08, to: 200 }); burst(0.3, { freq: 3000, q: 1, gain: 0.05, to: 400 }); },
  step: () => { tone(1100, 0.05, { type: "square", gain: 0.035 }); tone(1650, 0.05, { type: "square", gain: 0.025, delay: 0.05 }); },
});
