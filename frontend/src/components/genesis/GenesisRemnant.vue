<script setup>
// '별의 잔해' 카드. 모드마다 비교 막대(대개 로그 눈금) 하나 + 짧은 덧말.
import { computed } from "vue";

const props = defineProps({ mode: { type: String, default: "size" } });

// 로그 막대 표: 값이 열 자리씩 차이 나므로 길이는 log10 값으로 잡는다
const LOG = {
  size: {
    title: "크기 (지름, 로그 눈금)",
    rows: [
      { label: "태양", v: 1.39e6, text: "139만 km", c: "#ffd27a" },
      { label: "백색왜성", v: 1.27e4, text: "약 1만 km · 지구만 함", c: "#e8eeff" },
      { label: "중성자별", v: 20, text: "약 20 km · 도시 하나", c: "#9fc4ff" },
    ],
    note: "셋 다 태양과 비슷한 질량입니다. 같은 무게를 백 배, 다시 수백 배 작은 공에 눌러 담은 셈입니다.",
  },
  density: {
    title: "찻숟가락 하나의 무게 (로그 눈금)",
    rows: [
      { label: "물", v: 5e-6, text: "5 g", c: "#7fb8ff" },
      { label: "백색왜성", v: 5, text: "약 5톤 · 코끼리 한 마리", c: "#e8eeff" },
      { label: "중성자별", v: 2.5e9, text: "약 수십억 톤 · 산 하나", c: "#9fc4ff" },
    ],
    note: "중성자별의 밀도는 원자핵과 맞먹습니다. 원자 사이의 빈틈이 모두 사라진 물질입니다.",
  },
  spin: {
    title: "1초에 몇 바퀴 도는가 (로그 눈금)",
    rows: [
      { label: "태양", v: 1 / (25 * 86400), text: "25일에 한 바퀴", c: "#ffd27a" },
      { label: "지구", v: 1 / 86400, text: "하루에 한 바퀴", c: "#5b8fd6" },
      { label: "게 성운 펄서", v: 30, text: "1초에 30바퀴", c: "#9fc4ff" },
      { label: "가장 빠른 펄서", v: 716, text: "1초에 716바퀴", c: "#c9e0ff" },
    ],
    note: "피겨 선수가 팔을 오므리면 빨라지듯, 별의 핵이 수만 분의 일로 줄어들며 회전이 폭발적으로 빨라집니다.",
  },
  field: {
    title: "자기장 세기 (가우스, 로그 눈금)",
    rows: [
      { label: "지구", v: 0.5, text: "0.5 G", c: "#5b8fd6" },
      { label: "냉장고 자석", v: 100, text: "약 100 G", c: "#b9c0cc" },
      { label: "병원 MRI", v: 3e4, text: "약 3만 G", c: "#d7dbe2" },
      { label: "보통 중성자별", v: 1e12, text: "약 1조 G", c: "#9fc4ff" },
      { label: "마그네타", v: 1e15, text: "약 1000조 G", c: "#c9a4ff" },
    ],
    note: "마그네타 가까이에서는 원자의 모양마저 길쭉하게 찌그러집니다. 지금까지 우리은하에서 서른 개 남짓 찾았습니다.",
  },
  horizon: {
    title: "사건의 지평선 반지름 (로그 눈금)",
    rows: [
      { label: "지구만 한 질량", v: 9e-6, text: "약 9 mm · 구슬", c: "#5b8fd6" },
      { label: "태양만 한 질량", v: 3, text: "약 3 km", c: "#ffd27a" },
      { label: "별이 남긴 블랙홀", v: 30, text: "태양 10배 · 약 30 km", c: "#ff9e5a" },
      { label: "M87 중심", v: 1.9e10, text: "태양 65억 배 · 태양계보다 큼", c: "#ff6a3a" },
    ],
    note: "지평선의 크기는 질량에 정비례합니다. 2019년 사건의 지평선 망원경이 M87 중심 블랙홀의 그림자를 처음 찍었습니다.",
  },
};

const MASS_BANDS = [
  { label: "백색왜성", from: 0, to: 1.4, c: "#e8eeff" },
  { label: "중성자별", from: 1.4, to: 2.3, c: "#9fc4ff" },
  { label: "블랙홀", from: 2.3, to: 3.5, c: "#ff9e5a" },
];

const EVENTS = [
  { year: "1967", text: "조슬린 벨이 첫 펄서를 발견" },
  { year: "2015", text: "두 블랙홀의 합병에서 첫 중력파 검출" },
  { year: "2017", text: "두 중성자별의 충돌을 중력파와 빛으로 함께 관측" },
];

const GOLD = [
  { sym: "Au", name: "금" }, { sym: "Pt", name: "백금" }, { sym: "U", name: "우라늄" }, { sym: "Eu", name: "유로퓸" },
];

const log = computed(() => LOG[props.mode] ?? null);
const bars = computed(() => {
  if (!log.value) return [];
  const ls = log.value.rows.map(r => Math.log10(r.v));
  const lo = Math.min(...ls) - 0.6;
  const hi = Math.max(...ls);
  return log.value.rows.map((r, i) => ({ ...r, w: 6 + (ls[i] - lo) / (hi - lo) * 94 }));
});
const title = computed(() => log.value?.title ?? { limit: "남은 질량이 정하는 잔해", waves: "잔해를 '들은' 순간들", gold: "충돌이 만든 원소" }[props.mode] ?? "");
</script>

<template>
  <div class="rm">
    <p class="rm-title">{{ title }}</p>

    <template v-if="log">
      <ul class="rm-bars">
        <li v-for="b in bars" :key="b.label">
          <span class="rm-label">{{ b.label }}</span>
          <span class="rm-track"><b :style="{ width: `${b.w}%`, background: b.c }" /></span>
          <span class="rm-val">{{ b.text }}</span>
        </li>
      </ul>
      <p class="rm-note">{{ log.note }}</p>
    </template>

    <template v-else-if="mode === 'limit'">
      <div class="rm-mass">
        <b v-for="m in MASS_BANDS" :key="m.label" :style="{ left: `${m.from / 3.5 * 100}%`, width: `${(m.to - m.from) / 3.5 * 100}%`, background: `${m.c}33`, color: m.c }">{{ m.label }}</b>
        <i style="left: 40%"><em>1.4</em></i>
        <i style="left: 65.7%"><em>약 2.3</em></i>
      </div>
      <div class="rm-scale"><span>0</span><span>남은 핵의 질량 (태양 = 1)</span><span>3.5</span></div>
      <p class="rm-note">1.4는 찬드라세카르 한계, 약 2.3은 중성자별이 버틸 수 있는 상한입니다. 정확한 상한은 아직 연구 중입니다.</p>
    </template>

    <template v-else-if="mode === 'waves'">
      <ol class="rm-events">
        <li v-for="e in EVENTS" :key="e.year"><b>{{ e.year }}</b><span>{{ e.text }}</span></li>
      </ol>
      <p class="rm-note">중력파는 지구에 닿을 때 4 km 길이를 양성자 지름의 수천 분의 일만큼 늘였다 줄입니다. LIGO는 그 떨림을 잡아냈습니다.</p>
    </template>

    <template v-else-if="mode === 'gold'">
      <div class="rm-gold">
        <span v-for="g in GOLD" :key="g.sym"><b>{{ g.sym }}</b>{{ g.name }}</span>
      </div>
      <p class="rm-note">철보다 무거운 원소의 절반쯤은 중성자가 빠르게 붙는 과정(r-과정)에서 생깁니다. 2017년 킬로노바의 빛에서 그 흔적이 확인되었습니다. 다른 경로가 얼마나 보탰는지는 아직 논쟁 중입니다.</p>
    </template>
  </div>
</template>

<style scoped>
.rm { display: grid; gap: 10px; }
.rm-title { margin: 0; font-size: 12.5px; color: #d7d9e2; }
.rm-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.rm-bars { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.rm-bars li { display: grid; grid-template-columns: 1fr; gap: 3px; }
.rm-label { font-size: 12px; color: #c1c6cf; }
.rm-track { position: relative; height: 8px; border-radius: 4px; background: #ffffff10; }
.rm-track b { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; }
.rm-val { font-size: 10.5px; color: #8d949f; }
.rm-mass { position: relative; height: 26px; margin: 6px 8px 0; border-radius: 6px; background: #ffffff08; }
.rm-mass b { position: absolute; top: 0; bottom: 0; display: grid; place-items: center; font-size: 10.5px; font-weight: 600; white-space: nowrap; overflow: hidden; }
.rm-mass i { position: absolute; top: -4px; bottom: -4px; border-left: 1px dashed #ffffff80; }
.rm-mass em { position: absolute; bottom: -16px; left: -8px; font-style: normal; font-size: 10.5px; color: #c1c6cf; white-space: nowrap; }
.rm-scale { display: flex; justify-content: space-between; margin: 10px 8px 0; font-size: 10.5px; color: #8d949f; }
.rm-events { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.rm-events li { display: grid; grid-template-columns: 40px 1fr; gap: 8px; font-size: 12px; color: #c1c6cf; }
.rm-events b { color: #fd7e14; font-weight: 600; }
.rm-gold { display: flex; gap: 8px; flex-wrap: wrap; }
.rm-gold span { display: grid; justify-items: center; gap: 2px; min-width: 48px; padding: 6px 8px; border: 1px solid #ffc04a66; border-radius: 8px; background: #ffc04a14; font-size: 10.5px; color: #c1c6cf; }
.rm-gold b { font-size: 16px; color: #ffc04a; }
</style>
