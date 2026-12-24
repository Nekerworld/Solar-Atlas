<script setup>
import { trackDebugRenderer } from "../data/debugMetrics";

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  AmbientLight, BufferGeometry, CircleGeometry, Color, DirectionalLight, Float32BufferAttribute, Group,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshPhongMaterial,
  PerspectiveCamera, Raycaster, Scene, SphereGeometry, TextureLoader,
  Vector2, Vector3, WebGLRenderer,
} from "three";
import { assetUrl } from "../assetUrl";
import { isLowQuality, isSuperLowQuality, renderPixelRatio } from "../data/preferences";
import { resolveTexturePath } from "../scene/textureBitmaps";
import { surfaceObservers } from "../data/surfaceObservers";

const props = defineProps({
  latitude: { type: String, default: "0" },
  longitude: { type: String, default: "0" },
  body: { type: String, default: "earth" },
});
const emit = defineEmits(["select"]);

const stage = ref(null);
const latTrack = ref(null);
const lonTrack = ref(null);

let renderer, scene, camera, earth, pin, pinOutline, pinHalo, pinHit, root, grid;
let frame = 0;
// 온디맨드 렌더링 중복 예약 방지 플래그 (조작이 멈추면 GPU 드로우 0회)
let renderPending = false;
let disposed = false;
let gridFade = 0;
let gridTarget = 0;
let gridHideTimer;
const raycaster = new Raycaster();
const pointer = new Vector2();
const hit = new Vector3();
/** 전체 지구가 한눈에 들어오도록 넉넉히 줌 아웃한 초기 거리 */
const INITIAL_ZOOM = 3.85;
const drag = { mode: null, id: 0, x: 0, y: 0, moved: false };
const sliderDrag = { axis: null, id: 0, x: 0, y: 0, value: 0, perPx: 0 };

const latValue = computed(() => {
  const lat = Number(props.latitude);
  return Number.isFinite(lat) ? Math.max(-90, Math.min(90, lat)) : 0;
});
const lonValue = computed(() => {
  const lon = Number(props.longitude);
  return Number.isFinite(lon) ? Math.max(-180, Math.min(180, lon)) : 0;
});

/** 위도 트랙: 위=N(+90) → 아래=S(-90). 썸은 top % */
const latThumbStyle = computed(() => ({
  top: `${((90 - latValue.value) / 180) * 100}%`,
}));
/** 경도 트랙: 왼=W(-180) → 오른=E(+180). 썸은 left % */
const lonThumbStyle = computed(() => ({
  left: `${((lonValue.value + 180) / 360) * 100}%`,
}));

function wrapLon(lon) {
  let value = ((Number(lon) + 180) % 360 + 360) % 360 - 180;
  if (value === -180) value = 180;
  return value;
}

function parseCoord() {
  return { lat: latValue.value, lon: lonValue.value };
}

function latLonToVector(lat, lon, radius = 1.02) {
  const φ = (90 - lat) * Math.PI / 180;
  const θ = (lon + 180) * Math.PI / 180;
  return new Vector3(
    -radius * Math.sin(φ) * Math.cos(θ),
    radius * Math.cos(φ),
    radius * Math.sin(φ) * Math.sin(θ),
  );
}

function vectorToLatLon(v) {
  const n = v.clone().normalize();
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, n.y))) * 180 / Math.PI;
  let lon = Math.atan2(n.z, -n.x) * 180 / Math.PI - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { latitude: lat.toFixed(4), longitude: lon.toFixed(4) };
}

function emitPoint(lat, lon) {
  emit("select", {
    latitude: Number(lat).toFixed(4),
    longitude: wrapLon(lon).toFixed(4),
  });
}

function updateMarkers() {
  if (!pin || !pinHalo || !pinHit) return;
  const { lat, lon } = parseCoord();
  const p = latLonToVector(lat, lon, 1.012);
  pin.position.copy(p);
  pinOutline.position.copy(p);
  pinOutline.quaternion.copy(root.quaternion).invert().multiply(camera.quaternion);
  pinHalo.position.copy(latLonToVector(lat, lon, 1.008));
  pinHit.position.copy(p);
}

function buildGrid() {
  const positions = [];
  const push = (a, b) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let lon = -180; lon < 180; lon += 10) {
      push(latLonToVector(lat, lon, 1.004), latLonToVector(lat, lon + 10, 1.004));
    }
  }
  for (let lon = -180; lon < 180; lon += 30) {
    for (let lat = -80; lat < 80; lat += 10) {
      push(latLonToVector(lat, lon, 1.004), latLonToVector(lat + 10, lon, 1.004));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  const material = new LineBasicMaterial({
    color: 0xb8c7de, transparent: true, opacity: 0, depthWrite: false,
  });
  grid = new LineSegments(geometry, material);
  grid.renderOrder = 0;
  root.add(grid);
}

function showGrid() {
  gridTarget = 0.55;
  clearTimeout(gridHideTimer);
  requestRender();
}

function hideGridSoon() {
  clearTimeout(gridHideTimer);
  gridHideTimer = setTimeout(() => {
    gridTarget = 0;
    requestRender();
  }, 220);
}

function buildScene(el) {
  const width = el.clientWidth || 480;
  const height = el.clientHeight || 360;
  scene = new Scene();
  scene.background = new Color(0x0b1220);
  camera = new PerspectiveCamera(36, width / height, 0.1, 40);
  camera.position.set(0, 0, INITIAL_ZOOM);
  camera.lookAt(0, 0, 0);

  // low·super-low에서는 MSAA를 끄고 DPR 상한을 renderPixelRatio(2)로 맞춘다.
  renderer = trackDebugRenderer(new WebGLRenderer({ antialias: !isLowQuality(), alpha: false }), "관측지 지구본");
  renderer.setPixelRatio(renderPixelRatio(2));
  renderer.setSize(width, height, false);
  el.appendChild(renderer.domElement);

  root = new Group();
  scene.add(root);
  scene.add(new AmbientLight(0xffffff, 0.55));
  const sun = new DirectionalLight(0xfff2dd, 1.15);
  sun.position.set(4, 2, 3);
  scene.add(sun);

  const body = surfaceObservers.get(props.body);
  earth = new Mesh(
    // super-low에서는 지구본 구 세그먼트를 절반(48×32)으로 줄이고 텍스처도 1K WebP로 대체한다.
    new SphereGeometry(1, isSuperLowQuality() ? 48 : 96, isSuperLowQuality() ? 32 : 64),
    new MeshPhongMaterial({ color: body?.color ?? 0x8899aa, shininess: 8 }),
  );
  root.add(earth);
  if (body?.texture) new TextureLoader().load(assetUrl(resolveTexturePath(body.texture)), (texture) => {
    if (disposed) { texture.dispose(); return; }
    earth.material.map = texture;
    earth.material.color.set(0xffffff);
    earth.material.needsUpdate = true;
    requestRender();
  });

  buildGrid();

  pinHalo = new Mesh(
    new SphereGeometry(0.022, 12, 10),
    new MeshBasicMaterial({ color: 0xff9c55, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  pin = new Mesh(
    new SphereGeometry(0.014, 12, 10),
    new MeshBasicMaterial({ color: 0xff9c55 }),
  );
  pinOutline = new Mesh(
    new CircleGeometry(0.027, 32),
    new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  );
  pinHit = new Mesh(
    new SphereGeometry(0.048, 12, 10),
    new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  pin.renderOrder = 2;
  pinHalo.renderOrder = 1;
  root.add(pinHalo, pinOutline, pin, pinHit);
  updateMarkers();
  faceSelection();
}

function projectPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function hitPin(event) {
  projectPointer(event);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects([pinHit, pin, pinHalo], false)[0] || null;
}

function hitEarth(event) {
  projectPointer(event);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObject(earth, false)[0] || null;
}

function placeFromPointer(event) {
  const target = hitEarth(event);
  if (!target) return null;
  hit.copy(target.point);
  root.worldToLocal(hit);
  const coords = vectorToLatLon(hit);
  const lat = Number(coords.latitude);
  const lon = Number(coords.longitude);
  emitPoint(lat, lon);
  return { lat, lon };
}

/**
 * 선택 관측점이 화면 중앙에 오도록 맞춘다.
 * - Y: 해당 경도의 자오선이 카메라를 향하게(적도 벡터로 계산 — 극에서는 xz가 0이라 핀 좌표 atan2는 불안정)
 * - X: 위도를 화면 중앙 높이로
 * 공전 드래그(moved) 중에는 사용자가 돌린 각을 유지한다.
 */
function faceSelection(lat = latValue.value, lon = lonValue.value) {
  if (!root) return;
  if (drag.mode === "orbit" && drag.moved) return;
  const meridian = latLonToVector(0, lon, 1);
  // XYZ applies Y first. Bring the meridian onto +Z, then rotate its latitude to the equator.
  root.rotation.y = Math.atan2(-meridian.x, meridian.z);
  root.rotation.x = lat * Math.PI / 180;
  root.rotation.z = 0;
}

function centerOnSelection() {
  if (!root) return;
  faceSelection();
  showGrid();
  hideGridSoon();
  requestRender();
}

defineExpose({ centerOnSelection });

function onPointerDown(event) {
  if (event.button !== 0) return;
  drag.id = event.pointerId;
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.moved = false;
  if (hitPin(event)) {
    drag.mode = "pin";
    showGrid();
  } else {
    drag.mode = "orbit";
  }
  renderer.domElement.style.cursor = "grabbing";
  renderer.domElement.setPointerCapture(event.pointerId);
  requestRender();
}

function onPointerMove(event) {
  if (!drag.mode || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;

  if (drag.mode === "orbit") {
    // 남북극 축(Y)만 돌린다. 위도 중앙 맞춤용 X는 유지.
    root.rotation.y += dx * 0.005;
    root.rotation.z = 0;
    drag.x = event.clientX;
    drag.y = event.clientY;
    requestRender();
    return;
  }

  if (drag.mode === "pin") {
    const placed = placeFromPointer(event);
    if (placed) faceSelection(placed.lat, placed.lon);
    requestRender();
  }
}

function onPointerUp(event) {
  if (!drag.mode || (event.pointerId != null && event.pointerId !== drag.id)) return;
  const mode = drag.mode;
  const clicked = mode === "orbit" && !drag.moved;
  // faceSelection이 orbit+moved만 건너뛰므로, 클릭 배치 전에 모드를 먼저 푼다.
  drag.mode = null;
  if (clicked) {
    const placed = placeFromPointer(event);
    if (placed) faceSelection(placed.lat, placed.lon);
  } else if (mode === "pin") {
    faceSelection(latValue.value, lonValue.value);
    hideGridSoon();
  }
  if (renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
  renderer.domElement.style.cursor = "grab";
  requestRender();
}

function onWheel(event) {
  event.preventDefault();
  camera.position.z = Math.max(2.2, Math.min(4.8, camera.position.z + event.deltaY * 0.0025));
  requestRender();
}

function latFromClientY(clientY) {
  const rect = latTrack.value.getBoundingClientRect();
  const height = Math.max(1, rect.height);
  const fraction = Math.min(1, Math.max(0, (clientY - rect.top) / height));
  return 90 - fraction * 180;
}

function startLatDrag(event) {
  if (event.button !== 0 || !latTrack.value) return;
  event.preventDefault();
  const lat = latFromClientY(event.clientY);
  showGrid();
  emitPoint(lat, lonValue.value);
  faceSelection(lat, lonValue.value);
  sliderDrag.axis = "lat";
  sliderDrag.id = event.pointerId;
  sliderDrag.y = event.clientY;
  sliderDrag.value = lat;
  sliderDrag.perPx = -180 / Math.max(1, latTrack.value.getBoundingClientRect().height);
  latTrack.value.setPointerCapture(event.pointerId);
  requestRender();
}

function startLonDrag(event) {
  if (event.button !== 0 || !lonTrack.value) return;
  event.preventDefault();
  // 클릭한 지점으로 점프하지 않고, 드래그로만 연속 wrap(타임라인과 동일).
  showGrid();
  faceSelection(latValue.value, lonValue.value);
  sliderDrag.axis = "lon";
  sliderDrag.id = event.pointerId;
  sliderDrag.x = event.clientX;
  sliderDrag.value = lonValue.value;
  sliderDrag.perPx = 360 / Math.max(1, lonTrack.value.getBoundingClientRect().width);
  lonTrack.value.setPointerCapture(event.pointerId);
  requestRender();
}

function moveSliderDrag(event) {
  if (!sliderDrag.axis || sliderDrag.id !== event.pointerId) return;
  if (sliderDrag.axis === "lat") {
    const dy = event.clientY - sliderDrag.y;
    sliderDrag.y = event.clientY;
    sliderDrag.value = Math.max(-90, Math.min(90, sliderDrag.value + dy * sliderDrag.perPx));
    emitPoint(sliderDrag.value, lonValue.value);
    faceSelection(sliderDrag.value, lonValue.value);
    requestRender();
    return;
  }
  const dx = event.clientX - sliderDrag.x;
  sliderDrag.x = event.clientX;
  sliderDrag.value = wrapLon(sliderDrag.value + dx * sliderDrag.perPx);
  emitPoint(latValue.value, sliderDrag.value);
  faceSelection(latValue.value, sliderDrag.value);
  requestRender();
}

function endSliderDrag(event) {
  if (!sliderDrag.axis || (event.pointerId != null && event.pointerId !== sliderDrag.id)) return;
  const track = sliderDrag.axis === "lat" ? latTrack.value : lonTrack.value;
  if (track?.hasPointerCapture(sliderDrag.id)) track.releasePointerCapture(sliderDrag.id);
  sliderDrag.axis = null;
  faceSelection(latValue.value, lonValue.value);
  hideGridSoon();
  requestRender();
}

function resize() {
  if (!stage.value || !renderer) return;
  const width = stage.value.clientWidth;
  const height = stage.value.clientHeight;
  if (!width || !height) return;
  renderer.setPixelRatio(renderPixelRatio(2));
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  requestRender();
}

// 정지 상태의 무한 60FPS 루프 대신, 드래그·슬라이더·리사이즈·격자 페이드 중에만 1프레임씩 예약한다.
function requestRender() {
  if (disposed || renderPending || !renderer) return;
  renderPending = true;
  frame = requestAnimationFrame(draw);
}

function draw() {
  renderPending = false;
  frame = 0;
  if (disposed || !renderer) return;
  updateMarkers();
  if (grid?.material) {
    gridFade += (gridTarget - gridFade) * 0.18;
    if (Math.abs(gridFade - gridTarget) < 0.005) gridFade = gridTarget;
    grid.material.opacity = gridFade;
    grid.visible = gridFade > 0.01;
  }
  renderer.render(scene, camera);
  // 격자 페이드나 드래그가 진행 중일 때만 다음 프레임을 이어서 그린다.
  if (Math.abs(gridFade - gridTarget) > 0.005 || drag.mode !== null) {
    requestRender();
  }
}

onMounted(() => {
  buildScene(stage.value);
  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("resize", resize);
  // 레이아웃(경도 바 제외 스테이지)이 잡힌 뒤 크기를 맞춘다.
  requestAnimationFrame(() => {
    resize();
    faceSelection();
    requestRender();
  });
});

onBeforeUnmount(() => {
  disposed = true;
  cancelAnimationFrame(frame);
  clearTimeout(gridHideTimer);
  window.removeEventListener("resize", resize);
  if (renderer) {
    const canvas = renderer.domElement;
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    canvas.removeEventListener("wheel", onWheel);
    earth.material.map?.dispose();
    root.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    renderer.dispose();
    // 모달을 닫을 때 WebGL 컨텍스트를 즉시 반환해 VRAM 점유를 해제한다.
    renderer.forceContextLoss?.();
    canvas.remove();
  }
});

watch(() => [props.latitude, props.longitude], () => {
  updateMarkers();
  // 공전 드래그 중이 아니면 선택점을 화면 중앙으로 유지한다.
  if (!(drag.mode === "orbit" && drag.moved)) {
    faceSelection(latValue.value, lonValue.value);
  }
  requestRender();
});
</script>

<template>
  <figure class="observation-globe">
    <div class="globe-shell" role="img"
      aria-label="3D 관측 천체. 주황 점이 관측점입니다. 점을 끌어 옮기고, 다른 곳을 끌어 남북극 축으로 돌립니다. 오른쪽은 위도, 아래는 경도입니다.">
      <div ref="stage" class="globe-stage"></div>

      <aside class="gizmo lat" aria-label="위도">
        <header>
          <span>위도</span>
          <strong>{{ latValue.toFixed(2) }}°</strong>
        </header>
        <div class="lat-body">
          <div class="poles" aria-hidden="true"><span>N</span><span>S</span></div>
          <div ref="latTrack" class="track"
            @pointerdown="startLatDrag" @pointermove="moveSliderDrag"
            @pointerup="endSliderDrag" @pointercancel="endSliderDrag">
            <i class="thumb" :style="latThumbStyle" aria-hidden="true"></i>
          </div>
        </div>
      </aside>

      <aside class="gizmo lon" aria-label="경도">
        <div class="lon-grid">
          <span class="lon-title">경도</span>
          <div class="lon-ends" aria-hidden="true"><span>W</span><span>E</span></div>
          <strong class="lon-value">{{ lonValue.toFixed(2) }}°</strong>
          <div ref="lonTrack" class="track"
            @pointerdown="startLonDrag" @pointermove="moveSliderDrag"
            @pointerup="endSliderDrag" @pointercancel="endSliderDrag">
            <i class="thumb" :style="lonThumbStyle" aria-hidden="true"></i>
          </div>
        </div>
      </aside>
    </div>
  </figure>
</template>

<style scoped>
.observation-globe { margin: 0; min-width: 0; min-height: 0; height: 100%; }
.globe-shell {
  --lon-bar: 64px;
  --lat-bar: 78px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--lat-bar);
  grid-template-rows: minmax(0, 1fr) var(--lon-bar);
  grid-template-areas:
    "stage lat"
    "lon lat";
  height: 100%; min-height: 220px;
  border: 1px solid #ffffff30; border-radius: var(--atlas-radius-m); overflow: hidden; background: #0b1220;
}
.globe-stage {
  grid-area: stage; position: relative; min-width: 0; min-height: 0;
}
.globe-stage :deep(canvas) {
  display: block; width: 100% !important; height: 100% !important; cursor: grab; touch-action: none;
}

.gizmo {
  z-index: 2; box-sizing: border-box;
  border: 1px solid #ffffff28; background: #0f141fd9; color: #d7deea;
  backdrop-filter: blur(6px); pointer-events: auto;
}
.gizmo span { font-size: 11px; color: #b9c2d2; }
.gizmo strong { color: #ffc38f; font-variant-numeric: tabular-nums; font-size: 13px; }
.gizmo .track {
  position: relative; border-radius: 999px; touch-action: none; cursor: grab; background: #1c2433;
}
.gizmo .track:active { cursor: grabbing; }
.gizmo .thumb {
  position: absolute; box-sizing: border-box; width: var(--thumb-size); height: var(--thumb-size); border-radius: 50%;
  background: #fff; border: 2px solid #edf2ff; box-shadow: 0 0 0 1px #0b122088, 0 1px 4px #0008;
  pointer-events: none;
}

.gizmo.lat {
  grid-area: lat; display: grid; grid-template-rows: auto minmax(0, 1fr);
  gap: 8px; padding: 10px 8px 12px; border-left: 1px solid #ffffff22; border-radius: 0;
}
.gizmo.lat header { display: grid; gap: 2px; justify-items: center; text-align: center; }
.lat-body {
  display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px;
  align-items: stretch; min-height: 0;
}
.lat-body .poles {
  display: flex; flex-direction: column; justify-content: space-between;
  align-items: center; padding-block: 2px; font-size: 10px; color: #9aa3b5;
}
.gizmo.lat .track {
  --thumb-size: 16.8px;
  width: 14px; height: 100%; min-height: 72px; justify-self: center;
  background: linear-gradient(#7ec8ff, #ff9c55);
}
.gizmo.lat .thumb {
  left: 50%; transform: translate(-50%, -50%);
}

.gizmo.lon {
  grid-area: lon; display: grid; align-items: center;
  padding: 8px 12px; border-top: 1px solid #ffffff22; border-radius: 0;
}
.lon-grid {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: auto auto;
  column-gap: 12px; row-gap: 4px; align-items: center;
}
.lon-title { grid-column: 1; grid-row: 1; }
.lon-value { grid-column: 1; grid-row: 2; justify-self: start; }
.lon-ends {
  grid-column: 2; grid-row: 1; display: flex; justify-content: space-between;
  font-size: 10px; color: #9aa3b5; padding-inline: 2px;
}
.gizmo.lon .track {
  --thumb-size: 14.4px;
  grid-column: 2; grid-row: 2; width: 100%; height: 12px;
  background: linear-gradient(90deg, #ff9c55, #7ec8ff);
}
.gizmo.lon .thumb {
  top: 50%; transform: translate(-50%, -50%);
}

@media (max-width: 700px) {
  .globe-shell { --lon-bar: 58px; --lat-bar: 70px; }
}
</style>
