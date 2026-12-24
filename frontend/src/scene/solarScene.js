import { trackDebugRenderer } from "../data/debugMetrics";
import { isUniverseObjectVisible } from "../data/universeVisibility";
import { isLowQuality, isSuperLowQuality, preferences, renderPixelRatio, textureMaxWidth } from "../data/preferences";
import { fillTexture } from "./textureBitmaps";
import { NearbyLayer } from "./nearbyLayer";
import { BlackHoleLens, blackHoleRadius } from "./blackHoleLens";
import { screenRadius } from "./arrivalView";
import { setBlackHoleNear } from "../data/universeSounds";
import { KERBOL_ID } from "../data/kerbolSystem";
import { resolveDoubleClusterSelection } from "./galacticLandmarks";
import { loadAtlasCatalog } from "../api/atlas";
import { syncSkyUniverseObjects } from "../data/skyCatalog";
import { addExtendedCatalog, clusterById, exoplanetById, KM_PER_PC, NEARBY_SPACE_ID, SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import { assetUrl } from "../assetUrl";
import { universeNavigationLocked } from "../data/viewMode";
import { declutterLabels } from "./labelDeclutter";
import { FLIGHT_MOVES, placeDescent, placeMove } from "./universeFlight";
import { canExploreStellarSystem, STELLAR_ENTRY_PC, StellarSystemLayer } from "./stellarSystemLayer";
import { playSpaceZoom, reducedMotion } from "./viewTransitions";
import { interstellarZoomPosition, zoomDistance } from "./zoomScale";
import { syncBackgroundCamera } from "./backgroundCamera";
import { createDeepFieldSky } from "./deepFieldSky";
import { COSMIC_ENTRY_MPC, CosmicLayer } from "./cosmicLayer";
import { claudeEgg, claudeEggScreen, discoverSurfaceEgg, hitsClaudeEgg, isUndiscoveredSurfaceEgg } from "../data/easterEggs";
import { createStellarCaption, setStellarCaption } from "./stellarCaption";
import { createGalacticClouds, makeStarTexture } from "./milkyWay";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BackSide,
  Clock,
  CubeCamera,
  HalfFloatType,
  LoadingManager,
  LinearEncoding,
  RepeatWrapping,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  sRGBEncoding,
  TextureLoader,
  Vector2,
  WebGLCubeRenderTarget,
  WebGLRenderer,
} from "three";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import {
  EffectComposer,
  EffectPass,
  GodRaysEffect,
  RenderPass,
} from "postprocessing";
import Stats from "stats.js";
import { setUniverseObjectVisibility, solarSystemData, store, universeCatalog } from "../data/store";
import { focusBody } from "../data/store";
import { AstronomicalBody } from "./astronomicalBody";
import { loadSpacecraftTemplates, disposeSpacecraftTemplates,
  createSpacecraftEnvironment, applySpacecraftEnvironment } from "./spacecraftModel";
// Keep the parsec-scale sky inside both solar camera clipping ranges.
const SOLAR_SKY_UNITS_PER_PC = 100;
const SOLAR_FOCUS_MIN_SECONDS = 0.5;
const SOLAR_FOCUS_MAX_SECONDS = 3;

const solarOrbitStep = speed => Math.exp(speed * 20) * 0.00001;

// Convert the Solar System's angular step to simulated seconds per real second.
// Ease into a ceiling so Jool's orbit remains readable at the highest setting.
export function kerbolTimeRate(speed) {
  if (speed <= 0) return 0;
  const rate = solarOrbitStep(speed) * 60 * 86400 / (2 * Math.PI);
  return rate / (1 + rate / 25_000_000);
}

export class SolarScene {
  host;
  labels;
  onLoaded;
  onCalloutPosition;
  calloutBodyName;
  calloutMesh;
  calloutPoint = new THREE.Vector3();
  scene = new Scene();
  backgroundScene = new Scene();
  backgroundCamera = new PerspectiveCamera();
  solarGalaxy = new THREE.Group();
  solarGalaxyTexture;
  // Drei's explicit PerspectiveCamera uses Three's 50-degree default.
  camera = new PerspectiveCamera(50, 1, 50, 15000000);
  renderer;
  controls;
  clock = new Clock();
  textures = new Map();
  modelTemplates = new Map();
  spacecraftEnvironment;
  ambient = new AmbientLight(0xffffff, 0.02);
  raycaster = new Raycaster();
  pointer = new Vector2();
  stats = new Stats();
  root;
  composer;
  environment;
  solarSkyEnvironment;
  disposed = false;
  renderPaused = false;
  codexCoversScene = false;
  rollKeys = new Set();
  frame = 0;
  lastDraw = -Infinity;
  width = 1;
  height = 1;
  pointerDown = new Vector2();
  observer;
  constructor(host, labels, onLoaded, onCalloutPosition) {
    this.host = host;
    this.labels = labels;
    this.onLoaded = onLoaded;
    this.onCalloutPosition = onCalloutPosition;
    // Match Fiber 8's defaults and the original locked Three.js version.
    THREE.ColorManagement.legacyMode = false;
    this.renderer = new WebGLRenderer({
      // 초저사양에서는 WebGL MSAA 안티앨리어싱을 꺼 GPU 채우기 부하와 VRAM을 절약한다.
      antialias: !isSuperLowQuality(),
      logarithmicDepthBuffer: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    trackDebugRenderer(this.renderer, "유니버스");
    this.renderer.outputEncoding = sRGBEncoding;
    this.renderer.setPixelRatio(renderPixelRatio());
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = false;
    this.camera.position.set(3, 1, 3);
    this.host.prepend(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.addEventListener("start", () => { this.solarZoomDestination = null; }); // 직접 끌면 버튼 줌을 멈춘다
    this.scene.add(this.ambient);
    this.stats.showPanel(0);
    this.stats.dom.dataset.testid = "debug-stats";
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.renderer.domElement.addEventListener(
      "pointerdown",
      this.onPointerDown,
    );
    this.renderer.domElement.addEventListener(
      "pointermove",
      this.onPointerMove,
    );
    this.renderer.domElement.addEventListener(
      "pointerleave",
      this.onPointerLeave,
    );
    this.renderer.domElement.addEventListener("click", this.onClick);
    // Labels are overlaid siblings of the WebGL canvas. Capture wheel input
    // on their common viewport so a centered label cannot interrupt zoom.
    this.host.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
    this.host.addEventListener("pointerdown", this.onZoomDragStart, true);
    this.host.addEventListener("pointermove", this.onZoomDragMove, true);
    this.host.addEventListener("lostpointercapture", this.onZoomDragEnd);
  }
  async load(onProgress = () => {}) {
    const extendedCatalog = loadAtlasCatalog("extended").then(data => ({ data }), error => ({ error }));
    onProgress("textures");
    const paths = new Set(["/assets/stars.jpeg"]);
    const gather = (data) => {
      if (data.textureSrc) paths.add(data.textureSrc);
      if (data.nightTextureSrc) paths.add(data.nightTextureSrc);
      if (data.cloudTextureSrc) paths.add(data.cloudTextureSrc);
      if (data.ring?.textureSrc) paths.add(data.ring.textureSrc);
      data.satellites.forEach(gather);
    };
    gather(solarSystemData.real);
    const manager = new LoadingManager();
    const loader = new TextureLoader(manager);
    await Promise.all(
      [...paths].map(async (path) => {
        // 품질에 맞춰 줄여 올린다(초저사양 1K · 낮음 2K · 균형 4K · 높음 8K). 배경 별은 낮음에서 4K, 초저사양에서는 1K를 쓴다
        const maxWidth = path === "/assets/stars.jpeg" && !isSuperLowQuality()
          ? Math.max(4096, textureMaxWidth())
          : textureMaxWidth();
        const texture = await fillTexture(new THREE.Texture(), path, null, maxWidth) ?? await loader.loadAsync(assetUrl(path));
        // Clouds carry opacity data, while day/night maps carry sRGB color.
        texture.encoding = path.endsWith("8k_earth_clouds.jpg") ? LinearEncoding : sRGBEncoding;
        if (path.includes("8k_earth_")) {
          texture.wrapS = RepeatWrapping;
          // 초저사양에서는 비등방성 필터링을 1로 낮춰 샘플링 비용을 줄인다.
          texture.anisotropy = isSuperLowQuality() ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        }
        if (this.disposed) texture.dispose();
        else this.textures.set(path, texture);
      }),
    );
    const superLow = isSuperLowQuality();
    if (this.disposed) return;
    onProgress("models");
    // 초저사양에서는 기본 숨김 상태인 인공물 GLB(~25MB) 선로딩과 스튜디오 PMREM 생성을 건너뛰어 부팅 RAM·시간을 아낀다
    this.modelTemplates = superLow ? new Map() : await loadSpacecraftTemplates(solarSystemData.real, manager);
    if (this.disposed) {
      disposeSpacecraftTemplates(this.modelTemplates);
      return;
    }
    onProgress("scene");
    // Let the stage label paint before synchronous scene/PMREM setup.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (this.disposed) return;
    this.root = new AstronomicalBody(this.data(), this.textures, this.labels, null, this.modelTemplates);
    if (this.modelTemplates.size > 0) {
      this.spacecraftEnvironment = createSpacecraftEnvironment(this.renderer);
      applySpacecraftEnvironment(this.root.root, this.spacecraftEnvironment.texture);
    }
    this.scene.add(this.root.root);
    this.updateScale();
    this.solarGalaxyTexture = makeStarTexture();
    this.solarGalaxy.scale.setScalar(SOLAR_SKY_UNITS_PER_PC);
    // The procedural positions are equatorial, while the Solar System is ecliptic.
    this.solarGalaxy.rotation.x = THREE.MathUtils.degToRad(-23.43928);
    for (const cloud of createGalacticClouds(this.solarGalaxyTexture, this.solarGalaxy, SOLAR_SKY_UNITS_PER_PC)) {
      cloud.material.depthTest = false;
      cloud.material.opacity *= 0.72;
      if (!cloud.material.sizeAttenuation) cloud.material.size *= cloud.name === "glow" ? 0.5 : 0.75;
    }
    this.solarGalaxy.visible = false;
    this.updateEnvironment();
    this.resize();
    this.updateVisibility();
    onProgress("interstellar");
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (this.disposed) return;
    if (superLow) {
      // 초저사양에서는 확장 카탈로그와 성간 레이어 셰이더 워밍업을 첫 프레임 이후 백그라운드/실제 진입 시점으로 미룬다
      void extendedCatalog.then(({ data }) => {
        if (!this.disposed && data) {
          addExtendedCatalog(data, universeCatalog);
          syncSkyUniverseObjects();
        }
      });
    } else {
      const extended = await extendedCatalog;
      if (this.disposed) return;
      if (extended.error) throw extended.error;
      addExtendedCatalog(extended.data, universeCatalog);
      syncSkyUniverseObjects();
      this.warmNearbyEntry();
      // 화면 밖 천체의 텍스처(8K 지구 등)는 처음 보이는 프레임에 GPU로 올라가며 수백 ms~1초 넘게 멈춘다.
      // 로딩 화면이 떠 있는 동안 전부 미리 올려, 첫 조작·다른 모드에서 돌아온 뒤의 프리즈를 없앤다.
      this.uploadTextures();
    }
    onProgress("frame");
    this.animate();
    // animate() applies the initial focus and renders before revealing the app.
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (!this.disposed) this.onLoaded();
  }
  uploadTextures() {
    const textures = new Set(this.textures.values());
    const collect = material => {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      for (const uniform of Object.values(material.uniforms ?? {})) if (uniform?.value?.isTexture) textures.add(uniform.value);
    };
    for (const root of [this.scene, this.backgroundScene]) {
      root?.traverse(object => {
        const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
        materials.forEach(collect);
      });
    }
    const target = new THREE.WebGLRenderTarget(1, 1);
    const material = new THREE.MeshBasicMaterial();
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    plane.frustumCulled = false;
    const warm = new THREE.Scene().add(plane);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    camera.position.z = 1;
    const previous = this.renderer.getRenderTarget();
    try {
      for (const texture of textures) {
        // 2D 이미지 텍스처만: 큐브·렌더타깃·데이터 3D 텍스처는 각자 경로로 올라간다.
        if (texture.isCubeTexture || texture.isDataTexture3D || texture.isData3DTexture || texture.isDataArrayTexture ||
            texture.isFramebufferTexture || texture.isDepthTexture || texture.isCompressedTexture || !texture.image) continue;
        material.map = texture;
        material.needsUpdate = true;
        this.renderer.setRenderTarget(target);
        this.renderer.render(warm, camera);
      }
    } finally {
      this.renderer.setRenderTarget(previous);
      target.dispose();
      material.dispose();
      plane.geometry.dispose();
    }
  }
  data() {
    return store.userSettings.actualScale
      ? solarSystemData.real
      : solarSystemData.toon;
  }
  solarMaxDistance(actualScale) {
    const data = actualScale ? solarSystemData.real : solarSystemData.toon;
    const extent = data.satellites.reduce((maximum, body) =>
      Math.max(maximum, body.markerPosition ? Math.hypot(...body.markerPosition) : 0, body.outerRadius || body.orbit.extent || body.orbit.radius * (1 + (body.orbit.eccentricity || 0))), 0);
    return Math.max(actualScale ? 30000000000 : 15000000, extent * 3);
  }
  updateScale() {
    const maxDistance = this.solarMaxDistance(store.userSettings.actualScale);
    this.controls.maxDistance = maxDistance;
    this.camera.far = maxDistance * 2;
    this.camera.updateProjectionMatrix();
    this.ambient.color.set(this.data().color);
    this.root?.update(this.data());
    if (!this.nearbyActive) store.appSettings.focusingBody = true;
    this.updateEffects();
  }
  updateVisibility() {
    this.root?.updateVisibility();
    if (store.userSettings.showDebugInfo) this.host.append(this.stats.dom);
    else this.stats.dom.remove();
  }
  updateEnvironment() {
    this.environment?.dispose();
    this.solarSkyEnvironment?.dispose();
    this.lastEnvQuality = preferences.quality;
    // 4096 HalfFloat 큐브맵은 약 768MB VRAM을 차지하므로 품질에 따라 해상도를 맞춘다(초저사양 512=12MB · 낮음 1024=48MB · 균형 2048=192MB · 높음 4096)
    const cubeSize = { "super-low": 512, low: 1024, balanced: 2048, high: 4096 }[preferences.quality] ?? 2048;
    this.environment = new WebGLCubeRenderTarget(cubeSize);
    this.environment.texture.type = isSuperLowQuality() ? THREE.UnsignedByteType : HalfFloatType;
    const virtual = new Scene();
    const mesh = new Mesh(
      new SphereGeometry(1, 64, 64),
      new MeshBasicMaterial({
        map: this.textures.get("/assets/stars.jpeg"),
        side: BackSide,
      }),
    );
    mesh.scale.setScalar(10);
    mesh.rotation.x = (60.19 * Math.PI) / 180;
    virtual.add(mesh);
    const camera = new CubeCamera(1, 100, this.environment);
    camera.update(this.renderer, virtual);
    // 태양계 배경 은하(48,000개 가산 포인트 스프라이트)를 큐브맵에 1회 구워 매 프레임 오버드로우를 제거한다.
    this.solarSkyEnvironment = new WebGLCubeRenderTarget(Math.min(cubeSize, 1024));
    this.solarSkyEnvironment.texture.type = THREE.UnsignedByteType;
    this.solarGalaxy.visible = true;
    virtual.add(this.solarGalaxy);
    const skyCamera = new CubeCamera(1, 5_000_000, this.solarSkyEnvironment);
    skyCamera.update(this.renderer, virtual);
    virtual.remove(this.solarGalaxy);
    this.solarGalaxy.visible = false;
    this.backgroundScene.background = this.nearbyActive ? this.environment.texture : this.solarSkyEnvironment.texture;
    this.scene.environment = this.environment.texture;
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  updateEffects() {
    this.composer?.dispose();
    this.composer = undefined;
    this.sunRays = undefined;
    // 블룸 강도가 0(초저사양 기본값)이거나 WebGL 컨텍스트가 유실되면 EffectComposer를 만들지 않고 직출력을 사용한다.
    if (!this.root || preferences.bloom <= 0 || this.renderer.getContext()?.isContextLost?.()) return;
    this.composer = new EffectComposer(this.renderer, {
      multisampling: this.composerSamples(),
      frameBufferType: HalfFloatType,
    });
    this.composer.addPass(new RenderPass(this.backgroundScene, this.backgroundCamera));
    const worldPass = new RenderPass(this.scene, this.camera);
    worldPass.clear = false;
    this.composer.addPass(worldPass);
    const effect = new GodRaysEffect(this.camera, this.root.mesh, {
      blur: 3,
      decay: 0.9,
      samples: store.userSettings.actualScale ? 30 : 120,
      density: 0.98,
    });
    this.sunRays = effect;
    const pass = new EffectPass(this.camera, effect);
    pass.renderToScreen = true;
    this.composer.addPass(pass);
    this.composer.setSize(this.width, this.height);
  }
  resize() {
    this.renderer.setPixelRatio(renderPixelRatio());
    this.width = Math.max(1, this.host.clientWidth);
    this.height = Math.max(1, this.host.clientHeight);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.composer?.setSize(this.width, this.height);
  }
  onWheel = (event) => {
    this.solarZoomDestination = null; // 휠을 굴리면 버튼으로 시작한 부드러운 줌은 멈춘다
    if (this.spaceTransition || universeNavigationLocked.value) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (!this.root || (!this.nearbyActive && store.appSettings.focusingBody)) return;
    if (this.cosmicActive) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const atMinimum = this.cosmic.getDistance() <= this.cosmic.controls.minDistance * 1.005;
      if (event.deltaY < 0 && atMinimum) void this.transitionCosmic(false);
      else {
        this.cosmic.scrollZoom(event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 600 : 1), preferences.universeZoom);
      }
      return;
    }
    if (this.stellar) {
      if (event.deltaY > 0 && this.stellar.controls.getDistance() >= this.stellar.controls.maxDistance * 0.995) {
        event.preventDefault();
        event.stopImmediatePropagation();
        void this.transitionStellar(false);
      } else if (event.target !== this.renderer.domElement) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.stellar.scrollZoom(event.deltaY);
      }
      return;
    }
    if (!this.nearbyActive) this.cancelSolarFocus();
    const distance = this.controls.getDistance();
    const enter = !this.nearbyActive && event.deltaY > 0 && distance >= this.controls.maxDistance * 0.995;
    const leave = this.nearbyActive && event.deltaY < 0 &&
      store.universe.selectedId === SOLAR_SYSTEM_ID &&
      this.nearby.controls.getDistance() <= this.nearby.controls.minDistance * 1.005;
    if (!this.nearbyActive && !enter) {
      if (event.target instanceof Element && event.target.closest(".body-labels")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        // The labels are canvas siblings, so OrbitControls only sees the forwarded event.
        this.renderer.domElement.dispatchEvent(new WheelEvent("wheel", event));
      }
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (enter || leave) void this.transitionSpace(enter);
    else if (event.deltaY > 0 && !this.stellar && this.nearby.controls.getDistance() >= this.nearby.controls.maxDistance * 0.995) {
      // 국부 은하군 최대 축소에서 더 굴리면 태양계 → 은하처럼 곧바로 관측 가능한 우주 단계로 나간다
      void this.transitionCosmic(true);
    } else {
      this.scrollNearby(event);
    }
  };
  // 관측 가능한 우주 단계: 성간우주(국부 은하군) 위에 따로 여는 장면. outward=true면 들어가고 false면 국부 은하군으로 돌아온다
  async transitionCosmic(outward) {
    if (!this.nearbyActive || this.stellar || this.spaceTransition || this.disposed || this.renderPaused || universeNavigationLocked.value) return;
    if (outward === Boolean(this.cosmicActive)) return;
    const controller = new AbortController();
    this.spaceTransition = controller;
    store.universe.transitioning = true;
    try {
      await playSpaceZoom(this.host, outward, () => {
        if (universeNavigationLocked.value || store.universe.spaceId !== NEARBY_SPACE_ID) return false;
        if (outward) {
          this.cosmic ??= new CosmicLayer(this.renderer.domElement, this.host.querySelector(".nearby-labels"));
          const direction = this.nearby.camera.position.clone().sub(this.nearby.controls.target);
          store.appSettings.nearbyCalloutId = null;
          this.nearby.zoomDestination = null;
          this.nearby.leave();
          this.cosmic.enter(COSMIC_ENTRY_MPC, direction);
          this.cosmicActive = true;
          store.universe.interstellarLevel = "universe";
        } else {
          this.closeCosmic();
        }
      }, controller.signal);
    } finally {
      this.spaceTransition = null;
      store.universe.transitioning = false;
    }
  }
  closeCosmic() {
    if (!this.cosmicActive) return;
    this.cosmicActive = false;
    this.cosmic.leave();
    this.nearby.controls.enabled = true;
    this.nearby.setCameraDistance(this.nearby.controls.maxDistance);
    store.universe.interstellarLevel = this.nearby.scaleLevel;
  }
  onZoomDragStart = event => {
    if (event.button !== 1 || !event.isPrimary || !this.nearbyActive || this.stellar || this.cosmicActive ||
        this.spaceTransition || universeNavigationLocked.value) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.host.setPointerCapture(event.pointerId);
    this.zoomDrag = { id: event.pointerId, y: event.clientY };
    this.stellarWheelBoundary = null;
  };
  onZoomDragMove = event => {
    const drag = this.zoomDrag;
    if (drag?.id !== event.pointerId) return;
    const deltaY = event.clientY - drag.y;
    drag.y = event.clientY;
    if (!(event.buttons & 4) || !deltaY || !this.nearbyActive || this.stellar || this.cosmicActive ||
        this.spaceTransition || universeNavigationLocked.value) return;
    const id = store.universe.selectedId;
    const canEnter = canExploreStellarSystem(this.nearby.byId.get(id)?.system);
    // Match the solar view: pulling down zooms out, pushing up zooms in.
    this.nearby.scrollZoom({ deltaY: deltaY * 12 }, id, canEnter ? this.stellarEntryDistance() : 0);
  };
  onZoomDragEnd = event => {
    if (this.zoomDrag?.id === event.pointerId) this.zoomDrag = null;
  };
  scrollNearby(event) {
    const id = store.universe.selectedId;
    const canEnter = canExploreStellarSystem(this.nearby.byId.get(id)?.system);
    const entryDistance = canEnter ? this.stellarEntryDistance() : 0;
    const distance = this.nearby.scrollZoom(event, id, entryDistance);
    if (!canEnter || event.deltaY >= 0 || distance > entryDistance) {
      this.stellarWheelBoundary = null;
      return;
    }
    const time = event.timeStamp ?? performance.now();
    const previous = this.stellarWheelBoundary;
    this.stellarWheelBoundary = { id, time };
    // A fresh wheel gesture enters the system after the zoom stops at the boundary.
    if (previous?.id === id && time - previous.time >= 240) {
      this.stellarWheelBoundary = null;
      void this.transitionStellar(true);
    }
  }
  async transitionSpace(outward, selectedId, options) {
    if (this.spaceTransition || this.disposed || this.renderPaused || universeNavigationLocked.value) return;
    const controller = new AbortController();
    this.spaceTransition = controller;
    store.universe.transitioning = true;
    try {
      await playSpaceZoom(this.host, outward, () => {
        if (universeNavigationLocked.value || store.appSettings.focusingBody || (this.nearbyActive && store.universe.spaceId === SOLAR_SYSTEM_ID)) return false;
        if (outward) {
          this.enterNearby();
          if (selectedId) this.selectNearby(selectedId, options);
        }
        else this.leaveNearbyAtBoundary();
      }, controller.signal);
    } finally {
      this.spaceTransition = null;
      store.universe.transitioning = false;
    }
  }
  async transitionStellar(inward) {
    if (!this.nearbyActive || this.spaceTransition || this.disposed || this.renderPaused || universeNavigationLocked.value) return;
    const record = this.nearby.byId.get(store.universe.selectedId)?.system;
    if (inward && (!canExploreStellarSystem(record) || this.stellar)) return;
    if (!inward && !this.stellar) return;
    const controller = new AbortController();
    this.spaceTransition = controller;
    store.universe.transitioning = true;
    try {
      await playSpaceZoom(this.host, !inward, () => {
        if (universeNavigationLocked.value || store.universe.spaceId !== NEARBY_SPACE_ID) return false;
        if (inward) {
          this.stellar = new StellarSystemLayer(this.renderer.domElement,
            this.host.querySelector(".nearby-labels"), record, object => {
              store.appSettings.nearbyCalloutId = object?.id ?? record.id;
            }, this.modelTemplates);
          store.appSettings.nearbyCalloutId = null;
          this.nearby.zoomDestination = null;
          this.nearby.leave();
          store.universe.stellarSystemId = record.id;
        } else {
          this.closeStellar();
          this.stellarWheelBoundary = null;
        }
      }, controller.signal);
    } finally {
      this.spaceTransition = null;
      store.universe.transitioning = false;
    }
  }
  stellarEntryDistance() {
    const selected = this.nearby.byId.get(store.universe.selectedId)?.system;
    const cluster = clusterById.get(selected?.clusterId);
    const distance = cluster ? Math.min(STELLAR_ENTRY_PC, cluster.radius * 0.1) : STELLAR_ENTRY_PC;
    return Math.max(distance, this.nearby.controls.minDistance);
  }
  stellarBoundaryZoom() {
    return interstellarZoomPosition(this.stellarEntryDistance(), this.nearby.controls.minDistance);
  }
  closeStellar() {
    if (!this.stellar) return;
    store.appSettings.nearbyCalloutId = null;
    this.stellar.dispose();
    this.stellar = null;
    this.nearby.controls.enabled = true;
    store.universe.stellarSystemId = null;
  }
  cancelSpaceTransition() {
    this.spaceTransition?.abort();
  }
  selectNearby(id, { adjustZoom = true, showCallout = false } = {}) {
    // 관측 가능한 우주 단계에서 성간 천체를 고르면(바디피커 등) 국부 은하군으로 바로 돌아와 고른다
    this.closeCosmic();
    const target = this.nearby.byId.get(id);
    if (universeNavigationLocked.value || !target) return;
    if (adjustZoom && id === SOLAR_SYSTEM_ID && store.universe.selectedId === id) {
      void this.transitionSpace(false);
      return;
    }
    const { hiddenUniverseObjects } = store.userSettings;
    if (!isUniverseObjectVisible(target.system, hiddenUniverseObjects)) setUniverseObjectVisibility([id], true);
    const { parentId, boundNebulaId } = target.system;
    if (boundNebulaId && parentId === boundNebulaId &&
        !isUniverseObjectVisible(universeCatalog.get(parentId), hiddenUniverseObjects)) {
      setUniverseObjectVisibility([parentId], true);
    }
    const clusterId = target.system.clusterId;
    if (clusterId && !isUniverseObjectVisible(universeCatalog.get(clusterId), hiddenUniverseObjects)) {
      setUniverseObjectVisibility([clusterId], true);
    }
    if (target.system.easterEgg) void discoverSurfaceEgg(target.system);
    store.universe.selectedId = id;
    this.nearby.focus(id, { adjustZoom });
    store.appSettings.nearbyCalloutId = showCallout && id !== SOLAR_SYSTEM_ID && id !== NEARBY_SPACE_ID ? id : null;
  }
  async focusExoplanet(planet, showCallout) {
    if (store.universe.stellarSystemId !== planet.parentId) {
      this.closeStellar();
      if (this.nearbyActive) this.selectNearby(planet.parentId, { adjustZoom: false });
      else await this.transitionSpace(true, planet.parentId);
      if (store.universe.selectedId !== planet.parentId) return;
      await this.transitionStellar(true);
    }
    if (store.universe.stellarSystemId === planet.parentId) {
      this.stellar?.focusPlanet(planet.id, showCallout);
    }
  }
  focusNearby(id, options) {
    if (!this.root || this.spaceTransition || universeNavigationLocked.value) return;
    if (this.stellar?.isKerbol && id.startsWith("kerbol:")) return this.stellar.focusPlanet(id, options?.showCallout);
    if (id === KERBOL_ID && options?.enterSystem) return void this.enterKerbolSystem(options);
    const planet = exoplanetById.get(id);
    if (planet) return void this.focusExoplanet(planet, options?.showCallout);
    if (this.stellar) {
      if (id === store.universe.stellarSystemId) {
        const component = this.stellar.stars[options?.componentIndex];
        if (component) this.stellar.focus(component.sphere, options?.showCallout);
        return;
      }
      this.closeStellar();
    }
    if (this.nearbyActive) this.selectNearby(id, options);
    else if (id === SOLAR_SYSTEM_ID) focusBody("Sun");
    else void this.transitionSpace(true, id, options);
  }
  async enterKerbolSystem(options) {
    if (store.universe.stellarSystemId === KERBOL_ID) return;
    this.closeStellar();
    if (this.nearbyActive) this.selectNearby(KERBOL_ID, options);
    else await this.transitionSpace(true, KERBOL_ID, options);
    if (store.universe.selectedId === KERBOL_ID) await this.transitionStellar(true);
  }

  prepareNearbyReturn(id) {
    if (!this.root || this.disposed) return false;
    const entering = !this.nearbyActive;
    if (entering) this.enterNearby();
    const nearby = this.nearby;
    const target = nearby.byId.get(id);
    if (!target) return false;
    this.closeStellar();
    store.universe.selectedId = id;
    if (entering) nearby.setZoom(1 / 4);
    nearby.focus(id);
    if (nearby.zoomDestination !== null) {
      nearby.setCameraDistance(nearby.zoomDestination);
      nearby.zoomDestination = null;
    }
    // Frame the destination behind the planetarium before its exit animation reveals the canvas.
    const offset = nearby.camera.position.clone().sub(nearby.controls.target);
    nearby.positionAtTime(target, nearby.controls.target);
    nearby.camera.position.copy(nearby.controls.target).add(offset);
    nearby.followedId = null;
    nearby.controls.update();
    this.renderNearby(0);
    return true;
  }
  initNearby() {
    this.nearby ??= new NearbyLayer(this.renderer.domElement,
      this.labels.parentElement.querySelector(".nearby-labels"), (id, options) => this.focusNearby(id, { ...options, showCallout: true, enterSystem: id === KERBOL_ID }));
    return this.nearby;
  }
  warmNearbyEntry() {
    const nearby = this.initNearby();
    nearby.prepareNebula("orion-complex");
    const direction = this.camera.position.clone().sub(this.controls.target);
    nearby.enter(direction, this.solarMaxDistance(true) / KM_PER_PC);
    try {
      nearby.update(0, this.width, this.height, SOLAR_SYSTEM_ID, false,
        store.universe.nearbyElapsedSeconds, store.userSettings.showOrbitPaths);
      // Draw to the same framebuffer as the real transition to warm shaders
      // and upload geometry and textures while the loading screen covers it.
      this.renderer.render(nearby.scene, nearby.camera);
    } finally {
      nearby.leave();
    }
  }
  enterNearby() {
    this.solarScaleOnExit = store.userSettings.actualScale;
    this.initNearby();
    this.setSolarZoom(1);
    this.controls.enabled = false;
    this.labels.hidden = true;
    this.nearbyActive = true;
    store.universe.selectedId = SOLAR_SYSTEM_ID;
    store.universe.spaceId = NEARBY_SPACE_ID;
    this.nearby.enter(this.camera.position.clone().sub(this.controls.target), this.solarMaxDistance(true) / KM_PER_PC);
    this.nearby.focus(SOLAR_SYSTEM_ID);
  }
  leaveNearbyAtBoundary() {
    const direction = this.nearby.camera.position.clone().sub(this.nearby.controls.target);
    store.universe.spaceId = SOLAR_SYSTEM_ID;
    this.leaveNearby();
    this.camera.position.copy(direction.setLength(this.controls.maxDistance)).add(this.controls.target);
    this.controls.update();
    // Keep the boundary camera when the scale toggle changed while away.
    this.solarFocus = null;
    store.appSettings.focusingBody = false;
  }
  leaveNearby() {
    this.closeCosmic();
    this.closeStellar();
    this.nearby.leave();
    this.nearbyActive = false;
    this.controls.enabled = true;
    this.labels.hidden = false;
    if (this.solarScaleOnExit !== store.userSettings.actualScale) store.appSettings.focusingBody = true;
  }
  renderNearby(delta) {
    this.solarGalaxy.visible = false;
    if (this.environment) this.backgroundScene.background = this.environment.texture;
    const { universe, appSettings, userSettings } = store;
    const timeStep = Math.min(delta, 0.1) * universe.nearbySpeed;
    if (this.cosmicActive) {
      this.cosmic.update(delta, this.width, this.height, userSettings.showLabels);
      universe.interstellarLevel = "universe";
      appSettings.cameraDistance = this.cosmic.getDistance();
      appSettings.zoomMinDistance = this.cosmic.controls.minDistance;
      appSettings.zoomMaxDistance = this.cosmic.controls.maxDistance;
      if (appSettings.nearbyCalloutId) this.onCalloutPosition?.(null);
      syncBackgroundCamera(this.backgroundCamera, this.cosmic.camera);
      this.renderer.autoClear = true;
      this.renderer.clear();
      this.renderer.autoClear = false;
      this.deepField ??= createDeepFieldSky();
      this.deepField.opacity = 1;
      this.deepField.render(this.renderer, this.backgroundCamera);
      this.renderer.clearDepth();
      this.renderer.render(this.cosmic.scene, this.cosmic.camera);
      this.renderer.autoClear = true;
      return;
    }
    if (this.stellar) {
      this.stellarTimes ??= new Map();
      const id = universe.stellarSystemId;
      const stellarStep = this.stellar.isKerbol
        ? Math.min(delta, 0.1) * kerbolTimeRate(universe.nearbySpeed)
        : timeStep;
      const elapsed = (this.stellarTimes.get(id) ?? 0) + stellarStep;
      this.stellarTimes.set(id, elapsed);
      this.stellar.setReferenceScale(userSettings.actualScale);
      this.stellar.update(delta, this.width, this.height, userSettings.showLabels, elapsed, userSettings.showOrbitPaths);
      appSettings.cameraDistance = this.stellar.controls.getDistance();
      appSettings.zoomMinDistance = this.stellar.controls.minDistance;
      appSettings.zoomMaxDistance = this.stellar.controls.maxDistance;
      const current = this.stellar.selected;
      const activeCalloutId = appSettings.nearbyCalloutId;
      const body = current?.id ? exoplanetById.get(current.id) : this.nearby.byId.get(universe.stellarSystemId)?.system;
      if (current && body && activeCalloutId === body.id) this.projectCallout(this.calloutPoint.copy(current.sphere.position), this.stellar.camera, { body });
      else if (activeCalloutId) this.onCalloutPosition?.(null);
      syncBackgroundCamera(this.backgroundCamera, this.stellar.camera);
      this.renderer.autoClear = true;
      this.renderer.render(this.backgroundScene, this.backgroundCamera);
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      const gl = this.renderer.getContext();
      const restoreDither = (this.stellar.planets.length > 0 || this.stellar.smoothPhotosphere) && gl.isEnabled(gl.DITHER);
      // Fixed-pattern framebuffer dithering can show through smooth surface shading.
      if (restoreDither) gl.disable(gl.DITHER);
      try {
        this.renderer.render(this.stellar.scene, this.stellar.camera);
      } finally {
        if (restoreDither) gl.enable(gl.DITHER);
        this.renderer.autoClear = true;
      }
      return;
    }
    universe.nearbyElapsedSeconds += timeStep;
    if (this.rollKeys.size && (this.spaceTransition || universeNavigationLocked.value ||
        document.querySelector('dialog[open], .application-shell[inert]'))) this.rollKeys.clear();
    const rollDirection = Number(this.rollKeys.has("KeyE")) - Number(this.rollKeys.has("KeyQ"));
    this.nearby.update(delta, this.width, this.height, universe.selectedId, userSettings.showLabels,
      universe.nearbyElapsedSeconds, userSettings.showOrbitPaths, rollDirection, userSettings.hiddenUniverseObjects);
    universe.interstellarLevel = this.nearby.scaleLevel;
    universe.selectedId = resolveDoubleClusterSelection(universe.selectedId, this.nearby.controls.getDistance());
    if (this.nearby.scaleLevel === "nearby" && !["system", "compact", "black-hole", "arm", "cluster", "nebula", "milky-way", "spiral", "irregular"].includes(this.nearby.byId.get(universe.selectedId)?.system.kind)) {
      universe.selectedId = SOLAR_SYSTEM_ID;
    }
    appSettings.cameraDistance = this.nearby.controls.getDistance();
    appSettings.zoomMinDistance = this.nearby.controls.minDistance;
    appSettings.zoomMaxDistance = this.nearby.controls.maxDistance;
    syncBackgroundCamera(this.backgroundCamera, this.nearby.camera);
    const selected = this.nearby.byId.get(universe.selectedId);
    const calloutId = appSettings.nearbyCalloutId;
    if (calloutId) {
      if (selected?.system.id === calloutId) {
        const isHole = selected.system.type === "black-hole" || selected.system.kind === "black-hole";
        const point = this.nearby.positionAtTime(selected, this.calloutPoint), { camera } = this.nearby;
        // 성운도 카드가 가리지 않게 비켜 놓는다. 가장자리는 옅어서 조금 작게 잡는다
        const radius = isHole ? blackHoleRadius(appSettings.cameraDistance) * 1.2 * this.height
          : selected.system.kind === "nebula" ? screenRadius(selected.system.radius * 0.85, point.distanceTo(camera.position), camera.fov, this.height) : 0;
        this.projectCallout(point, camera, { body: selected.system, radius });
      } else this.onCalloutPosition?.(null);
    }
    let lens = null;
    if (selected && (selected.system.type === "black-hole" || selected.system.kind === "black-hole") &&
        appSettings.cameraDistance < 12) {
      this.blackHoleLens ??= new BlackHoleLens();
      const position = this.nearby.positionAtTime(selected, this.blackHoleLens.position);
      if (this.blackHoleLens.aim(this.renderer, this.nearby.camera, position, appSettings.cameraDistance,
        selected.system.source === "blackcat" || selected.system.source === "cygx1" || selected.system.kind === "black-hole",
        selected.system.id === "black-hole:sgr-a", reducedMotion() ? 0 : performance.now() / 1000 % 3600)) {
        lens = this.blackHoleLens;
        this.renderer.setRenderTarget(lens.target);
      }
    }
    setBlackHoleNear(Boolean(lens));
    this.renderer.autoClear = true;
    if (this.nearby.backdropFade < 1) this.renderer.render(this.backgroundScene, this.backgroundCamera);
    else this.renderer.clear();
    this.renderer.autoClear = false;
    this.nearby.renderBackdrop(this.renderer);
    if (this.nearby.deepFieldFade > 0) {
      this.deepField ??= createDeepFieldSky();
      this.deepField.opacity = this.nearby.deepFieldFade;
      this.deepField.render(this.renderer, this.backgroundCamera);
    }
    this.renderer.clearDepth();
    this.renderer.render(this.nearby.scene, this.nearby.camera);
    this.renderer.autoClear = true;
    if (lens) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(lens.screen, lens.camera);
    }
  }
  setZoom(position) {
    if (!this.root || this.disposed || this.spaceTransition || universeNavigationLocked.value ||
        (!this.nearbyActive && store.appSettings.focusingBody)) return;
    if (this.cosmicActive) {
      if (position === 0) void this.transitionCosmic(false);
      else this.cosmic.setZoom(position);
      return;
    }
    if (this.stellar) {
      if (position === 1) void this.transitionStellar(false);
      else this.stellar.setZoom(position);
      return;
    }
    if (this.nearbyActive) {
      if (position <= this.stellarBoundaryZoom() && canExploreStellarSystem(this.nearby.byId.get(store.universe.selectedId)?.system)) {
        void this.transitionStellar(true);
        return;
      }
      if (position === 1) { void this.transitionCosmic(true); return; }
      this.nearby.setZoom(position, position !== 0 || store.universe.selectedId !== SOLAR_SYSTEM_ID, store.universe.selectedId);
      if (position === 0 && store.universe.selectedId === SOLAR_SYSTEM_ID) void this.transitionSpace(false);
    } else {
      this.setSolarZoom(position);
      if (position === 1) void this.transitionSpace(true);
    }
  }
  // 줌 버튼: 은하 뷰처럼 목표 거리까지 로그 거리로 부드럽게 간다(updateSolarZoom). 경계(1)는 곧바로 근방 공간으로 넘어가므로 즉시 옮긴다
  setSolarZoom(position, smooth = position !== 1) {
    this.cancelSolarFocus();
    const minimum = Math.max(this.controls.minDistance, this.camera.near * 2, .00001);
    const distance = zoomDistance(position, minimum, this.controls.maxDistance);
    if (smooth) { this.solarZoomDestination = distance; return; }
    this.solarZoomDestination = null;
    this.setSolarDistance(distance);
  }
  setSolarDistance(distance) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    if (offset.lengthSq() === 0) offset.set(1, .25, 1);
    this.camera.position.copy(this.controls.target).add(offset.setLength(distance));
    this.controls.update();
  }
  updateSolarZoom(delta) {
    const destination = this.solarZoomDestination;
    if (destination == null) return;
    if (this.nearbyActive || this.stellar || this.spaceTransition || store.appSettings.focusingBody) {
      this.solarZoomDestination = null;
      return;
    }
    const step = Math.min(delta, 0.1);
    const blend = 1 - Math.exp(-6 * step);
    const distance = this.controls.getDistance();
    const remaining = Math.log(destination / distance);
    const next = Math.abs(remaining) < 0.005 ? destination
      : distance * Math.exp(THREE.MathUtils.clamp(remaining * blend, -4.8 * step, 4.8 * step));
    if (next === destination) this.solarZoomDestination = null;
    this.setSolarDistance(next);
  }
  /**
   * 모드 전환 비행을 시작한다. body가 있으면 그 천체 지표로 내려가고, 없으면 move(모드 이름)의 짧은 움직임을 한다.
   * reverse면 거꾸로 돌아온다. onMark(0~1)는 매 프레임 진행률을 받는다. 지금 날 수 없으면 null.
   */
  fly({ body, move, ms, reverse = false, onMark }) {
    this.endFlight();
    if (!this.root || this.disposed || this.renderPaused || this.nearbyActive || this.stellar || this.spaceTransition) return null;
    const flight = { ms, reverse, onMark, elapsed: 0, move: FLIGHT_MOVES[move], node: null, start: new THREE.Vector3(), base: new THREE.Quaternion() };
    if (body) {
      const find = node => node.data?.name?.toLowerCase() === body ? node : node.children?.reduce((hit, child) => hit ?? find(child), null);
      flight.node = find(this.root);
      if (!flight.node?.root.visible || !flight.node.body?.visible) return null;
      flight.center = new THREE.Vector3();
      // 보던 천체면 보던 방향에서 그대로, 다른 천체면 햇빛이 비치는 쪽에서 내려간다
      flight.focused = store.userSettings.focusedBody === flight.node.data.name;
    } else if (!flight.move) return null;
    this.flight = flight;
    return new Promise(resolve => { flight.resolve = resolve; });
  }
  endFlight() {
    const flight = this.flight;
    this.flight = null;
    flight?.resolve?.();
  }
  /** 비행 중이면 카메라를 옮기고, 렌더 뒤에 부를 되돌리기 함수를 돌려준다. */
  applyFlight(delta) {
    const flight = this.flight;
    if (!flight) return null;
    const { reverse } = flight;
    const { camera } = this;
    const saved = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), near: camera.near };
    // 새 화면을 만드느라 한 번 끊긴 프레임은 건너뛰지 않고 이어서 움직이고, 계속 느린 기기에서는 실제 시간을 따라간다
    flight.elapsed += (delta > .05 && !flight.slow ? .04 : Math.min(delta, .4)) * 1000;
    flight.slow = delta > .05;
    const progress = Math.min(1, flight.elapsed / flight.ms);
    const t = reverse ? 1 - progress : progress;
    if (flight.node) {
      const { node, center, start, base } = flight;
      node.body.getWorldPosition(center);
      if (flight.focused) {
        start.copy(camera.position).sub(center);
        base.copy(camera.quaternion);
      } else {
        start.copy(center).negate().setLength(node.visualRadius * 6).applyAxisAngle(camera.up, .7);
        start.y += node.visualRadius * 1.5;
        camera.position.copy(center).add(start);
        camera.lookAt(center);
        base.copy(camera.quaternion);
      }
      placeDescent(camera, { center, radius: node.visualRadius, start, base }, t);
      camera.updateProjectionMatrix();
    } else {
      flight.start.copy(camera.position).sub(this.controls.target);
      placeMove(camera, { target: this.controls.target, start: flight.start, base: flight.base.copy(camera.quaternion) }, flight.move, t);
    }
    camera.updateMatrixWorld();
    return () => {
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      if (camera.near !== saved.near) { camera.near = saved.near; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      flight.onMark?.(progress);
      if (progress < 1 || this.flight !== flight) return;
      // 내려간 자리에서 멈춰 기다린다. 새 화면이 다 덮은 뒤 전환 코드가 endFlight로 끝낸다
      if (reverse) this.endFlight();
      else flight.resolve();
    };
  }
  setRenderPaused(paused) {
    if (this.disposed || this.renderPaused === paused) return;
    this.renderPaused = paused;
    if (paused) {
      this.endFlight();
      this.spaceTransition?.abort();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.clock.stop();
    } else if (this.root) {
      this.clock.start();
      this.animate();
    }
  }

  cancelSolarFocus() {
    const focus = this.solarFocus;
    if (!focus) return;
    this.camera.position.sub(this.controls.target).add(focus.target);
    this.controls.target = focus.target;
    this.camera.lookAt(focus.target);
    this.solarFocus = null;
  }

  updateSolarFocus(delta, frameState = null) {
    const { appSettings } = store;
    const camera = this.camera;
    const controls = this.controls;
    let start;
    if (appSettings.focusingBody) {
      if (appSettings.smoothBodyFocus && !reducedMotion()) {
        start = { initialTarget: controls.target.clone(), offset: camera.position.clone().sub(controls.target) };
      }
      appSettings.smoothBodyFocus = false;
      this.solarFocus = null;
    } else if (this.solarFocus) {
      controls.target = this.solarFocus.target;
      camera.position.copy(this.solarFocus.position);
    }

    controls.update();
    this.root?.tick(camera, controls, delta, this.height, frameState);
    if (start && !appSettings.focusingBody) {
      const endOffset = camera.position.clone().sub(controls.target);
      const startDistance = Math.max(0.00001, start.offset.length());
      const endDistance = Math.max(0.00001, endOffset.length());
      const direction = start.offset.normalize();
      if (direction.lengthSq() === 0) direction.copy(endOffset).normalize();
      // Measure the pan in view distances and the zoom in logarithmic distance.
      const pan = start.initialTarget.distanceTo(controls.target) / Math.max(startDistance, endDistance);
      const zoom = Math.abs(Math.log(endDistance / startDistance));
      const duration = THREE.MathUtils.clamp(
        SOLAR_FOCUS_MIN_SECONDS + 0.45 * Math.max(Math.log1p(pan), zoom),
        SOLAR_FOCUS_MIN_SECONDS, SOLAR_FOCUS_MAX_SECONDS,
      );
      this.solarFocus = {
        initialTarget: start.initialTarget, direction, startDistance, endDistance, duration,
        rotation: new THREE.Quaternion().setFromUnitVectors(direction, endOffset.normalize()),
        turn: new THREE.Quaternion(), displayTarget: new THREE.Vector3(),
        target: controls.target, position: camera.position.clone(), elapsed: 0,
      };
    }

    const focus = this.solarFocus;
    if (!focus) return;
    focus.target = controls.target;
    focus.position.copy(camera.position);
    if (!start) focus.elapsed += delta;
    const t = THREE.MathUtils.smoothstep(focus.elapsed, 0, focus.duration);
    if (t === 1) {
      camera.lookAt(controls.target);
      this.solarFocus = null;
      return;
    }
    const distance = focus.startDistance * Math.pow(focus.endDistance / focus.startDistance, t);
    controls.target = focus.displayTarget.copy(focus.initialTarget).lerp(focus.target, t);
    camera.position.copy(focus.direction).applyQuaternion(focus.turn.identity().slerp(focus.rotation, t))
      .multiplyScalar(distance).add(controls.target);
    camera.lookAt(controls.target);
  }

  composerSamples() {
    if (!this.renderer.capabilities.isWebGL2 || isLowQuality()) return 0;
    return { balanced: 2, high: 8 }[preferences.quality] ?? 2;
  }
  animate = () => {
    if (this.disposed || this.renderPaused) return;
    this.frame = requestAnimationFrame(this.animate);
    if (this.codexCoversScene) {
      this.clock.getDelta();
      return;
    }
    const now = performance.now();
    if (preferences.fps && now - this.lastDraw < 1000 / preferences.fps - 1) return;
    this.lastDraw = now;
    if (this.renderer.getPixelRatio() !== renderPixelRatio()) this.resize();
    // 실행 중 품질 프리셋이 바뀌면 환경 큐브맵 해상도도 즉시 재생성해 맞춘다.
    if (this.lastEnvQuality && this.lastEnvQuality !== preferences.quality) this.updateEnvironment();
    for (const controls of [this.controls, this.nearby?.controls, this.stellar?.controls]) {
      if (controls) {
        controls.rotateSpeed = preferences.universeDrag;
        if (controls === this.controls) controls.zoomSpeed = preferences.universeZoom;
        if (controls === this.stellar?.controls) controls.zoomSpeed = .8 * preferences.universeZoom;
      }
    }
    // 실행 중 블룸 ON/OFF 전환 시 EffectComposer를 동적으로 켜거나 해제한다.
    if (preferences.bloom <= 0 && this.composer) {
      this.updateEffects();
    } else if (preferences.bloom > 0 && !this.composer && this.root) {
      this.updateEffects();
    }
    if (this.composer && preferences.bloom > 0 && this.composer.multisampling !== this.composerSamples()) {
      this.composer.multisampling = this.composerSamples();
    }
    if (this.sunRays) {
      // 품질별 태양 광선 샘플 수 (super-low는 20단계)
      const samples = store.userSettings.actualScale ? 30 : ({ "super-low": 20, low: 40, balanced: 72, high: 120 }[preferences.quality] ?? 72);
      if (this.sunRays.samples !== samples) this.sunRays.samples = samples;
      this.sunRays.blendMode.opacity.value = preferences.bloom / 100;
    }
    const delta = this.clock.getDelta();
    this.stats.begin();
    if (this.nearbyActive && store.universe.spaceId === SOLAR_SYSTEM_ID) this.leaveNearby();
    if (this.nearbyActive) {
      this.renderNearby(delta);
      this.stats.end();
      return;
    }
    const { appSettings, userSettings } = store;
    if (appSettings.timeStepModifier !== userSettings.timeSpeedModifier) {
      appSettings.timeStepModifier = userSettings.timeSpeedModifier;
      appSettings.timeStep = solarOrbitStep(userSettings.timeSpeedModifier);
    }
    // 프레임당 1회만 Vue 반응형 store를 일반 객체로 스냅샷해 400+개 자식 순회 시 Proxy 조회 비용을 제거한다.
    const frameState = {
      focusedBody: userSettings.focusedBody,
      showLabels: userSettings.showLabels,
      showOrbitPaths: userSettings.showOrbitPaths,
      showRecords: userSettings.showRecords,
      actualScale: userSettings.actualScale,
      timeSpeedModifier: userSettings.timeSpeedModifier,
      timeStep: appSettings.timeStep,
      surfacePlace: appSettings.surfacePlace,
      focusingBody: appSettings.focusingBody,
    };
    this.updateSolarFocus(delta, frameState);
    this.updateSolarZoom(delta);
    // Focus tracking may move camera/target and change the near limit this frame.
    appSettings.cameraDistance = this.controls.getDistance();
    appSettings.zoomMinDistance = Math.max(this.controls.minDistance, this.camera.near * 2, .00001);
    appSettings.zoomMaxDistance = this.controls.maxDistance;
    this.scene.updateMatrixWorld();
    const restoreCamera = this.applyFlight(delta);
    this.solarGalaxy.visible = false;
    this.backgroundScene.background = this.solarSkyEnvironment?.texture ?? this.environment?.texture ?? null;
    syncBackgroundCamera(this.backgroundCamera, this.camera);
    this.root?.updateLabels(this.camera, this.width, this.height, delta, null, null, frameState);
    this.labelDeclutterWait = (this.labelDeclutterWait ?? 0) - delta;
    if (this.root && frameState.showLabels && this.labelDeclutterWait <= 0) {
      this.labelDeclutterWait = .12;
      declutterLabels(this.root, this.camera, this.width, this.height, frameState.focusedBody);
    }
    this.updateCalloutPosition();
    if (this.composer && preferences.bloom > 0) {
      this.renderer.autoClear = true;
      this.composer.render(delta);
    } else {
      this.renderer.autoClear = true;
      this.renderer.render(this.backgroundScene, this.backgroundCamera);
      this.renderer.autoClear = false;
      this.renderer.render(this.scene, this.camera);
      this.renderer.autoClear = true;
    }
    restoreCamera?.();
    this.stats.end();
  };
  updateCalloutPosition() {
    const name = store.appSettings.solarCalloutBody;
    if (!name || universeNavigationLocked.value) return;
    if (this.calloutBodyName !== name) {
      this.calloutBodyName = name;
      this.calloutMesh = this.root?.root.getObjectByName(name);
    }
    if (!this.calloutMesh || !this.calloutMesh.parent?.visible) {
      this.onCalloutPosition?.(null);
      return;
    }
    const target = { name, radius: 0 };
    // 배치 소위성은 평소 skipWorldMatrix=true로 행렬 갱신을 생략하므로 콜아웃 투영 직전에만 갱신한다.
    let skippedRoot = null;
    for (let node = this.calloutMesh; node; node = node.parent) {
      if (node.skipWorldMatrix) { skippedRoot = node; break; }
    }
    if (skippedRoot) {
      skippedRoot.skipWorldMatrix = false;
      skippedRoot.updateMatrixWorld(true);
      this.projectCallout(this.calloutMesh.getWorldPosition(this.calloutPoint), this.camera, target);
      skippedRoot.skipWorldMatrix = true;
      return;
    }
    this.projectCallout(this.calloutMesh.getWorldPosition(this.calloutPoint), this.camera, target);
  }
  // 콜아웃이 가리지 않아야 할 원반 크기(px)
  calloutDiscRadius(point, camera) {
    const { geometry, matrixWorld } = this.calloutMesh;
    if (!geometry) return 0;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const radius = geometry.boundingSphere.radius * matrixWorld.getMaxScaleOnAxis();
    return screenRadius(radius, point.distanceTo(camera.position), camera.fov, this.height);
  }
  projectCallout(point, camera, target) {
    if (universeNavigationLocked.value) return;
    camera.updateMatrixWorld();
    if (target.name) target.radius = this.calloutDiscRadius(point, camera);
    const { x, y, z } = point.project(camera);
    const { width, height } = this;
    this.onCalloutPosition?.(Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) <= 1
      ? { ...target, x: (x + 1) * width / 2, y: (1 - y) * height / 2, width, height } : null);
  }
  hit(event) {
    if (this.nearbyActive || universeNavigationLocked.value) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      (-(event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(
      this.root?.pickables() ?? [],
      false,
    )[0];
  }
  onPointerDown = (event) => {
    if (!this.nearbyActive && event.button !== 0) this.cancelSolarFocus();
    this.pointerDown.set(event.clientX, event.clientY);
  };
  pickNearby(event, trackHover = false) {
    if (this.spaceTransition || universeNavigationLocked.value) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const id = this.nearby.pick(x, y, trackHover);
    if (trackHover) this.nearby.setHoveredObject(id, { x, y });
    return id;
  }
  pickStellar(event) {
    if (this.spaceTransition || universeNavigationLocked.value) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return this.stellar.pick(event.clientX - rect.left, event.clientY - rect.top, this.width, this.height);
  }
  onPointerMove = (event) => {
    if (!this.nearbyActive && this.solarFocus && (event.buttons & 1) &&
        Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y) > 2) {
      this.cancelSolarFocus();
    }
    const trackHover = event.pointerType !== "touch" && !event.buttons &&
      !this.spaceTransition && !universeNavigationLocked.value;
    let hit = null;
    if (!this.cosmicActive && trackHover) {
      if (this.stellar) {
        hit = this.pickStellar(event);
      } else if (this.nearbyActive) {
        hit = this.pickNearby(event, true);
      } else {
        // 태양계 호버 레이캐스트는 60ms 간격으로 제한해 마우스 이동 시 반복적인 pickables 할당과 교차 검사를 줄인다.
        const now = performance.now();
        if (now - (this._lastHoverTime ?? 0) >= 60) {
          this._lastHoverTime = now;
          this._lastHoverHit = this.hit(event);
        }
        hit = this._lastHoverHit;
      }
    }
    if (this.nearbyActive && !trackHover) this.nearby.setHoveredObject(undefined);
    const egg = this.hoverClaudeEgg(event, !hit && trackHover);
    document.body.style.cursor = hit || egg ? "pointer" : "auto";
  };
  // 배경 별인 척하는 Claude 로고: 호버하면 은하의 별처럼 라벨(미발견이면 ???)
  hoverClaudeEgg(event, allowed) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const on = allowed && hitsClaudeEgg(this.backgroundCamera, rect, event.clientX, event.clientY);
    if (!on) {
      if (this.claudeEggLabel) this.claudeEggLabel.button.hidden = true;
      return false;
    }
    if (!this.claudeEggLabel) {
      const button = document.createElement("button");
      button.type = "button";
      button.tabIndex = -1;
      button.className = "nearby-marker surface-egg-label claude-egg-label";
      const caption = createStellarCaption();
      button.append(caption);
      this.host.append(button);
      this.claudeEggLabel = { button, caption };
    }
    const { button, caption } = this.claudeEggLabel;
    const at = claudeEggScreen(this.backgroundCamera, rect);
    const hostRect = this.host.getBoundingClientRect();
    setStellarCaption(button, caption, isUndiscoveredSurfaceEgg(claudeEgg) ? "???" : claudeEgg.displayName);
    button.style.transform = `translate(${Math.round(at.x + rect.left - hostRect.left)}px, ${Math.round(at.y + rect.top - hostRect.top)}px)`;
    button.hidden = false;
    return true;
  }
  onPointerLeave = () => {
    if (this.claudeEggLabel) this.claudeEggLabel.button.hidden = true;
    this.nearby?.setHoveredObject(undefined);
    document.body.style.cursor = "auto";
  };
  onClick = (event) => {
    if (
      this.pointerDown.distanceTo(new Vector2(event.clientX, event.clientY)) > 2
    )
      return;
    // Claude 로고: 발견 처리 후 코덱스 항목을 연다(다른 선택은 하지 않는다)
    if (hitsClaudeEgg(this.backgroundCamera, this.renderer.domElement.getBoundingClientRect(), event.clientX, event.clientY)) {
      void discoverSurfaceEgg(claudeEgg).then(() => window.dispatchEvent(new CustomEvent("atlas:open-codex", {
        detail: { id: claudeEgg.id, title: claudeEgg.displayName },
      })));
      return;
    }
    if (this.cosmicActive) return;
    if (this.stellar) {
      const hit = this.pickStellar(event);
      if (hit) this.stellar.focus(hit, true);
      else store.appSettings.nearbyCalloutId = null;
      return;
    }
    if (this.nearbyActive) {
      if (this.nearby.localDragMoved) return;
      const id = this.pickNearby(event);
      if (id) this.focusNearby(id, { showCallout: true });
      else store.appSettings.nearbyCalloutId = null;
      return;
    }
    const hit = this.hit(event);
    // InstancedMesh(외곽 소위성 배치) 히트 시 instanceId로 개별 위성 이름을 복원한다.
    const bodyName = hit && (hit.object.userData.instanceBodyNames?.[hit.instanceId] ?? hit.object.userData.bodyName);
    if (bodyName) focusBody(bodyName, null, { showCallout: true });
    else if (!universeNavigationLocked.value) store.appSettings.solarCalloutBody = null;
  };
  dispose() {
    this.disposed = true;
    this.endFlight();
    this.spaceTransition?.abort();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.deepField?.dispose();
    this.cosmic?.dispose();
    this.controls.dispose();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerleave", this.onPointerLeave);
    canvas.removeEventListener("click", this.onClick);
    this.host.removeEventListener("wheel", this.onWheel, true);
    this.host.removeEventListener("pointerdown", this.onZoomDragStart, true);
    this.host.removeEventListener("pointermove", this.onZoomDragMove, true);
    this.host.removeEventListener("lostpointercapture", this.onZoomDragEnd);
    this.closeStellar();
    this.nearby?.dispose();
    this.blackHoleLens?.dispose();
    for (const cloud of this.solarGalaxy.children) {
      cloud.geometry.dispose();
      cloud.material.dispose();
    }
    this.solarGalaxyTexture?.dispose();
    store.universe.spaceId = SOLAR_SYSTEM_ID;
    this.composer?.dispose();
    this.root?.dispose();
    disposeSpacecraftTemplates(this.modelTemplates);
    this.spacecraftEnvironment?.dispose();
    this.environment?.dispose();
    this.solarSkyEnvironment?.dispose();
    this.textures.forEach((texture) => texture.dispose());
    this.stats.dom.remove();
    this.renderer.dispose();
    canvas.remove();
    document.body.style.cursor = "auto";
  }
}
