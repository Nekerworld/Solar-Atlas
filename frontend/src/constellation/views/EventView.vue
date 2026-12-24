<script setup>
import { computed, ref, watch } from "vue";
import EventFigure from "../components/EventFigure.vue";
import PostGrid from "../components/PostGrid.vue";
import { communityRequest, user } from "../shared";
import { position } from "../tonight";

// 같은 하늘 아래: 천문 이벤트(유성우·식) 목록과, 고른 이벤트 밤에 여러 곳에서 찍은 장면 모음.
const props = defineProps({ eventKey: { type: String, default: "" } });
const events = ref([]);
const posts = ref([]);
const loading = ref(false);
const current = computed(() => events.value.find(row => row.key === props.eventKey));
const upcoming = computed(() => events.value.filter(row => row.upcoming));
// 가장 가까운 이벤트는 크게, 나머지는 카드로
const nextEvent = computed(() => upcoming.value[0]);
const eventName = row => row.title.replace(/^\d{4}(\.\d{2}\.\d{2})? /, "");
const eventDate = row => new Date(`${row.date}T00:00:00`).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
function countdown(row) {
  const days = Math.round((new Date(`${row.date}T00:00:00`) - new Date(new Date().toDateString())) / 86400_000);
  return days === 0 ? "오늘 밤" : days > 0 ? `D-${days}` : "";
}
const past = computed(() => events.value.filter(row => !row.upcoming && row.count));
const sites = computed(() => [...new Set(posts.value.map(post => post.sky && `${post.sky.lat.toFixed(0)},${post.sky.lon.toFixed(0)}`).filter(Boolean))].length);

// 나도 봤어요: 이벤트 밤 앞뒤로만 남길 수 있고, 위치는 서버에서 약 50km 격자로 뭉개 지도에 점으로만 보인다
const checkins = ref(null);
const checkBusy = ref(false);
const checkError = ref("");
const loginNext = () => ({ name: "login", query: { next: `/constellation/events/${props.eventKey}` } });
async function loadCheckins(key) {
  checkins.value = null;
  try { checkins.value = await communityRequest(`events/${encodeURIComponent(key)}/checkins/`); } catch { /* 지도 없이 보여 준다 */ }
}
async function toggleCheckin() {
  checkBusy.value = true;
  checkError.value = "";
  try {
    const path = `events/${encodeURIComponent(props.eventKey)}/checkins/`;
    if (checkins.value.mine) checkins.value = await communityRequest(path, { method: "DELETE" });
    else {
      const place = await position();
      const body = place.label === "내 위치" ? { lat: place.latitude, lon: place.longitude } : {};
      checkins.value = await communityRequest(path, { method: "PUT", body });
    }
  } catch (err) { checkError.value = err.message; }
  finally { checkBusy.value = false; }
}
// 정거원통 투영(경도→x, 위도→y). 점 크기는 그 격자에서 본 사람 수
const dot = point => ({ cx: (point.lon + 180) / 360 * 720, cy: (90 - point.lat) / 180 * 360, r: Math.min(14, 3 + Math.sqrt(point.count) * 2) });

communityRequest("events/").then(rows => { events.value = rows; }).catch(() => {});
watch(() => props.eventKey, async key => {
  posts.value = [];
  if (!key) return;
  void loadCheckins(key);
  loading.value = true;
  try { posts.value = (await communityRequest(`sky-shots/?event=${encodeURIComponent(key)}`)).results; }
  finally { loading.value = false; }
}, { immediate: true });
</script>

<template>
  <section class="events">
    <template v-if="eventKey">
      <RouterLink :to="{ name: 'events' }" class="back">‹ 모든 이벤트</RouterLink>
      <div v-if="current" class="next banner"><EventFigure :event="current" /><div><h1>{{ eventName(current) }}</h1><span>{{ eventDate(current) }}</span></div><strong v-if="current.upcoming">{{ countdown(current) }}</strong></div>
      <h1 v-else>{{ eventKey }}</h1>
      <p class="lead">같은 밤, {{ sites }}곳에서 본 하늘 {{ posts.length }}장. 플라네타리움에서 그 밤의 하늘을 찍으면 자동으로 이곳에 모여요.</p>
      <section v-if="checkins" class="checkin" aria-label="나도 봤어요">
        <div class="checkin-head">
          <p><b>{{ checkins.count.toLocaleString() }}명</b>이 이 하늘을 봤어요</p>
          <template v-if="checkins.open">
            <button v-if="user" type="button" :class="{ on: checkins.mine }" :disabled="checkBusy" @click="toggleCheckin">{{ checkins.mine ? '봤어요 ✓' : '나도 봤어요' }}</button>
            <RouterLink v-else :to="loginNext()" class="login">로그인하고 나도 봤어요 남기기</RouterLink>
          </template>
          <span v-else class="closed">관측 인증은 이벤트 밤 앞뒤로 열려요</span>
        </div>
        <svg v-if="checkins.points.length" class="world" viewBox="0 0 720 360" role="img" :aria-label="`관측 위치 ${checkins.points.length}곳`">
          <rect width="720" height="360" rx="10" />
          <path v-for="lat in [-60, -30, 0, 30, 60]" :key="`lat${lat}`" :d="`M0 ${(90 - lat) * 2}H720`" />
          <path v-for="lon in [-120, -60, 0, 60, 120]" :key="`lon${lon}`" :d="`M${(lon + 180) * 2} 0V360`" />
          <circle v-for="point in checkins.points" :key="`${point.lat},${point.lon}`" v-bind="dot(point)"><title>{{ point.count }}명</title></circle>
        </svg>
        <p class="privacy">위치는 약 50km 단위로만 남아요. 위치 권한이 없으면 지도에 점 없이 수만 더해져요.</p>
        <p v-if="checkError" class="error" role="alert">{{ checkError }}</p>
      </section>
      <PostGrid :posts="posts" />
      <p v-if="!loading && !posts.length" class="note">아직 이 밤의 장면이 없어요. 첫 장면을 남겨 보세요.</p>
    </template>
    <template v-else>
      <h1>같은 하늘 아래</h1>
      <p class="lead">유성우와 일식·월식 같은 천문 이벤트 밤, 서로 다른 곳에서 본 같은 하늘을 모아요.</p>
      <RouterLink v-if="nextEvent" :to="{ name: 'event', params: { key: nextEvent.key } }" class="next">
        <EventFigure :event="nextEvent" />
        <div><small>가장 가까운 이벤트</small><b>{{ eventName(nextEvent) }}</b><span>{{ eventDate(nextEvent) }}<template v-if="nextEvent.count"> · 장면 {{ nextEvent.count }}</template></span></div>
        <strong>{{ countdown(nextEvent) }}</strong>
      </RouterLink>
      <h2 v-if="upcoming.length > 1">다가오는 이벤트</h2>
      <ul class="list">
        <li v-for="row in upcoming.slice(1)" :key="row.key">
          <RouterLink :to="{ name: 'event', params: { key: row.key } }">
            <EventFigure :event="row" /><b>{{ eventName(row) }}</b><span>{{ eventDate(row) }}<template v-if="row.count"> · 장면 {{ row.count }}</template></span><em>{{ countdown(row) }}</em>
          </RouterLink>
        </li>
      </ul>
      <template v-if="past.length">
        <h2>지난 이벤트</h2>
        <ul class="list">
          <li v-for="row in past" :key="row.key">
            <RouterLink :to="{ name: 'event', params: { key: row.key } }"><EventFigure :event="row" /><b>{{ eventName(row) }}</b><span>{{ eventDate(row) }} · 장면 {{ row.count }}</span></RouterLink>
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<style scoped>
.events { width: min(935px, 100%); margin: 0 auto; display: grid; gap: 14px; }
h1 { margin: 0; font-size: 22px; }
h2 { margin: 10px 0 0; font-size: 15px; color: var(--c-muted); }
.lead, .note { margin: 0; color: var(--c-muted); }
.checkin { display: grid; gap: 8px; }
.checkin-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.checkin-head p { margin: 0; }
.checkin-head button { padding: 7px 16px; border: 0; border-radius: 8px; background: var(--c-accent); color: #061024; font-weight: 700; cursor: pointer; }
.checkin-head button.on { background: var(--c-elevated); color: var(--c-text); }
.checkin-head .login { color: var(--c-accent); font-size: 13.5px; font-weight: 600; }
.closed, .privacy { color: var(--c-muted); font-size: 12.5px; }
.privacy { margin: 0; }
.error { margin: 0; color: #ff8a8a; font-size: 13px; }
.world { width: 100%; max-width: 640px; height: auto; }
.world rect { fill: #0a0f1a; stroke: var(--c-border); }
.world path { stroke: #ffffff10; }
.world circle { fill: #ffd98a; fill-opacity: .75; stroke: #ffd98a; stroke-opacity: .35; stroke-width: 6; }
.back { color: var(--c-accent); font-size: 13px; }
.next { position: relative; display: block; height: clamp(180px, 30dvh, 300px); overflow: hidden; border: 1px solid var(--c-border); border-radius: 16px; }
.next > div { position: absolute; left: 0; right: 0; bottom: 0; display: grid; gap: 3px; padding: 46px 20px 16px; background: linear-gradient(transparent, #05070ccc); }
.next b { font-size: 22px; }
.next small { color: #e8d3a2; font-size: 12.5px; }
.next span { color: #c3c9d4; font-size: 13px; }
.next strong { position: absolute; top: 16px; right: 20px; font-size: 26px; font-variant-numeric: tabular-nums; }
.banner { height: clamp(150px, 24dvh, 230px); }
a.next:hover, .list a:hover { border-color: var(--c-accent); }
.list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
.list a { position: relative; display: grid; gap: 2px; overflow: hidden; padding-bottom: 12px; border: 1px solid var(--c-border); border-radius: 14px; background: var(--c-surface); }
.list .event-figure { height: 112px; margin-bottom: 9px; }
.list b, .list span { padding: 0 14px; }
.list span { color: var(--c-muted); font-size: 12.5px; }
.list em { position: absolute; top: 9px; right: 10px; padding: 2px 8px; border-radius: 999px; background: #05070cb0; font-size: 12px; font-style: normal; font-variant-numeric: tabular-nums; }
</style>
