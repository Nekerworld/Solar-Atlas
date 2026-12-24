import {
  AdditiveBlending, BackSide, BufferGeometry, Color, Float32BufferAttribute, Mesh, PerspectiveCamera, Points, Scene,
  ShaderMaterial, SphereGeometry, Vector3,
} from "three";
import { OrbitControls } from "three-stdlib";
import { equatorialPosition } from "../data/universeCatalog";
import {
  CMB_RADIUS_MPC, cosmicClusters, cosmicGalaxies, cosmicStructures, formatCosmicDistance, OBSERVABLE_RADIUS_MPC,
} from "../data/cosmicCatalog";
import { GALACTIC_NORTH } from "./milkyWay";
import { isLowQuality, isSuperLowQuality, renderPixelRatio } from "../data/preferences";
import { seededRandom } from "./deepFieldSky";
import { createStellarCaption, setStellarCaption } from "./stellarCaption";
import { zoomDistance, zoomPosition } from "./zoomScale";

// 관측 가능한 우주 단계: 국부 은하군(약 1.4 Mpc) 너머. 태양계 → 은하처럼 따로 들어가는 줌 단계다.
// 단위는 Mpc(성간우주 장면은 pc). 같은 적도 좌표축과 은하 북극을 위쪽으로 써서, 들어오고 나갈 때 화면 방향이 이어진다.
// 이름 있는 은하·은하단·초은하단은 실제 방향·거리(대략값)에, 거대 구조(필라멘트·공동)는 통계적 표현(절차 생성)이다.

export const COSMIC_MIN_MPC = 1.6;
export const COSMIC_MAX_MPC = 45000;
export const COSMIC_ENTRY_MPC = 2.2;
/** 실제 천체 목록만 두는 안쪽 반지름: 절차 생성한 거대 구조를 여기에 두지 않는다(가까운 실제 은하와 엇갈리지 않게) */
const WEB_INNER_MPC = 25;
const WEB_OUTER_MPC = 420;
const WEB_NODES = 2600;
const GLOW_COUNT = 36000;

const position = (ra, dec, distance) => new Vector3(...equatorialPosition(ra, dec, distance));

/** 절차 생성한 우주 거대 구조: 노드(은하단) 둘레의 뭉침 + 가까운 노드끼리 잇는 필라멘트 + 먼 곳의 고른 빛 */
export function buildCosmicWeb(seed = 1300) {
  const random = seededRandom(seed);
  // 저사양 품질에 맞춰 우주 거대구조 노드·필라멘트·배경 광원 입자 수를 단계적으로 축소한다.
  const densityScale = isSuperLowQuality() ? 0.3 : isLowQuality() ? 0.6 : 1;
  const webNodes = Math.round(WEB_NODES * (isSuperLowQuality() ? 0.5 : isLowQuality() ? 0.75 : 1));
  const glowCount = Math.round(GLOW_COUNT * densityScale);
  const gaussian = () => {
    const u = Math.max(1e-9, random());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const unit = () => {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    return [r * Math.cos(angle), r * Math.sin(angle), z];
  };
  // 부피에 고르게: 반지름 ∝ (균등 난수)^(1/3)
  const nodes = [];
  const inner3 = WEB_INNER_MPC ** 3;
  const outer3 = WEB_OUTER_MPC ** 3;
  for (let i = 0; i < webNodes; i++) {
    const radius = Math.cbrt(inner3 + random() * (outer3 - inner3));
    const [x, y, z] = unit();
    nodes.push([x * radius, y * radius, z * radius, 0.4 + random() ** 2 * 1.6]);
  }
  const positions = [];
  const weights = [];
  const push = (x, y, z, weight) => { positions.push(x, y, z); weights.push(weight); };
  for (const [x, y, z, mass] of nodes) {
    const count = Math.round(6 + mass * 14);
    const spread = 2.5 + mass * 3;
    for (let k = 0; k < count; k++) push(x + gaussian() * spread, y + gaussian() * spread, z + gaussian() * spread, 1.5);
  }
  // 필라멘트: 각 노드에서 가까운 노드 두셋으로 (너무 먼 쌍은 잇지 않는다)
  const linkLimit = 70 ** 2;
  for (let i = 0; i < nodes.length; i++) {
    const [ax, ay, az] = nodes[i];
    const near = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const [bx, by, bz] = nodes[j];
      const d = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2;
      if (d < linkLimit) near.push([d, j]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, j] of near.slice(0, 3)) {
      if (j < i && near.length > 1) continue; // 같은 쌍을 두 번 잇지 않는다
      const [bx, by, bz] = nodes[j];
      const steps = Math.max(4, Math.round(Math.sqrt(d) / 3));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const wobble = 1.2 + Math.sin(t * Math.PI) * 1.8;
        push(ax + (bx - ax) * t + gaussian() * wobble, ay + (by - ay) * t + gaussian() * wobble, az + (bz - az) * t + gaussian() * wobble, 1.1);
      }
    }
  }
  // 먼 우주: 부피에 고른 희미한 빛(관측 가능한 우주 경계까지)
  const glowInner3 = WEB_OUTER_MPC ** 3;
  const glowOuter3 = (OBSERVABLE_RADIUS_MPC * 0.97) ** 3;
  for (let i = 0; i < glowCount; i++) {
    const radius = Math.cbrt(glowInner3 + random() * (glowOuter3 - glowInner3));
    const [x, y, z] = unit();
    push(x * radius, y * radius, z * radius, 0.28);
  }
  return { positions, weights, nodeCount: nodes.length };
}

const pointVertex = `
  attribute float weight; attribute vec3 tint;
  uniform float pixelRatio; uniform float scale; uniform float viewDistance;
  varying float vAlpha; varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = max(1e-4, -mv.z);
    vTint = tint;
    // 보는 거리(카메라–중심)에 견준 상대 거리: 가까운 구조는 크고 밝게, 먼 구조는 작고 옅게(점이 사라지지 않도록 하한)
    float rel = viewDistance / d;
    float size = clamp(scale * weight * pow(rel, 0.6), 1.0, 9.0);
    vAlpha = clamp(0.18 + 0.55 * rel, 0.12, 0.95) * weight;
    gl_PointSize = size * pixelRatio;
    gl_Position = projectionMatrix * mv;
  }`;
const pointFragment = `
  uniform float opacity;
  varying float vAlpha; varying vec3 vTint;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.0, length(p)) * vAlpha * opacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vTint * a, a);
  }`;

function makePoints(positions, weights, tints, scale) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("weight", new Float32BufferAttribute(weights, 1));
  geometry.setAttribute("tint", new Float32BufferAttribute(tints, 3));
  const material = new ShaderMaterial({
    uniforms: { pixelRatio: { value: renderPixelRatio(2) }, scale: { value: scale }, viewDistance: { value: 1 }, opacity: { value: 1 } },
    vertexShader: pointVertex, fragmentShader: pointFragment,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/** 우주 마이크로파 배경: 관측 가능한 우주 경계의 구면. 온도 요동을 흉내 낸 얼룩(통계적 표현) */
function makeCmbSphere() {
  const material = new ShaderMaterial({
    uniforms: { opacity: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float opacity; varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        float n = noise(vDir * 6.0) * 0.5 + noise(vDir * 14.0) * 0.3 + noise(vDir * 33.0) * 0.2;
        vec3 cold = vec3(0.10, 0.22, 0.55); vec3 mid = vec3(0.55, 0.42, 0.30); vec3 warm = vec3(0.85, 0.45, 0.18);
        vec3 c = n < 0.5 ? mix(cold, mid, n * 2.0) : mix(mid, warm, (n - 0.5) * 2.0);
        gl_FragColor = vec4(c * opacity, opacity * 0.85);
      }`,
    transparent: true, depthWrite: false, side: BackSide,
  });
  // 초저사양에서는 CMB 배경 구 세그먼트를 32×16으로 낮춰 버텍스 수를 1/4로 줄인다.
  const wSeg = isSuperLowQuality() ? 32 : 64;
  const hSeg = isSuperLowQuality() ? 16 : 32;
  const mesh = new Mesh(new SphereGeometry(CMB_RADIUS_MPC, wSeg, hSeg), material);
  mesh.frustumCulled = false;
  return mesh;
}

const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// 거리 d(Mpc)의 천체 이름표가 보이는 카메라 거리 범위: 너무 가까우면(지나쳐 화면 밖) 숨고, 너무 멀면 원점 근처에 몰려 숨는다
const labelWindow = (entry) => entry.kind === "edge"
  ? [3500, Infinity]
  : entry.kind === "galaxy" && entry.distance < 1 ? [0, 25]
    : [Math.max(0, entry.distance * 0.08), entry.distance * (entry.kind === "galaxy" ? 18 : 30)];

export class CosmicLayer {
  scene = new Scene();
  camera = new PerspectiveCamera(50, 1, 0.001, 200000);
  entries = [];
  labels = [];
  level = "universe";

  constructor(canvas, labelHost) {
    this.camera.up.copy(GALACTIC_NORTH); // OrbitControls는 만들 때의 위쪽을 회전축으로 쓴다
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.minDistance = COSMIC_MIN_MPC;
    this.controls.maxDistance = COSMIC_MAX_MPC;
    this.controls.enabled = false;
    this.labelHost = labelHost;
    this.build();
  }

  build() {
    const milkyWay = { id: "cosmic:milky-way", name: "우리은하", kind: "galaxy", type: "spiral", distance: 0, point: new Vector3(), note: "우리가 사는 은하" };
    const edge = { id: "cosmic:edge", name: "관측 가능한 우주의 경계", kind: "edge", distance: OBSERVABLE_RADIUS_MPC,
      point: position(266.4, -28.9, OBSERVABLE_RADIUS_MPC * 0.995), note: "빛이 우리에게 닿을 수 있는 가장 먼 곳 · 우주 마이크로파 배경 바로 바깥" };
    const objects = [...cosmicGalaxies, ...cosmicClusters, ...cosmicStructures]
      .map(entry => ({ ...entry, point: position(entry.ra, entry.dec, entry.distance) }));
    this.entries = [milkyWay, ...objects, edge];

    // 이름 있는 은하·은하단: 밝은 점(은하는 모양별 색, 은하단은 크게)
    const named = [milkyWay, ...objects.filter(entry => entry.kind === "galaxy" || entry.kind === "cluster")];
    const colors = { spiral: [0.75, 0.85, 1], elliptical: [1, 0.85, 0.66], irregular: [0.8, 0.9, 1], ring: [0.95, 0.85, 1] };
    this.namedPoints = makePoints(
      named.flatMap(entry => entry.point.toArray()),
      named.map(entry => (entry.kind === "cluster" ? 2.6 : entry.id === "cosmic:milky-way" ? 2.2 : 1.6)),
      named.flatMap(entry => (entry.kind === "cluster" ? [1, 0.92, 0.8] : colors[entry.type] ?? [1, 1, 1])),
      3.2,
    );
    this.namedPoints.renderOrder = 2;

    const web = buildCosmicWeb();
    const tints = [];
    const tint = new Color();
    for (let i = 0; i < web.weights.length; i++) {
      tint.setHSL(0.6 - (i % 7) * 0.025, 0.35, 0.72);
      tints.push(tint.r, tint.g, tint.b);
    }
    this.webPoints = makePoints(web.positions, web.weights, tints, 2.2);
    this.cmb = makeCmbSphere();
    this.scene.add(this.cmb, this.webPoints, this.namedPoints);

    for (const entry of this.entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `nearby-marker cosmic-marker cosmic-${entry.kind}`;
      button.tabIndex = -1;
      const caption = createStellarCaption();
      button.append(caption);
      button.hidden = true;
      const detail = entry.distance > 0 ? `${formatCosmicDistance(entry.distance)}${entry.distance > 1000 ? " (공동거리)" : ""}` : "";
      setStellarCaption(button, caption, entry.name, [entry.name, detail, entry.note].filter(Boolean).join(" · "));
      this.labelHost.append(button);
      this.labels.push({ entry, button, opacity: 0, x: 0, y: 0 });
    }
  }

  enter(distance = COSMIC_ENTRY_MPC, fromCamera = null) {
    this.controls.target.set(0, 0, 0);
    const direction = fromCamera ? fromCamera.clone().normalize() : new Vector3(0.3, 0.5, 1).normalize();
    this.camera.position.copy(direction.multiplyScalar(Math.max(COSMIC_MIN_MPC, distance)));
    this.camera.lookAt(0, 0, 0);
    this.controls.enabled = true;
    this.controls.update();
  }

  leave() {
    this.controls.enabled = false;
    for (const label of this.labels) { label.button.hidden = true; label.opacity = 0; }
  }

  getDistance() { return this.controls.getDistance(); }

  setCameraDistance(distance) {
    const clamped = Math.min(COSMIC_MAX_MPC, Math.max(COSMIC_MIN_MPC, distance));
    this.camera.position.sub(this.controls.target).setLength(clamped).add(this.controls.target);
    this.controls.update();
    return clamped;
  }

  /** 버튼·슬라이더 줌: 로그 거리로 부드럽게 */
  setZoom(position01) {
    this.zoomDestination = zoomDistance(position01, COSMIC_MIN_MPC, COSMIC_MAX_MPC);
  }

  zoomPosition() { return zoomPosition(this.getDistance(), COSMIC_MIN_MPC, COSMIC_MAX_MPC); }

  scrollZoom(deltaY, sensitivity = 1) {
    this.zoomDestination = null;
    const delta = Math.max(-0.33, Math.min(0.33, deltaY * sensitivity * 0.0016));
    return this.setCameraDistance(this.getDistance() * Math.exp(delta));
  }

  update(delta, width, height, showLabels = true) {
    const step = Math.min(delta, 0.1);
    if (this.zoomDestination != null) {
      const distance = this.getDistance();
      const remaining = Math.log(this.zoomDestination / distance);
      const next = Math.abs(remaining) < 0.005 ? this.zoomDestination
        : distance * Math.exp(Math.max(-4.8 * step, Math.min(4.8 * step, remaining * (1 - Math.exp(-6 * step)))));
      if (next === this.zoomDestination) this.zoomDestination = null;
      this.setCameraDistance(next);
    }
    this.controls.update();
    const distance = this.getDistance();
    this.camera.aspect = width / Math.max(1, height);
    this.camera.near = Math.max(1e-4, distance / 2000);
    this.camera.far = Math.max(distance * 4, OBSERVABLE_RADIUS_MPC * 3) + distance;
    this.camera.updateProjectionMatrix();
    // 우주 마이크로파 배경: 거대 구조 너머(수천 Mpc)로 물러날 때 드러난다
    this.cmb.material.uniforms.opacity.value = 0.6 * smooth(distance, 1500, 9000);
    this.webPoints.material.uniforms.opacity.value = smooth(distance, 4, 40);
    // 런타임 해상도·품질 배율 전환에 맞춰 포인트 크기 uniform도 매 프레임 동기화한다.
    const pr = renderPixelRatio(2);
    this.webPoints.material.uniforms.pixelRatio.value = pr;
    this.namedPoints.material.uniforms.pixelRatio.value = pr;
    this.webPoints.material.uniforms.viewDistance.value = distance;
    this.namedPoints.material.uniforms.viewDistance.value = distance;
    this.updateLabels(width, height, distance, showLabels);
  }

  updateLabels(width, height, distance, showLabels) {
    const projected = new Vector3();
    const taken = [];
    // 가까운(작은) 것부터 자리를 잡되, 은하단·구조는 겹치면 은하보다 먼저 양보하지 않도록 거리순 정렬
    const order = [...this.labels].sort((a, b) => a.entry.distance - b.entry.distance);
    for (const label of order) {
      const { entry, button } = label;
      const [near, far] = labelWindow(entry);
      let wanted = showLabels && distance >= near && distance <= far;
      let x = 0;
      let y = 0;
      if (wanted) {
        projected.copy(entry.point).project(this.camera);
        wanted = projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
        x = (projected.x * 0.5 + 0.5) * width;
        y = (-projected.y * 0.5 + 0.5) * height;
      }
      if (wanted) {
        label.x = x;
        label.y = y;
        const box = { x, y, w: entry.name.length * 12 + 26, h: 20 };
        wanted = !taken.some(other => x < other.x + other.w && other.x < x + box.w && Math.abs(y - other.y) < box.h);
        if (wanted) taken.push(box);
      }
      label.opacity += ((wanted ? 1 : 0) - label.opacity) * 0.25;
      const visible = label.opacity > 0.02;
      button.hidden = !visible;
      if (!visible) continue;
      button.style.opacity = label.opacity.toFixed(3);
      button.style.transform = `translate(${Math.round(label.x)}px, ${Math.round(label.y)}px)`;
    }
  }

  dispose() {
    this.controls.dispose();
    for (const label of this.labels) label.button.remove();
    for (const object of [this.namedPoints, this.webPoints, this.cmb]) {
      object.geometry.dispose();
      object.material.dispose();
    }
  }
}
