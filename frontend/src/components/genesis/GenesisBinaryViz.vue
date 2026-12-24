<script setup>
import { computed } from "vue";
import { formatQuantity, mainSequenceGyr } from "../../utils/stellarTrack";
import { mix, seg, useCardClock } from "./cardMotion";
import { seoulShape } from "./seoul";

// 쌍성 이야기의 단계별 시각화 카드(다큐멘터리의 gx-viz와 같은 자리·모양).
// kind는 단계 데이터의 viz, step은 그 단계(두 별 a·b의 질량 m·반지름 r 등), labels는 두 별 이름.
const props = defineProps({
  kind: { type: String, required: true },
  step: { type: Object, required: true },
  labels: { type: Array, required: true },
  p: { type: Number, default: 1 }, // 이 카드 안의 진행(0–1)
  first: { type: Object, default: null }, // 시나리오 첫 단계(처음 질량과 견줄 때)
});

const t = useCardClock();
const SEOUL = seoulShape(2.6); // 서울과 중성자별을 같은 축척(2.6 px/km)으로 그린다

const TITLES = {
  lifetime: "질량과 수명", giant: "부풀어 오른 B", massLoss: "B가 잃은 질량", wd: "백색왜성의 크기",
  mass: "두 별의 질량", roche: "로슈 엽과 L1 지점", orbit: "짝별의 거리", nova: "되풀이되는 신성 폭발",
  chandra: "찬드라세카르 한계", decay: "빛을 내는 방사성 붕괴", candle: "표준 촛불", nsSize: "도시만 한 별", chirp: "중력파", capture: "빠른 중성자 포획(r-과정)", rprocess: "r-과정이 만든 원소",
};
const title = computed(() => TITLES[props.kind] ?? "");
const A = computed(() => props.step.a);
const B = computed(() => props.step.b);
const q = x => formatQuantity(x);

// 주계열 수명: 별 이야기와 같은 계산을 쓴다(태양 90억 년)
const life = m => mainSequenceGyr(m) * 1e9;
const lifeText = y => y >= 1e8 ? `약 ${q(Math.round(y / 1e8) / 1)}억 년` : `약 ${q(Math.round(y / 1e4))}만 년`;
const lifeBars = computed(() => {
  const rows = [{ n: props.labels[1], m: B.value.m }, { n: props.labels[0], m: A.value.m }];
  const max = Math.max(...rows.map(r => life(r.m)));
  return rows.map(r => ({ ...r, w: life(r.m) / max, t: lifeText(life(r.m)) }));
});

// 질량 막대: 두 별(지금)과, 처음 질량(있으면)
const massMax = computed(() => Math.max(A.value.m, B.value.m, props.first?.a.m ?? 0, props.first?.b.m ?? 0, 1.5));
// 처음 질량에서 지금 질량으로 옮겨 가는 모습을 카드 진행에 맞춰 보여 준다
const massRows = computed(() => {
  const k = seg(props.p, 0.1, 0.65), f = props.first ?? props.step;
  return [["a", A.value.m, f.a.m], ["b", B.value.m, f.b.m]].map(([cls, m, m0], i) => ({ n: props.labels[i], m: mix(m0, m, k), m0, cls }));
});

// 처음 단계에서는 아직 옮겨 간 질량이 없다
const moved = computed(() => !!props.first && props.first.b.m - B.value.m > 0.05);

// 니켈-56 → 코발트-56(반감기 6일) → 철-56(77일): 날수에 따른 비율
const decay = computed(() => {
  const day = 300 * seg(props.p, 0.05, 0.92) ** 2, a = Math.LN2 / 6.08, b = Math.LN2 / 77.2;
  const ni = Math.exp(-a * day), co = a / (a - b) * (Math.exp(-b * day) - Math.exp(-a * day));
  return { day: Math.round(day), rows: [{ n: "니켈-56", v: ni, c: "#9fd4ff" }, { n: "코발트-56", v: co, c: "#ffd27a" }, { n: "철-56", v: Math.max(0, 1 - ni - co), c: "#ff9b6b" }] };
});
// r-과정: 철쯤의 씨앗 핵이 중성자를 삼켜 질량수 197(금)까지
const grab = computed(() => { const k = seg(props.p, 0.1, 0.85), mass = Math.round(mix(56, 197, k)); return { k, mass, r: 12 * Math.cbrt(mass / 56), n: Array.from({ length: 9 }, (_, i) => { const u = (t.value * 0.8 + i / 9) % 1, a = i * 2.4 + 0.5; return { x: Math.cos(a) * mix(62, 14, u), y: Math.sin(a) * mix(40, 14, u), o: k < 0.99 ? Math.sin(u * Math.PI) : 0 }; }) }; });

// 찬드라세카르: 0.6 ~ 1.5 M☉ 눈금 위에 지금 질량
const chX = m => 10 + (Math.min(1.5, Math.max(0.6, m)) - 0.6) / 0.9 * 220;

// 중력파 파형(처프): 가까워질수록 진폭·진동수가 커진다
const chirp = computed(() => {
  const late = props.step.sep < 1;
  const pts = [];
  for (let i = 0; i <= 240; i++) {
    const t = i / 240;
    const f = late ? 3 + 40 * t ** 3 : 3;
    const amp = late ? 4 + 18 * t ** 3 : 4;
    const ph = late ? 2 * Math.PI * (3 * t + 10 * t ** 4) : 2 * Math.PI * f * t;
    pts.push(`${i ? "L" : "M"}${(10 + t * 240).toFixed(1)} ${(30 - Math.sin(ph) * amp).toFixed(1)}`);
  }
  return pts.join("");
});
</script>

<template>
  <figure class="bv">
    <figcaption class="bv-title">{{ title }}</figcaption>

    <!-- 시리우스 ①: 무거운 별일수록 수명이 짧다 -->
    <template v-if="kind === 'lifetime'">
      <ul class="bv-bars">
        <li v-for="r in lifeBars" :key="r.n"><span>{{ r.n }} · 태양의 {{ q(r.m) }}배</span><i><b :style="{ width: `${Math.max(3, r.w * 100)}%` }" /></i><em>{{ r.t }}</em></li>
      </ul>
      <p class="bv-note bv-strong">질량이 2배면 수명은 약 6분의 1</p>
      <p class="bv-note">무거운 별은 중심이 더 뜨거워 연료를 빠르게 소모합니다. 함께 태어나도 무거운 시리우스 B의 수명이 더 짧습니다.</p>
    </template>

    <!-- 시리우스 ②: 부풀어 오른 B와 A의 크기 -->
    <template v-else-if="kind === 'giant'">
      <svg viewBox="-130 -62 260 124" class="bv-svg" aria-hidden="true">
        <circle cx="-30" r="56" class="bv-red" />
        <circle cx="96" :r="56 * A.r / B.r" class="bv-blue" /><path d="M96 -26 V-5 M93 -9 L96 -4 L99 -9" class="bv-point" /><text x="96" y="-31" class="bv-t" text-anchor="middle">이 작은 점</text>
        <text x="-30" y="4" class="bv-t bv-in" text-anchor="middle">{{ labels[1] }}</text>
        <text x="96" y="16" class="bv-t" text-anchor="middle">{{ labels[0] }}</text>
      </svg>
      <p class="bv-note bv-strong">B의 반지름 태양의 약 {{ q(B.r) }}배 · A의 약 {{ Math.round(B.r / A.r) }}배</p>
      <p class="bv-note">태양의 자리에 두면 금성 궤도 근처까지 닿는 크기입니다.</p>
    </template>

    <!-- 시리우스 ③: 외층을 벗으며 잃은 질량 -->
    <template v-else-if="kind === 'massLoss'">
      <div class="bv-stack">
        <b class="bv-kept" :style="{ width: `${B.m / first.b.m * 100}%` }">남은 핵 {{ q(B.m) }}</b>
        <i class="bv-lost">우주로 {{ q(first.b.m - B.m) }}</i>
      </div>
      <p class="bv-note bv-strong">처음 태양의 {{ q(first.b.m) }}배 → 백색왜성 {{ q(B.m) }}배</p>
      <p class="bv-note">질량의 약 {{ Math.round((1 - B.m / first.b.m) * 100) }}%가 행성상 성운으로 흩어졌고, 일부는 시리우스 A에 떨어진 것으로 추정됩니다.</p>
    </template>

    <!-- 시리우스 ④: 지구만 한 백색왜성 -->
    <template v-else-if="kind === 'wd'">
      <svg viewBox="-130 -50 260 100" class="bv-svg" aria-hidden="true">
        <circle cx="-50" r="34" class="bv-earth" /><text x="-50" y="48" class="bv-t" text-anchor="middle">지구</text>
        <circle cx="55" :r="34 * B.r * 696000 / 6371" class="bv-wd" /><text x="55" y="48" class="bv-t" text-anchor="middle">{{ labels[1] }}</text>
      </svg>
      <p class="bv-note bv-strong">반경 약 {{ q(Math.round(B.r * 696000 / 100) * 100) }} km에 태양 질량의 {{ q(B.m) }}배</p>
      <p class="bv-note">각설탕 하나 부피의 질량이 약 2톤에 달합니다. 전자가 서로 밀어내는 압력인 전자 축퇴압이 중력을 버팁니다.</p>
    </template>

    <!-- 알골 ①③: 두 별의 질량(처음 → 지금) -->
    <template v-else-if="kind === 'mass'">
      <ul class="bv-bars">
        <li v-for="r in massRows" :key="r.n" :class="r.cls">
          <span>{{ r.n }}</span>
          <i><b :style="{ width: `${r.m / massMax * 100}%` }" /><s v-if="r.m0 && r.m0 !== r.m" :style="{ left: `${r.m0 / massMax * 100}%` }" /></i>
          <em>{{ r.m.toFixed(1) }} M☉</em>
        </li>
      </ul>
      <p v-if="moved" class="bv-note bv-strong">B에서 A로 {{ q(first.b.m - B.m) }} M☉ 이동 (세로 눈금: 처음 질량)</p>
      <p class="bv-note">{{ moved ? "알골 A는 무거워졌지만 아직 젊고, 알골 B는 가벼워졌지만 더 늙은 별입니다." : "무거운 알골 B가 먼저 연료를 소모하고 부풀기 시작합니다." }}</p>
    </template>

    <!-- 알골 ② · Ia ①②: 로슈 엽(8자 모양 경계)과 L1 점 -->
    <template v-else-if="kind === 'roche' || kind === 'orbit'">
      <svg viewBox="-130 -55 260 110" class="bv-svg" aria-hidden="true">
        <path d="M0 0 C-10 -40 -60 -48 -88 -30 C-112 -14 -112 14 -88 30 C-60 48 -10 40 0 0 C10 -34 50 -40 74 -26 C94 -12 94 12 74 26 C50 40 10 34 0 0 Z" class="bv-lobe" />
        <circle cx="-55" r="40" class="bv-red bv-fill-lobe" />
        <circle cx="48" r="5" :class="kind === 'orbit' ? 'bv-wd' : 'bv-blue'" />
        <path v-if="kind === 'roche' || step.stream" d="M-14 0 C2 6 18 14 40 6" class="bv-stream" :style="{ strokeDashoffset: -t * 16 }" />
        <template v-if="step.disk"><ellipse cx="48" rx="18" ry="5" class="bv-disk" /><circle v-for="i in 5" :key="i" :cx="48 + (9 + i * 1.6) * Math.cos(t * (4.4 - i * 0.4) + i)" :cy="(2.6 + i * 0.4) * Math.sin(t * (4.4 - i * 0.4) + i)" r="1.2" class="bv-l1" /></template>
        <circle cx="0" r="2.5" class="bv-l1" /><text x="0" y="-8" class="bv-t" text-anchor="middle">L1</text>
        <text x="-55" y="52" class="bv-t" text-anchor="middle">{{ labels[1] }}</text>
        <text x="48" y="40" class="bv-t" text-anchor="middle">{{ labels[0] }}</text>
      </svg>
      <p class="bv-note bv-strong">{{ kind === 'orbit' && !step.stream ? "228일마다 한 바퀴 · 두 별 사이는 태양–지구 거리쯤" : "점선: 각 별의 중력이 미치는 경계(로슈 엽)" }}</p>
      <p class="bv-note">{{ step.disk ? "흘러온 기체는 회전하고 있어 곧장 떨어지지 못하고, 백색왜성 주위를 도는 원반을 이룹니다." : "부푼 별이 로슈 엽을 가득 채우면, 두 영역이 맞닿는 L1 지점으로 물질이 넘어갑니다." }}</p>
    </template>

    <!-- Ia ②: 80년마다 되풀이되는 신성 폭발 -->
    <template v-else-if="kind === 'nova'">
      <svg viewBox="0 0 260 64" class="bv-svg" aria-hidden="true">
        <path d="M10 50 H250" class="bv-axis" />
        <path d="M10 46 H52 L55 10 L60 40 L68 46 H182 L185 10 L190 40 L198 46 H250" class="bv-curve" />
        <text x="55" y="62" class="bv-t" text-anchor="middle">1866</text>
        <text x="185" y="62" class="bv-t" text-anchor="middle">1946</text>
        <text x="120" y="20" class="bv-t" text-anchor="middle">밝기 약 1000배로</text>
      </svg>
      <p class="bv-note bv-strong">쌓인 수소가 폭발하는 신성 · 약 80년 주기</p>
      <p class="bv-note">신성은 표면의 수소만 폭발하므로 백색왜성은 그대로 남습니다. 폭발 뒤에 물질이 얼마나 남아 쌓이는지는 아직 알 수 없습니다.</p>
    </template>

    <!-- Ia ③: 1.4배 한계에 다가가는 질량 -->
    <template v-else-if="kind === 'chandra'">
      <svg viewBox="0 0 240 64" class="bv-svg" aria-hidden="true">
        <rect x="10" y="20" width="220" height="10" rx="5" class="bv-track" />
        <rect x="10" y="20" :width="chX(A.m) - 10" height="10" rx="5" class="bv-fill" />
        <path :d="`M${chX(1.4)} 12 V38`" class="bv-limit" />
        <text :x="chX(1.4)" y="9" class="bv-t bv-hot" text-anchor="middle">한계 1.4</text>
        <text x="10" y="44" class="bv-t">태양의 0.6배</text>
        <text :x="chX(A.m)" y="56" class="bv-t" text-anchor="end">지금 {{ q(A.m) }}배</text>
      </svg>
      <p class="bv-note bv-strong">전자 축퇴압이 버틸 수 있는 최대 질량</p>
      <p class="bv-note">한계에 가까워지면 중심의 탄소가 융합하기 시작합니다. 축퇴된 물질은 뜨거워져도 팽창하지 않아, 융합이 멈추지 않고 빨라집니다.</p>
    </template>

    <!-- Ia ④-1: 폭발의 빛은 방사성 원소가 낸다 -->
    <template v-else-if="kind === 'decay'">
      <ul class="bv-bars">
        <li v-for="r in decay.rows" :key="r.n"><span>{{ r.n }}</span><i><b :style="{ width: `${r.v * 100}%`, background: r.c }" /></i><em>{{ Math.round(r.v * 100) }}%</em></li>
      </ul>
      <p class="bv-note bv-strong">폭발 뒤 {{ decay.day }}일</p>
      <p class="bv-note">니켈은 약 6일, 코발트는 약 77일마다 절반이 붕괴합니다. 이때 나오는 에너지로 초신성은 몇 달 동안 밝게 빛납니다.</p>
    </template>

    <!-- Ia ④-2: 늘 같은 최대 밝기 = 표준 촛불 -->
    <template v-else-if="kind === 'candle'">
      <svg viewBox="0 -8 260 84" class="bv-svg" aria-hidden="true">
        <path d="M10 60 H250" class="bv-axis" />
        <path d="M10 60 C30 58 40 12 60 10 C78 8 90 30 120 40 C160 50 200 55 250 57" class="bv-curve" />
        <path d="M10 10 H250" class="bv-limit bv-dash" />
        <text x="250" y="3" class="bv-t" text-anchor="end">최대 밝기: 태양의 약 50억 배</text>
        <text x="250" y="73" class="bv-t" text-anchor="end">몇 주 · 몇 달 →</text>
      </svg>
      <p class="bv-note">최대 밝기가 거의 같아, 어둡게 보일수록 멀리 있는 초신성입니다. 1998년에는 이 방법으로 우주의 팽창이 빨라지고 있음이 밝혀졌습니다.</p>
    </template>

    <!-- 킬로노바 ①: 도시만 한 크기 -->
    <template v-else-if="kind === 'nsSize'">
      <svg viewBox="-130 -52 260 108" class="bv-svg" aria-hidden="true">
        <g transform="translate(-62 -4)"><path :d="SEOUL.edge" class="bv-city" /><path :d="SEOUL.river" class="bv-river" /></g><text x="-62" y="52" class="bv-t" text-anchor="middle">서울 · 지름 약 30 km</text>
        <circle cx="54" cy="-4" r="26" class="bv-ns" /><text x="54" y="0" class="bv-t bv-dark" text-anchor="middle">약 20 km</text><text x="54" y="52" class="bv-t" text-anchor="middle">{{ labels[0] }} · 태양의 {{ q(A.m) }}배</text>
      </svg>
      <p class="bv-note">태양보다 무거운 질량이 서울보다 작은 크기에 압축되어 있습니다. 크기가 작아 두 별은 아주 가까이까지 다가갈 수 있습니다.</p>
    </template>

    <!-- 킬로노바 ①②: 중력파 파형 -->
    <template v-else-if="kind === 'chirp'">
      <svg viewBox="0 0 260 68" class="bv-svg" aria-hidden="true">
        <path d="M10 30 H250" class="bv-axis" />
        <path :d="chirp" class="bv-wave" pathLength="1" :style="step.sep < 1 ? { strokeDasharray: 1, strokeDashoffset: 1 - seg(p, 0.03, 0.97) } : null" />
        <text x="250" y="66" class="bv-t" text-anchor="end">시간 →</text>
      </svg>
      <p class="bv-note bv-strong">{{ step.sep < 1 ? "점점 빨라지고 강해지는 처프 신호" : "아주 작고 느린 진동" }}</p>
      <p class="bv-note">{{ step.sep < 1 ? "2017년 LIGO와 Virgo가 이 신호를 약 100초 동안 관측했고, 약 2초 뒤에는 감마선 폭발도 관측되었습니다." : "중력파가 궤도의 에너지를 조금씩 가져가면서, 두 별은 약 1억 년에 걸쳐 가까워집니다." }}</p>
    </template>

    <!-- 킬로노바 ③-1: 중성자를 삼키며 무거워지는 원자핵 -->
    <template v-else-if="kind === 'capture'">
      <svg viewBox="-130 -50 260 104" class="bv-svg" aria-hidden="true">
        <g transform="translate(-52 0)"><circle v-for="(n, i) in grab.n" :key="i" :cx="n.x" :cy="n.y" r="3" class="bv-n" :style="{ opacity: n.o }" /><circle :r="grab.r" class="bv-nuc" /><text y="4" text-anchor="middle" class="bv-t bv-dark bv-numb">{{ grab.mass }}</text></g>
        <text x="28" y="-14" class="bv-t">양성자 + 중성자 수</text><text x="28" y="6" class="bv-t bv-in bv-numb">{{ grab.mass }}</text><text x="28" y="26" class="bv-t bv-hot">{{ grab.k < 0.03 ? "철쯤의 씨앗" : grab.k < 0.99 ? "철보다 무거워지는 중" : "금(197)" }}</text>
      </svg>
      <p class="bv-note">원자핵이 붕괴하기도 전에 중성자가 1초 안에 연달아 달라붙습니다. 이후 중성자 일부가 양성자로 바뀌면서 금과 같은 안정한 원소가 됩니다. (파란색: 중성자)</p>
    </template>

    <!-- 킬로노바 ③-2: r-과정 원소 -->
    <template v-else-if="kind === 'rprocess'">
      <ul class="bv-els">
        <li v-for="e in [['Au', '금', 79], ['Pt', '백금', 78], ['U', '우라늄', 92], ['I', '아이오딘', 53], ['Eu', '유로퓸', 63]]" :key="e[0]"><b>{{ e[0] }}</b><span>{{ e[1] }}</span><i>{{ e[2] }}</i></li>
      </ul>
      <p class="bv-note">철보다 무거운 원소의 약 절반이 r-과정으로 만들어집니다. GW170817에서는 지구 질량의 몇 배에 달하는 금이 만들어진 것으로 추정됩니다.</p>
    </template>
  </figure>
</template>

<style scoped>
.bv { margin: 0; display: grid; gap: 8px; }
.bv-title { font-size: 11px; letter-spacing: .12em; color: #fd9b4b; }
.bv-note { margin: 0; font-size: 11.5px; line-height: 1.6; color: #a3a9b8; }
.bv-strong { color: #e4e6ea; font-size: 12px; }
.bv-svg { width: 100%; height: auto; overflow: visible; }
.bv-t { font-size: 9px; fill: #a3a9b8; }
.bv-in { fill: #fff3e6; }
.bv-hot { fill: #ffc38f; }
.bv-red { fill: #c8573866; stroke: #ff9b6b; stroke-width: 1; }
.bv-fill-lobe { fill: #c8573855; }
.bv-blue { fill: #cfe3ff; filter: drop-shadow(0 0 4px #9fd4ff); }
.bv-wd { fill: #f2f6ff; filter: drop-shadow(0 0 3px #cfe3ff); }
.bv-earth { fill: #3c7bd6; }
.bv-lobe { fill: none; stroke: #ffffff59; stroke-dasharray: 3 3; }
.bv-stream { fill: none; stroke: #ffb27a; stroke-width: 2; stroke-linecap: round; stroke-dasharray: 5 4; }
.bv-point { fill: none; stroke: #ffffff70; stroke-width: 1; } .bv-city { fill: #ffffff14; stroke: #ffffff70; stroke-width: 1; stroke-linejoin: round; } .bv-river { fill: none; stroke: #7cc4ff; stroke-width: 2; opacity: .7; } .bv-ns { fill: #cfe3ff; filter: drop-shadow(0 0 5px #9fd4ff); }
.bv-dark { fill: #0b0e16; font-weight: 600; } .bv-numb { font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; } .bv-n { fill: #6c9eff; } .bv-nuc { fill: #ffc38f; }
.bv-disk { fill: #ffc38f33; stroke: #ffc38f; stroke-width: .8; }
.bv-l1 { fill: #ffffff; }
.bv-axis { stroke: #ffffff30; }
.bv-curve { fill: none; stroke: #ffd9a8; stroke-width: 1.5; stroke-linejoin: round; }
.bv-wave { fill: none; stroke: #bfe2ff; stroke-width: 1.2; }
.bv-track { fill: #ffffff14; }
.bv-fill { fill: #cfe3ff; }
.bv-limit { stroke: #ff9b6b; stroke-width: 1.4; }
.bv-dash { stroke-dasharray: 3 3; stroke-width: 1; }
.bv-bars { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.bv-bars li { display: grid; grid-template-columns: 1fr auto; gap: 3px 8px; font-size: 11px; color: #c1c6cf; }
.bv-bars i { position: relative; grid-column: 1 / -1; height: 8px; border-radius: 4px; background: #ffffff10; }
.bv-bars b { display: block; height: 100%; border-radius: 4px; background: #ffc38f; }
.bv-bars .a b { background: #cfe3ff; }
.bv-bars s { position: absolute; top: -3px; width: 1.5px; height: 14px; background: #ffffffa0; }
.bv-bars em { grid-row: 1; grid-column: 2; font-style: normal; color: #e4e6ea; }
.bv-stack { display: flex; height: 22px; border-radius: 6px; overflow: hidden; font-size: 10.5px; }
.bv-kept { display: grid; place-items: center; background: #cfe3ff; color: #171a22; font-weight: 500; white-space: nowrap; }
.bv-lost { flex: 1; display: grid; place-items: center; background: repeating-linear-gradient(135deg, #ff9b6b33 0 6px, #ff9b6b1a 6px 12px); color: #ffc38f; font-style: normal; }
.bv-els { display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; }
.bv-els li { position: relative; flex: 1; display: grid; place-items: center; padding: 8px 0 6px; border: 1px solid #ffd27a55; border-radius: 8px; background: #ffd27a12; }
.bv-els b { color: #ffd27a; font-size: 15px; font-weight: 600; }
.bv-els span { font-size: 9.5px; color: #c1c6cf; }
.bv-els i { position: absolute; top: 2px; left: 4px; font-size: 8px; font-style: normal; color: #8b92a3; }
</style>
