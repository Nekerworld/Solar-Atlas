<script setup>
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import PostGrid from "../components/PostGrid.vue";
import { communityRequest, inAtlas } from "../shared";

// 이번 주 챌린지: 주마다 바뀌는 주제. 3D 앱에서 장면을 찍어 게시할 때 '챌린지 참여'를 고르면 이곳에 모인다.
const router = useRouter();
const rows = ref([]);
const chosen = ref("");
const posts = ref([]);
const loading = ref(false);
const error = ref("");
const current = computed(() => rows.value.find(row => row.key === chosen.value));
const dateRange = row => `${row.start.slice(5).replace("-", "/")} – ${row.end.slice(5).replace("-", "/")}`;

communityRequest("challenges/").then(data => {
  rows.value = data;
  chosen.value = data[0]?.key ?? "";
}).catch(err => { error.value = err.message; });

watch(chosen, async key => {
  posts.value = [];
  if (!key) return;
  loading.value = true;
  try { posts.value = (await communityRequest(`sky-shots/?challenge=${encodeURIComponent(key)}&sort=popular`)).results; }
  catch (err) { error.value = err.message; }
  finally { loading.value = false; }
});

const appHome = `${import.meta.env.BASE_URL}universe`;
function join(event) {
  if (!inAtlas(router)) return;
  event.preventDefault();
  void import("../atlasBridge").then(module => module.backToAtlas());
}
</script>

<template>
  <section class="challenge">
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <template v-if="current">
      <header>
        <span class="kicker">{{ current.current ? '이번 주 챌린지' : '지난 챌린지' }} · {{ dateRange(current) }}</span>
        <h1>{{ current.title }}</h1>
        <p class="lead">{{ current.description }}</p>
        <p v-if="current.current" class="how">
          Solar Atlas에서 장면을 찍고, 게시할 때 <b>이번 주 챌린지 참여</b>를 고르면 이곳에 모여요.
          <a :href="appHome" @click="join">장면 찍으러 가기</a>
        </p>
      </header>
      <PostGrid :posts="posts" />
      <p v-if="!loading && !posts.length" class="note">아직 참여한 장면이 없어요.{{ current.current ? ' 첫 번째 참가자가 되어 보세요.' : '' }}</p>
    </template>

    <nav v-if="rows.length > 1" class="weeks" aria-label="챌린지 주차">
      <button v-for="row in rows" :key="row.key" type="button" :aria-pressed="row.key === chosen" @click="chosen = row.key">
        <b>{{ row.title }}</b><span>{{ row.current ? '진행 중' : dateRange(row) }} · 장면 {{ row.count }}</span>
      </button>
    </nav>
  </section>
</template>

<style scoped>
.challenge { width: min(935px, 100%); margin: 0 auto; display: grid; gap: 18px; }
header { display: grid; gap: 6px; }
.kicker { color: #e8d3a2; font-size: 12.5px; letter-spacing: .04em; }
h1 { margin: 0; font-size: 24px; }
.lead, .how, .note { margin: 0; color: var(--c-muted); }
.how { font-size: 13.5px; }
.how b { color: var(--c-text); font-weight: 600; }
.how a { margin-left: 6px; color: var(--c-accent); font-weight: 600; }
.weeks { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; padding-top: 10px; border-top: 1px solid var(--c-border); }
.weeks button { display: grid; gap: 2px; padding: 10px 12px; border: 1px solid var(--c-border); border-radius: 10px; background: none; color: var(--c-text); font: inherit; text-align: left; cursor: pointer; }
.weeks button[aria-pressed="true"] { border-color: #6b5a2c; }
.weeks span { color: var(--c-muted); font-size: 12px; }
</style>
