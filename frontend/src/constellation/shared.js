import { computed, ref } from "vue";
import { communityImage, communityRequest, communitySession, restoreCommunitySession } from "../api/communityApi";

export const user = computed(() => communitySession.value?.user ?? null);
export const sessionReady = ref(false);
let restoring = null;
export function ensureSession() {
  restoring ??= restoreCommunitySession().catch(() => {}).finally(() => { sessionReady.value = true; });
  return restoring;
}

export const imageUrl = communityImage;
export { communityRequest };

/** 3D 앱에서 이 사진의 하늘을 그대로 여는 주소(앱이 ?sky-shot=ID를 읽는다). 단독 페이지에서 쓰는 일반 링크다. */
export const skyAppUrl = id => `${import.meta.env.BASE_URL}universe?sky-shot=${id}`;

/** 3D 앱 라우터 안에서 열렸는가(그렇다면 Solar Atlas 이동은 페이지를 새로 불러오지 않는다). */
export const inAtlas = router => router.hasRoute("mode-solar");
const bridge = () => import("./atlasBridge");
export const atlasBack = () => bridge().then(module => module.backToAtlas());
/** 3D 앱 안에서만 되는 동작을 부른다(단독 페이지면 false). */
export function atlasCall(router, name, ...args) {
  if (!inAtlas(router)) return false;
  void bridge().then(module => module[name](router, ...args));
  return true;
}
/** "이 장면 열기": 앱 안이면 그 모드로 바로, 단독 페이지면 링크 그대로 3D 앱을 연다. */
export function openSky(event, router, post, options) {
  if (!inAtlas(router)) return;
  event?.preventDefault();
  const photo = event?.currentTarget?.closest("article")?.querySelector(".media img");
  void bridge().then(module => module.openScene(router, post, options, photo));
}

export const MODE_LABELS = {
  ground: "Planetarium", solar: "Universe", odyssey: "Odyssey", genesis: "Genesis", sandbox: "Sandbox", chronicle: "Chronicle",
  photo: "Photo",
};
export const OPEN_LABELS = {
  ground: "이 하늘 열기", solar: "우주에서 보기", odyssey: "여기서 비행", genesis: "이 별 재생", sandbox: "레시피 열기", chronicle: "임무 장면 열기",
  photo: "그날 밤 하늘 열기",
};
/** 3D 앱에서 다시 열 장면이 있는가. 직접 찍은 사진은 EXIF로 하늘을 연결했을 때만 있다. */
export const canOpenScene = post => post.mode !== "photo" || Boolean(post.sky);
export const REASON_LABELS = { tonight: "오늘 밤 보여요", interest: "관심 천체", popular: "인기", following: "팔로잉" };

/** 게시물 아래 한 줄 설명: 모드마다 장면의 핵심 상태 */
export function sceneSummary(post) {
  const { mode, sky, scene } = post;
  if (mode === "ground" || !mode) return sky ? `${siteName(sky)} · ${coords(sky)}` : "";
  if (mode === "photo") return sky ? `${coords(sky)} 근처 하늘` : "직접 찍은 사진";
  if (mode === "solar") return scene?.focusedBody ? `${scene.focusedBody} 주변` : "우주";
  if (mode === "genesis") return scene ? `${Number(scene.mass).toPrecision(3)} M☉ 별 · ${Number(scene.ageGyr ?? 0).toFixed(2)} Gyr` : "";
  if (mode === "sandbox") return scene ? `천체 ${scene.bodies?.length ?? 0}개 · ${Number(scene.elapsedYears ?? 0).toFixed(1)}년 경과` : "";
  if (mode === "chronicle") return scene?.title ?? "";
  if (mode === "odyssey") return [scene?.name, scene?.landing && `${scene.landing} 착륙`].filter(Boolean).join(" · ");
  return "";
}
export const postUrl = id => `${location.origin}${import.meta.env.BASE_URL}constellation/p/${id}`;

const relative = new Intl.RelativeTimeFormat("ko", { numeric: "auto" });
export function timeAgo(iso) {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps = [[60, "second"], [60, "minute"], [24, "hour"], [7, "day"], [4.345, "week"], [12, "month"], [Infinity, "year"]];
  let value = seconds;
  for (const [size, unit] of steps) {
    if (Math.abs(value) < size) return relative.format(Math.round(value), unit);
    value /= size;
  }
  return "";
}

export function avatarHue(name = "") {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % 360;
}

const BODY_NAMES = {
  earth: "지구", moon: "달", mars: "화성", mercury: "수성", venus: "금성", io: "이오", europa: "유로파",
  ganymede: "가니메데", callisto: "칼리스토", titan: "타이탄", enceladus: "엔셀라두스", pluto: "명왕성",
};
export const siteName = sky => BODY_NAMES[sky?.body] ?? sky?.body ?? "";
export const coords = sky => sky
  ? `${Math.abs(sky.lat).toFixed(2)}°${sky.lat < 0 ? "S" : "N"} ${Math.abs(sky.lon).toFixed(2)}°${sky.lon < 0 ? "W" : "E"}`
  : "";

/** 좋아요를 바로 반영하고, 실패하면 되돌린다. */
export async function toggleLike(post) {
  const before = { liked: post.liked, likes_count: post.likes_count };
  post.liked = !post.liked;
  post.likes_count += post.liked ? 1 : -1;
  try {
    const data = await communityRequest(`sky-shots/${post.id}/like/`, { method: post.liked ? "PUT" : "DELETE" });
    Object.assign(post, data);
  } catch (error) {
    Object.assign(post, before);
    throw error;
  }
}

/** 저장(북마크)을 바로 반영하고, 실패하면 되돌린다. */
export async function toggleSave(post) {
  const before = post.saved;
  post.saved = !post.saved;
  try {
    await communityRequest(`sky-shots/${post.id}/save/`, { method: post.saved ? "PUT" : "DELETE" });
  } catch (error) {
    post.saved = before;
    throw error;
  }
}

// 읽지 않은 알림 수(왼쪽 메뉴 뱃지). 화면을 옮길 때와 1분마다 다시 센다.
export const unread = ref(0);
export async function refreshUnread() {
  if (!user.value) { unread.value = 0; return; }
  try { unread.value = (await communityRequest("notifications/unread/")).unread; } catch { /* 다음에 다시 센다 */ }
}
