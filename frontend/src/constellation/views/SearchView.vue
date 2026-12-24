<script setup>
import { onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import CAvatar from "../components/CAvatar.vue";
import PostGrid from "../components/PostGrid.vue";
import { communityRequest } from "../shared";

// 검색: 사용자·천체·태그를 한꺼번에 찾고, 아래에 맞는 게시물을 보여 준다.
// 검색어(?q=)와 태그(?tag=)를 주소에 두어 뒤로 가기·링크 공유가 그대로 된다.
const route = useRoute();
const router = useRouter();
const text = ref(route.query.q ?? "");
const result = ref(null);
const popular = ref([]);
const trending = ref([]); // 검색 전 화면에 보여 줄 인기 장면
communityRequest("sky-shots/?sort=popular").then(data => { trending.value = data.results; }).catch(() => {});
const posts = ref([]);
const nextPage = ref(null);
const loading = ref(false);
const error = ref("");

let typing;
function onInput() {
  clearTimeout(typing);
  typing = setTimeout(submit, 350);
}
function submit() {
  clearTimeout(typing);
  const q = text.value.trim();
  if (q.startsWith("#") && q.length > 1) { router.replace({ query: { tag: q.slice(1) } }); return; }
  router.replace({ query: q ? { q } : {} });
}

async function loadPosts(page) {
  const params = new URLSearchParams();
  if (route.query.tag) params.set("tag", route.query.tag);
  else params.set("q", route.query.q);
  if (page) params.set("page", page);
  const data = await communityRequest(`sky-shots/?${params}`);
  posts.value = page ? [...posts.value, ...data.results] : data.results;
  nextPage.value = data.next && new URL(data.next).searchParams.get("page");
}

async function load() {
  const { q, tag } = route.query;
  error.value = "";
  result.value = null;
  posts.value = [];
  nextPage.value = null;
  if (!q && !tag) {
    if (!popular.value.length) popular.value = await communityRequest("tags/").catch(() => []);
    return;
  }
  loading.value = true;
  try {
    const [found] = await Promise.all([q ? communityRequest(`search/?q=${encodeURIComponent(q)}`) : null, loadPosts()]);
    result.value = found;
  } catch (err) { error.value = err.message; }
  finally { loading.value = false; }
}
async function more() {
  try { await loadPosts(nextPage.value); } catch (err) { error.value = err.message; }
}
watch(() => [route.query.q, route.query.tag], () => {
  text.value = route.query.tag ? `#${route.query.tag}` : (route.query.q ?? "");
  void load();
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(typing));
</script>

<template>
  <section class="search">
    <form role="search" @submit.prevent="submit">
      <input v-model="text" type="search" maxlength="40" placeholder="사용자, 천체, #태그 검색" aria-label="검색어" autofocus @input="onInput">
    </form>

    <div v-if="!route.query.q && !route.query.tag" class="start">
      <h2>많이 쓰는 태그</h2>
      <p v-if="!popular.length" class="note">아직 태그가 없어요. 게시물 설명에 #유성우 처럼 적으면 태그가 돼요.</p>
      <div class="chips">
        <RouterLink v-for="row in popular" :key="row.tag" :to="{ query: { tag: row.tag } }" class="chip">#{{ row.tag }} <small>{{ row.posts }}</small></RouterLink>
      </div>
      <template v-if="trending.length">
        <h2 class="trending">인기 장면</h2>
        <PostGrid :posts="trending" />
      </template>
    </div>

    <template v-else>
      <h1 v-if="route.query.tag">#{{ route.query.tag }}</h1>
      <p v-if="error" class="note" role="alert">{{ error }}</p>

      <div v-if="result" class="groups">
        <section v-if="result.users.length">
          <h2>사용자</h2>
          <ul class="rows">
            <li v-for="row in result.users" :key="row.username">
              <RouterLink :to="{ name: 'user', params: { username: row.username } }">
                <CAvatar :name="row.username" :size="36" />
                <span><b>{{ row.username }}</b><small>게시물 {{ row.posts }} · 팔로워 {{ row.followers }}</small></span>
              </RouterLink>
            </li>
          </ul>
        </section>
        <section v-if="result.objects.length">
          <h2>천체</h2>
          <ul class="rows">
            <li v-for="row in result.objects" :key="row.id">
              <RouterLink :to="{ name: 'object', params: { objectId: row.id } }">
                <span class="dot" aria-hidden="true">✦</span>
                <span><b>{{ row.title }}</b><small>{{ row.type }}<template v-if="row.posts"> · 게시물 {{ row.posts }}</template></small></span>
              </RouterLink>
            </li>
          </ul>
        </section>
        <section v-if="result.tags.length">
          <h2>태그</h2>
          <div class="chips">
            <RouterLink v-for="row in result.tags" :key="row.tag" :to="{ query: { tag: row.tag } }" class="chip">#{{ row.tag }} <small>{{ row.posts }}</small></RouterLink>
          </div>
        </section>
      </div>

      <h2 v-if="posts.length" class="posts-title">게시물</h2>
      <PostGrid :posts="posts" />
      <p v-if="loading" class="note" role="status">찾는 중…</p>
      <p v-else-if="!posts.length && !(result && (result.users.length || result.objects.length || result.tags.length))" class="note">검색 결과가 없어요.</p>
      <button v-else-if="nextPage" type="button" class="more" @click="more">더 보기</button>
    </template>
  </section>
</template>

<style scoped>
.search { width: min(935px, 100%); margin: 0 auto; display: grid; gap: 18px; }
form input { width: 100%; padding: 11px 16px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); color: var(--c-text); font: inherit; font-size: 15px; }
form input:focus { outline: none; border-color: var(--c-accent); }
h1 { margin: 0; font-size: 22px; }
h2 { margin: 0 0 8px; font-size: 14px; color: var(--c-muted); font-weight: 600; }
.trending { margin-top: 24px; }
.groups { display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
.rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.rows a { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px; color: var(--c-text); }
.rows a:hover { background: var(--c-elevated); }
.rows span:last-child { display: grid; min-width: 0; }
.rows b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.rows small, .chip small { color: var(--c-muted); font-size: 12px; }
.dot { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 50%; background: var(--c-elevated); color: var(--c-accent); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { padding: 5px 12px; border: 1px solid var(--c-border); border-radius: 999px; color: var(--c-text); font-size: 13.5px; }
.chip:hover { border-color: var(--c-accent); }
.posts-title { margin-bottom: -8px; }
.note { margin: 0; color: var(--c-muted); text-align: center; }
.more { justify-self: center; padding: 8px 18px; border: 1px solid var(--c-border); border-radius: 999px; background: none; color: var(--c-text); cursor: pointer; }
</style>
