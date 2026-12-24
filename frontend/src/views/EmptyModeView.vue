<template>
  <main class="empty-mode" :aria-label="label"></main>
</template>

<script setup>
defineProps({ label: { type: String, required: true } });
</script>

<style scoped>
.empty-mode { position: fixed; inset: 0; z-index: 60; background: #0b0e16; }
</style>
