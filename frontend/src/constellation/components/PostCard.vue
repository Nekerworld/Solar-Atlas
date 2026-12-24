<script setup>
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import CAvatar from "./CAvatar.vue";
import CIcon from "./CIcon.vue";
import ModeBadge from "./ModeBadge.vue";
import { canOpenScene, communityRequest, imageUrl, OPEN_LABELS, openSky, postUrl, REASON_LABELS, sceneSummary, skyAppUrl, timeAgo, toggleLike, toggleSave, user } from "../shared";

// 피드의 게시물 한 장. post는 부모가 가진 반응형 객체라 좋아요·댓글 수를 바로 고친다.
const props = defineProps({ post: { type: Object, required: true }, eager: Boolean });
const router = useRouter();
const comment = ref("");
const busy = ref(false);
const error = ref("");
const expanded = ref(false);
const copied = ref(false);
const recent = ref([]);
const longCaption = computed(() => (props.post.body ?? "").length > 90);

// 게스트가 좋아요·댓글을 누르면 갑자기 로그인 화면으로 보내지 않고, 그 자리에 짧은 안내를 띄운다
const loginHint = ref(false);
const loginNext = () => ({ name: "login", query: { next: router.currentRoute.value.fullPath } });
function requireLogin() {
  if (user.value) return false;
  loginHint.value = true;
  return true;
}
async function like() {
  if (requireLogin()) return;
  error.value = "";
  try { await toggleLike(props.post); } catch (err) { error.value = err.message; }
}
async function save() {
  if (requireLogin()) return;
  error.value = "";
  try { await toggleSave(props.post); } catch (err) { error.value = err.message; }
}
async function sendComment() {
  if (requireLogin() || !comment.value.trim() || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const created = await communityRequest(`sky-shots/${props.post.id}/comments/`, { method: "POST", body: { body: comment.value.trim() } });
    recent.value = [...recent.value, created];
    props.post.comments_count++;
    comment.value = "";
  } catch (err) { error.value = err.message; }
  finally { busy.value = false; }
}
async function share() {
  try { await navigator.clipboard.writeText(postUrl(props.post.id)); copied.value = true; setTimeout(() => { copied.value = false; }, 1600); }
  catch { error.value = "링크를 복사하지 못했어요."; }
}
</script>

<template>
  <article class="post">
    <header>
      <CAvatar :name="post.author" :size="34" ring />
      <div class="who">
        <RouterLink :to="{ name: 'user', params: { username: post.author } }"><b>{{ post.author }}</b></RouterLink>
        <span><ModeBadge :mode="post.mode" /> {{ sceneSummary(post) }}</span>
      </div>
      <a v-if="canOpenScene(post)" class="sky-link" :href="skyAppUrl(post.id)" @click="openSky($event, router, post)" title="Solar Atlas에서 이 장면 열기">{{ OPEN_LABELS[post.mode] ?? "장면 열기" }}</a>
    </header>

    <RouterLink :to="{ name: 'post', params: { id: post.id } }" class="media" :style="{ '--glow': `url(&quot;${imageUrl(post.thumbnail_url)}&quot;)` }" :aria-label="`${post.title} 게시물 열기`">
      <img :src="imageUrl(post.image_url)" :alt="post.title" :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : 'auto'" decoding="async" @dblclick.prevent="!post.liked && like()">
    </RouterLink>

    <div class="actions">
      <button type="button" :class="{ liked: post.liked }" :aria-pressed="post.liked" aria-label="좋아요" @click="like"><CIcon name="heart" :filled="post.liked" /></button>
      <RouterLink :to="{ name: 'post', params: { id: post.id } }" aria-label="댓글"><CIcon name="comment" /></RouterLink>
      <button type="button" aria-label="링크 복사" @click="share"><CIcon name="share" /></button>
      <span v-if="copied" class="copied" role="status">링크를 복사했어요</span>
      <button type="button" class="save" :aria-pressed="Boolean(post.saved)" :aria-label="post.saved ? '저장 취소' : '저장'" :title="post.saved ? '저장됨' : '저장'" @click="save"><CIcon name="bookmark" :filled="post.saved" /></button>
    </div>

    <div class="body">
      <p v-if="post.reasons?.length || post.subject || post.parent || post.plan || post.challenge || post.achievement || post.tags?.length" class="chips">
        <span v-for="reason in post.reasons ?? []" :key="reason" class="chip reason">{{ REASON_LABELS[reason] }}</span>
        <RouterLink v-if="post.subject" :to="{ name: 'object', params: { objectId: post.subject } }" class="chip">#{{ post.subject_title || post.subject }}</RouterLink>
        <RouterLink v-if="post.parent" :to="{ name: 'post', params: { id: post.parent } }" class="chip">↳ {{ post.parent_title }}에서 출발</RouterLink>
        <span v-if="post.plan" class="chip plan">관측 계획 인증</span>
        <RouterLink v-if="post.challenge_title" :to="{ name: 'challenge' }" class="chip challenge">챌린지 · {{ post.challenge_title }}</RouterLink>
        <span v-if="post.achievement" class="chip plan">탐사 기록</span>
        <RouterLink v-for="tag in (post.tags ?? []).filter(tag => tag !== (post.subject_title || '').toLowerCase())" :key="`t-${tag}`" :to="{ name: 'search', query: { tag } }" class="chip">#{{ tag }}</RouterLink>
      </p>
      <p class="likes">좋아요 {{ post.likes_count.toLocaleString() }}개<template v-if="post.remixes_count"> · 리믹스 {{ post.remixes_count }}</template></p>
      <p class="caption" :class="{ clamp: longCaption && !expanded }">
        <b>{{ post.author }}</b> <strong>{{ post.title }}</strong><template v-if="post.body"> · {{ post.body }}</template>
      </p>
      <button v-if="longCaption && !expanded" type="button" class="muted-btn" @click="expanded = true">더 보기</button>
      <RouterLink v-if="post.comments_count" :to="{ name: 'post', params: { id: post.id } }" class="muted-btn">
        댓글 {{ post.comments_count }}개 모두 보기
      </RouterLink>
      <p v-for="item in recent" :key="item.id" class="caption"><b>{{ item.author }}</b> {{ item.body }}</p>
      <time :datetime="post.created_at">{{ timeAgo(post.created_at) }}</time>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="loginHint" class="login-hint" role="status">로그인하면 좋아요·저장·댓글을 남길 수 있어요 · <RouterLink :to="loginNext()">로그인</RouterLink></p>
    </div>

    <form class="add" @submit.prevent="sendComment">
      <input v-model="comment" type="text" maxlength="2000" :placeholder="user ? '댓글 달기…' : '로그인하고 댓글 달기…'" aria-label="댓글 달기" :readonly="!user" @focus="requireLogin">
      <button type="submit" :disabled="!comment.trim() || busy">게시</button>
    </form>
  </article>
</template>

<style scoped>
.login-hint { margin: 6px 0 0; color: #a3abba; font-size: 13px; }
.login-hint a { color: var(--c-accent); font-weight: 600; }
.post { border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); overflow: hidden; }
header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; }
.who { display: grid; min-width: 0; flex: 1; }
.who span { color: var(--c-muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sky-link { flex: none; padding: 5px 10px; border: 1px solid var(--c-border); border-radius: 8px; color: var(--c-accent); font-size: 12.5px; font-weight: 600; }
.sky-link:hover { border-color: var(--c-accent); }
/* 사진 색이 은은하게 번지는 바탕. 작은 썸네일을 흐려 쓰므로 원본을 두 번 그리지 않는다 */
.media { position: relative; display: block; overflow: hidden; background: #05070c; }
.media::before { content: ""; position: absolute; inset: -30px; background: var(--glow) center / cover; filter: blur(36px) saturate(1.5) brightness(1.25); opacity: .55; }
.media::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 1px #ffffff12, inset 0 -1px #ffffff12; pointer-events: none; }
.media img { position: relative; display: block; width: 100%; max-height: 620px; object-fit: contain; }
.actions { display: flex; align-items: center; gap: 6px; padding: 8px 8px 0; }
.actions > button, .actions > a { display: grid; place-items: center; padding: 6px; border: 0; background: none; cursor: pointer; }
.actions > :is(button, a):hover { opacity: .7; }
.actions .liked { color: var(--c-like); }
.actions .save { margin-left: auto; }
.copied ~ .save { margin-left: 0; }
.chip.challenge { border-color: #6b5a2c; color: #e8d3a2; }
.copied { margin-left: auto; padding-right: 8px; color: var(--c-muted); font-size: 12px; }
.body { display: grid; gap: 4px; padding: 4px 14px 10px; }
.body p { margin: 0; }
.likes { font-weight: 700; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { padding: 2px 8px; border: 1px solid var(--c-border); border-radius: 999px; color: var(--c-accent); font-size: 12px; }
.chip.reason { border-color: #3b4f7a; background: #14203a; color: #bcd2ff; }
.chip.plan { border-color: #2f6a52; color: #7fe0b2; }
.who span { display: flex; align-items: center; gap: 6px; }
.caption { overflow-wrap: anywhere; white-space: pre-wrap; }
.caption strong { font-weight: 600; }
.clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.muted-btn { justify-self: start; padding: 0; border: 0; background: none; color: var(--c-muted); cursor: pointer; }
time { color: #687084; font-size: 11px; text-transform: uppercase; letter-spacing: .03em; }
.error { color: #ff8a8a; font-size: 13px; }
.add { display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--c-border); }
.add input { flex: 1; min-width: 0; border: 0; background: none; color: var(--c-text); font: inherit; outline: none; }
.add button { border: 0; background: none; color: var(--c-accent); font-weight: 700; cursor: pointer; }
.add button:disabled { opacity: .4; cursor: default; }
</style>
