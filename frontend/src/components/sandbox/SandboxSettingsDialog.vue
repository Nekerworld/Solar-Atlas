<script setup>
import SandboxDialog from "./SandboxDialog.vue";
defineEmits(["close"]);
</script>

<template>
<SandboxDialog label="실험 설정" @close="$emit('close')">
    <h2>물리와 기록</h2>
    <slot />
  </SandboxDialog>
</template>
