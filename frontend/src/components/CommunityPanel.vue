<script setup>
import { refreshRecords } from "../data/communityRecords";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { SCENE_MODES, remixSource } from "../data/sceneShare";
import { communityPanel as panel, communityRequest, communitySession, openCommunity, restoreCommunitySession, signIn } from "../api/communityApi";

// 3D 화면 위에서 잠깐 여는 커뮤니티 창. 둘러보기(피드·게시물·프로필)는 모두 Constellation 페이지가 맡고,
// 이 창은 3D 화면을 떠나지 않고 끝내야 하는 짧은 일만 한다: 촬영한 장면 게시, 로그인·가입, 신고, 삭제 확인.
const router = useRouter();
const username = ref("");
const password = ref("");
const error = ref("");
const fields = ref({});
const busy = ref(false);
const title = ref("");
const body = ref("");
const preview = ref("");
const reportReason = ref("");
const reportSent = ref(false);
// 이번 주 Constellation 챌린지: 게시할 때 참여를 고를 수 있다
const weekChallenge = ref(null);
const joinChallenge = ref(false);
const user = computed(() => communitySession.value?.user);
const heading = computed(() => ({
  compose: "하늘 사진 게시", login: "로그인", signup: "회원가입", report: "콘텐츠 신고", moderate: panel.value?.label,
})[panel.value?.kind]);
const isAuth = computed(() => ["login", "signup"].includes(panel.value?.kind));

// 예전 창에 있던 둘러보기 화면은 같은 내용의 Constellation 페이지로 보낸다(입구를 하나로)
const PAGE_ROUTES = {
  feed: () => ({ name: "feed" }), home: () => ({ name: "feed" }),
  shot: current => ({ name: "post", params: { id: String(current.id) } }),
  account: () => ({ name: "profile" }),
};

function close() { panel.value = null; }
function showDialog(element) {
  element.showModal();
  element.querySelector(".community-header h2")?.focus();
}
function dismissDialog(element) { element.close(); }
function goBack() {
  if (panel.value?.returnTo) openCommunity(panel.value.returnTo);
  else close();
}
function openLogin(returnTo) { openCommunity({ kind: "login", returnTo }); }

watch(panel, current => {
  const page = current && PAGE_ROUTES[current.kind];
  if (page) { panel.value = null; void router.push(page(current)); return; }
  error.value = "";
  fields.value = {};
  reportSent.value = false;
  reportReason.value = "";
  username.value = current?.username ?? "";
  password.value = "";
  title.value = current?.title ?? "";
  body.value = current?.body ?? "";
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = current?.capture ? URL.createObjectURL(current.capture.image) : "";
  joinChallenge.value = false;
  if (current?.kind === "compose" && !weekChallenge.value) {
    void communityRequest("challenges/").then(rows => { weekChallenge.value = rows[0] ?? null; }).catch(() => {});
  }
});
async function act(fn, inlineFields = []) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  fields.value = {};
  try { await fn(); } catch (err) {
    fields.value = err.fields ?? {};
    if (!inlineFields.some(field => fields.value[field])) error.value = err.message;
  }
  finally { busy.value = false; }
}
function authenticate() {
  return act(async () => {
    const current = panel.value;
    await signIn({ username: username.value.trim(), password: password.value }, current.kind === "signup");
    if (panel.value === current) goBack();
  }, ["username", "password"]);
}
function publish() {
  if (!user.value) { openLogin({ ...panel.value, title: title.value, body: body.value }); return; }
  return act(async () => {
    const current = panel.value;
    const form = new FormData();
    form.set("title", title.value);
    form.set("body", body.value);
    const { capture } = current;
    form.set("image", capture.image, "scene.jpg");
    form.set("mode", capture.mode ?? "ground");
    if (capture.sky) form.set("sky", JSON.stringify(capture.sky));
    if (capture.scene) form.set("scene", JSON.stringify(capture.scene));
    if (capture.subject) form.set("subject", capture.subject);
    if (capture.parent) form.set("parent", String(capture.parent.id));
    if (capture.plan) form.set("plan", JSON.stringify(capture.plan));
    if (joinChallenge.value && weekChallenge.value) form.set("challenge", weekChallenge.value.key);
    const data = await communityRequest("sky-shots/", { method: "POST", body: form });
    void refreshRecords();
    if (capture.parent && remixSource.value?.id === capture.parent.id) remixSource.value = null;
    // 올린 장면은 Constellation 게시물 페이지에서 바로 이어 본다
    if (panel.value === current) { close(); router.push({ name: "post", params: { id: String(data.id) } }); }
  }, ["title", "body", "image", "sky", "scene", "subject", "parent", "plan", "challenge"]);
}
async function submitReport() {
  return act(async () => {
    await communityRequest("reports/", { method: "POST",
      body: { kind: panel.value.reportKind, target_id: panel.value.targetId, reason: reportReason.value } });
    reportSent.value = true;
  }, ["reason"]);
}
function removeReportedContent() {
  return act(async () => {
    const current = panel.value;
    await communityRequest(current.endpoint, { method: "DELETE" });
    if (panel.value === current) goBack();
    await current.onDelete?.();
  });
}

// 공유 링크(/universe?sky-shot=ID): 그 게시물의 장면을 3D 앱에서 바로 연다. 열 장면이 없으면(하늘을 잇지 않은 사진·삭제된 글) 게시물 페이지로.
async function openSharedShot(id) {
  const { ["sky-shot"]: _, ...query } = router.currentRoute.value.query;
  await router.replace({ query });
  try {
    const post = await communityRequest(`sky-shots/${id}/`);
    if (post.mode === "photo" && !post.sky) throw new Error("no scene");
    const { openScene } = await import("../constellation/atlasBridge");
    await openScene(router, post);
  } catch {
    void router.push({ name: "post", params: { id } });
  }
}
onMounted(() => {
  void restoreCommunitySession().catch(() => {});
  const id = new URLSearchParams(location.search).get("sky-shot");
  if (/^[1-9]\d*$/.test(id ?? "")) void openSharedShot(id);
});
onUnmounted(() => { if (preview.value) URL.revokeObjectURL(preview.value); });
</script>

<template>
  <Transition name="community-modal" mode="out-in" @enter="showDialog" @after-leave="dismissDialog">
  <dialog v-if="panel && heading" :key="panel.kind" class="community-dialog" :class="`modal-${panel.kind}`"
    :aria-labelledby="`community-title-${panel.kind}`" @cancel.prevent="goBack">
    <div class="community-shell">
      <header class="community-header">
        <div>
          <button v-if="panel.returnTo" type="button" class="community-back" @click="goBack">‹ 뒤로</button>
          <h2 :id="`community-title-${panel.kind}`" tabindex="-1">{{ heading }}</h2>
        </div>
        <button class="community-close" type="button" aria-label="닫기" @click="isAuth ? goBack() : close()">×</button>
      </header>

      <main class="community-main">
        <p v-if="error" class="community-error" role="alert">{{ error }}</p>
        <template v-if="panel.kind === 'compose'">
          <img class="shot" :src="preview" alt="촬영 미리보기">
          <form class="community-form" @submit.prevent="publish">
            <label>사진 제목<input v-model="title" required maxlength="80" :aria-invalid="Boolean(fields.title)">
              <small v-if="fields.title" class="community-error" role="alert">{{ fields.title }}</small>
            </label>
            <label>사진 설명<textarea v-model="body" maxlength="2000" rows="3" :aria-invalid="Boolean(fields.body)" />
              <small class="community-muted">{{ body.length }} / 2000</small>
              <small v-if="fields.body" class="community-error" role="alert">{{ fields.body }}</small>
            </label>
            <p v-if="fields.image || fields.sky || fields.scene" class="community-error" role="alert">{{ fields.image || fields.sky || fields.scene }}</p>
            <p class="community-muted">
              {{ SCENE_MODES[panel.capture.mode ?? 'ground']?.label }} 장면
              <template v-if="panel.capture.parent"> · ‘{{ panel.capture.parent.title }}’에서 출발한 리믹스</template>
              <template v-if="panel.capture.plan"> · 관측 계획 인증({{ panel.capture.plan.target }})</template>
            </p>
            <label v-if="weekChallenge" class="challenge-join">
              <input v-model="joinChallenge" type="checkbox">
              <span>이번 주 챌린지 참여 · <b>{{ weekChallenge.title }}</b></span>
            </label>
            <p v-if="fields.challenge" class="community-error" role="alert">{{ fields.challenge }}</p>
            <p class="community-muted">게시하면 사진과 장면 상태(관측 위치·시각 등)가 Constellation에 공개됩니다.</p>
            <button class="community-action primary" :disabled="busy">{{ user ? '게시' : '로그인하고 계속' }}</button>
          </form>
        </template>

        <template v-else-if="panel.kind === 'moderate'">
          <div class="empty-sky confirmation">
            <strong>{{ panel.label }}</strong><p>{{ panel.excerpt }}</p>
            <div class="community-actions">
              <button class="community-action danger" type="button" :disabled="busy" @click="removeReportedContent">삭제 확인</button>
              <button class="community-action" type="button" @click="goBack">취소</button>
            </div>
          </div>
        </template>

        <template v-else-if="panel.kind === 'report'">
          <div v-if="reportSent" class="empty-sky" role="status">
            <strong>신고가 접수되었습니다.</strong>
            <button type="button" class="community-action" @click="goBack">확인</button>
          </div>
          <form v-else class="community-form" @submit.prevent="submitReport">
            <label>신고 이유<textarea v-model="reportReason" required maxlength="500" rows="4" :aria-invalid="Boolean(fields.reason)" />
              <small v-if="fields.reason" class="community-error" role="alert">{{ fields.reason }}</small>
            </label>
            <button class="community-action primary" :disabled="busy">신고 보내기</button>
          </form>
        </template>

        <form v-else-if="isAuth" class="community-form account-form" @submit.prevent="authenticate">
          <label>아이디<input v-model="username" required maxlength="150" autocomplete="username" :aria-invalid="Boolean(fields.username)">
            <small v-if="fields.username" class="community-error" role="alert">{{ fields.username }}</small>
          </label>
          <label>비밀번호<input v-model="password" required maxlength="128" type="password" :aria-invalid="Boolean(fields.password)" :autocomplete="panel.kind === 'signup' ? 'new-password' : 'current-password'">
            <small v-if="fields.password" class="community-error" role="alert">{{ fields.password }}</small>
          </label>
          <div class="community-actions">
            <button class="community-action primary" :disabled="busy">{{ panel.kind === 'signup' ? '계정 만들기' : '로그인' }}</button>
            <button type="button" class="community-action" :disabled="busy"
              @click="openCommunity({ kind: panel.kind === 'signup' ? 'login' : 'signup', returnTo: panel.returnTo, username })">
              {{ panel.kind === 'signup' ? '로그인으로 돌아가기' : '회원가입' }}
            </button>
          </div>
        </form>
      </main>
    </div>
  </dialog>
  </Transition>
</template>

<style scoped>
.community-dialog { box-sizing: border-box; width: min(820px, calc(100vw - 28px)); height: min(720px, calc(100dvh - 32px)); max-width: none; max-height: none; margin: auto; padding: 0; border: 1px solid #ffffff2c; border-radius: var(--atlas-radius-l); background: linear-gradient(145deg,#202a38fa,#111822fa 54%); color: #edf3ff; box-shadow: 0 20px 85px #000a; overflow: hidden; }
.community-dialog::backdrop { background: #060910a8; backdrop-filter: blur(5px); }
.community-shell { height: 100%; display: flex; flex-direction: column; }
/* 확인·신고·로그인처럼 짧은 창은 내용 높이만큼만 연다(게시 창만 사진 미리보기 때문에 크게 둔다) */
.modal-moderate, .modal-report, .modal-login, .modal-signup { height: fit-content; max-height: calc(100dvh - 32px); }
.community-modal-enter-active { transition: opacity 220ms ease-out, transform 250ms cubic-bezier(.2,.75,.25,1); }
.community-modal-leave-active { transition: opacity 145ms ease-in, transform 145ms ease-in; pointer-events: none; }
.community-modal-enter-active::backdrop, .community-modal-leave-active::backdrop { transition: opacity 160ms ease; }
.community-modal-enter-from, .community-modal-leave-to { opacity: 0; transform: translateY(8px) scale(.99); }
.community-modal-enter-from::backdrop, .community-modal-leave-to::backdrop { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .community-modal-enter-active, .community-modal-leave-active,
  .community-modal-enter-active::backdrop, .community-modal-leave-active::backdrop { transition: none; }
}
.community-header { flex: none; position: sticky; z-index: 2; top: 0; display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 16px 22px; border-bottom: 1px solid #ffffff1c; background: var(--atlas-panel); }
.community-header h2 { margin: 0; font-size: clamp(1.25rem, 3vw, 1.65rem); overflow-wrap: anywhere; }
.community-close { flex: none; width: 34px; height: 34px; border: 1px solid #ffffff33; border-radius: 50%; background: transparent; color: inherit; font: inherit; font-size: 1.35rem; line-height: 1; cursor: pointer; }
.community-close:hover { border-color: #ffb4809c; }
.community-back { padding: 0; margin: 0 0 6px; border: 0; color: #ffb480; background: transparent; font: inherit; font-size: .82rem; cursor: pointer; }
.community-main { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 18px 22px 22px; }
.empty-sky { display: grid; justify-items: start; gap: 10px; padding: 22px; border: 1px dashed #ffffff35; border-radius: var(--atlas-radius-m); }
.empty-sky p { margin: 0; color: #b7c4d5; }
.shot { display: block; width: 100%; max-height: 48dvh; object-fit: contain; background: #080c14; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); }
.community-main > .community-form { margin-top: 14px; }
.modal-login .community-main, .modal-signup .community-main { display: flex; flex-direction: column; justify-content: safe center; }
.modal-login .community-error, .modal-signup .community-error { width: min(100%, 400px); margin: 0 auto 10px; }
.community-main > .account-form { width: min(100%, 400px); box-sizing: border-box; margin: 0 auto; padding: 20px; }
.account-form { max-width: 400px; margin-inline: auto; padding: 14px; border: 1px solid #ffffff22; border-radius: var(--atlas-radius-m); background: #0c1421a6; }
.review-rating { white-space: nowrap; }
.community-action.danger { color: #ffb6a2; border-color: #ffb6a263; }
.confirmation { border-style: solid; }
@media (max-width: 520px) { .community-header, .community-main { padding: 13px; } }
</style>
