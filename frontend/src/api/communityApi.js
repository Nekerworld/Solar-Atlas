import { shallowRef } from "vue";
import { sameSiteApiOrigin } from "./loopbackOrigin";

// 페이지가 localhost, API가 127.0.0.1처럼 루프백 이름만 다르면 같은 이름으로 맞춘다(갱신 토큰 쿠키가 같은 사이트여야 오간다)
// 개발 서버에서는 Constellation만 배포 서버의 것을 쓴다. 개발 서버가 이 경로를 배포 서버로 넘긴다(communityProxy.js)
const remotePrefix = import.meta.env.VITE_COMMUNITY_PROXY || "";
const origin = remotePrefix || sameSiteApiOrigin((import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, ""),
  typeof location === "undefined" ? "" : location.hostname);
// 보안: 갱신 토큰은 서버가 HttpOnly 쿠키로만 다루고(자바스크립트가 읽을 수 없다), 5분짜리 접근 토큰은 메모리에만 둔다.
// localStorage에는 비밀이 아닌 "로그인 상태 표시(epoch)"만 남겨 탭끼리 로그인·로그아웃을 맞춘다.
const stateKey = "solarAtlas.communityAuth";
const legacyRefreshKey = "solarAtlas.communityRefresh"; // 이전 버전이 갱신 토큰을 그대로 두던 자리
const legacySessionKey = "solarAtlas.communitySession";
const lockName = "solarAtlas.communityAuth";

function readState() {
  try { return JSON.parse(window.localStorage.getItem(stateKey)); } catch { return memoryState; }
}
let memoryState = null;
function saveState(value) {
  memoryState = value;
  try {
    if (value) window.localStorage.setItem(stateKey, JSON.stringify(value));
    else window.localStorage.removeItem(stateKey);
  } catch { /* 저장소를 못 쓰면 이 탭 안에서만 로그인 상태를 기억한다 */ }
}
function takeLegacyRefresh() {
  try {
    window.sessionStorage.removeItem(legacySessionKey);
    const legacy = JSON.parse(window.localStorage.getItem(legacyRefreshKey));
    window.localStorage.removeItem(legacyRefreshKey);
    return typeof legacy?.refresh === "string" ? legacy.refresh : null;
  } catch { return null; }
}

export const communitySession = shallowRef(null);
export const communityPanel = shallowRef(null);
export const communityImage = path => origin + path;

export function openCommunity(panel = { kind: "feed" }) { communityPanel.value = panel; }

function setSession(session) {
  communitySession.value = session;
}

function messages(value) {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(messages);
  return [];
}

async function request(path, { method = "GET", body, access } = {}) {
  const account = path.startsWith("accounts/");
  const headers = { Accept: "application/json" };
  // X-Atlas-Client: 쿠키를 쓰는 토큰 요청을 다른 사이트가 흉내 내지 못하게 하는 표시(CSRF 방어, community/auth.py).
  // 사용자 정의 헤더는 CORS 사전 요청을 부르므로 계정 요청에만 붙인다.
  if (account) headers["X-Atlas-Client"] = "1";
  if (access) headers.Authorization = `Bearer ${access}`;
  const multipart = body instanceof FormData;
  if (body && !multipart) headers["Content-Type"] = "application/json";
  // 네트워크가 끊기면 브라우저 문장("Failed to fetch") 대신 쉬운 안내를 보여 준다
  const res = await fetch(`${origin}/api/v1/${path}`, {
    method, headers, body: body && !multipart ? JSON.stringify(body) : body,
    // 갱신 토큰 쿠키는 accounts/ 경로에만 걸려 있으니 그 요청에만 쿠키를 싣는다
    credentials: account ? "include" : "same-origin",
  }).catch(() => {
    const error = new Error("서버에 연결하지 못했어요. 인터넷 연결을 확인하고 잠시 뒤 다시 시도해 주세요.");
    error.status = 0;
    throw error;
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const details = data?.detail ?? data?.non_field_errors ?? data;
    const error = new Error(messages(details).join(" ") || (res.status >= 500
      ? "서버에 잠깐 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요."
      : "요청을 처리하지 못했어요. 다시 시도해 주세요."));
    error.status = res.status;
    error.fields = Object.fromEntries(Object.entries(data ?? {})
      .filter(([key]) => !["detail", "code", "non_field_errors"].includes(key))
      .map(([key, value]) => [key, messages(value).join(" ")]));
    throw error;
  }
  return data;
}

function authLock(action) {
  return navigator.locks?.request ? navigator.locks.request(lockName, action) : action();
}

// 쿠키의 갱신 토큰으로 새 접근 토큰을 받는다. 탭끼리 동시에 돌리면 회전된 토큰을 서로 무효로 만들므로 잠금 안에서만 부른다.
async function rotate(epoch, legacyRefresh) {
  const tokens = await request("accounts/refresh/", { method: "POST", body: legacyRefresh ? { refresh: legacyRefresh } : {} });
  if (readState()?.epoch !== epoch) return null;
  const user = await request("accounts/me/", { access: tokens.access });
  if (readState()?.epoch !== epoch) return null;
  const session = { access: tokens.access, user, epoch };
  setSession(session);
  return session;
}

let refreshRequest;
function refresh(expectedEpoch, expiredAccess, legacyRefresh) {
  if (refreshRequest) return refreshRequest;
  refreshRequest = Promise.resolve(authLock(async () => {
    const state = readState();
    if (!state || state.epoch !== expectedEpoch) return null;
    const current = communitySession.value;
    if (current?.epoch === expectedEpoch && current.access && current.access !== expiredAccess) return current;
    try { return await rotate(expectedEpoch, legacyRefresh); }
    catch (error) {
      if (error.status === 401 && readState()?.epoch === expectedEpoch) {
        saveState(null);
        setSession(null);
      }
      throw error;
    }
  })).finally(() => { refreshRequest = null; });
  return refreshRequest;
}

export async function restoreCommunitySession() {
  // 이전 버전에서 넘어온 사용자: 남아 있던 갱신 토큰을 한 번만 서버에 보내 쿠키로 옮기고 저장소에서 지운다
  const legacy = takeLegacyRefresh();
  if (legacy && !readState()) saveState({ epoch: crypto.randomUUID() });
  const state = readState();
  if (!state) { setSession(null); return; }
  if (communitySession.value?.epoch === state.epoch) return;
  await refresh(state.epoch, undefined, legacy);
}

// 챗봇 기록은 계정별로 나뉜다. 로그인하지 않았으면 "guest".
export const accountKey = () => communitySession.value?.user?.id != null ? `user-${communitySession.value.user.id}` : "guest";

// 로컬 백엔드가 알아보는 계정. 배포 서버 계정으로 로그인한 개발 화면은 로그인 헤더를 보내지 않으므로 비로그인과 같다.
export const backendAccountKey = () => remotePrefix ? "guest" : accountKey();

function expiresSoon(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return !payload.exp || payload.exp * 1000 < Date.now() + 30_000;
  } catch { return true; }
}

// 아틀라스·아스테리아 요청에 붙일 로그인 헤더. 접근 토큰이 곧 만료되면(또는 force) 먼저 갱신한다.
// 개발 서버에서 배포 서버 계정으로 로그인했으면 붙이지 않는다. 로컬 백엔드는 그 토큰을 확인할 수 없어 401로 거절한다.
export async function authHeaders(force = false) {
  if (remotePrefix) return {};
  let session = communitySession.value;
  if (!session?.access) return {};
  if (force || expiresSoon(session.access)) {
    try { session = await refresh(session.epoch, session.access); } catch { return {}; }
  }
  return session?.access ? { Authorization: `Bearer ${session.access}` } : {};
}

export async function communityRequest(path, options = {}) {
  const session = communitySession.value;
  try { return await request(path, { ...options, access: session?.access }); }
  catch (error) {
    if (error.status !== 401 || !session?.epoch) throw error;
    const renewed = await refresh(session.epoch, session.access);
    if (!renewed || renewed.epoch !== session.epoch) throw error;
    return request(path, { ...options, access: renewed.access });
  }
}

export async function signIn(credentials, signup) {
  if (signup) await request("accounts/signup/", { method: "POST", body: credentials });
  await authLock(async () => {
    const tokens = await request("accounts/login/", { method: "POST", body: credentials });
    const user = await request("accounts/me/", { access: tokens.access });
    const epoch = crypto.randomUUID();
    saveState({ epoch });
    setSession({ access: tokens.access, user, epoch });
  });
}

export async function signOut() {
  await authLock(async () => {
    try { await request("accounts/logout/", { method: "POST" }); }
    finally {
      // 서버에 닿지 못했어도 이 브라우저의 로그인 상태는 지운다(쿠키는 하루 뒤 만료된다)
      saveState(null);
      setSession(null);
    }
  });
}

if (typeof window !== "undefined") {
  // 다른 탭에서 로그인·로그아웃하면 이 탭도 따라간다
  window.addEventListener("storage", event => {
    if (event.key !== stateKey) return;
    const state = readState();
    if (state?.epoch === communitySession.value?.epoch) return;
    setSession(null);
    if (state) void restoreCommunitySession().catch(() => {});
  });
}
