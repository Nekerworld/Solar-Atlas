<script setup>
// '태양계의 탄생' 카드. 모드마다 그림 하나 + 짧은 덧말. 과정은 p(카드 진행 0–1), 되풀이되는 움직임은 t(초).
import { computed } from "vue";
import { clamp01, mix, polyline, seg, useCardClock } from "./cardMotion";

const props = defineProps({ mode: { type: String, default: "disk" }, p: { type: Number, default: 1 } });
const t = useCardClock();
const TAU = Math.PI * 2;

const TITLES = {
  disk: "돌던 구름이 원반이 되는 이유", dust: "먼지에서 행성까지 (크기 로그 눈금)", snowline: "눈 선: 재료가 갈리는 경계", coreGas: "거대 행성의 문턱",
  stream: "흐름 불안정: 떼로 몰려 무너지기", runaway: "폭주 성장: 큰 것이 더 빨리 큰다", merge: "수십 개에서 넷으로",
  clockGas: "기체가 걷히기 전에 (로그 눈금)", iceGiant: "무엇으로 이루어졌나 (질량)", clockRock: "다 자라기까지 걸린 시간 (로그 눈금)",
  scatter: "미행성을 튕겨 내며 옮겨 가다", migrate: "거대 행성의 재배치 (니스 모형)", resonance: "명왕성과 해왕성의 3:2 공명",
  ringAge: "고리는 언제 생겼나", rings: "로슈 한계: 위성이 부서지는 거리", ringSpread: "조각이 고리가 되기까지",
  impact: "충돌한 두 천체의 크기", isotope: "산소 동위원소 지문", moon: "로슈 한계 바깥에서 뭉친 달", recede: "멀어지는 달 (실제 비율)", today: "행성을 만들고 남은 재료",
};
const title = computed(() => TITLES[props.mode] ?? "");

// 멀어지는 달: 약 2.4만 → 38.4만 km. 처음에 빨리, 갈수록 천천히 멀어진다. 지구·달·거리는 같은 축척
const KM0 = 24000, KM1 = 384400, KM_PX = 1640;
const km = computed(() => mix(KM0, KM1, 1 - (1 - clamp01((props.p - 0.05) / 0.85)) ** 3));
const kmText = computed(() => (Math.round(km.value / 100) * 100).toLocaleString("ko-KR"));

// 도는 구름 → 납작한 원반: 회전축 방향으로만 무너지고, 줄어들수록 빨리 돈다
const flat = computed(() => {
  const k = seg(props.p, 0.1, 0.85), rx = mix(50, 40, k), ry = mix(44, 5, k);
  // 각속도가 k에 따라 커지므로 진행 p로 직접 적분한 각을 쓴다
  const a = props.p * 7 + k * k * 16 + t.value * mix(0.25, 1.2, k);
  return { k, rx, ry, dots: Array.from({ length: 26 }, (_, i) => { const r = Math.sqrt((i + 0.7) / 26.7), th = i * 2.4 + a * (1.4 - 0.5 * r); return [Math.cos(th) * r * rx, Math.sin(th) * r * mix(9, 4, k) + Math.sin(i * 5.1) * Math.sqrt(1 - r * r) * ry * mix(0.85, 0.2, k), 0.45 + 0.55 * (Math.sin(th) + 1) / 2]; }) };
});

// 핵 성장과 기체 폭주: 지구 질량의 10배를 넘는 순간 기체가 쏟아져 들어온다(세로는 로그)
const massAt = k => k < 0.6 ? 10 ** mix(-0.6, 1, k / 0.6) : 10 ** (1 + 1.5 * clamp01((k - 0.6) / 0.16) ** 1.6);
const gx = k => 14 + k * 190, gy = m => 84 - (Math.log10(m) + 0.7) / 3.4 * 74;
const core = computed(() => { const k = 0.02 + 0.93 * seg(props.p, 0.04, 0.9), m = massAt(k); return { k, m, path: polyline(Array.from({ length: 61 }, (_, i) => [gx(k * i / 60), gy(massAt(k * i / 60))])) }; });

// 흐름 불안정: 고르게 흩어진 자갈 → 띠로 몰림 → 덩어리 셋으로 무너짐
const LUMPS = [[-70, -4], [2, 6], [72, -8]];
const pebbles = computed(() => {
  const a = seg(props.p, 0.08, 0.45), b = seg(props.p, 0.5, 0.88);
  return { a, b, list: Array.from({ length: 72 }, (_, i) => {
    const x0 = -112 + ((i * 61.8) % 224), y0 = -32 + ((i * 37.7) % 64), [lx, ly] = LUMPS[x0 < -34 ? 0 : x0 < 37 ? 1 : 2];
    const y1 = mix(y0, y0 * 0.18, a) + 1.5 * Math.sin(t.value * 1.4 + i);
    return [mix(x0, lx + Math.cos(i) * 3, b), mix(y1, ly + Math.sin(i * 1.7) * 3, b)];
  }) };
});

// 폭주 성장: 큰 것 하나가 궤도 근처의 작은 것들을 삼킨다. 삼킨 만큼만(부피) 커진다
const SMALL = Array.from({ length: 22 }, (_, i) => ({ a: i * 2.4, r: 16 + (i * 7.3) % 40, s: 1.6 + (i % 4) * 0.5 })).sort((a, b) => a.r - b.r);
const eat = computed(() => {
  const at = SMALL.map((_, i) => 0.1 + 0.75 * Math.sqrt(i / SMALL.length));
  let vol = 4 ** 3;
  const list = SMALL.map((s, i) => { const k = seg(props.p, at[i] - 0.09, at[i]); if (props.p >= at[i]) vol += (s.s * 3.1) ** 3; const r = s.r * (1 - k), th = s.a + t.value * 0.15 + k * 1.4; return { x: Math.cos(th) * r * 1.8, y: Math.sin(th) * r * 0.75, s: s.s, gone: props.p >= at[i] }; });
  return { list, r: Math.cbrt(vol), left: list.filter(s => !s.gone).length };
});

// 거대 충돌 단계: 궤도마다 하나씩이던 원시행성 24개가 부딪쳐 넷이 된다(가로는 태양 거리)
const FINAL = [{ n: "수성", a: 0.39, c: "#b9a28c", s: 3 }, { n: "금성", a: 0.72, c: "#e8c98a", s: 6 }, { n: "지구", a: 1, c: "#5b8fd6", s: 6.4 }, { n: "화성", a: 1.52, c: "#d0694a", s: 3.8 }];
const mx = a => -108 + (a - 0.25) / 1.6 * 216;
const EMB = Array.from({ length: 24 }, (_, i) => { const a = 0.3 + i * 0.058; const f = a < 0.5 ? 0 : a < 0.86 ? 1 : a < 1.32 ? 2 : 3; return { a, f, at: 0.18 + ((i * 7) % 20) / 20 * 0.6 }; });
const embryos = computed(() => {
  const list = EMB.map((e, i) => { const k = seg(props.p, e.at - 0.1, e.at), wob = 9 * seg(props.p, 0.08, 0.3) * Math.sin(t.value * 2 + i * 1.9); return { x: mix(mx(e.a), mx(FINAL[e.f].a), k), y: (i % 2 ? 7 : -7) * (1 - k) + wob * (1 - k), gone: props.p >= e.at }; });
  const done = f => EMB.filter(e => e.f === f && props.p >= e.at).length / EMB.filter(e => e.f === f).length;
  const left = list.filter(e => !e.gone).length;
  return { list, planets: FINAL.map((f, i) => ({ ...f, r: f.s * Math.cbrt(done(i)) })), n: Math.max(4, left + FINAL.filter((_, i) => done(i) > 0).length) };
});

// 3:2 공명: 해왕성이 세 바퀴 도는 동안 명왕성은 두 바퀴. 두 궤도가 가까운 곳에서 만나지 않는다
const PLU = { a: 39.5, e: 0.249 };
const kepler = (M, e) => { let E = M; for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E; };
const reso = computed(() => {
  const M = t.value * 0.42 + Math.PI, E = kepler(M, PLU.e), s = 1.05, b = PLU.a * Math.sqrt(1 - PLU.e ** 2), nep = M * 1.5 + Math.PI / 2; // 명왕성이 가장 가까이 올 때 해왕성은 늘 90° 떨어져 있다
  return { px: s * (PLU.a * (Math.cos(E) - PLU.e)), py: -s * b * Math.sin(E), nx: s * 30.1 * Math.cos(nep), ny: -s * 30.1 * Math.sin(nep), s, b, nTurn: Math.floor((M - Math.PI) * 1.5 / TAU) % 3, pTurn: Math.floor((M - Math.PI) / TAU) % 2 };
});

// 토성에 다가가는 위성: 로슈 한계 안에서 길게 늘어나 부서진다
const roche = computed(() => {
  const k = seg(props.p, 0.08, 0.75), r = mix(74, 31, k), pull = clamp01((46 - r) / 12), th = -0.5 + k * 1.3;
  return { r, pull, x: Math.cos(th) * r, y: Math.sin(th) * r, deg: th * 180 / Math.PI, broken: seg(props.p, 0.72, 0.95) };
});
// 부서진 조각: 안쪽이 더 빨리 돌아(케플러) 저절로 한 바퀴를 감는다
const ringBits = computed(() => {
  const time = seg(props.p, 0.05, 1) * 13 + t.value * 0.25;
  return Array.from({ length: 130 }, (_, i) => { const r = mix(26, 44, ((i * 0.618) % 1)), th = -0.3 + ((i * 0.7548) % 1) * 0.35 + time * (30 / r) ** 1.5; return [Math.cos(th) * r * 2.1, Math.sin(th) * r * 0.62]; });
});
// 달이 뭉치는 자리: 지구 로슈 한계(지구 반지름의 약 2.9배) 안쪽은 떨어지고 바깥쪽은 달로 뭉친다
const lunar = computed(() => {
  const k = seg(props.p, 0.25, 0.9), R = 15, lim = 2.9 * R, moon = -0.5 + t.value * 0.12;
  const list = Array.from({ length: 90 }, (_, i) => { const r0 = R * (1.5 + 3 * ((i * 0.618) % 1)), out = r0 > lim, th0 = i * 2.39 + t.value * 0.5 * (40 / r0) ** 1.5; const r = out ? mix(r0, 3.6 * R, k) : mix(r0, R * 0.9, clamp01(k * 1.5 - (i % 7) * 0.07)); let d = ((moon - th0) % TAU + TAU * 1.5) % TAU - Math.PI; return { x: Math.cos(out ? th0 + d * k : th0) * r, y: Math.sin(out ? th0 + d * k : th0) * r * 0.62, out, o: out ? 1 - 0.7 * k : 1 }; });
  return { R, lim, k, list, mx: Math.cos(moon) * 3.6 * R, my: Math.sin(moon) * 3.6 * R * 0.62 };
});

// 태양 거리 로그 눈금 0.3–50 AU
const A0 = Math.log10(0.3);
const A1 = Math.log10(50);
const ax = a => (Math.log10(a) - A0) / (A1 - A0) * 100;
const PLANETS = [
  { n: "수", a: 0.39, c: "#b9a28c", s: 5 }, { n: "금", a: 0.72, c: "#e8c98a", s: 7 }, { n: "지", a: 1, c: "#5b8fd6", s: 7 },
  { n: "화", a: 1.52, c: "#d0694a", s: 5 }, { n: "목", a: 5.2, c: "#d9b48a", s: 15 }, { n: "토", a: 9.5, c: "#e6cf9a", s: 13 },
  { n: "천", a: 19.2, c: "#9fd8e0", s: 9 }, { n: "해", a: 30.1, c: "#5a7fe0", s: 9 },
];
const SNOW = 2.7;

// 거대 행성 재배치(니스 모형의 대표 초기 배치 5.5 · 8.2 · 11.5 · 14.2 AU → 지금). 해왕성은 천왕성 안쪽에서 태어나 튕겨 나간다
const MIGRATE = [
  { n: "목성", a0: 5.45, a1: 5.2, c: "#d9b48a", s: 14 }, { n: "토성", a0: 8.2, a1: 9.5, c: "#e6cf9a", s: 12 },
  { n: "해왕성", a0: 11.5, a1: 30.1, c: "#5a7fe0", s: 9 }, { n: "천왕성", a0: 14.2, a1: 19.2, c: "#9fd8e0", s: 9 },
];
const M0 = Math.log10(4), M1 = Math.log10(50);
const gax = a => (Math.log10(a) - M0) / (M1 - M0) * 100;
const nice = computed(() => {
  const k = seg(props.p, 0.3, 0.72), jolt = Math.sin(Math.PI * clamp01((props.p - 0.24) / 0.5));
  return { k, belt: [mix(15.5, 30, k), mix(30, 50, k)], planets: MIGRATE.map((m, i) => ({ ...m, x: gax(m.a0 * (m.a1 / m.a0) ** k) + (i > 1 ? 3 * jolt * Math.sin(t.value * 6 + i * 2) : 0), y: i > 1 ? (i === 2 ? -11 : 11) * Math.sin(Math.PI * k) : 0 })) };
});

// 행성이 자라는 단계: 크기(m) 로그 눈금 1 µm – 10,000 km
const S0 = -6, S1 = 7;
const sx = m => (Math.log10(m) - S0) / (S1 - S0) * 100;
const GROWTH = [
  { label: "먼지", size: 1e-6, how: "서로 달라붙음" },
  { label: "자갈", size: 0.01, how: "기체 속에서 떼로 몰림" },
  { label: "미행성", size: 1e4, how: "무리가 중력으로 무너짐" },
  { label: "원시행성", size: 2e6, how: "폭주 성장 · 달~화성 크기" },
  { label: "행성", size: 1.3e7, how: "거대 충돌로 합쳐짐" },
];

// 시계 0.1–100 백만 년 로그
const T0 = -1;
const T1 = 2;
const tx = myr => (Math.log10(myr) - T0) / (T1 - T0) * 100;
const CLOCKS = {
  clockGas: [
    { label: "원반에 기체가 남아 있던 시간", from: 0.1, to: 5, c: "#f2b27a" },
    { label: "목성의 핵이 생김", from: 0.1, to: 1, c: "#b98f66" },
    { label: "목성이 기체를 붙잡음", from: 1, to: 4, c: "#d9b48a" },
  ],
  clockRock: [
    { label: "목성 · 토성", from: 0.1, to: 4, c: "#d9b48a" },
    { label: "화성", from: 0.1, to: 8, c: "#d0694a" },
    { label: "지구", from: 0.1, to: 80, c: "#5b8fd6" },
  ],
};
// 수소·헬륨이 차지하는 질량 비율(모형마다 조금씩 다르다)
const GAS = [{ n: "목성", v: 90 }, { n: "토성", v: 78 }, { n: "천왕성", v: 15 }, { n: "해왕성", v: 12 }];
// 산소 동위원소 Δ¹⁷O(지구 = 0, 천분율). 달은 지구와 0.01‰ 안에서 같다
const ISO = [{ n: "베스타", v: -0.25, c: "#b9a28c" }, { n: "지구", v: 0, c: "#5b8fd6" }, { n: "달", v: 0, c: "#d7d2c8" }, { n: "화성", v: 0.32, c: "#d0694a" }];
const isoX = v => 56 + (v + 0.35) / 0.75 * 190;
// 지금의 태양계: 오르트 구름까지 담는 로그 눈금 0.3 – 10만 AU
const farX = a => (Math.log10(a) - Math.log10(0.3)) / (5 - Math.log10(0.3)) * 100;
</script>

<template>
  <div class="ss">
    <p class="ss-title">{{ title }}</p>

    <template v-if="mode === 'disk'">
      <svg viewBox="-120 -54 240 108" class="ss-auto" aria-hidden="true">
        <g transform="translate(-44 0)">
          <path d="M0 -52 V52" class="ss-dist" /><ellipse :rx="flat.rx" :ry="flat.ry" class="ss-disk" />
          <circle v-for="(q, i) in flat.dots" :key="i" :cx="q[0]" :cy="q[1]" r="1.7" class="ss-dust" :style="{ opacity: q[2] }" /><circle :r="mix(2, 7, flat.k)" class="ss-sun" />
        </g>
        <text x="22" y="-30" class="ss-hi">회전축 방향</text><text x="22" y="-17">막는 것이 없어 무너짐</text>
        <text x="22" y="10" class="ss-hi">옆 방향</text><text x="22" y="23">도는 힘이 버팀</text>
        <text x="22" y="46" class="ss-hot">{{ flat.k < 0.3 ? "천천히 도는 구름" : flat.k < 0.95 ? "줄어들수록 빨라짐" : "납작한 원반" }}</text>
      </svg>
      <p class="ss-note">팔을 오므린 피겨 선수처럼, 구름도 줄어들수록 빠르게 회전합니다. 이를 각운동량 보존이라 합니다.</p>
    </template>

    <template v-else-if="mode === 'snowline'">
      <div class="ss-axis">
        <b class="ss-zone rock" :style="{ width: `${ax(SNOW)}%` }">암석·금속</b>
        <b class="ss-zone ice" :style="{ left: `${ax(SNOW)}%`, width: `${100 - ax(SNOW)}%` }">+ 얼음 → 거대 행성</b>
        <i class="ss-snow" :style="{ left: `${ax(SNOW)}%` }"><em>눈 선 ≈ 2.7 AU (지금 기준)</em></i>
        <span v-for="p in PLANETS" :key="p.n" class="ss-pl" :style="{ left: `${ax(p.a)}%`, '--c': p.c, '--s': `${p.s}px` }"><em>{{ p.n }}</em></span>
      </div>
      <div class="ss-scale"><span>0.3 AU</span><span>1</span><span>10</span><span>50 AU</span></div>
      <p class="ss-note">눈 선 바깥에서는 얼음까지 재료가 되어 행성이 더 빠르게 자랐습니다. 원반이 식으면서 눈 선은 점차 안쪽으로 이동했습니다. (1 AU: 지구와 태양 사이의 거리)</p>
    </template>

    <template v-else-if="mode === 'coreGas'">
      <svg viewBox="0 0 250 104" class="ss-auto" aria-hidden="true">
        <path d="M14 6 V84 H244" class="ss-base" /><path :d="`M14 ${gy(10)} H244`" class="ss-limit" /><text x="20" :y="gy(10) - 5" class="ss-hot">문턱: 지구의 약 10배</text>
        <path :d="core.path" class="ss-line" /><circle :cx="gx(core.k)" :cy="gy(core.m)" :r="core.m > 11 ? 7 : 4" class="ss-gasdot" />
        <text x="20" y="14">행성의 무게</text><text x="244" y="98" text-anchor="end">시간 →</text>
        <text x="60" y="98" text-anchor="middle">얼음 · 암석 핵</text><text x="158" y="60" class="ss-hi" :style="{ opacity: seg(p, 0.62, 0.72) }">기체가 쏟아져 들어옴</text>
      </svg>
      <p class="ss-note">핵이 이 문턱을 넘으면 기체를 끌어당기는 속도가 급격히 빨라집니다. 목성은 이 과정을 거쳐 지구 질량의 318배가 되었습니다. (세로축: 로그 눈금)</p>
    </template>

    <template v-else-if="mode === 'stream'">
      <svg viewBox="-120 -46 240 92" class="ss-auto" aria-hidden="true">
        <circle v-for="(q, i) in pebbles.list" :key="i" :cx="q[0]" :cy="q[1]" r="1.6" class="ss-dust" />
        <circle v-for="l in LUMPS" :key="l[0]" :cx="l[0]" :cy="l[1]" :r="8 * pebbles.b" class="ss-rock" :style="{ opacity: seg(p, 0.75, 0.9) }" />
        <text x="0" y="44" text-anchor="middle" class="ss-hi">{{ p < 0.15 ? "고르게 흩어진 자갈" : p < 0.5 ? "기체 속에서 떼로 몰림" : p < 0.85 ? "무리의 중력으로 무너짐" : "지름 수십~수백 km 미행성" }}</text>
      </svg>
      <p class="ss-note">앞선 자갈들이 기체의 저항을 줄여 주면, 뒤따르는 자갈들이 따라붙어 무리가 점점 커집니다.</p>
    </template>

    <template v-else-if="mode === 'runaway'">
      <svg viewBox="-120 -48 240 100" class="ss-auto" aria-hidden="true">
        <template v-for="(s, i) in eat.list" :key="i"><circle v-if="!s.gone" :cx="s.x" :cy="s.y - 4" :r="s.s" class="ss-dust" /></template>
        <circle cy="-4" :r="eat.r + 9" class="ss-reach" /><circle cy="-4" :r="eat.r" class="ss-rock" />
        <text x="-116" y="48">점선: 끌어당기는 범위</text><text x="116" y="48" text-anchor="end" class="ss-hi">남은 미행성 {{ eat.left }}</text>
      </svg>
      <p class="ss-note">천체가 무거워질수록 물질을 끌어당기는 범위가 넓어져 더 빠르게 성장합니다. 주변의 물질을 모두 흡수하면 성장이 멈춥니다.</p>
    </template>

    <template v-else-if="mode === 'merge'">
      <svg viewBox="-120 -34 240 78" class="ss-auto" aria-hidden="true">
        <path d="M-114 0 H114" class="ss-base" />
        <template v-for="(e, i) in embryos.list" :key="i"><circle v-if="!e.gone" :cx="e.x" :cy="e.y" r="2.5" class="ss-dust" /></template>
        <template v-for="f in embryos.planets" :key="f.n"><circle :cx="mx(f.a)" :r="f.r" :style="{ fill: f.c }" /><text :x="mx(f.a)" y="24" text-anchor="middle" :style="{ opacity: seg(p, 0.78, 0.9) }">{{ f.n }}</text></template>
        <text x="-114" y="-24">태양 쪽 ←</text><text x="114" y="-24" text-anchor="end" class="ss-hi">남은 천체 {{ embryos.n }}개</text>
        <text x="0" y="42" text-anchor="middle">가로: 태양에서의 거리</text>
      </svg>
      <p class="ss-note">궤도가 교차한 원시행성들이 충돌해 하나로 합쳐집니다. (태양으로 떨어지거나 튕겨 나간 천체는 생략)</p>
    </template>

    <template v-else-if="mode === 'clockGas' || mode === 'clockRock'">
      <ul class="ss-clock">
        <li v-for="c in CLOCKS[mode]" :key="c.label">
          <span>{{ c.label }}</span>
          <div class="ss-track"><b :style="{ left: `${tx(c.from)}%`, width: `${(tx(c.to) - tx(c.from)) * seg(p, 0.03, 0.5)}%`, background: c.c }"></b></div>
        </li>
      </ul>
      <div class="ss-scale"><span>10만 년</span><span>100만</span><span>1000만</span><span>1억 년</span></div>
      <p class="ss-note">{{ mode === 'clockGas' ? '기체 원반이 사라지면 더 이상 붙잡을 기체가 없습니다. 거대 행성은 그 전에 성장한 행성들입니다.' : '기체를 끌어모으는 과정은 빠르지만, 암석 천체가 충돌해 합쳐지는 과정은 훨씬 오래 걸립니다.' }}</p>
    </template>

    <template v-else-if="mode === 'iceGiant'">
      <ul class="ss-comp">
        <li v-for="g in GAS" :key="g.n"><span>{{ g.n }}</span><div><b :style="{ width: `${g.v}%` }"></b><i></i></div><em>기체 약 {{ g.v }}%</em></li>
      </ul>
      <p class="ss-legend"><i class="gas"></i>수소 · 헬륨 <i class="ice"></i>물 · 메테인 · 암모니아 얼음과 암석</p>
      <p class="ss-note">늦게 자란 천왕성과 해왕성은 기체를 거의 붙잡지 못했습니다. (비율: 내부 모형으로 추정한 값)</p>
    </template>

    <template v-else-if="mode === 'dust'">
      <ul class="ss-growth">
        <li v-for="(g, i) in GROWTH" :key="g.label" :class="{ on: i < 3 }" :style="{ '--x': `${sx(g.size)}%` }"><b>{{ g.label }}</b><span>{{ g.how }}</span><i></i></li>
      </ul>
      <div class="ss-scale"><span>1 µm</span><span>1 m</span><span>1 km</span><span>1만 km</span></div>
      <p class="ss-note">1 m 안팎의 덩어리는 기체의 저항으로 속도를 잃어 태양으로 떨어지기 쉽습니다. 이 단계를 어떻게 넘었는지는 오랜 의문이었습니다. (밝은 세 줄: 지금 단계)</p>
    </template>

    <template v-else-if="mode === 'scatter'">
      <svg viewBox="0 -44 250 100" class="ss-auto" aria-hidden="true">
        <template v-for="(m, i) in MIGRATE" :key="m.n">
          <circle :cx="[34, 84, 128, 172][i]" cy="0" :r="m.s * 0.8" :style="{ fill: m.c }" /><text :x="[34, 84, 128, 172][i]" y="26" text-anchor="middle">{{ m.n }}</text>
          <path :d="i ? `M${[0, 98, 139, 183][i]} 0 h11 m-4 -4 l4 4 l-4 4` : 'M19 0 h-9 m4 -4 l-4 4 l4 4'" class="ss-arrow" />
        </template>
        <circle v-for="i in 5" :key="i" :cx="mix(236, 34, (t * 0.16 + i / 5) % 1)" :cy="-12 - 20 * Math.abs(Math.sin(((t * 0.16 + i / 5) % 1) * Math.PI * 4))" r="2.2" class="ss-ice" />
        <text x="236" y="-32" text-anchor="end" class="ss-cool">얼음 미행성</text>
        <text x="34" y="46" text-anchor="middle" class="ss-hot">안쪽으로</text><text x="128" y="46" text-anchor="middle" class="ss-hot">바깥으로</text>
      </svg>
      <p class="ss-note">행성이 미행성을 안쪽으로 튕겨 내면 그 반작용으로 바깥으로 이동합니다. 목성은 반대로 미행성을 태양계 밖으로 튕겨 내며 안쪽으로 이동합니다.</p>
    </template>

    <template v-else-if="mode === 'migrate'">
      <div class="ss-axis ss-nice">
        <b class="ss-band kb" :style="{ left: `${gax(nice.belt[0])}%`, width: `${gax(nice.belt[1]) - gax(nice.belt[0])}%` }"></b>
        <span v-for="m in nice.planets" :key="m.n" class="ss-pl" :style="{ left: `${m.x}%`, marginTop: `${m.y - m.s / 2}px`, '--c': m.c, '--s': `${m.s}px` }"><em>{{ m.n[0] }}</em></span>
      </div>
      <div class="ss-scale"><span>4 AU</span><span>7.5</span><span>14</span><span>27</span><span>50 AU</span></div>
      <p class="ss-note ss-strong">{{ nice.k < 0.02 ? "처음: 촘촘히 모인 네 행성" : nice.k < 0.98 ? "불안정: 해왕성이 천왕성을 넘어 튕겨 나감" : "지금의 자리" }}</p>
      <p class="ss-note">행성의 처음 순서와 위치는 시뮬레이션에서 자주 나타나는 결과이며, 아직 확정되지 않았습니다. (줄무늬 띠: 얼음 미행성)</p>
    </template>

    <template v-else-if="mode === 'resonance'">
      <svg viewBox="-70 -46 240 92" class="ss-auto" aria-hidden="true">
        <circle :r="30.1 * reso.s" class="ss-orb nep" /><ellipse :cx="-PLU.a * PLU.e * reso.s" :rx="PLU.a * reso.s" :ry="reso.b * reso.s" class="ss-orb plu" /><circle r="3" class="ss-sun" />
        <circle :cx="reso.nx" :cy="reso.ny" r="4.5" class="ss-nep" /><circle :cx="reso.px" :cy="reso.py" r="3" class="ss-plu" />
        <text x="66" y="-18" class="ss-cool">해왕성 3바퀴</text><g transform="translate(66 -10)"><rect v-for="i in 3" :key="i" :x="(i - 1) * 14" width="11" height="5" rx="2" class="ss-tick" :class="{ on: i - 1 <= reso.nTurn }" /></g>
        <text x="66" y="18" class="ss-hot">명왕성 2바퀴</text><g transform="translate(66 26)"><rect v-for="i in 2" :key="i" :x="(i - 1) * 14" width="11" height="5" rx="2" class="ss-tick plu" :class="{ on: i - 1 <= reso.pTurn }" /></g>
      </svg>
      <p class="ss-note">두 궤도는 겹쳐 보이지만, 공전 주기가 맞물려 있어 서로 가까워지지 않습니다. 해왕성이 이동하면서 명왕성을 이 궤도로 밀어낸 것으로 추정됩니다.</p>
    </template>

    <template v-else-if="mode === 'ringAge'">
      <svg viewBox="0 0 250 92" class="ss-auto" aria-hidden="true">
        <path d="M12 50 H240" class="ss-base" /><path d="M12 44 V56 M240 44 V56" class="ss-base" />
        <text x="12" y="70">46억 년 전</text><text x="12" y="82">태양계 탄생</text><text x="240" y="70" text-anchor="end">지금</text>
        <rect x="12" y="45" width="10" height="10" rx="3" class="ss-old" /><text x="12" y="16" class="ss-cool">함께 태어났다</text><text x="12" y="29">무거워 오래 버틴다</text>
        <rect :x="240 - 228 * 4 / 46" y="45" :width="228 * 3 / 46" height="10" rx="3" class="ss-new" /><text x="240" y="16" text-anchor="end" class="ss-hot">1억~4억 년 전</text><text x="240" y="29" text-anchor="end">얼음이 아직 깨끗하다</text>
      </svg>
      <p class="ss-note">고리의 나이는 쌓인 먼지의 양으로 추정합니다. 먼지가 쌓이고 떨어져 나가는 속도를 어떻게 계산하느냐에 따라 결과가 달라집니다.</p>
    </template>

    <template v-else-if="mode === 'rings'">
      <svg viewBox="-70 -58 240 116" class="ss-auto" aria-hidden="true">
        <circle r="19" class="ss-saturn" /><circle :r="19 * 2.4" class="ss-roche" />
        <g :transform="`translate(${roche.x} ${roche.y}) rotate(${roche.deg})`">
          <ellipse v-if="roche.broken < 0.05" :rx="5 + 6 * roche.pull" :ry="5 - 2.6 * roche.pull" class="ss-icy" />
          <template v-else><circle v-for="i in 9" :key="i" :cx="(i - 5) * (2.4 + 2.6 * roche.broken)" :cy="Math.sin(i * 2.3) * 6 * roche.broken" r="1.7" class="ss-icy" /></template>
          <path v-if="roche.pull > 0.05 && roche.broken < 0.05" :d="`M${-14 - 6 * roche.pull} 0 h-7 m3 -3 l-3 3 l3 3 M${14 + 6 * roche.pull} 0 h7 m-3 -3 l3 3 l-3 3`" class="ss-arrow" />
        </g>
        <text x="86" y="-30" class="ss-roche-label">점선: 로슈 한계</text><text x="86" y="-17">반지름의 약 2.4배</text>
        <text x="86" y="14" class="ss-hi">{{ roche.pull < 0.05 ? "둥근 위성" : roche.broken < 0.05 ? "길게 늘어남" : "산산이 부서짐" }}</text>
        <text x="86" y="27">{{ roche.pull < 0.05 ? "제 중력이 이김" : "조석력이 이김" }}</text>
      </svg>
      <p class="ss-note">로슈 한계 안쪽에서는 조석력이 위성의 중력보다 강합니다. 토성의 주요 고리는 모두 한계 안쪽에, 큰 위성은 모두 바깥쪽에 있습니다.</p>
    </template>

    <template v-else-if="mode === 'ringSpread'">
      <svg viewBox="-120 -36 240 84" class="ss-auto" aria-hidden="true">
        <circle v-for="(q, i) in ringBits.filter(b => b[1] < 0)" :key="`b${i}`" :cx="q[0]" :cy="q[1]" r="1.2" class="ss-icy" /><circle r="17" class="ss-saturn" /><circle v-for="(q, i) in ringBits.filter(b => b[1] >= 0)" :key="`f${i}`" :cx="q[0]" :cy="q[1]" r="1.2" class="ss-icy" />
        <text x="0" y="45" text-anchor="middle" class="ss-hi">{{ p < 0.2 ? "한곳에 모인 조각" : p < 0.65 ? "안쪽이 앞서가며 늘어남" : "토성을 감은 고리" }}</text>
      </svg>
      <p class="ss-note">안쪽 조각일수록 빠르게 돌아 덩어리가 길게 풀립니다. 이후 서로 부딪히며 두께 수십 m의 얇은 고리가 됩니다.</p>
    </template>

    <template v-else-if="mode === 'impact'">
      <svg viewBox="-120 -46 240 96" class="ss-auto" aria-hidden="true">
        <circle cx="-62" cy="-6" r="36" class="ss-earth-hot" /><text x="-62" y="44" text-anchor="middle">원시 지구</text>
        <circle cx="26" cy="-6" r="19" class="ss-theia" /><text x="26" y="44" text-anchor="middle">테이아 · 화성만 함</text>
        <circle cx="92" cy="-6" r="9.8" class="ss-moon" /><text x="96" y="44" text-anchor="middle">지금의 달</text>
      </svg>
      <p class="ss-note">튀어 나간 바깥층의 일부만으로도 달이 만들어지기에 충분했습니다. (두 천체의 크기: 실제 비율)</p>
    </template>

    <template v-else-if="mode === 'isotope'">
      <svg viewBox="0 0 250 96" class="ss-auto" aria-hidden="true">
        <path :d="`M${isoX(0)} 6 V78`" class="ss-dist" />
        <g v-for="(o, i) in ISO" :key="o.n" :transform="`translate(0 ${16 + i * 18})`"><path d="M56 0 H246" class="ss-base" /><text x="4" y="3.5" :class="{ 'ss-hi': o.v === 0 }">{{ o.n }}</text><circle :cx="isoX(o.v)" r="5" :style="{ fill: o.c }" /></g>
        <text :x="isoX(0)" y="92" text-anchor="middle">지구와 같음</text><text x="246" y="92" text-anchor="end">다름 →</text><text x="56" y="92">← 다름</text>
      </svg>
      <p class="ss-note">산소 동위원소의 비율은 태양계 천체마다 다르지만, 달과 지구는 거의 같습니다. 달이 지구의 물질로 만들어졌다는 단서입니다.</p>
    </template>

    <template v-else-if="mode === 'moon'">
      <svg viewBox="-62 -46 250 92" class="ss-auto" aria-hidden="true">
        <ellipse :rx="lunar.lim" :ry="lunar.lim * 0.62" class="ss-roche" /><circle :r="lunar.R" class="ss-earth-hot" />
        <circle v-for="(q, i) in lunar.list" :key="i" :cx="q.x" :cy="q.y" r="1.3" :class="q.out ? 'ss-dust' : 'ss-hotdust'" :style="{ opacity: q.o * (q.out || lunar.k < 0.95 ? 1 : 0) }" />
        <circle :cx="lunar.mx" :cy="lunar.my" :r="4.1 * Math.cbrt(lunar.k)" class="ss-moon" />
        <text x="82" y="-24" class="ss-roche-label">점선: 로슈 한계</text><text x="82" y="-11">지구 반지름의 2.9배</text>
        <text x="82" y="14">안쪽 → 지구로 떨어짐</text><text x="82" y="30" class="ss-hi">바깥쪽 → 달로 뭉침</text>
      </svg>
      <p class="ss-note">토성에서 위성을 부순 로슈 한계가 지구에서는 달이 만들어지는 위치를 정했습니다. 안쪽에서는 조석력이 뭉치려는 조각을 다시 흩어 놓기 때문입니다.</p>
    </template>

    <template v-else-if="mode === 'recede'">
      <p class="ss-counter"><b>{{ kmText }}</b> km</p>
      <svg viewBox="0 0 260 24" class="ss-auto" aria-hidden="true">
        <circle cx="8" cy="12" :r="6371 / KM_PX" class="ss-earth" /><path :d="`M14 12 H${8 + km / KM_PX - 3}`" class="ss-dist" /><circle :cx="8 + km / KM_PX" cy="12" r="1.6" class="ss-moon" />
      </svg>
      <p class="ss-note">달은 처음에 빠르게 멀어졌고, 지금은 그 속도가 느려졌습니다. 거리는 아폴로 우주인이 설치한 반사경에 레이저를 쏘아 측정합니다. (숫자: 어림값)</p>
    </template>

    <template v-else-if="mode === 'today'">
      <div class="ss-axis">
        <b class="ss-band" :style="{ left: `${farX(2.1)}%`, width: `${farX(3.4) - farX(2.1)}%` }"></b><b class="ss-band kb" :style="{ left: `${farX(30)}%`, width: `${farX(50) - farX(30)}%` }"></b><b class="ss-band oort" :style="{ left: `${farX(2000)}%`, width: `${100 - farX(2000)}%` }"></b>
        <span v-for="q in PLANETS" :key="q.n" class="ss-pl" :style="{ left: `${farX(q.a)}%`, '--c': q.c, '--s': `${Math.min(9, q.s * 0.7)}px` }"></span>
        <em class="ss-lab" :style="{ left: `${farX(2.7)}%`, top: '8px' }">소행성대</em><em class="ss-lab" :style="{ left: `${farX(39)}%`, top: '60px' }">카이퍼대</em><em class="ss-lab" :style="{ left: `${farX(14000)}%`, top: '8px' }">오르트 구름</em>
      </div>
      <div class="ss-scale"><span>0.3 AU</span><span>10</span><span>400</span><span>10만 AU</span></div>
      <p class="ss-note">탐사선은 소행성과 혜성의 표본을 지구로 가져와 46억 년 전의 재료를 연구합니다. (점: 여덟 행성, 거리: 로그 눈금)</p>
    </template>
  </div>
</template>

<style scoped>
.ss { display: grid; gap: 10px; }
.ss-title { margin: 0; font-size: 12.5px; color: #d7d9e2; }
.ss-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.ss-auto { display: block; width: 100%; height: auto; }
.ss-auto text { font-size: 10px; fill: #9ba2ad; } .ss-auto .ss-hi { fill: #f0f1f4; } .ss-auto .ss-hot { fill: #ffc38f; } .ss-auto .ss-cool { fill: #9fd0ff; }
.ss-strong { color: #d7d9e2; font-size: 12.5px; }
.ss-base { fill: none; stroke: #ffffff30; } .ss-limit { stroke: #ff9b6b; stroke-dasharray: 3 3; } .ss-line { fill: none; stroke: #d9b48a; stroke-width: 2.2; } .ss-gasdot { fill: #ffe2b8; filter: drop-shadow(0 0 5px #d9b48a); }
.ss-dust { fill: #e0c4a0; } .ss-hotdust { fill: #ff8a4c; } .ss-rock { fill: #a98a6c; stroke: #e0c4a0; stroke-width: .8; } .ss-reach { fill: #e0c4a010; stroke: #e0c4a080; stroke-dasharray: 3 3; }
.ss-ice { fill: #9fd0ff; } .ss-orb { fill: none; stroke-dasharray: 3 3; } .ss-orb.nep { stroke: #5a7fe0; } .ss-orb.plu { stroke: #d9b48a; } .ss-nep { fill: #7b9cf0; } .ss-plu { fill: #ffd9b0; }
.ss-tick { fill: #ffffff18; } .ss-tick.on { fill: #7b9cf0; } .ss-tick.plu.on { fill: #ffd9b0; }
.ss-old { fill: #9fd0ff; } .ss-new { fill: #ffb070; }
.ss-lab { position: absolute; transform: translateX(-50%); font-style: normal; font-size: 10.5px; color: #c1c6cf; white-space: nowrap; }
.ss-band.oort { background: repeating-linear-gradient(90deg, #b9c8ff44 0 1px, transparent 1px 4px); }
.ss-nice { height: 60px; } .ss-nice .ss-band { top: 28px; height: 16px; } .ss-nice .ss-pl, .ss-nice::before { top: 36px; } .ss-nice .ss-pl em { top: -15px; }
.ss-comp { display: grid; gap: 7px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: #c1c6cf; } .ss-comp li { display: grid; grid-template-columns: 42px 1fr 72px; align-items: center; gap: 8px; }
.ss-comp div { display: flex; height: 10px; border-radius: 5px; overflow: hidden; } .ss-comp b, .ss-legend .gas { background: #ffc38f; } .ss-comp i, .ss-legend .ice { background: #7cc4ff; } .ss-comp i { flex: 1; } .ss-comp em { font-style: normal; font-size: 11px; text-align: right; }
.ss-legend { margin: 0; font-size: 11px; color: #a3a9b8; } .ss-legend i { display: inline-block; width: 9px; height: 9px; margin: 0 4px 0 0; border-radius: 2px; } .ss-legend .ice { margin-left: 10px; }
.ss-disk { fill: #f2b27a; fill-opacity: .35; stroke: #f2b27a; }
.ss-sun { fill: #ffe2a8; filter: drop-shadow(0 0 4px #ffcf8a); }
.ss-arrow { stroke: #fd7e14; stroke-width: 1.8; fill: none; stroke-linecap: round; stroke-linejoin: round; }
.ss-axis { position: relative; height: 72px; margin: 0 8px; }
.ss-axis::before { content: ""; position: absolute; left: 0; right: 0; top: 44px; height: 1px; background: #ffffff30; }
.ss-zone { position: absolute; top: 4px; height: 16px; display: grid; place-items: center; font-size: 10.5px; font-weight: 600; white-space: nowrap; overflow: hidden; border-radius: 4px; }
.ss-zone.rock { left: 0; background: #ff9e5a33; color: #ffbe8a; }
.ss-zone.ice { background: #9fd0ff26; color: #bfe0ff; }
.ss-band { position: absolute; top: 38px; height: 12px; border-radius: 6px; background: repeating-linear-gradient(90deg, #c9a98a66 0 2px, transparent 2px 4px); }
.ss-band.kb { background: repeating-linear-gradient(90deg, #9fd0ff55 0 2px, transparent 2px 4px); }
.ss-snow { position: absolute; top: 0; bottom: 0; border-left: 1px dashed #9fd0ff; }
.ss-snow em { position: absolute; bottom: 0; left: 4px; font-style: normal; font-size: 10.5px; color: #bfe0ff; white-space: nowrap; }
.ss-pl { position: absolute; top: 44px; width: var(--s); height: var(--s); margin: calc(var(--s) / -2) 0 0 calc(var(--s) / -2); border-radius: 50%; background: var(--c); }
.ss-pl em { position: absolute; top: -16px; left: 50%; transform: translateX(-50%); font-style: normal; font-size: 10px; color: #c1c6cf; }
.ss-growth { position: relative; display: grid; gap: 4px; margin: 0 8px; padding: 0; list-style: none; }
.ss-growth li { position: relative; display: grid; grid-template-columns: 52px 1fr; gap: 6px; padding-left: calc(var(--x) * 0); font-size: 11px; color: #9ba2ad; }
.ss-growth li:not(.on) { opacity: .45; }
.ss-growth b { color: #d7d9e2; font-weight: 600; }
.ss-growth i { position: absolute; left: 0; right: 0; bottom: -2px; height: 2px; background: linear-gradient(90deg, #fd7e14 0 var(--x), #ffffff12 var(--x)); border-radius: 1px; }
.ss-saturn { fill: #e6cf9a; }
.ss-roche { fill: none; stroke: #ff7a7a; stroke-dasharray: 4 3; }
.ss-icy { fill: #cfe4ff; }
.ss-auto .ss-roche-label { fill: #ff9a9a; }
.ss-scale { display: flex; justify-content: space-between; margin: 0 8px; font-size: 10.5px; color: #8d949f; }
.ss-clock { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.ss-clock li { display: grid; gap: 3px; font-size: 12px; color: #c1c6cf; }
.ss-track { position: relative; height: 10px; margin: 0 8px; border-radius: 5px; background: #ffffff10; }
.ss-track b { position: absolute; top: 0; bottom: 0; border-radius: 5px; }
.ss-earth-hot { fill: #c0603a; filter: drop-shadow(0 0 8px #ff8a4c); }
.ss-theia { fill: #8a5a40; }
.ss-earth { fill: #5b8fd6; }
.ss-moon { fill: #d7d2c8; }
.ss-counter { margin: 4px 0 2px; font-size: 12px; color: rgba(255,255,255,0.7); }
.ss-counter b { font-size: 22px; font-weight: 600; color: #fff; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.ss-dist { stroke: #ffffff40; stroke-dasharray: 3 3; }
</style>
