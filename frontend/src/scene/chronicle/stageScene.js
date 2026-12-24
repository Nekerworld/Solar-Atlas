// 크로니클 임무 무대: 하나의 렌더러로 세 세계를 그린다.
//  helio  : 태양 중심(1 AU = 10), 굽힌/합성 궤적
//  geo    : 지구 중심 적도 관성계(1 = 1000 km). 발사·지구–달·지구 중심 굽힌 궤적
//  window : 근접 구간(표적 반지름 = 1)
// 각 세계는 far(천체·궤적)와 near(우주선 모형) 두 장면으로 나눠 깊이 정밀도를 지킨다.
//  파일: stageShared(공용) · stageData(데이터) · stageLabels(라벨) · stageHelio/stageGeo/stageWindow(세계) · stageScene(무대·카메라)
import * as THREE from "three";
import { trackDebugRenderer } from "../../data/debugMetrics";
import { isLowQuality, isSuperLowQuality, preferences, renderPixelRatio } from "../../data/preferences";
import { resolveTexturePath } from "../textureBitmaps";
import { jdOf } from "../../utils/missionClock";
import { EARTH_R } from "./paths";
import { loadChronicleModel } from "./modelAssets";
import { hasLaunchPayload, loadLaunchPayload } from "./launchPayloadModels";
import { flightHardware } from "../../data/chronicle/flightHardware";
import { bakedMissionModels } from "./bakedMissionAssets";
import { hangarLauncherOf } from "./hangarLauncherAssets";
import { loadBakedProbe, selectChapterModel, withChapterModels } from "./bakedModelViews";
import { buildPayload, buildProbe, disposeObject, hasProbeAsset } from "./models";
import { predictConic } from "./conic";
import { shotAt } from "./director";
import { createLabels } from "./stageLabels";
import { buildHelioWorld } from "./stageHelio";
import { buildGeoWorld } from "./stageGeo";
import { plumeGround, updatePlumeGround } from "./plumeStyles";
import { createWindowWorlds } from "./stageWindow";
import { asset, V, ease, starField, ORIGIN, KEY_ORBIT, isMapView, flame, fadeObject } from "./stageShared";
import { createPanelRigs, posePanelRigs } from "./panelRigs";

export { loadStageData } from "./stageData";

// 렌더러(WebGL 문맥)는 임무 사이에 재사용한다. 임무마다 새로 만들면 지구 8K 지도(장당 약 250ms)와
// 셰이더를 매번 다시 올리느라 무대를 열 때 화면이 멈춘다
let sharedRenderer = null;
let sharedOwner = null;
const sharedTextures = new Map(); // 임무를 닫아도 GPU에 남겨 두는 지구 전역 지도
const SHARED_TEXTURE = /assets\/\dk_earth_/;
// 이미지 해독을 메인 스레드 밖에서 끝낸 ImageBitmap으로 받아 GPU 업로드를 짧게 한다
const bitmapLoader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
function stageRenderer() {
  if (!sharedRenderer || sharedRenderer.getContext().isContextLost()) {
    // low·super-low에서는 MSAA 안티앨리어싱을 꺼 GPU 부하를 낮춘다.
    sharedRenderer = trackDebugRenderer(new THREE.WebGLRenderer({ antialias: !isLowQuality(), logarithmicDepthBuffer: true }), "크로니클 무대");
    sharedTextures.clear();
  }
  return sharedRenderer;
}

// 해독한 8K 비트맵은 한 장에 100 MB가 넘는다. 닫지 않으면 임무를 많이 볼 때 메모리가 모자라 새 지도를 못 연다
function releaseTexture(texture) {
  texture.userData.released = true;
  texture.dispose();
  texture.image?.close?.();
}

// 크로니클을 닫을 때: 재사용하던 렌더러와 지구 지도를 GPU에서 내린다
export function releaseStageRenderer() {
  sharedTextures.forEach(t => { delete t.dispose; releaseTexture(t); });
  sharedTextures.clear();
  if (!sharedRenderer) return;
  sharedRenderer.dispose();
  sharedRenderer.forceContextLoss?.();
  sharedRenderer.domElement.remove();
  sharedRenderer = null;
  sharedOwner = null;
}

export function createMissionStage(host, mission, data) {
  // 팰컨 계열은 부스터 회수가 핵심이라 분리된 부스터를 흐리지 않는다
  const keepBoosters = /팰컨|falcon|스타십|starship/i.test(`${mission.lineage?.family ?? ""} ${mission.lineage?.launcher ?? ""}`);
  const fadeAfter = (obj, elapsed, start, end) => { if (!keepBoosters) fadeObject(obj, 1 - (elapsed - start) / (end - start)); };
  const renderer = stageRenderer();
  const owner = {};
  sharedOwner = owner;
  const gl = renderer.getContext();
  const pointSizeRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
  renderer.setClearColor("#02040a", 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.autoClear = false;
  renderer.setPixelRatio(renderPixelRatio());
  renderer.domElement.className = "stage-canvas";
  host.append(renderer.domElement);
  const labels = createLabels(host);
  const camera = new THREE.PerspectiveCamera(42, 1, 1e-6, 1e8);
  const nearCamera = new THREE.PerspectiveCamera();
  // 끌어서 회전, 휠·핀치로 확대. 위쪽 벡터가 장면마다 달라서(발사장의 연직 등) 직접 처리한다.
  let userAt = -1e9;
  const pointers = new Map();
  let pinch = 0;
  const canvas = renderer.domElement;
  const input = { yaw: 0, pitch: 0, zoom: 1 };
  const onDown = event => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    userAt = performance.now();
  };
  const onMove = event => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      p.x = event.clientX; p.y = event.clientY;
      const after = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && before > 0) input.zoom *= before / after;
      pinch = 1;
    } else {
      // 유니버스 태양계 화면(OrbitControls)과 같은 감도: 화면 높이만큼 끌면 한 바퀴
      const k = 2 * Math.PI / Math.max(1, canvas.clientHeight) * (preferences.universeDrag ?? 1);
      input.yaw -= (event.clientX - p.x) * k;
      input.pitch += (event.clientY - p.y) * k;
      p.x = event.clientX; p.y = event.clientY;
    }
    userAt = performance.now();
  };
  const onUp = event => { pointers.delete(event.pointerId); pinch = 0; };
  const onWheel = event => {
    event.preventDefault();
    input.zoom *= Math.exp(event.deltaY * 0.0012);
    userAt = performance.now();
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const camUp = new THREE.Vector3(0, 1, 0);
  const loader = new THREE.TextureLoader();
  const textures = new Map();
  const windowUploads = new Map();
  const windowTextures = new WeakMap();
  const texture = (path, srgb = true, deferUpload = false) => {
    const shared = SHARED_TEXTURE.test(path);
    const cache = shared ? sharedTextures : textures;
    let t = cache.get(path);
    if (!t) {
      // super-low에서는 지구·달·화성 등 공용 8K 텍스처를 1K WebP 경로로 전환하고 anisotropy=1로 올린다.
      const resolvedPath = resolveTexturePath(path);
      t = new THREE.Texture();
      t.flipY = false; // ImageBitmap은 해독할 때 이미 뒤집었다
      if (srgb) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = isSuperLowQuality() ? 1 : 4;
      bitmapLoader.load(asset(resolvedPath), bitmap => {
        if (t.userData.released) { bitmap.close?.(); return; }
        if (deferUpload && !shared) {
          // image를 먼저 붙이면 렌더러가 그 프레임에 자동으로 업로드한다.
          windowUploads.set(t, bitmap);
          return;
        }
        t.image = bitmap;
        t.needsUpdate = true;
        // 받자마자 올려 둔다: 그 텍스처가 처음 화면에 나오는 프레임에서 멈추지 않게
        if (sharedRenderer && (!disposed || shared)) sharedRenderer.initTexture(t);
      }, undefined, () => console.warn("Chronicle texture unavailable", path));
      if (shared) t.dispose = () => {}; // 무대를 정리해도 GPU에 남긴다
      cache.set(path, t);
    }
    return t;
  };
  const disposables = [];
  const stage = mission.stage;
  const craftName = mission.title.replace(/ (발사|화성 착륙|첫 시험비행|2차 발사 성공)$/, "");
  const craftColor = stage.craftColor ?? "#ffd28f";

  function uploadWindowTexture(world) {
    for (const t of windowTextures.get(world) ?? []) {
      const bitmap = windowUploads.get(t);
      if (!bitmap) continue;
      windowUploads.delete(t);
      t.image = bitmap;
      t.needsUpdate = true;
      renderer.initTexture(t);
      break;
    }
  }

  function makeWorld(name) {
    const far = new THREE.Scene();
    const near = new THREE.Scene();
    const stars = starField();
    far.add(stars);
    const sunFar = new THREE.DirectionalLight("#fff4e6", 1.6);
    const sunNear = new THREE.DirectionalLight("#fff4e6", 2.2);
    const skyNear = new THREE.HemisphereLight("#bcd4ff", "#1b1f28", 0.25);
    far.add(sunFar, sunFar.target, new THREE.AmbientLight("#26324a", 0.5));
    near.add(sunNear, sunNear.target, new THREE.AmbientLight("#3a4660", 0.7), skyNear);
    const world = { name, far, near, stars, sunFar, sunNear, skyNear, nearLights: [], update: () => {}, views: {}, readout: () => [] };
    world.setSun = dir => {
      sunFar.position.copy(dir).multiplyScalar(10);
      sunNear.position.copy(dir).multiplyScalar(10);
    };
    disposables.push(far, near);
    stageScenes.push(far, near);
    return world;
  }

  // ── KSP식 예측 궤도선: 중심 천체 기준 원뿔곡선. 중력권을 벗어나면 끝에 탈출 표시를 단다
  function orbitDisplay(world, color) {
    const MAX = 1600;
    const positions = new Float32Array(MAX * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    line.frustumCulled = false;
    line.renderOrder = 2;
    line.visible = false;
    world.far.add(line);
    (world.orbitLines ??= []).push(line);
    const marks = {};
    let cache = null;
    const mark = (key, text, title) => {
      const at = V();
      const item = labels.add(text, "soi", world.name, out => (item.on && (world.orbitFade ?? 1) >= 0.02 ? out.copy(at) : null), { always: true, title });
      item.on = false;
      marks[key] = { item, at };
      return marks[key];
    };
    return {
      line,
      mark,
      // r·v: 중심 천체 기준, origin: 중심 천체의 장면 위치
      // 궤도 요소(각운동량·에너지)가 그대로면 다시 계산하지 않는다: 매 프레임 점 수천 개를 새로 만들어
      // 쓰레기 수집(GC)이 주기적으로 프레임을 끊던 원인. 현재 위치 기준 시작점·중력권 교차는 0.25초마다 갱신한다
      update(r, v, mu, options, origin = ORIGIN, encounter = null) {
        if (!(r && v)) { this.hide(); cache = null; return null; }
        const hx = r[1] * v[2] - r[2] * v[1], hy = r[2] * v[0] - r[0] * v[2], hz = r[0] * v[1] - r[1] * v[0];
        const energy = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) / 2 - mu / Math.hypot(r[0], r[1], r[2]);
        const now = performance.now();
        const hn = Math.hypot(hx, hy, hz) || 1;
        const same = cache && cache.mu === mu && cache.minR === options?.minR && cache.maxR === options?.maxR
          && !!cache.encounter === !!encounter && now - cache.at < 250
          && Math.hypot(hx - cache.h[0], hy - cache.h[1], hz - cache.h[2]) < 1e-3 * hn
          && Math.abs(energy - cache.energy) < 1e-3 * Math.abs(cache.energy || 1);
        line.position.copy(origin); // 중심 천체 이동은 선 전체를 옮겨서 따라간다
        if (!same) {
          const conic = predictConic(r, v, mu, options);
          cache = { conic, mu, minR: options?.minR, maxR: options?.maxR, encounter: !!encounter, at: now, h: [hx, hy, hz], energy, hit: null };
          line.visible = !!conic;
          if (conic) {
            let count = conic.points.length;
            // 다른 천체의 중력권과 만나면 그 지점에서 끊는다(닫힌 궤도는 현재 위치에서 시작한다)
            if (encounter) {
              for (let i = conic.currentIndex + 1; i < count; i += 4) {
                const t = conic.timeAt(i);
                if (t < 0) continue;
                const found = encounter(conic.points[i], t);
                if (found) { cache.hit = { key: found, point: conic.points[i] }; count = i + 1; break; }
              }
            }
            const list = conic.points;
            const total = Math.min(MAX, count);
            for (let i = 0; i < total; i++) {
              const p = list[i];
              positions[i * 3] = p[0]; positions[i * 3 + 1] = p[1]; positions[i * 3 + 2] = p[2];
            }
            geometry.attributes.position.needsUpdate = true;
            geometry.setDrawRange(0, total);
          }
        }
        const { conic, hit } = cache;
        for (const key in marks) marks[key].item.on = false;
        if (!conic) { line.visible = false; return null; }
        line.visible = true;
        const show = (key, point) => {
          const m = marks[key];
          if (m && point) { m.item.on = true; m.at.set(point[0] + origin.x, point[1] + origin.y, point[2] + origin.z); }
        };
        if (hit) show(hit.key, hit.point);
        else if (conic.end === "escape") show("escape", conic.endPoint);
        return conic;
      },
      hide() { line.visible = false; for (const m of Object.values(marks)) m.item.on = false; },
    };
  }
  const vec3 = a => [a.x, a.y, a.z];

  // ── 우주선 모형(near 장면, 화면 크기 보정)
  let probeTemplate = null;
  const probes = [];
  const PROBE_AXIS = new THREE.Vector3(0, 1, 0);
  function addProbe(world, sizeHint = 1) {
    const holder = new THREE.Group();
    world.near.add(holder);
    const entry = { holder, sizeHint, world };
    probes.push(entry);
    if (probeTemplate) holder.add(probeTemplate.clone());
    return holder;
  }
  // KSP식 아이콘: 태양계처럼 넓게 보는 화면에서는 커다란 모형 대신 아이콘을 띄운다
  let iconMode = false;
  const ROVERS = new Set(["curiosity", "perseverance", "spirit", "opportunity", "lunokhod-1", "change-3", "change-4", "tianwen-1", "mars-pathfinder"]);
  const ICON_SVG = {
    probe: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 9h6v6H9z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2 10h5v4H2zM17 10h5v4h-5z" fill="currentColor" opacity=".75"/><path d="M12 9V4m-2.5 0h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    rover: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 9h14v5H5z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="17.5" r="2" fill="currentColor"/><circle cx="12" cy="17.5" r="2" fill="currentColor"/><circle cx="17" cy="17.5" r="2" fill="currentColor"/><path d="M15 9V5h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    crew: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 3l5 9v6H7v-6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="11" r="1.8" fill="currentColor"/><path d="M9 18l-2 3m8-3l2 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  };
  const iconKind = ROVERS.has(mission.id) ? "rover" : stage.cislunar?.splashdown ? "crew" : "probe";
  const addCraftIcon = (worldName, getPos) => labels.add("", "icon", worldName, out => (iconMode ? out.copy(getPos()) : null), { html: ICON_SVG[iconKind], always: true });
  const crewed = !!stage.cislunar?.splashdown;
  const apollo = mission.id.startsWith("apollo-");
  const baked = bakedMissionModels(mission.id);
  const hardware = flightHardware[mission.id];
  // 전용 비행 모형이 없으면 격납고 전시 모형으로 난다(절차 생성 로켓은 마지막 대안)
  const hangarLauncher = !baked.launcher && !hardware ? hangarLauncherOf(mission.id)?.model : null;
  const launcherKey = baked.launcher ?? hangarLauncher;
  const isSkylab = mission.id === "skylab";
  // 셰이더 미리 컴파일: 숨어 있는 객체까지 잠깐 보이게 해 컴파일해 둔다(챕터가 바뀌어 처음 보일 때 멈추지 않게).
  // 모형이 비동기로 계속 들어오므로 마지막 도착 뒤에 한 번 몰아서 한다
  const stageScenes = [];
  let prewarmTimer = 0;
  function prewarm() {
    clearTimeout(prewarmTimer);
    prewarmTimer = setTimeout(() => {
      if (disposed) return;
      for (const scene of stageScenes) {
        const hidden = [];
        scene.traverse(node => { if (!node.visible) { hidden.push(node); node.visible = true; } });
        try { renderer.compile(scene, camera); } finally { for (const node of hidden) node.visible = false; }
      }
    }, 400);
  }
  // 무대를 보여 주기 전에 기다릴 모형 적재(임무 로딩 화면 동안 모두 받아 기본 모형이 먼저 보였다 바뀌지 않게)
  const pending = [];
  const track = promise => { pending.push(Promise.resolve(promise).catch(() => {})); return promise; };
  function installModel(source, apply) {
    track(source);
    source.then(model => {
      const parts = [model].flat().filter(Boolean);
      if (disposed) { parts.forEach(part => part?.traverse && disposeObject(part)); return; }
      disposables.push(...parts);
      apply(model);
      prewarm();
    }).catch(error => { if (!disposed) console.warn("Chronicle model unavailable", error); });
  }
  const apolloCSM = apollo ? loadChronicleModel("csm") : null;
  const apolloLM = apollo && mission.id !== "apollo-8-earthrise" ? loadChronicleModel("lm") : null;
  let updateProbeHardware;
  const probeSource = crewed && (apollo || !baked.probe) ? (apolloCSM?.then(model => Object.assign(model.clone(), { userData: { size: 10 } })).catch(error => {
    console.warn("Apollo CSM fallback", error);
    return Object.assign(buildPayload({ kind: "capsule" }, null), { userData: { size: 4 } });
  }) ?? Promise.resolve(Object.assign(buildPayload({ kind: "dragon" }, null), { userData: { size: 4 } })))
    : hardware?.payload === "webbStowed"
      ? Promise.all([loadChronicleModel("webbStowed"), loadChronicleModel("webbDeployed")]).then(([folded, deployed]) => {
        const body = new THREE.Group();
        const wings = ["mirror_wing_L", "mirror_wing_R"];
        const layers = Array.from({ length: 5 }, (_, i) => "sunshield_" + i);
        const swaps = [
          [jdOf("2022-01-04 17:59"), layers],
          [jdOf("2022-01-05 16:28"), ["secondary_mirror_support"]],
          [jdOf("2022-01-07"), [wings[0]]],
          [jdOf("2022-01-08 18:17"), [wings[1]]],
        ].map(([at, names]) => ({ at, parts: names.map(name => [folded.getObjectByName(name), deployed.getObjectByName(name)]) }));
        // The deployment nodes must be shared by every presentation holder.
        // Markers and cameras follow the existing probe trajectory.
        body.add(folded, deployed);
        // Use the authored deployed panel mesh throughout the hinge travel.
        folded.getObjectByName("solar_array").visible = false;
        const animated = new Set(swaps.flatMap(row => row.parts.map(([, part]) => part)));
        animated.add(deployed.getObjectByName("solar_array"));
        deployed.traverse(node => {
          if (node.isMesh) {
            for (let target = node; target; target = target.parent) {
              if (animated.has(target)) return;
            }
            node.visible = false;
          }
        });
        body.userData.size = 11;
        const panelSpec = [{ name: "solar_panel_C", axis: [1, 0, 0], foldedAngle: Math.PI / 2 }];
        const panelRigs = new WeakMap();
        // NASA places deployment about 29 minutes after launch. The 25-second sweep is a playback approximation.
        const panelStart = jdOf("2021-12-25 12:49:12");
        updateProbeHardware = jd => {
          const progress = THREE.MathUtils.smoothstep((jd - panelStart) * 86400, 0, 25);
          for (const probe of probes) {
            const content = probe.holder.getObjectByName("webb-flight-visual");
            if (!content) continue;
            const [stowed, open] = content.children;
            let rigs = panelRigs.get(open);
            if (!rigs) {
              rigs = createPanelRigs(open, panelSpec);
              panelRigs.set(open, rigs);
            }
            posePanelRigs(rigs, progress);
            for (const { at, parts } of swaps) {
              for (const [from, to] of parts) {
                stowed.getObjectByName(from.name).visible = jd < at;
                open.getObjectByName(to.name).visible = jd >= at;
              }
            }
          }
        };
        body.name = "webb-flight-visual";
        return body;
      }).catch(() => buildProbe(stage.data, craftColor))
      : baked.probe
      ? loadBakedProbe(baked.probe).catch(() => buildProbe(stage.data ?? mission.id, craftColor))
      // 펼친 모형이 따로 있으면(파이어니어 10호) 접어 실은 발사용 모형 대신 그것을 쓴다
      : ((hasProbeAsset(stage.data ?? mission.id) ? null : loadLaunchPayload(mission.id)) ?? buildProbe(stage.data ?? mission.id, craftColor));
  const chapterModels = baked.chapters;
  const hasCraftModel = !!(baked.probe || hasProbeAsset(stage.data ?? mission.id) || hasLaunchPayload(mission.id));
  track(withChapterModels(probeSource, chapterModels)).then(model => {
    if (disposed) { disposeObject(model); return; }
    probeTemplate = model;
    disposables.push(model);
    for (const p of probes) p.holder.add(model.clone());
  });

  // 세계 생성기에 넘기는 무대 공용 값(바뀌는 값은 getter로 그때그때 읽는다)
  const ctx = {
    data, labels, texture, track, stage, hasCraftModel, chapterModels, craftName, craftColor, makeWorld, orbitDisplay, vec3, addProbe, addCraftIcon, mission, fadeAfter, camera, loader, disposables, apollo, baked, hardware, hangarLauncher, launcherKey, isSkylab, installModel, apolloCSM, apolloLM,
    textureForWorld(world, path, srgb) {
      const t = texture(path, srgb, true);
      if (!windowTextures.has(world)) windowTextures.set(world, new Set());
      windowTextures.get(world).add(t);
      return t;
    },
    get currentJd() { return currentJd; },
    get chapter() { return chapter; },
    get disposed() { return disposed; },
    get width() { return width; },
    get height() { return height; },
    get pixelWidth() { return canvas.width; },
    get pixelHeight() { return canvas.height; },
    get shot() { return shot; },
    get updateProbeHardware() { return updateProbeHardware; },
  };
  const helio = buildHelioWorld(ctx);
  const geo = buildGeoWorld(ctx);
  const windowWorld = createWindowWorlds(ctx);
  prewarm();
  // 기다릴 적재가 끝날 때까지(뒤따라 붙은 적재 포함, 최대 20초) 캔버스를 감춘다
  canvas.style.visibility = "hidden";
  const ready = (async () => {
    const deadline = performance.now() + 20000;
    let seen = 0;
    while (seen < pending.length && performance.now() < deadline) {
      const batch = pending.slice(seen);
      seen = pending.length;
      await Promise.race([Promise.all(batch), new Promise(resolve => setTimeout(resolve, Math.max(0, deadline - performance.now())))]);
    }
    if (disposed) return;
    clearTimeout(prewarmTimer);
    for (const scene of stageScenes) {
      const hidden = [];
      scene.traverse(node => { if (!node.visible) { hidden.push(node); node.visible = true; } });
      try { renderer.compile(scene, camera); } finally { for (const node of hidden) node.visible = false; }
    }
    canvas.style.visibility = "";
  })();

  // ───────────── 카메라·렌더 루프
  let currentJd = jdOf(stage.epoch ?? "2000-01-01");
  let chapter = null;
  let mode = "auto";
  let shot = null; // 점화 챕터의 지금 컷(director.js)
  let heldShot = null; // 사용자가 시점을 움직이면 그 컷이 끝날 때까지 머문다: 다음 컷부터는 다시 자동으로 이어진다
  let labelsOn = true;
  let active = null;
  let presentedWorld = null;
  let presentedChapter = null;
  const primedWindows = new WeakSet();
  let viewKey = "";
  let transition = null;
  let lastFocus = null; // 직전 프레임의 기체 위치와 시각
  let lastFocusJd = 0;
  let zoomBias = 1;
  let userZoom = 1; // zoomBias 가운데 사용자가 직접 바꾼 몫(나머지는 앞 챕터의 카메라 거리를 이어받은 몫)
  // 챕터 시점(view)별 줌 범위: 연출 거리의 몇 배까지 당기고 밀 수 있는지. 하드 리밋(넘으면 그 자리에서 멈춘다)
  const ZOOM_LIMITS = {
    pad: [0.3, 5], ascent: [0.25, 8], craft: [0.12, 20], orbit: [0.2, 10], globe: [0.35, 6],
    moon: [0.25, 8], system: [0.15, 6], default: [0.15, 10],
  };
  const zoomRange = chapter => ZOOM_LIMITS[chapter?.view] ?? ZOOM_LIMITS.default;
  const clampRange = (value, [lo, hi]) => Math.min(hi, Math.max(lo, value));
  // 사용자가 돌려 놓은 시점: 연출 시점(방향·위쪽)을 기준으로 한 상대 방향. 손을 떼도, 챕터가 바뀌어도 유지한다
  let userLocal = null;
  let held = null; // 같은 대상 챕터 전환: 목표점을 부드럽게 옮긴다
  const frameOf = (dir, up) => {
    const z = V().copy(dir).normalize();
    let x = V().crossVectors(up, z);
    if (x.lengthSq() < 1e-10) x = V().crossVectors(Math.abs(z.y) < 0.9 ? V().set(0, 1, 0) : V().set(1, 0, 0), z);
    x.normalize();
    const y = V().crossVectors(z, x);
    return new THREE.Matrix4().makeBasis(x, y, z);
  };
  // 움직임을 줄이는 설정이면 컷 사이를 날아가지 않고 짧게 어두워졌다 밝아진다
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const fadeCut = () => canvas.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: "ease-out" });
  let lastEngine = null;
  let disposed = false;
  let width = 1;
  let height = 1;
  const camTarget = V();
  const camDir = new THREE.Vector3(0, 0.4, 1).normalize();
  let camDist = 10;
  let lastViewDist = camDist;
  let lastFrame = performance.now();

  function holdShot() {
    if (shot && mode === "auto") heldShot ??= { chapter: chapter.id, shot };
  }

  function worldFor(ch) {
    if (!ch) return helio ?? geo;
    if (ch.view.startsWith("window:")) {
      const id = ch.view.slice(7);
      if (ch.engine === "deep" && data.geo) {
        // 지구 중심 굽힌 임무의 달 근접은 지구 중심 세계에서 그린다
        return windowWorld(id) ?? geo;
      }
      return windowWorld(id) ?? helio ?? geo;
    }
    if (ch.engine === "deep" && !data.geo) return helio ?? geo;
    return geo ?? helio;
  }
  function viewOf(world, ch) {
    if (!ch) return world.views.system ?? Object.values(world.views)[0];
    if (ch.view.startsWith("window:")) return world.views.window ?? world.views.system;
    return world.views[ch.view] ?? world.views.craft ?? world.views.system ?? Object.values(world.views)[0];
  }

  function resize() {
    renderer.setPixelRatio(renderPixelRatio(2));
    width = host.clientWidth || 1;
    height = host.clientHeight || 1;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  function frame() {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    if (document.hidden || (preferences.fps && now - lastFrame < 1000 / preferences.fps - 1)) return;
    if (renderer.getPixelRatio() !== renderPixelRatio(2)) resize();
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const world = worldFor(chapter);
    if (!world) return;
    const encounter = windowTextures.has(world);
    const prime = encounter && presentedWorld && presentedWorld !== world && !primedWindows.has(world)
      && canvas.style.visibility !== "hidden";
    if (prime) {
      // 새 근접 구간의 셰이더를 먼저 준비하고 실제 화면은 다음 프레임에 그린다.
      renderer.compile(world.far, camera);
      renderer.compile(world.near, nearCamera);
      primedWindows.add(world);
      return;
    }
    if (encounter && world === presentedWorld && chapter === presentedChapter) uploadWindowTexture(world);
    const cut = chapter ? shotAt(mission.id, chapter.id, currentJd) : null;
    if (!cut || (heldShot && (heldShot.chapter !== chapter.id || heldShot.shot.at !== cut.at))) heldShot = null;
    // 붙잡은 컷도 시각은 흐른다
    shot = heldShot ? { ...heldShot.shot, t: cut.t, since: cut.t - heldShot.shot.at } : cut;
    world.update(currentJd);
    const mapShot = shot?.view === "map" ? world.views.map : null;
    const departure = !mapShot && !chapter?.view.startsWith("window:") && world.departureView?.();
    const view = mapShot ? () => mapShot() : viewOf(world, chapter);
    const key = `${world.name}|${chapter?.view}|${chapter?.id}|${Boolean(departure)}|${shot?.view ?? ""}`;
    const desired = departure || view();
    if (key !== viewKey) {
      const previousEngine = lastEngine;
      const unfinished = transition;
      const sameWorld = active === world;
      // 같은 세계 안의 전환은 출발점을 기체 기준 상대 위치로 기억한다.
      // (발사 순간처럼 기체가 빠르게 움직일 때 옛 위치로 끌려가 기체를 놓치지 않도록)
      const focus = world.focusPoint?.();
      // 시간을 건너뛰면 지구 자전 · 공전으로 기체가 통째로 옮겨 간다. 기체를 보고 있었다면 카메라도 함께 옮긴 뒤 전환을 시작한다
      if (sameWorld && focus && lastFocus && Math.abs(currentJd - lastFocusJd) * 86400 > 0.5
        && camTarget.distanceTo(lastFocus) < camDist * 0.25) camTarget.add(focus).sub(lastFocus);
      // 같은 세계라도 보는 거리에 비해 아주 멀리 떨어진 대상(지구 발사대 → 달)으로는 날아가지 않는다: 가는 동안 빈 우주만 보인다
      const reachable = sameWorld && camTarget.distanceTo(desired.target) < 12 * Math.max(camDist, desired.dist);
      transition = !active || mode === "free" ? null : { from: reachable ? { target: camTarget.clone(), rel: focus ? V().subVectors(camTarget, focus) : null, dist: camDist, dir: camDir.clone(), up: camUp.clone() } : { target: desired.target.clone(), dist: desired.dist * 5, dir: desired.dir.clone(), up: (desired.up ?? new THREE.Vector3(0, 1, 0)).clone() }, t: 0, duration: !reachable ? 1.3 : shot ? 2.4 : 1.6 };
      if (shot && reducedMotion?.matches) { transition = null; fadeCut(); }
      // 처음 들어올 때는 줌인 연출 없이 바로 그 자리에서 시작한다
      if (!active) { camTarget.copy(desired.target); camDir.copy(desired.dir); camDist = desired.dist; camUp.copy(desired.up ?? new THREE.Vector3(0, 1, 0)); }
      if (!sameWorld) {
        if (active && mode === "free") camDist *= desired.dist / Math.max(lastViewDist, 1e-12);
        camTarget.copy(desired.target);
      }
      // 발사 챕터끼리(대기→상승→분리) 넘어갈 때는 사용자가 맞춘 줌을 유지한다
      const keepZoom = sameWorld && chapter?.engine === "launch" && previousEngine === "launch";
      // 다음 챕터도 같은 대상을 비추면(부스터 감속→착륙, 발사대→상승처럼) 전환 연출 없이 지금 시점을 그대로 잇는다:
      // 새 목표점이 지금 카메라가 보는 점 가까이(보는 거리의 30% 안)에 있으면 같은 대상으로 본다
      // 탐사선 바로 뒤에 서는 시점(follow)은 이어받지 않는다: 앞 챕터의 방향에 머물면 그사이 옮겨 간 탐사선이 화면 밖으로 나간다
      // 착륙 장면은 낙하산이 펴지면서 보는 거리가 스스로 달라진다. 그 사이를 건너뛰면 이어받지 않는다(작은 낙하산 거리로 큰 낙하산을 보면 기체가 화면 밖으로 나간다)
      const landingSkip = chapter?.view === "touchdown" && Math.abs(currentJd - lastFocusJd) * 86400 > 30;
      const sameTarget = sameWorld && mode === "auto" && !departure && !desired.follow && !landingSkip && camDist > 0
        && camTarget.distanceTo(desired.target) < Math.min(camDist, desired.dist) * 0.3
        // 연출 거리가 크게 다르면(지구 전체 → 우주선) 이어받지 않는다: 이어받으면 기체가 점으로만 보인다
        && Math.abs(Math.log(camDist / desired.dist / userZoom)) < Math.log(2.5);
      viewKey = key;
      active = world;
      if (sameTarget && unfinished) {
        // 전환이 덜 끝난 채 같은 대상의 챕터로 넘어오면 그 전환을 마저 이어 간다(중간 각도에서 굳지 않게)
        transition = unfinished;
      } else if (sameTarget) {
        transition = null;
        zoomBias = camDist / Math.max(desired.dist, 1e-12);
        // 방향을 고정하는 시점(lock)이면 지금 방향을 새 시점 기준 상대 방향으로 기억해 그대로 둔다
        if (desired.lock) userLocal = V().copy(camDir).applyMatrix4(new THREE.Matrix4().copy(frameOf(desired.dir, desired.up ?? new THREE.Vector3(0, 1, 0))).invert()).normalize();
        held = { gap: V().subVectors(camTarget, desired.target), t: 0 };
      } else zoomBias = userZoom = keepZoom ? userZoom : 1;
    }
    const focusNow = world.focusPoint?.();
    lastFocus = focusNow ? (lastFocus ?? V()).copy(focusNow) : null;
    lastFocusJd = currentJd;
    lastEngine = chapter?.engine;
    lastViewDist = desired.dist;
    let target = desired.target;
    zoomBias = clampRange(zoomBias, zoomRange(chapter));
    let dist = desired.dist * zoomBias;
    // 같은 대상으로 이어진 챕터: 목표점 차이(대상 안의 다른 지점)만 천천히 메운다
    if (held) {
      held.t = Math.min(1, held.t + dt / 2.5);
      // 전환 순간의 목표점 차이만 새 목표를 따라가며 줄인다(빠르게 떨어지는 부스터도 놓치지 않는다)
      target = V().copy(desired.target).addScaledVector(held.gap, 1 - ease(held.t));
      if (held.t >= 1) held = null;
    }
    let upv = desired.up ?? new THREE.Vector3(0, 1, 0);
    const baseFrame = frameOf(desired.dir, upv);
    let dir = userLocal && mode === "auto" ? V().copy(userLocal).applyMatrix4(baseFrame).normalize() : desired.dir;
    const moving = !!transition; // 전환이 끝나는 프레임에도 최종 방향을 넣는다(중간에 지면에 밀린 각도로 굳지 않게)
    if (transition) {
      transition.t += dt / transition.duration;
      const s = ease(Math.min(1, transition.t));
      const focus = transition.from.rel && world.focusPoint?.();
      const fromTarget = focus ? V().addVectors(focus, transition.from.rel) : transition.from.target;
      const goal = dist;
      const start = transition.from.dist;
      dist = Math.exp(Math.log(start) + (Math.log(goal) - Math.log(start)) * s);
      // 크게 당기거나 밀 때는 목표점을 거리와 같은 비율로 옮긴다: 따로 움직이면 도중에 대상이 화면 밖으로 나간다
      const zooming = Math.abs(Math.log(goal / start)) > Math.log(4);
      target = V().copy(fromTarget).lerp(desired.target, zooming ? (start - dist) / (start - goal) : s);
      dir = V().copy(transition.from.dir).lerp(desired.dir, s).normalize();
      upv = V().copy(transition.from.up ?? upv).lerp(upv, s).normalize();
      if (transition.t >= 1) transition = null;
    }
    const userActive = now - userAt < 5000;
    camTarget.copy(target);
    if (mode === "auto") {
      // 고정 시점은 연출 방향(사용자가 돌려 놓았으면 그만큼 돌린 방향)을 따라간다. 원래 각도로 되돌리지 않는다
      if (moving || desired.lock) camDir.copy(dir);
      camDist = dist;
    }
    // 롤 잠금: 끌거나 조작하는 동안에는 화면의 위쪽을 고정하고, 손을 뗀 뒤에 천천히 연출 값으로 돌아간다
    if (moving) camUp.copy(upv);
    else if (mode === "auto" && !(pointers.size > 0 || userActive)) camUp.lerp(upv, Math.min(1, dt * 1.5)).normalize();
    // 사용자 입력: 위쪽 벡터 기준 좌우 회전, 오른쪽 축 기준 상하 회전
    // 관성 없음: 쌓인 드래그 회전량을 그 프레임에 모두 적용한다(마우스가 움직인 만큼만 돈다)
    if (Math.abs(input.yaw) > 1e-6 || Math.abs(input.pitch) > 1e-6) {
      const yaw = input.yaw;
      const pitch = input.pitch;
      input.yaw = 0;
      input.pitch = 0;
      userAt = now;
      holdShot();
      camDir.applyAxisAngle(camUp, yaw);
      const right = V().crossVectors(camUp, camDir).normalize();
      const next = V().copy(camDir).applyAxisAngle(right, -pitch);
      if (Math.abs(next.dot(camUp)) < 0.995) camDir.copy(next);
      camDir.normalize();
      if (mode === "auto") userLocal = V().copy(camDir).applyMatrix4(new THREE.Matrix4().copy(baseFrame).invert()).normalize();
    }
    if (input.zoom !== 1) {
      holdShot();
      const range = zoomRange(chapter);
      if (mode === "auto") {
        const before = zoomBias;
        zoomBias = clampRange(zoomBias * input.zoom, range);
        userZoom *= zoomBias / before;
        camDist = transition ? camDist * input.zoom : desired.dist * zoomBias;
      } else camDist = clampRange(camDist * input.zoom / desired.dist, range) * desired.dist;
      input.zoom = 1;
    }
    camera.up.copy(camUp);
    camera.position.copy(camTarget).addScaledVector(camDir, camDist);
    // 지구 장면: 카메라가 지표면 아래로 내려가지 않게(지표 위 2 m까지만)
    if (worldFor(chapter)?.name === "geo") {
      const floor = EARTH_R + 2e-6;
      const r = camera.position.length();
      if (r < floor && r > 0) {
        camera.position.multiplyScalar(floor / r);
        // 다음 프레임에도 같은 자리에서 시작하도록 방향과 거리를 맞춘다
        const off = V().subVectors(camera.position, camTarget);
        if (off.lengthSq() > 0) { camDist = off.length(); camDir.copy(off).normalize(); }
      }
    }
    camera.lookAt(camTarget);
    const fov = mode === "free" ? camera.fov : desired.fov ?? 42;
    // 망원 시점은 화각이 1도보다 훨씬 좁다: 차이가 아니라 비율로 견준다
    if (Math.abs(camera.fov / fov - 1) > 0.001) { camera.fov = desired.cut ? fov : camera.fov * (fov / camera.fov) ** Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    const mapView = isMapView(desired, world.name, chapter, !!departure);
    // 탐사선 모형: 화면에서 보이는 크기로
    for (const p of probes) {
      const d = camera.position.distanceTo(p.holder.position);
      const selected = selectChapterModel(p.holder, chapter?.id, currentJd);
      const size = selected?.userData.size ?? probeTemplate?.userData.size ?? 3;
      // 태양계 궤도 장면에서는 탐사선이 천체와 궤도선을 가리지 않도록 작게 표시한다.
      const helioCloseup = world.name === "helio" && desired.lock && !departure && chapter?.view === "craft";
      const radiusRatio = desired.probeRadiusRatio ?? (world.name === "helio" ? (helioCloseup ? 0.095 : departure ? 0.055 : chapter?.view === "craft" ? 0.1 : 0.012) : 0.04);
      p.holder.userData.visualRadius = radiusRatio * d;
      p.holder.scale.setScalar(p.holder.userData.fixedVisualScale ?? p.holder.userData.visualRadius / size);
      // 자세: 기체 축(+Y, 발사 때 위쪽 = 추력 방향)이 진행 방향(prograde)을 향하게.
      // 위치 변화로 속도 방향을 얻고, 시간을 되감는 중이면 반대로 뒤집는다. 멈춰 있으면 자세를 유지한다.
      if (p.holder.userData.velocity) {
        const velocity = p.holder.userData.velocity;
        if (!p.holder.userData.ownAttitude && velocity.lengthSq() > 1e-24) {
          p.holder.quaternion.setFromUnitVectors(PROBE_AXIS, V().copy(velocity).normalize());
        }
      } else {
        const prev = p.prevPos ??= p.holder.position.clone();
        const prevJd = p.prevJd ?? currentJd;
        const move = V().subVectors(p.holder.position, prev);
        const step = currentJd - prevJd;
        if (!p.holder.userData.ownAttitude && step !== 0 && move.lengthSq() > 1e-24) {
          move.normalize();
          if (step < 0) move.negate();
          const goal = new THREE.Quaternion().setFromUnitVectors(PROBE_AXIS, move);
          // 장면이 크게 건너뛰면 바로 맞추고, 평소엔 부드럽게 돌린다
          if (!p.oriented) { p.holder.quaternion.copy(goal); p.oriented = true; }
          else p.holder.quaternion.slerp(goal, Math.min(1, dt * 4));
        }
        prev.copy(p.holder.position);
        p.prevJd = currentJd;
      }
      // KSP 지도 화면처럼: 궤도를 넓게 보는 지구 장면에서 카메라가 1,500 km 넘게 떨어져 있으면 모형 대신 아이콘과 궤도선만 보인다
      p.farIcon = mapView && world.name === "geo" && p.world === world && d > 1.5;
      p.holder.visible = p.world === world && p.holder.userData.flightVisible !== false && !!desired.probe && !desired.icon && !p.farIcon;
    }
    plumeGround.enabled = false;
    world.updateGroundShadows?.();
    iconMode = mapView && (!!desired.icon || !!world.mapIcons || probes.some(p => p.farIcon && p.world === world));
    // 모형을 보는 챕터에서는 궤도선·빛점을 숨긴다. 넓게 보는 챕터에서도 당겨서 모형이 보이면 흐려진다
    {
      let shown = desired.probe && !desired.icon && probes.some(p => p.world === world && !p.farIcon) ? 1 : 0;
      if (!shown && world.craftSize && world.focusPoint) {
        const size = world.craftSize();
        const pos = world.focusPoint();
        if (size && pos) {
          const px = size / Math.max(1e-12, camera.position.distanceTo(pos)) * height / (2 * Math.tan(camera.fov * Math.PI / 360));
          shown = THREE.MathUtils.smoothstep(px, 3, 12);
        }
      }
      // 모형이 화면에 보이는 동안에는 아이콘을 띄우지 않는다
      if (shown > 0.3) iconMode = false;
      // 근접 통과·궤도 진입처럼 궤도가 핵심인 장면은 확대해도 궤도선을 남긴다
      const keyOrbit = KEY_ORBIT.test(`${chapter?.id ?? ""} ${chapter?.title ?? ""}`) && chapter?.engine !== "launch";
      const goal = mapView ? Math.max(1 - shown, keyOrbit ? 0.8 : 0) : 0;
      world.orbitFade = world.orbitFade === undefined ? goal : world.orbitFade + (goal - world.orbitFade) * Math.min(1, dt * 4);
      const fade = world.orbitFade;
      for (const line of world.orbitLines ?? []) { line.material.opacity = 0.9 * fade; if (fade < 0.02) line.visible = false; }
      for (const line of world.fadeLines ?? []) {
        line.userData.baseOpacity ??= line.material.opacity;
        line.material.opacity = line.userData.baseOpacity * fade;
        line.material.visible = fade >= 0.02;
      }
      for (const marker of world.craftMarkers ?? []) {
        // 기체 빛점은 지형·천체에 가리지 않고 항상 맨 위에 그린다
        if (marker.material.depthTest) { marker.material.depthTest = false; marker.renderOrder = 10; }
        marker.material.opacity = iconMode ? 0 : fade;
        // 지구 장면의 빛점은 장면 갱신에서 따로 켜고 끈다
        const base = marker.userData.gone === undefined ? true : marker.visible;
        marker.visible = base && fade >= 0.02 && !iconMode;
      }
    }
    world.stars.position.copy(camera.position);
    world.stars.scale.setScalar(camDist * 1e4 + 1);
    const daylight = world.sky?.(camera.position) ?? 0;
    renderer.setClearColor("#02040a", 1);
    world.stars.material.opacity = 0.8 * Math.max(0, 1 - daylight * 2.5);
    renderer.clear();
    camera.near = Math.max(1e-9, camDist * 1e-4);
    camera.far = Math.max(1e4, camDist * 1e6);
    camera.updateProjectionMatrix();
    renderer.render(world.far, camera);
    renderer.clearDepth();
    // At spacecraft distances the log-depth shader otherwise loses precision near 1 + viewZ,
    // because the geocentric metre is only 1e-6 scene units. Rescale only the near render pass.
    const nearScale = 1 / Math.max(camDist, 1e-6);
    nearCamera.copy(camera, false);
    nearCamera.position.multiplyScalar(nearScale);
    nearCamera.near = Math.max(1e-10, camDist * 1e-3) * nearScale;
    nearCamera.far = Math.max(camDist * 1e4, 1e-3) * nearScale;
    nearCamera.updateProjectionMatrix();
    world.near.scale.setScalar(nearScale);
    // 점광원이 닿는 거리는 장면 배율을 따라가지 않으므로 직접 맞춘다
    for (const light of world.nearLights) light.distance = (light.userData.range ?? 0) * nearScale;
    updatePlumeGround(nearCamera, renderer.domElement.height, pointSizeRange);
    renderer.render(world.near, nearCamera);
    world.near.scale.setScalar(1);
    if (encounter) primedWindows.add(world);
    presentedWorld = world;
    presentedChapter = chapter;
    labels.update(camera, world.name, width, height, labelsOn);
  }
  let raf = requestAnimationFrame(frame);

  return {
    setTime(jd, ch) { currentJd = jd; chapter = ch; },
    setMode(value) {
      mode = value;
      heldShot = null;
      zoomBias = userZoom = 1;
      userLocal = null; // 자동 카메라를 다시 고르면 연출 시점으로 돌아간다
      transition = mode === "auto" ? { from: { target: camTarget.clone(), dist: camDist, dir: camDir.clone() }, t: 0, duration: 1.2 } : null;
    },
    setLabels(value) { labelsOn = value; },
    setPaused(value) { flame.paused = !!value; },
    readout() {
      const world = worldFor(chapter);
      return world ? world.readout() : [];
    },
    // 엔진 소리 크기(0~1): 발사 장면에서 엔진이 켜져 있을 때, 카메라가 가까울수록
    engineLevel() {
      const world = worldFor(chapter);
      if (!world?.engineLevel) return 0;
      return world.engineLevel(camDist);
    },
    // 격납고 발사체 모형의 페어링 분리 시각(JD). 전용 비행 데이터가 있는 임무는 이벤트 목록이 맡는다
    fairingJd() {
      return worldFor(chapter)?.fairingJd ?? null;
    },
    // 기체 주변 공기 비율(1 대기 ~ 0 진공): 진공에서는 굉음 대신 기체 진동음으로 바꾼다
    engineAir() {
      const world = worldFor(chapter);
      return world?.engineAir ? world.engineAir() : 1;
    },
    attitude() {
      const world = worldFor(chapter);
      return world?.attitude ? world.attitude() : null;
    },
    altitude() {
      const world = worldFor(chapter);
      return world?.altitude ? world.altitude() : null;
    },
    worldName() { return worldFor(chapter)?.name ?? ""; },
    // 사용자가 시점을 움직여 컷의 자동 전환이 멈춰 있는지
    mapShown() { return mode === "auto" && shot?.view === "map"; },
    ready,
    resize,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      labels.dispose();
      for (const scene of disposables) if (scene?.traverse) disposeObject(scene);
      clearTimeout(prewarmTimer);
      for (const bitmap of windowUploads.values()) bitmap.close?.();
      windowUploads.clear();
      textures.forEach(releaseTexture);
      // 렌더러는 다음 임무가 다시 쓴다. 그새 다음 무대가 캔버스를 가져갔으면 떼지 않는다
      renderer.renderLists.dispose();
      if (sharedOwner === owner) renderer.domElement.remove();
    },
  };
}

