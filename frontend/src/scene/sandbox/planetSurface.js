import * as THREE from "three";
import { patchImpactSurface } from "./impactEffects";
import { isGasGiant } from "./physics";

// 행성·위성·소행성 표면. 이름이 알려진 천체는 실제 지도를, 나머지는 종류(암석·가스·얼음·바다·소행성)에 맞춰 만든 무늬를 입힌다.
// 빛은 장면 조명 대신 실제 항성 방향에서 온다(최대 3개). 밝기는 천체마다 자동 노출로 맞춰 해왕성도 보이게 한다.
export const LIGHTS = 3;
const KIND = { map: 0, rock: 1, gas: 2, ice: 3, ocean: 4, asteroid: 5 };

// 대기 가장자리 빛 [색, 세기]
const ATMOSPHERES = {
  지구: [0x6db4ff, 1], 금성: [0xffe2a8, 0.9], 화성: [0xe8a884, 0.35], 목성: [0xe6cdb0, 0.45], 토성: [0xf0dcae, 0.45],
  천왕성: [0xb4f0f4, 0.6], 해왕성: [0x6f9dff, 0.7], 타이탄: [0xf0b060, 0.9], 명왕성: [0x9fc0ff, 0.2],
};
// 지도 밝기를 높이로 읽을 때의 세기. 크면 지도의 잔무늬가 모래알처럼 거칠어진다
const RELIEF = { 달: 0.01, 수성: 0.01, 화성: 0.014, 금성: 0, 목성: 0, 토성: 0, 천왕성: 0, 해왕성: 0, 타이탄: 0, 포보스: 0.02, 데이모스: 0.02 };

const SURFACE_GLSL = `
  varying vec3 vSurfW;
  uniform sampler2D surfMap, surfNight, surfCloud, ringMap;
  uniform float surfKind, surfDetail, surfSeed, surfRelief, surfEarth, surfTime, surfHeat, surfLump, surfAir, surfWater, surfCrater, surfTemp, surfMarine;
  uniform vec3 surfAirColor, sunDir[${LIGHTS}], sunColor[${LIGHTS}], ringNormal;
  uniform vec2 ringSpan;
  uniform float surfAmbient;
  float surfHeight = 0.0, surfSea = 0.0;
  vec3 surfGlow = vec3(0.0), surfCity = vec3(0.0);
  // 크레이터: 칸마다 하나씩, 오목한 바닥과 솟은 테두리
  float craters(vec3 p) {
    vec3 base = floor(p - 0.5); float h = 0.0;
    for (int i = 0; i < 8; i++) {
      vec3 c = base + vec3(mod(float(i), 2.0), mod(floor(float(i) / 2.0), 2.0), floor(float(i) / 4.0));
      vec3 at = c + 0.25 + 0.5 * vec3(iHash(c), iHash(c + 7.1), iHash(c + 13.7));
      // 작은 크레이터가 훨씬 많고, 칸마다 있거나 없다
      float pick = iHash(c + 3.3), size = 0.1 + 0.36 * pick * pick * pick, d = length(p - at) / size;
      h += step(iHash(c + 21.7), 0.25 + 0.6 * surfCrater) * (smoothstep(0.75, 1.0, d) * (1.0 - smoothstep(1.0, 1.45, d)) * 0.7 - (1.0 - smoothstep(0.2, 0.95, d))) * size;
    }
    return h;
  }
  // 얼음: 밝은 지각에 갈라진 줄무늬
  vec3 iceLook(vec3 q, vec3 tint, out float height) {
    float broad = iFbm(q * 2.4);
    float crack = 1.0 - smoothstep(0.0, 0.05, abs(iFbm(q * 3.6 + broad) - 0.5));
    float thin = 1.0 - smoothstep(0.0, 0.04, abs(iFbm(q * 8.0) - 0.5));
    height = broad * 0.05 - crack * 0.015;
    vec3 ice = mix(mix(vec3(0.72, 0.82, 0.9), vec3(0.95, 0.97, 1.0), broad), tint, 0.22);
    return mix(ice, vec3(0.42, 0.5, 0.58), clamp(crack * 0.55 + thin * 0.3, 0.0, 0.8));
  }
  // 바싹 마른 땅: 드러난 해저와 타 버린 대륙
  vec3 barren(vec3 q, out float height) {
    float broad = iFbm(q * 2.1), fine = iFbm(q * 9.0 + broad);
    float ridge = 1.0 - abs(iFbm(q * 3.4 + broad * 1.6) * 2.0 - 1.0);
    height = broad * 0.05 + fine * 0.04 + ridge * ridge * 0.05;
    return mix(vec3(0.27, 0.19, 0.14), vec3(0.66, 0.52, 0.38), smoothstep(0.25, 0.75, broad * 0.55 + fine * 0.45));
  }
  // 물이 있는 행성의 기후. 온도 하나로 얼음·바다·수증기·마른 땅이 이어진다.
  //   얼면 극에서부터 얼음이 내려오고, 더우면 초목이 타고 바다가 얕은 곳부터 말라 소금 띠를 남기며, 끓는 동안 구름이 행성을 덮는다
  // ground: 땅 색, water: 바다 색, sea: 바다인 정도, wet: 물의 양(0~1), clouds: 평소 구름
  void climate(vec3 p, vec3 q, vec3 tint, vec3 ground, vec3 water, float sea, float wet, float clouds, inout vec4 color) {
    float grain = iFbm(q * 3.1);
    float dry = max(1.0 - wet, smoothstep(330.0, 388.0, surfTemp));
    float gone = smoothstep(grain * 0.9 - 0.08, grain * 0.9 + 0.1, dry * 1.02 - 0.09);
    float burnt = smoothstep(306.0, 368.0, surfTemp);
    if (dry > 0.01 || burnt > 0.01) {
      float h;
      vec3 bare = barren(q, h);
      ground = mix(ground, bare * 1.05, burnt * 0.92);
      vec3 bed = mix(bare * 0.72, vec3(0.86, 0.83, 0.77), 4.0 * gone * (1.0 - gone) * 0.8);
      water = mix(water, bed, gone);
      surfHeight += (h - 0.06) * max(burnt, dry) * 0.6;
    }
    color.rgb = mix(ground, water, sea);
    float local = surfTemp + 22.0 - 60.0 * p.y * p.y + (grain - 0.5) * 26.0;
    float frost = (1.0 - smoothstep(253.0, 262.0, local)) * smoothstep(0.0, 0.08, wet);
    if (frost > 0.01) {
      float h;
      vec3 ice = iceLook(q, tint, h);
      // 눈이 덮여 갈라진 얼음보다 희다. 땅 위에서는 지형이 비치게 조금 얇다
      color.rgb = mix(color.rgb, mix(ice, vec3(0.97, 0.985, 1.0), 0.6) * vec3(1.0, 1.06, 1.13), frost * mix(0.9, 0.98, sea));
      // 얼음 두께까지 높이에 더하면 가장자리가 절벽처럼 보인다: 잔 굴곡만 옅게 남긴다
      surfHeight = surfHeight * (1.0 - 0.7 * frost) + (h - 0.025) * 0.3 * frost;
    }
    float cover = clouds * smoothstep(222.0, 262.0, surfTemp);
    float steam = wet * smoothstep(303.0, 366.0, surfTemp);
    if (steam > 0.01) {
      vec3 flow = q * vec3(2.2, 5.0, 2.2) + vec3(surfTime * 0.018, 0.0, surfTime * 0.007);
      float billow = iFbm(flow + iFbm(q * 4.0 - surfTime * 0.012) * 1.4);
      cover = max(cover, steam * smoothstep(0.62 - 0.55 * steam, 0.86 - 0.42 * steam, billow));
    }
    cover *= 1.0 - smoothstep(520.0, 860.0, surfTemp);
    color.rgb = mix(color.rgb, mix(vec3(0.96, 0.97, 1.0), vec3(0.95, 0.9, 0.82), steam), cover * 0.92);
    surfHeight *= 1.0 - steam * 0.85;
    surfSea = sea * (1.0 - gone) * (1.0 - frost) * (1.0 - cover);
    surfCity *= (1.0 - cover * 0.92) * smoothstep(250.0, 268.0, surfTemp) * (1.0 - smoothstep(306.0, 328.0, surfTemp));
  }
  void sandboxSurface(vec3 p, vec2 swirl, inout vec4 color) {
    // 잡음의 해시가 x·y·z를 바꿔도 같은 값이라, 세 축에 같은 값을 더하면 무늬가 거울처럼 반복된다
    vec3 q = p + surfSeed * vec3(1.0, 1.73, 2.41);
    vec3 tint = color.rgb;
    if (surfKind < 0.5) {
      vec3 t = texture2D(surfMap, vUv + swirl).rgb;
      color.rgb = t;
      surfHeight = dot(t, vec3(0.333)) * surfRelief;
      if (surfMarine > 0.5) {
        float cloud = 0.0;
        if (surfEarth > 0.5) {
          cloud = smoothstep(0.12, 0.8, texture2D(surfCloud, vUv + vec2(surfTime * 0.0004, 0.0)).g);
          surfCity = texture2D(surfNight, vUv).rgb;
        }
        climate(p, q, vec3(0.9), t * 1.12, t * 1.12, smoothstep(0.02, 0.1, t.b - t.r), clamp(surfWater / 0.3, 0.0, 1.0), cloud, color);
      } else if (surfWater > 0.002) {
        // 지도가 있는 마른 행성에 물을 부으면 어두운 저지대부터 잠기고, 물가에 풀이 돋는다
        float land = iFbm(q * 1.7) * 0.62 + smoothstep(0.1, 0.75, dot(t, vec3(0.333))) * 0.38;
        float level = mix(0.18, 0.62, surfWater);
        float shore = smoothstep(level, level + 0.02, land);
        vec3 sea = mix(vec3(0.03, 0.11, 0.24), vec3(0.09, 0.32, 0.44), smoothstep(level - 0.14, level, land));
        float mild = smoothstep(272.0, 284.0, surfTemp) * (1.0 - smoothstep(level + 0.03, level + 0.2, land));
        float cloud = smoothstep(0.56, 0.76, iFbm(q * vec3(2.6, 4.4, 2.6) + vec3(surfTime * 0.01, 0.0, 0.0) + iFbm(q * 5.0)));
        climate(p, q, vec3(0.9), mix(t, vec3(0.2, 0.3, 0.13), mild * 0.75), sea, 1.0 - shore, 1.0, cloud * smoothstep(0.0, 0.3, surfWater), color);
      }
    } else if (surfDetail < 0.5) {
      // 점으로 보일 만큼 멀어도 달아오른 천체는 붉게 보인다
      surfGlow = mix(vec3(0.7, 0.1, 0.0), vec3(1.3, 0.7, 0.3), surfHeat) * surfHeat;
      return;
    } else if (surfKind < 1.5 || surfKind > 4.5) {
      float broad = iFbm(q * 1.9), fine = iFbm(q * 8.0 + broad);
      float relief = broad * 0.6 + fine * 0.4;
      vec3 dust = vec3(dot(color.rgb, vec3(0.333)));
      // 넓은 어두운 평원과 밝은 고지가 섞이고, 천체 고유색은 은은하게 남는다
      color.rgb = mix(dust, color.rgb, 0.55) * mix(0.5, 1.4, smoothstep(0.25, 0.72, relief));
      // 큰 행성은 크레이터가 지워지고 산맥과 협곡이 남는다
      float ridge = 1.0 - abs(iFbm(q * 3.4 + broad * 1.6) * 2.0 - 1.0);
      surfHeight = relief * 0.10 + ridge * ridge * 0.07 * (1.0 - surfCrater) + iFbm(q * 1.4) * surfLump;
      color.rgb = mix(color.rgb, color.rgb * vec3(1.22, 0.98, 0.76), smoothstep(0.75, 0.98, ridge) * 0.7);
      if (surfDetail > 1.5) {
        float pits = (craters(q * 3.2) + craters(q * 8.5) * 0.45) * mix(0.3, 1.0, surfCrater);
        surfHeight += pits * 0.08;
        color.rgb *= 1.0 + clamp(pits, -0.5, 0.4) * 0.5;
      }
    } else if (surfKind < 2.5) {
      // 가스 행성: 위도 띠 + 띠를 따라 길게 늘어난 흐름 + 큰 소용돌이 하나
      float warp = iFbm(q * vec3(3.0, 6.0, 3.0)) - 0.5;
      vec3 spot = normalize(vec3(0.7, -0.35, 0.6));
      float eye = length((p - spot) * vec3(1.0, 2.1, 1.0));
      float lat = p.y + warp * 0.10 + 0.12 * exp(-eye * eye * 26.0);
      float band = iNoise(vec3(surfSeed, lat * 9.0, 2.0)) * 0.65 + iNoise(vec3(4.0, lat * 23.0, surfSeed)) * 0.35;
      float flow = iFbm(vec3(p.x * 3.0, lat * 34.0, p.z * 3.0) + warp * 2.0);
      vec3 light = mix(color.rgb, vec3(1.0), 0.35), dark = color.rgb * vec3(0.72, 0.6, 0.52);
      color.rgb = mix(dark, light, smoothstep(0.22, 0.75, band)) * mix(0.86, 1.12, flow);
      color.rgb = mix(color.rgb, color.rgb * vec3(1.05, 0.72, 0.6), (1.0 - smoothstep(0.12, 0.2, eye)) * 0.8);
      // 뜨거운 가스 행성은 밝은 구름이 걷히고 띠 사이로 열이 새어 나온다
      if (surfHeat > 0.01) {
        color.rgb *= 1.0 - 0.75 * surfHeat;
        surfGlow += mix(vec3(0.55, 0.06, 0.02), vec3(1.5, 0.62, 0.22), surfHeat * smoothstep(0.2, 0.8, 1.0 - band)) * surfHeat * (0.25 + 1.1 * flow * (1.0 - band));
      }
    } else if (surfKind < 3.5) {
      color.rgb = iceLook(q, tint, surfHeight);
    } else {
      // 바다 행성: 수분량이 많을수록 해수면이 높다
      float land = iFbm(q * 1.7) * 0.7 + iFbm(q * 6.0) * 0.3;
      float level = mix(0.34, 0.66, surfWater);
      float shore = smoothstep(level, level + 0.02, land);
      vec3 sea = mix(vec3(0.03, 0.11, 0.26), vec3(0.08, 0.34, 0.5), smoothstep(level - 0.14, level, land));
      vec3 ground = mix(vec3(0.24, 0.32, 0.17), vec3(0.52, 0.43, 0.3), smoothstep(level, level + 0.16, land));
      float cloud = smoothstep(0.5, 0.72, iFbm(q * vec3(2.6, 4.4, 2.6) + vec3(surfTime * 0.01, 0.0, 0.0) + iFbm(q * 5.0)));
      surfHeight = shore * (land - level) * 0.25;
      climate(p, q, tint, ground, sea, 1.0 - shore, 1.0, cloud, color);
    }
    // 아주 뜨거운 표면(약 900 K부터): 식은 지각 틈으로 녹은 암석이 비친다
    if (surfHeat > 0.01 && (surfKind < 1.5 || surfKind > 2.5) && surfDetail > 0.5) {
      // 굵은 강과 잔금이 섞이고, 2000 K를 넘기면 남은 지각까지 녹아 온통 마그마 바다가 된다
      float width = 0.02 + 0.085 * surfHeat + 0.5 * smoothstep(0.88, 1.0, surfHeat);
      float river = abs(iFbm(q * 3.4) - 0.5), crease = abs(iFbm(q * 10.0 + river * 3.0) - 0.5);
      float vein = max(1.0 - smoothstep(0.0, width, river), 0.6 * (1.0 - smoothstep(0.0, width * 0.6, crease)));
      color.rgb *= 1.0 - 0.8 * surfHeat;
      surfGlow += (mix(vec3(0.8, 0.09, 0.0), vec3(1.7, 1.02, 0.36), vein * vein * (0.35 + 0.65 * surfHeat)) * vein + vec3(0.10, 0.012, 0.0)) * smoothstep(0.0, 0.35, surfHeat);
    }
  }`;

const LIGHT_GLSL = `
  vec3 smoothN = normalize(vSurfW);
  vec3 surfN = smoothN;
  if (surfDetail > 0.5) {
    // 높이의 화면 미분으로 울퉁불퉁한 면을 만든다. 단위 구 좌표로 계산해 실제 크기가 아주 작은 천체에서도 정밀도가 남는다
    vec3 px = dFdx(vSurfW), py = dFdy(vSurfW);
    vec3 r1 = cross(py, smoothN), r2 = cross(smoothN, px);
    float det = dot(px, r1);
    vec3 slope = sign(det) * (dFdx(surfHeight) * r1 + dFdy(surfHeight) * r2);
    surfN = normalize(max(abs(det), 1e-9) * smoothN - clamp(slope, -abs(det) * 1.5, abs(det) * 1.5));
  }
  vec3 surfV = normalize(normalize(vViewPosition) * mat3(viewMatrix));
  vec3 surfLit = vec3(0.0), surfShine = vec3(0.0), surfRim = vec3(0.0);
  float surfDay = 0.0;
  float surfEdge = pow(1.0 - clamp(dot(smoothN, surfV), 0.0, 1.0), 2.6);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 L = sunDir[i];
    float ground = dot(smoothN, L);
    float shade = pow(max(dot(surfN, L), 0.0), 0.7) * smoothstep(-0.03, 0.08, ground);
    // 고리 그림자: 표면에서 항성으로 가는 빛이 고리면을 지나는 곳의 짙기만큼 가린다
    float facing = dot(L, ringNormal);
    if (ringSpan.y > 0.0 && abs(facing) > 0.001) {
      float reach = -dot(smoothN, ringNormal) / facing;
      float at = (length(smoothN + L * reach) - ringSpan.x) / (ringSpan.y - ringSpan.x);
      if (reach > 0.0 && at > 0.0 && at < 1.0) shade *= 1.0 - 0.8 * texture2D(ringMap, vec2(at, 0.5)).a;
    }
    float level = max(sunColor[i].r, max(sunColor[i].g, sunColor[i].b));
    surfLit += sunColor[i] * shade;
    surfDay += level * smoothstep(-0.12, 0.12, ground);
    surfShine += sunColor[i] * pow(max(dot(surfN, normalize(L + surfV)), 0.0), 70.0) * shade;
    surfRim += sunColor[i] * smoothstep(-0.25, 0.45, ground);
  }
  float surfNightSide = 1.0 - smoothstep(0.0, 0.35, surfDay);
  // 충돌 섬광은 아주 밝으므로 눌러서 표면 무늬가 남게 한다
  vec3 surfFlash = reflectedLight.directDiffuse;
  surfFlash *= 0.7 / (1.0 + max(surfFlash.r, max(surfFlash.g, surfFlash.b)));
  vec3 outgoingLight = diffuseColor.rgb * (surfLit * 1.12 + surfAmbient) + surfFlash
    + surfShine * surfSea * vec3(1.0, 0.93, 0.8) * 0.9
    + surfAirColor * surfRim * surfEdge * surfAir * 0.75
    + surfGlow + surfCity * surfNightSide * 1.25
    + totalEmissiveRadiance;`;

const OUTGOING = /vec3 outgoingLight = [^;]+;/;
const blank = (() => {
  let texture;
  return () => {
    if (!texture) {
      texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
      texture.needsUpdate = true;
    }
    return texture;
  };
})();

function hash(text) {
  let value = 2166136261;
  for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return (value >>> 0) / 4294967296;
}

export function createPlanetMaterial(body) {
  const material = new THREE.MeshPhongMaterial({ color: body.color, specular: 0x000000 });
  const impact = patchImpactSurface(material);
  const compile = material.onBeforeCompile;
  const vectors = () => Array.from({ length: LIGHTS }, () => new THREE.Vector3());
  const uniforms = {
    surfMap: { value: blank() }, surfNight: { value: blank() }, surfCloud: { value: blank() }, ringMap: { value: blank() },
    surfKind: { value: 1 }, surfDetail: { value: 0 }, surfSeed: { value: 3 + hash(`${body.name}${body.id}`) * 40 },
    surfRelief: { value: RELIEF[body.name] ?? 0.008 }, surfEarth: { value: 0 }, surfTime: { value: 0 }, surfHeat: { value: 0 },
    surfLump: { value: 0 }, surfAir: { value: 0 }, surfWater: { value: 0 }, surfTemp: { value: 0 }, surfMarine: { value: 0 }, surfCrater: { value: 1 }, surfAirColor: { value: new THREE.Color(0xffffff) },
    sunDir: { value: vectors() }, sunColor: { value: vectors() }, surfAmbient: { value: 0.045 },
    ringNormal: { value: new THREE.Vector3(0, 1, 0) }, ringSpan: { value: new THREE.Vector2() },
  };
  material.defines = { USE_UV: "" };
  material.extensions = { derivatives: true };
  material.onBeforeCompile = shader => {
    compile(shader);
    Object.assign(shader.uniforms, uniforms);
    const noise = shader.fragmentShader.match(/float iHash[\s\S]*?float iFbm[^\n]*\n/)[0];
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSurfW;\nuniform float surfLump, surfSeed;\n${noise}`)
      // 작은 소행성은 둥글지 않다: 큰 잡음으로 덩어리지게 찌그러뜨린다
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (surfLump > 0.0) transformed *= 1.0 + surfLump * 2.4 * (iFbm(position * 1.4 + surfSeed * vec3(1.0, 1.73, 2.41)) - 0.5);
        vSurfW = normalize(mat3(modelMatrix) * position);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${SURFACE_GLSL}\nvoid main() {`)
      .replace("/* SURFACE */", "sandboxSurface(iP, iSwirlUv, diffuseColor);")
      .replace(OUTGOING, LIGHT_GLSL);
  };
  material.customProgramCacheKey = () => "sandbox-planet-surface";
  return { material, impact, surface: uniforms };
}

export function surfaceKind(body, mapped) {
  if (mapped) return "map";
  if (body.kind === "comet" || body.radius < 2e-6) return "asteroid";
  if (isGasGiant(body)) return "gas";
  const { water = 0, phase, temperature = 0 } = body.thermal ?? {};
  // 바다 행성이 다 얼어붙은 뒤에야 얼음 천체로 넘긴다(그 전에는 같은 셰이더가 얼음과 바다를 섞어 그린다)
  if (water > 0 && phase === "ice" && temperature < 215) return "ice";
  if (water > 0) return "ocean";
  return "rock";
}

const airMix = [new THREE.Color(), new THREE.Color()];
export function airOf(body, kind, temperature = body.thermal?.temperature) {
  const { greenhouse = 0, water = 0 } = body.thermal ?? {};
  const [color, strength] = ATMOSPHERES[body.name] ?? (kind === "gas" ? [body.color, 0.5] : kind === "ocean" ? [0x7cbcff, 0.9]
    : [0xdcc8b0, Math.min(0.8, greenhouse * 0.5)]);
  if (kind === "gas" || !Number.isFinite(temperature)) return [color, strength];
  // 수증기로 뿌옇게 부풀고, 녹은 땅 위에서는 붉은 연무가 되며, 얼어붙으면 옅어진다
  const { smoothstep } = THREE.MathUtils;
  const steam = water > 0 ? smoothstep(temperature, 305, 373) : 0;
  const molten = smoothstep(temperature, 900, 1700);
  const frozen = water > 0 ? 1 - smoothstep(temperature, 200, 262) : 0;
  if (!steam && !molten && !frozen) return [color, strength];
  const mixed = airMix[0].set(color).lerp(airMix[1].set(0xf3e2cc), steam * 0.75).lerp(airMix[1].set(0xff7a3a), molten).getHex();
  return [mixed, (strength + (Math.max(strength, 0.95) - strength) * steam) * (1 - 0.55 * frozen) * (1 - 0.35 * molten) + 0.25 * molten];
}

// 화면의 온도와 물은 실제 값을 조금 늦게 따라간다. 빠른 배속이나 편집으로 값이 튀어도 얼고 끓는 과정이 이어져 보인다
export function easeClimate(state, { temperature = 0, water = 0 } = {}, dt) {
  const goal = Math.max(1, temperature);
  if (!state) return { temperature: goal, water };
  const share = 1 - Math.exp(-dt * 1.3);
  state.temperature *= (goal / state.temperature) ** share;
  state.water += (water - state.water) * share;
  return state;
}

// 매 프레임: 천체 상태 → 표면 셰이더 값. lights는 [{ direction, color, weight }] (weight 합 1)
export function updateSurface(surface, body, { texture, night, cloud, lights, pixels, time, ring, climate = easeClimate(null, body.thermal) }) {
  const mapped = Boolean(texture?.image);
  const kind = surfaceKind(body, mapped);
  surface.surfKind.value = KIND[kind];
  surface.surfDetail.value = pixels < 5 ? 0 : pixels < 16 ? 1 : 2;
  if (mapped) surface.surfMap.value = texture;
  surface.surfEarth.value = mapped && night?.image && cloud?.image ? 1 : 0;
  if (surface.surfEarth.value) {
    surface.surfNight.value = night;
    surface.surfCloud.value = cloud;
  }
  surface.surfTime.value = time;
  surface.surfMarine.value = mapped && body.name === "지구" ? 1 : 0;
  surface.surfWater.value = kind === "gas" ? 0 : climate.water;
  surface.surfTemp.value = climate.temperature;
  surface.surfHeat.value = THREE.MathUtils.smoothstep(climate.temperature, 850, 2200);
  // 반지름 약 300 km보다 작으면 제 중력으로 둥글어지지 못한다
  surface.surfLump.value = body.kind === "planet" ? 0 : 0.3 * (1 - THREE.MathUtils.smoothstep(body.radius, 6e-7, 2.2e-6));
  surface.surfCrater.value = 1 - THREE.MathUtils.smoothstep(body.radius, 1.4e-5, 4e-5);
  const [airColor, air] = airOf(body, kind, climate.temperature);
  surface.surfAirColor.value.set(airColor);
  surface.surfAir.value = air;
  for (let i = 0; i < LIGHTS; i++) {
    const light = lights[i];
    if (light) {
      surface.sunDir.value[i].copy(light.direction);
      surface.sunColor.value[i].set(light.color.r, light.color.g, light.color.b).multiplyScalar(light.weight);
    } else surface.sunColor.value[i].set(0, 0, 0);
  }
  if (ring) {
    surface.ringMap.value = ring.texture;
    surface.ringNormal.value.fromArray(body.ring.normal).normalize();
    surface.ringSpan.value.set(body.ring.inner, body.ring.outer);
  } else surface.ringSpan.value.set(0, 0);
}

// 가까이서 보이는 대기층: 행성보다 조금 큰 구의 안쪽 면을 그려, 가장자리 바깥으로 얇게 번지는 빛을 만든다
const AIR_SCALE = 1.045;
export function createAirShell(geometry) {
  const uniforms = { color: { value: new THREE.Color() }, strength: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec3 vN, vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * position);
        vV = normalize(-mv.xyz) * mat3(viewMatrix);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 color, sunDir; uniform float strength; varying vec3 vN, vV;
      void main() {
        float limb = ${Math.sqrt(1 - 1 / AIR_SCALE ** 2).toFixed(4)};
        float depth = clamp(-dot(normalize(vN), normalize(vV)) / limb, 0.0, 1.0);
        float day = smoothstep(-0.3, 0.5, dot(normalize(vN), sunDir));
        gl_FragColor = vec4(color * depth * depth * day * strength, 1.0);
      }`,
  }));
  return {
    mesh,
    update(target, [color, strength], direction) {
      mesh.position.copy(target.position);
      mesh.scale.copy(target.scale).multiplyScalar(AIR_SCALE);
      uniforms.color.value.set(color);
      uniforms.strength.value = strength * 0.9;
      uniforms.sunDir.value.copy(direction);
    },
    dispose() {
      mesh.removeFromParent();
      mesh.material.dispose();
    },
  };
}
