<script setup>
import { computed, ref, shallowRef } from "vue";
import { BODY_CATEGORIES } from "../data/bodyCatalog";
import { loadObjectRecords, objectRecordsError } from "../data/objectRecords";
import { canPlanObservation, openPlannerFor, store } from "../data/store";
import { openChronicle } from "../data/viewMode";
import { openFlightTo, openSkyFor, skyBodyId } from "../data/modeLinks";
import ObjectRecordButton from "./ObjectRecordButton.vue";
import { openRecordHub, recordLayer } from "../data/communityRecords";
import { calloutBox, clampToViewport } from "../utils/calloutBox";

const props = defineProps({ body: { type: Object, required: true }, anchor: { type: Object, required: true }, interstellar: Boolean });
const emit = defineEmits(["close"]);
void loadObjectRecords();

// 탐사 기록(크로니클 임무)은 크로니클 데이터가 커서 콜아웃을 열 때 불러온다
// Constellation 연결: 태양계·성간우주 콜아웃 모두에서 이 천체의 허브(장면·감상 기록)로 바로 간다
const communityEnabled = import.meta.env.MODE !== "static";
const hubRecord = computed(() => (props.body.id ? recordLayer.byId.get(props.body.id) : null));
const hubLabel = computed(() => {
  const record = hubRecord.value;
  if (!record) return "Constellation에 기록 남기기";
  const count = (record.scenes ?? 0) + (record.reviews ?? 0);
  return `Constellation 기록 ${count}개 보기`;
});
function openHub() {
  emit("close");
  void openRecordHub(props.body.id);
}
const links = shallowRef(null);
void import("../data/chronicle/exploration").then(module => { links.value = module; });
const isSolarRegion = computed(() => !props.interstellar && (props.body.kind === "region" || props.body.category === "region"));
// 오디세이는 태양계 천체(지역 제외)만 날 수 있다
const canFly = computed(() => !props.interstellar && !isSolarRegion.value && Boolean(props.body.name));
const showPlanner = computed(() => !props.interstellar && canPlanObservation(props.body.name));
const canSky = computed(() => !props.interstellar && Boolean(skyBodyId(props.body.name)));
const actionCount = computed(() => 1 + Number(showPlanner.value) + Number(canFly.value) + Number(canSky.value));
// 이 천체의 최초 탐사 임무(지구: 보스토크 1호, 달: 아폴로 11호)
const firstExplored = computed(() => (props.interstellar || !links.value ? null : links.value.firstMission(props.body.name)));
// 이 천체에서 고른 표면 지명(착륙지·발사장)에 얽힌 임무
const place = computed(() => {
  const selected = store.appSettings.surfacePlace;
  return selected?.body === props.body.name ? selected : null;
});
const placeExplored = computed(() => (place.value && links.value ? links.value.placeMissions(place.value) : []));
const category = computed(() => BODY_CATEGORIES.find(item => item.key === props.body.kind)?.label ??
  ({ star: "항성", asteroid: "소행성", system: "항성계", cluster: "성단", nebula: "성운",
    exoplanet: "외계행성", "black-hole": "블랙홀", arm: "나선팔",
    "milky-way": "은하", spiral: "은하", irregular: "은하" })[props.body.kind]);
const card = ref(null);
const pinned = ref(null);
const drag = ref(null);
const box = computed(() => calloutBox(props.anchor, pinned.value));

function startDrag(event) {
  if (!event.isPrimary || event.button !== 0) return;
  const { left, top } = box.value;
  drag.value = { id: event.pointerId, x: event.clientX, y: event.clientY, left, top, height: card.value.offsetHeight };
  event.currentTarget.setPointerCapture(event.pointerId);
}
function moveDrag(event) {
  const origin = drag.value;
  if (event.pointerId !== origin?.id) return;
  const { width, height } = props.anchor;
  pinned.value = {
    left: clampToViewport(origin.left + event.clientX - origin.x, width - box.value.width),
    top: clampToViewport(origin.top + event.clientY - origin.y, height - origin.height),
    height: origin.height,
  };
}
function endDrag(event) {
  if (event.pointerId === drag.value?.id) drag.value = null;
}

function openCodex() {
  window.dispatchEvent(new CustomEvent("atlas:open-codex", {
    detail: { id: props.body.id, title: props.body.displayName },
  }));
}
function openMoments(ids) {
  openChronicle({ highlight: ids });
}
</script>

<template>
  <div class="solar-callout">
    <svg class="solar-callout-leader" aria-hidden="true">
      <line :x1="box.dotX" :y1="box.dotY" :x2="box.lineX" :y2="box.lineY" />
      <circle :cx="box.dotX" :cy="box.dotY" r="3.5" />
    </svg>
    <aside ref="card" class="solar-callout-card" :aria-label="body.displayName + ' 빠른 메뉴'"
      :style="{ left: box.left + 'px', top: box.top + 'px', width: box.width + 'px' }"
      @keydown.esc.stop.prevent="emit('close')">
      <header :class="{ 'codex-only': isSolarRegion }">
        <div class="solar-callout-grip" :class="{ dragging: drag }"
          @pointerdown="startDrag" @pointermove="moveDrag" @lostpointercapture="endDrag">
          <strong>{{ body.displayName }}</strong><small v-if="category">{{ category }}</small>
        </div>
        <ObjectRecordButton v-if="!isSolarRegion" :object-id="body.id" :label="body.displayName" />
        <button class="solar-callout-close" type="button" aria-label="콜아웃 닫기" @click="emit('close')">×</button>
      </header>
      <div class="solar-callout-actions" :class="{ single: actionCount === 1 }">
        <button v-if="showPlanner" type="button" @click="openPlannerFor(body.name)">플래너로</button>
        <button type="button" @click="openCodex">도감에서 보기</button>
        <button v-if="canFly" type="button" @click="emit('close'); openFlightTo(body.name)">여기서 비행</button>
        <button v-if="canSky" type="button" title="지금 시각, 내 위치의 하늘에서 봅니다" @click="emit('close'); openSkyFor(body.name)">천구에서 보기</button>
        <button v-if="placeExplored.length" type="button" class="solar-callout-history" @click="openMoments(placeExplored)">
          {{ place.displayName }} 탐사 순간 <span aria-hidden="true">›</span>
        </button>
        <button v-if="firstExplored" type="button" class="solar-callout-history" :title="firstExplored.title" @click="openMoments([firstExplored.id])">
          {{ links.firstMissionLabel(body.name) }} <small>{{ firstExplored.title }}</small> <span aria-hidden="true">›</span>
        </button>
        <button v-if="communityEnabled && !isSolarRegion && body.id && !body.detailArm" type="button" class="solar-callout-history solar-callout-hub" @click="openHub">
          {{ hubLabel }} <span aria-hidden="true">›</span>
        </button>
      </div>
      <small v-if="!isSolarRegion && objectRecordsError" role="status">{{ objectRecordsError }}</small>
    </aside>
  </div>
</template>

<style scoped>
.solar-callout { position: absolute; inset: 0; z-index: 31; pointer-events: none; }
.solar-callout-leader { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.solar-callout-leader line { stroke: #ffffff80; stroke-width: 1; }
.solar-callout-leader circle { fill: #ffd7b9; stroke: #ffffffbb; stroke-width: 1; }
.solar-callout-card {
  position: absolute; pointer-events: auto; box-sizing: border-box; padding: 10px;
  max-height: calc(100% - 24px); overflow: auto;
  border: 1px solid #ffffff72; border-radius: var(--atlas-radius-l); color: #eef0f7;
  background: linear-gradient(145deg, #ffffff1d 0%, #ffffff07 44%, #ffffff10 100%), #10131b86;
  backdrop-filter: blur(7px) saturate(135%);
  box-shadow: inset 0 1px 0 #ffffff2b, 0 12px 32px #0007;
}
header { display: grid; grid-template-columns: minmax(0, 1fr) repeat(2, 26px); align-items: start; gap: 4px; padding: 1px 1px 8px; }
.solar-callout-grip { cursor: grab; touch-action: none; user-select: none; }
.solar-callout-grip.dragging { cursor: grabbing; }
header.codex-only { grid-template-columns: minmax(0, 1fr) 26px; }
header strong { display: block; font-size: 15px; overflow-wrap: anywhere; }
small { display: block; margin-top: 3px; color: #c1c2ce; font-size: 11px; }
.solar-callout-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.solar-callout-actions.single { grid-template-columns: 1fr; }
.solar-callout-actions button {
  box-sizing: border-box; min-height: 30px; border: 1px solid #ffffff16; border-radius: var(--atlas-radius-m);
  background: #ffffff09; color: #d7d9e2; padding: 5px 6px; cursor: pointer;
  font: inherit; font-size: 12px; transition: color 180ms ease, background 180ms ease, border-color 180ms ease, transform 180ms ease;
}
header :deep(.atlas-favorite), .solar-callout-close {
  display: grid; place-items: center; align-self: start; width: 26px; height: 26px;
  border: 0; background: transparent; padding: 0; color: #d7d9e2; cursor: pointer;
  font: inherit; font-size: 18px; line-height: 1;
}
header :deep(.atlas-favorite:hover), .solar-callout-close:hover { color: #fff; }
header :deep(.atlas-favorite[aria-pressed="true"]) { color: #ffb067; }
.solar-callout-actions button:hover { color: #fff; border-color: #ffffff45; background: #ffffff20; }
.solar-callout-card button:active { transform: scale(.96); }
.solar-callout-card button:focus-visible { outline: 2px solid #fd7e14; outline-offset: 2px; }
.solar-callout-hub { border-color: #8ab4ff55 !important; color: #cfe0ff; }
.solar-callout-history { grid-column: 1 / -1; display: flex; justify-content: space-between; gap: 6px; }
.solar-callout-history small { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; opacity: .75; }
@media (prefers-reduced-motion: reduce) {
  .solar-callout-card button { transition: none; }
  .solar-callout-card button:active { transform: none; }
}
</style>
