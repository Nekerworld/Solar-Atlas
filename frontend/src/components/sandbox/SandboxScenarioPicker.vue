<script setup>
import { computed, ref } from "vue";
import { createCloud } from "../../scene/sandbox/clouds";
import SandboxDialog from "./SandboxDialog.vue";
const props = defineProps({ presets: Object, guides: Object, active: String });
defineEmits(["close", "select"]);
const category = ref("");
const categories = computed(() => [...new Set(Object.values(props.guides).map(guide => guide.category))]);
// 은하·고리·소행성대의 입자를 조금만 뽑아 미리보기에 찍는다
function cloudDots(body, frame) {
  const count = 160;
  const { position } = createCloud(body.cloud, body, count);
  return Array.from({ length: count }, (_, i) => ({
    x: 72 + (body.position[0] + position[i * 4]) / frame * 64,
    y: 28 - (body.position[2] + position[i * 4 + 2] + (body.position[1] + position[i * 4 + 1]) * 0.45) / frame * 22,
    radius: 0.6, color: body.cloud.color ?? body.color,
  }));
}
const cards = computed(() => Object.entries(props.presets).filter(([id]) =>
  id !== "empty" && (!category.value || props.guides[id]?.category === category.value)).map(([id, preset]) => ({
    id, label: preset.label, guide: props.guides[id],
    dots: preset.create().slice(0, 36).flatMap(body => [...(body.cloud ? cloudDots(body, preset.frame) : []), {
      x: 72 + body.position[0] / preset.frame * 64,
      y: 28 - (body.position[2] + body.position[1] * 0.45) / preset.frame * 22,
      radius: body.kind === "star" ? 4 : 2,
      color: body.color,
    }]),
  })));
</script>

<template>
  <SandboxDialog label="실험 고르기" @close="$emit('close')">
    <h2>실험 고르기</h2>
    <button type="button" class="scenario-empty" @click="$emit('select', 'empty')">＋ 빈 장면</button>
    <div class="scenario-filters" role="group" aria-label="실험 분류">
      <button type="button" :aria-pressed="!category" @click="category = ''">전체</button>
      <button v-for="item in categories" :key="item" type="button" :aria-pressed="category === item" @click="category = item">{{ item }}</button>
    </div>
    <div class="scenario-grid">
      <button v-for="card in cards" :key="card.id" type="button" :aria-pressed="active === card.id" @click="$emit('select', card.id)">
        <svg viewBox="0 0 144 56" aria-hidden="true">
          <path d="M0 28h144M72 0v56" stroke="#455068" opacity=".4"/>
          <circle v-for="(dot, i) in card.dots" :key="i" :cx="dot.x" :cy="dot.y" :r="dot.radius" :fill="dot.color"/>
        </svg>
        <strong>{{ card.label }}</strong>
        <span>{{ card.guide?.question }}</span>
      </button>
    </div>
  </SandboxDialog>
</template>

<style scoped>
.scenario-empty, .scenario-grid button, .scenario-filters button { border: 1px solid #47516a; background: #172033; color: #eaf0fd; border-radius: 9px; cursor: pointer; padding: 7px; }
.scenario-empty { width: 100%; padding: 14px; border-color: #cb895b; }
.scenario-grid button[aria-pressed="true"], .scenario-filters button[aria-pressed="true"] { border-color: #ffa864; color: #ffd8b6; }
.scenario-filters { display: flex; flex-wrap: wrap; gap: 4px; margin: 10px 0; }
.scenario-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px; }
.scenario-grid button { display: grid; text-align: left; gap: 4px; }
.scenario-grid svg { width: 100%; background: #0c1423; border-radius: 5px; }
.scenario-grid span { font-size: 12px; }
</style>
