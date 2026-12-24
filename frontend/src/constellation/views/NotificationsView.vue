<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import CAvatar from "../components/CAvatar.vue";
import { communityRequest, ensureSession, imageUrl, timeAgo, unread, user } from "../shared";

// 알림: 내 장면의 좋아요·댓글·리믹스와 새 팔로워. 열면 모두 읽음으로 표시한다.
const router = useRouter();
const rows = ref([]);
const loading = ref(true);
const error = ref("");
const TEXT = {
  like: "님이 회원님의 장면을 좋아해요",
  comment: "님이 댓글을 남겼어요",
  remix: "님이 회원님의 장면에서 출발해 새 장면을 찍었어요",
  follow: "님이 회원님을 팔로우하기 시작했어요",
};
// 오늘·이번 주·이전으로 묶어 보여 준다
const groups = computed(() => {
  const now = Date.now();
  const buckets = [["오늘", []], ["이번 주", []], ["이전", []]];
  for (const row of rows.value) {
    const age = now - new Date(row.created_at).getTime();
    buckets[age < 86400_000 ? 0 : age < 7 * 86400_000 ? 1 : 2][1].push(row);
  }
  return buckets.filter(([, items]) => items.length);
});
const target = row => row.kind === "follow"
  ? { name: "user", params: { username: row.actor } }
  : { name: "post", params: { id: row.shot } };

onMounted(async () => {
  await ensureSession();
  if (!user.value) { router.replace({ name: "login", query: { next: "/constellation/activity" } }); return; }
  try {
    rows.value = (await communityRequest("notifications/")).results;
    if (rows.value.some(row => !row.read)) {
      await communityRequest("notifications/", { method: "POST" });
      unread.value = 0;
    }
  } catch (err) { error.value = err.message; }
  finally { loading.value = false; }
});
</script>

<template>
  <section class="activity">
    <h1>알림</h1>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <p v-else-if="!loading && !rows.length" class="note">아직 알림이 없어요. 장면을 올리면 좋아요와 댓글 소식이 이곳에 모여요.</p>
    <section v-for="[label, items] in groups" :key="label" class="group">
      <h2>{{ label }}</h2>
      <RouterLink v-for="row in items" :key="row.id" :to="target(row)" class="row" :class="{ fresh: !row.read }">
        <CAvatar :name="row.actor" :size="40" />
        <p>
          <b>{{ row.actor }}</b>{{ TEXT[row.kind] }}<template v-if="row.kind === 'comment' && row.excerpt">: {{ row.excerpt }}</template>
          <time :datetime="row.created_at">{{ timeAgo(row.created_at) }}</time>
        </p>
        <img v-if="row.shot_thumbnail" :src="imageUrl(row.shot_thumbnail)" :alt="row.shot_title ?? ''" loading="lazy">
      </RouterLink>
    </section>
  </section>
</template>

<style scoped>
.activity { width: min(600px, 100%); margin: 0 auto; display: grid; gap: 18px; }
h1 { margin: 0; font-size: 22px; }
h2 { margin: 0 0 6px; color: var(--c-muted); font-size: 13.5px; font-weight: 600; }
.note { margin: 0; color: var(--c-muted); }
.group { display: grid; }
.row { display: flex; align-items: center; gap: 12px; padding: 9px 8px; border-radius: 10px; }
.row:hover { background: var(--c-elevated); }
.row.fresh { background: #ffffff08; }
.row p { flex: 1; min-width: 0; margin: 0; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
.row time { margin-left: 6px; color: var(--c-muted); font-size: 12.5px; }
.row img { flex: none; width: 44px; height: 44px; border-radius: 6px; object-fit: cover; }
</style>
