<script setup>
// 별이 아닌 이야기의 좌우 패널 내용. side="left"는 신분증 카드, side="right"는 자료 행(접는 줄).
// 무엇을 띄울지는 data/genesis/panels.js가 정하고, 여기서는 행 id마다 그리는 법만 안다.
import { computed, ref, watch } from "vue";
import { PLANET_TABS, panelsFor } from "../../data/genesis/panels";
import GenesisRow from "./GenesisRow.vue";
import GenesisIdCard from "./GenesisIdCard.vue";
import GenesisCosmos from "./GenesisCosmos.vue";
import GenesisSolar from "./GenesisSolar.vue";
import GenesisDestiny from "./GenesisDestiny.vue";
import GenesisDarkEnergy from "./GenesisDarkEnergy.vue";
import GenesisRotationCurve from "./GenesisRotationCurve.vue";

const props = defineProps({
  side: { type: String, required: true },
  storyId: { type: String, required: true },
  chapter: { type: Object, default: null },
  beat: { type: Object, default: null },
  chapters: { type: Array, default: () => [] },
});
const emit = defineEmits(["jump", "scene"]);

const spec = computed(() => panelsFor(props.storyId));
const tab = ref(null);
const card = computed(() => spec.value?.left?.card({ chapter: props.chapter, beat: props.beat, tab: tab.value }) ?? null);

// 오른쪽 행: 장에 맞는 행이 자동으로 열리고, 사용자가 연 행은 열린 채, 닫은 행은 그 장 동안 닫힌 채
const rows = computed(() => spec.value?.right?.rows ?? []);
const auto = computed(() => spec.value?.right?.auto?.[props.chapter?.id] ?? null);
const opened = ref(new Set());
const closed = ref(new Set());
const isOpen = id => opened.value.has(id) || (id === auto.value && !closed.value.has(id));
function toggle(id) {
  const o = new Set(opened.value), c = new Set(closed.value);
  if (isOpen(id)) { o.delete(id); c.add(id); } else { o.add(id); c.delete(id); }
  opened.value = o; closed.value = c;
}
watch(() => props.chapter?.id, () => { closed.value = new Set(); tab.value = null; });
watch(() => props.storyId, () => { opened.value = new Set(); closed.value = new Set(); tab.value = null; });

const FORCES = [
  { name: "중력", text: "가장 약하지만 끝없이 멀리 미쳐, 별과 은하를 묶습니다." },
  { name: "전자기력", text: "빛과 화학, 원자의 모양을 정합니다." },
  { name: "강한 핵력", text: "양성자와 중성자를 원자핵으로 묶습니다." },
  { name: "약한 핵력", text: "방사성 붕괴와 별 속 핵융합의 첫 단계를 맡습니다." },
];
const LOCAL = [
  { name: "대마젤란은하", d: "16만 광년" }, { name: "소마젤란은하", d: "20만 광년" },
  { name: "안드로메다 은하", d: "250만 광년" }, { name: "삼각형자리 은하", d: "300만 광년" },
];
const BH = [
  { name: "궁수자리 A* (우리은하)", m: 4.3e6, text: "430만" },
  { name: "3C 273 (퀘이사)", m: 8.9e8, text: "9억" },
  { name: "M87* (거대 타원은하)", m: 6.5e9, text: "65억" },
];
const bhW = m => 8 + (Math.log10(m) - 6) / (10 - 6) * 92;
const EARTH = [
  ["45.4억 년 전", "지구가 다 자람"], ["45억 년 전", "거대 충돌로 달이 생김"], ["44억 년 전", "가장 오래된 광물 · 이미 바다가 있었다는 흔적"],
  ["약 38억 년 전", "생명의 흔적"], ["약 24억 년 전", "광합성으로 대기에 산소가 쌓임"], ["약 5.4억 년 전", "캄브리아기 · 동물이 폭발적으로 늘어남"],
  ["6600만 년 전", "소행성 충돌 · 공룡 멸종"], ["약 30만 년 전", "현생 인류"],
];
const CATALOG = [
  { name: "시리우스 B", text: "8.6광년 · 밤하늘에서 가장 밝은 별의 짝인 백색왜성" },
  { name: "게 성운 펄서", text: "1054년 동아시아 기록에 남은 초신성의 잔해" },
  { name: "백조자리 X-1", text: "1964년 발견 · 처음 블랙홀로 널리 받아들여진 천체" },
  { name: "GW170817", text: "1억 3천만 광년 · 중력파와 빛으로 함께 본 첫 중성자별 충돌" },
  { name: "궁수자리 A*", text: "2만 6천 광년 · 우리은하 중심의 초대질량 블랙홀" },
];
const END_ERAS = [
  { id: "prim", name: "원시의 시대", t: "~ 10⁵년", chapters: [] },
  { id: "stellar", name: "별의 시대", t: "10⁶ ~ 10¹⁴년 · 지금", chapters: ["now", "lastStars"] },
  { id: "degenerate", name: "축퇴의 시대", t: "10¹⁵ ~ 10³⁹년", chapters: ["darkEra"] },
  { id: "bh", name: "블랙홀의 시대", t: "10⁴⁰ ~ 10¹⁰⁰년", chapters: ["darkEra"] },
  { id: "dark", name: "암흑의 시대", t: "10¹⁰⁰년 ~", chapters: ["heatDeath"] },
];
// 먼 미래 연표(양성자가 붕괴하지 않는다는 가정)
const FAR_ERAS = [
  { id: "bd", name: "흑색왜성", t: "약 10¹⁵년", chapters: ["far-blackDwarf"] },
  { id: "hw", name: "별 질량 블랙홀의 증발", t: "약 10⁶⁴ ~ 10⁷⁰년", chapters: ["far-hawking"] },
  { id: "sn", name: "흑색왜성 초신성", t: "약 10¹¹⁰⁰년 ~", chapters: ["far-blackDwarfSN"] },
  { id: "fe", name: "철 별", t: "약 10¹⁵⁰⁰년", chapters: ["far-ironStar", "far-limit"] },
  { id: "col", name: "철 별·중성자별의 붕괴", t: "10의 10⁷⁶제곱 년 무렵", chapters: ["far-collapse"] },
];
</script>

<template>
  <div v-if="spec" class="gsp">
    <template v-if="side === 'left'">
      <GenesisIdCard v-if="card" :card="card" @tab="t => tab = t" />
    </template>

    <div v-else class="gsp-rows">
      <GenesisRow v-for="r in rows" :key="r.id" :label="r.label" :value="r.value ?? ''" :open="isOpen(r.id)" @toggle="toggle(r.id)">
        <ol v-if="r.id === 'eras'" class="gsp-list gsp-click">
          <li v-for="c in chapters" :key="c.id" :class="{ on: c.id === chapter?.id }">
            <button type="button" @click="emit('jump', c.index)"><b>{{ c.title }}</b><small>{{ c.beats[0]?.when }}</small></button>
          </li>
        </ol>
        <ul v-else-if="r.id === 'forces'" class="gsp-list">
          <li v-for="f in FORCES" :key="f.name"><b>{{ f.name }}</b><small>{{ f.text }}</small></li>
          <li class="gsp-note">아주 이른 우주에서는 이 힘들이 하나였다가 식으면서 차례로 갈라졌다고 봅니다.</li>
        </ul>
        <GenesisCosmos v-else-if="r.id === 'cmb'" mode="cmb" />
        <GenesisCosmos v-else-if="r.id === 'nucleo'" mode="nucleo" />

        <template v-else-if="r.id === 'hubble'">
          <svg viewBox="0 0 240 70" class="gsp-svg" aria-hidden="true">
            <ellipse cx="25" cy="28" rx="16" ry="16" class="g-e" /><ellipse cx="65" cy="28" rx="18" ry="10" class="g-e" />
            <ellipse cx="110" cy="28" rx="20" ry="6" class="g-s0" /><circle cx="110" cy="28" r="4" class="g-core" />
            <g transform="translate(160 28)"><path d="M0 0 C8 -14 22 -8 20 4 M0 0 C-8 14 -22 8 -20 -4" class="g-arm" /><circle r="4" class="g-core" /></g>
            <g transform="translate(212 28)"><path d="M-8 0 H8 M8 0 C14 -12 24 -6 22 6 M-8 0 C-14 12 -24 6 -22 -6" class="g-arm" /><circle r="3.5" class="g-core" /></g>
            <text x="45" y="62" text-anchor="middle">타원</text><text x="110" y="62" text-anchor="middle">렌즈형</text>
            <text x="160" y="62" text-anchor="middle">나선</text><text x="212" y="62" text-anchor="middle">막대나선</text>
          </svg>
          <p class="gsp-note">허블이 1926년에 나눈 분류입니다. 나선은하에서는 새 별이 계속 태어나고, 타원은하는 대개 늙은 별만 남은 은하로, 은하끼리 합쳐져 생긴 경우가 많습니다. 우리은하는 막대나선입니다.</p>
        </template>
        <GenesisRotationCurve v-else-if="r.id === 'rotation'" />
        <ul v-else-if="r.id === 'local'" class="gsp-list">
          <li v-for="g in LOCAL" :key="g.name"><b>{{ g.name }}</b><small>{{ g.d }}</small></li>
          <li class="gsp-note">우리은하·안드로메다를 포함한 80여 개 은하가 '국부 은하군'을 이룹니다. 그중 맨눈으로 보이는 것은 세네 개뿐입니다.</li>
        </ul>
        <template v-else-if="r.id === 'bhRelation'">
          <ul class="gsp-bars">
            <li v-for="b in BH" :key="b.name"><span>{{ b.name }}</span><span class="gsp-track"><b :style="{ width: `${bhW(b.m)}%` }" /></span><em>태양의 {{ b.text }} 배</em></li>
          </ul>
          <p class="gsp-note">큰 은하일수록 중심 블랙홀도 큽니다. 블랙홀 질량은 은하 중심부 별 질량의 대략 1000분의 1 수준으로, 둘이 함께 자랐다는 단서로 봅니다. (막대는 로그 눈금)</p>
        </template>

        <table v-else-if="r.id === 'planetTable'" class="gsp-table">
          <thead><tr><th>행성</th><th>거리</th><th>지름</th><th>재료</th></tr></thead>
          <tbody>
            <tr v-for="p in PLANET_TABS" :key="p.id"><td><i :style="{ background: p.c }" />{{ p.label }}</td><td>{{ p.fields[0][1] }}</td><td>{{ p.fields[1][1].replace('지구의 ', '×').replace('배', '') }}</td><td>{{ p.fields[2][1].split(' ')[0] }}</td></tr>
          </tbody>
        </table>
        <GenesisSolar v-else-if="r.id === 'materials'" mode="snowline" />
        <ol v-else-if="r.id === 'earthTimeline'" class="gsp-list">
          <li v-for="[t, e] in EARTH" :key="t"><b>{{ t }}</b><small>{{ e }}</small></li>
        </ol>
        <GenesisSolar v-else-if="r.id === 'moonDistance'" mode="moon" />

        <GenesisDestiny v-else-if="r.id === 'destiny'" compact :mass="chapter?.id === 'blackhole' ? 40 : chapter?.id === 'whiteDwarf' ? 1 : 15" />
        <ul v-else-if="r.id === 'catalog'" class="gsp-list">
          <li v-for="c in CATALOG" :key="c.name"><b>{{ c.name }}</b><small>{{ c.text }}</small></li>
        </ul>

        <GenesisDarkEnergy v-else-if="r.id === 'darkEnergy'" @scene="s => emit('scene', s)" />
        <ol v-else-if="r.id === 'farEras'" class="gsp-list">
          <li v-for="e in FAR_ERAS" :key="e.id" :class="{ on: e.chapters.includes(chapter?.id) }"><b>{{ e.name }}</b><small>{{ e.t }}</small></li>
          <li class="gsp-note">다이슨(1979)과 캐플런(2020)의 계산을 따랐습니다. 양성자가 붕괴한다면(아직 관측된 적 없음) 철 별이 되기 훨씬 전에 모든 물질이 흩어집니다.</li>
        </ol>
        <ol v-else-if="r.id === 'endEras'" class="gsp-list">
          <li v-for="e in END_ERAS" :key="e.id" :class="{ on: e.chapters.includes(chapter?.id) }"><b>{{ e.name }}</b><small>{{ e.t }}</small></li>
          <li class="gsp-note">애덤스와 로플린(1997)의 구분입니다. 축퇴의 시대가 끝나는 때는 양성자가 붕괴한다고 가정한 값이며, 양성자 붕괴는 아직 관측된 적이 없습니다.</li>
        </ol>
      </GenesisRow>
    </div>
  </div>
</template>

<style scoped>
.gsp-rows { display: grid; }
.gsp-list { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.gsp-list li { display: grid; gap: 1px; font-size: 12px; }
.gsp-list b { font-weight: 500; color: #e4e6ec; }
.gsp-list small { font-size: 11px; color: #8d949f; word-break: keep-all; }
.gsp-list li.on b { color: #fd7e14; }
.gsp-click button { display: grid; gap: 1px; width: 100%; padding: 4px 6px; border: 0; border-radius: 6px; background: none; text-align: left; cursor: pointer; }
.gsp-click button:hover { background: #ffffff0a; }
.gsp-note { margin: 0; font-size: 11.5px !important; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.gsp-svg { width: 100%; height: 76px; }
.gsp-svg text { font-size: 10px; fill: #9ba2ad; }
.g-e { fill: #ffd28a33; stroke: #ffd28a88; }
.g-s0 { fill: #ffd28a22; stroke: #ffd28a66; }
.g-core { fill: #ffe2a8; }
.g-arm { fill: none; stroke: #9fc4ff; stroke-width: 2; stroke-linecap: round; }
.gsp-bars { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.gsp-bars li { display: grid; gap: 2px; font-size: 11.5px; color: #c1c6cf; }
.gsp-bars em { font-style: normal; font-size: 10.5px; color: #8d949f; }
.gsp-track { position: relative; height: 7px; border-radius: 4px; background: #ffffff10; }
.gsp-track b { position: absolute; inset: 0 auto 0 0; border-radius: 4px; background: #ff9e5a; }
.gsp-table { width: 100%; border-collapse: collapse; font-size: 11px; color: #c1c6cf; }
.gsp-table th { font-weight: 500; color: #8d949f; text-align: left; padding: 2px 4px; }
.gsp-table td { padding: 3px 4px; border-top: 1px solid #ffffff0d; white-space: nowrap; }
.gsp-table td i { display: inline-block; width: 7px; height: 7px; margin-right: 5px; border-radius: 50%; }
</style>
