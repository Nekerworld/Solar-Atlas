// 크로니클 무대 공용 상수·도우미(별·궤적선·지구 셰이더·작은 천체·페이드 등)
import * as THREE from "three";
import { createSurfaceRegions, SURFACE_REGION_GLSL } from "./surfaceRegions";
import { moonScene, samplePlan } from "./paths";

export const AU = 10;
export const M = 1e-6; // 1 m (geo 단위)
export const TODAY = "2026-12-03";
export const asset = path => `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;
export const PLANET_COLORS = { Mercury: "#b9a68f", Venus: "#f1d59a", Earth: "#6fb6ff", Mars: "#ff8a5c", Jupiter: "#e8c39a", Saturn: "#f3dc9c", Uranus: "#a8e6ef", Neptune: "#6d8cff" };
export const PERIOD_DAYS = { Mercury: 88, Venus: 225, Earth: 365.25, Mars: 687, Jupiter: 4333, Saturn: 10759, Uranus: 30687, Neptune: 60190 };
export const V = () => new THREE.Vector3();
export const toV = (a, out = V()) => out.set(a[0], a[1], a[2]);
export const ease = s => s * s * (3 - 2 * s);

// ───────────────────────── 공용 도우미
export function starField(count = 2600, radius = 1) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const z = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    positions.set([r * Math.cos(a) * radius, z * radius, r * Math.sin(a) * radius], i * 3);
    const t = rnd();
    colors.set(t < 0.2 ? [1, 0.85, 0.7] : t < 0.5 ? [0.75, 0.85, 1] : [1, 1, 1], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }));
  points.renderOrder = -10;
  points.frustumCulled = false;
  return points;
}

export function trailLines(points, futureColor, pastColor) {
  const positions = new Float32Array(points.length * 3);
  points.forEach((p, i) => positions.set(p, i * 3));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const future = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: futureColor, transparent: true, opacity: 0.32, depthWrite: false }));
  const past = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: pastColor, transparent: true, opacity: 0.95, depthWrite: false }));
  future.frustumCulled = past.frustumCulled = false;
  past.renderOrder = 2;
  return { future, past, count: points.length, setProgress(index) { past.geometry.setDrawRange(0, Math.max(0, Math.min(points.length, index + 1))); } };
}

// 지구–달 궤적을 기준 천체별 구간으로 나눈다(달 중력권 반지름 66,000km 안은 달 기준).
// 달 기준 구간은 달 위치를 뺀 좌표라, 달 궤도를 수십 바퀴 돌아도 용수철이 아닌 고리로 겹친다.
export const MOON_SOI = 66;
export const EARTH_SOI = 924;
export const SUN_MU = 0.29591220828559; // (0.1 AU)³/일² — helio 장면 단위
// 근접 구간 표적의 중력 상수(km³/s²)와 중력권 반지름(km)
export const TARGET_GRAVITY = {
  199: { mu: 22032, soi: 112000 }, 301: { mu: 4902.8, soi: 66100 }, 499: { mu: 42828, soi: 577000 },
  599: { mu: 1.26687e8, soi: 48.2e6 }, 699: { mu: 3.7931e7, soi: 54.8e6 }, 799: { mu: 5.794e6, soi: 51.8e6 },
  899: { mu: 6.8365e6, soi: 86.8e6 }, 999: { mu: 869.6, soi: 3.1e6 },
  Mercury: { mu: 22032, soi: 112000 }, Venus: { mu: 324859, soi: 616000 }, Mars: { mu: 42828, soi: 577000 },
  Jupiter: { mu: 1.26687e8, soi: 48.2e6 }, Saturn: { mu: 3.7931e7, soi: 54.8e6 }, Moon: { mu: 4902.8, soi: 66100 },
};
export const EARTH_MU = 398600.4418e-9; // (1000 km)³/s²
export const MOON_MU = 4902.8e-9;
export const ORIGIN = new THREE.Vector3();
export function buildFrameSegments(plan) {
  const samples = samplePlan(plan);
  // 단계 사이에 비어 있는 시간(접근 등)도 채운다
  const filled = [];
  for (let i = 0; i < samples.length; i++) {
    filled.push(samples[i]);
    const next = samples[i + 1];
    if (next && next[0] - samples[i][0] > 0.02) {
      for (let k = 1; k < 40; k++) {
        const jd = samples[i][0] + (next[0] - samples[i][0]) * k / 40;
        filled.push([jd, ...plan.craft(jd)]);
      }
    }
  }
  const segments = [];
  let current = null;
  for (const [jd, x, y, z] of filled) {
    const m = moonScene(jd);
    const rel = [x - m[0], y - m[1], z - m[2]];
    const frame = Math.hypot(...rel) < MOON_SOI ? "moon" : "earth";
    if (!current || current.frame !== frame) {
      // 이음매가 끊기지 않도록 경계 점을 양쪽에 넣는다
      const prev = current;
      current = { frame, points: [], times: [] };
      segments.push(current);
      if (prev) { prev.points.push(frame === "moon" ? [x, y, z] : rel); prev.times.push(jd); }
    }
    current.points.push(frame === "moon" ? rel : [x, y, z]);
    current.times.push(jd);
  }
  return segments.filter(seg => seg.points.length > 1);
}

export const LOG_DEPTH_V = ["#include <common>", "#include <logdepthbuf_pars_vertex>"].join("\n");
export function earthMaterial(texture) {
  const day = texture("assets/8k_earth_daymap.jpg", false);
  const night = texture("assets/8k_earth_nightmap.jpg", false);
  const surface = createSurfaceRegions("Earth", texture, day, night);
  const material = new THREE.ShaderMaterial({
    extensions: { derivatives: true },
    uniforms: { day: { value: day }, night: { value: night }, ...surface.uniforms, sunDir: { value: new THREE.Vector3(1, 0, 0) },
      air: { value: 0 } }, // 대기권 안에서 내려다볼 때 땅과 바다 앞에 끼는 푸른 공기
    vertexShader: `${LOG_DEPTH_V}
      varying vec2 vUv; varying vec3 vN; varying vec3 vAt;
      void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vAt = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform sampler2D day; uniform sampler2D night; uniform vec3 sunDir; uniform float air; varying vec2 vUv; varying vec3 vN; varying vec3 vAt;
      uniform sampler2D regionNight;
      uniform float regionNightColor;
      ${SURFACE_REGION_GLSL}
      void main(){
        #include <logdepthbuf_fragment>
        float d = dot(normalize(vN), sunDir);
        vec3 dc = texture2D(day, vUv).rgb; vec3 nc = texture2D(night, vUv).rgb;
        float k = smoothstep(-0.12, 0.18, d);
        vec3 nocturnal = nc * vec3(1.0, 0.85, 0.6) * 1.1 + dc * 0.07;
        if (regionStrength > 0.0) {
          vec2 localUv = surfaceRegionUv(vUv);
          float detail = surfaceRegionWeight(vUv, localUv, vec2(8192.0, 4096.0));
          vec3 localDay = texture2D(regionDay, localUv).rgb;
          vec3 localNight = texture2D(regionNight, localUv).rgb;
          float coloredLight = max(localNight.r - 0.78 * localNight.b - 0.025, 0.0);
          float viirsLight = localNight.r * 0.35;
          float light = mix(viirsLight, coloredLight, regionNightColor);
          vec3 nightDetail = localDay * 0.09 + vec3(1.0, 0.77, 0.49) * (light / (0.68 + light));
          nocturnal = mix(nocturnal, nightDetail, detail);
          dc = mix(dc, localDay, detail);
        }
        vec3 c = mix(nocturnal, dc * (0.18 + 0.95 * max(d, 0.0)), k);
        if (air > 0.0) {
          // 비스듬히 볼수록 공기를 길게 지나 더 푸르고, 지평선 가까이는 희다
          float slant = max(0.04, dot(normalize(vN), normalize(cameraPosition - vAt)));
          float thick = (1.0 - exp(-0.3 / slant)) * air;
          vec3 scatter = mix(vec3(0.10, 0.36, 0.56), vec3(0.62, 0.75, 0.86), thick * thick * thick) * smoothstep(-0.08, 0.3, d);
          c = mix(c, scatter, thick * k);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return { material, surface };
}
export function atmosphere(radius, color = "#5aa8ff", power = 3.2) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
    uniforms: { glow: { value: new THREE.Color(color) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, power: { value: power } },
    vertexShader: `${LOG_DEPTH_V}
      varying vec3 vN; varying vec3 vView;
      void main(){ vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0); vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform vec3 glow; uniform vec3 sunDir; uniform float power; varying vec3 vN; varying vec3 vView;
      void main(){
        #include <logdepthbuf_fragment>
        float rim = pow(1.0 - abs(dot(vN, vView)), power);
        float lit = 0.25 + 0.75 * smoothstep(-0.3, 0.4, dot(vN, sunDir));
        gl_FragColor = vec4(glow * rim * lit * 1.6, rim * lit);
      }`,
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
}
export function shell(radius, color) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 48), new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(color) } },
    vertexShader: `${LOG_DEPTH_V}
      varying vec3 vN; varying vec3 vView;
      void main(){ vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0); vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform vec3 tint; varying vec3 vN; varying vec3 vView;
      void main(){
        #include <logdepthbuf_fragment>
        float rim = pow(1.0 - abs(dot(vN, vView)), 2.5);
        gl_FragColor = vec4(tint, 0.05 + rim * 0.45);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
}

// 작은 천체 모양: 정이십면체를 결정론적 잡음으로 변형
export function rockyGeometry(shape) {
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const p = geometry.attributes.position;
  const v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1 + 0.07 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.cos(v.z * 5.7) + 0.04 * Math.sin(v.y * 13 + v.x * 9);
    if (shape === "spin") r *= 1 + 0.18 * (1 - Math.abs(v.y)) ** 3 - 0.1 * Math.abs(v.y);
    if (shape === "potato") r *= 1 + 0.25 * v.x * v.x - 0.12 * v.y * v.y;
    v.multiplyScalar(r);
    if (shape === "duck" || shape === "peanut") {
      const lobe = v.x > 0 ? 1 : -1;
      const big = shape === "duck" && lobe < 0 ? 1.25 : 1;
      v.multiplyScalar(0.62 * big);
      v.x += lobe * (shape === "duck" ? 0.55 : 0.5);
      v.y *= 0.85;
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// ───────────────────────── 무대
export const KEY_ORBIT = /flyby|swing|assist|jupiter|saturn|uranus|neptune|pluto|venus|mars-flyby|soi|moi|loi|tli|tei|orbit-insert|근접|플라이바이|스윙바이|중력 도움|궤도 진입|궤도 투입|통과/i;
// 기체 모형을 가까이서 보는 챕터인지, 궤도를 넓게 보는 챕터(성간 뷰)인지. 궤도선·빛점·아이콘은 넓게 보는 챕터에만 나온다.
// 사용자가 당기거나 민 거리가 아니라 연출 시점(desired)으로 정한다
export function isMapView(desired, world, chapter, departure = false) {
  if (desired.icon) return true;
  if (departure || desired.follow || chapter?.view === "earthrise") return false;
  if (world === "helio") return !desired.probe;
  return world === "geo" && desired.dist > 1.5; // 1,500 km
}
// 불꽃 깜빡임: 재생을 멈추면 함께 멈춘다(마지막 모양 유지)
export const flame = { paused: false, value: 1 };
export function flameFlicker() {
  if (!flame.paused) flame.value = 0.9 + Math.random() * 0.2;
  return flame.value;
}

// 분리된 단·부스터를 서서히 투명하게(불꽃 같은 가산 혼합 재질은 그대로)
// 원래 불투명한 재질은 반투명으로 바꾸지 않고 "디더링"으로 사라지게 한다:
// 4×4 바이어 무늬로 픽셀 일부를 버리면 물체가 불투명한 채로 깊이가 유지되어,
// 반투명 정렬 문제(분리된 부스터의 노즐·안쪽 부품이 껍데기 너머로 비쳐 보임)가 생기지 않는다.
const DITHER_GLSL = `
uniform float chronicleFade;
float chronicleBayer(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  int i = int(q.x + q.y * 4.0);
  float m[16];
  m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;
  m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
  for (int k = 0; k < 16; k++) if (k == i) return (m[k] + 0.5) / 16.0;
  return 0.5;
}
`;
function installDither(m) {
  const uniform = { value: 1 };
  const previous = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    previous?.call(m, shader, renderer);
    if (!shader.fragmentShader.includes("void main() {")) return;
    shader.uniforms.chronicleFade = uniform;
    shader.fragmentShader = DITHER_GLSL + shader.fragmentShader.replace("void main() {",
      "void main() {\n  if (chronicleFade < 0.999 && chronicleBayer(gl_FragCoord.xy) > chronicleFade) discard;");
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => `${key ? key() : ""}|chronicleDither`;
  m.needsUpdate = true;
  return uniform;
}
export function fadeObject(obj, alpha) {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 50) / 50;
  if (obj.userData.fadeAlpha === a) return;
  obj.userData.fadeAlpha = a;
  obj.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return;
    if (!mesh.userData.fadeOwn) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (list.some(m => m.blending === THREE.AdditiveBlending || m.userData.chronicleExhaust)) return;
      mesh.material = Array.isArray(mesh.material) ? list.map(m => m.clone()) : mesh.material.clone();
      mesh.userData.fadeOwn = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(m => ({
        m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite,
        dither: m.transparent ? null : installDither(m),
      }));
    }
    for (const base of mesh.userData.fadeOwn) {
      if (base.dither) {
        base.dither.value = a;
        continue;
      }
      // 원래 반투명한 재질(유리·막 등)은 예전처럼 불투명도로
      base.m.opacity = base.opacity * a;
      base.m.transparent = base.transparent || a < 1;
      base.m.depthWrite = a < 1 ? false : base.depthWrite;
    }
  });
}
