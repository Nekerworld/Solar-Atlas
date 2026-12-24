<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AsteriaSprite from "./AsteriaSprite.vue";
import { viewMode } from "../data/viewMode";

// 아스테리아 대화창: 질문과 답, 되묻는 카드, 입력창. 무엇을 보여 줄지는 PlannerView가 rows로 정해 준다.
const props = defineProps({
  title: { type: String, required: true },
  rows: { type: Array, required: true },
  sending: Boolean,
  opening: Boolean,
  followUp: { type: Object, default: null },
  followUpOptions: { type: Array, default: () => [] },
  followUpError: { type: String, default: "" },
  windowLabel: { type: Function, required: true },
  rechecked: Boolean,
  // (글, 고쳐 보내는 질문 id) => 보냈으면 true
  submit: { type: Function, required: true },
});
const message = defineModel("message", { type: String });
const choice = defineModel("choice", { type: String });
const other = defineModel("other", { type: String });
const emit = defineEmits(["new", "follow-up", "result", "rechecked", "atlas"]);

const universeHref = import.meta.env.BASE_URL;
const scroller = ref(null);
const composerInput = ref(null);
const composerFocused = ref(false);
const isNew = computed(() => !props.rows.length);
const blocked = computed(() => props.sending || props.opening);
const canSend = computed(() => !blocked.value && (Boolean(message.value.trim()) || isNew.value));
const answer = computed(() => other.value.trim() || choice.value);
const last = computed(() => props.rows.at(-1));
const spriteMotion = computed(() => props.sending ? "thinking" : last.value?.done ? (props.followUp ? "question" : "reply") : "idle");

// ── 입력창에 돌아가며 보이는 예시 질문. 빈 채로 보내면 보이는 예시를 보낸다 ──
const promptExamples = [
  "이번 토요일 수원에서 쌍안경으로 목성을 보고 싶어",
  "오늘 밤 서울에서 달을 보기 좋은 시간대를 알려줘",
  "토성을 처음 관측하려는데 계획을 세워줘",
  "내일 부산에서 맨눈으로 금성을 볼 수 있을까?",
  "제주에서 화성을 보기 좋은 시간과 방향을 알려줘",
  "서울역에서 대중교통으로 갈 수 있는 목성 관측지를 찾아줘",
  "이번 주말 대전에서 망원경으로 천왕성을 보고 싶어",
  "오늘 해가 진 뒤 인천에서 수성을 보고 싶어",
  "해왕성을 관측하려면 언제 어디로 가면 좋을까?",
  "광주에서 달을 카메라로 찍을 관측 계획을 세워줘",
  "내일 밤 강릉에서 오리온자리를 보고 싶어",
];
const exampleIndex = ref(Math.floor(Math.random() * promptExamples.length));
const visibleExample = ref(promptExamples[exampleIndex.value]);
let exampleTimer;
function rotateExample() {
  if (!isNew.value || composerFocused.value || message.value.trim() || blocked.value) return;
  const offset = 1 + Math.floor(Math.random() * (promptExamples.length - 1));
  exampleIndex.value = (exampleIndex.value + offset) % promptExamples.length;
}
function trackVisibleExample(element) {
  visibleExample.value = element.textContent;
}
watch(viewMode, mode => {
  clearInterval(exampleTimer);
  if (mode === "planner") exampleTimer = setInterval(rotateExample, 4500);
  else composerFocused.value = false;
}, { immediate: true });

async function send() {
  const draft = message.value;
  if (!canSend.value) return;
  if (await props.submit(draft.trim() || visibleExample.value) && message.value === draft) message.value = "";
}
function onComposerKeydown(event) {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  void send();
}

// ── 보낸 질문 고치기 ──
const editingId = ref("");
const editText = ref("");
const editInput = ref(null);
async function edit(row) {
  editingId.value = row.id;
  editText.value = row.question;
  await nextTick();
  editInput.value?.focus();
}
async function resend() {
  if (blocked.value || !editText.value.trim()) return;
  if (await props.submit(editText.value, editingId.value)) editingId.value = "";
}
function onEditKeydown(event) {
  if (event.isComposing || event.keyCode === 229 || blocked.value) return;
  if (event.key === "Escape") {
    event.preventDefault();
    editingId.value = "";
  } else if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    void resend();
  }
}

// ── 복사 ──
const copied = ref("");
const copyError = ref("");
let copiedTimer;
async function copy(id, value) {
  copyError.value = "";
  try {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = document.createElement("textarea");
      area.value = value;
      area.readOnly = true;
      area.style.cssText = "position:fixed;opacity:0";
      document.body.append(area);
      const focused = document.activeElement;
      try {
        area.select();
        if (!document.execCommand("copy")) throw new Error("Copy failed");
      } finally {
        area.remove();
        focused?.focus();
      }
    }
    copied.value = id;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { copied.value = ""; }, 1500);
  } catch {
    copyError.value = "메시지를 복사하지 못했어요.";
  }
}

async function scrollToEnd() {
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}
watch(() => props.rows.map(row => [row.id, row.answer, ...row.notes, ...row.details, row.result].join("|")).join("\n") + (props.followUp?.field ?? ""), scrollToEnd);
watch(() => props.title, () => { editingId.value = ""; });
onMounted(scrollToEnd);
onBeforeUnmount(() => { clearInterval(exampleTimer); clearTimeout(copiedTimer); });
defineExpose({ focus: () => composerInput.value?.focus(), scrollToEnd });
</script>

<template>
  <div id="planner-asteria-chat" class="chat" :aria-busy="blocked">
    <header class="asteria-panel-header">
      <h2 :title="title">{{ title }}</h2>
      <div class="chat-controls">
        <button v-if="rechecked" type="button" class="text" @click="emit('rechecked')">날씨 확인 결과</button>
        <button type="button" class="text" :disabled="blocked" @click="emit('new')">새 대화</button>
      </div>
    </header>
    <slot name="conditions" />
    <div ref="scroller" class="chat-scroll">
      <p v-if="opening" class="muted opening" role="status">대화를 불러오고 있어요…</p>
      <div v-else-if="isNew && !sending" class="asteria-welcome">
        <AsteriaSprite class="asteria-avatar" />
        <p>보고 싶은 천체를 알려주세요.</p>
      </div>
      <div v-if="!opening && !isNew" class="thread" role="log" aria-label="아스테리아와 나눈 대화" aria-live="polite">
        <template v-for="row in rows" :key="row.id">
          <div v-if="row.question" class="msg user">
            <form v-if="editingId === row.id" class="edit-message" @submit.prevent="resend">
              <textarea :ref="element => editInput = element" v-model="editText" rows="3" maxlength="2000"
                aria-label="사용자 메시지 수정" :readonly="blocked" @keydown="onEditKeydown"></textarea>
              <div class="message-actions">
                <button type="button" class="text" :disabled="blocked" @click="editingId = ''">취소</button>
                <button type="submit" class="send" :disabled="blocked || !editText.trim()">전송</button>
              </div>
            </form>
            <template v-else>
              <article class="user">{{ row.question }}</article>
              <div class="message-actions">
                <button type="button" class="text message-icon" title="복사" aria-label="사용자 메시지 복사" @click="copy('user-' + row.id, row.question)">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path v-if="copied === 'user-' + row.id" d="m5 12 4 4L19 6" />
                    <template v-else><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 4H6a2 2 0 0 0-2 2v10" /></template>
                  </svg>
                </button>
                <button type="button" class="text message-icon" title="수정" aria-label="사용자 메시지 수정" :disabled="blocked" @click="edit(row)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-1 5 5-1L20 8a2.8 2.8 0 0 0-4-4L4 16Zm10-10 4 4" /></svg>
                </button>
              </div>
            </template>
          </div>
          <article>
            <p v-if="row.status" class="quiet">{{ row.status }}</p>
            <p v-if="row.answer">{{ row.answer }}</p>
            <a v-if="row.handoff" class="atlas-handoff" :href="universeHref" @click.prevent="emit('atlas', row.id)">유니버스에서 아틀라스 열기 ↗</a>
            <p v-for="note in row.notes" :key="note" class="muted" role="status">{{ note }}</p>
            <form v-if="row.asking" class="follow-up-card" @submit.prevent="emit('follow-up', row.id)">
              <fieldset :disabled="blocked">
                <legend>{{ followUp.question }}</legend>
                <div v-if="followUpOptions.length" class="follow-up-options">
                  <label v-for="option in followUpOptions" :key="option.start ?? option">
                    <input v-model="choice" type="radio" :name="'follow-up-' + row.id" :value="option.start ?? option" @change="other = ''">
                    <span>{{ option.start ? windowLabel(option) : option }}</span>
                  </label>
                </div>
                <label class="follow-up-other">
                  <span>기타</span>
                  <input v-model="other" type="text" maxlength="2000" placeholder="직접 답변 입력" @input="choice = ''">
                </label>
                <p v-if="followUp.field === 'time' && followUpError" class="muted" role="alert">{{ followUpError }}</p>
                <button class="follow-up-submit" type="submit" :disabled="!answer">답변 제출</button>
              </fieldset>
            </form>
            <p v-for="detail in row.details" :key="detail" class="muted" role="status">{{ detail }}</p>
            <p v-if="row.result" class="chat-result-link">
              <span v-if="row.result.label">{{ row.result.label }}</span>
              <button type="button" class="text" @click="emit('result', row.id)">관측 결과 보기 →</button>
            </p>
            <div v-if="row.copyText" class="message-actions">
              <button type="button" class="text message-icon" title="복사" aria-label="아스테리아 메시지 복사" @click="copy('assistant-' + row.id, row.copyText)">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path v-if="copied === 'assistant-' + row.id" d="m5 12 4 4L19 6" />
                  <template v-else><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 4H6a2 2 0 0 0-2 2v10" /></template>
                </svg>
              </button>
            </div>
          </article>
        </template>
      </div>
      <p v-if="copyError" class="muted" role="alert">{{ copyError }}</p>
    </div>
    <div v-if="!isNew || sending" class="asteria-composer-avatar">
      <AsteriaSprite :motion="spriteMotion" :repeats="followUp ? 1 : 5" />
    </div>
    <form class="composer" @submit.prevent="send">
      <div class="compose-row">
        <div class="compose-input">
          <textarea ref="composerInput" v-model="message" rows="1" maxlength="2000" aria-label="관측 요청" @focus="composerFocused = true" @blur="composerFocused = false" @keydown="onComposerKeydown"></textarea>
          <Transition name="composer-example" mode="out-in" @before-enter="trackVisibleExample">
            <span v-if="isNew && !composerFocused && !message.trim()" :key="exampleIndex" class="composer-example" aria-hidden="true">{{ promptExamples[exampleIndex] }}</span>
          </Transition>
        </div>
        <button type="submit" class="send composer-send" :disabled="!canSend" :aria-busy="sending" :aria-label="sending ? '응답 대기 중' : '보내기'" :title="sending ? '응답 대기 중' : '보내기'">
          <span v-if="sending" class="composer-spinner" aria-hidden="true"></span>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.chat { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
button:disabled { cursor: default; }
.text { border: 0; background: none; padding: 0; color: #a0a7b5; font: inherit; cursor: pointer; }
.text:hover:enabled { color: #fff; }
.text:disabled { opacity: .5; }
:is(.text, .atlas-handoff, .follow-up-submit, .send):focus-visible { outline: 2px solid #ea996a; outline-offset: 2px; border-radius: var(--atlas-radius-s); }
.asteria-panel-header { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px 8px; }
.asteria-panel-header h2 { min-width: 0; margin: 0; overflow: hidden; font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.chat-controls { flex: none; display: flex; align-items: center; gap: 12px; font-size: 13px; }
.chat-scroll { flex: 1; min-height: 40px; overflow: auto; padding: 12px 16px; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #3a4455 transparent; }
.chat-scroll:has(.asteria-welcome) { display: grid; place-items: center; }
.opening { margin: 0; }
.asteria-welcome { display: grid; justify-items: center; gap: 6px; text-align: center; }
.asteria-welcome p { margin: 0; color: #a9afbc; font-size: 13px; }
.asteria-avatar { --asteria-sprite-width: 96px; }
.asteria-composer-avatar { flex: none; width: calc(100% - 28px); margin: 0 auto; --asteria-sprite-width: 66px; }
.thread { display: grid; gap: 14px; align-content: start; min-width: 0; }
.thread article { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.65; }
.thread article.user { max-width: min(36em, 100%); padding: 10px 14px; border-radius: 16px 16px 4px 16px; background: #fd7e1418; }
.msg { display: grid; gap: 2px; min-width: 0; }
.msg.user { justify-items: end; }
.muted { color: #a9afbc; }
.quiet { color: #8b919e; }
.message-actions { display: flex; align-items: center; gap: 10px; min-height: 28px; font-size: 12px; }
.message-actions .text { padding: 4px 2px; }
.message-actions .message-icon { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border-radius: var(--atlas-radius-s); }
.message-icon:hover:enabled { background: #ffffff12; }
.message-icon svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.edit-message { width: min(36em, 100%); padding: 10px 12px; border: 1px solid #ea996a80; border-radius: 16px 16px 4px 16px; background: #fd7e1418; }
.edit-message textarea { display: block; width: 100%; padding: 4px; resize: vertical; font: inherit; color: inherit; border: 0; background: transparent; }
.edit-message textarea:focus-visible { outline: 1px solid #ea996a; border-radius: var(--atlas-radius-s); }
.edit-message .message-actions { margin-top: 8px; justify-content: flex-end; }
.atlas-handoff { display: inline-block; margin: 0 0 8px; padding: 9px 14px; border: 1px solid #ffffff38; border-radius: var(--atlas-radius-m); color: #a9c8ef; text-decoration: none; }
.atlas-handoff:hover { background: #ffffff12; }
.follow-up-card { margin: 10px 0; padding: 14px; border: 1px solid #343d4d; border-radius: var(--atlas-radius-l); background: #131925; white-space: normal; }
.follow-up-card fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.follow-up-card legend { padding: 0; margin-bottom: 10px; color: #e7e9f0; font-weight: 600; }
.follow-up-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(140px, 100%), 1fr)); gap: 6px; }
.follow-up-options label { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: var(--atlas-radius-m); background: #ffffff08; cursor: pointer; }
.follow-up-options label:has(:checked) { background: #f6a67720; }
.follow-up-options input { margin: 0; accent-color: #f6a677; }
.follow-up-other { display: grid; gap: 5px; margin-top: 10px; color: #c5cede; font-size: 13px; }
.follow-up-other input { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #364254; border-radius: var(--atlas-radius-m); background: #0e141e; color: #e7e9f0; font: inherit; }
.follow-up-submit { margin-top: 10px; padding: 7px 14px; border: 0; border-radius: var(--atlas-radius-m); background: #f6a677; color: #24140d; font: inherit; font-weight: 600; cursor: pointer; }
.follow-up-submit:disabled { opacity: .5; }
.chat-result-link { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
.composer { flex: none; width: calc(100% - 20px); margin: 4px auto 10px; box-sizing: border-box; padding: 4px 5px 4px 15px; border: 1px solid #364254; border-radius: 27px; background: #131925; box-shadow: 0 6px 24px #0004; }
.composer:focus-within { border-color: #ea996a; }
.compose-row { display: flex; gap: 8px; align-items: flex-end; }
.compose-input { position: relative; flex: 1; min-width: 0; padding: 8px 0; }
.composer textarea { display: block; box-sizing: border-box; width: 100%; min-height: 1.5em; max-height: 12em; border: 0; background: transparent; color: inherit; resize: none; padding: 0; font: inherit; line-height: 1.5; field-sizing: content; }
.composer textarea:focus-visible { outline: none; }
.composer-example { position: absolute; inset: 8px 0 auto; color: #919bac; line-height: 1.5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
.composer-example-enter-active, .composer-example-leave-active { transition: opacity 170ms ease, transform 200ms ease; }
.composer-example-enter-from { opacity: 0; transform: translateY(6px); }
.composer-example-leave-to { opacity: 0; transform: translateY(-6px); }
.send { flex: none; border: 0; border-radius: var(--atlas-radius-m); background: #f6a677; color: #1a1008; padding: 9px 14px; font: inherit; font-weight: 600; cursor: pointer; }
.send:hover:enabled { background: #ffbc93; }
.send:disabled { opacity: .55; }
.composer-send { display: grid; place-items: center; width: 38px; height: 38px; padding: 0; border-radius: 50%; }
.composer-send:focus-visible { border-radius: 50%; }
.composer-send svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.composer-send[aria-busy=true] { opacity: 1; }
.composer-spinner { box-sizing: border-box; width: 18px; height: 18px; border-radius: 50%; border: 2px solid #24140d50; border-top-color: currentColor; animation: composer-spin .75s linear infinite; }
@keyframes composer-spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) {
  .composer-example-enter-active, .composer-example-leave-active { transition: none; }
  .composer-spinner { animation: none; }
}
</style>
