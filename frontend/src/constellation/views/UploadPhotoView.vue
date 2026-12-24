<script setup>
import { refreshRecords } from "../../data/communityRecords";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PhotoCropper from "../components/PhotoCropper.vue";
import { clearShare, readShare } from "../../planner/share";
import { readExif } from "../exif";
import { communityRequest, coords, ensureSession, user } from "../shared";

// 직접 찍은 사진 올리기: 고르고 → 자르고 → 설명을 붙여 올린다.
// JPEG의 EXIF에 촬영 시각·위치가 있으면 "그날 밤 하늘"을 이어 줄지 묻는다(기본은 끔, 위치는 약 10km 단위로만 저장).
const router = useRouter();
const route = useRoute();
const MAX_SOURCE = 25 * 1024 * 1024;
const MAX_UPLOAD = 5 * 1024 * 1024;
const ASPECTS = [["원본", null], ["1:1", 1], ["4:5", 4 / 5], ["16:9", 16 / 9]];

const source = ref("");
const aspect = ref(null);
const cropper = ref(null);
const exif = ref(null);
const title = ref("");
const body = ref("");
const linkSky = ref(false);
const takenAt = ref("");
const subjectQuery = ref("");
const subjectOptions = ref([]);
// 천체 허브의 "사진 올리기"로 왔으면 그 천체를 주인공으로 미리 고른다
const subject = ref(typeof route.query.subject === "string" && route.query.subject
  ? { id: route.query.subject, title: String(route.query.subjectTitle || route.query.subject) } : null);

// 플래너의 관측 기록에서 왔으면 그 계획을 함께 붙인다. 장소 이름은 사용자가 켤 때만 공개한다.
const plan = ref(route.query.plan ? readShare() : null);
const planTarget = ref(0);
const showPlace = ref(false);
const watched = computed(() => plan.value?.targets[planTarget.value]);
const planDay = time => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" }).format(new Date(time));
watch(watched, (next, before) => {
  if (!next) return;
  subject.value = next.subject ? { id: next.subject, title: next.name } : null;
  if (!title.value || title.value === `${before?.name} 관측`) title.value = `${next.name} 관측`;
  if (source.value && !exif.value?.takenAt) takenAt.value = toLocalInput(new Date(next.time));
}, { immediate: true });
function detachPlan() {
  if (!exif.value?.takenAt) takenAt.value = "";
  if (exif.value?.lat == null) linkSky.value = false;
  plan.value = null;
  clearShare();
}
const busy = ref(false);
const error = ref("");
const dragging = ref(false);

// 사진에 위치가 없으면 계획의 관측지를 쓴다(플래너가 이미 약 10km 단위로 뭉개서 넘긴다).
const place = computed(() => exif.value?.lat != null ? { lat: exif.value.lat, lon: exif.value.lon }
  : plan.value?.lat != null ? { lat: plan.value.lat, lon: plan.value.lon } : null);
const coarsePlace = computed(() => place.value && coords({ lat: Math.round(place.value.lat * 10) / 10, lon: Math.round(place.value.lon * 10) / 10 }));
const hashtags = computed(() => [...new Set([...`${title.value} ${body.value}`.matchAll(/#([\p{L}\p{N}_]{1,30})/gu)].map(m => m[1].toLowerCase()))].slice(0, 10));
const ready = computed(() => Boolean(source.value && title.value.trim()) && !busy.value);

// datetime-local 입력값(로컬 시각) ↔ Date
const toLocalInput = date => {
  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

async function choose(file) {
  error.value = "";
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    error.value = "JPEG, PNG, WebP 사진만 올릴 수 있어요.";
    return;
  }
  if (file.size > MAX_SOURCE) {
    error.value = "25MB 이하의 사진을 골라 주세요. 올릴 때는 자동으로 줄여서 보내요.";
    return;
  }
  exif.value = file.type === "image/jpeg" ? readExif(await file.arrayBuffer()) : null;
  const taken = exif.value?.takenAt ?? (watched.value && new Date(watched.value.time));
  takenAt.value = taken ? toLocalInput(taken) : "";
  linkSky.value = false;
  if (source.value) URL.revokeObjectURL(source.value);
  source.value = URL.createObjectURL(file);
}
function pick(event) { void choose(event.target.files?.[0]); event.target.value = ""; }
function drop(event) { dragging.value = false; void choose(event.dataTransfer.files?.[0]); }

let subjectTimer;
function searchSubject() {
  clearTimeout(subjectTimer);
  const q = subjectQuery.value.trim();
  if (!q) { subjectOptions.value = []; return; }
  subjectTimer = setTimeout(async () => {
    try { subjectOptions.value = (await communityRequest(`search/?q=${encodeURIComponent(q)}`)).objects; }
    catch { subjectOptions.value = []; }
  }, 250);
}
function setSubject(row) { subject.value = row; subjectQuery.value = ""; subjectOptions.value = []; }

// 하늘 상태: 그 시각·그 위치에서 남쪽 45° 위를 넓게(70°) 본 하늘. 주인공 천체가 있으면 플라네타리움이 그쪽을 찾아 준다.
function skyState() {
  if (!linkSky.value || !place.value || !takenAt.value) return null;
  const timeMs = new Date(takenAt.value).getTime();
  if (!Number.isFinite(timeMs)) return null;
  return {
    body: "earth", lat: place.value.lat, lon: place.value.lon, alt: 0,
    azimuth: 180, altitude: 45, fov: 70, timeMs,
    ...(subject.value ? { subject: subject.value.id } : {}),
  };
}

async function photoBlob() {
  // 5MB를 넘으면 품질을 낮추고, 그래도 크면 크기를 줄인다
  for (const [side, quality] of [[2048, 0.9], [2048, 0.8], [1600, 0.8], [1280, 0.75]]) {
    const blob = await cropper.value.render(side, quality);
    if (blob.size <= MAX_UPLOAD) return blob;
  }
  throw new Error("사진을 5MB 이하로 줄이지 못했어요. 더 작게 잘라 주세요.");
}

async function publish() {
  if (!ready.value) return;
  busy.value = true;
  error.value = "";
  try {
    const form = new FormData();
    form.set("image", await photoBlob(), "photo.jpg");
    form.set("title", title.value.trim().slice(0, 80));
    form.set("body", body.value.trim());
    form.set("mode", "photo");
    if (subject.value) form.set("subject", subject.value.id);
    const sky = skyState();
    if (sky) form.set("sky", JSON.stringify(sky));
    // 계획의 시작 시각은 게시물 화면에서 쓰지 않아 보내지 않는다. 2026-12-23 이전 서버는 start가 오면 500을 낸다.
    if (watched.value) form.set("plan", JSON.stringify({ target: watched.value.name,
      ...(showPlace.value && { place: plan.value.place.slice(0, 120) }) }));
    const data = await communityRequest("sky-shots/", { method: "POST", body: form });
    void refreshRecords();
    if (plan.value) {
      const draft = plan.value;
      clearShare();
      // 계획 카드에서 이 게시물을 열 수 있게 번호를 남긴다. 지금 못 보내면 플래너를 다시 열 때 보낸다.
      void import("../../planner/planStore").then(store => store.attachShot(draft, data.id)).catch(() => {});
    }
    router.push({ name: "post", params: { id: String(data.id) } });
  } catch (err) { error.value = err.message; }
  finally { busy.value = false; }
}

onMounted(async () => {
  await ensureSession();
  if (!user.value) router.replace({ name: "login", query: { next: route.fullPath } });
});
onBeforeUnmount(() => { if (source.value) URL.revokeObjectURL(source.value); clearTimeout(subjectTimer); });
</script>

<template>
  <section class="upload">
    <h1>내 사진 올리기</h1>
    <p class="lead">망원경이나 카메라로 직접 찍은 하늘 사진을 올려요. 촬영 정보가 있으면 그날 밤 하늘을 Solar Atlas에서 다시 열 수 있게 이어 줄 수 있어요.</p>

    <fieldset v-if="plan" class="exif">
      <legend>관측 계획 인증</legend>
      <p><b>{{ watched.name }}</b> {{ planDay(watched.start) }}에 관측한 계획을 함께 올려요. <button type="button" class="detach" @click="detachPlan">계획 빼기</button></p>
      <label v-if="plan.targets.length > 1" class="field">찍은 대상
        <select v-model="planTarget"><option v-for="(target, index) in plan.targets" :key="index" :value="index">{{ target.name }}</option></select>
      </label>
      <label class="check"><input v-model="showPlace" type="checkbox"><span>장소 이름도 공개하기<small>켜면 "{{ plan.place }}"이 게시물에 보여요.</small></span></label>
    </fieldset>

    <label v-if="!source" class="drop" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="drop">
      <input type="file" accept="image/jpeg,image/png,image/webp" @change="pick">
      <b>사진 고르기</b>
      <span>또는 여기로 끌어 놓기 · JPEG, PNG, WebP · 25MB 이하</span>
    </label>

    <template v-else>
      <div class="aspects" role="radiogroup" aria-label="자르기 비율">
        <button v-for="[label, value] in ASPECTS" :key="label" type="button" role="radio" :aria-checked="aspect === value" @click="aspect = value">{{ label }}</button>
        <label class="change">다른 사진<input type="file" accept="image/jpeg,image/png,image/webp" @change="pick"></label>
      </div>
      <PhotoCropper ref="cropper" :src="source" :aspect="aspect" />
      <p class="hint">끌어서 위치를, 슬라이더나 휠로 확대를 맞춰요. 올릴 때 사진 속 촬영 정보(EXIF)는 모두 지워져요.</p>

      <fieldset v-if="exif || plan" class="exif">
        <legend>{{ exif?.takenAt || exif?.lat != null ? "사진에서 찾은 촬영 정보" : "촬영 정보" }}</legend>
        <p v-if="exif?.takenAt || plan">촬영 시각
          <input v-model="takenAt" type="datetime-local" aria-label="촬영 시각">
          <small v-if="!exif?.takenAt">사진에 시각이 없어서 계획의 시각을 넣었어요. 다르면 고쳐 주세요.</small>
          <small v-else-if="!exif.zoneKnown">카메라에 시간대가 없어 이 컴퓨터의 시간대로 읽었어요. 다르면 고쳐 주세요.</small>
        </p>
        <p v-if="place">촬영 위치 <b>{{ coarsePlace }}</b> 근처<small v-if="exif?.lat == null">계획의 관측지예요.</small></p>
        <label v-if="place && takenAt" class="check">
          <input v-model="linkSky" type="checkbox">
          <span>이 사진에 그날 밤 하늘 연결하기<small>위치는 약 10km 단위로 뭉개서 공개돼요. 정확한 촬영 장소는 저장하지 않아요.</small></span>
        </label>
        <p v-else class="muted">위치 정보가 없어 하늘을 연결할 수 없어요.</p>
      </fieldset>
    </template>

    <label class="field">제목
      <input v-model="title" maxlength="80" required placeholder="예: 베란다에서 본 쌍둥이자리 유성우">
    </label>
    <label class="field">설명 (선택)
      <textarea v-model="body" maxlength="2000" rows="3" placeholder="장비, 노출, 그날의 하늘… #유성우 처럼 태그를 달면 검색에 걸려요" />
    </label>
    <p v-if="hashtags.length" class="tags">태그 <span v-for="tag in hashtags" :key="tag">#{{ tag }}</span></p>

    <div class="field">찍은 천체 (선택)
      <div v-if="subject" class="subject">#{{ subject.title }} <button type="button" aria-label="찍은 천체 지우기" @click="subject = null">×</button></div>
      <template v-else>
        <input v-model="subjectQuery" placeholder="예: 화성, 오리온 대성운" aria-label="찍은 천체 검색" @input="searchSubject">
        <ul v-if="subjectOptions.length" class="options">
          <li v-for="row in subjectOptions" :key="row.id"><button type="button" @click="setSubject(row)">{{ row.title }} <small>{{ row.type }}</small></button></li>
        </ul>
      </template>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button type="button" class="go" :disabled="!ready" @click="publish">{{ busy ? '올리는 중…' : 'Constellation에 올리기' }}</button>
  </section>
</template>

<style scoped>
.upload { width: min(560px, 100%); margin: 0 auto; display: grid; gap: 14px; }
h1 { margin: 0; font-size: 22px; }
.lead, .hint, .muted { margin: 0; color: var(--c-muted); }
.hint { font-size: 12.5px; }
.drop { display: grid; place-items: center; gap: 6px; padding: 48px 16px; border: 1.5px dashed var(--c-border); border-radius: 14px; background: var(--c-surface); cursor: pointer; text-align: center; }
.drop.dragging, .drop:hover { border-color: var(--c-accent); }
.drop input, .change input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.drop:focus-within { outline: 2px solid var(--c-accent); outline-offset: 2px; }
.drop span { color: var(--c-muted); font-size: 13px; }
.aspects { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.aspects button, .change { position: relative; padding: 5px 12px; border: 1px solid var(--c-border); border-radius: 999px; background: none; color: var(--c-text); font: inherit; font-size: 13px; cursor: pointer; }
.aspects button[aria-checked="true"] { border-color: var(--c-accent); color: var(--c-accent); font-weight: 600; }
.change { margin-left: auto; color: var(--c-muted); }
.change:focus-within { outline: 2px solid var(--c-accent); }
.exif { display: grid; gap: 8px; margin: 0; padding: 12px 14px; border: 1px solid var(--c-border); border-radius: 12px; }
.exif legend { padding: 0 6px; color: var(--c-muted); font-size: 12.5px; }
.exif p { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13.5px; }
.exif small, .check small { display: block; color: var(--c-muted); font-size: 12px; }
.exif select { justify-self: start; padding: 8px 10px; border: 1px solid var(--c-border); border-radius: 8px; background: var(--c-surface); color: var(--c-text); font: inherit; }
.detach { padding: 0; border: 0; background: none; color: var(--c-muted); font: inherit; font-size: 12.5px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.check { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; cursor: pointer; }
.check input { margin-top: 3px; accent-color: var(--c-accent); }
.field { display: grid; gap: 6px; color: var(--c-muted); font-size: 13px; }
:is(.field, .exif) :is(input:not([type="checkbox"]), textarea) { padding: 8px 10px; border: 1px solid var(--c-border); border-radius: 8px; background: var(--c-surface); color: var(--c-text); font: inherit; }
.tags { margin: -6px 0 0; display: flex; flex-wrap: wrap; gap: 6px; color: var(--c-muted); font-size: 12.5px; }
.tags span { color: var(--c-accent); }
.subject { justify-self: start; display: flex; align-items: center; gap: 6px; padding: 4px 6px 4px 12px; border-radius: 999px; background: var(--c-elevated); color: var(--c-text); }
.subject button { border: 0; background: none; color: var(--c-muted); font-size: 16px; cursor: pointer; }
.options { list-style: none; margin: 0; padding: 4px; border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-surface); }
.options button { width: 100%; padding: 7px 10px; border: 0; border-radius: 6px; background: none; color: var(--c-text); font: inherit; text-align: left; cursor: pointer; }
.options button:hover { background: var(--c-elevated); }
.options small { color: var(--c-muted); }
.error { margin: 0; color: #ff8a8a; }
.go { justify-self: start; padding: 10px 18px; border: 0; border-radius: 10px; background: var(--c-accent); color: #061024; font-weight: 700; cursor: pointer; }
.go:disabled { opacity: .5; cursor: default; }
</style>
