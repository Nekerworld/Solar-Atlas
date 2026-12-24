<script setup>
import { composeQuestion } from "../../api/chatAttachment";
import { askConfirm } from "../../data/confirmDialog";
import { computed, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import CAvatar from "../components/CAvatar.vue";
import CIcon from "../components/CIcon.vue";
import ModeBadge from "../components/ModeBadge.vue";
import SceneLinks from "../components/SceneLinks.vue";
import { atlasCall, canOpenScene, communityRequest, coords, imageUrl, inAtlas, MODE_LABELS, OPEN_LABELS, openSky, postUrl, sceneSummary, siteName, skyAppUrl, timeAgo, toggleLike, toggleSave, user } from "../shared";

// 게시물 상세: 왼쪽 사진, 오른쪽 작성자·설명·댓글·반응(인스타그램 데스크톱 상세 배치).
const props = defineProps({ id: { type: String, required: true } });
const router = useRouter();
const post = ref(null);
const comments = ref([]);
const nextPage = ref(null);
const comment = ref("");
const error = ref("");
const busy = ref(false);
const menu = ref(false);
const notice = ref("");
const mine = computed(() => user.value && post.value?.author_id === user.value.id);
// 관리자는 남의 게시물·댓글도 지울 수 있다(서버 OwnerOrStaff와 같은 규칙)
const staff = computed(() => Boolean(user.value?.is_staff));
const when = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Seoul" });

async function load() {
  error.value = "";
  post.value = null;
  try {
    post.value = reactive(await communityRequest(`sky-shots/${props.id}/`));
    await loadComments();
  } catch (err) { error.value = err.status === 404 ? "게시물을 찾을 수 없어요." : err.message; }
}
async function loadComments(page) {
  const data = await communityRequest(`sky-shots/${props.id}/comments/${page ? `?page=${page}` : ""}`);
  comments.value = page ? [...comments.value, ...data.results] : data.results;
  nextPage.value = data.next && new URL(data.next).searchParams.get("page");
}
watch(() => props.id, load, { immediate: true });

// 게스트가 좋아요·댓글을 누르면 갑자기 로그인 화면으로 보내지 않고, 그 자리에 짧은 안내를 띄운다
const loginHint = ref(false);
const loginNext = () => ({ name: "login", query: { next: router.currentRoute.value.fullPath } });
function requireLogin() {
  if (user.value) return false;
  loginHint.value = true;
  return true;
}
async function act(fn) {
  if (busy.value) return;
  busy.value = true;
  notice.value = "";
  try { await fn(); } catch (err) { notice.value = err.message; } finally { busy.value = false; }
}
const like = () => !requireLogin() && act(() => toggleLike(post.value));
const save = () => !requireLogin() && act(() => toggleSave(post.value));
const send = () => !requireLogin() && comment.value.trim() && act(async () => {
  const created = await communityRequest(`sky-shots/${props.id}/comments/`, { method: "POST", body: { body: comment.value.trim() } });
  comments.value = [created, ...comments.value];
  post.value.comments_count++;
  comment.value = "";
});
const removeComment = item => act(async () => {
  await communityRequest(`comments/${item.id}/`, { method: "DELETE" });
  comments.value = comments.value.filter(row => row.id !== item.id);
  post.value.comments_count--;
});
const removePost = async () => await askConfirm({ title: "이 사진을 삭제할까요?", message: "좋아요와 댓글도 함께 사라지고 되돌릴 수 없어요.", confirm: "삭제", danger: true }) && act(async () => {
  await communityRequest(`sky-shots/${props.id}/`, { method: "DELETE" });
  router.replace(mine.value ? { name: "profile" } : { name: "feed" });
});
// 내 게시물 제목·설명 고치기(사진과 장면 상태는 바꿀 수 없다)
const editing = ref(null);
function startEdit() { editing.value = { title: post.value.title, body: post.value.body ?? "" }; menu.value = false; }
const saveEdit = () => editing.value.title.trim() && act(async () => {
  const data = await communityRequest(`sky-shots/${props.id}/`, { method: "PATCH", body: { title: editing.value.title.trim(), body: editing.value.body.trim() } });
  post.value.title = data.title;
  post.value.body = data.body;
  post.value.tags = data.tags;
  editing.value = null;
});
const report = () => !requireLogin() && act(async () => {
  const reason = prompt("신고 사유를 적어 주세요.");
  if (!reason?.trim()) return;
  await communityRequest("reports/", { method: "POST", body: { kind: "shot", target_id: Number(props.id), reason: reason.trim() } });
  menu.value = false;
  notice.value = "신고를 접수했어요.";
});
const copy = () => act(async () => { await navigator.clipboard.writeText(postUrl(props.id)); notice.value = "링크를 복사했어요."; });

// Solar Atlas 연동: 리믹스·관측 계획·코덱스·챗봇은 3D 앱 안에서 열렸을 때만 바로 동작한다
const integrated = inAtlas(router);
const canPlan = ref(false);
watch(post, async value => {
  canPlan.value = false;
  if (integrated && value?.subject) canPlan.value = (await import("../atlasBridge")).canPlan(value.subject);
});
function remix() {
  if (requireLogin()) return;
  openSky(null, router, post.value, { remix: true });
  notice.value = "장면을 열었어요. F8 → 촬영으로 리믹스를 올리세요.";
}
const planTrip = () => atlasCall(router, "planFor", post.value.subject);
const openCodex = () => atlasCall(router, "openCodex", post.value.subject, post.value.subject_title);
function explain() {
  const p = post.value;
  const detail = p.mode === "ground" && p.sky
    ? `${when.format(new Date(p.sky.timeMs))}, ${siteName(p.sky)} ${coords(p.sky)}에서 방위 ${p.sky.azimuth.toFixed(0)}°, 고도 ${p.sky.altitude.toFixed(0)}°를 바라본 하늘`
    : `${MODE_LABELS[p.mode]} 모드 장면(${sceneSummary(p)})`;
  const subject = p.subject_title ? ` 주인공은 ${p.subject_title}입니다.` : "";
  // 게시물 맥락은 첨부 카드로, 질문은 짧게 보낸다(api/chatAttachment 형식).
  atlasCall(router, "askAbout", composeQuestion({ title: `Constellation · ${p.title}`, text: `${detail}입니다.${subject}` },
    "이 장면에서 무엇을 볼 수 있는지, 과학적으로 흥미로운 점을 설명해 줘."));
}
</script>

<template>
  <p v-if="error" class="state" role="alert">{{ error }} <RouterLink :to="{ name: 'feed' }">홈으로</RouterLink></p>
  <p v-else-if="!post" class="state" role="status">불러오는 중…</p>
  <article v-else class="detail">
    <div class="media" :style="{ '--glow': `url(&quot;${imageUrl(post.thumbnail_url)}&quot;)` }"><img :src="imageUrl(post.image_url)" :alt="post.title"></div>
    <div class="side">
      <header>
        <CAvatar :name="post.author" :size="34" ring />
        <RouterLink :to="{ name: 'user', params: { username: post.author } }" class="name"><b>{{ post.author }}</b></RouterLink>
        <ModeBadge :mode="post.mode" />
        <button type="button" class="icon" aria-label="게시물 메뉴" :aria-expanded="menu" @click="menu = !menu"><CIcon name="dots" /></button>
        <div v-if="menu" class="menu">
          <button v-if="mine" type="button" @click="startEdit">수정</button>
          <button v-if="mine || staff" type="button" class="danger" @click="removePost">삭제</button>
          <button v-if="!mine" type="button" class="danger" @click="report">신고</button>
          <button type="button" @click="copy">링크 복사</button>
          <button type="button" @click="menu = false">취소</button>
        </div>
      </header>

      <div class="scroll">
        <div class="caption">
          <CAvatar :name="post.author" :size="30" />
          <form v-if="editing" class="edit" @submit.prevent="saveEdit">
            <input v-model="editing.title" maxlength="80" required aria-label="제목">
            <textarea v-model="editing.body" maxlength="2000" rows="4" aria-label="설명" />
            <div><button type="button" @click="editing = null">취소</button><button type="submit" class="primary" :disabled="busy || !editing.title.trim()">저장</button></div>
          </form>
          <p v-else><b>{{ post.author }}</b> <strong>{{ post.title }}</strong><template v-if="post.body"><br>{{ post.body }}</template></p>
        </div>
        <dl class="sky">
          <template v-if="post.sky">
            <div><dt>관측지</dt><dd>{{ siteName(post.sky) }} · {{ coords(post.sky) }}</dd></div>
            <div><dt>촬영 시각</dt><dd>{{ when.format(new Date(post.sky.timeMs)) }}</dd></div>
            <div><dt>시선</dt><dd>방위 {{ post.sky.azimuth.toFixed(0) }}° · 고도 {{ post.sky.altitude.toFixed(0) }}° · 시야 {{ post.sky.fov.toFixed(post.sky.fov < 1 ? 3 : 1) }}°</dd></div>
          </template>
          <div v-else><dt>장면</dt><dd>{{ sceneSummary(post) }}</dd></div>
          <div v-if="post.subject"><dt>주인공</dt><dd><RouterLink :to="{ name: 'object', params: { objectId: post.subject } }">#{{ post.subject_title || post.subject }}</RouterLink></dd></div>
          <div v-if="post.event"><dt>이벤트</dt><dd><RouterLink :to="{ name: 'event', params: { key: post.event } }">{{ post.event }}</RouterLink></dd></div>
          <div v-if="post.parent"><dt>출발점</dt><dd><RouterLink :to="{ name: 'post', params: { id: String(post.parent) } }">{{ post.parent_title }}</RouterLink>의 리믹스</dd></div>
          <div v-if="post.challenge_title"><dt>챌린지</dt><dd><RouterLink :to="{ name: 'challenge' }">{{ post.challenge_title }}</RouterLink></dd></div>
          <div v-if="post.achievement"><dt>탐사 기록</dt><dd>{{ post.achievement.title }}<template v-if="post.achievement.detail"> · {{ post.achievement.detail }}</template></dd></div>
          <div v-if="post.tags?.length"><dt>태그</dt><dd class="tags"><RouterLink v-for="tag in post.tags" :key="tag" :to="{ name: 'search', query: { tag } }">#{{ tag }}</RouterLink></dd></div>
          <div v-if="post.plan"><dt>관측 계획</dt><dd>{{ post.plan.target }}<template v-if="post.plan.place"> · {{ post.plan.place }}</template> 인증</dd></div>
        </dl>
        <div class="scene-actions">
          <a v-if="canOpenScene(post)" class="open-sky" :href="skyAppUrl(post.id)" @click="openSky($event, router, post)">{{ OPEN_LABELS[post.mode] ?? '장면 열기' }}</a>
          <template v-if="integrated">
            <button v-if="canOpenScene(post)" type="button" @click="remix">이 장면에서 출발</button>
            <button v-if="canPlan" type="button" @click="planTrip">나도 보러 가기</button>
            <button v-if="post.subject" type="button" @click="openCodex">코덱스</button>
            <button type="button" @click="explain">이 장면 설명해 줘</button>
          </template>
        </div>
        <SceneLinks :id="post.id" />

        <!-- 서버는 최신순으로 준다. 질문 아래에 답이 오도록 오래된 댓글부터 보여 주고, 더 이전 댓글은 위에서 불러온다 -->
        <button v-if="nextPage" type="button" class="more" @click="loadComments(nextPage)">이전 댓글 보기</button>
        <ul class="comments">
          <li v-for="item in [...comments].reverse()" :key="item.id">
            <CAvatar :name="item.author" :size="30" />
            <div>
              <p><b>{{ item.author }}</b> {{ item.body }}</p>
              <span>{{ timeAgo(item.created_at) }}<button v-if="user?.id === item.author_id || staff" type="button" @click="removeComment(item)">삭제</button></span>
            </div>
          </li>
        </ul>
      </div>

      <div class="actions">
        <button type="button" class="icon" :class="{ liked: post.liked }" :aria-pressed="post.liked" aria-label="좋아요" @click="like"><CIcon name="heart" :filled="post.liked" /></button>
        <button type="button" class="icon" aria-label="링크 복사" @click="copy"><CIcon name="share" /></button>
        <button type="button" class="icon save" :aria-pressed="Boolean(post.saved)" :aria-label="post.saved ? '저장 취소' : '저장'" :title="post.saved ? '저장됨' : '저장'" @click="save"><CIcon name="bookmark" :filled="post.saved" /></button>
        <p><b>좋아요 {{ post.likes_count.toLocaleString() }}개</b></p>
        <time :datetime="post.created_at">{{ timeAgo(post.created_at) }}</time>
        <p v-if="notice" class="notice" role="status">{{ notice }}</p>
        <p v-if="loginHint" class="login-hint" role="status">로그인하면 좋아요·저장·댓글을 남길 수 있어요 · <RouterLink :to="loginNext()">로그인</RouterLink></p>
      </div>
      <form class="add" @submit.prevent="send">
        <input v-model="comment" maxlength="2000" :placeholder="user ? '댓글 달기…' : '로그인하고 댓글 달기…'" aria-label="댓글 달기" :readonly="!user" @focus="requireLogin">
        <button type="submit" :disabled="!comment.trim() || busy">게시</button>
      </form>
    </div>
  </article>
</template>

<style scoped>
.actions .save { justify-self: end; }
.login-hint { margin: 6px 0 0; color: #a3abba; font-size: 13px; }
.login-hint a { color: var(--c-accent); font-weight: 600; }
.state { text-align: center; color: var(--c-muted); }
.state a { color: var(--c-accent); }
.detail {
  display: grid; grid-template-columns: minmax(0, 1fr) 360px; width: 100%; height: calc(100dvh - 168px); min-height: 480px;
  margin: 0 auto; border: 1px solid var(--c-border); border-radius: 12px; overflow: hidden; background: var(--c-surface);
}
.media { position: relative; display: grid; place-items: center; overflow: hidden; background: #05070c; min-height: 0; }
.media::before { content: ""; position: absolute; inset: -40px; background: var(--glow) center / cover; filter: blur(48px) saturate(1.5) brightness(1.2); opacity: .5; }
.media img { position: relative; width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.side { display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--c-border); }
header { position: relative; display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--c-border); }
header .name { flex: 1; }
.scene-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.scene-actions button { padding: 6px 10px; border: 1px solid var(--c-border); border-radius: 8px; background: none; font-size: 12.5px; cursor: pointer; }
.scene-actions button:hover { border-color: var(--c-accent); }
.sky a { color: var(--c-accent); }
.icon { display: grid; place-items: center; padding: 6px; border: 0; background: none; cursor: pointer; }
.icon.liked { color: var(--c-like); }
.menu { position: absolute; top: 50px; right: 10px; z-index: 2; display: grid; min-width: 160px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-elevated); overflow: hidden; }
.menu button { padding: 12px; border: 0; border-bottom: 1px solid var(--c-border); background: none; cursor: pointer; }
.menu .danger { color: #ff6b81; font-weight: 700; }
.scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 14px; display: grid; align-content: start; gap: 14px; }
.caption, .comments li { display: flex; gap: 10px; align-items: flex-start; }
.caption p, .comments p { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.sky { margin: 0; display: grid; gap: 6px; padding: 10px 12px; border: 1px solid var(--c-border); border-radius: 10px; font-size: 13px; }
.sky div { display: flex; gap: 10px; }
.sky dt { width: 64px; flex: none; color: var(--c-muted); }
.sky dd { margin: 0; }
.open-sky { justify-self: start; padding: 7px 12px; border-radius: 8px; background: var(--c-accent); color: #061024 !important; font-weight: 700; font-size: 13px; }
.comments { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
.comments span { color: var(--c-muted); font-size: 12px; }
.comments span button { margin-left: 10px; border: 0; background: none; color: var(--c-muted); cursor: pointer; }
.more { justify-self: start; border: 0; background: none; color: var(--c-muted); cursor: pointer; }
.actions { padding: 6px 10px 10px; border-top: 1px solid var(--c-border); display: grid; grid-template-columns: auto auto 1fr; align-items: center; }
.actions p, .actions time { grid-column: 1 / -1; margin: 2px 4px 0; }
.actions time { color: #687084; font-size: 11px; }
.notice { color: var(--c-muted); font-size: 12.5px; }
.add { display: flex; gap: 8px; padding: 12px 14px; border-top: 1px solid var(--c-border); }
.add input { flex: 1; border: 0; background: none; color: var(--c-text); font: inherit; outline: none; }
.add button { border: 0; background: none; color: var(--c-accent); font-weight: 700; cursor: pointer; }
.add button:disabled { opacity: .4; }
@media (max-width: 900px) {
  .detail { grid-template-columns: 1fr; height: auto; }
  .media img { height: auto; }
  .media { max-height: 70dvh; }
  .side { border-left: 0; }
}
.edit { flex: 1; display: grid; gap: 6px; }
.edit input, .edit textarea { width: 100%; box-sizing: border-box; padding: 7px 9px; border: 1px solid var(--c-border); border-radius: 8px; background: var(--c-surface); color: var(--c-text); font: inherit; }
.edit div { display: flex; justify-content: flex-end; gap: 6px; }
.edit button { padding: 5px 12px; border: 1px solid var(--c-border); border-radius: 8px; background: none; color: var(--c-text); cursor: pointer; }
.edit .primary { border-color: var(--c-accent); background: var(--c-accent); color: #061024; font-weight: 700; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
</style>
