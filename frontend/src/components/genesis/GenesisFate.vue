<script setup>
// '우주의 끝' 카드. 모드마다 그림 하나 + 짧은 덧말. 과정은 p(카드 진행 0–1), 되풀이되는 움직임은 t(초).
import { computed } from "vue";
import { blackbodyColor } from "../../utils/stellarTrack";
import { along, clamp01, mix, polyline, seg, useCardClock } from "./cardMotion";

const props = defineProps({ mode: { type: String, default: "futures" }, p: { type: Number, default: 1 } });
const t = useCardClock();
const TAU = Math.PI * 2;

const TITLES = {
  supernova: "예상보다 어두운 초신성", budget: "우주를 이루는 에너지", futures: "우주의 크기, 세 갈래의 미래", horizon: "늘어나는 빛의 파장",
  gas: "은하에 남은 기체", lifespan: "별의 수명", leftovers: "남은 천체 100개", scatter: "스쳐 지나간 두 천체", hawking: "블랙홀이 증발하는 데 걸리는 시간",
  eras: "우주의 시대", heat: "온도가 같아지면", ripForce: "중력과 팽창의 힘겨루기", ripOrbit: "행성이 풀려나는 순서", ripRule: "언제 풀려날까", ripClock: "빅 립까지 남은 시간",
  turn: "다시 줄어드는 우주", squeeze: "가까워지는 은하들", skyTemp: "하늘의 온도", rewind: "빅뱅의 순서를 거꾸로", summary: "세 가지 결말",
};
const NOTES = {
  supernova: "먼 초신성은 예상보다 약 25% 어두웠습니다. 이를 발견한 과학자 세 명은 2011년 노벨 물리학상을 받았습니다. (차이는 과장해 그림)",
  budget: "보통 물질과 암흑물질은 중력으로 서로를 끌어당기지만, 암흑 에너지는 공간을 밀어내는 것처럼 작용합니다.",
  futures: "지금까지의 팽창은 같지만, 암흑 에너지가 어떻게 변하는지에 따라 미래가 갈라집니다. (세로: 은하 사이의 거리)",
  horizon: "지금 약 170억 광년보다 멀리 있는 은하에서 출발하는 빛은 아무리 오래 기다려도 우리에게 도착하지 못합니다.",
  gas: "지금 우리은하에서는 해마다 태양 한두 개 분량의 별이 태어납니다. 죽어 가는 별이 기체 일부를 되돌려 주어 고갈이 늦춰집니다.",
  lifespan: "작은 적색왜성은 속의 수소를 골고루 섞어 거의 다 쓰므로 오래 빛납니다. (눈금 한 칸: 10배, 점선: 우주의 지금 나이)",
  leftovers: "중성자별과 블랙홀은 합쳐서 1개도 되지 않습니다. 축퇴란 입자들이 빽빽하게 눌려 더는 압축되지 않는 상태입니다. (추정값)",
  scatter: "가벼운 천체는 속도를 얻어 튕겨 나가고, 무거운 천체는 속도를 잃어 중심으로 가라앉습니다.",
  hawking: "질량이 10배가 되면 증발하는 데 걸리는 시간은 1,000배로 늘어납니다. 호킹 복사는 매우 약해 아직 관측된 적이 없습니다.",
  eras: "눈금 한 칸마다 시간이 10배씩 길어집니다. 양성자가 붕괴하지 않는다면, 차갑게 식은 별의 잔해도 드물게 남습니다.",
  heat: "에너지는 사라지지 않지만, 고르게 퍼지면 더는 쓸 수 없습니다. 식은 커피가 저절로 다시 뜨거워지지 않는 것과 같습니다.",
  ripForce: "지금은 중력이 훨씬 강해 은하의 크기가 변하지 않습니다. (파란색: 중력, 빨간색: 팽창)",
  ripOrbit: "별에서 멀수록 중력이 약해 먼저 풀려납니다. (2003년 논문의 조건으로 계산, 행성 간격은 실제 비율과 다름)",
  ripRule: "한 바퀴를 도는 시간의 약 4분의 1만 남으면 천체가 풀려납니다. 크고 느슨하게 묶인 천체일수록 먼저 풀려나는 이유입니다.",
  ripClock: "2003년에 발표된 계산의 한 예로, 이 경우 빅 립은 약 220억 년 뒤에 일어납니다. (눈금 한 칸마다 10만 배)",
  turn: "2024~2025년 은하 지도(DESI)에서 암흑 에너지가 약해지고 있을 가능성이 제기되었습니다. 아직 확정된 결과는 아닙니다.",
  squeeze: "은하의 크기는 그대로이고 은하 사이의 공간만 줄어듭니다. 우주배경복사의 온도는 영하 270℃에서 약 0℃까지 오릅니다.",
  skyTemp: "우주의 크기가 절반이 될 때마다 하늘의 온도는 두 배가 됩니다. (화살표: 열이 흐르는 방향)",
  rewind: "빅뱅 직후에 일어난 일이 반대 순서로 일어납니다. 별과 블랙홀이 남긴 열이 있어 완전히 똑같지는 않습니다.",
  summary: "지금까지의 관측은 열죽음에 가장 가깝지만, 암흑 에너지의 정체를 모르는 한 다른 결말도 가능합니다.",
};
const title = computed(() => TITLES[props.mode] ?? "");

// ── 가속 팽창의 증거: 멀수록 어두워지는 초신성(가로: 멀어진 정도, 세로: 밝기) ──
const expected = x => -34 + 50 * x ** 0.62;
const observed = x => expected(x) + 15 * x ** 1.6;
const curveOf = f => polyline(Array.from({ length: 41 }, (_, i) => [-100 + 204 * i / 40, f(0.04 + 0.96 * i / 40)]));
const SN = Array.from({ length: 15 }, (_, i) => { const x = 0.08 + 0.9 * (i / 14) ** 0.8; return { x: -100 + 204 * (x - 0.04) / 0.96, y: observed(x) + 3.4 * Math.sin(i * 5.3), at: 0.12 + 0.045 * i }; });
const EXPECTED = curveOf(expected), OBSERVED = curveOf(observed);

const PARTS = [{ n: "암흑 에너지", v: 68, c: "#8a6cff" }, { n: "암흑물질", v: 27, c: "#4f7fd6" }, { n: "보통 물질", v: 5, c: "#ffc888" }];

// ── 우주의 크기(지금 = 1). 시간은 십억 년, 지금 = 0 ──
const lcdm = x => (Math.sinh(1.5 * 0.0599 * (x + 13.8)) / Math.sinh(1.5 * 0.0599 * 13.8)) ** (2 / 3);
const rip = x => (x <= 0 ? lcdm(x) : (22 / (22 - x)) ** 1.25);
const crunch = x => (x <= 0 ? lcdm(x) : x < 11 ? 1 + 0.4 * (1 - (1 - x / 11) ** 2) : 1.4 * Math.max(0, 1 - ((x - 11) / 8.5) ** 2) ** 0.7);
const FX = x => -106 + (x + 13.8) / 44 * 206, FY = a => 40 - Math.min(5.2, a) * 15;
const FUTURES = [
  { n: "열죽음", c: "#8fb8ff", f: lcdm, to: 25.5, lx: 98, ly: -14 },
  { n: "빅 립", c: "#ff7a6a", f: rip, to: 16.2, lx: 8, ly: -34 },
  { n: "빅 크런치", c: "#ffc04a", f: crunch, to: 19.5, lx: 80, ly: 33 },
];
const futures = computed(() => {
  const k = seg(props.p, 0.08, 0.85), line = (f, a, b) => { const n = Math.max(2, Math.ceil(60 * (b - a) / 30)); return polyline(Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [FX(x), FY(f(x))]; })); };
  return FUTURES.map(u => ({ ...u, path: line(u.f, 0, Math.max(0.05, u.to * k)), show: k > 0.9 }));
});
const PAST = polyline(Array.from({ length: 41 }, (_, i) => { const x = -13.8 + 13.8 * i / 40; return [FX(x), FY(lcdm(x))]; }));

// ── 파장이 늘어나는 빛: 1,000억 년 동안 공간은 약 400배 ──
const horizon = computed(() => {
  const k = seg(props.p, 0.08, 0.9), z = 400 ** k, w = mix(9, 120, k ** 1.2), c = k < 0.12 ? "#dfe8ff" : k < 0.35 ? "#ff9a5a" : k < 0.65 ? "#d0483a" : "#7a4a58";
  return { wave: polyline(Array.from({ length: 233 }, (_, i) => [-116 + i, 12 - mix(13, 8, k) * Math.cos(TAU * (i - 116) / w)])), c, z: z < 10 ? z.toFixed(1) : Math.round(z / 10) * 10, when: Math.round(k * 100) * 10, o: mix(1, 0.45, k) };
});

// ── 기체: 가로는 시간의 로그(10¹⁰ → 10¹³·⁵ 년) ──
const gasAt = k => 1 / (1 + Math.exp((k - 0.56) * 11));
const GX = k => -106 + 212 * k, GY = v => 28 - 54 * v;
const GAS = Array.from({ length: 61 }, (_, i) => [GX(i / 60), GY(gasAt(i / 60) / gasAt(0))]);
const gas = computed(() => { const k = seg(props.p, 0.06, 0.92), pts = GAS.slice(0, Math.max(2, Math.round(k * 60) + 1)); return { path: polyline(pts), area: `${polyline(pts)}L${pts.at(-1)[0].toFixed(1)} 28L-106 28Z`, x: pts.at(-1)[0], y: pts.at(-1)[1], left: Math.max(2, Math.round(100 * gasAt(k) / gasAt(0))) }; });

const LIVES = [{ n: "태양의 10배", y: 7.4, t: "약 2,500만 년", c: "#a9c8ff", r: 7 }, { n: "태양", y: 10, t: "약 100억 년", c: "#ffe9b8", r: 5 }, { n: "태양의 0.5배", y: 11.1, t: "약 1,000억 년", c: "#ffb27a", r: 3.6 }, { n: "태양의 0.1배", y: 13, t: "약 10조 년", c: "#ff7a50", r: 2.4 }];
const LX = y => -34 + (y - 6) / 7.6 * 142;

const REMAIN = [{ n: "백색왜성", v: 55, c: "#dfe6f2" }, { n: "갈색왜성", v: 44, c: "#a0555c" }, { n: "중성자별·블랙홀", v: 1, c: "#7fb0ff" }];
const DOTS = REMAIN.flatMap(r => Array.from({ length: r.v }, () => r.c)).map((c, i) => ({ c, x: -108 + (i % 20) * 11.4, y: -22 + Math.floor(i / 20) * 11.4 }));

// ── 두 천체의 만남: 가벼운 쪽은 바깥으로, 무거운 쪽은 안으로 ──
const LIGHT = Array.from({ length: 40 }, (_, i) => { const k = i / 39; return k < 0.5 ? [-96 + 150 * k, 26 - 34 * k] : [-21 + 118 * (k - 0.5) * 2, 9 - 48 * ((k - 0.5) * 2) ** 0.85]; });
const HEAVY = Array.from({ length: 60 }, (_, i) => { const k = i / 59; if (k < 0.4) return [70 - 200 * k, -20 + 60 * k]; const a = 2.9 + (k - 0.4) * 7, r = 20 * (1 - (k - 0.4) / 0.6) + 2; return [8 + Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.5]; });
const scatter = computed(() => { const k = seg(props.p, 0.05, 0.92); return { a: along(LIGHT, k < 0.45 ? k * 0.9 : 0.405 + (k - 0.45) * 1.08), b: along(HEAVY, k) }; });

const HOLES = [{ n: "태양 질량의 블랙홀", e: 67, t: "10⁶⁷년" }, { n: "궁수자리 A*", e: 87, t: "10⁸⁷년" }, { n: "가장 무거운 블랙홀", e: 100, t: "10¹⁰⁰년" }];

// ── 시대: 가로는 10ⁿ년의 n(0 → 112) ──
const ERAS = [{ n: "별", a: 6, b: 14, c: "#ffd27a" }, { n: "축퇴", a: 14, b: 40, c: "#8fa3c8" }, { n: "블랙홀", a: 40, b: 100, c: "#8a6cff" }, { n: "암흑", a: 100, b: 112, c: "#3a4260" }];
const EX = n => -110 + n / 112 * 220;
const eraNow = computed(() => { const n = mix(10.1, 106, seg(props.p, 0.12, 0.9)); return { x: EX(n), i: ERAS.findIndex(e => n < e.b), n: Math.round(n) }; });

// ── 섞이는 열 ──
const wave = a => Math.asin(Math.sin(a)) * 2 / Math.PI; // 벽에 튕기는 일정한 빠르기
const rand = (i, a) => { const v = Math.sin(i * 12.9898 + a) * 43758.5453; return v - Math.floor(v); };
const heat = computed(() => {
  const k = seg(props.p, 0.1, 0.82), slow = k - k * k / 2; // 움직인 거리: 빠른 쪽은 갈수록 덜, 느린 쪽은 고르게 나아간다
  const warm = [mix(255, 160, k), mix(138, 150, k), mix(76, 190, k)], cold = [mix(84, 160, k), mix(140, 150, k), mix(255, 190, k)], css = c => `rgb(${c.map(Math.round).join(",")})`;
  const list = Array.from({ length: 36 }, (_, i) => { const left = i % 2 === 0, go = f => (t.value * 0.4 + (left ? 14 * slow : 0)) * f; return { x: (left ? -57 : 57) + 46 * wave(rand(i, 1) * TAU + go(0.6 + 0.7 * rand(i, 2))), y: -8 + 21 * wave(rand(i, 3) * TAU + go(0.8 + 0.7 * rand(i, 4))), c: css(left ? warm : cold) }; });
  return { k, list, hot: Math.round(mix(90, 45, k)), cool: Math.round(mix(0, 45, k)), flow: 1 - k };
});

const force = computed(() => { const k = seg(props.p, 0.08, 0.95), push = 4 * 9 ** k, open = Math.max(0, push - 20); return { push, open, stars: Array.from({ length: 46 }, (_, i) => { const r = 8 + 26 * Math.sqrt((i * 0.5698) % 1), a = ((i * 0.7549) % 1) * TAU + t.value * 0.25, g = 1 + open * 0.055 * (r / 34); return { x: Math.cos(a) * r * g, y: Math.sin(a) * r * g * 0.62 }; }), win: push > 20 }; });

const PLANETS = [{ n: "해왕성", x: 104, r: 4.6, c: "#5a80e0", t: "약 46년", at: 0.14 }, { n: "토성", x: 56, r: 6, c: "#e0c88f", t: "약 8년", at: 0.36 }, { n: "목성", x: 8, r: 7, c: "#d9b48f", t: "약 3년", at: 0.56 }, { n: "지구", x: -42, r: 3.6, c: "#6fa8ff", t: "약 3개월", at: 0.76 }];
const RULES = [{ n: "우리은하 속 태양", a: "2억 년 남짓", b: "약 6천만 년 전" }, { n: "태양을 도는 지구", a: "1년", b: "약 3개월 전" }, { n: "지구를 스치듯 도는 위성", a: "84분", b: "약 30분 전" }];
const arc = (r, k) => { const a = TAU * Math.min(0.9999, k) - Math.PI / 2; return `M0 ${-r}A${r} ${r} 0 ${k > 0.5 ? 1 : 0} 1 ${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`; };

// ── 빅 립 카운트다운: 남은 시간(초)의 로그 ──
const cx = s => 108 - (Math.log10(s) + 19) / 35.5 * 214;
const CLOCK = [{ n: "은하단", t: "10억 년", s: 3.2e16, up: true, a: "start" }, { n: "은하", t: "6천만 년", s: 1.9e15, up: false, a: "start" }, { n: "행성계", t: "3개월", s: 7.9e6, up: true, a: "middle" }, { n: "행성", t: "30분", s: 1800, up: false, a: "middle" }, { n: "원자", t: "10⁻¹⁹초", s: 1e-19, up: true, a: "end" }].map(c => ({ ...c, x: cx(c.s) }));
const clockX = computed(() => mix(-108, 109, seg(props.p, 0.05, 0.9)));

// ── 멈췄다가 줄어드는 우주 ──
const TX = x => -106 + (x + 13.8) / 34 * 212, TY = a => 30 - a * 40;
const TURN = Array.from({ length: 121 }, (_, i) => { const x = -13.8 + 33.3 * i / 120; return [TX(x), TY(crunch(x)), x]; });
const turn = computed(() => { const x = mix(0, 19.4, seg(props.p, 0.12, 0.94)); return { done: polyline(TURN.filter(q => q[2] <= x)), x: TX(x), y: TY(crunch(x)), word: x < 0.3 ? "지금" : x < 10 ? "팽창" : x < 12.2 ? "멈춤" : "수축" }; });

const FLOCK = Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, r = Math.sqrt((i + 0.6) / 34); return { x: Math.cos(a) * r, y: Math.sin(a) * r, tilt: i * 47, c: i % 3 ? "#9fc4ff" : "#ffd28a", s: 3.4 + (i * 0.37 % 1) * 2.4 }; });
const squeeze = computed(() => { const k = seg(props.p, 0.08, 0.9), n = 100 ** k, g = mix(1, 0.1, k ** 0.8); return { list: FLOCK.map(f => ({ ...f, X: f.x * 128 * g, Y: f.y * 62 * g })), n: n < 1.5 ? "지금과 비슷함" : `지금의 약 ${Math.max(2, Math.round(n))}분의 1` }; });

const KX = T => -104 + Math.log10(T / 2.7) / 4 * 208;
const sky = computed(() => {
  const T = 2.7 * 10 ** (4 * seg(props.p, 0.06, 0.94) * 0.97), b = clamp01((T - 500) / 2600), [r, g, l] = blackbodyColor(Math.max(1500, T)).map(v => Math.round(255 * Math.min(1, v) * b * 0.8 + 14));
  return { x: KX(T), c: `rgb(${r},${g},${l})`, T: T < 10 ? T.toFixed(1) : T < 1000 ? Math.round(T / 10) * 10 : (Math.round(T / 100) * 100).toLocaleString("ko-KR"), lit: T > 2200, into: T > 5800, near: T > 4600 && T <= 5800 };
});
const RAYS = Array.from({ length: 8 }, (_, i) => i * 45);

const BACK = [{ n: "원자", t: "3,000℃ 아래" }, { n: "원자핵·전자", t: "3,000℃ 위" }, { n: "양성자·중성자", t: "수십억 ℃" }, { n: "쿼크", t: "약 2조 ℃" }];
const backAt = computed(() => Math.min(3, Math.floor(seg(props.p, 0.05, 0.95) * 4)));

const ENDS = [{ id: "heat", n: "열죽음", if: "그대로라면", what: "차갑고 고른 우주", c: "#8fb8ff" }, { id: "rip", n: "빅 립", if: "강해지면", what: "모두 찢어진 우주", c: "#ff8a78" }, { id: "crunch", n: "빅 크런치", if: "약해지면", what: "뜨겁게 압축된 우주", c: "#ffc861" }];
const SEEDS = Array.from({ length: 22 }, (_, i) => ({ a: i * 2.4, r: Math.sqrt((i + 0.5) / 22) }));
const loop = computed(() => (t.value * 0.16) % 1);
const endDots = id => SEEDS.map((s, i) => {
  const k = loop.value, g = id === "heat" ? 1 : id === "rip" ? 0.32 + 1.5 * k ** 3 : 1 - 0.86 * k ** 1.6;
  return { x: Math.cos(s.a + (id === "heat" ? 0.12 * Math.sin(t.value * 0.3 + i) : 0)) * s.r * 25 * g, y: Math.sin(s.a) * s.r * 25 * g, o: id === "heat" ? 0.35 : id === "rip" ? 1 - k ** 4 : 0.55 + 0.45 * k };
});
</script>

<template>
  <div class="fe">
    <p class="fe-title">{{ title }}</p>

    <svg v-if="mode === 'supernova'" viewBox="-120 -50 240 102" class="fe-svg" aria-hidden="true">
      <path d="M-106 -42V40H110" class="fe-axis" /><text x="-102" y="-40">밝음</text><text x="110" y="50" text-anchor="end">멀리 있는 초신성 →</text>
      <path :d="EXPECTED" class="fe-dash" /><path :d="OBSERVED" class="fe-hotline" :style="{ opacity: seg(p, .72, .9) }" />
      <circle v-for="(s, i) in SN" :key="i" :cx="s.x" :cy="s.y" r="2.6" class="fe-sn" :style="{ opacity: seg(p, s.at, s.at + .06) }" />
      <text x="110" y="-8" text-anchor="end" class="fe-cool">팽창이 느려질 때의 예상</text><text x="22" y="30" text-anchor="end" class="fe-hot">실제 관측</text>
    </svg>

    <template v-else-if="mode === 'budget'">
      <div class="fe-stack"><b v-for="(b, i) in PARTS" :key="b.n" :style="{ width: `${b.v * seg(p, .06 + i * .16, .36 + i * .16)}%`, background: b.c }"></b></div>
      <ul class="fe-legend"><li v-for="b in PARTS" :key="b.n"><i :style="{ background: b.c }"></i>{{ b.n }}<em>약 {{ b.v }}%</em></li></ul>
    </template>

    <svg v-else-if="mode === 'futures'" viewBox="-120 -48 240 102" class="fe-svg" aria-hidden="true">
      <path d="M-106 -42V40H112" class="fe-axis" /><path :d="PAST" class="fe-past" /><path :d="`M${FX(0)} -40V40`" class="fe-nowline" /><text :x="FX(0)" y="51" text-anchor="middle" class="fe-hot">지금</text><text x="-106" y="51">빅뱅</text><text x="112" y="51" text-anchor="end">미래 →</text>
      <g v-for="f in futures" :key="f.n"><path :d="f.path" fill="none" :stroke="f.c" stroke-width="2" /><text :x="f.lx" :y="f.ly" text-anchor="middle" :style="{ fill: f.c, opacity: f.show ? 1 : 0 }">{{ f.n }}</text></g>
      <circle :cx="FX(0)" :cy="FY(1)" r="3" class="fe-now" />
    </svg>

    <svg v-else-if="mode === 'horizon'" viewBox="-120 -38 240 74" class="fe-svg" aria-hidden="true">
      <text x="-116" y="-25">{{ horizon.when ? `약 ${horizon.when.toLocaleString("ko-KR")}억 년 뒤` : "지금" }}</text><text x="116" y="-25" text-anchor="end" class="fe-lead">파장 {{ horizon.z }}배</text>
      <path :d="horizon.wave" fill="none" :stroke="horizon.c" stroke-width="2" :opacity="horizon.o" />
    </svg>

    <svg v-else-if="mode === 'gas'" viewBox="-120 -42 240 88" class="fe-svg" aria-hidden="true">
      <path :d="gas.area" class="fe-gas" /><path :d="gas.path" class="fe-gasline" /><path d="M-106 28H110" class="fe-axis" /><circle :cx="gas.x" :cy="gas.y" r="3.4" class="fe-now" />
      <text x="110" y="-32" text-anchor="end" class="fe-lead">남은 기체 약 {{ gas.left }}%</text><text x="-106" y="41">지금</text><text :x="GX(.56)" y="41" text-anchor="middle">1조 년 뒤</text><text x="112" y="41" text-anchor="end">10조 년 뒤</text>
    </svg>

    <svg v-else-if="mode === 'lifespan'" viewBox="-120 -44 240 92" class="fe-svg" aria-hidden="true">
      <path v-for="n in 8" :key="n" :d="`M${LX(n + 5)} -40V38`" class="fe-grid" /><path :d="`M${LX(10.14)} -42V38`" class="fe-nowline" /><text :x="LX(10.14)" y="47" text-anchor="middle" class="fe-hot">138억 년</text>
      <g v-for="(s, i) in LIVES" :key="s.n" :transform="`translate(0 ${-30 + i * 20})`">
        <circle cx="-112" cy="0" :r="s.r" :fill="s.c" /><text x="-101" y="3.5">{{ s.n }}</text>
        <rect :x="LX(6)" y="-4" height="8" rx="4" :width="Math.max(1, (LX(s.y) - LX(6)) * seg(p, .06 + i * .14, .4 + i * .16))" :fill="s.c" />
        <text :x="i > 1 ? LX(s.y) - 6 : LX(s.y) + 5" y="3.5" :text-anchor="i > 1 ? 'end' : 'start'" :class="i > 1 ? 'fe-in' : 'fe-lead'" :style="{ opacity: seg(p, .36 + i * .16, .44 + i * .16) }">{{ s.t }}</text>
      </g>
    </svg>

    <template v-else-if="mode === 'leftovers'">
      <svg viewBox="-120 -32 240 66" class="fe-svg" aria-hidden="true"><circle v-for="(d, i) in DOTS" :key="i" :cx="d.x" :cy="d.y" r="3.8" :fill="d.c" :style="{ opacity: seg(p, i * .006, i * .006 + .08) * (i > 98 ? 1 : mix(1, .55, seg(p, .6, 1))) }" /></svg>
      <ul class="fe-legend"><li v-for="r in REMAIN" :key="r.n"><i :style="{ background: r.c }"></i>{{ r.n }}<em>{{ r.v > 1 ? `약 ${r.v}개` : "1개 미만" }}</em></li></ul>
    </template>

    <svg v-else-if="mode === 'scatter'" viewBox="-120 -46 240 96" class="fe-svg" aria-hidden="true">
      <ellipse cx="8" cy="0" rx="86" ry="36" class="fe-galaxy" /><circle cx="8" cy="0" r="5" class="fe-hole" />
      <path :d="scatter.a.path" class="fe-pathA" /><path :d="scatter.b.path" class="fe-pathB" />
      <circle :cx="scatter.a.at[0]" :cy="scatter.a.at[1]" r="3" class="fe-lightstar" /><circle :cx="scatter.b.at[0]" :cy="scatter.b.at[1]" r="4.6" class="fe-heavystar" />
      <text x="86" y="-37" text-anchor="end" class="fe-lead" :style="{ opacity: seg(p, .7, .85) }">은하 밖으로</text><text x="8" y="18" text-anchor="middle" class="fe-hot" :style="{ opacity: seg(p, .75, .9) }">중심으로</text><circle cx="-96" cy="43" r="2.6" class="fe-lightstar" /><text x="-89" y="46.5">가벼운 천체</text><circle cx="12" cy="43" r="4" class="fe-heavystar" /><text x="20" y="46.5">무거운 천체</text>
    </svg>

    <div v-else-if="mode === 'hawking'" class="fe-rows">
      <div v-for="(h, i) in HOLES" :key="h.n"><span>{{ h.n }}<em>{{ h.t }}</em></span><div class="fe-track"><b :style="{ width: `${h.e * seg(p, .06 + i * .2, .4 + i * .22)}%` }"></b></div></div>
      <p class="fe-scale"><span>1년</span><span>10⁵⁰년</span><span>10¹⁰⁰년</span></p>
    </div>

    <svg v-else-if="mode === 'eras'" viewBox="-120 -34 240 66" class="fe-svg" aria-hidden="true">
      <rect v-for="(e, i) in ERAS" :key="e.n" :x="EX(e.a) + .6" y="-9" :width="EX(e.b) - EX(e.a) - 1.2" height="15" rx="3" :fill="e.c" :opacity="i === eraNow.i ? 1 : .32" />
      <text v-for="(e, i) in ERAS" :key="`t${e.n}`" :x="(EX(e.a) + EX(e.b)) / 2" y="-16" text-anchor="middle" :class="{ 'fe-lead': i === eraNow.i }">{{ e.n }}</text>
      <path :d="`M${EX(10.1)} 9V15`" class="fe-nowline" /><text :x="EX(10.1)" y="26" text-anchor="middle" class="fe-hot">지금</text><text :x="EX(50)" y="26" text-anchor="middle">10⁵⁰년</text><text :x="EX(100)" y="26" text-anchor="middle">10¹⁰⁰년</text>
      <circle :cx="eraNow.x" cy="-1.5" r="4.4" class="fe-now" />
    </svg>

    <svg v-else-if="mode === 'heat'" viewBox="-120 -48 240 88" class="fe-svg" aria-hidden="true">
      <rect x="-112" y="-36" width="224" height="56" rx="8" class="fe-box" /><path d="M0 -36V-22M0 6V20" class="fe-wall" />
      <circle v-for="(m, i) in heat.list" :key="i" :cx="m.x" :cy="m.y" r="2.6" :fill="m.c" />
      <g :opacity="heat.flow"><path d="M-16 -8H14" class="fe-flow" /><path d="M8 -13L15 -8L8 -3" class="fe-flow" /></g>
      <text x="-57" y="34" text-anchor="middle" class="fe-lead">{{ heat.hot }}℃</text><text x="57" y="34" text-anchor="middle" class="fe-lead">{{ heat.cool }}℃</text><text x="0" y="34" text-anchor="middle">{{ heat.k > .97 ? "변화 없음" : "열의 흐름" }}</text>
    </svg>

    <svg v-else-if="mode === 'ripForce'" viewBox="-120 -46 240 92" class="fe-svg" aria-hidden="true">
      <circle v-for="(s, i) in force.stars" :key="i" :cx="s.x" :cy="s.y" r="1.5" fill="#d9e4ff" /><circle r="4" class="fe-core" :opacity="mix(1, .3, clamp01(force.open / 16))" />
      <g v-for="d in [-1, 1]" :key="d" :transform="`scale(${d} 1)`"><path d="M100 -9H80" class="fe-pull" /><path d="M86 -14L79 -9L86 -4" class="fe-pull" /><path :d="`M78 9H${78 + force.push}`" class="fe-push" /><path :d="`M${72 + force.push} 4L${79 + force.push} 9L${72 + force.push} 14`" class="fe-push" /></g>
      <text x="0" y="-35" text-anchor="middle" :class="force.win ? 'fe-hot' : 'fe-lead'">{{ force.win ? "팽창이 더 강함: 은하가 흩어짐" : "중력이 더 강함: 은하가 유지됨" }}</text>
    </svg>

    <svg v-else-if="mode === 'ripOrbit'" viewBox="-120 -40 240 78" class="fe-svg" aria-hidden="true">
      <circle cx="-104" cy="0" r="12" class="fe-sun" /><path d="M-90 0H116" class="fe-axis" />
      <g v-for="q in PLANETS" :key="q.n">
        <circle :cx="q.x + 26 * seg(p, q.at, q.at + .2)" :cy="-20 * seg(p, q.at, q.at + .2)" :r="q.r" :fill="q.c" :opacity="1 - .75 * seg(p, q.at + .08, q.at + .22)" />
        <circle :cx="q.x" cy="0" :r="q.r" class="fe-ghost" :opacity="seg(p, q.at, q.at + .1)" />
        <text :x="q.x" y="21" text-anchor="middle">{{ q.n }}</text><text :x="q.x" y="33" text-anchor="middle" class="fe-hot" :style="{ opacity: seg(p, q.at, q.at + .08) }">{{ q.t }}</text>
      </g>
      <text x="-116" y="-28">빅 립까지 남은 시간</text>
    </svg>

    <div v-else-if="mode === 'ripRule'" class="fe-rules">
      <div v-for="(r, i) in RULES" :key="r.n">
        <svg viewBox="-20 -20 40 40" aria-hidden="true"><circle r="15" class="fe-ghost" /><path :d="arc(15, .28 * seg(p, .08 + i * .26, .3 + i * .26) + .001)" class="fe-arc" /><circle r="3.4" class="fe-core" /></svg>
        <p>{{ r.n }}<em>한 바퀴 {{ r.a }}</em></p><strong :style="{ opacity: seg(p, .26 + i * .26, .34 + i * .26) }">{{ r.b }}</strong>
      </div>
    </div>

    <svg v-else-if="mode === 'ripClock'" viewBox="-120 -44 240 88" class="fe-svg" aria-hidden="true">
      <path d="M-108 0H108" class="fe-axis" /><path v-for="n in 7" :key="n" :d="`M${108 - (n * 5 - .5) / 35.5 * 214 + 3} -3V3`" class="fe-axis" /><path :d="`M-108 0H${clockX}`" class="fe-hotline" />
      <g v-for="c in CLOCK" :key="c.n" :opacity="clockX >= c.x - .5 ? 1 : .42">
        <path :d="`M${c.x} 0V${c.up ? -12 : 12}`" class="fe-axis" /><circle :cx="c.x" cy="0" r="3.6" :class="clockX >= c.x - .5 ? 'fe-now' : 'fe-wait'" />
        <text :x="c.x" :y="c.up ? -29 : 22" :text-anchor="c.a" class="fe-lead">{{ c.n }}</text><text :x="c.x" :y="c.up ? -17 : 34" :text-anchor="c.a">{{ c.t }}</text>
      </g>
    </svg>

    <svg v-else-if="mode === 'turn'" viewBox="-120 -48 240 96" class="fe-svg" aria-hidden="true">
      <path d="M-108 30H110" class="fe-axis" /><path :d="polyline(TURN)" class="fe-dash" /><path :d="turn.done" class="fe-crunch" /><circle :cx="turn.x" :cy="turn.y" r="4" class="fe-now" />
      <text :x="Math.max(-20, turn.x - 8)" :y="Math.min(23, turn.y + 17)" text-anchor="end" class="fe-lead">{{ turn.word }}</text><text x="-106" y="43">빅뱅</text><text :x="TX(0)" y="43" text-anchor="middle">138억 년</text><text :x="TX(11)" y="-35" text-anchor="middle">가장 클 때: 약 250억 년</text><text x="114" y="43" text-anchor="end">약 333억 년</text>
    </svg>

    <svg v-else-if="mode === 'squeeze'" viewBox="-120 -46 240 92" class="fe-svg" aria-hidden="true">
      <ellipse v-for="(f, i) in squeeze.list" v-show="Math.abs(f.X) < 114 && Math.abs(f.Y) < 28" :key="i" :cx="f.X" :cy="f.Y - 4" :rx="f.s" :ry="f.s * .45" :transform="`rotate(${f.tilt} ${f.X} ${f.Y - 4})`" :fill="f.c" opacity=".8" />
      <text x="0" y="40" text-anchor="middle" class="fe-lead">우주의 크기: {{ squeeze.n }}</text>
    </svg>

    <svg v-else-if="mode === 'skyTemp'" viewBox="-120 -52 240 98" class="fe-svg" aria-hidden="true">
      <rect x="-112" y="-48" width="224" height="50" rx="8" :fill="sky.c" /><circle cx="0" cy="-23" r="11" class="fe-sun" />
      <g v-for="a in RAYS" :key="a" :transform="`translate(0 -23) rotate(${a}) translate(${sky.into ? 25 : 15} 0) scale(${sky.into ? -1 : 1} 1)`" :opacity="sky.near ? .15 : 1"><path d="M0 0H9M5.5 -3L9 0L5.5 3" class="fe-ray" /></g>
      <text x="-104" y="-36" class="fe-lead" :style="{ fill: sky.lit ? '#10131c' : undefined }">{{ sky.T }} K</text>
      <path d="M-104 16H108" class="fe-axis" /><path v-for="v in [2.7, 5800]" :key="v" :d="`M${KX(v)} 12V20`" class="fe-axis" /><circle :cx="sky.x" cy="16" r="4" class="fe-now" />
      <text x="-108" y="33">지금 2.7 K</text><text :x="KX(5800)" y="33" text-anchor="middle">태양 표면 5,800 K</text>
    </svg>

    <svg v-else-if="mode === 'rewind'" viewBox="-120 -44 240 88" class="fe-svg" aria-hidden="true">
      <g v-for="(b, i) in BACK" :key="b.n" :transform="`translate(${-91 + i * 60.5} -14)`" :opacity="i === backAt ? 1 : i < backAt ? .5 : .28">
        <template v-if="i === 0"><circle r="19" class="fe-ghost" /><circle r="4.5" class="fe-p" /><circle :cx="Math.cos(t * 1.6) * 19" :cy="Math.sin(t * 1.6) * 19" r="2.6" class="fe-e" /></template>
        <template v-else-if="i === 1"><circle cx="-4" cy="-3" r="5" class="fe-p" /><circle cx="4" cy="-3" r="5" class="fe-n" /><circle cx="0" cy="4" r="5" class="fe-p" /><circle v-for="k in 3" :key="k" :cx="Math.cos(k * 2.1 + t * .7) * 18" :cy="Math.sin(k * 2.1 + t * .9) * 16" r="2.4" class="fe-e" /></template>
        <template v-else-if="i === 2"><circle v-for="k in 4" :key="k" :cx="Math.cos(k * 1.57 + .5 + .2 * Math.sin(t)) * 13" :cy="Math.sin(k * 1.57 + .5 + .2 * Math.sin(t)) * 13" r="5" :class="k % 2 ? 'fe-p' : 'fe-n'" /></template>
        <template v-else><circle v-for="k in 9" :key="k" :cx="Math.cos(k * 2.4 + t * .8) * (5 + k * 1.6)" :cy="Math.sin(k * 2.4 + t * .8) * (5 + k * 1.6)" r="2.7" :class="`fe-q${k % 3}`" /></template>
        <text y="33" text-anchor="middle" class="fe-s" :class="{ 'fe-lead': i === backAt }">{{ b.n }}</text><text y="46" text-anchor="middle" class="fe-s" :class="{ 'fe-hot': i === backAt }">{{ b.t }}</text>
        <path v-if="i < 3" d="M27 0L32 0M29.5 -3L32.5 0L29.5 3" class="fe-ray" />
      </g>
    </svg>

    <template v-else-if="mode === 'summary'">
      <p class="fe-lead2">암흑 에너지가…</p>
      <div class="fe-three">
        <div v-for="(e, i) in ENDS" :key="e.id" :style="{ opacity: .25 + .75 * seg(p, .04 + i * .16, .2 + i * .16) }">
          <span>{{ e.if }}</span>
          <svg viewBox="-32 -32 64 64" aria-hidden="true"><circle r="30" class="fe-disc" :style="{ fill: e.c }" /><circle v-for="(d, k) in endDots(e.id)" :key="k" v-show="d.x * d.x + d.y * d.y < 820" :cx="d.x" :cy="d.y" r="1.9" :fill="e.c" :opacity="d.o" /></svg>
          <b :style="{ color: e.c }">{{ e.n }}</b><small>{{ e.what }}</small>
        </div>
      </div>
    </template>

    <p v-if="NOTES[mode]" class="fe-note">{{ NOTES[mode] }}</p>
  </div>
</template>

<style scoped>
.fe { display: grid; gap: 10px; }
.fe-title { margin: 0; font-size: 12.5px; color: #d7d9e2; }
.fe-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.fe-svg { display: block; width: 100%; height: auto; }
.fe-svg text { font-size: 10px; fill: #9ba2ad; font-variant-numeric: tabular-nums; }
.fe-svg .fe-lead { fill: #f0f1f4; font-weight: 600; } .fe-svg .fe-hot { fill: #ffb27a; } .fe-svg .fe-cool { fill: #9fc4ff; } .fe-svg .fe-in { fill: #1a120c; font-weight: 600; }
.fe-svg .fe-s { font-size: 9px; }
.fe-axis { fill: none; stroke: #ffffff38; } .fe-grid { stroke: #ffffff12; } .fe-nowline { stroke: #ffb27a90; stroke-dasharray: 3 3; }
.fe-dash { fill: none; stroke: #9fc4ff90; stroke-width: 1.4; stroke-dasharray: 4 3; } .fe-hotline { fill: none; stroke: #fd7e14; stroke-width: 2; } .fe-past { fill: none; stroke: #e6e9f2; stroke-width: 2; }
.fe-sn { fill: #ffd2a8; } .fe-now { fill: #fd7e14; filter: drop-shadow(0 0 5px #fd7e14); } .fe-wait { fill: #4a5266; }
.fe-stack { display: flex; height: 22px; border-radius: 6px; overflow: hidden; background: #ffffff10; }
.fe-legend { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: #c1c6cf; }
.fe-legend li { display: flex; align-items: center; gap: 7px; } .fe-legend i { width: 9px; height: 9px; border-radius: 50%; } .fe-legend em { margin-left: auto; font-style: normal; color: #f0f1f4; }
.fe-gas { fill: #5a8cff2e; } .fe-gasline { fill: none; stroke: #8fb8ff; stroke-width: 2; }
.fe-galaxy { fill: #b9c8ff0d; stroke: #b9c8ff40; } .fe-hole { fill: #000; stroke: #ffb070; stroke-width: 1.4; }
.fe-pathA { fill: none; stroke: #9fc4ff88; stroke-dasharray: 3 2; } .fe-pathB { fill: none; stroke: #ffb27a88; stroke-dasharray: 3 2; } .fe-lightstar { fill: #cfe0ff; } .fe-heavystar { fill: #ffc79a; }
.fe-rows { display: grid; gap: 7px; font-size: 12px; color: #c1c6cf; } .fe-rows div { display: grid; gap: 3px; } .fe-rows em { float: right; font-style: normal; color: #f0f1f4; }
.fe-rows .fe-track { display: block; height: 8px; border-radius: 4px; background: #ffffff10; overflow: hidden; } .fe-track b { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #4b3aa8, #a58cff); }
.fe-scale { display: flex; justify-content: space-between; margin: 0; font-size: 10.5px; color: #8d949f; }
.fe-box { fill: #ffffff08; stroke: #ffffff24; } .fe-wall { stroke: #ffffff70; stroke-width: 2; } .fe-flow { fill: none; stroke: #ffd2a8; stroke-width: 2; stroke-linecap: round; }
.fe-core { fill: #ffe2a8; filter: drop-shadow(0 0 4px #ffcf8a); } .fe-pull { fill: none; stroke: #7fb0ff; stroke-width: 2.2; stroke-linecap: round; } .fe-push { fill: none; stroke: #ff7a6a; stroke-width: 2.2; stroke-linecap: round; }
.fe-sun { fill: #ffdf9a; filter: drop-shadow(0 0 5px #ffcf8a); } .fe-ghost { fill: none; stroke: #ffffff45; stroke-dasharray: 2 3; }
.fe-rules { display: grid; gap: 6px; } .fe-rules div { display: grid; grid-template-columns: 38px 1fr auto; align-items: center; gap: 8px; } .fe-rules svg { width: 38px; height: 38px; }
.fe-rules p { margin: 0; font-size: 12px; color: #c1c6cf; word-break: keep-all; } .fe-rules em { display: block; font-style: normal; font-size: 10.5px; color: #8d949f; } .fe-rules strong { font-size: 12px; font-weight: 600; color: #ffb27a; }
.fe-arc { fill: none; stroke: #ff7a6a; stroke-width: 3.4; stroke-linecap: round; } .fe-crunch { fill: none; stroke: #ffc04a; stroke-width: 2; } .fe-ray { fill: none; stroke: #ffffffc0; stroke-width: 1.3; stroke-linecap: round; }
.fe-p { fill: #ff9a68; } .fe-n { fill: #6c9dff; } .fe-e { fill: #8be9ff; } .fe-q0 { fill: #ff6a62; } .fe-q1 { fill: #58e07c; } .fe-q2 { fill: #6a92ff; }
.fe-lead2 { margin: 0 0 -4px; font-size: 11.5px; color: #9ba2ad; text-align: center; }
.fe-three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .fe-three div { display: grid; justify-items: center; gap: 4px; text-align: center; }
.fe-three svg { width: 100%; max-width: 72px; } .fe-three span { font-size: 11.5px; color: #e4e7ee; } .fe-three b { font-size: 13px; } .fe-three small { font-size: 10.5px; line-height: 1.4; color: #8d949f; word-break: keep-all; }
.fe-disc { fill-opacity: .07; stroke: #ffffff1f; }
</style>
