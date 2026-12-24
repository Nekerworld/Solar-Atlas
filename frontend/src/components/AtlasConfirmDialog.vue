<script setup>
import { onMounted, ref, useId } from "vue";

defineProps({ message: String, confirmLabel: String });
const emit = defineEmits(["confirm", "cancel"]);
const dialog = ref(null);
const titleId = useId();

onMounted(() => dialog.value.showModal());
function finish(action) {
  dialog.value.close();
  emit(action);
}
</script>

<template>
  <dialog ref="dialog" class="atlas-confirm" :aria-labelledby="titleId"
    @cancel.prevent="finish('cancel')" @keydown.esc.stop.prevent="finish('cancel')">
    <h2 :id="titleId">{{ message }}</h2>
    <div class="confirm-actions">
      <button type="button" autofocus @click="finish('cancel')">취소</button>
      <button type="button" class="confirm-action" @click="finish('confirm')">{{ confirmLabel }}</button>
    </div>
  </dialog>
</template>

<style scoped>
.atlas-confirm {
  position: fixed; inset: 0; margin: auto; box-sizing: border-box;
  width: min(360px, calc(100% - 32px)); padding: 20px;
  border: 1px solid #a8bdd04d; border-radius: var(--atlas-radius-l);
  background: var(--atlas-panel); color: #eef2fa; box-shadow: 0 12px 36px #0008;
}
.atlas-confirm::backdrop { background: #080c1466; }
.atlas-confirm h2 { margin: 0; font-size: 16px; line-height: 1.5; }
.confirm-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.confirm-actions button {
  padding: 7px 13px; border: 1px solid #ffffff30; border-radius: var(--atlas-radius-m);
  background: #ffffff10; color: inherit; font: inherit; cursor: pointer;
}
.confirm-actions button:focus-visible { outline: 2px solid #ffd1ab; outline-offset: 2px; }
.confirm-actions .confirm-action { border-color: #d98e63; background: #ffaf7d; color: #22140e; }
</style>
