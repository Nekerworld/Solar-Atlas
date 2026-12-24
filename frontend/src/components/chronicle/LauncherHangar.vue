<script setup>
import { confirmExternalLink } from "../../data/externalLink";
import { atlasContext, atlasLinkRequest } from "../../data/viewMode";
// 발사체 격납고: 타임라인 대신 실제 발사체 모형을 돌려 보며, 발사체마다 계열·계획·임무·발사 기록과 링크를 모아 본다.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { bakedMissionModels } from "../../scene/chronicle/bakedMissionAssets";
import { chronicleAssets } from "../../scene/chronicle/modelAssets";
import { hangarLauncherOf } from "../../scene/chronicle/hangarLauncherAssets";
import { FIRSTS, NATIONAL_FIRSTS } from "../../utils/chronicleGraph";
import { MISSION_BLURBS } from "../../data/chronicle/blurbs";
import { missionVideo } from "../../data/chronicle/videos";

const props = defineProps({
  missions: { type: Array, required: true },
  countries: { type: Object, required: true },
  query: { type: String, default: "" },
});
const emit = defineEmits(["open"]);

// 임무 카드(타임라인과 같은 시각 언어): 왼쪽 레인 색 줄, 국기·날짜, 금/은 최초 배지, 사진이 있으면 16:9 썸네일
const FLAG_BASE = `${import.meta.env.BASE_URL}data/chronicle/flags/`;
const PHOTO_BASE = `${import.meta.env.BASE_URL}data/chronicle/photos/`;
const FLAGS = new Set(["ae", "ca", "ch", "cn", "de", "eg", "eu", "fr", "gb", "ger", "il", "in", "ir", "jp", "kp", "kr", "ru", "su", "us"]);
const photos = shallowRef({});
fetch(`${PHOTO_BASE}SOURCE.json`).then(r => (r.ok ? r.json() : {})).then(data => { photos.value = data; }).catch(() => {});
const flagsOf = mission => mission.countries.filter(code => FLAGS.has(code)).slice(0, 3);
const thumbOf = mission => {
  const photo = photos.value[mission.id];
  return photo?.file ? `${PHOTO_BASE}${photo.file}` : null;
};
// 16:9로 자를 때 중요한 부분이 남게: 세로 사진(인물 등)은 위쪽(얼굴), 가로 사진은 가운데를 기준으로 자른다.
// SOURCE.json에 focus(예: "50% 30%")가 있으면 그것을 쓴다.
const thumbFocus = mission => {
  const photo = photos.value[mission.id];
  if (photo?.focus) return photo.focus;
  const ratio = (photo?.h ?? 9) / (photo?.w ?? 16);
  return ratio > 0.9 ? "50% 18%" : ratio > 0.62 ? "50% 35%" : "50% 50%";
};
const videoOf = missionVideo;
const badgesOf = mission => [
  FIRSTS[mission.id] && { kind: "world", text: `★ ${FIRSTS[mission.id]}` },
  NATIONAL_FIRSTS[mission.id] && { kind: "national", text: NATIONAL_FIRSTS[mission.id] },
].filter(Boolean);

// 발사체 파일이 임무 표에 없는(직접 만든 발사 장면) 임무의 모형
const MISSION_MODEL = {
  "apollo-8-earthrise": "saturn", "apollo-11": "saturn", "apollo-13": "saturn", "apollo-17": "saturn",
  skylab: "skylabSaturn", "sts-1": "columbiaSts1", hubble: "discovery", galileo: "atlantis", chandra: "columbia_sts93",
  "voyager-1": "titanVoyager", "voyager-2": "titanVoyager", jwst: "arianeWebb", "chandrayaan-3": "lvm3m4",
  "osiris-rex": "atlas411", curiosity: "atlas541", perseverance: "atlas541", juno: "atlas551",
  "new-horizons-pluto": "atlas551",
};
const modelOf = id => {
  const key = hangarLauncherOf(id)?.model ?? bakedMissionModels(id).launcher ?? MISSION_MODEL[id];
  return key && Object.hasOwn(chronicleAssets, key) ? key : null;
};

// 격납고에서는 같은 로켓의 세부 형상·표기 차이를 하나로 묶는다(임무 데이터의 lineage는 그대로 둔다).
const LAUNCHER_MERGE = [
  [/^누리호/, "누리호"],
  [/^팰컨 9/, "팰컨 9"],
  [/^델타 II(?! ?I)/, "델타 II"],
  [/^아틀라스 V /, "아틀라스 V"],
  [/^아리안 5/, "아리안 5"],
  [/^아리안 4/, "아리안 4"],
  [/^새턴 V/, "새턴 V"],
  [/^프로톤-K/, "프로톤-K"],
  [/^몰니야/, "몰니야"],
  [/^창정 2F/, "창정 2F"],
  [/^창정 5/, "창정 5"],
  [/^(GSLV Mk III|LVM3)/, "LVM3 (GSLV Mk III)"],
  [/우주왕복선|STS-/, "우주왕복선"],
];
const FAMILY_MERGE = { "누리 계열": "누리호", "PSLV 계열": "ISRO 발사체", "GSLV 계열": "ISRO 발사체", "소유스 계열": "R-7 계열", "뮤 계열": "일본 고체 로켓" };
const mergeName = name => LAUNCHER_MERGE.find(([re]) => re.test(name))?.[1] ?? name;
// 민간 발사체는 나라 대신 "회사 (나라)"로 적는다
const OPERATOR = [
  [/^(팰컨|슈퍼 헤비|스타십)/, "스페이스X (미국)"],
  [/^일렉트론/, "로켓랩 (미국·뉴질랜드)"],
  [/^뉴 셰퍼드/, "블루 오리진 (미국)"],
  [/VSS|스페이스십/, "버진 갤럭틱 (미국)"],
];

const launchers = computed(() => {
  const map = new Map();
  for (const mission of [...props.missions].sort((a, b) => a.timelineDate.localeCompare(b.timelineDate))) {
    const raw = mission.lineage?.launcher;
    if (!raw) continue;
    const name = mergeName(raw);
    const family = mission.lineage?.family ?? "기타";
    if (!map.has(name)) map.set(name, { name, family: FAMILY_MERGE[family] ?? family, missions: [], model: null, variants: new Map(), countries: new Set() });
    const entry = map.get(name);
    entry.missions.push(mission);
    const model = modelOf(mission.id);
    entry.model ??= model;
    if (model && !entry.variants.has(model)) {
      entry.variants.set(model, hangarLauncherOf(mission.id)?.name ?? raw);
    }
    mission.countries.forEach(code => entry.countries.add(code));
  }
  return [...map.values()];
});
const families = computed(() => {
  const groups = new Map();
  for (const launcher of launchers.value) {
    if (!groups.has(launcher.family)) groups.set(launcher.family, []);
    groups.get(launcher.family).push(launcher);
  }
  return [...groups.entries()].map(([family, list]) => ({ family, list }));
});

const visibleFamilies = computed(() => {
  const q = props.query.trim().toLowerCase();
  if (!q) return families.value;
  return families.value.map(f => ({ ...f, list: f.list.filter(l => `${l.name} ${l.family} ${l.missions.map(m => m.title).join(" ")}`.toLowerCase().includes(q)) })).filter(f => f.list.length);
});
const selected = shallowRef(null);
watch(launchers, list => { if (!selected.value) selected.value = list.find(l => l.model) ?? list[0]; }, { immediate: true });

const variantKey = shallowRef(null);
const selectedModel = computed({
  get() {
    const launcher = selected.value;
    return launcher?.variants.has(variantKey.value) ? variantKey.value : launcher?.model;
  },
  set(key) { variantKey.value = key; },
});
const showVariants = computed(() => selected.value?.variants.size > 1
  && [...selected.value.variants.keys()].some(key => key.startsWith("hangar-") || key === "columbia_sts93"));
// 아틀라스 맥락: 격납고에서 고른 발사체(형식을 고르면 그 형식 이름)
watch([selected, selectedModel], () => {
  const launcher = selected.value;
  const variant = launcher?.variants.get(selectedModel.value);
  atlasContext.chronicle = launcher ? { name: variant && variant !== launcher.name ? `${launcher.name} (${variant})` : launcher.name } : null;
}, { immediate: true });
onBeforeUnmount(() => { atlasContext.chronicle = null; });
// 아틀라스 답변의 발사체 링크: 이름(합친 이름이든 임무에 적힌 원래 이름이든)으로 찾아 고른다.
watch([() => atlasLinkRequest.hangar, launchers], ([request, list]) => {
  if (!request || !list.length) return;
  atlasLinkRequest.hangar = null;
  const launcher = list.find(item => item.name === request || item.missions.some(mission => mission.lineage?.launcher === request));
  if (launcher) selectLauncher(launcher);
}, { immediate: true });
function selectLauncher(launcher) {
  if (launcher === selected.value) return;
  variantKey.value = null;
  selected.value = launcher;
}

const programs = computed(() => [...new Set(selected.value?.missions.map(m => m.lineage?.program).filter(Boolean) ?? [])]);
const span = computed(() => {
  const list = selected.value?.missions ?? [];
  if (!list.length) return "";
  const a = list[0].timelineDate.slice(0, 4), b = list.at(-1).timelineDate.slice(0, 4);
  return a === b ? a : `${a}–${b}`;
});
const wiki = name => `https://ko.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(name.replace(/\s*\(.*\)$/, ""))}`;
const countryNames = launcher => OPERATOR.find(([re]) => re.test(launcher.name))?.[1]
  ?? [...launcher.countries].map(code => props.countries[code]?.name ?? code).join(" · ");

// ── 3D 모형 보기
const host = ref(null);
const status = ref("");
let viewer = null;
// 확대 상태(실제 길이 인디케이터·세로 위치)와 위아래 이동 안내
const view = ref({ zoomed: false, barPx: 0, barLabel: "", heightM: 0, focusM: 0 });
const guideShown = ref(false);
let guideTimer = 0;
const GUIDE_KEY = "solarAtlas.hangar.verticalGuide";
function onViewChange(next) {
  const wasZoomed = view.value.zoomed;
  view.value = next;
  // 처음 확대했을 때 한 번(그리고 세션마다 최대 3번) 위아래 이동 방법을 잠깐 띄운다
  if (next.zoomed && !wasZoomed) {
    const seen = Number(sessionStorage.getItem(GUIDE_KEY) ?? 0);
    if (seen < 3) {
      sessionStorage.setItem(GUIDE_KEY, String(seen + 1));
      guideShown.value = true;
      clearTimeout(guideTimer);
      guideTimer = setTimeout(() => { guideShown.value = false; }, 5200);
    }
  }
}
const metres = value => (value >= 100 ? Math.round(value) : value >= 10 ? value.toFixed(0) : value.toFixed(1));
async function createViewer() {
  const THREE = await import("three");
  const { OrbitControls } = await import("three-stdlib");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.value.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);
  scene.add(new THREE.HemisphereLight("#dfe9ff", "#2a2118", 1.6));
  const sun = new THREE.DirectionalLight("#fff3e0", 2.4);
  sun.position.set(30, 60, 40);
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: "#0e1a2c", transparent: true, opacity: 0.35, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.8;
  // 오른쪽 버튼·이동(pan)은 직접 처리한다: 포커스는 항상 모형의 바닥~꼭대기를 잇는 세로축 위에만 있다
  controls.enablePan = false;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: -1 };
  let model = null;
  let raf = 0;
  let height = 1;
  let home = null; // { target, position } 전체 보기
  const canvas = renderer.domElement;
  const tmp = new THREE.Vector3();
  const pixelHeight = () => canvas.clientHeight || 1;
  const metresPerPixel = () => 2 * camera.position.distanceTo(controls.target) * Math.tan(camera.fov * Math.PI / 360) / pixelHeight();
  // 카메라와 포커스를 같은 양만큼 세로로만 옮긴다(포커스는 축 위 0~높이 사이)
  const shiftY = dy => {
    const next = Math.min(height, Math.max(0, controls.target.y + dy));
    const moved = next - controls.target.y;
    if (!moved) return;
    controls.target.set(0, next, 0);
    camera.position.y += moved;
  };
  const stopSpin = () => { controls.autoRotate = false; flight = null; };
  // 오른쪽 버튼 드래그: 위아래 이동(드래그 방향으로 모형이 따라오게)
  let drag = null;
  const onPointerDown = event => {
    if (event.button !== 2) return;
    event.preventDefault();
    stopSpin();
    drag = { id: event.pointerId, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = "ns-resize";
  };
  const onPointerMove = event => {
    if (drag?.id !== event.pointerId) return;
    const dy = event.clientY - drag.y;
    drag.y = event.clientY;
    shiftY(dy * metresPerPixel());
  };
  const onPointerUp = event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    canvas.style.cursor = "";
  };
  const onContextMenu = event => event.preventDefault();
  // 휠: Shift+휠은 위아래 이동, 그냥 휠은 커서가 가리키는 높이 쪽으로 확대(포커스는 축을 따라 그 높이로 따라감)
  const ray = new THREE.Raycaster();
  const onWheel = event => {
    if (!model) return;
    stopSpin();
    if (event.shiftKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const delta = event.deltaY || event.deltaX;
      shiftY(-Math.sign(delta) * Math.min(Math.abs(delta), 120) * metresPerPixel() * 0.8);
      return;
    }
    if (event.deltaY >= 0) return; // 축소는 기본 동작 그대로
    // 전체 보기에서 처음 확대할 때는 기존처럼 모형 중앙으로 다가간다. 이미 확대한 뒤부터 커서 높이를 따라간다.
    if (!home || camera.position.distanceTo(controls.target) >= home.distance * 0.7) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: ((event.clientX - rect.left) / rect.width) * 2 - 1, y: -((event.clientY - rect.top) / rect.height) * 2 + 1 }, camera);
    // 카메라를 향한, 세로축을 지나는 평면과 만나는 높이
    const normal = tmp.copy(camera.position).setY(0).normalize();
    const plane = new THREE.Plane(normal, 0);
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (hit) shiftY((hit.y - controls.target.y) * 0.18);
  };
  // 방향키 ↑/↓: 누르고 있는 동안 부드럽게 이동
  const keys = new Set();
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "") || document.activeElement?.isContentEditable;
  const onKeyDown = event => {
    if ((event.key !== "ArrowUp" && event.key !== "ArrowDown") || typing() || !model || !host.value?.isConnected) return;
    event.preventDefault();
    stopSpin();
    keys.add(event.key);
  };
  const onKeyUp = event => keys.delete(event.key);
  // 더블클릭: 전체 보기로 부드럽게 돌아간다(지금 보는 방향은 유지하고 거리·높이만 ease-in-out)
  let flight = null;
  const onDoubleClick = () => {
    if (!home) return;
    const fromTarget = controls.target.clone();
    const offset = camera.position.clone().sub(fromTarget);
    const fromDist = offset.length();
    const fromPolar = Math.acos(Math.min(1, Math.max(-1, offset.y / (fromDist || 1))));
    const homeOffset = home.position.clone().sub(home.target);
    const toPolar = Math.acos(homeOffset.y / homeOffset.length());
    const azimuth = Math.atan2(offset.x, offset.z);
    flight = { start: performance.now(), duration: 900, fromTarget, fromDist, fromPolar, toPolar, azimuth };
    drag = null;
    keys.clear();
  };
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const fly = now => {
    const f = flight;
    const t = Math.min(1, (now - f.start) / f.duration);
    const k = ease(t);
    const dist = f.fromDist + (home.distance - f.fromDist) * k;
    const polar = f.fromPolar + (f.toPolar - f.fromPolar) * k;
    controls.target.lerpVectors(f.fromTarget, home.target, k);
    camera.position.set(Math.sin(polar) * Math.sin(f.azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(f.azimuth)).multiplyScalar(dist).add(controls.target);
    if (t >= 1) { flight = null; controls.autoRotate = true; }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("contextmenu", onContextMenu);
  canvas.addEventListener("dblclick", onDoubleClick);
  canvas.addEventListener("pointerdown", event => { if (event.button === 0) stopSpin(); });
  host.value.addEventListener("wheel", onWheel, { capture: true, passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => keys.clear());
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host.value ?? {};
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host.value);
  resize();
  // 실제 길이 인디케이터: 화면 약 90px에 해당하는 길이를 1·2·5×10ⁿ m로 맞춘다
  let lastReport = "";
  const report = () => {
    if (!model || !home) return;
    const mpp = metresPerPixel();
    const raw = mpp * 90;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const nice = [1, 2, 5, 10].map(n => n * pow).find(n => n >= raw * 0.75) ?? raw;
    const zoomed = camera.position.distanceTo(controls.target) < home.distance * 0.7;
    const next = { zoomed, barPx: Math.round(nice / mpp), barLabel: nice >= 1 ? `${+nice.toFixed(1)} m` : `${Math.round(nice * 100)} cm`, heightM: height, focusM: controls.target.y };
    const key = `${zoomed}|${next.barPx}|${next.barLabel}|${next.focusM.toFixed(1)}`;
    if (key !== lastReport) { lastReport = key; onViewChange(next); }
  };
  // 깊이 정밀도: near를 카메라 거리에 맞춰 올려 1~2cm 간격의 덧판(방열타일·탱크 이음매)이 깜빡이지 않게 한다
  let last = performance.now();
  let separation = null;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (separation) separation.update(dt);
    if (flight) fly(now);
    else if (keys.size) {
      const speed = camera.position.distanceTo(controls.target) * 0.9; // 초당 보이는 화면 높이의 절반쯤
      const dir = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
      if (dir) shiftY(dir * speed * dt);
    }
    controls.update();
    // 회전 감쇠 중에도 포커스는 축 위에 머문다
    if (controls.target.x || controls.target.z) controls.target.set(0, controls.target.y, 0);
    const d = camera.position.distanceTo(controls.target);
    const near = Math.max(0.02, d * 0.05);
    if (Math.abs(camera.near - near) > near * 0.05) { camera.near = near; camera.far = d * 40 + 100; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
    report();
  };
  loop();
  return {
    // 단 분리 보기: 분리할 것이 있으면 true
    async separate(modelKey) {
      if (!model) return false;
      if (!separation || separation.key !== modelKey) {
        const { planSeparation } = await import("../../scene/chronicle/hangarSeparation");
        const plan = planSeparation(THREE, model, modelKey);
        if (!plan) return false;
        separation = Object.assign(plan, { key: modelKey });
      }
      separation.reset();
      controls.autoRotate = false;
      return true;
    },
    resetSeparation() { separation?.reset(); separation = null; },
    get separating() { return !!separation && !separation.done; },
    show(object) {
      separation?.reset();
      separation = null;
      if (model) { scene.remove(model); model.traverse(o => { o.geometry?.dispose(); }); }
      model = object;
      home = null;
      if (!object) { onViewChange({ zoomed: false, barPx: 0, barLabel: "", heightM: 0, focusM: 0 }); return; }
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      object.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
      scene.add(object);
      height = size.y;
      const h = Math.max(size.y, size.x, size.z);
      floor.scale.setScalar(Math.max(size.x, size.z) * 1.4 + 2);
      controls.target.set(0, size.y / 2, 0);
      const fit = h / 2 / Math.tan(camera.fov * Math.PI / 360) * 1.25;
      camera.position.set(fit * 0.5, size.y * 0.6, fit);
      camera.near = h / 500; camera.far = h * 50;
      camera.updateProjectionMatrix();
      controls.autoRotate = true;
      home = { target: controls.target.clone(), position: camera.position.clone(), distance: camera.position.distanceTo(controls.target) };
    },
    dispose() {
      cancelAnimationFrame(raf); observer.disconnect(); controls.dispose();
      host.value?.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      renderer.dispose(); canvas.remove();
    },
  };
}
let token = 0;
const SATURN_CSM_BASE = 97.15;
async function showModel(key) {
  const mine = ++token;
  hasSeparation.value = false;
  clearInterval(sepTimer);
  viewer?.show(null);
  if (!key) { status.value = "이 발사체의 3D 모형은 아직 없습니다."; return; }
  status.value = "모형을 불러오는 중…";
  try {
    const [{ loadChronicleModel }, { canSeparate }] = await Promise.all([
      import("../../scene/chronicle/modelAssets"),
      import("../../scene/chronicle/hangarSeparation"),
    ]);
    const model = await loadChronicleModel(key);
    // 새턴 5호 원본 모형에는 탑재체가 없으므로, 아폴로 11호 발사 때처럼 사령·기계선(CSM)을 얹어 보여 준다
    // (무대 재현과 같은 위치: 발사 스택 기준 97.15m, 그 위로 발사 탈출탑).
    if (key === "saturn") {
      const csm = await loadChronicleModel("csm");
      if (mine !== token) return;
      csm.position.y = SATURN_CSM_BASE;
      model.add(csm);
      model.updateMatrixWorld(true);
    }
    if (mine !== token) return;
    viewer?.show(model);
    hasSeparation.value = canSeparate(model, key);
    status.value = "";
  } catch (error) {
    console.warn(error);
    if (mine === token) status.value = "모형을 불러오지 못했습니다.";
  }
}
watch(selectedModel, key => { sepState.value = "idle"; if (viewer) void showModel(key); });
// 단 분리 보기 버튼: idle → playing → done(다시 조립)
const sepState = ref("idle");
const hasSeparation = ref(false);
let sepTimer = 0;
async function playSeparation() {
  if (!viewer) return;
  if (sepState.value === "done") { viewer.resetSeparation(); sepState.value = "idle"; return; }
  const mine = token;
  const ok = await viewer.separate(selectedModel.value);
  if (!ok || mine !== token) return;
  sepState.value = "playing";
  clearInterval(sepTimer);
  sepTimer = setInterval(() => { if (!viewer?.separating) { clearInterval(sepTimer); sepState.value = "done"; } }, 200);
}
onMounted(async () => {
  viewer = await createViewer();
  void showModel(selectedModel.value);
});
onBeforeUnmount(() => { clearInterval(sepTimer); token++; clearTimeout(guideTimer); viewer?.dispose(); viewer = null; });
</script>

<template>
  <div class="hangar">
    <nav class="hangar-list" aria-label="발사체 목록">
      <section v-for="group in visibleFamilies" :key="group.family">
        <h3>{{ group.family }}</h3>
        <button v-for="launcher in group.list" :key="launcher.name" type="button" :class="{ active: selected === launcher }" :aria-pressed="selected === launcher" @click="selectLauncher(launcher)">
          <span>{{ launcher.name }}</span>
          <small>{{ launcher.missions.length }}<i v-if="launcher.model" title="3D 모형 있음">◆</i></small>
        </button>
      </section>
    </nav>
    <div class="hangar-bay">
      <div ref="host" class="hangar-view" />
      <p v-if="status" class="hangar-status">{{ status }}</p>
      <button v-if="!status && hasSeparation" type="button" class="hangar-separate" :disabled="sepState === 'playing'" @click="playSeparation">
        {{ sepState === "done" ? "다시 조립" : sepState === "playing" ? "분리 중…" : "단 분리 보기" }}
      </button>
      <p class="hangar-hint" :class="{ zoomed: view.zoomed }" aria-hidden="true">
        끌어서 돌리기 · 휠로 확대<template v-if="view.zoomed"> · 우클릭 드래그 · Shift+휠 · ↑↓로 위아래 이동 · 더블클릭 전체 보기</template>
      </p>
      <Transition name="guide">
        <div v-if="guideShown" class="hangar-guide" role="status">
          <span class="keys"><kbd>우클릭</kbd> 드래그 · <kbd>Shift</kbd>+휠 · <kbd>↑</kbd><kbd>↓</kbd></span>
          <span>로 모형을 따라 위아래로 이동해요. 휠은 커서가 가리키는 높이로 다가갑니다.</span>
        </div>
      </Transition>
      <!-- 확대했을 때만: 실제 길이 눈금과 지금 보고 있는 높이 -->
      <Transition name="guide">
        <div v-if="view.zoomed && view.barPx" class="hangar-scale" aria-label="축척">
          <div class="height-rail" :title="`모형 높이 ${metres(view.heightM)} m 중 ${metres(view.focusM)} m 지점`">
            <span class="track" />
            <span class="dot" :style="{ bottom: `${(view.focusM / (view.heightM || 1)) * 100}%` }" />
            <small v-if="view.focusM / (view.heightM || 1) < 0.88" class="top">{{ metres(view.heightM) }} m</small>
            <small class="now" :style="{ bottom: `${(view.focusM / (view.heightM || 1)) * 100}%` }">{{ metres(view.focusM) }} m</small>
          </div>
          <div class="ruler">
            <span class="bar" :style="{ width: `${view.barPx}px` }" />
            <small>{{ view.barLabel }}</small>
          </div>
        </div>
      </Transition>
    </div>
    <aside v-if="selected" class="hangar-info" :aria-label="`${selected.name} 정보`">
      <header>
        <h2>{{ selected.name }}</h2>
        <p>{{ selected.family }} · {{ countryNames(selected) }} · {{ span }}</p>
        <a :href="wiki(selected.name)" target="_blank" rel="noopener noreferrer">위키백과에서 찾아보기 ↗</a>
      </header>
      <label v-if="showVariants" class="hangar-variant">
        발사체 형식
        <select v-model="selectedModel">
          <option v-for="[key, label] in selected.variants" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <div v-if="programs.length" class="hangar-programs">
        <span v-for="program in programs" :key="program">{{ program }}</span>
      </div>
      <h3>발사한 임무 {{ selected.missions.length }}</h3>
      <ol class="hangar-missions">
        <li v-for="mission in selected.missions" :key="mission.id">
          <figure v-if="thumbOf(mission)" class="thumb">
            <img :src="thumbOf(mission)" :style="{ objectPosition: thumbFocus(mission) }" alt="" loading="lazy" decoding="async">
            <button type="button" class="replay" @click="emit('open', mission)"><svg class="cube" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14 4.8v6.4L8 14.5 2 11.2V4.8zM2 4.8 8 8l6-3.2M8 8v6.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>3D로 재현</button>
          </figure>
          <div class="body">
            <div class="meta">
              <img v-for="code in flagsOf(mission)" :key="code" :src="`${FLAG_BASE}${code}.svg`" alt="" class="flag">
              <time>{{ mission.timelineDate.replaceAll('-', '.') }}</time>
            </div>
            <strong class="title">{{ mission.title }}</strong>
            <div v-if="badgesOf(mission).length" class="badges">
              <span v-for="badge in badgesOf(mission)" :key="badge.kind" class="badge" :class="badge.kind">{{ badge.text }}</span>
            </div>
            <!-- 챕터 설명 대신, 무슨 임무였는지 한두 줄로 말하는 플레이버 텍스트 -->
            <p class="blurb">{{ MISSION_BLURBS[mission.id] ?? mission.subtitle }}</p>
            <div class="links">
              <button v-if="!thumbOf(mission)" type="button" class="replay-inline" @click="emit('open', mission)"><svg class="cube" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14 4.8v6.4L8 14.5 2 11.2V4.8zM2 4.8 8 8l6-3.2M8 8v6.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>3D로 재현</button>
              <a v-if="videoOf(mission)" class="video" :href="videoOf(mission).href" :title="videoOf(mission).title" target="_blank" rel="noopener noreferrer"><i aria-hidden="true" />영상</a>
              <a v-if="mission.source" class="source" :href="mission.source" :title="mission.sourceLabel ?? '출처'" target="_blank" rel="noopener noreferrer" @click="confirmExternalLink($event, mission.title + ' 출처')">{{ mission.sourceLabel ?? '출처' }} ↗</a>
            </div>
          </div>
        </li>
      </ol>
    </aside>
  </div>
</template>

<style scoped>
.hangar { flex: 1; min-height: 0; height: 100%; display: grid; grid-template-rows: 100%; grid-template-columns: 230px 1fr 360px; gap: 0; border-top: 1px solid #ffffff12; }
/* 왼쪽 아래 모드 스위치와 그 호버 설명 위까지만, 끝은 페이드로 */
.hangar-list, .hangar-info { align-self: start; box-sizing: border-box; height: calc(100% - 310px); overflow-y: auto; scrollbar-width: thin; mask-image: linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 64px), transparent); }
.hangar-list { padding: 14px 10px 64px; border-right: 1px solid #ffffff12; }
.hangar-list h3 { margin: 12px 4px 4px; font-size: 11.5px; color: #7f93b5; font-weight: 600; }
.hangar-list button { display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border: 0; border-radius: 7px; background: transparent; color: #cdd8ec; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.hangar-list button:hover { background: #ffffff10; }
.hangar-list button.active { background: #2a4a7a; color: #fff; }
.hangar-list small { color: #8fa1c0; white-space: nowrap; }
.hangar-list small i { margin-left: 5px; font-style: normal; color: #ffcf5a; font-size: 9px; }
.hangar-bay { position: relative; min-width: 0; background: radial-gradient(ellipse at 50% 70%, #142037, #050911 70%); }
.hangar-view { position: absolute; inset: 0; }
.hangar-view :deep(canvas) { display: block; width: 100%; height: 100%; cursor: grab; }
.hangar-status { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); margin: 0; padding: 10px 16px; border-radius: 10px; background: #0b1220d9; color: #b8c6dd; }
.hangar-separate { position: absolute; left: 16px; top: 16px; z-index: 2; padding: 8px 14px; border-radius: 999px; border: 1px solid #ffffff2e; background: #0b1220cc; color: #dfe8f7; font: inherit; font-size: 13px; cursor: pointer; }
.hangar-separate:hover:not(:disabled) { background: #1a2740e6; color: #fff; }
.hangar-separate:disabled { opacity: .6; cursor: default; }
.hangar-hint { position: absolute; left: 18px; bottom: 12px; margin: 0; color: #6f81a1; font-size: 12px; pointer-events: none; transition: color .3s; }
.hangar-hint.zoomed { color: #8ea0bf; }
.hangar-guide { position: absolute; left: 50%; bottom: 44px; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; max-width: calc(100% - 40px); padding: 9px 14px; border-radius: 11px; background: #0c1424f2; border: 1px solid #ffffff24; box-shadow: 0 10px 30px #0008; color: #c9d6ec; font-size: 12.5px; white-space: nowrap; pointer-events: none; }
.hangar-guide .keys { color: #f4f7ff; font-weight: 600; }
.hangar-guide kbd { display: inline-block; min-width: 18px; margin: 0 1px; padding: 1px 6px; border-radius: 5px; border: 1px solid #ffffff38; border-bottom-width: 2px; background: #1b2a44; color: #fff; font: 600 11.5px/1.4 system-ui, sans-serif; text-align: center; }
.guide-enter-active, .guide-leave-active { transition: opacity .35s ease, transform .35s cubic-bezier(.2, .8, .2, 1); }
.guide-enter-from, .guide-leave-to { opacity: 0; transform: translate(-50%, 8px); }
.hangar-scale.guide-enter-from, .hangar-scale.guide-leave-to { transform: translateY(8px); }
.hangar-scale { position: absolute; right: 18px; bottom: 14px; top: 18%; display: flex; flex-direction: column; align-items: flex-end; justify-content: flex-end; gap: 14px; pointer-events: none; color: #c9d6ec; font-size: 11.5px; font-variant-numeric: tabular-nums; }
.hangar-scale .height-rail { position: relative; flex: 1; width: 64px; max-height: 340px; }
.hangar-scale .track { position: absolute; right: 4px; top: 0; bottom: 0; width: 2px; border-radius: 2px; background: linear-gradient(#ffffff40, #ffffff14); }
.hangar-scale .dot { position: absolute; right: 0; width: 10px; height: 10px; margin-bottom: -5px; border-radius: 50%; background: #8fb6ff; box-shadow: 0 0 0 3px #8fb6ff33; transition: bottom .12s linear; }
.hangar-scale .top { position: absolute; right: 14px; top: -6px; color: #8193b3; }
.hangar-scale .now { position: absolute; right: 16px; margin-bottom: -8px; color: #f4f7ff; font-weight: 600; transition: bottom .12s linear; }
.hangar-scale .ruler { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.hangar-scale .bar { height: 6px; border: 2px solid #e8eefb; border-top: 0; box-sizing: border-box; transition: width .15s ease; }
@media (prefers-reduced-motion: reduce) { .guide-enter-active, .guide-leave-active { transition: opacity .2s; } }
.hangar-info { padding: 16px 18px 64px; border-left: 1px solid #ffffff12; }
/* 오른쪽 임무 목록은 빠른 음악 컨트롤러(오른쪽 아래) 바로 위까지 내려온다 */
.hangar-info { height: calc(100% - 218px); }
.hangar-info h2 { margin: 0; font-size: 20px; }
.hangar-info header p { margin: 2px 0 6px; color: #9fb0cc; font-size: 12.5px; }
.hangar-info a { color: #b8d4ff; font-size: 12.5px; }
.hangar-programs { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 4px; }
.hangar-programs span { padding: 3px 9px; border-radius: 999px; background: #ffffff12; color: #d6e0f2; font-size: 12px; }
.hangar-info h3 { margin: 16px 0 6px; font-size: 13px; color: #9fb0cc; }
.hangar-missions { list-style: none; margin: 0; padding: 6px 0 4px; display: grid; gap: 10px; }
.hangar-missions li { position: relative; overflow: hidden; border-radius: 11px; background: #0c1424f2; border: 1px solid #ffffff1c; box-shadow: 0 2px 6px #0004; transition: border-color .2s, transform .22s cubic-bezier(.2, .8, .2, 1), box-shadow .22s, background .2s; }
.hangar-missions li:hover { border-color: #ffffff4d; background: #101a2ef7; transform: translateY(-4px); box-shadow: 0 14px 28px #000a, 0 0 0 1px #8fb6ff22; }
.hangar-missions li:hover .thumb img { transform: scale(1.04); }
.hangar-missions .thumb img { transition: transform .4s cubic-bezier(.2, .8, .2, 1); }
@media (prefers-reduced-motion: reduce) { .hangar-missions li, .hangar-missions .thumb img { transition: none; } .hangar-missions li:hover { transform: none; } .hangar-missions li:hover .thumb img { transform: none; } }
.hangar-missions .thumb { position: relative; margin: 0; aspect-ratio: 16 / 9; background: #ffffff0d; overflow: hidden; }
.hangar-missions .thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.hangar-missions .thumb::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top, #0c1424 0%, #0c142400 55%); pointer-events: none; }
.hangar-missions .body { padding: 9px 12px 11px; }
.hangar-missions .meta { display: flex; align-items: center; gap: 5px; }
.hangar-missions .flag { width: 16px; height: 11px; object-fit: cover; border-radius: 1.5px; box-shadow: 0 0 0 1px #ffffff26; }
.hangar-missions time { margin-left: 2px; color: #8193b3; font-size: 11.5px; font-variant-numeric: tabular-nums; }
.hangar-missions .title { display: block; margin-top: 3px; color: #f4f7ff; font-size: 14px; font-weight: 600; line-height: 1.35; }
.hangar-missions .badges { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
.hangar-missions .badge { padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; line-height: 17px; }
.hangar-missions .badge.world { background: #ffcf5a; color: #1b1405; }
.hangar-missions .badge.national { background: #cfd6e0; color: #111722; font-weight: 600; }
.hangar-missions p { margin: 5px 0 0; color: #c5d1e4; font-size: 12.5px; line-height: 1.5; }
.hangar-missions .blurb { margin-top: 6px; color: #b4c2da; font-size: 12.5px; line-height: 1.55; }
.hangar-missions .links { display: flex; align-items: center; gap: 10px; margin-top: 7px; }
.hangar-missions .links:empty { display: none; }
/* 한 줄 유지: 버튼·영상은 줄지 않고, 긴 출처 이름만 말줄임(전체는 툴팁) */
.hangar-missions .links > * { flex-shrink: 0; white-space: nowrap; }
.hangar-missions .links .source { flex-shrink: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.hangar-missions .links .video { display: inline-flex; align-items: center; gap: 6px; }
.hangar-missions .links .video i { position: relative; width: 14px; height: 10px; border: 1.4px solid #ff6b6b; border-radius: 3px; }
.hangar-missions .links .video i::after { content: ""; position: absolute; left: 50%; top: 50%; transform: translate(-40%, -50%); border-left: 4px solid #ff6b6b; border-top: 3px solid transparent; border-bottom: 3px solid transparent; }
.hangar-missions button { padding: 4px 10px; border: 1px solid #5d86c7; border-radius: 7px; background: #1b2a44; color: #fff; font: inherit; font-size: 12px; cursor: pointer; }
.hangar-missions .replay { position: absolute; right: 9px; bottom: 8px; z-index: 1; border-color: #ffffff40; background: #0c1424cc; backdrop-filter: blur(4px); }
.hangar-missions button:hover { background: #2a4a7a; }
.hangar-missions .replay, .hangar-missions .replay-inline { display: inline-flex; align-items: center; gap: 5px; transition: background .18s, border-color .18s, color .18s, box-shadow .18s; }
.hangar-missions .cube { width: 13px; height: 13px; }
/* 카드에 올렸을 때만 크로니클의 핵심 기능인 3D 재현을 강조색으로 */
.hangar-missions li:hover .replay, .hangar-missions li:hover .replay-inline, .hangar-missions li:focus-within .replay, .hangar-missions li:focus-within .replay-inline { background: #f0a070; border-color: #f0a070; color: #1d1208; box-shadow: 0 4px 14px #f0a07055; }
.hangar-missions li .replay:hover, .hangar-missions li .replay-inline:hover { background: #ffb688; border-color: #ffb688; }
@media (max-width: 980px) {
  .hangar { grid-template-columns: 1fr; grid-template-rows: 160px 40vh auto; overflow-y: auto; }
  .hangar-bay { min-height: 40vh; }
}
.hangar-variant { display: grid; gap: 5px; margin: 0 0 13px; color: #bacbde; font-size: .82rem; }
.hangar-variant select { width: 100%; padding: 7px 9px; color: inherit; background: #102034; border: 1px solid #536a85; border-radius: 6px; }
</style>
