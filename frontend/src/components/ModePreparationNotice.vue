<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { MODE_PREP_COPY } from "../data/startupStages";

const props = defineProps({
  mode: { type: String, required: true },
  status: { type: String, required: true },
});
defineEmits(["retry"]);

const { title, hints } = MODE_PREP_COPY[props.mode];
const hintIndex = ref(Math.floor(Math.random() * hints.length));
const slow = ref(false);
let interval;
let delay;

onMounted(() => {
  if (props.status !== "loading") return;
  interval = setInterval(() => {
    hintIndex.value = (hintIndex.value + 1 + Math.floor(Math.random() * (hints.length - 1))) % hints.length;
  }, 2000);
  delay = setTimeout(() => { slow.value = true; }, 5000);
});

onUnmounted(() => {
  clearInterval(interval);
  clearTimeout(delay);
});
</script>

<template>
  <section class="prep-notice">
    <template v-if="status === 'loading'">
      <div class="prep-title" role="status">
        {{ title }} 준비 중<span class="dots" aria-hidden="true">...</span>
      </div>
      <div class="hint-window" aria-hidden="true">
        <Transition name="prep-hint">
          <span :key="hintIndex">{{ hints[hintIndex] }}</span>
        </Transition>
      </div>
      <small v-if="slow" class="slow-note" role="status">처음 로딩이라 시간이 조금 걸려요.</small>
    </template>
    <template v-else>
      <span role="status">{{ title }}을(를) 준비하지 못했어요.</span>
      <button type="button" class="retry" @click="$emit('retry')">다시 시도</button>
    </template>
  </section>
</template>

<style scoped>
.prep-notice {
  color: #f1f4fa;
  font: 15px/1.5 system-ui, sans-serif;
}

.prep-title { font-weight: 650; }
.dots { display: inline-block; font-family: monospace; animation: prep-dots 1.6s steps(1, end) infinite; }
.hint-window { display: grid; overflow: hidden; color: #bbc7da; }
.hint-window > span { grid-area: 1 / 1; overflow-wrap: anywhere; }
.slow-note { display: block; margin-top: 4px; color: #dfd2a5; font-size: 13px; }
.retry {
  margin-inline-start: 6px;
  border: 1px solid #ffffff55;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  pointer-events: auto;
}

.prep-hint-enter-active, .prep-hint-leave-active { transition: opacity 260ms ease, transform 260ms ease; }
.prep-hint-enter-from { opacity: 0; transform: translateY(65%); }
.prep-hint-leave-to { opacity: 0; transform: translateY(-65%); }

@keyframes prep-dots {
  0% { clip-path: inset(0 100% 0 0); }
  25% { clip-path: inset(0 66.67% 0 0); }
  50% { clip-path: inset(0 33.33% 0 0); }
  75%, 100% { clip-path: inset(0); }
}

@media (prefers-reduced-motion: reduce) {
  .dots { animation: none; }
  .prep-hint-enter-active, .prep-hint-leave-active { transition: none; }
}
</style>
