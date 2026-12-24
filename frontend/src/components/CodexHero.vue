<script setup>
import { computed, defineAsyncComponent, ref, watch } from "vue";
import { assetUrl } from "../assetUrl";
import CodexMedia from "./CodexMedia.vue";
import { codexFallbackIcon, figureTint } from "../data/codexFigure";
import { constellationStarsOnArt } from "../data/constellationFigure";
import codexImages from "../data/codexImages.json";
import dimImages from "../data/codexDimImages.json";
import constellationArt from "../../sky/constellationArt.json";
import { codexSurfaceImage, codexSurveyImage } from "../data/codexSurvey";

// 도감 상세 화면의 첫 자리: 천체를 크게, 천체 색이 번지는 배경 위에 보여 준다.
// 표면 지도가 있으면 3D 모형, 사진이 있으면 사진, 둘 다 없으면 카탈로그 값으로 그린 그림이 먼저 나온다.
const props = defineProps({ entry: { type: Object, required: true }, image: Object, children: Array });
const CodexModel = defineAsyncComponent(() => import("./CodexModel.vue"));
const tint = computed(() => figureTint(props.entry));
const art = computed(() => props.entry.category === "constellations" && constellationArt[props.entry.record.name]);
const artStars = computed(() => art.value ? constellationStarsOnArt(props.entry.record.name) : []);
const views = computed(() => {
  const { entry, image } = props;
  const photo = entry.egg || image || (codexImages[entry.id] && !dimImages.includes(entry.id)) || codexSurfaceImage(entry);
  const list = [];
  if (entry.category === "solar" && entry.record.textureSrc && !entry.egg) list.push(["model", "3D 모형"]);
  if (art.value) list.push(["art", "삽화"]);
  if (photo) list.push(["media", "사진"]);
  else {
    if (!list.length && (entry.category !== "nebulae" || dimImages.includes(entry.id))) list.push(["figure", "그림"]);
    if (codexSurveyImage(entry)) list.push(["media", "적외선 하늘 사진"]);
  }
  return list.length ? list : [["figure", "그림"]];
});
const view = ref("");
watch(() => props.entry.key, () => { view.value = views.value[0][0]; }, { immediate: true });
const figureNote = computed(() => props.entry.category === "exoplanets" && props.children?.length ? "안쪽 행성부터 놓은 그림 · 행성끼리는 실제 크기 비율" : ({
  clusters: "구성원 별의 실제 위치·밝기·색으로 그린 그림", exoplanets: "지구(파란 원)와 같은 비율로 그린 크기",
  stars: "분광형과 색지수로 그린 별", compact: "분류에 따라 그린 개념도",
})[props.entry.category] ?? "카탈로그 값으로 그린 그림");
</script>

<template>
  <header class="codex-hero" :style="{ '--tint': tint }">
    <div class="hero-media">
      <CodexModel v-if="view === 'model'" :key="entry.key" :entry="entry" />
      <figure v-else-if="view === 'art'" class="hero-figure">
        <div class="hero-art">
          <img :src="assetUrl('/constellation-art/' + art.file)" :alt="entry.title + ' 삽화'" decoding="async">
          <svg v-if="artStars.length" viewBox="0 0 100 100" aria-hidden="true">
            <g v-for="star in artStars" :key="star.hip"><circle :cx="star.x * 100" :cy="star.y * 100" r="2.4" :fill="star.color" opacity=".22" /><circle :cx="star.x * 100" :cy="star.y * 100" r=".95" :fill="star.color" /></g>
          </svg>
        </div>
        <figcaption><a :href="assetUrl('/constellation-art/NOTICE.md')" target="_blank" rel="noopener noreferrer">별자리 삽화 출처</a><template v-if="artStars.length"> · 점은 실제 별의 자리</template></figcaption>
      </figure>
      <figure v-else-if="view === 'figure'" class="hero-figure">
        <div class="hero-drawing" v-html="codexFallbackIcon(entry, children)" />
        <figcaption>{{ figureNote }}</figcaption>
      </figure>
      <CodexMedia v-else :key="entry.key" :entry="entry" :image="image" />
      <div v-if="views.length > 1" class="hero-views" role="group" aria-label="천체 미디어">
        <button v-for="[key, label] in views" :key="key" type="button" :aria-pressed="view === key" @click="view = key">{{ label }}</button>
      </div>
    </div>
    <div class="hero-identity"><slot /></div>
  </header>
</template>

<style scoped>
.codex-hero {
  position: relative; display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: center; gap: clamp(14px, 3vw, 32px);
  margin: -12px calc(clamp(10px, 3vw, 24px) * -1) 22px; padding: 16px clamp(10px, 3vw, 24px) 20px;
  background: radial-gradient(ellipse 62% 92% at 29% 46%, color-mix(in srgb, var(--tint) 26%, transparent), transparent 72%);
  border-bottom: 1px solid #ffffff14;
}
.hero-media, .hero-identity { min-width: 0; }
.hero-media :deep(.codex-media) { max-width: none; margin: 0; border: 0; background: transparent; }
.hero-media :deep(.codex-media img), .hero-media :deep(.codex-media canvas) { max-height: 380px; }
.hero-figure { margin: 0; }
.hero-drawing { aspect-ratio: 1.28; max-height: 340px; width: 100%; }
.hero-art { position: relative; width: min(100%, 360px); aspect-ratio: 1; margin: auto; }
.hero-art img { width: 100%; height: 100%; object-fit: contain; opacity: .82; }
.hero-art svg { position: absolute; inset: 0; width: 100%; height: 100%; }
figcaption { padding: 7px 10px; color: #c5d1e4; font-size: 12px; }
a { color: #b8d4ff; }
.hero-views { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.hero-views button { padding: 5px 9px; border: 1px solid #ffffff30; border-radius: 8px; background: transparent; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
.hero-views button:hover { background: #ffffff14; }
.hero-views button[aria-pressed="true"] { background: #ffb28422; color: #ffd0ad; }
@media (max-width: 720px) { .codex-hero { grid-template-columns: minmax(0, 1fr); background: radial-gradient(ellipse 90% 60% at 50% 30%, color-mix(in srgb, var(--tint) 26%, transparent), transparent 75%); } }
</style>
