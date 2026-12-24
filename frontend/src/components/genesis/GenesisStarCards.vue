<script setup>
// 별 이야기의 과정 카드. 카드마다 말 한 가지만 그린다. 진행은 p(0–1), 되풀이되는 움직임은 t(초).
import { computed } from "vue";
import { formatQuantity, formatYears, mainSequenceGyr } from "../../utils/stellarTrack";
import { IGNITION } from "../../utils/stellarExtras";
import { mix, polyline, seg, useCardClock } from "./cardMotion";

const props = defineProps({
  kind: { type: String, required: true },
  p: { type: Number, default: 1 },
  d: { type: Object, required: true },
});
const t = useCardClock();
const q = formatQuantity;
// 3 600 000 → "360만"
const timesText = v => { const n = Number(v.toPrecision(2)); return n >= 1e4 ? `${(n / 1e4).toLocaleString("ko-KR")}만` : q(n); };
const TAU = Math.PI * 2;
const name = computed(() => props.d.name ?? "이 별");

// ── 수명 견주기 ──
const lifeRows = computed(() => {
  const ms = props.d.track.msYears;
  const rows = props.kind === "lifeUniverse"
    ? [{ n: "지금 우주의 나이", y: 1.38e10 }, { n: `${name.value}의 주계열 수명`, y: ms }]
    : [{ n: "태양의 주계열 수명", y: mainSequenceGyr(1) * 1e9 }, { n: `${name.value}의 주계열 수명`, y: ms }];
  const max = Math.max(...rows.map(r => r.y));
  return rows.map(r => ({ ...r, w: Math.max(0.6, r.y / max * 100), text: formatYears(r.y) }));
});

// ── 질량 결손: 수소 넷이 모여 헬륨 하나 + 빛 ──
const H4 = [[40, 46], [100, 46], [160, 46], [220, 46]];
const md = computed(() => {
  const k = seg(props.p, 0.12, 0.45);
  return { h: H4.map(([x, y], i) => [mix(x, 130 + (i % 2 ? 9 : -9), k), mix(y, 46 + (i > 1 ? 9 : -9), k)]), fused: seg(props.p, 0.42, 0.5), light: seg(props.p, 0.46, 0.8) };
});

// ── 껍질 연소 단면 ──
const shell = computed(() => {
  const k = props.p;
  return { core: mix(19, 10, seg(k, 0.08, 0.5)), burn: seg(k, 0.38, 0.58), env: mix(38, 58, seg(k, 0.5, 0.95)) };
});
const agb = computed(() => {
  const s = (Math.sin(t.value * 1.3) + 1) / 2; // 0: 수소 껍질, 1: 헬륨 껍질
  return { h: 1 - s, he: s, env: 52 + 5 * Math.sin(t.value * 1.3 - 0.8) };
});

// ── 헬륨 섬광: 같은 열을 받아도 보통 기체는 부풀어 식고, 축퇴된 핵은 계속 뜨거워진다 ──
const RUN = Array.from({ length: 61 }, (_, i) => i / 60);
const runX = k => 14 + k * 168;
const normal = RUN.map(k => [runX(k), 84 - 15 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (k < 0.625 ? 1 : 0) - 6]);
const degen = RUN.map(k => [runX(k), 78 - 3 * k - 62 * k ** 4]);
const runTo = pts => pts.slice(0, Math.max(2, Math.round(1 + props.p * 1.15 * 60)));

// ── 복사압: 빛 알갱이가 바깥층을 밀고 되튄다 ──
const PH = [[0, -26], [0.22, -9], [0.45, 9], [0.67, 25], [0.85, -17], [0.34, 17]];
const photons = computed(() => PH.map(([o, y]) => {
  const k = (t.value * 0.45 + o) % 1;
  return k < 0.7 ? { x: mix(52, 148, k / 0.7), y: 48 + y, a: 1 } : { x: mix(148, 120, (k - 0.7) / 0.3), y: 48 + y * 1.35, a: 1 - (k - 0.7) / 0.3 };
}));

// ── 에딩턴 한계: 빛이 미는 힘 ÷ 중력 ──
const eddRows = computed(() => [
  { n: "태양", v: 0.00003, text: "0.003%" }, { n: "베텔게우스", v: 0.22, text: "약 20%" },
  { n: name.value, v: 1 + 0.13 * Math.sin(t.value * 1.15), text: "한계 앞뒤로 출렁임", hot: true },
]);

// ── 양파 껍질 ──
const ONION_C = ["#6fb6ff", "#ffd36b", "#b58cff", "#ff9a68", "#7fe0c8", "#c9a26a", "#b8bcc6"];
const onion = computed(() => {
  const stripped = props.d.state.stage?.key === "wolfRayet";
  const all = [...IGNITION.map(g => ({ el: g.el, text: g.t >= 1e8 ? `${q(g.t / 1e8)}억 K~` : "1,000만 K~" })), { el: "철", text: "더 타지 않음" }].map((r, i) => ({ ...r, c: ONION_C[i] }));
  const list = stripped ? all.slice(1) : all;
  return list.map((r, i) => ({ ...r, r: 58 - i * (50 / (list.length - 1)), y: 14 + i * (108 / (list.length - 1)) }));
});
const onionAt = computed(() => Math.min(onion.value.length - 1, Math.floor(props.p * onion.value.length)));

// ── 철 핵이 한계에 닿다 ──
const fe = computed(() => mix(0.9, 1.4, seg(props.p, 0.05, 0.8)));
const feX = m => 14 + m / 1.6 * 232;

// ── 철 핵의 붕괴(지름 1만 km → 25 km, 0.1초) ──
const fall = computed(() => {
  const k = seg(props.p, 0.25, 0.6) ** 1.4;
  const km = 10 ** mix(4, Math.log10(25), k);
  return { r: Math.max(1.6, 46 * km / 1e4), km: km > 1000 ? `${q(Math.round(km / 100) * 100)}` : `${Math.round(km / 5) * 5}`, sec: (0.1 * k).toFixed(2), k };
});

// ── 되튐·되살아난 충격파 ──
const shockR = computed(() => props.kind === "revive"
  ? mix(30, 60, seg(props.p, 0.4, 0.95)) + (props.p < 0.4 ? Math.sin(t.value * 5) * 1.2 : 0)
  : props.p < 0.25 ? 0 : mix(8, 30, 1 - (1 - seg(props.p, 0.25, 0.8)) ** 2));
const RAY = [0, 60, 120, 180, 240, 300].map(a => a * Math.PI / 180);
const infall = computed(() => RAY.map(a => { const k = (t.value * 0.5 + a) % 1; const r = mix(62, Math.max(12, shockR.value + 4), k); return { x1: Math.cos(a) * r, y1: Math.sin(a) * r, x2: Math.cos(a) * (r + 9), y2: Math.sin(a) * (r + 9), o: Math.sin(k * Math.PI) }; }));

// ── 초신성 밝기 곡선(날) ──
const stripped = computed(() => props.d.track.stages.some(s => s.key === "wolfRayet"));
const lightAt = day => stripped.value
  ? (day < 18 ? Math.sin(day / 18 * Math.PI / 2) : 0.12 + 0.88 * Math.exp(-(((day - 18) / 26) ** 1.4))) * (day > 60 ? Math.exp(-(day - 60) / 160) : 1)
  : day < 8 ? Math.sin(day / 8 * Math.PI / 2) : day < 95 ? 1 - 0.18 * (day - 8) / 87 : 0.16 + 0.66 / (1 + Math.exp((day - 112) / 5));
const lx = day => 12 + day / 160 * 236;
const ly = v => 80 - v * 62;
const lightPath = computed(() => polyline(Array.from({ length: 81 }, (_, i) => [lx(i * 2), ly(lightAt(i * 2))])));
const lightDay = computed(() => seg(props.p, 0.05, 0.9) * 155);

// ── 되떨어짐: 핵 질량(M☉) ──
const fbEnd = computed(() => Math.max(props.d.track.remnant?.mass ?? 5, 3));
const fbMax = computed(() => Math.max(12, Math.ceil(fbEnd.value * 1.2)));
const fbNow = computed(() => mix(1.5, fbEnd.value, seg(props.p, 0.08, 0.9)));
const fbx = m => 10 + m / fbMax.value * 230;

// ── 등대: 두 빛줄기가 지구를 스칠 때마다 번쩍 ──
const BEAM = 110; // 도/초
const flash = sec => { const a = ((sec * BEAM + 90) % 180 + 180) % 180 - 90; return Math.exp(-((a / 13) ** 2)); };
const trace = computed(() => polyline(Array.from({ length: 121 }, (_, i) => { const s = t.value - (120 - i) / 120 * 5; return [132 + i, s < 0 ? 62 : 62 - 40 * flash(s)]; })));

// ── 휘는 빛: 슈바르츠실트 블랙홀 곁의 실제 광선을 적분한다(지평선 반지름 RS px, 광자 구 1.5배, 붙잡히는 한계 2.6배) ──
const RS = 14;
const rays = [-24, -36.9, -43, -53].map(b => {
  let x = -130, y = b, vx = 1, vy = 0;
  const h2 = (x * vy - y * vx) ** 2, pts = [[x, y]];
  let caught = false;
  for (let i = 0; i < 1600; i++) {
    const r2 = x * x + y * y, r = Math.sqrt(r2);
    if (r < RS) { caught = true; break; }
    const a = -1.5 * RS * h2 / (r2 * r2 * r);
    vx += a * x * 0.4; vy += a * y * 0.4; x += vx * 0.4; y += vy * 0.4;
    if (i % 4 === 3) pts.push([x, y]);
    if (Math.abs(x) > 134 || Math.abs(y) > 62) break;
  }
  return { path: polyline(pts), caught };
});

// ── 느려지는 시계: 지평선 반지름의 1.04배 거리 → √(1 − 1/1.04) ≈ 0.2 ──
const SLOW = Math.sqrt(1 - 1 / 1.04);
const hand = a => [Math.sin(a) * 23, -Math.cos(a) * 23];

// ── 중력파(처프) ──
const chirpPts = Array.from({ length: 321 }, (_, i) => {
  const k = i / 320, m = 0.8;
  if (k > m) return [12 + k * 236, 38 - Math.sin((k - m) * 160) * 20 * Math.exp(-(k - m) * 42)];
  const u = k / m;
  return [12 + k * 236, 38 - Math.sin(TAU * (4 * u + 7 * u ** 5)) * (4 + 20 * u ** 5)];
});
const chirp = computed(() => polyline(chirpPts.slice(0, Math.max(2, Math.round(seg(props.p, 0.05, 0.85) * 321)))));
const lost = computed(() => { const m0 = props.d.track.mass, m = props.d.state.mass ?? m0; return { m0, m, pct: Math.round((1 - m / m0) * 100) }; });
</script>

<template>
  <div class="sc">
    <template v-if="kind === 'life' || kind === 'lifeUniverse'">
      <ul class="sc-bars">
        <li v-for="(r, i) in lifeRows" :key="r.n" :class="{ hot: i }"><span>{{ r.n }}</span><em>{{ r.text }}</em><i><b :style="{ width: `${r.w}%` }"></b></i></li>
      </ul>
      <p v-if="kind === 'life'" class="sc-note">연료는 태양의 {{ q(d.track.mass) }}배지만, 연료를 소모하는 속도인 밝기는 약 {{ timesText(d.state.luminosity) }}배입니다.</p>
      <p v-else class="sc-note">이 별의 수명에 비하면 우주의 나이는 아직 매우 짧습니다. (막대: 실제 비율)</p>
    </template>

    <template v-else-if="kind === 'convect'">
      <svg viewBox="0 0 260 128" aria-hidden="true">
        <circle cx="66" cy="54" r="46" class="sc-env" /><circle cx="66" cy="54" r="12" class="sc-burn" />
        <text x="66" y="22" text-anchor="middle">쓰지 못하는 수소</text>
        <text x="66" y="114" text-anchor="middle" class="sc-hi">태양</text><text x="66" y="126" text-anchor="middle">중심의 수소만 씀</text>
        <circle cx="194" cy="54" r="46" class="sc-env sc-all" /><circle cx="194" cy="54" r="12" class="sc-burn" />
        <template v-for="s in [-1, 1]" :key="s">
          <ellipse :cx="194 + s * 22" cy="54" rx="15" ry="32" class="sc-loop" />
          <circle v-for="i in 5" :key="i" :cx="194 + s * (22 - 15 * Math.cos(t * 0.9 + i * TAU / 5))" :cy="54 - 32 * Math.sin(t * 0.9 + i * TAU / 5)" r="2.6" class="sc-h" />
        </template>
        <text x="194" y="114" text-anchor="middle" class="sc-hi">{{ name }}</text><text x="194" y="126" text-anchor="middle">전체가 뒤섞여 모두 씀</text>
      </svg>
      <p class="sc-note">별 전체가 대류로 뒤섞여, 바깥쪽의 수소도 중심으로 내려와 연료가 됩니다. (파란 점: 수소, 두 별은 같은 크기로 그림)</p>
    </template>

    <template v-else-if="kind === 'massDefect'">
      <svg viewBox="0 0 260 100" aria-hidden="true">
        <g v-for="a in 12" :key="a" :transform="`rotate(${a * 30} 130 46)`" :style="{ opacity: md.light * (1 - 0.4 * md.light) }"><path :d="`M${130 + 23 + 6 * md.light} 46 h${4 + 7 * md.light}`" class="sc-lightray" /></g>
        <g v-for="(h, i) in md.h" :key="i" :style="{ opacity: 1 - md.fused }"><circle :cx="h[0]" :cy="h[1]" r="15" class="sc-h" /><text :x="h[0]" :y="h[1] + 4" text-anchor="middle" class="sc-ink">H</text></g>
        <g :style="{ opacity: md.fused }"><circle cx="130" cy="46" r="20" class="sc-he" /><text x="130" y="51" text-anchor="middle" class="sc-ink sc-big">He</text></g>
        <text x="10" y="97">수소 4개 = 4.032</text>
        <text x="250" y="97" text-anchor="end" class="sc-hi" :style="{ opacity: md.fused }">헬륨 4.003 + 빛 0.029</text>
      </svg>
      <p class="sc-note">사라진 0.7%의 질량은 에너지가 됩니다. 태양은 1초에 약 400만 톤의 질량을 에너지로 바꿉니다.</p>
    </template>

    <template v-else-if="kind === 'shell'">
      <svg viewBox="0 0 260 128" aria-hidden="true">
        <circle cx="68" cy="64" :r="shell.env" class="sc-env" />
        <circle cx="68" cy="64" :r="shell.core + 4" class="sc-ring" :style="{ opacity: shell.burn }" />
        <circle cx="68" cy="64" :r="shell.core" class="sc-he" />
        <path d="M68 64 L142 100" class="sc-lead" /><text x="146" y="98" class="sc-hi">헬륨 핵</text><text x="146" y="110">줄어들며 뜨거워짐</text>
        <g :style="{ opacity: shell.burn }"><path :d="`M${68 + shell.core + 4} 62 L142 60`" class="sc-lead" /><text x="146" y="58" class="sc-hot">수소 껍질</text><text x="146" y="70">새로 불붙음</text></g>
        <g :style="{ opacity: seg(p, 0.55, 0.7) }"><path :d="`M${68 + shell.env * 0.7} ${64 - shell.env * 0.7} L142 22`" class="sc-lead" /><text x="146" y="20" class="sc-hi">바깥층</text><text x="146" y="32">부풀기 시작</text></g>
      </svg>
      <p class="sc-note">연료가 떨어진 핵은 수축하면서 오히려 더 뜨거워집니다. 이 열로 바로 바깥쪽의 수소가 타기 시작합니다. (핵은 확대해 그림)</p>
    </template>

    <template v-else-if="kind === 'shellDouble'">
      <svg viewBox="0 0 260 128" aria-hidden="true">
        <circle cx="68" cy="64" :r="agb.env" class="sc-env" />
        <circle cx="68" cy="64" r="26" class="sc-ring" :style="{ opacity: 0.2 + 0.8 * agb.h }" />
        <circle cx="68" cy="64" r="17" class="sc-ring he" :style="{ opacity: 0.2 + 0.8 * agb.he }" />
        <circle cx="68" cy="64" r="11" class="sc-co" />
        <path d="M92 52 L142 30" class="sc-lead" /><text x="146" y="28" :class="{ 'sc-hot': agb.h > 0.5 }">수소 껍질</text><text x="146" y="40">헬륨 재를 쌓음</text>
        <path d="M85 64 H142" class="sc-lead" /><text x="146" y="62" :class="{ 'sc-hot': agb.he > 0.5 }">헬륨 껍질</text><text x="146" y="74">쌓이면 확 타오름</text>
        <path d="M74 73 L142 98" class="sc-lead" /><text x="146" y="98" class="sc-hi">탄소·산소 핵</text><text x="146" y="110">타지 않음</text>
      </svg>
      <p class="sc-note">쌓인 헬륨이 수만 년마다 한꺼번에 타오르는 현상을 열 펄스라 합니다. 이와 별개로 별 전체도 약 1년 주기로 맥동합니다.</p>
    </template>

    <template v-else-if="kind === 'runaway'">
      <svg viewBox="0 0 260 104" aria-hidden="true">
        <path d="M14 8 V90 H250" class="sc-axis" /><text x="18" y="14">핵의 온도</text><text x="250" y="102" text-anchor="end">시간 →</text>
        <path :d="polyline(runTo(normal))" class="sc-line cool" /><path :d="polyline(runTo(degen))" class="sc-line hot" />
        <g :style="{ opacity: seg(p, 0.55, 0.7) }"><text x="188" y="74">보통 기체</text><text x="188" y="85">부풀어 식음</text></g>
        <g :style="{ opacity: seg(p, 0.75, 0.88) }"><text x="188" y="20" class="sc-hot">전자가 버티는 핵</text><text x="188" y="31" class="sc-hot">멈추지 않음</text></g>
      </svg>
      <p class="sc-note">온도가 오르면 융합이 빨라지고, 빨라진 융합이 온도를 더 높입니다. 이 과정은 핵이 다시 팽창할 수 있을 때까지 반복됩니다.</p>
    </template>

    <template v-else-if="kind === 'radPress'">
      <svg viewBox="0 0 260 100" aria-hidden="true">
        <path d="M0 6 A46 46 0 0 1 0 90 Z" class="sc-blue" />
        <circle v-for="(h, i) in photons" :key="i" :cx="h.x" :cy="h.y" r="2.4" class="sc-photon" :style="{ opacity: h.a }" />
        <rect :x="150 + Math.sin(t * 2.2) * 1.5" y="12" width="12" height="72" rx="6" class="sc-gas" />
        <path d="M172 34 H208 M202 29 L209 34 L202 39" class="sc-push" /><text x="214" y="37" class="sc-hot">빛이 밂</text>
        <path d="M208 62 H172 M178 57 L171 62 L178 67" class="sc-pull" /><text x="214" y="65" class="sc-cool">중력</text>
        <text x="100" y="97" text-anchor="middle">광자</text><text x="156" y="97" text-anchor="middle">바깥층</text>
      </svg>
      <p class="sc-note">광자 하나가 미는 힘은 매우 약하지만, 이 별은 태양보다 수백만 배 밝아 그 힘이 중력과 맞먹습니다.</p>
    </template>

    <template v-else-if="kind === 'eddington'">
      <svg viewBox="0 -8 260 120" aria-hidden="true">
        <g v-for="(r, i) in eddRows" :key="r.n" :transform="`translate(0 ${20 + i * 32})`">
          <text x="10" y="0" :class="{ 'sc-hi': r.hot }">{{ r.n }}</text><text x="196" y="0" text-anchor="end" :class="{ 'sc-hot': r.hot }">{{ r.text }}</text>
          <rect x="10" y="5" width="240" height="8" rx="4" class="sc-track" /><rect x="10" y="5" :width="Math.max(1, r.v * 190)" height="8" rx="4" :class="r.hot ? 'sc-fill hot' : 'sc-fill'" />
        </g>
        <path d="M200 14 V104" class="sc-limit" /><text x="250" y="5" text-anchor="end" class="sc-hot">에딩턴 한계</text>
      </svg>
      <p class="sc-note">한계를 넘으면 바깥층이 떠오르고, 한계 아래로 내려가면 다시 가라앉습니다. (막대: 복사압 ÷ 중력)</p>
    </template>

    <template v-else-if="kind === 'massLost'">
      <div class="sc-stack"><b :style="{ width: `${lost.m / lost.m0 * 100}%` }">남은 {{ q(Number(lost.m.toPrecision(2))) }}</b><i>우주로</i></div>
      <p class="sc-note sc-strong">태어날 때 태양의 {{ q(lost.m0) }}배 → 지금까지 {{ lost.pct }}%를 잃음</p>
      <p class="sc-note">반면 태양이 주계열성으로 지내는 동안 항성풍으로 잃는 질량은 0.1%도 되지 않습니다.</p>
    </template>

    <template v-else-if="kind === 'onion'">
      <svg viewBox="0 0 260 130" aria-hidden="true">
        <circle v-for="(o, i) in onion" :key="o.el" cx="68" cy="65" :r="o.r" :style="{ fill: o.c, fillOpacity: i === onionAt ? 0.95 : 0.3 }" class="sc-layer" />
        <g v-for="(o, i) in onion" :key="`t${o.el}`" :class="['sc-orow', { on: i === onionAt }]"><rect x="142" :y="o.y - 4" width="8" height="8" rx="2" :style="{ fill: o.c }" /><text x="156" :y="o.y + 4">{{ o.el }}</text><text x="250" :y="o.y + 4" text-anchor="end">{{ o.text }}</text></g>
      </svg>
      <p class="sc-note">온도는 각 원소가 타기 시작하는 값입니다. (안쪽 층은 확대해 그림)</p>
    </template>

    <template v-else-if="kind === 'ironCore'">
      <svg viewBox="0 0 260 66" aria-hidden="true">
        <rect x="14" y="24" width="232" height="12" rx="6" class="sc-track" /><rect x="14" y="24" :width="feX(fe) - 14" height="12" rx="6" class="sc-iron" />
        <path :d="`M${feX(1.4)} 16 V44`" class="sc-limit" /><text :x="feX(1.4)" y="11" text-anchor="middle" class="sc-hot">한계 약 1.4</text>
        <text :x="feX(fe)" y="58" text-anchor="middle" class="sc-hi">철 핵 {{ fe.toFixed(2) }} M☉</text><text x="14" y="58">0</text>
      </svg>
      <p class="sc-note sc-strong">{{ p < 0.8 ? "규소가 타며 철 재가 쌓이는 중" : "전자의 압력이 더는 버티지 못함" }}</p>
      <p class="sc-note">철은 융합해도 에너지를 내지 못해, 핵은 전자가 서로 밀어내는 압력만으로 버팁니다. 이 압력이 버틸 수 있는 최대 질량이 찬드라세카르 한계입니다.</p>
    </template>

    <template v-else-if="kind === 'collapse'">
      <svg viewBox="0 0 260 112" aria-hidden="true">
        <circle cx="66" cy="56" r="46" class="sc-ghost" /><circle cx="66" cy="56" :r="fall.r" :class="fall.k > 0.98 ? 'sc-ns' : 'sc-iron'" />
        <text x="132" y="30">지름</text><text x="132" y="50" class="sc-hi sc-num">약 {{ fall.km }} km</text>
        <text x="132" y="76">흐른 시간</text><text x="132" y="96" class="sc-hi sc-num">{{ fall.sec }}초</text>
      </svg>
      <p class="sc-note">지구만 하던 철 핵이 1초도 되지 않아 도시만 한 크기로 줄어듭니다. (점선: 처음 크기, 마지막 모습은 확대해 그림)</p>
    </template>

    <template v-else-if="kind === 'shock' || kind === 'revive'">
      <svg viewBox="-130 -66 260 132" aria-hidden="true">
        <g transform="translate(-62 0)">
          <circle r="62" class="sc-ghost" /><circle v-if="shockR" :r="shockR" class="sc-shock" />
          <template v-if="kind === 'revive'"><path v-for="a in 10" :key="a" :transform="`rotate(${a * 36 + 18})`" :d="`M11 0 H${Math.max(14, shockR - 3)}`" class="sc-nu" :style="{ strokeDashoffset: -t * 26 }" /></template>
          <path v-for="(r, i) in infall" :key="i" :d="`M${r.x1} ${r.y1} L${r.x2} ${r.y2}`" class="sc-infall" :style="{ opacity: r.o }" />
          <circle :r="kind === 'revive' ? 7 : 7 - 1.6 * Math.exp(-(((p - 0.24) / 0.05) ** 2))" class="sc-ns" />
        </g>
        <text x="14" y="-34" class="sc-warm">쏟아지는 바깥층</text>
        <text x="14" y="4" class="sc-hot">{{ kind === 'revive' ? (p < 0.4 ? '멈춰 선 충격파' : '되살아난 충격파') : (p < 0.25 ? '아직 충격파 없음' : '튕겨 나가는 충격파') }}</text>
        <text x="14" y="42" class="sc-cool">{{ kind === 'revive' ? '중성미자가 데움' : '단단해진 핵' }}</text>
      </svg>
      <p class="sc-note">{{ kind === 'revive'
        ? '충격파는 떨어지는 물질에 막혀 멈추지만, 핵에서 나온 중성미자가 그 안쪽을 가열해 다시 밀어냅니다.'
        : '원자핵이 맞닿을 만큼 압축된 핵은 더 줄어들지 않습니다. 떨어지던 물질이 여기에 부딪혀 튕겨 나가면서 충격파가 생깁니다.' }}</p>
    </template>

    <template v-else-if="kind === 'snLight'">
      <svg viewBox="0 0 260 102" aria-hidden="true">
        <path d="M12 80 H250" class="sc-axis" /><path d="M12 18 H250" class="sc-dash" /><text x="250" y="12" text-anchor="end">은하 하나의 밝기쯤</text>
        <path :d="lightPath" class="sc-line faint" /><path :d="polyline(Array.from({ length: 81 }, (_, i) => [lx(lightDay * i / 80), ly(lightAt(lightDay * i / 80))]))" class="sc-line hot" />
        <circle :cx="lx(lightDay)" :cy="ly(lightAt(lightDay))" r="3.4" class="sc-dot" />
        <text v-for="x in [0, 50, 100, 150]" :key="x" :x="lx(x)" y="94" :text-anchor="x ? 'middle' : 'start'">{{ x ? `${x}일` : "폭발" }}</text>
      </svg>
      <p class="sc-note">{{ stripped ? '수소층이 없는 초신성은 방사성 니켈의 열로 몇 주 만에 가장 밝아졌다가 어두워집니다.' : '팽창한 수소층이 식으면서 약 석 달 동안 비슷한 밝기를 유지합니다. 이후에는 방사성 코발트가 붕괴하는 열로 희미하게 빛납니다.' }}</p>
    </template>

    <template v-else-if="kind === 'fallback'">
      <svg viewBox="0 0 250 64" aria-hidden="true">
        <rect x="10" y="22" width="230" height="10" rx="5" class="sc-track" /><rect x="10" y="22" :width="fbx(fbNow) - 10" height="10" rx="5" :class="fbNow > 3 ? 'sc-fill bh' : 'sc-fill'" />
        <rect :x="fbx(2)" y="14" :width="fbx(3) - fbx(2)" height="26" class="sc-band" /><text :x="fbx(2)" y="10" class="sc-hot">중성자별 한계 2~3</text>
        <text :x="Math.max(34, fbx(fbNow))" y="56" text-anchor="middle" class="sc-hi">핵 {{ fbNow.toFixed(1) }} M☉</text>
      </svg>
      <p class="sc-note sc-strong">{{ fbNow > 3 ? "한계를 넘어 블랙홀이 됨" : "물질이 되떨어져 핵이 무거워지는 중" }}</p>
      <p class="sc-note">중성자가 서로 밀어내는 압력도 한계를 넘으면 중력을 버티지 못합니다.</p>
    </template>

    <template v-else-if="kind === 'spinup'">
      <svg viewBox="-130 -62 260 128" aria-hidden="true">
        <circle cx="-66" cy="-6" r="42" class="sc-iron soft" /><g :transform="`translate(-66 -6) rotate(${t * 24})`"><path d="M0 -48 A48 48 0 0 1 46 -14 M41 -21 L47 -12 L36 -13" class="sc-arc" /><path d="M0 -42 V42" class="sc-mark" /></g>
        <text x="-66" y="52" text-anchor="middle" class="sc-hi">무너지기 전의 핵</text><text x="-66" y="63" text-anchor="middle">천천히 돎</text>
        <path d="M-8 -6 H26 M20 -12 L28 -6 L20 0" class="sc-arrow" />
        <circle cx="72" cy="-6" r="7" class="sc-ns" /><g :transform="`translate(72 -6) rotate(${t * 620})`"><path d="M0 -15 A15 15 0 0 1 14 -5 M0 15 A15 15 0 0 1 -14 5" class="sc-arc" /></g>
        <text x="72" y="52" text-anchor="middle" class="sc-hi">중성자별</text><text x="72" y="63" text-anchor="middle">1초에 수십 번</text>
      </svg>
      <p class="sc-note">반지름이 500분의 1로 줄면 각운동량이 보존되어 자전은 25만 배 빨라집니다. 함께 압축된 자기장도 같은 비율로 강해집니다.</p>
    </template>

    <template v-else-if="kind === 'lighthouse'">
      <svg viewBox="0 0 260 104" aria-hidden="true">
        <g :transform="`translate(48 44) rotate(${t * BEAM})`"><path d="M0 0 L44 -9 V9 Z M0 0 L-44 -9 V9 Z" class="sc-beam" /></g>
        <circle cx="48" cy="44" r="5" class="sc-ns" /><circle cx="108" cy="44" r="5" class="sc-earth" :style="{ filter: `brightness(${1 + 1.6 * flash(t)})` }" /><text x="108" y="64" text-anchor="middle">지구</text>
        <path d="M132 62 H252" class="sc-axis" /><path :d="trace" class="sc-line cool" />
        <text x="192" y="12" text-anchor="middle" class="sc-hi">지구에 닿는 빛</text><text x="252" y="76" text-anchor="end">지금</text><text x="132" y="76">5초 전</text>
      </svg>
      <p class="sc-note">별은 계속 빛을 내지만, 빛줄기가 지구를 향할 때만 보여 깜빡입니다. 1967년 조슬린 벨이 처음 발견했습니다. (실제보다 훨씬 느리게 그림)</p>
    </template>

    <template v-else-if="kind === 'horizon'">
      <svg viewBox="-130 -60 260 120" aria-hidden="true">
        <circle :r="RS * 1.5" class="sc-ghost" /><circle :r="RS" class="sc-bh" />
        <path v-for="(r, i) in rays" :key="i" :d="r.path" pathLength="1" class="sc-ray" :class="{ caught: r.caught }" :style="{ strokeDashoffset: 1 - seg(p, 0.05 + i * 0.04, 0.75) }" />
        <text x="-126" y="-26" class="sc-hot">가까이 오면 붙잡힘</text><text x="126" y="52" text-anchor="end">점선: 빛이 맴도는 거리(광자 구)</text>
      </svg>
      <p class="sc-note">블랙홀에 가까이 지나는 빛일수록 더 크게 휘어집니다. (일반상대성이론으로 계산한 빛의 경로)</p>
    </template>

    <template v-else-if="kind === 'clocks'">
      <svg viewBox="0 0 260 110" aria-hidden="true">
        <g v-for="(c, i) in [{ x: 66, k: 1, n: '멀리 있는 시계' }, { x: 194, k: SLOW, n: '지평선 바로 위 시계' }]" :key="c.n" :transform="`translate(${c.x} 42)`">
          <circle r="32" :class="['sc-clock', { red: i }]" /><path v-for="a in 12" :key="a" :transform="`rotate(${a * 30})`" d="M0 -32 V-27" class="sc-mark" />
          <path :d="`M0 0 L${hand(t * 1.6 * c.k)[0]} ${hand(t * 1.6 * c.k)[1]}`" class="sc-hand" /><circle r="2.4" class="sc-dot" />
          <text y="50" text-anchor="middle" :class="i ? 'sc-hot' : 'sc-hi'">{{ c.n }}</text><text y="61" text-anchor="middle">{{ Math.floor(t * 1.6 * c.k / TAU) }}바퀴</text>
        </g>
      </svg>
      <p class="sc-note">지평선 반지름의 1.04배 거리에서는 시간이 약 5배 느리게 흐릅니다. 이곳에서 나온 빛은 파장이 길어져 붉게 보입니다.</p>
    </template>

    <template v-else-if="kind === 'bhX'">
      <svg viewBox="0 0 260 104" aria-hidden="true">
        <circle cx="52" cy="50" r="34" class="sc-blue" /><path d="M84 40 C112 26 140 32 164 48" class="sc-stream" :style="{ strokeDashoffset: -t * 22 }" />
        <path v-for="s in [-1, 1]" :key="s" :d="`M186 ${50 + s * 12} V${50 + s * 42}`" class="sc-xray" :style="{ strokeDashoffset: -t * 30 }" />
        <ellipse cx="186" cy="50" rx="34" ry="8" class="sc-disk" /><circle v-for="i in 6" :key="i" :cx="186 + (14 + i * 3) * Math.cos(t * (5 - i * 0.5) + i)" :cy="50 + (3.4 + i * 0.7) * Math.sin(t * (5 - i * 0.5) + i)" r="1.4" class="sc-photon" />
        <circle cx="186" cy="50" r="6" class="sc-bh" />
        <text x="52" y="100" text-anchor="middle">짝별</text><text x="196" y="18" class="sc-violet">X선</text><text x="222" y="70" text-anchor="middle" class="sc-hi">강착 원반</text>
      </svg>
      <p class="sc-note sc-strong">백조자리 X-1 · 1964년 발견된 X선 천체</p>
      <p class="sc-note">블랙홀로 떨어지는 기체는 서로 마찰하며 수백만 도까지 뜨거워집니다. 그래서 보이지 않는 블랙홀 주변에서 X선이 나옵니다.</p>
    </template>

    <template v-else-if="kind === 'bhGw'">
      <svg viewBox="0 0 260 84" aria-hidden="true">
        <path d="M12 38 H250" class="sc-axis" /><path :d="chirp" class="sc-line cool" />
        <text x="84" y="76" text-anchor="middle">서로 돌며 다가감</text><text x="200" y="76" text-anchor="middle" class="sc-hot" :style="{ opacity: seg(p, 0.6, 0.72) }">합쳐짐</text>
      </svg>
      <p class="sc-note sc-strong">GW150914 · 2015년 첫 중력파 검출</p>
      <p class="sc-note">두 블랙홀이 합쳐지기 직전 약 0.2초 동안의 신호입니다. 가까워질수록 빠르고 강해지다가, 합쳐진 뒤에는 잦아듭니다.</p>
    </template>
  </div>
</template>

<style scoped>
.sc { display: grid; gap: 8px; }
.sc svg { display: block; width: 100%; height: auto; overflow: visible; }
.sc text { font-size: 9.5px; fill: #a3a9b8; }
.sc text.sc-hi { fill: #f0f1f4; } .sc text.sc-hot { fill: #ffc38f; } .sc text.sc-cool { fill: #9fd4ff; } .sc text.sc-warm { fill: #ff9a74; } .sc text.sc-violet { fill: #c9a3ff; }
.sc text.sc-ink { fill: #0b0e16; font-weight: 600; font-size: 11px; } .sc text.sc-big { font-size: 14px; } .sc text.sc-num { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.sc-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.sc-strong { color: #d7d9e2; font-size: 12.5px; }
.sc-bars { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: #a3a9b8; }
.sc-bars li { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; }
.sc-bars em { font-style: normal; color: #d7d9e2; font-variant-numeric: tabular-nums; }
.sc-bars i { grid-column: 1 / -1; height: 9px; border-radius: 4px; background: #ffffff10; overflow: hidden; }
.sc-bars b { display: block; height: 100%; border-radius: 4px; background: #9fc4ff; } .sc-bars .hot b { background: #fd7e14; } .sc-bars .hot span { color: #ffc38f; }
.sc-stack { display: flex; height: 26px; border-radius: 6px; overflow: hidden; font-size: 11px; }
.sc-stack b { display: grid; place-items: center; background: #cfe3ff; color: #0b0e16; font-weight: 600; white-space: nowrap; }
.sc-stack i { flex: 1; display: grid; place-items: center; font-style: normal; color: #ffc38f; background: repeating-linear-gradient(135deg, #ff9b6b33 0 6px, #ff9b6b1a 6px 12px); }
.sc-env { fill: #ff8a4c2e; stroke: #ffb07588; } .sc-env.sc-all { fill: #6fb6ff26; stroke: #6fb6ff88; }
.sc-burn { fill: #ffb547; filter: drop-shadow(0 0 5px #ff9a3c); }
.sc-loop { fill: none; stroke: #6fb6ff44; stroke-dasharray: 2 3; }
.sc-h { fill: #6fb6ff; } .sc-he { fill: #ffd36b; } .sc-co { fill: #9a7bd8; }
.sc-ring { fill: none; stroke: #ff7a3c; stroke-width: 6; filter: drop-shadow(0 0 4px #ff7a3c); } .sc-ring.he { stroke: #ffd36b; stroke-width: 5; filter: drop-shadow(0 0 4px #ffd36b); }
.sc-lead { stroke: #ffffff50; stroke-width: .8; fill: none; }
.sc-lightray { stroke: #fff3c4; stroke-width: 1.6; stroke-linecap: round; }
.sc-axis { fill: none; stroke: #ffffff38; } .sc-dash { stroke: #ffffff45; stroke-dasharray: 3 3; }
.sc-line { fill: none; stroke-width: 2; stroke-linejoin: round; } .sc-line.hot { stroke: #ff9a4c; } .sc-line.cool { stroke: #8fd2ff; } .sc-line.faint { stroke: #ffffff28; stroke-width: 1.4; }
.sc-blue { fill: #7fa6ff66; stroke: #a9c4ff; } .sc-photon { fill: #fff3c4; } .sc-gas { fill: #ff9a6844; stroke: #ff9a68; }
.sc-push, .sc-pull, .sc-arrow { fill: none; stroke: #ffc38f; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; } .sc-pull { stroke: #9fd4ff; }
.sc-track { fill: #ffffff14; } .sc-fill { fill: #9fc4ff; } .sc-fill.hot { fill: #ff8a3c; } .sc-fill.bh { fill: #b9a3ff; }
.sc-limit { stroke: #ff9b6b; stroke-width: 1.3; stroke-dasharray: 3 3; } .sc-band { fill: #ff9b6b33; stroke: #ff9b6b; stroke-width: .8; }
.sc-layer { transition: fill-opacity 300ms ease; } .sc-orow { opacity: .6; transition: opacity 300ms ease; } .sc-orow.on { opacity: 1; } .sc-orow.on text { fill: #fff; font-weight: 600; }
.sc-iron { fill: #a99f94; } .sc-iron.soft { fill: #8f877e55; stroke: #c9bfb2; }
.sc-ghost { fill: none; stroke: #ffffff45; stroke-dasharray: 3 3; }
.sc-ns { fill: #e6f3ff; filter: drop-shadow(0 0 4px #9fd4ff); } .sc-shock { fill: #ffb36b20; stroke: #ffc38f; stroke-width: 2; }
.sc-infall { stroke: #ff8a5c; stroke-width: 1.8; stroke-linecap: round; } .sc-nu { stroke: #9fd4ff; stroke-width: 1.2; stroke-dasharray: 3 5; }
.sc-dot { fill: #fff; filter: drop-shadow(0 0 4px #fd7e14); }
.sc-arc { fill: none; stroke: #cfe6ff; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; } .sc-mark { stroke: #ffffff55; }
.sc-beam { fill: #9fd4ff70; } .sc-earth { fill: #3c7bd6; }
.sc-bh { fill: #000; stroke: #ffb27a; } .sc-ray { fill: none; stroke: #fff3c4; stroke-width: 1.3; stroke-dasharray: 1; } .sc-ray.caught { stroke: #ff9a5c; }
.sc-clock { fill: #ffffff0a; stroke: #cfe6ff; stroke-width: 1.4; } .sc-clock.red { stroke: #ff8a5c; fill: #ff5a3c14; } .sc-hand { stroke: #fff; stroke-width: 2; stroke-linecap: round; }
.sc-stream { fill: none; stroke: #9fc0ff; stroke-width: 2.4; stroke-dasharray: 5 5; stroke-linecap: round; } .sc-disk { fill: #ffb27a44; stroke: #ffc38f; } .sc-xray { stroke: #c9a3ff; stroke-width: 2; stroke-dasharray: 3 5; }
</style>
