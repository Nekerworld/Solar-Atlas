import * as THREE from "three";
import { isSuperLowQuality } from "../data/preferences";
import { NOISE_GLSL } from "./genesisEffects";
import { drawAtLowRes } from "./genesisBake";

// 초신성 장의 3D 장면: 철 핵 붕괴 → 되튐과 충격파 → 멈춘 충격파와 중성미자 → 되살아난 충격파 → 바깥층 방출 → 잔광.
// 장면 순서를 하나의 시간축 T(0~6)로 이어, 자막이 바뀌어도 장면이 끊기지 않게 한다.
// 크기는 보기 좋게 과장했다(실제 비율 아님: 실제 철 핵은 별 반지름의 수만 분의 1).
export const SN_MODES = ["collapse", "bounce", "neutrino", "revive", "explode", "glow"];

const ADD_ONLY = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const vertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPix, uGrow;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uGrow * uPix * 950.0 / -mv.z;
    vColor = aColor;
    vAlpha = aAlpha;
  }`;
const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = 1.0 - smoothstep(0.2, 0.5, d);
    float glow = exp(-d * d * 4.0) * 0.7;
    float a = min(1.0, core + glow) * vAlpha;
    gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.15) * a, a);
  }`;
// 빛나는 껍질(충격파 등): 가장자리가 밝은 투명 구
const shellVertex = /* glsl */ `
  varying float vRim;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vRim = 1.0 - abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }`;
const shellFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOp, uPow;
  varying float vRim;
  void main() {
    float a = pow(vRim, uPow) * uOp;
    gl_FragColor = vec4(uColor * a, a);
  }`;

// 충격파 안쪽의 뜨거운 기체: 광선을 따라가며 빛을 더한다(단위 구 안).
//   멈춘 충격파: 중성미자가 데운 거품이 솟고 식은 기체가 가라앉는 대류   폭발 뒤: 원소 층마다 색이 다른 손가락 모양 분출물
const gasVertex = /* glsl */ `
  varying vec3 vP, vO;
  void main() { vP = position; vO = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const gasFragment = /* glsl */ `
  uniform float uTime, uGas, uLayer, uCore, uStrip, uHeat;
  varying vec3 vP, vO;
  ${NOISE_GLSL}
  void main() {
    vec3 rd = normalize(vP - vO), ro = vP;
    float b = dot(ro, rd), far = -2.0 * b;                       // 단위 구 앞면에서 뒷면까지
    if (far <= 0.0) discard;
    float disc = b * b - dot(ro, ro) + uCore * uCore;
    if (disc > 0.0) far = min(far, -b - sqrt(disc));             // 핵에 가려지는 뒤쪽은 뺀다
    float dt = far / float(STEPS), t = dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 sum = vec3(0.0);
    for (int i = 0; i < STEPS; i++, t += dt) {
      vec3 p = ro + rd * t; float r = length(p); vec3 d = p / max(r, 0.001);
      float big = snoise(d * 2.3 + vec3(0.0, uTime * 0.05 * (1.0 - uLayer), r * 1.6 - uTime * 0.25 * (1.0 - uLayer)));
      float fine = snoise(d * 7.0 + vec3(r * 2.2, 0.0, big));
      float n = big * 0.62 + fine * 0.38;
      float f = r + n * mix(0.1, 0.13, uLayer);                  // 울퉁불퉁한 경계
      float edge = 1.0 - smoothstep(0.86, 0.98, f);
      // 충격파 안쪽의 대류
      float plume = smoothstep(-0.25, 0.75, n);
      vec3 hot = mix(vec3(1.0, 0.3, 0.1), mix(vec3(1.0, 0.72, 0.36), vec3(0.75, 0.86, 1.0), smoothstep(0.55, 0.15, r)), plume);
      vec3 a = hot * (0.25 + 1.5 * plume * plume) * (0.7 + 1.1 * uHeat) * edge;
      // 흩어지는 원소 층: 규소(노랑) → 산소(파랑) → 헬륨(보라) → 수소(붉은빛)
      vec3 c = mix(vec3(1.0, 0.8, 0.34), vec3(0.32, 0.6, 1.0), smoothstep(0.38, 0.46, f));
      c = mix(c, vec3(0.68, 0.45, 1.0), smoothstep(0.53, 0.61, f));
      c = mix(c, vec3(1.0, 0.34, 0.24) * (1.0 - uStrip), smoothstep(0.68, 0.76, f));
      float knots = pow(clamp(0.46 + 0.7 * n, 0.0, 1.0), 2.8);
      vec3 l = c * knots * 3.2 * smoothstep(0.2, 0.36, f) * edge;
      sum += mix(a, l, uLayer) * dt;
    }
    sum = 1.0 - exp(-sum * uGas);
    gl_FragColor = vec4(sum, 0.0);
  }`;

// 철 핵: 고정된 빛(왼쪽 위)으로 둥근 면이 드러나게 음영을 넣고, 가장자리는 어둡게, 뜨거워지면 스스로 빛난다
const coreVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vP = position;
    gl_Position = projectionMatrix * mv;
  }`;
const coreFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uHot, uTime, uDark;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float n3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    vec3 L = normalize(vec3(-0.55, 0.65, 0.6));
    float diff = max(dot(vN, L), 0.0);
    float spec = pow(max(dot(reflect(-L, vN), vV), 0.0), 24.0);
    float grain = n3(vP * 7.0) * 0.6 + n3(vP * 17.0) * 0.4;
    vec3 iron = uColor * (0.75 + 0.5 * grain);
    vec3 col = iron * (0.12 + 0.95 * diff) + vec3(0.9, 0.85, 0.8) * spec * 0.55;
    // 짓눌리며 달아오른다(붕괴 막바지 → 되튐 뒤 하얗게)
    float rim = 1.0 - max(dot(vN, vV), 0.0);
    col = mix(col, vec3(1.0, 0.55, 0.25) * (0.6 + 0.4 * diff), uHot * 0.5 * (1.0 - uHot));
    col = mix(col, vec3(0.9, 0.96, 1.0), smoothstep(0.75, 1.0, uHot));
    col += vec3(1.0, 0.6, 0.3) * pow(rim, 3.0) * uHot * 0.6;
    // 블랙홀로: 되떨어진 물질에 짓눌려 빛이 빠져나오지 못한다(가장자리만 잠깐 달아오름)
    col = mix(col, vec3(1.0, 0.5, 0.2) * pow(rim, 4.0) * (1.0 - uDark * 0.7), uDark);
    gl_FragColor = vec4(col, 1.0);
  }`;

// 양파 껍질 층: [안쪽 반지름, 바깥 반지름, 색, 입자 수]
const LAYERS = [
  { r0: 0.38, r1: 0.55, color: [1, 0.86, 0.42], n: 520 },   // 규소
  { r0: 0.55, r1: 0.8, color: [0.45, 0.7, 1], n: 700 },     // 산소
  { r0: 0.8, r1: 1.05, color: [0.75, 0.55, 1], n: 700 },    // 헬륨
  { r0: 1.05, r1: 1.6, color: [1, 0.42, 0.3], n: 900 },     // 수소 바깥층
];
const NEU = 420;

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = x => 1 - (1 - clamp01(x)) ** 3;

// 시간축 T 위의 값들
const coreR = T => (T < 1 ? 0.24 - 0.19 * clamp01(T) ** 2.2 : 0.05);
function shockR(T, time) {
  if (T < 1) return 0;
  if (T < 2) return 0.06 + 0.42 * easeOut(T - 1);
  if (T < 3) return 0.48 + 0.02 * Math.sin(time * 7);              // 멈춰 선 충격파
  if (T < 4) return 0.48 + 1.35 * smooth(0, 1, T - 3);              // 되살아나 바깥층을 뚫고 나간다
  return 1.83 + 1.1 * (T - 4);
}

export function createSupernova(glowTexture) {
  const group = new THREE.Group();
  let seed = 7717;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const unit = () => { const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
  const disposables = [];
  const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
  const sprite = color => { const m = keep(new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); const s = new THREE.Sprite(m); group.add(s); return s; };

  // 철 핵과 그 빛
  const sphereGeo = keep(new THREE.SphereGeometry(1, 48, 32));
  const coreU = { uColor: { value: new THREE.Color(0x9a9088) }, uHot: { value: 0 }, uTime: { value: 0 }, uDark: { value: 0 } };
  const coreMat = keep(new THREE.ShaderMaterial({ uniforms: coreU, vertexShader: coreVertex, fragmentShader: coreFragment }));
  const core = new THREE.Mesh(sphereGeo, coreMat);
  group.add(core);
  const coreGlow = sprite(0xdff0ff);
  const heat = sprite(0xff9a4a);    // 중성미자가 데우는 충격파 안쪽
  const envGlow = sprite(0xff5a36); // 별의 붉은 바깥층
  const flash = sprite(0xfff3e0);
  const cloud = sprite(0xffd9a8);   // 잔광

  // 충격파 껍질
  const shellU = { uColor: { value: new THREE.Color(1, 0.8, 0.55) }, uOp: { value: 0 }, uPow: { value: 3 } };
  const shellMat = keep(new THREE.ShaderMaterial({ uniforms: shellU, vertexShader: shellVertex, fragmentShader: shellFragment, transparent: true, depthWrite: false, ...ADD_ONLY }));
  const shock = new THREE.Mesh(sphereGeo, shellMat);
  group.add(shock);

  const gasU = { uTime: { value: 0 }, uGas: { value: 0 }, uLayer: { value: 0 }, uCore: { value: 0.1 }, uStrip: { value: 0 }, uHeat: { value: 0 } };
  const gasMat = keep(new THREE.ShaderMaterial({ defines: { STEPS: isSuperLowQuality() ? 10 : 22 }, uniforms: gasU, vertexShader: gasVertex, fragmentShader: gasFragment, transparent: true, depthWrite: false, ...ADD_ONLY }));
  const gas = new THREE.Mesh(sphereGeo, gasMat); keep(drawAtLowRes(gas));
  group.add(gas);

  // 층 입자
  const total = LAYERS.reduce((s, l) => s + l.n, 0);
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3), size = new Float32Array(total), alpha = new Float32Array(total);
  const dir = [], r0 = new Float32Array(total), hash = new Float32Array(total), outer = new Uint8Array(total);
  let i = 0;
  for (const [li, L] of LAYERS.entries()) for (let k = 0; k < L.n; k++, i++) {
    dir.push(unit());
    r0[i] = L.r0 + (L.r1 - L.r0) * Math.cbrt(rnd());
    hash[i] = rnd();
    outer[i] = li === LAYERS.length - 1 ? 1 : 0;
    col.set(L.color, i * 3);
    size[i] = (outer[i] ? 0.014 : 0.02) * (0.7 + rnd() * 0.6);
  }
  const ptsGeo = keep(new THREE.BufferGeometry());
  ptsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  ptsGeo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  ptsGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  ptsGeo.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  const ptsMat = keep(new THREE.ShaderMaterial({ uniforms: { uPix: { value: 1 }, uGrow: { value: 1 } }, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, ...ADD_ONLY }));
  const pts = new THREE.Points(ptsGeo, ptsMat);
  pts.frustumCulled = false;
  group.add(pts);

  // 중성미자: 핵에서 사방으로, 모든 것을 그대로 뚫고 나간다
  const nPos = new Float32Array(NEU * 3), nCol = new Float32Array(NEU * 3), nSize = new Float32Array(NEU), nAlpha = new Float32Array(NEU);
  const nDir = [], nPhase = new Float32Array(NEU);
  for (let k = 0; k < NEU; k++) { nDir.push(unit()); nPhase[k] = rnd(); nCol.set([0.75, 0.92, 1], k * 3); nSize[k] = 0.008 + rnd() * 0.006; }
  const neuGeo = keep(new THREE.BufferGeometry());
  neuGeo.setAttribute("position", new THREE.BufferAttribute(nPos, 3));
  neuGeo.setAttribute("aColor", new THREE.BufferAttribute(nCol, 3));
  neuGeo.setAttribute("aSize", new THREE.BufferAttribute(nSize, 1));
  neuGeo.setAttribute("aAlpha", new THREE.BufferAttribute(nAlpha, 1));
  const neuMat = keep(new THREE.ShaderMaterial({ uniforms: { uPix: { value: 1 }, uGrow: { value: 1 } }, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, ...ADD_ONLY }));
  const neu = new THREE.Points(neuGeo, neuMat);
  neu.frustumCulled = false;
  group.add(neu);

  let shownT = null;

  let darkV = 0; // 블랙홀로 무너지는 정도(되떨어짐 자막 동안 서서히)
  return {
    group,
    reset() { shownT = null; darkV = 0; },
    update(spec, time, dt, pixelRatio = 1) {
      const k = Math.max(0, SN_MODES.indexOf(spec.mode));
      const goal = k + clamp01(spec.p ?? 0);
      // 앞뒤로 장을 옮길 때는 순간 이동하지 않고 빠르게 따라간다
      shownT = shownT === null ? goal : shownT + (goal - shownT) * Math.min(1, dt * 6);
      const T = shownT;
      ptsMat.uniforms.uPix.value = neuMat.uniforms.uPix.value = pixelRatio;
      // 폭발 뒤 흩어진 층은 알갱이를 키워 색이 보이게 한다
      ptsMat.uniforms.uGrow.value = 1 + 1.8 * smooth(4, 4.6, T);
      // 폭발 뒤로는 카메라가 물러나듯 장면 전체를 줄여, 날아가는 바깥층을 화면 안에 담는다
      group.scale.setScalar(1 / (1 + 0.75 * Math.max(0, T - 4)));

      // 핵: 무너지며 작아지고, 되튄 뒤로는 뜨겁고 촘촘한 원시 중성자별
      const cr = coreR(T);
      core.scale.setScalar(cr);
      const hot = smooth(0.85, 1.1, T);
      coreU.uHot.value = smooth(0.55, 1.1, T);
      core.rotation.y = time * 0.15;
      coreGlow.scale.setScalar(cr * 2.6 + hot * 0.45);
      // 변형: bh = 남은 핵이 블랙홀이 됨(폭발 뒤 되떨어진 물질로), stripped = 수소 바깥층이 이미 벗겨진 별
      const variant = spec.variant ?? "";
      darkV += ((variant.includes("fall") ? 1 : 0) - darkV) * Math.min(1, dt * 0.7);
      const bh = darkV;
      const stripped = variant.includes("stripped");
      coreU.uDark.value = bh;
      coreGlow.material.opacity = (0.25 + 0.75 * hot) * (1 - bh);

      // 붕괴 동안 안쪽으로 빨려 드는 흐름
      const fall = T < 1 ? clamp01(T) ** 2 : 1;
      const S = shockR(T, time);
      const blast = Math.max(0, T - 4);
      // 폭발 뒤: 겹친 껍질은 정면에서 서로 덮여 색이 섞인다 → 껍질 가장자리(시선과 직각인 부분)만 밝혀 층마다 색 고리로 보이게 한다
      const view = this.viewDir ?? (this.viewDir = new THREE.Vector3(0, 0.9, 3.6).normalize());
      const limbOn = smooth(4, 4.5, T);
      for (let n = 0; n < total; n++) {
        const h = hash[n];
        const pull = outer[n] ? 0.02 : 0.22 * Math.min(1, 0.6 / r0[n]);
        let r = Math.max(cr + 0.03 + 0.04 * h, r0[n] - pull * fall);
        // 충격파가 지나간 물질은 그 바깥 가장자리로 밀려난다
        if (S > r) r = S * (0.86 + 0.16 * h);
        // 폭발: 층마다 속도가 달라(바깥층일수록 빠르게) 양파 층이 차례대로 겹친 껍질로 퍼져 나간다
        const layered = S * (0.3 + 0.7 * (r0[n] - 0.38) / 1.22) * (0.97 + 0.06 * h);
        r = r + (layered - r) * smooth(3.9, 4.35, T);
        // 붕괴 중엔 안쪽 물질이 조금 떨린다(쏟아지는 느낌)
        const wob = T < 1.2 && !outer[n] ? 0.006 * Math.sin(time * 9 + h * 40) * fall : 0;
        const d = dir[n];
        pos[n * 3] = d[0] * (r + wob); pos[n * 3 + 1] = d[1] * (r + wob); pos[n * 3 + 2] = d[2] * (r + wob);
        const facing = Math.abs(d[0] * view.x + d[1] * view.y + d[2] * view.z);
        const limb = 1 - limbOn + limbOn * (0.12 + 2 * (1 - facing) ** 2);
        alpha[n] = (outer[n] ? (stripped ? 0 : 0.6) : 1) * (1 - smooth(4.9, 6, T) * 0.6) * limb;
      }
      ptsGeo.attributes.position.needsUpdate = true;
      ptsGeo.attributes.aAlpha.needsUpdate = true;

      // 충격파 껍질
      shock.visible = T > 1;
      shock.scale.setScalar(Math.max(0.01, S));
      shellU.uOp.value = smooth(1, 1.15, T) * (1 - smooth(4.4, 5.2, T)) * (T > 2 && T < 3 ? 0.55 : 0.9);
      shellU.uColor.value.setRGB(1, 0.78 + 0.1 * smooth(3, 4, T), 0.5 + 0.2 * smooth(3, 4, T));

      // 충격파 안쪽 기체: 퍼질수록 옅어지고, 잔광 때도 희미하게 남는다
      gas.scale.setScalar(Math.max(0.01, S * 1.04));
      gasU.uTime.value = time;
      gasU.uCore.value = Math.min(0.9, cr / Math.max(0.01, S * 1.04));
      gasU.uLayer.value = smooth(3.7, 4.5, T);
      gasU.uStrip.value = stripped ? 1 : 0;
      gasU.uHeat.value = smooth(1.9, 2.6, T);
      gasU.uGas.value = smooth(1.02, 1.3, T) * (1.05 - 0.62 * smooth(3.6, 4.3, T) - 0.17 * smooth(4.9, 6, T));
      gas.visible = gasU.uGas.value > 0.01;

      // 중성미자 흐름: 되튐 직후부터 폭발까지
      const nVis = smooth(1.6, 2.1, T) * (1 - smooth(4.6, 5.4, T));
      for (let n = 0; n < NEU; n++) {
        const u = (time * 0.9 + nPhase[n]) % 1;
        const r = cr + u * 2.4;
        const d = nDir[n];
        nPos[n * 3] = d[0] * r; nPos[n * 3 + 1] = d[1] * r; nPos[n * 3 + 2] = d[2] * r;
        nAlpha[n] = nVis * (1 - u) * 0.9;
      }
      neuGeo.attributes.position.needsUpdate = true;
      neuGeo.attributes.aAlpha.needsUpdate = true;
      neu.visible = nVis > 0.001;

      // 충격파 안쪽이 데워진다
      heat.scale.setScalar(Math.max(0.1, S) * 2.4);
      heat.material.opacity = smooth(2.5, 3.2, T) * (1 - smooth(3.8, 4.15, T)) * 0.55;

      // 별의 붉은 바깥층 빛: 폭발과 함께 흩어진다
      envGlow.scale.setScalar(3.6 + 2 * blast);
      envGlow.material.color.set(stripped ? 0x8fb4ff : 0xff5a36); // 벗겨진 별은 뜨겁고 푸른 표면
      envGlow.material.opacity = (stripped ? 0.14 : 0.22) * (1 - smooth(3.8, 4.2, T));

      // 섬광과 잔광
      flash.scale.setScalar(2 + 7 * smooth(4, 4.4, T));
      flash.material.opacity = smooth(3.85, 4.1, T) * (1 - smooth(4.15, 4.7, T));
      cloud.scale.setScalar(2 + 2.5 * smooth(4, 6, T));
      cloud.material.opacity = smooth(4.6, 5.4, T) * (1 - smooth(5.7, 6.2, T) * 0.5) * 0.12;
    },
    dispose() { disposables.forEach(d => d.dispose()); },
  };
}
