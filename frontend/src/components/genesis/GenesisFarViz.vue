<script setup>
// '먼 미래' 장의 도표 카드. 비트마다 하나의 그림으로 핵심을 보여 준다.
//   cool / coolNs        식어 가는 백색왜성 / 느려지며 꺼지는 펄서
//   repel → ball → cloudy → tunnel  밀어내는 벽 → 공은 튕긴다 → 입자는 퍼져 있다 → 드물게 뚫는다
//   clock / clockEnd     먼 미래 사건들의 '0의 개수' 비교(지금 이야기하는 줄을 밝힌다)
//   binding              핵자 하나당 결합 에너지: 철이 가장 안정하다
//   chandra / chandraStar  한계가 낮아지는 과정 / 그 한계와 이 별의 질량
//   levels → threshold → capture  밀려 올라가는 전자 → 문턱 → p + e⁻ → n + ν
//   squeeze / squeezeBh / squeezeDirect  철 별 → 중성자별 / 중성자별 → 블랙홀 / 철 별 → 블랙홀
//   annihilate, horizon, hawking, hawkEnd  쌍생성·쌍소멸, 지평선에서 갈라지는 쌍, 증발 시간, 마지막 순간
import { computed } from "vue";
import { clamp01, mix, polyline, seg, useCardClock } from "./cardMotion";
import { hawkingYears } from "../../data/genesis/farFuture.js";

const props = defineProps({
  mode: { type: String, required: true },
  p: { type: Number, default: 1 }, // 이 카드 안의 진행(0–1)
  mass: { type: Number, default: 0.6 }, // 잔해 질량(M☉)
});
const t = useCardClock();


// 식는 곡선: 10⁸ ~ 10¹⁶년, 10만 K ~ 3 K (둘 다 로그)
const COOL = { x0: 8, x1: 16, y0: Math.log10(3), y1: 5 };
const cool = computed(() => {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const lx = COOL.x0 + (COOL.x1 - COOL.x0) * i / 40;
    const T = 1e5 * Math.pow(10 ** lx / 1e8, -0.4) * Math.exp(-((10 ** lx) / 3e15));
    const ly = Math.log10(Math.max(3, T));
    pts.push([10 + 200 * i / 40, 92 - 80 * (ly - COOL.y0) / (COOL.y1 - COOL.y0)]);
  }
  return pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
});

// 0의 개수(=10의 지수). 막대는 지수의 로그 길이
const CLOCK = [
  { k: "지금 우주의 나이", e: 10, t: "10¹⁰" },
  { k: "흑색왜성이 됨", e: 15, t: "10¹⁵" },
  { k: "별 블랙홀의 증발", e: 67, t: "10⁶⁷" },
  { k: "흑색왜성 초신성", e: 1100, t: "10¹¹⁰⁰" },
  { k: "철 별이 됨", e: 1500, t: "10¹⁵⁰⁰" },
  { k: "마지막 붕괴", e: 1e76, t: "10의 10⁷⁶제곱" },
];
const clock = CLOCK.map(c => ({ ...c, w: Math.max(1.5, Math.log10(c.e) / 76 * 100) }));

// 핵자당 결합 에너지(MeV)
const BIND = [["H", 1, 0], ["He", 4, 7.07], ["C", 12, 7.68], ["O", 16, 7.98], ["Si", 28, 8.45], ["Fe", 56, 8.79], ["Ag", 107, 8.55], ["U", 238, 7.57]];
const bx = a => 14 + 196 * Math.log10(a) / Math.log10(240);
const by = e => 96 - e / 9 * 80;
const bindPath = BIND.map(([, a, e], i) => `${i ? "L" : "M"}${bx(a).toFixed(1)} ${by(e).toFixed(1)}`).join("");

// 찬드라세카르 한계(M☉): 탄소·산소 1.44, 철 약 1.2. 축은 0 ~ 1.6
const mx = m => 12 + 196 * Math.min(1.6, m) / 1.6;
const starMass = computed(() => Math.round(props.mass * 100) / 100);
const limitNow = computed(() => mix(1.44, 1.2, seg(props.p, 0.12, 0.85)));
const breaks = computed(() => props.mass >= 1.16);

const HAWK = [
  { k: "태양 질량", m: 1 }, { k: "태양의 10배", m: 10 }, { k: "궁수자리 A*", m: 4e6 }, { k: "가장 큰 블랙홀", m: 1e11 },
];
const hawk = computed(() => [{ k: "이 블랙홀", m: props.mass, me: true }, ...HAWK.slice(1)].map(h => {
  const e = Math.floor(Math.log10(hawkingYears(h.m)));
  return { ...h, e, w: (e - 60) / (101 - 60) * 100 };
}));
const coolDot = computed(() => { const k = seg(props.p, 0.05, 0.9), i = Math.round(40 * k), m = cool.value.split(/[ML]/).filter(Boolean)[i].split(" "); return { x: +m[0], y: +m[1] }; });

// 펄서: 자전 주기 0.03초 → 수 초, 약 1000만 년이면 빛줄기가 꺼진다(로그 시간 10³–10¹⁰년)
const spin = computed(() => { const e = mix(3, 10, seg(props.p, 0.05, 0.9)), P = 0.03 * Math.sqrt(1 + 10 ** e / 1.2e3), on = e < 7; return { e, P, on, x: 14 + (e - 3) / 7 * 192, y: 84 - (Math.log10(P) + 1.6) / 4.2 * 66, turn: on ? t.value * mix(520, 70, (e - 3) / 4) : t.value * 30 }; });
const spinPath = polyline(Array.from({ length: 41 }, (_, i) => { const e = 3 + 7 * i / 40; return [14 + (e - 3) / 7 * 192, 84 - (Math.log10(0.03 * Math.sqrt(1 + 10 ** e / 1.2e3)) + 1.6) / 4.2 * 66]; }));

// 두 원자핵이 다가가다 밀려난다
const repel = computed(() => { const u = (t.value * 0.45) % 1; return 24 + 62 * Math.abs(2 * u - 1) ** 1.6; });
// 벽에 던진 공
const ballX = computed(() => 22 + 88 * (1 - Math.abs(2 * ((t.value * 0.45) % 1) - 1)));
// 확률의 물결: 벽 안에서 급히 줄고 벽 너머에 아주 조금 남는다
const wavePath = (reach, leak) => polyline(Array.from({ length: 141 }, (_, i) => { const x = 8 + i * 1.46, a = x < 104 ? 17 * Math.min(1, (x - 8) / 40) * (reach ? 1 : Math.exp(-(((x - 58) / 24) ** 2))) : x < 132 ? 17 * Math.exp(-(x - 104) / 13) : 17 * Math.exp(-28 / 13); return [x, 44 - (x > 104 && !leak ? 0 : a) * Math.cos(x * 0.42 - t.value * 3)]; }));
const passed = computed(() => { const u = (t.value / 7) % 1; return { x: u < 0.62 ? 22 + 74 * (1 - Math.abs(2 * ((u / 0.31) % 1) - 1)) : u < 0.7 ? 22 + 74 * seg(u, 0.62, 0.7) : u < 0.76 ? 144 : mix(144, 206, clamp01((u - 0.76) / 0.2)), o: u > 0.7 && u < 0.76 ? 0.15 : u > 0.94 ? (1 - u) / 0.06 : 1, out: u > 0.76 }; });

// 짓눌린 전자의 에너지 층: 별이 눌릴수록 칸 사이가 벌어진다
const levels = computed(() => { const gap = props.mode === "levels" ? mix(6, 11, seg(props.p, 0.1, 0.85)) : mix(11, 14.5, seg(props.p, 0.08, 0.5)); return Array.from({ length: 6 }, (_, i) => 90 - i * gap); });
const over = computed(() => props.mode === "threshold" ? seg(props.p, 0.55, 0.85) : 0);
const grabbed = computed(() => ({ inn: seg(props.p, 0.1, 0.45), out: seg(props.p, 0.5, 0.95) }));

// 빈 공간의 쌍: 생겨나 벌어졌다가 다시 만나 사라진다
const virtual = computed(() => [0, 0.37, 0.71].map((o, i) => { const u = (t.value * 0.32 + o) % 1; return { x: [54, 118, 176][i], y: [40, 62, 34][i], d: 17 * Math.sin(Math.min(1, u / 0.8) * Math.PI), on: u < 0.8, f: u >= 0.8 ? (u - 0.8) / 0.2 : 0 }; }));
const split = computed(() => { const u = (t.value * 0.2) % 1; return { fall: clamp01((u - 0.1) / 0.4), out: clamp01((u - 0.1) / 0.75), born: u }; });

// 블랙홀의 마지막: 질량 ∝ (1 − 시간)^(1/3), 온도는 질량에 반비례
const evap = computed(() => { const k = 0.999 * seg(props.p, 0.04, 0.92), m = Math.cbrt(1 - k); return { k, m, gone: props.p > 0.93 }; });
const evapPath = polyline(Array.from({ length: 81 }, (_, i) => { const k = 1 - (1 - i / 80) ** 2; return [14 + k * 176, 84 - Math.cbrt(1 - k) * 66]; }));
// 지평선 지름(km)
const holeKm = computed(() => 5.91 * props.mass);
const holeText = computed(() => holeKm.value >= 2 ? `약 ${Math.round(holeKm.value)} km` : `약 ${Math.round(holeKm.value * 10) * 100} m`);

const sup = n => String(n).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
</script>

<template>
  <div class="fv">
    <!-- 식는 곡선 -->
    <template v-if="mode === 'cool'">
      <svg viewBox="0 0 220 112" class="fv-svg" aria-hidden="true">
        <defs><linearGradient id="fv-cool" x1="0" x2="1"><stop offset="0" stop-color="#cfe0ff" /><stop offset=".55" stop-color="#ff8a4c" /><stop offset="1" stop-color="#4a2420" /></linearGradient></defs>
        <line x1="10" y1="96" x2="212" y2="96" class="fv-axis" /><line x1="10" y1="8" x2="10" y2="96" class="fv-axis" />
        <path :d="cool" class="fv-line" stroke="url(#fv-cool)" />
        <circle :cx="coolDot.x" :cy="coolDot.y" r="3.5" class="fv-dot" />
        <text x="12" y="108" class="fv-t">10⁸년</text><text x="110" y="108" class="fv-t" text-anchor="middle">10¹²년</text><text x="212" y="108" class="fv-t" text-anchor="end">10¹⁶년</text>
        <text x="14" y="16" class="fv-t">10만 K</text><text x="204" y="84" class="fv-t" text-anchor="end">흑색왜성</text>
      </svg>
      <p class="fv-note">핵융합 없이 남은 열만 내보내며 식습니다. 우주의 나이가 지금의 수만 배가 되어야 빛을 잃습니다.</p>
    </template>

    <template v-else-if="mode === 'coolNs'">
      <svg viewBox="0 0 220 112" class="fv-svg" aria-hidden="true">
        <path d="M14 10 V90 H212" class="fv-axis" fill="none" /><path :d="spinPath" class="fv-line fv-bind" />
        <path d="M123.7 14 V90" class="fv-mark fv-dash" /><text x="128" y="22" class="fv-t">빛줄기가 꺼짐</text><text x="128" y="33" class="fv-t">약 1000만 년</text>
        <circle :cx="spin.x" :cy="spin.y" r="3.5" class="fv-dot" />
        <g :transform="`translate(44 32) rotate(${spin.turn})`"><path v-if="spin.on" d="M0 0 L20 -5 V5 Z M0 0 L-20 -5 V5 Z" class="fv-beam" /><circle r="5" class="fv-ns-big" /><path d="M0 0 V-5" class="fv-mark" /></g>
        <text x="14" y="104" class="fv-t">1000년</text><text x="212" y="104" class="fv-t" text-anchor="end">100억 년</text><text x="60" y="82" class="fv-t fv-hi">한 바퀴 {{ spin.P < 1 ? spin.P.toFixed(2) : Math.round(spin.P) }}초</text>
      </svg>
      <p class="fv-note">강한 자기장이 별의 자전을 점점 늦춥니다. 일정 속도보다 느려지면 빛줄기를 만들지 못하지만, 별은 그 뒤에도 계속 식어 갑니다.</p>
    </template>

    <!-- 양자 터널링 ①: 원자핵끼리 밀어내는 벽 -->
    <template v-else-if="mode === 'repel'">
      <svg viewBox="0 0 220 76" class="fv-svg" aria-hidden="true">
        <circle v-for="s in [-1, 1]" :key="s" :cx="110 + s * repel" cy="34" r="11" class="fv-nuc" /><text v-for="s in [-1, 1]" :key="`t${s}`" :x="110 + s * repel" y="38" class="fv-t fv-ink" text-anchor="middle">+</text>
        <path d="M110 12 V56" class="fv-mark fv-dash" /><text x="110" y="70" class="fv-t" text-anchor="middle">가까워질수록 세게 밀려남</text>
      </svg>
      <p class="fv-note">원자핵은 모두 양(+)전기를 띠어 서로 밀어냅니다. 차가운 별의 원자핵은 이 힘을 이길 만큼 빠르게 움직이지 못합니다.</p>
    </template>

    <!-- 양자 터널링 ②: 거시 세계의 공 -->
    <template v-else-if="mode === 'ball'">
      <svg viewBox="0 0 220 70" class="fv-svg" aria-hidden="true">
        <line x1="6" y1="56" x2="214" y2="56" class="fv-axis" /><rect x="118" y="12" width="14" height="44" class="fv-brick" />
        <circle :cx="ballX" cy="49" r="7" class="fv-ball" /><text x="142" y="38" class="fv-t">언제나 튕겨 나온다</text>
      </svg>
      <p class="fv-note">공은 한순간에 한 곳에만 있습니다. 에너지가 벽보다 낮으면 벽 너머에서 발견될 가능성은 없습니다.</p>
    </template>

    <!-- 양자 터널링 ③: 퍼져 있는 입자 -->
    <template v-else-if="mode === 'cloudy'">
      <svg viewBox="0 0 220 88" class="fv-svg" aria-hidden="true">
        <line x1="6" y1="44" x2="214" y2="44" class="fv-energy" /><path :d="wavePath(false, false)" class="fv-wave" /><circle v-for="i in 34" :key="i" :cx="58 + 40 * Math.sin(i * 2.7) * Math.sin(i * 1.3)" :cy="44 + 12 * Math.sin(i * 4.1) * Math.cos(i * 0.9)" r="1.5" class="fv-nuc" :style="{ opacity: 0.25 + 0.7 * Math.max(0, Math.sin(t * 2 + i * 1.7)) }" />
        <text x="110" y="12" class="fv-t fv-hi" text-anchor="middle">어디에 있을지 정해져 있지 않다</text><text x="110" y="80" class="fv-t" text-anchor="middle">물결이 클수록 있을 확률이 높다</text>
      </svg>
      <p class="fv-note">원자핵처럼 작은 입자의 위치는 파동처럼 퍼진 확률로만 나타낼 수 있습니다. (점: 측정할 때마다 발견되는 위치)</p>
    </template>

    <!-- 양자 터널링 ④: 벽 너머로 새어 나간 확률 -->
    <template v-else-if="mode === 'tunnel'">
      <svg viewBox="0 0 220 84" class="fv-svg" aria-hidden="true">
        <rect x="104" y="14" width="28" height="60" class="fv-brick" /><text x="118" y="10" class="fv-t" text-anchor="middle">밀어내는 벽</text>
        <path :d="wavePath(true, true)" class="fv-wave" /><circle :cx="passed.x" cy="44" r="4.5" class="fv-nuc" :style="{ opacity: passed.o }" />
        <text x="214" y="80" class="fv-t" :class="{ 'fv-hi': passed.out }" text-anchor="end">벽 너머에 나타남</text><text x="8" y="80" class="fv-t">대부분 튕김</text>
      </svg>
      <p class="fv-note">입자의 파동은 벽 안에서 빠르게 약해지지만 0이 되지는 않습니다. 그래서 수없이 부딪히다 보면 벽 너머에서 발견되기도 합니다. (실제로는 훨씬 드묾)</p>
    </template>

    <!-- 0의 개수 -->
    <template v-else-if="mode === 'clock' || mode === 'clockEnd'">
      <ul class="fv-bars">
        <li v-for="(c, i) in clock" :key="c.k" :class="{ off: i !== (mode === 'clock' ? 4 : 5) }"><span>{{ c.k }}</span><b :style="{ width: `${c.w}%` }"></b><em>{{ c.t }}년</em></li>
      </ul>
      <p class="fv-note">{{ mode === 'clock' ? '철 별이 되기까지의 햇수는 1 뒤에 0이 약 1,500개 붙습니다. (막대: 0의 개수를 로그로 줄인 길이)' : '마지막 붕괴까지의 햇수는 0만 10⁷⁶개여서, 우주의 모든 물질을 써도 다 적을 수 없습니다. (막대: 0의 개수를 로그로 줄인 길이)' }}</p>
    </template>

    <!-- 결합 에너지 -->
    <template v-else-if="mode === 'binding'">
      <svg viewBox="0 0 220 112" class="fv-svg" aria-hidden="true">
        <line x1="12" y1="96" x2="212" y2="96" class="fv-axis" />
        <path :d="bindPath" class="fv-line fv-bind" />
        <g v-for="[el, a, e] in BIND" :key="el">
          <circle :cx="bx(a)" :cy="by(e)" :r="el === 'Fe' ? 5 : 2.5" :class="el === 'Fe' ? 'fv-dot' : 'fv-pt'" />
          <text :x="bx(a)" :y="by(e) - 7" class="fv-t" :class="{ 'fv-hi': el === 'Fe' }" text-anchor="middle">{{ el }}</text>
        </g>
        <text x="14" y="108" class="fv-t">가벼움</text><text x="212" y="108" class="fv-t" text-anchor="end">무거움</text>
      </svg>
      <p class="fv-note">높을수록 원자핵이 단단히 결합되어 있습니다. 철이 가장 안정적이어서, 가벼운 원소는 융합하고 무거운 원소는 분열해 철에 가까워집니다.</p>
    </template>

    <!-- 찬드라세카르 한계 -->
    <template v-else-if="mode === 'chandra' || mode === 'chandraStar'">
      <svg viewBox="0 0 220 92" class="fv-svg" aria-hidden="true">
        <line x1="12" y1="58" x2="208" y2="58" class="fv-axis" />
        <rect :x="mx(1.2)" y="50" :width="mx(1.44) - mx(1.2)" height="16" class="fv-band" />
        <line :x1="mx(1.44)" y1="40" :x2="mx(1.44)" y2="70" class="fv-mark" /><text :x="mx(1.44)" y="34" class="fv-t" text-anchor="middle">탄소·산소 1.44</text>
        <line :x1="mx(1.2)" y1="40" :x2="mx(1.2)" y2="70" class="fv-mark fv-iron" /><text :x="mx(1.2) - 4" y="24" class="fv-t fv-hi" text-anchor="middle">철 약 1.2</text>
        <path v-if="mode === 'chandra'" :d="`M${mx(limitNow)} 44 V72`" class="fv-limitnow" />
        <circle v-if="mode === 'chandraStar'" :cx="mx(mass)" cy="58" r="5" :class="breaks ? 'fv-dot fv-warn' : 'fv-dot'" />
        <text v-if="mode === 'chandraStar'" :x="mx(mass)" y="84" class="fv-t" text-anchor="middle">이 별 {{ starMass }}</text><text v-else x="110" y="84" class="fv-t fv-hi" text-anchor="middle">버틸 수 있는 한계 {{ limitNow.toFixed(2) }}</text>
        <text v-if="mass > 0.5 || mode === 'chandra'" x="12" y="84" class="fv-t">0</text><text x="208" y="84" class="fv-t" text-anchor="end">태양 질량</text>
      </svg>
      <p class="fv-note">{{ mode === 'chandra' ? '원자핵이 철로 바뀔수록 한계 질량이 낮아집니다.' : breaks ? '이 별은 낮아진 한계보다 무거워 중력을 버티지 못합니다.' : '이 별은 낮아진 한계보다 가벼워 중력을 버틸 수 있습니다.' }} 철은 질량에 비해 전자가 적어 전자의 압력도 약합니다.</p>
    </template>

    <!-- 전자 포획 -->
    <template v-else-if="mode === 'levels' || mode === 'threshold'">
      <svg viewBox="0 0 220 108" class="fv-svg" aria-hidden="true">
        <path d="M14 100 V8 M10 13 L14 7 L18 13" class="fv-axis" fill="none" /><text x="20" y="14" class="fv-t">전자의 에너지</text>
        <g v-for="(y, i) in levels" :key="i"><path :d="`M30 ${y} H120`" class="fv-level" /><circle v-for="s in [60, 90]" :key="s" :cx="i === 5 ? mix(s, 176, over) : s" :cy="i === 5 ? mix(y, 58, over) : y" r="4" class="fv-e-c" /></g>
        <template v-if="mode === 'threshold'"><path d="M30 24 H120" class="fv-limitnow fv-dash" /><text x="126" y="22" class="fv-t fv-hi">흡수되는 문턱</text><circle cx="182" cy="62" r="14" class="fv-nuc" /><text x="182" y="66" class="fv-t fv-ink" text-anchor="middle">핵</text></template>
        <template v-else><text x="128" y="52" class="fv-t">한 칸에 둘까지만</text><text x="128" y="64" class="fv-t">들어갈 수 있어</text><text x="128" y="76" class="fv-t fv-hi">위로 밀려 올라감</text></template>
      </svg>
      <p class="fv-note">{{ mode === 'levels' ? '별이 압축될수록 에너지 칸 사이의 간격이 벌어져, 가장 위에 있는 전자의 에너지가 점점 커집니다.' : '가장 위에 있는 전자의 에너지가 문턱을 넘으면, 전자가 원자핵에 흡수되기 시작합니다.' }}</p>
    </template>

    <template v-else-if="mode === 'capture'">
      <svg viewBox="0 0 220 72" class="fv-svg" aria-hidden="true">
        <circle cx="96" cy="32" r="15" :class="grabbed.out ? 'fv-n-c' : 'fv-nuc'" /><text x="96" y="37" class="fv-t fv-ink fv-sym" text-anchor="middle">{{ grabbed.out ? "n" : "p" }}</text>
        <g v-if="grabbed.inn < 1" :transform="`translate(${mix(18, 92, grabbed.inn)} 32)`"><circle r="8" class="fv-e-c" /><text y="3.5" class="fv-t fv-ink" text-anchor="middle">e⁻</text></g>
        <g v-if="grabbed.out" :transform="`translate(${mix(110, 204, grabbed.out)} ${mix(28, 12, grabbed.out)})`"><circle r="6" class="fv-nu-c" /><text y="3" class="fv-t fv-ink" text-anchor="middle">ν</text></g>
        <text x="96" y="66" class="fv-t fv-hi" text-anchor="middle">{{ grabbed.out ? "중성자 + 달아나는 중성미자" : "양성자에 끌려드는 전자" }}</text>
      </svg>
      <p class="fv-note">양성자(+)와 전자(−)가 만나 전기를 띠지 않는 중성자가 됩니다. 중력을 버티던 전자가 줄어들어 붕괴는 더 빨라집니다.</p>
    </template>

    <!-- 크기의 변화 -->
    <template v-else-if="mode.startsWith('squeeze')">
      <svg viewBox="0 0 220 100" class="fv-svg" aria-hidden="true">
        <template v-if="mode === 'squeeze'">
          <circle cx="62" cy="48" r="40" class="fv-iron-ball" /><text x="62" y="98" class="fv-t" text-anchor="middle">철 별 · 지름 약 1만 km</text>
          <path d="M112 48 L140 48" class="fv-arrow" />
          <circle cx="170" cy="48" r="1.6" class="fv-ns" /><circle cx="170" cy="48" r="8" class="fv-halo" /><text x="170" y="98" class="fv-t" text-anchor="middle">중성자별 · 약 20 km</text>
        </template>
        <template v-else>
          <template v-if="mode === 'squeezeBh'"><circle cx="62" cy="48" r="32" class="fv-ns-big" /><text x="62" y="98" class="fv-t" text-anchor="middle">중성자별 · 지름 약 20 km</text></template>
          <template v-else><circle cx="62" cy="48" r="40" class="fv-iron-ball" /><text x="62" y="98" class="fv-t" text-anchor="middle">철 별 · 지름 약 1만 km</text></template>
          <path d="M112 48 L140 48" class="fv-arrow" />
          <circle cx="170" cy="48" :r="mode === 'squeezeBh' ? 32 * holeKm / 20 : 1.6" class="fv-hole" /><circle cx="170" cy="48" :r="mode === 'squeezeBh' ? 32 * holeKm / 20 : 5" class="fv-horizon" /><text x="170" y="98" class="fv-t" text-anchor="middle">블랙홀 · 지평선 {{ holeText }}</text>
        </template>
      </svg>
      <p class="fv-note">{{ mode === 'squeeze' ? '지름이 수백분의 1로 줄어듭니다. 각설탕 하나 부피의 질량이 수억 톤에 달하게 됩니다.' : mode === 'squeezeBh' ? '사건의 지평선 안쪽에서는 빛도 빠져나오지 못합니다. (크기: 실제 비율)' : '중성자별을 거치지 않고 바로 블랙홀이 되는 결말입니다. (블랙홀은 실제 비율로는 보이지 않아 확대해 그림)' }}</p>
    </template>

    <!-- 블랙홀 수명 -->
    <template v-else-if="mode === 'hawking'">
      <ul class="fv-bars">
        <li v-for="h in hawk" :key="h.k" :class="{ off: !h.me }"><span>{{ h.k }}</span><b :style="{ width: `${h.w}%` }"></b><em>10{{ sup(h.e) }}년</em></li>
      </ul>
      <p class="fv-note">무거운 블랙홀일수록 온도가 낮고 느리게 증발합니다. 우주배경복사보다 차가운 동안에는 오히려 빛을 흡수하며, 우주가 더 식은 뒤에야 줄어들기 시작합니다.</p>
    </template>

    <template v-else-if="mode === 'hawkEnd'">
      <svg viewBox="0 0 220 108" class="fv-svg" aria-hidden="true">
        <path d="M14 10 V84 H212" class="fv-axis" fill="none" /><path :d="evapPath" class="fv-line fv-bind" /><text x="20" y="16" class="fv-t">질량</text><text x="212" y="98" class="fv-t" text-anchor="end">시간 →</text>
        <template v-if="!evap.gone"><circle :cx="14 + evap.k * 176" :cy="84 - evap.m * 66" :r="2 + 9 * evap.m" class="fv-hole" :style="{ stroke: evap.m > 0.6 ? '#9a7cff' : evap.m > 0.3 ? '#ffb27a' : '#ffffff', strokeWidth: 1.6 }" /></template>
        <circle v-else cx="190" cy="78" :r="4 + 22 * clamp01((p - 0.93) / 0.07)" class="fv-burst" :style="{ opacity: 1 - 0.75 * clamp01((p - 0.93) / 0.07) }" />
        <text x="96" y="52" class="fv-t fv-hi" text-anchor="middle">{{ evap.gone ? "섬광과 함께 사라짐" : evap.m > 0.6 ? "아주 느리게 줄어듦" : "작아질수록 뜨겁고 빨라짐" }}</text>
      </svg>
      <p class="fv-note">질량이 절반이 되면 온도는 두 배, 줄어드는 속도는 네 배가 됩니다. 점점 빨라진 증발은 마지막에 폭발하듯 끝납니다.</p>
    </template>

    <!-- 지평선에서 갈라지는 쌍 -->
    <template v-else-if="mode === 'horizon'">
      <svg viewBox="0 0 220 100" class="fv-svg" aria-hidden="true">
        <path d="M0 0 L58 0 C80 30 80 70 58 100 L0 100 Z" class="fv-bh" />
        <path d="M58 0 C80 30 80 70 58 100" class="fv-horizon" />
        <text x="8" y="14" class="fv-t">블랙홀 안</text><text x="82" y="14" class="fv-t">사건의 지평선</text>
        <circle cx="92" cy="54" r="2.5" class="fv-born" />
        <path d="M88 54 L46 54" class="fv-fall" /><circle :cx="mix(90, 40, split.fall)" cy="54" r="5" class="fv-pos-c" :style="{ opacity: split.fall < 1 ? 0.9 : 0 }" />
        <path d="M97 54 L200 54" class="fv-out" /><circle :cx="mix(94, 204, split.out)" cy="54" r="5" class="fv-e-c" :style="{ opacity: split.born < 0.9 ? 1 : (1 - split.born) / 0.1 }" />
        <text x="44" y="76" class="fv-t" text-anchor="middle">떨어짐</text>
        <text x="182" y="76" class="fv-t fv-hi" text-anchor="middle">빠져나감</text>
        <text x="182" y="88" class="fv-t" text-anchor="middle">= 호킹 복사</text>
      </svg>
      <p class="fv-note">짝을 잃은 입자는 쌍소멸하지 못하고 바깥으로 날아갑니다. 그 에너지만큼 블랙홀의 질량이 줄어듭니다.</p>
    </template>

    <!-- 쌍생성·쌍소멸 -->
    <template v-else-if="mode === 'annihilate'">
      <svg viewBox="0 0 220 88" class="fv-svg" aria-hidden="true">
        <g v-for="v in virtual" :key="v.x"><template v-if="v.on"><circle :cx="v.x - v.d" :cy="v.y" r="4.5" class="fv-e-c" /><circle :cx="v.x + v.d" :cy="v.y" r="4.5" class="fv-pos-c" style="opacity: 1" /></template><circle v-else :cx="v.x" :cy="v.y" :r="3 + 13 * v.f" class="fv-burst" :style="{ opacity: 1 - v.f }" /></g>
        <circle cx="46" cy="82" r="3.4" class="fv-e-c" /><text x="53" y="85" class="fv-t">입자</text><circle cx="88" cy="82" r="3.4" class="fv-pos-c" style="opacity: 1" /><text x="95" y="85" class="fv-t">반입자</text><circle cx="138" cy="82" r="3.4" class="fv-burst" /><text x="145" y="85" class="fv-t">빛</text>
      </svg>
      <p class="fv-note">입자와 반입자의 쌍은 매우 짧은 순간에 사라져 직접 볼 수 없습니다. 하지만 그 영향은 실험으로 측정되었습니다.</p>
    </template>
  </div>
</template>

<style scoped>
.fv { display: grid; gap: 8px; }
.fv-svg { width: 100%; height: auto; }
.fv-axis { stroke: #ffffff30; }
.fv-line { fill: none; stroke-width: 2.4; stroke-linecap: round; }
.fv-bind { stroke: #ffc38f; }
.fv-dot { fill: #fff; filter: drop-shadow(0 0 4px #fd7e14); }
.fv-warn { fill: #ff6a5a; }
.fv-pt { fill: #ffc38f; }
.fv-t { font-size: 8.5px; fill: #a3a9b8; }
.fv-hi { fill: #ffc38f; font-weight: 600; }
.fv-brick { fill: #ff6a5a22; stroke: #ff8f84; stroke-width: 1.4; }
.fv-ball { fill: #f0f1f4; }
.fv-bh { fill: #000; }
.fv-born { fill: #fff1b8; }
.fv-fall { stroke: #ff80d9; stroke-width: 1.4; stroke-dasharray: 2 2; }
.fv-out { stroke: #8cf2ff; stroke-width: 1.4; }
.fv-pos-c { fill: #ff80d9; opacity: .5; }
.fv-e-c { fill: #8cf2ff; }
.fv-energy { stroke: #ffffff40; stroke-dasharray: 3 3; }
.fv-wave { fill: none; stroke: #8fd2ff; stroke-width: 1.6; }
.fv-nuc { fill: #ff9a5a; }
.fv-band { fill: #fd7e1426; }
.fv-mark { stroke: #ffffff70; }
.fv-iron { stroke: #ffc38f; }
.fv-arrow { fill: none; stroke: #ffc38f; stroke-width: 1.6; marker-end: none; }
.fv-iron-ball { fill: #7d7670; }
.fv-ns { fill: #fff; }
.fv-halo { fill: #9fc4ff40; }
.fv-ns-big { fill: #9fc4ff; fill-opacity: .7; }
.fv-hole { fill: #000; stroke: #ffffff30; }
.fv-horizon { fill: none; stroke: #9a7cff; stroke-width: 2; opacity: .7; }
.fv-bars { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 11.5px; }
.fv-bars li { display: grid; grid-template-columns: 92px 1fr auto; align-items: center; gap: 8px; color: #a3a9b8; }
.fv-bars b { height: 7px; border-radius: 4px; background: #fd7e14aa; }
.fv-bars em { font-style: normal; color: #d7d9e2; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fv-bars li.off { opacity: .5; } .fv-bars li:not(.off) span { color: #ffc38f; }
.fv-dash { stroke-dasharray: 3 3; } .fv-beam { fill: #9fd4ff70; } .fv-ink { fill: #0b0e16; font-weight: 700; } .fv-sym { font-size: 14px; }
.fv-limitnow { stroke: #fd7e14; stroke-width: 2; } .fv-level { stroke: #8cf2ff55; } .fv-n-c { fill: #6c9eff; } .fv-nu-c { fill: #f0f1f4; } .fv-burst { fill: #fff1b8; }
.fv-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #a3a9b8; word-break: keep-all; }
</style>
