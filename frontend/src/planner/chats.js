import { reactive } from "vue";

// 아스테리아 대화 목록. 로그인한 계정의 대화는 서버(/v2/asteria/chats)에 있고,
// 로그인하지 않은 대화는 이 브라우저 탭(sessionStorage)만 기억해서 탭을 닫으면 사라진다.
const DAY = 86400000;
const TITLE_LENGTH = 80;
const titleFrom = question => question.trim().replace(/\s+/g, " ").slice(0, TITLE_LENGTH);
const newestFirst = (a, b) => Number(b.pinned) - Number(a.pinned) || (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0);

/** 사이드바에 보일 묶음: 고정됨 · 오늘 · 어제 · 지난 7일 · 이전. 빈 묶음은 뺀다. */
export function groupChats(items, now = Date.now()) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const groups = [["고정됨", Infinity], ["오늘", today], ["어제", today - DAY], ["지난 7일", today - 7 * DAY], ["이전", -Infinity]]
    .map(([label, from]) => ({ label, from, items: [] }));
  for (const item of items) {
    const time = Date.parse(item.updated_at) || 0;
    (item.pinned ? groups[0] : groups.find(group => time >= group.from)).items.push(item);
  }
  return groups.filter(group => group.items.length).map(({ label, items: rows }) => ({ label, items: rows }));
}

/**
 * @param {object} options
 * @param {object} options.api planner/api.js의 dashboard
 * @param {() => string} options.account 지금 계정 키. 로그인하지 않았으면 "guest"
 */
export function createChats({ api, account, storage = globalThis.sessionStorage }) {
  const state = reactive({ items: [], activeId: "", query: "", hasMore: false, loading: false, error: "" });
  const guest = () => account() === "guest";
  const activeKey = () => `atlas.planner.active-chat:${account()}`;
  const guestKey = "atlas.planner.chats:guest";
  let request = 0;

  function read(key, fallback) {
    try { return JSON.parse(storage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, value) {
    try { storage.setItem(key, JSON.stringify(value)); }
    catch { /* 저장 공간이 막혀 있으면 이번 화면에서만 이어진다. */ }
  }
  const guestChats = () => {
    const rows = read(guestKey, []);
    return Array.isArray(rows) ? rows.filter(row => typeof row?.id === "string" && Array.isArray(row.turns)) : [];
  };
  const summary = ({ id, title, pinned, created_at, updated_at }) => ({ id, title, pinned: Boolean(pinned), created_at, updated_at });
  function changeGuest(id, change) {
    const rows = guestChats();
    const row = rows.find(item => item.id === id);
    if (row) change(row);
    write(guestKey, rows);
  }
  function put(item) {
    state.items = [item, ...state.items.filter(known => known.id !== item.id)].sort(newestFirst);
  }
  function patchItem(id, change) {
    state.items = state.items.map(item => item.id === id ? { ...item, ...change } : item).sort(newestFirst);
  }

  function setActive(id) {
    state.activeId = id;
    write(activeKey(), id);
  }

  /** 목록을 처음부터 다시 읽는다. 늦게 온 답은 버린다. */
  async function load(query = state.query) {
    const mine = ++request;
    state.query = query;
    state.error = "";
    if (guest()) {
      const text = query.trim().toLowerCase();
      state.items = guestChats().filter(row => !text || [row.title, ...row.turns.flatMap(turn => [turn.question, turn.answer])]
        .some(value => String(value ?? "").toLowerCase().includes(text))).map(summary).sort(newestFirst);
      state.hasMore = false;
      state.loading = false;
      return;
    }
    state.loading = true;
    try {
      const page = await api.chats({ q: query.trim(), offset: 0 });
      if (mine !== request) return;
      state.items = page.items;
      state.hasMore = page.has_more;
    } catch (cause) {
      if (mine === request) state.error = cause.message;
    } finally {
      if (mine === request) state.loading = false;
    }
  }
  async function more() {
    if (state.loading || !state.hasMore) return;
    const mine = ++request;
    state.loading = true;
    try {
      const page = await api.chats({ q: state.query.trim(), offset: state.items.length });
      if (mine !== request) return;
      const known = new Set(state.items.map(item => item.id));
      state.items = [...state.items, ...page.items.filter(item => !known.has(item.id))];
      state.hasMore = page.has_more;
    } catch (cause) {
      if (mine === request) state.error = cause.message;
    } finally {
      if (mine === request) state.loading = false;
    }
  }
  /** 계정이 바뀌었거나 처음 열었을 때. 마지막에 보던 대화 id도 함께 되살린다. */
  async function start() {
    state.items = [];
    const active = read(activeKey(), "");
    state.activeId = typeof active === "string" ? active : "";
    await load("");
  }

  /** 한 대화를 연다. turns는 오래된 것부터이고, questions는 이 브라우저만 기억하는 질문이다. */
  async function open(id) {
    if (!guest()) {
      const chat = await api.chat(id);
      return { conditions: chat.conditions, turns: chat.turns, questions: {} };
    }
    const row = guestChats().find(item => item.id === id);
    const results = await Promise.allSettled((row?.turns ?? []).map(turn => api.batch(turn.id)));
    const turns = results.filter(result => result.status === "fulfilled").map(result => result.value);
    if (!turns.length) throw new Error("대화를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.");
    return { conditions: row.conditions ?? null, turns, questions: Object.fromEntries(row.turns.map(turn => [turn.id, turn.question])) };
  }

  /** 질문 하나를 주고받은 뒤 목록에 반영한다. 서버 대화는 서버가 이미 저장했다. */
  function record(id, { question, job, answer = "" }) {
    const at = job.created_at || new Date().toISOString();
    const known = state.items.find(item => item.id === id);
    if (guest()) {
      const rows = guestChats();
      let row = rows.find(item => item.id === id);
      if (!row) rows.push(row = { id, title: titleFrom(question), pinned: false, created_at: at, turns: [] });
      row.updated_at = at;
      row.turns.push({ id: job.id, question, answer });
      write(guestKey, rows);
      if (!known && state.query) void load("");
      else put(summary(row));
      return;
    }
    if (!known && state.query) void load("");
    else put(known ? { ...known, updated_at: at } : { id, title: titleFrom(question), pinned: false, created_at: at, updated_at: at });
  }

  async function saveConditions(id, conditions) {
    if (guest()) changeGuest(id, row => { row.conditions = conditions; });
    else await api.updateChat(id, { conditions });
  }
  async function update(id, change) {
    if (guest()) changeGuest(id, row => Object.assign(row, change));
    else await api.updateChat(id, change);
    patchItem(id, change);
  }
  const rename = (id, title) => update(id, { title: titleFrom(title) });
  const pin = (id, pinned) => update(id, { pinned });

  async function remove(id) {
    if (guest()) {
      const rows = guestChats();
      // 서버에 남은 답도 지운다. 이미 없는 답은 넘어간다.
      await Promise.allSettled((rows.find(row => row.id === id)?.turns ?? []).map(turn => api.deleteBatch(turn.id)));
      write(guestKey, guestChats().filter(row => row.id !== id));
    } else await api.deleteChat(id);
    state.items = state.items.filter(item => item.id !== id);
  }

  return { state, guest, start, load, more, open, record, saveConditions, rename, pin, remove, setActive };
}
