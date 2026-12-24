<script>
let checkpoint = null;
</script>

<script setup>
// 크로니클: 첫 화면은 임무 계보(git graph), 노드를 누르면 공통 UI 없이 임무 전체를 3D로 재현한다.
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import ChronicleGraph from "../components/chronicle/ChronicleGraph.vue";
import MissionStage from "../components/chronicle/MissionStage.vue";
import { TOURS, tourById, tourNext } from "../data/chronicle/tours";
import { fetchChronicleMission, fetchChronicleMissions } from "../api/atlas";
import { prepareMission } from "../data/chronicle/missionRuntime";
import { registerModeDiagnostics } from "../data/debugMetrics";
import { playSound } from "../data/sound";
import { chromeHidden, chronicleTarget } from "../data/viewMode";
import { registerScene } from "../data/sceneShare";

const missions = shallowRef([]);
const missionCountries = shallowRef({});
const catalogReady = shallowRef(false);
const pendingMission = shallowRef(null);
const loadError = shallowRef("");
let active = true;
let requestId = 0;
const open = shallowRef(null); // { mission, chapterId, key }
// 3D 무대는 뒤에서 미리 준비하고, 첫 프레임이 그려지면(ready) 그때 원이 퍼지며 열린다
const revealed = shallowRef(false);
// 3D 재현은 누른 지점(노드)에서 원이 퍼지듯 열린다
const origin = shallowRef({ x: "50%", y: "50%" });
function rememberPointer(event) { if (!open.value) origin.value = { x: `${event.clientX}px`, y: `${event.clientY}px` }; }
const lastFocus = shallowRef(checkpoint?.focusId ?? null);
// 유니버스 콜아웃에서 온 '탐사 순간': 타임라인에서 강조할 임무들
const highlight = shallowRef(null);
// 이야기 투어: 고른 투어가 있으면 그 순서로, 없으면 임무가 속한 첫 투어로 다음 임무를 권한다
const activeTour = shallowRef(null);
const toursOpen = shallowRef(false);
const nextInfo = computed(() => {
  if (!open.value) return null;
  const step = tourNext(open.value.mission.id, activeTour.value);
  const mission = step && missions.value.find(item => item.id === step.missionId);
  if (!mission) return null;
  return { mission, title: mission.title, bridge: step.bridge, tourTitle: step.tour.title, step: step.index + 2, total: step.tour.missions.length };
});
function startTour(tour) {
  activeTour.value = tour.id;
  toursOpen.value = false;
  highlight.value = tour.missions;
  const first = missions.value.find(item => item.id === tour.missions[0]);
  if (first) openMission(first);
}
function openNext() {
  const info = nextInfo.value;
  if (!info) return;
  activeTour.value = activeTour.value ?? tourNext(open.value.mission.id)?.tour.id ?? null;
  if (activeTour.value) highlight.value = tourById(activeTour.value).missions;
  openMission(info.mission);
}

async function loadCatalog() {
  loadError.value = "";
  try {
    const data = await fetchChronicleMissions();
    if (!active) return;
    missionCountries.value = data.countries;
    missions.value = data.missions.map(mission => ({ ...mission, year: mission.timelineDate.slice(0, 4) }));
    catalogReady.value = true;
    applyTarget();
  } catch {
    if (active) loadError.value = "임무 목록을 불러오지 못했습니다.";
  }
}

function openRecommendedMission(id) {
  const mission = missions.value.find(item => item.id === id);
  if (mission) openMission(mission);
}

async function openMission(mission, chapterId = null) {
  playSound("click");
  const id = ++requestId;
  loadError.value = "";
  pendingMission.value = mission;
  lastFocus.value = mission.id;
  try {
    const detail = prepareMission(await fetchChronicleMission(mission.id));
    if (!active || id !== requestId) return;
    revealed.value = false;
    open.value = { mission: detail, chapterId, key: id }; // 같은 임무의 다른 챕터로 갈 때도 무대를 새로 만든다
  } catch {
    if (active && id === requestId) loadError.value = `${mission.title} 임무를 불러오지 못했습니다.`;
  } finally {
    if (active && id === requestId) pendingMission.value = null;
  }
}
function close() {
  activeTour.value = null;
  requestId++;
  pendingMission.value = null;
  open.value = null;
}
watch(open, value => { chromeHidden.value = !!value; }, { immediate: true });

function applyTarget() {
  const target = chronicleTarget.value;
  if (!target || !catalogReady.value) return;
  chronicleTarget.value = null;
  if (target?.highlight?.length) {
    highlight.value = target.highlight;
    lastFocus.value = target.highlight[0];
    return;
  }
  const mission = target && missions.value.find(item => item.id === target.missionId);
  if (mission) openMission(mission, target.eventId ?? null);
}
onMounted(loadCatalog);
// 재현 화면은 아틀라스 창을 숨긴다: 다른 화면에서 아틀라스에 질문하면 재현을 닫아 답이 보이게 한다
onMounted(() => window.addEventListener("atlas:ask", close));
onBeforeUnmount(() => window.removeEventListener("atlas:ask", close));
// Constellation: 임무 3D 재현 중이면 그 임무·장으로 장면을 공유한다
onBeforeUnmount(registerScene("chronicle", () => open.value
  ? { missionId: open.value.mission.id, chapterId: open.value.chapterId ?? null, title: open.value.mission.title }
  : null));
// 크로니클이 이미 열려 있을 때 들어온 이동 요청도 받는다
watch(chronicleTarget, applyTarget);
onBeforeUnmount(() => {
  // 크로니클을 닫으면 무대가 재사용하던 렌더러·지구 지도를 GPU에서 내린다(무대를 연 적이 있을 때만 모듈이 있다)
  import("../scene/chronicle/stageScene").then(({ releaseStageRenderer }) => releaseStageRenderer());
  active = false;
  checkpoint = { focusId: lastFocus.value };
  chromeHidden.value = false;
});
onBeforeUnmount(registerModeDiagnostics("chronicle", () => ({ "임무 수": missions.value.length, "열린 임무": open.value?.mission.id ?? "-" })));
</script>

<template>
  <div class="chronicle-view" :style="{ '--ox': origin.x, '--oy': origin.y }" @pointerdown.capture="rememberPointer">
    <ChronicleGraph v-if="catalogReady" :missions="missions" :countries="missionCountries" :focus-id="lastFocus" :highlight="highlight" @open="openMission($event)">
      <template #tools>
    <div v-if="!open" class="tours" :class="{ open: toursOpen }">
      <button type="button" class="tours-toggle" :aria-expanded="toursOpen" @click="toursOpen = !toursOpen">이야기 투어</button>
      <ul v-if="toursOpen">
        <li v-for="tour in TOURS" :key="tour.id">
          <button type="button" @click="startTour(tour)"><b>{{ tour.title }}</b><small>{{ tour.summary }} · 임무 {{ tour.missions.length }}개</small></button>
        </li>
      </ul>
    </div>
      </template>
    </ChronicleGraph>
    <div v-if="loadError || !catalogReady" class="catalog-status" role="status">
      {{ loadError || "임무 목록 불러오는 중…" }}
      <button v-if="loadError && !catalogReady" type="button" @click="loadCatalog">다시 시도</button>
      <button v-else-if="loadError" type="button" @click="loadError = ''">닫기</button>
    </div>
    <Transition name="stage-open">
      <MissionStage v-if="open" :key="open.key" :class="{ pending: !revealed }" :mission="open.mission" :chapter-id="open.chapterId" :next="nextInfo" @ready="revealed = true" @close="close" @next="openNext" @recommend="openRecommendedMission" />
    </Transition>
    <Transition name="stage-loader">
      <div v-if="pendingMission || (open && !revealed)" class="stage-loader" role="status" aria-live="polite">
        <span class="spinner" aria-hidden="true" />
        <span class="label">{{ (pendingMission ?? open?.mission)?.title }} 불러오는 중…</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.chronicle-view { position: fixed; inset: 0; z-index: 60; color: #edf3ff; background: radial-gradient(ellipse at 50% 35%, #0f1a2e, #050911 70%); font: 14px/1.45 system-ui, sans-serif; }
/* 여는 동작: 준비되는 동안(pending) 누른 지점에 접혀 있다가, 준비되면 원이 퍼지며 열린다 */
.mission-stage { clip-path: circle(150vmax at var(--ox) var(--oy)); transition: clip-path .6s cubic-bezier(.3, .7, .2, 1), opacity .3s ease; }
.mission-stage.pending { clip-path: circle(0 at var(--ox) var(--oy)); opacity: .4; pointer-events: none; transition: none; }
.stage-open-leave-active { transition: clip-path .4s cubic-bezier(.5, 0, .7, .4), opacity .4s ease; }
.stage-open-leave-to { clip-path: circle(0 at var(--ox) var(--oy)); opacity: .4; }
.tours { position: relative; z-index: 3; }
.tours-toggle { display: block; margin-inline-start: auto; padding: 7px 14px; border-radius: 999px; border: 1px solid #f0a07066; background: #0b1220e6; color: #f6d7c3; font: inherit; cursor: pointer; }
.tours ul { position: absolute; top: calc(100% + 8px); right: 0; width: min(320px, 86vw); margin: 0; padding: 6px; list-style: none; border-radius: 12px; border: 1px solid #ffffff22; background: #0b1220f2; box-shadow: 0 12px 36px #000a; }
.tours li button { display: grid; gap: 2px; width: 100%; padding: 8px 10px; border: 0; border-radius: 8px; background: none; color: #edf3ff; font: inherit; text-align: start; cursor: pointer; }
.tours li button:hover { background: #ffffff12; }
.tours li small { color: #9fb0c8; }
.catalog-status { position: absolute; z-index: 2; top: 90px; left: 50%; transform: translateX(-50%); padding: 10px 14px; border-radius: 8px; background: #0b1220; }
.catalog-status button { margin-inline-start: 8px; }
.stage-loader { position: fixed; left: clamp(150px, var(--ox), calc(100vw - 150px)); top: max(64px, var(--oy)); z-index: 410; display: flex; align-items: center; gap: 10px; padding: 9px 14px 9px 11px; border-radius: 999px; border: 1px solid #ffffff26; background: #0b1220e6; box-shadow: 0 10px 30px #000a; backdrop-filter: blur(6px); color: #dfe8f7; font-size: 13px; white-space: nowrap; transform: translate(-50%, calc(-100% - 14px)); pointer-events: none; }
.stage-loader .spinner { width: 16px; height: 16px; border-radius: 50%; border: 2px solid #f0a07033; border-top-color: #f0a070; animation: stage-spin .8s linear infinite; }
@keyframes stage-spin { to { transform: rotate(360deg); } }
.stage-loader-enter-active { transition: opacity .2s ease .12s, transform .2s ease .12s; }
.stage-loader-leave-active { transition: opacity .18s ease; }
.stage-loader-enter-from { opacity: 0; transform: translate(-50%, calc(-100% - 6px)); }
.stage-loader-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .mission-stage { transition: opacity .2s; clip-path: none; }
  .mission-stage.pending { clip-path: none; opacity: 0; }
  .stage-open-leave-active { transition: opacity .2s; }
  .stage-open-leave-to { clip-path: none; opacity: 0; }
  .stage-loader .spinner { animation-duration: 2s; }
}
</style>
