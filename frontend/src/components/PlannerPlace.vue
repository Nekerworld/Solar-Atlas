<script setup>
// 어느 위치의 하늘인지와, 내 위치·고른 관측지를 바꾸는 버튼
defineProps({ at: { type: Object, required: true }, site: { type: Object, default: null } });
</script>

<template>
  <div class="place">
    <p>
      {{ at.place.value.name }}<template v-if="at.place.value.isDefault"> 기준(내 위치가 아니에요)</template>
      <button v-if="at.useSite.value || at.userLocation.status !== 'ok'" type="button" :disabled="at.userLocation.status === 'pending'" @click="at.useMine()">
        {{ at.userLocation.status === "pending" ? "위치 확인 중…" : "내 위치로 보기" }}</button>
      <button v-if="site && !at.useSite.value" type="button" @click="at.usePicked()">고른 관측지로 보기</button>
    </p>
    <p v-if="!at.useSite.value && ['denied', 'unavailable', 'timeout'].includes(at.userLocation.status)" class="note" role="status">{{ at.userLocation.message }}</p>
  </div>
</template>

<style scoped>
p { margin: 0; }
.place { margin-top: 2px; color: #c5cede; font-size: 13px; }
.note { color: #a9afbc; font-size: 12px; }
button { margin-left: 6px; padding: 4px 2px; border: 0; background: none; color: #a9c8ef; font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible { outline: 2px solid #c6dfff; outline-offset: 2px; }
</style>
