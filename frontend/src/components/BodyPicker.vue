<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { loadUniverseSurfacePlaces, surfacePlaceBodies } from "../data/surfacePlaces";
import { KERBOL_ID } from "../data/kerbolSystem";
import { isUndiscoveredSurfaceEgg, surfaceDiscoveryNotice, surfaceEggMatches } from "../data/easterEggs";
import ObjectRecordButton from "./ObjectRecordButton.vue";
import DebugEggMenu from "./DebugEggMenu.vue";
import { debugModeActive } from "../data/debugMetrics";
import { loadObjectRecords, visitObject } from "../data/objectRecords";
import BodyVisibilityButton from "./BodyVisibilityButton.vue";
import { applyVisibilityPreset, focusBody, revealBody, toggleBodyVisibility, setCategoryVisibility, setUniverseObjectVisibility, solarSystemData, store, universeCatalog } from "../data/store";
import { stellarComponents } from "../scene/stellarSystemLayer";
import { galacticLandmarks, ORION_ARM_ID } from "../scene/galacticLandmarks";
import { boundNebulaStars, clusters, compactObjects, compactTypeLabels, findNearbySystems, nearbySystems, nebulae, SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import { isUniverseObjectVisible } from "../data/universeVisibility";
import { isMajorNebula } from "../data/nebulaTypes";
import { VISIBILITY_PRESETS, BODY_CATEGORIES, flattenBodies, isBodyVisible } from "../data/bodyCatalog";

const props = defineProps({ nearby: Boolean });
const navigation = ref();
const active = ref(null);
const query = ref("");
const searchOpen = ref(false);
const searchInput = ref();
const surfacePlaces = ref({});
const resultButtons = new Map();
const buttons = new Map();
let closeTimer;
let rollHintTimer;
const showRollHint = ref(false);
watch(() => props.nearby, nearby => {
  clearTimeout(rollHintTimer);
  showRollHint.value = nearby;
  if (nearby) rollHintTimer = setTimeout(() => { showRollHint.value = false; }, 4500);
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(rollHintTimer));
const bodies = computed(() => flattenBodies(store.userSettings.actualScale ? solarSystemData.real : solarSystemData.toon));
const star = computed(() => bodies.value.find((body) => body.category === "star"));
const selected = computed(() => props.nearby ? universeCatalog.get(store.universe.selectedId) ?? galacticLandmarks.find(object => object.id === store.universe.selectedId)
  : bodies.value.find(body => body.name === store.userSettings.focusedBody));
function recordId(body) {
  return body?.id ?? (body?.name ? `sol:${body.name}` : null);
}
watch([() => props.nearby, () => recordId(selected.value), () => store.appSettings.surfacePlace?.id],
  ([nearby, id, placeId]) => {
    if (id !== KERBOL_ID) visitObject(nearby ? id : store.appSettings.surfacePlace?.easterEgg ? id : placeId ?? id);
  });
onMounted(loadObjectRecords);
const selectedCluster = computed(() => universeCatalog.get(selected.value?.clusterId));
const stellarSystem = computed(() => universeCatalog.get(store.universe.stellarSystemId));
const landmarksById = new Map(galacticLandmarks.map(object => [object.id, object]));
const milkyWay = universeCatalog.get("galaxy:milky-way");
function galaxyIdOf(object) {
  while (object) {
    if (object.id?.startsWith("galaxy:")) return object.id;
    if (object.parentId?.startsWith("galaxy:")) return object.parentId;
    object = universeCatalog.get(object.parentId) ?? landmarksById.get(object.parentId);
  }
}
const activeGalaxy = computed(() => galaxyIdOf(stellarSystem.value ?? selected.value) ?? milkyWay.id);
const nearbyInGalaxy = computed(() => nearbySystems.filter(system =>
  system.id !== SOLAR_SYSTEM_ID && galaxyIdOf(system) === activeGalaxy.value));
const clusterFilter = ref("main");
const compactFilters = [["all", "전체"], ...Object.entries(compactTypeLabels)];
const compactFilter = ref("all");
const compactLimit = ref(80);
watch(compactFilter, () => { compactLimit.value = 80; });
const sortedCompactObjects = [...compactObjects].sort((a, b) =>
  Number(Boolean(b.label)) - Number(Boolean(a.label)) || (a.distance ?? Infinity) - (b.distance ?? Infinity));
const compactChoices = computed(() => sortedCompactObjects.filter(body => body.parentId === activeGalaxy.value &&
  (compactFilter.value === "all" || body.type === compactFilter.value)));
const clustersInGalaxy = computed(() => clusters.filter(cluster =>
  galaxyIdOf(cluster) === activeGalaxy.value &&
  (clusterFilter.value === "all" || cluster.labelTier === "main")));
const stellarCategories = BODY_CATEGORIES.filter(({ key }) => ["planet", "moon", "comet", "dwarf"].includes(key));
const selectedNebula = computed(() => {
  const body = selected.value;
  return body && (body.kind === "nebula" || (body.boundNebulaId && body.boundNebulaId === body.parentId) || body.id === "star:cluster:HD 93308") ? body : null;
});
const parentNebula = computed(() => {
  const parent = universeCatalog.get(selectedNebula.value?.parentId);
  return parent?.kind === "nebula" || parent?.id === "star:cluster:HD 93308" ? parent : null;
});
const nebulaChildren = new Map();
const etaCarinae = universeCatalog.get("star:cluster:HD 93308");
const carinaPickerChildren = clusters.filter(cluster => cluster.boundNebulaId);
if (etaCarinae) carinaPickerChildren.unshift({ ...etaCarinae, parentId: "nebula:carina-central" });
for (const body of [...nebulae, ...carinaPickerChildren, ...boundNebulaStars]) {
  if (!nebulaChildren.has(body.parentId)) nebulaChildren.set(body.parentId, []);
  nebulaChildren.get(body.parentId).push(body);
}
const nebulaListScope = computed(() =>
  nebulaChildren.has(selectedNebula.value?.id) ? selectedNebula.value : parentNebula.value);
const nebulaScopeId = computed(() => nebulaListScope.value?.id ?? activeGalaxy.value);
const nebulaFilter = ref("main");
watch(nebulaScopeId, () => { nebulaFilter.value = "main"; });
const scopedNebulae = computed(() => nebulaChildren.get(nebulaScopeId.value) ?? []);
const majorNebulae = computed(() => scopedNebulae.value.filter(body => isMajorNebula(body.id)));
const nebulaChoices = computed(() =>
  nebulaFilter.value === "all" || !majorNebulae.value.length ? scopedNebulae.value : majorNebulae.value);
const managesUniverseVisibility = group => group.key === "cluster" || group.key === "nebula";
const universeVisible = body => isUniverseObjectVisible(body, store.userSettings.hiddenUniverseObjects);
const toggleUniverseRow = body => setUniverseObjectVisibility([body.id], !universeVisible(body));
const setUniverseGroup = (group, visible) => setUniverseObjectVisibility(group.bodies.map(body => body.id), visible);
const universeGroups = computed(() => {
  if (!stellarSystem.value) return [
    { key: "nearby", label: "태양계 근처 항성계", bodies: nearbyInGalaxy.value },
    { key: "cluster", label: "성단", bodies: clustersInGalaxy.value },
    { key: "compact", label: "특수천체", bodies: compactChoices.value },
    { key: "nebula", label: nebulaListScope.value?.displayName ?? "성운", bodies: nebulaChoices.value },
  ].map(group => ({
    ...group,
    visibleCount: managesUniverseVisibility(group) ? group.bodies.filter(universeVisible).length : 0,
  }));
  const systemBodies = stellarSystem.value.bodies ?? [];
  return [
    { key: "star", label: "항성", bodies: stellarComponents(stellarSystem.value)
      .map(({ name, displayName }, componentIndex) => ({
        id: `stellar-component:${componentIndex}`, systemId: stellarSystem.value.id, componentIndex, name, displayName,
      })) },
    ...stellarCategories.map(category => ({
      ...category, bodies: systemBodies.filter(body => body.category === category.key),
    })).filter(category => category.bodies.length),
  ];
});
const crumb = (label, id) => ({ label, id });
const universePath = computed(() => {
  const object = stellarSystem.value ?? selected.value;
  const galaxy = universeCatalog.get(activeGalaxy.value) ?? landmarksById.get(activeGalaxy.value);
  const host = crumb(galaxy?.displayName ?? selectedCluster.value?.hostName ?? object?.hostName ?? activeGalaxy.value,
    galaxy?.id ?? milkyWay.id);
  const target = object && crumb(object.fullLabel ?? object.displayName, object.id);
  if (target?.id === host.id) return [host];
  if (object?.kind === "nebula" || object?.boundNebulaId) {
    const path = [target];
    let parent = universeCatalog.get(object.parentId);
    while (parent && (parent.kind === "nebula" || parent.boundNebulaId)) {
      path.unshift(crumb(parent.displayName, parent.id));
      parent = universeCatalog.get(parent.parentId);
    }
    return [host, ...path];
  }
  if (selectedCluster.value) return [host, crumb(selectedCluster.value.displayName, selectedCluster.value.id), target];
  if (object?.kind === "compact") {
    const parent = object.contextNebula ?? universeCatalog.get(object.parentId);
    return parent?.kind === "nebula" ? [host, crumb(parent.displayName, parent.id), target] : [host, target];
  }
  if (object?.kind === "cluster" || (stellarSystem.value && object?.distant)) return [host, target];
  if (stellarSystem.value || store.universe.interstellarLevel === "nearby") {
    const region = crumb("근방 항성계", SOLAR_SYSTEM_ID);
    return [host, region, target].filter(Boolean);
  }
  if (store.universe.interstellarLevel === "local-arm") {
    const arm = landmarksById.get(ORION_ARM_ID);
    return [host, object?.kind === "arm" ? target : crumb(arm.displayName, arm.id)];
  }
  if (store.universe.interstellarLevel === "local-group" && !object?.id?.startsWith("galaxy:")) {
    return [crumb("국부은하군", host.id)];
  }
  return [host];
});
const formatPickerCount = count => count >= 1000 ? "999+" : count;
const defaultVisibilityPreset = VISIBILITY_PRESETS.find(preset => preset.id === "default");
const moonSortRank = body => body.isMajorMoon ? 0 : defaultVisibilityPreset.includes(body) ? 1 : 2;
const groups = computed(() => BODY_CATEGORIES.map(category => {
  const choices = bodies.value.filter(body => body.category === category.key);
  if (category.key === "moon") choices.sort((a, b) => moonSortRank(a) - moonSortRank(b));
  return {
    ...category,
    bodies: choices,
    total: choices.length,
    visibleCount: choices.filter(body => visible(body)).length,
  };
}));
const activeVisibilityPreset = computed(() => VISIBILITY_PRESETS.find(preset =>
  bodies.value.every(body => body.name === "Sun" || visible(body) === preset.includes(body)))?.id);
const categoryNames = Object.fromEntries(BODY_CATEGORIES.map(({ key, label }) => [key, label]));
const categoryLabel = (body) => body.easterEgg && !isUndiscoveredSurfaceEgg(body) ? "이스터에그" : body.kind === "compact" ? compactTypeLabels[body.type] : body.kind === "exoplanet" ? "외계행성" : body.kind === "surface-place" ? "지명" : body.kind === "nebula" ? "성운" : body.kind === "cluster" ? "성단" : body.kind === "system" ? (body.stellarObject ? "항성" : "항성계") : body.category === "star" ? "태양" : categoryNames[body.category] || "기타";
const needle = computed(() => query.value.trim().toLocaleLowerCase());
const resultKey = body => body.id ?? body.name;
const results = computed(() => {
  if (!needle.value) return [];
  const systems = findNearbySystems(needle.value, 120);
  const solar = bodies.value.filter(body => [body.name, body.displayName, ...(body.aliases || [])]
    .some(name => name.toLocaleLowerCase().includes(needle.value)));
  const landmarks = Object.values(surfacePlaces.value).flat().filter(place => isUndiscoveredSurfaceEgg(place)
    ? surfaceEggMatches(place, needle.value)
    : [place.displayName, place.name, `${place.parentDisplayName} ${place.displayName}`, ...place.aliases]
    .some(name => name.toLocaleLowerCase().replace(/\s+/g, "").includes(needle.value.replace(/\s+/g, ""))));
  return props.nearby ? [...systems, ...solar, ...landmarks] : [...solar, ...systems, ...landmarks];
});
// Closed silhouettes, filled with currentColor; no outline-only icons.
const icons = {
  star: ["M12 0l2.5 7.5L22 5l-4 7 4 7-7.5-2.5L12 24l-2.5-7.5L2 19l4-7-4-7 7.5 2.5Z"],
  nearby: ["M7 1l1.7 4.3L13 7l-4.3 1.7L7 13 5.3 8.7 1 7l4.3-1.7Zm10 9 1.7 4.3L23 16l-4.3 1.7L17 22l-1.7-4.3L11 16l4.3-1.7Z"],
  cluster: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"],
  compact: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z"],
  nebula: ["M6 20a5 5 0 0 1-1-9.9 7 7 0 0 1 13.6 1A4.5 4.5 0 0 1 18.5 20Z"],
  return: ["M11 4 3 12l8 8 2-2-5-5h13v-3H8l5-4Z"],
  planet: ["M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z", "M2 15C-2 20 7 22 17 15S26 3 20 5l-1 2c4-1 2 3-4 7S3 19 4 16Z"],
  moon: ["M20.7 15.6A9.2 9.2 0 0 1 8.4 3.3 9.6 9.6 0 1 0 20.7 15.6Z"],
  comet: ["M21 2 8 9a6 6 0 1 0 7 7L23 4 13 12Z"],

  artifact: ["m10 7 7 7-4 4-7-7ZM1 5l4-4 5 5-4 4Zm13 13 4-4 5 5-4 4ZM14 6l4-4 2 2-4 4ZM4 18l3-3 2 2-3 3Z"],
  region: ["M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22Zm0 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"],
  dwarf: ["M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM3 3h3v3H3Zm15 16h3v3h-3Z"],
};
const visible = (body) => isBodyVisible(body, store.userSettings.categoryVisibility, store.userSettings.bodyVisibility);
function cancelClose() { clearTimeout(closeTimer); }
// 천체로 이동하면 메뉴 자리가 바뀐다. 가만히 있는 마우스 밑으로 메뉴가 들어와도 목록을 열지 않는다
let pointerAt = null;
let heldPointer = null;
function trackPointer(event) { pointerAt = { x: event.screenX, y: event.screenY }; }
function hoverCategory(event, key) {
  if (heldPointer && event.screenX === heldPointer.x && event.screenY === heldPointer.y) return;
  heldPointer = null;
  openCategory(key);
}
function openCategory(key) { cancelClose(); searchOpen.value = false; active.value = key; }
function openSearch() {
  cancelClose();
  active.value = null;
  searchOpen.value = true;
  loadPlaces();
}
function loadPlaces() {
  for (const body of surfacePlaceBodies) {
    if (surfacePlaces.value[body]) continue;
    surfacePlaces.value[body] = [];
    loadUniverseSurfacePlaces(body).then(places => { surfacePlaces.value[body] = places; }).catch(error => {
      delete surfacePlaces.value[body];
      console.warn(error);
    });
  }
}
function scheduleClose() { cancelClose(); closeTimer = setTimeout(() => { active.value = null; }, 180); }
function close() { cancelClose(); active.value = null; searchOpen.value = false; }
function requestReturn() {
  close();
  store.universe.returnRequest++;
}
function focusCrumb(item) {
  close();
  store.universe.focusRequest = { id: item.id, adjustZoom: item.id === milkyWay.id || item.id.startsWith("nebula:") };
}
function chooseUniverse(body) {
  buttons.get(active.value)?.focus();
  close();
  store.universe.focusRequest = { id: body.category && body.systemId === KERBOL_ID ? body.id : body.systemId ?? body.id, componentIndex: body.componentIndex, showCallout: true };
}
watch([() => props.nearby, stellarSystem, activeGalaxy], close);
function choose(body) {
  heldPointer = pointerAt;
  if (body.kind === "surface-place") {
    revealBody(body.body);
    focusBody(body.body, body);
  } else if (body.kind && body.id) store.universe.focusRequest = { id: body.id, showCallout: true, enterSystem: body.id === KERBOL_ID };
  else {
    revealBody(body.name);
    focusBody(body.name, null, { showCallout: true });
  }
  if (searchOpen.value) searchInput.value?.focus();
  else buttons.get(body.category)?.focus();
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
  if (first) resultButtons.get(resultKey(first))?.focus();
}
// Enter: 이름이 똑같은 천체가 있으면 그것을, 없으면 이동할 수 있는 첫 결과를 고른다. 한글 조합을 끝내는 Enter는 넘긴다
function chooseFirstResult(event) {
  if (event.isComposing || event.keyCode === 229 || !searchOpen.value || store.universe.transitioning) return;
  const ready = results.value.filter(body => body.kind !== "compact" || body.positionPc);
  const body = ready.find(item => !isUndiscoveredSurfaceEgg(item) && item.displayName.toLocaleLowerCase() === needle.value) ?? ready[0];
  if (body) choose(body);
}
function moveResult(body, direction) {
  const enabled = results.value;
  const index = enabled.findIndex((entry) => resultKey(entry) === resultKey(body));
  if (enabled.length) resultButtons.get(resultKey(enabled[(index + direction + enabled.length) % enabled.length]))?.focus();
}
function outside(event) { if (!navigation.value?.contains(event.target)) close(); }
onMounted(() => {
  document.addEventListener("pointerdown", outside);
  for (const type of ["pointermove", "pointerdown"]) window.addEventListener(type, trackPointer, { capture: true, passive: true });
});
onBeforeUnmount(() => {
  cancelClose();
  document.removeEventListener("pointerdown", outside);
  for (const type of ["pointermove", "pointerdown"]) window.removeEventListener(type, trackPointer, { capture: true });
});
</script>

<template>
  <nav ref="navigation" class="body-navigation" aria-label="천체 탐색" @keydown.esc.stop="escape"
       @pointerdown.stop @click.stop @wheel.stop>
    <div v-if="!nearby" class="body-toolbar">
      <div v-if="star" class="body-star-control">
      <button type="button" class="body-nav-button" :class="{ selected: selected?.category === 'star' }"
              :aria-pressed="selected?.category === 'star'" aria-label="태양으로 이동" title="태양으로 이동"
              @mouseenter="close" @focus="close" @click="choose(star)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M10.5 0h3v5h-3Zm0 19h3v5h-3ZM0 10.5h5v3H0Zm19 0h5v3h-5ZM2.5 4.6l2.1-2.1L8 5.9 5.9 8Zm13.5 13.5 2.1-2.1 3.4 3.4-2.1 2.1ZM2.5 19.4l3.4-3.4L8 18.1l-3.4 3.4ZM16 5.9l3.4-3.4 2.1 2.1L18.1 8Z"/></svg>
        <span>태양</span>
      </button>
      </div>
      <div v-for="group in groups" :key="group.key" class="body-nav-category"
           @mouseenter="hoverCategory($event, group.key)" @mouseleave="scheduleClose" @focusin="cancelClose"
           @focusout="!$event.currentTarget.contains($event.relatedTarget) && scheduleClose()">
        <button :ref="(element) => element ? buttons.set(group.key, element) : buttons.delete(group.key)"
                type="button" class="body-nav-button" :class="{ selected: selected?.category === group.key, expanded: active === group.key, hidden: group.total > 0 && group.visibleCount === 0 }"
                :aria-expanded="active === group.key" :aria-controls="`body-group-${group.key}`"
                @focus="openCategory(group.key)" @click="openCategory(group.key)" @keydown.arrow-down.prevent="openCategory(group.key)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path v-for="path in icons[group.key]" :key="path" :d="path"/></svg>
          <span>{{ group.label }}</span>
        </button>
        <div v-show="active === group.key" class="body-dropdown-bridge" @mouseenter="cancelClose">
          <section :id="`body-group-${group.key}`" class="body-dropdown" :aria-label="`${group.label} 선택`">
            <header class="body-dropdown-header">
              <h2>{{ group.label }} <span>{{ formatPickerCount(group.total) }}</span></h2>
              <label v-if="group.toggle" class="body-visibility-label">
                표시
                <input type="checkbox" class="body-visibility-switch" :aria-label="`${group.label} 전체 표시`"
                  :checked="group.total > 0 && group.visibleCount === group.total"
                  :indeterminate="group.visibleCount > 0 && group.visibleCount < group.total"
                  :aria-checked="group.visibleCount > 0 && group.visibleCount < group.total ? 'mixed' : group.visibleCount === group.total"
                  :class="{'is-partial':group.visibleCount > 0 && group.visibleCount < group.total}"
                  :title="`${group.visibleCount}/${group.total}개 표시 · 클릭하면 전체 표시 전환`"
                  @change="setCategoryVisibility(group.key,$event.target.checked)">
              </label>
            </header>
            <div class="body-dropdown-list" :aria-label="`${group.label} 카메라 대상 및 표시 설정`">
              <p v-if="!group.total" class="body-empty">아직 추가된 천체가 없습니다.</p>
              <div v-for="body in group.bodies" :key="body.name" class="body-option" :class="{ 'is-hidden': !visible(body), checked: selected?.name === body.name }">
                <BodyVisibilityButton v-if="body.kind !== 'system' && body.name !== 'Sun'" :visible="visible(body)" :label="body.displayName" @toggle="toggleBodyVisibility(body.name)" />
                <button type="button" class="body-option-focus" :aria-label="`${body.displayName}로 이동`"
                  :aria-pressed="selected?.name === body.name" @click="choose(body)">
                <span>{{ body.displayName }} <span v-if="body.isMajorMoon" class="body-major-badge">주요</span><small>{{ body.parentDisplayName ? `${body.parentDisplayName} · ` : "" }}{{ body.classification ? `${body.classification} · ` : "" }}{{ body.designation || body.name }}</small></span>
                </button>
              </div>
            </div>
            <p v-if="group.total > 0 && group.visibleCount === 0" class="body-hidden-hint">눈 아이콘이나 천체 이름을 누르면 표시할 수 있습니다.</p>
          </section>
        </div>
      </div>
      <div class="body-nav-category" @mouseenter="hoverCategory($event, 'presets')" @mouseleave="scheduleClose" @focusin="cancelClose" @focusout="!$event.currentTarget.contains($event.relatedTarget) && scheduleClose()">
        <button type="button" class="body-nav-button body-preset-button" :class="{ expanded: active === 'presets' }"
          :aria-expanded="active === 'presets'" aria-controls="body-visibility-presets"
          @focus="openCategory('presets')" @click="openCategory('presets')">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 5h4V3h2v2h12v2H9v2H7V7H3zm0 6h12V9h2v2h4v2h-4v2h-2v-2H3zm0 6h6v-2h2v2h10v2H11v2H9v-2H3z" />
          </svg>
          <span>표시 프리셋</span>
        </button>
        <div v-if="active === 'presets'" class="body-dropdown-bridge" @mouseenter="cancelClose">
          <section id="body-visibility-presets" class="body-dropdown" aria-label="표시 프리셋">
            <button v-for="preset in VISIBILITY_PRESETS" :key="preset.id" type="button"
              class="body-option-focus" :aria-pressed="activeVisibilityPreset === preset.id"
              @click="applyVisibilityPreset(preset.id)">{{ preset.label }}</button>
          </section>
        </div>
      </div>
      <DebugEggMenu v-if="debugModeActive" />
    </div>
    <template v-else>
      <ol class="universe-path" aria-label="현재 탐색 경로">
        <li v-for="(item, index) in universePath" :key="index">
          <button type="button" :title="item.label" :disabled="store.universe.transitioning"
                  :aria-current="index === universePath.length - 1 ? 'location' : undefined"
                  @mouseenter="close" @focus="close" @click="focusCrumb(item)">
            {{ item.label }}
          </button>
          <svg v-if="index < universePath.length - 1" viewBox="0 0 12 12" aria-hidden="true">
            <path d="m4.5 2.5 3 3.5-3 3.5" />
          </svg>
        </li>
      </ol>
      <div class="body-toolbar universe-toolbar">
        <div v-for="group in universeGroups" :key="group.key" class="universe-category"
             @mouseenter="group.pending ? close() : hoverCategory($event, group.key)" @mouseleave="scheduleClose"
             @focusin="cancelClose" @focusout="!$event.currentTarget.contains($event.relatedTarget) && scheduleClose()">
          <button :ref="element => element ? buttons.set(group.key, element) : buttons.delete(group.key)"
                  type="button" class="body-nav-button" :class="[`body-nav-${group.key}`, { expanded: active === group.key, 'stellar-category': group.key === 'star', hidden: managesUniverseVisibility(group) && group.bodies.length > 0 && group.visibleCount === 0 }]"
                  :disabled="group.pending" :title="group.pending ? '준비 중' : undefined"
                  :aria-expanded="group.pending ? undefined : active === group.key"
                  :aria-controls="group.pending ? undefined : `body-group-${group.key}`"
                  @focus="openCategory(group.key)" @click="openCategory(group.key)" @keydown.arrow-down.prevent="openCategory(group.key)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path v-for="path in icons[group.key]" :key="path" :d="path"/></svg>
            <span>{{ group.label }}</span>
          </button>
          <div v-if="active === group.key && !group.pending" class="body-dropdown-bridge universe-dropdown" @mouseenter="cancelClose">
            <section :id="`body-group-${group.key}`" class="body-dropdown" :aria-label="`${group.label} 선택`">
              <header class="body-dropdown-header">
                <h2>{{ group.label }} <span>{{ formatPickerCount(group.bodies.length) }}</span></h2>
                <button v-if="group.key === 'nebula' && parentNebula" type="button" class="nebula-parent-button"
                        :title="parentNebula.displayName" :disabled="store.universe.transitioning"
                        @click="chooseUniverse(parentNebula)">상위 성운으로</button>
                <div v-if="group.key === 'cluster'" class="cluster-filters" role="group" aria-label="성단 필터">
                  <button type="button" :aria-pressed="clusterFilter === 'main'" @click="clusterFilter = 'main'">주요</button>
                  <button type="button" :aria-pressed="clusterFilter === 'all'" @click="clusterFilter = 'all'">전체</button>
                </div>
                <div v-if="group.key === 'nebula' && majorNebulae.length && majorNebulae.length < scopedNebulae.length"
                     class="cluster-filters" role="group" aria-label="성운 필터">
                  <button type="button" :aria-pressed="nebulaFilter === 'main'" @click="nebulaFilter = 'main'">주요</button>
                  <button type="button" :aria-pressed="nebulaFilter === 'all'" @click="nebulaFilter = 'all'">전체</button>
                </div>
              </header>
              <div v-if="managesUniverseVisibility(group) && group.bodies.length" class="universe-visibility-row">
                <label class="body-visibility-label">
                  목록 표시
                  <input type="checkbox" class="body-visibility-switch" :aria-label="group.label + ' 현재 목록 표시'"
                         :checked="group.visibleCount === group.bodies.length"
                         :indeterminate="group.visibleCount > 0 && group.visibleCount < group.bodies.length"
                         :aria-checked="group.visibleCount > 0 && group.visibleCount < group.bodies.length ? 'mixed' : group.visibleCount === group.bodies.length"
                         :class="{ 'is-partial': group.visibleCount > 0 && group.visibleCount < group.bodies.length }"
                         :title="group.visibleCount + '/' + group.bodies.length + '개 표시'"
                         @change="setUniverseGroup(group, $event.target.checked)">
                </label>
              </div>
              <template v-if="group.key === 'compact'">
                <div class="compact-filters" role="group" aria-label="특수천체 필터">
                  <button v-for="[key, label] in compactFilters" :key="key" type="button"
                          :aria-pressed="compactFilter === key" @click="compactFilter = key">{{ label }}</button>
                </div>
              </template>
              <div class="body-dropdown-list">
                <p v-if="!group.bodies.length" class="body-empty">등록된 천체가 없습니다.</p>
                <div v-for="body in (group.key === 'compact' ? group.bodies.slice(0, compactLimit) : group.bodies)" :key="body.id" class="body-option" :class="{ checked: selected?.id === body.id, 'is-hidden': managesUniverseVisibility(group) && !universeVisible(body) }">
                  <BodyVisibilityButton v-if="managesUniverseVisibility(group)" :visible="universeVisible(body)"
                                        :label="body.displayName" @toggle="toggleUniverseRow(body)" />
                  <button type="button" class="body-option-focus" :disabled="store.universe.transitioning || (body.kind === 'compact' && !body.positionPc)"
                          :aria-pressed="selected?.id === body.id" @click="chooseUniverse(body)">
                    <span>{{ body.displayName ?? body.name }}<small v-if="['compact', 'nebula'].includes(body.kind) || body.displayName !== body.name">{{ body.classification || body.designation || body.name }}</small></span>
                  </button>
                </div>
                <button v-if="group.key === 'compact' && group.bodies.length > compactLimit"
                        type="button" class="compact-more" @click="compactLimit += 80">더 보기</button>
              </div>
            </section>
          </div>
        </div>
        <button type="button" class="body-nav-button universe-return" :disabled="store.universe.transitioning"
                @mouseenter="close" @focus="close" @click="requestReturn">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icons.return[0]"/></svg>
          <span>{{ store.universe.interstellarLevel === "universe" ? "우리은하로 돌아가기" : stellarSystem ? "성간우주로 복귀" : "태양계로 복귀" }}</span>
        </button>
        <DebugEggMenu v-if="debugModeActive" />
      </div>
    </template>
    <div class="body-global-search" @focusout="!$event.currentTarget.contains($event.relatedTarget) && (searchOpen = false)">
      <label class="body-search-label" for="body-search">전체 천체 검색</label>
      <div class="body-search-field">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
        <input id="body-search" ref="searchInput" v-model="query" class="body-search" type="search"
               placeholder="전체 천체 검색" autocomplete="off"
               aria-controls="body-search-results" :aria-expanded="searchOpen && !!needle"
               @focus="openSearch" @click="openSearch" @input="openSearch" @keydown.arrow-down.prevent="focusFirstResult" @keydown.enter.prevent="chooseFirstResult">
      </div>
      <div v-if="searchOpen && needle" class="body-search-results-bridge">
        <section id="body-search-results" class="body-dropdown body-search-results" aria-label="전체 천체 검색 결과">
          <p class="body-search-count" role="status">검색 결과 {{ results.length }}개</p>
          <div class="body-dropdown-list">
            <p v-if="!results.length" class="body-empty">검색 결과가 없습니다.</p>
            <div v-for="body in results" :key="resultKey(body)" class="body-result-row">
              <button :ref="(element) => element ? resultButtons.set(resultKey(body), element) : resultButtons.delete(resultKey(body))"
                      type="button" class="body-result" :disabled="store.universe.transitioning || (body.kind === 'compact' && !body.positionPc)" :class="{ checked: selected && resultKey(selected) === resultKey(body) }"
                      :aria-label="`${isUndiscoveredSurfaceEgg(body) ? '???' : body.displayName} · ${categoryLabel(body)}${body.kind === 'cluster' || body.kind === 'nebula' || body.stellarObject ? '으로' : '로'} 이동`"
                      @click="choose(body)" @keydown.arrow-down.prevent="moveResult(body, 1)" @keydown.arrow-up.prevent="moveResult(body, -1)">
                <span v-if="isUndiscoveredSurfaceEgg(body)">???</span>
                <span v-else>{{ body.displayName }} <span v-if="body.isMajorMoon" class="body-major-badge">주요</span><small>{{ body.parentDisplayName ? `${body.parentDisplayName} · ` : "" }}{{ body.classification ? `${body.classification} · ` : "" }}{{ body.designation || body.name }}</small></span>
                <span class="body-category-badge">{{ categoryLabel(body) }}</span>
              </button>
              <ObjectRecordButton v-if="!isUndiscoveredSurfaceEgg(body)" :object-id="recordId(body)" :label="body.displayName" />
              <BodyVisibilityButton v-if="['cluster', 'nebula'].includes(body.kind)" :visible="universeVisible(body)"
                                    :label="body.displayName" @toggle="toggleUniverseRow(body)" />
              <BodyVisibilityButton v-if="body.name !== 'Sun' && !body.kind" :visible="visible(body)" :label="body.displayName" @toggle="toggleBodyVisibility(body.name)" />
            </div>
          </div>
        </section>
      </div>
    </div>
    <Transition name="roll-hint">
      <div v-if="showRollHint && nearby && !stellarSystem" class="roll-shortcut-hint" role="status">
        가까운 성간우주에서는 <kbd>Q</kbd> / <kbd>E</kbd>로 화면을 회전할 수 있습니다
      </div>
    </Transition>
    <div v-if="!nearby" class="body-observe">
      <p class="body-current">현재 관찰 중 <strong>{{ selected?.displayName || "태양" }}</strong></p>
      <div v-if="surfaceDiscoveryNotice" class="surface-egg-notice" role="status">{{ surfaceDiscoveryNotice }}</div>
    </div>
    <fieldset v-if="!nearby" class="body-focus-sink">
      <legend>포커스 천체</legend>
      <label v-for="body in bodies" :key="body.name" class="radio-label">
        <input type="radio" name="focused-body" :value="body.name" :aria-label="body.name"
          :checked="store.userSettings.focusedBody === body.name" @change="choose(body)">
      </label>
    </fieldset>
  </nav>
</template>

<style scoped>

.body-navigation { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 48px); z-index: 40; display: flex; flex-direction: column; align-items: center; pointer-events: none; }
#body-visibility-presets { display: grid; gap: 3px; }
#body-visibility-presets button[aria-pressed=true] { color: #ffbc84; }
.body-toolbar { display: flex; gap: 6px; padding: 0; background: transparent; pointer-events: auto; }
.body-nav-category { position: relative; }
.universe-path {
  display: flex; align-items: center; max-width: 100%; margin: 0 0 5px; padding: 2px 4px;
  list-style: none; color: #f1f3f5; pointer-events: auto; background: transparent;
  border: 1px solid transparent; border-radius: var(--atlas-radius-s); font-size: 12px; text-shadow: 0 1px 4px #000;
}
.universe-path li { display: flex; align-items: center; min-width: 0; }
.universe-path button {
  min-width: 0; padding: 3px 6px; border: 0; border-radius: 3px; color: inherit;
  background: transparent; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer;
}
.universe-path button:hover:not(:disabled) { background: #ffffff20; }
.universe-path button:focus-visible { outline: 1px solid #becfff; outline-offset: -1px; }
.universe-path button:disabled { opacity: .55; cursor: default; }
.universe-path svg { flex: 0 0 12px; width: 12px; height: 12px; fill: none; stroke: #d0d7e3; stroke-width: 1.25; }
.universe-toolbar { position: relative; max-width: 100%; flex-wrap: wrap; justify-content: center; }
.universe-toolbar .body-nav-button { width: auto; min-width: 56px; padding-inline: 6px; }
.universe-toolbar .body-nav-button:disabled { opacity: .45; background: transparent; }
.universe-dropdown { width: min(280px, calc(100vw - 48px)); }
.cluster-filters { display: flex; gap: 4px; }
.cluster-filters button { padding: 3px 7px; border: 1px solid #ffffff26; border-radius: var(--atlas-radius-s); background: transparent; color: #d1d5e0; font-size: 11px; }
.cluster-filters button[aria-pressed="true"] { background: #ffffff24; color: #fff; }
.body-nav-button { width: 66px; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 9px 5px 7px; border: 1px solid transparent; border-radius: var(--atlas-radius-m); background: transparent; color: #ffffff; font-size: 11px; text-shadow: 0 1px 4px #000; }
.body-nav-button svg { width: 23px; height: 23px; fill: currentColor; stroke: none; filter: drop-shadow(0 1px 3px #0008); }
.body-nav-cluster svg { color: #b884ea; }
.body-nav-nebula svg { color: #fff1ac; }
.body-nav-button:hover, .body-nav-button.expanded { background: #ffffff20; color: #ffffff; }
.body-nav-button.selected { background: #ffffff; border-color: #ffffff; color: #111318; text-shadow: none; }
.body-nav-button.body-preset-button { width: max-content; min-width: 66px; white-space: nowrap; }
.body-nav-button.selected svg { filter: none; }
.body-nav-button.hidden { opacity: .5; }
.body-focus-sink { position: fixed; top: 4px; left: 4px; z-index: 60; width: 210px; height: 22px; margin: 0; padding: 0; border: 0; overflow: auto; opacity: .04; pointer-events: auto; }
.body-focus-sink .radio-label { margin: 0; min-height: 18px; }
.body-observe { display: flex; flex-direction: column; align-items: center; max-width: 100%; margin-top: 7px; pointer-events: auto; }
.body-current { margin-top: 0; padding: 3px 9px; border-radius: var(--atlas-radius-m); background: transparent; color: #bbc1cf; text-shadow: 0 1px 4px #000; font-size: 11px; }
.body-current strong { color: #e3e5ed; font-weight: 500; margin-left: 6px; }
.body-dropdown-bridge { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); width: 260px; padding-top: 10px; z-index: 3; }
.body-dropdown { padding: 14px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); background: var(--atlas-panel); box-shadow: 0 16px 40px #0008; }
.body-dropdown-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.body-dropdown-header h2 { color: #e9eaf0; font-size: 13px; font-weight: 600; }
.body-dropdown-header h2 span { margin-left: 5px; color: #9199ad; font-size: 11px; }
.nebula-parent-button {
  flex: none; margin-inline-start: 8px; padding: 4px 7px; border: 1px solid #c9a64e66;
  border-radius: var(--atlas-radius-s); background: transparent; color: #fff1ac; font-size: 11px; cursor: pointer;
}
.nebula-parent-button:hover:not(:disabled), .nebula-parent-button:focus-visible { border-color: #c9a64e; }
.universe-visibility-row { padding: 4px 10px; }
.body-visibility-label { display: flex; align-items: center; gap: 7px; color: #aeb3c2; font-size: 11px; cursor: pointer; }
.body-visibility-label:has(.body-visibility-switch:checked), .body-visibility-label:has(.is-partial) { color: #ffffff; }
.body-visibility-switch { appearance: none; position: relative; width: 28px; height: 16px; flex: 0 0 28px; border-radius: var(--atlas-radius-m); background: #50535d; cursor: pointer; margin: 0; }
.body-visibility-switch::after { content: ""; position: absolute; width: 12px; height: 12px; border-radius: 50%; background: white; top: 2px; left: 2px; }
.body-visibility-switch:checked { background: #fd7e14; }
.body-visibility-switch.is-partial { background:#a36b39; }
.body-visibility-switch.is-partial::after { transform:translateX(6px); }
.body-visibility-switch:checked::after { transform: translateX(12px); }
.body-search-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.roll-shortcut-hint {
  margin-top: 7px; padding: 5px 9px; border: 1px solid #ffffff22; border-radius: var(--atlas-radius-s);
  background: var(--atlas-panel); color: #eee; font-size: 11px; text-align: center;
}
.roll-shortcut-hint kbd { color: #ffd1a3; font: inherit; font-weight: 700; }
.roll-hint-enter-active, .roll-hint-leave-active { transition: opacity 180ms ease; }
.roll-hint-enter-from, .roll-hint-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .roll-hint-enter-active, .roll-hint-leave-active { transition: none; }
}
.body-global-search { position: relative; width: 360px; max-width: 100%; margin-top: 10px; pointer-events: auto; }
.body-search-field { position: relative; }
.body-search-field > svg { position: absolute; left: 11px; top: 10px; width: 16px; height: 16px; fill: none; stroke: #c1c7d5; stroke-width: 1.7; pointer-events: none; }
.body-search { width: 100%; min-width: 0; color: #ffffff; background: #11151b99; border: 1px solid #ffffff35; border-radius: 20px; padding: 9px 12px 9px 35px; font-size: 12px; }
.body-search::placeholder { color: #c1c7d5; }
.body-search-results-bridge { position: absolute; top: 100%; left: 0; right: 0; padding-top: 8px; z-index: 4; }
.body-search-count { color: #aeb5c4; font-size: 11px; padding: 0 3px; }
.body-result-row { display: flex; align-items: center; gap: 5px; }
.body-result { display: flex; align-items: center; gap: 10px; justify-content: space-between; flex: 1; min-width: 0; padding: 9px 8px; border: 0; border-radius: var(--atlas-radius-s); background: transparent; color: #e9eaf0; text-align: left; font-size: 13px; }
.body-result > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.body-result small { display: block; font-size: 10px; color: #a3adbf; }
.body-result:hover:enabled { background: #ffffff0d; }
.body-result.checked { background: #ffffff14; }
.body-result:focus-visible { outline: 2px solid #ff8a22; outline-offset: -2px; background: #ff8a2214; }
.body-result:disabled { opacity: .4; }
.body-category-badge { flex-shrink: 0; border: 1px solid #ffffff25; border-radius: var(--atlas-radius-s); padding: 2px 6px; font-size: 10px; color: #c2cede; }
.body-dropdown-list { margin-top: 9px; max-height: min(48vh, 360px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #555a6a transparent; }
/* 보이는 항목은 하얀색, 숨긴 항목(is-hidden)은 흐리게 */
.body-option { display: flex; align-items: center; gap: 6px; padding: 5px; border-radius: var(--atlas-radius-s); color: #ffffff; }
.body-option:hover { background: #ffffff08; }
.body-option.checked { background: #fd7e1412; color: #ffc38f; }
.body-option input { accent-color: #fd7e14; margin: 0; }
.body-option span { min-width: 0; overflow-wrap: anywhere; font-size: 13px; }
.body-option small { display: block; color: #8f98ad; font-size: 10px; }
.body-option span.body-major-badge,.body-result span.body-major-badge { display:inline-flex;align-items:center;vertical-align:middle;margin-left:3px;padding:0 4px;border:1px solid #6bbac455;border-radius:var(--atlas-radius-s);background:#1c272d;color:#a8dadc;font-size:9px;font-weight:500;line-height:1.6; }
.body-major-legend { margin:0 0 7px;color:#a8dadc;font-size:10px;line-height:1.5; }
.body-option.is-hidden .body-option-focus { opacity:.45; }
.body-option-focus { flex:1;min-width:0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;padding:3px 0; }
.body-option-focus:focus-visible { outline:2px solid #fd7e14;outline-offset:2px;border-radius:var(--atlas-radius-s); }
.body-star-control { position:relative; }
.body-empty, .body-hidden-hint { color: #999fac; font-size: 11px; padding: 10px 3px; }
.body-hidden-hint { border-top: 1px solid #ffffff12; padding-bottom: 0; }
</style>
