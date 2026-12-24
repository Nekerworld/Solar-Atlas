import { ref } from "vue";
import { communityRequest, communitySession } from "../api/communityApi";
import { resetBrowserProfile } from "../api/atlas";
import { reloadOdysseyProgress } from "./odysseyProgress";

/** 로그인(또는 게스트 선택)이 끝나 계정 기록이 브라우저에 준비됐는가. 그 전에는 기록을 읽는 UI를 띄우지 않는다 */
export const accountReady = ref(false);

// Solar Atlas 계정 동기화: 이 브라우저에만 있던 개인 기록을 로그인한 계정에 묶는다.
// 앱 모듈은 불러올 때 localStorage를 읽으므로, 앱을 띄우기 전에 계정의 기록을 브라우저에 먼저 채운다(hydrate).
// 이후 앱이 해당 키를 저장하면 잠시 모았다가 계정으로 올린다.
const PROFILE = "solarAtlas.profile.v1"; // 서버 기록(천체 발견·샌드박스 슬롯)의 주인 ID. 계정마다 하나로 맞춘다
const KEYS = {
  odyssey: "solar-atlas:odyssey-progress:v1",
  sandboxBodies: "atlas-sandbox-bodies-v1",
  observationSites: "atlas.observationSites",
  musicFavorites: "solarAtlas.musicFavorites",
  interestTrail: "solarAtlas.interestTrail",
};
const eggsKey = () => `solarAtlas.codex.seenEggs.${localStorage.getItem(PROFILE) ?? ""}`;
const storageKey = key => key === "codexEggs" ? eggsKey() : KEYS[key];
const SYNCED = [...Object.keys(KEYS), "codexEggs"];

function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(storageKey(key)) ?? "null"); } catch { return null; }
}
const upload = (key, value) => communityRequest("accounts/me/data/", { method: "PUT", body: { key, value } });

/** 로그인 직후, 앱을 띄우기 전에 부른다. 계정에 있는 기록은 브라우저로, 계정에 없고 브라우저에만 있는 기록은 계정으로. */
export async function hydrateAccount() {
  const remote = await communityRequest("accounts/me/data/");
  if (typeof remote.profile === "string") localStorage.setItem(PROFILE, remote.profile);
  else {
    const profile = localStorage.getItem(PROFILE) ?? crypto.randomUUID();
    localStorage.setItem(PROFILE, profile);
    await upload("profile", profile);
  }
  await Promise.all(SYNCED.map(async key => {
    if (remote[key] != null) localStorage.setItem(storageKey(key), JSON.stringify(remote[key]));
    else {
      const local = readLocal(key);
      if (local != null) await upload(key, local).catch(() => {});
    }
  }));
  resetBrowserProfile();
  reloadOdysseyProgress();
  watchLocalChanges();
}

let watching = false;
const timers = new Map();
function watchLocalChanges() {
  if (watching) return;
  watching = true;
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function setItem(name, value) {
    original.call(this, name, value);
    if (this !== window.localStorage || !communitySession.value) return;
    const key = SYNCED.find(item => storageKey(item) === name);
    if (!key) return;
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => { timers.delete(key); void upload(key, readLocal(key)).catch(() => {}); }, 800));
  };
}

/** 로그아웃: 다음 사람(게스트)이 이 계정의 기록을 보지 않도록 브라우저에 채웠던 기록을 지운다. */
export function forgetAccount() {
  for (const key of SYNCED) localStorage.removeItem(storageKey(key));
  localStorage.removeItem(PROFILE);
  sessionStorage.removeItem(GUEST_KEY);
}

const GUEST_KEY = "solarAtlas.guest";
export const isGuest = () => sessionStorage.getItem(GUEST_KEY) === "1";
export const enterAsGuest = () => sessionStorage.setItem(GUEST_KEY, "1");
