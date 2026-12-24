<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { signOut } from "../api/communityApi";
import CAvatar from "./components/CAvatar.vue";
import CIcon from "./components/CIcon.vue";
import TimelineSky from "../components/chronicle/TimelineSky.vue";
import NebulaSky from "./components/NebulaSky.vue";
import SuggestionRail from "./components/SuggestionRail.vue";
import { atlasBack, ensureSession, inAtlas, refreshUnread, sessionReady, unread, user } from "./shared";
import "./constellation.css";

const route = useRoute();
const router = useRouter();
const moreOpen = ref(false);
const page = ref(null);
const scrollTop = ref(0);
// 맨 아래에 닿은 뒤에도 휠·터치로 더 내리면 배경만 계속 흘러간다. 스크롤 범위에는 들어가지 않는 가상 거리
const drift = ref(0);
const scrollY = computed(() => scrollTop.value + drift.value);
const atBottom = el => el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
function pushDrift(delta) {
  const el = page.value;
  if (!el) return;
  // 위로 올리면 곧바로 게시물이 다시 올라온다. 흘러간 거리는 그대로 두어 배경이 튀지 않고 이어서 움직인다
  if (delta > 0 && atBottom(el)) drift.value += delta;
}
const onWheel = event => pushDrift(event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY);
let touchY = null;
const onTouchStart = event => { touchY = event.touches[0]?.clientY ?? null; };
function onTouchMove(event) {
  const y = event.touches[0]?.clientY;
  if (touchY == null || y == null) return;
  pushDrift(touchY - y);
  touchY = y;
}
watch(() => route.path, () => { drift.value = 0; });
// 피드 밖의 페이지(게시물·탐색 등)로 바로 들어왔으면 화면이 뜬 직후 3D 로딩을 시작해도 된다고 알린다
watch(sessionReady, ready => {
  if (ready && route.name !== "feed") void firstPhotos().then(() => window.dispatchEvent(new Event("atlas:page-ready")));
}, { immediate: true });
const integrated = inAtlas(router);
// 3D 앱 안에서 열렸으면 Solar Atlas로 돌아가기는 페이지 이동 없이 그 모드로 돌아간다.
const atlasHome = `${import.meta.env.BASE_URL}universe`;
function backToAtlas(event) {
  if (!integrated) return;
  event.preventDefault();
  moreOpen.value = false;
  atlasBack();
}
const showRail = computed(() => route.name === "feed");
const nav = computed(() => [
  { name: "feed", label: "홈", icon: "home" },
  { name: "search", label: "검색", icon: "search" },
  { name: "explore", label: "탐색", icon: "explore" },
  { name: "events", label: "같은 하늘 아래", icon: "sky" },
  { name: "challenge", label: "이번 주 챌린지", icon: "trophy" },
  ...(user.value ? [{ name: "notifications", label: "알림", icon: "bell", badge: unread.value }] : []),
  { name: "create", label: "만들기", icon: "create" },
]);
// 알림 뱃지: 로그인·화면 이동 때와 1분마다 다시 센다
watch([user, () => route.name], () => { void refreshUnread(); }, { immediate: true });
const unreadTimer = setInterval(() => { if (!document.hidden) void refreshUnread(); }, 60_000);

const previousTitle = document.title;
let releaseEscape;
onMounted(async () => {
  document.title = "Constellation · Solar Atlas";
  document.documentElement.classList.add("constellation-page");
  if (integrated) releaseEscape = await import("./atlasBridge").then(bridge => bridge.holdEscape());
  void ensureSession();
});
onUnmounted(() => {
  document.title = previousTitle;
  releaseEscape?.();
  clearInterval(unreadTimer);
});
// 3D 앱 위에서는 이 영역이 스크롤되므로 페이지를 옮길 때 직접 맨 위로 올린다(뒤로 가기는 브라우저가 기억한 자리 대신 맨 위).
watch(() => route.path, () => page.value?.scrollTo({ top: 0 }));

async function logout() {
  moreOpen.value = false;
  try { await signOut(); } finally { router.push({ name: "feed" }); }
}

// 첫 화면의 사진이 뜬 뒤에 3D 로딩을 시작하게 한다. 같이 시작하면 모델 파일들이 연결을 차지해 사진이 몇 초씩 밀린다
async function firstPhotos() {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let images = [];
  for (let i = 0; i < 10 && !images.length; i += 1) {
    await wait(200);
    images = [...document.querySelectorAll(".c-main img")].slice(0, 9);
  }
  await Promise.race([Promise.all(images.map(img => img.decode().catch(() => {}))), wait(2500)]);
}
</script>

<template>
  <div ref="page" class="c-shell" :class="{ 'with-rail': showRail, wide: route.name === 'post' }" @scroll.passive="scrollTop = $event.target.scrollTop"
    @wheel.passive="onWheel" @touchstart.passive="onTouchStart" @touchmove.passive="onTouchMove">
    <div class="c-sky" aria-hidden="true"><NebulaSky :scroll-y="scrollY" /><TimelineSky :scroll-y="scrollY" :intensity="2" :density="2.2" /></div>
    <nav class="c-side" aria-label="Constellation 메뉴">
      <RouterLink :to="{ name: 'feed' }" class="c-logo">Constellation</RouterLink>
      <RouterLink :to="{ name: 'feed' }" class="c-logo-mark" aria-label="Constellation 홈"><CIcon name="sky" :size="26" /></RouterLink>
      <ul>
        <li v-for="item in nav" :key="item.name">
          <RouterLink :to="{ name: item.name }" class="c-nav-item" :class="{ active: route.name === item.name }">
            <span class="c-icon-wrap"><CIcon :name="item.icon" :filled="route.name === item.name && item.icon === 'home'" /><i v-if="item.badge" class="c-badge" :aria-label="`읽지 않은 알림 ${item.badge}개`">{{ item.badge > 9 ? '9+' : item.badge }}</i></span><span>{{ item.label }}</span>
          </RouterLink>
        </li>
        <li>
          <RouterLink :to="{ name: user ? 'profile' : 'login' }" class="c-nav-item" :class="{ active: ['profile', 'login'].includes(route.name) }">
            <CAvatar v-if="user" :name="user.username" :size="26" /><CIcon v-else name="user" />
            <span>{{ user ? '프로필' : '로그인' }}</span>
          </RouterLink>
        </li>
        <li>
          <a :href="atlasHome" class="c-nav-item" @click="backToAtlas"><CIcon name="planet" /><span>Solar Atlas</span></a>
        </li>
      </ul>
      <p v-if="!user" class="c-guest">게스트로 둘러보는 중 · <RouterLink :to="{ name: 'login' }">로그인</RouterLink></p>
      <div class="c-more">
        <button type="button" class="c-nav-item" :aria-expanded="moreOpen" @click="moreOpen = !moreOpen">
          <CIcon name="more" /><span>더 보기</span>
        </button>
        <div v-if="moreOpen" class="c-more-menu">
          <a :href="atlasHome" @click="backToAtlas"><CIcon name="planet" :size="18" />Solar Atlas로 돌아가기</a>
          <button v-if="user" type="button" @click="logout">로그아웃</button>
        </div>
      </div>
    </nav>

    <!-- 피드와 추천 레일을 한 덩어리로 묶어 가운데에 둔다(넓은 화면에서 양옆 빈 띠가 생기지 않게) -->
    <div class="c-stage">
      <main class="c-main">
        <RouterView v-if="sessionReady" />
        <p v-else class="c-status" role="status">불러오는 중…</p>
      </main>
      <div v-if="showRail && sessionReady" class="c-rail">
        <!-- 넓은 화면에서 피드의 '오늘 밤 하늘'·기념일 카드가 이곳으로 옮겨 온다 -->
        <div id="c-rail-cards" class="c-rail-cards" />
        <SuggestionRail />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 3D 앱 위에 덮일 때도 단독 페이지일 때도 같은 화면: 창 전체를 덮는 스크롤 영역 */
.c-shell {
  position: fixed; inset: 0; z-index: 1000; overflow-y: auto; overscroll-behavior: contain;
  display: grid; grid-template-columns: 244px minmax(0, 1fr); align-items: start;
  background: var(--c-bg); color: var(--c-text);
}
/* 크로니클 연대표와 같은 은은한 별·별똥별 배경. 스크롤 영역 뒤에 고정 */
.c-sky { position: fixed; inset: 0; z-index: 0; pointer-events: none; }
.c-side, .c-stage { position: relative; z-index: 1; }
.c-stage { display: flex; justify-content: center; align-items: flex-start; gap: 32px; min-width: 0; }
.c-side {
  position: sticky; top: 0; height: 100dvh; box-sizing: border-box; display: flex; flex-direction: column;
  padding: 26px 12px 20px; border-right: 1px solid var(--c-border); background: var(--c-bg);
}
.c-logo { padding: 6px 12px 28px; font-size: 25px; font-weight: 700; letter-spacing: -.02em;
  background: linear-gradient(90deg, #e9efff, #a9c3ff 55%, #c8a6ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.c-logo-mark { display: none; }
.c-side ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.c-nav-item {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 12px; border: 0; border-radius: 10px;
  background: none; font-size: 16px; text-align: left; cursor: pointer;
}
.c-icon-wrap { position: relative; display: grid; }
.c-badge { position: absolute; top: -6px; right: -8px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: var(--c-like); color: #fff; font: 700 10px/16px system-ui, sans-serif; font-style: normal; text-align: center; }
.c-nav-item:hover { background: var(--c-elevated); }
.c-nav-item.active { font-weight: 700; }
.c-guest { margin: auto 12px 12px; color: var(--c-muted); font-size: 12.5px; line-height: 1.6; }
.c-guest a { color: var(--c-accent); }
.c-guest + .c-more { margin-top: 0; }
.c-more { margin-top: auto; position: relative; }
.c-more-menu {
  position: absolute; bottom: 56px; left: 0; width: 240px; padding: 8px; border: 1px solid var(--c-border);
  border-radius: 14px; background: var(--c-elevated); box-shadow: 0 16px 40px #000a; display: grid;
}
.c-more-menu > * { display: flex; align-items: center; gap: 10px; padding: 12px; border: 0; border-radius: 8px; background: none; text-align: left; cursor: pointer; }
.c-more-menu > *:hover { background: #ffffff10; }
.c-main { flex: 1 1 auto; min-width: 0; max-width: 935px; padding: 24px 20px 60px; }
.with-rail .c-main { flex: 0 1 640px; }
.wide .c-main { max-width: 1500px; padding-block: 24px; }
.c-status { text-align: center; color: var(--c-muted); }
.c-rail { position: sticky; top: 0; flex: 0 0 300px; display: grid; gap: 28px; align-content: start; max-height: 100dvh; box-sizing: border-box; overflow-y: auto; padding: 24px 0 24px; scrollbar-width: none; }
.c-rail-cards { display: grid; gap: 28px; }
.c-rail-cards:empty { display: none; }

@media (max-width: 1160px) {
  .c-rail { display: none; }
}
@media (max-width: 860px) {
  .c-shell, .c-shell.with-rail { grid-template-columns: 76px minmax(0, 1fr); }
  .c-logo, .c-nav-item span:not(.c-icon-wrap) { display: none; }
  .c-logo-mark { display: grid; place-items: center; padding: 6px 0 26px; }
  .c-nav-item { justify-content: center; }
}
</style>
