<script setup>
import { viewMode } from "../data/viewMode";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps({
  site: { type: Object, required: true },
  route: Object,
  // 지도 위 양옆을 가린 패널의 폭(px)을 돌려준다
  inset: { type: Function, default: () => ({ left: 0, right: 0 }) },
});
const emit = defineEmits(["pick", "place", "address"]);
const canvas = ref(null);
const feedback = ref(null);
defineExpose({
  revealMap() { canvas.value?.scrollIntoView({ block: "start" }); },
  focusSearch() {
    if (searchStatus.value === "ready") searchHost.value?.firstElementChild?.focus();
    else feedback.value?.querySelector("input")?.focus();
  },
});
const searchHost = ref(null);
const searchStatus = ref("loading");
let searchEvents;
let selection = 0;
let geocoder;
async function resolveAddress(point, request) {
  try {
    if (!geocoder) {
      const { Geocoder } = await google.maps.importLibrary("geocoding");
      if (disposed || request !== selection) return;
      geocoder = new Geocoder();
    }
    const { results } = await geocoder.geocode({ location: point });
    const address = results[0]?.formatted_address;
    if (!disposed && request === selection && address) emit("address", { ...point, address });
  } catch {
    // Keep the selected coordinates when Google cannot resolve an address.
  }
}

async function mountSearch() {
  try {
    const { PlaceAutocompleteElement } = await google.maps.importLibrary("places");
    if (disposed || status.value !== "ready") return;
    const widget = new PlaceAutocompleteElement();
    widget.setAttribute("placeholder", "Google 지도 검색");
    Object.assign(widget.style, {
      width: "100%",
      colorScheme: "only dark",
      color: "#e7e9f0",
      backgroundColor: "#18222eea",
      border: "1px solid transparent",
      borderRadius: "999px",
      boxShadow: "0 2px 8px #0003",
    });
    searchEvents = new AbortController();
    const options = { signal: searchEvents.signal };
    widget.addEventListener("gmp-error", () => { searchStatus.value = "unavailable"; }, options);
    widget.addEventListener("gmp-select", async ({ placePrediction }) => {
      const request = ++selection;
      try {
        const place = placePrediction.toPlace();
        await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] });
        if (disposed || request !== selection || searchStatus.value !== "ready") return;
        if (!place.location) throw new Error("Missing location");
        const { lat, lng } = place.location.toJSON();
        emit("place", { name: place.displayName || place.formattedAddress || "Google 지도 검색 지점", address: place.formattedAddress, latitude: lat, longitude: lng });
        map.setZoom(16);
      } catch {
        if (!disposed && request === selection) searchStatus.value = "unavailable";
      }
    }, options);
    searchHost.value.append(widget);
    searchStatus.value = "ready";
  } catch {
    if (!disposed) searchStatus.value = "unavailable";
  }
}
const status = ref("loading");
let map;
let marker;
let destinationMarker;
let polyline;
let decodePath;
let boundsForRoute;

function syncRoute() {
  if (!map) return;
  const route = props.route;
  const destination = route?.candidate?.site;
  const origin = route?.origin;
  marker.position = origin ? { lat: origin.latitude, lng: origin.longitude } : position();
  marker.title = origin ? "내 현재 위치" : "선택한 관측지";
  destinationMarker.position = destination ? { lat: destination.latitude, lng: destination.longitude } : null;
  destinationMarker.title = destination ? (origin ? "관측지 · " : "추천 관측지 · ") + destination.name : "추천 관측지";
  destinationMarker.content.textContent = destination?.name ?? "";
  let path = [];
  if (route?.encoded_polyline) {
    try { path = decodePath(route.encoded_polyline); }
    catch { /* The pins and recommendation are still usable without the geometry. */ }
  }
  polyline.setPath(path);
  if (destination && marker.position) {
    const bounds = boundsForRoute();
    for (const point of [marker.position, destinationMarker.position, ...path]) bounds.extend(point);
    const { left, right } = props.inset();
    map.fitBounds(bounds, { top: 140, right: right + 35, bottom: 70, left: left + 35 });
  }
}
watch(() => props.route, syncRoute);
const KOREA = { lat: 36.5, lng: 127.8 };
let clickListener;
let disposed = false;

function position() {
  const { latitude: lat, longitude: lng } = props.site;
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
    ? { lat, lng } : null;
}

watch(() => [props.site.latitude, props.site.longitude], () => {
  if (!map) return;
  const point = position();
  if (props.route?.origin) return;
  marker.position = point;
  if (point) {
    map.panTo(clearCenter(point));
  }
});

/** 이 지점이 대화 패널과 결과 칸 사이 한가운데에 오게 하는 지도 중심. */
function clearCenter(point, zoom = map.getZoom()) {
  const { left, right } = props.inset();
  const shift = (left - right) / 2;
  const projection = map.getProjection();
  if (!shift || !projection) return point;
  const world = projection.fromLatLngToPoint(point);
  world.x -= shift / 2 ** zoom;
  return projection.fromPointToLatLng(world);
}

function showUnavailable() {
  status.value = "unavailable";
  clickListener?.remove();
}

const mapMovement = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };

function moveMapWithKeyboard(event) {
  if (viewMode.value !== "planner" || status.value !== "ready" || event.defaultPrevented ||
      event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
      document.querySelector("dialog[open]")) return;
  const direction = mapMovement[event.code];
  if (!direction || event.composedPath().some(element => element instanceof HTMLElement &&
      (element.isContentEditable || element.matches("input, textarea, select, [role=textbox], gmp-place-autocomplete")))) return;
  event.preventDefault();
  const step = event.repeat ? 24 : 64;
  map.panBy(direction[0] * step, direction[1] * step);
}

onMounted(async () => {
  window.addEventListener("keydown", moveMapWithKeyboard);
  window.addEventListener("atlas-planner-maps-unavailable", showUnavailable);
  try {
    const { Map, AdvancedMarkerElement, Polyline, PinElement, LatLngBounds, encoding } = await loadPlannerMaps();
    if (disposed) return;
    const point = position();
    map = new Map(canvas.value, {
      center: point ?? KOREA, zoom: point ? 13 : 7,
      mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
      colorScheme: "DARK", backgroundColor: "#101923",
      gestureHandling: "greedy", clickableIcons: false, disableDefaultUI: true, zoomControl: true,
      keyboardShortcuts: true,
    });
    marker = new AdvancedMarkerElement({ map, position: point, title: "선택한 관측지" });
    const destinationLabel = document.createElement("span");
    destinationLabel.className = "atlas-map-destination";
    destinationMarker = new AdvancedMarkerElement({ map, content: destinationLabel });
    marker.content = new PinElement({ background: "#f05259", borderColor: "#a92b39", glyphColor: "#fff1f0" }).element;
    polyline = new Polyline({ map, strokeColor: "#ffa36b", strokeWeight: 5, strokeOpacity: 0.95, clickable: false });
    decodePath = encoding.decodePath;
    boundsForRoute = () => new LatLngBounds();
    syncRoute();
    // 투영은 지도가 처음 그려진 뒤에 생겨서, 그때 한 번 가운데를 맞춘다.
    google.maps.event.addListenerOnce(map, "projection_changed", () => {
      const start = position() ?? KOREA;
      if (!disposed && !props.route?.origin) map.setCenter(clearCenter(start));
    });
    clickListener = map.addListener("click", ({ latLng }) => {
      if (latLng) {
        const request = ++selection;
        const point = latLng.toJSON();
        emit("pick", point);
        void resolveAddress(point, request);
      }
    });
    status.value = "ready";
    void mountSearch();
  } catch {
    if (!disposed) status.value = "unavailable";
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", moveMapWithKeyboard);
  disposed = true;
  searchEvents?.abort();
  window.removeEventListener("atlas-planner-maps-unavailable", showUnavailable);
  clickListener?.remove();
  if (marker) marker.map = null;
  if (destinationMarker) destinationMarker.map = null;
  polyline?.setMap(null);
});
</script>

<script>
import { apiKeys } from "../data/preferences";
let mapsReady;
let authorizationFailed = false;
function loadPlannerMaps() {
  if (authorizationFailed) return Promise.reject(new Error("Maps JavaScript API authorization failed"));
  const key = (apiKeys.mapsJs || import.meta.env.VITE_GOOGLE_MAPS_JS_KEY || "").trim();
  if (!key) return Promise.reject(new Error("Maps JavaScript API key missing"));
  if (!mapsReady) {
    mapsReady = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const previousFailure = window.gm_authFailure;
      const callback = "atlasPlannerMapsReady";
      function fail() {
        clearTimeout(timeout);
        delete window[callback];
        window.gm_authFailure = previousFailure;
        script.remove();
        reject(new Error("Maps JavaScript API unavailable"));
      }
      const timeout = setTimeout(fail, 15000);
      window.gm_authFailure = () => {
        authorizationFailed = true;
        fail();
        window.dispatchEvent(new Event("atlas-planner-maps-unavailable"));
        previousFailure?.();
      };
      window[callback] = async () => {
        try {
          const [{ Map, Polyline }, { AdvancedMarkerElement, PinElement }, { LatLngBounds }, { encoding }] = await Promise.all([
            google.maps.importLibrary("maps"), google.maps.importLibrary("marker"),
            google.maps.importLibrary("core"), google.maps.importLibrary("geometry"),
          ]);
          clearTimeout(timeout);
          delete window[callback];
          resolve({ Map, Polyline, AdvancedMarkerElement, PinElement, LatLngBounds, encoding });
        } catch { fail(); }
      };
      script.onerror = fail;
      script.async = true;
      script.referrerPolicy = "strict-origin-when-cross-origin";
      script.src = "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({
        key, callback, loading: "async", language: "ko", region: "KR",
      });
      document.head.append(script);
    });
  }
  return mapsReady;
}
</script>

<template>
  <div class="site-map">
    <div class="map-frame">
      <div v-show="status !== 'unavailable'" ref="canvas" class="map-canvas" aria-label="Google 관측지 지도"></div>
      <div v-show="status === 'ready' && searchStatus === 'ready'" ref="searchHost" class="map-search"></div>
    </div>
    <div ref="feedback" class="map-search-feedback">
      <p v-if="status === 'loading'" role="status">지도를 불러오는 중입니다.</p>
      <p v-else-if="status === 'unavailable'" role="status">지도를 불러올 수 없습니다. 장소 검색은 사용할 수 있습니다.</p>
      <slot v-if="status === 'unavailable' || searchStatus === 'unavailable'" name="fallback" />
      <slot />
    </div>
  </div>
</template>

<style scoped>
.site-map, .map-frame, .map-canvas { position: absolute; inset: 0; }
.site-map { background: #101923; }
.map-search, .map-search-feedback { position: absolute; z-index: 1; left: 50%; transform: translateX(-50%); width: min(390px, calc(100% - 28px)); }
.map-search { top: 10px; }
.map-search-feedback { top: 65px; pointer-events: none; }
.map-search-feedback :deep(*) { pointer-events: auto; }
.site-map p { font-size: 12px; color: #cbd7e6; margin: 7px 0; text-align: center; }
.site-map :deep(.atlas-map-destination) {
  display: inline-flex; align-items: center; gap: 8px; padding: 6px 9px; border: 1px solid #ff858b80;
  border-radius: var(--atlas-radius-s); background: #141f2dee; color: #fff; font-size: 12px; white-space: nowrap;
}
.site-map :deep(.atlas-map-destination)::before {
  content: ""; width: 9px; height: 9px; border: 1px solid #ffc5ca; border-radius: 50%; background: #f05259;
}
</style>
