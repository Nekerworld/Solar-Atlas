import { isLowQuality, isSuperLowQuality } from "../data/preferences";
import { trackDebugRenderer } from "../data/debugMetrics";
import { createCosmos } from "./genesisCosmos";
import { createDisk } from "./genesisDisk";
import { createRemnant } from "./genesisRemnant";
import { createFate } from "./genesisFate";
import { createGalaxy } from "./genesisGalaxy";
import { createFar } from "./genesisFar";
import { createSupernova } from "./genesisSupernova";
import { createNeutronMicro } from "./genesisNeutronMicro";
import { flushBakes, rebakeAll } from "./genesisBake";
import { warmScene } from "./genesisWarmup";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import { R_SUN_AU, blackbodyColor } from "../utils/stellarTrack";
import {
  NOISE_GLSL, createWind, createCloudMist, createHaze, createJets, createNursery, createPulsar, createReferenceRing, createShell, starFragment, starVertex, surfaceLook,
} from "./genesisEffects";
import { CUT_PLANES, createCutaway } from "./genesisCutaway";
import { createCorona, createHomunculus, createLensedHole, createNebulaDetail } from "./genesisStarFx";

// 보기별 반경 매핑. 행성계 보기는 실제 AU 축척(작은 별은 보이도록 최소 크기), 항성 보기는 로그 압축.
export function visualRadius(radiusSun, view) {
  if (view === "system") return Math.max(radiusSun * R_SUN_AU, 0.035 * Math.max(radiusSun, 1e-3) ** 0.3);
  return 0.4 * Math.max(radiusSun, 1e-5) ** 0.33;
}

const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 단계에 따른 주변 효과(행성상 성운, 초신성 잔해) 크기와 밝기
export function effectsFor(state, track, view) {
  const fx = { nebula: 0, nebulaSize: 0, remnant: 0, remnantSize: 0, remnantYears: 0, flash: 0, core: 1,
    nursery: null, jets: 0 };
  if (!track) return fx;
  const key = state.stage.key;
  const f = state.fraction;
  const system = view === "system";
  const birth = { cloudRadius: system ? 6 : 7, inner: system ? 0.12 : 0.62, outer: system ? 2.6 : 3.4, collapse: 1, envelope: 0, rings: 0, fade: 1 };
  if (key === "cloud") Object.assign(birth, { collapse: f });
  else if (key === "protostar") Object.assign(birth, { envelope: smooth(0, 0.3, f) * (1 - 0.7 * f) }); // 먼지 껍질도 서서히 짙어진다
  else if (key === "preMain") Object.assign(birth, { envelope: 0.3 * (1 - f), rings: smooth(0.1, 0.9, f) });
  else if (key === "main") Object.assign(birth, { rings: 1, fade: 1 - smooth(0, 0.05, f) });
  if (["cloud", "protostar", "preMain"].includes(key) || (key === "main" && birth.fade > 0.01)) fx.nursery = birth;
  if (key === "cloud") fx.core = smooth(0.35, 1, f);
  if (key === "protostar") fx.jets = smooth(0.15, 0.5, f) * (1 - 0.4 * f);
  // 원시별: 붕괴한 중심핵의 빛 속에서 구체가 작게 생겨나 자란다(뿅 나타나지 않게)
  if (key === "protostar") fx.emerge = smooth(0, 1, f);
  if (key === "preMain") fx.jets = 0.6 * (1 - smooth(0, 0.5, f));
  const peak = track.stages.filter(s => !["cloud", "protostar"].includes(s.key) && !s.explosion)
    .reduce((m, s) => Math.max(m, s.endState.r), 0);
  const progenitor = view === "system" ? 2.2 : visualRadius(peak, "star");
  if (key === "planetaryNebula") {
    fx.nebula = smooth(0, 0.15, state.fraction) * (1 - 0.35 * state.fraction);
    fx.nebulaSize = progenitor * (1.1 + 1.6 * state.fraction);
    fx.nebulaEnd = progenitor * 2.7; // 이 단계가 끝날 때의 성운 크기(카메라를 미리 여기에 맞춰 둔다)
  }
  if (key === "whiteDwarf" || key === "heliumWhiteDwarf") {
    const years = state.age - state.stage.start;
    const fade = 1 - smooth(0, 6e4, years);
    if (fade > 0 && track.stages.some(s => s.key === "planetaryNebula")) {
      fx.nebula = 0.65 * fade;
      fx.nebulaSize = progenitor * (2.7 + years / 6e4);
    }
  }
  if (key === "supernova") {
    fx.flash = f < 0.06 ? smooth(0, 0.06, f) : Math.exp(-(f - 0.06) * 3.2);
    fx.core = 1 - smooth(0, 0.05, f);
    fx.remnant = smooth(0.02, 0.25, f);
    fx.remnantSize = progenitor * (1 + 0.2 * f);
    fx.progenitor = progenitor;
  }
  if (key === "neutronStar" || key === "blackHole") {
    const years = state.age - state.stage.start;
    // 초신성 잔해가 퍼지는 시간: 중성자별(블랙홀) 장 첫 대사 동안(장 길이 ≈ 별 일생의 30%, 첫 대사 ≈ 그 3분의 1).
    // 처음엔 빠르게, 갈수록 느리게 퍼지다가(지수 0.6) 마지막 4분의 1에서 흐려진다
    // 블랙홀 장은 첫 대사가 중성자가 무너지는 미시 장면이라, 잔해는 그다음(블랙홀이 처음 보일 때)부터 퍼진다
    const span = Math.max(3e4, 0.1 * state.stage.start);
    const delay = key === "blackHole" ? 0.085 * state.stage.start : 0;
    const g = Math.min(1, Math.max(0, years - delay) / span) ** 0.6;
    fx.remnant = 1 - smooth(0.75, 1, g);
    fx.remnantSize = progenitor * (1.2 + 2.4 * g);
    fx.remnantYears = years;
  }
  return fx;
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Genesis glow canvas unavailable");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(0.26, "#ffffffaa");
  gradient.addColorStop(0.45, "#ffffff36");
  gradient.addColorStop(0.73, "#ffffff0f");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

// 로슈 엽 모양: 공전 좌표계 퍼텐셜 Φ = −1/r₁ − q/r₂ − ½(1+q)[(x−x_cm)² + y²] (a = 1, 주는 별 질량 1, q = 받는/주는).
// L1의 Φ와 같은 등퍼텐셜면까지의 거리를 앞(L1)·뒤·궤도면 옆·극 방향으로 구해, 에글턴 부피 반지름 r_L로 나눈 비를 돌려준다
const lobeCache = new Map();
function rocheShape(q) {
  const key = Math.round(q * 100);
  if (lobeCache.has(key)) return lobeCache.get(key);
  const xcm = q / (1 + q);
  const phi = (x, y, z) => -1 / Math.hypot(x, y, z) - q / Math.hypot(x - 1, y, z) - 0.5 * (1 + q) * ((x - xcm) ** 2 + y * y);
  let lo = 0.01, hi = 0.99;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (1 / (m * m) - q / (1 - m) ** 2 - (1 + q) * (m - xcm) > 0) lo = m; else hi = m; }
  const xL = lo, pL = phi(xL, 0, 0);
  const reach = (ux, uy, uz) => { let a = 0.01, b = xL; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (phi(ux * m, uy * m, uz * m) < pL) a = m; else b = m; } return a; };
  const qi = 1 / q, q23 = qi ** (2 / 3);
  const rL = 0.49 * q23 / (0.6 * q23 + Math.log(1 + qi ** (1 / 3)));
  const out = { xL, rL, front: xL / rL, back: reach(-1, 0, 0) / rL, side: reach(0, 1, 0) / rL, pole: reach(0, 0, 1) / rL };
  lobeCache.set(key, out);
  return out;
}

function createStar(geometry, glowTexture) {
  const uniforms = {
    tint: { value: new THREE.Color() }, time: { value: 0 }, cells: { value: 8 }, contrast: { value: 0.15 },
    spots: { value: 0 }, flow: { value: 0.05 }, limbStrength: { value: 0.6 }, whiten: { value: 0.25 }, pulse: { value: 0 }, pulseRate: { value: 0 },
    lobeDir: { value: new THREE.Vector3(1, 0, 0) }, lobeLen: { value: 0 }, lobeShape: { value: new THREE.Vector4(1, 1, 1, 1) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: starVertex, fragmentShader: starFragment, clipping: true, side: THREE.FrontSide });
  const mesh = new THREE.Mesh(geometry, material);
  const haze = createHaze(geometry);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  const pulsar = createPulsar();
  const wind = createWind();
  const hole = createLensedHole();
  const corona = createCorona();
  const coronaColor = new THREE.Color();
  const group = new THREE.Group();
  group.add(mesh, haze, glow, corona.mesh, wind.mesh, pulsar.group, hole.group);
  return {
    group, mesh, haze, glow, material, pulsar, wind, corona,
    update(state, view, bloom, time, camera) {
      const key = state.stage.key;
      const dark = key === "blackHole";
      let radius = visualRadius(state.radius, view);
      const look = surfaceLook(state);
      const [r, g, b] = blackbodyColor(state.temperature || 3000);
      // 차가운 별(적색거성·초거성)은 흑체색 그대로면 화면에서 연한 살구색으로 바래 보인다 → 표면색만 진하게 해 붉게 보이게 한다
      const deep = 1 + 1.2 * THREE.MathUtils.clamp((5200 - (state.temperature || 3000)) / 2000, 0, 1);
      // 청색왜성: 7,000 K대는 흰빛에 가까워 이름과 달리 푸른 기가 안 보인다 → 뜨거워질수록 푸른 기를 조금 살린다
      const cool = key === "blueDwarf" ? 1 + 2.4 * THREE.MathUtils.clamp(((state.temperature || 3000) - 5600) / 1900, 0, 1) : deep;
      uniforms.tint.value.setRGB(r ** cool, g ** (key === "blueDwarf" ? 1 + (cool - 1) * 0.6 : deep), b ** deep);
      uniforms.time.value = time;
      uniforms.cells.value = look.cells;
      uniforms.contrast.value = look.contrast;
      uniforms.spots.value = look.spots;
      uniforms.flow.value = look.flow;
      uniforms.limbStrength.value = look.limb;
      uniforms.whiten.value = THREE.MathUtils.clamp((state.temperature - 3200) / 9000, 0.02, 0.35);
      uniforms.pulse.value = look.pulse;
      uniforms.pulseRate.value = look.pulseRate;
      uniforms.lobeLen.value = 0; // 쌍성 질량 이동 단계에서만 다시 켠다
      const collapsing = key === "cloud" || key === "supernova";
      mesh.visible = !dark && !collapsing;
      mesh.scale.setScalar(radius);
      haze.visible = look.haze > 0 && !dark && !collapsing;
      haze.scale.setScalar(radius * 1.45);
      haze.material.uniforms.color.value.setRGB(...look.hazeColor);
      haze.material.uniforms.strength.value = look.haze;
      haze.material.uniforms.time.value = time;
      wind.mesh.visible = look.wind > 0 && !dark && !collapsing && view !== "interior";
      wind.mesh.scale.setScalar(radius);
      wind.material.uniforms.uTime.value = time * look.windSpeed;
      wind.material.uniforms.uColor.value.setRGB(...look.windColor);
      const crowned = !dark && !collapsing && view === "star";
      corona.update({ strength: crowned ? look.corona : 0, flare: crowned ? look.flare : 0, color: coronaColor.setRGB(0.5 + r * 0.5, 0.5 + g * 0.5, 0.5 + b * 0.5), radius }, time, camera);
      wind.material.uniforms.uStrength.value = look.wind;
      glow.visible = !dark;
      glow.material.color.setRGB(r, g, b);
      const lum = Math.log10(Math.max(state.luminosity, 1e-6));
      const compact = key === "neutronStar" || key === "whiteDwarf" || key === "heliumWhiteDwarf" || key === "planetaryNebula";
      glow.scale.setScalar(radius * (compact ? 9 : view === "system" ? 4 + Math.max(0, 3 - Math.log10(radius / 0.035 + 1) * 2) : 4.2));
      glow.material.opacity = THREE.MathUtils.clamp(0.25 + lum * 0.08 + bloom / 260, compact ? 0.5 : 0.12, 1);
      pulsar.group.visible = key === "neutronStar";
      // 표면 무늬가 펄서 빔과 함께 돌아 자전이 눈에 보이게 한다
      mesh.rotation.y = key === "neutronStar" ? time * 3.2 : 0;
      if (pulsar.group.visible) pulsar.update(time, Math.max(radius * 14, view === "system" ? 0.15 : 0.5));
      if (key === "neutronStar") glow.scale.setScalar(Math.max(radius * 9, view === "system" ? 0.06 : 0.22));
      hole.group.visible = dark;
      if (dark) {
        radius = Math.max(radius, view === "system" ? 0.02 : 0.2);
        hole.update(time, radius, camera);
      }
      // 백색왜성: 별은 작지만 빛무리(반지름의 9배)가 커서, 별 크기에만 맞추면 빛무리가 화면을 덮는다 → 빛무리 일부까지 넣어 잡는다
      const whiteDwarf = key === "whiteDwarf" || key === "heliumWhiteDwarf";
      return { radius, extent: dark ? radius * 5.5 : key === "neutronStar" ? radius * 30 : whiteDwarf ? radius * 2.6 : radius * (look.haze ? 1.45 : 1) };
    },
    dispose() {
      material.dispose(); glow.material.dispose(); haze.material.dispose(); pulsar.dispose(); wind.dispose(); hole.dispose(); corona.dispose();
    },
  };
}

export function createGenesisScene(host, pixelRatio) {
  // low·super-low에서는 MSAA를 꺼 GPU 부하를 줄인다.
  const renderer = trackDebugRenderer(new THREE.WebGLRenderer({ antialias: !isLowQuality(), alpha: true }), "제네시스");
  renderer.setClearColor(0, 0);
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const NEAR_MIN = 0.0005;
  const camera = new THREE.PerspectiveCamera(42, 1, NEAR_MIN, 4000);
  camera.position.set(0, 1.45, 3.25).normalize().multiplyScalar(4.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  // 가까운 한계(near)를 보는 거리의 1%로 맞춘다. 깊이 분해능은 거리² ÷ near에 비례해서, near를 0.0005로 고정하면
  // 거리 4.5에서 약 0.0024까지 거칠어진다 → 0.0025 띄워 겹친 껍질(녹은 지구의 백열)이 표면과 다퉈 얼룩졌다
  function fitNear() {
    const near = Math.max(NEAR_MIN, camera.position.distanceTo(controls.target) * 0.01);
    if (Math.abs(near - camera.near) < camera.near * 0.02) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }

  // super-low에서는 항성·껍질 구 세그먼트를 절반으로 줄여 정점 수를 1/4로 낮춘다.
  const superLow = isSuperLowQuality();
  const geometry = new THREE.SphereGeometry(1, superLow ? 48 : 96, superLow ? 32 : 64);
  const shellGeometry = new THREE.SphereGeometry(1, superLow ? 32 : 64, superLow ? 20 : 40);
  const glowTexture = makeGlowTexture();
  const primary = createStar(geometry, glowTexture);
  const secondary = createStar(geometry, glowTexture);
  scene.add(primary.group, secondary.group);
  const nebula = createShell(shellGeometry, "planetary");
  const remnant = createShell(shellGeometry, "supernova");
  primary.group.add(nebula, remnant);
  const nursery = createNursery();
  const jets = createJets();
  const mist = createCloudMist(); // 분자운의 옅은 가스
  const homunculus = createHomunculus();
  const nebulaDetail = createNebulaDetail();
  primary.group.add(nursery.points, mist.points, jets.group, homunculus.group, nebulaDetail.group);
  const sunRing = createReferenceRing();
  scene.add(sunRing.line);
  const cutaway = createCutaway();
  scene.add(cutaway.group);
  let clipped = false;
  const lbvWarm = new THREE.Color(1, 0.8, 0.52);
  function setClip(on) {
    if (on === clipped) return;
    clipped = on;
    primary.material.clippingPlanes = on ? CUT_PLANES : null;
    primary.material.clipIntersection = on;
    primary.material.needsUpdate = true;
  }

  // 생명 가능 영역 띠(행성계 보기): 평면 위 고리. 안쪽 비율은 셰이더에서 자른다.
  const hzMaterial = new THREE.ShaderMaterial({
    uniforms: { inner: { value: 0.5 }, opacity: { value: 0.22 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float inner; uniform float opacity; varying vec2 vUv;
      void main(){ float r = length(vUv); if (r > 1.0 || r < inner) discard;
        float edge = smoothstep(0.0, 0.02, min(r - inner, 1.0 - r));
        gl_FragColor = vec4(0.35, 0.9, 0.55, opacity * (0.45 + 0.55 * (1.0 - edge))); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const hzBand = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), hzMaterial);
  hzBand.rotation.x = -Math.PI / 2;
  scene.add(hzBand);

  // 쌍성: 물질 흐름(점 줄기)과 강착 원반, 폭발 섬광
  // 물질 흐름: 주는 별의 L1 쪽 표면이 넓게 끌려 나와(깔때기) 받는 별 쪽으로 가늘어지는 기체 줄기.
  // 받는 별에 원반이 있으면 원반 테두리를 따라 감기며 원반 바깥 테두리가 된다.
  const streamCount = superLow ? 1000 : 2800;
  const streamGeometry = new THREE.BufferGeometry();
  streamGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(streamCount * 3), 3));
  streamGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(streamCount * 3), 3));
  streamGeometry.setAttribute("size", new THREE.BufferAttribute(new Float32Array(streamCount), 1));
  const streamSeed = Array.from({ length: streamCount }, (_, i) => {
    const h = k => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    return { ph: h(1), a: h(2) * Math.PI * 2, r: Math.sqrt(h(3)), sp: 0.8 + 0.5 * h(4), core: h(5) < 0.35, sz: h(6) };
  });
  const streamMaterial = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0.85 }, pix: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float size; varying vec3 vColor; uniform float pix;
      void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * pix; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float opacity; varying vec3 vColor;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vColor * a, a * a * opacity); }`,
  });
  const stream = new THREE.Points(streamGeometry, streamMaterial);
  stream.frustumCulled = false;
  const streamHit = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffe2b8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  const cDonor = new THREE.Color(), cHot = new THREE.Color(0xfff4e0), cMid = new THREE.Color(0xffa050), cTmp = new THREE.Color();
  const sv = new THREE.Vector3(), sTan = new THREE.Vector3(), sN = new THREE.Vector3(), sB = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // 강착 원반: 촘촘한 빛 입자 원반. 안쪽일수록 빠르게 돌고 뜨거운 푸른 흰빛, 바깥은 흐름과 같은 주황빛
  const diskCount = superLow ? 1400 : 3600;
  const diskGeometry = new THREE.BufferGeometry();
  diskGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(diskCount * 3), 3));
  diskGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(diskCount * 3), 3));
  diskGeometry.setAttribute("size", new THREE.BufferAttribute(new Float32Array(diskCount), 1));
  const diskSeed = Array.from({ length: diskCount }, (_, i) => {
    const h = k => { const x = Math.sin(i * 91.345 + k * 47.853) * 24634.6345; return x - Math.floor(x); };
    // 22%는 바깥 테두리 고리, 나머지는 면적에 고르게
    const rim = h(6) < 0.22;
    return { u: rim ? 0.9 + 0.1 * h(1) : Math.sqrt(h(1)), a: h(2) * Math.PI * 2, y: h(3) * 2 - 1, sz: h(4), arm: h(5), rim };
  });
  const diskMaterial = streamMaterial.clone();
  const disk = new THREE.Points(diskGeometry, diskMaterial);
  disk.frustumCulled = false;
  const cDiskIn = new THREE.Color(0xcfe2ff), cDiskOut = new THREE.Color(0xffa860);
  let diskRim = null;
  // 중력장 시각화: 궤도면 아래 시공간 격자. 두 별의 질량이 우물을 파고, 공전이 내보내는 중력파(사중극, 공전의 두 배 진동수)가
  // 빛의 속도로 바깥으로 퍼진다. 각 점은 r/c만큼 이전(지연 시간)의 파원을 본다 → 과거 파원 상태를 기록 텍스처에 담는다
  const GW_N = 512, GW_C = 1.2, GW_R = 9; // 기록 칸 수, 파동 속도(화면 단위/초), 격자 반지름
  const GW_DT = (GW_R / GW_C) / GW_N;
  const gwData = new Float32Array(GW_N * 4);
  const gwTex = new THREE.DataTexture(gwData, GW_N, 1, THREE.RGBAFormat, THREE.FloatType);
  gwTex.minFilter = gwTex.magFilter = THREE.NearestFilter;
  gwTex.needsUpdate = true;
  let gwHead = 0, gwAcc = 0, gwOn = false;
  const gwGridGeometry = (() => {
    const lines = superLow ? 44 : 64, seg = superLow ? 160 : 260, pos = [];
    for (let i = 0; i <= lines; i++) {
      const c = -GW_R + (2 * GW_R * i) / lines;
      for (let j = 0; j < seg; j++) {
        const a0 = -GW_R + (2 * GW_R * j) / seg, a1 = -GW_R + (2 * GW_R * (j + 1)) / seg;
        pos.push(a0, 0, c, a1, 0, c, c, 0, a0, c, 0, a1);
      }
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  })();
  const gwMaterial = new THREE.ShaderMaterial({
    uniforms: {
      hist: { value: gwTex }, head: { value: 0 }, n: { value: GW_N }, dts: { value: GW_DT }, c: { value: GW_C }, R: { value: GW_R },
      pA: { value: new THREE.Vector3() }, pB: { value: new THREE.Vector3() }, mA: { value: 0 }, mB: { value: 0 },
      wave: { value: 0.16 }, opacity: { value: 0 }, y0: { value: 0 },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform sampler2D hist; uniform float head, n, dts, c, R, mA, mB, wave, y0; uniform vec3 pA, pB;
      varying float vH; varying float vEdge;
      void main(){
        vec3 p = position;
        float r = length(p.xz);
        // 지연 시간 r/c 전의 파원(세기, 위상 = 2×공전각)
        float back = r / c / dts;
        float idx = mod(head - back + n * 4.0, n);
        vec4 h = texture2D(hist, vec2((floor(idx) + 0.5) / n, 0.5));
        float phi = atan(p.z, p.x);
        float hp = h.x * cos(2.0 * phi - h.y) / max(r, 0.35);
        // 질량이 만드는 퍼텐셜 우물(부드럽게 깎은 1/r)
        float well = -mA / sqrt(dot(p.xz - pA.xz, p.xz - pA.xz) + 0.05) - mB / sqrt(dot(p.xz - pB.xz, p.xz - pB.xz) + 0.05);
        p.y = y0 + well * 0.09 + hp * wave;
        vH = abs(hp);
        vEdge = 1.0 - smoothstep(R * 0.55, R, r);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float opacity; varying float vH; varying float vEdge;
      void main(){ vec3 col = mix(vec3(0.35, 0.55, 0.95), vec3(0.75, 0.9, 1.0), clamp(vH * 3.0, 0.0, 1.0));
        gl_FragColor = vec4(col, (0.09 + 0.5 * clamp(vH * 3.0, 0.0, 1.0)) * vEdge * opacity); }`,
  });
  const gwGrid = new THREE.LineSegments(gwGridGeometry, gwMaterial);
  gwGrid.frustumCulled = false;
  gwGrid.visible = false;
  scene.add(gwGrid);
  // 충돌 순간: 하얀 섬광 핵 + 궤도면을 따라 퍼지는 충격파 고리 두 겹
  const mergeFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xfff6ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  const shockMat = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 }, color: { value: new THREE.Color(0xffc8e6) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float opacity; uniform vec3 color; varying vec2 vUv;
      void main(){ float r = length(vUv - 0.5) * 2.0; float band = smoothstep(0.78, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
        gl_FragColor = vec4(color * band, band * opacity); }`,
  });
  const shocks = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shockMat.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; });
  scene.add(mergeFlash);
  let binaryCutKey = null, binaryCutTurn = null; // 단면 단계 시작 시 카메라를 잘린 쪽으로 돌린다
  const CUT_VIEW = new THREE.Vector3(1, 0.75, 1).normalize();
  // 폭발 구름: 딱딱한 공 대신, 가장자리가 밝고 속이 비치는 부드러운 껍질(얼룩진 잡음으로 구름처럼)
  const blastMaterial = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(0xfff0d0) }, opacity: { value: 0 }, time: { value: 0 } },
    vertexShader: "varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform vec3 color; uniform float opacity; uniform float time; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      ${NOISE_GLSL}
      void main(){ float mu = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(1.0 - mu, 1.6);
        float n = 0.65 + 0.35 * snoise(vP * 3.2 + vec3(time * 0.15));
        float a = (0.12 + 0.88 * rim) * n * opacity;
        gl_FragColor = vec4(color * a, 0.0); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const blast = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), blastMaterial);
  const binaryOrbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * Math.PI * 2), 0, Math.sin(i / 128 * Math.PI * 2)))),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 }));
  // 두 별은 질량 중심을 각자 다른 크기의 궤도로 돈다: B(가벼운 쪽) 큰 궤도 + A 작은 궤도
  const binaryOrbitA = new THREE.LineLoop(binaryOrbit.geometry, binaryOrbit.material);
  scene.add(stream, streamHit, disk, blast, binaryOrbit, binaryOrbitA);
  // L1(제1 라그랑주점) 표시: 고리 + 글자를 그린 스프라이트
  const l1Canvas = document.createElement("canvas");
  l1Canvas.width = l1Canvas.height = 256;
  {
    const g = l1Canvas.getContext("2d");
    g.strokeStyle = "#ffd28a"; g.lineWidth = 6;
    g.beginPath(); g.arc(128, 150, 26, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(128, 112); g.lineTo(128, 70); g.stroke();
    g.fillStyle = "#ffe2b0"; g.font = "600 52px sans-serif"; g.textAlign = "center"; g.fillText("L1", 128, 56);
  }
  const l1Texture = new THREE.CanvasTexture(l1Canvas);
  const l1Mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: l1Texture, transparent: true, depthTest: false, opacity: 0 }));
  l1Mark.center.set(0.5, 1 - 150 / 256); // 고리 가운데가 L1에 오도록
  l1Mark.renderOrder = 12;
  l1Mark.visible = false;
  scene.add(l1Mark);
  const calloutV = new THREE.Vector3();
  // 쌍성 전용: 행성상 성운(주는 별 둘레)과 단면용 절단 평면(자를 별 위치로 옮긴다)
  const binaryNebula = createShell(shellGeometry, "planetary");
  binaryNebula.visible = false;
  scene.add(binaryNebula);
  // 행성상 성운의 나선 무늬: 공전하는 B가 계속 내뿜은 가스가 질량 중심 바깥으로 곧게 퍼지며
  // 아르키메데스 나선을 남긴다(조각가자리 R별, AFGL 3068에서 관측). 입자 하나 = 어느 순간 B가 내놓은 가스
  const spiralCount = superLow ? 1400 : 4200;
  const spiralGeometry = new THREE.BufferGeometry();
  spiralGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(spiralCount * 3), 3));
  spiralGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(spiralCount * 3), 3));
  spiralGeometry.setAttribute("size", new THREE.BufferAttribute(new Float32Array(spiralCount), 1));
  const spiralSeed = Array.from({ length: spiralCount }, (_, i) => {
    const h = k => { const x = Math.sin(i * 63.7264 + k * 10.873) * 37281.1234; return x - Math.floor(x); };
    // 관 단면 안 위치(가운데 몰리게 두 난수 합), 18%는 나선 사이를 채우는 옅은 가스
    const g = k => (h(k) + h(k + 10) + h(k + 20)) / 1.5 - 1;
    return { lag: (i + h(1)) / spiralCount, j: g(2), y: g(3), w: g(4), sz: h(5), fill: h(6) < 0.18, th: h(7) * Math.PI * 2, ph: Math.acos(h(8) * 2 - 1) };
  });
  const spiralMaterial = streamMaterial.clone();
  const spiral = new THREE.Points(spiralGeometry, spiralMaterial);
  spiral.frustumCulled = false;
  spiral.visible = false;
  scene.add(spiral);
  const cNebIn = new THREE.Color(0x6fe0d0), cNebOut = new THREE.Color(0xff6a5a); // [O III] 청록 / H-알파 붉은빛
  let nebulaStart = null;
  const binaryPlanes = CUT_PLANES.map(pl => pl.clone());
  const ORIGIN = new THREE.Vector3();

  // 행성계: 궤도 고리와 행성. 반경은 매 프레임 상태에서 받는다.
  const planetSystem = new THREE.Group();
  scene.add(planetSystem);
  const ringGeometry = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 192 }, (_, i) => {
    const a = i / 192 * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  }));
  const planetMeshes = [];
  function ensurePlanets(planets) {
    while (planetMeshes.length < planets.length) {
      const p = planets[planetMeshes.length];
      const ring = new THREE.LineLoop(ringGeometry, new THREE.LineBasicMaterial({ color: p.color, transparent: true, depthWrite: false }));
      const body = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: p.color, transparent: true }));
      planetSystem.add(ring, body);
      planetMeshes.push({ ring, body });
    }
  }

  let seed = 566;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const background = new Float32Array(1600 * 3);
  for (let i = 0; i < background.length; i += 3) {
    const z = random() * 2 - 1;
    const phi = random() * Math.PI * 2;
    const horizontal = Math.sqrt(1 - z * z) * 1500;
    background.set([Math.cos(phi) * horizontal, z * 1500, Math.sin(phi) * horizontal], i);
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(background, 3)),
    new THREE.PointsMaterial({ color: 0xbacff7, size: 1.15, sizeAttenuation: false, transparent: true, opacity: 0.42 }));
  scene.add(stars);

  let framing = 4.5;
  let width;
  let height;
  let ratio;
  let lastView;
  let turnGoal = null;
  let lastKey;
  host.appendChild(renderer.domElement);

  // 별 트랙 밖의 장면(우주의 시작·태양계의 탄생): 별 장면과 분리된 장면을 같은 렌더러·카메라로 그린다
  const FREE = {
    cosmos: { make: () => createCosmos(), camera: [0, 0.9, 4.2] },
    disk: { make: () => createDisk(glowTexture), camera: [0, 1.9, 3.6] },
    remnant: { make: () => createRemnant(glowTexture), camera: [0, 0.8, 4] },
    fate: { make: () => createFate(glowTexture), camera: [0, 1.2, 5.5] },
    galaxy: { make: () => createGalaxy(glowTexture), camera: [0, 2.3, 3.6] },
    far: { make: () => createFar(glowTexture), camera: [0, 0.5, 3.2] },
    supernova: { make: () => createSupernova(glowTexture), camera: [0, 0.9, 3.6] },
    neutronMicro: { make: () => createNeutronMicro(glowTexture), camera: [0, 0.4, 3.2] },
  };
  const free = {};
  let freeTime;
  function ensureFree(kind) {
    if (free[kind]) return free[kind];
    if (isSuperLowQuality()) {
      // 초저사양에서는 다른 자유 장면(우주/원반/은하 등)으로 바꿀 때 이전 장면 버퍼를 즉시 해제해 VRAM 누적을 막는다.
      for (const k of Object.keys(free)) {
        free[k].mod.dispose();
        delete free[k];
        warmed.delete(k);
      }
    }
    const mod = FREE[kind].make();
    const s = new THREE.Scene();
    s.add(mod.group);
    return (free[kind] = { mod, scene: s });
  }

  // 이야기를 열 때 그 이야기에 나오는 장면을 미리 만들고 예열한다(genesisWarmup.js). 끝난 장면은 다시 하지 않는다.
  // kinds: "star"(별·쌍성) 또는 FREE의 이름. onStep(0–1)
  const warmed = new Set();
  let disposed = false;
  let warming = Promise.resolve();
  function prepare(kinds, onStep = () => {}) {
    // 초저사양은 장면을 하나만 메모리에 두므로 처음 나올 장면만 준비한다
    const todo = (isSuperLowQuality() ? kinds.slice(0, 1) : kinds).filter(k => !warmed.has(k) && (k === "star" || FREE[k]));
    const run = async () => {
      const cancelled = () => disposed || renderer.getContext().isContextLost();
      resize();
      for (let i = 0; i < todo.length && !cancelled(); i++) {
        const kind = todo[i];
        if (warmed.has(kind)) continue;
        if (kind === "star") {
          flushBakes(renderer);
          await warmScene(renderer, scene, camera, { cancelled, variants: [[() => cutStars(true), () => cutStars(false)]] });
        } else {
          const { mod, scene: s } = ensureFree(kind);
          await mod.ready;
          for (const step of mod.steps ?? []) { if (cancelled()) return; step(); await new Promise(done => setTimeout(done, 0)); }
          if (cancelled()) return;
          flushBakes(renderer);
          await warmScene(renderer, s, camera, { cancelled });
        }
        if (cancelled()) return;
        warmed.add(kind);
        onStep((i + 1) / todo.length);
        await new Promise(done => setTimeout(done, 0));
      }
    };
    if (!todo.length) return Promise.resolve();
    warming = warming.then(run, run);
    return warming;
  }
  // 단면 보기에서 쓰는 '잘린 별' 셰이더도 미리 만들기 위해 잠깐 켰다 끈다
  let cutBefore = null;
  function cutStars(on) {
    if (on) cutBefore = [primary, secondary].map(({ material: m }) => [m, m.clippingPlanes, m.clipIntersection]);
    for (const [m, planes, both] of cutBefore) { m.clippingPlanes = on ? CUT_PLANES : planes; m.clipIntersection = on ? true : both; m.needsUpdate = true; }
  }
  const restored = () => { rebakeAll(); warmed.clear(); };
  renderer.domElement.addEventListener("webglcontextrestored", restored);

  function renderFree(spec, time) {
    resize();
    const def = FREE[spec.kind];
    ensureFree(spec.kind);
    const { mod, scene: s } = free[spec.kind];
    const dt = freeTime === undefined ? 0 : Math.min(0.1, Math.max(0, time - freeTime));
    freeTime = time;
    const key = `free:${spec.kind}`;
    if (lastView !== key) { camera.position.set(...def.camera); framing = camera.position.length(); turnGoal = null; mod.reset(); }
    lastView = key;
    mod.update(spec, time, dt, ratio, height, camera);
    controls.update();
    fitNear();
    flushBakes(renderer);
    renderer.render(s, camera);
    return { fx: null, labels: null };
  }

  // 쌍성 장면: 두 별이 질량 중심을 돌고, 물질 흐름·강착 원반·폭발을 겹친다.
  function renderBinary(binary, time, bloom) {
    resize();
    const { a: sa, b: sb } = binary;
    secondary.group.visible = true;
    setClip(false);
    cutaway.group.visible = false;
    [nebula, remnant, nursery.points, mist.points, homunculus.group, nebulaDetail.group, jets.group, sunRing.line, planetSystem, hzBand].forEach(o => { o.visible = false; });
    const A = primary.update(sa, "star", bloom, time, camera);
    const B = secondary.update(sb, "star", bloom, time, camera);
    // 병합 뒤 블랙홀: 점에서부터 확 커진다
    primary.group.scale.setScalar(sa.grow ?? 1);
    secondary.group.scale.setScalar(sb.grow ?? 1);
    if (sa.hidden) primary.group.visible = false; else primary.group.visible = true;
    if (sb.hidden) secondary.group.visible = false;
    // 단계가 바뀌는 별: 잠깐 어두워지며 새 모습으로
    for (const [body, st] of [[primary, sa], [secondary, sb]]) {
      const dim = st.dim ?? 1;
      if (dim < 1) { body.material.uniforms.tint.value.multiplyScalar(dim); body.glow.material.opacity *= dim; }
    }
    const total = (sa.mass + sb.mass) || 1;
    const sep = binary.sep;
    const angle = binary.angle ?? time * 0.25;
    const ra = sep * sb.mass / total;
    const rb = sep * sa.mass / total;
    primary.group.position.set(Math.cos(angle) * ra, 0, Math.sin(angle) * ra);
    secondary.group.position.set(-Math.cos(angle) * rb, 0, -Math.sin(angle) * rb);
    // 궤도선은 폭발과 함께 사라진다(짝을 붙잡던 중력이 없어짐)
    binaryOrbit.visible = (binary.blast ?? 0) < 0.2;
    binaryOrbit.material.opacity = 0.12 * Math.max(0, 1 - (binary.blast ?? 0) * 5);
    binaryOrbit.scale.setScalar(rb);
    binaryOrbitA.scale.setScalar(ra);
    binaryOrbitA.visible = binaryOrbit.visible;
    const radiusOf = which => (which === "a" ? A.radius : B.radius);
    const posOf = which => (which === "a" ? primary.group.position : secondary.group.position);
    // 강착 원반
    disk.visible = !!binary.disk && (binary.diskAmount ?? 1) > 0.01;
    diskMaterial.uniforms.opacity.value = 0.9 * (binary.diskAmount ?? 1);
    diskMaterial.uniforms.pix.value = ratio;
    diskRim = null;
    if (disk.visible) {
      const c = posOf(binary.disk);
      const r0 = Math.max(radiusOf(binary.disk) * 1.4, 0.04);
      const r1 = Math.max(r0 * 3, sep * 0.3);
      diskRim = { c, r: r1 };
      const d = diskGeometry.attributes.position.array, col = diskGeometry.attributes.color.array, siz = diskGeometry.attributes.size.array;
      for (let i = 0; i < diskCount; i++) {
        const q = diskSeed[i];
        const rr = r0 + (r1 - r0) * q.u;
        const x = (rr - r0) / (r1 - r0);
        // 케플러 회전(안쪽이 빠르다) + 살짝 감긴 나선 무늬
        const th = q.a + time * 1.6 * (r0 / rr) ** 1.5 * 3 + 0.25 * Math.sin(q.arm * 6.283 + rr * 18);
        d[i * 3] = c.x + Math.cos(th) * rr; d[i * 3 + 1] = c.y + q.y * 0.012 * rr; d[i * 3 + 2] = c.z + Math.sin(th) * rr;
        cTmp.copy(cDiskIn).lerp(cDiskOut, Math.min(1, x * 1.3));
        const b = (q.rim ? 0.85 : 1.15 - 0.6 * x) * (0.55 + 0.45 * q.sz);
        col[i * 3] = cTmp.r * b; col[i * 3 + 1] = cTmp.g * b; col[i * 3 + 2] = cTmp.b * b;
        siz[i] = (3 + 5 * x) * (0.6 + 0.8 * q.sz);
      }
      diskGeometry.attributes.position.needsUpdate = true;
      diskGeometry.attributes.color.needsUpdate = true;
      diskGeometry.attributes.size.needsUpdate = true;
    }
    // 물질 흐름: 주는 별 → 받는 별(코리올리로 휘어짐)
    stream.visible = !!binary.stream && (binary.streamAmount ?? 1) > 0.01;
    streamMaterial.uniforms.opacity.value = 0.9 * (binary.streamAmount ?? 1);
    streamMaterial.uniforms.pix.value = ratio;
    streamHit.visible = stream.visible;
    if (stream.visible) {
      const from = posOf(binary.stream[0]);
      const to = posOf(binary.stream[1]);
      const dir = new THREE.Vector3().subVectors(to, from);
      const len = dir.length();
      dir.normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const rDon = radiusOf(binary.stream[0]), rAcc = radiusOf(binary.stream[1]);
      // 시작: L1 쪽 표면 조금 안쪽(밑동이 별 표면에 묻혀 표면이 끌려 나오는 것처럼)
      const p0 = from.clone().addScaledVector(dir, rDon * 0.9);
      // L1: 넘치는 별의 가스는 반드시 이 점(중력이 맞서는 목)을 지난다. 주는 별에서 잰 거리 ≈ a(0.5 − 0.227 log₁₀(M2/M1))
      const mD = binary.stream[0] === "a" ? sa.mass : sb.mass, mA = binary.stream[0] === "a" ? sb.mass : sa.mass;
      const xL1 = Math.max((rDon * 1.05) / len, 0.5 - 0.227 * Math.log10(mA / mD));
      const pL = from.clone().addScaledVector(dir, len * xL1);
      // 주는 별을 L1까지 늘린다(바람 강착은 로슈 엽을 채우지 않으므로 제외)
      if (!binary.wind) {
        // 로슈 엽을 채운 별: 부피 반지름 r_L(에글턴)까지 부풀고, 모양은 실제 로슈 등퍼텐셜면을 따른다
        // (L1 쪽 끝 ≈ 1.3 r_L, 뒤 ≈ 1.07, 옆 ≈ 1.0, 극 ≈ 0.94 — 대부분 둥글고 L1 근처만 뾰족)
        const donorBody = binary.stream[0] === "a" ? primary : secondary;
        const shape = rocheShape(mA / mD);
        const rL = len * shape.rL;
        const k = Math.min(1, (binary.streamAmount ?? 1) * 1.5);
        const rFill = rDon + (rL - rDon) * k;
        donorBody.mesh.scale.setScalar(rFill);
        donorBody.material.uniforms.lobeDir.value.copy(dir);
        donorBody.material.uniforms.lobeShape.value.set(shape.front, shape.back, shape.side, shape.pole);
        donorBody.material.uniforms.lobeLen.value = k;
        pL.copy(from).addScaledVector(dir, len * shape.xL); // L1: 등퍼텐셜 계산과 같은 값
        p0.copy(from).addScaledVector(dir, rFill * 0.95);
      }
      const intoDisk = diskRim && binary.disk === binary.stream[1];
      let p2, p1, phi = 0;
      if (intoDisk) {
        // 원반 테두리에서 회전 접선이 흐름 방향과 같은 점으로 들어가, 테두리를 따라 감긴다
        phi = Math.atan2(-dir.x, dir.z);
        p2 = diskRim.c.clone().add(sv.set(Math.cos(phi) * diskRim.r, 0, Math.sin(phi) * diskRim.r));
        p1 = p2.clone().addScaledVector(sv.set(-Math.sin(phi), 0, Math.cos(phi)), -len * 0.4);
      } else {
        // 원반이 없으면(가까운 쌍성) 받는 별 옆면에 비스듬히 부딪힌다
        // 코리올리 힘(공전 좌표계)은 흐름을 공전에서 뒤처지는 쪽(-side)으로 휘게 한다
        p2 = to.clone().addScaledVector(side, -rAcc * 0.85).addScaledVector(dir, -rAcc * 0.5);
        p1 = pL.clone().lerp(p2, 0.5).addScaledVector(side, -len * 0.18);
      }
      const tA = intoDisk ? 0.62 : 1; // 줄기 구간 / 나머지는 테두리를 감는 구간
      const wrap = Math.PI * 1.1;
      const arr = streamGeometry.attributes.position.array;
      const col = streamGeometry.attributes.color.array;
      const siz = streamGeometry.attributes.size.array;
      const donorT = (binary.stream[0] === "a" ? sa : sb).temperature || 4500;
      cDonor.setRGB(...blackbodyColor(donorT));
      // 깔때기: 밑동은 주는 별 반지름의 절반쯤, 끝은 가늘다
      const w0 = Math.min(rDon * 0.5, len * 0.16), w1 = len * 0.022;
      if (binary.wind) {
        // 바람 강착(시리우스): B가 사방으로 내뿜는 옅은 별바람. A 쪽으로 향한 일부만 A의 중력에 휘어 모인다
        const toA = dir; // from(B) → to(A)
        for (let i = 0; i < streamCount; i++) {
          const q = streamSeed[i];
          const t = (q.ph + time * 0.16 * q.sp) % 1;
          // 고르게 퍼진 방향(구면)
          const cz = q.r * 2 - 1, sz2 = Math.sqrt(1 - cz * cz);
          sv.set(sz2 * Math.cos(q.a), cz * 0.8, sz2 * Math.sin(q.a)).normalize();
          const facing = sv.dot(toA);
          const dist = rDon + t * len * 1.25;
          sTan.copy(from).addScaledVector(sv, dist);
          // A를 향한 원뿔 안의 가스만 A로 끌려가 휘어진다(코리올리로 옆으로 조금 비켜 떨어짐)
          const cap = THREE.MathUtils.smoothstep(facing, 0.55, 0.95);
          if (cap > 0) {
            const pull = cap * THREE.MathUtils.smoothstep(t, 0.15, 0.85);
            sN.copy(to).addScaledVector(side, -rAcc * 0.6 * (1 - t));
            sTan.lerp(sN.lerp(sTan, 1 - t), pull);
          }
          arr[i * 3] = sTan.x; arr[i * 3 + 1] = sTan.y; arr[i * 3 + 2] = sTan.z;
          // 늙은 거성의 차가운 바람(주황) → A에 모이며 데워진다
          cTmp.copy(cMid).lerp(cHot, cap * t);
          const fade = 2.2 * (1 - t) ** 1.2 * Math.min(1, t * 20) * (0.35 + 0.65 * cap) * (0.4 + 0.6 * q.sz);
          col[i * 3] = cTmp.r * fade; col[i * 3 + 1] = cTmp.g * fade; col[i * 3 + 2] = cTmp.b * fade;
          siz[i] = (5 + 10 * t) * (0.6 + 0.8 * q.sz);
        }
      } else
      for (let i = 0; i < streamCount; i++) {
        const q = streamSeed[i];
        const t = (q.ph + time * 0.22 * q.sp) % 1;
        let w, flat = 0.55;
        const tL = tA * 0.3; // 첫 30%: 주는 별 표면 → L1(깔때기가 목으로 모인다)
        if (t <= tL) {
          const s0 = t / tL;
          sv.copy(p0).lerp(pL, s0);
          sTan.copy(dir);
          w = w0 + (w1 * 0.8 - w0) * (1 - (1 - s0) ** 1.6);
        } else if (t <= tA) {
          // L1을 지난 뒤: 코리올리 힘으로 휘며 받는 별(또는 원반 테두리)로
          const s1 = (t - tL) / (tA - tL), u = 1 - s1;
          const q1 = intoDisk ? sN.copy(pL).lerp(p1, 0.7) : p1;
          sv.set(u * u * pL.x + 2 * u * s1 * q1.x + s1 * s1 * p2.x, u * u * pL.y + 2 * u * s1 * q1.y + s1 * s1 * p2.y, u * u * pL.z + 2 * u * s1 * q1.z + s1 * s1 * p2.z);
          sTan.set(2 * u * (q1.x - pL.x) + 2 * s1 * (p2.x - q1.x), 0, 2 * u * (q1.z - pL.z) + 2 * s1 * (p2.z - q1.z)).normalize();
          w = w1 * (0.8 + 0.4 * s1);
        } else {
          // 테두리 감기: 반지름이 조금씩 줄며 원반 속으로, 위아래로 납작해진다
          const s2 = (t - tA) / (1 - tA);
          const th = phi + wrap * s2, rr = diskRim.r * (1 - 0.12 * s2);
          sv.set(diskRim.c.x + Math.cos(th) * rr, diskRim.c.y, diskRim.c.z + Math.sin(th) * rr);
          sTan.set(-Math.sin(th), 0, Math.cos(th));
          w = w1 * (1 + 1.6 * s2);
          flat = 0.25 * (1 - s2) + 0.06;
        }
        sN.crossVectors(sTan, UP);
        const a = q.a + t * 4 + time * 0.4;
        const rw = w * q.r * (q.core ? 0.35 : 1);
        sv.addScaledVector(sN, Math.cos(a) * rw).addScaledVector(UP, Math.sin(a) * rw * flat);
        arr[i * 3] = sv.x; arr[i * 3 + 1] = sv.y; arr[i * 3 + 2] = sv.z;
        // 색: 주는 별 색 → 주황(원반 바깥과 같은 색). 원반 없이 부딪히면 끝이 흰빛
        const tt = t / tA;
        if (intoDisk) cTmp.copy(cDonor).lerp(cDiskOut, Math.min(1, tt * 1.4));
        else if (tt < 0.6) cTmp.copy(cDonor).lerp(cMid, tt / 0.6); else cTmp.copy(cMid).lerp(cHot, (tt - 0.6) / 0.4);
        const tail = intoDisk ? 1 - THREE.MathUtils.smoothstep(t, 0.85, 1) : 1;
        const fade = Math.min(1, t * 30) * (q.core ? 1.1 : 0.6) * (1 - 0.5 * q.r * (q.core ? 0 : 1)) * tail;
        col[i * 3] = cTmp.r * fade; col[i * 3 + 1] = cTmp.g * fade; col[i * 3 + 2] = cTmp.b * fade;
        // 입자가 겹쳐 이어진 기체로 보이게: 밑동은 크고, 끝으로 갈수록 작아진다
        const sw = w / w0;
        siz[i] = (q.core ? 5 : 7 + 12 * sw) * (0.6 + 0.8 * q.sz);
      }
      streamGeometry.attributes.position.needsUpdate = true;
      streamGeometry.attributes.color.needsUpdate = true;
      streamGeometry.attributes.size.needsUpdate = true;
      // 열점: 원반 테두리에 닿는 곳(작게) / 원반이 없으면 별 표면에 부딪히는 곳
      streamHit.position.copy(binary.wind ? to : p2);
      streamHit.scale.setScalar((intoDisk ? len * 0.06 : Math.max(rAcc * 1.2, len * 0.12)) * (1 + 0.08 * Math.sin(time * 5)));
      streamHit.material.opacity = (binary.wind ? 0.12 : intoDisk ? 0.3 : 0.5) * (binary.streamAmount ?? 1);
    }
    // 중력장 격자: 파원 상태를 일정 간격으로 기록하고, 격자는 지연 시간만큼 이전 기록을 본다
    const gwWant = !!binary.gw;
    if (gwWant && !gwOn) { gwData.fill(0); gwTex.needsUpdate = true; gwAcc = 0; }
    gwOn = gwWant;
    gwGrid.visible = gwWant;
    if (gwWant) {
      gwAcc += Math.max(0, time - (gwGrid.userData.last ?? time));
      gwGrid.userData.last = time;
      while (gwAcc >= GW_DT) {
        gwAcc -= GW_DT;
        gwHead = (gwHead + 1) % GW_N;
        gwData[gwHead * 4] = binary.gwAmp ?? 0;
        gwData[gwHead * 4 + 1] = 2 * angle;
        gwTex.needsUpdate = true;
      }
      const u = gwMaterial.uniforms;
      u.head.value = gwHead;
      u.pA.value.copy(primary.group.position); u.pB.value.copy(secondary.group.position);
      u.mA.value = sa.hidden ? 0 : sa.mass; u.mB.value = sb.hidden ? 0 : sb.mass;
      u.y0.value = -Math.max(sep * 0.5, 0.25);
      u.opacity.value = 1;
    } else gwGrid.userData.last = undefined;
    // 충돌 순간 연출(병합 직후 약 2초)
    const mAge = binary.mergeAge ?? -1;
    const mOn = mAge >= 0 && mAge < 2.5;
    mergeFlash.visible = mOn;
    shocks.forEach((m, i) => {
      const t = mAge - i * 0.25;
      m.visible = mOn && t > 0;
      if (m.visible) {
        m.position.copy(primary.group.position);
        m.scale.setScalar(0.05 + t * 2.4);
        m.material.uniforms.opacity.value = Math.max(0, 1 - t / 1.8) ** 1.5 * (i ? 0.6 : 1);
      }
    });
    if (mOn) {
      mergeFlash.position.copy(primary.group.position);
      // 순간 번쩍(0.15초 만에 최대) → 1초에 걸쳐 잦아듦
      const f = mAge < 0.15 ? mAge / 0.15 : Math.max(0, 1 - (mAge - 0.15) / 1.1) ** 2;
      mergeFlash.scale.setScalar(0.3 + 2.6 * f);
      mergeFlash.material.opacity = f;
    }
    // 폭발(Ia형 초신성·킬로노바)
    blast.visible = !!binary.blast;
    if (blast.visible) {
      const k = binary.blast;
      const floor = binary.blastFloor ?? 0;
      blast.position.copy(posOf(binary.blastAt ?? "a"));
      const grow = 1 - (1 - k) ** 2.2; // 처음엔 빠르게, 차츰 느리게 퍼진다
      blast.scale.setScalar(0.05 + grow * Math.max(sep, 1.4) * 2.2);
      blastMaterial.uniforms.color.value.set(binary.blastColor ?? "#fff0d0");
      blastMaterial.uniforms.time.value = time;
      // 폭발 뒤에도 퍼진 잔해 구름이 옅게 남는다(Ia: 니켈·철 구름, 킬로노바: r-과정 구름)
      blastMaterial.uniforms.opacity.value = Math.max(k < 0.06 ? 0 : floor, k < 0.06 ? k / 0.06 * 2.2 : 2.2 * Math.max(0, 1 - (k - 0.06) / 0.94) ** 1.5);
    }
    // L1: 두 별을 잇는 선 위에서 중력이 맞서는 점. 넘치는 별(질량 M1)에서 잰 거리 ≈ a(0.5 − 0.227 log₁₀(M2/M1))
    l1Mark.visible = !!binary.l1 && binary.l1Amount > 0.01;
    if (l1Mark.visible) {
      const donor = binary.l1, other = donor === "a" ? "b" : "a";
      const m1 = donor === "a" ? sa.mass : sb.mass, m2 = donor === "a" ? sb.mass : sa.mass;
      const x = 0.5 - 0.227 * Math.log10(m2 / m1);
      l1Mark.position.copy(posOf(donor)).lerp(posOf(other), x);
      l1Mark.scale.setScalar(sep * 0.14);
      l1Mark.material.opacity = binary.l1Amount;
    }
    // 행성상 성운: 질량 중심(원점)을 둘러싸고 퍼진다. B를 따라 공전하지 않는다.
    // 쌍성 궤도보다 훨씬 커져 화면을 거의 덮을 때까지 부풀며 옅어진다
    const nebOn = !!binary.nebula && binary.nebulaAmount > 0.01;
    if (nebOn && nebulaStart === null) nebulaStart = time;
    if (!nebOn) nebulaStart = null;
    const nebProg = nebOn ? Math.min(1, (time - nebulaStart) / 26) : 1;
    const nebLife = nebOn ? THREE.MathUtils.smoothstep(nebProg, 0, 0.06) * (1 - THREE.MathUtils.smoothstep(nebProg, 0.35, 1)) : 0;
    binaryNebula.visible = spiral.visible = nebLife > 0.005;
    if (binaryNebula.visible) {
      const view = camera.position.distanceTo(controls.target);
      const rMax = view * 0.85; // 카메라는 껍질 밖에 남는다
      // 가스는 거의 일정한 속도로 퍼진다: 껍질 반지름 = 나선의 맨 바깥 끝
      const src = binary.nebula;
      const rSrc = src === "a" ? ra : rb;
      const vel = (rMax - rSrc) / 26;
      const span = time - nebulaStart;
      const rShell = Math.max(sep * 0.6, rSrc + vel * span * 1.04);
      binaryNebula.position.set(0, 0, 0);
      binaryNebula.scale.setScalar(rShell);
      binaryNebula.scale.y *= 0.82;
      binaryNebula.material.uniforms.opacity.value = 0.6 * nebLife;
      binaryNebula.material.uniforms.time.value = time;
      // 나선: 지연 lag 동안 퍼진 가스. 내뿜을 때 B가 있던 방향으로 곧게 날아간다
      const sgn = src === "a" ? 1 : -1;
      const wind = 0.6; // 화면에서 감김이 보이도록 공전 각을 압축(실제로는 수백 번 공전에 걸친다)
      spiralMaterial.uniforms.opacity.value = 0.85 * nebLife;
      spiralMaterial.uniforms.pix.value = ratio;
      const d = spiralGeometry.attributes.position.array, col = spiralGeometry.attributes.color.array, siz = spiralGeometry.attributes.size.array;
      for (let i = 0; i < spiralCount; i++) {
        const q = spiralSeed[i];
        const lag = q.lag * span;
        const rr0 = rSrc + vel * lag;
        const x = rr0 / Math.max(rShell, 1e-3);
        if (q.fill) {
          // 나선 사이의 옅은 가스: 같은 반지름의 납작한 구껍질 위에 흩뿌린다
          const rr = rr0 * (1 + 0.15 * q.w);
          d[i * 3] = Math.sin(q.ph) * Math.cos(q.th) * rr; d[i * 3 + 1] = Math.cos(q.ph) * rr * 0.55; d[i * 3 + 2] = Math.sin(q.ph) * Math.sin(q.th) * rr;
        } else {
          // 나선 팔은 관 모양: 퍼질수록 굵어진다(가스가 옆으로도 퍼짐). 위아래로도 두껍다
          const a = angle - wind * lag;
          const tube = rSrc * 0.25 + rr0 * 0.13;
          const rr = rr0 + q.j * tube;
          const ca = Math.cos(a), sa2 = Math.sin(a);
          d[i * 3] = sgn * ca * rr - sgn * sa2 * q.w * tube * 0.6; d[i * 3 + 1] = q.y * tube * 0.9; d[i * 3 + 2] = sgn * sa2 * rr + sgn * ca * q.w * tube * 0.6;
        }
        cTmp.copy(cNebIn).lerp(cNebOut, Math.min(1, x * 1.2));
        const b = (1.1 - 0.6 * x) * (0.5 + 0.5 * q.sz) * (q.fill ? 0.45 : 1);
        col[i * 3] = cTmp.r * b; col[i * 3 + 1] = cTmp.g * b; col[i * 3 + 2] = cTmp.b * b;
        siz[i] = (4 + 16 * x) * (0.6 + 0.8 * q.sz);
      }
      spiralGeometry.attributes.position.needsUpdate = true;
      spiralGeometry.attributes.color.needsUpdate = true;
      spiralGeometry.attributes.size.needsUpdate = true;
    }
    // 별 내부 단면: 다른 이야기의 단면 보기처럼 1/8을 잘라 층 구조를 보여 준다. 카메라는 그 별로 다가간다
    const cutBody = binary.cut && binary.interior ? (binary.cut === "a" ? primary : secondary) : null;
    const cutR = cutBody ? radiusOf(binary.cut) : 0;
    for (const body of [primary, secondary]) {
      const want = body === cutBody ? binaryPlanes : null;
      if (body.material.clippingPlanes !== want) {
        body.material.clippingPlanes = want; body.material.clipIntersection = !!want; body.material.needsUpdate = true;
      }
    }
    clipped = null; // 일반 보기로 돌아가면 setClip이 다시 맞춘다
    let labels = null;
    if (cutBody) {
      const c = cutBody.group.position;
      binaryPlanes.forEach((pl, i) => { pl.constant = -CUT_PLANES[i].normal.dot(c); });
      cutaway.group.visible = true;
      cutaway.group.position.copy(c);
      cutaway.update({ layers: binary.interior, reactions: [], support: "electron" }, cutR, time, { energy: false, showForces: false });
      cutBody.glow.material.opacity *= 0.2;
      cutBody.group.children.forEach(o => { if (o.material?.uniforms?.strength) o.visible = false; });
      cutBody.pulsar.group.visible = false;
      labels = cutaway.project(camera, width, height);
    }
    const target = cutBody ? cutR * 5.6 * Math.max(1, 1 / camera.aspect)
      : Math.max((binary.frameSep ?? sep) * 2.4, A.radius * 6, B.radius * 6, binary.blast ? Math.max(6, Math.max(sep, 1.4) * 2.2 * 2.6) : 2.4) * Math.max(1, 1 / camera.aspect);
    if (lastView !== "binary") {
      controls.target.set(0, 0, 0);
      camera.position.set(0, 1.5, 3.2).setLength(target);
      framing = target;
      lastView = "binary";
    }
    // 바라보는 곳(단면을 보일 별 또는 질량 중심)과 거리를 부드럽게 옮긴다
    const offset = camera.position.clone().sub(controls.target);
    // 단면 단계가 시작되면 잘린 1/8(+x·+y·+z 쪽)이 보이는 방향으로 카메라를 돌린다.
    // 그 전 단계의 카메라 방향이 그대로 남아 반대편(잘리지 않은 면)을 보는 일이 없게 한다(돌린 뒤에는 사용자가 자유롭게 회전)
    const cutKey = cutBody ? binary.cut + ":" + (binary.title || "") : null;
    if (cutKey !== binaryCutKey) { binaryCutKey = cutKey; binaryCutTurn = cutKey ? time : null; }
    if (binaryCutTurn !== null) {
      const k = time - binaryCutTurn;
      if (k < 2.2) {
        const len0 = offset.length();
        offset.normalize().lerp(CUT_VIEW, 0.08).normalize().multiplyScalar(len0);
      } else binaryCutTurn = null;
    }
    controls.target.lerp(cutBody ? cutBody.group.position : ORIGIN, 0.1);
    const next = framing + (target - framing) * 0.06;
    // 바라보는 곳이 옮겨 가도 그곳에서 정한 거리만큼 떨어진다. 사용자가 확대·축소한 비율은 유지한다
    offset.multiplyScalar(next / framing);
    camera.position.copy(controls.target).add(offset);
    framing = next;
    // 가까이는 별 속으로 들어가지 않는 데까지(단면을 볼 때는 그 별의 겉까지)
    const reach = (id, st, info) => st.hidden ? 0 : posOf(id).distanceTo(controls.target) + info.radius;
    const nearest = cutBody ? cutR * 1.5 : Math.max(reach("a", sa, A), reach("b", sb, B)) * 1.1;
    controls.minDistance = Math.max(0.05, Math.min(nearest, framing * 0.8));
    controls.maxDistance = Math.max(Math.max(target, framing) * 6, 2);
    controls.update();
    fitNear();
    renderer.render(scene, camera);
    // 별 이름 콜아웃: 별 위쪽 가장자리의 화면 좌표(단면을 볼 때는 이름표와 겹치니 생략)
    const stars = cutBody ? [] : [["a", primary, A, sa], ["b", secondary, B, sb]].filter(([, , , st]) => !st.hidden).map(([id, body, info]) => {
      calloutV.copy(body.group.position); calloutV.y += info.radius;
      calloutV.project(camera);
      return { id, x: (calloutV.x + 1) / 2 * width, y: (1 - calloutV.y) / 2 * height, behind: calloutV.z > 1 };
    });
    return { fx: null, labels, stars };
  }

  function resize() {
    const nextRatio = pixelRatio();
    const nextWidth = Math.max(host.clientWidth, 1);
    const nextHeight = Math.max(host.clientHeight, 1);
    if (width !== nextWidth || height !== nextHeight || ratio !== nextRatio) {
      width = nextWidth;
      height = nextHeight;
      ratio = nextRatio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
  }

  return {
    render({ primary: state, compare, view, planets, bloom = 50, time = 0, track, showSunRing = false, interior = null, pulseScale = 1, hz = null, binary = null, systemFrame = null, free: freeSpec = null, cue = null }) {
      if (freeSpec && FREE[freeSpec.kind]) return renderFree(freeSpec, time);
      freeTime = undefined;
      if (lastView?.startsWith?.("free:")) lastView = undefined;
      if (binary) return renderBinary(binary, time, bloom);
      stream.visible = disk.visible = blast.visible = binaryOrbit.visible = binaryOrbitA.visible = binaryNebula.visible = spiral.visible = gwGrid.visible = mergeFlash.visible = shocks[0].visible = shocks[1].visible = l1Mark.visible = streamHit.visible = false;
      if (lastView === "binary") { primary.group.scale.setScalar(1); secondary.group.scale.setScalar(1); controls.target.set(0, 0, 0); cutaway.group.position.set(0, 0, 0); secondary.material.clippingPlanes = null; secondary.material.needsUpdate = true; }
      const interiorView = view === "interior";
      const cutView = interiorView && interior && !interior.cloud && !interior.collapse && !interior.horizon;
      if (interiorView) view = "star";
      resize();
      primary.group.visible = true;
      const systemView = view === "system";
      const showCompare = !!compare && !systemView && !interiorView;
      const a = primary.update(state, view, bloom, time, camera);
      // cue: 다큐멘터리의 지금 대사 { star, chapter, beat, p, viz }. 고광도 청색 변광성의 출렁임·대분출·항성풍을 대사에 맞춘다
      const lbv = state.stage.key === "lbv" && cue && !cutView;
      if (lbv) {
        // 빛의 총량은 거의 그대로라, 부풀면 식어 누레지고 줄면 뜨거워져 푸르러진다
        const swing = Math.sin(time * 1.15) * 0.7 + Math.sin(time * 1.9 + 1) * 0.3, amp = cue.beat === 1 ? 0.17 : cue.viz === "eruption" ? 0.05 : 0.025;
        pulseScale *= 1 + amp * swing;
        const warm = THREE.MathUtils.clamp(amp * 3.4 * (swing + 0.5), 0, 0.8);
        primary.material.uniforms.tint.value.lerp(lbvWarm, warm);
        primary.glow.material.color.lerp(lbvWarm, warm);
        if (cue.viz === "eruption") primary.glow.material.opacity = Math.min(1, primary.glow.material.opacity + 0.7 * Math.exp(-cue.p * 5));
        primary.wind.mesh.visible = cue.viz === "balance" || cue.viz === "eruption";
        primary.wind.material.uniforms.uStrength.value = cue.viz === "balance" ? 1.3 : 0.7;
        primary.wind.material.uniforms.uTime.value = time * 0.8;
      }
      const homK = !lbv || cue.star !== "eta-carinae" ? 0 : cue.viz === "eruption" ? 1 - (1 - smooth(0.04, 0.85, cue.p)) ** 1.6 : cue.viz === "balance" ? 1 : 0;
      const homSize = a.radius * (1 + 3.1 * homK);
      homunculus.update({ size: homSize, opacity: homK > 0 ? (0.25 + 0.75 * smooth(0, 0.3, homK)) * (cue.viz === "balance" ? 0.75 : 1) : 0 }, time, ratio * height / 700);
      if (pulseScale !== 1) { primary.mesh.scale.multiplyScalar(pulseScale); a.radius *= pulseScale; }
      setClip(!!cutView);
      cutaway.group.visible = !!cutView;
      let labels = null;
      if (cutView) {
        cutaway.update(interior, a.radius, time);
        primary.glow.material.opacity *= 0.25;
        primary.group.children.forEach(c => { if (c.material?.uniforms?.strength) c.visible = false; }); // 바람 껍질
        primary.pulsar.group.visible = false; primary.corona.mesh.visible = false;
      }
      let b = { radius: 0, extent: 0 };
      secondary.group.visible = showCompare;
      if (showCompare) b = secondary.update(compare, view, bloom, time, camera);
      // 단면 보기는 빛무리를 그리지 않으니 별 크기에 맞춰 잡는다(백색왜성은 겉모습용으로 넓혀 둔 범위를 쓰지 않는다)
      const e1 = cutView && ["whiteDwarf", "heliumWhiteDwarf"].includes(state.stage.key) ? a.radius : a.extent;
      const e2 = b.extent;
      const gap = showCompare ? (e1 + e2) * 1.25 + 0.3 : 0;
      primary.group.position.set(showCompare ? -gap * e2 / (e1 + e2 || 1) - 0.15 : 0, 0, 0);
      secondary.group.position.set(showCompare ? gap * e1 / (e1 + e2 || 1) + 0.15 : 0, 0, 0);

      const fx = cutView ? effectsFor({ ...state, stage: { key: "main" }, fraction: 1 }, null, view) : effectsFor(state, track, view);
      nebula.visible = fx.nebula > 0.003;
      nebula.scale.setScalar(fx.nebulaSize || 1);
      nebula.scale.y *= 0.82;
      nebula.material.uniforms.opacity.value = fx.nebula;
      nebula.material.uniforms.time.value = time;
      nebulaDetail.update({ size: fx.nebulaSize, opacity: fx.nebula }, time);
      remnant.visible = fx.remnant > 0.003;
      remnant.scale.setScalar(fx.remnantSize || 1);
      remnant.material.uniforms.opacity.value = fx.remnant * 1.6;
      if (primary.pulsar.group.visible && remnant.visible) primary.pulsar.update(time, Math.max(fx.remnantSize * 0.35, 0.5));
      remnant.material.uniforms.time.value = time;
      let fxExtent = Math.max(nebula.visible ? fx.nebulaSize : 0, remnant.visible ? fx.remnantSize : 0, homK > 0 ? a.radius * 3.7 : 0);
      nursery.points.visible = !!fx.nursery;
      mist.points.visible = state.stage.key === "cloud" && !cutView;
      if (mist.points.visible && fx.nursery) mist.update({ time, pixel: ratio * height / 700, collapse: fx.nursery.collapse, fade: 1, radius: fx.nursery.cloudRadius });
      if (fx.nursery) {
        const n = fx.nursery;
        const u = nursery.uniforms;
        u.time.value = time; u.collapse.value = n.collapse; u.envelope.value = n.envelope; u.rings.value = n.rings;
        u.fade.value = n.fade; u.cloudRadius.value = n.cloudRadius; u.inner.value = n.inner; u.outer.value = n.outer;
        u.pixel.value = renderer.getPixelRatio() * height / 700;
        fxExtent = Math.max(fxExtent, n.collapse < 1 ? n.cloudRadius * (1 - 0.5 * smooth(0.3, 1, n.collapse)) : n.outer * (n.fade > 0.3 ? 1 : 0.4));
      }
      jets.group.visible = fx.jets > 0.01;
      jets.material.uniforms.opacity.value = fx.jets;
      jets.material.uniforms.time.value = time;
      jets.group.scale.setScalar(systemView ? 1.2 : 2.2);
      // 분자운 단계: 중심핵이 서서히 밝아진다 / 초신성: 섬광
      if (state.stage.key === "cloud") {
        primary.glow.scale.setScalar((systemView ? 0.3 : 1.2) * (0.3 + fx.core));
        primary.glow.material.opacity = 0.15 + 0.6 * fx.core;
      }
      if (state.stage.key === "protostar" && fx.emerge < 1) {
        const g = fx.emerge;
        const r0 = primary.mesh.scale.x;
        primary.mesh.scale.setScalar(r0 * Math.max(0.03, g));
        primary.haze.scale.multiplyScalar(Math.max(0.03, g));
        // 분자운 끝의 중심핵 빛에서 이어지도록
        const coreScale = (systemView ? 0.3 : 1.2) * 1.3;
        primary.glow.scale.setScalar(THREE.MathUtils.lerp(coreScale, primary.glow.scale.x, g));
        primary.glow.material.opacity = THREE.MathUtils.lerp(0.75, primary.glow.material.opacity, g);
      }
      if (state.stage.key === "supernova") {
        const p = fx.progenitor || 1;
        primary.mesh.visible = fx.core > 0.01;
        primary.mesh.scale.setScalar(p * Math.max(0.02, fx.core));
        primary.material.uniforms.tint.value.setRGB(1, 0.85, 0.7);
        primary.glow.material.color.setRGB(1, 0.96, 0.9);
        primary.glow.scale.setScalar(p * (2.5 + 9 * fx.flash));
        primary.glow.material.opacity = Math.min(1, 0.3 + fx.flash);
        fxExtent = Math.max(fxExtent, p * 1.4);
      }

      // 태양 크기 기준 점선(항성 보기)
      const sunVisual = visualRadius(1, view);
      sunRing.line.visible = showSunRing && !systemView && !cutView && Math.abs(Math.log10(Math.max(state.radius, 1e-6))) > 0.15 && state.stage.key !== "cloud";
      sunRing.line.position.copy(primary.group.position);
      sunRing.line.scale.setScalar(sunVisual);
      sunRing.line.quaternion.copy(camera.quaternion);

      planetSystem.visible = systemView && !!planets;
      hzBand.visible = systemView && !!hz;
      if (hzBand.visible) {
        hzBand.scale.setScalar(hz.outer);
        hzMaterial.uniforms.inner.value = hz.inner / hz.outer;
      }
      let target = systemView ? 2.2 : Math.max(Math.max(e1, fxExtent), e2) * (showCompare ? 2.2 : 1) * 4.2 + gap * 0.9;
      if (!systemView && !showCompare && sunRing.line.visible) target = Math.max(target, sunVisual * 3.6);
      // 거성으로 부푸는 단계: 카메라가 별을 따라 물러나면 커지는 게 안 보인다 → 단계가 끝날 때의 크기로 미리 잡아 두고 별이 화면을 채워 가게 한다
      const endR = state.stage.endState?.r;
      // 단계 시작에 끝 크기만큼 멀리 물러나(줌아웃) 그 자리에 고정 → 멀리서 별이 부푸는 모습을 지켜본다
      const growing = !systemView && !showCompare && endR && ["redGiant", "redSupergiant", "agb"].includes(state.stage.key);
      if (growing) target = visualRadius(endR, view) * 4.2;
      // 행성상 성운: 성운을 따라 카메라가 물러나면 퍼지는 게 안 보이고 가운데 별만 줄어드는 것처럼 보인다
      // → 끝 크기에 맞춰 먼저 줌아웃해 두고, 그 자리에서 성운이 바깥으로 퍼져 나가게 한다
      if (!systemView && !showCompare && fx.nebulaEnd) target = fx.nebulaEnd * 5.2;
      if (cutView) target *= 1.45;
      if (systemView && planets) {
        ensurePlanets(planets);
        let outer = 0;
        planets.forEach((p, i) => {
          const { ring, body } = planetMeshes[i];
          const alive = p.engulfedAge == null;
          ring.scale.setScalar(p.orbit);
          ring.material.opacity = alive ? 0.32 : 0.06;
          const angle = p.angle + time * 0.6 / p.orbit ** 1.5;
          body.position.set(Math.cos(angle) * p.orbit, 0, Math.sin(angle) * p.orbit);
          body.scale.setScalar(0.012 * p.size + 0.006);
          body.visible = alive;
          outer = Math.max(outer, p.orbit);
        });
        target = Math.max(outer * 2.6, a.radius * 3.2, fxExtent * 2.4);
      }
      if (systemView && hz && !systemFrame) target = Math.max(target, hz.outer * 2.4);
      // 다큐멘터리: 별이 안쪽 행성 궤도를 삼키는 장면은 안쪽 궤도에 맞춰 잡는다
      if (systemView && systemFrame) target = systemFrame * 2.4;
      target *= Math.max(1, 1 / camera.aspect);
      const viewKey = cutView ? "interior" : view;
      if (lastView !== viewKey) {
        // 단면 보기: 잘린 팔분공간이 정면으로 보이는 방향에서 본다
        // 보기가 바뀌면 방향을 순간이동하지 않고 천천히 돌린다(거리도 아래에서 부드럽게 따라간다)
        if (viewKey === "interior") turnGoal = new THREE.Vector3(1.25, 1.05, 1.45).normalize();
        else if (lastView === "interior" || lastView === "binary") turnGoal = new THREE.Vector3(0, 1.45, 3.25).normalize();
        if (lastView === undefined || lastView === "binary") { if (turnGoal) camera.position.copy(turnGoal); camera.position.setLength(target); framing = target; turnGoal = null; }
        lastView = viewKey;
      }
      if (turnGoal) {
        const dir = camera.position.clone().normalize();
        if (dir.angleTo(turnGoal) < 0.01) turnGoal = null;
        else camera.position.copy(dir.lerp(turnGoal, 0.06).normalize().multiplyScalar(framing));
      }
      // 단계가 바뀌면 조금 더 빨리 다시 잡는다. 사용자가 확대/축소한 비율은 유지.
      const rate = 0.06;
      lastKey = state.stage.key;
      const next = framing + (target - framing) * rate;
      camera.position.multiplyScalar(next / framing);
      framing = next;
      controls.minDistance = systemView ? Math.max(a.radius * 1.3, 0.05) : Math.max(a.radius, b.radius) * 1.4;
      // 최대 거리는 지금 카메라가 있는 거리(framing)도 포함해 잡는다. 목표만 기준으로 하면 멀리서 가까운 장면으로
      // 넘어올 때(행성상 성운 → 백색왜성) 카메라가 한 번에 잘려 당겨지고, 줌 비율 계산과 어긋나 별 안까지 들어가 버린다
      controls.maxDistance = Math.max(Math.max(target, framing) * 6, controls.minDistance * 2);
      controls.update();
      fitNear();
      flushBakes(renderer);
      renderer.render(scene, camera);
      if (cutView) labels = cutaway.project(camera, width, height);
      return { fx, labels };
    },
    canvas: renderer.domElement,
    prepare,
    dispose() {
      disposed = true;
      renderer.domElement.removeEventListener("webglcontextrestored", restored);
      controls.dispose();
      for (const k in free) free[k].mod.dispose();
      primary.dispose();
      secondary.dispose();
      nebula.material.dispose();
      nursery.dispose(); mist.dispose(); homunculus.dispose(); nebulaDetail.dispose();
      jets.dispose();
      remnant.material.dispose();
      sunRing.dispose();
      cutaway.dispose();
      hzBand.geometry.dispose(); hzMaterial.dispose();
      streamGeometry.dispose(); stream.material.dispose(); streamHit.material.dispose(); diskGeometry.dispose(); disk.material.dispose();
      blast.geometry.dispose(); blast.material.dispose(); binaryNebula.material.dispose(); spiralGeometry.dispose(); spiralMaterial.dispose(); gwGridGeometry.dispose(); gwMaterial.dispose(); gwTex.dispose(); mergeFlash.material.dispose(); shockMat.dispose(); shocks.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); l1Texture.dispose(); l1Mark.material.dispose(); binaryOrbit.geometry.dispose(); binaryOrbit.material.dispose();
      for (const { ring, body } of planetMeshes) { ring.material.dispose(); body.material.dispose(); }
      ringGeometry.dispose();
      shellGeometry.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
      geometry.dispose();
      glowTexture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      renderer.forceContextLoss();
    },
  };
}
