<script setup>
import { onMounted, ref } from "vue";
import CAvatar from "./CAvatar.vue";
import { atlasBack, communityRequest, inAtlas, user } from "../shared";
import { useRouter } from "vue-router";
import { tonightSky } from "../tonight";
import { readInterests } from "../../data/interestTrail";

// 오른쪽 열: 내 계정, 추천 관측가(아직 팔로우하지 않은 인기 관측가), 좋아할 만한 천체(관심·오늘 밤 하늘 기반 추천)
const router = useRouter();
const atlasHome = `${import.meta.env.BASE_URL}universe`;
const home = event => { if (inAtlas(router)) { event.preventDefault(); atlasBack(); } };
const people = ref([]);
const objects = ref([]);
// 게스트가 누르면 갑자기 로그인 화면으로 보내지 않고 그 자리에 안내를 띄운다(게시물의 좋아요와 같은 방식)
const hint = ref("");
async function toggleFollow(person) {
  if (!user.value) { hint.value = "login"; return; }
  if (person.busy) return;
  person.busy = true;
  hint.value = "";
  try {
    const result = await communityRequest(`users/${encodeURIComponent(person.name)}/follow/`, { method: person.following ? "DELETE" : "PUT" });
    person.following = result.is_following;
  } catch (error) { hint.value = error.message; }
  finally { person.busy = false; }
}
onMounted(async () => {
  try {
    const [popular, following, tags] = await Promise.all([
      communityRequest("sky-shots/?sort=popular"),
      user.value ? communityRequest(`users/${encodeURIComponent(user.value.username)}/following/`).catch(() => []) : [],
      tonightSky().catch(() => null).then(sky => communityRequest(`objects/recommended/?${new URLSearchParams({
        interests: readInterests().join(","), visible: sky?.bodies.map(body => body.id).join(",") ?? "",
      })}`)).catch(() => []),
    ]);
    const seen = new Map();
    for (const post of popular.results) {
      if (post.author_id === user.value?.id || following.includes(post.author)) continue;
      const entry = seen.get(post.author) ?? { name: post.author, posts: 0, likes: 0, following: false, busy: false };
      entry.posts++; entry.likes += post.likes_count;
      seen.set(post.author, entry);
    }
    people.value = [...seen.values()].sort((a, b) => b.likes - a.likes || b.posts - a.posts).slice(0, 5);
    objects.value = tags;
  } catch { /* 오른쪽 열은 없어도 된다 */ }
});
</script>

<template>
  <aside aria-label="추천">
    <div v-if="user" class="me">
      <template v-if="user">
        <CAvatar :name="user.username" :size="44" />
        <div><b>{{ user.username }}</b><span>Solar Atlas 관측가</span></div>
        <RouterLink :to="{ name: 'profile' }" class="link">프로필</RouterLink>
      </template>
    </div>

    <h2>추천 관측가</h2>
    <p v-if="!people.length" class="muted">아직 추천할 관측가가 없어요.</p>
    <ul>
      <li v-for="person in people" :key="person.name">
        <CAvatar :name="person.name" :size="34" />
        <div><RouterLink :to="{ name: 'user', params: { username: person.name } }"><b>{{ person.name }}</b></RouterLink><span>사진 {{ person.posts }}장 · 좋아요 {{ person.likes }}개</span></div>
        <button type="button" class="follow" :class="{ on: person.following }" :aria-pressed="person.following" :disabled="person.busy"
          :aria-label="`${person.name} ${person.following ? '팔로우 취소' : '팔로우'}`" @click="toggleFollow(person)">{{ person.following ? '팔로잉' : '팔로우' }}</button>
      </li>
    </ul>
    <p v-if="hint" class="hint" role="status">
      <template v-if="hint === 'login'">로그인하면 팔로우할 수 있어요 · <RouterLink :to="{ name: 'login', query: { next: router.currentRoute.value.fullPath } }">로그인</RouterLink></template>
      <template v-else>{{ hint }}</template>
    </p>

    <template v-if="objects.length">
      <h2>좋아할 만한 천체</h2>
      <ul class="objects">
        <li v-for="item in objects" :key="item.id">
          <RouterLink :to="{ name: 'object', params: { objectId: item.id } }"><b>{{ item.title }}</b></RouterLink>
          <span>{{ item.reason }}</span>
        </li>
      </ul>
    </template>

    <footer>
      <a :href="atlasHome" @click="home">Solar Atlas</a> · Constellation
      <p>© 2026 SOLAR ATLAS</p>
    </footer>
  </aside>
</template>

<style scoped>
.me, li { display: flex; align-items: center; gap: 12px; }
.me { margin-bottom: 22px; }
.me div, li div { display: grid; min-width: 0; flex: 1; }
.me span, li span, .muted { color: var(--c-muted); font-size: 12.5px; }
li b { font-size: 14px; }
.follow { flex: none; padding: 5px 11px; border: 0; border-radius: 8px; background: var(--c-accent); color: #061024; font-size: 12.5px; font-weight: 700; cursor: pointer; }
.follow:hover { filter: brightness(1.1); }
.follow.on { background: var(--c-elevated); color: var(--c-text); font-weight: 600; }
.follow:disabled { opacity: .6; cursor: default; }
.hint { margin: 12px 0 0; color: #a3abba; font-size: 13px; }
.hint a { color: var(--c-accent); font-weight: 600; }
.link { color: var(--c-accent); font-weight: 600; font-size: 13px; }
h2 { margin: 28px 0 10px; color: var(--c-muted); font-size: 13.5px; font-weight: 600; }
.objects { gap: 8px; }
.objects li { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.objects b { font-size: 14px; font-weight: 600; }
.objects a:hover b { color: var(--c-accent); }
.objects span { font-size: 12.5px; text-align: right; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
footer { margin-top: 32px; color: #5d6474; font-size: 12px; }
footer p { margin: 10px 0 0; }
</style>
