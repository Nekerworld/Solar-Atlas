<script setup>
import { ref, watch } from "vue";
import { communityImage, communityRequest } from "../api/communityApi";
import { SCENE_MODES } from "../data/sceneShare";

// 코덱스 항목 아래: Constellation에 올라온 이 천체의 장면(플라네타리움·유니버스·오디세이 등 모든 모드)
const props = defineProps({ target: { type: String, required: true } });
const emit = defineEmits(["navigate"]);
const rows = ref([]);
const count = ref(0);
const ready = ref(false);

watch(() => props.target, async target => {
  rows.value = [];
  count.value = 0;
  ready.value = false;
  try {
    const data = await communityRequest(`sky-shots/?subject=${encodeURIComponent(target)}&sort=popular`);
    rows.value = data.results.slice(0, 6);
    count.value = data.count;
    ready.value = true;
  } catch { /* 커뮤니티 서버가 없으면 이 칸을 숨긴다 */ }
}, { immediate: true });

// 코덱스가 닫힌 뒤(주소가 모드로 돌아간 뒤) Constellation으로 간다
const go = location => emit("navigate", location);
</script>

<template>
  <section v-if="ready" class="codex-scenes" aria-label="Constellation 장면">
    <h3>Constellation에서 이 천체 <small>{{ count }}</small></h3>
    <p v-if="!rows.length" class="empty">아직 이 천체를 기록한 장면이 없어요.</p>
    <ul v-else>
      <li v-for="row in rows" :key="row.id">
        <button type="button" :title="row.title" @click="go({ name: 'post', params: { id: String(row.id) } })">
          <img :src="communityImage(row.thumbnail_url)" :alt="row.title" loading="lazy">
          <span>{{ SCENE_MODES[row.mode]?.label }}</span>
        </button>
      </li>
    </ul>
    <button type="button" class="more" @click="go({ name: 'object', params: { objectId: target } })">천체 허브에서 장면·감상·관측가 보기 ›</button>
  </section>
</template>

<style scoped>
.codex-scenes { margin-top: 20px; }
h3 { margin: 0 0 10px; font-size: 15px; }
h3 small { color: #8fb3ff; }
ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
li button { position: relative; display: block; width: 100%; aspect-ratio: 1; padding: 0; border: 0; border-radius: 8px; overflow: hidden; background: #05070c; cursor: pointer; }
li img { width: 100%; height: 100%; object-fit: cover; display: block; }
li span { position: absolute; left: 6px; bottom: 6px; padding: 0 5px; border-radius: 4px; background: #000b; color: #dfe7ff; font-size: 11px; }
.empty { margin: 0; color: #8b93a7; font-size: 13px; }
.more { margin-top: 8px; border: 0; background: none; color: #8fb3ff; cursor: pointer; }
</style>
