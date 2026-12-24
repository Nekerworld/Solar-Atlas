<script setup>
// '은하와 거대 블랙홀' 카드. 모드마다 그림 하나 + 짧은 덧말. 과정은 p(카드 진행 0–1), 되풀이되는 움직임은 t(초).
import { computed } from "vue";
import { clamp01, mix, polyline, seg, useCardClock } from "./cardMotion";

const props = defineProps({ mode: { type: String, default: "size" }, p: { type: Number, default: 1 } });
const t = useCardClock();
const TAU = Math.PI * 2;

const TITLES = {
  halo: "우주 물질의 대부분", assemble: "작은 은하가 모여 큰 은하로", settle: "기체는 왜 납작해지나", far: "가장 먼 은하들",
  gse: "우리은하가 흡수한 은하들", thin: "두꺼운 원반과 얇은 원반",
  size: "우리은하 안의 태양", sunOrbit: "태양의 은하 공전", rotation: "회전 곡선: 바깥 별의 속도",
  sgrA: "중심 별 S2의 궤도", eht: "사진에 찍힌 두 블랙홀", bubbles: "페르미 거품",
  quasar: "퀘이사 하나 vs 은하 전체", cycle: "스스로 꺼지는 퀘이사", feedback: "블랙홀과 은하의 무게",
  merge: "안드로메다까지의 거리", odds: "앞으로 100억 년의 갈림길", stage1: "두 은하 사이의 거리", starGap: "별은 왜 부딪히지 않나", stage2: "두 은하 사이의 거리", bhPair: "두 중심 블랙홀의 무게", milkdromeda: "가지런한 원반에서 둥근 은하로",
};
const NOTES = {
  halo: "암흑물질은 빛을 내지도 가리지도 않아 실제로는 보이지 않습니다. (장면의 보라색: 구분을 위한 색)",
  assemble: "작은 은하가 먼저 생기고, 이들이 합쳐져 큰 은하가 됩니다. 이를 계층적 병합이라 합니다.",
  settle: "기체가 서로 부딪히면 위아래 방향의 움직임은 사라지고 회전만 남습니다. 태양계의 원반도 같은 원리로 만들어졌습니다.",
  far: "멀리 있는 은하일수록 더 오래전의 모습으로 보입니다. (막대: 빛이 출발했을 때 우주의 나이)",
  gse: "충돌한 은하의 별들은 궤도와 원소 비율이 우리은하에서 태어난 별과 달라, 지금도 구별할 수 있습니다.",
  thin: "가이아-엔켈라두스와의 충돌로 기존의 원반이 흔들려 두꺼운 원반이 되었고, 이후 가라앉은 기체가 얇은 원반을 이루었습니다.",
  size: "1광년은 빛이 1년 동안 이동하는 거리로, 약 9조 5천억 km입니다. (장면의 노란 점선: 태양의 궤도)",
  sunOrbit: "태양계는 초속 약 230 km로 움직이지만, 은하가 매우 커서 한 바퀴를 도는 데 2억 년 넘게 걸립니다.",
  rotation: "주황색 선은 실제로 관측한 속도, 파란 점선은 보이는 물질만 있을 때의 속도입니다. 바깥쪽으로 갈수록 차이가 커집니다.",
  sgrA: "S2는 약 16년마다 블랙홀을 한 바퀴 돌며, 가장 가까울 때의 속도는 빛의 약 2.5%입니다. 이 궤도로 블랙홀의 질량을 계산했습니다.",
  eht: "M87*은 궁수자리 A*보다 약 1,500배 크지만 약 2,000배 멀리 있어, 하늘에서는 두 블랙홀이 비슷한 크기로 보입니다.",
  bubbles: "2010년 페르미 감마선 우주망원경이 발견했습니다. 2020년에는 X선 망원경 eROSITA가 이를 감싸는 더 큰 거품을 발견했습니다.",
  quasar: "가장 밝은 퀘이사는 수십억 광년 밖에서도 보입니다. 반면 지금 우리은하의 중심 블랙홀은 활동이 약합니다.",
  cycle: "퀘이사의 바람이 주변 기체를 밀어내면 블랙홀로 떨어지는 기체도 줄어듭니다. 그 결과 퀘이사는 스스로 꺼지게 됩니다.",
  feedback: "은하 중심에 별이 둥글게 모인 부분을 팽대부라 합니다. 팽대부가 무거울수록 블랙홀도 무거워, 함께 성장했다는 단서가 됩니다.",
  merge: "안드로메다은하는 우리은하와 비슷하거나 조금 더 큽니다. 250만 광년 떨어져 있지만 맨눈으로도 볼 수 있습니다.",
  odds: "마젤란은하와 삼각형자리은하의 중력까지 포함해 여러 번 계산한 결과입니다. 이전에는 충돌이 확실하다고 여겨졌습니다.",
  stage1: "두 은하는 스쳐 지나간 뒤에도 서로의 중력에 묶여 다시 가까워집니다. (곡선: 시뮬레이션 결과를 단순화)",
  starGap: "은하는 대부분 빈 공간이어서, 두 은하가 충돌해도 별들은 서로를 지나쳐 갑니다. 실제로 부딪히는 것은 기체 구름입니다.",
  stage2: "두 은하는 만날 때마다 에너지를 잃어, 멀어지는 거리가 점점 줄어듭니다.",
  bhPair: "거대한 블랙홀 쌍의 중력파는 펄서 신호의 미세한 시간 변화로 찾습니다. 2023년에 첫 증거가 발견되었습니다.",
  milkdromeda: "한 방향으로 돌던 별들의 궤도가 충돌로 뒤섞입니다. 새로운 별이 거의 태어나지 않아, 늙은 별의 노란빛만 남습니다.",
};
const title = computed(() => TITLES[props.mode] ?? "");

const FAR = [
  { name: "우리은하 이웃", age: 13.8, text: "지금" },
  { name: "허블 딥 필드의 은하들", age: 1.5, text: "빅뱅 후 수억~수십억 년" },
  { name: "JADES-GS-z14-0 (웹 망원경)", age: 0.29, text: "빅뱅 후 약 2억 9천만 년" },
];
// 삼킨 이웃: 억 년 단위(지금 = 0)
const EATEN = [
  { name: "가이아-엔켈라두스", when: "약 100억 년 전", at: -100, y: -16, anchor: "start" },
  { name: "궁수자리 왜소은하", when: "지금 찢기는 중", at: 0, y: 22, anchor: "end" },
  { name: "대마젤란운", when: "20억 년쯤 뒤", at: 22, y: -16, anchor: "end" },
];
const eatX = a => 12 + (a + 105) / 135 * 228;

// 태양의 공전: 두 바퀴 전부터 지금까지
const LAPS = [
  { n: "4억 6천만 년 전", t: "식물이 막 땅으로 올라옴" }, { n: "2억 3천만 년 전", t: "공룡이 막 나타남" }, { n: "지금", t: "우리가 하늘을 봄" },
];
const lap = computed(() => { const k = seg(props.p, 0.08, 0.9) * 2, i = k > 1.94 ? 2 : k > 0.94 ? 1 : 0, a = Math.PI * 0.5 - k * TAU; return { i, x: Math.cos(a) * 36, y: Math.sin(a) * 36, ago: Math.round((2 - k) * 2.3 * 10) / 10 }; });

// 납작해지는 기체
const settle = computed(() => { const k = seg(props.p, 0.1, 0.8); return { k, list: Array.from({ length: 80 }, (_, i) => { const r = Math.sqrt(((i * 0.618) % 1)) * 96, th = i * 2.4 + t.value * 9 / (12 + r * 0.35); return { x: Math.cos(th) * r, y: Math.sin(i * 7.7) * Math.sqrt(1 - (r / 100) ** 2) * mix(38, 2.5, k) + Math.sin(th) * r * 0.05, c: i % 5 === 0 }; }) }; });

// 퀘이사의 순환
const CYCLE = ["기체가 쏟아짐", "퀘이사가 켜짐", "바람이 기체를 밀어냄", "기체가 줄어 꺼짐"];
const cycleAt = computed(() => Math.min(3, Math.floor(props.p * 4)));

// 두 은하 사이의 거리(만 광년)가 시간에 따라 줄어드는 모습: 첫 스침 → 멀어짐 → 다시 만남 → 합쳐짐
// 만나는 순간(시각, 최소 거리)과 그 뒤에 다시 벌어지는 거리. 중력에 끌려 만날 때 가장 빠르므로 곡선은 만나는 곳에서 뾰족하다
const PASS = [[0.34, 6, 58], [0.6, 4, 16], [0.7, 3, 6], [0.77, 2, 3], [0.82, 0, 0], [1.01, 0, 0]];
const sepAt = k => {
  if (k <= PASS[0][0]) return 250 - 244 * (k / PASS[0][0]) ** 2.2;
  let i = 0; while (k > PASS[i + 1][0]) i++;
  const f = (k - PASS[i][0]) / (PASS[i + 1][0] - PASS[i][0]);
  return mix(PASS[i][1], PASS[i + 1][1], f) + PASS[i][2] * 4 * f * (1 - f);
};
const sepX = k => 14 + k * 232, sepY = v => 78 - Math.sqrt(v / 250) * 62;
const sepPath = polyline(Array.from({ length: 201 }, (_, i) => [sepX(i / 200), sepY(sepAt(i / 200))]));
const sepNow = computed(() => props.mode === "stage1" ? mix(0.02, 0.36, seg(props.p, 0.05, 0.9)) : mix(0.4, 0.86, seg(props.p, 0.05, 0.9)));

// 원반 은하(모두 한 방향, 거의 원) → 타원은하(기울기·찌그러짐·방향이 제각각)
const DISC = Array.from({ length: 26 }, (_, i) => ({ r: 9 + (i * 0.618 % 1) * 33, a: i * 2.4 }));
const discStars = computed(() => DISC.map(s => { const th = s.a + t.value * 16 / (s.r + 8); return [Math.cos(th) * s.r, Math.sin(th) * s.r]; }));
const ELLS = Array.from({ length: 26 }, (_, i) => ({ r: 9 + (i * 0.618 % 1) * 33, a: i * 2.4, q: 0.2 + 0.6 * (i * 0.37 % 1), tilt: i * 1.13, d: i % 2 ? 1 : -1 }));
const ellStars = computed(() => ELLS.map(s => { const th = s.a + s.d * t.value * 16 / (s.r + 8), u = Math.cos(th) * s.r, v = Math.sin(th) * s.r * s.q; return [u * Math.cos(s.tilt) - v * Math.sin(s.tilt), u * Math.sin(s.tilt) + v * Math.cos(s.tilt)]; }));

// 회전 곡선: 반지름 0~1, 속도 0~1
const W = 240;
const H = 90;
const flat = Array.from({ length: 41 }, (_, i) => { const r = i / 40; return [r, Math.min(1, r * 6) * 0.82 + (r > 0.17 ? 0.04 * Math.sin(r * 9) : 0)]; });
const kepler = Array.from({ length: 34 }, (_, i) => { const r = 0.17 + i / 40; return [r, 0.82 * Math.sqrt(0.17 / r)]; });
const path = pts => pts.map(([r, v], i) => `${i ? "L" : "M"}${(r * (W - 20) + 10).toFixed(1)} ${(H - 10 - v * (H - 20)).toFixed(1)}`).join(" ");
const flatPath = path(flat);
const keplerPath = path(kepler);

// S2: 이심률 0.88의 타원(초점에 블랙홀)
const S2 = { a: 60, e: 0.88 };
const s2b = S2.a * Math.sqrt(1 - S2.e * S2.e);
// 케플러 방정식으로 푼 실제 빠르기: 블랙홀 곁에서만 쏜살같이 지나간다
const s2 = computed(() => { const M = t.value * 0.8 + 2.2, m = M % TAU; let E = m; for (let i = 0; i < 12; i++) E -= (E - S2.e * Math.sin(E) - m) / (1 - S2.e * Math.cos(E)); return { x: S2.a * S2.e - S2.a * Math.cos(E), y: s2b * Math.sin(E), year: Math.floor(m / TAU * 16) }; });

// 병합 나무: 아래(과거)의 작은 은하들이 위(지금)로 합쳐진다
const TREE = [
  [-90, 40, -60, 18], [-50, 40, -60, 18], [-20, 40, -40, 18], [20, 40, 30, 18], [60, 40, 30, 18], [95, 40, 70, 18],
  [-60, 18, -45, -4], [-40, 18, -45, -4], [30, 18, 40, -4], [70, 18, 40, -4], [-45, -4, 0, -26], [40, -4, 0, -26],
];
// 가지는 아래(과거)에서 위(나중)로 차례로 자란다
const treeK = y => y > 30 ? seg(props.p, 0.08, 0.3) : y > 0 ? seg(props.p, 0.36, 0.56) : seg(props.p, 0.62, 0.82);
const MERGED = [[-60, 18, 4, 0.3], [-40, 18, 3.4, 0.3], [30, 18, 4, 0.3], [70, 18, 3.4, 0.3], [-45, -4, 5.5, 0.56], [40, -4, 5.5, 0.56]];
</script>

<template>
  <div class="gg">
    <p class="gg-title">{{ title }}</p>

    <div v-if="mode === 'halo'" class="gg-bars">
      <span>암흑물질</span><span class="gg-track"><b class="dm" style="width: 85%" /></span>
      <span>보통 물질(별 · 기체 · 우리)</span><span class="gg-track"><b style="width: 15%" /></span>
      <small>우주에 있는 물질의 약 85%는 암흑물질입니다.</small>
    </div>

    <svg v-else-if="mode === 'assemble'" viewBox="-120 -48 240 110" class="gg-svg" aria-hidden="true">
      <line v-for="(l, i) in TREE" :key="i" :x1="l[0]" :y1="l[1]" :x2="mix(l[0], l[2], treeK(l[1]))" :y2="mix(l[1], l[3], treeK(l[1]))" class="gg-tree" />
      <g v-for="(m, i) in MERGED" :key="`m${i}`" :style="{ opacity: seg(p, m[3], m[3] + 0.06) }"><circle :cx="m[0]" :cy="m[1]" :r="m[2]" class="gg-small" /></g>
      <circle v-for="(l, i) in TREE.slice(0, 6)" :key="`a${i}`" :cx="l[0]" :cy="l[1]" r="3" class="gg-small" />
      <circle cx="0" cy="-26" r="8" class="gg-big" :style="{ opacity: seg(p, 0.82, 0.9) }" />
      <text x="0" y="-38" text-anchor="middle" :style="{ opacity: seg(p, 0.82, 0.9) }">나중: 큰 은하</text>
      <text x="0" y="56" text-anchor="middle">처음: 작은 은하들</text>
    </svg>

    <svg v-else-if="mode === 'settle'" viewBox="-120 -46 240 102" class="gg-auto" aria-hidden="true">
      <circle v-for="(s, i) in settle.list" :key="i" :cx="s.x" :cy="s.y" :r="s.c ? 1.8 : 1.3" :class="s.c ? 'gg-sun' : 'gg-small'" />
      <text x="0" y="53" text-anchor="middle" class="gg-hi">{{ settle.k < 0.15 ? "둥글게 퍼진 기체" : settle.k < 0.9 ? "부딪히며 가라앉는 중" : "얇은 원반" }}</text>
    </svg>

    <ul v-else-if="mode === 'far'" class="gg-far">
      <li v-for="f in FAR" :key="f.name"><span>{{ f.name }}</span><span class="gg-track"><b :style="{ width: `${f.age / 13.8 * 100}%` }" /></span><em>{{ f.text }}</em></li>
    </ul>

    <svg v-else-if="mode === 'gse'" viewBox="0 -40 250 88" class="gg-auto" aria-hidden="true">
      <path d="M12 0 H240" class="gg-base" /><path :d="`M${eatX(0)} -7 V7`" class="gg-base" />
      <g v-for="e in EATEN" :key="e.name"><circle :cx="eatX(e.at)" cy="0" r="5" :class="e.at > 0 ? 'gg-next' : 'gg-big'" />
        <text :x="e.anchor === 'start' ? eatX(e.at) - 4 : Math.min(246, eatX(e.at) + 30)" :y="e.y" :text-anchor="e.anchor" class="gg-hi">{{ e.name }}</text><text :x="e.anchor === 'start' ? eatX(e.at) - 4 : Math.min(246, eatX(e.at) + 30)" :y="e.y + (e.y < 0 ? -12 : 12)" :text-anchor="e.anchor">{{ e.when }}</text></g>
      <text x="12" y="22">← 과거</text>
    </svg>

    <svg v-else-if="mode === 'thin'" viewBox="-120 -40 240 80" class="gg-svg" aria-hidden="true">
      <ellipse cx="0" cy="0" rx="110" ry="16" class="gg-thick" />
      <ellipse cx="0" cy="0" rx="110" ry="5" class="gg-thin" />
      <circle cx="57" cy="0" r="3" class="gg-sun" />
      <path d="M59 -3 L84 -21" class="gg-dist" /><text x="100" y="-23" text-anchor="middle">태양</text>
      <text x="-14" y="-24" text-anchor="middle">두꺼운 원반 · 약 3000광년 · 늙은 별</text>
      <text x="0" y="32" text-anchor="middle">얇은 원반 · 약 1000광년 · 젊은 별</text>
    </svg>

    <svg v-else-if="mode === 'size'" viewBox="-120 -40 240 80" class="gg-svg" aria-hidden="true">
      <ellipse cx="0" cy="0" rx="110" ry="22" class="gg-disk" />
      <ellipse cx="0" cy="0" rx="26" ry="7" class="gg-bulge" />
      <line x1="0" y1="0" x2="57" y2="0" class="gg-dist" />
      <circle cx="57" cy="0" r="3.5" class="gg-sun" />
      <text x="57" y="-10" text-anchor="middle">태양</text>
      <text x="28" y="14" text-anchor="middle">2만 6천 광년</text>
      <text x="0" y="36" text-anchor="middle">지름 약 10만 광년 · 별 1000억~4000억 개</text>
    </svg>

    <svg v-else-if="mode === 'sunOrbit'" viewBox="-52 -46 250 92" class="gg-auto" aria-hidden="true">
      <circle r="44" class="gg-disk" /><ellipse rx="13" ry="6" transform="rotate(-30)" class="gg-bulge" /><circle r="36" class="gg-orbit" />
      <circle :cx="lap.x" :cy="lap.y" r="4" class="gg-sun" />
      <g v-for="(l, i) in LAPS" :key="l.n" :transform="`translate(58 ${-30 + i * 28})`" :style="{ opacity: i === lap.i ? 1 : 0.38 }"><text class="gg-hi">{{ l.n }}</text><text y="12">{{ l.t }}</text></g>
    </svg>

    <svg v-else-if="mode === 'rotation'" :viewBox="`0 0 ${W} ${H + 14}`" class="gg-svg" aria-hidden="true">
      <path :d="keplerPath" class="gg-kepler" />
      <path :d="flatPath" class="gg-flat" />
      <text x="10" :y="H + 10">중심</text>
      <text :x="W - 10" :y="H + 10" text-anchor="end">바깥 →</text>
      <text :x="W - 12" y="14" text-anchor="end" class="gg-flat-t">관측</text>
      <text :x="W - 12" :y="H - 12" text-anchor="end">보이는 물질만일 때</text>
    </svg>

    <svg v-else-if="mode === 'sgrA'" viewBox="-30 -44 150 84" class="gg-svg" aria-hidden="true">
      <ellipse :cx="S2.a * S2.e" cy="0" :rx="S2.a" :ry="s2b" class="gg-orbit" />
      <circle cx="0" cy="0" r="4" class="gg-hole" />
      <text x="14" y="-1">궁수자리 A*</text>
      <text x="14" y="11">태양의 400만 배</text>
      <circle :cx="s2.x" :cy="s2.y" r="2.6" class="gg-s2" />
      <text x="52" y="-35" text-anchor="middle">별 S2 · 16년에 한 바퀴</text><text x="52" y="39" text-anchor="middle">{{ s2.year }}년째</text>
    </svg>

    <div v-else-if="mode === 'eht'" class="gg-pair">
      <div><span class="gg-ring" /><b>M87*</b><em>2019년 · 태양의 65억 배<br>5500만 광년</em></div>
      <div><span class="gg-ring sm" /><b>궁수자리 A*</b><em>2022년 · 태양의 400만 배<br>2만 6천 광년</em></div>
    </div>

    <svg v-else-if="mode === 'bubbles'" viewBox="-120 -44 240 88" class="gg-svg" aria-hidden="true">
      <ellipse cx="0" cy="-21" rx="22" ry="21" class="gg-bubble" />
      <ellipse cx="0" cy="21" rx="22" ry="21" class="gg-bubble" />
      <line x1="-110" y1="0" x2="110" y2="0" class="gg-edge" />
      <line x1="34" y1="-42" x2="34" y2="0" class="gg-dist" />
      <text x="38" y="-20">2만 5천 광년</text>
      <text x="34" y="13">옆에서 본 우리은하</text>
    </svg>

    <div v-else-if="mode === 'quasar'" class="gg-bars">
      <span>은하 전체(별 수천억 개)</span><span class="gg-track"><b style="width: 0.5%" /></span>
      <span>퀘이사 중심(태양계보다 조금 큰 곳)</span><span class="gg-track"><b class="hot" style="width: 100%" /></span>
      <small>아주 밝은 퀘이사는 은하의 수천 배까지 밝습니다. (막대: 200배 차이)</small>
    </div>

    <svg v-else-if="mode === 'cycle'" viewBox="-142 -48 284 96" class="gg-auto" aria-hidden="true">
      <ellipse rx="50" ry="26" class="gg-orbit" /><path v-for="a in [40, 140, 220, 320]" :key="a" :transform="`translate(${50 * Math.cos(a * Math.PI / 180)} ${26 * Math.sin(a * Math.PI / 180)}) rotate(${Math.atan2(26 * Math.cos(a * Math.PI / 180), -50 * Math.sin(a * Math.PI / 180)) * 180 / Math.PI})`" d="M-3 -4 L3 0 L-3 4" class="gg-chev" />
      <g v-for="(c, i) in CYCLE" :key="c" :class="['gg-cyc', { on: i === cycleAt }]"><circle :cx="[0, 50, 0, -50][i]" :cy="[-26, 0, 26, 0][i]" r="4.5" /><text :x="[0, 58, 0, -58][i]" :y="[-36, 3.5, 44, 3.5][i]" :text-anchor="['middle', 'start', 'middle', 'end'][i]">{{ c }}</text></g>
      <circle r="4" class="gg-hole" /><circle r="9" class="gg-qso" :style="{ opacity: [0.25, 1, 0.7, 0][cycleAt] }" />
    </svg>

    <div v-else-if="mode === 'feedback'" class="gg-bars">
      <span>팽대부의 별</span><span class="gg-track"><b class="warm" style="width: 100%" /></span>
      <span>중심 블랙홀(팽대부의 약 0.1~0.5%)</span><span class="gg-track"><b class="dark" style="width: 0.5%" /></span>
      <small>이 비율은 은하마다 비슷합니다. (막대: 실제 비율)</small>
    </div>

    <svg v-else-if="mode === 'merge'" viewBox="-120 -34 240 68" class="gg-svg" aria-hidden="true">
      <ellipse cx="-80" cy="0" rx="26" ry="8" class="gg-disk" /><text x="-80" y="24" text-anchor="middle">우리은하</text>
      <ellipse cx="80" cy="0" rx="32" ry="12" class="gg-disk" transform="rotate(-20 80 0)" /><text x="80" y="28" text-anchor="middle">안드로메다</text>
      <line x1="-50" y1="0" x2="44" y2="0" class="gg-dist" />
      <text x="0" y="-8" text-anchor="middle">250만 광년</text>
    </svg>

    <div v-else-if="mode === 'odds'" class="gg-odds">
      <div><b :style="{ width: `${50 * seg(p, 0.05, 0.5)}%` }"></b><i :style="{ width: `${50 * seg(p, 0.05, 0.5)}%` }"></i></div>
      <span>충돌해 합쳐짐 <em>약 50%</em></span><span>스쳐 지나감 <em>약 50%</em></span>
    </div>

    <svg v-else-if="mode === 'stage1' || mode === 'stage2'" viewBox="0 0 250 110" class="gg-auto" aria-hidden="true">
      <path d="M14 6 V80 H246" class="gg-base" /><path :d="sepPath" class="gg-sepall" /><circle :cx="sepX(sepNow)" :cy="sepY(sepAt(sepNow))" r="4" class="gg-big" />
      <text x="18" y="12">거리 ↑</text><text x="246" y="107" text-anchor="end">시간 →</text>
      <text :x="sepX(0.34)" y="93" text-anchor="middle" :class="{ 'gg-hi': mode === 'stage1' }">첫 스침</text><text :x="sepX(0.6)" y="93" text-anchor="middle" :class="{ 'gg-hi': mode === 'stage2' }">다시 만남</text><text :x="sepX(0.86)" y="93" text-anchor="middle" :class="{ 'gg-hi': mode === 'stage2' && sepNow > 0.8 }">합쳐짐</text>
    </svg>

    <svg v-else-if="mode === 'starGap'" viewBox="0 0 250 72" class="gg-auto" aria-hidden="true">
      <circle cx="24" cy="28" r="7" class="gg-sun" /><circle cx="226" cy="28" r="7" class="gg-sun" /><path d="M38 28 H212" class="gg-dist" />
      <text x="125" y="20" text-anchor="middle" class="gg-hi">약 1,100 km</text><text x="125" y="44" text-anchor="middle">서울에서 도쿄쯤</text>
      <text x="4" y="54">태양이</text><text x="4" y="66">탁구공이라면</text><text x="246" y="54" text-anchor="end">가장 가까운 별</text>
    </svg>

    <svg v-else-if="mode === 'milkdromeda'" viewBox="0 -50 250 108" class="gg-auto" aria-hidden="true">
      <g transform="translate(60 -4)"><circle r="44" class="gg-disk" /><circle v-for="(s, i) in discStars" :key="i" :cx="s[0]" :cy="s[1]" r="1.6" class="gg-small" /></g>
      <g transform="translate(190 -4)"><circle r="44" class="gg-round" /><circle v-for="(s, i) in ellStars" :key="i" :cx="s[0]" :cy="s[1]" r="1.6" class="gg-big" /></g>
      <path d="M116 -4 H132 M127 -9 L133 -4 L127 1" class="gg-chev" /><text x="60" y="54" text-anchor="middle">지금: 한 방향으로 돎</text><text x="190" y="54" text-anchor="middle">뒤: 제각각 돎</text>
    </svg>

    <div v-else-if="mode === 'bhPair'" class="gg-bars">
      <span>안드로메다 중심 블랙홀</span><span class="gg-track"><b class="dark" style="width: 100%" /></span>
      <span>궁수자리 A*</span><span class="gg-track"><b class="dark" style="width: 3%" /></span>
      <small>각각 태양 질량의 약 1억 4천만 배와 400만 배입니다. 두 블랙홀은 서로를 돌다 합쳐집니다.</small>
    </div>

    <p class="gg-note">{{ NOTES[mode] }}</p>
  </div>
</template>

<style scoped>
.gg { display: grid; gap: 10px; }
.gg-title { margin: 0; font-size: 12.5px; color: #d7d9e2; }
.gg-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.gg-svg { width: 100%; height: 104px; }
.gg-svg text { font-size: 10px; fill: #9ba2ad; }
.gg-disk { fill: #b9c8ff1c; stroke: #b9c8ff66; }
.gg-bulge { fill: #ffd28a55; }
.gg-thick { fill: #ffd28a18; stroke: #ffd28a55; }
.gg-thin { fill: #b9c8ff40; stroke: #b9c8ff99; }
.gg-sun { fill: #ffd27a; filter: drop-shadow(0 0 3px #ffcf8a); }
.gg-dist { stroke: #ffffff50; stroke-dasharray: 3 3; }
.gg-edge { stroke: #b9c8ff99; stroke-width: 3; }
.gg-bubble { fill: #d873ff18; stroke: #d873ffaa; }
.gg-tree { stroke: #9fc4ff66; }
.gg-small { fill: #9fc4ff; }
.gg-big { fill: #ffd28a; filter: drop-shadow(0 0 4px #ffcf8a); }
.gg-flat { fill: none; stroke: #fd7e14; stroke-width: 2; }
.gg-flat-t { fill: #fd7e14 !important; }
.gg-kepler { fill: none; stroke: #9fc4ff; stroke-width: 1.5; stroke-dasharray: 4 3; }
.gg-orbit { fill: none; stroke: #9fc4ff; stroke-dasharray: 3 2; }
.gg-hole { fill: #000; stroke: #ffb070; stroke-width: 1.5; }
.gg-s2 { fill: #e8f0ff; }
.gg-far { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.gg-far li { display: grid; gap: 3px; font-size: 12px; color: #c1c6cf; }
.gg-far em { font-style: normal; font-size: 10.5px; color: #8d949f; }
.gg-track { position: relative; height: 8px; border-radius: 4px; background: #ffffff10; }
.gg-track b { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; background: #9fc4ff; }
.gg-track b.hot { background: linear-gradient(90deg, #ffd27a, #fff4dc); }
.gg-track b.warm { background: #ffc888; }
.gg-track b.dm { background: #8a6cff; }
.gg-track b.dark { background: #ffb070; }
.gg-bars { display: grid; gap: 4px; font-size: 12px; color: #c1c6cf; }
.gg-bars small { font-size: 10.5px; color: #8d949f; word-break: keep-all; }
.gg-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; text-align: center; font-size: 12px; color: #c1c6cf; }
.gg-pair div { display: grid; justify-items: center; gap: 4px; }
.gg-pair em { font-style: normal; font-size: 10.5px; line-height: 1.4; color: #8d949f; }
.gg-ring { width: 46px; height: 46px; border-radius: 50%; background: radial-gradient(circle, #000 42%, #ff9a3c 52%, #ffd9a0 58%, #ff8a2a 66%, transparent 74%); }
.gg-ring.sm { width: 46px; height: 46px; filter: hue-rotate(-8deg) brightness(0.9); }
.gg-auto { display: block; width: 100%; height: auto; } .gg-auto text { font-size: 10px; fill: #9ba2ad; } .gg-auto .gg-hi { fill: #f0f1f4; }
.gg-base { fill: none; stroke: #ffffff38; } .gg-next { fill: none; stroke: #ffd28a; stroke-width: 1.6; stroke-dasharray: 2.5 2; }
.gg-chev { fill: none; stroke: #9fc4ff; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; } .gg-qso { fill: #ffd27a55; filter: drop-shadow(0 0 8px #ffd27a); transition: opacity 600ms ease; }
.gg-cyc circle { fill: #5a6b88; } .gg-cyc.on circle { fill: #ffd27a; filter: drop-shadow(0 0 5px #ffcf8a); } .gg-cyc.on text { fill: #ffd27a; font-weight: 600; }
.gg-sepall { fill: none; stroke: #9fc4ff; stroke-width: 1.8; } .gg-round { fill: #ffd28a14; stroke: #ffd28a55; }
.gg-odds { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; color: #c1c6cf; } .gg-odds div { grid-column: 1 / -1; display: flex; justify-content: space-between; height: 22px; border-radius: 6px; overflow: hidden; background: #ffffff10; }
.gg-odds b { background: #ffc888; } .gg-odds i { background: #9fc4ff; } .gg-odds em { display: block; font-style: normal; font-size: 15px; font-weight: 600; color: #f0f1f4; } .gg-odds span:last-child { text-align: right; }
</style>
