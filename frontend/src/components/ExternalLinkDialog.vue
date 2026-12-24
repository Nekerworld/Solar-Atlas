<script setup>
import { nextTick, ref, useId, watch } from "vue";
import { openPendingLink, pendingLink } from "../data/externalLink";

// 출처 링크 확인 창: 어디로 가는지(사이트·전체 주소)를 보여 주고, 고르면 새 탭에서 연다
const dialog = ref(null);
const titleId = useId();
watch(pendingLink, async link => {
  await nextTick();
  if (link && !dialog.value?.open) dialog.value?.showModal();
  if (!link && dialog.value?.open) dialog.value.close();
});
const cancel = () => { pendingLink.value = null; };
</script>

<template>
  <dialog ref="dialog" class="external-link" :aria-labelledby="titleId" @cancel.prevent="cancel" @close="cancel">
    <template v-if="pendingLink">
      <h2 :id="titleId">외부 사이트로 이동할까요?</h2>
      <p class="label" v-if="pendingLink.label">{{ pendingLink.label }}</p>
      <p class="host">{{ pendingLink.host }}</p>
      <p class="url">{{ pendingLink.href }}</p>
      <div class="actions">
        <button type="button" autofocus @click="cancel">취소</button>
        <button type="button" class="primary" @click="openPendingLink">새 탭에서 열기 ↗</button>
      </div>
    </template>
  </dialog>
</template>

<style scoped>
.external-link {
  position: fixed; inset: 0; margin: auto; box-sizing: border-box; z-index: 3000;
  width: min(420px, calc(100% - 32px)); padding: 20px;
  border: 1px solid #a8bdd04d; border-radius: var(--atlas-radius-l);
  background: var(--atlas-panel); color: #eef2fa; box-shadow: 0 12px 36px #0008;
}
.external-link::backdrop { background: #080c1466; }
h2 { margin: 0 0 10px; font-size: 16px; }
.label { margin: 0 0 4px; color: #c7d2e4; font-size: 13px; }
.host { margin: 0; color: #ffc49a; font-size: 15px; font-weight: 600; }
.url { margin: 4px 0 0; color: #8f9bb0; font-size: 12px; word-break: break-all; max-height: 4.6em; overflow: auto; }
.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.actions button { padding: 7px 13px; border: 1px solid #ffffff30; border-radius: var(--atlas-radius-m); background: #ffffff10; color: inherit; font: inherit; cursor: pointer; }
.actions .primary { border-color: #ff9a4a; background: #ff9a4a26; color: #ffd2a6; }
</style>
