<script setup>
import { computed, ref, watchEffect } from "vue";
import { assetUrl } from "../assetUrl";
import archiveImages from "../data/codexImages.json";
import { codexSurfaceImage, codexSurveyImage } from "../data/codexSurvey";
import constellationArt from "../../sky/constellationArt.json";

const nebulaImages = {
  "nebula:m42": "m42",
  "nebula:witch-head": "witch-head",
};

const props = defineProps({ entry: { type: Object, required: true }, image: Object });
const dialog = ref(null);
const thumbnail = ref(null);
const canvas = ref(null);
const enlarged = ref(null);
const failedPaths = ref(new Set());
const record = computed(() => props.entry.record);
const surface = computed(() => props.entry.category === "places");
const coords = computed(() => {
  const r = record.value;
  const pair = surface.value ? [r.longitude, r.latitude] : [r.raDeg ?? r.ra, r.decDeg ?? r.dec];
  return pair.every(Number.isFinite) ? pair : null;
});
const failedSurvey = ref(null);
const media = computed(() => {
  const archive = (props.entry.key === props.entry.id || props.entry.egg) && archiveImages[props.entry.id];
  if (archive && !failedPaths.value.has(archive.path)) return archive;
  if (props.image && (!surface.value || props.entry.key !== props.entry.id)) return props.image;
  const nebula = nebulaImages[props.entry.id];
  if (nebula) return { path: "/assets/codex/image/nebula/" + nebula + ".png",
    alt: props.entry.title + " 관측 이미지", credit: "Solar Atlas · 성운 관측 이미지 자료" };
  const sky = props.entry.category !== "constellations" && codexSurveyImage(props.entry);
  if (sky && sky.path !== failedSurvey.value) return null;
  const art = props.entry.category === "constellations" && constellationArt[record.value.name];
  if (art) return { path: '/constellation-art/' + art.file, alt: props.entry.title + " 삽화", credit: "별자리 삽화 출처", source: assetUrl("/constellation-art/NOTICE.md") };
});
const photo = computed(() => !failedPaths.value.has(media.value?.path) ? media.value : null);
const survey = computed(() => {
  if (photo.value) return null;
  const image = codexSurfaceImage(props.entry) ?? codexSurveyImage(props.entry);
  return image?.path !== failedSurvey.value ? image : null;
});
const attribution = computed(() => photo.value ?? survey.value);
const caption = computed(() => {
  if (attribution.value) return attribution.value.alt;
  if (coords.value) return surface.value ? "표면 좌표 지도" : "적경·적위 위치도";
  return "분류 도해";
});
const colors = { solar: "#f3b86f", stars: "#ffdea4", clusters: "#a7d6ff", nebulae: "#f0a6dd",
  exoplanets: "#f7bf79", compact: "#bab1ff", galaxy: "#acbaff", constellations: "#93c9ff", places: "#8be4d9" };

function draw(element, entry, position, sky) {
  const ctx = element.getContext("2d");
  const w = element.width, h = element.height;
  const color = colors[entry.category] ?? "#c9d3e5";
  const isSurface = entry.category === "places";
  function paint() {
    ctx.fillStyle = "#090e19";
    ctx.fillRect(0, 0, w, h);
    if (position) {
      const left = 48, top = 36, width = w - 96, height = h - 72;
      ctx.strokeStyle = "#34415c";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const x = left + width * i / 12;
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + height);
      }
      for (let i = 0; i <= 6; i++) {
        const y = top + height * i / 6;
        ctx.moveTo(left, y);
        ctx.lineTo(left + width, y);
      }
      ctx.stroke();
      const [longitude, latitude] = position;
      const x = left + width * (isSurface ? ((longitude + 180) % 360 + 360) % 360 : Math.min(360, Math.max(0, 360 - longitude))) / 360;
      const y = top + height * (90 - latitude) / 180;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 2 * Math.PI);
      ctx.fillStyle = "#ffac60";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = "16px system-ui";
      ctx.fillStyle = "#e2eaf7";
      ctx.textAlign = "center";
      ctx.fillText((isSurface ? "경도 " : "적경 ") + longitude.toFixed(2) + "°   ·   " +
        (isSurface ? "위도 " : "적위 ") + latitude.toFixed(2) + "°", w / 2, h - 10);
    } else {
      ctx.save();
      ctx.translate(w / 2, h / 2 - 16);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      for (const radius of [28, 52, 76]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 1.35, radius * 0.45, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#e2eaf7";
      ctx.font = "22px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(entry.type || entry.title, w / 2, h - 32, w - 60);
    }
  }
  paint();
  if (sky) {
    const tile = new Image();
    tile.onload = () => {
      const width = sky.xFraction == null ? 200 : Math.round(tile.width / 18);
      const height = Math.round(width / 2);
      const centerX = sky.x ?? sky.xFraction * (tile.width - 1);
      const centerY = sky.y ?? sky.yFraction * (tile.height - 1);
      const left = Math.min(tile.width - width, Math.max(0, centerX - width / 2));
      const top = Math.min(tile.height - height, Math.max(0, centerY - height / 2));
      ctx.drawImage(tile, left, top, width, height, 0, 0, w, h);
      const x = (centerX - left + 0.5) * w / width;
      const y = (centerY - top + 0.5) * h / height;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, 2 * Math.PI);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    tile.onerror = () => { failedSurvey.value = sky.path; };
    tile.src = assetUrl(sky.path);
    return () => { tile.onload = tile.onerror = null; };
  }
}

watchEffect(onCleanup => {
  const stops = [canvas.value, enlarged.value].filter(Boolean)
    .map(element => draw(element, props.entry, coords.value, survey.value));
  onCleanup(() => stops.forEach(stop => stop?.()));
});
</script>

<template>
  <figure class="codex-media">
    <button ref="thumbnail" type="button" aria-haspopup="dialog" aria-label="이미지 크게 보기"
      @click="dialog?.showModal()">
      <img v-if="photo" :src="assetUrl(photo.path)" :alt="photo.alt" decoding="async" @error="failedPaths.add(photo.path)">
      <canvas v-else ref="canvas" width="720" height="360" role="img" :aria-label="entry.title + ' ' + caption" />
    </button>
    <figcaption>{{ caption }}<template v-if="attribution?.credit"> ·
      <a v-if="attribution.source" :href="attribution.source" target="_blank" rel="noopener noreferrer">{{ attribution.credit }}</a>
      <span v-else>{{ attribution.credit }}</span>
    </template><template v-if="attribution?.license"> · <a :href="attribution.license" target="_blank" rel="noopener noreferrer">이용 조건</a></template></figcaption>
    <Teleport to="body">
      <dialog ref="dialog" class="codex-image-dialog" aria-label="도감 이미지 크게 보기" @close="thumbnail?.focus()">
        <button type="button" class="media-close" aria-label="이미지 닫기" autofocus @click="dialog?.close()">×</button>
        <img v-if="photo" :src="assetUrl(photo.path)" :alt="photo.alt" decoding="async" @error="failedPaths.add(photo.path)">
        <canvas v-else ref="enlarged" width="720" height="360" role="img" :aria-label="entry.title + ' ' + caption" />
        <p>{{ caption }}<template v-if="attribution?.credit"> ·
          <a v-if="attribution.source" :href="attribution.source" target="_blank" rel="noopener noreferrer">{{ attribution.credit }}</a>
          <span v-else>{{ attribution.credit }}</span>
        </template><template v-if="attribution?.license"> · <a :href="attribution.license" target="_blank" rel="noopener noreferrer">이용 조건</a></template></p>
      </dialog>
    </Teleport>
  </figure>
</template>

<style scoped>
.codex-media { max-width: 720px; margin: 12px 0; border: 1px solid #ffffff24; border-radius: 12px; overflow: hidden; background: #090e19; }
.codex-media > button { display: block; width: 100%; padding: 0; border: 0; background: transparent; cursor: zoom-in; }
button:focus-visible { outline: 2px solid #ffad70; outline-offset: -2px; }
img, canvas { display: block; width: 100%; max-height: 300px; object-fit: contain; }
figcaption, dialog p { margin: 0; padding: 7px 10px; font-size: 12px; color: #c5d1e4; }
a { color: #b8d4ff; }
.codex-image-dialog { position: fixed; width: max-content; max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px); padding: 12px; border: 1px solid #ffffff50; border-radius: 12px; background: #080b11; color: #eef1f8; }
.codex-image-dialog::backdrop { background: #000c; }
.codex-image-dialog :is(img, canvas) { width: auto; max-width: 100%; max-height: 76dvh; margin-inline: auto; }
.media-close { display: block; margin: 0 0 6px auto; background: transparent; color: inherit; border: 0; font-size: 22px; cursor: pointer; }
</style>
