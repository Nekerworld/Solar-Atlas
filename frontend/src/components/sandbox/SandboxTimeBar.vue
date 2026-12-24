<script setup>
const { playing, blocked, canRewind, elapsedText, actualRate, rateText, lagText, workerActive, delayed } = defineProps({
  playing: Boolean, blocked: Boolean, canRewind: Boolean, elapsedText: String, actualRate: Number, rateText: String,
  workerActive: Boolean, delayed: Boolean, lagText: String,
});
defineEmits(["rewind", "play", "step", "frame", "reset", "slower", "faster"]);
</script>

<template>
<section class="sx-glass sx-dock" aria-label="시간 제어">
      <slot />
      <div class="sx-dock-row">
        <div class="sx-transport">
          <button type="button" class="sx-step" aria-label="이전 체크포인트" title="이전 체크포인트로"
            :disabled="playing || blocked || !canRewind" @click="$emit('rewind')">
            <svg viewBox="0 0 16 16"><path d="M9 3L4 8l5 5M13 3L8 8l5 5" /></svg>
          </button>
          <button type="button" class="sx-play" :aria-label="playing ? '일시정지' : '재생'" :title="playing ? '일시정지' : '재생'" :disabled="blocked" @click="$emit('play')">
            <svg v-if="playing" viewBox="0 0 16 16"><path d="M5 3v10M11 3v10" /></svg>
            <svg v-else viewBox="0 0 16 16"><path d="M5 3l8 5-8 5z" /></svg>
          </button>
          <button type="button" class="sx-step" aria-label="1스텝" title="1스텝" :disabled="playing || blocked" @click="$emit('step')">
            <svg viewBox="0 0 16 16"><path d="M4 3l6 5-6 5zM12 3v10" /></svg>
          </button>
        </div>
        <div class="sx-readout">
          <strong>{{ elapsedText }}</strong>
          <span>{{ playing ? (lagText ? `실제 ${lagText} · 계산 한계` : "재생 중") : "일시정지" }}<em v-if="delayed"> · 계산 지연</em></span>
        </div>
        <div class="sx-row">
          <button type="button" class="sx-btn" @click="$emit('frame')">전체 보기</button>
          <button type="button" class="sx-btn" @click="$emit('reset')">초기화</button>
        </div>
      </div>
      <div class="sx-speed" role="group" aria-label="배속">
        <button type="button" class="sx-step" aria-label="속도 20% 줄이기" title="느리게 (,)" @click="$emit('slower')">−</button>
        <output class="sx-speed-status" :class="{ 'is-paused': !playing }">{{ rateText }}</output>
        <button type="button" class="sx-step" aria-label="속도 20% 높이기" title="빠르게 (.)" @click="$emit('faster')">+</button>
      </div>
    </section>
</template>
