// 달 착륙지 가까이의 땅: 작은 크레이터, 착륙선 그림자, 엔진이 쓸어 내는 먼지.
// 위성 사진은 가까이서 흐려지므로 카메라에서 땅까지의 광선을 직접 풀어 미터 단위로 그린다.
// 크레이터의 크기 비율은 달을 따르지만 자리는 꾸민 것이다. known에 적은 것만 실제 자리와 크기다.
import { Matrix3, Matrix4, Vector2, Vector3, Vector4 } from "three";
import { MOON_R } from "./paths";

const METER = 1e-6;
const PARTS = 14;
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// [동쪽 m, 북쪽 m, 반지름 m, 깊이 정도]. 거리와 지름: Apollo Lunar Surface Journal, 102:43:26과 102:44:25 주석
export const KNOWN_CRATERS = {
  "apollo-11": [[60, 0, 15, 0.75], [550, 0, 82.5, 0.8]], // 리틀 웨스트, 웨스트
};

// 엔진이 먼지를 쓸어 내는 정도(0~1). 암스트롱은 30 m가 조금 안 되는 높이에서 처음 보았고,
// 공기가 없어 엔진을 끄자마자 사라졌다고 했다
export function dustStrength({ height, burning, sinceCutoff = 0 }) {
  if (burning) return 1 - smooth(height, 6, 30);
  return sinceCutoff >= 0 && sinceCutoff < 0.8 ? 1 - sinceCutoff / 0.8 : 0;
}

const GLSL = `
  uniform float mgFade, mgPixel, mgDust, mgTime, mgShadowOn;
  uniform vec3 mgCamera, mgSun;
  uniform vec2 mgSize, mgDustAt;
  uniform mat3 mgToSite;
  uniform vec4 mgLens;
  uniform vec4 mgKnown[2];
  uniform vec4 mgFrom[${PARTS}];
  uniform vec3 mgTo[${PARTS}];
  vec2 mgHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float mgNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mgHash(i).x, mgHash(i + vec2(1.0, 0.0)).x, f.x), mix(mgHash(i + vec2(0.0, 1.0)).x, mgHash(i + 1.0).x, f.x), f.y);
  }
  // 그릇 모양 구덩이와 둘레 둔덕의 기울기
  vec2 mgBowl(vec2 d, float r, float depth) {
    float q = length(d) / r;
    if (q > 2.2 || q < 0.0001) return vec2(0.0);
    float inside = 0.8 * depth * q, outside = -0.34 * depth * exp(-(q - 1.0) * 3.2) * (1.0 - smoothstep(1.7, 2.2, q));
    return d / (q * r) * mix(inside, outside, smoothstep(0.86, 1.12, q));
  }
  vec2 mgCraters(vec2 p, float cell, float turn, float footprint) {
    float show = 1.0 - smoothstep(0.06, 0.24, footprint / cell);
    if (show <= 0.0) return vec2(0.0);
    mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    vec2 g = spin * p / cell + turn * 7.3, id = floor(g);
    vec2 a = mgHash(id), b = mgHash(id + 71.7);
    if (b.x > 0.78) return vec2(0.0);
    float r = mix(0.05, 0.22, a.x * a.x);
    vec2 centre = 0.5 + (vec2(a.y, b.y) - 0.5) * (1.0 - 4.4 * r);
    return show * (mgBowl((fract(g) - centre) * cell, r * cell, mix(0.12, 0.5, b.x * b.x * 1.6)) * spin);
  }
  // 태양 쪽 광선과 착륙선 부품(캡슐) 사이의 거리로 그림자를 만든다
  float mgCast(vec3 p, vec4 from, vec3 to, float footprint) {
    vec3 axis = to - from.xyz, w = p - from.xyz;
    float a = dot(axis, axis), b = dot(axis, mgSun), d = dot(axis, w), e = dot(mgSun, w);
    float s = clamp((d - b * e) / max(a - b * b, 0.0001), 0.0, 1.0);
    vec3 at = from.xyz + axis * s;
    float along = max(0.0, dot(at - p, mgSun));
    float gap = length(at - p - mgSun * along), soft = 0.0047 * along + footprint * 0.7 + 0.02;
    return 1.0 - smoothstep(from.w - soft, from.w + soft, gap);
  }
`;

export function createMoonGround(craters = []) {
  const known = [0, 1].map(i => new Vector4(...(craters[i] ?? [0, 0, 0, 0])));
  const uniforms = {
    mgFade: { value: 0 }, mgPixel: { value: 0 }, mgDust: { value: 0 }, mgTime: { value: 0 }, mgShadowOn: { value: 0 },
    mgCamera: { value: new Vector3() }, mgSun: { value: new Vector3(0, 0, 1) }, mgSize: { value: new Vector2(1, 1) }, mgDustAt: { value: new Vector2() },
    mgToSite: { value: new Matrix3() }, mgLens: { value: new Vector4(1, 1, 0, 0) }, mgKnown: { value: known },
    mgFrom: { value: Array.from({ length: PARTS }, () => new Vector4()) }, mgTo: { value: Array.from({ length: PARTS }, () => new Vector3()) },
  };
  const east = new Vector3(), north = new Vector3(), up = new Vector3(), origin = new Vector3(), tmp = new Vector3();
  const basis = new Matrix4();
  // 장면 좌표를 착륙지 기준 미터(동, 북, 위)로
  const toSite = (point, out) => { tmp.copy(point).sub(origin).divideScalar(METER); return out.set(tmp.dot(east), tmp.dot(north), tmp.dot(up)); };

  return {
    uniforms,
    // 착륙선 그림자를 여기서 그리고 있는지
    get shadowed() { return uniforms.mgFade.value > 0 && uniforms.mgShadowOn.value > 0; },
    reset() { uniforms.mgFade.value = 0; },
    patch(material) {
      const inner = material.onBeforeCompile, key = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        inner(shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = GLSL + shader.fragmentShader
          .replace("#include <map_fragment>", "#include <map_fragment>\n vec2 mgAt = vec2(0.0); float mgFoot = 0.0, mgNear = 0.0;")
          .replace("#include <normal_fragment_maps>", `
            #include <normal_fragment_maps>
            if (mgFade > 0.0) {
              vec2 screen = gl_FragCoord.xy / mgSize * 2.0 - 1.0;
              vec3 ray = mgToSite * normalize(vec3((screen + mgLens.zw) / mgLens.xy, -1.0));
              if (ray.z < -0.0005) {
                float reach = mgCamera.z / -ray.z;
                mgAt = mgCamera.xy + ray.xy * reach;
                mgFoot = reach * mgPixel / sqrt(max(-ray.z, 0.02));
                mgNear = mgFade * (1.0 - smoothstep(6000.0, 12000.0, length(mgAt)));
                vec2 slope = vec2(0.0);
                float cell = 1.7;
                for (int i = 0; i < 8; i++) {
                  slope += mgCraters(mgAt, cell, 0.7 + float(i) * 1.9, mgFoot);
                  cell *= 2.05;
                }
                // 착륙선이 선 자리는 고른 땅이다
                slope *= mix(0.2, 1.0, smoothstep(5.0, 12.0, length(mgAt)));
                for (int i = 0; i < 2; i++) if (mgKnown[i].z > 0.0) slope += mgBowl(mgAt - mgKnown[i].xy, mgKnown[i].z, mgKnown[i].w);
                float grain = 1.0 - smoothstep(0.05, 0.3, mgFoot);
                if (grain > 0.0) slope += grain * 0.16 * (vec2(mgNoise(mgAt * 3.1), mgNoise(mgAt * 3.1 + 53.0)) - 0.5);
                float patches = 0.6 * mgNoise(mgAt / 23.0) + 0.4 * mgNoise(mgAt / 6.1 + 19.0);
                diffuseColor.rgb *= mix(1.0, 0.88 + 0.24 * patches, mgNear);
                normal = normalize(mix(normal, normalize(vec3(-slope, 1.0)) * mgToSite, mgNear));
              }
            }`)
          .replace("#include <output_fragment>", `
            if (mgNear > 0.0) {
              if (mgShadowOn > 0.0) {
                float shade = 0.0;
                for (int i = 0; i < ${PARTS}; i++) if (mgFrom[i].w > 0.0) shade = max(shade, mgCast(vec3(mgAt, 0.0), mgFrom[i], mgTo[i], mgFoot));
                outgoingLight *= 1.0 - 0.9 * shade * mgNear * mgShadowOn;
              }
              if (mgDust > 0.0) {
                // 땅에 붙어 바깥으로 곧게 달아나는 얇은 먼지막
                vec2 away = mgAt - mgDustAt;
                float far = length(away);
                vec2 dir = away / max(far, 0.01);
                float run = far - mgTime * 5.0; // 10배속에서도 줄무늬가 튀지 않는 빠르기
                float streak = 0.6 * mgNoise(vec2(dir.x * 31.0 + dir.y * 17.0, run / 11.0)) + 0.4 * mgNoise(vec2(dir.y * 58.0 - dir.x * 29.0 + 7.0, run / 6.0 + 31.0));
                float veil = mgDust * mix(0.25, 1.0, smoothstep(0.25, 0.8, streak)) * smoothstep(0.6, 2.6, far) * exp(-far / 26.0);
                outgoingLight = mix(outgoingLight, directLight.color * vec3(0.062, 0.059, 0.054), min(0.75, veil) * mgNear);
              }
            }
            #include <output_fragment>`);
      };
      material.customProgramCacheKey = () => key + "-moon-ground";
    },
    // at(위도, 경도) → 장면 좌표. parts: [[시작점, 끝점, 반지름 m], ...] (장면 좌표)
    update({ at, site, moon, camera, sun, width, height, parts = [], dust = 0, dustAt = null, time = 0 }) {
      up.copy(at(site[0], site[1])).sub(moon).normalize();
      origin.copy(moon).addScaledVector(up, MOON_R);
      const away = tmp.copy(camera.position).sub(origin).length() / METER;
      const fade = 1 - smooth(away, 3000, 9000);
      if (fade <= 0) return;
      north.copy(at(site[0] + 0.01, site[1])).sub(moon).normalize().sub(up);
      north.addScaledVector(up, -north.dot(up)).normalize();
      east.crossVectors(north, up);
      toSite(camera.position, uniforms.mgCamera.value);
      if (uniforms.mgCamera.value.z <= 0.05) return;
      uniforms.mgFade.value = fade;
      uniforms.mgSun.value.set(sun.dot(east), sun.dot(north), sun.dot(up)).normalize();
      // 카메라 방향 → 착륙지 방향(행: 동, 북, 위)
      basis.set(east.x, east.y, east.z, 0, north.x, north.y, north.z, 0, up.x, up.y, up.z, 0, 0, 0, 0, 1).multiply(basisOf(camera));
      uniforms.mgToSite.value.setFromMatrix4(basis);
      const { elements } = camera.projectionMatrix;
      uniforms.mgLens.value.set(elements[0], elements[5], elements[8], elements[9]);
      uniforms.mgSize.value.set(width, height);
      uniforms.mgPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height;
      uniforms.mgShadowOn.value = parts.length && uniforms.mgSun.value.z > 0.02 ? 1 : 0;
      for (let i = 0; i < PARTS; i++) {
        const part = parts[i], from = uniforms.mgFrom.value[i];
        if (!part) { from.w = 0; continue; }
        const { x, y, z } = toSite(part[0], uniforms.mgTo.value[i]);
        from.set(x, y, z, part[2]);
        toSite(part[1], uniforms.mgTo.value[i]);
      }
      uniforms.mgDust.value = dust;
      uniforms.mgTime.value = time;
      if (dustAt) { const { x, y } = toSite(dustAt, tmp2); uniforms.mgDustAt.value.set(x, y); }
    },
  };
}

const rotation = new Matrix4();
const tmp2 = new Vector3();
const basisOf = camera => rotation.makeRotationFromQuaternion(camera.quaternion);

// 아폴로 착륙선을 이루는 부품(기체 좌표 m, 원점은 발에서 3.62 m 위): 하강단, 상승단, 다리 넷과 발판 넷
const LEGS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const LM_DESCENT = [
  [[0, -1.3, 0], [0, -0.5, 0], 2],
  ...LEGS.map(([x, z]) => [[x * 1.9, -0.7, z * 1.9], [x * 4.1, -3.4, z * 4.1], 0.13]),
  ...LEGS.map(([x, z]) => [[x * 4.1, -3.5, z * 4.1], [x * 4.1, -3.45, z * 4.1], 0.45]),
];
export const LM_ASCENT = [[[0, 1.1, 0], [0, 2, 0], 1.75]];
export const partsOf = (holder, parts) => parts.map(([from, to, r]) => [
  new Vector3(...from).multiplyScalar(METER).applyQuaternion(holder.quaternion).add(holder.position),
  new Vector3(...to).multiplyScalar(METER).applyQuaternion(holder.quaternion).add(holder.position), r]);

// 착륙선 곁에 선 사람에게 햇빛이 드는 정도(0 = 착륙선 그늘). 자리와 해의 방향은 착륙선 기체 좌표(m)
export function sunlitBeside(feet, sun) {
  let lit = 1;
  for (const [from, to, r] of [LM_DESCENT[0], ...LM_ASCENT]) {
    const middle = new Vector3(...from).add(new Vector3(...to)).multiplyScalar(0.5);
    const away = middle.sub(new Vector3(feet.x, feet.y + 1, feet.z)), along = away.dot(sun);
    if (along > 0) lit = Math.min(lit, smooth(away.addScaledVector(sun, -along).length(), r - 0.2, r + 0.4));
  }
  return lit;
}
