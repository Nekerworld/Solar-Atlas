<script setup>
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import CAvatar from "../components/CAvatar.vue";
import ModeBadge from "../components/ModeBadge.vue";
import PostGrid from "../components/PostGrid.vue";
import ProfileConstellation from "../components/ProfileConstellation.vue";
import { atlasCall, communityRequest, inAtlas, MODE_LABELS, user } from "../shared";

// 프로필: 별자리(기록한 천체를 이은 그림), 장면 격자(모드별로 거를 수 있다), 관측 컬렉션(도감 채우기), 내 리뷰. username이 없으면 내 프로필.
const props = defineProps({ username: { type: String, default: "" } });
const router = useRouter();
const name = computed(() => props.username || user.value?.username || "");
const mine = computed(() => Boolean(user.value) && name.value === user.value.username);
const tab = ref("photos");
const modeFilter = ref("");
const posts = ref([]);
const collections = ref([]);
const reviews = ref([]);
const picks = ref(null); // 내 별점(4점 이상) 기반 추천: { missions, objects }
const integrated = inAtlas(router);
const openMission = id => atlasCall(router, "openMission", id);
const saved = ref([]);
const social = ref(null);
const followBusy = ref(false);
const followList = ref(null);
const total = ref(0);
const error = ref("");
const likes = computed(() => posts.value.reduce((sum, post) => sum + post.likes_count, 0));
const modes = computed(() => [...new Set(posts.value.map(post => post.mode))]);
const shown = computed(() => modeFilter.value ? posts.value.filter(post => post.mode === modeFilter.value) : posts.value);
const completed = computed(() => collections.value.filter(row => row.done === row.goal).length);

async function load() {
  if (!name.value) { router.replace({ name: "login", query: { next: "/constellation/me" } }); return; }
  error.value = "";
  tab.value = "photos";
  modeFilter.value = "";
  reviews.value = [];
  picks.value = null;
  saved.value = [];
  followList.value = null;
  social.value = null;
  communityRequest(`users/${encodeURIComponent(name.value)}/`).then(data => { social.value = data; }).catch(() => {});
  try {
    const [shots, rows] = await Promise.all([
      communityRequest(`sky-shots/?author=${encodeURIComponent(name.value)}`),
      communityRequest(`collections/?user=${encodeURIComponent(name.value)}`),
    ]);
    posts.value = shots.results;
    total.value = shots.count;
    collections.value = rows;
  } catch (err) { error.value = err.status === 404 ? "사용자를 찾을 수 없어요." : err.message; }
}
watch(name, load, { immediate: true });
async function toggleFollow() {
  if (!user.value) { router.push({ name: "login", query: { next: router.currentRoute.value.fullPath } }); return; }
  followBusy.value = true;
  try {
    social.value = await communityRequest(`users/${encodeURIComponent(name.value)}/follow/`, { method: social.value?.is_following ? "DELETE" : "PUT" });
  } catch (err) { error.value = err.message; }
  finally { followBusy.value = false; }
}
async function showFollows(relation) {
  try { followList.value = { relation, names: await communityRequest(`users/${encodeURIComponent(name.value)}/${relation}/`) }; }
  catch (err) { error.value = err.message; }
}
watch(tab, async value => {
  if (value === "saved" && mine.value && !saved.value.length) {
    try { saved.value = (await communityRequest("accounts/me/saved/")).results; } catch (err) { error.value = err.message; }
    return;
  }
  if (value !== "reviews" || reviews.value.length || !mine.value) return;
  try {
    const [rows, recommended] = await Promise.all([communityRequest("accounts/me/reviews/"), communityRequest("recommendations/mine/").catch(() => null)]);
    reviews.value = rows.results;
    picks.value = recommended;
  } catch (err) { error.value = err.message; }
});
</script>

<template>
  <section v-if="name" class="profile">
    <header>
      <CAvatar :name="name" :size="120" ring />
      <div>
        <div class="title-row">
          <h1>{{ name }}</h1>
          <button v-if="social && !social.is_me" type="button" class="follow" :class="{ on: social.is_following }" :disabled="followBusy" @click="toggleFollow">{{ social.is_following ? '팔로잉' : '팔로우' }}</button>
          <RouterLink v-else-if="mine" :to="{ name: 'share-record' }" class="follow">탐사 기록 공유</RouterLink>
        </div>
        <ul class="counts">
          <li>장면 <b>{{ total }}</b></li>
          <li><button type="button" @click="showFollows('followers')">팔로워 <b>{{ social?.followers ?? 0 }}</b></button></li>
          <li><button type="button" @click="showFollows('following')">팔로잉 <b>{{ social?.following ?? 0 }}</b></button></li>
          <li>받은 좋아요 <b>{{ likes }}</b></li>
          <li>완성한 컬렉션 <b>{{ completed }}/{{ collections.length }}</b></li>
        </ul>
        <p class="modes"><ModeBadge v-for="mode in modes" :key="mode" :mode="mode" /></p>
      </div>
    </header>
    <div v-if="followList" class="follow-list">
      <div class="head"><b>{{ followList.relation === 'followers' ? '팔로워' : '팔로잉' }}</b><button type="button" aria-label="닫기" @click="followList = null">✕</button></div>
      <p v-if="!followList.names.length" class="note">아직 없어요.</p>
      <RouterLink v-for="person in followList.names" :key="person" :to="{ name: 'user', params: { username: person } }" @click="followList = null">
        <CAvatar :name="person" :size="28" />{{ person }}
      </RouterLink>
    </div>
    <ProfileConstellation :username="name" :mine="mine" />
    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="tab === 'photos'" @click="tab = 'photos'">장면</button>
      <button type="button" role="tab" :aria-selected="tab === 'collections'" @click="tab = 'collections'">컬렉션</button>
      <button v-if="mine" type="button" role="tab" :aria-selected="tab === 'saved'" @click="tab = 'saved'">저장됨</button>
      <button v-if="mine" type="button" role="tab" :aria-selected="tab === 'reviews'" @click="tab = 'reviews'">리뷰</button>
    </div>
    <p v-if="error" class="note" role="alert">{{ error }}</p>

    <template v-if="tab === 'photos'">
      <div v-if="modes.length > 1" class="mode-filter">
        <button type="button" :aria-pressed="!modeFilter" @click="modeFilter = ''">전체</button>
        <button v-for="mode in modes" :key="mode" type="button" :aria-pressed="modeFilter === mode" @click="modeFilter = mode">{{ MODE_LABELS[mode] }}</button>
      </div>
      <PostGrid :posts="shown" />
      <p v-if="!posts.length" class="note">아직 올린 장면이 없어요. <RouterLink v-if="mine" :to="{ name: 'create' }">올리는 방법</RouterLink></p>
    </template>

    <template v-else-if="tab === 'saved'">
      <p class="note small">저장한 장면은 나만 볼 수 있어요.</p>
      <PostGrid :posts="saved" />
      <p v-if="!saved.length" class="note">저장한 장면이 없어요. 마음에 드는 장면의 책갈피를 눌러 보세요.</p>
    </template>

    <ul v-else-if="tab === 'collections'" class="collections">
      <li v-for="row in collections" :key="row.id" :class="{ complete: row.done === row.goal }">
        <div class="head"><b>{{ row.title }}</b><span>{{ row.done }} / {{ row.goal }}</span></div>
        <p>{{ row.description }}</p>
        <div class="bar"><i :style="{ width: `${(row.done / row.goal) * 100}%` }" /></div>
        <ul class="items">
          <li v-for="item in row.items" :key="item.key" :class="{ done: item.done }">{{ item.done ? '★' : '☆' }} {{ item.label }}</li>
        </ul>
      </li>
    </ul>

    <ul v-else class="reviews">
      <li v-if="picks && (picks.objects.length || picks.missions.length)" class="picks">
        <b>내 별점으로 고른 추천</b>
        <ul>
          <li v-for="item in picks.objects" :key="item.id"><RouterLink :to="{ name: 'object', params: { objectId: item.id } }">{{ item.title }}</RouterLink><span>{{ item.reason }}</span></li>
          <li v-for="item in picks.missions" :key="item.id">
            <button v-if="integrated" type="button" @click="openMission(item.id)">{{ item.title }} ↗</button><b v-else>{{ item.title }}</b><span>{{ item.reason }}</span>
          </li>
        </ul>
      </li>
      <li v-for="review in reviews" :key="review.id">
        <RouterLink v-if="review.kind === 'object'" :to="{ name: 'object', params: { objectId: review.target } }"><b>{{ review.target_title || review.target }}</b></RouterLink>
        <button v-else-if="integrated" type="button" class="target" @click="openMission(review.target)"><b>{{ review.target_title || review.target }}</b> ↗</button>
        <b v-else>{{ review.target_title || review.target }}</b>
        <span class="stars">{{ '★'.repeat(review.rating) }}<span>{{ '☆'.repeat(5 - review.rating) }}</span></span>
        <p>{{ review.body }}</p>
      </li>
      <li v-if="!reviews.length" class="note">작성한 리뷰가 없어요.</li>
    </ul>
  </section>
</template>

<style scoped>
.profile { width: min(935px, 100%); margin: 0 auto; }
header { display: flex; align-items: center; gap: 56px; padding: 12px 40px 36px; border-bottom: 1px solid var(--c-border); }
h1 { margin: 0; font-size: 22px; font-weight: 500; }
.title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-bottom: 14px; }
.follow { padding: 6px 16px; border: 0; border-radius: 8px; background: var(--c-accent); color: #061024; font-size: 13.5px; font-weight: 700; cursor: pointer; }
.follow.on, a.follow { background: var(--c-elevated); color: var(--c-text); }
.follow:disabled { opacity: .6; }
.counts button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.counts button:hover { color: #fff; }
.follow-list { display: grid; gap: 2px; width: min(320px, 100%); margin: 14px auto; padding: 10px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
.follow-list .head { display: flex; justify-content: space-between; padding: 0 4px 6px; }
.follow-list .head button { border: 0; background: none; color: var(--c-muted); cursor: pointer; }
.follow-list a { display: flex; align-items: center; gap: 10px; padding: 6px 4px; border-radius: 8px; }
.follow-list a:hover { background: var(--c-elevated); }
.note.small { font-size: 12.5px; margin: 0 0 10px; }
.counts { list-style: none; display: flex; flex-wrap: wrap; gap: 8px 30px; margin: 0 0 12px; padding: 0; }
.modes { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.tabs { display: flex; justify-content: center; gap: 48px; margin-bottom: 14px; }
.tabs button { padding: 14px 0; border: 0; border-top: 1px solid transparent; margin-top: -1px; background: none; color: var(--c-muted); letter-spacing: .08em; cursor: pointer; }
.tabs button[aria-selected="true"] { border-top-color: var(--c-text); color: var(--c-text); font-weight: 600; }
.mode-filter { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.mode-filter button { padding: 4px 10px; border: 1px solid var(--c-border); border-radius: 999px; background: none; color: var(--c-muted); font-size: 12.5px; cursor: pointer; }
.mode-filter button[aria-pressed="true"] { border-color: var(--c-accent); color: var(--c-text); }
.note { color: var(--c-muted); text-align: center; }
.note a { color: var(--c-accent); }
.collections { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.collections > li { padding: 14px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
.collections > li.complete { border-color: #8a7330; background: linear-gradient(160deg, #221c0b, var(--c-surface) 70%); }
.head { display: flex; justify-content: space-between; }
.head span { color: var(--c-accent); font-weight: 700; }
.collections p { margin: 6px 0 10px; color: var(--c-muted); font-size: 12.5px; }
.bar { height: 4px; border-radius: 4px; background: #ffffff14; overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #7aa7ff, #c8a6ff); }
.items { list-style: none; display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 10px 0 0; padding: 0; color: var(--c-muted); font-size: 12px; }
.items .done { color: #ffd27a; }
.reviews { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.reviews li:not(.note) { padding: 14px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
.reviews p { margin: 6px 0 0; white-space: pre-wrap; }
.stars { margin-left: 10px; color: #ffc36b; }
.stars span { color: #4a5160; }
@media (max-width: 700px) { header { gap: 20px; padding: 8px 4px 24px; } }
.picks ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; }
.picks li { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; }
.picks span { color: var(--c-muted); font-size: 12.5px; }
.picks a, .picks button, .reviews .target { padding: 0; border: 0; background: none; color: var(--c-accent); font: inherit; cursor: pointer; }
.reviews a b { color: var(--c-accent); }
</style>
