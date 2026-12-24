import * as THREE from "three";
import { createPulsar } from "./genesisEffects";

// '먼 미래' 3D 장면. 별이 다 타고 남은 잔해의 끝없는 뒷이야기.
//   blackDwarf   하얗게 식던 백색왜성이 빛을 잃고 검붉게 꺼진다
//   ironStar     빛 없는 쇳빛 공(철 별)            limitBreak  한계를 넘어 떨리며 붉게 달아오른다
//   bdSupernova  섬광과 함께 바깥층이 날아가고 가운데 중성자별이 남는다
//   collapse     철 별이 단숨에 작고 푸른 중성자별로 무너진다
//   coldNeutron  식어 어두워진 중성자별           bhCollapse  중성자별이 블랙홀로 무너진다
//   hawking      블랙홀 둘레에서 입자 쌍이 생겨 하나는 떨어지고 하나는 빠져나가며, 블랙홀이 줄다 섬광과 함께 사라진다
// 미시 세계(카메라가 별 속으로 들어간 것처럼 확대):
//   tunnel        보어 모형 원자(가운데 원자핵 + 전자 궤도)와 밀어내는 벽(점선 고리). 다른 원자핵들이 벽에 밀려 스쳐 지나간다
//   tunnelMerge   그중 단 하나가 벽을 뚫고(흐릿하게) 들어가 원자핵과 합쳐진다(양자 터널링)
//   captureHold   포획 직전: 철 원자핵 둘레를 전자들이 돌기만 한다(설명하는 동안)
//   capture       철 원자핵 둘레의 전자가 차례로 빨려 들어가 양성자(주황)를 중성자(파랑)로 바꾸고, 중성미자가 튀어 나간다
//   pairs         빈 공간에서 입자·반입자 쌍이 생겼다가 다시 만나 빛으로 사라진다(쌍생성·쌍소멸)
//   pairsHorizon  사건의 지평선 바로 바깥에서 생긴 쌍은 하나가 떨어지고 하나가 빠져나간다(호킹 복사)
export const FAR_MICRO = new Set(["tunnel", "tunnelMerge", "captureHold", "capture", "pairs", "pairsHorizon"]);
// 미시 세계에 있는 동안 뒤의 큰 장면이 갖출 모습
const MICRO_MACRO = { tunnel: "ironStar", tunnelMerge: "ironStar", captureHold: "ironStar", capture: "ironStar", pairs: "hawking", pairsHorizon: "hawking" };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const WHITE_DWARF = [0.85, 0.88, 0.96];
const DARK = [0.07, 0.05, 0.06];
const IRON = [0.46, 0.43, 0.4];
const NEUTRON_STAR = [0.72, 0.84, 1];
const PROTON = [1, 0.55, 0.32];
const NEUTRON = [0.42, 0.62, 1];
const ELECTRON = [0.55, 0.95, 1];
const POSITRON = [1, 0.5, 0.85];

// 큰 장면의 목표값: size(반지름) col(표면) rim(가장자리 빛) glow(빛무리) gcol(빛무리 색) hole(블랙홀)
const BASE = { size: 0.5, col: IRON, rim: 0.12, glow: 0, gcol: [1, 0.6, 0.4], hole: 0, holeSize: 0.3, shake: 0, band: 0, blotch: 0, grain: 1 };
const TARGETS = {
  blackDwarf: p => ({ ...BASE, col: mix3(WHITE_DWARF, DARK, smooth(0, 0.85, p)), rim: 0.35 * (1 - p) + 0.08, glow: 0.7 * (1 - smooth(0, 0.9, p)) + 0.04, gcol: mix3([0.85, 0.9, 1], [1, 0.35, 0.2], p), band: 1 - p, blotch: p, grain: 0 }),
  ironStar: () => ({ ...BASE }),
  limitBreak: p => ({ ...BASE, col: mix3(IRON, [0.75, 0.32, 0.2], p), glow: 0.35 * p, gcol: [1, 0.4, 0.2], shake: p }),
  bdSupernova: p => ({ ...BASE, grain: 0, size: 0.07, col: NEUTRON_STAR, rim: 0.6, glow: 0.8, gcol: [0.75, 0.85, 1], shake: 0 * p }),
  collapse: p => ({ ...BASE, size: 0.5 - 0.42 * smooth(0, 0.6, p), col: mix3(IRON, NEUTRON_STAR, smooth(0.2, 0.7, p)), rim: 0.6 * p, glow: 0.8 * smooth(0.4, 1, p), gcol: [0.75, 0.85, 1] }),
  coldNeutron: () => ({ ...BASE, grain: 0, size: 0.08, col: [0.3, 0.36, 0.48], rim: 0.25, glow: 0.12, gcol: [0.6, 0.7, 1] }),
  bhCollapse: p => ({ ...BASE, size: 0.08 * (1 - smooth(0.3, 0.7, p)), col: [0.3, 0.36, 0.48], rim: 0.25, glow: 0.12 * (1 - p), gcol: [0.6, 0.7, 1], hole: smooth(0.35, 0.75, p), holeSize: 0.3 }),
  // 증발은 비트가 아니라 장 전체(cp)에 걸쳐 진행한다: 앞의 미시 비트 동안은 그대로, 뒤에서 줄어 마지막에 사라진다
  hawking: (p, cp = p) => ({ ...BASE, size: 0, glow: 0, hole: cp > 0.95 ? 0 : 1, holeSize: 0.34 * (1 - 0.85 * smooth(0.45, 0.94, cp)) }),
};

const vertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPix, uVis;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPix * 950.0 / -mv.z;
    vColor = aColor;
    vAlpha = aAlpha * uVis;
  }`;
const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = smoothstep(0.5, 0.2, d);
    float glow = exp(-d * d * 4.0) * 0.7;
    float a = min(1.0, core + glow) * vAlpha;
    gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.15) * a, a);
  }`;

// 빛을 내지 않는 공: 공간에 고정된 빛(카메라를 따라오지 않음)과 표면에 붙은 옅은 무늬로 모양과 회전을 드러낸다.
// 무늬는 세 가지를 섞는다: 띠(백색왜성 대기) · 얼룩(식어 가는 흑색왜성) · 결(굳은 철)
const bodyVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vP = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = cameraPosition - wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const bodyFragment = /* glsl */ `
  uniform vec3 uColor, uGlow;
  uniform float uRim, uBand, uBlotch, uGrain, uAlpha;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    vec3 L = normalize(vec3(0.6, 0.5, 0.55));
    float diff = max(dot(n, L), 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.4);
    vec3 q = normalize(vP);
    // 띠: 위도를 따라 흐르는 옅은 줄 / 얼룩: 큰 반점 / 결: 잘고 날카로운 알갱이
    float band = sin(q.y * 9.0 + fbm(q * 3.0) * 2.5) * 0.5 + 0.5;
    float blotch = smoothstep(0.45, 0.75, fbm(q * 2.6));
    float grain = fbm(q * 14.0);
    float pattern = 1.0 + uBand * (band - 0.5) * 0.5 - uBlotch * blotch * 0.35 + uGrain * (grain - 0.5) * 0.45;
    // 철 별: 공간에 고정된 빛의 반사(돌리면 밝은 점이 표면 위를 미끄러진다)
    float spec = pow(max(dot(reflect(-L, n), v), 0.0), 24.0) * uGrain * 0.35;
    vec3 col = uColor * pattern * (0.22 + 0.78 * diff) + vec3(spec) + uGlow * rim * uRim;
    gl_FragColor = vec4(col, uAlpha);
  }`;

// 블랙홀 둘레: 희미한 강착원반(회전하는 결)과, 뒤쪽 별빛이 휘어 보이는 중력렌즈(카메라를 돌리면 별이 고리 둘레로 흐른다)
const diskVertex = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const diskFragment = /* glsl */ `
  uniform float uTime, uOp;
  varying vec2 vP;
  void main() {
    float r = length(vP); float a = atan(vP.y, vP.x);
    float t = clamp((r - 1.5) / 2.7, 0.0, 1.0);
    float st = 0.6 + 0.4 * sin(a * 7.0 - uTime * 2.4 / r + r * 5.0) * sin(a * 3.0 + r * 2.0 - uTime * 1.1 / r);
    float g = pow(1.0 - t, 2.4) * st * smoothstep(1.5, 1.75, r);
    vec3 col = mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.42, 0.18), t);
    gl_FragColor = vec4(col * g * uOp, 1.0);
  }`;
const lensVertex = /* glsl */ `
  uniform float uSize;
  varying vec2 vQ;
  void main() {
    vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vQ = position.xy * uSize;
    gl_Position = projectionMatrix * (c + vec4(vQ, 0.0, 0.0));
  }`;
const lensFragment = /* glsl */ `
  uniform float uRh, uSize, uOp;
  varying vec2 vQ;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    vec2 q = vQ / uRh;
    float r = length(q);
    float E = 1.5;
    // 점 렌즈: 보이는 자리 q의 빛은 원래 s에서 왔다(고리 안쪽은 바깥 하늘이 뒤집혀 비친다)
    vec2 s = q - E * E * q / max(dot(q, q), 0.02);
    vec3 dv = normalize(vec3(s * 0.035, -1.0));
    vec3 dw = (vec4(dv, 0.0) * viewMatrix).xyz; // 시선 방향을 공간에 고정 → 카메라를 돌리면 별이 흐른다
    vec3 p = dw * 90.0;
    vec3 ci = floor(p);
    float h = hash(ci);
    vec3 sp = ci + 0.5 + (vec3(hash(ci + 1.3), hash(ci + 2.7), hash(ci + 4.1)) - 0.5) * 0.7;
    float star = step(0.9, h) * (1.0 - smoothstep(0.0, 0.16, length(p - sp))) * (0.3 + 0.6 * h);
    float mu = clamp(1.0 / abs(1.0 - pow(E / max(r, 0.01), 4.0)), 0.0, 2.5);
    float ring = exp(-pow((r - E) * 2.6, 2.0)) * 0.16;
    float edge = uSize / uRh;
    float fade = (1.0 - smoothstep(edge * 0.35, edge, r)) * smoothstep(1.0, 1.2, r);
    vec3 col = vec3(0.85, 0.9, 1.0) * star * (0.5 + mu) + vec3(0.62, 0.55, 1.0) * ring;
    col = max(col * fade * uOp, vec3(0.0));
    if (!(col.r + col.g + col.b > 0.0)) discard; // 빈 곳(과 혹시 모를 NaN)은 그리지 않는다
    gl_FragColor = vec4(col, 1.0);
  }`;

// 핵자(양성자·중성자): 서로 맞붙은 작은 공. 공간에 고정된 빛으로 입체감을 준다
export const nucleonVertex = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec3 vC;
  void main() {
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vV = cameraPosition - wp.xyz;
    vC = instanceColor;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
export const nucleonFragment = /* glsl */ `
  uniform float uOp;
  varying vec3 vN; varying vec3 vV; varying vec3 vC;
  void main() {
    vec3 n = normalize(vN), v = normalize(vV);
    vec3 L = normalize(vec3(-0.4, 0.6, 0.7));
    float diff = max(dot(n, L), 0.0);
    float spec = pow(max(dot(reflect(-L, n), v), 0.0), 28.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
    vec3 col = vC * (0.28 + 0.8 * diff) + vec3(spec * 0.45) + vC * rim * 0.25;
    gl_FragColor = vec4(col, uOp);
  }`;

// 맞붙은 공 n개: 면심입방 격자점 가운데 중심에 가까운 것부터 고른다(빈틈없이 붙은 덩어리)
export function packNucleons(n, r, seedShift) {
  const pts = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) if ((i + j + k) % 2 === 0) pts.push([i, j, k]);
  const c = [0.13 * seedShift, 0.07, -0.11 * seedShift];
  pts.sort((a, b) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) - Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]));
  const s = 2 * r / Math.SQRT2;
  const chosen = pts.slice(0, n);
  const m = chosen.reduce((acc, p) => [acc[0] + p[0] / n, acc[1] + p[1] / n, acc[2] + p[2] / n], [0, 0, 0]);
  return chosen.map(p => [(p[0] - m[0]) * s, (p[1] - m[1]) * s, (p[2] - m[2]) * s]);
}

function makePoints(n, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const pts = new THREE.Points(g, material);
  const a = g.attributes;
  const set = (i, x, y, z, size, alpha, c) => {
    a.position.array.set([x, y, z], i * 3);
    a.aSize.array[i] = size;
    a.aAlpha.array[i] = alpha;
    a.aColor.array.set(c, i * 3);
  };
  const commit = () => { a.position.needsUpdate = true; a.aSize.needsUpdate = true; a.aAlpha.needsUpdate = true; a.aColor.needsUpdate = true; };
  return { pts, set, commit, geometry: g };
}

export function createFar(glowTexture) {
  const group = new THREE.Group();
  let seed = 4241;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const unit = () => { const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };

  // ── 큰 장면 ──
  const macro = new THREE.Group();
  group.add(macro);
  // 식은 중성자별: 앞 장(중성자별)의 펄서 빛줄기가 회전이 느려지며 서서히 꺼진다
  const pulsar = createPulsar(0.08 / 0.7);
  macro.add(pulsar.group);
  let spin = 0;
  const bodyU = { uColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uRim: { value: 0 }, uBand: { value: 0 }, uBlotch: { value: 0 }, uGrain: { value: 0 }, uAlpha: { value: 1 } };
  const sphereGeo = new THREE.SphereGeometry(1, 64, 40);
  const bodyMat = new THREE.ShaderMaterial({ uniforms: bodyU, vertexShader: bodyVertex, fragmentShader: bodyFragment });
  const body = new THREE.Mesh(sphereGeo, bodyMat);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Sprite(glowMat);
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const hole = new THREE.Mesh(sphereGeo, holeMat);
  const ringMat = new THREE.SpriteMaterial({ map: glowTexture, color: 0x9a7cff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Sprite(ringMat);
  const flashMat = new THREE.SpriteMaterial({ map: glowTexture, color: 0xfff2dc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const flash = new THREE.Sprite(flashMat);
  // 캔버스가 투명해서(뒤에 CSS 배경) 알파를 쓰면 그 자리가 검게 가려진다 → 색만 더하고 알파는 건드리지 않는다
  const ADD_ONLY = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const diskGeo = new THREE.RingGeometry(1.5, 4.2, 128, 1);
  const diskMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uOp: { value: 0 } }, vertexShader: diskVertex, fragmentShader: diskFragment,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD_ONLY });
  const disk = new THREE.Mesh(diskGeo, diskMat);
  const diskPivot = new THREE.Group();
  diskPivot.rotation.x = -Math.PI / 2 + 0.32;
  diskPivot.add(disk);
  const lensGeo = new THREE.PlaneGeometry(2, 2);
  const lensU = { uSize: { value: 1 }, uRh: { value: 0.3 }, uOp: { value: 0 } };
  const lensMat = new THREE.ShaderMaterial({ uniforms: lensU, vertexShader: lensVertex, fragmentShader: lensFragment, transparent: true, depthWrite: false, ...ADD_ONLY });
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.frustumCulled = false;
  lens.renderOrder = -1;
  macro.add(lens, glow, body, ring, hole, diskPivot, flash);

  const macroPtsMat = new THREE.ShaderMaterial({ uniforms: { uPix: { value: 1 }, uVis: { value: 1 } }, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const NEJ = 260; // 초신성 파편
  const NHW = 48; // 호킹 복사 입자 쌍
  const mp = makePoints(NEJ + NHW * 2, macroPtsMat);
  macro.add(mp.pts);
  const ejecta = Array.from({ length: NEJ }, () => ({ dir: unit(), speed: 0.6 + rnd() * 0.8, size: 0.012 + rnd() * 0.02, hot: rnd() }));
  const pairs = Array.from({ length: NHW }, (_, k) => ({ dir: unit(), off: rnd(), order: k / NHW, kind: k % 2, burst: k % 3 === 0 }));

  // ── 미시 세계 ──
  const micro = new THREE.Group();
  group.add(micro);
  const microU = { uPix: { value: 1 }, uVis: { value: 0 } };
  const microMat = new THREE.ShaderMaterial({ uniforms: microU, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  // 포획: 철 원자핵(양성자 26 + 중성자 30), 전자 8, 중성미자 8
  const NP = 26, NN = 30, NE = 8;

  // 터널링: 원자핵은 알갱이가 빽빽이 붙은 덩어리로 그린다(보어 모형)
  const NB = 12, NT = 6, NV = 4, NVN = 6, NORB = 3, NVE = 2, NRING = 72;
  const RN = 0.032; // 핵자 반지름
  const coreB = packNucleons(NB, RN, 1);
  const coreMerged = packNucleons(NB + NT, RN, 1);
  const coreT = packNucleons(NT, RN, -1);
  const coreV = Array.from({ length: NV }, (_, v) => packNucleons(NVN, RN, v % 2 ? 1 : -1));
  // 핵자 공 묶음: 가운데 원자핵, 날아오는 원자핵(흐릿해질 수 있게 따로), 스쳐 가는 원자핵들
  const nucGeo = new THREE.SphereGeometry(RN, 18, 12);
  const nucMat = () => new THREE.ShaderMaterial({ uniforms: { uOp: { value: 0 } }, vertexShader: nucleonVertex, fragmentShader: nucleonFragment, transparent: true });
  const nucMatB = nucMat(), nucMatT = nucMat();
  const nucMatV = Array.from({ length: NV }, nucMat); // 스쳐 가는 원자핵은 저마다 따로 나타나고 사라진다
  const nucB = new THREE.InstancedMesh(nucGeo, nucMatB, NB + NT);
  const nucT = new THREE.InstancedMesh(nucGeo, nucMatT, NT);
  const nucV = nucMatV.map(m => new THREE.InstancedMesh(nucGeo, m, NVN));
  const colP = new THREE.Color(0xff8a4a), colN = new THREE.Color(0x6a9cff);
  for (const [mesh, n, flip] of [[nucB, NB + NT, 0], [nucT, NT, 1], ...nucV.map(m => [m, NVN, 1])]) {
    for (let i = 0; i < n; i++) mesh.setColorAt(i, (i + flip) % 2 ? colN : colP);
    mesh.frustumCulled = false;
  }
  // 전자 궤도: 서로 다른 기울기의 원 궤도(3차원). 가운데 원자 셋, 날아오는 원자핵·스쳐 가는 원자핵마다 둘
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 97 }, (_, i) => { const a = i / 96 * Math.PI * 2; return new THREE.Vector3(Math.cos(a), Math.sin(a), 0); }));
  // 직접 짠 셰이더: 기본 선 재질은 화면 출력 때 색 공간 변환(선형→sRGB)을 거쳐 어두운 값이 크게 밝아진다.
  // 그러면 같은 페이드 값에서도 궤도선만 먼저 보이므로, 원자핵·전자·벽(모두 직접 짠 셰이더)과 똑같이 변환 없이 그린다
  const orbitMat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }",
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const tiltB = [[1.15, 0, 0], [1.15, 0, Math.PI / 3], [1.15, 0, -Math.PI / 3]];
  const makeOrbit = ([x, y, z]) => { const o = new THREE.Line(orbitGeo, orbitMat); o.rotation.set(x, y, z, "ZYX"); o.frustumCulled = false; return o; };
  const atomB = new THREE.Group(), atomT = new THREE.Group();
  const atomV = Array.from({ length: NV }, () => new THREE.Group());
  const orbitsB = tiltB.map(makeOrbit);
  const smallTilt = k => [0.9 + 0.5 * k, 0.4 * k, k * 1.9];
  const orbitsT = [0, 1].map(k => makeOrbit(smallTilt(k)));
  const orbitMatV = atomV.map(() => orbitMat.clone());
  const orbitsV = atomV.map((g, v) => [0, 1].map(k => { const o = makeOrbit(smallTilt(k + v * 0.7)); o.material = orbitMatV[v]; return o; }));
  atomB.add(nucB, ...orbitsB);
  atomT.add(nucT, ...orbitsT);
  atomV.forEach((g, v) => g.add(nucV[v], ...orbitsV[v]));
  micro.add(atomB, atomT, ...atomV);
  // 포획: 철 원자핵(핵자 56개가 맞붙은 덩어리)과, 서로 다르게 기울어진 궤도를 도는 전자 8개.
  // 전자가 잡힐 때마다 궤도가 원자핵 쪽으로 좁아지고, 양성자 셋이 중성자로 바뀐다(보기 좋게 과장)
  const RC = 0.045;
  const coreC = packNucleons(NP + NN, RC, 1);
  const protonOrder = coreC.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, NP); // 양성자 자리(앞쪽부터 먼저 바뀐다)
  const protonRank = new Map(protonOrder.map((idx, rank) => [idx, rank]));
  const nucGeoC = new THREE.SphereGeometry(RC, 18, 12);
  const nucMatC = nucMat();
  const nucC = new THREE.InstancedMesh(nucGeoC, nucMatC, NP + NN);
  for (let i = 0; i < NP + NN; i++) nucC.setColorAt(i, protonRank.has(i) ? colP : colN);
  nucC.frustumCulled = false;
  let flippedShown = 0;
  const orbitsC = Array.from({ length: NE }, (_, i) => makeOrbit([0.5 + (i % 4) * 0.55, (i % 3) * 0.6, i * 0.8]));
  micro.add(nucC, ...orbitsC);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
  // 원자핵 덩어리를 천천히 돌려(입체로 보이게) 자리에 놓는다. scale 0이면 숨긴다
  function placeCore(mesh, offset, core, center, spin, scale = 1, count = core.length) {
    tmpQ.setFromEuler(tmpE.set(spin * 0.7, spin, 0));
    for (let i = 0; i < count; i++) {
      const c = core[i];
      tmpV.set(c[0], c[1], c[2]).applyQuaternion(tmpQ).multiplyScalar(scale).add(center);
      tmpM.compose(tmpV, tmpQ, tmpS.setScalar(scale > 0 ? 1 : 0));
      mesh.setMatrixAt(offset + i, tmpM);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  // 궤도 위 전자 자리(궤도 회전 적용)
  const orbitPoint = (orbit, radius, angle, center) => tmpV.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0).applyEuler(orbit.rotation).add(center);
  // 쌍생성: 쌍 16개, 지평선 고리 90점
  const NPAIR = 12, NHOR = 90;
  const I_NUC = 0, I_E = NP + NN, I_NU = I_E + NE;
  const I_OE = I_NU + NE, I_TE = I_OE + NORB, I_VE = I_TE + NVE, I_R = I_VE + NV * NVE;
  const I_PA = I_R + NRING, I_PF = I_PA + NPAIR * 2, I_H = I_PF + NPAIR, I_FL = I_H + NHOR, NMICRO = I_FL + 1;
  const mc = makePoints(NMICRO, microMat);
  micro.add(mc.pts);
  const captureAt = i => 0.1 + i * 0.1;
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const cur = { ...BASE, col: [...BASE.col], gcol: [...BASE.gcol] };
  let microVis = 0;
  let lastMode = null;

  function setMacro(t, k) {
    for (const key of ["size", "rim", "glow", "hole", "holeSize", "shake", "band", "blotch", "grain"]) cur[key] += (t[key] - cur[key]) * k;
    cur.col = mix3(cur.col, t.col, k);
    cur.gcol = mix3(cur.gcol, t.gcol, k);
  }

  function drawMacroPoints(mode, p, time, cp) {
    // 초신성 파편
    const sn = mode === "bdSupernova";
    const out = 1 - (1 - p) ** 3;
    for (let i = 0; i < NEJ; i++) {
      const e = ejecta[i];
      const r = 0.1 + 2.6 * out * e.speed;
      const a = sn ? (1 - smooth(0.55, 1, p)) * smooth(0, 0.04, p) : 0;
      mp.set(i, e.dir[0] * r, e.dir[1] * r, e.dir[2] * r, e.size * (1 + p), a * 0.9, mix3([1, 0.85, 0.6], [1, 0.4, 0.25], e.hot * p));
    }
    // 호킹 복사: 지평선 바로 바깥에서 쌍이 생겨 하나는 떨어지고 하나는 날아간다. 블랙홀이 작을수록 자주 생긴다
    const hw = mode === "hawking" && cur.hole > 0.5;
    const rh = cur.holeSize;
    const rate = 0.25 + 0.75 * cp;
    for (let k = 0; k < NHW; k++) {
      const q = pairs[k];
      const on = hw && q.order < rate;
      const life = ((time * (0.35 + cp * 0.9) + q.off) % 1);
      const born = rh * 1.12;
      const fall = Math.max(rh * 0.9, born - life * rh * 0.6);
      const fly = born + life * 2.2;
      const fade = on ? Math.sin(life * Math.PI) : 0;
      const c1 = q.kind ? ELECTRON : POSITRON;
      const c2 = q.kind ? POSITRON : ELECTRON;
      mp.set(NEJ + k * 2, q.dir[0] * fall, q.dir[1] * fall, q.dir[2] * fall, 0.05, fade * (1 - life), c1);
      // 날아간 것 일부는 끝에서 반대 입자와 만나 빛으로 사라진다(쌍소멸)
      const pop = on && q.burst && life > 0.82 ? smooth(0.82, 0.9, life) * (1 - smooth(0.9, 1, life)) : 0;
      mp.set(NEJ + k * 2 + 1, q.dir[0] * fly, q.dir[1] * fly, q.dir[2] * fly, 0.05 + pop * 0.14, fade * 0.9 + pop, pop > 0.05 ? [1, 1, 0.9] : c2);
    }
    mp.commit();
  }

  function drawMicro(mode, p, time, fadeIn) {
    const cap = mode === "capture" || mode === "captureHold" || (!FAR_MICRO.has(mode) && (lastMicro === "capture" || lastMicro === "captureHold"));
    if (mode === "captureHold") p = 0; // 설명하는 동안은 포획을 시작하지 않는다
    const tun = mode === "tunnel" || mode === "tunnelMerge" || (!FAR_MICRO.has(mode) && (lastMicro === "tunnel" || lastMicro === "tunnelMerge"));
    let flashA = 0;
    // 포획
    const captured = new Set();
    for (let i = 0; i < NE; i++) if (p >= captureAt(i)) captured.add(i);
    const flipped = Math.min(NP, captured.size * 3);
    const protonsLeft = NP - flipped;
    const cVis = cap ? fadeIn : 0;
    nucMatC.uniforms.uOp.value = cVis;
    nucC.visible = cVis > 0.01;
    if (nucC.visible) {
      placeCore(nucC, 0, coreC, tmpS.set(0, 0, 0).clone(), time * 0.2);
      if (flipped !== flippedShown) {
        for (const [idx, rank] of protonRank) nucC.setColorAt(idx, rank < flipped ? colN : colP);
        nucC.instanceColor.needsUpdate = true;
        flippedShown = flipped;
      }
    }
    const O = new THREE.Vector3();
    for (let i = 0; i < NE; i++) {
      const at = captureAt(i);
      const o = orbitsC[i];
      const r0 = 0.62 + 0.1 * (i % 3);
      // 잡히기 직전 궤도가 원자핵 가장자리까지 좁아진다
      const r = r0 - (r0 - 0.16) * smooth(at - 0.08, at, p);
      o.scale.setScalar(r);
      o.visible = cap && p < at && cVis > 0.01;
      const e = orbitPoint(o, r, time * (1.6 + i * 0.13) + i * 2.1, O.set(0, 0, 0));
      mc.set(I_E + i, e.x, e.y, e.z, 0.09, cap && p < at ? 1 : 0, ELECTRON);
      // 중성미자: 포획 순간 바깥으로 빠르게
      const go = p - at;
      const d = Math.max(0, go) * 9;
      const dir = [Math.cos(i * 2.4), Math.sin(i * 1.7), Math.cos(i * 0.9)];
      const len = Math.hypot(...dir);
      mc.set(I_NU + i, dir[0] / len * d * 0.4, dir[1] / len * d * 0.4, dir[2] / len * d * 0.4, 0.07, cap && go > 0 && go < 0.12 ? 1 - go / 0.12 : 0, [1, 1, 1]);
      if (cap && go > 0 && go < 0.03) flashA = Math.max(flashA, 1 - go / 0.03);
    }
    // 터널링: 가운데 원자(보어 모형)와 밀어내는 벽
    const cx = 0, wall = 0.52; // 가운데 원자핵이 장면(카메라가 바라보고 도는) 중심에 온다
    const merging = mode === "tunnelMerge" || (!FAR_MICRO.has(mode) && lastMicro === "tunnelMerge");
    const tp = merging ? p : 0;
    const merged = merging && tp >= 0.74;
    // 단 하나의 원자핵: 정면으로 다가와 벽 앞에서 느려지고, 흐릿해진 채 벽 안을 지나 원자핵에 닿는다
    const tx = tp < 0.5 ? cx - 1.9 + (1.9 - wall - 0.02) * (1 - (1 - tp / 0.5) ** 2) : cx - wall - 0.02 + (wall - 0.06) * smooth(0.5, 0.74, tp);
    const ghost = tp > 0.5 && tp < 0.74;
    const grow = merged ? 1 : 0;
    const vis = tun ? fadeIn : 0;
    const C = new THREE.Vector3();
    // 가운데 원자: 원자핵(합쳐지면 커진다)과 3차원 전자 궤도 셋
    nucMatB.uniforms.uOp.value = vis;
    nucB.visible = vis > 0.01;
    placeCore(nucB, 0, merged ? coreMerged : coreB, C.set(cx, 0, 0), time * 0.25, 1, merged ? NB + NT : NB);
    if (!merged) for (let i = NB; i < NB + NT; i++) { nucB.setMatrixAt(i, tmpM.makeScale(0, 0, 0)); }
    const RB = 0.36 * (1 + 0.1 * grow);
    // 터널링 장면의 궤도는 그 장면에서만(전자 포획 장면에 전자 없는 고리로 남지 않게)
    orbitsB.forEach((o, k) => {
      o.visible = tun;
      o.position.set(cx, 0, 0); o.scale.setScalar(RB);
      const e = orbitPoint(o, RB, time * (1.3 + k * 0.25) + k * 2.1, C.set(cx, 0, 0));
      mc.set(I_OE + k, e.x, e.y, e.z, 0.08, tun ? 1 : 0, ELECTRON);
    });
    // 날아오는 원자핵 하나: 벽 안을 지나는 동안 흐릿해지고, 합쳐지면 사라진다
    const tVis = vis * (merging && !merged ? (ghost ? 0.35 : 1) : 0);
    nucMatT.uniforms.uOp.value = tVis;
    atomT.visible = tVis > 0.01;
    placeCore(nucT, 0, coreT, C.set(tx, 0, 0), time * 0.4);
    orbitsT.forEach((o, k) => {
      o.position.set(tx, 0, 0); o.scale.setScalar(0.12);
      const e = orbitPoint(o, 0.12, time * 2.4 + k * 3, C.set(tx, 0, 0));
      mc.set(I_TE + k, e.x, e.y, e.z, 0.06, vis > 0 ? tVis / vis : 0, ELECTRON);
    });
    // 다른 원자핵들: 벽에 밀려 휘어지며 스쳐 지나간다(방향은 지나갈 때마다 바뀐다). 각자 전자 둘이 돈다
    for (let v = 0; v < NV; v++) {
      const T = 4.2 + v * 1.1;
      const u0 = time / T + v * 0.37;
      const pass = Math.floor(u0);
      const u = u0 - pass;
      const th = v * 1.7 + pass * 2.3 + 0.6;
      const side = (pass + v) % 2 ? 1 : -1;
      const sx = (u - 0.5) * 3.8;
      const off = (wall + 0.12 + 0.3 * sx * sx) * side;
      const dx = Math.cos(th), dy = Math.sin(th);
      const px = cx + dx * sx - dy * off, py = dy * sx + dx * off;
      const pz = Math.sin(th * 1.3) * 0.15;
      // 화면 밖에서 생겨날 때와 사라질 때 서서히
      const life = smooth(0, 0.18, u) * (1 - smooth(0.82, 1, u));
      nucMatV[v].uniforms.uOp.value = vis * life;
      const ol = vis * life;
      orbitMatV[v].uniforms.uColor.value.setRGB(0.5 * ol, 0.56 * ol, 0.7 * ol);
      placeCore(nucV[v], 0, coreV[v], C.set(px, py, pz), time * 0.5 + v);
      atomV[v].visible = vis * life > 0.01;
      orbitsV[v].forEach((o, k) => {
        o.position.set(px, py, pz); o.scale.setScalar(0.12);
        const e = orbitPoint(o, 0.12, time * (2.2 + v * 0.2) + k * 3 + v, C.set(px, py, pz));
        mc.set(I_VE + v * NVE + k, e.x, e.y, e.z, 0.06, tun ? life : 0, ELECTRON);
      });
    }
    const ov = tun || cap ? fadeIn : 0;
    orbitMat.uniforms.uColor.value.setRGB(0.5 * ov, 0.56 * ov, 0.7 * ov);
    const ringGlow = ghost ? 0.3 : 0;
    for (let i = 0; i < NRING; i++) {
      const a = i / NRING * Math.PI * 2;
      const dash = i % 2 ? 0 : 1;
      mc.set(I_R + i, cx + Math.cos(a) * wall, Math.sin(a) * wall, 0, 0.05, tun && !merged ? dash * (0.6 + ringGlow) : 0, [1, 0.45, 0.4]);
    }
    if (tun && merging && tp >= 0.74) flashA = Math.max(flashA, 1 - smooth(0.74, 0.88, tp));

    // 쌍생성·쌍소멸, 그리고 지평선에서 갈라지는 쌍
    const pr = mode === "pairs" || mode === "pairsHorizon" || (!FAR_MICRO.has(mode) && (lastMicro === "pairs" || lastMicro === "pairsHorizon"));
    const horizon = mode === "pairsHorizon" || (!FAR_MICRO.has(mode) && lastMicro === "pairsHorizon");
    const HC = [-2.35, 0], HR = 2.0; // 지평선: 왼쪽 밖에 중심을 둔 큰 원의 가장자리
    for (let i = 0; i < NHOR; i++) {
      const a = (i / (NHOR - 1) - 0.5) * 1.1;
      mc.set(I_H + i, HC[0] + Math.cos(a) * HR, Math.sin(a) * HR, 0, 0.05, pr && horizon ? 0.75 : 0, [0.6, 0.48, 1]);
    }
    for (let k = 0; k < NPAIR; k++) {
      const T = 2.6 + hash(k) * 1.6;
      const u0 = time / T + hash(k + 50);
      const cyc = Math.floor(u0);
      const u = u0 - cyc;
      const seed = k * 97 + cyc * 13;
      const split = horizon && k % 2 === 0; // 지평선 곁에서 생긴 쌍
      let ox, oy, ax, ay;
      if (split) {
        const a = (hash(seed) - 0.5) * 0.7;
        ax = Math.cos(a); ay = Math.sin(a);
        ox = HC[0] + ax * (HR + 0.1); oy = HC[1] + ay * (HR + 0.1);
      } else {
        ox = -0.2 + hash(seed) * 1.3; oy = (hash(seed + 1) - 0.5) * 1.2;
        const a = hash(seed + 2) * Math.PI * 2;
        ax = Math.cos(a); ay = Math.sin(a);
        if (horizon && ox < HC[0] + HR + 0.4) ox += 0.45;
      }
      let a1 = 0, a2 = 0, fl = 0, x1 = ox, y1 = oy, x2 = ox, y2 = oy;
      if (split) {
        // 하나(안쪽)는 지평선으로 떨어져 사라지고, 하나(바깥쪽)는 빠져나간다
        const d = smooth(0, 0.25, u) * 0.08;
        const fall = smooth(0.2, 0.6, u) * 0.35;
        const fly = smooth(0.2, 1, u) * 1.4;
        x1 = ox - ax * (d + fall); y1 = oy - ay * (d + fall);
        x2 = ox + ax * (d + fly); y2 = oy + ay * (d + fly);
        a1 = smooth(0, 0.08, u) * (1 - smooth(0.3, 0.55, u));
        a2 = smooth(0, 0.08, u) * (1 - smooth(0.75, 1, u));
      } else {
        // 생겨나 벌어졌다가 다시 만나 빛으로 사라진다
        const d = Math.sin(Math.min(1, u / 0.55) * Math.PI) * 0.16;
        x1 = ox - ax * d; y1 = oy - ay * d; x2 = ox + ax * d; y2 = oy + ay * d;
        a1 = a2 = u < 0.55 ? smooth(0, 0.06, u) : 0;
        fl = smooth(0.52, 0.56, u) * (1 - smooth(0.58, 0.7, u));
      }
      const swap = k % 3 === 0;
      mc.set(I_PA + k * 2, x1, y1, 0, 0.1, pr ? a1 : 0, swap ? POSITRON : ELECTRON);
      mc.set(I_PA + k * 2 + 1, x2, y2, 0, 0.1, pr ? a2 : 0, swap ? ELECTRON : POSITRON);
      mc.set(I_PF + k, ox, oy, 0, 0.05 + fl * 0.22, pr ? fl : 0, [1, 0.97, 0.8]);
    }
    mc.set(I_FL, tun ? cx : 0, 0, 0, 0.9 * flashA + 0.001, flashA, [1, 0.95, 0.85]);
    mc.commit();
    return protonsLeft;
  }

  let lastMicro = null;
  return {
    group,
    update({ mode, p = 0, cp = p }, time, dt, pixelRatio) {
      const isMicro = FAR_MICRO.has(mode);
      if (isMicro) lastMicro = mode;
      // 큰 장면은 미시 세계에 들어가 있는 동안 그대로 두었다가, 나오면 다음 모습으로 이어진다
      if (!isMicro) {
        const t = (TARGETS[mode] ?? TARGETS.ironStar)(p, cp);
        // 장면이 처음 열릴 때는 곧장 그 모습으로
        setMacro(t, lastMode === null ? 1 : 1 - Math.exp(-dt * 2.2));
      } else if (lastMode === null || MICRO_MACRO[mode] === "hawking") {
        // 미시 세계 뒤의 큰 장면: 처음 열리면 곧장, 증발 장에서는 블랙홀 모습으로 맞춰 둔다
        setMacro(TARGETS[MICRO_MACRO[mode]](0, cp), lastMode === null ? 1 : 1 - Math.exp(-dt * 2.2));
      }
      lastMode = mode;
      microVis += ((isMicro ? 1 : 0) - microVis) * (1 - Math.exp(-dt * 2.4));

      macro.scale.setScalar(1 + 4 * microVis);
      macro.visible = microVis < 0.97;
      const sh = cur.shake * 0.012;
      body.position.set(Math.sin(time * 37) * sh, Math.cos(time * 29) * sh, 0);
      body.visible = cur.size > 0.004;
      body.scale.setScalar(Math.max(0.004, cur.size));
      bodyU.uColor.value.setRGB(...cur.col);
      bodyU.uGlow.value.setRGB(...cur.gcol);
      bodyU.uRim.value = cur.rim;
      bodyU.uBand.value = cur.band; bodyU.uBlotch.value = cur.blotch; bodyU.uGrain.value = cur.grain;
      glow.scale.setScalar(Math.max(0.05, cur.size) * 5);
      glowMat.color.setRGB(...cur.gcol);
      glowMat.opacity = cur.glow * (1 - microVis);
      hole.visible = cur.hole > 0.02;
      hole.scale.setScalar(cur.holeSize * Math.min(1, cur.hole * 1.4));
      ringMat.opacity = 0.6 * cur.hole * (1 - microVis);
      ring.scale.setScalar(cur.holeSize * 5);
      // 섬광: 흑색왜성 초신성의 시작, 블랙홀이 사라지는 마지막
      const fl = mode === "bdSupernova" ? 1 - smooth(0.02, 0.35, p) : mode === "hawking" ? smooth(0.9, 0.95, cp) * (1 - smooth(0.95, 1, cp)) : 0;
      flashMat.opacity = Math.min(1, fl) * (1 - microVis);
      flash.scale.setScalar(0.4 + fl * 3.5);

      macroPtsMat.uniforms.uPix.value = pixelRatio;
      macroPtsMat.uniforms.uVis.value = 1 - microVis;
      // 미시 세계로 들어갈 때 별(과 블랙홀)은 커지며 투명해진다. 투명해진 뒤에도 깊이를 남기면
      // 그 안쪽의 원자들이 보이지 않는 표면에 가려, 별이 완전히 꺼질 때 한꺼번에 튀어나온다 → 흐려지는 동안은 깊이를 쓰지 않는다
      const macroAlpha = 1 - smooth(0.05, 0.55, microVis);
      const fading = microVis > 0.001;
      bodyU.uAlpha.value = macroAlpha;
      bodyMat.transparent = fading;
      bodyMat.depthWrite = !fading;
      holeMat.transparent = fading;
      holeMat.opacity = macroAlpha;
      holeMat.depthWrite = !fading;
      body.visible = body.visible && macroAlpha > 0.003;
      hole.visible = hole.visible && macroAlpha > 0.003;
      const beam = mode === "coldNeutron" ? 1 - smooth(0.08, 0.7, p) : 0;
      pulsar.group.visible = beam > 0.002 && macroAlpha > 0.003;
      if (pulsar.group.visible) {
        spin += dt * 3.2 * (0.25 + 0.75 * beam);
        pulsar.group.rotation.y = spin;
        pulsar.group.scale.setScalar(0.7);
        pulsar.setOpacity(beam * beam * macroAlpha, beam * macroAlpha);
      }
      drawMacroPoints(mode, p, time, cp);
      // 강착원반·중력렌즈: 블랙홀이 있는 동안. 원반은 블랙홀 크기에 맞춰 줄어든다
      const ms = macro.scale.x;
      const bh = Math.min(1, cur.hole * 1.4) * (1 - microVis);
      diskPivot.visible = lens.visible = bh > 0.01;
      diskPivot.scale.setScalar(Math.max(0.001, cur.holeSize));
      diskMat.uniforms.uTime.value = time;
      diskMat.uniforms.uOp.value = 0.28 * bh;
      lensU.uRh.value = Math.max(0.001, cur.holeSize * ms);
      lensU.uSize.value = Math.max(0.006, cur.holeSize * ms * 6);
      lensU.uOp.value = bh;

      microU.uPix.value = pixelRatio;
      // 들어갈 때: 별이 커지며 먼저 흐려지고, 그 뒤에 미시 세계가 떠오른다
      const microFade = smooth(0.35, 0.95, microVis);
      microU.uVis.value = microFade;
      micro.visible = microVis > 0.01;
      micro.scale.setScalar(0.35 + 0.65 * microVis);
      if (micro.visible) drawMicro(mode, isMicro ? p : 1, time, microFade);
      group.rotation.y = time * 0.03;
      micro.rotation.y = -group.rotation.y; // 미시 세계는 정면을 본다
    },
    reset() { lastMode = null; microVis = 0; lastMicro = null; },
    dispose() {
      nucGeo.dispose(); nucMatB.dispose(); nucMatT.dispose(); nucMatV.forEach(m => m.dispose()); orbitMatV.forEach(m => m.dispose()); orbitGeo.dispose(); orbitMat.dispose();
      nucB.dispose(); nucT.dispose(); nucV.forEach(m => m.dispose()); nucC.dispose(); nucGeoC.dispose(); nucMatC.dispose();
      diskGeo.dispose(); diskMat.dispose(); lensGeo.dispose(); lensMat.dispose();
      sphereGeo.dispose(); bodyMat.dispose(); glowMat.dispose(); holeMat.dispose(); ringMat.dispose(); flashMat.dispose();
      macroPtsMat.dispose(); microMat.dispose(); pulsar.dispose(); mp.geometry.dispose(); mc.geometry.dispose();
    },
  };
}
