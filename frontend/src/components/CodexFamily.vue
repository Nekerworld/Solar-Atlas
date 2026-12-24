<script setup>
import { computed, ref, watch } from "vue";
import { figureTint } from "../data/codexFigure";

// 천체가 거느린 위성(또는 태양을 도는 천체)을 실제 크기 비율로 큰 것부터 한 줄에 놓는다. 나머지는 눌러야 펼친다.
const props = defineProps({ title: String, entries: { type: Array, required: true } });
defineEmits(["open"]);
const COUNT = 9;
const open = ref(false);
watch(() => props.entries, () => { open.value = false; });
const sorted = computed(() => props.entries.map(entry => ({ entry, km: entry.record.physicalRadiusKm ?? entry.record.radius ?? 0 })).sort((a, b) => b.km - a.km));
const top = computed(() => {
  const largest = sorted.value[0]?.km || 1;
  return sorted.value.slice(0, COUNT).map(({ entry, km }) => {
    const size = Math.max(3, 76 * km / largest);
    return { entry, style: { width: `${size}px`, height: `${size}px`, "--ball": figureTint(entry) } };
  });
});
const rest = computed(() => sorted.value.slice(COUNT).map(({ entry }) => entry));
</script>

<template>
  <section class="family">
    <h4>{{ title }} <small>{{ entries.length }}개 · 큰 것부터 실제 비율</small></h4>
    <ul class="strip">
      <li v-for="item in top" :key="item.entry.key">
        <button type="button" @click="$emit('open', item.entry)"><i :style="item.style" /><span>{{ item.entry.title }}</span></button>
      </li>
    </ul>
    <template v-if="rest.length">
      <button type="button" class="more" :aria-expanded="open" @click="open = !open">{{ open ? '접기' : `나머지 ${rest.length}개 보기` }}</button>
      <ul v-if="open" class="rest"><li v-for="entry in rest" :key="entry.key"><button type="button" @click="$emit('open', entry)">{{ entry.title }}</button></li></ul>
    </template>
  </section>
</template>

<style scoped>
.family { margin-top: 22px; }
h4 { margin: 0 0 12px; padding-bottom: 7px; border-bottom: 1px solid #ffffff24; color: #f6f8fd; font-size: 18px; }
h4 small { margin-left: 6px; color: #a3aec0; font-size: 12px; font-weight: 400; }
ul { margin: 0; padding: 0; list-style: none; }
.strip { display: flex; align-items: flex-end; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
.strip li { flex: 0 0 auto; }
.strip button { display: grid; justify-items: center; align-content: end; gap: 8px; min-width: 62px; padding: 8px 6px; border: 0; border-radius: 8px; background: transparent; color: #cfd9ea; font: inherit; font-size: 12.5px; cursor: pointer; }
.strip button:hover { background: #ffffff12; }
i { display: block; border-radius: 50%; background: radial-gradient(circle at 34% 32%, var(--ball), color-mix(in srgb, var(--ball) 40%, #05070c) 70%); }
.more { margin-top: 8px; padding: 6px 10px; border: 1px solid #ffffff24; border-radius: 8px; background: transparent; color: #b8d4ff; font: inherit; font-size: 13px; cursor: pointer; }
.more:hover { background: #ffffff16; }
.rest { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.rest button { padding: 4px 8px; border: 1px solid #ffffff1c; border-radius: 6px; background: transparent; color: #b8d4ff; font: inherit; font-size: 13px; cursor: pointer; }
.rest button:hover { background: #ffffff16; }
</style>
