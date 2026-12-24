<script setup>
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { communityRequest } from "../shared";
import { fieldStars, layoutStars } from "../starMap";

// 별자리 프로필: 이 사람이 기록(장면·감상)한 천체를 처음 기록한 순서대로 이은 그 사람만의 별자리
const props = defineProps({ username: { type: String, required: true }, mine: Boolean });
const router = useRouter();
const WIDTH = 640;
const HEIGHT = 280;
const data = ref(null);
const failed = ref(false);
const active = ref(null);
const stars = computed(() => layoutStars(data.value?.stars ?? [], { width: WIDTH, height: HEIGHT }));
const field = computed(() => fieldStars(props.username, { width: WIDTH, height: HEIGHT }));
const path = computed(() => stars.value.map(star => `${star.x.toFixed(1)},${star.y.toFixed(1)}`).join(" "));
const shown = computed(() => active.value ?? stars.value.at(-1) ?? null);
const dateLabel = value => new Date(value).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
function describe(star) {
  const parts = [];
  if (star.scenes) parts.push(`장면 ${star.scenes}`);
  if (star.reviews) parts.push(`감상${star.rating ? ` ★${star.rating}` : ""}`);
  return `${star.title} · ${star.type || star.category.label} · ${parts.join(" · ")}`;
}
const open = star => router.push({ name: "object", params: { objectId: star.id } });

watch(() => props.username, async name => {
  data.value = null;
  failed.value = false;
  active.value = null;
  try { data.value = await communityRequest(`users/${encodeURIComponent(name)}/constellation/`); }
  catch (err) { failed.value = err.status !== 404; } // 없는 사용자는 프로필이 이미 알린다
}, { immediate: true });
</script>

<template>
  <section v-if="data" class="sky" :aria-label="`${username}자리`">
    <div class="head">
      <h2>{{ username }}자리</h2>
      <p v-if="data.total">
        별 {{ data.total }}개
        <template v-for="row in data.categories" :key="row.label"> · {{ row.label }} {{ row.count }}</template>
      </p>
    </div>
    <svg v-if="stars.length" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" role="group" :aria-label="`${username}자리: 처음 기록한 순서대로 이은 천체 ${stars.length}개`">
      <circle v-for="(dot, index) in field" :key="index" :cx="dot.x" :cy="dot.y" :r="dot.r" class="field" />
      <polyline v-if="stars.length > 1" :key="path" :points="path" class="line" pathLength="1" />
      <g v-for="(star, index) in stars" :key="star.id" class="star" :class="{ on: shown?.id === star.id }" role="link" tabindex="0"
        :aria-label="`${index + 1}번째 별, ${describe(star)}. 천체 허브 열기`"
        @mouseenter="active = star" @focus="active = star" @mouseleave="active = null" @blur="active = null"
        @click="open(star)" @keydown.enter.prevent="open(star)">
        <circle :cx="star.x" :cy="star.y" :r="star.r * 3.2" class="glow" :style="{ fill: star.color }" />
        <circle :cx="star.x" :cy="star.y" :r="star.r" :style="{ fill: star.color }" />
        <circle :cx="star.x" :cy="star.y" r="12" class="hit" />
      </g>
    </svg>
    <p v-if="shown" class="caption">
      <b>{{ shown.title }}</b> {{ describe(shown).slice(shown.title.length) }}
      <span>· 처음 기록 {{ dateLabel(shown.first_at) }}</span>
    </p>
    <p v-if="data.total > stars.length" class="note">처음 기록한 {{ stars.length }}개까지 그렸어요.</p>
    <p v-if="!stars.length" class="note">
      아직 별이 없어요.
      <template v-if="mine">천체의 장면을 올리거나 감상을 남기면 그 천체가 별이 되어 이어집니다. <RouterLink :to="{ name: 'explore' }">천체 둘러보기</RouterLink></template>
    </p>
  </section>
  <p v-else-if="failed" class="note">별자리를 불러오지 못했어요.</p>
</template>

<style scoped>
.sky { margin: 0 0 20px; padding: 14px 16px 12px; border: 1px solid var(--c-border); border-radius: 14px; background: radial-gradient(ellipse at 50% 120%, #24325c 0%, #0c1122 48%, #070a12 78%); }
.head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
h2 { margin: 0; font-size: 16px; letter-spacing: .02em; }
.head p { margin: 0; color: var(--c-muted); font-size: 12.5px; }
svg { display: block; width: 100%; height: auto; margin-top: 6px; overflow: visible; }
.field { fill: #c9d4ff; opacity: .28; }
.line { fill: none; stroke: #9fbcff; stroke-width: .9; stroke-opacity: .55; stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 1.6s ease-out forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
.star { cursor: pointer; outline: none; }
.glow { opacity: .14; transition: opacity .2s; }
.star.on .glow, .star:focus-visible .glow { opacity: .45; }
.star:focus-visible circle:nth-child(2) { stroke: #fff; stroke-width: 1; }
.hit { fill: transparent; }
.caption { margin: 6px 0 0; font-size: 13px; color: var(--c-text); }
.caption span { color: var(--c-muted); }
.note { margin: 6px 0 0; color: var(--c-muted); font-size: 13px; }
.note a { color: var(--c-accent); }
@media (prefers-reduced-motion: reduce) { .line { animation: none; stroke-dashoffset: 0; } }
</style>
