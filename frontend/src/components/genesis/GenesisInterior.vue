<script setup>
import { computed } from "vue";
import { REACTIONS, SUPPORT } from "../../utils/stellarInterior";
import GenesisTerm from "./GenesisTerm.vue";

// 오른쪽 "내부" 줄의 본문: 중력을 버티는 힘, 지금의 핵융합, 단면 무늬 범례.
const props = defineProps({
  interior: { type: Object, required: true },
  stageName: { type: String, default: "" },
});

const reactions = computed(() => props.interior.reactions.map(k => REACTIONS[k]).filter(r => r?.formula));
const support = computed(() => SUPPORT[props.interior.support]);
const supportTerm = computed(() => ({ electron: "전자 축퇴압", neutron: "중성자 축퇴압" })[props.interior.support] ?? null);
const special = computed(() => props.interior.cloud || props.interior.collapse || props.interior.horizon);
</script>

<template>
  <section class="gx-interior" aria-label="별 내부 설명">
    <div v-if="interior.cloud" class="gi-special">
      <p><strong>아직 별이 아닙니다.</strong> 수소 분자 약 74%, 헬륨 25%, 나머지 1%가 먼지와 무거운 원소인 차가운 구름입니다.</p>
      <p>중심이 조밀해지며 중력이 기체 압력을 이기는 곳부터 무너집니다.</p>
    </div>
    <div v-else-if="interior.collapse" class="gi-special">
      <p><strong>철 핵이 0.1초 만에 붕괴합니다.</strong> 지구만 한 철 핵이 반경 수십 km로 짓눌리며 전자가 양성자에 흡수되어 중성자와 <GenesisTerm term="중성미자" />가 됩니다.</p>
      <p>더 줄어들지 않는 중성자 핵에서 바깥층이 튕겨 나가고, 쏟아진 중성미자가 충격파에 힘을 실어 별을 날려버립니다.</p>
    </div>
    <div v-else-if="interior.horizon" class="gi-special">
      <p><strong>안을 볼 수 없습니다.</strong> <GenesisTerm term="사건의 지평선" /> 안쪽에서는 빛도 나오지 못해 내부 구조를 관측할 방법이 없습니다.</p>
      <p>일반상대성이론은 중심에 특이점을 예측하지만, 양자중력 이론 없이는 실제로 무엇이 있는지 알 수 없습니다.</p>
    </div>

    <template v-else>
      <div class="gi-box">
        <span class="gi-k">중력을 버티는 힘</span>
        <strong><GenesisTerm v-if="supportTerm" :term="supportTerm" :label="support.name" /><template v-else>{{ support.name }}</template></strong>
        <small v-if="interior.supportWhere"> · {{ interior.supportWhere }}</small>
        <p>{{ support.note }}</p>
      </div>
    </template>
    <div v-if="!special" class="gi-box">
      <span class="gi-k">지금 일어나는 <GenesisTerm term="핵융합" /></span>
      <p v-if="interior.ironCore" class="gi-iron">중심의 <GenesisTerm term="철" />은 융합해도 에너지가 나오지 않습니다. 철 핵이 자라 1.4 M☉를 넘는 순간 붕괴합니다.</p>
      <p v-else-if="!reactions.length" class="gi-none">핵융합 없음</p>
      <div v-for="r in reactions" :key="r.name" class="gi-reaction">
        <strong>{{ r.name }}</strong>
        <code>{{ r.formula }}</code>
        <small>{{ r.note }}</small>
      </div>
    </div>
    <ul v-if="!special" class="gi-kinds" aria-label="무늬 범례">
      <li><i class="k-burn"></i>핵융합</li><li><i class="k-conv"></i>대류</li><li><i class="k-rad"></i>복사</li><li><i class="k-deg"></i>축퇴</li>
      <li><i class="k-g"></i>중력</li><li><i class="k-p"></i>압력</li>
    </ul>
  </section>
</template>

<style scoped>
.gx-interior { display: grid; gap: 12px; }
.gi-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.gi-eyebrow { font-size: 10px; letter-spacing: .2em; color: #fd9b4b; }
.gi-scale { font-size: 10px; color: #7d8592; }
.gi-kinds { display: flex; padding-top: 8px; border-top: 1px solid #ffffff0a; flex-wrap: wrap; gap: 3px 10px; margin: 0; padding: 0; list-style: none; font-size: 10.5px; color: #a3a9b8; }
.gi-kinds i { display: inline-block; width: 10px; height: 10px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
.k-burn { background: #ffd59a; box-shadow: 0 0 5px #ffb066; }
.k-conv { background: radial-gradient(circle at 40% 40%, #fff6 0 30%, #6fb6ff 32%); }
.k-rad { background: repeating-linear-gradient(90deg, #6fb6ff 0 2px, #4b7fb8 2px 4px); }
.k-deg { background: radial-gradient(circle, #fff 0 1px, transparent 1.5px) 0 0 / 4px 4px, #8a6cc4; }
.gi-kinds .k-g, .gi-kinds .k-p { height: 3px; vertical-align: 2px; }
.k-g { background: #8fd2ff; }
.k-p { background: #fff4c8; }
.gi-special { padding: 12px; border-radius: 12px; background: #ffffff06; border: 1px solid #ffffff10; font-size: 12.5px; line-height: 1.65; color: #c1c6cf; }
.gi-special p { margin: 0 0 8px; }
.gi-special strong { color: #ffc38f; font-weight: 600; }
.gi-box { font-size: 12px; }
.gi-k { display: block; margin-bottom: 4px; font-size: 10.5px; color: #8d949f; }
.gi-k em { font-style: normal; color: #fff3c4; }
.gi-box strong { color: #ffc38f; font-weight: 600; }
.gi-box small { color: #8d949f; }
.gi-box p { margin: 4px 0 0; color: #a3a9b8; font-size: 11.5px; line-height: 1.55; }
.gi-energy p { color: #c1c6cf; }
.gi-energy .gi-hook { color: #ffe3a8; }
.gi-bar { display: flex; height: 12px; border-radius: 6px; overflow: hidden; gap: 1px; background: #ffffff10; }
.gi-bar i { display: block; min-width: 2px; transition: flex-grow 300ms ease; }
.gi-legend-list { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 6px 0 0; padding: 0; list-style: none; font-size: 10.5px; color: #a3a9b8; font-variant-numeric: tabular-nums; }
.gi-legend-list i { display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 2px; }
.gi-reaction { display: grid; gap: 2px; margin-top: 4px; }
.gi-reaction strong { color: #e4e6ea; font-weight: 500; }
.gi-reaction code { font-family: inherit; color: #ffd59a; font-size: 12.5px; }
.gi-reaction small, .gi-none { color: #8d949f; font-size: 11px; margin: 0; }
.gi-box .gi-iron { margin: 2px 0 6px; color: #ffb475; }
</style>
