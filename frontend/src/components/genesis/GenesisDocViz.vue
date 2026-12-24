<script setup>
import { seoulShape } from "./seoul";
import { computed } from "vue";
import { R_SUN_AU, blackbodyColor, formatQuantity, formatYears } from "../../utils/stellarTrack";
import { BURN_LADDER, IGNITION, formatPeriod, lightCurve, maxCoreTemperature } from "../../utils/stellarExtras";
import GenesisFuel from "./GenesisFuel.vue";
import GenesisElementsMini from "./GenesisElementsMini.vue";
import GenesisDestiny from "./GenesisDestiny.vue";
import GenesisCosmos from "./GenesisCosmos.vue";
import GenesisSolar from "./GenesisSolar.vue";
import GenesisRemnant from "./GenesisRemnant.vue";
import GenesisFarViz from "./GenesisFarViz.vue";
import { FAR_TITLES } from "../../data/genesis/farFuture.js";
import GenesisFate from "./GenesisFate.vue";
import GenesisGalaxy from "./GenesisGalaxy.vue";
import GenesisStarCards from "./GenesisStarCards.vue";

// 다큐멘터리 비트마다 화면 왼쪽에 띄우는 시각화. 글로 설명하기 어려운 것을 그림 하나로 보여준다.
const props = defineProps({
  kind: { type: String, required: true },
  mode: { type: String, default: "" },
  p: { type: Number, default: 1 }, // 이 카드 안의 진행(0–1): 한 번 일어나는 과정은 이 값으로 그린다
  d: { type: Object, required: true }, // { track, timeline, u, state, coreT, neutrino, pulsation, phase, chartTracks }
});
const emit = defineEmits(["seek-u", "seek-age", "pick"]);

const TITLES = {
  balance: "중력과 버티는 힘", thermo: "중심 온도와 점화 문턱", fuel: "중심핵 연료", size: "크기", burnLadder: "연료별 연소 기간 (15 M☉ 별)",
  neutrino: "에너지는 어디로", eruption: "1843년 대분출", elements: "원소의 기원", destiny: "초기 질량과 최후", pulse: "맥동",
  cosmos: "우주의 시작", solar: "태양계의 탄생", remnant: "별의 잔해", fate: "우주의 끝", galaxy: "은하와 거대 블랙홀",
};
// 과정을 보여 주는 카드(GenesisStarCards)
const STAR_CARDS = {
  life: "연료가 많아도 빨리 끝나는 이유", lifeUniverse: "아직 아무도 이르지 못한 단계", convect: "연료로 쓰는 범위", massDefect: "질량이 빛이 된다",
  shell: "핵은 줄고, 껍질에 불이 붙는다", shellDouble: "번갈아 타는 두 껍질", runaway: "멈추지 않는 온도 상승", radPress: "빛이 미는 힘(복사압)", eddington: "빛이 중력을 이기는 문턱",
  massLost: "바람에 깎인 질량", onion: "양파 껍질 구조", ironCore: "한계에 다가가는 철 핵", collapse: "철 핵의 붕괴", shock: "되튐과 충격파", revive: "되살아나는 충격파",
  snLight: "초신성의 밝기", fallback: "되떨어짐 · 블랙홀로", spinup: "빨라지는 자전", lighthouse: "등대처럼 깜빡이는 빛", horizon: "휘어지는 빛", clocks: "느려지는 시간", bhX: "찾는 법 ① X선", bhGw: "찾는 법 ② 중력파",
};
const title = computed(() => (props.kind === "far" ? FAR_TITLES[props.mode] : STAR_CARDS[props.kind] ?? TITLES[props.kind]) ?? "");

// ── 힘의 균형 ──
const BAL = {
  cloud: () => ({ g: 0.35 + 0.6 * (props.d.state.fraction ?? 0), p: 0.5, pName: "기체 압력" }),
  fusion: () => ({ g: 0.75, p: 0.75, pName: "기체 압력 (핵융합의 열)" }),
  electron: () => ({ g: 0.85, p: 0.85, pName: "전자 축퇴압" }),
  neutron: () => ({ g: 1, p: 1, pName: "중성자 축퇴압" }),
  none: () => ({ g: 1, p: 0, pName: "버티는 힘 없음" }),
  wind: () => ({ g: 0.5, p: 1, pName: "빛의 압력" }),
};
const bal = computed(() => (BAL[props.mode] ?? BAL.fusion)());
const PACK = Array.from({ length: 7 }, (_, j) => Array.from({ length: 9 }, (_, i) => [(i - 4) * 6.4 + (j % 2) * 3.2, (j - 3) * 6])).flat().filter(([x, y]) => Math.hypot(x, y) < 23);
const DIRS = [0, 45, 90, 135, 180, 225, 270, 315];

// ── 중심 온도계 (로그 1e4 ~ 1e10 K) ──
const T0 = 4;
const T1 = 10;
const tx = t => Math.min(1, Math.max(0, (Math.log10(t) - T0) / (T1 - T0))) * 100;
const reach = computed(() => maxCoreTemperature(props.d.track.mass));
const REACH_DEMO = [{ m: 0.3, label: "0.3 M☉" }, { m: 1, label: "태양" }, { m: 15, label: "15 M☉" }];
const tempText = t => t >= 1e8 ? `${formatQuantity(t / 1e8)}억 K` : t >= 1e4 ? `${formatQuantity(t / 1e4)}만 K` : `${Math.round(t)} K`;

// ── 크기 비교 ──
const size = computed(() => {
  const r = props.d.state.r;
  const au = r * R_SUN_AU;
  // 부푸는 단계는 단계가 끝날 때의 크기를 기준 틀로 고정해, 그림 속 별이 점점 커지는 게 보이게 한다
  const growing = ["redGiant", "redSupergiant", "agb"].includes(props.d.state.stage?.key);
  const endR = growing ? Math.max(r, props.d.state.stage.endState?.r ?? r) : r;
  const times = `태양의 약 ${formatQuantity(Math.round(r))}배`;
  if (au > 0.12 || endR * R_SUN_AU > 0.4) { // 태양의 약 26배까지는 태양과 나란히 견준다
    const orbits = [{ n: "수성", a: 0.387 }, { n: "금성", a: 0.723 }, { n: "지구", a: 1 }, { n: "화성", a: 1.524 }, { n: "목성", a: 5.2 }];
    const max = Math.max(1.7, endR * R_SUN_AU * 1.15);
    const shown = orbits.filter(o => o.a <= max * 1.05 || o.a <= 1.524);
    return { mode: "orbit", au, max, orbits: shown, text: au >= 0.387 ? `${times} · 태양 자리에 두면 ${orbits.filter(o => o.a <= au).at(-1)?.n ?? "수성"} 궤도까지 삼킵니다` : `반경 ${formatQuantity(au)} AU · ${times}` };
  }
  const km = r * 696000;
  // 보통 별은 태양과, 백색왜성처럼 작은 것은 지구와, 중성자별은 도시와 견준다
  if (r >= 0.05) {
    const big = Math.max(1, r);
    const ratio = r >= 1 || 1 / r < 2 ? `태양의 약 ${formatQuantity(r)}배` : `태양의 약 ${Math.round(1 / r)}분의 1`;
    return { mode: "sun", km, sunR: 44 / big, starR: Math.max(2, 44 * r / big), text: `반경 ${formatQuantity(km)} km · ${ratio}` };
  }
  if (km > 800) return { mode: "earth", km, text: `반경 ${formatQuantity(km)} km · ${Math.abs(km / 6371 - 1) < 0.3 ? "지구(6,371 km)와 비슷" : `지구의 약 ${formatQuantity(Math.round(km / 6371 * 10) / 10)}배`}` };
  // 원이 틀보다 크면 서울 쪽을 같은 비율로 줄여 축척을 맞춘다
  const cityK = Math.min(1, 44 / (SEOUL_K * km));
  if (props.d.state.stage?.key === "blackHole") return { mode: "city", km, cityK, bh: true, text: `사건의 지평선 지름 약 ${formatQuantity(Math.round(km * 2))} km · 서울(지름 약 30 km)의 약 ${formatQuantity(Math.round(km * 2 / 30))}배` };
  return { mode: "city", km, cityK, text: `반경 약 ${formatQuantity(km)} km · 서울(지름 약 30 km)만 한 크기` };
});

// 궤도 이름표 자리: 바깥 궤도일수록 위로 올리되, 그림 틀(위 -62, 오른쪽 126)을 넘지 않는 각도까지만
const orbitLabels = computed(() => (size.value.orbits ?? []).map((o, i) => {
  const r = o.a / size.value.max * 120;
  const angle = Math.min((20 + i * 22) * Math.PI / 180, Math.asin(Math.min(1, 60 / r)));
  const x = Math.cos(angle) * r + 3, y = -Math.sin(angle) * r;
  return x > 106 ? { n: o.n, x: x - 6, y, end: true } : { n: o.n, x, y, end: false };
}));

const SEOUL_K = 2; // px/km. 서울과 별을 같은 축척으로 그린다
const SEOUL = seoulShape(SEOUL_K);

// 에타 카리나 밝기 기록(연도, 겉보기 등급): 대분출 때 -0.8등급까지 → 먼지에 가려 8등급 → 다시 밝아짐
const ETA_LC = [[1820, 2], [1827, 1], [1837, 0.2], [1843, -0.8], [1850, 0.4], [1857, 1], [1865, 4], [1870, 6.5], [1880, 7.5], [1900, 7.8], [1940, 7.5], [1950, 6.6], [1980, 6], [2000, 5], [2020, 4.4]];
const etaX = y => 8 + (y - 1820) / 200 * 244;
const etaY = m => 6 + (m + 1) / 9.5 * 56;
const ETA_PATH = ETA_LC.map(([y, m], i) => `${i ? "L" : "M"}${etaX(y).toFixed(1)} ${etaY(m).toFixed(1)}`).join("");

// 크기 카드의 별 색: 지금 표면 온도의 흑체색(적색거성은 주황, 고광도 청색 변광성은 청백)
const starFill = computed(() => {
  const [r, g, b] = blackbodyColor(props.d?.state?.temperature || 5000).map(x => Math.round(Math.min(1, x) * 255));
  return { fill: `rgb(${r},${g},${b})`, stroke: `rgb(${r},${g},${b})` };
});

// ── 연소 기간 사다리 ──
const ladder = computed(() => {
  const lmax = Math.log10(1.1e7);
  const lmin = Math.log10(0.01);
  const cur = IGNITION.filter(i => (props.d.coreT ?? 0) >= i.t).length - 1;
  return BURN_LADDER.map((b, i) => ({ ...b, w: (Math.log10(b.years) - lmin) / (lmax - lmin) * 100, text: b.years < 1 ? `${Math.round(b.years * 365)}일` : formatYears(b.years), now: i === cur }));
});

// ── 맥동 곡선 ──
const curve = computed(() => {
  const p = props.d.pulsation;
  if (!p) return "";
  let s = "";
  for (let i = 0; i <= 120; i++) s += `${i ? "L" : "M"}${(i / 120 * 260).toFixed(1)} ${(40 - lightCurve(p.shape, i / 60) * 28).toFixed(1)}`;
  return s;
});
</script>

<template>
  <figure class="dv">
    <figcaption class="dv-title">{{ title }}</figcaption>

    <!-- 힘의 균형 -->
    <template v-if="kind === 'balance'">
      <svg viewBox="-110 -80 220 160" class="dv-bal" aria-hidden="true">
        <circle r="28" :class="['dv-star', { cold: mode === 'electron' || mode === 'neutron' }]" />
        <!-- 타지 않는 별: 빈틈없이 들어찬 입자가 버틴다 -->
        <g v-if="mode === 'electron' || mode === 'neutron'" class="dv-pack"><circle v-for="(q, i) in PACK" :key="i" :cx="q[0]" :cy="q[1]" r="2.6" /></g>
        <g v-for="a in DIRS" :key="a" :transform="`rotate(${a})`">
          <line :x1="42 + 34 * bal.g" y1="0" x2="34" y2="0" class="dv-g" :style="{ opacity: bal.g ? 1 : 0 }" />
          <path d="M34 0 l7 -4 v8 z" class="dv-gh" />
          <g v-if="bal.p">
            <line x1="32" y1="0" :x2="36 + 36 * bal.p" y2="0" class="dv-p" transform="rotate(22.5)" />
            <path :d="`M${43 + 36 * bal.p} 0 l-7 -4 v8 z`" class="dv-ph" transform="rotate(22.5)" />
          </g>
        </g>
      </svg>
      <ul class="dv-legend"><li><i class="g"></i>중력</li><li><i v-if="bal.p" class="p"></i>{{ bal.pName }}</li></ul>
    </template>

    <!-- 중심 온도계 -->
    <template v-else-if="kind === 'thermo'">
      <div class="dv-thermo">
        <div class="dv-tbar">
          <b class="dv-reach" :style="{ width: `${tx(reach)}%` }" :title="`이 질량이 도달하는 최고 온도`"></b>
          <i v-for="g in IGNITION" :key="g.el" class="dv-ign" :class="{ on: (d.coreT ?? 0) >= g.t }" :style="{ left: `${tx(g.t)}%` }"><em>{{ g.el }}</em></i>
          <span v-if="d.coreT" class="dv-now" :style="{ left: `${tx(d.coreT)}%` }"><em :style="{ transform: `translateX(${-Math.min(100, Math.max(0, tx(d.coreT)))}%)` }">{{ tempText(d.coreT) }}</em></span>
        </div>
        <div class="dv-tscale"><span>1만 K</span><span>100만</span><span>1억</span><span>100억 K</span></div>
        <ul v-if="mode === 'reach'" class="dv-reachlist">
          <li v-for="r in REACH_DEMO" :key="r.m"><span>{{ r.label }}</span><b :style="{ width: `${tx(maxCoreTemperature(r.m))}%` }"></b></li>
        </ul>
        <p class="dv-note">눈금: 각 연료가 타기 시작하는 온도 · 주황색 띠: 이 별의 핵이 도달하는 온도 범위</p>
      </div>
    </template>

    <GenesisFuel v-else-if="kind === 'fuel'" class="dv-fuel" :track="d.track" :timeline="d.timeline" :u="d.u" @seek="v => emit('seek-u', v)" />

    <!-- 크기 -->
    <template v-else-if="kind === 'size'">
      <svg v-if="size.mode === 'orbit'" viewBox="-130 -70 260 140" class="dv-size" aria-hidden="true">
        <circle v-for="o in size.orbits" :key="o.n" :r="o.a / size.max * 120" class="dv-orbit" />
        <text v-for="t in orbitLabels" :key="`t${t.n}`" :x="t.x" :y="t.y" :text-anchor="t.end ? 'end' : 'start'" class="dv-otext">{{ t.n }}</text>
        <circle :r="Math.max(1.5, size.au / size.max * 120)" class="dv-giant" :style="starFill" />
      </svg>
      <svg v-else viewBox="-130 -60 260 120" class="dv-size" aria-hidden="true">
        <template v-if="size.mode === 'sun'">
          <circle cx="-55" :r="size.sunR" class="dv-sun" /><text x="-55" y="58" class="dv-otext" text-anchor="middle">{{ d.name === "태양" ? "지금의 태양" : "태양" }}</text>
          <circle cx="60" :r="size.starR" class="dv-giant" :style="starFill" /><text x="60" y="58" class="dv-otext" text-anchor="middle">{{ d.name === "태양" ? "이 시기의 태양" : d.name ?? "이 별" }}</text>
        </template>
        <template v-else-if="size.mode === 'earth'">
          <circle cx="-55" :r="44 / Math.max(1, size.km / 6371)" class="dv-earth" /><text x="-55" y="58" class="dv-otext" text-anchor="middle">지구</text>
          <circle cx="60" :r="Math.max(3, 44 * size.km / 6371 / Math.max(1, size.km / 6371))" class="dv-giant" :style="starFill" /><text x="60" y="58" class="dv-otext" text-anchor="middle">{{ d.name ?? "이 별" }}</text>
        </template>
        <template v-else>
          <g :transform="`translate(-55 0) scale(${size.cityK})`"><path :d="SEOUL.edge" class="dv-city" /><path :d="SEOUL.river" class="dv-river" /></g><text x="-55" y="57" class="dv-otext" text-anchor="middle">서울</text>
          <circle v-if="size.bh" cx="60" :r="Math.min(44, Math.max(2, SEOUL_K * size.km))" class="dv-bh" />
          <circle v-else cx="60" :r="Math.min(44, Math.max(2, SEOUL_K * size.km))" class="dv-giant" :style="starFill" /><text x="60" y="57" class="dv-otext" text-anchor="middle">{{ d.name ?? "이 별" }}</text>
        </template>
      </svg>
      <p class="dv-note dv-strong">{{ size.text }}</p>
    </template>

    <!-- 연소 기간 -->
    <ul v-else-if="kind === 'burnLadder'" class="dv-ladder">
      <li v-for="b in ladder" :key="b.el" :class="{ now: b.now }"><span>{{ b.el }}</span><b :style="{ width: `${Math.max(2, b.w)}%` }"></b><em>{{ b.text }}</em></li>
      <li v-if="d.track.mass > 40" class="dv-lnote">이 별은 더 무거워 각 단계의 기간이 이보다 짧습니다.</li>
    </ul>

    <!-- 고광도 청색 변광성: 에타 카리나의 대분출 밝기 기록 -->
    <template v-else-if="kind === 'eruption'">
      <svg viewBox="0 0 260 92" class="dv-size" aria-hidden="true">
        <path :d="`M8 ${etaY(1.46).toFixed(1)} H252`" class="dv-axis dv-dash" />
        <text x="252" :y="etaY(1.46) - 3" class="dv-otext" text-anchor="end">시리우스 다음으로 밝음</text>
        <path :d="ETA_PATH" class="dv-erupt" />
        <circle :cx="etaX(1843)" :cy="etaY(-0.8)" r="3" class="dv-pns" />
        <text :x="etaX(1843) + 6" :y="etaY(-0.8) + 3" class="dv-otext dv-hot">1843</text>
        <text :x="etaX(1890)" :y="etaY(7.8) + 11" class="dv-otext" text-anchor="middle">먼지에 가려 어두워짐</text>
        <text x="8" y="90" class="dv-otext">1820</text><text x="252" y="90" class="dv-otext" text-anchor="end">2020</text>
      </svg>
      <p class="dv-note dv-strong">태양 질량의 10배가 넘는 가스를 약 10년에 걸쳐 분출</p>
      <p class="dv-note">분출된 가스는 호문쿨루스 성운이 되어, 지금도 초속 약 650 km로 퍼지고 있습니다.</p>
    </template>

    <!-- 중성미자 -->
    <template v-else-if="kind === 'neutrino'">
      <div class="dv-nu"><b :style="{ width: `${Math.max(1, (1 - (d.neutrino?.share ?? 0)) * 100)}%` }">빛</b><i>중성미자 {{ Math.round((d.neutrino?.share ?? 0) * 100) }}%</i></div>
      <p class="dv-note">중성미자는 거의 모든 물질을 그대로 통과합니다. 1987년 초신성의 중성미자는 빛보다 몇 시간 먼저 지구에서 검출되었습니다.</p>
    </template>

    <GenesisStarCards v-else-if="STAR_CARDS[kind]" :kind="kind" :p="p" :d="d" />

    <GenesisElementsMini v-else-if="kind === 'elements'" :stage-key="d.state.stage.key" :fraction="d.state.fraction" :mass="d.track.mass" names />

    <GenesisDestiny v-else-if="kind === 'destiny'" compact :mass="d.track.mass" @pick="m => emit('pick', m)" />

    <GenesisCosmos v-else-if="kind === 'cosmos'" :mode="mode" :p="p" />

    <GenesisSolar v-else-if="kind === 'solar'" :mode="mode" :p="p" />

    <GenesisRemnant v-else-if="kind === 'remnant'" :mode="mode" />
    <GenesisFarViz v-else-if="kind === 'far'" :mode="mode" :p="p" :mass="d.track.remnant?.mass" />

    <GenesisFate v-else-if="kind === 'fate'" :mode="mode" :p="p" />

    <GenesisGalaxy v-else-if="kind === 'galaxy'" :mode="mode" :p="p" />


    <template v-else-if="kind === 'pulse' && d.pulsation">
      <svg viewBox="0 0 260 48" class="dv-curve" aria-hidden="true"><path :d="curve" /><circle :cx="(d.phase % 2) / 2 * 260" :cy="40 - lightCurve(d.pulsation.shape, d.phase) * 28" r="4" /></svg>
      <p class="dv-note dv-strong">주기 {{ formatPeriod(d.pulsation.periodDays) }} · {{ d.pulsation.name }}</p>
    </template>
  </figure>
</template>

<style scoped>
.dv { display: grid; gap: 10px; margin: 0; }
.dv-title { font-size: 11px; letter-spacing: .12em; color: #fd9b4b; }
.dv-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; }
.dv-strong { color: #d7d9e2; font-size: 12.5px; }
.dv-bal { width: 100%; height: 170px; }
.dv-star.cold { fill: #24324d; stroke: #9cc4ff; filter: none; }
.dv-pack circle { fill: #a9ccff; }
.dv-star { fill: #ffcf8a; filter: drop-shadow(0 0 10px #ffb066); }
.dv-g { stroke: #8fd2ff; stroke-width: 3; transition: all 600ms ease; }
.dv-gh { fill: #8fd2ff; }
.dv-p { stroke: #fff4c8; stroke-width: 3; transition: all 600ms ease; }
.dv-ph { fill: #fff4c8; transition: all 600ms ease; }
.dv-legend { display: flex; gap: 14px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: #c1c6cf; }
.dv-legend i { display: inline-block; width: 14px; height: 3px; margin-right: 6px; vertical-align: 3px; }
.dv-legend .g { background: #8fd2ff; } .dv-legend .p { background: #fff4c8; }
.dv-thermo { display: grid; gap: 6px; }
.dv-tbar { position: relative; height: 14px; margin: 26px 0 28px; border-radius: 7px; background: linear-gradient(90deg, #3a2a6a, #c0392b 50%, #ffd36b 75%, #fff); }
.dv-reach { position: absolute; left: 0; top: -5px; height: 3px; border-radius: 2px; background: #fd7e14; transition: width 500ms ease; }
.dv-ign { position: absolute; top: 14px; width: 1px; height: 8px; background: #ffffff70; }
.dv-ign em { position: absolute; top: 9px; transform: translateX(-50%); font-style: normal; font-size: 10px; color: #7d8592; white-space: nowrap; }
.dv-ign.on em { color: #ffc38f; }
.dv-ign:nth-child(n+4) em { top: 9px; font-size: 9px; }
/* 탄소·네온·산소·규소는 눈금이 붙어 있어 두 줄로 나누고 좌우로 벌린다 */
.dv-ign:nth-child(4) em { transform: translateX(-80%); } .dv-ign:nth-child(6) em { transform: translateX(-20%); }
.dv-ign:nth-child(5) em { top: 21px; transform: translateX(-85%); } .dv-ign:nth-child(7) em { top: 21px; transform: translateX(-15%); }
.dv-now { position: absolute; top: -4px; width: 3px; height: 22px; margin-left: -1.5px; border-radius: 2px; background: #fff; box-shadow: 0 0 8px #fff; transition: left 400ms ease; }
.dv-now em { position: absolute; bottom: 24px; transform: translateX(-50%); font-style: normal; font-size: 12px; font-weight: 600; color: #fff; white-space: nowrap; }
.dv-tscale { display: flex; justify-content: space-between; margin-top: 10px; font-size: 9.5px; color: #6f7684; }
.dv-reachlist { display: grid; gap: 4px; margin: 4px 0 0; padding: 0; list-style: none; font-size: 11px; color: #a3a9b8; }
.dv-reachlist li { display: grid; grid-template-columns: 56px 1fr; align-items: center; gap: 8px; }
.dv-reachlist b { height: 5px; border-radius: 3px; background: #fd7e14aa; }
.dv-size { width: 100%; height: 140px; }
.dv-orbit { fill: none; stroke: #ffffff35; stroke-dasharray: 2 3; }
.dv-otext { font-size: 9px; fill: #a3a9b8; }
.dv-giant { fill: #ff8a4c; fill-opacity: .4; stroke: #ffb075; transition: r 500ms ease; }
.dv-earth { fill: #3c7bd6; }
.dv-sun { fill: #ffd27a; fill-opacity: .85; }
.dv-city { fill: #ffffff14; stroke: #ffffff59; stroke-linejoin: round; }
.dv-river { fill: none; stroke: #6fa8ff80; stroke-width: 2; stroke-linecap: round; }
.dv-ladder { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 12px; }
.dv-ladder li { display: grid; grid-template-columns: 34px 1fr 74px; align-items: center; gap: 8px; color: #a3a9b8; }
.dv-ladder b { height: 8px; border-radius: 4px; background: #ffffff30; }
.dv-ladder em { font-style: normal; text-align: right; font-variant-numeric: tabular-nums; color: #d7d9e2; }
.dv-ladder li.now { color: #ffc38f; } .dv-ladder li.now b { background: #fd7e14; }
.dv-nu { display: flex; height: 26px; border-radius: 6px; overflow: hidden; background: #9fd0ff; font-size: 11px; }
.dv-nu b { display: grid; place-items: center; min-width: 24px; background: #ffd36b; color: #0b0e16; font-weight: 600; }
.dv-nu i { flex: 1; display: grid; place-items: center; font-style: normal; color: #0b0e16; font-weight: 600; }
.dv-curve { width: 100%; height: 48px; }
.dv-curve path { fill: none; stroke: #ffc38f; stroke-width: 2; }
.dv-curve circle { fill: #fff; }
.dv-axis { stroke: #ffffff30; }
.dv-erupt { fill: none; stroke: #ffc38f; stroke-width: 1.5; stroke-linejoin: round; }
.dv-dash { stroke-dasharray: 3 3; }
.dv-bh { fill: #000; stroke: #ffb27a; stroke-width: 1; filter: drop-shadow(0 0 4px #ff9b6b88); }
.dv-pns { fill: #e6f3ff; filter: drop-shadow(0 0 4px #9fd4ff); }
.dv-hot { fill: #ffc38f; }
.dv-ladder .dv-lnote { display: block; margin-top: 2px; font-size: 11.5px; color: #8d949f; }
/* 카드 제목과 같은 말을 되풀이하는 안쪽 제목은 감춘다 */
.dv :deep(.gf-head span), .dv :deep(.gm-head) { display: none; }
</style>
