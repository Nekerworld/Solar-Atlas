// 지구가 아닌 천체의 지표: 천구 엔진은 땅을 행성 지도 한 장(8K여도 한 픽셀이 1~3 km)으로 그려,
// 땅에 서서 보면 보이는 땅 전체가 지도 한두 픽셀이라 고른 한 색이다.
// 관측 지점 둘레(지평선까지)에만 얇은 땅 원판을 깔고, 천체 성격에 맞는 작은 반복 텍스처(256², 실행 중 생성)를
// 여러 크기로 겹쳐 엔진 땅 색에 곱한다. 행성 전체 지도는 건드리지 않는다. 지구는 제외한다.

/** 텍스처 한 변(픽셀). 천체마다 한 장, 밝기 한 채널(64 KB) */
export const GROUND_TEXTURE_SIZE = 256;

/** 천체별 지표 성격 */
const STYLES = {
  // 공기 없는 암석 천체: 고운 레골리스 + 작은 크레이터 + 흩어진 돌
  moon: "regolith", mercury: "regolith", phobos: "regolith", deimos: "regolith", callisto: "regolith",
  ceres: "regolith", vesta: "regolith",
  mars: "dust", // 고운 모래·잔물결 + 검은 돌
  venus: "basalt", // 판상 현무암과 틈
  titan: "pebble", // 둥근 얼음 자갈과 모래
  io: "sulfur", // 얼룩진 황 퇴적물
  // 얼음 천체: 매끈한 얼음 + 갈라진 틈 + 서리 반점
  europa: "ice", enceladus: "ice", ganymede: "ice", triton: "ice", pluto: "ice", charon: "ice", mimas: "ice",
  tethys: "ice", dione: "ice", rhea: "ice", iapetus: "ice", miranda: "ice", ariel: "ice", umbriel: "ice",
  titania: "ice", oberon: "ice",
};
export const GROUND_STYLES = Object.freeze(["regolith", "dust", "basalt", "pebble", "sulfur", "ice"]);

export function hasGroundTexture(body) {
  const id = String(body ?? "").toLowerCase();
  return Boolean(id) && id !== "earth";
}
export function groundStyle(body) {
  return STYLES[String(body ?? "").toLowerCase()] ?? "regolith";
}

// ---------------------------------------------------------------- 텍스처 생성(이음매 없는 반복)
function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
/** 주기 period(칸)로 이어지는 값 잡음 격자 */
function periodicNoise(size, period, random) {
  const lattice = Float32Array.from({ length: period * period }, random);
  const out = new Float32Array(size * size);
  const scale = period / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x * scale, fy = y * scale;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => lattice[((j % period) * period) + (i % period)];
      const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
      out[y * size + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return out;
}
function fbm(size, random, periods, falloff = 0.55) {
  const out = new Float32Array(size * size);
  let amplitude = 1, total = 0;
  for (const period of periods) {
    const layer = periodicNoise(size, period, random);
    for (let i = 0; i < out.length; i++) out[i] += (layer[i] - 0.5) * amplitude;
    total += amplitude;
    amplitude *= falloff;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
/** 반복 경계를 넘어 감싸는 원형 무늬(돌·크레이터·자갈)를 찍는다 */
function stamp(field, size, cx, cy, radius, paint) {
  const r = Math.ceil(radius) + 1;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const distance = Math.hypot(dx, dy) / radius;
      if (distance > 1.6) continue;
      const x = (((Math.round(cx) + dx) % size) + size) % size;
      const y = (((Math.round(cy) + dy) % size) + size) % size;
      field[y * size + x] += paint(distance, dx / radius, dy / radius);
    }
  }
}
/**
 * 반복 경계를 넘어 감싸는 보로노이(판·자갈 경계): 가장 가까운 두 점까지 거리.
 * warp(픽셀)를 주면 잡음으로 좌표를 비틀어 경계가 곧은 다각형(타일 바닥)이 아니라 구불구불한 금이 된다.
 */
function voronoi(size, count, random, warp = 0) {
  const bendX = warp ? fbm(size, random, [4, 8, 16].map(n => Math.max(2, Math.round((n * size) / 256))), 0.5) : null;
  const bendY = warp ? fbm(size, random, [4, 8, 16].map(n => Math.max(2, Math.round((n * size) / 256))), 0.5) : null;
  const points = Array.from({ length: count }, () => [random() * size, random() * size]);
  const edge = new Float32Array(size * size);
  const cell = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let first = Infinity, second = Infinity, id = 0;
      const qx = warp ? x + bendX[y * size + x] * warp : x;
      const qy = warp ? y + bendY[y * size + x] * warp : y;
      points.forEach(([px, py], index) => {
        let dx = Math.abs(px - qx) % size; dx = Math.min(dx, size - dx);
        let dy = Math.abs(py - qy) % size; dy = Math.min(dy, size - dy);
        const d = dx * dx + dy * dy;
        if (d < first) { second = first; first = d; id = index; } else if (d < second) second = d;
      });
      edge[y * size + x] = Math.sqrt(second) - Math.sqrt(first);
      cell[y * size + x] = (id * 0.6180339887) % 1;
    }
  }
  return { edge, cell };
}

/** 평균 0, 표준편차를 맞춰 128 ± 약 40 으로 */
function toBytes(field) {
  let mean = 0;
  for (const v of field) mean += v;
  mean /= field.length;
  let variance = 0;
  for (const v of field) variance += (v - mean) ** 2;
  const deviation = Math.sqrt(variance / field.length) || 1;
  const out = new Uint8Array(field.length);
  for (let i = 0; i < field.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(128 + ((field[i] - mean) / deviation) * 40)));
  return out;
}

/**
 * 지표 성격별 밝기 텍스처 두 장(평균 128, 이음매 없이 반복). 결과 = 밝기 배율(128이 그대로).
 * features: 크레이터·돌·판·자갈 같은 무늬가 든 것. 한 크기로만 쓴다.
 * plain: 같은 성격의 잔잔한 얼룩(무늬 없음). 다른 크기의 겹에 쓴다. 무늬 든 텍스처를 여러 크기로 겹치면
 * 같은 크레이터가 크고 작게 두 번 찍혀 사진 두 장을 겹친 듯 보인다.
 *
 * @param {string} style GROUND_STYLES 중 하나
 * @param {number} [size]
 * @returns {{features: Uint8Array, plain: Uint8Array}}
 */
export function generateGroundLayers(style, size = GROUND_TEXTURE_SIZE) {
  const random = rng([...style].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) ^ 0x5bd1e995);
  const p = n => Math.max(2, Math.round((n * size) / 256));
  const plain = fbm(size, random, [p(4), p(8), p(16), p(32), p(64), p(128)], style === "ice" ? 0.5 : 0.62);
  return { features: generateGroundTexture(style, size), plain: toBytes(plain) };
}

/**
 * 지표 성격별 밝기 텍스처(평균 128, 이음매 없이 반복). 결과 = 밝기 배율(128이 그대로).
 *
 * @param {string} style GROUND_STYLES 중 하나
 * @param {number} [size]
 * @returns {Uint8Array}
 */
export function generateGroundTexture(style, size = GROUND_TEXTURE_SIZE) {
  const random = rng([...style].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
  const p = n => Math.max(2, Math.round((n * size) / 256)); // 크기에 맞춘 주기
  const field = fbm(size, random, [p(4), p(8), p(16), p(32), p(64), p(128)], 0.6);
  for (let i = 0; i < field.length; i++) field[i] *= 0.5;
  const scale = size / 256;
  if (style === "regolith" || style === "dust" || style === "sulfur") {
    // 작은 크레이터(어두운 바닥, 밝은 테두리)
    const craters = style === "regolith" ? 14 : style === "dust" ? 4 : 0;
    for (let i = 0; i < craters; i++) {
      const radius = (4 + random() ** 2 * 26) * scale;
      stamp(field, size, random() * size, random() * size, radius,
        d => (d < 0.85 ? -0.16 * (1 - d * d) : d < 1.25 ? 0.12 * (1 - Math.abs(d - 1.05) / 0.2) : 0));
    }
  }
  if (style === "regolith" || style === "dust") {
    // 흩어진 돌: 햇빛 쪽은 밝고 반대쪽은 그림자
    const rocks = style === "dust" ? 90 : 55;
    for (let i = 0; i < rocks; i++) {
      const radius = (0.8 + random() ** 3 * 5) * scale;
      stamp(field, size, random() * size, random() * size, radius,
        (d, x, y) => (d < 1 ? (style === "dust" ? -0.22 : 0.05) + 0.18 * (-x - y) * (1 - d) : d < 1.5 ? -0.08 * (1.5 - d) : 0));
    }
  }
  if (style === "dust") {
    // 바람 잔물결: 촘촘하고 곧은 줄무늬는 비스듬히 보면 소실점으로 모이는 방사형 줄로 번져, 성기고 구불하게
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave = Math.sin(((x + y * 0.35) / size) * Math.PI * 2 * 5 + field[y * size + x] * 14);
        field[y * size + x] += wave * 0.025;
      }
    }
  }
  if (style === "basalt" || style === "pebble" || style === "ice") {
    const { edge, cell } = voronoi(size, style === "pebble" ? 140 : style === "basalt" ? 26 : 22, random,
      style === "ice" ? 22 * scale : style === "basalt" ? 8 * scale : 0);
    for (let i = 0; i < field.length; i++) {
      if (style === "basalt") field[i] += (cell[i] - 0.5) * 0.22 - 0.35 * Math.max(0, 1 - edge[i] / (1.6 * scale));
      else if (style === "pebble") field[i] = field[i] * 1.4 + Math.min(1, edge[i] / (5 * scale)) * 0.14 - 0.07 + (cell[i] - 0.5) * 0.08;
      // 얼음: 얕은 얼룩 위에 가늘고 옅은 금. 판마다 밝기 차이는 작게(타일처럼 보이지 않게)
      else field[i] = field[i] * 0.8 - 0.14 * Math.max(0, 1 - edge[i] / (0.8 * scale)) + (cell[i] - 0.5) * 0.03;
    }
  }
  if (style === "ice") {
    // 서리 반점
    for (let i = 0; i < 160; i++) {
      stamp(field, size, random() * size, random() * size, (0.6 + random() * 1.6) * scale, d => (d < 1 ? 0.12 * (1 - d) : 0));
    }
  }
  if (style === "sulfur") {
    const blotch = fbm(size, random, [p(3), p(6), p(12)], 0.5);
    for (let i = 0; i < field.length; i++) field[i] += Math.tanh(blotch[i] * 6) * 0.2;
  }
  return toBytes(field);
}

// ---------------------------------------------------------------- 땅 원판
/**
 * 텍스처를 겹치는 크기(m): 잔 얼룩 → 무늬(돌·크레이터) → 큰 얼룩. 서로 돌려 겹쳐 반복이 드러나지 않게 한다.
 * 무늬(크레이터·돌)는 가운데 크기에만, 나머지 두 크기는 무늬 없는 얼룩(G 채널)만 쓴다.
 */
export const GROUND_TEXTURE_SCALES = Object.freeze([1.7, 12.3, 83, 610]);
/**
 * 겹 한 장(256 픽셀)이 화면에서 이 픽셀 수보다 작아지면 흐려지기 시작해 1/4 크기에서 사라진다. 먼 능선·비스듬한
 * 땅에서 작은 겹이 수십 번 되풀이되면 바둑판 같은 규칙 무늬가 드러나, 화면 크기에 맞는 큰 겹만 남긴다.
 */
export const GROUND_FADE_PIXELS = 96;
const EYE_HEIGHT_M = 2;

const DETAIL_VERTEX = /* glsl */ `
attribute vec2 groundPlane;
uniform vec3 uAtlasSite;
varying vec2 vGroundPlane;
varying vec3 vAtlasUp;`;
const DETAIL_FRAGMENT = /* glsl */ `
uniform sampler2D uGroundDetail;
uniform float uGroundStrength;
varying vec2 vGroundPlane;
varying vec3 vAtlasUp;
uniform float uSeamWidth;
uniform vec4 uSoil;
// 관측자에서 모행성 쪽 방향(세계 좌표, 단위 벡터). 행성 반사광이 없으면 0 벡터
uniform vec3 uAtlasPlanetshineDir;
// 지도 이음매(u 0 ↔ 1) 둘레: fract로 읽되 미분은 이어진 u로 잡고(띠 없음), 지도 양 끝의 색이 다르면
// 이음매에서 양쪽 끝 색의 평균으로 맞춘 뒤 uSeamWidth에 걸쳐 원래 색으로 돌아간다(밝기 계단 없음)
vec4 atlasSeamMap(sampler2D tex, vec2 uv) {
  vec4 color = textureGrad(tex, vec2(fract(uv.x), uv.y), dFdx(uv), dFdy(uv));
  float offset = uv.x - floor(uv.x + 0.5);
  float fade = 1.0 - abs(offset) / max(uSeamWidth, 1e-6);
  if (fade <= 0.0) return color;
  vec4 low = textureLod(tex, vec2(0.002, uv.y), 3.0);
  vec4 high = textureLod(tex, vec2(0.998, uv.y), 3.0);
  vec4 side = offset >= 0.0 ? low : high;
  return max(color + (0.5 * (low + high) - side) * fade, 0.0);
}
vec2 groundLayer(vec2 p, float size, float angle) {
  float c = cos(angle), s = sin(angle);
  return texture2D(uGroundDetail, mat2(c, -s, s, c) * p / size).rg - 0.5;
}`;
const fade = size => `(1.0 - smoothstep(${(size / GROUND_FADE_PIXELS).toFixed(4)}, ${((size * 4) / GROUND_FADE_PIXELS).toFixed(4)}, footprint))`;
const DETAIL_APPLY = /* glsl */ `
  {
    // 한 픽셀이 덮는 땅 크기(m)
    vec2 spread = fwidth(vGroundPlane);
    float footprint = max(spread.x, spread.y);
    float detail = groundLayer(vGroundPlane, ${GROUND_TEXTURE_SCALES[0].toFixed(2)}, 0.0).g * 0.55 * ${fade(GROUND_TEXTURE_SCALES[0])}
      + groundLayer(vGroundPlane, ${GROUND_TEXTURE_SCALES[1].toFixed(2)}, 1.1).r * 0.65 * ${fade(GROUND_TEXTURE_SCALES[1])}
      + groundLayer(vGroundPlane, ${GROUND_TEXTURE_SCALES[2].toFixed(2)}, 2.3).g * 0.5 * ${fade(GROUND_TEXTURE_SCALES[2])}
      + groundLayer(vGroundPlane, ${GROUND_TEXTURE_SCALES[3].toFixed(2)}, 0.7).g * 0.45 * ${fade(GROUND_TEXTURE_SCALES[3])};
    diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * uSoil.rgb, uSoil.a);
    diffuseColor.rgb = clamp(diffuseColor.rgb * (1.0 + detail * 1.4 * uGroundStrength), 0.0, 1.0);
  }`;
// 관측 지점의 지평선 아래에 있는 빛(해·행성 반사광)은 지형을 비추지 않는다. 엔진 땅 구는 매끈해 상관없지만,
// 능선의 가파른 비탈은 법선이 기울어 지평선 아래 해를 받아, 밤에도 비탈 군데군데가 별처럼 밝게 빛났다.
const HORIZON_LIGHT = /* glsl */ `
#ifdef STANDARD
void RE_Direct_AtlasHorizon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal,
    const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material,
    inout ReflectedLight reflectedLight ) {
  IncidentLight light = directLight;
  light.color *= smoothstep( -0.03, 0.01, dot( normalize( vAtlasUp ), light.direction ) );
  // 행성 반사광(모행성 쪽에서 오는 빛)은 보는 방향과 상관없는 램버트 확산만 준다. 달의 반사 함수(충 효과)나
  // 정반사를 거치면 발밑만 밝고 지평선 쪽 땅은 검어져, 시선에 따라 땅 밝기가 크게 바뀌었다.
  vec3 atlasPlanetshineDir = ( viewMatrix * vec4( uAtlasPlanetshineDir, 0.0 ) ).xyz;
  if ( dot( light.direction, atlasPlanetshineDir ) > 0.9999 ) {
    float dotNL = saturate( dot( geometryNormal, light.direction ) );
    // 0.5: 예전 밝기 범위(발밑 1 ~ 지평선 쪽 약 0.1)의 중간쯤
    reflectedLight.directDiffuse += 0.5 * dotNL * light.color * BRDF_Lambert( material.diffuseColor );
    return;
  }
  RE_Direct_Physical( light, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#undef RE_Direct
#define RE_Direct RE_Direct_AtlasHorizon
#endif`;

/**
 * 행성 지도(uv)의 이음매(경도 u 0 ↔ 1)를 건너는 삼각형은 u가 지도 전체를 거꾸로 훑어, 땅에 무지개 띠 같은 줄이 섰다.
 * 정점 u를 관측 지점 u 둘레로 이어 붙이고(1을 넘거나 0 밑으로 가도 됨), 셰이더는 fract로 읽되 미분은 이어진 u로 잡는다.
 */
export function continuousU(u, reference) {
  return u + Math.round(reference - u);
}
const seamSafeSampling = text => text
  .replace(/texture2D\(\s*map\s*,\s*vMapUv\s*\)/g, "atlasSeamMap( map, vMapUv )")
  .replace(/texture2D\(\s*normalMap\s*,\s*vNormalMapUv\s*\)/g,
    "textureGrad( normalMap, vec2( fract( vNormalMapUv.x ), vNormalMapUv.y ), dFdx( vNormalMapUv ), dFdy( vNormalMapUv ) )");
function seamSafe(three, fragment) {
  let out = seamSafeSampling(fragment);
  for (const chunk of ["map_fragment", "normal_fragment_maps"]) {
    const source = three.ShaderChunk?.[chunk];
    if (source && out.includes(`#include <${chunk}>`)) out = out.replace(`#include <${chunk}>`, seamSafeSampling(source));
  }
  return out;
}
/** 이음매 색 맞춤을 펼 너비(u): 관측 지점 둘레 12 km(능선 너머까지) */
export function seamWidth(radius, latitude) {
  const circle = 2 * Math.PI * radius * Math.max(0.02, Math.cos((latitude * Math.PI) / 180));
  return Math.min(0.25, 12000 / circle);
}

/**
 * 관측 지점 둘레 지형(땅 원판·능선)이 함께 쓰는 재질. 엔진 땅 재질을 복제해(같은 지도·같은 빛)
 * 지표 텍스처를 곱하고, 지도 이음매를 이어 읽고, 지평선 아래 빛을 막는다.
 * 정점에 groundPlane(관측 지점 기준 동·북 m) 속성이 있어야 한다.
 *
 * @param {object} three 엔진의 three 모듈
 * @param {object} source 엔진 땅 재질
 * @param {{detail: {value: object}, site: object, name: string, seam: number}} options seam = seamWidth()
 */
// 땅 재질(원판·능선) 모두가 함께 쓰는 '모행성 쪽 방향' 유니폼
let planetshineDirection = null;
function planetshineUniform(three) {
  planetshineDirection ??= { value: new three.Vector3() };
  return planetshineDirection;
}

/**
 * 행성 반사광이 오는 방향을 땅 재질에 알린다. 매 프레임 카메라가 움직인 뒤 부른다.
 *
 * @param {object} three 엔진의 three 모듈
 * @param {object} camera 천구 카메라
 * @param {{x:number,y:number,z:number}|null} source 행성 반사광 위치(모행성 중심, 세계 좌표). 없으면 null
 */
export function updatePlanetshineDirection(three, camera, source) {
  const uniform = planetshineUniform(three);
  if (!source || !camera) {
    uniform.value.set(0, 0, 0);
    return;
  }
  // 뷰 공간으로는 셰이더가 그 프레임의 viewMatrix로 바꾼다(드래그 중에도 빛 방향과 어긋나지 않게)
  camera.getWorldPosition(uniform.value);
  uniform.value.subVectors(source, uniform.value).normalize();
}

// 땅에 서서 본 흙 색(선형 색, 밝기 1 기준)과 섞는 비율. 화성 지도의 어두운 지역은 회보랏빛이라, 탐사차가 본 녹슨 갈색 흙으로 맞춘다.
// 밝고 어두운 정도는 지도를 그대로 따른다
const SOIL = { mars: [1.9, 0.79, 0.38, 0.75] };
export const soilOf = body => SOIL[String(body ?? "").toLowerCase()] ?? [1, 1, 1, 0];

export function createSurfaceMaterial(three, source, { detail, site, name, seam, soil = soilOf(null) }) {
  const material = source.clone();
  const engineCompile = source.onBeforeCompile;
  const engineKey = source.customProgramCacheKey?.bind(source);
  const strength = { value: 1 };
  const siteUniform = { value: site.clone() };
  material.onBeforeCompile = function (shader, renderer) {
    engineCompile?.call(this, shader, renderer);
    shader.uniforms.uGroundDetail = detail;
    shader.uniforms.uGroundStrength = strength;
    shader.uniforms.uAtlasSite = siteUniform;
    shader.uniforms.uSeamWidth = { value: seam };
    shader.uniforms.uSoil = { value: new three.Vector4(...soil) };
    shader.uniforms.uAtlasPlanetshineDir = planetshineUniform(three);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${DETAIL_VERTEX}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGroundPlane = groundPlane;\nvAtlasUp = normalize( normalMatrix * uAtlasSite );");
    let fragment = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${DETAIL_FRAGMENT}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${DETAIL_APPLY}`);
    // 엔진이 조명 부분을 고쳐 쓴 재질도 있어, 조명 함수가 다 정의된 main 바로 앞에 끼운다
    fragment = fragment.replace(/void\s+main\s*\(\s*\)\s*\{/, match => `${HORIZON_LIGHT}\n${match}`);
    shader.fragmentShader = seamSafe(three, fragment);
  };
  material.customProgramCacheKey = () => `${engineKey ? engineKey() : ""}|${name}`;
  return material;
}

/**
 * 관측 지점 둘레 땅 원판. 엔진 땅 재질을 복제해(같은 지도·같은 빛) 지표 텍스처를 곱한다.
 *
 * @param {object} three 엔진의 three 모듈
 */
export function createGroundTexture(three) {
  let mesh = null;
  let key = "";
  const textures = new Map();

  function textureFor(style) {
    if (!textures.has(style)) {
      const { features, plain } = generateGroundLayers(style);
      const data = new Uint8Array(features.length * 2);
      for (let i = 0; i < features.length; i++) { data[i * 2] = features[i]; data[i * 2 + 1] = plain[i]; }
      const texture = new three.DataTexture(data, GROUND_TEXTURE_SIZE, GROUND_TEXTURE_SIZE, three.RGFormat);
      texture.wrapS = texture.wrapT = three.RepeatWrapping;
      texture.magFilter = three.LinearFilter;
      // 밉맵이 먼 땅의 잔무늬를 평균(그대로)으로 모아 깜빡이지 않게 한다
      texture.minFilter = three.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      textures.set(style, texture);
    }
    return textures.get(style);
  }

  function dispose() {
    if (!mesh) return;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh = null;
    key = "";
  }

  function surfaceOf(observer) {
    let surface = null;
    observer.traverse?.((child) => {
      if (!surface && child.isMesh && child.name === "planet surface") surface = child;
    });
    return surface;
  }

  function build(observer, surface, body, latitude, longitude) {
    const radius = observer.props.radius.scalar;
    // 지평선(눈높이 2 m) 바로 앞까지 깐다. 지평선 너머까지 깔면 깊이 검사 없이 그리는 원판의 뒤쪽이 앞을 덮는다
    const extent = Math.min(6000, Math.max(80, Math.sqrt(2 * radius * EYE_HEIGHT_M) * 0.97));
    const d = Math.PI / 180, p = latitude * d, l = longitude * d;
    const up = new three.Vector3(Math.cos(p) * Math.cos(l), Math.sin(p), -Math.cos(p) * Math.sin(l));
    const site = up.clone().multiplyScalar(radius);
    const east = new three.Vector3(-Math.sin(l), 0, -Math.cos(l));
    const north = new three.Vector3(-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l));
    const sphere = surface.geometry.parameters ?? {};
    const phiStart = sphere.phiStart ?? 0, phiLength = sphere.phiLength ?? Math.PI * 2;
    const thetaStart = sphere.thetaStart ?? 0, thetaLength = sphere.thetaLength ?? Math.PI;
    const point = new three.Vector3();
    const direction = new three.Vector3();
    const local = new three.Vector3();
    const positions = [], uvs = [], planes = [], normals = [], indices = [];
    const RINGS = 48, SPOKES = 96;
    let referenceU = null;
    // 가운데 한 점 + 고리 48개(가까울수록 촘촘), 방위 96칸
    const vertex = (distance, azimuth) => {
      direction.copy(north).multiplyScalar(Math.cos(azimuth)).addScaledVector(east, Math.sin(azimuth));
      const angle = distance / radius;
      point.copy(up).multiplyScalar(Math.cos(angle)).addScaledVector(direction, Math.sin(angle)).normalize();
      normals.push(point.x, point.y, point.z);
      // 참 구면에 앉힌다
      point.multiplyScalar(radius);
      // 정점은 관측 지점 기준(작은 값)으로 둔다: 천체 중심 기준(수천 km)이면 GPU float32 반올림(약 0.1 m)이
      // 시점을 돌릴 때마다 달라져, 눈높이 2 m에서 가까운 땅이 화면에서 들썩인다(드래그 글리치)
      positions.push(point.x - site.x, point.y - site.y, point.z - site.z);
      planes.push(Math.sin(azimuth) * distance, Math.cos(azimuth) * distance);
      local.copy(point);
      observer.localToWorld(local);
      surface.worldToLocal(local);
      const r = local.length();
      const phi = Math.atan2(local.z, -local.x);
      const theta = Math.acos(Math.max(-1, Math.min(1, local.y / r)));
      const u = ((((phi - phiStart) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / phiLength;
      referenceU ??= u;
      uvs.push(continuousU(u, referenceU), 1 - (theta - thetaStart) / thetaLength);
    };
    vertex(0, 0);
    for (let ring = 1; ring <= RINGS; ring++) {
      const distance = extent * (ring / RINGS) ** 2;
      for (let spoke = 0; spoke <= SPOKES; spoke++) vertex(distance, (spoke / SPOKES) * Math.PI * 2);
    }
    const at = (ring, spoke) => 1 + (ring - 1) * (SPOKES + 1) + spoke;
    // 위에서 내려다볼 때 반시계(앞면)
    for (let spoke = 0; spoke < SPOKES; spoke++) indices.push(0, at(1, spoke + 1), at(1, spoke));
    for (let ring = 1; ring < RINGS; ring++) {
      for (let spoke = 0; spoke < SPOKES; spoke++) {
        const a = at(ring, spoke), b = at(ring, spoke + 1), c = at(ring + 1, spoke), e = at(ring + 1, spoke + 1);
        indices.push(a, b, e, a, e, c);
      }
    }
    const geometry = new three.BufferGeometry();
    geometry.setAttribute("position", new three.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new three.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new three.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("groundPlane", new three.Float32BufferAttribute(planes, 2));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();

    const material = createSurfaceMaterial(three, surface.material,
      { detail: { value: textureFor(groundStyle(body)) }, site, name: "atlas-ground-texture", seam: seamWidth(radius, latitude), soil: soilOf(body) });
    // 엔진 땅 구는 군데군데 원판보다 솟아(평평한 조각·높이 보정) 원판을 뚫고 회색 가시처럼 보인다.
    // 원판은 땅 구 바로 뒤에 깊이 검사 없이 덮어 그리고, 깊이는 써서 뒤에 그리는 능선이 원판 뒤로 숨게 한다.
    // 원판 안에서는 가까운 고리부터 그려지므로 앞뒤가 뒤바뀌지 않는다(지평선 안쪽만 깔았다).
    material.depthTest = false;
    material.depthWrite = true;
    mesh = new three.Mesh(geometry, material);
    mesh.name = "atlas-ground-texture";
    mesh.renderOrder = surface.renderOrder + 1;
    mesh.frustumCulled = false;
    mesh.position.copy(site);
    observer.add(mesh);
  }

  return {
    /** 천체의 지표 텍스처(능선도 같은 것을 쓴다) */
    textureFor: body => textureFor(groundStyle(body)),
    /**
     * @param {{camera: object, observer: object|null, body: string, latitude: number, longitude: number,
     *   active: boolean}} options
     */
    update({ camera, observer, body, latitude, longitude, active }) {
      const on = Boolean(active && hasGroundTexture(body) && observer && camera.platform?.parent === observer
        && observer.props?.radius?.scalar > 0 && Number.isFinite(latitude) && Number.isFinite(longitude));
      const surface = on ? surfaceOf(observer) : null;
      if (!on || !surface?.material) {
        if (mesh) mesh.visible = false;
        return;
      }
      const next = `${body}|${latitude}|${longitude}|${surface.material.uuid}|${surface.material.map?.uuid}`;
      if (next !== key) {
        dispose();
        key = next;
        build(observer, surface, body, latitude, longitude);
      }
      mesh.visible = true;
    },
    dispose() {
      dispose();
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
    },
  };
}
