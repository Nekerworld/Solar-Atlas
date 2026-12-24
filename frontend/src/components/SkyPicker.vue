<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { skyPickRequest } from "../data/modeLinks";
import { directionName, locateSkyObject, SKY_CATEGORIES, SKY_OBJECTS, searchSkyObjects, skyCatalogVersion } from "../data/skyCatalog";
import { skyBodyState } from "../scene/skyBodies";
import { isSkyObjectVisible, isToggleable, revealSkyObjects, setSkyCategory, skyVisibility, toggleSkyObject } from "../scene/skyVisibility";
import { universeCatalog } from "../data/store";
import { loadObjectRecords, visitObject } from "../data/objectRecords";
import ObjectRecordButton from "./ObjectRecordButton.vue";
import BodyVisibilityButton from "./BodyVisibilityButton.vue";

// 태양계 화면의 BodyPicker(천체 탐색 + 전체 천체 검색)와 같은 모양의 천구용 탐색부.
// 천체를 고르면 그 천체가 있는 방향으로 시선을 돌린다(위치·시각은 부모가 준 관측 조건 기준).
const props = defineProps({
  // {date: Date, latitude: number, longitude: number, elevation: number} 또는 null
  site: { type: Object, default: null },
  objects: { type: Array, default: null },
  locate: { type: Function, default: null },
});
const emit = defineEmits(["aim"]);

const navigation = ref();
const active = ref(null);
const query = ref("");
const searchOpen = ref(false);
const searchInput = ref();
const resultButtons = new Map();
const buttons = new Map();
const selected = ref(null);
const notice = ref("");
let closeTimer;
let noticeTimer;

// 안내 문구는 토스트처럼 잠깐 보였다가 페이드하며 사라진다.
const NOTICE_MS = 5000;
function showNotice(text) {
  clearTimeout(noticeTimer);
  notice.value = text;
  noticeTimer = setTimeout(() => { notice.value = ""; }, NOTICE_MS);
}

// 고정 목록에 Horizons 표에서 온 소천체를 더한다(표를 받기 전에는 그 분류가 목록에 나타나지 않는다).
const allObjects = computed(() => {
  void skyCatalogVersion.value; // 특수천체가 늦게 들어와도 목록을 다시 만든다
  return props.objects ?? [...SKY_OBJECTS, ...skyBodyState.objects];
});
const visible = (object) => isSkyObjectVisible(object);
const categoryGroups = computed(() => SKY_CATEGORIES.filter((category) => !category.direct).map((category) => {
  const bodies = allObjects.value.filter((object) => object.category === category.key && !object.searchOnly);
  return {
    ...category, bodies, total: bodies.length, toggle: isToggleable(category.key),
    visibleCount: bodies.filter((object) => isSkyObjectVisible(object)).length,
  };
}).filter((group) => group.bodies.length));
// 탐색 막대: 행성·별·별자리는 그대로, 나머지(성단·성운·은하·위성·왜소행성·소행성·혜성·탐사선)는 '기타' 하나로 묶는다.
// '기타'를 열면 위쪽 분류 칩으로 고른 분류의 목록을 보여 준다.
const otherGroups = computed(() => categoryGroups.value.filter((group) => group.other));
const otherKey = ref(null);
const otherGroup = computed(() => otherGroups.value.find((group) => group.key === otherKey.value) ?? otherGroups.value[0] ?? null);
const groups = computed(() => {
  const main = categoryGroups.value.filter((group) => !group.other);
  const other = otherGroup.value;
  return other ? [...main, { ...other, key: "other", label: "기타", subKey: other.key, subLabel: other.label }] : main;
});
const toggle = (object) => toggleSkyObject(object, allObjects.value);
// '기타' 전체 표시: 기타에 묶인 모든 분류(성단·성운·은하·위성…)를 한 번에 켜고 끈다
const otherAll = computed(() => {
  const groups = otherGroups.value.filter((group) => group.toggle);
  return {
    total: groups.reduce((sum, group) => sum + group.total, 0),
    visibleCount: groups.reduce((sum, group) => sum + group.visibleCount, 0),
    keys: groups.map((group) => group.key),
  };
});
const setOtherAll = (value) => { for (const key of otherAll.value.keys) setSkyCategory(key, value, allObjects.value); };
const setCategory = (key, value) => setSkyCategory(key, value, allObjects.value);
const direct = computed(() => SKY_CATEGORIES.filter((category) => category.direct)
  .map((category) => ({ ...category, object: allObjects.value.find((object) => object.category === category.key) }))
  .filter(({ object }) => object));
const needle = computed(() => query.value.trim());
const results = computed(() => searchSkyObjects(needle.value, allObjects.value));
const categoryNames = Object.fromEntries(SKY_CATEGORIES.map(({ key, label }) => [key, label]));

// Closed silhouettes, filled with currentColor; no outline-only icons.
const icons = {
  star: ["M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z", "M10.5 0h3v5h-3Zm0 19h3v5h-3ZM0 10.5h5v3H0Zm19 0h5v3h-5ZM2.5 4.6l2.1-2.1L8 5.9 5.9 8Zm13.5 13.5 2.1-2.1 3.4 3.4-2.1 2.1ZM2.5 19.4l3.4-3.4L8 18.1l-3.4 3.4ZM16 5.9l3.4-3.4 2.1 2.1L18.1 8Z"],
  moon: ["M20.7 15.6A9.2 9.2 0 0 1 8.4 3.3 9.6 9.6 0 1 0 20.7 15.6Z"],
  planet: ["M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z", "M2 15C-2 20 7 22 17 15S26 3 20 5l-1 2c4-1 2 3-4 7S3 19 4 16Z"],
  bright: ["M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8-6.1-3.5-6.1 3.5 1.4-6.8-5.1-4.7 6.9-.8Z"],
  other: ["M5 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm7 0a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm7 0a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z"],
  satellite: ["M9.5 6a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Z", "M19 2.5a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4Z"],
  dwarf: ["M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z", "M2 19c3 1.5 9-1.5 14-7s6-9 4-9.5c-1.5-.4-.5 3-5.5 8.5S5 18 2 19Z"],
  asteroid: ["M8 3.5l6-1.5 5.5 3.5 2.5 6-2.5 6.5-6.5 3-6.5-2.5L1.5 12.5 4 7Z"],
  comet: ["M17 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z", "M13.5 9.5 2 21l2-7 6.5-6Z"],
  craft: ["M10 8h4v8h-4Z", "M1.5 9h6v6h-6Z", "M16.5 9h6v6h-6Z", "M11.2 3h1.6v5h-1.6Z"],
  cluster: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"],
  nebula: ["M6 20a5 5 0 0 1-1-9.9 7 7 0 0 1 13.6 1A4.5 4.5 0 0 1 18.5 20Z"],
  galaxy: ["M12 4c6 0 10 3.6 10 8s-4 8-10 8S2 16.4 2 12s4-8 10-8Zm0 3c-3.9 0-7 2.2-7 5s3.1 5 7 5 7-2.2 7-5-3.1-5-7-5Zm0 2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"],
  constellation: ["M4 14a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 4 14ZM9.5 5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM14.5 11a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM20 2.5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM18.5 17a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z"],
};

function position(object) {
  if (props.locate) return props.locate(object);
  if (!props.site) return null;
  return locateSkyObject(object, props.site);
}
function describe(object) {
  const at = position(object);
  if (!at) return "";
  return at.altitude < 0 ? "지금 지평선 아래" : `${directionName(at.azimuth)}쪽 · 고도 ${at.altitude.toFixed(0)}°`;
}
const below = (object) => (position(object)?.altitude ?? 0) < 0;

function cancelClose() { clearTimeout(closeTimer); }
function openCategory(key) { cancelClose(); searchOpen.value = false; active.value = key; }
// 창이 다시 활성화되면 브라우저가 포커스·mouseenter를 다시 보낸다. 그 직후에는 열지 않고, 마우스가 움직인 뒤의 호버만 연다.
let hoverArmed = false;
function armHover(event) {
  const wasArmed = hoverArmed;
  hoverArmed = true;
  if (wasArmed) return;
  const category = event.target?.closest?.(".body-nav-category");
  const key = category?.querySelector("[aria-controls]")?.getAttribute("aria-controls")?.slice("sky-group-".length);
  if (key && navigation.value?.contains(category)) openCategory(key);
}
function hoverCategory(key) { if (hoverArmed) openCategory(key); }
function disarmHover() { hoverArmed = false; close(); }
function openSearch() { cancelClose(); active.value = null; searchOpen.value = true; }
function scheduleClose() { cancelClose(); closeTimer = setTimeout(() => { active.value = null; }, 180); }
function close() { cancelClose(); active.value = null; searchOpen.value = false; }
function skyRecordId(object) {
  const id = object.engine ? `sol:${object.engine}` : object.id;
  return universeCatalog.has(id) ? id : null;
}
onMounted(loadObjectRecords);

// 다른 모드에서 "천구에서 보기"로 들어오면, 탐색에서 직접 고른 것과 똑같이 그 천체를 고른다.
// 관측 조건(site)과 천체 목록이 준비된 뒤에 한 번만 처리한다.
let requestTimer;
watch(() => [skyPickRequest.value, props.site, allObjects.value.length], ([id]) => {
  if (!id || !props.site) return;
  const object = allObjects.value.find(entry => entry.id === id);
  if (!object || !position(object)) return;
  clearTimeout(requestTimer);
  // 천구가 시각·위치를 적용하고 시선을 되돌리는 것보다 뒤에 고르도록 잠깐 기다린다
  requestTimer = setTimeout(() => {
    if (skyPickRequest.value !== id) return;
    skyPickRequest.value = null;
    choose(object);
  }, 450);
}, { immediate: true });

function choose(object) {
  visitObject(skyRecordId(object));
  // 숨긴 천체를 골랐으면 먼저 보이게 한 뒤 시선을 돌린다(태양계 화면과 같다).
  if (!isSkyObjectVisible(object)) revealSkyObjects([object], allObjects.value);
  selected.value = object;
  if (otherGroups.value.some((group) => group.key === object.category)) otherKey.value = object.category;
  const at = position(object);
  if (!at) {
    showNotice(object.equatorialAt
      ? `${object.ko}의 위치 정보를 아직 받지 못해 시선을 돌릴 수 없습니다.`
      : "관측 조건(위치·시각)이 올바르지 않아 시선을 돌릴 수 없습니다.");
  } else {
    const horizon = at.altitude < 0 ? " · 지평선 아래" : "";
    showNotice(`${object.ko}: ${directionName(at.azimuth)}쪽 방위 ${at.azimuth.toFixed(0)}° · 고도 ${at.altitude.toFixed(0)}°${horizon}를 추적합니다.`);
    emit("aim", { object, azimuth: at.azimuth, altitude: at.altitude });
  }
  if (searchOpen.value) searchInput.value?.focus();
  else if (!object.direct) buttons.get(SKY_CATEGORIES.find((category) => category.key === object.category)?.other ? "other" : object.category)?.focus();
  close();
}
function escape(event) {
  event.preventDefault();
  if (searchOpen.value) searchInput.value?.focus();
  else buttons.get(active.value)?.focus();
  close();
}
function focusFirstResult() {
  const first = results.value[0];
  if (first) resultButtons.get(first.id)?.focus();
}
// Enter: 이름이 똑같은 천체가 있으면 그것을, 없으면 첫 결과를 고른다. 한글 조합을 끝내는 Enter는 넘긴다
function chooseFirstResult(event) {
  if (event.isComposing || event.keyCode === 229 || !searchOpen.value) return;
  const object = results.value.find((item) => item.ko?.toLocaleLowerCase() === needle.value) ?? results.value[0];
  if (object) choose(object);
}
function moveResult(object, direction) {
  const enabled = results.value;
  const index = enabled.findIndex((entry) => entry.id === object.id);
  if (enabled.length) resultButtons.get(enabled[(index + direction + enabled.length) % enabled.length].id)?.focus();
}
function outside(event) { if (!navigation.value?.contains(event.target)) close(); }
function onVisibility() { if (document.hidden) disarmHover(); }
onMounted(() => {
  document.addEventListener("pointerdown", outside);
  window.addEventListener("pointermove", armHover);
  window.addEventListener("blur", disarmHover);
  document.addEventListener("visibilitychange", onVisibility);
});
onBeforeUnmount(() => {
  clearTimeout(requestTimer);
  cancelClose();
  clearTimeout(noticeTimer);
  document.removeEventListener("pointerdown", outside);
  window.removeEventListener("pointermove", armHover);
  window.removeEventListener("blur", disarmHover);
  document.removeEventListener("visibilitychange", onVisibility);
});
</script>

<template>
  <nav ref="navigation" class="body-navigation" aria-label="천체 탐색" @keydown.esc.stop="escape"
       @pointerdown.stop @click.stop @wheel.stop>
    <div class="body-toolbar">
      <div v-for="item in direct" :key="item.key" class="body-star-control">
        <button type="button" class="body-nav-button" :class="{ selected: selected?.id === item.object.id }"
                :aria-pressed="selected?.id === item.object.id" :aria-label="`${item.label} 쪽으로 시선 돌리기`" :title="`${item.label} 쪽으로 시선 돌리기`"
                @mouseenter="close" @focus="close" @click="choose(item.object)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path v-for="path in icons[item.key]" :key="path" :d="path"/></svg>
          <span>{{ item.label }}</span>
        </button>
      </div>
      <div v-for="group in groups" :key="group.key" class="body-nav-category"
           @mouseenter="hoverCategory(group.key)" @mouseleave="scheduleClose" @focusin="cancelClose"
           @focusout="!$event.currentTarget.contains($event.relatedTarget) && scheduleClose()">
        <button :ref="(element) => element ? buttons.set(group.key, element) : buttons.delete(group.key)"
                type="button" class="body-nav-button" :class="{ selected: group.key === 'other' ? otherGroups.some((other) => other.key === selected?.category) : selected?.category === group.key, expanded: active === group.key, hidden: group.key !== 'other' && skyVisibility.categories[group.key] === false }"
                :aria-expanded="active === group.key" :aria-controls="`sky-group-${group.key}`"
                @click="openCategory(group.key)" @keydown.arrow-down.prevent="openCategory(group.key)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path v-for="path in icons[group.key]" :key="path" :d="path"/></svg>
          <span>{{ group.label }}</span>
        </button>
        <div v-if="active === group.key" class="body-dropdown-bridge" @mouseenter="cancelClose">
          <section :id="`sky-group-${group.key}`" class="body-dropdown" :aria-label="`${group.label} 선택`">
            <div v-if="group.subKey" class="sky-other-tabs" role="tablist" aria-label="기타 분류">
              <button v-for="other in otherGroups" :key="other.key" type="button" role="tab" class="sky-other-tab"
                :class="{ active: other.key === group.subKey }" :aria-selected="other.key === group.subKey"
                @click="otherKey = other.key">{{ other.label }}</button>
            </div>
            <label v-if="group.subKey && otherAll.total" class="body-visibility-label sky-other-all">
              기타 전체 표시
              <input type="checkbox" class="body-visibility-switch" aria-label="기타 전체 표시"
                :checked="otherAll.visibleCount === otherAll.total"
                :indeterminate="otherAll.visibleCount > 0 && otherAll.visibleCount < otherAll.total"
                :aria-checked="otherAll.visibleCount > 0 && otherAll.visibleCount < otherAll.total ? 'mixed' : otherAll.visibleCount === otherAll.total"
                :class="{ 'is-partial': otherAll.visibleCount > 0 && otherAll.visibleCount < otherAll.total }"
                :title="`${otherAll.visibleCount}/${otherAll.total}개 표시 · 클릭하면 기타 전체 표시 전환`"
                @change="setOtherAll($event.target.checked)">
              <span class="sky-other-count">{{ otherAll.visibleCount }}/{{ otherAll.total }}</span>
            </label>
            <header class="body-dropdown-header">
              <h2>{{ group.subLabel ?? group.label }} <span>{{ group.total }}</span></h2>
              <label v-if="group.toggle" class="body-visibility-label">
                표시
                <input type="checkbox" class="body-visibility-switch" :aria-label="`${group.subLabel ?? group.label} 전체 표시`"
                  :checked="group.total > 0 && group.visibleCount === group.total"
                  :indeterminate="group.visibleCount > 0 && group.visibleCount < group.total"
                  :aria-checked="group.visibleCount > 0 && group.visibleCount < group.total ? 'mixed' : group.visibleCount === group.total"
                  :class="{ 'is-partial': group.visibleCount > 0 && group.visibleCount < group.total }"
                  :title="`${group.visibleCount}/${group.total}개 표시 · 클릭하면 전체 표시 전환`"
                  @change="setCategory(group.subKey ?? group.key, $event.target.checked)">
              </label>
            </header>
            <div class="body-dropdown-list" :aria-label="`${group.label} 시선 대상`">
              <div v-for="object in group.bodies" :key="object.id" class="body-option" :class="{ 'is-hidden': !visible(object) || below(object), checked: selected?.id === object.id }">
                <BodyVisibilityButton v-if="group.toggle" :visible="visible(object)" :label="object.ko" @toggle="toggle(object)" />
                <button type="button" class="body-option-focus" :aria-label="`${object.ko} 쪽으로 시선 돌리기`"
                  :aria-pressed="selected?.id === object.id" @click="choose(object)">
                  <span>{{ object.ko }}<small>{{ object.en }} · {{ describe(object) }}</small></span>
                </button>
              </div>
            </div>
            <p v-if="skyVisibility.categories[group.subKey ?? group.key] === false" class="body-hidden-hint">눈 아이콘이나 천체 이름을 누르면 표시할 수 있습니다.</p>
          </section>
        </div>
      </div>
    </div>
    <div class="body-global-search" @focusout="!$event.currentTarget.contains($event.relatedTarget) && (searchOpen = false)">
      <label class="body-search-label" for="sky-search">천체 검색</label>
      <div class="body-search-field">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
        <input id="sky-search" ref="searchInput" v-model="query" class="body-search" type="search"
               placeholder="천체·별·별자리 검색" autocomplete="off"
               aria-controls="sky-search-results" :aria-expanded="searchOpen && !!needle"
               @focus="openSearch" @click="openSearch" @input="openSearch" @keydown.arrow-down.prevent="focusFirstResult" @keydown.enter.prevent="chooseFirstResult">
      </div>
      <div v-if="searchOpen && needle" class="body-search-results-bridge">
        <section id="sky-search-results" class="body-dropdown body-search-results" aria-label="천체 검색 결과">
          <p class="body-search-count" role="status">검색 결과 {{ results.length }}개</p>
          <div class="body-dropdown-list">
            <p v-if="!results.length" class="body-empty">검색 결과가 없습니다.</p>
            <div v-for="object in results" :key="object.id" class="body-result-row">
              <button :ref="(element) => element ? resultButtons.set(object.id, element) : resultButtons.delete(object.id)"
                      type="button" class="body-result" :class="{ checked: selected?.id === object.id }"
                      :aria-label="`${object.ko} · ${categoryNames[object.category]} 쪽으로 시선 돌리기`"
                      @click="choose(object)" @keydown.arrow-down.prevent="moveResult(object, 1)" @keydown.arrow-up.prevent="moveResult(object, -1)">
                <span>{{ object.ko }}<small>{{ object.en }} · {{ describe(object) }}</small></span>
                <span class="body-category-badge">{{ categoryNames[object.category] }}</span>
              </button>
              <ObjectRecordButton :object-id="skyRecordId(object)" :label="object.ko" />
              <BodyVisibilityButton v-if="isToggleable(object.category)" :visible="visible(object)" :label="object.ko" @toggle="toggle(object)" />
            </div>
          </div>
        </section>
      </div>
    </div>
    <div class="body-observe">
      <p class="body-current">현재 선택 <strong>{{ selected?.ko || "없음" }}</strong></p>
      <Transition name="toast">
        <p v-if="notice" class="body-observe-reason" role="status">{{ notice }}</p>
      </Transition>
    </div>
  </nav>
</template>

<style scoped>
/* BodyPicker(태양계)의 디자인 그대로. 밝은 낮하늘에서도 읽히도록 바탕만 살짝 어둡게 깐다. */
.body-navigation { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 48px); z-index: 92; display: flex; flex-direction: column; align-items: center; pointer-events: none; }
.body-toolbar { display: flex; gap: 6px; padding: 0; background: transparent; pointer-events: auto; }
.body-nav-category { position: relative; }
.body-nav-button { width: 66px; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 9px 5px 7px; border: 1px solid transparent; border-radius: var(--atlas-radius-m); background: transparent; color: #ffffff; font-size: 11px; text-shadow: 0 1px 4px #000; }
.body-nav-button svg { width: 23px; height: 23px; fill: currentColor; stroke: none; filter: drop-shadow(0 1px 3px #0008); }
.body-nav-button:hover, .body-nav-button.expanded { background: #ffffff20; color: #ffffff; }
.body-nav-button.selected { background: #ffffff; border-color: #ffffff; color: #111318; text-shadow: none; }
.body-nav-button.selected svg { filter: none; }
.body-nav-button.hidden { opacity: .5; }
.body-observe { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-top: 7px; pointer-events: auto; }
.body-current { margin: 0; padding: 3px 9px; border-radius: var(--atlas-radius-m); background: #0b0e1659; color: #bbc1cf; text-shadow: 0 1px 4px #000; font-size: 11px; }
.body-observe-reason { margin: 0; max-width: 320px; padding: 4px 9px; border-radius: var(--atlas-radius-m); background: #0b0e1673; color: #f0c7a2; font-size: 11px; text-align: center; text-shadow: 0 1px 4px #000; }
.toast-enter-active { transition: opacity 0.2s ease; }
.toast-leave-active { transition: opacity 0.6s ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; }
.body-current strong { color: #e3e5ed; font-weight: 500; margin-left: 6px; }
.body-dropdown-bridge { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); width: 260px; padding-top: 10px; z-index: 3; }
.body-dropdown { padding: 14px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); background: var(--atlas-panel); box-shadow: 0 16px 40px #0008; }
.body-dropdown-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.body-dropdown-header h2 { margin: 0; color: #e9eaf0; font-size: 13px; font-weight: 600; }
.body-dropdown-header h2 span { margin-left: 5px; color: #9199ad; font-size: 11px; }
.sky-other-all { justify-content: flex-end; padding: 2px 3px 8px; border-bottom: 1px solid #ffffff12; margin-bottom: 6px; }
.sky-other-count { color: #7f8595; font-variant-numeric: tabular-nums; }
.body-visibility-label { display: flex; align-items: center; gap: 7px; color: #aeb3c2; font-size: 11px; cursor: pointer; }
.body-visibility-label:has(.body-visibility-switch:checked), .body-visibility-label:has(.is-partial) { color: #ffffff; }
.body-visibility-switch { appearance: none; position: relative; width: 28px; height: 16px; flex: 0 0 28px; border-radius: var(--atlas-radius-m); background: #50535d; cursor: pointer; margin: 0; }
.body-visibility-switch::after { content: ""; position: absolute; width: 12px; height: 12px; border-radius: 50%; background: white; top: 2px; left: 2px; }
.body-visibility-switch:checked { background: #fd7e14; }
.body-visibility-switch.is-partial { background: #a36b39; }
.body-visibility-switch.is-partial::after { transform: translateX(6px); }
.body-visibility-switch:checked::after { transform: translateX(12px); }
.body-search-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.body-global-search { position: relative; width: 360px; max-width: 100%; margin-top: 10px; pointer-events: auto; }
.body-search-field { position: relative; }
.body-search-field > svg { position: absolute; left: 11px; top: 10px; width: 16px; height: 16px; fill: none; stroke: #c1c7d5; stroke-width: 1.7; pointer-events: none; }
.body-search { width: 100%; min-width: 0; color: #ffffff; background: #11151b99; border: 1px solid #ffffff35; border-radius: 20px; padding: 9px 12px 9px 35px; font-size: 12px; }
.body-search::placeholder { color: #c1c7d5; }
.body-search-results-bridge { position: absolute; top: 100%; left: 0; right: 0; padding-top: 8px; z-index: 4; }
.body-search-count { margin: 0; color: #aeb5c4; font-size: 11px; padding: 0 3px; }
.body-result-row { display: flex; align-items: center; gap: 5px; }
.body-result { display: flex; align-items: center; gap: 10px; justify-content: space-between; flex: 1; min-width: 0; padding: 9px 8px; border: 0; border-radius: var(--atlas-radius-s); background: transparent; color: #e9eaf0; text-align: left; font-size: 13px; }
.body-result > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.body-result small { display: block; font-size: 10px; color: #a3adbf; }
.body-result:hover:enabled { background: #ffffff0d; }
.body-result.checked { background: #ffffff14; }
.body-category-badge { flex-shrink: 0; border: 1px solid #ffffff25; border-radius: var(--atlas-radius-s); padding: 2px 6px; font-size: 10px; color: #c2cede; }
.body-dropdown-list { margin-top: 9px; max-height: min(48vh, 360px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #555a6a transparent; }
/* 보이는 항목은 하얀색, 숨긴 항목(is-hidden)은 흐리게 */
.body-option { display: flex; align-items: center; gap: 6px; padding: 5px; border-radius: var(--atlas-radius-s); color: #ffffff; }
.body-option:hover { background: #ffffff08; }
.body-option.checked { background: #fd7e1412; color: #ffc38f; }
.body-option span { min-width: 0; overflow-wrap: anywhere; font-size: 13px; }
.body-option small { display: block; color: #8f98ad; font-size: 10px; }
.body-option.is-hidden .body-option-focus { opacity: .45; }
.body-option-focus { flex: 1; min-width: 0; border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; padding: 3px 0; }
.body-option-focus:focus-visible { outline: 2px solid #fd7e14; outline-offset: 2px; border-radius: var(--atlas-radius-s); }
.body-star-control { position: relative; }
.sky-other-tabs { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 12px; padding-bottom: 11px; border-bottom: 1px solid #ffffff14; }
.sky-other-tab { padding: 4px 9px; border: 1px solid #ffffff26; border-radius: var(--atlas-radius-m); background: transparent; color: #c4c9d6; font-size: 11px; cursor: pointer; }
.sky-other-tab:hover { background: #ffffff10; }
.sky-other-tab.active { border-color: #fd7e14; background: #fd7e1424; color: #ffd2ab; }
.body-empty, .body-hidden-hint { color: #999fac; font-size: 11px; padding: 10px 3px; }
.body-hidden-hint { border-top: 1px solid #ffffff12; padding-bottom: 0; }
</style>
