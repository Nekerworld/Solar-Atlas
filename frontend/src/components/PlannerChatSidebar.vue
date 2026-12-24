<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { askConfirm } from "../data/confirmDialog";
import { debugModeActive } from "../data/debugMetrics";
import { groupChats } from "../planner/chats";
import PlannerChatLogs from "./PlannerChatLogs.vue";

// 대화 탭 왼쪽의 좁은 도구 줄과 대화 목록. 모양은 아틀라스 대화창과 맞춘다.
const props = defineProps({
  chats: { type: Object, required: true }, // createChats()
  disabled: Boolean, // 답을 기다리는 동안에는 대화를 바꿀 수 없다
  chatOpen: { type: Boolean, required: true },
});
const listOpen = defineModel("listOpen", { type: Boolean });
const emit = defineEmits(["open", "new", "removed", "toggle-chat"]);

const state = props.chats.state;
const groups = computed(() => groupChats(state.items));
const titleOf = chat => chat.title || "질문을 기억하지 못하는 대화";
const searchInput = ref(null);
const error = ref("");
let searchTimer;
function search(event) {
  const query = event.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => props.chats.load(query), 250);
}
function openSearch() {
  listOpen.value = true;
  nextTick(() => searchInput.value?.focus());
}
async function act(work) {
  error.value = "";
  try { await work(); }
  catch (cause) { error.value = cause.message; }
}

// ── 대화 메뉴: 고정 · 이름 변경 · 삭제 ──
const menu = ref(null); // { chat, x, y, button }
const menuBox = ref(null);
async function openMenu(chat, event) {
  if (menu.value?.chat.id === chat.id) return closeMenu();
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  menu.value = { chat, x: rect.left, y: rect.bottom + 4, button };
  await nextTick();
  const height = menuBox.value?.offsetHeight ?? 0;
  if (rect.bottom + 4 + height > window.innerHeight - 8) menu.value.y = Math.max(8, rect.top - 4 - height);
  menuBox.value?.querySelector("button")?.focus();
}
function closeMenu(focus = false) {
  if (focus) menu.value?.button.focus();
  menu.value = null;
}
function take() {
  const { chat } = menu.value;
  closeMenu();
  return chat;
}
const pin = () => { const chat = take(); void act(() => props.chats.pin(chat.id, !chat.pinned)); };
async function remove() {
  const chat = take();
  if (!await askConfirm({ title: "이 대화를 삭제할까요?", message: `‘${titleOf(chat)}’의 질문과 답을 모두 지워요. 지우면 되돌릴 수 없어요.`, confirm: "삭제", danger: true })) return;
  await act(async () => {
    await props.chats.remove(chat.id);
    emit("removed", chat.id);
  });
}
const renamingId = ref("");
const renameText = ref("");
let renameInput;
function rename() {
  const chat = take();
  renamingId.value = chat.id;
  renameText.value = chat.title;
  nextTick(() => { renameInput?.focus(); renameInput?.select(); });
}
function finishRename(save) {
  const id = renamingId.value;
  if (!id) return;
  renamingId.value = "";
  const title = renameText.value.trim();
  if (save && title && title !== state.items.find(item => item.id === id)?.title) void act(() => props.chats.rename(id, title));
}
function onMenuKeydown(event) {
  if (event.key === "Escape") { event.stopPropagation(); closeMenu(true); return; }
  if (event.key === "Tab") { closeMenu(true); return; }
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const items = [...menuBox.value.querySelectorAll("button")];
  items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
}
const closeOutside = event => {
  if (menu.value && !event.target.closest?.(".asteria-chat-menu, .chat-more")) closeMenu();
};
onMounted(() => document.addEventListener("pointerdown", closeOutside, true));
onBeforeUnmount(() => { document.removeEventListener("pointerdown", closeOutside, true); clearTimeout(searchTimer); });
</script>

<template>
  <nav class="rail" aria-label="대화 도구">
    <button type="button" :aria-expanded="listOpen" aria-controls="asteria-chat-list" :aria-label="listOpen ? '대화 목록 닫기' : '대화 목록 열기'" :title="listOpen ? '대화 목록 닫기' : '대화 목록 열기'" @click="listOpen = !listOpen">
      <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5" /><path d="M8 4v12" /></svg>
    </button>
    <button type="button" :disabled="disabled" aria-label="새 대화" title="새 대화" @click="emit('new')">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4" /><path d="M14.5 3.5l2 2L10 12H8v-2z" /></svg>
    </button>
    <button type="button" aria-label="대화 검색" title="대화 검색" @click="openSearch">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5" /><path d="M13 13l3.5 3.5" /></svg>
    </button>
    <button type="button" class="fold" :aria-expanded="chatOpen" aria-controls="planner-asteria-chat" :aria-label="chatOpen ? '아스테리아 대화창 접기' : '아스테리아 대화창 펼치기'" :title="chatOpen ? '대화창 접기' : '대화창 펼치기'" @click="emit('toggle-chat')">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path :d="chatOpen ? 'M11 5 6 10l5 5M15 5l-5 5 5 5' : 'm9 5 5 5-5 5M5 5l5 5-5 5'" /></svg>
    </button>
  </nav>
  <aside v-show="listOpen" id="asteria-chat-list" class="side" aria-label="대화 목록">
    <label class="search">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5" /><path d="M13 13l3.5 3.5" /></svg>
      <input ref="searchInput" :value="state.query" type="search" aria-label="대화 검색" placeholder="대화 검색" maxlength="100" autocomplete="off" @input="search">
    </label>
    <p v-if="error || state.error" class="note alert" role="alert">{{ error || state.error }}</p>
    <div class="list">
      <p v-if="!groups.length && !state.error" class="note" role="status">{{ state.loading ? "대화를 불러오고 있어요…" : state.query ? "찾는 대화가 없어요." : "아직 나눈 대화가 없어요." }}</p>
      <section v-for="group in groups" :key="group.label">
        <h3>{{ group.label }}</h3>
        <ul>
          <li v-for="chat in group.items" :key="chat.id" :class="{ selected: chat.id === state.activeId, 'menu-open': menu?.chat.id === chat.id }">
            <input v-if="renamingId === chat.id" :ref="element => renameInput = element" v-model="renameText" class="rename" maxlength="80" aria-label="대화 이름"
              @keydown.enter.prevent="!$event.isComposing && finishRename(true)" @keydown.esc.prevent.stop="finishRename(false)" @blur="finishRename(true)">
            <template v-else>
              <button type="button" class="entry" :disabled="disabled" :aria-current="chat.id === state.activeId ? 'true' : undefined" :title="titleOf(chat)" @click="emit('open', chat.id)">{{ titleOf(chat) }}</button>
              <button type="button" class="chat-more" :disabled="disabled" :aria-label="`${titleOf(chat)} 대화 메뉴`" aria-haspopup="menu" :aria-expanded="menu?.chat.id === chat.id" @click="openMenu(chat, $event)">
                <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></svg>
              </button>
            </template>
          </li>
        </ul>
      </section>
      <button v-if="state.hasMore" type="button" class="more" :disabled="state.loading" @click="chats.more()">{{ state.loading ? "불러오는 중…" : "이전 대화 더 보기" }}</button>
      <PlannerChatLogs v-if="debugModeActive" :chats="chats" />
    </div>
    <p v-if="disabled" class="foot" role="status">답을 받은 뒤에 대화를 바꿀 수 있어요.</p>
    <p v-else class="foot">{{ chats.guest() ? "이 탭을 닫으면 대화가 사라져요. 로그인하면 계속 볼 수 있어요." : "로그인한 기기 어디서나 볼 수 있어요." }}</p>
  </aside>
  <Teleport to="body">
    <div v-if="menu" ref="menuBox" class="asteria-chat-menu" role="menu" :aria-label="`${titleOf(menu.chat)} 대화 메뉴`" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }" @keydown="onMenuKeydown">
      <button type="button" role="menuitem" @click="pin">{{ menu.chat.pinned ? "고정 해제" : "고정" }}</button>
      <button type="button" role="menuitem" @click="rename">이름 변경</button>
      <button type="button" role="menuitem" class="danger" @click="remove">삭제</button>
    </div>
  </Teleport>
</template>

<style scoped>
.rail { flex: 0 0 52px; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 0; border-right: 1px solid #ffffff14; }
.rail button { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: var(--atlas-radius-m); background: transparent; color: #a3a9b8; cursor: pointer; }
.rail button:hover:enabled { background: #ffffff0d; color: #fff; }
.rail button:disabled { opacity: .35; cursor: default; }
.rail .fold { margin-top: auto; }
svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
:is(button, input):focus-visible { outline: 2px solid #ea996a; outline-offset: -2px; }
.side { flex: 0 0 248px; box-sizing: border-box; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 12px 8px 10px; border-right: 1px solid #ffffff14; background: #0c121c; }
.search { flex: none; display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: var(--atlas-radius-m); background: #ffffff0a; color: #a3a9b8; }
.search:focus-within { box-shadow: inset 0 0 0 1px #ea996a; }
.search svg { flex: none; width: 15px; height: 15px; }
.search input { flex: 1; min-width: 0; padding: 0; border: 0; outline: 0; background: transparent; color: #e7e9f0; font: inherit; font-size: 13px; color-scheme: dark; }
.list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #3a4455 transparent; }
section + section { margin-top: 10px; }
h3 { margin: 4px 8px; color: #8b93a3; font-size: 11px; font-weight: 500; }
ul { margin: 0; padding: 0; list-style: none; }
li { position: relative; border-radius: var(--atlas-radius-m); }
li:hover, li.menu-open { background: #ffffff0a; }
li.selected { background: #ffffff1a; }
.entry { display: block; width: 100%; box-sizing: border-box; padding: 8px 34px 8px 9px; overflow: hidden; border: 0; border-radius: var(--atlas-radius-m); background: transparent; color: #c1c7d2; font: inherit; font-size: 13px; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.selected .entry, .entry:hover:enabled { color: #fff; }
.entry:disabled { cursor: default; opacity: .6; }
.chat-more { position: absolute; top: 50%; right: 4px; display: grid; place-items: center; width: 26px; height: 26px; padding: 0; transform: translateY(-50%); border: 0; border-radius: var(--atlas-radius-s); background: transparent; color: #a3a9b8; opacity: 0; cursor: pointer; }
li:is(:hover, .selected, .menu-open) .chat-more:enabled, .chat-more:focus-visible { opacity: 1; }
.chat-more:hover:enabled { background: #ffffff14; color: #fff; }
.chat-more svg { width: 14px; height: 14px; fill: currentColor; stroke: none; }
.rename { width: calc(100% - 4px); box-sizing: border-box; margin: 2px; padding: 6px 7px; border: 1px solid #ea996a; border-radius: var(--atlas-radius-s); outline: 0; background: #0c0f15; color: #fff; font: inherit; font-size: 13px; }
.more { width: 100%; margin-top: 8px; padding: 8px; border: 0; border-radius: var(--atlas-radius-m); background: #ffffff0a; color: #c1c7d2; font: inherit; font-size: 12px; cursor: pointer; }
.note { margin: 6px 8px; color: #a3a9b8; font-size: 12px; line-height: 1.5; }
.alert { color: #ffc9ad; }
.foot { flex: none; margin: 0; padding: 0 8px; color: #8b93a3; font-size: 11px; line-height: 1.45; }
@media (hover: none) { .chat-more:enabled { opacity: 1; } }
/* 목록 스크롤에 잘리지 않게 body에 띄운다 */
:global(.asteria-chat-menu) { position: fixed; z-index: 400; min-width: 132px; padding: 5px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); background: #1d2633; box-shadow: 0 12px 32px #0008; }
:global(.asteria-chat-menu button) { display: block; width: 100%; padding: 8px 10px; border: 0; border-radius: var(--atlas-radius-s); background: transparent; color: #e7e9f0; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
:global(.asteria-chat-menu button:is(:hover, :focus-visible)) { outline: 0; background: #ffffff14; }
:global(.asteria-chat-menu .danger) { color: #ff9c8f; }
@media (max-width: 900px) {
  .rail { flex: none; flex-direction: row; padding: 6px 10px; border-right: 0; border-bottom: 1px solid #ffffff14; }
  .rail .fold { display: none; }
  .side { flex: none; max-height: 40dvh; border-right: 0; border-bottom: 1px solid #ffffff14; }
}
</style>
