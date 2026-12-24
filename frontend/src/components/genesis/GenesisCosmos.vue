<script setup>
// '우주의 시작' 카드: 로그 시간 눈금 위에 지금 이야기하는 시점을 찍고, 아래에 그 시점의 그림 하나.
// 한 번 일어나는 과정은 p(카드 진행 0–1), 되풀이되는 움직임은 t(초)로 그린다.
import { computed } from "vue";
import { blackbodyColor } from "../../utils/stellarTrack";
import { along, clamp01, mix, polyline, seg, useCardClock } from "./cardMotion";

const props = defineProps({ mode: { type: String, default: "bigbang" }, p: { type: Number, default: 1 } });
const t = useCardClock();

const YEAR = 3.156e7;
const NOW = 13.8e9 * YEAR;
// 첫 20분은 10⁻³⁶초부터, 그 뒤는 1초부터 시작하는 눈금을 쓴다(한 눈금에 담으면 처음 장면들이 모두 '빅뱅'에 겹친다)
const EARLY = new Set(["inflation", "seeds", "quarkSoup", "annihilation", "hadron", "neutronFreeze", "nuclei", "nucleoEnd"]);
const early = computed(() => EARLY.has(props.mode));
const lx = s => early.value ? (Math.log10(s) + 36) / 39.6 * 100 : Math.log10(Math.max(1, s)) / Math.log10(NOW) * 100;
const LATE_MARKS = [
  { id: "bb", s: 1, label: "빅뱅", up: true },
  { id: "nuc", s: 180, label: "3분", up: false },
  { id: "cmb", s: 3.8e5 * YEAR, label: "38만 년", up: true },
  { id: "star", s: 1.5e8 * YEAR, label: "첫 별", up: false },
  { id: "now", s: NOW, label: "지금", up: true },
];
const EARLY_MARKS = [
  { id: "inf", s: 1e-36, label: "10⁻³⁶초", up: true }, { id: "qk", s: 1e-12, label: "10⁻¹²초", up: false },
  { id: "us", s: 1e-6, label: "100만분의 1초", up: true }, { id: "one", s: 1, label: "1초", up: false }, { id: "nuc", s: 180, label: "3분", up: true },
];
const MARKS = computed(() => early.value ? EARLY_MARKS : LATE_MARKS);
// 숫자는 초. 빅뱅 이전(void)은 눈금 밖
const FOCUS = {
  void: { none: true }, inflation: { at: "inf" }, seeds: { at: 1e-32 }, quarkSoup: { at: "qk" }, annihilation: { at: "us" },
  hadron: { at: "us" }, neutronFreeze: { at: "one" }, nuclei: { at: "nuc" }, nucleoEnd: { at: 1200 },
  plasmaFog: { at: 3e4 * YEAR }, recombine: { at: "cmb" }, cmbStretch: { from: "cmb", to: "now" }, cmbNow: { at: "now" },
  dark: { from: "cmb", to: "star" }, web: { from: "cmb", to: "star" }, molecule: { from: "cmb", to: "star" }, cooling: { at: 1e8 * YEAR },
  collapse: { at: "star" }, firstStars: { at: "star" }, reion: { from: "star", to: 1e9 * YEAR }, now: { from: "star", to: "now" },
};
const focus = computed(() => {
  const f = FOCUS[props.mode] ?? FOCUS.now;
  const x = id => lx(typeof id === "number" ? id : MARKS.value.find(m => m.id === id).s);
  if (f.none) return { a: 0, b: 0, none: true };
  return f.at ? { a: x(f.at), b: x(f.at) } : { a: x(f.from), b: x(f.to) };
});
const TITLES = {
  void: "빅뱅 이전", inflation: "공간이 늘어난다", seeds: "늘어난 양자 떨림", quarkSoup: "묶이지 않은 쿼크",
  annihilation: "10억 : 10억 + 1", hadron: "쿼크 셋이 만드는 입자", neutronFreeze: "양성자와 중성자의 비",
  nuclei: "첫 핵융합", nucleoEnd: "빅뱅이 만든 원소 (질량 비율)", plasmaFog: "안개에 갇힌 빛", recombine: "전자가 붙잡히자 길이 열린다",
  cmbStretch: "늘어난 빛의 파장", cmbNow: "우주배경복사", dark: "사라지는 하늘빛", web: "암흑물질 그물", molecule: "우주 최초의 분자",
  cooling: "구름이 식는 법", collapse: "첫 별은 왜 컸을까", firstStars: "첫 별의 크기", reion: "재이온화", now: "별을 거칠수록 늘어난 무거운 원소",
};
const title = computed(() => TITLES[props.mode] ?? "");

// 급팽창: 점(물질)은 그대로, 점 사이 공간만 벌어진다
const INF = [-3, -2, -1, 0, 1, 2, 3];
const inflate = computed(() => { const k = seg(props.p, 0.12, 0.8); return { s: mix(3.4, 34, k), n: Math.round(26 * k) }; });
const SUP = n => String(n).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
// 양자 떨림이 늘어나 밀도의 얼룩이 된다(가운데가 늘 봉우리)
const ripple = computed(() => {
  const w = mix(9, 150, seg(props.p, 0.12, 0.75));
  return Array.from({ length: 121 }, (_, i) => { const x = -116 + i * 232 / 120; return [x, -4 - 11 * Math.cos(Math.PI * 2 * x / w) - 6 * Math.cos(Math.PI * 2 * x / w * 1.7)]; });
});
// 쿼크 바다: 저마다 다른 길로 떠도는 쿼크와 글루온
const soup = computed(() => Array.from({ length: 16 }, (_, i) => ({
  x: 104 * Math.sin(t.value * (0.5 + (i % 5) * 0.11) + i * 2.4), y: -8 + 29 * Math.sin(t.value * (0.62 + (i % 4) * 0.13) + i * 1.7), g: i >= 11, c: i % 3,
})));
// 쌍소멸: 다섯 쌍이 차례로 만나 빛이 되고, 짝 없는 하나가 남는다
const pairs = computed(() => [0, 1, 2, 3, 4].map(i => { const a = 0.06 + i * 0.13; return { x: -96 + i * 34, k: seg(props.p, a, a + 0.1), f: clamp01((props.p - a - 0.09) / 0.14) }; }));
// 쿼크 셋이 묶이기까지
const bound = computed(() => seg(props.p, 0.06, 0.4));
const LOOSE = [[-34, -26], [36, -14], [6, 34]];
// 양성자 ⇄ 중성자: 처음 7 : 7에서 식으며 12 : 2로 굳는다
const ORDER = [3, 9, 12, 1, 6, 10, 0, 8, 13, 5, 2, 11, 7, 4];
const nucleons = computed(() => {
  const n = Math.round(mix(7, 2, seg(props.p, 0.1, 0.62))), frozen = props.p > 0.64;
  return { frozen, n, list: Array.from({ length: 14 }, (_, i) => { const o = ORDER.indexOf(i); return { x: -102 + (i % 7) * 34, y: i < 7 ? -20 : 8, neutron: o < n, busy: !frozen && Math.sin(t.value * 5 + i * 2.1) > 0.75 }; }) };
});
// 첫 핵융합: 양성자 + 중성자 → 중수소, 중수소 둘 → 헬륨
const fuse = computed(() => { const a = seg(props.p, 0.06, 0.3), b = seg(props.p, 0.46, 0.72); return { a, b, he: seg(props.p, 0.7, 0.8) }; });
// 안개 속 빛 / 맑아진 뒤의 빛
const FOG = [[-108, 10], [-84, -14], [-66, 18], [-46, -8], [-60, -26], [-30, -20], [-18, 14], [4, -4], [-6, 24], [28, 18], [34, -16], [60, -24], [74, 6], [98, -6]];
const fog = computed(() => along(FOG, (t.value / 9) % 1));
const CLEAR = [[-112, 14], [-92, -16], [-104, -2], [-80, 20], [-86, -8], [-68, 4], [116, 4]];
const clearRay = computed(() => along(CLEAR, props.p < 0.45 ? 0.36 * props.p / 0.45 : mix(0.36, 1, clamp01((props.p - 0.45) / 0.4))));
const ATOMS = [[-46, -16], [-14, 22], [22, -18], [56, 22], [92, -18]].map(([x, y], i) => ({ x, y, ex: x + [18, -22, 24, -18, 14][i], ey: y + [26, -30, 30, -26, 34][i], a: i * 1.9 }));
const captured = computed(() => seg(props.p, 0.12, 0.45));
// 파장이 약 1100배 늘어난다(그림의 물결은 로그로 줄여 그림)
const stretch = computed(() => {
  const k = seg(props.p, 0.08, 0.88), z = 1100 ** k, w = mix(6, 92, k), T = 3000 / z;
  const wave = polyline(Array.from({ length: 233 }, (_, i) => [-116 + i, -8 - 15 * Math.cos(Math.PI * 2 * (i - 116) / w)]));
  return { wave, z: Math.round(z), T: T > 100 ? Math.round(T / 10) * 10 : T.toFixed(1), kind: T > 2000 ? "주황빛" : T > 60 ? "적외선" : "전파", c: T > 2000 ? "#ffb06a" : T > 60 ? "#c8503c" : "#7f8aa6" };
});
// 암흑시대의 하늘빛: 온도 ∝ 시간^(−2/3), 1000 K 아래에서는 눈에 보이지 않는 적외선이 된다
const sky = computed(() => {
  const k = seg(props.p, 0.06, 0.92), years = 10 ** mix(Math.log10(3.8e5), 8, k), T = 3000 * (3.8e5 / years) ** (2 / 3);
  const b = clamp01((T - 850) / 2150) ** 1.6, [r, g, bl] = blackbodyColor(Math.max(1500, T)).map(v => Math.round(255 * Math.min(1, v) * b));
  return { x: -108 + 216 * k, y: 26 - 52 * (Math.log10(T) - 1.8) / 1.7, c: `rgb(${r},${g},${bl})`, T: Math.round(T / 10) * 10, seen: T > 1000,
    when: years < 1e6 ? `${Math.round(years / 1e4)}만 년` : years < 9.5e7 ? `${Math.round(years / 1e4).toLocaleString("ko-KR")}만 년` : "1억 년" };
});
// 수소 분자가 열을 빛으로 내보내며 구름이 줄고 식는다
const cooled = computed(() => { const k = seg(props.p, 0.08, 0.88); return { k, r: mix(33, 17, k), T: Math.round(mix(1000, 200, k) / 10) * 10 }; });

// 우주배경복사: 고정 시드 얼룩(실제 지도 아님, 온도 차 10만분의 1 수준을 과장)
const cmbDots = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let i = 0; i < 260; i++) {
    const t = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd());
    const v = Math.sin(t * 3 + r * 7) + Math.cos(t * 5 - r * 4) + (rnd() - 0.5);
    out.push({ x: Math.cos(t) * r * 112, y: Math.sin(t) * r * 50, c: v > 0.4 ? "#ff9a5a" : v < -0.4 ? "#5aa6ff" : "#c9a98a" });
  }
  return out;
})();
const HADRONS = [{ n: "양성자", c: "cz-p soft", x: -58, q: ["위", "위", "아래"] }, { n: "중성자", c: "cz-n soft", x: 58, q: ["위", "아래", "아래"] }];
const QP = [[0, -15], [14, 10], [-14, 10]];
const BUB = [[-10, -8, 9], [12, 4, 11], [-4, 16, 8], [8, -18, 7]];
const REION = [{ r: 0.45, t: "2억 년" }, { r: 1.15, t: "5억 년" }, { r: 2.6, t: "10억 년" }];
const COMPS = [
  { label: "빅뱅 직후", h: 75, he: 25, z: 0 },
  { label: "태양이 태어날 때", h: 71.5, he: 27.1, z: 1.4 },
];
</script>

<template>
  <div class="cz">
    <p class="cz-title">{{ title }}</p>
    <div v-if="mode !== 'void'" class="cz-ruler" aria-hidden="true">
      <b class="cz-span" :style="{ left: `${focus.a}%`, width: `${Math.max(0, focus.b - focus.a)}%` }"></b>
      <i v-for="m in MARKS" :key="m.id" class="cz-tick" :class="{ up: m.up }" :style="{ left: `${lx(m.s)}%` }"><em>{{ m.label }}</em></i>
      <span v-if="!focus.none" class="cz-now" :style="{ left: `${focus.b}%` }"></span>
    </div>

    <template v-if="mode === 'void'">
      <svg viewBox="-120 -34 240 62" class="cz-svg" aria-hidden="true">
        <rect x="-116" y="-14" width="92" height="22" rx="5" class="cz-unknown" /><text x="-70" y="1" text-anchor="middle" class="cz-lead">?</text>
        <path d="M-24 -20 V14" class="cz-wall" /><text x="-24" y="-24" text-anchor="middle" class="cz-hot">빅뱅</text>
        <path d="M-24 -3 H112" class="cz-arrow" /><path d="M106 -8 L114 -3 L106 2" class="cz-arrow" />
        <text x="-70" y="24" text-anchor="middle">물리학이 닿지 못함</text><text x="44" y="24" text-anchor="middle">설명할 수 있는 138억 년</text>
      </svg>
      <p class="cz-note">물음표는 아무것도 없었다는 뜻이 아니라, 알 수 없다는 뜻입니다.</p>
    </template>

    <template v-else-if="mode === 'inflation'">
      <svg viewBox="-120 -46 240 104" class="cz-svg" aria-hidden="true">
        <clipPath id="cz-inf"><rect x="-116" y="-44" width="232" height="82" rx="8" /></clipPath><rect x="-116" y="-44" width="232" height="82" rx="8" class="cz-box" />
        <g clip-path="url(#cz-inf)"><g transform="translate(0 -3)">
          <path v-for="i in INF" :key="`v${i}`" :d="`M${i * inflate.s} ${-3 * inflate.s} V${3 * inflate.s}`" class="cz-grid" /><path v-for="i in INF" :key="`h${i}`" :d="`M${-3 * inflate.s} ${i * inflate.s} H${3 * inflate.s}`" class="cz-grid" />
          <template v-for="i in INF" :key="i"><circle v-for="j in INF" :key="j" :cx="i * inflate.s" :cy="j * inflate.s" r="1.8" class="cz-e" /></template>
        </g></g>
        <text x="0" y="54" text-anchor="middle" class="cz-lead">길이 10{{ SUP(inflate.n) }}배</text>
      </svg>
      <p class="cz-note">점은 제자리에 있고 점 사이의 공간이 늘어나므로, 팽창의 중심은 따로 없습니다. 우주는 적어도 10²⁶배 커진 것으로 추정됩니다.</p>
    </template>

    <template v-else-if="mode === 'seeds'">
      <svg viewBox="-120 -46 240 96" class="cz-svg" aria-hidden="true">
        <path d="M-116 -4 H116" class="cz-base" /><path :d="polyline(ripple)" class="cz-wave" />
        <g :style="{ opacity: seg(p, 0.72, 0.85) }"><text x="0" y="-32" text-anchor="middle" class="cz-hot">조금 더 빽빽한 곳 → 은하</text><text x="-66" y="26" text-anchor="middle">조금 옅은 곳</text><text x="66" y="26" text-anchor="middle">조금 옅은 곳</text></g>
        <text x="0" y="44" text-anchor="middle">{{ p < 0.4 ? "원자보다 훨씬 작은 떨림" : "우주만 한 크기로 늘어남" }}</text>
      </svg>
      <p class="cz-note">떨림의 높이는 그대로이고 너비만 늘어났습니다. (실제 차이는 약 10만분의 1, 확대해 그림)</p>
    </template>

    <template v-else-if="mode === 'quarkSoup'">
      <svg viewBox="-120 -46 240 92" class="cz-svg" aria-hidden="true">
        <rect x="-116" y="-44" width="232" height="72" rx="8" class="cz-box hot" />
        <template v-for="(s, i) in soup" :key="i"><path v-if="s.g" :transform="`translate(${s.x} ${s.y})`" d="M-9 0 q2.2 -5 4.5 0 t4.5 0 t4.5 0 t4.5 0" class="cz-glue" /><circle v-else :cx="s.x" :cy="s.y" r="5" :class="`qk${s.c}`" /></template>
        <circle cx="-62" cy="40" r="3.4" class="qk0" /><circle cx="-53" cy="40" r="3.4" class="qk1" /><circle cx="-44" cy="40" r="3.4" class="qk2" /><text x="-36" y="43.5">쿼크</text><path d="M20 40 q2.2 -5 4.5 0 t4.5 0 t4.5 0" class="cz-glue" /><text x="40" y="43.5">글루온</text>
      </svg>
      <p class="cz-note">온도가 너무 높아 쿼크 셋이 모여도 곧바로 흩어집니다. 반면 지금의 우주에서는 쿼크를 하나씩 떼어 낼 수 없습니다.</p>
    </template>

    <template v-else-if="mode === 'nuclei'">
      <svg viewBox="-120 -46 240 96" class="cz-svg" aria-hidden="true">
        <g v-for="s in [-1, 1]" :key="s" :transform="`translate(${70 * fuse.b} ${s * 22 * (1 - fuse.b) - 6 + s * 7 * fuse.b})`">
          <circle :cx="mix(-108, -77, fuse.a)" r="8" class="cz-p" /><circle :cx="mix(-30, -63, fuse.a)" r="8" class="cz-n" />
        </g>
        <circle cx="0" cy="-6" :r="18 + 26 * fuse.he" class="cz-flash" :style="{ opacity: fuse.b > 0.9 ? 1 - fuse.he : 0 }" />
        <text x="-70" y="42" text-anchor="middle" :style="{ opacity: fuse.a * (1 - fuse.b) }" class="cz-hot">중수소 두 개</text>
        <g :style="{ opacity: fuse.he }"><text x="28" y="-8" class="cz-lead">헬륨</text><text x="28" y="5">양성자 2 · 중성자 2</text></g>
        <circle cx="38" cy="39" r="4" class="cz-p" /><text x="46" y="42.5">양성자</text><circle cx="82" cy="39" r="4" class="cz-n" /><text x="90" y="42.5">중성자</text>
      </svg>
      <p class="cz-note">헬륨은 실제로 헬륨-3이나 삼중수소를 거쳐 여러 단계로 만들어집니다. (두 단계로 줄여 그림)</p>
    </template>

    <template v-else-if="mode === 'nucleoEnd'">
      <div class="cz-bar"><b class="h" style="width: 75%">수소 75%</b><b class="he" style="width: 25%">헬륨 25%</b></div>
      <p class="cz-note">리튬도 아주 조금 만들어졌지만, 탄소와 산소, 철은 아직 없었습니다. (주황색: 수소, 금색: 헬륨)</p>
    </template>

    <template v-else-if="mode === 'recombine'">
      <svg viewBox="-120 -46 240 92" class="cz-svg" aria-hidden="true">
        <g v-for="(a, i) in ATOMS" :key="i">
          <circle :cx="a.x" :cy="a.y" r="13" class="cz-orbit" :style="{ opacity: captured }" /><circle :cx="a.x" :cy="a.y" r="5" class="cz-p" />
          <circle :cx="mix(a.ex + 4 * Math.sin(t * 3 + i), a.x + 13 * Math.cos(t * 2.4 + a.a), captured)" :cy="mix(a.ey + 4 * Math.cos(t * 2.6 + i), a.y + 13 * Math.sin(t * 2.4 + a.a), captured)" r="2.6" class="cz-e" />
        </g>
        <path :d="clearRay.path" class="cz-photon" /><circle :cx="clearRay.at[0]" :cy="clearRay.at[1]" r="3" class="cz-lightdot" />
      </svg>
      <p class="cz-note">{{ p < 0.45 ? "빛은 떠다니는 전자에 부딪혀 사방으로 튕깁니다. (하늘색: 전자, 노란 선: 빛)" : "전자가 원자에 붙잡히자 빛은 부딪히지 않고 곧게 나아갑니다. (하늘색: 전자, 노란 선: 빛)" }}</p>
    </template>

    <template v-else-if="mode === 'cmbStretch'">
      <svg viewBox="-120 -46 240 92" class="cz-svg" aria-hidden="true">
        <path :d="stretch.wave" class="cz-wave" :style="{ stroke: stretch.c }" />
        <text x="-116" y="36">파장 <tspan class="cz-lead">{{ stretch.z.toLocaleString("ko-KR") }}배</tspan></text><text x="116" y="36" text-anchor="end">{{ stretch.kind }} · <tspan class="cz-lead">{{ stretch.T }} K</tspan></text>
      </svg>
      <p class="cz-note">우주가 약 1,100배 팽창하면서 빛의 파장도 같은 비율로 늘어났습니다. 파장이 길어질수록 빛의 온도는 낮아집니다. (물결은 축소해 표시)</p>
    </template>

    <template v-else-if="mode === 'cmbNow'">
      <svg viewBox="-120 -56 240 112" class="cz-cmb" aria-hidden="true">
        <ellipse rx="116" ry="54" class="cz-cmb-bg" />
        <circle v-for="(d, i) in cmbDots" :key="i" :cx="d.x" :cy="d.y" r="5" :fill="d.c" opacity=".55" />
      </svg>
      <p class="cz-note">얼룩은 약 10만분의 1에 불과한 온도 차이입니다. 이 작은 차이가 훗날 은하와 별의 씨앗이 되었습니다.</p>
    </template>

    <!-- 쌍소멸: 살아남은 하나 -->
    <template v-else-if="mode === 'annihilation'">
      <svg viewBox="-120 -46 240 92" class="cz-size" aria-hidden="true">
        <g v-for="b in pairs" :key="b.x">
          <circle :cx="b.x" :cy="mix(-30, -9, b.k)" r="7" class="q-m" :style="{ opacity: b.f ? 0 : 1 }" /><circle :cx="b.x" :cy="mix(12, -9, b.k)" r="7" class="q-a" :style="{ opacity: b.f ? 0 : 1 }" />
          <circle v-if="b.f" :cx="b.x" cy="-9" :r="4 + 18 * b.f" class="cz-flash" :style="{ opacity: 1 - b.f }" />
        </g>
        <circle cx="92" cy="-30" r="7" class="q-m" :class="{ 'cz-survivor': p > 0.72 }" />
        <text x="-28" y="34" text-anchor="middle">물질과 반물질이 만나 빛으로</text><text x="92" y="-6" text-anchor="middle" class="cz-hot" :style="{ opacity: seg(p, 0.72, 0.82) }">남은 하나</text>
      </svg>
      <p class="cz-note">이때 남은 물질이 지금의 별과 우리를 이루고 있습니다. 물질이 조금 더 많았던 이유는 아직 밝혀지지 않았습니다. (주황색: 물질, 점선: 반물질)</p>
    </template>

    <template v-else-if="mode === 'hadron'">
      <svg viewBox="-120 -52 240 104" class="cz-size" aria-hidden="true">
        <g v-for="h in HADRONS" :key="h.n" :transform="`translate(${h.x} -8)`">
          <circle r="31" :class="h.c" :style="{ opacity: bound }" />
          <path d="M0 -15 L14 10 L-14 10 Z" class="cz-gluon" :style="{ opacity: seg(bound, 0.7, 1) }" />
          <g v-for="(q, i) in h.q" :key="i" :transform="`translate(${mix(LOOSE[i][0], QP[i][0], bound)} ${mix(LOOSE[i][1], QP[i][1], bound)})`"><circle r="9" :class="`qk${i}`" /><text y="4" text-anchor="middle" class="cz-q">{{ q }}</text></g>
          <text y="48" text-anchor="middle" :style="{ opacity: bound }">{{ h.n }}</text>
        </g>
      </svg>
      <p class="cz-note">위 쿼크의 전하는 +⅔, 아래 쿼크의 전하는 −⅓입니다. 셋을 더하면 양성자는 +1, 중성자는 0이 됩니다.</p>
    </template>

    <template v-else-if="mode === 'neutronFreeze'">
      <svg viewBox="-120 -36 240 78" class="cz-svg" aria-hidden="true">
        <circle v-for="(c, i) in nucleons.list" :key="i" :cx="c.x" :cy="c.y" r="10.5" :class="[c.neutron ? 'cz-n' : 'cz-p', { 'cz-busy': c.busy }]" />
        <text x="-116" y="38">{{ nucleons.frozen ? "바뀜이 멈춤" : "부딪힐 때마다 서로 바뀜" }}</text><text x="116" y="38" text-anchor="end" class="cz-lead">양성자 {{ 14 - nucleons.n }} : 중성자 {{ nucleons.n }}</text>
      </svg>
      <p class="cz-note">홀로 있는 중성자는 평균 약 15분 만에 붕괴합니다. 그래서 핵융합이 시작될 때의 비율은 약 7 : 1이 됩니다. (주황색: 양성자, 파란색: 중성자)</p>
    </template>

    <template v-else-if="mode === 'plasmaFog'">
      <svg viewBox="-120 -40 240 80" class="cz-size sm" aria-hidden="true">
        <circle v-for="(e, i) in FOG.slice(1, -1)" :key="i" :cx="e[0]" :cy="e[1]" r="3.4" class="cz-e" />
        <path :d="fog.path" class="cz-photon" /><circle :cx="fog.at[0]" :cy="fog.at[1]" r="3" class="cz-lightdot" />
      </svg>
      <p class="cz-note">빛이 전자에 부딪힐 때마다 방향을 바꾸어, 멀리까지 곧게 나아가지 못합니다. (노란 선: 빛, 하늘색: 전자)</p>
    </template>

    <template v-else-if="mode === 'web'">
      <div class="cz-bar"><b class="dm" style="width: 85%">암흑물질 85%</b><b class="gas" style="width: 15%">보통 물질</b></div>
      <p class="cz-note">암흑물질은 빛에 밀려나지 않아 기체보다 먼저 뭉칠 수 있었습니다. (장면의 보라색: 구분을 위한 색)</p>
    </template>

    <template v-else-if="mode === 'molecule'">
      <svg viewBox="-120 -44 240 88" class="cz-size" aria-hidden="true">
        <g transform="translate(-58 -8)"><ellipse rx="40" ry="24" class="cz-cloud" /><circle cx="-13" r="9" class="cz-he" /><circle cx="15" r="6" class="cz-p" /><text x="-13" y="4" text-anchor="middle" class="cz-q">He</text><text y="42" text-anchor="middle">HeH⁺</text></g>
        <g transform="translate(58 -8)"><ellipse rx="36" ry="22" class="cz-cloud" /><circle cx="-13" r="6" class="cz-p" /><circle cx="13" r="6" class="cz-p" /><text y="42" text-anchor="middle">H₂</text></g>
      </svg>
      <p class="cz-note">HeH⁺는 1925년 실험실에서 처음 만들어졌고, 우주에서는 2019년 행성상 성운 NGC 7027에서 처음 발견되었습니다.</p>
    </template>

    <template v-else-if="mode === 'cooling'">
      <svg viewBox="-120 -46 240 92" class="cz-svg" aria-hidden="true">
        <circle cx="-44" cy="0" r="33" class="cz-ghost" /><circle cx="-44" cy="0" :r="cooled.r" class="cz-warm" /><circle cx="-44" cy="0" :r="cooled.r" class="cz-cold" :style="{ opacity: cooled.k }" />
        <path v-for="i in 8" :key="i" :transform="`translate(-44 0) rotate(${i * 45 + 20}) translate(${cooled.r + 3 + ((t * 14 + i * 5) % 18)} 0)`" d="M0 0 q2.5 -4 5 0 t5 0" class="cz-photon" :style="{ opacity: (1 - ((t * 14 + i * 5) % 18) / 18) * (1 - 0.7 * cooled.k) }" />
        <text x="26" y="-14">구름의 온도</text><text x="26" y="4" class="cz-lead">{{ cooled.T.toLocaleString("ko-KR") }} K</text><text x="26" y="24">{{ cooled.k < 0.9 ? "식으며 줄어드는 중" : "더 뭉칠 수 있음" }}</text>
      </svg>
      <p class="cz-note">수소 분자는 충돌로 얻은 열을 적외선으로 내보냅니다. 하지만 수소 분자만으로는 200 K 아래로 식기 어렵습니다. (노란 물결: 적외선)</p>
    </template>

    <template v-else-if="mode === 'collapse'">
      <svg viewBox="-120 -46 240 92" class="cz-size" aria-hidden="true">
        <circle cx="-62" cy="-10" r="30" class="cz-warm" /><text x="-62" y="38" text-anchor="middle">첫 구름 · 한 덩어리</text>
        <circle v-for="(c, i) in [[44,-22],[66,-30],[58,-8],[80,-14],[70,6],[46,4],[90,2]]" :key="i" :cx="c[0]" :cy="c[1]" r="7" class="cz-cold" /><text x="66" y="38" text-anchor="middle">지금의 구름 · 잘게</text>
      </svg>
      <p class="cz-note">따뜻한 구름은 압력이 강해 태양 질량의 수백 배가 모여야 붕괴합니다. 반면 지금의 구름은 무거운 원소 덕분에 약 10 K까지 식어 작게 쪼개집니다.</p>
    </template>

    <template v-else-if="mode === 'reion'">
      <svg viewBox="-120 -42 240 84" class="cz-size" aria-hidden="true">
        <g v-for="(f, k) in REION" :key="k" :transform="`translate(${-78 + k * 78} -8)`">
          <clipPath :id="`cz-r${k}`"><circle r="30" /></clipPath><circle r="30" class="cz-neutral" />
          <g :clip-path="`url(#cz-r${k})`"><circle v-for="(b, i) in BUB" :key="i" :cx="b[0]" :cy="b[1]" :r="b[2] * f.r" class="cz-ion" /></g>
          <text y="44" text-anchor="middle">{{ f.t }}</text>
        </g>
      </svg>
      <p class="cz-note">빅뱅 후 약 10억 년이 지나면 은하 사이의 수소는 거의 모두 이온화됩니다. (푸른 영역: 이온화된 기체)</p>
    </template>

    <template v-else-if="mode === 'dark'">
      <svg viewBox="-120 -46 240 96" class="cz-svg" aria-hidden="true">
        <path d="M-108 -44 V28 H112" class="cz-base" /><path d="M-108 -26 L108 26" class="cz-wave dim" />
        <path d="M-108 -10.6 H112" class="cz-seen" /><text x="112" y="-14" text-anchor="end">이 아래는 눈에 보이지 않음</text>
        <circle :cx="sky.x" :cy="sky.y" r="9" :style="{ fill: sky.c }" class="cz-sky" />
        <text x="-104" y="42">빅뱅 후 <tspan class="cz-lead">{{ sky.when }}</tspan></text><text x="112" y="42" text-anchor="end">{{ sky.seen ? "주황빛" : "보이지 않는 적외선" }} · <tspan class="cz-lead">{{ sky.T.toLocaleString("ko-KR") }} K</tspan></text>
      </svg>
      <p class="cz-note">우주가 팽창하며 식자, 하늘을 채우던 주황빛은 수백만 년 만에 눈에 보이지 않게 되었습니다. (원 안의 색: 당시 하늘의 색)</p>
    </template>

    <template v-else-if="mode === 'firstStars'">
      <svg viewBox="-120 -50 240 100" class="cz-size" aria-hidden="true">
        <circle cx="-66" cy="-6" r="8" class="cz-sun" /><text x="-66" y="46" text-anchor="middle">태양</text>
        <circle cx="40" cy="-6" r="36" class="cz-pop3" /><text x="40" y="46" text-anchor="middle" class="cz-dim">첫 별 · 질량 태양의 약 100배라면</text>
      </svg>
      <p class="cz-note">우주의 첫 별을 종족 III 별이라 하며, 아직 직접 관측된 적은 없습니다. 지름은 태양의 4~5배, 표면 온도는 약 10만 K로 추정됩니다.</p>
    </template>

    <template v-else>
      <ul class="cz-comps">
        <li v-for="c in COMPS" :key="c.label">
          <span>{{ c.label }}</span>
          <div class="cz-bar sm"><b class="h" :style="{ width: `${c.h}%` }"></b><b class="he" :style="{ width: `${c.he}%` }"></b><b class="z" :style="{ width: `${c.z ? Math.max(4, c.z * 3) : 0}%` }"></b></div>
          <em>{{ c.z ? `무거운 원소 ${c.z}%` : "무거운 원소 0" }}</em>
        </li>
      </ul>
      <p class="cz-note">전체의 1%를 조금 넘는 무거운 원소에서 행성과 생명이 만들어졌습니다. (보라색 막대는 확대해 그림)</p>
    </template>
  </div>
</template>

<style scoped>
.cz { display: grid; gap: 10px; }
.cz-title { margin: 0; font-size: 12.5px; color: #d7d9e2; }
.cz-ruler { position: relative; height: 46px; margin: 0 10px; }
.cz-ruler::before { content: ""; position: absolute; left: 0; right: 0; top: 23px; height: 2px; background: #ffffff26; }
.cz-span { position: absolute; top: 20px; height: 8px; border-radius: 4px; background: #fd7e14aa; transition: all .6s ease; }
.cz-tick { position: absolute; top: 18px; width: 1px; height: 12px; background: #ffffff70; }
.cz-tick em { position: absolute; left: 50%; top: 15px; transform: translateX(-50%); font-style: normal; font-size: 11px; color: #9ba2ad; white-space: nowrap; }
.cz-tick.up em { top: -17px; }
.cz-now { position: absolute; top: 15px; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: #fd7e14; box-shadow: 0 0 10px #fd7e14; transform: translateY(2px); transition: left .6s ease; }
.cz-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.cz-bar { display: flex; height: 22px; border-radius: 6px; overflow: hidden; }
.cz-bar b { display: grid; place-items: center; font-size: 11.5px; font-weight: 600; color: #0b1220; white-space: nowrap; }
.cz-bar .h { background: #ff9a68; } .cz-bar .he { background: #ffe08a; } .cz-bar .dm { background: #9a7bff; } .cz-bar .gas { background: #7cc4ff; font-size: 10px; } .cz-bar .z { background: #b58cff; }
.cz-bar.sm { height: 10px; border-radius: 4px; }
.cz-comps { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.cz-comps li { display: grid; gap: 3px; font-size: 12px; color: #c1c6cf; }
.cz-comps em { font-style: normal; font-size: 11px; color: #b58cff; }
.cz-cmb { width: 100%; height: 110px; }
.cz-cmb-bg { fill: #c9a98a33; stroke: #ffffff30; }
.cz-svg { display: block; width: 100%; height: auto; }
.cz-svg text { font-size: 10px; fill: #9ba2ad; } .cz-svg .cz-lead { fill: #f0f1f4; font-weight: 600; font-variant-numeric: tabular-nums; }
.cz-unknown { fill: #ffffff0c; stroke: #ffffff50; stroke-dasharray: 3 3; } .cz-wall { stroke: #fd7e14; stroke-width: 2; }
.cz-box { fill: #ffffff08; stroke: #ffffff20; } .cz-box.hot { fill: #ff7a3c1c; stroke: #ff7a3c55; } .cz-grid { stroke: #7cc4ff55; stroke-width: .8; }
.cz-base { fill: none; stroke: #ffffff30; } .cz-wave { fill: none; stroke: #ffc38f; stroke-width: 1.8; } .cz-wave.dim { stroke: #ffffff40; stroke-width: 1.2; }
.cz-glue { fill: none; stroke: #ffe08a; stroke-width: 1.3; } .cz-flash { fill: #fff3c4; } .cz-lightdot { fill: #fff; filter: drop-shadow(0 0 4px #ffe08a); }
.cz-survivor { filter: drop-shadow(0 0 6px #ff9a68); } .cz-busy { stroke: #fff; stroke-width: 1.6; } .cz-orbit, .cz-ghost { fill: none; stroke: #ffffff45; stroke-dasharray: 2 3; }
.cz-seen { stroke: #ff7a5c88; stroke-dasharray: 4 3; } .cz-sky { stroke: #ffffffb0; stroke-width: 1.2; }
.cz-size { width: 100%; height: 100px; }
.cz-size text { font-size: 11px; fill: #9ba2ad; }
.cz-size.sm { height: 74px; }
.cz-hot { fill: #ffb27a !important; }
.q-m { fill: #ff9a68; } .q-a { fill: none; stroke: #7cc4ff; stroke-width: 1.6; stroke-dasharray: 3 2; }
.cz-p { fill: #ff9a68; } .cz-n { fill: #6c9dff; } .cz-he { fill: #ffe08a; }
.cz-p.soft, .cz-n.soft { fill-opacity: .22; stroke: #ffffff38; }
.cz-gluon { fill: none; stroke: #ffffff66; stroke-dasharray: 2 2; }
.qk0 { fill: #ff6a62; } .qk1 { fill: #58e07c; } .qk2 { fill: #6a92ff; }
.cz-size text.cz-q { font-size: 9px; font-weight: 700; fill: #0b1220; }
.cz-arrow { fill: none; stroke: #ffffff80; stroke-width: 1.4; }
.cz-photon { fill: none; stroke: #ffe08a; stroke-width: 1.4; }
.cz-e { fill: #8be9ff; }
.cz-cloud { fill: #7cc4ff24; stroke: #7cc4ff80; }
.cz-warm { fill: #ff7a4a; fill-opacity: .45; stroke: #ffb27a; } .cz-cold { fill: #5a9cff; fill-opacity: .5; stroke: #a9c8ff; }
.cz-neutral { fill: #7a5a48; fill-opacity: .55; stroke: #ffffff30; } .cz-ion { fill: #6c8cff; fill-opacity: .75; }
.cz-sun { fill: #ffe2a8; filter: drop-shadow(0 0 4px #ffcf8a); }
.cz-pop3 { fill: #a9c8ff; fill-opacity: .55; stroke: #d5e4ff; filter: drop-shadow(0 0 10px #8fb6ff); }
@media (prefers-reduced-motion: reduce) { .cz-span, .cz-now { transition: none; } }
</style>
