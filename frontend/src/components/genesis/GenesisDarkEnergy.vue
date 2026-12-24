<script setup>
// 암흑 에너지 슬라이더: 세기를 바꾸면 우주의 결말이 바뀌고, 3D 장면도 그 결말을 보여 준다.
// 1 = 지금 관측된 세기(시간에 따라 변하지 않는 우주 상수). 아래로 가면 약해지고, 위로 가면 점점 세진다.
import { computed, onBeforeUnmount, ref } from "vue";

const emit = defineEmits(["scene"]);
const s = ref(1);
const touched = ref(false);
const clamp = v => Math.min(1, Math.max(0, v));

const END = computed(() => {
  if (s.value < 0.85) return { id: "crunch", mode: "crunch", p: 0.25 + 0.75 * clamp((0.85 - s.value) / 0.85) };
  if (s.value > 1.15) return { id: "rip", mode: "rip", p: 0.25 + 0.75 * clamp((s.value - 1.15) / 0.85) };
  return { id: "heat", mode: "expand", p: 0.5 };
});
const ENDS = [
  { id: "crunch", name: "빅 크런치", text: "팽창이 멈추고 다시 줄어듦", c: "#ffc04a" },
  { id: "heat", name: "열죽음", text: "끝없이 팽창하며 식음", c: "#8fb8ff" },
  { id: "rip", name: "빅 립", text: "큰 천체부터 차례로 찢어짐", c: "#ff7a6a" },
];

function onInput() {
  touched.value = true;
  emit("scene", { mode: END.value.mode, p: END.value.p });
}
function reset() {
  s.value = 1;
  touched.value = false;
  emit("scene", null);
}
onBeforeUnmount(() => { if (touched.value) emit("scene", null); });
</script>

<template>
  <div class="de">
    <label class="de-field">
      <span>암흑 에너지의 세기 <output>{{ s < 0.85 ? "점점 약해짐" : s > 1.15 ? "점점 강해짐" : "지금 그대로" }}</output></span>
      <input v-model.number="s" type="range" min="0" max="2" step="0.01" aria-label="암흑 에너지의 세기" @input="onInput">
      <span class="de-marks"><i>약해짐</i><i>지금 관측</i><i>강해짐</i></span>
    </label>
    <ul class="de-ends">
      <li v-for="e in ENDS" :key="e.id" :class="{ on: e.id === END.id }" :style="{ '--c': e.c }"><b>{{ e.name }}</b><small>{{ e.text }}</small></li>
    </ul>
    <p class="de-note">조절 막대를 움직이면 3D 장면이 해당 결말로 바뀝니다. 지금까지의 관측은 가운데에 가깝지만, 최근에는 암흑 에너지가 약해지고 있을 가능성도 제기되었습니다.</p>
    <button v-if="touched" type="button" class="de-reset" @click="reset">다큐멘터리 장면으로 돌아가기</button>
  </div>
</template>

<style scoped>
.de { display: grid; gap: 8px; }
.de-field { display: grid; gap: 6px; font-size: 12px; color: #c1c6cf; }
.de-field > span:first-child { display: flex; justify-content: space-between; }
.de-field output { color: #ffc38f; }
.de-field input { width: 100%; accent-color: #fd7e14; }
.de-marks { display: flex; justify-content: space-between; font-size: 10.5px; color: #8d949f; }
.de-marks i { font-style: normal; }
.de-ends { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin: 0; padding: 0; list-style: none; }
.de-ends li { display: grid; gap: 2px; padding: 6px; border: 1px solid #ffffff14; border-radius: 6px; opacity: .45; transition: opacity .25s; }
.de-ends li.on { opacity: 1; border-color: #ffffff30; background: #ffffff0d; }
.de-ends b { font-size: 11.5px; color: var(--c); }
.de-ends small { font-size: 10px; line-height: 1.35; color: #a3a9b8; word-break: keep-all; }
.de-note { margin: 0; font-size: 11.5px; line-height: 1.55; color: #8d949f; word-break: keep-all; }
.de-reset { justify-self: start; height: 26px; padding: 0 10px; border: 1px solid #ffffff30; border-radius: 8px; background: none; color: #e4e6ec; font-size: 11.5px; cursor: pointer; }
.de-reset:hover { border-color: #fd7e14; }
</style>
