<script setup>
import { computed } from "vue";
import { BINARY_SCENARIOS } from "../../data/genesis/binaries";
import { formatQuantity } from "../../utils/stellarTrack";

// 쌍성 진화 시나리오 카드: 시나리오 고르기, 단계 넘기기, 두 별의 상태.
const props = defineProps({
  scenarioId: { type: String, required: true },
  step: { type: Number, required: true },
  frame: { type: Object, default: null },
});
const emit = defineEmits(["select", "step", "close"]);
const scenario = computed(() => BINARY_SCENARIOS.find(s => s.id === props.scenarioId));
const sysId = computed(() => scenario.value.steps[props.step].sys);
const current = computed(() => scenario.value.steps[props.step]);
const NAMES = { main: "주계열", subgiant: "준거성", redGiant: "적색거성", agb: "AGB 거성", planetaryNebula: "행성상 성운 핵", whiteDwarf: "백색왜성", neutronStar: "중성자별", blackHole: "블랙홀" };
const pair = computed(() => ["a", "b"].map((k, i) => {
  const s = current.value[k];
  const hidden = (k === "a" && current.value.hideA) || (k === "b" && current.value.hideB);
  return { label: current.value.labels[i], hidden, text: hidden ? "사라짐" : `${NAMES[s.key] ?? s.key} · ${formatQuantity(s.m)} M☉` };
}));
</script>

<template>
  <section class="gx-binary" aria-label="쌍성 진화">
    <header>
      <div>
        <span class="gb-eyebrow">쌍성 진화 · 별의 절반 이상은 짝이 있다</span>
        <h2>{{ current.sysName }}</h2>
      </div>
      <button type="button" class="gb-close" aria-label="쌍성 보기 닫기" @click="emit('close')">×</button>
    </header>
    <div class="gb-chips" role="group" aria-label="시나리오">
      <button v-for="s in scenario.systems" :key="s.id" type="button" :aria-pressed="s.id === sysId" @click="emit('select', s.id)">{{ s.name.split(" — ")[0] }}</button>
    </div>
    <ol class="gb-steps">
      <li v-for="(s, i) in scenario.steps" :key="i" :class="{ 'gb-sys-start': i > 0 && s.sys !== scenario.steps[i - 1].sys }">
        <button type="button" :aria-current="i === step ? 'step' : undefined" :class="{ done: i < step }" @click="emit('step', i)">{{ i + 1 }}</button>
      </li>
    </ol>
    <h3>{{ current.title }}</h3>
    <ul class="gb-pair">
      <li v-for="(p, i) in pair" :key="i" :class="{ gone: p.hidden }"><b>{{ p.label }}</b>{{ p.text }}</li>
    </ul>
    <div class="gb-nav">
      <button type="button" :disabled="step === 0" @click="emit('step', step - 1)">‹ 이전</button>
      <button type="button" class="gb-next" :disabled="step === scenario.steps.length - 1" @click="emit('step', step + 1)">다음 ›</button>
    </div>
  </section>
</template>

<style scoped>
.gx-binary { display: grid; gap: 8px; }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.gb-eyebrow { font-size: 10px; letter-spacing: .16em; color: #fd9b4b; }
h2 { margin: 4px 0 0; color: #f0f1f4; font-size: 16px; font-weight: 500; }
h3 { margin: 2px 0 0; color: #ffc38f; font-size: 13.5px; font-weight: 500; }
.gb-close { flex: none; width: 28px; height: 28px; border: 1px solid #ffffff20; border-radius: 8px; background: #ffffff06; color: #c1c6cf; font-size: 18px; line-height: 1; cursor: pointer; }
.gb-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.gb-chips button { height: 26px; padding: 0 9px; border: 1px solid #ffffff12; border-radius: 8px; background: #ffffff05; color: #a3a9b8; font: inherit; font-size: 11.5px; cursor: pointer; }
.gb-steps li.gb-sys-start { margin-left: 8px; }
.gb-chips button[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.gb-steps { display: flex; gap: 6px; margin: 2px 0 0; padding: 0; list-style: none; }
.gb-steps button { width: 24px; height: 24px; border-radius: 50%; border: 1px solid #ffffff25; background: #ffffff06; color: #a3a9b8; font: inherit; font-size: 11px; cursor: pointer; }
.gb-steps button.done { color: #ffc38f; border-color: #fd7e1450; }
.gb-steps button[aria-current="step"] { color: #171a22; background: #ffc38f; border-color: #ffc38f; }
.gb-pair { display: grid; gap: 3px; margin: 0; padding: 0; list-style: none; font-size: 11.5px; color: #a3a9b8; }
.gb-pair b { display: inline-block; min-width: 84px; color: #e4e6ea; font-weight: 500; }
.gb-pair .gone { opacity: .5; text-decoration: line-through; }
.gb-nav { display: flex; justify-content: space-between; }
.gb-nav button { height: 28px; padding: 0 12px; border: 1px solid #ffffff18; border-radius: 8px; background: #ffffff06; color: #d7d9e2; font: inherit; font-size: 12px; cursor: pointer; }
.gb-nav button:disabled { opacity: .35; cursor: default; }
.gb-nav .gb-next { border-color: #fd7e1460; background: #fd7e1418; color: #ffc38f; }
</style>
