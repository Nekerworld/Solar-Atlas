<script>
// 게시물을 보고 '뒤로' 돌아오면 불러 둔 피드와 스크롤 위치를 그대로 되살린다(무한 스크롤의 위치 기억).
// 메뉴의 '홈'처럼 새로 들어오면 처음부터 다시 추천한다.
let saved = null;
</script>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from "vue";
import { useMediaQuery } from "../useMediaQuery";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import PostCard from "../components/PostCard.vue";
import TonightCard from "../components/TonightCard.vue";
import { atlasCall, communityRequest, user } from "../shared";
import { tonightSky } from "../tonight";
import { readInterests } from "../../data/interestTrail";

// 홈 피드: 추천 순서(관심 천체 × 오늘 밤 보이는지 + 인기·최신, 다양성 보정)로 Solar Atlas 모든 모드의 장면을 보여 준다.
// 위쪽 원형 목록은 다가오는 천문 이벤트와 사진이 올라온 천체, 그 아래 '오늘 밤 하늘'과 탐사 기념일 카드.
const router = useRouter();
const posts = ref([]);
const events = ref([]);
const anniversary = ref(null);
const upcoming = computed(() => events.value.filter(event => event.upcoming).slice(0, 3));
const state = reactive({ loading: false, ready: false, error: "", page: 1, done: false });
const sentinel = ref(null);
// 추천(기본) / 팔로잉(팔로우한 관측가의 장면만 최신순)
const feedTab = ref("for-you");
// 레일이 보이는 넓은 화면이면 카드를 오른쪽 레일로 옮겨 첫 게시물이 바로 보이게 한다
const wide = useMediaQuery("(min-width: 1161px)");
let visible = "";
let observer;
// 첫 페이지의 앞쪽 사진들이 다 뜨면 3D 앱에 뒤에서 로딩을 시작해도 된다고 알린다(bootstrap.js)
let announced = false;
async function announceReady() {
  if (announced) return;
  announced = true;
  await nextTick();
  const images = [...document.querySelectorAll(".feed .post .media img")].slice(0, 2);
  await Promise.all(images.map(img => img.decode?.().catch(() => {})));
  window.dispatchEvent(new Event("atlas:page-ready"));
}

async function loadMore() {
  if (state.loading || state.done) return;
  state.loading = true;
  state.error = "";
  try {
    const tab = feedTab.value;
    let data;
    if (tab === "following") {
      data = await communityRequest(`sky-shots/?following=true&page=${state.page}`);
      data.next = data.next ? state.page + 1 : null;
    } else {
      const params = new URLSearchParams({ page: state.page });
      if (visible) params.set("visible", visible);
      const interests = readInterests();
      if (interests.length) params.set("interests", interests.join(","));
      data = await communityRequest(`feed/?${params}`);
    }
    if (tab !== feedTab.value) return;
    posts.value.push(...data.results.map(post => reactive(post)));
    state.page = data.next ?? state.page;
    state.done = !data.next;
    if (state.page === 2 || state.done) announceReady();
  } catch (error) { state.error = error.message; }
  finally { state.loading = false; state.ready = true; }
}

// 오늘(±3일)이 발사·도착 기념일인 탐사 임무
async function findAnniversary() {
  const base = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const response = await fetch(`${base}/api/atlas/chronicle/`).catch(() => null);
  if (!response?.ok) return;
  const { missions = [] } = await response.json();
  const today = new Date();
  const day = date => Math.floor((Date.UTC(today.getFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400_000);
  const hits = missions.map(mission => {
    const date = new Date(mission.timelineDate);
    return Number.isNaN(date.getTime()) ? null : { mission, offset: day(date), years: today.getFullYear() - date.getUTCFullYear() };
  }).filter(hit => hit && Math.abs(hit.offset) <= 3 && hit.years > 0)
    .sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset) || b.years - a.years);
  anniversary.value = hits[0] ?? null;
}
// 이벤트 목록: 종류마다 색·아이콘을 다르게, 이름은 짧게, 아래에 날짜(가까우면 D-n)
const eventName = event => event.title.replace(/^\d{4}(\.\d{2}\.\d{2})? /, "");
const daysUntil = event => Math.round((new Date(`${event.date}T00:00:00`) - new Date(new Date().toDateString())) / 86400_000);
function eventWhen(event) {
  const days = daysUntil(event);
  if (days === 0) return "오늘";
  if (days > 0 && days <= 30) return `D-${days}`;
  const [, month, day] = event.date.split("-").map(Number);
  return `${month}/${day}`;
}
function openMission() {
  if (!atlasCall(router, "openMission", anniversary.value.mission.id)) location.href = `${import.meta.env.BASE_URL}chronicle`;
}

function switchTab(tab) {
  if (feedTab.value === tab) return;
  feedTab.value = tab;
  posts.value = [];
  Object.assign(state, { loading: false, ready: false, error: "", page: 1, done: false });
  void loadMore();
}

const shell = () => document.querySelector(".c-shell");
function restore() {
  const back = Boolean(window.history.state?.forward);
  if (!back || !saved || Date.now() - saved.at > 30 * 60_000) { saved = null; return false; }
  posts.value = saved.posts;
  feedTab.value = saved.tab ?? "for-you";
  Object.assign(state, { page: saved.page, done: saved.done, ready: true });
  visible = saved.visible;
  const top = saved.scroll;
  // 사진이 늦게 떠서 높이가 바뀌어도 자리를 지키도록 몇 번 더 맞춘다
  nextTick(() => { for (const delay of [0, 120, 400]) setTimeout(() => { if (shell()) shell().scrollTop = top; }, delay); });
  announceReady();
  return true;
}
onMounted(async () => {
  const restored = restore();
  communityRequest("events/").then(rows => { events.value = rows; }).catch(() => {});
  void findAnniversary().catch(() => {});
  // 오늘 밤 보이는 천체를 먼저 계산해 추천에 넣는다(계산이 늦으면 그것 없이 시작)
  if (restored) {
    observer = new IntersectionObserver(entries => { if (entries[0].isIntersecting) void loadMore(); }, { rootMargin: "600px" });
    if (sentinel.value) observer.observe(sentinel.value);
    return;
  }
  const sky = await Promise.race([tonightSky(), new Promise(resolve => setTimeout(() => resolve(null), 600))]);
  visible = sky?.bodies.map(body => body.id).join(",") ?? "";
  void loadMore();
  observer = new IntersectionObserver(entries => { if (entries[0].isIntersecting) void loadMore(); }, { rootMargin: "600px" });
  if (sentinel.value) observer.observe(sentinel.value);
});
// 화면이 바뀌기 전에(높이가 줄어 스크롤이 잘리기 전에) 위치를 적어 둔다
onBeforeRouteLeave(() => {
  saved = { tab: feedTab.value, posts: posts.value, page: state.page, done: state.done, visible, scroll: shell()?.scrollTop ?? 0, at: Date.now() };
});
onUnmounted(() => observer?.disconnect());
</script>

<template>
  <div class="feed">
    <!-- 다가오는 천문 이벤트: 게시물보다 낮은 위계의 한 줄 -->
    <nav v-if="upcoming.length" class="upcoming" aria-label="다가오는 천문 이벤트">
      <span class="label">다가오는 하늘</span>
      <RouterLink v-for="event in upcoming" :key="event.key" :to="{ name: 'event', params: { key: event.key } }">
        {{ eventName(event) }} <small :class="{ soon: daysUntil(event) <= 7 }">{{ eventWhen(event) }}</small>
      </RouterLink>
      <RouterLink :to="{ name: 'events' }" class="all">모두</RouterLink>
    </nav>

    <Teleport defer to="#c-rail-cards" :disabled="!wide">
    <TonightCard />

    <section v-if="anniversary" class="anniversary" aria-label="탐사 기념일">
      <h2 class="rail-title">탐사 기념일 · {{ anniversary.offset === 0 ? '오늘' : anniversary.offset > 0 ? `${anniversary.offset}일 뒤` : `${-anniversary.offset}일 전` }}</h2>
      <p class="name">{{ anniversary.mission.title }} {{ anniversary.years }}주년</p>
      <p class="desc">{{ anniversary.mission.cardSummary || anniversary.mission.subtitle || '인류가 우주로 나아간 그날을 크로니클에서 다시 보세요.' }}</p>
      <button type="button" @click="openMission">크로니클에서 보기</button>
    </section>
    </Teleport>

    <h1 class="sr-only">홈 피드</h1>
    <div v-if="user" class="feed-tabs" role="tablist" aria-label="피드 종류">
      <button type="button" role="tab" :aria-selected="feedTab === 'for-you'" @click="switchTab('for-you')">추천</button>
      <button type="button" role="tab" :aria-selected="feedTab === 'following'" @click="switchTab('following')">팔로잉</button>
    </div>
    <PostCard v-for="(post, index) in posts" :key="post.id" :post="post" :eager="index < 2" />

    <div v-if="state.ready && !state.loading && !posts.length && !state.error" class="empty">
      <template v-if="feedTab === 'following'">
        <p>팔로우한 관측가의 장면이 아직 없어요.</p>
        <button type="button" class="link" @click="switchTab('for-you')">추천 피드에서 관측가 찾기</button>
      </template>
      <template v-else>
        <p>아직 올라온 장면이 없어요.</p>
        <RouterLink :to="{ name: 'create' }">첫 장면 올리는 방법 보기</RouterLink>
      </template>
    </div>
    <p v-if="state.error" class="error" role="alert">{{ state.error }} <button type="button" @click="loadMore">다시 시도</button></p>
    <template v-if="state.loading || !state.ready">
      <article v-for="n in (posts.length ? 1 : 2)" :key="`skeleton-${n}`" class="skeleton" role="status" aria-label="장면 불러오는 중">
        <header><i class="sk-avatar" /><div><i class="sk-line w40" /><i class="sk-line w60" /></div></header>
        <i class="sk-media" />
        <div class="sk-body"><i class="sk-line w30" /><i class="sk-line w90" /><i class="sk-line w70" /></div>
      </article>
    </template>
    <p v-else-if="state.done && posts.length" class="muted">모든 장면을 봤어요.</p>
    <div ref="sentinel" aria-hidden="true" />
  </div>
</template>

<style scoped>
.feed { display: grid; gap: 22px; width: min(600px, 100%); margin: 0 auto; }
@media (min-width: 1600px) { .feed { width: min(640px, 100%); } }
.upcoming { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px; padding: 2px 4px; font-size: 13px; color: #c3c9d4; }
.upcoming .label { color: var(--c-muted); }
.upcoming small { color: var(--c-muted); font-size: 12px; }
.upcoming small.soon { color: #e8d3a2; }
.upcoming a:hover { color: #fff; }
.upcoming .all { margin-left: auto; color: var(--c-muted); }
.anniversary .name { margin: 0; font-size: 14px; font-weight: 600; }
.anniversary .desc { margin: 4px 0 0; color: var(--c-muted); font-size: 13px; line-height: 1.5; }
.anniversary button { margin: 8px 0 0; padding: 0; border: 0; background: none; color: var(--c-accent); font-size: 13px; cursor: pointer; }
.anniversary button:hover { text-decoration: underline; }
.rail-title { margin: 0 0 10px; color: var(--c-muted); font-size: 13.5px; font-weight: 600; }
.empty { padding: 48px 0; text-align: center; color: var(--c-muted); }
.empty a, .empty .link { color: var(--c-accent); font-weight: 600; }
.empty .link { border: 0; background: none; font: inherit; cursor: pointer; }
.feed-tabs { display: flex; gap: 22px; padding: 0 4px; border-bottom: 1px solid var(--c-border); }
.feed-tabs button { margin-bottom: -1px; padding: 8px 0 10px; border: 0; border-bottom: 1px solid transparent; background: none; color: var(--c-muted); font: inherit; font-size: 14px; cursor: pointer; }
.feed-tabs button[aria-selected="true"] { border-bottom-color: var(--c-text); color: var(--c-text); font-weight: 600; }
.muted { text-align: center; color: var(--c-muted); }
.error { text-align: center; color: #ff8a8a; }
.error button { border: 0; background: none; color: var(--c-accent); cursor: pointer; }
.skeleton { border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); overflow: hidden; }
.skeleton header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; }
.skeleton header div { flex: 1; display: grid; gap: 6px; }
.skeleton i { display: block; border-radius: 6px; background: linear-gradient(90deg, #ffffff0d 25%, #ffffff1f 50%, #ffffff0d 75%) 0 0 / 200% 100%; animation: shimmer 1.4s linear infinite; }
.sk-avatar { width: 34px; height: 34px; border-radius: 50% !important; }
.sk-media { aspect-ratio: 1; border-radius: 0 !important; }
.sk-body { display: grid; gap: 8px; padding: 14px; }
.sk-line { height: 10px; }
.w30 { width: 30%; } .w40 { width: 40%; } .w60 { width: 60%; } .w70 { width: 70%; } .w90 { width: 90%; }
@keyframes shimmer { to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .skeleton i { animation: none; } }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
