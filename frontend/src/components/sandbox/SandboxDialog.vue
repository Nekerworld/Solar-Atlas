<script setup>
import { onMounted, ref } from "vue";
defineProps({ label: { type: String, required: true } });
defineEmits(["close"]);
const dialog = ref(null);
onMounted(() => dialog.value.showModal());
</script>

<template>
  <dialog ref="dialog" class="sx-glass sandbox-dialog" :aria-label="label" @cancel.prevent="$emit('close')">
    <button class="sandbox-dialog-close" type="button" title="닫기" aria-label="닫기" @click="$emit('close')">×</button>
    <slot />
  </dialog>
</template>

<style scoped>
.sandbox-dialog { background: #111824; color: #e4e9f3; border: 1px solid #445168; border-radius: 16px; padding: 22px; width: min(560px, 90vw); max-height: 78dvh; overflow: auto; }
.sandbox-dialog::backdrop { background: #050a13a0; }
.sandbox-dialog-close { float: right; border: 0; border-radius: 8px; background: #273247; color: inherit; font-size: 20px; cursor: pointer; }
</style>
