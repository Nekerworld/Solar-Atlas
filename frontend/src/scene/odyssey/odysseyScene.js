import { trackDebugRenderer } from "../../data/debugMetrics";
import { isLowQuality, isSuperLowQuality, preferences, renderPixelRatio } from "../../data/preferences";
import { clearTextureBitmapCache } from "../textureBitmaps";
import { AdditiveBlending, BackSide, sRGBEncoding, Color, FogExp2, PlaneGeometry, CustomBlending, OneMinusSrcAlphaFactor, SrcAlphaFactor, Euler, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer } from "three";
import { createArcadeController, createArcadeFlight, FLIGHT_STEP, WARP_HOLD_SECONDS } from "./arcadeFlight";
import { nowPlaying } from "../../data/nowPlaying";
import { planTargetWarp } from "./warpNavigation";
import { createCockpit } from "./cockpit";
import { createShipExterior } from "./shipExterior";
import { terrainDebug } from "./terrainTile";
import { readRenderMetrics } from "../../data/debugMetrics";
import { createFlightSpace } from "./flightSpace";
import { createFlightMap } from "./flightMap";
import { createShipShadow } from "./shipShadow";
import { createWarpLens } from "./warpLens";
import { createWarpStreaks } from "./warpStreaks";
import { createReentryFlames } from "./reentryFlames";
import { createCloudLayers } from "./cloudLayer";
import { BODY_FACTS, buildWaypoints } from "./odysseyMissions";
import { createEggAnchors } from "./eggAnchors";
import { completeMission, markBody, odysseyProgress } from "../../data/odysseyProgress";
import { readFlightGamepad } from "./flightGamepad";
import { playOdysseySound, stopOdysseyAudio, unlockOdysseyAudio, updateOdysseyAudio } from "./odysseyAudio";
import { CLOUDS } from "./cloudLayer";

const neutral = { forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, warp: false, time: 0 };
const clamp = (value) => Math.max(-1, Math.min(1, value));
// 마우스 가상 스틱 곡선: 아주 작은 흔들림(3%)은 버리고, 나머지는 완만한 곡선(1.2)으로 미세 조준을 살린다
const MOUSE_DEAD_ZONE = 0.03;
const curve = (value) => {
  const amount = Math.max(0, (Math.abs(value) - MOUSE_DEAD_ZONE) / (1 - MOUSE_DEAD_ZONE));
  return Math.sign(value) * amount ** 1.2;
};
// 키보드 회전 키는 누르면 이 시간(s)에 걸쳐 0 → 1로 차오르고, 떼면 더 빨리 0으로 돌아간다(짧게 눌러 미세 조정)
export const KEY_RAMP_SECONDS = 0.2;
// 사진 모드 카메라 이동 빠르기(m/s)와 지면 위 최소 높이(m)
const PHOTO_SPEED = 80;
// 오른쪽 스틱 둘러보기 빠르기(rad/s, 끝까지 밀었을 때)
const PAD_LOOK_RATE = 2.4;
const PHOTO_FAST = 2000;
const PHOTO_SLOW = 8;
const PHOTO_GROUND_CLEARANCE = 1.5;
const KEY_RELEASE_SECONDS = 0.08;
// 정밀 모드 키를 누르는 동안 회전 입력 배율
export const PRECISION_SCALE = 0.4;
// 마우스 가상 스틱이 저절로 가운데로 돌아오는 세기(1/s). 설정 배율(0~1.5)을 곱한다. 0이면 돌아오지 않는다
const MOUSE_RETURN = 4.7;
// 스로틀 유지형: 전진·후진 키를 누르는 동안 스로틀이 이 빠르기(1/s)로 오르내리고, 떼면 그 값을 유지한다
export const THROTTLE_RATE = 0.7;
export const THROTTLE_MIN = -0.5;
// 키 램프: 목표(-1/0/1)를 향해 현재 값을 움직인다
export function rampKey(current, target, dt) {
  const rising = Math.abs(target) > Math.abs(current) || Math.sign(target) !== Math.sign(current);
  const rate = dt / (rising && target !== 0 ? KEY_RAMP_SECONDS : KEY_RELEASE_SECONDS);
  return current + Math.max(-rate, Math.min(rate, target - current));
}

// isVisible: 오디세이 화면이 떠 있는지(렌더·계기 갱신). isActive: 조종 입력과 비행 진행을 받을지.
// 위치 유지: 다른 모드에 다녀오거나 새로고침해도 같은 탭이면 비행을 이어 간다(sessionStorage).
// 천체 위치는 세션을 연 시각으로 정해지므로, 가장 가까운 중력권 천체 기준의 상대 위치로 저장한다(중력권 밖이면 지구 기준).
const FLIGHT_KEY = "atlas:odyssey-flight";
const FLIGHT_SAVE_MS = 2000;
let lastFlightSave = 0;
function bodyCenter(space, id) {
  const body = space.mapBodies.find(entry => entry.id === id);
  return body ? body.position.clone().multiplyScalar(1000) : null; // km → m
}
function saveFlight(state, space) {
  if (state.warping || state.boosting) return; // 워프·부스트 도중 위치는 이어 갈 곳이 아니다
  try {
    const well = space.gravityWell(state.position);
    const ref = well?.id ?? "sol:Earth";
    const center = bodyCenter(space, ref);
    if (!center) return;
    sessionStorage.setItem(FLIGHT_KEY, JSON.stringify({
      ref,
      offset: state.position.clone().sub(center).toArray(),
      velocity: state.velocity.toArray(),
      attitude: state.attitude.toArray(),
      landed: Boolean(state.landing),
    }));
  } catch {
    // 저장소를 쓸 수 없으면(사생활 보호 모드 등) 이어 가기만 포기한다
  }
}
function restoreFlight(state, space) {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(FLIGHT_KEY) ?? "null");
  } catch {
    return;
  }
  const center = saved && bodyCenter(space, saved.ref);
  if (!center || !Array.isArray(saved.offset) || saved.offset.length !== 3 || !saved.offset.every(Number.isFinite)) return;
  state.position.copy(center).add(state.position.clone().fromArray(saved.offset));
  if (saved.landed) {
    // 착륙해 있던 자리: 자전으로 지면이 옮겨 갔을 수 있으니 조금 띄워 정지 비행으로 시작한다
    state.position.add(state.position.clone().sub(center).setLength(60));
    state.velocity.set(0, 0, 0);
  } else if (Array.isArray(saved.velocity) && saved.velocity.every(Number.isFinite)) {
    state.velocity.fromArray(saved.velocity);
  }
  if (Array.isArray(saved.attitude) && saved.attitude.every(Number.isFinite)) state.attitude.fromArray(saved.attitude).normalize();
  return true;
}

export function startOdysseyScene(canvas, { isActive, isVisible = isActive, onTelemetry, onCockpitScreens = () => {}, onCapture, onExit = () => {}, labelHost, mapLabelHost, onMapFocus = () => {}, onMapLock = () => {}, onPadMap = () => {}, onPadMenu = () => {}, onEvent: emitEvent = () => {} }) {
  // 탐사 이벤트마다 효과음을 곁들인다
  const EVENT_SOUNDS = { discovered: "discovered", approached: "approached", landed: "landed", scanned: "scanned", photo: "shutter" };
  function onEvent(event) {
    if (event.type === "mission") playOdysseySound(event.waypoint.kind === "view" ? "viewpoint" : "mission");
    if (event.type === "mission" && event.waypoint.kind === "view") setTimeout(() => playOdysseySound("mission"), 900);
    else if (EVENT_SOUNDS[event.type]) playOdysseySound(EVENT_SOUNDS[event.type]);
    emitEvent(event);
  }
  const skySound = { inAtmosphere: false, density: 0, wind: 0, inCloud: false, entry: false, climbing: false };
  // low·super-low에서는 WebGL MSAA 안티앨리어싱을 꺼 저사양 GPU 채우기 부하와 프레임 버퍼 VRAM을 줄인다.
  const renderer = trackDebugRenderer(new WebGLRenderer({ canvas, antialias: !isLowQuality(), logarithmicDepthBuffer: true }), "오디세이");
  // 조종석 항법구의 아래 반을 자르는 데 쓴다
  renderer.localClippingEnabled = true;
  // 유니버스 모드와 같은 출력 색 공간: sRGB 텍스처가 어둡게 눌리지 않게 한다
  renderer.outputEncoding = sRGBEncoding;
  renderer.autoClear = false;
  const scene = new Scene();
  scene.background = new Color(0x070b14);
  const space = createFlightSpace(scene, labelHost);
  const camera = new PerspectiveCamera(65, 1, 0.001, space.far);
  const cockpit = createCockpit(camera.fov, { connected: true });
  const streaks = createWarpStreaks();
  // 워프 렌즈(터널·프리즘 왜곡)와 워프 효과 페이드(0~1): 들어갈 때 약 0.7초, 나올 때 약 1초에 걸쳐 바뀐다
  const warpLens = createWarpLens(renderer, { samples: isLowQuality() ? 0 : 4 });
  let warpFade = 0;
  let lensSpeed = 0;
  let lensSpeedEased = 0;
  const lensPoint = new Vector3();
  const lensCenter = new Vector2(0.5, 0.5);
  scene.add(streaks.object);
  const shadow = createShipShadow();
  scene.add(shadow.object);
  const flames = createReentryFlames();
  scene.add(flames.object);
  // 대기 안의 하늘: 별 배경 위에 먼저 그리는 하늘색 돔. 대기가 짙고 해가 떠 있을수록 진해진다.
  // 투명 목록은 불투명 지형 뒤에 그려져 지형을 덮으므로, 불투명 목록에서 맨 먼저 그리고 섞기만 직접 한다
  const skyMaterial = new MeshBasicMaterial({
    color: 0x6aa6e8, side: BackSide, transparent: false, opacity: 0, depthTest: false, depthWrite: false,
    blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, fog: false,
  });
  const sky = new Mesh(new SphereGeometry(1, 32, 16), skyMaterial);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);
  const skyUp = new Vector3();
  const sunDirection = new Vector3();
  // 대기 진입: 경계를 넘는 순간 화면이 하얗게 번쩍이고, 대기 안을 빠르게 날면 흰 바람결이 스친다
  const flashMaterial = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: AdditiveBlending, depthTest: false, depthWrite: false, fog: false });
  const flash = new Mesh(new PlaneGeometry(1, 1), flashMaterial);
  flash.frustumCulled = false;
  flash.renderOrder = 13;
  scene.add(flash);
  const wind = createWarpStreaks({ color: [0.85, 0.92, 1] });
  scene.add(wind.object);
  let flashLevel = 0;
  let wasInAtmosphere = false;
  let lastSkyTime = null;
  // 대기 안개: 먼 지형이 하늘빛에 묻혀 거리감이 생긴다 (장면 단위 km)
  scene.fog = new FogExp2(0x6aa6e8, 0);
  // 대기가 있는 천체의 구름층(착륙할 때 지나간다)
  const clouds = createCloudLayers();
  scene.add(clouds.object, clouds.fogObject);
  // 항법구: 천체 위(동·위·남) 자세를 조종석 기준으로
  const navUp = new Vector3();
  const navNorth = new Vector3();
  const navEast = new Vector3();
  const navSouth = new Vector3();
  const navBasis = new Matrix4();
  const navQuaternion = new Quaternion();
  const navInverse = new Quaternion();
  const cockpitOccludes = (x, y) => cockpit.occludes(x, y);

  // ---------------------------------------------------------------- 탐사: 목표 지점·스캔·기록부
  const waypoints = buildWaypoints(space);
  const waypointById = new Map(waypoints.map(waypoint => [waypoint.id, waypoint]));
  // 이스터에그 앵커(eggAnchors.js): 미확인 신호·지표 이스터에그와 그 상호작용
  const eggShipKm = new Vector3();
  const eggCameraKm = new Vector3();
  const eggs = createEggAnchors(scene, space, {
    onEvent: (event) => onEvent(event),
    shipKm: () => eggShipKm.copy(state.position).multiplyScalar(1 / 1000),
    landed: () => state.landing?.phase === "landed",
    teleport(km) {
      state.landing = null;
      state.warping = false;
      state.position.copy(km).multiplyScalar(1000);
      state.velocity.set(0, 0, 0);
    },
  });
  let activeWaypoint = null;
  const SCAN_SECONDS = 2.5;
  let scanId = null;
  let scanTime = 0;
  let lastProgressAt = null;
  const bodyByKey = new Map(space.mapBodies.map(entry => [entry.id, entry.body]));
  // 락온: 천체 id, 또는 목표 지점 id(관측 지점은 그 점으로, 착륙 미션은 그 천체로 워프)
  function lockTarget(id) {
    const waypoint = waypointById.get(id);
    if (waypoint) {
      activeWaypoint = waypoint;
      locked = waypoint.kind === "view"
        ? { id: waypoint.id, position: waypoint.position, radiusKm: waypoint.radiusKm * 0.5, name: waypoint.name }
        : space.targetById(waypoint.bodyId);
      return waypoint.name;
    }
    locked = eggs.targetById(id) ?? space.targetById(id);
    return locked?.name || "";
  }

  // 발견(가까이 보임) · 근접(중력장) · 착륙. 처음 이룬 것만 알린다.
  function trackProgress(radarContacts, now) {
    const dt = lastProgressAt === null ? 0 : Math.min(0.5, (now - lastProgressAt) / 1000);
    lastProgressAt = now;
    for (const contact of radarContacts) {
      if (!contact.id?.startsWith("sol:") || contact.distance > Math.min(contact.bodyRadius * 300, 3e6)) continue;
      if (markBody(contact.id, "discovered")) onEvent({ type: "discovered", name: contact.name });
    }
    const well = space.gravityWell(state.position);
    if (well && markBody(well.id, "approached")) onEvent({ type: "approached", name: well.name });
    if (well && state.landing?.phase === "landed" && markBody(well.id, "landed")) onEvent({ type: "landed", name: well.name });
    return dt;
  }

  // 스캔: 조준점에 같은 천체를 2.5초 두면 자료가 차례로 열린다
  function updateScan(hover, dt) {
    const id = hover?.id?.startsWith("sol:") ? hover.id : null;
    if (id !== scanId) {
      scanId = id;
      scanTime = 0;
    }
    if (!id) return;
    if (!odysseyProgress.bodies[id]?.scanned) {
      scanTime += dt;
      if (scanTime >= SCAN_SECONDS && markBody(id, "scanned")) onEvent({ type: "scanned", name: hover.name });
    }
  }
  function scanReadout(focus) {
    if (!focus?.id?.startsWith("sol:")) return null;
    const scanned = Boolean(odysseyProgress.bodies[focus.id]?.scanned);
    const progress = scanned ? 1 : focus.id === scanId ? Math.min(1, scanTime / SCAN_SECONDS) : 0;
    const body = bodyByKey.get(focus.id);
    const facts = BODY_FACTS[body?.name] || {};
    const rows = [
      ["중력", facts.gravity ? `${facts.gravity} m/s² (지구의 ${(facts.gravity / 9.81).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}배)` : "자료 없음"],
      ["온도", facts.temp !== undefined ? `평균 ${facts.temp.toLocaleString("ko-KR")}°C` : "자료 없음"],
      ["대기", facts.air || "자료 없음"],
      ["하루", facts.day || (body?.rotationPeriod ? `${Math.abs(body.rotationPeriod * 24).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}시간` : "자료 없음")],
      ["특징", facts.note || "—"],
    ];
    return { progress, scanned, rows };
  }

  // 목표 지점: 화면 위치(가장자리 화살표), 거리, 완료 판정
  const waypointPoint = new Vector3();
  function waypointTelemetry() {
    const waypoint = activeWaypoint;
    if (!waypoint) return null;
    const distance = waypointPoint.copy(waypoint.position).multiplyScalar(1000).distanceTo(state.position) / 1000;
    const done = waypoint.kind === "land"
      ? state.landing?.phase === "landed" && distance < waypoint.radiusKm
      : distance < waypoint.radiusKm;
    if (done) {
      activeWaypoint = null;
      if (locked?.id === waypoint.id) locked = null;
      const first = completeMission(waypoint.id);
      onEvent({ type: "mission", first, waypoint: { id: waypoint.id, name: waypoint.name, text: waypoint.text, kind: waypoint.kind, bodyName: waypoint.bodyName } });
      return null;
    }
    waypointPoint.copy(waypoint.position).multiplyScalar(1000).sub(state.position).multiplyScalar(1 / 1000).add(camera.position).project(camera);
    const behind = waypointPoint.z > 1;
    let x = behind ? -waypointPoint.x : waypointPoint.x;
    let y = behind ? -waypointPoint.y : waypointPoint.y;
    const onScreen = !behind && Math.abs(x) <= 0.92 && Math.abs(y) <= 0.92;
    if (!onScreen) {
      const edge = Math.max(Math.abs(x), Math.abs(y)) || 1;
      x = x / edge * 0.9;
      y = y / edge * 0.9;
    }
    return {
      id: waypoint.id, name: waypoint.name, kind: waypoint.kind, bodyName: waypoint.bodyName, distance,
      x: (x + 1) / 2, y: (1 - y) / 2, onScreen, angle: Math.atan2(-y, x) * 180 / Math.PI,
    };
  }

  // ---------------------------------------------------------------- 사진 모드
  // 조종석·계기를 숨기고 비행을 멈춘 채 카메라만 자유롭게 움직여 찍는다. 기체 자리 기준(m).
  let photo = null;
  let photoShot = false;
  const photoEuler = new Euler(0, 0, 0, "YXZ");
  const photoMove = new Vector3();
  const photoWorld = new Vector3();
  // 사진 필터·노출: 미리보기는 캔버스 CSS 필터, 저장할 때는 같은 필터를 2D 캔버스에 입혀 PNG로 만든다
  const PHOTO_FILTERS = [["원본", ""], ["흑백", "grayscale(1) contrast(1.08)"], ["따뜻하게", "sepia(.32) saturate(1.25) hue-rotate(-8deg)"],
    ["차갑게", "saturate(1.08) hue-rotate(14deg)"], ["선명하게", "contrast(1.25) saturate(1.35)"]];
  const photoLook = { filter: 0, exposure: 0 }; // exposure: EV(-2..+2, 0.5 단위)
  const photoCss = () => [PHOTO_FILTERS[photoLook.filter][1], photoLook.exposure ? `brightness(${(2 ** photoLook.exposure).toFixed(3)})` : ""].filter(Boolean).join(" ");
  function applyPhotoLook() {
    canvas.style.filter = photo ? photoCss() : "";
    onEvent({ type: "photoLook", filter: PHOTO_FILTERS[photoLook.filter][0], filterIndex: photoLook.filter, filters: PHOTO_FILTERS.map(([name]) => name), exposure: photoLook.exposure });
  }
  function setPhoto(value) {
    if (Boolean(photo) === value) return;
    // 3인칭 추적 카메라 자리와 방향에서 시작한다(1인칭이어도 조종석 안이 아니라 기체 뒤 바깥에서).
    // 3인칭이면 지금 카메라를 그대로 쓰고, 1인칭이면 3인칭 카메라를 같은 방식으로 계산한다. camera.position은 km, offset은 m
    if (value && !thirdPerson && exterior.chase) {
      chaseQuaternion.copy(viewReady ? viewAttitude : state.attitude);
      camera.position.copy(chaseOffset.copy(exterior.chase).applyQuaternion(chaseQuaternion)).multiplyScalar(1 / 1000);
      chaseTarget.copy(exterior.chaseTarget).applyQuaternion(chaseQuaternion).multiplyScalar(1 / 1000);
      camera.up.set(0, 1, 0).applyQuaternion(chaseQuaternion);
      camera.lookAt(chaseTarget);
      camera.up.set(0, 1, 0);
    }
    photo = value ? { offset: camera.position.clone().multiplyScalar(1000), yaw: 0, pitch: 0, base: camera.quaternion.clone() } : null;
    clearInput();
    labelHost.style.visibility = photo ? "hidden" : "";
    onEvent({ type: "photoMode", active: Boolean(photo) });
    applyPhotoLook();
  }
  function adjustPhotoLook({ filter, exposure }) {
    if (!photo) return;
    if (filter !== undefined) photoLook.filter = (filter + PHOTO_FILTERS.length) % PHOTO_FILTERS.length;
    if (exposure !== undefined) photoLook.exposure = Math.max(-2, Math.min(2, Math.round(exposure * 2) / 2));
    applyPhotoLook();
  }
  function updatePhotoCamera(dt) {
    // 이동 빠르기(m/s): 기본 80, 부스터 키 = 빠르게 2000, 정밀 조종 키 = 느리게 8
    const speed = (held("boost") ? PHOTO_FAST : held("precision") ? PHOTO_SLOW : PHOTO_SPEED) * dt;
    photoMove.set(axis("right", "left"), axis("rise", "descend"), -axis("forward", "reverse"));
    photo.yaw += (axis("yawLeft", "yawRight")) * dt * 1.2;
    photo.pitch = Math.max(-1.5, Math.min(1.5, photo.pitch + axis("pitchUp", "pitchDown") * dt * 1.2));
    camera.quaternion.copy(photo.base).multiply(lookQuaternion.setFromEuler(photoEuler.set(photo.pitch, photo.yaw, 0)));
    if (photoMove.lengthSq()) photo.offset.addScaledVector(photoMove.normalize().applyQuaternion(camera.quaternion), speed);
    // 지형(바다면 해수면) 아래로 들어가지 않게, 천체 중심에서 지면 + 여유 높이 안쪽이면 바깥으로 밀어낸다
    photoWorld.copy(state.position).add(photo.offset);
    const well = space.gravityWell(photoWorld);
    if (well) {
      const floor = well.surface + PHOTO_GROUND_CLEARANCE;
      const distance = photoWorld.distanceTo(well.center);
      if (distance < floor) {
        photoWorld.sub(well.center).multiplyScalar(floor / Math.max(distance, 1)).add(well.center);
        photo.offset.copy(photoWorld).sub(state.position);
      }
    }
    camera.position.copy(photo.offset).multiplyScalar(1 / 1000);
  }
  function savePhoto() {
    // 필터·노출을 입힌 사본(ctx.filter를 지원하지 않는 브라우저에서는 원본 그대로)
    let source = canvas;
    const css = photoCss();
    if (css) {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const g = copy.getContext("2d");
      if (g && "filter" in g) { g.filter = css; g.drawImage(canvas, 0, 0); source = copy; }
    }
    source.toBlob((blob) => {
      if (!blob) return;
      const now = new Date();
      const pad = (value) => String(value).padStart(2, "0");
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `solar-atlas-odyssey-${stamp}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    }, "image/png");
    odysseyProgress.photos++;
    onEvent({ type: "photo" });
  }
  const state = createArcadeFlight();
  space.spawn(state);
  const restored = restoreFlight(state, space);
  // 3인칭(B): 블렌더 함선 외형을 뒤에서 본다. 착륙 높이는 함선마다 조종사 눈높이를 쓴다.
  const exterior = createShipExterior(cockpit);
  let shipId = "";
  let thirdPerson = false;
  let lastProjKey = "";
  let screensVisible = false;
  const chaseOffset = new Vector3();
  const chaseTarget = new Vector3();
  const eyeOffset = new Vector3();
  const chaseQuaternion = new Quaternion();
  const chaseWorld = new Vector3();
  const shadowSun = new Vector3();
  const chaseUp = new Vector3();
  const CHASE_GROUND_CLEARANCE = 1.5; // m: 3인칭 카메라가 지면 위로 유지할 최소 높이
  // 카메라 자세: 땅 위(활주·착륙)에서는 기체 자세를 천천히 따라가 지형 덜컹임·흔들림을 카메라가 받지 않게 한다(멀미 방지).
  // 공중에서는 곧바로 기체 자세를 따른다.
  const viewAttitude = new Quaternion();
  let viewReady = false;
  let lastCrashCount = 0;
  let lastTakeoffReady = false;
  let lastTakeoffChime = -Infinity;
  let airTime = 10;
  const chaseSun = new Vector3();
  function syncShip() {
    const id = preferences.odysseyShip || "sparrow";
    if (id !== shipId) { shipId = id; exterior.setShip(id); }
    state.shipHeight = exterior.eyeHeight;
  }
  syncShip();
  if (!restored) space.spawnAtRunway(state);
  // 지도 뷰(M). 처음 열 때 만든다.
  let map = null;
  let mapOpen = false;
  const ensureMap = () => map ??= createFlightMap(canvas, space, mapLabelHost, {
    waypoints,
    onFocus: onMapFocus,
    onLock: (id) => onMapLock(lockTarget(id)),
  });
  if (import.meta.env.DEV) window.__odyssey = { state, space, scene, renderer, camera }; // 개발 중 상태 확인용
  const step = createArcadeController(state, space.warpClearance, space.localUp, space.gravityWell, () => space.eclipticNorth);
  let wasVisible = false;
  let padMapHeld = false;
  let padMenuHeld = false;
  let padActive = false;
  const down = new Set();
  const input = { ...neutral };
  const pad = {};
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let padLabelsHeld = false;
  let padViewHeld = false;
  let warpSpeedDigits = "";
  let mouseX = 0;
  let mouseY = 0;
  const keyAxes = { pitch: 0, yaw: 0, roll: 0 };
  let throttleLevel = 0;
  let boostLatched = false;
  let boostKeyWas = false;
  let frame;
  let lastTime = null;
  let accumulator = 0;
  let nextTelemetry = 0;
  let width = 1;
  let height = 1;
  let minimumAngularRadius = 0;
  let lastDraw = -Infinity;
  let releasing = false;
  // 락온: 키를 누르고 있는 동안 게이지가 차고, 다 차면 조준점의 천체를 고정한다.
  // 같은 천체나 빈 곳에서 다시 다 채우면 해제한다. 한 번 찬 뒤에는 키를 뗐다 눌러야 다시 찬다.
  let cueTarget = null; // 지금 화면에 워프 표시가 떠 있는 천체
  let lockProgress = 0;
  let locked = null;
  // 둘러보기: 마우스 오른쪽 버튼이나 둘러보기 키를 누른 동안 마우스로 시선만 돌리고, 놓으면 진행 방향으로 부드럽게 돌아온다
  let lookYaw = 0;
  let lookPitch = 0;
  let rightMouse = false;
  const lookEuler = new Euler(0, 0, 0, "YXZ");
  const lookQuaternion = new Quaternion();
  const shipForward = new Vector3();
  const looking = () => isActive() && (rightMouse || held("freeLook"));

  const held = action => down.has(preferences.bindings[action]) ||
    (action === "boost" && preferences.bindings.boost === "ShiftLeft" && down.has("ShiftRight"));
  const axis = (positive, negative) => Number(held(positive)) - Number(held(negative));
  const captured = () => document.pointerLockElement === canvas;
  const canSteer = () => isActive() && (captured() || document.activeElement === canvas);
  function clearInput() {
    down.clear();
    rightMouse = false;
    mouseX = mouseY = 0;
    keyAxes.pitch = keyAxes.yaw = keyAxes.roll = 0;
  }

  function onKeyDown(event) {
    // 오디세이 화면(메뉴 열기·닫기)이 이미 처리한 키는 다시 다루지 않는다
    if (event.defaultPrevented) return;
    if (event.code === preferences.bindings.labels && isActive()) {
      if (!event.repeat) labelHost.hidden = !labelHost.hidden;
      return;
    }
    if (!canSteer()) return;
    if (photo && (event.code === "Escape" || event.code === preferences.bindings.photo)) {
      event.preventDefault();
      if (event.code === "Escape") releasing = true;
      setPhoto(false);
      return;
    }
    if (event.code === (preferences.bindings.view || "KeyB") && !event.repeat && !mapOpen && !photo) {
      event.preventDefault();
      thirdPerson = !thirdPerson;
      return;
    }
    if (event.code === preferences.bindings.photo && !event.repeat && !mapOpen) {
      event.preventDefault();
      setPhoto(true);
      return;
    }
    // 사진 모드: 1~5 필터, [ ] 노출 -/+
    if (photo && /^Digit[1-5]$/.test(event.code) && !Object.values(preferences.bindings).includes(event.code)) {
      event.preventDefault();
      adjustPhotoLook({ filter: Number(event.code.slice(5)) - 1 });
      return;
    }
    if (photo && (event.code === "BracketLeft" || event.code === "BracketRight") && !Object.values(preferences.bindings).includes(event.code)) {
      event.preventDefault();
      adjustPhotoLook({ exposure: photoLook.exposure + (event.code === "BracketRight" ? 0.5 : -0.5) });
      return;
    }
    if (photo && event.code === preferences.bindings.brake) {
      event.preventDefault();
      if (!event.repeat) photoShot = true;
      return;
    }
    if (event.code === "Escape") {
      event.preventDefault();
      releaseControls();
      onExit();
      return;
    }
    if (!Object.values(preferences.bindings).includes(event.code) &&
        !(preferences.bindings.boost === "ShiftLeft" && event.code === "ShiftRight")) return;
    event.preventDefault();
    down.add(event.code);
    // 키보드를 누르면 마지막 입력 장치가 키보드가 된다(안내 문구가 키보드 키로 돌아온다)
    if (padActive) {
      padActive = false;
      document.documentElement.classList.remove("gamepad-active");
    }
  }

  function onKeyUp(event) { down.delete(event.code); }
  function onMouse(event) {
    if (padActive && (event.movementX || event.movementY)) {
      padActive = false;
      document.documentElement.classList.remove("gamepad-active");
    }
    if (!isActive() || !captured()) return;
    if (photo) {
      photo.yaw -= event.movementX / 500;
      photo.pitch = Math.max(-1.5, Math.min(1.5, photo.pitch - event.movementY / 500));
      return;
    }
    if (looking()) {
      lookYaw = Math.max(-Math.PI, Math.min(Math.PI, lookYaw - event.movementX / 400));
      lookPitch = Math.max(-1.0, Math.min(1.1, lookPitch - event.movementY / 400));
      return;
    }
    mouseX = clamp(mouseX + event.movementX / 220);
    mouseY = clamp(mouseY + event.movementY / 220);
  }
  function onMouseButton(event) {
    if (event.button !== 2) return;
    rightMouse = event.type === "mousedown" && isActive() && captured();
  }

  function onLockChange() {
    const locked = captured();
    if (!locked) {
      clearInput();
      canvas.blur();
      // 브라우저가 Esc로 마우스 잠금을 풀었을 때만 메뉴를 연다 (모드 전환·창 이탈은 제외)
      if (!releasing && isActive()) onExit();
    }
    releasing = false;
    onCapture(locked);
  }

  function releaseControls() {
    clearInput();
    if (captured()) {
      releasing = true;
      document.exitPointerLock();
    }
    canvas.blur();
  }

  function engage() {
    if (!isActive() || mapOpen) return;
    canvas.focus({ preventScroll: true });
    if (captured() || !canvas.requestPointerLock) return;
    try {
      canvas.requestPointerLock()?.catch(() => {});
    } catch {
      // Arrow keys still steer when pointer lock is unavailable.
    }
  }

  function resize() {
    width = Math.max(canvas.clientWidth, 1);
    height = Math.max(canvas.clientHeight, 1);
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    cockpit.resize(camera.aspect);
    exterior.resize(camera.aspect);
    map?.resize(width, height);
    minimumAngularRadius = Math.tan(camera.fov * Math.PI / 360) / (height * renderer.getPixelRatio());
  }

  // ---------------------------------------------------------------- 디버그 모드: 단계별 시간·끄고 켜기·순간이동·벤치마크
  const debugFlags = { cockpit: true, clouds: true, labels: true, sky: true, renderScale: 0 };
  const pixelRatio = () => debugFlags.renderScale || renderPixelRatio(2);
  const perf = {};
  const lap = (key, start) => {
    const ms = performance.now() - start;
    perf[key] = perf[key] === undefined ? ms : perf[key] + (ms - perf[key]) * 0.1;
    return performance.now();
  };
  let bench = null;
  let benchResults = [];
  const benchRight = new Vector3();
  const benchForward = new Vector3();
  const benchBasis = new Matrix4();
  const benchTilt = new Quaternion();
  // 천체 낮쪽(해 방향에서 조금 비낀 곳)의 단위 방향
  function dayside(name) {
    const entry = space.mapBodies.find(item => item.id === `sol:${name}`);
    if (!entry) return null;
    const up = space.sunPosition.clone().sub(entry.position).normalize();
    up.applyAxisAngle(new Vector3(0, 1, 0).cross(up).normalize(), 0.5).normalize();
    return { entry, up };
  }
  // 지면 alt(m) 위, 진행 방향 forward, 기수 pitch(라디안)로 기체를 놓는다
  function placeOver(center, up, forward, alt, pitch, radius) {
    const well = space.gravityWell(state.position.copy(center).addScaledVector(up, radius + 100));
    const surface = well ? well.surface : 0;
    state.position.copy(center).addScaledVector(up, surface + alt);
    state.velocity.set(0, 0, 0);
    benchRight.crossVectors(forward, up).normalize();
    benchForward.crossVectors(up, benchRight).normalize();
    benchBasis.makeBasis(benchRight, up, benchForward.clone().negate());
    state.attitude.setFromRotationMatrix(benchBasis).multiply(benchTilt.setFromAxisAngle(new Vector3(1, 0, 0), pitch));
  }
  function teleport(name, alt) {
    const day = dayside(name);
    if (!day) return;
    state.landing = null;
    state.warping = false;
    const center = day.entry.position.clone().multiplyScalar(1000);
    const forward = new Vector3(0, 1, 0).cross(day.up).normalize();
    // 지면 높이를 모르니 일단 높이 두고, 몇 프레임 뒤 지형이 생기면 다시 맞춘다
    const radius = day.entry.body.radius * 1000;
    placeOver(center, day.up, forward, alt + 30000, -0.2, radius);
    let tries = 0;
    const settle = () => {
      placeOver(center, day.up, forward, alt, -0.2, radius);
      if (++tries < 20) setTimeout(settle, 150);
    };
    setTimeout(settle, 150);
  }
  // 벤치마크: 정해진 경로를 자동으로 날며 구간마다 프레임 시간을 모은다. 조종 입력은 쓰지 않는다.
  const BENCH_PHASES = [
    { name: "화성 저공 비행 (300 m/s, 80 m)", body: "Mars", alt: 80, speed: 300, pitch: -0.12, seconds: 10 },
    { name: "화성 착륙 둘러보기", body: "Mars", alt: 4, speed: 0, pitch: 0, look: true, seconds: 6 },
    { name: "화성 3인칭 저공", body: "Mars", alt: 120, speed: 200, pitch: -0.15, third: true, seconds: 6 },
    { name: "화성 궤도 (400 km)", body: "Mars", alt: 400000, speed: 3000, pitch: -0.6, seconds: 5 },
    { name: "이오 저공 비행", body: "Io", alt: 100, speed: 300, pitch: -0.12, seconds: 8 },
  ];
  // 여러 천체 저공 비행: 천체를 바꿔 갈 때 생기는 첫 끊김(셰이더·텍스처 준비)도 함께 본다
  const BODY_PHASES = ["Mercury", "Venus", "Moon", "Earth", "Phobos", "Io", "Europa", "Ganymede", "Callisto", "Titan", "Enceladus", "Pluto"]
    .map((body) => ({ name: `${body} 저공 비행`, body, alt: 100, speed: 300, pitch: -0.12, seconds: 6 }));
  let benchPhases = BENCH_PHASES;
  // 25 ms가 넘은 프레임: 언제, 어느 단계가 길었는지, 그 사이 브라우저 긴 작업(GC 등)이 있었는지
  let benchSpikes = [];
  let longTasks = [];
  let longTaskObserver = null;
  try {
    longTaskObserver = new PerformanceObserver((list) => { for (const entry of list.getEntries()) longTasks.push(entry); });
    longTaskObserver.observe({ type: "longtask", buffered: false });
  } catch { longTaskObserver = null; }
  function startBenchmark(set = "mars") {
    benchPhases = set === "bodies" ? BODY_PHASES : BENCH_PHASES;
    benchResults = [];
    benchSpikes = [];
    bench = { phase: -1, t: 0, warm: 0, frames: [], cpu: [], gpu: [], stages: {}, saved: { thirdPerson, lookYaw, lookPitch } };
    nextPhase();
  }
  function nextPhase() {
    bench.phase++;
    const phase = benchPhases[bench.phase];
    if (!phase) {
      thirdPerson = bench.saved.thirdPerson;
      bench = null;
      return;
    }
    const day = dayside(phase.body);
    bench.center = day.entry.position.clone().multiplyScalar(1000);
    bench.up = day.up.clone();
    bench.axis = new Vector3(0, 1, 0).cross(day.up).normalize(); // 이 축으로 돌면 지면을 따라 나아간다
    bench.radius = day.entry.body.radius * 1000;
    Object.assign(bench, { t: 0, warm: 2.5, frames: [], cpu: [], gpu: [], stages: {}, last: null });
    thirdPerson = Boolean(phase.third);
  }
  const benchDir = new Vector3();
  const benchFwd = new Vector3();
  function stepBenchmark(now, dt) {
    const phase = benchPhases[bench.phase];
    if (bench.warm > 0) bench.warm -= dt; else bench.t += dt;
    const travelled = phase.speed * Math.max(0, bench.t);
    benchDir.copy(bench.up).applyAxisAngle(bench.axis, travelled / bench.radius);
    benchFwd.crossVectors(bench.axis, benchDir).normalize();
    placeOver(bench.center, benchDir, benchFwd, phase.alt, phase.pitch, bench.radius);
    lookYaw = phase.look ? Math.sin(bench.t * 0.9) * 1.8 : 0;
    lookPitch = phase.look ? Math.sin(bench.t * 0.6) * 0.4 : 0;
    accumulator = 0;
    if (bench.warm > 0) { bench.last = now; bench.spikeAt = null; return; }
    if (bench.last !== null) {
      bench.frames.push(now - bench.last);
      if (now - bench.last > 25) bench.spikeAt = { ms: now - bench.last, start: bench.last, end: now };
    }
    bench.last = now;
    if (bench.t >= phase.seconds) {
      const sorted = [...bench.frames].sort((a, b) => a - b);
      const avg = sorted.reduce((sum, v) => sum + v, 0) / Math.max(1, sorted.length);
      const low = sorted.slice(-Math.max(1, Math.ceil(sorted.length * 0.01)));
      const mean = (list) => list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : null;
      benchResults.push({
        name: phase.name, frames: sorted.length,
        fps: avg ? 1000 / avg : null, p95: sorted[Math.floor(sorted.length * 0.95)] ?? null,
        low1: low.length ? 1000 * low.length / low.reduce((sum, v) => sum + v, 0) : null,
        worst: sorted.at(-1) ?? null, cpu: mean(bench.cpu), gpu: mean(bench.gpu),
        stages: Object.fromEntries(Object.entries(bench.stages).map(([key, list]) => [key, mean(list)])),
      });
      nextPhase();
    }
  }
  function recordBenchFrame(frameStart, stageTimes) {
    if (!bench || bench.warm > 0) return;
    bench.cpu.push(performance.now() - frameStart);
    if (bench.spikeAt) {
      const { ms, start, end } = bench.spikeAt;
      const tasks = longTasks.filter((task) => task.startTime + task.duration > start - 5 && task.startTime < end);
      const top = Object.entries(stageTimes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v.toFixed(1)}`);
      benchSpikes.push({
        phase: benchPhases[bench.phase]?.name, t: +bench.t.toFixed(2), ms: +ms.toFixed(1),
        cpuThisFrame: +(performance.now() - frameStart).toFixed(1), top,
        longTasks: tasks.map((task) => +task.duration.toFixed(0)),
        terrain: space.terrainStats?.().map?.((item) => `${item.name}:${item.built ?? ""}/${item.inFlight ?? ""}`).join(" "),
      });
      bench.spikeAt = null;
    }
    if (longTasks.length > 200) longTasks = longTasks.slice(-50);
    for (const [key, value] of Object.entries(stageTimes)) (bench.stages[key] ??= []).push(value);
    const gpu = readRenderMetrics().find(item => item.label === "오디세이")?.gpuMs;
    if (gpu != null && gpu !== bench.lastGpu) { bench.gpu.push(gpu); bench.lastGpu = gpu; }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (lastTime === null) lastTime = now;
    if (now - lastFlightSave > FLIGHT_SAVE_MS) {
      lastFlightSave = now;
      saveFlight(state, space);
    }
    if (!isVisible()) {
      lastTime = now;
      accumulator = 0;
      if (wasVisible) stopOdysseyAudio();
      wasVisible = false;
      return;
    }
    // 오디세이에 들어올 때마다 조종석 전원이 켜지는 연출
    // 캐노피가 열리는 동안(약 1.3초) 기다렸다가 계기가 켜진다
    if (!wasVisible) cockpit.bootUp(1300);
    wasVisible = true;
    const active = isActive();

    const frameDt = Math.min((now - lastTime) / 1000, 0.25);
    const frameStart = performance.now();
    const stageTimes = {};
    const stage = (key, start) => { const end = lap(key, start); stageTimes[key] = end - start; return end; };
    let t0 = frameStart;
    // 메뉴가 열려 있으면 비행은 멈추고 화면과 계기만 계속 그린다
    accumulator = active ? accumulator + frameDt : 0;
    lastTime = now;
    input.time = now / 1000;
    // 패드는 메뉴가 열려 있어도 읽는다 (보기 버튼 = 지도, 메뉴 버튼 = 비행 메뉴). 조종 입력은 조종 중에만 쓴다.
    readFlightGamepad(document.hasFocus() ? navigator.getGamepads?.() : null, pad, preferences.gamepadDeadzone, preferences.gamepadLayout);
    if (pad.map && !padMapHeld) onPadMap();
    if (pad.menu && !padMenuHeld) onPadMenu();
    padMapHeld = pad.map;
    padMenuHeld = pad.menu;
    if (pad.connected && pad.touched && !padActive) {
      // 패드를 쓰기 시작하면 마우스 커서를 숨긴다 (마우스를 움직이면 다시 보인다)
      padActive = true;
      document.documentElement.classList.add("gamepad-active");
    }
    if (!active) Object.assign(pad, { forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, boost: false, warp: false, brake: false, labels: false, view: false, land: false });
    if (pad.labels && !padLabelsHeld) labelHost.hidden = !labelHost.hidden;
    padLabelsHeld = pad.labels;
    if (pad.view && !padViewHeld && active && !mapOpen && !photo) thirdPerson = !thirdPerson;
    padViewHeld = pad.view;
    // 락온은 워프 키와 하나: 조준점에 천체가 있으면(워프 표시가 켜진 상태) 워프 키를 누르는 순간 그 천체에 락온하고
    // 그대로 길게 누르면 워프 충전으로 이어진다. 별도 락온 키는 없다(카탈로그·지도 락온은 그대로).
    lockProgress = 0;
    const boostKey = held("boost") || pad.boost;
    // 토글: 누를 때마다 켜고 끈다. 제동·착륙·워프·지상 정지에서는 꺼진다
    if (preferences.boostToggle) {
      if (boostKey && !boostKeyWas) boostLatched = !boostLatched;
      if (held("brake") || pad.brake || state.landing || state.warping) boostLatched = false;
    } else boostLatched = false;
    boostKeyWas = boostKey;
    const boostHeld = preferences.boostToggle ? boostLatched : boostKey;
    if (locked && state.warpExit?.body === locked.name) locked = null;
    const warp = held("warp") || pad.warp;
    // 중력권 안에서 락온 없이 워프하면 궤도 비행이 되도록 조준점 대상을 쓰지 않는다
    if (warp && !input.warp && (!state.warping || state.orbiting)) {
      // 화면에 떠 있는 워프 표시의 천체를 그대로 쓴다(표시가 보이는데 궤도 워프로 빠지지 않게).
      // 표시가 없을 때만 조준점을 직접 확인한다. 시선 판정은 표시와 같은 기준(0.02 rad)
      const looking = Math.abs(lookYaw) + Math.abs(lookPitch) > 0.02;
      const aimed = cueTarget || (looking ? null : space.targetAtReticle(width, height));
      if (aimed && aimed.name !== locked?.name) locked = aimed;
      input.warpTarget = locked;
    }
    // 락온은 워프 키를 누르는 동안(그리고 그 워프가 이어지는 동안)만 유지한다. 키를 떼고 워프가 아니면 풀린다
    if (!warp && !state.warping) locked = null;
    input.lockTarget = locked;
    if (!warp) input.warpTarget = null;
    input.warp = warp;
    if (photo) accumulator = 0;
    if (bench) stepBenchmark(now, frameDt);
    t0 = performance.now();
    while (accumulator >= FLIGHT_STEP) {
      if (preferences.odysseyThrottle === "hold") {
        // 유지형 스로틀: 키로 올리고 내린 값을 유지한다. 제동하면 0으로 돌린다
        throttleLevel = held("brake") || pad.brake ? 0
          : Math.max(THROTTLE_MIN, Math.min(1, throttleLevel + axis("forward", "reverse") * THROTTLE_RATE * FLIGHT_STEP));
        if (state.landing) throttleLevel = Math.max(0, throttleLevel);
        input.forward = clamp(throttleLevel + pad.forward);
      } else {
        throttleLevel = 0;
        input.forward = clamp(axis("forward", "reverse") + pad.forward);
      }
      input.right = clamp(axis("right", "left"));
      input.up = clamp(axis("rise", "descend"));
      keyAxes.pitch = rampKey(keyAxes.pitch, axis("pitchUp", "pitchDown"), FLIGHT_STEP);
      keyAxes.yaw = rampKey(keyAxes.yaw, axis("yawLeft", "yawRight"), FLIGHT_STEP);
      keyAxes.roll = rampKey(keyAxes.roll, axis("rollLeft", "rollRight"), FLIGHT_STEP);
      const precision = held("precision") ? PRECISION_SCALE : 1;
      // 피치 반전(비행기식)은 비행 모델 구간(대기권 안·지표 근처)에서만. 우주에서는 예전 아케이드식(반전 없음)
      const simPitch = preferences.gamepadInvertPitch && (state.flightModel ?? 0) > 0.5;
      const padPitch = pad.pitch * preferences.gamepadSensitivity * (simPitch ? -1 : 1);
      // 우주(비행 모델 밖)에서는 예전 아케이드식: 왼쪽 스틱 좌우가 기수를 돌리고(요) LB/RB가 롤.
      // 비행 게임식 배치는 대기권 안에서만 스틱 좌우 = 롤이다
      const swapAxes = preferences.gamepadLayout !== "steer" && !((state.flightModel ?? 0) > 0.5);
      const padYawAxis = swapAxes ? pad.roll : pad.yaw;
      const padRollAxis = swapAxes ? pad.yaw : pad.roll;
      const padYaw = padYawAxis * preferences.gamepadSensitivity;
      const mousePitch = -curve(mouseY);
      const mouseYaw = -curve(mouseX);
      input.pitch = clamp(keyAxes.pitch + mousePitch + padPitch) * precision;
      input.yaw = clamp(keyAxes.yaw + mouseYaw + padYaw) * precision;
      input.roll = clamp(keyAxes.roll + padRollAxis) * precision;
      input.brake = held("brake") || pad.brake;
      input.boost = boostHeld;
      input.land = held("land") || pad.land;
      step(input, FLIGHT_STEP);
      // 지형 충돌음: 충돌이 새로 일어났을 때만, 세기에 맞춰 한 번
      // 이륙 가능 알림음: 켜지는 순간 한 번. 지면 굴곡으로 잠깐 꺼졌다 켜져도 4초 안에는 다시 울리지 않는다
      if (state.takeoffReady && !lastTakeoffReady && performance.now() - lastTakeoffChime > 4000) {
        playOdysseySound("takeoffReady");
        lastTakeoffChime = performance.now();
      }
      lastTakeoffReady = Boolean(state.takeoffReady);
      if (state.crash && state.crash.count !== lastCrashCount) {
        lastCrashCount = state.crash.count;
        if (!photo) playOdysseySound("crash", state.crash.strength);
      }
      const centering = Math.exp(-MOUSE_RETURN * (preferences.odysseyMouseReturn ?? 1) * FLIGHT_STEP);
      mouseX *= centering;
      mouseY *= centering;
      accumulator -= FLIGHT_STEP;
    }
    t0 = stage("비행 계산", t0);

    if (preferences.fps && now - lastDraw < 1000 / preferences.fps - 1) return;
    lastDraw = now;
    if (renderer.getPixelRatio() !== pixelRatio()) resize();
    if (mapOpen) {
      map.render(renderer, state, locked?.id, activeWaypoint?.id);
    } else {
    t0 = performance.now();
    space.update(state.position, minimumAngularRadius);
    eggs.update(eggCameraKm.copy(state.position).multiplyScalar(1 / 1000));
    t0 = stage("천체·지형 갱신", t0);
    // 오른쪽 스틱: 카메라 둘러보기(자유 시점과 같다). 놓으면 정면으로 돌아온다. 사진 모드에서는 사진 카메라를 돌린다
    const padLooking = pad.connected && isActive() && (pad.lookX || pad.lookY);
    if (padLooking && !photo && !bench) {
      lookYaw = Math.max(-Math.PI, Math.min(Math.PI, lookYaw - pad.lookX * PAD_LOOK_RATE * frameDt));
      lookPitch = Math.max(-1.0, Math.min(1.1, lookPitch + pad.lookY * PAD_LOOK_RATE * frameDt));
    } else if (padLooking && photo) {
      photo.yaw -= pad.lookX * PAD_LOOK_RATE * 0.6 * frameDt;
      photo.pitch = Math.max(-1.5, Math.min(1.5, photo.pitch + pad.lookY * PAD_LOOK_RATE * 0.6 * frameDt));
    }
    if (!looking() && !padLooking && !bench) {
      const settle = Math.exp(-4 * frameDt);
      lookYaw *= settle;
      lookPitch *= settle;
      if (Math.abs(lookYaw) + Math.abs(lookPitch) < 1e-4) lookYaw = lookPitch = 0;
    }
    if (photo) updatePhotoCamera(frameDt);
    else {
      lookQuaternion.setFromEuler(lookEuler.set(lookPitch, lookYaw, 0));
      const grounded = Boolean(state.landing || state.onGround);
      // 공중으로 뜬 직후 1초는 천천히 기체 자세로 넘어가고, 그 뒤에는 그대로 따른다(조종 반응이 늦지 않게)
      airTime = grounded ? 0 : airTime + frameDt;
      if (!viewReady || (!grounded && airTime > 1)) { viewAttitude.copy(state.attitude); viewReady = true; }
      else viewAttitude.slerp(state.attitude, 1 - Math.exp(-(grounded ? 2.5 : 2.5 + airTime * 20) * frameDt));
      camera.quaternion.copy(viewAttitude).multiply(lookQuaternion);
      camera.position.set(0, 0, 0);
      if (thirdPerson && exterior.chase) {
        // 기체 뒤 위쪽에서 따라간다. 둘러보기(우클릭·V)는 기체 둘레를 돈다.
        chaseQuaternion.copy(camera.quaternion);
        chaseOffset.copy(exterior.chase).applyQuaternion(chaseQuaternion);
        camera.position.copy(chaseOffset).multiplyScalar(1 / 1000);
        chaseTarget.copy(exterior.chaseTarget).applyQuaternion(viewAttitude).multiplyScalar(1 / 1000);
        camera.up.set(0, 1, 0).applyQuaternion(chaseQuaternion);
        // 지면 아래로 들어가지 않게: 카메라 자리의 지형 높이보다 낮으면 그 천체의 위쪽으로 밀어 올린다
        chaseWorld.copy(camera.position).multiplyScalar(1000).add(state.position);
        const camWell = space.gravityWell(chaseWorld);
        if (camWell?.solid) {
          chaseUp.copy(chaseWorld).sub(camWell.center);
          const above = chaseUp.length() - camWell.surface;
          if (above < CHASE_GROUND_CLEARANCE) camera.position.addScaledVector(chaseUp.normalize(), (CHASE_GROUND_CLEARANCE - above) / 1000);
        }
        camera.lookAt(chaseTarget);
        camera.up.set(0, 1, 0);
      }
    }
    const warpOn = state.warping && !state.orbiting && !photo;
    warpFade += ((warpOn ? 1 : 0) - warpFade) * (1 - Math.exp(-frameDt / (warpOn ? 0.25 : 0.35)));
    if (warpFade < 0.002 && !warpOn) warpFade = 0;
    const motionScale = preferences.reduceMotion || reduceMotion.matches ? 0 : preferences.warpStreaks / 100;
    // 렌즈(터널·비네트) 세기는 워프 속도를 따른다: 도착 직전 감속하면서 이미 거의 풀려 있어,
    // 워프가 끝날 때 어두워졌던 화면이 갑자기 밝아지지 않는다. 6.3e6 m/s 이하 0 → 1e8 m/s 이상 1
    if (state.warping) lensSpeed = Math.min(1, Math.max(0, (Math.log10(Math.max(1, state.velocity.length())) - 6.8) / 1.2));
    else lensSpeed = 0;
    lensSpeedEased += (lensSpeed - lensSpeedEased) * (1 - Math.exp(-frameDt / 0.3));
    streaks.update(camera, input.time, warpFade > 0, motionScale * warpFade, state.attitude);
    // 렌즈 왜곡 중심: 함선 기수 방향을 화면에 투영한 곳(화면 밖·뒤쪽이면 화면 가운데에 붙인다)
    if (warpFade > 0) {
      lensPoint.set(0, 0, -1).applyQuaternion(state.attitude).add(camera.position).project(camera);
      const behind = lensPoint.z > 1;
      lensCenter.set(behind ? 0.5 : Math.min(1, Math.max(0, (lensPoint.x + 1) / 2)), behind ? 0.5 : Math.min(1, Math.max(0, (lensPoint.y + 1) / 2)));
    }
    const calm = reduceMotion.matches || preferences.reduceMotion;
    flames.update(camera, photo ? 0 : state.heat, input.time);
    // 지표 근처 기체 그림자(해 반대편 지면의 얼룩)
    shadowSun.copy(space.sunPosition).multiplyScalar(1000).sub(state.position).normalize();
    shadow.update(state, space.gravityWell(state.position), shadowSun, state.shipHeight || 3);
    updateSky(input.time);
    // 디버그로 끌 때만 숨긴다. 켜 둘 때 덮어쓰면 고도가 높아 꺼 둔 구름판이 마지막 모습 그대로 남는다.
    if (!debugFlags.clouds) {
      clouds.object.visible = false;
      clouds.fogObject.visible = false;
    }
    t0 = stage("하늘·구름", t0);
    renderer.clear();
    // 워프 중(페이드 포함)에는 바깥 장면을 렌즈로 왜곡해 그린다. 움직임 줄이기 설정이면 왜곡은 끈다
    if (!warpLens.render(scene, camera, Math.min(warpFade, lensSpeedEased) * (motionScale > 0 ? Math.min(1, 0.4 + motionScale * 0.6) : 0), lensCenter)) renderer.render(scene, camera);
    t0 = stage("바깥 장면 렌더 제출", t0);
    const renderShip = (cabin) => {
      syncShip();
      chaseSun.copy(space.sunPosition).multiplyScalar(1000).sub(state.position).normalize();
      const landing = state.landing;
      if (cabin) chaseSun.applyQuaternion(chaseQuaternion.copy(state.attitude).invert());
      else chaseOffset.copy(camera.position).multiplyScalar(1000);
      exterior.render(renderer, state.attitude, cabin ? lookQuaternion : camera.quaternion, cabin ? eyeOffset : chaseOffset, {
        cabin, sunDirection: chaseSun,
        gear: Boolean(landing && landing.phase !== "ascend") || state.canLand && state.velocity.length() < 120,
        vtol: Boolean(landing && landing.phase !== "landed"),
        thrust: Math.abs(input.forward || 0),
        boost: state.boosting,
        warp: state.warping ? 1 : state.warpCharge || 0,
        time: input.time,
        scanning: false,
      }, frameDt);
    };
    if (thirdPerson && !photo) {
      if (screensVisible) { onCockpitScreens(null); screensVisible = false; lastProjKey = ""; }
      renderShip(false);
      t0 = stage("함선·조종석 렌더 제출", t0);
      if (!labelHost.hidden && debugFlags.labels) space.updateLabels(camera, width, height, () => false);
      t0 = stage("라벨", t0);
    } else if (photo) {
      if (screensVisible) { onCockpitScreens(null); screensVisible = false; lastProjKey = ""; }
      // 기체를 그린 뒤 같은 프레임에서 사진을 저장한다.
      renderShip(false);
      if (photoShot) savePhoto();
      photoShot = false;
    } else {
    // 흔들림: 워프 중, 또는 대기 마찰 열이 클수록(속도가 빠르고 대기가 짙을수록) 세게
    const heatShake = state.heat > 0.02 ? state.heat * 2.6 : 0;
    // 착륙·이륙 중 덜컹임과 착지 충격
    // 활주 덜컹임(rumble)은 카메라를 거의 흔들지 않는다(멀미 방지). 충돌 충격(impact)만 짧게 흔든다.
    const landShake = (state.rumble || 0) * 0.25 + (state.impact || 0) * 2;
    const shakeAmount = Math.max(state.warping ? 1 : 0, heatShake, landShake);
    const shaking = !calm && shakeAmount > 0.02;
    const useCssCockpit = preferences.odysseyCockpit === "css";
    if (!useCssCockpit && debugFlags.cockpit) cockpit.render(renderer, state.boostProgress, shaking ? input.time : 0, preferences.cockpitShake / 100 * shakeAmount, input.time, lookQuaternion, () => renderShip(true));
    if (!useCssCockpit && debugFlags.cockpit && cockpit.loaded) {
      // 시점·화면크기·함선·흔들림이 바뀔 때만 CSS matrix3d를 다시 계산해 순항 중 CPU 비용을 사실상 0으로 유지한다.
      const projKey = `${width}x${height}|${shipId}|${lookYaw.toFixed(4)}|${lookPitch.toFixed(4)}|${shaking ? Math.round(input.time * 60) : 0}`;
      if (projKey !== lastProjKey || !screensVisible) {
        exterior.camera.updateMatrixWorld();
        cockpit.rig.updateMatrixWorld(true);
        onCockpitScreens(cockpit.projectScreens(exterior.camera, width, height));
        lastProjKey = projKey;
        screensVisible = true;
      }
    } else if (screensVisible) {
      onCockpitScreens(null);
      screensVisible = false;
      lastProjKey = "";
    }
    t0 = stage("함선·조종석 렌더 제출", t0);
    cockpitOccludes.changed = !useCssCockpit && Boolean(lookYaw || lookPitch);
    if (!labelHost.hidden && debugFlags.labels) space.updateLabels(camera, width, height, useCssCockpit ? () => false : cockpitOccludes);
    t0 = stage("라벨", t0);
    }
    }
    t0 = performance.now();
    updateAudio(active, frameDt);
    t0 = stage("효과음", t0);
    if (now >= nextTelemetry) {
      // 초저사양에서는 Vue HUD 상태 갱신 주기를 80ms → 200ms(초당 5회)로 완화해 DOM 리렌더 부하를 낮춘다.
      nextTelemetry = now + (isSuperLowQuality() ? 200 : 80);
      if (state.warping) {
        const digits = Math.floor(Math.random() * 1000000).toString().padStart(6, "0");
        warpSpeedDigits = warpSpeedDigits ? digits.slice(0, 3) + "," + digits.slice(3) : "999,999";
      } else warpSpeedDigits = "";
      const radarContacts = space.radarContacts(state.position, state.attitude, state.warpTargetName);
      // 중앙 목적지 화면은 락온한 천체만, 조준점 호버는 왼쪽 천체 정보 화면에만 보인다
      const lookingAround = Math.abs(lookYaw) + Math.abs(lookPitch) > 0.02;
      const hover = (state.warping && !state.orbiting) || lookingAround ? null : space.targetAtReticle(width, height);
      let aimTarget = null;
      if (locked && !state.warping) {
        const plan = planTargetWarp(state.position, locked);
        aimTarget = { name: locked.name, distance: plan.distance / 1000, eta: plan.duration, locked: true };
      }
      // 충전 중에는 조준이 조금 벗어나도 락온한 천체 위에 표시와 충전 고리를 유지한다
      const warpCue = warpIndicator(hover || (state.warpCharge > 0 ? locked : null));
      cueTarget = warpCue ? hover : null;
      const progressDt = trackProgress(radarContacts, now);
      updateScan(photo ? null : hover, progressDt);
      const focusId = (locked?.id?.startsWith("sol:") ? locked.id : null) || hover?.id || (activeWaypoint && locked?.id === activeWaypoint.id ? activeWaypoint.bodyId : null);
      const focusBase = (focusId && space.describe(focusId, state.position)) || radarContacts[0];
      const focus = focusBase && { ...focusBase, scan: scanReadout(focusBase) };
      shipForward.set(0, 0, -1).applyQuaternion(state.attitude);
      const signedSpeed = state.velocity.length() * Math.sign(state.velocity.dot(shipForward) || 1);
      const telemetry = {
        speed: Math.round(signedSpeed * 3.6),
        lookingAround,
        ...space.readout(state.position),
        radarContacts,
        aimTarget,
        focus,
        throttle: input.forward,
        lockProgress,
        warpCue,
        warpFade: Math.round(warpFade * 100) / 100,
        lockedName: locked?.name || "",
        music: nowPlaying,
        mouseX, mouseY,
        boosting: state.boosting,
        boostReady: state.boostReady,
        boostProgress: Math.round(state.boostProgress * 100),
        gamepad: pad.connected,
        // 마지막으로 쓴 입력 장치가 패드인지(안내 문구용). 연결만 돼 있는 것과 다르다
        padInput: padActive,
        warpTarget: state.warpTargetName,
        warpBlocked: Boolean(state.warpBlocked),
        // 활강 착륙 HUD: 접근·활주 단계와 속력·침하율·활공각
        approach: state.approach ? {
          phase: state.approach.phase,
          airspeedKmh: Math.round(state.approach.airspeed * 3.6),
          sink: Math.round(state.approach.sink * 10) / 10,
          glide: Math.round(state.approach.glide * 10) / 10,
          aoa: Math.round((state.angleOfAttack || 0) * 1800 / Math.PI) / 10,
          airless: !(state.atmosphereDensity > 0),
          hard: state.approach.time < state.approach.hardUntil,
          runway: space.runwayGuide(state.position, state.attitude, space.gravityWell(state.position)),
        } : null,
        warpSpeedDigits,
        warpCountdown: state.warpCharge ? Math.max(1, Math.ceil(WARP_HOLD_SECONDS - state.warpCharge)) : 0,
        warping: state.warping,
        orbiting: state.orbiting,
        well: wellTelemetry(),
        navball: navballQuaternion(),
        descentRate: navballActive ? -state.velocity.dot(navUp) : null,
        ladder: navballActive && !lookingAround ? pitchLadder() : null,
        landingMarker: landingMarker(),
        flightHud: flightHud(),
        landing: { reason: state.landingSite?.reason || "", canLand: state.canLand, hold: state.landHold, phase: state.landing?.phase || null, runway: Boolean(state.landing?.runway), vtolOnly: Boolean(state.vtolOnly), takeoffReady: Boolean(state.takeoffReady), name: state.landing?.name || "" },
        heat: state.heat,
        lockedDistance: locked ? locked.position.clone().multiplyScalar(1000).distanceTo(state.position) / 1000 : null,
        warpExit: state.warpExit?.body,
        waypoint: waypointTelemetry(),
        photo: Boolean(photo),
        thirdPerson: Boolean(thirdPerson),
      };
      if (preferences.odysseyCockpit !== "css") cockpit.updateDisplays(telemetry);
      onTelemetry(telemetry);
      stage("계기 갱신 (80 ms마다)", t0);
    }
    lap("프레임 JS 합계", frameStart);
    recordBenchFrame(frameStart, stageTimes);
  }

  // 효과음: 이번 프레임의 비행 상태를 넘겨 연속음을 조절하고 바뀐 순간에 단발음을 낸다
  const audioUp = new Vector3();
  function updateAudio(active, dt) {
    const well = space.gravityWell(state.position);
    let altitude = null;
    let descentRate = 0;
    if (well?.solid) {
      audioUp.copy(state.position).sub(well.center);
      altitude = audioUp.length() - well.surface;
      descentRate = -state.velocity.dot(audioUp.normalize());
    }
    const scanProgress = scanId ? Math.min(1, scanTime / SCAN_SECONDS) : 0;
    updateOdysseyAudio({
      active: active && isVisible(),
      photo: Boolean(photo),
      mapOpen,
      speed: state.velocity.length(),
      throttle: input.forward,
      rollRatio: state.rollRatio || 0,
      rollPush: state.rollPush || 0,
      turning: Math.max(Math.abs(input.yaw), Math.abs(input.pitch), Math.abs(input.roll)),
      boosting: state.boosting,
      warping: state.warping,
      orbiting: Boolean(state.orbiting),
      warpChargeRatio: state.warpCharge ? Math.min(1, state.warpCharge / WARP_HOLD_SECONDS) : 0,
      wellName: well?.name || "",
      inAtmosphere: skySound.inAtmosphere,
      atmosphereEntry: skySound.entry,
      climbing: skySound.climbing,
      density: skySound.density,
      wind: skySound.wind,
      inCloud: skySound.inCloud,
      heat: state.heat || 0,
      navball: navballActive,
      lockedId: locked?.id || locked?.name || "",
      lockProgress,
      landingPhase: state.landing?.phase || null,
      landed: state.landing?.phase === "landed",
      landHeld: Boolean(input.land),
      landReason: state.landingSite?.reason || "",
      altitude,
      descentRate,
      scanProgress,
      scanRows: Math.floor(scanProgress * 5),
      waypointDistance: activeWaypoint ? waypointPoint.copy(activeWaypoint.position).multiplyScalar(1000).distanceTo(state.position) / 1000 : null,
    }, dt);
    skySound.entry = false;
  }

  function updateSky(time) {
    const dt = lastSkyTime === null ? 0 : Math.min(0.25, Math.max(0, time - lastSkyTime));
    lastSkyTime = time;
    const well = space.gravityWell(state.position);
    const atmosphere = well?.atmosphere;
    let strength = 0;
    let day = 1;
    let fogDensity = 0;
    let inAtmosphere = false;
    let windStrength = 0;
    if (atmosphere) {
      const height = state.position.distanceTo(well.center) - well.radius;
      const density = Math.exp(-Math.max(0, height) / atmosphere.scale);
      skyUp.copy(state.position).sub(well.center).normalize();
      sunDirection.copy(space.sunPosition).multiplyScalar(1000).sub(state.position).normalize();
      // 낮: 해가 지평선 위에 있을수록, 짙은 대기일수록 하늘색이 별을 덮는다
      day = Math.min(1, Math.max(0, (skyUp.dot(sunDirection) + 0.12) / 0.35));
      strength = Math.min(0.97, density ** 0.35 * day * (height < atmosphere.top ? 1 : 0));
      skyMaterial.color.setHex(atmosphere.sky);
      inAtmosphere = height < atmosphere.top;
      if (inAtmosphere) {
        // 안개: 지면 근처 가시거리 약 150 km(지구 기준), 짙은 대기일수록·낮을수록 진하다
        const thickness = Math.min(2.5, Math.max(0.3, atmosphere.density ** 0.25));
        fogDensity = 0.012 * thickness * Math.sqrt(density);
        scene.fog.color.setHex(atmosphere.sky).multiplyScalar(0.12 + 0.88 * day);
        // 바람결: 빠를수록, 공기가 짙을수록
        windStrength = Math.min(0.7, density ** 0.3 * Math.max(0, state.velocity.length() - 150) / 1500);
      }
      skySound.density = density;
      const cloud = CLOUDS[well.id?.replace(/^sol:/, "") ?? ""];
      skySound.inCloud = Boolean(cloud) && Math.abs((state.position.distanceTo(well.center) - well.radius) / 1000 - cloud.altitude) < cloud.thickness / 2;
      // 경계를 위에서 아래로 넘는 순간 번쩍
      if (inAtmosphere && !wasInAtmosphere && state.velocity.dot(skyUp) < 0) {
        skySound.entry = true;
        flashLevel = 1;
        flashMaterial.color.setHex(atmosphere.sky).lerp(new Color(0xffffff), 0.6);
      }
    }
    if (!atmosphere) skySound.inCloud = false;
    skySound.climbing = Boolean(well) && state.velocity.dot(skyUp) > 0;
    skySound.inAtmosphere = inAtmosphere;
    skySound.wind = windStrength;
    wasInAtmosphere = inAtmosphere;
    scene.fog.density = fogDensity;
    flashLevel *= Math.exp(-2.2 * dt);
    flash.visible = flashLevel > 0.01 && !(reduceMotion.matches || preferences.reduceMotion);
    if (flash.visible) {
      flash.position.copy(camera.position);
      flash.quaternion.copy(camera.quaternion);
      flash.translateZ(-1);
      const halfHeight = Math.tan(camera.fov * Math.PI / 360);
      flash.scale.set(halfHeight * 2.2 * camera.aspect, halfHeight * 2.2, 1);
      flashMaterial.opacity = flashLevel * 0.9;
    }
    wind.update(camera, time, windStrength > 0.02 && !state.warping && !state.landing, preferences.reduceMotion || reduceMotion.matches ? 0 : windStrength);
    skyMaterial.opacity = strength;
    sky.visible = strength > 0.01;
    sky.position.copy(camera.position);
    sky.scale.setScalar(1);
    clouds.update(camera, atmosphere ? well : null, state.position, day);
  }

  // 천체 가까이(대기 안, 대기가 없으면 반경의 5% 높이 아래)에서만: 항법구 자세(세계 동·위·남 → 조종석 좌표) 사원수 배열.
  // 그 밖에서는 기존 홀로그램(주변 천체 레이더)을 보여준다.
  let navballActive = false;
  function navballQuaternion() {
    navballActive = false;
    const well = space.gravityWell(state.position);
    if (!well) return null;
    const near = Math.max(well.atmosphere?.top || 0, well.radius * 0.05);
    if (state.position.distanceTo(well.center) - well.surface > near) return null;
    navballActive = true;
    navUp.copy(state.position).sub(well.center).normalize();
    navNorth.set(0, 1, 0).applyQuaternion(well.quaternion);
    navNorth.addScaledVector(navUp, -navNorth.dot(navUp));
    if (navNorth.lengthSq() < 1e-8) navNorth.copy(space.eclipticNorth).addScaledVector(navUp, -space.eclipticNorth.dot(navUp));
    navNorth.normalize();
    navSouth.copy(navNorth).negate();
    navEast.crossVectors(navUp, navSouth).normalize();
    navQuaternion.setFromRotationMatrix(navBasis.makeBasis(navEast, navUp, navSouth));
    return navInverse.copy(state.attitude).invert().multiply(navQuaternion).toArray();
  }

  // 각도계: 지평선 기준 시선의 피치·롤(°)과 세로 화각. 화면 가운데 사다리 눈금으로 그린다.
  const ladderForward = new Vector3();
  const ladderRight = new Vector3();
  const ladderUp = new Vector3();
  function pitchLadder() {
    ladderForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    ladderRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    ladderUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const pitch = Math.asin(Math.max(-1, Math.min(1, ladderForward.dot(navUp)))) * 180 / Math.PI;
    const roll = Math.atan2(ladderRight.dot(navUp), ladderUp.dot(navUp)) * 180 / Math.PI;
    return { pitch, roll, fov: camera.fov };
  }

  // 착륙 지점 마커: 화면 좌표(0~1)와 착륙 가능 여부. 화면 밖·뒤·조종석에 가리면 없음.
  const markerPoint = new Vector3();
  // 워프 표시: 조준점에 들어온 천체 위에 뜨는 괄호. 이 상태에서 워프 키를 누르면 락온 + 워프 충전
  const cuePoint = new Vector3();
  function warpIndicator(hover) {
    if (!hover || photo || mapOpen || state.landing || (state.warping && !state.orbiting)) return null;
    // 표시는 천체 라벨 자체에 붙인다(태양계 라벨은 data-body=이름, 심우주 라벨은 data-body=id)
    const bodyKey = hover.id?.startsWith("sol:") ? hover.id.slice(4) : hover.id;
    const label = bodyKey && [...labelHost.children].find(element => element.dataset.body === bodyKey && !element.hidden);
    if (!label) return null;
    cuePoint.copy(hover.position).addScaledVector(state.position, -1 / 1000);
    const distance = cuePoint.length();
    if (!(distance > 0)) return null;
    cuePoint.divideScalar(distance).add(camera.position).project(camera);
    if (cuePoint.z > 1 || Math.abs(cuePoint.x) > 1 || Math.abs(cuePoint.y) > 1) return null;
    if (!thirdPerson && cockpitOccludes(cuePoint.x, cuePoint.y)) return null;
    const well = space.gravityWell(state.position);
    const inAtmosphere = Boolean(well?.atmosphere && state.position.distanceTo(well.center) - well.radius < well.atmosphere.top);
    // 대기권 안에서는 워프할 수 없으니 표시하지 않는다(대기가 없는 천체는 지표 근처에서도 뜬다)
    if (inAtmosphere) return null;
    const status = state.warpCharge > 0 ? "charging" : "ready";
    return {
      label, name: hover.name, distance: Math.max(0, distance - (hover.radiusKm || 0)),
      locked: locked?.name === hover.name, status, charge: Math.min(1, (state.warpCharge || 0) / WARP_HOLD_SECONDS),
    };
  }
  // 비행 HUD: 비행 모델 안(지면 가까이·대기 안)에서 화면 중앙에 그린다.
  // 비행경로 표지(FPM)는 속도 방향을 화면에 투영한 곳 — 기체가 실제로 가는 곳이다.
  const hudUp = new Vector3();
  // 1인칭: 콕핏 모델에 가리지 않는 앞유리 영역(화면 0~1). 중앙에서 위·아래·좌·우로 가림이 시작되는 곳을 찾는다
  function glassEdge(dx, dy) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      if (cockpitOccludes(dx * mid, dy * mid)) hi = mid; else lo = mid;
    }
    return lo;
  }
  function windshield() {
    if (cockpitOccludes(0, 0)) return null;
    const top = glassEdge(0, 1), bottom = glassEdge(0, -1), left = glassEdge(-1, 0), right = glassEdge(1, 0);
    return { top: (1 - top) / 2, bottom: (1 - bottom) / 2, left: (1 - left) / 2, right: (1 - right) / 2 };
  }
  function flightHud() {
    if (!(state.flightModel > 0.3) || state.landing || state.warping) return null;
    const speed = state.velocity.length();
    const well = space.gravityWell(state.position);
    if (!well) return null;
    hudUp.copy(state.position).sub(well.center).normalize();
    const vertical = state.velocity.dot(hudUp);
    const horizontal = Math.sqrt(Math.max(0, speed * speed - vertical * vertical));
    let fpm = null;
    if (speed > 3) {
      markerPoint.copy(state.velocity).normalize().add(camera.position).project(camera);
      const behind = markerPoint.z > 1;
      const x = behind ? -markerPoint.x : markerPoint.x, y = behind ? -markerPoint.y : markerPoint.y;
      const clamped = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.9;
      const nx = Math.max(-0.9, Math.min(0.9, x)), ny = Math.max(-0.9, Math.min(0.9, y));
      fpm = { x: (nx + 1) / 2, y: (1 - ny) / 2, clamped };
      if (!thirdPerson && cockpitOccludes(nx, ny)) fpm = null; // 콕핏 뒤로 들어가면 그리지 않는다
    }
    const radar = state.radarAltitude ?? Infinity;
    return {
      fpm,
      speedKmh: Math.round(speed * 3.6),
      vrKmh: state.rotateSpeed && state.rotateSpeed < 900 ? Math.round(state.rotateSpeed * 3.6) : null,
      radar: Number.isFinite(radar) && radar < 3000 ? Math.max(0, Math.round(radar)) : null,
      vs: Math.round(vertical * 10) / 10,
      glide: horizontal > 1 && vertical < 0 ? Math.round(Math.atan2(-vertical, horizontal) * 1800 / Math.PI) / 10 : 0,
      aoa: Math.round((state.angleOfAttack || 0) * 1800 / Math.PI) / 10,
      airless: !(state.atmosphereDensity > 0),
      onGround: Boolean(state.onGround),
      takeoffReady: Boolean(state.takeoffReady),
      hard: Boolean(state.approach && state.approach.time < state.approach.hardUntil),
      thirdPerson: Boolean(thirdPerson),
      glass: thirdPerson ? null : windshield(),
    };
  }
  function landingMarker() {
    const site = state.landingSite;
    if (!site || state.landing?.phase === "landed" || state.landing?.phase === "ascend") return null;
    markerPoint.copy(site.point).sub(state.position).multiplyScalar(1 / 1000).add(camera.position).project(camera);
    if (markerPoint.z > 1 || Math.abs(markerPoint.x) > 1 || Math.abs(markerPoint.y) > 1) return null;
    if (cockpitOccludes(markerPoint.x, markerPoint.y)) return null;
    return {
      x: (markerPoint.x + 1) / 2, y: (1 - markerPoint.y) / 2,
      ok: !site.reason, reason: site.reason,
      distance: site.point.distanceTo(state.position),
    };
  }

  // 중력장 정보: 계기판의 고도계와 중력장 진입 표시에 쓴다 (km)
  function wellTelemetry() {
    const well = space.gravityWell(state.position);
    if (!well) return null;
    const distance = state.position.distanceTo(well.center);
    return {
      id: well.id,
      name: well.name,
      altitude: (distance - well.radius) / 1000,
      ground: (distance - well.surface) / 1000,
      reach: (well.reach - well.radius) / 1000,
      atmosphereTop: well.atmosphere ? well.atmosphere.top / 1000 : 0,
      atmosphereScale: well.atmosphere ? well.atmosphere.scale / 1000 : 0,
      tau: well.tau,
      density: state.atmosphereDensity || 0,
    };
  }

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  canvas.addEventListener("click", engage, options);
  canvas.addEventListener("blur", clearInput, options);
  window.addEventListener("keydown", onKeyDown, options);
  window.addEventListener("keydown", unlockOdysseyAudio, options);
  window.addEventListener("pointerdown", unlockOdysseyAudio, options);
  window.addEventListener("keyup", onKeyUp, options);
  window.addEventListener("blur", releaseControls, options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) releaseControls(); }, options);
  document.addEventListener("mousemove", onMouse, options);
  document.addEventListener("mousedown", onMouseButton, options);
  document.addEventListener("mouseup", onMouseButton, options);
  canvas.addEventListener("contextmenu", event => event.preventDefault(), options);
  document.addEventListener("pointerlockchange", onLockChange, options);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  frame = requestAnimationFrame(tick);

  const api = {
    // 디버그 모드(개발자 패널)용
    debug: {
      flags: debugFlags,
      terrain: terrainDebug,
      perf,
      terrainStats: () => space.terrainStats(),
      teleport,
      startBenchmark,
      get benchmarking() { return bench ? `${bench.phase + 1}/${benchPhases.length} ${benchPhases[bench.phase]?.name ?? ""}${bench.warm > 0 ? " (준비)" : ""}` : ""; },
      get benchResults() { return benchResults; },
      get benchSpikes() { return benchSpikes; },
      setThirdPerson(value) { thirdPerson = value; },
      get thirdPerson() { return thirdPerson; },
      state,
    },
    releaseControls,
    setMapFocus: (id) => map?.setFocus(id),
    setMapOpen(value) {
      ensureMap();
      mapOpen = value;
      if (value) {
        releaseControls();
        map.resize(width, height);
        map.setFocus("ship");
      }
      map.setOpen(value);
      labelHost.style.visibility = value ? "hidden" : "";
    },
    catalog: () => [...space.catalog(), ...eggs.catalog()],
    lockBody: (id) => lockTarget(id),
    // 아틀라스 비행장 활주로로 돌아가 주기 상태로 세운다(워프·부스터·락온은 끈다)
    returnToAirfield() {
      Object.assign(state, { warping: false, warpExit: null, warpCharge: 0, boosting: false, boostTime: 0, orbiting: false, heat: 0, grounded: false });
      state.angularVelocity.set(0, 0, 0);
      locked = null;
        throttleLevel = 0;
      space.spawnAtRunway(state);
      viewReady = false;
      accumulator = 0;
    },
    // 이스터에그 근처로 순간이동하고 그 신호에 락온
    flyToEgg(id) {
      const km = eggs.standoff(id);
      if (!km) return "";
      state.landing = null;
        state.warping = false;
      state.position.copy(km).multiplyScalar(1000);
      state.velocity.set(0, 0, 0);
      return lockTarget(id) || "신호";
    },
    waypoints: () => waypoints.map(({ id, kind, name, body, bodyId, bodyName, text }) => ({ id, kind, name, body, bodyId, bodyName, text })),
    activeWaypoint: () => activeWaypoint?.id || null,
    clearWaypoint() {
      if (activeWaypoint && locked?.id === activeWaypoint.id) locked = null;
      activeWaypoint = null;
    },
    setPhoto: (value) => setPhoto(value),
    setPhotoLook: (look) => adjustPhotoLook(look),
    takePhoto() { if (photo) photoShot = true; },
    dispose() {
      canvas.style.filter = "";
      saveFlight(state, space);
      longTaskObserver?.disconnect();
      cancelAnimationFrame(frame);
      stopOdysseyAudio();
      listeners.abort();
      releaseControls();
      document.documentElement.classList.remove("gamepad-active");
      observer.disconnect();
      map?.dispose();
      streaks.dispose();
      shadow.dispose();
      warpLens.dispose();
      flames.dispose();
      sky.geometry.dispose();
      clouds.dispose();
      wind.dispose();
      flash.geometry.dispose();
      flashMaterial.dispose();
      skyMaterial.dispose();
      eggs.dispose();
      space.dispose();
      cockpit.dispose();
      exterior.dispose();
      renderer.dispose();
      // GPU 문맥을 바로 돌려준다(저사양 기기에서 다른 모드의 VRAM 확보)
      renderer.forceContextLoss();
      // 초저사양에서는 공용 ImageBitmap 텍스처 캐시도 비워 다음 모드용 메모리를 확보한다.
      if (isSuperLowQuality()) clearTextureBitmapCache();
    },
  };
  if (import.meta.env.DEV) window.__odyssey.debug = api.debug;
  return api;
}
