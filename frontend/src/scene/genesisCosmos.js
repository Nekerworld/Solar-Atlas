import * as THREE from "three";
import { isSuperLowQuality } from "../data/preferences";
import { MICRO_MODES, createMicro } from "./genesisMicro";
import { NOISE_GLSL } from "./genesisEffects";
import { createBaked } from "./genesisBake";
import { createBirthplace, createLightWaves, createMolecules, createSpaceSheet, createWeb } from "./genesisDawn";

// '우주의 시작' 3D 장면. 부분 장면(genesisDawn.js·genesisMicro.js)의 세기를 모드에 맞춰 섞는다:
//   inflation  끝없는 공간 격자가 부풂(중심이 없다)     seeds   격자 위의 잔물결이 우주 크기로 늘어나 얼어붙음
//   (미시 세계) quarkSoup ~ recombine: genesisMicro.js
//   cmbNow     하늘 전체의 배경복사와, 파장이 늘어나는 빛
//   dark       재결합의 주황빛이 식어 사라지고 옅은 수소 안개만 남음
//   web        암흑물질 그물과 그 줄기를 따라 흐르는 기체   molecule  수소화헬륨 이온·수소 분자
//   cooling    뭉쳐 뜨거워진 구름이 빛을 내보내며 식음      collapse  구름이 안쪽부터 무너짐(아직 별이 아니다)
//   firstStars 가운데 별이 켜지고, 물러나며 다른 별도 켜짐    reion    별마다 이온화 거품이 부풀어 합쳐짐
//   now        성운들 사이에서 분자운 하나로 다가감(별 이야기로 이어짐)
// 모드 사이의 변화는 목표값으로 부드럽게 따라간다(갑자기 바뀌지 않게).
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const BASE = {
  sheet: 0, zoom: 0, stretch: 0.15, bump: 0, boil: 0, heat: 1, contrast: 0,
  cmb: 0, waves: 0, glow: 0, gr: 1, gg: 0.55, gb: 0.25,
  mist: 0, tr: 0.4, tg: 0.5, tb: 0.75, dm: 0, form: 0, gas: 0, gasVis: 0, scale: 1,
  cloud: 0, cloudR: 1.35, temp: 0.1, fall: 0, blow: 0, rays: 0, ember: 0, stars: 0, starVis: 0, ion: 0,
};
const T = o => ({ ...BASE, ...o });
const TARGETS = {
  void: () => T({}),
  // 장면 처음에는 촘촘한 격자가 있다가, 순식간에 부푼다(실제로는 최소 10²⁶배)
  inflation: p => T({ sheet: smooth(0.02, 0.16, p), zoom: 0.25 * p + 3.4 * smooth(0.28, 0.62, p), bump: 0.05, stretch: 0.16, boil: 1.6, glow: 0.12 + 0.4 * Math.exp(-(((p - 0.45) / 0.14) ** 2)), gg: 0.72, gb: 0.45 }),
  seeds: p => T({ sheet: 1.1, zoom: 3.65 + 0.7 * smooth(0.05, 0.75, p), bump: 0.09 + 0.5 * smooth(0.15, 0.75, p), stretch: 0.2 * 11 ** smooth(0.08, 0.75, p), boil: 1.8 * (1 - smooth(0.1, 0.6, p)), heat: 0.8, contrast: smooth(0.02, 0.4, p), glow: 0.06 }),
  // 미시 세계 뒤에 깔리는 빛: 우주가 식을수록 흰빛 → 주황 → 어둡게. 원자가 생기기 직전까지는 빛이 갇혀 온통 뿌옇다
  quarkSoup: () => T({ glow: 0.42, gg: 0.74, gb: 0.48 }),
  annihilation: p => T({ glow: 0.34 - 0.14 * p, gg: 0.68, gb: 0.42 }),
  hadron: () => T({ glow: 0.15, gg: 0.58, gb: 0.34 }),
  neutronFreeze: () => T({ glow: 0.1, gg: 0.52, gb: 0.3 }),
  nuclei: () => T({ glow: 0.09, gg: 0.5, gb: 0.28 }),
  nucleoEnd: () => T({ glow: 0.06, gg: 0.48, gb: 0.25 }),
  plasmaFog: () => T({ glow: 0.52, gg: 0.62, gb: 0.32 }),
  recombine: p => T({ glow: 0.52 - 0.34 * smooth(0.1, 0.75, p), gg: 0.62 - 0.14 * p, gb: 0.32 - 0.14 * p }),
  cmbNow: p => T({ cmb: 1, waves: 1 - 0.4 * smooth(0.9, 1, p) }),
  // 3000 K의 주황빛이 우주와 함께 늘어나 붉어지다가 보이지 않게 된다
  dark: p => T({ glow: 0.5 * (1 - smooth(0.05, 0.6, p)), gr: 1 - 0.35 * smooth(0, 0.5, p), gg: 0.42 * (1 - smooth(0, 0.35, p)) + 0.04, gb: 0.12 * (1 - smooth(0, 0.25, p)) + 0.02,
    mist: 0.75, tr: 0.75 - 0.42 * smooth(0.1, 0.7, p), tg: 0.42, tb: 0.25 + 0.42 * smooth(0.1, 0.7, p), dm: 0.12, gasVis: 0.16 }),
  web: p => T({ mist: 0.6 - 0.35 * p, tr: 0.3, tg: 0.4, tb: 0.68, dm: 0.12 + 0.88 * smooth(0, 0.3, p), form: smooth(0.02, 0.62, p), gas: smooth(0.4, 0.95, p), gasVis: 0.3 + 0.7 * smooth(0.35, 0.8, p) }),
  molecule: () => T({ mist: 0.35, tr: 0.25, tg: 0.35, tb: 0.65, dm: 0.1, form: 1, gas: 1, gasVis: 0.08, scale: 1.35 }),
  // 뭉치며 뜨거워졌다가(0~0.35), 수소 분자가 열을 빛으로 내보내며 식고 작아진다
  cooling: p => T({ mist: 0.16, tr: 0.25, tg: 0.3, tb: 0.6, dm: 0.5, form: 1, gas: 1, gasVis: 0.5, scale: 3, cloud: 1,
    cloudR: 1.5 - 0.35 * smooth(0, 0.3, p) - 0.35 * smooth(0.42, 0.95, p), temp: 0.15 + 0.85 * smooth(0.02, 0.3, p) - 0.95 * smooth(0.42, 0.92, p), rays: smooth(0.32, 0.5, p) * (1 - 0.6 * smooth(0.85, 1, p)) }),
  collapse: p => T({ mist: 0.1, tr: 0.25, tg: 0.3, tb: 0.6, dm: 0.3, form: 1, gas: 1, gasVis: 0.35, scale: 3, cloud: 1, cloudR: 0.8 + 0.15 * smooth(0, 0.2, p), temp: 0.05, fall: smooth(0.04, 0.95, p), rays: 0.25, ember: 0.6 * smooth(0.35, 1, p) ** 1.5 }),
  // 가운데 별이 먼저 켜져 둘레의 기체를 밀어내고, 멀리 물러나면 다른 매듭에서도 별이 켜진다
  firstStars: p => T({ mist: 0.25 + 0.55 * smooth(0.45, 0.8, p), tr: 0.62, tg: 0.4, tb: 0.34, dm: 0.4, form: 1, gas: 1, gasVis: 0.5, scale: 3 - 2 * smooth(0.42, 0.85, p),
    cloud: 1 - smooth(0.2, 0.6, p), cloudR: 0.95, temp: 0.05, fall: 1, blow: smooth(0.16, 0.75, p) * 1.6, ember: 0.6 * (1 - smooth(0.12, 0.3, p)), starVis: 1, stars: p < 0.45 ? 0.18 * smooth(0.06, 0.3, p) : 0.18 + 0.82 * smooth(0.5, 1, p) }),
  reion: p => T({ mist: 0.9, tr: 0.66, tg: 0.4, tb: 0.3, dm: 0.32 - 0.15 * p, form: 1, gas: 1, gasVis: 0.45, starVis: 1, stars: 1, ion: 1.04 * p ** 1.15 }),
  now: () => T({}),
};
// 비트 진행에 맞춰 정확히 움직여야 하는 값(뒤따라가며 늦지 않게)
const DIRECT = new Set(["zoom", "stretch", "bump", "form", "gas", "fall", "stars", "ion", "cloudR", "temp", "blow"]);

const cmbVertex = /* glsl */ `
  varying vec3 vDir;
  void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// 얼룩은 변하지 않으므로 하늘 전체를 한 장(등장방형)으로 구워 둔다. 색은 붙일 때 입힌다(8비트에서도 경계가 매끄럽게)
const cmbBake = /* glsl */ `
  float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  vec4 bake(vec2 uv) {
    float lon = (uv.x - 0.5) * 6.2831853, lat = (uv.y - 0.5) * 3.1415927; vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
    // 약 1도 크기의 얼룩이 가장 뚜렷하고, 큰 얼룩과 잔 얼룩이 옅게 섞인다
    float v = n(d * 8.0) * 0.16 + n(d * 34.0 + 5.0) * 0.44 + n(d * 78.0) * 0.26 + n(d * 170.0) * 0.14;
    return vec4(v);
  }`;
const cmbFragment = /* glsl */ `
  uniform float uOpacity;
  uniform sampler2D uSky;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float k = smoothstep(0.26, 0.74, texture2D(uSky, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5)).r);
    vec3 col = mix(vec3(0.10, 0.24, 0.72), vec3(0.62, 0.66, 0.66), smoothstep(0.1, 0.5, k));
    col = mix(col, vec3(0.92, 0.42, 0.16), smoothstep(0.5, 0.9, k));
    gl_FragColor = vec4(col * 0.75, uOpacity * 0.36);
  }`;
// 온 하늘을 고르게 채운 빛(뜨거운 우주의 백열, 재결합 뒤 식어 가는 빛)
// 고르게 칠하면 벽지처럼 보여서, 천천히 끓는 얼룩을 섞는다
const glowVertex = "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const glowFragment = `uniform vec3 uCol; uniform float uA, uT; varying vec3 vP; ${NOISE_GLSL}
  void main(){ vec3 q = vP * 2.2; float n = snoise(q + vec3(0., uT * .05, 0.)) * .5 + snoise(q * 2.3 + uT * .07) * .3 + snoise(q * 5.2 - uT * .06) * .2;
    float k = smoothstep(-.7, .8, n); gl_FragColor = vec4(mix(uCol * vec3(.85, .5, .36), uCol * vec3(1.08, 1.12, 1.25), k), uA * mix(.62, 1.3, k)); }`;

export function createCosmos() {
  const superLow = isSuperLowQuality();
  const group = new THREE.Group();
  const sheet = createSpaceSheet();
  const waves = createLightWaves();
  const web = createWeb();
  const molecules = createMolecules();
  const birth = createBirthplace();
  // 미시 세계(쿼크 ~ 원자): 그 장면 동안 우주 규모 장면은 물러난다
  const micro = createMicro();
  const cmbSky = createBaked(cmbBake, superLow ? 2048 : 4096, superLow ? 1024 : 2048, { mipmaps: false, repeatX: true });
  const cmbMaterial = new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 0 }, uSky: { value: cmbSky.texture } }, vertexShader: cmbVertex, fragmentShader: cmbFragment, side: THREE.BackSide, transparent: true, depthWrite: false });
  const cmb = new THREE.Mesh(new THREE.SphereGeometry(60, superLow ? 32 : 48, superLow ? 20 : 32), cmbMaterial);
  const glowMaterial = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 } }, vertexShader: glowVertex, fragmentShader: glowFragment, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(58, 24, 16), glowMaterial);
  group.add(cmb, glow, sheet.group, waves.group, web.group, molecules.group, micro.group, birth.group);

  const cur = { ...TARGETS.void() };
  let lastMode = null;
  let microVis = 0;

  return {
    group,
    // mode: 비트의 vizMode, p: 비트 안 진행(0–1), dt: 초
    update({ mode, p = 0 }, time, dt, pixelRatio, height = 900) {
      p = Math.min(1, Math.max(0, p));
      const isMicro = MICRO_MODES.has(mode);
      const target = (TARGETS[mode] ?? TARGETS.void)(p);
      // 처음 들어왔을 때(또는 처음부터 다시 볼 때)는 바로 그 상태로
      const snap = lastMode === null || (mode === "void" && lastMode !== "void");
      const k = snap ? 1 : 1 - Math.exp(-dt * 1.8), fast = snap ? 1 : 1 - Math.exp(-dt * 6);
      for (const key in target) cur[key] += (target[key] - cur[key]) * (DIRECT.has(key) ? fast : k);
      microVis += ((isMicro ? 1 : 0) - microVis) * k;
      micro.update({ mode, p, active: isMicro }, time, dt, pixelRatio);
      sheet.update({ ...cur, vis: cur.sheet * (1 - microVis) }, time, dt, pixelRatio);
      waves.update(cur.waves * cur.cmb, mode === "cmbNow" ? p : 1, time);
      web.update({ ...cur, tint: [cur.tr, cur.tg, cur.tb], zoom: cur.scale }, time, dt, pixelRatio);
      molecules.update(mode === "molecule", p, time, dt, pixelRatio, snap);
      birth.update(mode === "now", p, time, dt, pixelRatio, height, snap);
      cmbMaterial.uniforms.uOpacity.value = cur.cmb; cmb.visible = cur.cmb > 0.004; cmb.rotation.y = time * 0.008;
      glowMaterial.uniforms.uCol.value.setRGB(cur.gr, cur.gg, cur.gb); glowMaterial.uniforms.uA.value = cur.glow; glowMaterial.uniforms.uT.value = time; glow.visible = cur.glow > 0.004;
      lastMode = mode;
    },
    reset() { lastMode = null; microVis = 0; micro.reset(); },
    dispose() {
      cmb.geometry.dispose(); cmbMaterial.dispose(); cmbSky.dispose(); glow.geometry.dispose(); glowMaterial.dispose();
      for (const m of [sheet, waves, web, molecules, micro, birth]) m.dispose();
    },
  };
}
