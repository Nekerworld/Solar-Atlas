<script setup>
import { onMounted, ref } from "vue";
import { askConfirm } from "../data/confirmDialog";
import { deleteLog, listLogSessions, loadLog } from "../planner/api";

// 디버그 모드에서만 보인다: 지금 연 대화의 원본 JSON과 옛 대화 API의 세션 기록.
const props = defineProps({ chats: { type: Object, required: true } });
const sessions = ref([]);
const busy = ref(false);
const error = ref("");
const dialog = ref(null);
const detail = ref("");

async function act(work) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try { await work(); }
  catch (cause) { error.value = cause.message; }
  finally { busy.value = false; }
}
onMounted(() => act(async () => { sessions.value = (await listLogSessions()).sessions || []; }));
const raw = async session => JSON.stringify(session ? await loadLog(session) : await props.chats.open(props.chats.state.activeId), null, 2);
const view = session => act(async () => {
  detail.value = await raw(session);
  dialog.value?.showModal();
});
const download = session => act(async () => {
  const url = URL.createObjectURL(new Blob([await raw(session)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `asteria-log-${session || props.chats.state.activeId}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
async function remove(session) {
  if (!await askConfirm({ title: "이 기록을 삭제할까요?", message: "지우면 되돌릴 수 없어요.", confirm: "삭제", danger: true })) return;
  await act(async () => {
    await deleteLog(session);
    sessions.value = sessions.value.filter(item => item !== session);
  });
}
</script>

<template>
  <details v-if="chats.state.activeId || sessions.length">
    <summary>디버그 기록</summary>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="chats.state.activeId">
      <span>지금 연 대화</span>
      <button type="button" :disabled="busy" @click="view()">JSON 보기</button>
      <button type="button" :disabled="busy" @click="download()">JSON 저장</button>
    </div>
    <div v-for="id in sessions" :key="id">
      <span :title="id">옛 기록 {{ id.slice(0, 8) }}</span>
      <button type="button" :disabled="busy" @click="view(id)">JSON 보기</button>
      <button type="button" :disabled="busy" @click="download(id)">JSON 저장</button>
      <button type="button" :disabled="busy" @click="remove(id)">삭제</button>
    </div>
    <dialog ref="dialog" class="atlas-modal" aria-label="원본 JSON">
      <form method="dialog"><button type="submit" autofocus>닫기</button></form>
      <pre>{{ detail }}</pre>
    </dialog>
  </details>
</template>

<style scoped>
details { margin: 14px 8px 4px; color: #a3a9b8; font-size: 12px; }
summary { cursor: pointer; }
div { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 8px; }
span { flex-basis: 100%; }
button { padding: 4px 6px; border: 0; border-radius: var(--atlas-radius-s); background: #ffffff0f; color: #e7e9f0; font: inherit; cursor: pointer; }
button:disabled { opacity: .5; cursor: default; }
:is(button, summary):focus-visible { outline: 2px solid #ea996a; outline-offset: 1px; }
dialog { padding: 16px; border: 1px solid #364254; border-radius: var(--atlas-radius-l); background: #131925; color: #e7e9f0; }
dialog::backdrop { background: #0009; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; }
</style>
