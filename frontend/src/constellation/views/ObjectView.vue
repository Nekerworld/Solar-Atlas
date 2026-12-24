<script setup>
import { refreshRecords } from "../../data/communityRecords";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { askConfirm } from "../../data/confirmDialog";
import { noteInterest } from "../../data/interestTrail";
import { assetUrl } from "../../assetUrl";
import CAvatar from "../components/CAvatar.vue";
import PostGrid from "../components/PostGrid.vue";
import { atlasCall, communityRequest, inAtlas, MODE_LABELS, timeAgo, user } from "../shared";
import { tonightSky } from "../tonight";

// 천체 허브: 커뮤니티의 단위를 게시물이 아니라 천체로 둔다.
// 도감 문서 + 이 천체를 기록한 사람들(장면·감상) + 다음에 볼 천체를 한 화면에 모으고, 3D 앱의 그 천체로 바로 이어 준다.
const props = defineProps({ objectId: { type: String, required: true } });
const route = useRoute();
const router = useRouter();
const hub = ref(null);
const error = ref("");
const scenes = ref([]);
const sceneSort = ref("popular");
const reviews = ref(null);
const tonight = ref(null);
const image = ref(null);

// 감상 작성 상태(아래 watch가 천체를 바꿀 때 비우므로 먼저 둔다)
const form = ref(null);
const formError = ref("");
const busy = ref(false);

const integrated = inAtlas(router);
const canFocus = ref(false);
const canPlan = ref(false);

const overview = computed(() => hub.value?.article?.sections[0]?.body || hub.value?.description || "");
const moreSections = computed(() => hub.value?.article?.sections.slice(1) ?? []);
const modeRows = computed(() => Object.entries(hub.value?.stats.modes ?? {}).sort((a, b) => b[1] - a[1]));
const visibleTonight = computed(() => tonight.value?.bodies.find(body => body.id === props.objectId));
const timeFormat = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit" });
const ratingText = rating => (rating == null ? "–" : rating.toFixed(1));
const stars = rating => "★".repeat(rating) + "☆".repeat(5 - rating);
// 받침이 있으면 "을", 없으면 "를"(한글이 아닌 이름은 "를")
const eul = word => { const code = word.charCodeAt(word.length - 1) - 0xAC00; return code >= 0 && code < 11172 && code % 28 ? "을" : "를"; };
const hubLink = id => ({ name: "object", params: { objectId: id } });
const loginNext = () => ({ name: "login", query: { next: route.fullPath } });

async function loadHub(id) {
  hub.value = null;
  error.value = "";
  image.value = null;
  try {
    hub.value = await communityRequest(`objects/${encodeURIComponent(id)}/`);
  } catch (err) {
    error.value = err.status === 404 ? "도감에 없는 천체예요." : err.message;
    return;
  }
  noteInterest(id);
  // 사진: 3D 앱의 코덱스와 같은 표(천체별 사진 → 태양계 문서 사진)에서 고른다
  const [{ default: images }, { solarArticleImage }] = await Promise.all([import("../../data/codexImages.json"), import("../../data/codexArticles")]);
  const found = images[id] ?? (id.startsWith("sol:") ? solarArticleImage({ category: "solar", record: { name: id.slice(4) } }) : null);
  if (found && hub.value?.id === id) image.value = found;
}
async function loadScenes(id) {
  try { scenes.value = (await communityRequest(`sky-shots/?subject=${encodeURIComponent(id)}&sort=${sceneSort.value}`)).results.slice(0, 9); }
  catch { scenes.value = []; }
}
async function loadReviews(id) {
  try { reviews.value = await communityRequest(`reviews/?kind=object&target=${encodeURIComponent(id)}`); }
  catch { reviews.value = null; }
}
async function loadMoreReviews() {
  const page = new URL(reviews.value.next).searchParams.get("page");
  const data = await communityRequest(`reviews/?kind=object&target=${encodeURIComponent(props.objectId)}&page=${page}`);
  reviews.value = { ...data, results: [...reviews.value.results, ...data.results] };
}

watch(() => props.objectId, async id => {
  form.value = null;
  canFocus.value = canPlan.value = false;
  void loadScenes(id);
  void loadReviews(id);
  await loadHub(id);
  if (integrated && hub.value) {
    const bridge = await import("../atlasBridge");
    canFocus.value = bridge.canFocus(id);
    canPlan.value = bridge.canPlan(id);
  }
}, { immediate: true });
watch(sceneSort, () => loadScenes(props.objectId));
if (props.objectId.startsWith("sol:")) tonightSky().then(sky => { tonight.value = sky; });

// 3D 앱으로 잇기(앱 안에서 열렸을 때만)
const focus = () => atlasCall(router, "focusObject", props.objectId);
const plan = () => atlasCall(router, "planFor", props.objectId);
const openCodex = () => atlasCall(router, "openCodex", props.objectId, hub.value?.title);

// 감상: 한 사람이 천체마다 하나. 있으면 고치고, 없으면 새로 쓴다.
function startReview() {
  const mine = reviews.value?.my_review;
  form.value = { rating: mine?.rating ?? 5, body: mine?.body ?? "" };
  formError.value = "";
}
async function saveReview() {
  if (!form.value.body.trim()) { formError.value = "감상을 적어 주세요."; return; }
  busy.value = true;
  formError.value = "";
  try {
    const mine = reviews.value?.my_review;
    const body = { rating: form.value.rating, body: form.value.body.trim() };
    if (mine) await communityRequest(`reviews/${mine.id}/`, { method: "PATCH", body });
    else await communityRequest("reviews/", { method: "POST", body: { kind: "object", target: props.objectId, ...body } });
    form.value = null;
    await Promise.all([loadReviews(props.objectId), loadHub(props.objectId), refreshRecords()]);
  } catch (err) { formError.value = err.message; }
  finally { busy.value = false; }
}
async function removeReview() {
  const mine = reviews.value?.my_review;
  if (!mine || !await askConfirm({ title: "감상 삭제", message: "내 감상을 지울까요? 되돌릴 수 없어요.", confirm: "삭제", danger: true })) return;
  try {
    await communityRequest(`reviews/${mine.id}/`, { method: "DELETE" });
    form.value = null;
    await Promise.all([loadReviews(props.objectId), loadHub(props.objectId), refreshRecords()]);
  } catch (err) { formError.value = err.message; }
}
</script>

<template>
  <article class="hub">
    <p v-if="error" class="state" role="alert">{{ error }} <RouterLink :to="{ name: 'search' }">천체 찾기</RouterLink></p>
    <p v-else-if="!hub" class="state" role="status">불러오는 중…</p>
    <template v-else>
      <header class="hero">
        <figure v-if="image" class="hero-image">
          <img :src="assetUrl(image.path)" :alt="image.alt">
          <figcaption v-if="image.credit">
            <a v-if="image.source" :href="image.source" target="_blank" rel="noopener noreferrer">{{ image.credit }}</a>
            <template v-else>{{ image.credit }}</template>
          </figcaption>
        </figure>
        <div class="hero-text">
          <p class="kind">
            {{ hub.category.label }}<template v-if="hub.type && hub.type !== hub.category.label"> · {{ hub.type }}</template>
            <template v-if="hub.parent"> · <RouterLink :to="hubLink(hub.parent.id)">{{ hub.parent.title }}</RouterLink>{{ eul(hub.parent.title) }} 도는 천체</template>
          </p>
          <h1>{{ hub.title }}</h1>
          <p class="overview">{{ overview }}</p>
          <p v-if="visibleTonight" class="tonight">
            오늘 밤 {{ tonight.place.label }}에서 보여요 · {{ timeFormat.format(visibleTonight.time) }}쯤 고도 {{ visibleTonight.altitude.toFixed(0) }}°
          </p>
          <ul class="stats" aria-label="이 천체의 기록">
            <li><b>{{ hub.stats.recorders }}</b>명이 기록</li>
            <li><b>{{ hub.stats.scenes }}</b>장면</li>
            <li><b>{{ hub.stats.reviews }}</b>감상</li>
            <li><b>★ {{ ratingText(hub.stats.rating) }}</b>평균</li>
          </ul>
          <div class="actions">
            <template v-if="integrated">
              <button v-if="canFocus" type="button" class="primary" @click="focus">우주에서 보기</button>
              <button v-if="canPlan" type="button" @click="plan">관측 계획 세우기</button>
              <button type="button" @click="openCodex">도감 문서</button>
            </template>
            <RouterLink :to="{ name: 'upload', query: { subject: hub.id, subjectTitle: hub.title } }">사진 올리기</RouterLink>
          </div>
        </div>
      </header>

      <div class="columns">
        <div class="main">
          <section aria-labelledby="scenes-title">
            <div class="section-head">
              <h2 id="scenes-title">장면 <small>{{ hub.stats.scenes }}</small></h2>
              <div class="tabs" role="tablist" aria-label="장면 정렬">
                <button v-for="[id, label] in [['popular', '인기'], ['recent', '최신']]" :key="id" type="button" role="tab"
                  :aria-selected="sceneSort === id" @click="sceneSort = id">{{ label }}</button>
              </div>
            </div>
            <p v-if="modeRows.length" class="modes">
              <span v-for="[mode, count] in modeRows" :key="mode">{{ MODE_LABELS[mode] ?? mode }} {{ count }}</span>
            </p>
            <PostGrid v-if="scenes.length" :posts="scenes" />
            <p v-else class="note">아직 이 천체의 장면이 없어요. 3D 앱에서 이 천체를 찍거나 사진을 올려 첫 장면을 남겨 보세요.</p>
            <RouterLink v-if="hub.stats.scenes > scenes.length" class="more" :to="{ name: 'explore', query: { subject: hub.id } }">장면 모두 보기 ›</RouterLink>
          </section>

          <section aria-labelledby="reviews-title">
            <div class="section-head">
              <h2 id="reviews-title">감상 <small>{{ hub.stats.reviews }}</small></h2>
              <template v-if="!form">
                <button v-if="user" type="button" class="write" @click="startReview">{{ reviews?.my_review ? '내 감상 고치기' : '감상 남기기' }}</button>
                <RouterLink v-else :to="loginNext()" class="write">로그인하고 감상 남기기</RouterLink>
              </template>
            </div>
            <form v-if="form" class="review-form" @submit.prevent="saveReview">
              <div class="rating" role="radiogroup" aria-label="별점">
                <button v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="form.rating === n" :aria-label="`${n}점`"
                  :class="{ on: n <= form.rating }" @click="form.rating = n">★</button>
              </div>
              <textarea v-model="form.body" maxlength="2000" rows="4" placeholder="이 천체를 보며 느낀 점, 관측 팁, 알게 된 사실을 남겨 주세요." />
              <p v-if="formError" class="error" role="alert">{{ formError }}</p>
              <div class="form-actions">
                <button v-if="reviews?.my_review" type="button" class="danger" @click="removeReview">삭제</button>
                <button type="button" @click="form = null">취소</button>
                <button type="submit" class="primary" :disabled="busy">{{ reviews?.my_review ? '고치기' : '남기기' }}</button>
              </div>
            </form>
            <ul v-if="reviews?.results.length" class="reviews">
              <li v-for="item in reviews.results" :key="item.id">
                <CAvatar :name="item.author" :size="32" />
                <div>
                  <p class="review-head">
                    <RouterLink :to="{ name: 'user', params: { username: item.author } }"><b>{{ item.author }}</b></RouterLink>
                    <span class="review-stars" :aria-label="`별점 ${item.rating}점`">{{ stars(item.rating) }}</span>
                    <time>{{ timeAgo(item.created_at) }}</time>
                  </p>
                  <p class="review-body">{{ item.body }}</p>
                </div>
              </li>
            </ul>
            <p v-else-if="!form" class="note">첫 감상을 남겨 보세요.</p>
            <button v-if="reviews?.next" type="button" class="more" @click="loadMoreReviews">감상 더 보기</button>
          </section>

          <section v-if="moreSections.length" aria-label="도감 문서">
            <details v-for="section in moreSections" :key="section.heading" class="doc">
              <summary>{{ section.heading }}</summary>
              <p>{{ section.body }}</p>
            </details>
          </section>
        </div>

        <aside class="side">
          <section v-if="hub.article?.facts.length" aria-labelledby="facts-title">
            <h2 id="facts-title">기본 정보</h2>
            <dl class="facts">
              <div v-for="fact in hub.article.facts" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
            </dl>
          </section>

          <section aria-labelledby="next-title">
            <h2 id="next-title">다음에 볼 천체</h2>
            <ul v-if="hub.next.length" class="links">
              <li v-for="item in hub.next" :key="item.id">
                <RouterLink :to="hubLink(item.id)"><b>{{ item.title }}</b><span>{{ item.reason }}<template v-if="item.scenes"> · 장면 {{ item.scenes }}</template></span></RouterLink>
              </li>
            </ul>
            <p v-else class="note">추천할 천체가 아직 없어요.</p>
          </section>

          <section v-if="hub.observers.length" aria-labelledby="observers-title">
            <h2 id="observers-title">이 천체를 기록한 관측가</h2>
            <ul class="people">
              <li v-for="person in hub.observers" :key="person.username">
                <CAvatar :name="person.username" :size="30" />
                <RouterLink :to="{ name: 'user', params: { username: person.username } }"><b>{{ person.username }}</b></RouterLink>
                <span>장면 {{ person.scenes }} · 감상 {{ person.reviews }}</span>
              </li>
            </ul>
          </section>

          <section v-if="hub.stats.events.length" aria-labelledby="events-title">
            <h2 id="events-title">함께 본 밤</h2>
            <ul class="chips">
              <li v-for="key in hub.stats.events" :key="key"><RouterLink :to="{ name: 'event', params: { key } }">{{ key }}</RouterLink></li>
            </ul>
          </section>

          <section v-if="hub.moons.length" aria-labelledby="moons-title">
            <h2 id="moons-title">이 천체를 도는 천체</h2>
            <ul class="chips">
              <li v-for="moon in hub.moons" :key="moon.id"><RouterLink :to="hubLink(moon.id)">{{ moon.title }}</RouterLink></li>
            </ul>
          </section>

          <section v-if="hub.place_count" aria-labelledby="places-title">
            <h2 id="places-title">표면 지명 <small>{{ hub.place_count.toLocaleString() }}</small></h2>
            <ul class="chips">
              <li v-for="place in hub.places" :key="place.id"><RouterLink :to="hubLink(place.id)">{{ place.title }}</RouterLink></li>
            </ul>
          </section>
        </aside>
      </div>
    </template>
  </article>
</template>

<style scoped>
.hub { width: min(1080px, 100%); margin: 0 auto; display: grid; gap: 22px; }
.state { text-align: center; color: var(--c-muted); }
.state a { color: var(--c-accent); }
.hero { display: grid; grid-template-columns: minmax(0, 340px) 1fr; gap: 24px; align-items: start; }
.hero:not(:has(.hero-image)) { grid-template-columns: 1fr; }
.hero-image { margin: 0; display: grid; gap: 6px; }
.hero-image img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 16px; background: #05070c; }
.hero-image figcaption, .hero-image a { color: var(--c-muted); font-size: 11.5px; }
.hero-text { display: grid; gap: 10px; align-content: start; }
.kind { margin: 0; color: var(--c-muted); font-size: 13px; }
.kind a { color: var(--c-accent); }
h1 { margin: 0; font-size: 30px; }
.overview { margin: 0; line-height: 1.65; }
.tonight { margin: 0; padding: 8px 12px; border-radius: 10px; background: #ffd98a1a; color: #ffd98a; font-size: 13.5px; }
.stats { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.stats li { display: grid; padding: 8px 14px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); color: var(--c-muted); font-size: 12px; }
.stats b { color: var(--c-text); font-size: 17px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.actions button, .actions a { padding: 8px 14px; border: 1px solid var(--c-border); border-radius: 10px; background: none; color: var(--c-text); font: inherit; font-size: 13.5px; cursor: pointer; }
.actions button:hover, .actions a:hover { border-color: var(--c-accent); }
.actions .primary, .form-actions .primary { border-color: var(--c-accent); background: var(--c-accent); color: #061024; font-weight: 700; }
.columns { display: grid; grid-template-columns: 1fr 300px; gap: 28px; align-items: start; }
.main, .side { display: grid; gap: 26px; min-width: 0; }
section { display: grid; gap: 10px; }
h2 { margin: 0; font-size: 16px; }
h2 small { color: var(--c-accent); font-size: 13px; }
.side h2 { color: var(--c-muted); font-size: 13.5px; font-weight: 600; }
.section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.tabs { display: flex; padding: 3px; border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-surface); }
.tabs button { padding: 4px 12px; border: 0; border-radius: 8px; background: none; color: var(--c-muted); cursor: pointer; }
.tabs button[aria-selected="true"] { background: var(--c-elevated); color: var(--c-text); font-weight: 600; }
.modes { margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.modes span { padding: 2px 8px; border-radius: 999px; background: var(--c-elevated); color: var(--c-muted); font-size: 12px; }
.note { margin: 0; color: var(--c-muted); font-size: 13.5px; }
.more { justify-self: start; border: 0; background: none; color: var(--c-accent); font: inherit; font-size: 13.5px; cursor: pointer; padding: 0; }
.write { border: 0; background: none; color: var(--c-accent); font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; }
.review-form { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
.rating { display: flex; gap: 2px; }
.rating button { border: 0; background: none; color: #4a5266; font-size: 24px; line-height: 1; cursor: pointer; padding: 0 2px; }
.rating button.on { color: #ffd27a; }
textarea { width: 100%; box-sizing: border-box; padding: 10px; border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-bg, #05070c); color: var(--c-text); font: inherit; resize: vertical; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.form-actions button { padding: 7px 14px; border: 1px solid var(--c-border); border-radius: 8px; background: none; color: var(--c-text); font: inherit; font-size: 13px; cursor: pointer; }
.form-actions .danger { margin-right: auto; color: #ff6b81; }
.form-actions button:disabled { opacity: .5; }
.error { margin: 0; color: #ff8a8a; font-size: 13px; }
.reviews { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
.reviews li { display: flex; gap: 10px; align-items: flex-start; }
.reviews li > div { display: grid; gap: 4px; min-width: 0; }
.review-head { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13.5px; }
.review-stars { color: #ffd27a; letter-spacing: 1px; }
.review-head time { color: var(--c-muted); font-size: 12px; }
.review-body { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.6; }
.doc { padding: 10px 14px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
.doc summary { cursor: pointer; font-weight: 600; }
.doc p { margin: 10px 0 0; line-height: 1.65; color: var(--c-muted); }
.facts { margin: 0; display: grid; gap: 6px; font-size: 13px; }
.facts div { display: flex; justify-content: space-between; gap: 12px; padding-bottom: 6px; border-bottom: 1px solid var(--c-border); }
.facts dt { color: var(--c-muted); }
.facts dd { margin: 0; text-align: right; }
.links, .people, .chips { list-style: none; margin: 0; padding: 0; }
.links { display: grid; gap: 6px; }
.links a { display: grid; gap: 2px; padding: 9px 12px; border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-surface); }
.links a:hover { border-color: var(--c-accent); }
.links span, .people span { color: var(--c-muted); font-size: 12px; }
.people { display: grid; gap: 10px; }
.people li { display: grid; grid-template-columns: auto 1fr; column-gap: 10px; align-items: center; }
.people li > :first-child { grid-row: span 2; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips a { display: block; padding: 4px 10px; border: 1px solid var(--c-border); border-radius: 999px; font-size: 12.5px; }
.chips a:hover { border-color: var(--c-accent); }
@media (max-width: 860px) {
  .hero, .columns { grid-template-columns: 1fr; }
  .hero-image { max-width: 320px; }
}
</style>
