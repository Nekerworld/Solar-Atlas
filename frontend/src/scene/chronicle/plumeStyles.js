// 발사 불꽃의 고증: 추진제마다 색·밝기·길이·충격파(마하 다이아몬드)·연기가 다르다.
// 길이·폭은 노즐 반지름(r) 기준. 고도가 오르면 대기압이 낮아져 불꽃이 길고 넓게 부푼다.
import * as THREE from "three";

export const PROPELLANTS = {
  // 고체(APCP, 알루미늄 첨가): 눈부신 흰-노랑 심부, 길고 불투명, 짙은 흰 연기
  solid: { core: "#fffdf2", mid: "#ffe08a", edge: "#ff9a3a", opacity: 1, length: 32, width: 1.45, diamonds: 0, gain: 1.5, tail: 0.8, smoke: "#ece9e2" },
  // 케로신/액체산소(RP-1): 주황-노랑, 노즐 바로 아래 가스발생기 그을음, 약한 다이아몬드
  kerolox: { core: "#fff4d2", mid: "#ffb04a", edge: "#e8641e", opacity: 0.9, length: 24, width: 1.55, diamonds: 0.25, soot: 0.35, gain: 1.5, tail: 0.9 },
  // 수소/액체산소: 거의 투명한 옅은 청보라, 또렷한 마하 다이아몬드
  hydrolox: { core: "#f3f0ff", mid: "#b7c4ff", edge: "#7d8cff", opacity: 0.42, length: 11, width: 1, diamonds: 0.9, gain: 1.1, tail: 1.4 },
  // RS-68(델타 IV): 수소지만 삭마 노즐이 타며 주황빛
  hydroloxAblative: { core: "#fff2d6", mid: "#ffb36b", edge: "#f07a35", opacity: 0.7, length: 15, width: 1.1, diamonds: 0.45, gain: 1.4, tail: 1.2 },
  // 하이퍼골릭(UDMH/N2O4·질산 계열): 반투명한 적주황, 붉은 갈색 끝
  hypergolic: { core: "#ffe1b8", mid: "#ff8f4d", edge: "#c8462b", opacity: 0.62, length: 17, width: 1.15, diamonds: 0.35, gain: 1.3, tail: 1.2 },
  // 메탄/액체산소(랩터): 해수면에서는 밝은 노랑-흰색과 충격파, 꼬리 끝은 옅은 보라
  methalox: { core: "#fff8ee", mid: "#ffd09a", edge: "#b48cff", opacity: 0.7, length: 15, width: 1.1, diamonds: 0.8, gain: 1.8, tail: 1.1 },
  // 알코올·가솔린/액체산소(V-2·레드스톤·고다드): 반투명 주황-노랑, 뚜렷한 다이아몬드
  alcohol: { core: "#fff3cf", mid: "#ffc066", edge: "#ff7a3a", opacity: 0.6, length: 13, width: 1, diamonds: 0.7, gain: 1.3, tail: 1.3 },
  // 과산화수소/케로신(블랙 애로): 거의 보이지 않는 옅은 노랑
  peroxide: { core: "#fffbe8", mid: "#ffe6a8", edge: "#ffd08a", opacity: 0.3, length: 8, width: 1, diamonds: 0.5, gain: 1, tail: 1.5 },
};

const SOOTY = new Set(["solid", "kerolox", "hypergolic", "hydroloxAblative"]);
const S = "solid", K = "kerolox", H = "hydrolox", HA = "hydroloxAblative", N = "hypergolic", M = "methalox", A = "alcohol", P = "peroxide";

// 발사체(모형 키) → 단별 추진제와 부스터 추진제. 단 순서는 아래에서 위로.
const LAUNCHERS = {
  goddard_1926: [A], v2_exterior: [A], mercury_redstone: [A],
  juno_i: [A, S, S, S],
  sputnik_8k71ps: [K, K, { boosters: K }], luna_8k72: [K, K, { boosters: K }], vostok_8k72k: [K, K, { boosters: K }],
  voskhod_11a57: [K, K, { boosters: K }], molniya_8k78: [K, K, K, { boosters: K }],
  "hangar-soyuz_fg": [K, K, { boosters: K }], "hangar-soyuz_stb": [K, K, K, { boosters: K }], "hangar-soyuz_2_1a": [K, K, K, { boosters: K }],
  atlas_agena_d: [K, N], atlas_centaur: [K, H], "hangar-atlas_lv3b": [K],
  "hangar-titan_ii_glv": [N, N], "hangar-diamant_a": [N, S, S], "hangar-lambda_4s": [S, S, S, S, { boosters: S }],
  "hangar-long_march_1": [N, N, S], proton_k: [N, N, N, K], proton_k_station: [N, N, N], proton_m_dm_03: [N, N, N, K],
  "hangar-black_arrow": [P, P], "hangar-kosmos_3m": [N, N], titan_iiie_centaur: [N, N, H, { boosters: S }],
  titanVoyager: [N, N, H, { boosters: S }], "hangar-slv_3": [S, S, S, S],
  ariane_1: [N, N, H], "hangar-ariane_42p": [N, N, H, { boosters: S }], "hangar-ariane_44p": [N, N, H, { boosters: S }],
  "hangar-shavit": [S, S, S], "hangar-discovery_sts41": [S, H], shuttle: [S, H],
  delta_ii_7925: [K, N, S, { boosters: S }], delta_ii_7925h: [K, N, S, { boosters: S }], delta_ii_7426: [K, N, S, { boosters: S }],
  titan_ivb_centaur: [N, N, H, { boosters: S }], "hangar-taurus": [S, S, S, S], mv: [S, S, S],
  "hangar-long_march_2f": [N, N, { boosters: N }], "hangar-long_march_2f_t1": [N, N, { boosters: N }],
  ariane_5_g_plus: [H, N, { boosters: S }], ariane_5_eca: [H, H, { boosters: S }], arianeWebb: [H, H, { boosters: S }],
  atlas551: [K, H, { boosters: S }], atlas541: [K, H, { boosters: S }], atlas411: [K, H, { boosters: S }], atlas_v_401: [K, H],
  hiia_202: [H, H, { boosters: S }], hiia_2022: [H, H, { boosters: S }],
  pslv_xl: [S, N, S, N, { boosters: S }], "hangar-safir": [N, N], "hangar-unha_3": [N, N, N],
  naro_kslv_i: [K, S], long_march_3b_e: [N, N, H, { boosters: N }], long_march_3a: [N, N, H],
  falcon_9: [K, K], falcon_9_demo2: [K, K], falcon_heavy: [K, K, { boosters: K }], "hangar-falcon_1": [K, K], "hangar-falcon_9_v1_0": [K, K],
  delta_iv_heavy: [HA, H, { boosters: HA }],
  "hangar-long_march_5": [H, H, N, { boosters: K }], "hangar-long_march_5b": [H, { boosters: K }],
  "hangar-eve_unity": [S], "hangar-new_shepard": [H], nuri_kslv_ii: [K, K, K],
  sls_block_1_orion: [H, H, { boosters: S }], ift5_starship_superheavy: [M, M], "hangar-m_3sii": [S, S, S, { boosters: S }],
  "hangar-electron": [K, K], lvm3: [N, H, { boosters: S }], lvm3m4: [N, H, { boosters: S }],
  saturn: [K, H, H], skylabSaturn: [K, H],
};

// 엔진 노드 이름으로 부스터 엔진을 가린다(SRB·외곽 부스터·R7 측면 블록)
const BOOSTER_ENGINE = /booster|srb|^engine_b\d/i;

/** 발사체 키와 단 번호(엔진 이름)로 추진제 이름을 고른다. 모르는 발사체는 케로신. */
export function propellantOf(launcher, stageIndex, engineName = "") {
  const table = LAUNCHERS[launcher];
  if (!table) return K;
  const options = typeof table.at(-1) === "object" ? table.at(-1) : {};
  const stages = table.filter(entry => typeof entry === "string");
  if (BOOSTER_ENGINE.test(engineName) && options.boosters) return options.boosters;
  return stages[Math.min(stageIndex, stages.length - 1)] ?? K;
}
export const boosterPropellant = launcher => {
  const table = LAUNCHERS[launcher];
  return (table && typeof table.at(-1) === "object" && table.at(-1).boosters) || propellantOf(launcher, 0);
};

// 한 발사 장면의 모든 불꽃이 공유하는 대기 상태(0 = 해수면, 1 = 진공)
export const plumeAtmosphere = { value: 0 };
export function setPlumeAltitude(km) {
  plumeAtmosphere.value = THREE.MathUtils.smoothstep(km, 4, 70);
}

// Shared launch surface in near-camera coordinates, including the near-pass rescale.
export const plumeGround = { enabled: false, local: new THREE.Plane(), parent: null, fade: 1 };
export const exhaustGroundUniforms = {
  uGround: { value: new THREE.Vector4(0, 0, 0, 1e9) },
  uGroundFade: { value: 1 },
};
const pointPixels = { value: 1 };
const pointLimits = { value: new THREE.Vector2(1, 1024) };
const viewPlane = new THREE.Plane();
const stageToView = new THREE.Matrix4();

export function updatePlumeGround(camera, pixelHeight, pointSizeRange) {
  const ground = exhaustGroundUniforms.uGround.value;
  if (!plumeGround.enabled || !plumeGround.parent) { ground.set(0, 0, 0, 1e9); return; }
  camera.updateMatrixWorld();
  plumeGround.parent.updateWorldMatrix(true, false);
  stageToView.multiplyMatrices(camera.matrixWorldInverse, plumeGround.parent.matrixWorld);
  viewPlane.copy(plumeGround.local).applyMatrix4(stageToView);
  ground.set(viewPlane.normal.x, viewPlane.normal.y, viewPlane.normal.z, viewPlane.constant);
  exhaustGroundUniforms.uGroundFade.value = Math.max(1e-9, plumeGround.fade * stageToView.getMaxScaleOnAxis());
  pointPixels.value = pixelHeight * camera.projectionMatrix.elements[5] * 0.5;
  pointLimits.value.fromArray(pointSizeRange);
}

export const pointGround = {
  uniforms: { ...exhaustGroundUniforms, uGroundPixels: pointPixels, uPointLimits: pointLimits },
  vertex: `
    uniform vec4 uGround;
    uniform float uGroundPixels;
    uniform vec2 uPointLimits;
    varying float vGroundDistance;
    varying vec2 vGroundExtent;
    void setPointGround(vec4 mv, float pixelSize) {
      vGroundDistance = dot(uGround, mv);
      float radius = 0.5 * clamp(pixelSize, uPointLimits.x, uPointLimits.y) * max(0.0, -mv.z) / uGroundPixels;
      vGroundExtent = uGround.xy * vec2(radius, -radius);
    }`,
  fragment: `
    uniform float uGroundFade;
    varying float vGroundDistance;
    varying vec2 vGroundExtent;
    float groundPointAlpha() {
      float altitude = vGroundDistance + dot(vGroundExtent, 2.0 * gl_PointCoord - 1.0);
      return smoothstep(0.0, uGroundFade, altitude);
    }`,
};

function clipToGround(material) {
  material.userData.chronicleExhaust = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, exhaustGroundUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
uniform vec4 uGround;
varying float vGroundDistance;`)
      .replace("#include <project_vertex>", `#include <project_vertex>
vGroundDistance = dot(uGround, mvPosition);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vGroundDistance;
uniform float uGroundFade;`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>
if (vGroundDistance <= 0.0) discard;
gl_FragColor.a *= smoothstep(0.0, uGroundFade, vGroundDistance);`);
  };
}

const vertex = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uVacuum;
  uniform float uSpread;
  varying float vAlong;
  varying float vRim;
  uniform vec4 uGround;
  varying float vGroundDistance;
  void main() {
    // 원뿔은 y=0(노즐 출구)에서 y=-1(꼬리)까지. 진공일수록 꼬리가 넓게 퍼진다
    float along = clamp(-position.y, 0.0, 1.0);
    vec3 p = position;
    float widen = 1.0 + along * (uSpread - 1.0) + along * uVacuum * 2.2;
    p.xz *= widen;
    p.y *= 1.0 + uVacuum * 0.7;
    vAlong = along;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vGroundDistance = dot(uGround, mv);
    vec3 n = normalize(normalMatrix * normal);
    vRim = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;
const fragment = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uCore;
  uniform vec3 uMid;
  uniform vec3 uEdge;
  uniform float uOpacity;
  uniform float uDiamonds;
  uniform float uSoot;
  uniform float uVacuum;
  uniform float uTime;
  uniform float uGain;
  uniform float uTail;
  varying float vAlong;
  varying float vRim;
  varying float vGroundDistance;
  uniform float uGroundFade;
  void main() {
    #include <logdepthbuf_fragment>
    if (vGroundDistance <= 0.0) discard;
    float groundCut = smoothstep(0.0, uGroundFade, vGroundDistance);
    float a = vAlong;
    vec3 color = a < 0.35 ? mix(uCore, uMid, a / 0.35) : mix(uMid, uEdge, (a - 0.35) / 0.65);
    // 부피감: 정면(심부)은 진하고 가장자리는 옅게
    float body = pow(vRim, 1.1);
    float tail = pow(1.0 - a, uTail);
    float alpha = uOpacity * body * tail;
    // 마하 다이아몬드: 대기 중에서만, 노즐 가까이 몇 개의 밝은 마디
    float diamonds = uDiamonds * (1.0 - uVacuum) * smoothstep(0.75, 1.0, cos(a * 6.2831 * 5.0 - 0.6)) * (1.0 - smoothstep(0.1, 0.6, a));
    color += diamonds * vec3(1.0, 0.85, 0.6);
    alpha += diamonds * 0.55 * body;
    // 가스발생기 그을음(케로신): 노즐 바로 아래 어두운 띠
    alpha *= 1.0 - uSoot * (1.0 - smoothstep(0.0, 0.12, a)) * (1.0 - body * 0.6);
    // 진공에서는 넓고 희미해진다
    alpha *= 1.0 - uVacuum * 0.55;
    alpha *= 0.93 + 0.07 * sin(uTime * 37.0 + a * 40.0);
    alpha *= groundCut;
    gl_FragColor = vec4(color * alpha * uGain, alpha);
  }
`;

const time = { value: 0 };
export function tickPlumes(seconds) { time.value = seconds; }

function plumeMaterial(style, layer) {
  const p = PROPELLANTS[style] ?? PROPELLANTS.kerolox;
  const inner = layer === "core";
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(p.core) },
      uMid: { value: new THREE.Color(inner ? p.core : p.mid) },
      uEdge: { value: new THREE.Color(inner ? p.mid : p.edge) },
      uOpacity: { value: inner ? Math.min(1, p.opacity * 1.15) : p.opacity * 0.8 },
      uDiamonds: { value: inner ? p.diamonds : p.diamonds * 0.4 },
      uSoot: { value: p.soot ?? 0 },
      uSpread: { value: inner ? 0.55 : p.width * 1.6 },
      uGain: { value: (p.gain ?? 1) * (inner ? 1.2 : 1) },
      uTail: { value: p.tail ?? 1.4 },
      uVacuum: plumeAtmosphere,
      uTime: time,
      ...exhaustGroundUniforms,
    },
    userData: { chronicleExhaust: true },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    // 그을음·입자가 많은 불꽃은 뒤를 가려야 밝은 연기 앞에서 하얗게 뭉개지지 않는다. 맑은 불꽃은 빛만 더한다
    blendDst: SOOTY.has(style) ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
  });
}

// 원뿔 기하: 위(노즐 출구, y=0)에서 아래(y=-1)로. 실제 길이는 scale로
const unitCone = new THREE.CylinderGeometry(1, 1, 1, 28, 12, true).translate(0, -0.5, 0);
const smokeCone = new THREE.CylinderGeometry(1, 2.6, 1, 20, 1, true).translate(0, -0.5, 0);

/** 노즐 하나의 불꽃. 원점 = 노즐 출구, -Y로 뻗는다. */
export function buildStyledPlume(radius, style = K, clusterRadius = 0) {
  const p = PROPELLANTS[style] ?? PROPELLANTS.kerolox;
  // lengthHint: 엔진 묶음 전체 반지름. 여러 노즐 불꽃은 대기 중에서 하나로 합쳐져 묶음 크기만큼 길어진다
  const length = Math.max(radius, clusterRadius) * p.length;
  const group = new THREE.Group();
  const outer = new THREE.Mesh(unitCone, plumeMaterial(style, "outer"));
  const outerRadius = Math.max(radius * p.width, clusterRadius * 0.7);
  outer.scale.set(outerRadius, length, outerRadius);
  const core = new THREE.Mesh(unitCone, plumeMaterial(style, "core"));
  core.scale.set(radius * 0.62, length * 0.45, radius * 0.62);
  group.add(outer, core);
  if (p.smoke) {
    // 고체 모터의 흰 연기 기둥: 불꽃 꼬리에서 이어진다
    const smoke = new THREE.Mesh(smokeCone, new THREE.MeshBasicMaterial({ color: p.smoke, transparent: true, opacity: 0.22, depthWrite: false }));
    smoke.position.y = -length * 0.8;
    smoke.scale.set(radius * 1.4, length * 2.4, radius * 1.4);
    smoke.renderOrder = -1;
    smoke.onBeforeRender = () => { smoke.material.opacity = 0.22 * (1 - plumeAtmosphere.value); };
    clipToGround(smoke.material);
    group.add(smoke);
  }
  group.userData = { length, style };
  return group;
}
