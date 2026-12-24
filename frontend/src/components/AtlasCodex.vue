<script setup>
import CommunityReviews from "./CommunityReviews.vue";
import CodexScenes from "./CodexScenes.vue";

const communityEnabled = import.meta.env.MODE !== "static";
import { playSound } from "../data/sound";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { realSolarSystemData } from "../data/astronomicalBodyData";
import { assetUrl } from "../assetUrl";
import codexImages from "../data/codexImages.json";
import dimImages from "../data/codexDimImages.json";
import { reducedMotion } from "../scene/viewTransitions";
import constellationArt from "../../sky/constellationArt.json";
import { codexArticle, solarArticleImage } from "../data/codexArticles";
import { describeCodexEntry } from "../data/codexDescriptions";
import codexContent from "../data/codexContent.json";
import { codexCategories, codexCategoryRows, codexFallbackIcon, codexFavoriteRows, compactSubcategories, compactSubcategory, createCodex, createCodexInSlices, isCodexEntryVisible, normalizeCodexQuery, searchCodex, withCodexPlaces } from "../data/atlasCodex";
import { flattenBodies } from "../data/bodyCatalog";
import { loadObjectRecords, objectRecords, objectRecordsError, resetObjectDiscoveries } from "../data/objectRecords";
import { SKY_OBJECTS } from "../data/skyCatalog";
import stellarMembers from "../data/stellarMembers.json";
import { koreanStellarName } from "../data/stellarNames";
import { kerbolSystem } from "../data/universeCatalog";
import { CODE_EGG_RECORDS, claudeEgg, codexEgg, discoverSurfaceEgg, isUndiscoveredSurfaceEgg, laikaEgg, laikaThumbnail, lunarMonolith, replayLaika, surfaceEggMatches, eggHint, FLYABLE_EGG_IDS } from "../data/easterEggs";
import { openEggSite } from "../data/modeLinks";
import LaikaAnimation from "./LaikaAnimation.vue";
import { showSolar, store, universeCatalog } from "../data/store";
import { loadSurfacePlaces, surfacePlaceBodies } from "../data/surfacePlaces";
import { galacticLandmarks } from "../scene/galacticLandmarks";
import AtlasConfirmDialog from "./AtlasConfirmDialog.vue";
import CodexArticle from "./CodexArticle.vue";
import CodexHero from "./CodexHero.vue";
import CodexScale from "./CodexScale.vue";
import { useRoute, useRouter } from "vue-router";
import { codexPath, resolveCodexPath } from "../data/codexRoute";
import { leaveToMode, modePath } from "../data/appRoute";
import { noteInterest } from "../data/interestTrail";

const emit = defineEmits(["visibility"]);
const route = useRoute();
const router = useRouter();
const shown = ref(false);
const trigger = ref(null);
const dialog = ref(null);
const searchInput = ref(null);
const content = ref(null);
const virtualList = ref(null);
const query = ref("");
const searchTerm = ref("");
const category = ref("solar");
const selectedKey = ref(null);
const history = [];
const forwardHistory = [];
const revealed = ref(false);
let closeTimer;
let afterClosing;
const page = ref(0);
const compactKind = ref("all");
const pageSizes = [10, 30, 50, 100, 300];
const pageSize = ref(50);
const rowHeight = 56;
const windowSize = 42;
const allStart = ref(0);
const baseCatalog = shallowRef(null);
const catalog = shallowRef(null);
const loadedSurfaces = new Map();
const surfaceLoading = ref(false);
const surfaceError = ref(false);
let idle;
let openFrame;
let contentFrame;
let searchTimer;
let searchVersion = 0;
const waiting = ref(false);

const catalogArgs = () => [universeCatalog, flattenBodies(realSolarSystemData), SKY_OBJECTS, [],
  galacticLandmarks, stellarMembers.systems, koreanStellarName];
const EXTRA_EGGS = CODE_EGG_RECORDS;
function useCatalog(built) {
  if (baseCatalog.value || !built) return;
  baseCatalog.value = built;
  // 코드에 든 이스터에그(라이카·Claude·Codex)는 표면 지명 로딩을 기다리지 않고 바로 붙인다
  catalog.value = withCodexPlaces(built, [...loadedSurfaces.values()].flat(), EXTRA_EGGS);
}
// 도감을 바로 열어야 할 때만 동기로 만든다.
function prepareCatalog() {
  if (!baseCatalog.value) useCatalog(createCodex(...catalogArgs()));
}
// 첫 화면 뒤에는 17만 항목을 프레임 사이에 조금씩 만들어, 첫 조작 때 수 초짜리 프리즈가 생기지 않게 한다.
const catalogAbort = new AbortController();
function prepareCatalogInBackground() {
  if (baseCatalog.value) return;
  createCodexInSlices(catalogArgs(), { signal: catalogAbort.signal }).then(useCatalog);
}

const mouseNavigationEvents = ["pointerdown", "mousedown", "pointerup", "mouseup", "auxclick"];
const lastSideButtonEvent = new Map();
onMounted(() => {
  window.addEventListener("atlas:open-codex", openEntry);
  for (const type of mouseNavigationEvents) window.addEventListener(type, mouseNavigation, true);
  window.addEventListener("keydown", browserKeyNavigation, true);
  if (window.requestIdleCallback) idle = window.requestIdleCallback(prepareCatalogInBackground, { timeout: 4000 });
  else idle = setTimeout(prepareCatalogInBackground, 1000);
});
onBeforeUnmount(() => {
  window.removeEventListener("atlas:open-codex", openEntry);
  for (const type of mouseNavigationEvents) window.removeEventListener(type, mouseNavigation, true);
  window.removeEventListener("keydown", browserKeyNavigation, true);
  clearTimeout(closeTimer);
  if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
  else clearTimeout(idle);
  catalogAbort.abort();
  cancelAnimationFrame(openFrame);
  cancelAnimationFrame(contentFrame);
  clearTimeout(searchTimer);
});
const visible = entry => isCodexEntryVisible(entry, objectRecords);
const discoveredEggs = computed(() => {
  const ids = new Set((catalog.value?.eggs ?? [])
    .filter(entry => entry.egg && visible(entry)).map(entry => entry.id));
  // Surface entries load with the Codex, but the badge also appears while it is closed.
  if (!isUndiscoveredSurfaceEgg(lunarMonolith)) ids.add(lunarMonolith.id);
  if (!isUndiscoveredSurfaceEgg(kerbolSystem)) ids.add(kerbolSystem.id);
  if (!isUndiscoveredSurfaceEgg(laikaEgg)) ids.add(laikaEgg.id);
  if (!isUndiscoveredSurfaceEgg(claudeEgg)) ids.add(claudeEgg.id);
  for (const record of CODE_EGG_RECORDS) if (!isUndiscoveredSurfaceEgg(record)) ids.add(record.id);
  return [...ids];
});
const readEggs = shallowRef(new Set());
const seenKey = () => `solarAtlas.codex.seenEggs.${localStorage.getItem("solarAtlas.profile.v1") ?? ""}`;
try { readEggs.value = new Set(JSON.parse(localStorage.getItem(seenKey()) ?? "[]")); } catch {}
const confirmReset = ref(false);
const resettingEggs = ref(false);
const resetEggsError = ref("");
async function resetEggs() {
  confirmReset.value = false;
  const ids = discoveredEggs.value;
  if (category.value !== "eggs" || !ids.length || resettingEggs.value) return;
  resettingEggs.value = true;
  resetEggsError.value = "";
  await resetObjectDiscoveries(ids);
  resettingEggs.value = false;
  if (objectRecordsError.value) {
    resetEggsError.value = "발견 기록을 초기화하지 못했습니다.";
    return;
  }
  readEggs.value = new Set([...readEggs.value].filter(id => !ids.includes(id)));
  try { localStorage.setItem(seenKey(), JSON.stringify([...readEggs.value])); } catch {}
  if (category.value === "eggs") {
    selectedKey.value = null;
    resetPage();
    scrollTop();
  }
}
const news = computed(() => discoveredEggs.value.some(id => !readEggs.value.has(id)));
const categories = computed(() => codexCategories.map(([key, title]) =>
  ({ key, title: key === "eggs" && !discoveredEggs.value.length ? "???" : title })));
const selected = computed(() => {
  const entry = catalog.value?.entries.get(selectedKey.value);
  return entry && visible(entry) ? entry : null;
});
const documentPath = computed(() => {
  const entry = selected.value;
  if (!entry) return [];
  if (entry.egg) return [entry];
  const ancestors = [];
  const seen = new Set([entry.key]);
  const entries = catalog.value.entries;
  for (let parent = entries.get(entry.parentKey); parent && !seen.has(parent.key) && visible(parent);
    parent = entries.get(parent.parentKey)) {
    seen.add(parent.key);
    if (parent.id !== "sol:Sun") ancestors.unshift(parent);
  }
  return [...ancestors, entry];
});
const pathCategory = computed(() => categories.value.find(item => item.key === category.value));
const entryDescription = computed(() => {
  const entry = selected.value;
  if (!entry || entry.egg) return "";
  const { entries, children } = catalog.value;
  return describeCodexEntry(entry, entries.get(entry.parentKey), children.get(entry.key)?.length);
});
const entryNote = computed(() => {
  const note = selected.value?.record.description || selected.value?.record.referenceNote;
  return note && !entryDescription.value.startsWith(note) ? note : "";
});
const articleContent = computed(() => selected.value && codexContent[selected.value.id]);
const article = computed(() => {
  const base = codexArticle(selected.value);
  const content = articleContent.value;
  if (!base || !content?.sections.length) return base;
  return { ...base, ...content, sources: [...(base.sources ?? []), ...(content.sources ?? [])] };
});
const reviewSummary = shallowRef(null);
const articleRelated = computed(() => {
  if (!article.value || !selected.value) return [];
  const children = catalog.value.children.get(selected.value.key) ?? [];
  const related = article.value.related.map(id => catalog.value.entries.get(id)).filter(Boolean);
  const parent = selected.value.category === "solar" && catalog.value.entries.get(selected.value.parentKey);
  const primary = [...new Set([...(parent ? [parent] : []), ...children, ...related])].filter(entry => !entry.egg);
  if (primary.length >= 5 || selected.value.egg) return primary;
  const fallback = [];
  for (const entry of catalog.value.entries.values()) {
    if (entry.key !== selected.value.key && !entry.egg && entry.category === selected.value.category && !primary.includes(entry) && visible(entry)) {
      fallback.push({ ...entry, relation: "같은 분류" });
      if (primary.length + fallback.length >= 5) break;
    }
  }
  return [...primary, ...fallback];
});
const selectedParent = computed(() => {
  const entry = selected.value;
  const parent = catalog.value?.entries.get(entry?.parentKey) ?? (entry?.record.parentId && catalog.value?.entries.get(entry.record.parentId));
  return parent && visible(parent) ? parent : undefined;
});
const selectedSiblings = computed(() => selected.value?.category === "solar" ? catalog.value.children.get(selected.value.parentKey) ?? [] : []);
const planetarySystem = computed(() => {
  if (selected.value?.category !== "stars") return null;
  const entry = catalog.value.entries.get(`host:${selected.value.id}`);
  return entry && visible(entry) ? entry : null;
});
const searching = computed(() => Boolean(normalizeCodexQuery(query.value)));
const rows = computed(() => {
  const index = catalog.value;
  if (!index) return [];
  if (searching.value) {
    const results = searchCodex(index, searchTerm.value, visible);
    const hiddenPlaces = index.eggs.filter(entry => isUndiscoveredSurfaceEgg(entry.record) && !entry.record.hiddenFromSearch
      && surfaceEggMatches(entry.record, searchTerm.value)).map(entry => ({ ...entry, title: "???", path: [] }));
    return [...results, ...hiddenPlaces];
  }
  if (category.value === "eggs") {
    const unique = new Map();
    for (const entry of index.eggs) {
      if (visible(entry)) unique.set(entry.id, entry);
      else if (!unique.has(entry.id)) unique.set(entry.id, { key: entry.id, locked: true });
    }
    return [...unique.values()];
  }
  if (selected.value) return (index.children.get(selected.value.key) ?? []).filter(entry => !entry.egg);
  if (category.value === "favorites") return codexFavoriteRows(index, objectRecords, visible);
  const base = codexCategoryRows(index, category.value);
  if (category.value === "compact" && compactKind.value !== "all") return base.filter(entry => compactSubcategory(entry) === compactKind.value);
  return base;
});
const compactTabs = computed(() => {
  if (category.value !== "compact" || !catalog.value) return [];
  const base = codexCategoryRows(catalog.value, "compact");
  const counts = new Map();
  for (const entry of base) counts.set(compactSubcategory(entry), (counts.get(compactSubcategory(entry)) ?? 0) + 1);
  return compactSubcategories.filter(([key]) => key === "all" || counts.get(key))
    .map(([key, label]) => [key, label, key === "all" ? base.length : counts.get(key)]);
});
const gallery = computed(() => !searching.value && !selected.value);
const virtualRows = computed(() => pageSize.value === 0 && !gallery.value);
const windowStart = computed(() => Math.min(allStart.value, Math.max(0, rows.value.length - windowSize)));
const displayed = computed(() => pageSize.value === 0 ? (virtualRows.value ? rows.value.slice(windowStart.value, windowStart.value + windowSize) : rows.value)
  : rows.value.slice(page.value * pageSize.value, (page.value + 1) * pageSize.value));
const sectionTitle = computed(() => searching.value ? "검색 결과" : categories.value.find(item => item.key === category.value)?.title);

const missingThumbnails = ref({});
// 표면 지명의 천체 묶음 문서: 그 천체의 태양계 항목 사진을 쓴다
const placeGroupImage = computed(() => {
  const entry = selected.value;
  if (!entry?.key?.startsWith("places:") || entry.key === entry.id) return null;
  const body = catalog.value?.entries.get(entry.id);
  return body && body !== entry ? (codexImages[body.id] ?? solarArticleImage(body)) : null;
});
// 미발견 이스터에그 힌트 툴팁: 칸 위쪽에 떠서 자유롭게 놓인다
const hoverHint = ref(null);
const hintEl = ref(null);
// 팝오버 최상위 레이어에 띄워 어떤 요소보다도 위에 보이게 한다
watch(hoverHint, (value) => {
  const el = hintEl.value;
  if (!el?.showPopover) return;
  if (value && !el.matches(":popover-open")) el.showPopover();
  else if (!value && el.matches(":popover-open")) el.hidePopover();
});
function showHint(event, id) {
  const rect = event.currentTarget.getBoundingClientRect();
  // 화면 가장자리에서 잘리지 않게: 가로는 툴팁 반폭(최대 140px)+여백만큼 안쪽으로, 위가 모자라면 칸 아래로
  const half = 152;
  const x = Math.min(Math.max(rect.left + rect.width / 2, half), window.innerWidth - half);
  const below = rect.top < 90;
  hoverHint.value = { text: eggHint(id), x, y: below ? rect.bottom + 8 : rect.top - 8, below };
}
const eggCounter = computed(() => category.value === "eggs" && !searching.value && !selected.value
  ? { found: rows.value.filter(entry => !entry.locked).length, total: rows.value.length } : null);
function thumbnail(entry) {
  if (entry.id === laikaEgg.id) return laikaThumbnail();
  // 표면 지명의 천체 묶음(달·지구·화성…): 그 천체의 태양계 항목 썸네일을 빌려 쓴다
  if (entry.key?.startsWith("places:") && entry.key !== entry.id) {
    const body = catalog.value?.entries.get(entry.id);
    if (body && body !== entry) return thumbnail(body);
  }
  // 별자리: 지상 모드의 별자리 삽화
  if (entry.category === "constellations") {
    const art = constellationArt[entry.record?.name];
    if (art) return assetUrl(`/constellation-art/${art.file}`);
  }
  const image = dimImages.includes(entry.id) ? null : codexImages[entry.id] ?? solarArticleImage(entry); // 거의 검은 관측 사진 대신 그림을 쓴다
  return image && !missingThumbnails.value[entry.id] ? assetUrl(image.path) : null;
}
const facts = computed(() => {
  const record = selected.value?.record;
  if (!record) return [];
  const fields = [
    ["분류", selected.value.type], ["분광형", record.spectralType], ["거리 (pc)", record.distancePc ?? record.distance],
    ["반경", record.radiusEarth == null ? (selected.value.category === "solar" ? valueWithUnit(record.radius, "km") : null) : valueWithUnit(record.radiusEarth, "R⊕")],
    ["질량", valueWithUnit(record.massEarth, "M⊕")], ["공전 주기", valueWithUnit(record.periodDays, "일")],
    ["궤도 장반경", valueWithUnit(record.axisAu, "AU")], ["발견 연도", record.discoveryYear], ["발견 방법", record.discoveryMethod],
    ["적경 (°)", record.raDeg ?? record.ra], ["적위 (°)", record.decDeg ?? record.dec], ["위도 (°)", record.latitude], ["경도 (°)", record.longitude],
  ];
  return fields.filter(([, value]) => (typeof value === "string" && value) || Number.isFinite(value))
    .map(([label, value]) => [label, typeof value === "number" ? new Intl.NumberFormat("ko", { maximumFractionDigits: 3, useGrouping: false }).format(value) : value]);
});
// 첫 화면에 크게 나온 값은 아래 표에서 되풀이하지 않는다
const keyFacts = computed(() => facts.value.filter(([label]) => label !== "분류"));
const links = computed(() => {
  const record = selected.value?.record;
  return record ? [...new Set([record.imageReference, record.structureReference, record.distanceSource]
    .filter(value => typeof value === "string" && /^https:\/\//.test(value)))] : [];
});
const number = new Intl.NumberFormat("ko", { maximumFractionDigits: 5, useGrouping: false });

function valueWithUnit(value, unit) {
  return Number.isFinite(value) ? `${number.format(value)} ${unit}` : null;
}

async function loadPlaces() {
  if (surfaceLoading.value || loadedSurfaces.size === surfacePlaceBodies.length) return;
  surfaceLoading.value = true;
  surfaceError.value = false;
  const bodies = surfacePlaceBodies.filter(body => !loadedSurfaces.has(body));
  const results = await Promise.allSettled(bodies.map(loadSurfacePlaces));
  results.forEach((result, index) => {
    if (result.status === "fulfilled") loadedSurfaces.set(bodies[index], result.value);
    else surfaceError.value = true;
  });
  catalog.value = withCodexPlaces(baseCatalog.value, [...loadedSurfaces.values()].flat(), EXTRA_EGGS);
  surfaceLoading.value = false;
}

function open() {
  if (!dialog.value?.open && !document.querySelector("dialog[open]")) {
    dialog.value.showModal();
    shown.value = true;
    emit("visibility", true);
    searchInput.value?.focus();
    openFrame = requestAnimationFrame(() => {
      contentFrame = requestAnimationFrame(() => {
        if (!dialog.value?.open || closeTimer) return;
        revealed.value = true;
        prepareCatalog();
        void loadPlaces();
        void loadObjectRecords();
      });
    });
  }
}

function openEntry({ detail }) {
  if (!dialog.value || document.querySelector("dialog[open]")) return;
  prepareCatalog();
  // 이스터에그 항목은 entries의 키가 id와 달라 eggs에서 id로 찾는다
  const entry = catalog.value?.entries.get(detail.id) ?? catalog.value?.eggs.find(item => item.id === detail.id);
  open();
  if (entry && visible(entry)) select(entry);
  else if (detail.title) {
    query.value = detail.title;
    onSearch();
  }
}
function close() {
  if (!dialog.value?.open || closeTimer) return;
  revealed.value = false;
  closeTimer = setTimeout(() => {
    closeTimer = undefined;
    dialog.value?.close();
  }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 90 : 200);
}
function afterClose() {
  lastSideButtonEvent.clear();
  confirmReset.value = false;
  if (dialog.value?.open) return;
  shown.value = false;
  emit("visibility", false);
  trigger.value?.focus();
  cancelAnimationFrame(openFrame);
  cancelAnimationFrame(contentFrame);
  if (pageSize.value === 0) {
    allStart.value = 0;
    scrollTop();
  }
  const action = afterClosing;
  afterClosing = undefined;
  // 코덱스 주소에서 닫으면 지금 모드 주소로 돌아간 뒤, 닫으며 하려던 일(우주에서 보기 등)을 한다.
  // Constellation 위에 띄운 코덱스는 닫으면 Constellation이 그대로 남는다(하려던 일이 있으면 그 모드로 나간다).
  if (overPage()) {
    if (action && !action.stayOnPage) void router.replace(modePath()).then(action);
    else void router.replace({ query: withoutCodex() }).then(action);
  } else if (route.meta.codex) {
    if (action) void router.replace(modePath()).then(action);
    else void leaveToMode();
  } else action?.();
}

// 주소 ↔ 코덱스: 열고 고르는 대로 주소를 바꾸고(코덱스 안의 이동은 기록을 쌓지 않는다),
// 주소로 들어오거나 뒤로 가기로 주소가 바뀌면 그 항목을 연다.
// Constellation 같은 페이지 위에서는 페이지 주소에 ?codex=경로 를 붙인다(새로고침해도 페이지와 코덱스가 함께 바로 뜬다).
const overPage = () => Boolean(route.meta.page);
const withoutCodex = () => { const { codex, ...rest } = route.query; return rest; };
const routeCodexPath = () => route.meta.codex ? route.path : route.query.codex != null ? `/codex/${route.query.codex}` : null;
watch([shown, category, selectedKey, catalog], () => {
  if (!shown.value) return;
  const path = codexPath(catalog.value, category.value, selectedKey.value);
  const current = routeCodexPath();
  if (current && decodeURIComponent(current) === decodeURIComponent(path)) return;
  if (overPage()) {
    const next = { query: { ...route.query, codex: decodeURIComponent(path.slice("/codex/".length)) } };
    if (current) router.replace(next); else router.push(next);
  } else if (route.meta.codex) router.replace(path);
  else router.push(path);
});
function openFromRoute() {
  const current = routeCodexPath();
  if (!current) {
    if (shown.value) close();
    return;
  }
  if (shown.value && decodeURIComponent(current) === decodeURIComponent(codexPath(catalog.value, category.value, selectedKey.value))) return;
  if (!dialog.value || (!shown.value && document.querySelector("dialog[open]"))) return;
  prepareCatalog();
  open();
  const { category: target, entry } = resolveCodexPath(catalog.value, current.slice("/codex/".length).split("/").map(decodeURIComponent));
  if (entry && visible(entry)) select(entry);
  else if (target && codexCategories.some(([key]) => key === target)) browse(target);
}
watch(() => route.fullPath, openFromRoute);
onMounted(openFromRoute);
function scrollTop() { if (content.value) content.value.scrollTop = 0; }
function resetPage() {
  page.value = 0;
  allStart.value = 0;
}
function resetSearch() {
  clearTimeout(searchTimer);
  searchVersion++;
  query.value = searchTerm.value = "";
  waiting.value = false;
}
function currentLocation() {
  return { category: category.value, query: query.value, key: selectedKey.value,
    page: page.value, start: allStart.value, scroll: content.value?.scrollTop ?? 0 };
}
function remember(location = currentLocation()) {
  history.push(location);
  if (history.length > 64) history.shift();
  forwardHistory.length = 0;
}
function browse(key) {
  // 이스터에그 칸을 누르면 새 발견 표시를 모두 읽음으로
  if (key === "eggs" && news.value) {
    readEggs.value = new Set([...readEggs.value, ...discoveredEggs.value]);
    try { localStorage.setItem(seenKey(), JSON.stringify([...readEggs.value])); } catch {}
  }
  if (key === category.value && !selectedKey.value && !query.value && page.value === 0) return;
  remember();
  category.value = key;
  compactKind.value = "all";
  resetSearch();
  selectedKey.value = null;
  resetPage();
  scrollTop();
}
/** 고른 썸네일이 상세 화면의 첫 그림 자리로 커지며 이어진다. */
function growThumbnail(source, from) {
  const target = content.value?.querySelector(".hero-media");
  if (!target || !from.width) return;
  const to = target.getBoundingClientRect();
  const size = Math.min(to.width / from.width, to.height / from.height);
  source.style.cssText = `position:fixed;z-index:20;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;margin:0;pointer-events:none;transform-origin:0 0;will-change:transform,opacity`;
  dialog.value.append(source);
  const x = to.left + (to.width - from.width * size) / 2 - from.left, y = to.top + (to.height - from.height * size) / 2 - from.top;
  target.animate([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], { duration: 380 });
  source.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: .6 }, { transform: `translate(${x}px,${y}px) scale(${size})`, opacity: 0 }],
    { duration: 380, easing: "cubic-bezier(.3,0,.2,1)" }).finished.catch(() => {}).then(() => source.remove());
}
async function select(entry, event) {
  // 코덱스 안의 Codex: 이름을 정확히 불러 나타난 ???를 누르면 그 자리에서 발견된다
  if (entry.id === codexEgg.id && isUndiscoveredSurfaceEgg(entry.record)) {
    await discoverSurfaceEgg(codexEgg);
    if (isUndiscoveredSurfaceEgg(codexEgg)) return;
  }
  if (isUndiscoveredSurfaceEgg(entry.record)) {
    if (entry.category === "places") showPlaceInUniverse(entry.record);
    else jumpToUniverse(entry);
    return;
  }
  if (entry.key === selectedKey.value) return;
  const thumb = !reducedMotion() && event?.currentTarget?.querySelector(".codex-thumbnail");
  const thumbBox = thumb && thumb.getBoundingClientRect();
  const thumbCopy = thumb && thumb.cloneNode(true);
  remember();
  if (!entry.egg) noteInterest(entry.id);
  category.value = entry.egg ? "eggs" : entry.category;
  selectedKey.value = entry.key;
  resetSearch();
  resetPage();
  if (entry.egg) {
    readEggs.value = new Set([...readEggs.value, entry.id]);
    try { localStorage.setItem(seenKey(), JSON.stringify([...readEggs.value])); } catch {}
  }
  nextTick(() => {
    scrollTop();
    if (thumbCopy) growThumbnail(thumbCopy, thumbBox);
  });
}
function navigate(from, to) {
  const previous = from.pop();
  if (!previous) return;
  to.push(currentLocation());
  resetSearch();
  category.value = previous.category;
  query.value = searchTerm.value = previous.query;
  selectedKey.value = previous.key;
  page.value = previous.page;
  allStart.value = previous.start;
  nextTick(() => { if (content.value) content.value.scrollTop = previous.scroll; });
}
function back() { navigate(history, forwardHistory); }
function forward() { navigate(forwardHistory, history); }
function navigateSideButton(goBack) {
  if (closeTimer || document.querySelector(".codex-image-dialog[open], .atlas-confirm[open]")) return;
  if (goBack) back();
  else forward();
}
function mouseNavigation(event) {
  // Physical buttons 4 and 5 have zero-based DOM indices 3 and 4.
  if (!dialog.value?.open || (event.button !== 3 && event.button !== 4)) return;
  event.preventDefault();
  const sequence = mouseNavigationEvents.indexOf(event.type);
  const previous = lastSideButtonEvent.get(event.button);
  lastSideButtonEvent.set(event.button, { sequence, time: event.timeStamp });
  // Pointer and compatibility mouse events can report the same gesture.
  if (previous && sequence > previous.sequence &&
      (previous.sequence < 2 || event.timeStamp - previous.time < 100)) return;
  navigateSideButton(event.button === 3);
}
function browserKeyNavigation(event) {
  if (!dialog.value?.open || (event.key !== "BrowserBack" && event.key !== "BrowserForward")) return;
  event.preventDefault();
  if (!event.repeat) navigateSideButton(event.key === "BrowserBack");
}
// 라이카: 코덱스를 연 그대로, 그 위에서 라이카 로딩 연출을 재생한다(끝나면 코덱스 화면 그대로)
function openConstellation(location) {
  afterClosing = Object.assign(() => router.push(location), { stayOnPage: true });
  close();
}
function watchLaika() {
  replayLaika(dialog.value);
}
function showPlaceInUniverse(place) {
  afterClosing = () => {
    showSolar();
    store.universe.focusRequest = { surfacePlace: place, afterModeReturn: true };
  };
  close();
}

const canFocusInUniverse = computed(() => {
  const entry = selected.value;
  if (!entry) return false;
  if (entry.category === "places") return Number.isFinite(entry.record.latitude);
  return universeCatalog.has(entry.id) || galacticLandmarks.some(landmark => landmark.id === entry.id);
});

function focusInUniverse() {
  const entry = selected.value;
  if (!entry || !canFocusInUniverse.value) return;
  if (entry.category === "places") {
    showPlaceInUniverse(entry.record);
    return;
  }
  jumpToUniverse(entry);
}
function jumpToUniverse(entry) {
  afterClosing = () => {
    showSolar();
    store.universe.focusRequest = entry.category === "solar"
      ? { solarBody: entry.record.name, afterModeReturn: true }
      : { id: entry.id, adjustZoom: true, enterSystem: entry.id === kerbolSystem.id, afterModeReturn: true };
  };
  close();
}
// 오디세이 이스터에그: 코덱스를 닫고 오디세이에서 그 신호 근처로 간다
function flyToEgg(id) {
  afterClosing = () => openEggSite(id);
  close();
}
function changePage(delta) {
  playSound("page");
  page.value += delta;
  scrollTop();
}
function onSearch() {
  if (selectedKey.value) remember({ ...currentLocation(), query: "" });
  else forwardHistory.length = 0;
  selectedKey.value = null;
  resetPage();
  scrollTop();
  clearTimeout(searchTimer);
  const version = ++searchVersion;
  waiting.value = true;
  searchTimer = setTimeout(() => {
    if (version !== searchVersion) return;
    searchTerm.value = query.value;
    waiting.value = false;
  }, 120);
}
function scrollList() {
  const box = content.value;
  if (!virtualRows.value || !virtualList.value || rows.value.length <= windowSize) return;
  const offset = box.getBoundingClientRect().top - virtualList.value.getBoundingClientRect().top;
  allStart.value = Math.max(0, Math.floor(offset / rowHeight) - 8);
}
</script>

<template>
  <Teleport to="body">
    <button ref="trigger" class="codex-trigger" type="button" aria-label="천체 도감"
      aria-haspopup="dialog" @click="open">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 6.4C9.7 4.8 6.5 4.4 3 5.2v13.2c3.5-.8 6.7-.4 9 1.2 2.3-1.6 5.5-2 9-1.2V5.2c-3.5-.8-6.7-.4-9 1.2v13.2"/>
        <path d="M7.5 8.3v5m-2.5-2.5h5m4.6 2.1h3.8m-3.8 2.6h3.8"/>
      </svg>
      <span class="atlas-control-label" aria-hidden="true">Codex</span>
      <span v-if="news" class="egg-dot"><span class="codex-sr">새 이스터에그</span></span>
    </button>
    <dialog ref="dialog" class="atlas-codex atlas-modal" :class="{ revealed }" aria-labelledby="codex-title" aria-modal="true"
      @keydown.esc.stop.prevent="close" @cancel.prevent="close" @close="afterClose">
      <div class="codex-shell">
        <header>
          <h2 id="codex-title">Codex</h2>
          <input ref="searchInput" v-model="query" type="search" aria-label="도감 검색"
            placeholder="이름, 별칭, 카탈로그 번호 검색" @input="onSearch">
          <button class="codex-close" type="button" aria-label="도감 닫기" @click="close">×</button>
        </header>
        <nav v-if="documentPath.length" class="codex-path" aria-label="현재 도감 경로">
          <ol>
            <li><button type="button" @click="browse(pathCategory.key)">{{ pathCategory.title }}</button></li>
            <li v-for="entry in documentPath" :key="entry.key">
              <span aria-hidden="true">›</span>
              <button type="button" :aria-current="entry.key === selectedKey ? 'page' : undefined"
                @click="entry.key === selectedKey ? scrollTop() : select(entry)">{{ entry.title }}</button>
            </li>
          </ol>
        </nav>
        <nav class="atlas-modal-nav" aria-label="도감 카테고리">
          <button v-for="item in categories" :key="item.key" type="button" :aria-pressed="!searching && category === item.key"
            @click="browse(item.key)">{{ item.title }}<span v-if="item.key === 'eggs' && news" class="egg-dot nav-dot"><span class="codex-sr">새 이스터에그</span></span></button>
        </nav>
        <section ref="content" class="codex-content" :aria-label="sectionTitle" @scroll.passive="scrollList">
          <template v-if="selected">
            <CodexArticle v-if="article" :entry="selected" :article="article" :related="articleRelated" :parent="selectedParent" :siblings="selectedSiblings" :review-summary="reviewSummary?.target === selected.key ? reviewSummary : null" :can-focus="canFocusInUniverse" @open="select" @focus="focusInUniverse" />
            <CommunityReviews v-if="communityEnabled && article && !selected.egg" :key="selected.key" kind="object" :target="selected.key" @summary="reviewSummary = $event" />
            <CodexScenes v-if="communityEnabled && article && !selected.egg" :key="`scenes-${selected.key}`" :target="selected.id" @navigate="openConstellation" />
            <template v-if="!article">
            <component :is="selected.id === laikaEgg.id ? 'div' : CodexHero" v-bind="selected.id === laikaEgg.id ? { class: 'codex-entry-overview' } : { entry: selected, image: placeGroupImage, children: catalog.children.get(selected.key) }">
              <LaikaAnimation v-if="selected.id === laikaEgg.id" />
              <div class="codex-entry-identity">
                <p v-if="selected.type" class="entry-type">{{ selected.type }}</p>
            <h3>{{ selected.title }}</h3>
            <p v-if="selected.egg && selected.record.originalWork" class="secondary">{{ selected.record.originalWork }}</p>
            <p v-if="selected.title !== selected.record.name" class="secondary">{{ selected.record.name }}</p>
                <dl v-if="facts.length" class="entry-key-facts">
                  <div v-for="[label, value] in keyFacts.slice(0, 4)" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
                </dl>
                <button v-if="canFocusInUniverse" type="button"
                  class="codex-back" @click="focusInUniverse">{{ selected.egg ? "위치로 이동" : "유니버스 모드에서 보기" }} ↗</button>
                <button v-if="selected.egg && !canFocusInUniverse && FLYABLE_EGG_IDS.has(selected.id)" type="button"
                  class="codex-back" @click="flyToEgg(selected.id)">위치로 이동 ↗</button>
                <button v-if="selected.id === laikaEgg.id" type="button" class="codex-back" @click="watchLaika">로딩 화면 보기 ↗</button>
              </div>
            </component>
            <CodexScale v-if="!selected.egg" :entry="selected" :parent="selectedParent" />
            <h4 v-if="entryDescription">관측 기록</h4>
            <p v-if="entryDescription" :class="{ 'egg-description': selected.egg }">{{ entryDescription }}</p>
            <p v-if="entryNote" :class="{ 'egg-description': selected.egg }">{{ entryNote }}</p>
            <dl v-if="keyFacts.length > 4">
              <div v-for="[label, value] in keyFacts.slice(4)" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
            </dl>
            <template v-if="selected.id === kerbolSystem.id">
              <h4>커볼계 천체</h4>
              <ul class="codex-links">
                <li>커볼 · 반경 261,600 km</li>
                <li v-for="body in kerbolSystem.bodies" :key="body.id">
                  {{ body.displayName }} · 반경 {{ body.radiusKm.toLocaleString() }} km · 궤도 장반경 {{ body.axisKm.toLocaleString() }} km
                </li>
              </ul>
              <ul class="codex-links">
                <li><a href="https://github.com/Arrowstar/ksptot/blob/master/bodies.ini" target="_blank" rel="noopener noreferrer">KSPTOT 기본 천체 자료 ↗</a></li>
              </ul>
            </template>
            <ul v-if="articleContent?.references.length" class="codex-links" aria-label="참고 문서">
              <li v-for="reference in articleContent.references" :key="reference.url">
                <a :href="reference.url" target="_blank" rel="noopener noreferrer">나무위키 참고 문서 · {{ reference.label }} ↗</a>
                <span v-if="reference.section"> · {{ reference.section.replaceAll('\\', '') }}</span>
              </li>
            </ul>
            <ul v-if="links.length" class="codex-links">
              <li v-for="(url, i) in links" :key="url"><a :href="url" target="_blank" rel="noopener noreferrer">참고 자료 {{ i + 1 }} ↗</a></li>
            </ul>
            <button v-if="planetarySystem" type="button" class="codex-back" @click="select(planetarySystem)">이 항성계의 외계행성 보기</button>
            <h4 v-if="rows.length && category !== 'eggs'">{{ category === 'clusters' ? '구성원' : category === 'exoplanets' ? '이 항성계의 외계행성' : '하위 항목' }}</h4>
            </template>
          </template>
          <h3 v-else>{{ sectionTitle }}</h3>
          <div v-if="compactTabs.length && !selected && !searching" class="codex-subtabs" role="group" aria-label="특수천체 종류">
            <button v-for="[key, label, count] in compactTabs" :key="key" type="button" :aria-pressed="compactKind === key"
              @click="compactKind = key; resetPage(); scrollTop()">{{ label }} <small>{{ count }}</small></button>
          </div>
          <p v-if="surfaceLoading && (searching || category === 'places')" class="secondary" role="status">표면 지명을 불러오는 중…</p>
          <p v-if="surfaceError && (searching || category === 'places')" class="secondary" role="status">일부 표면 지명을 불러오지 못했습니다.
            <button type="button" @click="loadPlaces">다시 시도</button>
          </p>
          <p v-if="!catalog || waiting" class="secondary" role="status">{{ waiting ? '검색 중…' : '카탈로그를 준비하는 중…' }}</p>
          <template v-else-if="!article && (!selected || category !== 'eggs')">
            <p v-if="!rows.length && !selected && !(category === 'places' && surfaceLoading)" class="secondary" role="status">
              {{ searching ? '검색 결과가 없습니다.' : category === 'eggs' ? '아직 발견한 항목이 없습니다.' : category === 'favorites' ? '아직 즐겨찾기가 없어요. 천체 정보 카드의 ★ 버튼으로 추가할 수 있어요.' : '표시할 항목이 없습니다.' }}
            </p>
            <ul v-if="displayed.length" ref="virtualList" class="codex-list" :class="{ virtual: virtualRows, 'codex-gallery': gallery, 'codex-deep-sky-gallery': gallery && ['clusters', 'nebulae'].includes(category) }"
              :style="virtualRows ? { paddingTop: windowStart * rowHeight + 'px',
                paddingBottom: Math.max(0, rows.length - windowStart - displayed.length) * rowHeight + 'px', '--row-height': rowHeight + 'px' } : null">
              <li v-for="(entry, index) in displayed" :key="entry.key"
                :aria-posinset="virtualRows ? windowStart + index + 1 : undefined"
                :aria-setsize="virtualRows ? rows.length : undefined">
                <button v-if="entry.locked" type="button" aria-disabled="true" class="codex-egg-locked" @mouseenter="showHint($event, entry.key)" @mouseleave="hoverHint = null" @focus="showHint($event, entry.key)" @blur="hoverHint = null" :aria-label="`미발견 이스터에그. 힌트: ${eggHint(entry.key)}`" @click.prevent>
                  <span class="codex-thumbnail codex-egg-placeholder" aria-hidden="true">?</span>
                  <span>???</span>
                  <small>미발견</small>
                </button>
                <button v-else type="button" @click="select(entry, $event)">
                  <span v-if="gallery" class="codex-thumbnail" aria-hidden="true">
                    <img v-if="thumbnail(entry)" :src="thumbnail(entry)" alt="" loading="lazy" decoding="async"
                      @error="missingThumbnails[entry.id] = true">
                    <span v-else class="codex-thumbnail-icon" v-html="codexFallbackIcon(entry, catalog.children.get(entry.key))"></span>
                  </span>
                  <span>{{ entry.title }}<small v-if="(searching || category === 'solar' && !selected) && entry.path.length">{{ entry.path.join(' › ') }}</small></span>
                  <small>{{ entry.type }}<span v-if="category === 'eggs' && !searching && entry.record.originalWork" class="egg-original-work">{{ entry.record.originalWork }}</span><span v-if="catalog.children.has(entry.key) && !entry.egg" aria-hidden="true"> ›</span></small>
                </button>
              </li>
            </ul>
            <div v-if="pageSize > 0 && rows.length > pageSize" class="codex-pages">
              <button type="button" :disabled="page === 0" @click="changePage(-1)">이전</button>
              <span aria-live="polite">{{ page + 1 }} / {{ Math.ceil(rows.length / pageSize) }} · {{ rows.length.toLocaleString() }}개</span>
              <button type="button" :disabled="(page + 1) * pageSize >= rows.length" @click="changePage(1)">다음</button>
            </div>
          </template>
        </section>
        <footer v-if="!article" class="codex-footer">
          <div class="codex-footer-actions">
          <label>표시 개수 <select v-model.number="pageSize" @change="resetPage(); scrollTop()">
            <option v-for="size in pageSizes" :key="size" :value="size">{{ size }}개</option>
            <option :value="0">전부(느림)</option>
          </select></label>
          <button v-if="category === 'eggs' && discoveredEggs.length" type="button"
            :disabled="resettingEggs" @click="confirmReset = true">이스터에그 발견 초기화</button>
          <span v-if="category === 'eggs' && resetEggsError" role="alert">{{ resetEggsError }}</span>
          </div>
          <span v-if="eggCounter" class="codex-egg-counter">발견: {{ eggCounter.found }}/{{ eggCounter.total }}</span>
          <span v-else-if="pageSize === 0 && rows.length">{{ rows.length.toLocaleString() }}개</span>
        </footer>
      </div>
      <div ref="hintEl" popover="manual" class="codex-egg-hint" role="tooltip" :class="{ below: hoverHint?.below }" :style="hoverHint ? { left: `${hoverHint.x}px`, top: `${hoverHint.y}px` } : null">{{ hoverHint?.text }}</div>
      <AtlasConfirmDialog v-if="confirmReset" message="이스터에그 발견 기록을 초기화할까요?"
        confirm-label="초기화" @confirm="resetEggs" @cancel="confirmReset = false" />
    </dialog>
  </Teleport>
</template>

<style scoped>
.codex-trigger {
  position: fixed; z-index: 311;
  right: calc(var(--atlas-controls-right) + var(--atlas-control-step) * (1 + var(--atlas-community-slot)));
  bottom: var(--atlas-controls-bottom);
  display: grid; place-items: center; width: var(--atlas-control-size); height: var(--atlas-control-size);
  padding: 0; border: 1px solid #ffffff38; border-radius: 50%; background: transparent; color: #fff; cursor: pointer;
}
.codex-trigger:is(:hover, :focus-visible) { border-color: #ffffffa6; }
.codex-trigger svg { width: min(34px, 55%); height: auto; }
.egg-dot.nav-dot { top: 50%; right: 12px; transform: translateY(-50%); }
.egg-dot { position: absolute; top: 8%; right: 8%; width: 8px; height: 8px; border-radius: 50%; background: #ff8f36; box-shadow: 0 0 0 2px #151922; pointer-events: none; }
.codex-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.atlas-codex {
  padding: 0; overflow: hidden; border: 1px solid #ffffff2c; border-radius: var(--atlas-radius-l);
  background: linear-gradient(145deg, #202a38f7, #111822fa 55%); backdrop-filter: blur(20px); color: #e7eaf2; box-shadow: 0 20px 85px #000a;
}
.atlas-codex, .atlas-codex::backdrop { opacity: 0; transition: opacity 200ms ease; }
.atlas-codex.revealed, .atlas-codex.revealed::backdrop { opacity: 1; }
.atlas-codex::backdrop { background: #03060bb3; backdrop-filter: blur(6px); }
@media (prefers-reduced-motion: reduce) {
  .atlas-codex, .atlas-codex::backdrop { transition-duration: 90ms; }
}
.codex-shell { --codex-path-row: 34px; display: grid; grid-template: auto minmax(var(--codex-path-row), auto) minmax(0, 1fr) auto / clamp(96px, 24%, 176px) minmax(0, 1fr); height: 100%; }
header { grid-column: 1 / -1; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 16px 20px; }
h2, h3, h4 { margin: 0 0 10px; }
h2 { margin: 0; font-size: 22px; }
p { margin: 8px 0; }
input { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid #ffffff28; border-radius: var(--atlas-radius-s); background: #242b37; color: inherit; font: inherit; }
button { border: 1px solid transparent; border-radius: var(--atlas-radius-s); padding: 6px 9px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
button:not(:disabled):hover { background: #ffffff18; }
.codex-path { grid-area: 2 / 1 / 3 / -1; min-width: 0; padding: 0 7px 8px; }
.codex-path ol { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 6px; margin: 0; padding: 0; list-style: none; }
.codex-path li { display: flex; gap: 6px; align-items: center; min-width: 0; color: #9daabc; }
.codex-path button { padding: 3px 5px; text-align: start; color: #b8d4ff; font-size: 13px; line-height: 18px; overflow-wrap: anywhere; }
.codex-path button[aria-current] { color: #eef1f8; font-weight: 650; }
.codex-close { font-size: 25px; line-height: 1; }
.atlas-modal-nav { grid-area: 3 / 1; display: flex; flex-direction: column; overflow: auto; padding-bottom: 14px; border-inline-end: 1px solid #ffffff19; }
.atlas-modal-nav button { position: relative; flex: none; width: 100%; border-radius: 0; padding: 10px 12px; text-align: start; font-weight: 700; }
.atlas-modal-nav button[aria-pressed="true"], .atlas-modal-nav button[aria-pressed="true"]:not(:disabled):hover { background: #ffb28422; color: #ffd0ad; }
.codex-footer { grid-area: 4 / 1 / 5 / -1; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 14px; border-top: 1px solid #ffffff19; }
.codex-footer { height: 46px; box-sizing: border-box; }
.codex-footer button { padding: 4px 10px; line-height: 1.3; }
.codex-footer-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.egg-description { white-space: pre-line; }
.codex-footer label { display: inline-flex; align-items: center; gap: 7px; }
.codex-footer select { background: #242b37; color: inherit; border: 1px solid #ffffff28; border-radius: var(--atlas-radius-s); padding: 4px 7px; }
.codex-content { grid-area: 3 / 2; min-width: 0; overflow: auto; padding: 12px clamp(10px, 3vw, 24px) 20px; overflow-wrap: anywhere; }
.codex-back { margin: 0 0 10px; border-color: #ffffff26; }
.codex-list { margin: 0; padding: 0; list-style: none; }
.codex-list button { display: flex; justify-content: space-between; align-items: center; gap: 10px; width: 100%; text-align: start; padding: 9px; border-radius: 0; border-bottom-color: #ffffff19; }
.codex-list button > span small { display: block; margin-top: 3px; }
.codex-list button > small { flex: none; max-width: 32%; }
.codex-list.codex-gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 12px; }
.codex-list.codex-deep-sky-gallery { grid-template-columns: repeat(auto-fill, minmax(min(100%, 148px), 1fr)); }
.codex-deep-sky-gallery .codex-thumbnail { background: #03050a; }
.codex-gallery button { height: 100%; display: grid; grid-template-rows: auto auto 1fr; align-items: start; gap: 3px; padding: 7px; border: 0; border-radius: var(--atlas-radius-m); }
.codex-gallery button > small { max-width: none; }
.codex-thumbnail { display: grid; place-items: center; aspect-ratio: 1.28; overflow: hidden; border-radius: var(--atlas-radius-s); background: radial-gradient(ellipse, #34405175, transparent 72%); }
.codex-thumbnail img { width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.codex-thumbnail-icon { display: block; width: 100%; height: 100%; }
.codex-subtabs { display: flex; flex-wrap: wrap; gap: 6px; margin: -4px 0 14px; }
.codex-subtabs button { padding: 5px 11px; border: 1px solid #ffffff22; border-radius: 999px; background: #ffffff0a; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
.codex-subtabs button[aria-pressed="true"] { border-color: #9fc4ff; background: #9fc4ff22; }
.codex-subtabs small { opacity: .6; margin-left: 2px; }
.codex-entry-overview { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: center; gap: 18px; margin: 4px 0 24px; }
.codex-entry-identity h3 { font-size: clamp(24px, 4vw, 40px); }
.codex-egg-placeholder {
  width: 100%;
  justify-self: stretch;
  color: #dbe3f2;
  text-shadow: 0 0 18px #9fb4dd66;
  background: radial-gradient(ellipse at center, #313c55, #171e2e 68%, #111723);
  font-size: 2.75rem;
  font-weight: 700;
  line-height: 1;
}
.codex-gallery .codex-egg-locked { position: relative; width: 100%; grid-template-columns: minmax(0, 1fr); justify-items: stretch; opacity: 1; cursor: help; }
.codex-egg-hint { position: fixed; inset: auto; margin: 0; z-index: 30; width: max-content; max-width: 280px; transform: translate(-50%, -100%); overflow: visible; padding: 8px 11px; border: 1px solid #ffffff24; border-radius: var(--atlas-radius-m); background: var(--atlas-panel); box-shadow: 0 10px 28px #0008; color: #d1d5e0; font-size: 12px; line-height: 1.45; pointer-events: none; }
.codex-egg-hint.below { transform: translate(-50%, 0); }
.egg-original-work { display: block; margin-top: 3px; }
.entry-type { color: #ffc794; font-size: 12px; }
.entry-key-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.entry-key-facts > div { display: block; padding: 7px 0; border-top: 1px solid #ffffff24; }
@media (max-width: 720px) { .codex-entry-overview { grid-template-columns: minmax(0, 1fr); } }
.codex-list.virtual button { box-sizing: border-box; height: var(--row-height); overflow: hidden; }
.codex-list.virtual button > span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.codex-list small, .secondary, dt { color: #b9c2d2; }
.codex-pages { display: flex; align-items: center; justify-content: center; gap: 12px; margin-block-start: 12px; font-size: .88em; }
.codex-pages button { border-color: #ffffff28; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 155px), 1fr)); gap: 8px 16px; }
dt { font-size: .85em; }
dd { margin: 2px 0 0; }
.codex-links { display: flex; flex-wrap: wrap; gap: 12px; padding: 0; list-style: none; }
.codex-links a { color: #b6d3ff; }
:focus-visible { outline: 2px solid #ffad70; outline-offset: -2px; }
@media (max-width: 560px) {
  header { grid-template-columns: minmax(0, 1fr) auto; padding: 10px 12px; gap: 6px; }
  header input { grid-row: 2; grid-column: 1 / -1; }
  .codex-close { grid-row: 1; grid-column: 2; }
  h2 { font-size: 18px; }
  /* 분류를 왼쪽 열 대신 가로로 넘기는 한 줄로 두어 본문이 화면 폭을 다 쓰게 한다 */
  .codex-shell { grid-template: auto minmax(var(--codex-path-row), auto) auto minmax(0, 1fr) auto / minmax(0, 1fr); }
  .atlas-modal-nav { grid-area: 3 / 1; flex-direction: row; padding-bottom: 0; overflow: auto hidden; scrollbar-width: none; border-inline-end: 0; border-bottom: 1px solid #ffffff19; }
  .atlas-modal-nav button { width: auto; padding: 8px 11px; font-size: 13px; white-space: nowrap; }
  .atlas-modal-nav > button + button::before { display: none; }
  .codex-content { grid-area: 4 / 1; }
  .codex-footer { grid-area: 5 / 1; }
  .codex-list small { font-size: 11px; }
}
</style>
