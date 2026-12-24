import { trackDebugRenderer } from "../../data/debugMetrics";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import { isLowQuality, isSuperLowQuality, preferences, renderPixelRatio } from "../../data/preferences";
import { starFragment, starVertex, surfaceLook } from "../genesisEffects";
import { blackbodyColor } from "../../utils/stellarTrack";
import { lagrangePoints, orbitElements, orbitPoints, primaryOf } from "./orbit";
import { createImpactEffects } from "./impactEffects";
import { isGasGiant } from "./physics";
import { createRing } from "./ringEffects";
import { createGasStream } from "./gasStream";
import { createCollisionTheater } from "./collisionTheater";
import { EARTH_LAYERS, TEXTURES, planetBitmap } from "./planetTextures";
import { createAirShell, createPlanetMaterial, easeClimate, LIGHTS, updateSurface } from "./planetSurface";
import { createSupernovae } from "./supernova";
import { createParticles } from "./particles";
import { createCometVisual, createHoleVisual, createPulsarVisual, hasTail, LENS_LAYER } from "./compactVisuals";
import { createPostEffects } from "./postEffects";
import { createDirector } from "./director";
import { createSky } from "./skyDome";
import { createCorona } from "../genesisStarFx";

const WELLS = 8;
// 멀리서도 찾을 수 있는 최소 화면 반지름(px). 블랙홀은 사건의 지평선 기준이라 그림자·원반은 이보다 훨씬 넓게 보인다
const MIN_PIXELS = { star: 4, planet: 2.5, moon: 1.5, blackHole: 4.5, pulsar: 3, comet: 2 };

export function createSandboxScene(host) {
  // low·super-low에서는 MSAA를 끄고, PC 최적화 설정을 반영한다.
  const renderer = trackDebugRenderer(new THREE.WebGLRenderer({ alpha: true, antialias: !isLowQuality() && preferences.bloom <= 0 }), "샌드박스");
  const NEAR_MIN = 0.000001;
  const perspective = new THREE.PerspectiveCamera(44, 1, NEAR_MIN, 1500);
  const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.000001, 1500);
  let camera = perspective;
  const scene = new THREE.Scene();
  // 후처리는 처음 쓸 때 만들고, 블룸을 0으로 끄면(초저사양 기본값) 화면에 바로 그린다
  let post = null;
  const sky = createSky();
  scene.add(sky.group);
  orthographic.up.set(0, 0, -1);
  const orbit = new OrbitControls(perspective, renderer.domElement);
  const map = new OrbitControls(orthographic, renderer.domElement);
  map.enabled = false;
  map.enableRotate = false;
  let controls = orbit;
  // 중력 우물 격자: 무거운 천체 주변이 아래로 꺼진 시공간 그물
  const wellData = Array.from({ length: WELLS }, () => new THREE.Vector4());
  const gridMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { derivatives: true },
    uniforms: { wells: { value: wellData }, depth: { value: 0 }, soft: { value: 0.1 }, opacity: { value: 0.5 },
      cell: { value: 0.1 }, blend: { value: 0 }, offset: { value: new THREE.Vector2() }, center: { value: new THREE.Vector2() }, fade: { value: 1 } },
    vertexShader: `
      uniform vec4 wells[${WELLS}];
      uniform float depth;
      uniform float soft;
      uniform vec2 offset;
      uniform vec2 center;
      uniform float fade;
      varying vec2 vGrid;
      varying float vDip;
      varying float vEdge;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float dip = 0.0;
        for (int i = 0; i < ${WELLS}; i++) {
          vec2 d = world.xz - wells[i].xz;
          dip += wells[i].w * soft / sqrt(dot(d, d) + soft * soft);
        }
        dip = min(dip, 3.0);
        world.y -= dip * depth;
        vGrid = world.xz + offset;
        vEdge = length(world.xz - center) / fade;
        vDip = dip;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float opacity;
      uniform float cell;
      uniform float blend;
      varying vec2 vGrid;
      varying float vDip;
      varying float vEdge;
      float gridLine(vec2 p) {
        vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
        return 1.0 - min(min(g.x, g.y), 1.0);
      }
      void main() {
        // 무한 격자: 카메라 높이에 맞춘 두 단계(10배) 간격을 섞어 확대/축소해도 이어진다
        float fine = gridLine(vGrid / cell) * (1.0 - blend);
        float coarse = gridLine(vGrid / (cell * 10.0));
        float line = max(fine, coarse);
        float edge = 1.0 - smoothstep(0.35, 1.0, vEdge);
        vec3 color = mix(vec3(0.16, 0.24, 0.35), vec3(0.42, 0.55, 0.78), clamp(vDip * 0.6, 0.0, 1.0));
        float a = line * opacity * edge;
        if (a < 0.01) discard;
        gl_FragColor = vec4(color, a);
      }`,
  });
  // 중력장 바닥 격자 분할 수를 낮춰(360→96) 삼각형 55만 개를 약 4.8만 개로 91% 이상 절감한다.
  const gridSegments = isSuperLowQuality() ? 96 : (isLowQuality() ? 180 : 360);
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, gridSegments, gridSegments).rotateX(-Math.PI / 2), gridMaterial);
  grid.frustumCulled = false;
  grid.renderOrder = -1;
  scene.add(grid);

  // 선택 천체의 궤도 타원, 힐 구, 로슈 한계, 항성의 생명가능지대
  const overlay = new THREE.Group();
  scene.add(overlay);
  const ORBIT_POINTS = 160;
  const orbitLine = new THREE.Line(new THREE.BufferGeometry().setAttribute("position",
    new THREE.BufferAttribute(new Float32Array((ORBIT_POINTS + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)),
  new THREE.LineDashedMaterial({ color: 0xffc38f, transparent: true, opacity: 0.75, depthWrite: false }));
  orbitLine.frustumCulled = false;
  const circle = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 97 }, (_, i) => {
    const angle = i / 96 * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  }));
  const hillLine = new THREE.Line(circle, new THREE.LineDashedMaterial({ color: 0x8ff4ff, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.7 }));
  const rocheLine = new THREE.Line(circle, new THREE.LineDashedMaterial({ color: 0xff7b6b, dashSize: 0.03, gapSize: 0.03, transparent: true, opacity: 0.75 }));
  hillLine.computeLineDistances();
  rocheLine.computeLineDistances();
  // 초저사양에서 생명가능지대·텍스처 행성 구·항성 구의 세그먼트를 단계적으로 낮춰 폴리곤 비용을 줄인다.
  const zoneGeometry = new THREE.RingGeometry(1, 2, isSuperLowQuality() ? 96 : 192, isSuperLowQuality() ? 2 : 6).rotateX(-Math.PI / 2);
  // 생명가능지대: 궤도선과 같은 항성 평면에 두고, 판처럼 보이지 않게 안팎 가장자리를 부드럽게 흐린 띠로 그린다
  {
    const pos = zoneGeometry.attributes.position;
    const band = new Float32Array(pos.count);
    for (let v = 0; v < pos.count; v++) band[v] = Math.hypot(pos.getX(v), pos.getZ(v)) - 1;
    zoneGeometry.setAttribute("band", new THREE.BufferAttribute(band, 1));
  }
  const zoneMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(0x5fd08a) }, opacity: { value: 0.16 } },
    vertexShader: `
      attribute float band;
      varying float vBand;
      void main() {
        vBand = band;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float opacity;
      varying float vBand;
      void main() {
        float a = smoothstep(0.0, 0.3, vBand) * smoothstep(1.0, 0.7, vBand);
        gl_FragColor = vec4(color, a * opacity);
      }`,
  });
  const zones = Array.from({ length: 4 }, () => {
    const mesh = new THREE.Mesh(zoneGeometry.clone(), zoneMaterial.clone());
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  });
  overlay.add(orbitLine, hillLine, rocheLine, ...zones);
  orbitLine.visible = hillLine.visible = rocheLine.visible = false;
  const textures = new Map();
  // 초저사양 행성 구 세그먼트를 32×20으로 낮춘다.
  const texturedSphere = new THREE.SphereGeometry(1, isSuperLowQuality() ? 32 : 48, isSuperLowQuality() ? 20 : 32);
  let disposed = false;
  function textureFor(name) { return loadTexture(TEXTURES[name]); }
  function loadTexture(path) {
    if (!path) return null;
    if (!textures.has(path)) {
      // 이 장면은 색을 변환하지 않고 그대로 내보내므로 텍스처도 화면 값 그대로 쓴다(sRGB로 풀면 어둡고 탁해진다)
      const texture = new THREE.Texture();
      textures.set(path, texture);
      planetBitmap(path).then(image => {
        if (disposed || !image) return;
        texture.image = image;
        // ImageBitmap은 디코딩할 때 이미 위아래를 뒤집었다
        texture.flipY = !(image instanceof ImageBitmap);
        // 초저사양은 텍스처 비등방 필터링을 1로 제한한다.
        texture.anisotropy = isSuperLowQuality() ? 1 : 4;
        texture.needsUpdate = true;
      });
    }
    return textures.get(path);
  }
  const debrisGeometry = new THREE.BufferGeometry();
  const DEBRIS = 48;
  const debrisDirections = new Float32Array(DEBRIS * 3);
  for (let i = 0; i < DEBRIS; i++) {
    const u = (i + 0.5) / DEBRIS * 2 - 1;
    const angle = i * 2.3999632297;
    const ring = Math.sqrt(1 - u * u);
    debrisDirections.set([Math.cos(angle) * ring, u * 0.35, Math.sin(angle) * ring].map(v => v * (0.55 + (i * 37 % 11) / 22)), i * 3);
  }
  debrisGeometry.setAttribute("position", new THREE.BufferAttribute(debrisDirections, 3));
  const guides = new THREE.Group();
  const guideMaterial = new THREE.LineBasicMaterial({ color: 0x54799a, transparent: true });
  for (const radius of [1, 1.8]) {
    const points = Array.from({ length: 128 }, (_, index) => {
      const angle = index / 128 * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    });
    guides.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), guideMaterial));
  }
  scene.add(guides);
  // 천체를 비추는 빛은 장면 조명이 아니라 실제 항성 방향에서 온다(planetSurface.js). 장면 조명은 충돌 섬광뿐이다
  const sphere = new THREE.SphereGeometry(1, 24, 14);
  // 항성은 화면을 크게 채우므로 가장자리 각짐·쌀알무늬 보간 깨짐이 없도록 고해상도 구를 쓴다(초저사양은 48×32)
  const starSphere = new THREE.SphereGeometry(1, isSuperLowQuality() ? 48 : 96, isSuperLowQuality() ? 32 : 64);
  const particleSphere = new THREE.SphereGeometry(1, 8, 6);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xffa35c);
  const ghost = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffaf70, transparent: true, opacity: 0.48 }));
  scene.add(arrow, ghost);
  arrow.visible = ghost.visible = false;
  const vectors = [0x8ff4ff, 0xffb070].map(color => {
    const vector = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, color);
    scene.add(vector);
    return vector;
  });
  const predictionLines = [0x8ff4ff, 0xc8bbff].map(color => {
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color, depthTest: false }));
    line.visible = false;
    scene.add(line);
    return line;
  });
  // 예측 끝점 표시: 예전에는 텍스처 없는 스프라이트(= 꽉 찬 사각형)를 장면 크기(scale) 비율로 키워서,
  // 확대한 상태에서는 화면 한쪽에 커다란 하얀 사각형으로 보였다. 둥근 점을 화면 픽셀 크기로 그린다
  const dotCanvas = document.createElement("canvas");
  dotCanvas.width = dotCanvas.height = 64;
  const dotContext = dotCanvas.getContext("2d");
  dotContext.fillStyle = "#fff";
  dotContext.beginPath();
  dotContext.arc(32, 32, 26, 0, Math.PI * 2);
  dotContext.fill();
  dotContext.lineWidth = 4;
  dotContext.strokeStyle = "#0008";
  dotContext.stroke();
  const dotTexture = new THREE.CanvasTexture(dotCanvas);
  const predictionMarks = [0xffffff, 0xff9447].map(color => {
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ color, map: dotTexture, depthTest: false, sizeAttenuation: false, transparent: true }));
    mark.visible = false;
    scene.add(mark);
    return mark;
  });
  // ── 배치 가이드: 궤도 원, 거리선(최대 2개), 호버 강조 원
  const ringPoints = [];
  // 각도 0(고스트 자리)에 점을 몰아 찍는다: 확대해도 원이 고스트를 정확히 지난다
  for (let i = 0; i < 192; i++) {
    const u = i / 96 - 1;
    const angle = Math.PI * (0.03 * u + 0.97 * u * u * u);
    ringPoints.push(new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)));
  }
  const guideRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPoints),
    new THREE.LineBasicMaterial({ color: 0x8ff4ff, transparent: true, opacity: 0.55, depthTest: false }));
  guideRing.visible = false;
  guideRing.renderOrder = 5;
  scene.add(guideRing);
  // 배치 중 로슈 한계 원: 작은 천체(확대 표시된 구) 안쪽이어도 가려지지 않게 깊이 검사 없이 위에 그린다
  const rocheGuide = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 160 }, (_, i) =>
    new THREE.Vector3(Math.cos(i / 160 * Math.PI * 2), 0, Math.sin(i / 160 * Math.PI * 2)))),
  new THREE.LineBasicMaterial({ color: 0xff7b6b, transparent: true, opacity: 0.95, depthTest: false }));
  rocheGuide.visible = false;
  rocheGuide.renderOrder = 6;
  scene.add(rocheGuide);
  const rocheLabel = document.createElement("span");
  rocheLabel.className = "sandbox-guide-label is-roche";
  rocheLabel.hidden = true;
  host.append(rocheLabel);
  const guideLines = [0xffd2a8, 0xc8bbff].map(color => {
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position",
      new THREE.BufferAttribute(new Float32Array(6), 3).setUsage(THREE.DynamicDrawUsage)),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false }));
    line.visible = false;
    line.frustumCulled = false;
    line.renderOrder = 5;
    scene.add(line);
    const label = document.createElement("span");
    label.className = "sandbox-guide-label";
    label.hidden = true;
    host.append(label);
    return { line, label };
  });
  const hoverRing = document.createElement("div");
  hoverRing.className = "sandbox-hover-ring";
  hoverRing.hidden = true;
  host.append(hoverRing);
  let guideState = null;
  let lastPreview = null;
  let hoverState = null;
  const projected = new THREE.Vector3();
  const projectedEdge = new THREE.Vector3();
  // 월드 좌표(AU 배열) → 화면 픽셀. 반지름이 있으면 화면상 반지름도 함께
  function screenOf(position, radius = 0) {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    worldPosition(projected, position);
    if (radius > 0) {
      projectedEdge.set(0, 1, 0).applyQuaternion(camera.quaternion).multiplyScalar(radius).add(projected).project(camera);
    }
    projected.project(camera);
    if (projected.z > 1 || projected.z < -1) return null;
    const x = (projected.x + 1) * width / 2;
    const y = (1 - projected.y) * height / 2;
    const r = radius > 0 ? Math.hypot((projectedEdge.x + 1) * width / 2 - x, (1 - projectedEdge.y) * height / 2 - y) : 0;
    return { x, y, r };
  }
  // 장면 좌표(이미 원점 보정된 Vector3) → 화면 픽셀
  function screenOfWorld(point, radius) {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    projectedEdge.set(0, 1, 0).applyQuaternion(camera.quaternion).multiplyScalar(radius).add(point).project(camera);
    projected.copy(point).project(camera);
    if (projected.z > 1 || projected.z < -1) return null;
    const x = (projected.x + 1) * width / 2;
    const y = (1 - projected.y) * height / 2;
    return { x, y, r: Math.hypot((projectedEdge.x + 1) * width / 2 - x, (1 - projectedEdge.y) * height / 2 - y) };
  }
  function updateGuide() {
    guideRing.visible = Boolean(guideState?.ring);
    if (guideState?.ring) {
      const { center, radius, normal, point } = guideState.ring;
      worldPosition(guideRing.position, center);
      guideRing.scale.setScalar(radius);
      // 로컬 +X가 고스트, +Y가 궤도 법선이 되도록 회전
      const yAxis = new THREE.Vector3().fromArray(normal).normalize();
      const xAxis = new THREE.Vector3().fromArray(point).sub(new THREE.Vector3().fromArray(center));
      xAxis.addScaledVector(yAxis, -xAxis.dot(yAxis)).normalize();
      const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis);
      guideRing.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
    }
    const roche = guideState?.roche;
    rocheGuide.visible = Boolean(roche);
    rocheLabel.hidden = !roche;
    if (roche) {
      worldPosition(rocheGuide.position, roche.center);
      rocheGuide.scale.setScalar(roche.radius);
      rocheGuide.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().fromArray(roche.normal).normalize());
      // 라벨은 화면 위쪽 원 가장자리에
      const at = screenOf(roche.center, roche.radius);
      rocheLabel.hidden = !at;
      if (at) {
        rocheLabel.textContent = roche.text;
        rocheLabel.style.left = `${at.x}px`;
        rocheLabel.style.top = `${at.y - Math.max(at.r, 10) - 12}px`;
      }
    }
    for (const [index, { line, label }] of guideLines.entries()) {
      const item = guideState?.lines?.[index];
      line.visible = Boolean(item);
      label.hidden = !item;
      if (!item) continue;
      const array = line.geometry.attributes.position.array;
      worldPosition(tmpA, item.from).toArray(array, 0);
      worldPosition(tmpA, item.to).toArray(array, 3);
      line.geometry.attributes.position.needsUpdate = true;
      // 두 번째 선(위성) 라벨은 위성 쪽으로 당겨 첫 번째 라벨과 겹치지 않게
      const t = index ? 0.25 : 0.5;
      const mid = item.from.map((value, axis) => value + (item.to[axis] - value) * t);
      const at = screenOf(mid);
      label.hidden = !at;
      if (!at) continue;
      label.textContent = item.text;
      label.style.left = `${at.x}px`;
      label.style.top = `${at.y}px`;
    }
    const drawnItem = hoverState?.id != null ? materials.get(hoverState.id) : null;
    const at = hoverState && (drawnItem?.mesh.visible ? screenOfWorld(drawnItem.mesh.position, drawnItem.mesh.scale.x)
      : screenOf(hoverState.position, hoverState.radius));
    hoverRing.hidden = !at;
    if (at) {
      const size = Math.max(30, at.r * 2 + 14);
      hoverRing.style.left = `${at.x}px`;
      hoverRing.style.top = `${at.y}px`;
      hoverRing.style.width = hoverRing.style.height = `${size}px`;
    }
  }
  const tmpA = new THREE.Vector3();
  const targetBefore = new THREE.Vector3();
  const marker = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const worldPosition = (target, position) => target.fromArray(position).sub(origin);
  const materials = new Map();
  const flashes = [];
  const impacts = createImpactEffects(scene);
  let theater; // 충돌 연출(halo 텍스처가 만들어진 뒤에 준비)
  // 라그랑주점: 선택 천체와 그 주천체의 L1~L5를 작은 점과 이름표로
  const LAGRANGE_MAX = 1;
  const lagrangeGeometry = new THREE.BufferGeometry();
  lagrangeGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(LAGRANGE_MAX * 15), 3).setUsage(THREE.DynamicDrawUsage));
  lagrangeGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(LAGRANGE_MAX * 15), 3).setUsage(THREE.DynamicDrawUsage));
  const lagrangeDots = new THREE.Points(lagrangeGeometry, new THREE.PointsMaterial({
    size: 3.5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }));
  lagrangeDots.frustumCulled = false;
  lagrangeDots.renderOrder = 4;
  scene.add(lagrangeDots);
  const lagrangeLabels = ["L1", "L2", "L3", "L4", "L5"].map(text => {
    const label = document.createElement("span");
    label.className = "sandbox-guide-label is-lagrange";
    label.textContent = text;
    label.hidden = true;
    host.append(label);
    return label;
  });
  const LAGRANGE_COLORS = [[0.75, 0.82, 1], [0.75, 0.82, 1], [0.75, 0.82, 1], [0.55, 1, 0.75], [0.55, 1, 0.75]];
  function updateLagrange(bodies, options) {
    const selected = bodies.find(body => body.id === options.selected);
    const list = selected && !selected.particle ? [selected] : [];
    const position = lagrangeGeometry.attributes.position;
    const color = lagrangeGeometry.attributes.color;
    let count = 0;
    let selectedPoints = null;
    for (const body of list) {
      const primary = primaryOf(body, bodies);
      const elements = primary && orbitElements(body, primary);
      if (!elements?.bound || elements.e > 0.5) continue;
      const result = lagrangePoints(body, primary);
      if (!result) continue;
      if (body === selected) selectedPoints = result.points;
      result.points.forEach((point, i) => {
        worldPosition(tmpA, point).toArray(position.array, count * 3);
        color.array.set(LAGRANGE_COLORS[i], count * 3);
        count++;
      });
    }
    lagrangeGeometry.setDrawRange(0, count);
    position.needsUpdate = color.needsUpdate = true;
    lagrangeDots.visible = count > 0;
    lagrangeLabels.forEach((label, i) => {
      const at = selectedPoints && screenOf(selectedPoints[i]);
      label.hidden = !at;
      if (at) {
        label.style.left = `${at.x}px`;
        label.style.top = `${at.y - 9}px`;
      }
    });
  }

  let lastImpactFrame = performance.now();
  let lastTheaterFrame = performance.now();
  const tmpTurn = new THREE.Quaternion();
  const impactDir = new THREE.Vector3();
  const shakeOffset = new THREE.Vector3();
  let scale = 2.4;
  let lastWidth, lastHeight, lastRatio;

  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 64;
  const ctx = glowCanvas.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "#ffffffff");
  gradient.addColorStop(0.3, "#ffffffb0");
  gradient.addColorStop(0.63, "#ffffff30");
  gradient.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const haloTexture = new THREE.CanvasTexture(glowCanvas);
  theater = createCollisionTheater(scene, haloTexture);
  const novae = createSupernovae(scene, preferences.quality);
  const particles = createParticles(renderer, scene, preferences.quality);
  const shockGeometry = new THREE.RingGeometry(0.95, 1, 32);

  function starMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        tint: { value: new THREE.Color() }, time: { value: 0 }, cells: { value: 9 }, contrast: { value: 0.16 },
        spots: { value: 0 }, flow: { value: 0.05 }, limbStrength: { value: 0.6 }, whiten: { value: 0.2 },
        pulse: { value: 0 }, pulseRate: { value: 0 }, boost: { value: 1 },
      },
      vertexShader: starVertex,
      // 항성은 화면 흰색보다 밝게 그려 후처리에서 빛이 번지게 한다
      fragmentShader: starFragment.replace("uniform vec3 tint;", "uniform vec3 tint;\n  uniform float boost;")
        .replace("gl_FragColor = vec4(col, 1.0);", "gl_FragColor = vec4(col * boost, 1.0);"),
    });
  }

  function makeObject(body) {
    const shaded = body.kind === "star" && !body.particle;
    const solid = !body.particle && ["planet", "moon", "comet"].includes(body.kind);
    const texture = solid ? textureFor(body.name) : null;
    // 행성·위성은 항성 빛과 충돌 흔적(녹은 표면, 식은 용암 지각)을 받는 표면 재질을 쓴다
    const planet = solid ? createPlanetMaterial(body) : null;
    const material = shaded ? starMaterial() : planet?.material
      ?? new THREE.MeshBasicMaterial({ color: body.kind === "blackHole" ? 0x000000 : body.color });
    const geometry = shaded ? starSphere : solid ? texturedSphere : body.particle ? particleSphere : sphere;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.id = body.id;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTexture, color: body.color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    // 꼬리 쪽으로 갈수록 투명해지는 궤적(정점 RGBA)
    const trail = new THREE.Line(new THREE.BufferGeometry()
      .setAttribute("position", new THREE.BufferAttribute(new Float32Array(513 * 3), 3).setUsage(THREE.DynamicDrawUsage))
      .setAttribute("color", new THREE.BufferAttribute(new Float32Array(513 * 4), 4).setUsage(THREE.DynamicDrawUsage)),
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    trail.frustumCulled = false;
    const label = document.createElement("span");
    label.className = "sandbox-body-label";
    // 라벨에 올려도 천체를 올린 것과 같게: 강조 원 + 더블클릭 포커스
    const labelEvent = (type, id) => host.dispatchEvent(new CustomEvent(type, { detail: id }));
    label.addEventListener("pointerenter", () => { hoveredLabel = body.id; labelEvent("sandbox-label-hover", body.id); });
    label.addEventListener("pointerleave", () => { hoveredLabel = null; labelEvent("sandbox-label-hover", null); });
    label.addEventListener("dblclick", () => labelEvent("sandbox-label-focus", body.id));
    host.append(label);
    scene.add(mesh, halo, trail);
    // 블랙홀 원반·펄서 빛줄기·혜성 꼬리
    const visual = body.particle || body.halo ? null : body.kind === "blackHole" ? createHoleVisual(sky)
      : body.kind === "pulsar" ? createPulsarVisual(body, mesh) : hasTail(body) ? createCometVisual() : null;
    if (visual) scene.add(visual.group);
    const earth = body.name === "지구" && texture && !isSuperLowQuality();
    return { mesh, halo, trail, label, visual, ornament: visual?.group, impact: planet?.impact ?? null, surface: planet?.surface, texture,
      night: earth ? loadTexture(EARTH_LAYERS.night) : null, cloud: earth ? loadTexture(EARTH_LAYERS.cloud) : null,
      air: null, corona: null, lastTrail: null, kind: body.kind, shaded, name: body.name };
  }


  // 올려 둔 라벨이 숨거나 사라지면 pointerleave가 오지 않아 강조가 남았다 → 직접 풀어 준다
  let hoveredLabel = null;
  function releaseLabel(id) {
    if (hoveredLabel !== id) return;
    hoveredLabel = null;
    host.dispatchEvent(new CustomEvent("sandbox-label-hover", { detail: null }));
  }
  let lastGasMs = performance.now();
  const gasVelocity = new THREE.Vector3();
  function removeObject(item) {
    releaseLabel(item.mesh.userData.id);
    item.gasFx?.dispose();
    item.ringFx?.dispose();
    scene.remove(item.mesh, item.halo, item.trail);
    item.mesh.material.dispose();
    item.halo.material.dispose();
    item.trail.material.dispose();
    item.trail.geometry.dispose();
    item.visual?.dispose();
    item.air?.dispose();
    if (item.corona) {
      scene.remove(item.corona.mesh);
      item.corona.dispose();
    }
    item.label.remove();
  }

  const trailColor = new THREE.Color();
  const tmp = new THREE.Vector3();

  function placeCircle(line, center, radius) {
    worldPosition(line.position, center);
    line.scale.setScalar(radius);
    line.material.dashSize = 0.06;
    line.material.gapSize = 0.05;
    line.visible = radius > 0 && Number.isFinite(radius);
  }

  // 화면 LOD 기준점: 카메라가 바라보는 지점(절대 좌표)
  let glide = null;
  let lastSuns = [];
  let intro = null;
  // 사건이 나면 다가가 보여 주고 제자리로 돌아오는 카메라. 사용자가 시점을 만지면 바로 손을 뗀다
  const director = createDirector();
  for (const control of [orbit, map]) control.addEventListener("start", () => {
    intro = null;
    const id = director.release(performance.now());
    if (id != null) host.dispatchEvent(new CustomEvent("sandbox-shot-taken", { detail: id }));
  });
  let surfaceTime = 0;
  let lastSurfaceMs = performance.now();
  const focusPoint = () => [controls.target.x + origin.x, controls.target.y + origin.y, controls.target.z + origin.z];
  // 추가 모드 궤도선: 배치 중 모든 천체의 현재 궤도(최대 32개, 무거운 순)
  const ADD_ORBIT_POINTS = 96;
  const addOrbitLines = Array.from({ length: 32 }, () => {
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position",
      new THREE.BufferAttribute(new Float32Array((ADD_ORBIT_POINTS + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)),
    new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.32, depthWrite: false }));
    line.frustumCulled = false;
    line.visible = false;
    scene.add(line);
    return line;
  });
  function updateAddOrbits(bodies, options) {
    const show = options.placing && options.addOrbits;
    const list = show ? bodies.filter(body => !body.particle).sort((a, b) => b.mass - a.mass).slice(0, addOrbitLines.length + 1) : [];
    let used = 0;
    for (const body of list) {
      if (used >= addOrbitLines.length) break;
      const primary = primaryOf(body, bodies);
      const elements = primary && orbitElements(body, primary);
      if (!elements?.bound) continue;
      const points = orbitPoints(elements, primary, ADD_ORBIT_POINTS, focusPoint());
      const line = addOrbitLines[used++];
      const attribute = line.geometry.attributes.position;
      points.forEach((point, i) => attribute.array.set([point[0] - origin.x, point[1] - origin.y, point[2] - origin.z], i * 3));
      line.geometry.setDrawRange(0, points.length);
      attribute.needsUpdate = true;
      line.visible = true;
    }
    for (let i = used; i < addOrbitLines.length; i++) addOrbitLines[i].visible = false;
  }

  // 선택 천체를 도는 위성들의 궤도(행성계 보기)
  const SATELLITE_POINTS = 128;
  const satelliteLines = Array.from({ length: 24 }, () => {
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position",
      new THREE.BufferAttribute(new Float32Array((SATELLITE_POINTS + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)),
    new THREE.LineBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.42, depthWrite: false }));
    line.frustumCulled = false;
    line.visible = false;
    overlay.add(line);
    return line;
  });
  function updateSatelliteOrbits(bodies, selected, show) {
    let used = 0;
    if (show && selected) {
      for (const body of bodies) {
        if (used >= satelliteLines.length) break;
        if (body.particle || body.id === selected.id || body.mass >= selected.mass) continue;
        if (primaryOf(body, bodies)?.id !== selected.id) continue;
        const elements = orbitElements(body, selected);
        if (!elements?.bound) continue;
        const points = orbitPoints(elements, selected, SATELLITE_POINTS);
        const line = satelliteLines[used++];
        const attribute = line.geometry.attributes.position;
        points.forEach((point, i) => attribute.array.set([point[0] - origin.x, point[1] - origin.y, point[2] - origin.z], i * 3));
        attribute.needsUpdate = true;
        line.visible = true;
      }
    }
    for (let i = used; i < satelliteLines.length; i++) satelliteLines[i].visible = false;
  }

  // 선택 천체 주변 보조선과 항성 생명가능지대(L 기준, √(L/1.1)~√(L/0.53) AU)
  function updateOverlay(bodies, options) {
    const show = options.zones !== false;
    const selected = bodies.find(body => body.id === options.selected);
    const primary = selected && primaryOf(selected, bodies);
    const elements = primary && orbitElements(selected, primary);
    const points = show && elements ? orbitPoints(elements, primary, ORBIT_POINTS, selected.position) : null;
    orbitLine.visible = Boolean(points);
    if (points) {
      const attribute = orbitLine.geometry.attributes.position;
      points.forEach((point, i) => attribute.array.set([point[0] - origin.x, point[1] - origin.y, point[2] - origin.z], i * 3));
      attribute.needsUpdate = true;
      orbitLine.geometry.computeBoundingSphere();
      orbitLine.computeLineDistances();
      // 점선 위상을 천체 위치(LOD 중심점)에 맞추고, 무늬 크기는 카메라 거리에 맞춘다:
      // 확대했을 때 천체 근처가 간격(gap)에 걸려 선이 어긋나 보이던 문제
      const near = camera.position.distanceTo(tmp.set(selected.position[0] - origin.x, selected.position[1] - origin.y, selected.position[2] - origin.z));
      const dash = Math.min(elements.a * 0.05, Math.max(near * 0.04, 1e-9));
      const distances = orbitLine.geometry.attributes.lineDistance;
      const zero = distances.getX(ORBIT_POINTS / 2) - dash / 2;
      for (let i = 0; i < distances.count; i++) distances.setX(i, distances.getX(i) - zero);
      distances.needsUpdate = true;
      orbitLine.material.dashSize = dash;
      orbitLine.material.gapSize = dash * 0.6;
    }
    updateSatelliteOrbits(bodies, selected, show);
    hillLine.visible = rocheLine.visible = false;
    if (show && elements?.bound) {
      placeCircle(hillLine, selected.position, elements.a * (1 - elements.e) * Math.cbrt(selected.mass / (3 * primary.mass)));
      const density = body => body.mass / Math.max(body.radius, 1e-12) ** 3;
      const roche = 2.44 * primary.radius * Math.cbrt(density(primary) / Math.max(density(selected), 1e-30));
      if (roche > primary.radius * 1.05 && roche < elements.a * 3) placeCircle(rocheLine, primary.position, roche);
    }
    const stars = show ? bodies.filter(body => body.kind === "star" && !body.particle && !body.stellar?.remnant)
      .sort((a, b) => b.mass - a.mass).slice(0, zones.length) : [];
    zones.forEach((zone, i) => {
      const star = stars[i];
      zone.visible = Boolean(star);
      if (!star) return;
      const luminosity = star.stellar?.luminosity ?? (star.mass < 0.43 ? 0.23 * star.mass ** 2.3 : star.mass ** 4);
      const inner = Math.sqrt(luminosity / 1.1);
      const outer = Math.sqrt(luminosity / 0.53);
      worldPosition(zone.position, star.position);
      zone.scale.setScalar(inner);
      // 행성 하나를 들여다볼 만큼 다가가면 띠가 행성을 가르는 판으로 보이므로 옅게 지운다
      const near = camera === orthographic ? Infinity : camera.position.distanceTo(controls.target) / inner;
      zone.material.uniforms.opacity.value = 0.16 * THREE.MathUtils.smoothstep(near, 0.03, 0.25);
      zone.visible = near > 0.03;
      const attr = zone.geometry.attributes.position;
      // 바깥 반지름 비율을 정점에 반영(안쪽=1, 바깥=outer/inner)
      for (let v = 0; v < attr.count; v++) {
        tmp.fromBufferAttribute(zoneGeometry.attributes.position, v);
        const r = tmp.length();
        tmp.multiplyScalar((1 + (r - 1) * (outer / inner - 1)) / r);
        attr.setXYZ(v, tmp.x, tmp.y, tmp.z);
      }
      attr.needsUpdate = true;
    });
  }

  // 빛을 내는 천체. 항성이 하나도 없으면 펄서와 블랙홀 원반을 광원으로 삼는다
  function luminousBodies(bodies) {
    const stars = bodies.filter(body => body.kind === "star" && !body.particle);
    const sources = stars.length ? stars : bodies.filter(body => !body.particle && (body.kind === "pulsar" || body.kind === "blackHole"));
    return sources.map(body => {
      const luminosity = body.stellar?.luminosity ?? (body.kind === "star" ? body.mass ** 3.5 : 1);
      const color = body.kind === "star" && body.stellar?.temperature ? new THREE.Color().setRGB(...blackbodyColor(body.stellar.temperature))
        : new THREE.Color(body.kind === "blackHole" ? 0xffc89a : body.color);
      // 행성 지도의 색이 물들지 않게 별빛 색은 옅게만 섞는다
      return { body, luminosity: Math.max(luminosity, 1e-6), color: color.lerp(new THREE.Color(0xffffff), 0.8) };
    });
  }
  // 이 천체를 비추는 가장 밝은 광원들. 세기의 합을 1로 맞춘다(거리에 따른 자동 노출). 광원이 없으면 비스듬한 관찰용 조명 하나
  const KEY_LIGHT = [{ direction: new THREE.Vector3(0.5, 0.62, 0.6).normalize(), color: new THREE.Color(0xfff4e8), weight: 0.95, distance: 0 }];
  const NOVA_LIGHT = new THREE.Color(0.94, 0.97, 1);
  function lightsOn(body, suns) {
    if (!suns.length && !novae.light()) return KEY_LIGHT;
    const lights = suns.map(({ body: sun, luminosity, color }) => {
      const direction = new THREE.Vector3(...sun.position).sub(tmpA.fromArray(body.position));
      const distance = Math.max(direction.length(), 1e-9);
      return { direction: direction.divideScalar(distance), distance, color, weight: luminosity / distance ** 2 };
    }).sort((a, b) => b.weight - a.weight).slice(0, LIGHTS);
    const total = lights.reduce((sum, light) => sum + light.weight, 0);
    lights.forEach(light => { light.weight /= total; });
    // 초신성이 터진 동안에는 그 빛이 다른 별빛을 압도한다
    const nova = novae.light();
    if (nova) {
      const direction = nova.position.clone().sub(worldPosition(tmpA, body.position));
      const distance = Math.max(direction.length(), 1e-9);
      lights.forEach(light => { light.weight *= 1 - 0.8 * nova.level; });
      lights.unshift({ direction: direction.divideScalar(distance), distance, color: NOVA_LIGHT, weight: 2.2 * nova.level });
      lights.length = Math.min(lights.length, LIGHTS);
    }
    return lights;
  }

  // 다가갈 때 어두운 밤 쪽이면, 낮이 6~7할쯤 보이는 자리까지 카메라를 돌릴 각도(세로축 기준). 이미 밝은 쪽이면 0
  const UP = new THREE.Vector3(0, 1, 0);
  function daylightTurn(body, offset) {
    if (!["planet", "moon", "comet"].includes(body.kind) || !lastSuns.length) return 0;
    const sun = lightsOn(body, lastSuns.filter(({ body: other }) => other.id !== body.id))[0].direction;
    const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
    const gap = wrap(Math.atan2(offset.x, offset.z) - Math.atan2(sun.x, sun.z));
    const limit = THREE.MathUtils.degToRad(62);
    return Math.abs(gap) <= limit ? 0 : wrap(Math.sign(gap || 1) * limit - gap);
  }

  function present() {
    sky.update(camera, lastWidth / lastHeight, lastRatio);
    if (preferences.bloom <= 0) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    const lensing = [...materials.values()].some(item => item.visual?.lensing?.());
    postEffects().render(scene, camera, preferences.bloom / 115, lensing && camera === perspective ? LENS_LAYER : null);
  }
  function postEffects() {
    if (!post) {
      post = createPostEffects(renderer);
      post.resize();
    }
    return post;
  }

  function setRay(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera({ x: (event.clientX - rect.left) / rect.width * 2 - 1,
      y: 1 - (event.clientY - rect.top) / rect.height * 2 }, camera);
  }

  function presetsVisualRadius(kind) {
    return Math.min(scale, 3) * (kind === "star" ? 0.046 : 0.016);
  }

  function frame(radius) {
    director.cancel();
    scale = radius;
    origin.set(0, 0, 0);
    for (const item of materials.values()) item.lastTrail = null;
    grid.position.set(0, 0, 0);
    guides.position.set(0, 0, 0);
    controls.target.set(0, 0, 0);
    if (camera === orthographic) camera.position.set(0, radius * 3, 0);
    else camera.position.set(radius * 0.1, radius * 1.6, radius * 2.65);
    camera.zoom = 1;
    lastWidth = undefined;
    grid.scale.setScalar(radius);
    controls.minDistance = radius * 0.04;
    controls.maxDistance = Math.max(160, radius * 20);
    controls.update();
  }

  function removeFlash(flash) {
    scene.remove(flash.sprite, flash.ring, flash.debris);
    flash.sprite.material.dispose();
    flash.ring.material.dispose();
    flash.debris.material.dispose();
  }

  // 가까운 한계(near)를 보는 거리의 1%로 맞추되, 카메라에 더 가까운 천체가 있으면 그 표면 앞까지만 둔다.
  // near를 0.000001로 고정하면 멀리서 볼 때 깊이가 거의 구별되지 않아 고리·천체의 앞뒤가 뒤섞인다
  function fitNear() {
    if (camera !== perspective) return;
    let gap = Infinity;
    for (const { mesh } of materials.values()) {
      if (mesh.visible) gap = Math.min(gap, mesh.position.distanceTo(camera.position) - Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z));
    }
    const near = Math.max(NEAR_MIN, Math.min(camera.position.distanceTo(controls.target) * 0.01, gap * 0.5));
    if (Math.abs(near - camera.near) < camera.near * 0.02) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }

  host.prepend(renderer.domElement);
  frame(scale);
  // 은하는 공처럼 보이는 몸체가 없다. 밝은 중심 근처(화면 24px 안)를 누르면 고른다
  function pickHalo(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    const spot = new THREE.Vector3();
    let id = null, nearest = 24;
    for (const item of materials.values()) {
      if (!item.diffuse) continue;
      spot.copy(item.mesh.position).project(camera);
      const distance = Math.hypot(event.clientX - rect.left - (spot.x + 1) * rect.width / 2, event.clientY - rect.top - (1 - spot.y) * rect.height / 2);
      if (Math.abs(spot.z) <= 1 && distance < nearest) {
        nearest = distance;
        id = item.mesh.userData.id;
      }
    }
    return id;
  }

  return {
    canvas: renderer.domElement,
    topView(enabled) {
      controls.enabled = false;
      camera = enabled ? orthographic : perspective;
      controls = enabled ? map : orbit;
      controls.enabled = true;
      frame(scale);
    },
    prediction(result) {
      for (const [index, line] of predictionLines.entries()) {
        const points = result?.paths?.[index];
        line.visible = Boolean(points?.length > 1);
        if (!line.visible) continue;
        line.geometry.dispose();
        line.position.set(0, 0, 0);
        const length = points.slice(1).reduce((sum, point, i) =>
          sum + Math.hypot(...point.map((value, axis) => value - points[i][axis])), 0);
        line.material.dashSize = Math.max(length / 32, 1e-8);
        line.material.gapSize = line.material.dashSize;
        line.geometry = new THREE.BufferGeometry().setFromPoints(points.map(point => worldPosition(new THREE.Vector3(), point)));
        line.computeLineDistances();
      }
      const endpoints = [result?.paths?.[0]?.at(-1), result?.collision];
      for (const [index, mark] of predictionMarks.entries()) {
        mark.visible = Boolean(endpoints[index]);
        if (!mark.visible) continue;
        worldPosition(mark.position, endpoints[index]);
        mark.scale.setScalar(index ? 0.022 : 0.014);
      }
    },
    frame,
    // keep: 되감기·되돌리기처럼 같은 실험 안에서 시각만 바꿀 때
    clear(keep = false) {
      particles.clear(keep);
      for (const item of materials.values()) removeObject(item);
      materials.clear();
      flashes.splice(0).forEach(removeFlash);
      impacts.clear();
      novae.clear();
    },
    particleReach: () => particles.reach(),
    adoptCloud: (oldIds, id) => particles.adopt(oldIds, id),
    // 로슈 붕괴 순간: 부서진 자리에서 섬광과 파편이 흩어진다(고리는 주천체 데이터로 그린다)
    tidalBreak(event) {
      const from = worldPosition(new THREE.Vector3(), event.position);
      const toward = worldPosition(new THREE.Vector3(), event.body.position).sub(from).normalize().negate();
      const gone = materials.get(event.oldIds?.[0]);
      impacts.spawn({ id: null, position: from, direction: toward, size: gone?.mesh.scale.x ?? event.body.radius * 0.4,
        followId: event.body.id, followFrom: worldPosition(new THREE.Vector3(), event.body.position),
        strength: preferences.reduceMotion ? 0.15 : THREE.MathUtils.clamp(0.3 + Math.cbrt(event.ring?.ratio ?? 0.01), 0.3, 0.8),
        quality: preferences.quality });
    },
    // 합체 충돌 연출: 섬광, 파편 분출, 충격파, 녹은 표면, 화면 흔들림
    impact(event) {
      const info = event.impact;
      // 중력을 받는 진짜 파편이 있으면 불티는 섬광 둘레의 작은 양만 남긴다
      const real = Boolean(info?.relative && info.ratio > 0.002) && particles.debris(event.body, info, event.body.id);
      const ratio = info?.ratio ?? 0.01;
      const severity = info?.severity ?? 1;
      let strength = THREE.MathUtils.clamp(0.2 + Math.log10(1 + ratio * 60) * 0.38 + Math.min(0.25, Math.log10(1 + severity) * 0.12), 0.15, 1);
      if (preferences.reduceMotion) strength *= 0.4;
      const spawn = scale => impacts.spawn({
        id: event.body.id,
        position: worldPosition(new THREE.Vector3(), event.body.position),
        direction: new THREE.Vector3().fromArray(info?.direction ?? [0, 1, 0]),
        strength: strength * scale, quality: preferences.quality, sparks: real ? 0.15 : 1,
      });
      // 합체 과정 연출(동작 줄이기에서는 바로 합친다). 항성 충돌은 섬광을 연출 쪽에서 합체 순간에 낸다.
      const staged = !preferences.reduceMotion && theater.start({ mergedId: event.body.id, mergedRadius: event.body.radius,
        impact: info, quality: preferences.quality, flash: spawn });
      if (!staged) spawn(1);
    },
    // 화면 진입 연출: 지금 시점에서 distance배 멀고 조금 위에서 출발해 duration(ms) 동안 다가온다
    intro(duration = 1100, distance = 1.9) {
      if (preferences.reduceMotion) return;
      const to = camera.position.clone().sub(controls.target);
      const from = to.clone().multiplyScalar(distance);
      from.y += to.length() * 0.35;
      intro = { start: performance.now(), duration, from, to };
    },
    // 천체가 화면을 거의 덮거나 카메라를 삼키는지(빈 장면에 베텔게우스 같은 초거성을 놓았을 때)
    crowdedBy(body) {
      if (camera === orthographic) return body.radius * 2 > (orthographic.top - orthographic.bottom) / orthographic.zoom;
      return worldPosition(new THREE.Vector3(), body.position).distanceTo(camera.position) < body.radius * 2.5;
    },
    // 연출 카메라: 화면 안에서 일어난 사건만, 사용자가 시점을 만지고 있지 않을 때 비춘다
    direct(body, { distance, hold }) {
      if (camera === orthographic || preferences.reduceMotion || glide || intro) return;
      const at = worldPosition(new THREE.Vector3(), body.position);
      const seen = at.clone().project(camera);
      if (Math.abs(seen.x) > 1 || Math.abs(seen.y) > 1 || Math.abs(seen.z) > 1) return;
      const offset = camera.position.clone().sub(controls.target);
      // 이미 그만큼 가까이서 보고 있으면 움직이지 않는다
      if (!director.active() && offset.length() < distance * 1.5 && at.distanceTo(controls.target) < distance * 0.4) return;
      director.start({ id: body.id, at: body.position, distance, hold, target: controls.target.clone().add(origin), offset,
        turn: daylightTurn(body, offset), now: performance.now() });
    },
    // distance를 주면 그 거리까지 다가간다(천체 반지름의 몇 배). 없으면 지금 보던 거리를 유지한다
    center(body, smooth = false, distance = null) {
      director.cancel();
      if (camera === orthographic) distance = null;
      if (smooth && !preferences.reduceMotion) {
        // 포커스 이동: 지금 보는 점에서 새 천체까지 0.75초 동안 ease-in-out으로 미끄러진다(따라가기 대상이 움직여도 따라붙음)
        const offset = camera.position.clone().sub(controls.target);
        glide = { start: performance.now(), from: controls.target.clone().add(origin), offset,
          duration: distance ? 1700 : 750, zoom: distance ? distance / Math.max(1e-12, offset.length()) : 1,
          turn: distance ? daylightTurn(body, offset) : 0 };
        return;
      }
      glide = null;
      const offset = camera.position.clone().sub(controls.target);
      if (distance) offset.setLength(distance).applyAxisAngle(UP, daylightTurn(body, offset));
      worldPosition(controls.target, body.position);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    },
    // 초신성. 별은 이미 중성자별·블랙홀로 바뀌었으므로 터지기 전 크기는 화면에 남아 있는 옛 모습에서 읽는다
    supernova(body) {
      const before = materials.get(body.id)?.mesh.scale.x ?? body.radius;
      const radius = Math.min(Math.max(before, body.radius), scale * 0.4);
      const reach = Math.max(scale * 0.85, radius * 5);
      novae.spawn({ id: body.id, position: worldPosition(new THREE.Vector3(), body.position), radius, reach });
      return reach;
    },
    flash(body) {
      if (preferences.reduceMotion || flashes.length >= 8) return;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTexture, color: 0xffac6b, opacity: 0.8, transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      worldPosition(sprite.position, body.position);
      const ring = new THREE.Mesh(shockGeometry, new THREE.MeshBasicMaterial({
        color: 0xffb485, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide,
      }));
      ring.position.copy(sprite.position);
      // 충돌 파편: 바깥으로 흩어지며 식는 점들
      const debris = new THREE.Points(debrisGeometry, new THREE.PointsMaterial({
        color: 0xffc38f, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      debris.position.copy(sprite.position);
      debris.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      scene.add(sprite, ring, debris);
      flashes.push({ sprite, ring, debris, start: performance.now(), size: Math.max(body.radius, presetsVisualRadius(body.kind)) });
    },
    setTool(placing) {
      orbit.mouseButtons.LEFT = placing ? undefined : THREE.MOUSE.ROTATE;
      orbit.mouseButtons.RIGHT = placing ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
      orbit.touches.ONE = placing ? undefined : THREE.TOUCH.ROTATE;
      map.mouseButtons.LEFT = placing ? undefined : THREE.MOUSE.PAN;
      map.touches.ONE = placing ? undefined : THREE.TOUCH.PAN;
    },
    setDragControls(enabled) { controls.enabled = enabled; },
    // 카메라가 보고 있는 지점의 절대 높이(y). 기울어진 궤도의 행성 근처에서 배치 평면을 맞추는 데 쓴다
    focusHeight() { return controls.target.y + origin.y; },
    planePoint(event, elevation = 0) {
      setRay(event);
      plane.constant = origin.y - elevation;
      const point = ray.ray.intersectPlane(plane, new THREE.Vector3())?.add(origin);
      return point && point.toArray().every(v => Math.abs(v) <= 50) ? point.toArray() : null;
    },
    pick(event) {
      setRay(event);
      return ray.intersectObjects([...materials.values()].filter(item => item.mesh.visible).map(item => item.mesh))[0]?.object.userData.id ?? pickHalo(event);
    },
    velocityHandle(event) {
      if (!arrow.visible) return false;
      const rect = renderer.domElement.getBoundingClientRect();
      const tip = new THREE.Vector3(0, arrow.cone.position.y, 0)
        .applyQuaternion(arrow.quaternion).add(arrow.position).project(camera);
      return Math.abs(tip.z) <= 1 && Math.hypot(event.clientX - (rect.left + (tip.x + 1) * rect.width / 2),
        event.clientY - (rect.top + (1 - tip.y) * rect.height / 2)) < 16;
    },
    preview(position, velocity, handle = false, radius = 0) {
      lastPreview = position ? [position, velocity, handle, radius] : null;
      ghost.visible = Boolean(position) && !handle;
      const speed = velocity ? Math.hypot(...velocity) : 0;
      arrow.visible = Boolean(position && velocity && (handle || speed > 0.0001));
      if (!position) return;
      worldPosition(ghost.position, position);
      const height = Math.max(1, host.clientHeight);
      const span = 2 * camera.position.distanceTo(ghost.position) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      ghost.scale.setScalar(Math.max(radius > 0 ? radius : 0, span * 6 / height));
      if (arrow.visible) {
        // 줌과 무관하게 화면에서 일정한 크기: 길이 40~140px(속력의 로그), 화살촉 14×9px
        const perPixel = span / height;
        const length = Math.min(140, 40 + 18 * Math.log2(1 + speed)) * perPixel;
        arrow.position.copy(ghost.position);
        arrow.setDirection(new THREE.Vector3().fromArray(speed > 0.0001 ? velocity : [1, 0, 0]).normalize());
        arrow.setLength(length, 14 * perPixel, 9 * perPixel);
      }
    },
    render(bodies, paths, options) {
      // 항성 표면 움직임도 재생 중에만 흐른다
      const nowMs = performance.now();
      if (options.playing) surfaceTime += Math.min(0.1, (nowMs - lastSurfaceMs) / 1000);
      lastSurfaceMs = nowMs;
      const gasDt = Math.min(0.1, (nowMs - lastGasMs) / 1000);
      lastGasMs = nowMs;
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      const ratio = renderPixelRatio(2);
      if (width !== lastWidth || height !== lastHeight || ratio !== lastRatio) {
        lastWidth = width;
        lastHeight = height;
        lastRatio = ratio;
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height);
        post?.resize();
        perspective.aspect = width / height;
        orthographic.top = scale * 1.25;
        orthographic.bottom = -orthographic.top;
        orthographic.right = orthographic.top * width / height;
        orthographic.left = -orthographic.right;
        camera.updateProjectionMatrix();
      }
      // 진입 연출: 멀리서 장면 쪽으로 미끄러져 다가온다(조작하면 바로 멈춘다)
      if (intro) {
        const t = Math.min(1, (performance.now() - intro.start) / intro.duration);
        const e = 1 - (1 - t) ** 3;
        camera.position.copy(controls.target).add(tmpA.copy(intro.from).lerp(intro.to, e));
        if (t >= 1) intro = null;
      }
      const follow = bodies.find(body => body.id === options.follow);
      const shot = director.active() ? director.update(performance.now(), id => bodies.find(body => body.id === id)?.position, follow?.position) : null;
      if (shot) {
        controls.target.copy(shot.target).sub(origin);
        camera.position.copy(controls.target).add(shot.offset);
      } else if (follow) {
        targetBefore.copy(controls.target);
        worldPosition(controls.target, follow.position);
        if (glide) {
          const ease = x => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
          const t = Math.min(1, (performance.now() - glide.start) / glide.duration);
          // 다가갈 때는 먼저 천체를 화면 가운데로 데려온 뒤, 거리를 로그로 줄인다(동시에 하면 확대되는 동안 화면 밖으로 벗어난다)
          const zooming = glide.zoom !== 1;
          const desired = controls.target.clone();
          controls.target.copy(glide.from).sub(origin).lerp(desired, ease(zooming ? Math.min(1, t / 0.45) : t));
          camera.position.copy(controls.target).addScaledVector(tmpA.copy(glide.offset).applyAxisAngle(UP, glide.turn * ease(t)),
            zooming ? glide.zoom ** ease(Math.max(0, t - 0.3) / 0.7) : 1);
          if (t >= 1) glide = null;
        } else camera.position.add(targetBefore.subVectors(controls.target, targetBefore));
      }
      // 따라가는 천체의 표면 바로 위까지 다가갈 수 있게(위성 배치용 근접 시점)
      controls.minDistance = follow && !shot ? Math.max(2e-6, follow.radius * 1.6) : 2e-6;
      controls.enableDamping = !preferences.reduceMotion;
      controls.update();
      // 셰이더는 float32라 원점에서 멀수록 거칠다. 시야에 견줘 너무 멀어지면 원점을 보는 곳으로 옮긴다
      const reach = camera === perspective ? camera.position.distanceTo(controls.target) : 1;
      if (controls.target.length() > Math.min(8, reach * 2000) && camera.position.distanceTo(controls.target) < 2) {
        const shift = controls.target.clone();
        origin.add(shift);
        controls.target.sub(shift);
        camera.position.sub(shift);
        guides.position.copy(origin).negate();
        for (const item of materials.values()) item.lastTrail = null;
        for (const object of [...predictionMarks, ...predictionLines, ghost, arrow, ...flashes.flatMap(flash => [flash.sprite, flash.ring, flash.debris])]) {
          object.position.sub(shift);
        }
        impacts.shift(shift);
        novae.shift(shift);
        controls.update();
      }
      grid.visible = options.grid;
      if (grid.visible) {
        // 중력 우물은 '지금 보는 범위' 기준으로 만든다: 보고 있는 천체(또는 주변에서 가장 무거운 천체)를 1로 잡아
        // 금성처럼 태양 옆의 가벼운 행성도 확대하면 제 우물이 깊게 보이고, 멀리 있는 태양은 거의 평평한 기울기만 남는다.
        // 폭(soft)과 깊이(depth)도 시야 크기에 맞춰 화면에서 늘 같은 굴곡으로 보이게 한다
        const view = camera === orthographic ? orthographic.top / camera.zoom : camera.position.distanceTo(controls.target);
        const focus = focusPoint();
        const gap = body => Math.hypot(body.position[0] - focus[0], body.position[2] - focus[2]);
        const solid = bodies.filter(body => !body.particle);
        // 기준 질량: 카메라가 보고 있는 천체(초점 가까이)가 있으면 그 천체, 없으면 주변에서 가장 무거운 천체
        const centered = solid.reduce((best, body) => (!best || gap(body) < gap(best) ? body : best), null);
        const local = solid.filter(body => gap(body) < view * 10);
        const ref = (centered && gap(centered) < view * 0.5 ? centered.mass
          : (local.length ? local : solid).reduce((top, body) => Math.max(top, body.mass), 0)) || 1;
        const heavy = solid.map(body => ({ body, score: Math.cbrt(body.mass) / (gap(body) + view) }))
          .sort((a, b) => b.score - a.score).slice(0, WELLS).map(item => item.body);
        wellData.forEach((well, i) => {
          const body = heavy[i];
          if (!body) return well.set(0, 0, 0, 0);
          well.set(body.position[0] - origin.x, 0, body.position[2] - origin.z, Math.min(3, Math.cbrt(body.mass / ref)));
        });
        gridMaterial.uniforms.depth.value = view * 0.42;
        gridMaterial.uniforms.soft.value = view * 0.3;
        gridMaterial.uniforms.opacity.value = 0.55;
        // 카메라가 보는 곳을 중심으로 시야에 맞춘 크기의 판을 깔고, 선 간격은 카메라 높이의 로그 단계로
        const span = Math.max(view * 40, 1e-6);
        grid.scale.setScalar(span);
        grid.position.set(controls.target.x, controls.target.y, controls.target.z);
        const level = Math.log10(Math.max(view, 1e-9) / 4);
        const cell = 10 ** Math.floor(level);
        gridMaterial.uniforms.cell.value = cell;
        gridMaterial.uniforms.blend.value = level - Math.floor(level);
        const big = cell * 100;
        gridMaterial.uniforms.offset.value.set(((origin.x % big) + big) % big, ((origin.z % big) + big) % big);
        gridMaterial.uniforms.center.value.set(controls.target.x, controls.target.z);
        gridMaterial.uniforms.fade.value = view * 12;
      }
      updateOverlay(bodies, options);
      updateLagrange(bodies, options);
      updateAddOrbits(bodies, options);
      const selectedBody = bodies.find(body => body.id === options.selected);
      for (const [index, vector] of vectors.entries()) {
        const value = index ? options.acceleration : selectedBody?.velocity;
        const magnitude = value ? Math.hypot(...value) : 0;
        vector.visible = Boolean(options.vectors && selectedBody && magnitude > 1e-10);
        if (!vector.visible) continue;
        worldPosition(vector.position, selectedBody.position);
        vector.setDirection(new THREE.Vector3(...value).normalize());
        const length = scale * Math.min(0.35, 0.07 + Math.log1p(magnitude) * 0.05);
        vector.setLength(length, length * 0.24, length * 0.16);
      }
      const guideTarget = options.guides && options.trails ? 0.48 : 0;
      guideMaterial.opacity = preferences.reduceMotion ? guideTarget :
        THREE.MathUtils.lerp(guideMaterial.opacity, guideTarget, 0.18);
      guides.visible = guideMaterial.opacity > 0.01;
      const live = new Set();
      const dt = options.playing ? gasDt : 0;
      const bloom = preferences.bloom > 0;
      const suns = lastSuns = luminousBodies(bodies);
      for (const body of bodies) {
        live.add(body.id);
        let item = materials.get(body.id);
        // 종류가 바뀌거나(별 → 중성자별) 이름이 바뀌어 지도가 달라지면 새로 만든다
        if (item && (item.kind !== body.kind || item.surface && item.name !== body.name && TEXTURES[item.name] !== TEXTURES[body.name])) {
          removeObject(item);
          item = null;
        }
        if (!item) {
          item = makeObject(body);
          materials.set(body.id, item);
        }
        const selected = body.id === options.selected;
        // 은하는 별 입자(particles.js)가 모습이다. 가운데 천체는 자리만 잡고 그리지 않는다
        item.mesh.visible = !body.halo;
        item.diffuse = Boolean(body.halo);
        worldPosition(item.mesh.position, body.position);
        const distance = item.mesh.position.distanceTo(camera.position);
        const pixels = camera === orthographic ? orthographic.top * 2 / camera.zoom : distance * 0.81;
        // 멀리서는 화면 몇 px 이상으로 키워 보이게 하고, 가까이 가면 실제 비율(진짜 반지름)로 그린다
        // 실제 크기: 멀어지면 화면에서 몇 픽셀의 점으로만 남고(찾기용 최소 크기), 가까워지면 실제 반지름대로 커진다
        const floor = body.particle ? 1.6 : Math.max(1.5, (MIN_PIXELS[body.kind] ?? 2.5) * options.modelScale);
        const radius = Math.max(pixels * floor / height, body.radius);
        item.mesh.scale.setScalar(radius);
        if (item.shaded) {
          const u = item.mesh.material.uniforms;
          const stellar = body.stellar;
          if (stellar?.temperature) u.tint.value.setRGB(...blackbodyColor(stellar.temperature));
          else u.tint.value.set(body.color);
          const look = stellar?.stageKey ? surfaceLook({ stage: { key: stellar.stageKey }, temperature: stellar.temperature,
            radius: stellar.radius ?? 1, mass: body.mass }) : null;
          u.time.value = preferences.reduceMotion ? 0 : surfaceTime;
          // 쌀알무늬는 촘촘하고 은은하게: 실제 태양 표면처럼 멀리서는 매끈해 보인다
          u.cells.value = (look?.cells ?? 9) * 1.7;
          u.contrast.value = (look?.contrast ?? 0.16) * 0.7;
          // 멀리서 점으로 보일 때는 눈부시게, 표면이 보일 만큼 다가가면 무늬가 날아가지 않게 낮춘다
          u.boost.value = bloom ? 1.9 - 0.55 * THREE.MathUtils.smoothstep(radius / pixels * height, 8, 70) : 1.05;
          // 차가운 별은 어둡고 붉게 남긴다(밝히면 흰색으로 날아간다)
          if (body.stellar?.temperature < 4500) u.boost.value *= 0.75;
          u.spots.value = look?.spots ?? 0;
          u.flow.value = look?.flow ?? 0.05;
          u.limbStrength.value = look?.limb ?? 0.6;
          u.pulse.value = look?.pulse ?? 0;
          u.pulseRate.value = look?.pulseRate ?? 0;
          u.whiten.value = THREE.MathUtils.clamp(((stellar?.temperature ?? 5772) - 3200) / 9000, 0.02, 0.35);
        } else if (item.surface || body.particle) item.mesh.material.color.set(body.color);
        const pixelRadius = radius / pixels * height;
        if (item.surface) {
          item.mesh.geometry = pixelRadius > 70 ? starSphere : texturedSphere;
          if (!preferences.reduceMotion) item.mesh.rotation.y += dt * 0.12; // 일시정지 중에는 자전하지 않는다
        }
        // 처음부터 고리가 있던 행성(born < 0)은 자전축을 고리면에 수직으로 세운다(구름 띠와 고리가 나란하게).
        // 로슈 붕괴로 나중에 생긴 고리는 자전축을 바꾸지 않는다
        if (body.ring?.born < 0) {
          const [x, y, z] = body.ring.normal;
          item.mesh.rotation.order = "ZXY";
          item.mesh.rotation.x = Math.asin(THREE.MathUtils.clamp(z / (Math.hypot(x, y, z) || 1), -1, 1));
          item.mesh.rotation.z = Math.atan2(-x, y);
        }
        let heat = impacts.heatOf(body.id);
        if (item.impact) {
          const u = item.impact;
          // 로슈 한계 안: 주천체 쪽으로 길쭉해지고 그쪽부터 갈라져 달아오른다
          const stress = body.tidalStress ?? 0;
          const tidalPrimary = stress > 0 ? bodies.find(other => other.id === body.tidalPrimary) : null;
          if (tidalPrimary) {
            impactDir.fromArray(tidalPrimary.position).sub(tmpA.fromArray(body.position)).normalize();
            u.impactStretchDir.value.copy(impactDir).applyQuaternion(tmpTurn.copy(item.mesh.quaternion).invert()).normalize();
            u.impactStretch.value = stress * stress * 0.55;
            if (!body.gasTransfer && (!heat || heat.value < stress * 0.6)) heat = { value: stress * 0.6, direction: impactDir.clone() };
          } else u.impactStretch.value = 0;
          u.impactScar.value = Math.max(body.scar ?? 0, body.gasTransfer ? 0 : stress * 0.5);
          u.impactHeat.value = heat?.value ?? 0;
          u.impactTime.value = surfaceTime;
          // 가스 행성은 균열 대신 대기 흔적(반점·소용돌이·색 섞임)과 부풀어 오름
          const gas = isGasGiant(body);
          u.impactGas.value = gas ? 1 : 0;
          u.impactAge.value = body.scarAt != null && options.time != null ? Math.max(0, options.time - body.scarAt) : 1e3;
          if (body.scarColor) u.impactColor.value.set(body.scarColor);
          u.impactSize.value = body.scarSize ?? 0;
          // 충돌 열이 남은 동안 부풀었다가 출렁이며 돌아온다
          const puffHeat = gas ? (impacts.heatOf(body.id)?.value ?? 0) : 0;
          u.impactPuff.value = puffHeat * (0.05 + 0.03 * Math.sin(surfaceTime * 7)) * Math.min(1, (body.scarSize ?? 0) * 6 + 0.3);
          // 충돌 방향(월드)을 자전한 행성의 물체 좌표로
          const direction = heat?.direction ?? (body.scarDirection ? impactDir.fromArray(body.scarDirection) : null);
          if (direction) u.impactDir.value.copy(direction).applyQuaternion(tmpTurn.copy(item.mesh.quaternion).invert()).normalize();
        }
        // 가스 행성의 로슈 엽 넘침: L1에서 주천체로 흐르는 가스 줄기와 강착 원반
        if ((body.gasTransfer > 0 || item.gasFx) && !preferences.reduceMotion) {
          const donorOf = bodies.find(other => other.id === body.tidalPrimary);
          const accretor = donorOf && materials.get(donorOf.id);
          if (!item.gasFx && body.gasTransfer > 0) {
            item.gasFx = createGasStream(body.color, preferences.quality);
            scene.add(item.gasFx.group);
          }
          if (item.gasFx && accretor?.mesh.visible) {
            gasVelocity.fromArray(body.velocity).sub(tmpA.fromArray(donorOf.velocity));
            const level = item.gasFx.update({ satellitePosition: item.mesh.position, satelliteRadius: item.mesh.scale.x,
              primaryPosition: accretor.mesh.position, primaryRadius: accretor.mesh.scale.x, velocity: gasVelocity,
              intensity: body.gasTransfer ?? 0, height, dt: options.playing ? gasDt : 0 });
            if (!body.gasTransfer && level < 0.01) {
              item.gasFx.dispose();
              item.gasFx = null;
            }
          } else if (item.gasFx && !body.gasTransfer) {
            item.gasFx.dispose();
            item.gasFx = null;
          }
        }
        // 로슈 붕괴로 생긴 고리
        const ringKey = body.ring ? `${body.ring.born}:${body.ring.inner}:${body.ring.outer}` : null;
        if (item.ringFx && item.ringFx.key !== ringKey) {
          item.ringFx.dispose();
          item.ringFx = null;
        }
        if (body.ring && !item.ringFx) {
          item.ringFx = createRing(body.ring, preferences.quality);
          scene.add(item.ringFx.group);
        }
        if (item.ringFx) {
          item.ringFx.group.visible = true;
          item.ringFx.update(body, item.mesh, options.time ?? 0, height);
        }
        if (item.surface) {
          const lights = lightsOn(body, suns);
          item.climate = easeClimate(item.climate, body.thermal, preferences.reduceMotion ? 10 : gasDt);
          const lit = lights[0].distance ? lights[0] : null;
          item.ringFx?.light(lit?.direction);
          updateSurface(item.surface, body, { texture: item.texture, night: item.night, cloud: item.cloud, lights,
            pixels: pixelRadius, time: surfaceTime, ring: item.ringFx, climate: item.climate });
          if (item.surface.surfAir.value > 0.05 && pixelRadius > 7) {
            if (!item.air) scene.add((item.air = createAirShell(starSphere)).mesh);
            item.air.mesh.visible = true;
            item.air.update(item.mesh, [item.surface.surfAirColor.value, item.surface.surfAir.value], lights[0].direction);
          } else if (item.air) item.air.mesh.visible = false;
          if (item.visual) {
            item.visual.group.visible = true;
            item.visual.update({ mesh: item.mesh, camera, body, sun: lit, perPixel: pixels / height, dt, reduceMotion: preferences.reduceMotion });
          }
        } else if (item.visual) {
          item.visual.group.visible = true;
          item.visual.update({ mesh: item.mesh, camera, time: surfaceTime, dt, reduceMotion: preferences.reduceMotion, pixels: pixelRadius,
            scene: bloom && camera === perspective ? postEffects().backdrop : null });
        }
        if (item.shaded) {
          if (body.stellar?.initialMass >= 8) novae.warm();
          // 코로나는 별이 원반으로 보일 때만 그린다
          const show = pixelRadius > 9 && !body.stellar?.remnant;
          if (show && !item.corona) scene.add((item.corona = createCorona()).mesh);
          if (item.corona) {
            item.corona.mesh.position.copy(item.mesh.position);
            item.corona.update({ strength: show ? 0.9 * THREE.MathUtils.smoothstep(pixelRadius, 9, 24) : 0,
              flare: show && !preferences.reduceMotion ? 0.7 : 0, color: item.mesh.material.uniforms.tint.value, radius }, surfaceTime, camera);
          }
        }
        item.halo.position.copy(item.mesh.position);
        item.halo.scale.setScalar(radius * (body.kind === "star" ? 7.5 : 3.4));
        // 가까이 가면 코로나와 블룸이 빛을 대신하므로 둥근 후광은 옅어진다
        const nearFade = 1 - 0.8 * THREE.MathUtils.smoothstep(pixelRadius, 12, 90);
        item.halo.visible = (body.kind === "star" && !body.particle) || (selected && !item.visual && !body.halo && pixelRadius < 12);
        item.halo.material.opacity = body.kind === "star" ? Math.min(1, preferences.bloom / 155 + 0.05) * nearFade : 0.55;
        if (item.shaded) item.halo.material.color.copy(item.mesh.material.uniforms.tint.value);
        else if (heat && heat.value > 0.03) {
          // 녹은 천체는 붉은 열기로 빛난다
          item.halo.visible = true;
          item.halo.material.color.set(0xff6a28);
          item.halo.material.opacity = Math.min(0.9, heat.value * 1.1);
          item.halo.scale.setScalar(radius * (2.6 + heat.value * 2));
        } else if (!body.kind.startsWith("star")) item.halo.material.color.set(body.color);
        // DOM은 바뀔 때만 건드린다(매 프레임 모든 라벨을 다시 쓰면 스타일 재계산이 쌓인다)
        if (item.labelText !== body.name) item.label.textContent = item.labelText = body.name;
        if (item.labelSelected !== selected) item.label.classList.toggle("is-selected", item.labelSelected = selected);
        marker.copy(item.mesh.position).project(camera);
        item.label.hidden = !options.labels || ((bodies.length > 64 || body.particle) && !selected) ||
          Math.abs(marker.x) > 1 || Math.abs(marker.y) > 1 || marker.z > 1 || marker.z < -1;
        if (item.label.hidden) releaseLabel(body.id);
        if (!item.label.hidden) {
          const distance = item.mesh.position.distanceTo(camera.position);
          let offset = Math.min(height * 0.25, radius * (body.kind === "blackHole" ? 2.6 : 1) * height / (distance * 0.8));
          if (body.halo) offset = Math.max(offset, 26);
          item.label.style.left = `${(marker.x + 1) * width / 2}px`;
          item.label.style.top = `${(1 - marker.y) * height / 2 - offset - 5}px`;
        }

        const path = paths.get(body.id);
        item.trail.visible = options.trails && (!body.particle || selected) && Boolean(path?.count);
        item.trail.material.opacity = selected ? 0.9 : 0.52;
        if (item.trail.visible && (item.lastTrail !== path || item.version !== path.version)) {
          const attribute = item.trail.geometry.attributes.position;
          const colors = item.trail.geometry.attributes.color;
          // 궤적 정점 샘플링 간격을 높여(super-low 3배, low 2배) 선 정점 업로드 부하를 줄인다.
          const stride = isSuperLowQuality() ? 3 : (isLowQuality() ? 2 : 1);
          trailColor.set(body.color);
          let size = 0;
          for (let i = 0; i < path.count; i += stride) {
            const slot = (path.head - path.count + i + 512) % 512;
            const offset = slot * 3;
            const fade = (i + 1) / path.count;
            colors.array.set([trailColor.r, trailColor.g, trailColor.b, fade * fade], size * 4);
            const index = size++ * 3;
            attribute.array[index] = path.points[offset] - origin.x;
            attribute.array[index + 1] = path.points[offset + 1] - origin.y;
            attribute.array[index + 2] = path.points[offset + 2] - origin.z;
          }
          attribute.needsUpdate = true;
          colors.needsUpdate = true;
          item.trail.geometry.setDrawRange(0, size);
          item.lastTrail = path;
          item.version = path.version;
        }
      }
      novae.update(camera, dt, preferences.reduceMotion);
      for (const [id, item] of materials) {
        if (!novae.hides(id)) continue;
        item.mesh.visible = item.halo.visible = false;
        if (item.visual) item.visual.group.visible = false;
      }
      // 충돌 연출: 합쳐지기 전 두 천체를 잠시 붙잡아 움직이고, 합쳐진 천체는 그동안 숨긴다
      const theaterNow = performance.now();
      theater.update(options.playing ? Math.min(0.1, (theaterNow - lastTheaterFrame) / 1000) : 0, materials);
      lastTheaterFrame = theaterNow;
      // 연출이 천체를 옮기고 늘이는 동안에는 제자리에 남는 대기와 코로나를 감춘다
      for (const [id, item] of materials) {
        if (!theater.holds(id) && !theater.active(id)) continue;
        if (item.air) item.air.mesh.visible = false;
        if (item.corona) item.corona.mesh.visible = false;
      }
      for (const [id, item] of materials) {
        if (live.has(id)) continue;
        if (theater.holds(id)) {
          item.label.hidden = true;
          releaseLabel(id);
          item.trail.visible = false;
          continue;
        }
        item.mesh.visible = item.halo.visible = false;
        if (item.air) item.air.mesh.visible = false;
        if (item.corona) item.corona.mesh.visible = false;
        if (item.ornament) item.ornament.visible = false;
        if (item.ringFx) item.ringFx.group.visible = false;
        if (item.gasFx) item.gasFx.group.visible = false;
        item.label.hidden = true;
        releaseLabel(id);
        item.trail.visible = options.trails;
        item.trail.material.opacity *= preferences.reduceMotion ? 0 : 0.85;
        if (item.trail.material.opacity < 0.01) {
          removeObject(item);
          materials.delete(id);
        }
      }
      for (let i = flashes.length - 1; i >= 0; i--) {
        const flash = flashes[i];
        const fraction = Math.min(1, (performance.now() - flash.start) / 450);
        if (performance.now() - flash.start >= 1100) {
          removeFlash(flash);
          flashes.splice(i, 1);
        } else {
          flash.sprite.scale.setScalar(flash.size * (2 + 7 * fraction));
          flash.sprite.material.opacity = 0.8 * (1 - fraction) ** 2;
          flash.ring.quaternion.copy(camera.quaternion);
          flash.ring.scale.setScalar(flash.size * (0.5 + 6 * fraction));
          flash.ring.material.opacity = 0.65 * (1 - fraction);
          const spread = (performance.now() - flash.start) / 1100;
          flash.debris.scale.setScalar(flash.size * (1 + 14 * Math.sqrt(Math.min(spread, 1))));
          flash.debris.material.opacity = 0.9 * Math.max(0, 1 - spread);
        }
      }
      particles.update(bodies, options.time ?? 0, { origin, height: height * ratio, dt: gasDt, calm: preferences.reduceMotion,
        hides: id => theater.holds(id) || theater.active(id) });
      const frameNow = performance.now();
      const shake = impacts.update(camera, height, id => {
        if (theater.active(id)) return theater.locate(id, materials);
        const item = materials.get(id);
        return item?.mesh.visible ? { position: item.mesh.position, radius: item.mesh.scale.x } : null;
      }, Math.min(0.1, (frameNow - lastImpactFrame) / 1000));
      lastImpactFrame = frameNow;
      fitNear();
      updateGuide();
      // 줌이 바뀌어도 고스트·화살표가 화면 크기를 유지하도록 매 프레임 다시 맞춘다
      if (lastPreview) this.preview(...lastPreview);
      // 화면 흔들림: 이번 프레임만 카메라를 살짝 옮겨 그리고 되돌린다
      if (shake && !preferences.reduceMotion) {
        const amount = shake * camera.position.distanceTo(controls.target) * 0.012;
        shakeOffset.set(Math.sin(frameNow * 0.091) + Math.sin(frameNow * 0.23), Math.sin(frameNow * 0.077 + 1) + Math.sin(frameNow * 0.19), 0)
          .multiplyScalar(amount * 0.5).applyQuaternion(camera.quaternion);
        camera.position.add(shakeOffset);
        present();
        camera.position.sub(shakeOffset);
      } else present();
    },
    guide(state) { guideState = state; },
    hover(state) { hoverState = state; },
    dispose() {
      disposed = true;
      hoverRing.remove();
      rocheLabel.remove();
      lagrangeLabels.forEach(label => label.remove());
      lagrangeGeometry.dispose();
      guideLines.forEach(item => item.label.remove());
      for (const texture of textures.values()) texture.dispose();
      texturedSphere.dispose();
      debrisGeometry.dispose();
      orbit.dispose();
      map.dispose();
      flashes.splice(0).forEach(removeFlash);
      impacts.dispose();
      novae.dispose();
      particles.dispose();
      theater.dispose();
      post?.dispose();
      sky.dispose();
      for (const item of materials.values()) removeObject(item);
      scene.traverse(object => {
        if (object.geometry && object.geometry !== sphere && object.geometry !== particleSphere && object.geometry !== texturedSphere && object.geometry !== starSphere) object.geometry.dispose();
        object.material?.dispose();
      });
      sphere.dispose();
      starSphere.dispose();
      particleSphere.dispose();
      haloTexture.dispose();
      shockGeometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      renderer.forceContextLoss();
    },
  };
}
