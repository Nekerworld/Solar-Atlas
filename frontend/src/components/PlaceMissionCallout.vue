<script setup>
// 표면 지명(기지·착륙지) 콜아웃: 이 자리에서 일어난 크로니클 임무로 바로 간다.
// 지구 기지 → "N개 임무"(크로니클 타임라인에서 강조), 그 밖의 지명 → 임무마다 "보러가기"(임무 무대 열기)
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { closePlaceCallout, placeCallout } from "../data/placeCallout";
import { openChronicle, viewMode } from "../data/viewMode";

const links = shallowRef(null);
void import("../data/chronicle/exploration").then(module => { links.value = module; });

const place = computed(() => placeCallout.value?.place ?? null);
const ids = computed(() => (place.value && links.value ? links.value.placeMissions(place.value) : []));
const base = computed(() => !!links.value?.isEarthBase(place.value));
const items = computed(() => ids.value.map(id => ({ id, title: links.value.missionTitle(id) })));

// 라벨을 따라다닌다(카메라가 움직여도). 콜아웃이 열려 있을 때만 돌고,
// 라벨 위치는 레이아웃을 강제하는 getBoundingClientRect 대신 라벨의 transform 값(지명 레이어 기준 좌표)에서 읽는다
const anchor = ref(null);
let frame = 0;
let layerRect = null;
let labelHalf = { w: 0, h: 0 }; // 라벨 크기의 절반: 선을 글자 가장자리에서 시작하려고
const pinned = ref(null); // 사용자가 끌어다 놓은 카드 위치(화면 좌표)
const drag = ref(null);
const TRANSLATE = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/;
function measureLayer() {
  const layer = placeCallout.value?.el?.parentElement;
  layerRect = layer ? layer.getBoundingClientRect() : null;
}
function track() {
  frame = 0;
  const el = placeCallout.value?.el;
  if (!el) { anchor.value = null; return; }
  const m = !el.hidden && el.isConnected && TRANSLATE.exec(el.style.transform);
  if (m && layerRect) {
    const x = layerRect.left + Number(m[1]);
    const y = layerRect.top + Number(m[2]);
    if (!anchor.value || Math.abs(anchor.value.x - x) > 0.3 || Math.abs(anchor.value.y - y) > 0.3) anchor.value = { x, y };
  } else if (anchor.value) anchor.value = null;
  frame = requestAnimationFrame(track);
}
function start() {
  cancelAnimationFrame(frame);
  measureLayer();
  const el = placeCallout.value?.el;
  labelHalf = el ? { w: el.offsetWidth / 2, h: el.offsetHeight / 2 } : { w: 0, h: 0 };
  pinned.value = null;
  frame = requestAnimationFrame(track);
}
watch(placeCallout, value => { if (value) start(); else { cancelAnimationFrame(frame); frame = 0; anchor.value = null; } });
onMounted(() => { window.addEventListener("resize", measureLayer); if (placeCallout.value) start(); });
onBeforeUnmount(() => { cancelAnimationFrame(frame); window.removeEventListener("resize", measureLayer); });
watch(viewMode, mode => { if (mode !== "solar") closePlaceCallout(); });

const box = computed(() => {
  const a = anchor.value;
  if (!a) return null;
  const w = 264;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = labelHalf.w + 24;
  const clampX = v => Math.max(12, Math.min(vw - w - 12, v));
  const clampY = v => Math.max(12, Math.min(vh - 60, v));
  let left, top;
  if (pinned.value) { left = clampX(pinned.value.left); top = clampY(pinned.value.top); } else {
    left = a.x + gap + w < vw - 12 ? a.x + gap : Math.max(12, a.x - gap - w);
    top = clampY(Math.min(vh - 200, a.y - 22));
  }
  // 얇은 선: 지명 글자의 카드 쪽 가장자리 → 카드의 가까운 옆면(이름 줄 높이)
  const cardRight = left + w / 2 > a.x;
  const fromX = a.x + (cardRight ? labelHalf.w + 2 : -labelHalf.w - 2);
  return { left, top, w, fromX, fromY: a.y, lineX: cardRight ? left : left + w, lineY: top + 22 };
});

// 이름 줄을 잡고 끌기(행성 콜아웃과 같은 방식)
function startDrag(event) {
  if (!event.isPrimary || event.button !== 0 || !box.value) return;
  drag.value = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.value.left, top: box.value.top };
  event.currentTarget.setPointerCapture(event.pointerId);
}
function moveDrag(event) {
  const d = drag.value;
  if (event.pointerId !== d?.id) return;
  pinned.value = { left: d.left + event.clientX - d.x, top: d.top + event.clientY - d.y };
}
function endDrag(event) {
  if (event.pointerId === drag.value?.id) drag.value = null;
}
function openHighlighted() {
  openChronicle({ highlight: ids.value });
  closePlaceCallout();
}
function openMission(id) {
  openChronicle({ missionId: id });
  closePlaceCallout();
}
</script>

<template>
  <div v-if="place && ids.length && box" class="place-callout">
    <svg class="leader" aria-hidden="true">
      <line :x1="box.fromX" :y1="box.fromY" :x2="box.lineX" :y2="box.lineY" />
    </svg>
    <aside class="card" :style="{ left: box.left + 'px', top: box.top + 'px', width: box.w + 'px' }" :aria-label="`${place.displayName} 임무`"
      @keydown.esc.stop.prevent="closePlaceCallout">
      <header>
        <strong class="grip" :class="{ dragging: drag }" @pointerdown="startDrag" @pointermove="moveDrag" @lostpointercapture="endDrag">{{ place.displayName }}</strong>
        <button type="button" class="close" aria-label="콜아웃 닫기" @click="closePlaceCallout">×</button>
      </header>
      <button v-if="base" type="button" class="go base" @click="openHighlighted">
        <span>크로니클에서 보기</span><b>{{ ids.length }}개 임무 <span aria-hidden="true">›</span></b>
      </button>
      <template v-else>
        <button v-for="m in items.slice(0, 4)" :key="m.id" type="button" class="go" @click="openMission(m.id)">
          <span>{{ m.title }}</span><b>보러가기 <span aria-hidden="true">›</span></b>
        </button>
        <button v-if="items.length > 4" type="button" class="go more" @click="openHighlighted">
          <span>그 밖의 임무</span><b>{{ items.length }}개 모두 ›</b>
        </button>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.place-callout { position: fixed; inset: 0; z-index: 32; pointer-events: none; }
.leader { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.leader line { stroke: #ffffff80; stroke-width: 1; }
.grip { flex: 1; cursor: grab; touch-action: none; user-select: none; }
.grip.dragging { cursor: grabbing; }
.card {
  position: absolute; pointer-events: auto; box-sizing: border-box; padding: 10px; display: grid; gap: 6px;
  border: 1px solid #ffffff72; border-radius: var(--atlas-radius-l); color: #eef0f7;
  background: linear-gradient(145deg, #ffffff1d 0%, #ffffff07 44%, #ffffff10 100%), #10131b86;
  backdrop-filter: blur(7px) saturate(135%); box-shadow: inset 0 1px 0 #ffffff2b, 0 12px 32px #0007;
}
header { display: flex; align-items: start; justify-content: space-between; gap: 6px; padding: 1px 1px 2px; }
header strong { font-size: 15px; overflow-wrap: anywhere; }
.close { width: 26px; height: 26px; border: 0; background: transparent; color: #d7d9e2; font-size: 18px; cursor: pointer; padding: 0; line-height: 1; }
.close:hover { color: #fff; }
.go {
  display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 32px; padding: 5px 9px;
  border: 1px solid #ffffff16; border-radius: var(--atlas-radius-m); background: #ffffff09; color: #d7d9e2; font: inherit; font-size: 12px; cursor: pointer; text-align: left;
  transition: color 180ms ease, background 180ms ease, border-color 180ms ease;
}
.go span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.go b { flex: none; font-weight: 600; color: #ffb067; }
.go.base b { font-size: 13px; }
.go:hover { color: #fff; border-color: #ffffff45; background: #ffffff20; }
.go:focus-visible, .close:focus-visible { outline: 2px solid #fd7e14; outline-offset: 2px; }
</style>
