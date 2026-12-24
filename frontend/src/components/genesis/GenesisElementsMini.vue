<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ELEMENT_TABLE, ORIGINS, stageNucleosynthesis } from "../../data/genesis/nucleosynthesis";

// 사이드패널용 미니 주기율표: 지금 단계에서 만드는/내보내는 원소를 실시간으로 켠다. 칸을 누르면 상세 카드를 연다.
const props = defineProps({
  stageKey: { type: String, required: true },
  fraction: { type: Number, default: 0 },
  mass: { type: Number, default: 1 },
  compact: { type: Boolean, default: false },
  names: { type: Boolean, default: false }, // 칸을 호버하지 않아도 되게 원소 이름을 글로 적는다
});

const nuc = computed(() => stageNucleosynthesis(props.stageKey, props.fraction, props.mass));
const sets = computed(() => ({
  make: new Set(nuc.value.make), eject: new Set(nuc.value.eject), potential: new Set(nuc.value.potential ?? []),
}));
const signature = computed(() => [...sets.value.make, "|", ...sets.value.eject].join(","));

// 새로 켜진 칸은 잠깐 반짝인다
const fresh = ref(new Set());
let timer;
watch(signature, (now, was) => {
  if (!was) return;
  const before = new Set(was.split(",").filter(x => x !== "|"));
  const added = [...sets.value.make, ...sets.value.eject].filter(s => !before.has(s));
  if (!added.length) return;
  fresh.value = new Set(added);
  clearTimeout(timer);
  timer = setTimeout(() => { fresh.value = new Set(); }, 1400);
});
onBeforeUnmount(() => clearTimeout(timer));

const originText = e => `${e.name} · ${e.origins.map(o => ORIGINS[o]?.name ?? o).join(", ")}`;
function cls(e) {
  const eject = sets.value.eject.has(e.symbol);
  const make = sets.value.make.has(e.symbol);
  return {
    eject, make: make && !eject, potential: sets.value.potential.has(e.symbol),
    inherit: nuc.value.inherit && e.z > 2 && e.origins[0] !== "none",
    primordial: nuc.value.inherit && e.z <= 2,
    fresh: fresh.value.has(e.symbol),
  };
}
const nameList = computed(() => {
  const n = nuc.value;
  const pick = syms => syms.map(sym => ELEMENT_TABLE.find(e => e.symbol === sym)?.name).filter(Boolean);
  const out = pick(n.eject.length ? n.eject : n.make);
  return out.length > 9 ? `${out.slice(0, 9).join(", ")} 외 ${out.length - 9}종` : out.join(", ");
});
const summary = computed(() => {
  const n = nuc.value;
  if (n.inherit) return "재료: 빅뱅의 수소·헬륨 + 앞 세대 별들이 남긴 무거운 원소";
  if (n.eject.length) return `${n.make.length ? `${n.make.length}종을 만들고 ` : ""}${n.eject.length}종을 우주로 내보내는 중`;
  if (n.make.length) return `${n.make.length}종을 만드는 중 · 아직 우주로 내보내지 않음`;
  return n.potential?.length ? "스스로는 내보내지 않음 · 쌍성이라면 만들 수 있음(점선)" : "새로 만드는 원소 없음";
});
</script>

<template>
  <section class="gx-mini" :class="{ compact }" aria-label="원소의 기원: 이 단계에서 만드는 원소">
    <div class="gm-head">
      <span class="gm-title">원소의 기원</span>
    </div>
    <div class="gm-table" aria-hidden="true">
      <span v-for="e in ELEMENT_TABLE" :key="e.z" class="gm-cell" :class="cls(e)"
        :style="{ gridRow: e.row + (e.row >= 8 ? 1 : 0), gridColumn: e.col }" :title="originText(e)">{{ e.symbol }}</span>
    </div>
    <ul v-if="!compact" class="gm-legend">
      <li><i class="lg-make"></i>만드는 중</li>
      <li><i class="lg-eject"></i>내보내는 중</li>
      <li v-if="nuc.potential?.length"><i class="lg-pot"></i>쌍성이라면</li>
      <li v-if="nuc.inherit"><i class="lg-inh"></i>물려받음</li>
    </ul>
    <p v-if="names && nameList" class="gm-names"><b>{{ nuc.eject.length ? "우주로 내보내는 원소" : "만드는 원소" }}</b> {{ nameList }}</p>
    <p class="gm-summary" :title="summary">{{ summary }}</p>
  </section>
</template>

<style scoped>
.gx-mini { display: grid; gap: 6px; padding: 10px 10px 9px; border-radius: 14px; background: #ffffff05; border: 1px solid #ffffff0c; }
.compact { gap: 4px; padding: 0; border: 0; background: none; }
.compact .gm-names { margin: 0; font-size: 12.5px; line-height: 1.6; color: #e4e6ea; }
.gm-names b { display: block; font-size: 10.5px; font-weight: 500; color: #ffc38f; }
.gm-summary { overflow: hidden; font-size: 10px; color: #8d949f; text-overflow: ellipsis; white-space: nowrap; }
.compact .gm-cell { aspect-ratio: auto; height: 10px; font-size: 0; }
.gm-head { display: flex; justify-content: space-between; align-items: center; }
.gm-title { font-size: 11px; color: #bfc4cd; }
.gm-open { padding: 2px 8px; border: 1px solid #b58cff50; border-radius: 7px; background: #b58cff14; color: #dcc8ff; font: inherit; font-size: 10.5px; cursor: pointer; }
.gm-open:hover, .gm-open[aria-expanded="true"] { background: #b58cff2c; }
.gm-table { display: grid; grid-template-columns: repeat(18, minmax(0, 1fr)); grid-template-rows: repeat(7, auto) 3px repeat(2, auto); gap: 1px; }
.gm-cell { display: grid; place-items: center; aspect-ratio: 1; min-width: 0; padding: 0; border: 0; border-radius: 2px; background: #ffffff0a; color: #ffffff40; font: inherit; font-size: clamp(5.5px, 0.5vw, 7.5px); font-weight: 600; line-height: 1; cursor: help; overflow: hidden; transition: background 300ms ease, color 300ms ease; }
.gm-cell:hover { outline: 1px solid #fff; z-index: 1; }
.gm-cell.make { background: #ffd16670; color: #fff; }
.gm-cell.eject { background: #ff8a5c; color: #1a0f08; }
.gm-cell.potential { box-shadow: inset 0 0 0 1px #6fe0c8; color: #a8f0e0; }
.gm-cell.inherit { background: #b58cff40; color: #e6d8ff; }
.gm-cell.primordial { background: #7fb8ff70; color: #fff; }
.gm-cell.fresh { animation: gm-pop 1.4s ease-out; }
@keyframes gm-pop { 0% { box-shadow: 0 0 0 0 #fff; filter: brightness(2); } 30% { box-shadow: 0 0 6px 2px #ffd9a0; } 100% { box-shadow: none; filter: none; } }
@media (prefers-reduced-motion: reduce) { .gm-cell.fresh { animation: none; } }
.gm-legend { display: flex; flex-wrap: wrap; gap: 2px 10px; margin: 0; padding: 0; list-style: none; font-size: 10px; color: #a3a9b8; }
.gm-legend i { display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
.lg-make { background: #ffd16670; }
.lg-eject { background: #ff8a5c; }
.lg-pot { box-shadow: inset 0 0 0 1px #6fe0c8; }
.lg-inh { background: #b58cff55; }
.gm-names { margin: 0; font-size: 12.5px; line-height: 1.6; color: #e4e6ea; }
.gm-names b { display: block; font-size: 10.5px; font-weight: 500; color: #ffc38f; }
.gm-summary { margin: 0; font-size: 11px; line-height: 1.5; color: #c1c6cf; }
</style>
