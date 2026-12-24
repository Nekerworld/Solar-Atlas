<script setup>
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PostGrid from "../components/PostGrid.vue";
import { communityRequest, MODE_LABELS } from "../shared";

// 탐색: 정렬(최신·인기·내 근처)과 천체·관측지 필터를 주소(쿼리)에 두어 링크로 공유할 수 있게 한다.
const route = useRoute();
const router = useRouter();
const posts = ref([]);
const subjects = ref([]);
const loading = ref(false);
const error = ref("");
const nextPage = ref(null);
const sort = computed(() => route.query.sort ?? "recent");
const bodies = [["", "모든 관측지"], ["earth", "지구"], ["moon", "달"], ["mars", "화성"]];

communityRequest("sky-shots/subjects/").then(rows => { subjects.value = rows; }).catch(() => {});

function setQuery(patch) {
  const query = { ...route.query, ...patch };
  for (const key of Object.keys(query)) if (!query[key]) delete query[key];
  router.replace({ query });
}
function position() {
  return new Promise((resolve, reject) => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition(p => resolve(p.coords), () => reject(new Error("위치 권한이 없어 서울 기준으로 보여 줘요.")), { timeout: 6000 })
    : reject(new Error("위치를 알 수 없어 서울 기준으로 보여 줘요.")));
}
async function load(page) {
  loading.value = true;
  error.value = "";
  try {
    const params = new URLSearchParams();
    if (sort.value !== "recent") params.set("sort", sort.value);
    if (route.query.subject) params.set("subject", route.query.subject);
    if (route.query.body) params.set("body", route.query.body);
    if (route.query.mode) params.set("mode", route.query.mode);
    if (sort.value === "nearby") {
      const coords = await position().catch((err) => { error.value = err.message; return { latitude: 37.5665, longitude: 126.978 }; });
      params.set("lat", coords.latitude.toFixed(4));
      params.set("lon", coords.longitude.toFixed(4));
    }
    if (page) params.set("page", page);
    const data = await communityRequest(`sky-shots/?${params}`);
    posts.value = page ? [...posts.value, ...data.results] : data.results;
    nextPage.value = data.next && new URL(data.next).searchParams.get("page");
  } catch (err) { error.value = err.message; }
  finally { loading.value = false; }
}
watch(() => [route.query.sort, route.query.subject, route.query.body, route.query.mode], () => load(), { immediate: true });
</script>

<template>
  <section class="explore">
    <h1>탐색</h1>
    <div class="filters">
      <div class="tabs" role="tablist" aria-label="정렬">
        <button v-for="[id, label] in [['recent', '최신'], ['popular', '인기'], ['nearby', '내 근처']]" :key="id" type="button" role="tab"
          :aria-selected="sort === id" @click="setQuery({ sort: id === 'recent' ? '' : id })">{{ label }}</button>
      </div>
      <select :value="route.query.mode ?? ''" aria-label="모드" @change="setQuery({ mode: $event.target.value })">
        <option value="">모든 모드</option>
        <option v-for="(label, id) in MODE_LABELS" :key="id" :value="id">{{ label }}</option>
      </select>
      <select :value="route.query.body ?? ''" aria-label="관측지" @change="setQuery({ body: $event.target.value })">
        <option v-for="[id, label] in bodies" :key="id" :value="id">{{ label }}</option>
      </select>
      <select :value="route.query.subject ?? ''" aria-label="촬영 천체" @change="setQuery({ subject: $event.target.value })">
        <option value="">모든 천체</option>
        <option v-for="tag in subjects" :key="tag.id" :value="tag.id">#{{ tag.title }}</option>
      </select>
    </div>
    <p v-if="error" class="note" role="status">{{ error }}</p>
    <PostGrid :posts="posts" mosaic />
    <p v-if="!loading && !posts.length" class="note">조건에 맞는 사진이 없어요.</p>
    <p v-if="loading" class="note" role="status">불러오는 중…</p>
    <button v-else-if="nextPage" type="button" class="more" @click="load(nextPage)">더 보기</button>
  </section>
</template>

<style scoped>
.explore { width: min(935px, 100%); margin: 0 auto; display: grid; gap: 16px; }
h1 { margin: 0; font-size: 22px; }
.filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.tabs { display: flex; padding: 3px; border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-surface); }
.tabs button { padding: 6px 14px; border: 0; border-radius: 8px; background: none; color: var(--c-muted); cursor: pointer; }
.tabs button[aria-selected="true"] { background: var(--c-elevated); color: var(--c-text); font-weight: 600; }
select { padding: 7px 10px; border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-surface); color: var(--c-text); font: inherit; }
.note { margin: 0; color: var(--c-muted); text-align: center; }
.more { justify-self: center; padding: 8px 18px; border: 1px solid var(--c-border); border-radius: 999px; background: none; cursor: pointer; }
</style>
