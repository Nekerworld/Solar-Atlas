<script setup>
import { refreshRecords } from "../data/communityRecords";
import { computed, onMounted, ref, watch } from "vue";
import { communityRequest, communitySession, openCommunity } from "../api/communityApi";

const props = defineProps({ kind: String, target: String });
const emit = defineEmits(["summary"]);
const rows = ref([]);
const next = ref(null);
const loading = ref(false);
const loaded = ref(false);
const busy = ref(false);
const error = ref("");
const fields = ref({});
const writing = ref(false);
const rating = ref(5);
const body = ref("");
const editing = ref(null);
const own = ref(null);
const count = ref(0);
const average = ref(null);
const user = computed(() => communitySession.value?.user);
const endpoint = computed(() => `reviews/?${new URLSearchParams({ kind: props.kind, target: props.target })}`);

let requestNumber = 0;
async function load(url = endpoint.value, append = false) {
  const serial = ++requestNumber;
  loading.value = true;
  error.value = "";
  try {
    const data = await communityRequest(url);
    if (serial !== requestNumber) return;
    rows.value = append ? [...rows.value, ...data.results] : data.results;
    next.value = data.next && new URL(data.next).searchParams.get("page");
    own.value = data.my_review;
    count.value = data.count;
    average.value = data.avg_rating;
    emit("summary", { target: props.target, count: data.count, average: data.avg_rating });
    loaded.value = true;
  } catch (err) { if (serial === requestNumber) error.value = err.message; }
  finally { if (serial === requestNumber) loading.value = false; }
}
onMounted(() => load());
watch(() => user.value?.id, () => load());

function start(review = own.value) {
  fields.value = {};
  editing.value = review?.id ?? null;
  body.value = review?.body ?? "";
  rating.value = review?.rating ?? 5;
  writing.value = true;
}
async function save() {
  if (!user.value) { openCommunity({ kind: "login" }); return; }
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  fields.value = {};
  try {
    const values = { rating: rating.value, body: body.value };
    const id = editing.value ?? own.value?.id;
    if (id) await communityRequest(`reviews/${id}/`, { method: "PATCH", body: values });
    else await communityRequest("reviews/", { method: "POST", body: { ...values, kind: props.kind, target: props.target } });
    writing.value = false;
    if (props.kind === "object") void refreshRecords();
    await load();
  } catch (err) {
    fields.value = err.fields ?? {};
    error.value = fields.value.body || fields.value.rating ? "" : err.message;
  } finally { busy.value = false; }
}
function confirmDelete(review) {
  openCommunity({
    kind: "moderate", label: "리뷰 삭제", excerpt: review.body, endpoint: `reviews/${review.id}/`,
    onDelete() { if (editing.value === review.id) writing.value = false; if (props.kind === "object") void refreshRecords(); return load(); },
  });
}
function report(review) {
  const form = { kind: "report", reportKind: "review", targetId: review.id };
  openCommunity(user.value ? form : { kind: "login", returnTo: form });
}
</script>

<template>
  <details class="observation-reviews">
    <summary>
      {{ kind === 'mission' ? '임무 리뷰' : '천체 리뷰' }}
      <span v-if="loaded" class="review-summary"><span v-if="average !== null">★ {{ average.toFixed(1) }} · </span>{{ count }}개</span>
    </summary>
    <div class="review-content">
      <p v-if="error" role="alert" class="community-error">{{ error }} <button v-if="!loaded" type="button" class="community-action" @click="load()">다시 시도</button></p>
      <p v-if="loading && !loaded" role="status">리뷰를 불러오는 중…</p>
      <p v-else-if="loaded && !rows.length" class="community-muted">아직 작성된 리뷰가 없습니다.</p>
      <article v-for="review in rows" :key="review.id" class="review-record">
        <div class="review-by"><b>{{ review.author }}</b><span class="review-score" :aria-label="`5점 만점에 ${review.rating}점`">{{ '★'.repeat(review.rating) }}<span>{{ '☆'.repeat(5 - review.rating) }}</span></span></div>
        <p>{{ review.body }}</p>
        <div class="community-actions">
          <button v-if="review.author_id !== user?.id" type="button" class="community-action" @click="report(review)">신고</button>
          <button v-if="review.author_id === user?.id || user?.is_staff" type="button" class="community-action" @click="confirmDelete(review)">리뷰 삭제</button>
        </div>
      </article>
      <button v-if="next" type="button" class="community-action" :disabled="loading" @click="load(endpoint + '&page=' + encodeURIComponent(next), true)">리뷰 더 보기</button>
      <form v-if="writing" class="community-form" @submit.prevent="save">
        <fieldset class="rating-picker">
          <legend>별점</legend>
          <div class="rating-options">
            <label v-for="n in 5" :key="n">
              <input name="review-rating" v-model="rating" type="radio" :value="n" :aria-label="`${n}점`">
              <span :class="{ filled: n <= rating }" aria-hidden="true">{{ n <= rating ? '★' : '☆' }}</span>
            </label>
          </div>
          <small v-if="fields.rating" class="community-error" role="alert">{{ fields.rating }}</small>
        </fieldset>
        <label>리뷰 내용
          <textarea v-model="body" rows="3" maxlength="2000" required :aria-invalid="Boolean(fields.body)" />
          <small class="community-muted">{{ body.length }} / 2000</small>
          <small v-if="fields.body" class="community-error" role="alert">{{ fields.body }}</small>
        </label>
        <div class="community-actions">
          <button class="community-action primary" :disabled="busy">{{ !user ? '로그인하고 계속' : editing || own ? '수정 저장' : '리뷰 등록' }}</button>
          <button type="button" class="community-action" @click="writing = false">취소</button>
        </div>
      </form>
      <button v-else-if="loaded" class="community-action" type="button" @click="start()">{{ own ? '내 리뷰 수정' : '리뷰 쓰기' }}</button>
    </div>
  </details>
</template>

<style scoped>
.observation-reviews { margin: 14px 0; border: 1px solid #ffffff26; border-radius: var(--atlas-radius-m); background: #101722db; color: #e7eaf2; text-align: start; }
.observation-reviews summary { cursor: pointer; padding: 11px 14px; color: #ffbf91; font-size: .92rem; font-weight: 650; }
.review-summary { color: #cbd8eb; font-size: .8rem; margin-inline-start: 8px; }
.review-content { padding: 0 14px 14px; display: grid; gap: 10px; }
.review-content > p { margin: 5px 0; }
.review-record { padding: 10px 0; border-bottom: 1px solid #ffffff22; }
.review-record p { margin: 7px 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.55; }
.review-by { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.review-score { color: #ffd27a; font-size: .82rem; white-space: nowrap; }
.review-score span { color: #a9b3c5; }
.rating-picker { padding: 0; margin: 0; border: 0; }
.rating-picker legend { color: #c7d4e4; font-size: .83rem; }
.rating-options { display: flex; gap: 4px; }
.rating-options label { cursor: pointer; position: relative; }
.rating-options input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; appearance: none; opacity: 0; cursor: pointer; }
.rating-options label span { display: block; padding: 3px 6px; font-size: 1.45rem; border-radius: var(--atlas-radius-s); color: #b7c4d5; }
.rating-options label .filled, .rating-options label:hover span { color: #ffd27a; }
.rating-options input:focus-visible + span { outline: 2px solid #ffb480; }
</style>
