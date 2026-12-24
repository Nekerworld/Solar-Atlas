<script setup>
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { communityRequest, imageUrl } from "../shared";

// 이 장면과 이어진 장면들을 별자리처럼 그린다: 가운데가 이 게시물, 선 색은 이어진 이유.
const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();
const data = ref(null);
const hover = ref(null);
const RELATIONS = {
  origin: ["원본", "#ffd27a"], remix: ["리믹스", "#c8a6ff"], subject: ["같은 천체", "#7aa7ff"],
  event: ["같은 이벤트", "#ff8ab3"], night: ["같은 밤", "#6ff0b4"],
};

watch(() => props.id, async id => {
  data.value = null;
  try { data.value = await communityRequest(`sky-shots/${id}/links/`); } catch { data.value = { links: [] }; }
}, { immediate: true });

// 별 배치: 관계마다 각도 구간을 나누고, 같은 구간 안에서 반지름을 조금씩 달리해 겹치지 않게 한다
const stars = computed(() => {
  const links = data.value?.links ?? [];
  const order = Object.keys(RELATIONS);
  return links.map((link, index) => {
    const group = links.filter(item => item.relation === link.relation);
    const slot = group.indexOf(link);
    const angle = (order.indexOf(link.relation) / order.length) * Math.PI * 2 + (slot - (group.length - 1) / 2) * 0.32 - Math.PI / 2;
    const radius = 36 + (index % 3) * 6;
    return { ...link, x: 50 + Math.cos(angle) * radius, y: 50 + Math.sin(angle) * radius * 0.8, color: RELATIONS[link.relation][1] };
  });
});
const used = computed(() => Object.entries(RELATIONS).filter(([key]) => stars.value.some(star => star.relation === key)));
</script>

<template>
  <section class="links" aria-label="이어진 장면">
    <h3>이어진 장면 <small v-if="stars.length">{{ stars.length }}</small></h3>
    <p v-if="data && !stars.length" class="none">아직 이어진 장면이 없어요. "이 장면에서 출발"로 첫 선을 이어 보세요.</p>
    <div v-else-if="stars.length" class="sky">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line v-for="star in stars" :key="star.id" x1="50" y1="50" :x2="star.x" :y2="star.y" :stroke="star.color"
          :stroke-width="hover === star.id ? 0.9 : 0.45" stroke-dasharray="1.2 1" vector-effect="non-scaling-stroke" />
      </svg>
      <span class="center" />
      <button v-for="star in stars" :key="star.id" type="button" class="star" :style="{ left: `${star.x}%`, top: `${star.y}%`, '--c': star.color }"
        :aria-label="`${RELATIONS[star.relation][0]}: ${star.title}`" @mouseenter="hover = star.id" @mouseleave="hover = null"
        @click="router.push({ name: 'post', params: { id: String(star.id) } })">
        <img :src="imageUrl(star.thumbnail_url)" alt="">
        <span v-if="hover === star.id" class="tip">{{ star.title }} · {{ star.author }}</span>
      </button>
    </div>
    <ul v-if="used.length" class="legend">
      <li v-for="[key, [label, color]] in used" :key="key"><i :style="{ background: color }" />{{ label }}</li>
    </ul>
  </section>
</template>

<style scoped>
h3 { margin: 0 0 8px; font-size: 13px; color: var(--c-muted); }
h3 small { color: var(--c-accent); }
.none { margin: 0; color: var(--c-muted); font-size: 12.5px; }
.sky { position: relative; aspect-ratio: 1.6; border: 1px solid var(--c-border); border-radius: 12px; background: radial-gradient(circle at 50% 50%, #12203c, #05070c 70%); overflow: visible; }
svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.center { position: absolute; left: 50%; top: 50%; width: 12px; height: 12px; transform: translate(-50%, -50%); border-radius: 50%; background: #fff; box-shadow: 0 0 14px 4px #9cc0ff; }
.star { position: absolute; width: 30px; height: 30px; padding: 0; transform: translate(-50%, -50%); border: 2px solid var(--c); border-radius: 50%; background: #000; cursor: pointer; overflow: visible; box-shadow: 0 0 8px color-mix(in srgb, var(--c) 60%, transparent); }
.star img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.star:hover { z-index: 2; transform: translate(-50%, -50%) scale(1.25); }
.tip { position: absolute; left: 50%; bottom: 120%; transform: translateX(-50%); padding: 3px 8px; border-radius: 6px; background: #000d; white-space: nowrap; font-size: 11.5px; }
.legend { list-style: none; display: flex; flex-wrap: wrap; gap: 10px; margin: 8px 0 0; padding: 0; color: var(--c-muted); font-size: 11.5px; }
.legend i { display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 50%; }
</style>
