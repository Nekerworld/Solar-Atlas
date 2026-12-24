import { accountKey, authHeaders } from "../api/communityApi";
import { llmRequestHeaders } from "../data/preferences";

// 플래너 API는 Django 백엔드(8000)의 /api/planner/ 아래에 있다.
const base = `${(import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "")}/api/planner`;

// 플래너 경로도 다른 API처럼 끝 슬래시를 붙여 부른다(쿼리 문자열 앞에 넣는다).
const slashed = path => path.replace(/^([^?]*?)\/?(\?.*)?$/, (_, head, query = "") => `${head}/${query}`);

// crypto.randomUUID는 https/localhost에서만 있어서, 없을 때는 getRandomValues로 만든다.
export function newRequestId() {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// 로그인하지 않고 저장한 계획은 주인이 없다. 이 브라우저가 기억하는 id로만 다시 연다(서버 planner/views.py owned()).
const MAX_REMEMBERED = 100;
const planIdsKey = () => `atlas.planner.plans:${accountKey()}`;
export function rememberedPlanIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(planIdsKey()) || "[]");
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string").slice(0, MAX_REMEMBERED) : [];
  } catch { return []; }
}
function writePlanIds(ids) {
  try { localStorage.setItem(planIdsKey(), JSON.stringify(ids.slice(0, MAX_REMEMBERED))); }
  catch { /* 저장 공간이 막혀 있으면 이번 화면에서만 보인다. */ }
}
const rememberPlan = id => writePlanIds([id, ...rememberedPlanIds().filter(known => known !== id)]);
const forgetPlan = id => writePlanIds(rememberedPlanIds().filter(known => known !== id));
const withPlanIds = path => {
  const ids = rememberedPlanIds();
  return ids.length ? `${path}?ids=${ids.join(",")}` : path;
};

/** guest를 주면 로그인했어도 로그인 정보를 붙이지 않는다(로그인 전에 저장한 계획의 기록을 고칠 때). */
async function request(path, { raw = false, guest = false, ...options } = {}) {
  let response;
  // 설정창의 API 키와 로그인 토큰(아스테리아 대화 기록을 계정별로 나눈다)을 모든 플래너 요청에 붙인다.
  const send = auth => fetch(`${base}${slashed(path)}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...llmRequestHeaders(), ...(options.headers || {}), ...auth },
  });
  try {
    response = await send(guest ? {} : await authHeaders());
    if (response.status === 401 && !guest) {
      const renewed = await authHeaders(true);
      if (renewed.Authorization) response = await send(renewed);
    }
  } catch {
    // 브라우저가 주는 네트워크 오류 문장은 그대로 보여 주지 않는다.
    throw new Error("플래너 서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인해 주세요.");
  }
  if (response.ok && raw) return response;
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("플래너 서버 응답을 읽지 못했습니다.");
  }
  if (!response.ok) {
    if (response.status === 404 && path === "/v2/site-route") {
      throw new Error("백엔드에 길찾기 API가 없습니다. 최신 코드로 백엔드 서버를 다시 시작해 주세요.");
    }
    const message = typeof body?.detail === "string" ? body.detail : "요청을 처리하지 못했습니다.";
    throw new Error(message);
  }
  return body;
}

export function createConversation() {
  return request("/conversations", { method: "POST" });
}

export function sendMessage(conversationId, text, selectedTargetId) {
  return request(`/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...llmRequestHeaders() },
    body: JSON.stringify({
      text,
      request_id: newRequestId(),
      selected_target_id: selectedTargetId || null,
    }),
  });
}

export function loadEvents(conversationId) {
  return request(`/conversations/${conversationId}/events`);
}

/** 장소·시각을 직접 적어 저장한다. 이름만 있으면 서버가 좌표를 찾는다. */
export async function savePlan(plan) {
  const saved = await request(withPlanIds("/plans"), { method: "POST", body: JSON.stringify(plan) });
  rememberPlan(saved.plan.id);
  return saved;
}

export function listLogSessions() {
  return request("/logs/sessions");
}

export function loadLog(sessionId) {
  return request(`/logs/sessions/${sessionId}`);
}

export function deleteLog(sessionId) {
  return request(`/logs/sessions/${sessionId}`, { method: "DELETE" });
}

const post = body => ({ method: "POST", body: JSON.stringify(body) });
export const dashboard = {
  targets: () => request("/targets"),
  // near를 주면 그 근처부터 찾는다. 좌표는 소수 둘째 자리(약 1km)까지만 보낸다.
  places: (query, near) => request("/v2/places?" + new URLSearchParams({ query,
    ...(near && { latitude: near.latitude.toFixed(2), longitude: near.longitude.toFixed(2) }) })),
  // 시각은 밀리초로 받는다. 좌표는 소수 둘째 자리(약 1km)까지만 보낸다.
  weather: ({ latitude, longitude, start, end }) => request("/v2/weather?" + new URLSearchParams({
    latitude: latitude.toFixed(2), longitude: longitude.toFixed(2),
    start: new Date(start).toISOString(), end: new Date(end).toISOString() })),
  siteRoute: input => request("/v2/site-route", post(input)),
  recommend: input => request("/v2/recommendation", post(input)),
  evaluate: input => request("/v2/runs", post(input)),
  course: input => request("/v2/courses", post(input)),
  compareSites: input => request("/v2/site-comparisons", post(input)),
  run: id => request(`/v2/runs/${id}`),
  schedules: () => request(withPlanIds("/v2/schedules")),
  save: async input => {
    const saved = await request("/v2/schedules", post(input));
    rememberPlan(saved.id);
    return saved;
  },
  rename: (id, title) => request(`/v2/schedules/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  record: (id, record, { guest = false } = {}) => request(`/v2/schedules/${id}`, { method: "PATCH", guest, body: JSON.stringify({ record }) }),
  remove: async id => {
    await request(`/v2/schedules/${id}`, { method: "DELETE" });
    forgetPlan(id);
  },
  recheck: id => request(`/v2/schedules/${id}/recheck`, { method: "POST" }),
  // 주인을 확인하려면 로그인 헤더가 필요해서 링크 대신 받아서 내려 준다.
  calendar: async id => (await request(`/v2/schedules/${id}/ics`, { raw: true })).blob(),
  // 아스테리아 대화. 로그인한 계정의 대화만 서버 목록에 있다.
  chats: ({ q = "", offset = 0 } = {}) => request("/v2/asteria/chats?" + new URLSearchParams({ ...(q && { q }), offset })),
  chat: id => request(`/v2/asteria/chats/${id}`),
  updateChat: (id, change) => request(`/v2/asteria/chats/${id}`, { method: "PATCH", body: JSON.stringify(change) }),
  deleteChat: id => request(`/v2/asteria/chats/${id}`, { method: "DELETE" }),
  submit: input => request("/v2/asteria/turns", post(input)),
  batch: id => request(`/v2/asteria/batches/${id}`),
  deleteBatch: id => request(`/v2/asteria/batches/${id}`, { method: "DELETE" }),
};
