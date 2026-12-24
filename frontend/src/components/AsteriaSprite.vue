<script setup>
import { onBeforeUnmount, ref, watch } from "vue";
import { assetUrl } from "../assetUrl";

const props = defineProps({
  character: { type: String, default: "asteria" },
  motion: { type: String, default: "idle" },
  loop: Boolean,
  repeats: { type: Number, default: 1 },
});

const frameUrl = (motion, index) => assetUrl("assets/" + props.character + "/" + motion + "-" + (index + 1) + ".png");
const idle = frameUrl("reply", 0);
const frame = ref(idle);
const cache = new Map();
let timer;
let generation = 0;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const timing = {
  idle: [3300, 65, 100, 75, 1150],
  reply: [110, 110, 110, 150, 110, 110, 95, 95],
  question: [120, 110, 150, 270, 125, 110, 100, 100],
  thinking: [180, 130, 200, 290, 240, 170, 130, 170],
};

function loadFrames(motion) {
  if (!cache.has(motion)) {
    cache.set(motion, Promise.all(timing[motion].map(async (_, index) => {
      const image = new Image();
      const blinkFrames = [null, 0, 1, 0, null];
      const blink = blinkFrames[index];
      image.src = motion === "idle" ? (blink === null ? idle : frameUrl("idle-blink", blink)) : frameUrl(motion, index);
      await image.decode();
      return image.src;
    })).catch(() => null));
  }
  return cache.get(motion);
}

async function play() {
  clearTimeout(timer);
  const request = ++generation;
  const animateIdle = props.character === "asteria";
  if (reducedMotion.matches) {
    frame.value = idle;
    return;
  }

  async function playMotion(motion, repeats) {
    if (!timing[motion] || (motion === "idle" && !animateIdle)) {
      frame.value = idle;
      return;
    }
    const frames = await loadFrames(motion);
    if (request !== generation) return;
    if (!frames) {
      frame.value = idle;
      return;
    }

    let cycles = 0;
    function show(index) {
      frame.value = frames[index];
      timer = setTimeout(() => {
        if (index + 1 < frames.length) show(index + 1);
        else if (++cycles < repeats) show(0);
        else void playMotion("idle", Infinity);
      }, timing[motion][index]);
    }
    show(0);
  }

  const motion = props.motion;
  const repeats = motion === "idle" || motion === "thinking" || props.loop ? Infinity : props.repeats;
  await playMotion(motion, repeats);
}

watch([() => props.motion, () => props.loop, () => props.repeats], play, { immediate: true });
reducedMotion.addEventListener("change", play);
onBeforeUnmount(() => {
  generation++;
  clearTimeout(timer);
  reducedMotion.removeEventListener("change", play);
});
</script>

<template>
  <img class="asteria-sprite" :src="frame" alt="" aria-hidden="true" width="270" height="248">
</template>

<style scoped>
.asteria-sprite { display: block; width: var(--asteria-sprite-width, 48px); height: auto; image-rendering: pixelated; }
</style>

