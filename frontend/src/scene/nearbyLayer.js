import { isUniverseObjectVisible } from "../data/universeVisibility";
import { preferences } from "../data/preferences";
import {
  AdditiveBlending, Box3, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedBufferAttribute, Matrix4,
  MathUtils, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion, Ray, Raycaster, Scene, Vector2, Vector3,
} from "three";
import { Line2, LineGeometry, LineMaterial, OrbitControls } from "three-stdlib";
import { addedNearbyStars, boundNebulaStars, clusterById, compactObjects, constellationStars, equatorialPosition, exoplanetHosts, galacticCepheids, hasPulsarBeam, kerbolSystem, nearbySystems, SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import { createArmHighlightGeometry, createGalacticClouds, GALACTIC_CENTER, GALACTIC_NORTH, isHighlightArm, makeStarTexture, ORION_ARM_ID } from "./milkyWay";
import { isUndiscoveredSurfaceEgg } from "../data/easterEggs";
import { clusterOverviewMinimum, createClusterModels, createLandmarkModels, galacticLandmarks, landmarkVisible } from "./galacticLandmarks";
import { LOCAL_GROUP_START_PC, GALAXY_START_PC, interstellarZoomDistance, interstellarZoomPosition, INTERSTELLAR_DISTANCES_PC, LOCAL_ARM_START_PC } from "./zoomScale";

import { createClusterMotion, rotateClusterMember, updateClusterMotion } from "./clusterMotion";
import { createStellarCaption, setStellarCaption } from "./stellarCaption";
import { fadeLabelOpacity } from "./detailVisibility";
import { stellarComponents } from "./stellarSystemLayer";
import { createNebulaVolume, disposeNebulaVolume, setNebulaOpacity } from "./nebulaVolume";
import {
  createBakedCrabVolume, createBakedNebulaVolume, createBakedOrionVolume, disposeBakedOrionVolume, ORION_HIGHLIGHT_REGIONS, updateOrionVolumeHighlight,
} from "./bakedOrionVolume";

const galaxyView = new Vector3();
const PREVIEW_LIMIT = 64;
const LABEL_LIMIT = 32;
const PICK_RADIUS = 12;
const STAR_HOVER_LIMIT_PC = interstellarZoomDistance(
  (interstellarZoomPosition(LOCAL_ARM_START_PC, 1) + interstellarZoomPosition(GALAXY_START_PC, 1)) / 2, 1,
);
const canHoverAtDistance = (system, distance) => system.kind !== "system" || Boolean(system.boundNebulaId) || distance < STAR_HOVER_LIMIT_PC;
const NEBULA_FULL_VISIBILITY_PC = 50;
const NEBULA_MAX_VISIBILITY_PC = 150;
const NEBULA_LABEL_FADE_PC = [1800, 8000];
const CARINA_COMPLEX_ID = "nebula:carina";
const CARINA_OVERVIEW_FADE_PC = [4500, 16000];
const NEBULA_DETAIL_LABEL_FADE_PC = [300, 750];
const NEBULA_OVERVIEW_LABEL_LIMIT = 5;
const NEBULA_OVERVIEW_PRIORITY = new Map([
  "orion-complex", "carina", "crab", "m57", "helix", "cygnus-loop", "cas-a",
  "butterfly", "southern-ring", "mycn18", "bubble", "sn1987a",
].map((id, index) => ["nebula:" + id, index]));
const BAKED_NEBULA_MIN_ANGULAR_RADIUS = 0.022;
const BAKED_CRAB_MODEL = "crab-nebula-blender";
const hasDistantNebulaModel = system => Boolean(system.bakedVolume) || system.model === BAKED_CRAB_MODEL;
// 품질·성운 설정에 따른 레이마칭 샘플 수 (super-low 추가로 프래그먼트 셰이더 비용 절감)
const BAKED_NEBULA_SAMPLES = { "super-low": 24, low: 44, medium: 72, high: 104 };
const PROCEDURAL_NEBULA_SAMPLES = { "super-low": 14, low: 24, medium: 48, high: 64 };
const NEBULA_FULL_LOD_DIAMETER_PX = 280;
const NEBULA_LOW_LOD_DIAMETER_PX = 48;
const NEBULA_MOVING_SAMPLE_FACTOR = 44 / 72;
const NEBULA_MOTION_HOLD_SECONDS = 0.12;
const ORION_COMPLEX_LABEL_FADE_PC = [3500, 12000];
const ORION_REGION_DETAIL_END_PC = 425;
const ORION_COMPLEX_ID = "nebula:orion-complex";
// The overview atlas includes a transparent margin around Orion's visible structure.
const ORION_HOVER_BOUNDS = new Box3(new Vector3(-.38, -.38, -.43), new Vector3(.38, .38, .43));
const LAMBDA_ID = "nebula:lambda-orionis";
const COLLINDER_69_ID = "cluster:collinder-69";
const belongsToLambda = system => system.hip === 26207 || system.id === LAMBDA_ID ||
  system.parentId === LAMBDA_ID || system.id === COLLINDER_69_ID || system.clusterId === COLLINDER_69_ID;
const ORION_HIGHLIGHT_IDS = Object.keys(ORION_HIGHLIGHT_REGIONS);
const BAKED_ORION_COMPLEX_MODEL = "orion-complex-blender";
const ORBIT_TOGGLE_FADE_SECONDS = 0.24;
const WORLD_UP = new Vector3(0, 1, 0);
const GALACTIC_ROLL_SETTLE_SECONDS = 0.8;
const GALACTIC_POLAR_MARGIN = MathUtils.degToRad(4);
const DENSE_CLUSTER_SIZE = 5000;
const OMEGA_CENTAURI_ID = "cluster:omega-cen";
const OMEGA_BRIGHT_STAR_COUNT = 512;
const DECORATION_TILE_PX = 48;
const STARS_PER_TILE = 6;

// Limit caption and indicator work in dense fields while retaining every projected star for picking.
function denseDecorationCandidates(visibleStars, selectedId, width) {
  const columns = Math.ceil(width / DECORATION_TILE_PX) + 1;
  const tiles = [];
  const candidates = [];
  for (const star of visibleStars) {
    const { system } = star;
    if (!system.clusterId || system.id === selectedId || system.hasProperName) {
      candidates.push(star);
      continue;
    }
    const tileIndex = Math.floor(star.y / DECORATION_TILE_PX) * columns + Math.floor(star.x / DECORATION_TILE_PX);
    const tile = tiles[tileIndex] ??= [];
    let index = Math.min(tile.length, STARS_PER_TILE - 1);
    if (tile.length === STARS_PER_TILE && tile[index].focusDistance <= star.focusDistance) continue;
    while (index > 0 && tile[index - 1].focusDistance > star.focusDistance) {
      tile[index] = tile[index - 1];
      index--;
    }
    tile[index] = star;
  }
  for (const tile of tiles) {
    if (tile) candidates.push(...tile);
  }
  return candidates;
}
// Galactic +longitude at the Sun is reached by a negative turn about Galactic north.
const GALACTIC_ROTATION_RATE = -0.065;

function createOrbitLineMaterial() {
  const material = new LineMaterial({
    color: 0xffbb68, linewidth: 2.1, transparent: true, depthWrite: false, toneMapped: false,
  });
  material.uniforms.orbitFadeOrigin = { value: -1 };
  material.vertexShader = material.vertexShader
    .replace("varying vec2 vUv;", `varying vec2 vUv;
      attribute float orbitStartProgress;
      attribute float orbitEndProgress;
      varying float orbitProgress;`)
    .replace("void main() {", `void main() {
      orbitProgress = mix(orbitStartProgress, orbitEndProgress, clamp(position.y, 0.0, 1.0));`);
  material.fragmentShader = material.fragmentShader
    .replace("varying vec2 vUv;", "varying vec2 vUv; varying float orbitProgress; uniform float orbitFadeOrigin;")
    .replace("gl_FragColor = vec4( diffuseColor.rgb, alpha );", `
      if (orbitFadeOrigin >= 0.0) {
        if (orbitProgress < orbitFadeOrigin || orbitFadeOrigin >= 1.0) discard;
        float remaining = (1.0 - orbitProgress) / max(1.0 - orbitFadeOrigin, 0.0000001);
        alpha *= remaining * remaining;
      }
      gl_FragColor = vec4(diffuseColor.rgb, alpha);`);
  return material;
}

function createOrbitLineGeometry(positions, isOpen) {
  const geometry = new LineGeometry().setPositions(positions);
  const segments = positions.length / 3 - 1;
  const progress = new Float32Array(segments + 1);
  if (isOpen) {
    let length = 0;
    for (let index = 1; index <= segments; index++) {
      const end = index * 3;
      length += Math.hypot(positions[end] - positions[end - 3], positions[end + 1] - positions[end - 2],
        positions[end + 2] - positions[end - 1]);
      progress[index] = length;
    }
    if (length > 0) {
      for (let index = 1; index <= segments; index++) progress[index] /= length;
    }
  } else {
    progress.fill(0.5);
  }
  geometry.setAttribute("orbitStartProgress", new InstancedBufferAttribute(progress.subarray(0, segments), 1));
  geometry.setAttribute("orbitEndProgress", new InstancedBufferAttribute(progress.subarray(1), 1));
  return geometry;
}
const GENERAL_CLUSTER_LABEL_FADE_START_PC = 5000;
const GENERAL_CLUSTER_LABEL_FADE_END_PC = 30000;
const MAIN_CLUSTER_LABEL_FADE_START_PC = 10000;
const MAIN_CLUSTER_LABEL_FADE_END_PC = 50000;
const clusterLabelPriority = star => Number(star.system.labelTier === "main");
const labelsOverlap = (star, other) =>
  Math.abs(star.y - other.y) < 22 &&
  star.x < other.x + 22 + (other.system.labelName ?? other.system.displayName).length * 6 &&
  other.x < star.x + 22 + (star.system.labelName ?? star.system.displayName).length * 6;
const CAPTION_GAP = 8;
const CAPTION_OFFSETS = Array.from({ length: 81 }, (_, index) => ({
  x: (index % 9 - 4) * 32,
  y: (Math.floor(index / 9) - 4) * 28,
})).sort((a, b) => a.x ** 2 + a.y ** 2 - b.x ** 2 - b.y ** 2);

function spaceCanvasCaptions(labels, shown, width, height) {
  const blocked = new Set();
  const captions = shown.flatMap((star, index) => {
    const { caption } = labels[index];
    if (caption.hidden) return [];
    const member = Boolean(star.system.clusterId);
    const compactWidth = caption.querySelector?.(".stellar-caption-short")?.offsetWidth;
    const estimatedWidth = (star.system.labelName ?? star.system.displayName).length * (member ? 7 : 13) + 12;
    return [{
      caption, member, id: star.system.id, pairMember: Boolean(star.system.labelGroup),
      movable: star.system.kind === "arm" || member || Boolean(star.system.labelGroup) ||
        (star.system.kind === "nebula" && star.system.parentId.startsWith("nebula:")),
      x: Math.round(star.x) - 8 + (caption.offsetLeft ?? 16),
      y: Math.round(star.y) - 8 + (caption.offsetTop ?? -2),
      width: compactWidth ? compactWidth + 12 : caption.offsetWidth || estimatedWidth,
      height: caption.offsetHeight || 22,
    }];
  });
  const occupied = captions.filter(label => !label.movable);
  for (const label of captions.filter(label => label.movable)) {
    const candidates = CAPTION_OFFSETS.map(offset => ({
      x: MathUtils.clamp(label.x + offset.x, CAPTION_GAP, Math.max(CAPTION_GAP, width - label.width - CAPTION_GAP)),
      y: MathUtils.clamp(label.y + offset.y, CAPTION_GAP, Math.max(CAPTION_GAP, height - label.height - CAPTION_GAP)),
    }));
    const avoids = ({ x, y }, other) =>
      x + label.width + CAPTION_GAP <= other.x || other.x + other.width + CAPTION_GAP <= x ||
      y + label.height + CAPTION_GAP <= other.y || other.y + other.height + CAPTION_GAP <= y;
    const free = candidates.find(candidate => occupied.every(other => avoids(candidate, other)));
    if (!free && label.member) {
      blocked.add(label.id);
      continue;
    }
    const position = free ?? (label.pairMember
      ? candidates.find(candidate => occupied.every(other => !other.pairMember || avoids(candidate, other)))
      : null) ?? candidates[0];
    occupied.push({ ...label, ...position });
    label.caption.style.translate = `${position.x - label.x}px ${position.y - label.y}px`;
  }
  return blocked;
}
function compactMarkerType(system) {
  return hasPulsarBeam(system) ? "pulsar" : system.type;
}

const EXOPLANET_HOST_FADE_PC = [12, 55];
const EXOPLANET_HOST_RANGE_PC = [40, 110];

const distanceBlend = (distance, start, end) => MathUtils.smoothstep(
  Math.log(distance), Math.log(start), Math.log(end));
const spectralColors = { W: 0xaecbff, O: 0x91b2ff, B: 0xa9c5ff, A: 0xd9e7ff, F: 0xfff9e8, G: 0xffedbd, K: 0xffcb92, M: 0xffa482 };

function makeStarPoints(stars, sharedTexture) {
  const positions = [];
  const colors = [];
  const color = new Color();
  for (const { system, position } of stars) {
    positions.push(position.x, position.y, position.z);
    color.setHex(system.distant ? 0xffcf90 : spectralColors[system.spectralType?.[0]] ??
      (system.bpRp > 2 ? 0xffae90 : system.bpRp > 0.8 ? 0xffe3b0 : 0xd8e8ff));
    colors.push(color.r, color.g, color.b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const material = new PointsMaterial({
    map: sharedTexture ?? makeStarTexture(), size: sharedTexture ? 5 : 12, sizeAttenuation: false,
    vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false,
  });
  return new Points(geometry, material);
}

function preparePointRotations(members, motion) {
  const rotations = [];
  const offset = new Vector3();
  const base = new Vector3();
  const tangent = new Vector3();
  for (let index = 0; index < members.length; index++) {
    const member = members[index];
    const rate = motion.rates.get(member.id);
    if (!rate) continue;
    offset.fromArray(member.positionPc).sub(motion.origin);
    base.copy(motion.origin).addScaledVector(motion.axis, motion.axis.dot(offset));
    offset.fromArray(member.positionPc).sub(base);
    tangent.crossVectors(motion.axis, offset);
    rotations.push(3 * index, rate, base.x, base.y, base.z, offset.x, offset.y, offset.z, tangent.x, tangent.y, tangent.z);
  }
  return new Float64Array(rotations);
}

function rotatePointPositions(positions, rotations, time) {
  for (let i = 0; i < rotations.length; i += 11) {
    const index = rotations[i];
    const angle = rotations[i + 1] * time;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    positions[index] = rotations[i + 2] + rotations[i + 5] * cosine + rotations[i + 8] * sine;
    positions[index + 1] = rotations[i + 3] + rotations[i + 6] * cosine + rotations[i + 9] * sine;
    positions[index + 2] = rotations[i + 4] + rotations[i + 7] * cosine + rotations[i + 10] * sine;
  }
}

export class NearbyLayer {
  camera = new PerspectiveCamera(50, 1, 0.001, 3200000);
  scene = new Scene();
  rotatingGalaxy = new Group();
  projection = new Vector3();
  viewProjection = new Matrix4();
  memberPosition = new Vector3();
  cameraOffset = new Vector3();
  viewTarget = new Vector3();
  previousViewTarget = new Vector3();
  tiltAxis = new Vector3();
  tiltProgress = 0;
  overviewTiltEnabled = false;
  orbitRoll = 0;
  keyboardRoll = 0;
  galacticRollLock = null;
  localDrag = null;
  localDragMoved = false;
  dragOffset = new Vector3();
  dragCandidate = new Vector3();
  localScreenUp = new Vector3();
  localViewDirection = new Vector3();
  localViewRotation = new Quaternion();
  dragAxis = new Vector3();
  nebulaDirection = new Vector3();
  nebulaRotation = new Quaternion();
  nebulaAimStep = new Quaternion();
  nebulaRegionPosition = new Vector3();
  nebulaVolumes = new Map();
  nebulaLodCenter = new Vector3();
  nebulaPreviousCameraPosition = new Vector3();
  nebulaPreviousCameraRotation = new Quaternion();
  nebulaMotionHold = 0;
  nebulaSampleFactor = 1;
  nebulaPickRay = new Raycaster();
  orionHoverRay = new Ray();
  orionHoverInverse = new Matrix4();
  nebulaPickNdc = new Vector2();
  nebulaPickCenter = new Vector3();
  hoveredNebulaLabel = null;
  orionHighlightProgress = ORION_HIGHLIGHT_IDS.map(() => 0);
  orionHighlightWeights = ORION_HIGHLIGHT_IDS.map(() => 0);
  nebulaBakes = new Map();
  orbitToggleProgress = 1;
  orbitDirection = new Vector3();
  orbitScreenUp = new Vector3();
  orbitReferenceUp = new Vector3();
  backdropFade = 0;
  deepFieldFade = 0;
  backdropScene = new Scene();
  backdropCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  backdrop = new Mesh(new PlaneGeometry(2, 2),
    new MeshBasicMaterial({ color: 0, transparent: true, depthTest: false, depthWrite: false }));
  scaleLevel = "nearby";
  zoomDestination = null;
  focusStep = new Vector3();
  clusterMotions = new Map([...clusterById.values()].filter(cluster => !cluster.boundNebulaId)
    .map(cluster => [cluster.id, createClusterMotion(cluster)]));
  clusterMembers = new Map([...clusterById.values()].map(cluster => [
    cluster.id, cluster.members.map(system => ({ system, position: new Vector3(...system.positionPc) })),
  ]));
  stars = [...nearbySystems, ...addedNearbyStars].map(system => ({ system, position: new Vector3(...system.positionPc) }));
  exoplanetTargets = exoplanetHosts.filter(system => !system.distanceIsIllustrative)
    .map(system => ({ system, position: new Vector3(...system.positionPc) }));
  compactTargets = compactObjects.filter(object => object.positionPc && object.id !== "black-hole:sgr-a")
    .map(system => ({ system, position: new Vector3(...system.positionPc) }));
  gaiaBlackHoleTargets = this.compactTargets.filter(({ system }) => system.catalog === "Gaia DR4" && !system.candidate);
  standaloneCompactTargets = this.compactTargets.filter(({ system }) => !system.hostSystemId);
  nebulaStarTargets = boundNebulaStars.map(system => ({ system, position: new Vector3(...system.positionPc), reveal: 0 }));
  constellationTargets = constellationStars.filter(system => !system.boundNebulaId).map(system => ({ system, position: new Vector3(...system.positionPc) }));
  distantStars = galacticCepheids.map(system => ({ system, position: new Vector3(...system.positionPc) }));
  landmarks = [...galacticLandmarks, { ...kerbolSystem, position: new Vector3(...kerbolSystem.positionPc) }]
    .map(system => ({ system, position: system.position }));
  nebulaLandmarks = this.landmarks.filter(({ system }) => system.kind === "nebula");
  nearbyCandidates = [...this.stars, ...this.landmarks.filter(({ system }) => system.kind === "cluster" || system.kind === "nebula" || system.easterEgg)];
  galacticCandidates = [this.stars[0], ...this.landmarks];
  extendedCandidates = [...this.galacticCandidates, ...this.distantStars];
  overlapCandidates = [...this.extendedCandidates, ...this.stars.slice(1)];
  byId = new Map([...this.stars, ...this.nebulaStarTargets, ...this.constellationTargets, ...this.compactTargets, ...this.exoplanetTargets, ...exoplanetHosts.filter(system => system.distanceIsIllustrative)
    .map(system => ({ system, position: new Vector3(...system.positionPc) })), ...this.distantStars, ...this.landmarks, ...[...this.clusterMembers.values()].flat()].map(star => [star.system.id, star]));
  visibleStars = [];
  lastCamera = new Matrix4();
  visibilityState = {};
  hiddenObjects = null;
  armHighlights = new Map();
  armHighlightStrength = 0;

  constructor(canvas, labels, select) {
    this.localOrbitControls = this.createOrbitControls(canvas, WORLD_UP);
    this.galacticOrbitControls = this.createOrbitControls(canvas, GALACTIC_NORTH);
    this.galacticOrbitControls.minPolarAngle = GALACTIC_POLAR_MARGIN;
    this.galacticOrbitControls.maxPolarAngle = Math.PI - GALACTIC_POLAR_MARGIN;
    this.camera.up.copy(WORLD_UP);
    this.controls = this.localOrbitControls;
    this.localLeftButton = this.localOrbitControls.mouseButtons.LEFT;
    canvas.addEventListener("pointerdown", this.onOrbitPointerDown, true);
    canvas.addEventListener("pointermove", this.onLocalPointerMove, true);
    canvas.addEventListener("pointerup", this.onLocalPointerEnd, true);
    canvas.addEventListener("pointercancel", this.onLocalPointerEnd, true);
    canvas.addEventListener("lostpointercapture", this.onLocalPointerEnd, true);
    this.backdrop.position.z = -1;
    this.backdropScene.add(this.backdrop);
    this.points = makeStarPoints(this.stars.slice(1));
    this.nebulaStarPoints = this.nebulaStarTargets.map(star => makeStarPoints([star], this.points.material.map));
    this.cepheidPoints = makeStarPoints(this.distantStars, this.points.material.map);
    this.constellationPoints = makeStarPoints(this.constellationTargets, this.points.material.map);
    this.exoplanetPoints = makeStarPoints(this.exoplanetTargets, this.points.material.map);
    this.exoplanetPoints.material.size = 4;
    const [fullRange, hiddenRange] = EXOPLANET_HOST_RANGE_PC;
    this.exoplanetPoints.material.onBeforeCompile = shader => {
      shader.uniforms.hostRange = { value: new Vector2(fullRange, hiddenRange) };
      shader.vertexShader = "uniform vec2 hostRange; varying float hostFade;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n hostFade = 1.0 - smoothstep(hostRange.x, hostRange.y, length(mvPosition.xyz));",
      );
      shader.fragmentShader = "varying float hostFade;\n" + shader.fragmentShader.replace(
        "vec4( diffuse, opacity )", "vec4( diffuse, opacity * hostFade )",
      );
    };
    this.rotatingGalaxy.add(...this.nebulaStarPoints, this.points, this.cepheidPoints, this.constellationPoints, this.exoplanetPoints);
    this.scene.add(this.rotatingGalaxy);
    this.previewContainer = labels;
    this.select = select;
    this.previews = [];
    this.previewMembers = new Map();
    this.labels = Array.from({ length: LABEL_LIMIT }, () => this.createLabel());
  }

  createOrbitControls(canvas, up) {
    // OrbitControls captures its rotation axis during construction.
    this.camera.up.copy(up);
    const controls = new OrbitControls(this.camera, canvas);
    controls.enabled = false;
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.maxDistance = INTERSTELLAR_DISTANCES_PC.at(-1);
    controls.addEventListener("start", () => {
      this.overviewTiltEnabled = false;
      this.nebulaAimId = null;
    });
    return controls;
  }

  onOrbitPointerDown = event => {
    if (!this.controls.enabled || event.isPrimary === false || event.button !== 0) return;
    this.localDragMoved = false;
    // nearby 밖(국부 팔·은하·국부 은하군 이상)은 화면 롤을 은하 북극에 맞춰 두므로, 수평 드래그도 은하 북극을 축으로 돈다.
    // 국부 은하군이 빠져 있어 적도 위쪽을 축으로 돌았고, 화면 위쪽과 회전축이 어긋나 보였다.
    const galactic = this.scaleLevel !== "nearby";
    this.useOrbitControls(galactic ? this.galacticOrbitControls : this.localOrbitControls);
    const screenOrbit = this.scaleLevel === "nearby" && event.pointerType !== "touch";
    this.localOrbitControls.mouseButtons.LEFT = screenOrbit ? null : this.localLeftButton;
    if (screenOrbit) {
      this.localDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
      this.updateOrbitUp(0, 0);
    }
  };

  onLocalPointerMove = event => {
    const drag = this.localDrag;
    if (!drag || drag.id !== event.pointerId) return;
    if (!this.controls.enabled || this.scaleLevel !== "nearby") {
      this.localDrag = null;
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!this.localDragMoved && Math.hypot(dx, dy) <= 2) return;
    this.localDragMoved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    this.overviewTiltEnabled = false;
    this.nebulaAimId = null;
    this.zoomDestination = null;
    const radiansPerPixel = Math.PI / Math.max(1, event.currentTarget.clientHeight);
    this.dragLocalOrbit(-dx * radiansPerPixel, -dy * radiansPerPixel);
  };

  onLocalPointerEnd = event => {
    if (this.localDrag?.id === event.pointerId) this.localDrag = null;
  };

  dragLocalOrbit(yaw, pitch) {
    const target = this.controls.target;
    if (this.localViewDirection.lengthSq() === 0) {
      this.localViewDirection.subVectors(this.camera.position, target).normalize();
      this.localScreenUp.copy(WORLD_UP).applyQuaternion(this.camera.quaternion)
        .applyAxisAngle(this.localViewDirection, -this.keyboardRoll);
      this.orbitRoll = 0;
    }
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(yaw), Math.abs(pitch)) / 0.1));
    for (let index = 0; index < steps; index++) {
      this.rotateLocalOffset(yaw / steps, 0, 1);
      this.rotateLocalOffset(pitch / steps, 1, 0);
    }
  }

  rotateLocalOffset(angle, x, y) {
    if (!angle) return;
    const target = this.controls.target;
    this.dragOffset.subVectors(this.camera.position, target);
    this.dragAxis.set(x, y, 0).applyQuaternion(this.camera.quaternion);
    const limit = this.dragOffset.length() * Math.cos(GALACTIC_POLAR_MARGIN);
    const canRotate = fraction => Math.abs(this.dragCandidate.copy(this.dragOffset)
      .applyAxisAngle(this.dragAxis, angle * fraction).dot(WORLD_UP)) <= limit;
    if (!canRotate(1)) {
      let low = 0;
      let high = 1;
      for (let index = 0; index < 10; index++) {
        const fraction = (low + high) / 2;
        if (canRotate(fraction)) low = fraction;
        else high = fraction;
      }
      angle *= low;
    }

    // Apply the same rotation to the offset and screen frame, without reprojection against world up.
    this.localViewRotation.setFromAxisAngle(this.dragAxis, angle);
    this.dragOffset.applyQuaternion(this.localViewRotation);
    this.localScreenUp.applyQuaternion(this.localViewRotation);
    this.localViewDirection.copy(this.dragOffset).normalize();
    this.camera.position.copy(target).add(this.dragOffset);
    this.updateOrbitUp(0, 0);
  }

  useOrbitControls(next) {
    const previous = this.controls;
    if (previous === next) return;
    const up = next === this.galacticOrbitControls ? GALACTIC_NORTH : WORLD_UP;
    const direction = this.orbitDirection.subVectors(this.camera.position, previous.target).normalize();
    const screenUp = this.orbitScreenUp.copy(WORLD_UP).applyQuaternion(this.camera.quaternion);
    const referenceUp = this.orbitReferenceUp.copy(up).addScaledVector(direction, -up.dot(direction)).normalize();
    const alignment = referenceUp.dot(screenUp);
    this.orbitRoll = Math.atan2(direction.dot(referenceUp.cross(screenUp)), alignment) - this.keyboardRoll;

    // Clear inertia in the old coordinate frame without moving the camera.
    this.cameraOffset.copy(this.camera.position);
    previous.enableDamping = false;
    previous.update();
    previous.enableDamping = true;
    this.camera.position.copy(this.cameraOffset);
    next.target.copy(previous.target);
    next.minDistance = previous.minDistance;
    next.enabled = previous.enabled;
    previous.enabled = false;
    this.controls = next;
    this.camera.lookAt(next.target);
  }

  updateOrbitUp(delta, rollDirection) {
    const direction = this.orbitDirection.subVectors(this.camera.position, this.controls.target).normalize();
    if (this.scaleLevel !== "nearby") {
      // 은하 북극 거의 바로 위(2° 안 — 은하 궤도 조작은 4°에서 막으므로 자유 조작으로만 들어온다)에서 내려다보면 "북쪽을 화면 위로" 기준이 정해지지 않는다:
      // 북극을 화면 평면에 투영한 벡터가 0에 가까워 roll 각과 lookAt이 크게 튀어, 확대·축소만 해도 화면이 뒤집혔다.
      // → 이 영역에서는 roll을 맞추지 않고 지금 화면의 위쪽을 그대로 유지한다.
      if (Math.abs(GALACTIC_NORTH.dot(direction)) > Math.cos(GALACTIC_POLAR_MARGIN / 2)) {
        const screenUp = this.orbitScreenUp.copy(WORLD_UP).applyQuaternion(this.camera.quaternion);
        screenUp.addScaledVector(direction, -screenUp.dot(direction));
        if (screenUp.lengthSq() > 1e-12) this.camera.up.copy(screenUp.normalize());
        this.camera.lookAt(this.controls.target);
        return;
      }
      if (!this.galacticRollLock) {
        const reference = this.orbitReferenceUp.copy(GALACTIC_NORTH)
          .addScaledVector(direction, -GALACTIC_NORTH.dot(direction)).normalize();
        const screenUp = this.orbitScreenUp.copy(WORLD_UP).applyQuaternion(this.camera.quaternion);
        const angle = Math.atan2(direction.dot(reference.clone().cross(screenUp)), reference.dot(screenUp));
        this.galacticRollLock = { angle, elapsed: 0 };
        this.localViewDirection.set(0, 0, 0);
        this.orbitRoll = this.keyboardRoll = 0;
      }
      const lock = this.galacticRollLock;
      lock.elapsed = Math.min(GALACTIC_ROLL_SETTLE_SECONDS, lock.elapsed + delta);
      const weight = 1 - MathUtils.smoothstep(lock.elapsed, 0, GALACTIC_ROLL_SETTLE_SECONDS);
      this.camera.up.copy(GALACTIC_NORTH).applyAxisAngle(direction, lock.angle * weight);
      this.camera.lookAt(this.controls.target);
      return;
    }

    if (this.galacticRollLock) {
      this.galacticRollLock = null;
      this.orbitRoll = this.keyboardRoll = 0;
      this.localScreenUp.copy(GALACTIC_NORTH)
        .addScaledVector(direction, -GALACTIC_NORTH.dot(direction)).normalize();
      this.localViewDirection.copy(direction);
    }
    const up = this.controls === this.galacticOrbitControls ? GALACTIC_NORTH : WORLD_UP;
    if (this.localViewDirection.lengthSq() > 0) {
      if (!direction.equals(this.localViewDirection)) {
        this.localViewRotation.setFromUnitVectors(this.localViewDirection, direction);
        this.localScreenUp.applyQuaternion(this.localViewRotation);
        this.localViewDirection.copy(direction);
      }
      const roll = this.keyboardRoll + rollDirection * delta * 1.35;
      this.keyboardRoll = Math.atan2(Math.sin(roll), Math.cos(roll));
      this.camera.up.copy(this.localScreenUp).applyAxisAngle(direction, this.keyboardRoll);
      this.camera.lookAt(this.controls.target);
      return;
    }
    this.orbitRoll *= Math.exp(-14 * delta);
    if (Math.abs(this.orbitRoll) < 0.001) this.orbitRoll = 0;
    const keyboardAngle = this.keyboardRoll + rollDirection * delta * 1.35;
    this.keyboardRoll = Math.atan2(Math.sin(keyboardAngle), Math.cos(keyboardAngle));
    const roll = this.orbitRoll + this.keyboardRoll;
    if (!roll && this.camera.up.equals(up)) return;
    this.camera.up.copy(up).applyAxisAngle(direction, roll);
    this.camera.lookAt(this.controls.target);
  }

  createLabel() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nearby-marker";
    const caption = createStellarCaption();
    button.append(caption);
    button.hidden = true;
    const label = { button, caption, id: null, labelOpacity: 0 };
    button.addEventListener("click", () => {
      if (label.wanted && label.id) this.select(label.id, { adjustZoom: false });
    });
    caption.addEventListener("pointerenter", () => {
      const armSystem = this.byId.get(label.id)?.system;
      if (armSystem?.kind === "arm") this.hoveredArm = { label, id: label.id, arm: armSystem.highlightArm ?? label.id };
      if (this.byId.get(label.id)?.system.kind === "nebula") this.hoveredNebulaLabel = { label, id: label.id };
    });
    caption.addEventListener("pointerleave", () => {
      if (this.hoveredArm?.label === label) this.hoveredArm = null;
      if (this.hoveredNebulaLabel?.label === label) this.hoveredNebulaLabel = null;
    });
    this.previewContainer.append(button);
    return label;
  }

  enter(direction, boundaryDistance) {
    this.hoveredArm = null;
    this.hoveredNebulaLabel = null;
    this.orionHighlightProgress.fill(0);
    this.orionHighlightWeights.fill(0);
    this.updateArmHighlights(1);
    this.zoomDestination = null;
    this.nebulaAimId = null;
    this.followedId = null;
    this.tiltProgress = 0;
    this.overviewTiltEnabled = true;
    this.cameraOffset.copy(direction).normalize();
    const pole = GALACTIC_NORTH.dot(this.cameraOffset) < 0 ? -1 : 1;
    this.tiltAxis.crossVectors(this.cameraOffset, GALACTIC_NORTH).normalize().multiplyScalar(pole);
    this.tiltAngle = Math.max(0, Math.acos(Math.min(1, Math.abs(GALACTIC_NORTH.dot(this.cameraOffset)))) - Math.PI / 7);
    this.scaleLevel = "nearby";
    this.useOrbitControls(this.localOrbitControls);
    this.orbitRoll = 0;
    this.keyboardRoll = 0;
    this.galacticRollLock = null;
    this.localViewDirection.set(0, 0, 0);
    this.camera.up.copy(WORLD_UP);
    this.controls.minDistance = boundaryDistance;
    this.camera.near = boundaryDistance / 10;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = true;
    this.controls.target.set(0, 0, 0);
    this.camera.position.copy(direction).setLength(boundaryDistance);
    this.controls.update();
  }

  leave() {
    this.localDrag = null;
    this.localDragMoved = false;
    this.setHoveredObject(undefined);
    this.controls.enabled = false;
    this.visibleStars.length = 0;
    this.visibilityState = {};
    for (const label of this.labels) {
      label.button.hidden = true;
      label.labelOpacity = 0;
      label.wanted = false;
    }
    this.labelsFading = false;
    for (const preview of this.previews) {
      preview.button.hidden = true;
      preview.opacity = 0;
    }
    this.previewFading = false;
  }

  focus(id, { adjustZoom = true } = {}) {
    this.nebulaAimId = null;
    if (id !== SOLAR_SYSTEM_ID || !adjustZoom) this.overviewTiltEnabled = false;
    if (!adjustZoom) {
      this.zoomDestination = null;
      return;
    }
    const selected = this.byId.get(id)?.system;
    const cluster = clusterById.get(selected?.clusterId ?? id);
    if (selected?.kind === "milky-way" && this.controls.getDistance() < GALAXY_START_PC) {
      this.setZoom(3 / 4, true, id);
    } else if (selected?.kind === "nebula") {
      this.zoomDestination = (selected.zoomRadiusPc ?? selected.radius) * (id === ORION_COMPLEX_ID || selected.complexId === id ? 2 : 3.1);
      this.nebulaAimId = id;
    } else if (selected?.boundNebulaId && selected.boundNebulaId === selected.parentId) {
      const host = this.byId.get(selected.parentId).system;
      this.zoomDestination = (host.zoomRadiusPc ?? host.radius) * 2;
    } else if (selected?.type === "black-hole" || selected?.kind === "black-hole") {
      this.zoomDestination = Math.max(this.controls.minDistance * 1.1, Math.min(this.controls.getDistance(), 1.6));
    } else if (selected?.kind === "compact") {
      this.zoomDestination = Math.max(this.controls.minDistance * 4, Math.min(this.controls.getDistance(), 12));
    } else if (selected?.kind === "cluster") {
      this.zoomDestination = selected.clusterPair ? selected.radius * 6 : cluster.radius * 2.8;
    } else if (selected?.clusterId && this.controls.getDistance() > cluster.radius * 2) {
      this.zoomDestination = Math.max(2, cluster.radius);
    } else if (selected?.distant && this.controls.getDistance() < LOCAL_ARM_START_PC) this.setZoom(1 / 2, true);
    else if (selected?.kind === "system" && !selected.distant && id !== SOLAR_SYSTEM_ID && this.controls.getDistance() > LOCAL_ARM_START_PC) {
      this.setZoom(1 / 4, true);
    }
    // A selection made at the solar boundary opens enough space to see its new target.
    if (id !== SOLAR_SYSTEM_ID && this.controls.getDistance() < this.controls.minDistance * 4) {
      this.camera.position.sub(this.controls.target).setLength(this.controls.minDistance * 4).add(this.controls.target);
    }
  }

  minimumZoomDistance(selectedId) {
    return this.byId.get(selectedId)?.system.kind === "arm" ? LOCAL_ARM_START_PC : this.controls.minDistance;
  }

  setZoom(position, smooth = false, selectedId) {
    const distance = Math.max(this.minimumZoomDistance(selectedId), interstellarZoomDistance(position, this.controls.minDistance));
    this.zoomDestination = smooth ? distance : null;
    if (!smooth) this.setCameraDistance(distance);
  }

  setCameraDistance(distance) {
    this.camera.position.sub(this.controls.target).setLength(distance).add(this.controls.target);
    this.controls.update();
  }
  scrollZoom(event, selectedId, entryDistance = 0) {
    this.nebulaAimId = null;
    const deltaPixels = event.deltaY * preferences.universeZoom * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 600 : 1);
    const delta = MathUtils.clamp(deltaPixels * (0.0027 / 1.7), -0.55 / 1.7, 0.55 / 1.7);
    this.zoomDestination = null;
    const distance = MathUtils.clamp(this.controls.getDistance() * Math.exp(delta),
      Math.max(this.minimumZoomDistance(selectedId), entryDistance), this.controls.maxDistance);
    this.setCameraDistance(distance);
    return distance;
  }

  renderBackdrop(renderer) {
    if (this.backdropFade <= 0 || this.backdropFade >= 1) return;
    this.backdrop.material.opacity = this.backdropFade;
    renderer.render(this.backdropScene, this.backdropCamera);
  }

  updateGalaxy(distance) {
    const level = distance >= LOCAL_GROUP_START_PC ? "local-group" : distance >= GALAXY_START_PC ? "galaxy"
      : distance >= LOCAL_ARM_START_PC * (1 - 1e-12) ? "local-arm" : "nearby";
    this.scaleLevel = level;
    // 국부 은하군: 우리은하 밖이라 안에서 본 은하수 하늘은 맞지 않는다. 은하수 하늘은 완전히 덮고 먼 은하 배경(딥 필드)을 띄운다
    this.deepFieldFade = distanceBlend(distance, LOCAL_GROUP_START_PC * 0.75, LOCAL_GROUP_START_PC);
    this.backdropFade = distanceBlend(distance, 18, 650);
    this.galacticClouds ??= createGalacticClouds(this.points.material.map, this.rotatingGalaxy);
    if (distance >= 5 || this.activeClusterId) {
      this.clusterModels ??= createClusterModels(this.points.material.map, this.scene);
    }
    if (distance >= 1500) this.landmarkModels ??= createLandmarkModels(this.points.material.map, this.scene);
    const activeLabelGroup = this.byId.get(this.activeClusterId)?.system.labelGroup;
    for (const { object, model } of this.clusterModels ?? []) {
      const focused = object.id === this.activeClusterId;
      const companion = !focused && activeLabelGroup && object.labelGroup === activeLabelGroup;
      const minimum = clusterOverviewMinimum(object);
      const visibility = focused ? 1 - this.clusterOpacity
        : object.boundNebulaId ? 1 : companion ? 1 : distanceBlend(distance, minimum, minimum * 2);
      const fade = this.isObjectHidden(object) ? 0 : visibility * (1 - distanceBlend(distance, 45000, 75000));
      model.visible = fade > 0;
      model.material.opacity = fade * 0.23;
      if (model.visible) this.moveClusterPoints(model, object);
    }
    for (const { object, model } of this.landmarkModels ?? []) {
      const isBlackHole = object.kind === "black-hole";
      const fade = isBlackHole ? distanceBlend(distance, 1500, 2500) * (1 - distanceBlend(distance, 60000, 100000))
        : distanceBlend(distance, 45000, 160000);
      model.visible = fade > 0;
      model.material.opacity = fade * (isBlackHole ? 0.95 : 0.34);
      if (object.id === "galaxy:lmc") {
        const motion = this.clusterMotions.get("cluster:r136");
        if (motion) model.position.copy(motion.offset);
      }
    }
    const galaxyDistance = this.camera.position.distanceTo(GALACTIC_CENTER);
    const remote = distanceBlend(galaxyDistance, 52000, 260000);
    const sizeFactor = Math.min(1, 52000 / Math.max(1, galaxyDistance));
    const wideBlend = distanceBlend(distance, 3600, 25000);
    // 0 = 옆에서 봄, 1 = 45도 넘게 내려다봄
    const faceOn = Math.min(1, Math.abs(galaxyView.subVectors(this.camera.position, GALACTIC_CENTER).normalize().dot(GALACTIC_NORTH)) / 0.7);
    for (const cloud of this.galacticClouds ?? []) {
      const { overviewStart, overviewEnd, fadeOut, wideOpacity = 1, edgeOn = 1 } = cloud.userData;
      const overview = distanceBlend(distance, overviewStart, overviewEnd);
      const fade = MathUtils.lerp(0.72, 1, overview) *
        (fadeOut ? 1 - distanceBlend(distance, fadeOut[0], fadeOut[1]) : 1);
      const wide = MathUtils.lerp(1, wideOpacity, wideBlend);
      const inclination = MathUtils.lerp(1, MathUtils.lerp(edgeOn, 1, faceOn), wideBlend);
      // Fixed-pixel sprites stack up as the disk shrinks. Reduce the footprint
      // too, especially for the diffuse layer that otherwise covers the arms.
      const isGlow = cloud.name === "glow";
      if (!cloud.material.sizeAttenuation) {
        cloud.material.size = Math.max(1, cloud.userData.pointSize * sizeFactor * MathUtils.lerp(isGlow ? 0.5 : 0.75, 1, overview));
      }
      const brightness = 1 - remote * (isGlow ? 1 : cloud.name === "arms" ? 0.56 : 0.8);
      const hoverDim = MathUtils.lerp(1, isGlow ? 0.28 : 0.55, this.armHighlightStrength);
      cloud.material.opacity = cloud.userData.opacity * fade * wide * brightness * hoverDim * inclination;
      cloud.visible = cloud.material.opacity > 0;
    }
  }

  setHoveredObject(id, point) {
    this.hoveredObjectId = id;
    this.hoverPoint = point;
  }

  pick(x, y, hoverOnly = false) {
    const distancePc = this.controls.getDistance();
    let bestDistance = PICK_RADIUS ** 2;
    let id;
    for (const star of this.visibleStars) {
      if (star.alpha < 0.2 || (hoverOnly && !canHoverAtDistance(star.system, distancePc))) continue;
      const distance = (x - star.x) ** 2 + (y - star.y) ** 2;
      const sharesNebulaCenter = distance === bestDistance && star.system.contextNebula?.id === id;
      if (distance < bestDistance || sharesNebulaCenter) {
        bestDistance = distance;
        id = star.system.id;
      }
    }
    const { selectedId } = this.visibilityState;
    if (id && id !== selectedId) return id;

    // The caption is offset from the model, so its marker is not the model's hit area.
    const { width, height } = this.visibilityState;
    if (!width || !height) return undefined;
    this.nebulaPickRay.setFromCamera(this.nebulaPickNdc.set(2 * x / width - 1, 1 - 2 * y / height), this.camera);
    let closest = Infinity;
    let orionHoverId;
    for (const [nebulaId, mesh] of this.nebulaVolumes) {
      const { uOpacity, uCamera } = mesh.material.uniforms;
      if (!mesh.visible || uOpacity.value < 0.05) continue;
      if (!hoverOnly && (nebulaId === selectedId ||
          this.nebulaPickCenter.setFromMatrixPosition(mesh.matrixWorld).distanceTo(this.camera.position) < ORION_REGION_DETAIL_END_PC)) continue;
      const { x: localX, y: localY, z: localZ } = uCamera.value;
      if (Math.max(Math.abs(localX), Math.abs(localY), Math.abs(localZ)) < 0.5) continue;
      if (hoverOnly && nebulaId === ORION_COMPLEX_ID) {
        this.orionHoverRay.copy(this.nebulaPickRay.ray)
          .applyMatrix4(this.orionHoverInverse.copy(mesh.matrixWorld).invert());
        if (this.orionHoverRay.intersectsBox(ORION_HOVER_BOUNDS)) orionHoverId = nebulaId;
        continue;
      }
      const [hit] = this.nebulaPickRay.intersectObject(mesh, false);
      if (!hit) continue;
      // The selected volume can cover the next target with its transparent bounds.
      if (nebulaId === selectedId) {
        id ??= nebulaId;
      } else if (hit.distance < closest) {
        closest = hit.distance;
        id = nebulaId;
      }
    }
    return id ?? orionHoverId;
  }

  positionAtTime(object, output) {
    output.copy(object.position);
    const { system } = object;
    if (belongsToLambda(system) || system.boundNebulaId) {
      return output.applyQuaternion(this.rotatingGalaxy.quaternion).add(this.rotatingGalaxy.position);
    }
    if (system.clusterPair) {
      for (const id of system.clusterPair) {
        const motion = this.clusterMotions.get(id);
        if (motion) output.addScaledVector(motion.offset, 1 / system.clusterPair.length);
      }
      return output;
    }
    const motion = this.clusterMotions.get(system.clusterId ?? system.id) ??
      (system.id === "galaxy:lmc" || system.parentId === "galaxy:lmc" ? this.clusterMotions.get("cluster:r136") : null);
    if (motion) {
      if (system.clusterId) rotateClusterMember(motion, system.id, output);
      return output.add(motion.offset);
    }
    if (!system.clusterId && (system.kind === "system" || system.kind === "compact" || system.kind === "arm" || system.kind === "nebula")) {
      output.applyQuaternion(this.rotatingGalaxy.quaternion).add(this.rotatingGalaxy.position);
    }
    return output;
  }

  updateSelectedOrbit(selection, showOrbits, distance, width, height, delta = 0) {
    const toggleStep = delta / ORBIT_TOGGLE_FADE_SECONDS;
    this.orbitToggleProgress = MathUtils.clamp(this.orbitToggleProgress + (showOrbits ? toggleStep : -toggleStep), 0, 1);
    const toggleOpacity = MathUtils.smoothstep(this.orbitToggleProgress, 0, 1);
    const target = this.byId.get(selection.system.orbitTargetId) ?? selection;
    const { system } = target;
    const cluster = clusterById.get(system.clusterId ?? system.id);
    const fixedToNebula = Boolean(system.boundNebulaId) ||
      (belongsToLambda(system) && (system.kind === "system" || system.id === COLLINDER_69_ID));
    const motion = fixedToNebula ? null : this.clusterMotions.get(cluster?.id);
    const isInternal = !fixedToNebula && Boolean(system.clusterId && distance < cluster.radius * 12);
    const hasInternalOrbit = motion?.rates.has(system.id);
    const isCompact = system.kind === "compact";
    const followsGalacticRotation = isCompact || fixedToNebula;
    const useCircularOrbit = followsGalacticRotation || (system.kind === "system" && !system.clusterId);
    const isOpen = Boolean(motion && !isInternal);
    const opacity = (isOpen ? 1 : 0.95) * (isInternal ? this.clusterOpacity :
      1 - distanceBlend(distance, INTERSTELLAR_DISTANCES_PC[3], 350000));
    const trailStrength = this.updateOmegaTrail(target,
      cluster?.id === OMEGA_CENTAURI_ID && isInternal && hasInternalOrbit ? motion : null,
      toggleOpacity, width, height, delta);
    const orbitKey = isInternal ? system.id + ":internal" : fixedToNebula ? system.id : cluster?.id ?? system.id;
    if (toggleOpacity === 0 || opacity <= 0 || (!showOrbits && this.orbitKey !== orbitKey) ||
        (isInternal ? !hasInternalOrbit : !motion && !useCircularOrbit)) {
      if (this.selectedOrbit) {
        this.selectedOrbit.visible = false;
        this.selectedOrbit.material.opacity = 0;
      }
      return;
    }
    if (!this.selectedOrbit) {
      this.selectedOrbit = new Line2(new LineGeometry(), createOrbitLineMaterial());
      this.scene.add(this.selectedOrbit);
    }
    this.orbitTargetId = system.id;
    if (this.orbitKey !== orbitKey) {
      this.orbitKey = orbitKey;
      let positions = motion?.track;
      if (isInternal || !positions) {
        const center = isInternal ? motion.origin : GALACTIC_CENTER;
        const axis = isInternal ? motion.axis : GALACTIC_NORTH;
        const offset = target.position.clone().sub(center);
        const segments = isInternal ? 128 : 1024;
        positions = [];
        const point = new Vector3();
        for (let index = 0; index <= segments; index++) {
          point.copy(offset).applyAxisAngle(axis, index * Math.PI * 2 / segments);
          if (!isInternal && !followsGalacticRotation) point.add(center);
          positions.push(point.x, point.y, point.z);
        }
      }
      this.selectedOrbit.geometry.dispose();
      this.selectedOrbit.geometry = createOrbitLineGeometry(new Float32Array(positions), isOpen);
    }
    this.selectedOrbit.position.set(0, 0, 0);
    this.selectedOrbit.quaternion.identity();
    if (followsGalacticRotation) {
      // Keep the first orbit vertex aligned with the moving object at close zoom.
      this.selectedOrbit.position.copy(GALACTIC_CENTER);
      this.selectedOrbit.quaternion.copy(this.rotatingGalaxy.quaternion);
    }
    if (isInternal) this.selectedOrbit.position.copy(motion.origin).add(motion.offset);
    this.selectedOrbit.name = isInternal ? "Estimated cluster-internal streaming orbit" :
      motion ? "Estimated galactic orbit of the cluster center" : "Illustrative galactic orbit";
    this.selectedOrbit.material.color.setHex(isInternal ? 0xcd8aff : 0xffbb68);
    const fadeOrigin = this.selectedOrbit.material.uniforms.orbitFadeOrigin;
    if (isOpen) {
      const starts = this.selectedOrbit.geometry.getAttribute("orbitStartProgress");
      const ends = this.selectedOrbit.geometry.getAttribute("orbitEndProgress");
      const index = Math.min(Math.floor(motion.sample), starts.count - 1);
      fadeOrigin.value = MathUtils.lerp(starts.getX(index), ends.getX(index), motion.sample - index);
    } else {
      fadeOrigin.value = -1;
    }
    this.selectedOrbit.material.opacity = opacity * toggleOpacity * (1 - .82 * trailStrength);
    this.selectedOrbit.material.resolution.set(width, height);
    this.selectedOrbit.visible = true;
  }

  updateOmegaTrail(target, motion, toggleOpacity, width, height, delta) {
    const previous = this.omegaTrailTime;
    this.omegaTrailTime = motion?.time;
    if (!motion || toggleOpacity === 0) {
      this.omegaTrailStrength = 0;
      if (this.omegaTrail) this.omegaTrail.visible = false;
      return 0;
    }
    const rate = motion.rates.get(target.system.id);
    const angularStep = previous == null ? 0 : (motion.time - previous) * rate;
    const direction = Math.sign(angularStep) || this.omegaTrailDirection || 1;
    this.omegaTrailDirection = direction;
    const moving = Math.abs(angularStep) > 1e-8;
    const strength = this.omegaTrailStrength = MathUtils.lerp(this.omegaTrailStrength ?? 0, Number(moving),
      1 - Math.exp(-delta * (moving ? 9 : 4)));
    if (strength < .005) {
      if (this.omegaTrail) this.omegaTrail.visible = false;
      return 0;
    }
    if (!this.omegaTrail) {
      this.omegaTrail = new Line2(new LineGeometry(), createOrbitLineMaterial());
      this.omegaTrail.name = "Omega Centauri · selected star motion trail";
      this.omegaTrail.material.color.setHex(0xddb1ff);
      this.omegaTrail.material.uniforms.orbitFadeOrigin.value = 0;
      this.scene.add(this.omegaTrail);
    }
    const trail = this.omegaTrail;
    const key = `${target.system.id}:${direction}`;
    if (trail.userData.key !== key) {
      const offset = target.position.clone().sub(motion.origin);
      const point = new Vector3();
      const positions = [];
      for (let i = 0; i <= 24; i++) {
        point.copy(offset).applyAxisAngle(motion.axis, -.48 * direction * i / 24);
        positions.push(point.x, point.y, point.z);
      }
      trail.geometry.dispose();
      trail.geometry = createOrbitLineGeometry(new Float32Array(positions), true);
      trail.userData.key = key;
    }
    trail.position.copy(motion.origin).add(motion.offset);
    trail.quaternion.setFromAxisAngle(motion.axis, rate * motion.time);
    trail.material.opacity = strength * toggleOpacity * this.clusterOpacity;
    trail.material.resolution.set(width, height);
    trail.visible = trail.material.opacity > 0;
    return strength;
  }

  isObjectHidden(system) {
    return !isUniverseObjectVisible(system, this.hiddenObjects) ||
      (system.boundNebulaId && system.boundNebulaId === system.parentId &&
        !isUniverseObjectVisible(this.byId.get(system.parentId)?.system, this.hiddenObjects)) ||
      (system.clusterId && !isUniverseObjectVisible(clusterById.get(system.clusterId), this.hiddenObjects)) ||
      system.clusterPair?.every(id => !isUniverseObjectVisible(clusterById.get(id), this.hiddenObjects));
  }

  update(delta, width, height, selectedId, showLabels, elapsedSeconds = 0, showOrbits = true, rollDirection = 0, hiddenObjects = null) {
    this.hiddenObjects = hiddenObjects;
    const rotation = (elapsedSeconds * GALACTIC_ROTATION_RATE) % (Math.PI * 2);
    this.rotatingGalaxy.quaternion.setFromAxisAngle(GALACTIC_NORTH, rotation);
    this.rotatingGalaxy.position.copy(GALACTIC_CENTER).sub(this.projection.copy(GALACTIC_CENTER)
      .applyQuaternion(this.rotatingGalaxy.quaternion));
    const step = Math.min(delta, 0.1);
    const blend = 1 - Math.exp(-6 * step);
    let distance = this.controls.getDistance();
    if (this.zoomDestination !== null) {
      this.zoomDestination = Math.max(this.minimumZoomDistance(selectedId), this.zoomDestination);
      const remaining = Math.log(this.zoomDestination / distance);
      distance = Math.abs(remaining) < 0.005 ? this.zoomDestination : distance * Math.exp(MathUtils.clamp(remaining * blend, -4.8 * step, 4.8 * step));
      if (distance === this.zoomDestination) this.zoomDestination = null;
      this.camera.position.sub(this.controls.target).setLength(distance).add(this.controls.target);
    }
    for (const motion of this.clusterMotions.values()) {
      if (motion) updateClusterMotion(motion, elapsedSeconds);
    }
    const target = this.byId.get(selectedId) ?? this.byId.get(SOLAR_SYSTEM_ID);
    const cluster = clusterById.get(target.system.clusterId ?? selectedId);
    this.updateCluster(cluster && !this.isObjectHidden(cluster) ? cluster : null, distance);
    this.updateArmHighlights(Math.min(delta, 0.05));
    this.updateGalaxy(distance);
    this.updateSelectedOrbit(target, showOrbits && !this.isObjectHidden(target.system), distance, width, height, step);
    this.positionAtTime(target, this.viewTarget);
    if (this.followedId === selectedId) {
      this.focusStep.subVectors(this.viewTarget, this.previousViewTarget);
      this.camera.position.add(this.focusStep);
      this.controls.target.add(this.focusStep);
    }
    this.followedId = selectedId;
    this.previousViewTarget.copy(this.viewTarget);
    this.focusStep.subVectors(this.viewTarget, this.controls.target);
    if (this.focusStep.lengthSq() > 1e-12) this.focusStep.multiplyScalar(blend);
    this.camera.position.add(this.focusStep);
    this.controls.target.add(this.focusStep);
    if (target.system.id === this.nebulaAimId) {
      const direction = this.nebulaDirection.copy(target.position).negate().normalize();
      direction.applyQuaternion(this.rotatingGalaxy.quaternion);
      this.cameraOffset.subVectors(this.camera.position, this.controls.target).normalize();
      if (this.cameraOffset.dot(direction) > 0.999999) this.nebulaAimId = null;
      else {
        this.nebulaRotation.setFromUnitVectors(this.cameraOffset, direction);
        this.nebulaAimStep.identity().slerp(this.nebulaRotation, blend);
        this.cameraOffset.applyQuaternion(this.nebulaAimStep).setLength(distance);
        this.camera.position.copy(this.controls.target).add(this.cameraOffset);
      }
    }
    const tilt = distanceBlend(distance, 25, 8500);
    if (this.overviewTiltEnabled && tilt !== this.tiltProgress) {
      this.cameraOffset.subVectors(this.camera.position, this.controls.target)
        .applyAxisAngle(this.tiltAxis, this.tiltAngle * (tilt - this.tiltProgress));
      this.camera.position.copy(this.controls.target).add(this.cameraOffset);
      this.tiltProgress = tilt;
    }
    const near = Math.max(this.controls.minDistance / 10, distance / 10000);
    if (near !== this.camera.near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    if (this.camera.aspect !== width / height) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();
    this.updateOrbitUp(step, rollDirection);
    this.camera.updateMatrixWorld();
    this.updateNebulaSampling(distance, step);
    this.updateNebulaVolume(distance, step, height);

    const nearReveal = selectedId === SOLAR_SYSTEM_ID ? distanceBlend(distance, this.controls.minDistance,
      this.controls.minDistance * 4) : 1;
    const reveal = nearReveal * (1 - distanceBlend(distance, 18, 270));
    this.points.visible = reveal > 0;
    this.points.material.opacity = reveal;
    this.points.material.size = 10 - 6 * distanceBlend(distance, 12, 260);
    const constellationReveal = nearReveal * (1 - distanceBlend(distance, 94, 2200));
    this.constellationPoints.visible = constellationReveal > 0;
    this.constellationPoints.material.opacity = constellationReveal * 0.72;
    const exoplanetReveal = nearReveal * (1 - distanceBlend(distance, ...EXOPLANET_HOST_FADE_PC));
    this.exoplanetPoints.visible = exoplanetReveal > 0;
    this.exoplanetPoints.material.opacity = exoplanetReveal * 0.55;
    const cepheidReveal = distanceBlend(distance, 65, 1300) * (1 - distanceBlend(distance, 38000, 78000));
    this.cepheidPoints.visible = cepheidReveal > 0;
    this.cepheidPoints.material.opacity = cepheidReveal * 0.55;
    this.cepheidPoints.material.size = 5 - 3 * distanceBlend(distance, 4500, 50000);
    for (const [index, star] of this.nebulaStarTargets.entries()) {
      const host = this.byId.get(star.system.boundNebulaId).system;
      const range = Math.min(150, Math.max(10, host.radius * 12));
      const cameraDistance = this.camera.position.distanceTo(this.positionAtTime(star, this.projection));
      star.reveal = this.isObjectHidden(star.system) ? 0 : star.system.id === selectedId ? 1
        : 1 - distanceBlend(cameraDistance, range * .5, range);
      const points = this.nebulaStarPoints[index];
      points.visible = star.reveal > 0;
      points.material.opacity = star.reveal;
    }
    const last = this.visibilityState;
    if (!this.previewFading && !this.labelsFading && last.elapsedSeconds === elapsedSeconds && last.width === width && last.height === height && last.selectedId === selectedId &&
        last.hiddenObjects === hiddenObjects && last.hoveredObjectId === this.hoveredObjectId && last.distance === distance && last.labelDensity === preferences.labelDensity && last.showLabels === showLabels && last.reveal === reveal && last.cepheidReveal === cepheidReveal && last.rotation === rotation &&
        this.lastCamera.equals(this.camera.matrixWorld)) return;
    this.lastCamera.copy(this.camera.matrixWorld);
    this.visibilityState = { width, height, distance, selectedId, showLabels, reveal, cepheidReveal, rotation, elapsedSeconds, labelDensity: preferences.labelDensity, hoveredObjectId: this.hoveredObjectId, hiddenObjects };
    this.visibleStars.length = 0;
    let baseCandidates = this.scaleLevel === "nearby" ? this.nearbyCandidates
      : reveal > 0 ? this.overlapCandidates : cepheidReveal > 0 ? this.extendedCandidates : this.galacticCandidates;

    baseCandidates = [...baseCandidates, ...this.nebulaStarTargets.filter(star => star.reveal > 0)];
    const complexId = target.system.boundNebulaId ?? target.system.complexId;
    if (complexId === CARINA_COMPLEX_ID && distance < 160) {
      for (const [id, stars] of this.clusterMembers) {
        if (id !== cluster?.id && clusterById.get(id).boundNebulaId === complexId) {
          baseCandidates = [...baseCandidates, ...stars.filter(star => star.system.hasProperName)];
        }
      }
    }
    if (constellationReveal > 0) baseCandidates = [...baseCandidates, ...this.constellationTargets];
    if (exoplanetReveal > 0) baseCandidates = [...baseCandidates, ...this.exoplanetTargets];
    const compactReveal = nearReveal * (1 - distanceBlend(distance, 12, 65));
    const gaiaBlackHoleReveal = (1 - distanceBlend(distance, 450, 850)) * (1 - compactReveal);
    if (compactReveal > 0) baseCandidates = [...baseCandidates, ...this.standaloneCompactTargets];
    else if (gaiaBlackHoleReveal > 0) baseCandidates = [...baseCandidates, ...this.gaiaBlackHoleTargets];
    // The focused field star must remain selectable through the final zoom into its system.
    if (["system", "compact", "black-hole"].includes(target.system.kind) && !target.system.clusterId && !baseCandidates.includes(target)) {
      baseCandidates = [...baseCandidates, target];
    }

    const labelRange = Math.min(12000, Math.max(42, distance * 2));
    const clusterLabelRange = Math.min(labelRange, Math.max(2, distance * 1.5));
    const solarLabelOpacity = this.scaleLevel === "nearby"
      ? 1 - distanceBlend(distance, LOCAL_ARM_START_PC / 2, LOCAL_ARM_START_PC) : 0;
    const detailLabelOpacity = 1 - distanceBlend(distance, GALAXY_START_PC, INTERSTELLAR_DISTANCES_PC[3]);
    const generalClusterLabelOpacity = 1 - distanceBlend(distance,
      GENERAL_CLUSTER_LABEL_FADE_START_PC, GENERAL_CLUSTER_LABEL_FADE_END_PC);
    const mainClusterLabelOpacity = 1 - distanceBlend(distance,
      MAIN_CLUSTER_LABEL_FADE_START_PC, MAIN_CLUSTER_LABEL_FADE_END_PC);
    const showOrionLandmarks = target.system.orionLevel || target.system.parentId?.startsWith("nebula:");
    const orionLandmarkOpacity = showOrionLandmarks
      ? distanceBlend(distance, 12, 45) * (1 - distanceBlend(distance, 420, 900)) : 0;
    const activeLabelGroup = this.byId.get(this.activeClusterId)?.system.labelGroup;
    for (const star of baseCandidates) {
      const { system } = star;
      if (system.clusterPair || this.isObjectHidden(system)) continue;
      const selected = system.id === selectedId;
      const companion = (activeLabelGroup && system.labelGroup === activeLabelGroup) ||
        (system.boundNebulaId && system.boundNebulaId === complexId && distance < 160);
      const isCompact = system.kind === "compact";
      const isStar = (system.kind === "system" || isCompact) && system.id !== SOLAR_SYSTEM_ID;
      if (!isStar && !companion && (system.kind === "cluster" || this.scaleLevel !== "nearby") &&
          !(selected && (system.kind === "arm" || system.kind === "cluster" || system.id === SOLAR_SYSTEM_ID)) &&
          system.orionLevel !== "complex" && !landmarkVisible(system, distance, this.scaleLevel)) continue;
      const exoplanetHost = system.catalog === "NASA Exoplanet Archive";
      const gaiaBlackHole = system.catalog === "Gaia DR4" && !system.candidate;
      const localCompactReveal = gaiaBlackHole ? compactReveal + gaiaBlackHoleReveal : compactReveal;
      const starReveal = system.boundNebulaId ? star.reveal ?? 1 : isCompact ? localCompactReveal : exoplanetHost ? exoplanetReveal : system.catalog === "Hipparcos" ? constellationReveal
        : system.easterEgg ? 1 : system.distant ? cepheidReveal : reveal;
      star.alpha = isStar && !selected ? starReveal : 1;
      if (star.alpha <= 0) continue;
      this.positionAtTime(star, this.projection);
      if ((exoplanetHost || isCompact) && !selected) {
        const cameraDistance = this.projection.distanceTo(this.camera.position);
        star.alpha *= 1 - (gaiaBlackHole ? distanceBlend(cameraDistance, 450, 850)
          : distanceBlend(cameraDistance, ...EXOPLANET_HOST_RANGE_PC));
        if (star.alpha <= 0) continue;
      }
      star.focusDistance = this.projection.distanceTo(this.viewTarget);
      if (system.easterEgg) {
        star.labelAlpha = star.alpha * (1 - distanceBlend(star.focusDistance, 800, 3500));
      } else if (system.hasProperName) {
        star.labelAlpha = star.alpha;
      } else {
        star.labelAlpha = isStar && !selected
          ? Math.sqrt(star.alpha) * (1 - distanceBlend(star.focusDistance, labelRange * 0.57, labelRange))
          : 1;
      }
      if (system.orionLandmark && orionLandmarkOpacity > 0) {
        star.labelAlpha = Math.max(star.labelAlpha, star.alpha * orionLandmarkOpacity);
      }
      const isOverviewLabel = system.kind === "arm" || system.kind === "milky-way";
      const isLocalGroupLabel = this.scaleLevel === "local-group" &&
        (system.kind === "spiral" || system.kind === "irregular");
      let nebulaCameraDistance;
      if (system.id === SOLAR_SYSTEM_ID) star.labelAlpha *= solarLabelOpacity;
      else if (system.kind === "cluster") {
        star.labelAlpha *= system.labelTier === "main" ? mainClusterLabelOpacity : generalClusterLabelOpacity;
      } else if (system.kind === "nebula") {
        const range = system.id === CARINA_COMPLEX_ID ? CARINA_OVERVIEW_FADE_PC
          : system.orionLevel === "complex" ? ORION_COMPLEX_LABEL_FADE_PC : NEBULA_LABEL_FADE_PC;
        nebulaCameraDistance = this.projection.distanceTo(this.camera.position);
        const labelDistance = Math.max(distance, nebulaCameraDistance);
        const farFade = 1 - distanceBlend(labelDistance, ...range);
        const opacity = system.labelOnly && selected ? 1 : farFade * this.nebulaLabelOpacity(system, distance, labelDistance);
        const detailOpacity = 1 - distanceBlend(labelDistance, ...NEBULA_DETAIL_LABEL_FADE_PC);
        star.labelAlpha *= selected ? 1 : opacity * (NEBULA_OVERVIEW_PRIORITY.has(system.id) ? 1 : detailOpacity);
        star.alpha *= system.labelOnly || system.orionLevel || system.parentId.startsWith("nebula:") ? opacity : farFade;
      } else if (!isOverviewLabel && !isLocalGroupLabel) star.labelAlpha *= detailLabelOpacity;
      const { x, y, z } = this.projection.project(this.camera);
      if (z < -1 || z > 1 || Math.abs(x) > 1 || Math.abs(y) > 1) continue;
      star.x = (x + 1) * width / 2;
      star.y = (1 - y) * height / 2 +
        (star.system.kind === "milky-way" && this.scaleLevel !== "local-group" ? -17 : star.system.kind === "black-hole" ? 16 : 0);
      if (system.detailFadePc && system.parentId === selectedId && star.focusDistance < distance * .045) {
        // Parent and child may share almost the same sightline, as with Eta Carinae.
        star.y = Math.min(height - 26, star.y + 30);
      } else if (nebulaCameraDistance !== undefined && system.model && !system.labelOnly && !system.orionLevel && !system.detailFadePc) {
        // The orbit distance belongs to the selected target. Each label follows its own model.
        const projectedRadius = height * system.radius / Math.max(nebulaCameraDistance, system.radius);
        const distantFloor = hasDistantNebulaModel(system) ? height * BAKED_NEBULA_MIN_ANGULAR_RADIUS * 1.5 : 0;
        const maxOffset = system.parentId === "galaxy:milky-way" ? height * .34 : 28;
        const offset = Math.min(maxOffset, Math.max(projectedRadius, distantFloor));
        star.y = Math.min(height - 26, star.y + offset);
      }
      this.visibleStars.push(star);
    }
    if (cluster && !this.isObjectHidden(cluster) && this.clusterOpacity > 0) {
      this.projectClusterMembers(cluster, selectedId, clusterLabelRange, detailLabelOpacity, width, height);
    }
    const decorationCandidates = cluster?.members.length > DENSE_CLUSTER_SIZE && this.clusterOpacity > 0
      ? denseDecorationCandidates(this.visibleStars, selectedId, width) : this.visibleStars;
    const zoomPosition = interstellarZoomPosition(distance, this.controls.minDistance);
    const previewOpacity = 1 - MathUtils.smoothstep(zoomPosition, 0.27, 0.30);
    const projected = new Map(this.visibleStars.map(star => [star.system.id, star]));
    const previewOpacities = this.updateSystemPreviews(decorationCandidates, projected, selectedId, previewOpacity, compactReveal, step);
    const shown = [];
    // Reserve label slots for navigation and the selected system.
    // 이름표를 꺼도 선택한 천체의 이름표는 남긴다(지금 무엇을 보고 있는지 알 수 있게)
    const solar = this.byId.get(SOLAR_SYSTEM_ID);
    const selected = this.byId.get(selectedId);
    if ((showLabels || selected === solar) && this.visibleStars.includes(solar) && solar.labelAlpha > 0) shown.push(solar);
    if (selected !== solar && this.visibleStars.includes(selected) && selected.labelAlpha > 0) shown.push(selected);
    if (showLabels) {
      // Keep named cluster systems ahead of the ordinary label budget and overlap checks.
      const named = decorationCandidates.filter(star =>
        star.system.hasProperName && star.labelAlpha > 0 && !shown.includes(star));
      shown.push(...named.slice(0, LABEL_LIMIT - shown.length));
      const budget = Math.max(shown.length, Math.round(Math.min(LABEL_LIMIT, Math.max(12, Math.round(width * height / 70000))) * preferences.labelDensity / 100));
      const options = decorationCandidates.filter(star =>
        !shown.includes(star) && star.labelAlpha > 0 &&
        (star.system.kind === "cluster" || star.system.kind === "nebula" || star.labelAlpha >= 0.18 * detailLabelOpacity));
      const clusters = options.filter(star => star.system.kind === "cluster")
        .sort((a, b) => clusterLabelPriority(b) - clusterLabelPriority(a) || a.focusDistance - b.focusDistance);
      const stellar = options.filter(star => star.system.kind === "system" || star.system.kind === "compact")
        .sort((a, b) => a.focusDistance - b.focusDistance);
      for (const landmark of options) {
        if (!["system", "compact", "cluster", "nebula"].includes(landmark.system.kind) &&
            shown.length < budget) shown.push(landmark);
      }
      const activeComplex = target.system.complexId;
      const complexPriority = star => activeComplex && star.system.complexId === activeComplex && star.system.detailFadePc ? 0 : 1;
      const nebulae = options.filter(star => star.system.kind === "nebula")
        .sort((a, b) => complexPriority(a) - complexPriority(b) ||
          (NEBULA_OVERVIEW_PRIORITY.get(a.system.id) ?? Infinity) -
          (NEBULA_OVERVIEW_PRIORITY.get(b.system.id) ?? Infinity) || a.focusDistance - b.focusDistance);
      const nebulaBudget = distance >= NEBULA_DETAIL_LABEL_FADE_PC[1] ? NEBULA_OVERVIEW_LABEL_LIMIT : budget;
      let shownNebulae = shown.filter(star => star.system.kind === "nebula").length;
      for (const nebula of nebulae) {
        if (shownNebulae >= nebulaBudget || shown.length >= budget) break;
        if (nebula.labelAlpha < 0.15 || shown.some(other => labelsOverlap(nebula, other))) continue;
        shown.push(nebula);
        shownNebulae += 1;
      }
      for (const cluster of clusters) {
        if (shown.length >= budget) break;
        if (!shown.some(other => other.system.kind === "cluster" &&
          (!cluster.system.labelGroup || cluster.system.labelGroup !== other.system.labelGroup) &&
          labelsOverlap(cluster, other))) shown.push(cluster);
      }
      if (orionLandmarkOpacity > 0) {
        for (const star of stellar) {
          if (shown.length >= LABEL_LIMIT) break;
          if (star.system.orionLandmark && !shown.some(other => labelsOverlap(star, other))) shown.push(star);
        }
      }
      const occupied = new Set(shown);
      const sectors = new Map();
      // Leave room for screen-edge stars before filling denser areas.
      for (const capSector of [true, false]) {
        for (const star of stellar) {
          if (shown.length >= budget) break;
          if (occupied.has(star)) continue;
          const sector = Math.floor(star.x * 5 / width) + 5 * Math.floor(star.y * 4 / height);
          if (capSector && (sectors.get(sector) ?? 0) >= 2) continue;
          if (shown.some(other => labelsOverlap(star, other))) continue;
          shown.push(star);
          occupied.add(star);
          sectors.set(sector, (sectors.get(sector) ?? 0) + 1);
        }
      }
    }
    this.updateCaptions(shown, projected, selectedId, previewOpacities, step, width, height);
  }

  projectClusterMembers(cluster, selectedId, range, detailOpacity, width, height) {
    const { geometry, matrixWorld } = this.clusterPoints;
    const positions = geometry.getAttribute("position");
    const members = this.clusterMembers.get(cluster.id);
    const alpha = this.clusterOpacity;
    const labelOpacity = Math.sqrt(alpha) * detailOpacity;
    const inner = Math.log(range * 0.57);
    const outer = Math.log(range);
    this.viewProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.clusterPoints.updateWorldMatrix(true, false);
    for (let index = 0; index < members.length; index++) {
      this.memberPosition.fromBufferAttribute(positions, index).applyMatrix4(matrixWorld);
      const { x, y, z } = this.projection.copy(this.memberPosition).applyMatrix4(this.viewProjection);
      if (z < -1 || z > 1 || Math.abs(x) > 1 || Math.abs(y) > 1) continue;
      const star = members[index];
      star.alpha = alpha;
      star.focusDistance = this.memberPosition.distanceTo(this.viewTarget);
      star.labelAlpha = star.system.hasProperName ? alpha * detailOpacity : star.system.id === selectedId ? detailOpacity
        : labelOpacity * (1 - MathUtils.smoothstep(Math.log(star.focusDistance), inner, outer));
      star.x = (x + 1) * width / 2;
      star.y = (1 - y) * height / 2;
      this.visibleStars.push(star);
    }
  }

  updateCaptions(shown, projected, selectedId, previewOpacities, delta, width, height) {
    const desired = new Map(shown.map(star => [star.system.id, star]));
    const point = this.hoverPoint;
    const hovered = this.visibilityState.showLabels
      ? projected.get(point ? this.pick(point.x, point.y, true) : this.hoveredObjectId)
      : undefined;
    const hoverId = hovered && (hovered.alpha >= .2 || hovered.system.kind === "nebula") &&
      canHoverAtDistance(hovered.system, this.visibilityState.distance)
      ? hovered.system.id : undefined;
    const captions = hoverId && !desired.has(hoverId) ? [hovered, ...shown] : shown;
    const byId = new Map(this.labels.map(label => [label.id, label]));
    const available = this.labels.filter(label => label.labelOpacity === 0 && label.id !== hoverId && !desired.has(label.id));
    const arranged = [];
    const arrangedStars = [];
    this.labelsFading = false;
    for (const star of captions) {
      const { system, x, y } = star;
      let label = byId.get(system.id);
      if (!label) {
        label = available.pop();
        if (!label) {
          if (this.labels.length >= LABEL_LIMIT * 2 + 2) {
            this.labelsFading = true;
            break;
          }
          label = this.createLabel();
          this.labels.push(label);
        }
        label.id = system.id;
        setStellarCaption(label.button, label.caption, system.labelName ?? system.displayName, system.fullLabel);
      }
      arranged.push(label);
      arrangedStars.push(star);
      const { button, caption } = label;
      button.classList.toggle("surface-egg-label", system.easterEgg === true);
      if (system.easterEgg) setStellarCaption(button, caption,
        isUndiscoveredSurfaceEgg(system) ? "???" : system.displayName);
      button.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      const indicatorOpacity = previewOpacities.get(system.id) ?? 0;
      button.style.setProperty("--marker-dot-opacity", String(1 - indicatorOpacity));
      button.style.setProperty("--indicator-caption-offset", (12 * indicatorOpacity) + "px");
      button.classList.toggle("has-system-preview", indicatorOpacity >= 0.2);
      const compactType = system.kind === "compact" ? compactMarkerType(system) : system.kind === "black-hole" ? "black-hole" : "";
      button.dataset.compactType = compactType;
      if (selectedId === system.id && compactType === "black-hole" && this.visibilityState.distance < 8) {
        button.style.setProperty("--marker-dot-opacity", "0");
      }
      button.classList.toggle("arm-marker", system.kind === "arm");
      button.classList.toggle("cluster-marker", system.kind === "cluster");
      button.classList.toggle("nebula-marker", system.kind === "nebula");
      button.classList.toggle("orion-region-marker", ORION_HIGHLIGHT_IDS.includes(system.id) || Boolean(system.detailFadePc));
      button.classList.toggle("milky-way-marker", system.kind === "milky-way");
      button.classList.toggle("is-selected", selectedId === system.id);
      caption.hidden = false;
      if (system.kind !== "arm" && !system.clusterId && !system.labelGroup &&
          !(system.kind === "nebula" && system.parentId.startsWith("nebula:"))) caption.style.translate = "";
    }

    const blocked = spaceCanvasCaptions(arranged, arrangedStars, width, height);
    for (const label of this.labels) {
      const star = blocked.has(label.id) ? undefined : desired.get(label.id);
      const position = projected.get(label.id);
      if (!position) {
        label.labelOpacity = 0;
        label.wanted = false;
        label.button.hidden = true;
        label.button.inert = true;
        continue;
      }
      if (label.id !== hoverId && !desired.has(label.id) && label.labelOpacity > 0) {
        label.button.style.transform = `translate(${Math.round(position.x)}px, ${Math.round(position.y)}px)`;
      }
      // Hover-only captions must let the pointer reach the underlying object.
      const target = hoverId && label.id === hoverId
        ? 1
        : star?.labelAlpha ?? 0;
      const opacity = fadeLabelOpacity(label, target, delta);
      const { button } = label;
      label.wanted = Boolean(star);
      this.labelsFading ||= opacity !== target;
      button.hidden = opacity === 0;
      button.style.opacity = String(opacity);
      const interactive = label.wanted && opacity >= 0.2;
      button.inert = !interactive;
      button.style.pointerEvents = interactive ? "" : "none";
      button.tabIndex = interactive ? 0 : -1;
    }
  }

  updateArmHighlights(delta) {
    const hovered = this.hoveredArm;
    if (hovered && (hovered.label.id !== hovered.id || !hovered.label.wanted || hovered.label.button.hidden || hovered.label.caption.hidden)) {
      this.hoveredArm = null;
    }
    const id = isHighlightArm(this.hoveredArm?.arm) ? this.hoveredArm.arm : null;
    if (id && !this.armHighlights.has(id)) {
      const cloudName = id === ORION_ARM_ID ? "local" : "arms";
      const cloud = this.galacticClouds?.find(candidate => candidate.name === cloudName);
      if (cloud) {
        const points = new Points(createArmHighlightGeometry(id, cloud), new PointsMaterial({
          map: cloud.material.map, color: 0xcd8aff, vertexColors: true,
          sizeAttenuation: false, transparent: true, opacity: 0,
          depthTest: false, depthWrite: false, toneMapped: false,
        }));
        points.renderOrder = 11;
        this.rotatingGalaxy.add(points);
        this.armHighlights.set(id, { cloud, points, progress: 0 });
      }
    }

    let strength = 0;
    for (const [armId, highlight] of this.armHighlights) {
      const { cloud, points } = highlight;
      const step = armId === id ? delta / 0.22 : -delta / 0.28;
      highlight.progress = MathUtils.clamp(highlight.progress + step, 0, 1);
      const opacity = MathUtils.smoothstep(highlight.progress, 0, 1);
      points.visible = opacity > 0;
      points.material.opacity = opacity * 0.88;
      points.material.size = cloud.material.size * 1.8;
      strength += opacity;
    }
    this.armHighlightStrength = Math.min(1, strength);
  }

  nebulaLabelOpacity(system, distance, labelDistance) {
    if (system.detailFadePc) {
      return 1 - distanceBlend(labelDistance, ...system.detailFadePc);
    }
    if (system.complexId === system.id) return distanceBlend(distance, system.radius * .35, system.radius * .85);
    if (system.labelOnly) return 1;
    const isOrion = system.orionLevel || system.parentId.startsWith("nebula:");
    if (!isOrion) return distanceBlend(distance, system.radius * .7, system.radius * 1.8);
    const parent = this.byId.get(system.parentId);
    const complex = this.byId.get(ORION_COMPLEX_ID);
    const regionalCenter = belongsToLambda(system) ? this.byId.get(LAMBDA_ID) : complex;
    const withinComplex = 1 - distanceBlend(this.positionAtTime(regionalCenter, this.nebulaRegionPosition)
      .distanceTo(this.viewTarget), 215 + distance, 275 + distance);
    const split = (1 - distanceBlend(distance, 170, ORION_REGION_DETAIL_END_PC)) * withinComplex;
    if (system.orionLevel === "complex") return 1 - split;
    if (system.orionLevel === "cloud") {
      const proximity = 1 - distanceBlend(this.positionAtTime(this.byId.get(system.id), this.nebulaRegionPosition)
        .distanceTo(this.viewTarget), system.radius * .6, system.radius * 1.4);
      return split * (1 - .80 * proximity * (1 - distanceBlend(distance, 35, 100)));
    }
    const regionDistance = this.positionAtTime(parent, this.nebulaRegionPosition).distanceTo(this.viewTarget);
    const cloudFade = 1 - distanceBlend(regionDistance, parent.system.radius * 1.25, parent.system.radius * 2.15);
    return split * cloudFade * (1 - distanceBlend(distance, 75, 155));
  }

  prepareNebula(model) {
    if (typeof Worker === "undefined" || this.nebulaWorkerFailed ||
        this.nebulaBakes.has(model)) return;
    if (!this.nebulaWorker) {
      try {
        this.nebulaWorker = new Worker(new URL("./nebulaBake.worker.js", import.meta.url), { type: "module" });
        this.nebulaWorker.onmessage = ({ data: { model, texels } }) => {
          this.nebulaBakes.set(model, texels);
        };
        this.nebulaWorker.onerror = () => {
          this.nebulaWorker.terminate();
          this.nebulaWorker = null;
          this.nebulaWorkerFailed = true;
          this.nebulaBakes.clear();
        };
      } catch {
        this.nebulaWorkerFailed = true;
        return;
      }
    }
    this.nebulaBakes.set(model, null);
    this.nebulaWorker.postMessage(model);
  }

  updateNebulaSampling(distance, delta) {
    const { position, quaternion } = this.camera;
    // Ignore subpixel pose changes from orbit damping and simulated galactic motion.
    const translationThreshold = Math.max(distance, 1) * 0.00025;
    const moving = this.zoomDestination !== null || this.nebulaAimId != null ||
      position.distanceToSquared(this.nebulaPreviousCameraPosition) > translationThreshold ** 2 ||
      1 - Math.abs(quaternion.dot(this.nebulaPreviousCameraRotation)) > 1e-8;
    this.nebulaPreviousCameraPosition.copy(position);
    this.nebulaPreviousCameraRotation.copy(quaternion);
    this.nebulaMotionHold = moving ? NEBULA_MOTION_HOLD_SECONDS : Math.max(0, this.nebulaMotionHold - delta);
    this.nebulaSampleFactor = this.nebulaMotionHold > 0 ? NEBULA_MOVING_SAMPLE_FACTOR
      : Math.min(1, this.nebulaSampleFactor + delta * 2.5);
  }

  updateNebulaVolume(distance, delta, height) {
    const hover = this.hoveredNebulaLabel;
    if (hover && (hover.label.id !== hover.id || !hover.label.wanted ||
        hover.label.button.hidden || hover.label.caption.hidden)) {
      this.hoveredNebulaLabel = null;
    }
    const hoveredNebulaId = this.hoveredNebulaLabel?.id ?? this.hoveredObjectId;
    for (const [index, id] of ORION_HIGHLIGHT_IDS.entries()) {
      const step = hoveredNebulaId === id ? delta / 0.22 : -delta / 0.28;
      const progress = this.orionHighlightProgress[index] =
        MathUtils.clamp(this.orionHighlightProgress[index] + step, 0, 1);
      this.orionHighlightWeights[index] = MathUtils.smoothstep(progress, 0, 1);
    }
    for (const { system, position } of this.nebulaLandmarks) {
      if (!system.model) continue;
      const complex = system.orionLevel === "complex" || system.complexId === system.id;
      const tiny = system.parentId.startsWith("nebula:") && system.radius < .6;
      const bakedOrion = system.model === BAKED_ORION_COMPLEX_MODEL;
      const bakedCrab = system.model === BAKED_CRAB_MODEL;
      const standalone = Boolean(system.bakedVolume);
      const distantModel = hasDistantNebulaModel(system);
      const baked = bakedOrion || distantModel;
      const followsMilkyWay = system.parentId !== "galaxy:lmc";
      const fadeStart = tiny ? 8 : NEBULA_FULL_VISIBILITY_PC;
      const fadeEnd = tiny ? 24 : NEBULA_MAX_VISIBILITY_PC;
      const [near, far] = system.id === CARINA_COMPLEX_ID ? CARINA_OVERVIEW_FADE_PC
        : bakedOrion ? [1500, 5000] : distantModel ? NEBULA_LABEL_FADE_PC : [fadeStart, fadeEnd];
      const cameraDistance = distance < far
        ? this.camera.position.distanceTo(this.positionAtTime(this.byId.get(system.id), this.projection))
        : distance;
      const labelDistance = Math.max(distance, cameraDistance);
      const opacity = system.detailFadePc ? 1 - distanceBlend(labelDistance, ...system.detailFadePc)
        : 1 - distanceBlend(labelDistance, near, far);
      let mesh = this.nebulaVolumes.get(system.id);
      if (opacity <= 0 || this.isObjectHidden(system)) {
        if (mesh) {
          mesh.visible = false;
          mesh.userData.hoverHighlight = 0;
        }
        continue;
      }
      if (!mesh) {
        if (baked) {
          if (typeof createImageBitmap === "undefined") continue;
          mesh = standalone ? createBakedNebulaVolume(system)
            : bakedOrion ? createBakedOrionVolume() : createBakedCrabVolume();
          mesh.userData.reveal = 0;
          mesh.userData.bakedAtlas = true;
        } else {
          this.prepareNebula(system.model);
          const texels = this.nebulaBakes.get(system.model);
          if (texels === null) continue;
          this.nebulaBakes.delete(system.model);
          mesh = createNebulaVolume(system, texels);
          mesh.userData.reveal = texels ? 0 : 1;
        }
        mesh.renderOrder = complex ? 1 : 2;
        this.nebulaVolumes.set(system.id, mesh);
        const origin = bakedOrion ? new Vector3(...equatorialPosition(85.246, -2.459, 400)) : position;
        const frameOrigin = system.preservePhysicalScale && system.complexId === CARINA_COMPLEX_ID
          ? this.byId.get(system.complexId).position : origin;
        const towardEarth = frameOrigin.clone().negate().normalize();
        const right = new Vector3().crossVectors(WORLD_UP, towardEarth).normalize();
        const up = new Vector3().crossVectors(towardEarth, right);
        mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, towardEarth));
        mesh.rotateZ(MathUtils.degToRad(system.positionAngleDeg ?? 0));
        mesh.position.copy(origin);
        if (system.illuminatingStar) {
          const { name, raDeg, decDeg } = system.illuminatingStar;
          // Use the measured sky position and the adopted distance of the host nebula.
          const point = new Vector3(...equatorialPosition(raDeg, decDeg, system.distancePc));
          point.sub(position).applyQuaternion(mesh.quaternion.clone().invert()).divide(mesh.scale);
          const geometry = new BufferGeometry();
          geometry.setAttribute("position", new Float32BufferAttribute(point.toArray(), 3));
          const star = new Points(geometry, new PointsMaterial({
            map: this.points.material.map, color: 0xdce8ff, size: 11, sizeAttenuation: false,
            transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
          }));
          star.name = name;
          star.renderOrder = 3;
          star.userData.detailOpacity = .85;
          mesh.add(star);
        }
        (followsMilkyWay ? this.rotatingGalaxy : this.scene).add(mesh);
      }
      mesh.visible = !baked || mesh.userData.ready === true;
      if (!mesh.visible) continue;
      if (distantModel) {
        if (bakedCrab && !mesh.userData.physicalScale) {
          mesh.userData.physicalScale = mesh.scale.clone();
          mesh.userData.centerOffset = mesh.position.clone().sub(position);
        }
        const { physicalScale, centerOffset } = mesh.userData;
        const minRadius = cameraDistance * BAKED_NEBULA_MIN_ANGULAR_RADIUS;
        const scale = system.preservePhysicalScale ? 1 : Math.max(1, minRadius / system.radius);
        mesh.scale.copy(physicalScale).multiplyScalar(scale);
        if (followsMilkyWay) mesh.position.copy(position);
        else this.positionAtTime(this.byId.get(system.id), mesh.position);
        mesh.position.addScaledVector(centerOffset, scale);
      }
      mesh.userData.reveal = Math.min(1, mesh.userData.reveal + delta / .32);
      const fadedOpacity = opacity * MathUtils.smoothstep(mesh.userData.reveal, 0, 1);
      const { uniforms } = mesh.material;
      setNebulaOpacity(mesh, fadedOpacity);
      const highlightStep = hoveredNebulaId === system.id ? delta / 0.22 : -delta / 0.28;
      const highlight = mesh.userData.hoverHighlight = MathUtils.clamp(
        (mesh.userData.hoverHighlight ?? 0) + highlightStep, 0, 1,
      );
      const emission = uniforms.uEmissionStrength ?? uniforms.uExposure;
      const baseEmission = mesh.userData.baseEmission ??= emission.value;
      emission.value = baseEmission * (1 + 0.45 * MathUtils.smoothstep(highlight, 0, 1));
      mesh.updateWorldMatrix(true, false);
      const centerDistance = this.nebulaLodCenter.setFromMatrixPosition(mesh.matrixWorld).distanceTo(this.camera.position);
      // Project the bounding sphere of the rendered volume, including its minimum apparent size.
      const radius = mesh.scale.length() / 2;
      const diameterPx = height * this.camera.projectionMatrix.elements[5] * radius /
        Math.max(centerDistance, radius);
      const lod = MathUtils.lerp(0.5, 1, MathUtils.smoothstep(
        diameterPx, NEBULA_LOW_LOD_DIAMETER_PX, NEBULA_FULL_LOD_DIAMETER_PX,
      ));
      const samples = baked ? BAKED_NEBULA_SAMPLES : PROCEDURAL_NEBULA_SAMPLES;
      uniforms.uSampleCount.value = Math.max(8, Math.round(
        (samples[preferences.nebula] ?? samples.medium) * lod * this.nebulaSampleFactor,
      ));
      mesh.worldToLocal(uniforms.uCamera.value.copy(this.camera.position));
      if (standalone && system.complexId) {
        const hovered = this.byId.get(hoveredNebulaId);
        const parent = hovered && this.byId.get(hovered.system.parentId)?.system;
        const projectedChild = hovered?.system.complexId === system.complexId && !hovered.system.model &&
          (parent?.model ? parent.id === system.id : complex);
        const ownDetail = !complex && hoveredNebulaId === system.id;
        if (projectedChild || ownDetail) mesh.userData.glowingLandmark = hovered;
        const landmark = mesh.userData.glowingLandmark;
        const glow = uniforms.uLandmarkGlow;
        glow.value = MathUtils.clamp(glow.value + (projectedChild || ownDetail ? delta / .22 : -delta / .28), 0, 1);
        if (glow.value > 0 && landmark) {
          mesh.worldToLocal(uniforms.uLandmarkCenter.value.copy(this.positionAtTime(landmark, this.nebulaRegionPosition)));
          uniforms.uLandmarkExtent.value.fromArray(landmark.system.halfExtentPc).divide(mesh.scale);
          if (!landmark.system.model) uniforms.uLandmarkExtent.value.z = .5;
        }
      }
      if (bakedOrion) {
        const [a, b, lambda, other] = this.orionHighlightWeights;
        updateOrionVolumeHighlight(mesh, [a, b, lambda, other], id => {
          const landmark = this.byId.get(id);
          return {
            position: this.positionAtTime(landmark, this.nebulaRegionPosition),
            halfExtentPc: landmark.system.halfExtentPc,
          };
        });
      }
    }
  }

  updateCluster(cluster, distance) {
    if (this.activeClusterId !== cluster?.id) {
      for (const points of [this.clusterPoints, this.omegaBrightPoints]) {
        if (!points) continue;
        points.removeFromParent();
        points.geometry.dispose();
        points.material.dispose();
      }
      this.clusterPoints = null;
      this.omegaBrightPoints = null;
      this.activeClusterId = cluster?.id;
      if (cluster) {
        this.clusterPoints = makeStarPoints(this.clusterMembers.get(cluster.id), this.points.material.map);
        this.scene.add(this.clusterPoints);
        if (cluster.id === OMEGA_CENTAURI_ID) {
          this.omegaBrightStars ??= this.clusterMembers.get(cluster.id)
            .filter(({ system }) => Number.isFinite(system.gMag))
            .sort((a, b) => a.system.gMag - b.system.gMag)
            .slice(0, OMEGA_BRIGHT_STAR_COUNT);
          const points = this.omegaBrightPoints = makeStarPoints(this.omegaBrightStars, this.points.material.map);
          points.name = "Omega Centauri · Gaia G highlights";
          points.userData.members = this.omegaBrightStars.map(({ system }) => system);
          this.scene.add(points);
        }
      }
    }
    this.clusterOpacity = cluster ? 1 - distanceBlend(distance, cluster.radius * 2, cluster.radius * 12) : 0;
    if (this.clusterPoints) {
      this.clusterPoints.visible = this.clusterOpacity > 0;
      const memberCount = cluster.members.length;
      this.clusterPoints.geometry.setDrawRange(0, Math.ceil(memberCount * preferences.clusterDensity / 100));
      const overviewDensity = Math.min(1, Math.sqrt(5000 / memberCount));
      const overviewBlend = distanceBlend(distance, cluster.radius * 0.1, cluster.radius * 2);
      const brightness = cluster.id === OMEGA_CENTAURI_ID ? 2 : 1;
      this.clusterPoints.material.opacity = this.clusterOpacity * 0.8 *
        Math.min(1, Math.sqrt(1024 / memberCount)) * MathUtils.lerp(1, overviewDensity, overviewBlend) * brightness;
      if (this.clusterPoints.visible) this.moveClusterPoints(this.clusterPoints, cluster);
      if (this.omegaBrightPoints) {
        const points = this.omegaBrightPoints;
        const reveal = 1 - distanceBlend(distance, cluster.radius * .35, cluster.radius * 4);
        points.material.opacity = .58 * this.clusterOpacity * reveal;
        points.material.size = MathUtils.lerp(4, 6, reveal);
        points.geometry.setDrawRange(0, Math.ceil(this.omegaBrightStars.length * preferences.clusterDensity / 100));
        points.visible = points.material.opacity > 0;
        if (points.visible) this.moveClusterPoints(points, cluster);
      }
    }
  }

  moveClusterPoints(model, cluster) {
    if (cluster.id === COLLINDER_69_ID || cluster.boundNebulaId) {
      if (model.parent !== this.rotatingGalaxy) this.rotatingGalaxy.add(model);
      return;
    }
    const motion = this.clusterMotions.get(cluster.id);
    if (!motion) return;
    model.position.copy(motion.offset);
    if (!motion.rates.size || model.userData.motionTime === motion.time) return;
    const positions = model.geometry.getAttribute("position");
    const members = model.userData.members ?? cluster.members;
    if (members.length > DENSE_CLUSTER_SIZE) {
      // Cache the fixed components of Rodrigues rotation for the detailed point cloud.
      model.userData.pointRotations ??= preparePointRotations(members, motion);
      rotatePointPositions(positions.array, model.userData.pointRotations, motion.time);
    } else {
      const point = new Vector3();
      members.forEach((member, index) => {
        rotateClusterMember(motion, member.id, point.fromArray(member.positionPc));
        positions.setXYZ(index, point.x, point.y, point.z);
      });
    }
    positions.needsUpdate = true;
    model.frustumCulled = false;
    model.userData.motionTime = motion.time;
  }

  updateSystemPreviews(decorationCandidates, projected, selectedId, opacity, compactOpacity, delta) {
    const clusterOpacity = this.clusterOpacity * (1 - distanceBlend(this.visibilityState.distance, 14, 90));
    const desired = new Map();
    if (opacity > 0 || clusterOpacity > 0 || compactOpacity > 0) {
      const candidates = decorationCandidates
        .filter(star => (star.system.kind === "compact" || star.system.kind === "system" &&
          (star.system.clusterId ? clusterOpacity : opacity) > 0) &&
          !(star.system.id === selectedId && star.system.type === "black-hole" && this.visibilityState.distance < 8) &&
          (star.alpha > (star.system.kind === "compact" ? 0 : 0.25) || star.system.id === selectedId))
        .sort((a, b) => Number(b.system.id === selectedId) - Number(a.system.id === selectedId)
          || a.focusDistance - b.focusDistance);
      const placed = [];
      for (const star of candidates) {
        if (placed.some(other => Math.hypot(star.x - other.x, star.y - other.y) < 36)) continue;
        placed.push(star);
        desired.set(star.system.id, star);
        if (desired.size === PREVIEW_LIMIT) break;
      }
    }

    const available = this.previews.filter(preview => preview.opacity === 0 && !desired.has(preview.id));
    const byId = new Map(this.previews.map(preview => [preview.id, preview]));
    let needsSlot = false;
    for (const { system } of desired.values()) {
      if (byId.has(system.id)) continue;
      let preview = available.pop();
      if (!preview) {
        if (this.previews.length >= PREVIEW_LIMIT * 2) {
          needsSlot = true;
          break;
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "nearby-system-preview";
        preview = { button, id: null, opacity: 0 };
        button.addEventListener("pointermove", event => {
          if (event.pointerType !== "touch" && !event.buttons) this.setHoveredObject(preview.id);
        });
        button.addEventListener("pointerleave", () => {
          if (this.hoveredObjectId === preview.id) this.setHoveredObject(undefined);
        });
        button.addEventListener("click", () => this.select(preview.id, { adjustZoom: false }));
        this.previewContainer.append(button);
        this.previews.push(preview);
      }
      preview.id = system.id;
      const { button } = preview;
      button.title = system.fullLabel ? "" : system.displayName;
      button.setAttribute("aria-label", system.displayName);
      let members = this.previewMembers.get(system.id);
      if (!members) {
        if (system.kind === "compact") members = [{ compactType: compactMarkerType(system) }];
        else if (system.id === SOLAR_SYSTEM_ID) members = [{ color: 0xffedbd }];
        else members = stellarComponents(system).map(({ color, compactType }) => ({ color, compactType }));
        this.previewMembers.set(system.id, members);
      }
      button.classList.toggle("has-planets", Boolean(system.bodies?.some(body => body.category === "planet")));
      button.replaceChildren(...members.map(({ color, compactType }) => {
        const light = document.createElement(compactType ? "i" : "span");
        if (compactType) light.dataset.compactType = compactType;
        else light.style.color = "#" + color.toString(16).padStart(6, "0");
        return light;
      }));
    }

    const visible = new Map();
    this.previewFading = needsSlot;
    const step = delta / 0.18;
    for (const preview of this.previews) {
      const { button, id } = preview;
      const star = desired.get(id);
      const position = projected.get(id);
      if (position && id === selectedId && position.system.type === "black-hole" && this.visibilityState.distance < 8) {
        preview.opacity = 0;
        button.hidden = true;
        continue;
      }
      // 화면 목록에서 빠진 별(멀어져 성단 구성원이 접힐 때 등)도 툭 사라지지 않고 마지막 자리에서 서서히 흐려진다
      const target = star && position ? (star.system.kind === "compact" ? star.alpha : star.system.clusterId ? clusterOpacity : opacity) : 0;
      const difference = target - preview.opacity;
      preview.opacity = Math.abs(difference) <= step ? target : preview.opacity + Math.sign(difference) * step;
      this.previewFading ||= preview.opacity !== target;
      button.hidden = preview.opacity === 0;
      if (button.hidden) continue;
      button.style.opacity = String(preview.opacity);
      const interactive = Boolean(star) && preview.opacity >= 0.2;
      button.style.pointerEvents = interactive ? "" : "none";
      button.tabIndex = interactive ? 0 : -1;
      if (!position) continue;
      button.style.transform = "translate(" + position.x + "px, " + position.y + "px)";
      visible.set(id, preview.opacity);
    }
    return visible;
  }

  dispose() {
    const canvas = this.controls.domElement;
    canvas.removeEventListener("pointerdown", this.onOrbitPointerDown, true);
    canvas.removeEventListener("pointermove", this.onLocalPointerMove, true);
    canvas.removeEventListener("pointerup", this.onLocalPointerEnd, true);
    canvas.removeEventListener("pointercancel", this.onLocalPointerEnd, true);
    canvas.removeEventListener("lostpointercapture", this.onLocalPointerEnd, true);
    this.localOrbitControls.dispose();
    this.galacticOrbitControls.dispose();
    this.updateCluster(null, 1);
    for (const mesh of this.nebulaVolumes.values()) {
      if (mesh.userData.bakedAtlas) disposeBakedOrionVolume(mesh);
      else disposeNebulaVolume(mesh);
    }
    this.nebulaVolumes.clear();
    this.nebulaWorker?.terminate();
    this.nebulaBakes.clear();
    for (const { points } of this.armHighlights.values()) {
      points.geometry.dispose();
      points.material.dispose();
    }
    this.selectedOrbit?.geometry.dispose();
    this.selectedOrbit?.material.dispose();
    this.omegaTrail?.geometry.dispose();
    this.omegaTrail?.material.dispose();
    for (const cloud of this.galacticClouds ?? []) {
      cloud.geometry.dispose();
      cloud.material.dispose();
    }
    for (const { object, model } of [...this.clusterModels ?? [], ...this.landmarkModels ?? []]) {
      model.removeFromParent();
      model.geometry?.dispose();
      if (object.kind === "black-hole") model.material.map.dispose();
      model.material.dispose();
    }
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    for (const points of this.nebulaStarPoints) {
      points.geometry.dispose();
      points.material.dispose();
    }
    this.constellationPoints.geometry.dispose();
    this.constellationPoints.material.dispose();
    this.exoplanetPoints.geometry.dispose();
    this.exoplanetPoints.material.dispose();
    this.cepheidPoints.geometry.dispose();
    this.cepheidPoints.material.dispose();
    this.points.geometry.dispose();
    this.points.material.map.dispose();
    this.points.material.dispose();
    for (const { button } of [...this.labels, ...this.previews]) button.remove();
  }
}
