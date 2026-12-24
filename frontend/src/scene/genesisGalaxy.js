import * as THREE from "three";
import { isSuperLowQuality } from "../data/preferences";
import { MERGER } from "./galaxyMerger";
import { GSE, SGR } from "./gseSim";
import { createSimService } from "./genesisSim";
import { NOISE_GLSL } from "./genesisEffects";
import { createBaked } from "./genesisBake";
import { createLensedHole } from "./genesisStarFx";

// '은하와 거대 블랙홀' 3D 장면. 길이 단위 1 ≈ 3만 3천 광년(우리 은하 원반 반지름 약 1.6).
//   halo      암흑 물질 그물과 헤일로, 그 안으로 기체가 모여 원시 은하가 됨
//   assemble  작은 은하들이 서로 끌려 모여듦       settle    모인 기체가 원반으로 가라앉아 나선팔이 생김
//   gse       젊은 우리 은하에 가이아-엔켈라두스가 떨어져 찢기고, 원반이 부풀어 두꺼워짐
//   thinDisk  얇은 원반이 다시 자라고 막대가 생김, 궁수자리 왜소은하의 꼬리가 은하를 감쌈
//   spiral    지금의 우리 은하(막대 + 나선팔)      sunOrbit  태양이 오리온 팔에서 한 바퀴 돎
//   rotation  별의 실제 속도(평평한 회전 곡선) vs 보이는 물질만 있을 때(케플러), 암흑 물질 헤일로
//   core      중심의 S-별들이 블랙홀을 돎          shadow    사건의 지평선 망원경이 본 고리와 그림자
//   bubbles   중심 위아래의 페르미 거품             quasar    밝은 강착 원반 + 제트
//   quiet     퀘이사 바람이 기체를 밀어내고 별 탄생이 잦아듦
//   approach / firstPass / secondPass / bhPair / milkdromeda   안드로메다와의 충돌(제한 N체 계산)
// 나선팔은 밀도파라 무늬 전체가 한 덩어리로 천천히 돈다(별 하나하나의 속도는 rotation 장면의 표지별이 보여 준다).
const COUNT = 16000;
const BASE = {
  gather: 0, assemble: 1, diffuse: 0, alpha: 1, zoom: 1, core: 0, quasar: 0, sim: 0,
  dm: 0, dmHalo: 1, size: 1, thick: 1, bar: 1, sf: 1, tracer: 0, sun: 0, gse: 0, sgr: 0, floc: 0, gas: 0, gasH: 0.3, shalo: 0,
  eht: 0, bubbles: 0, tilt: 0, out: 0, bh: 0, bhZoom: 1, andro: 0,
};
// 충돌 계산 입자로 바꿔 끼는 때: 두 은하가 서로를 흔들기 시작하기 직전(그 전까진 원반 셰이더 두 개가 궤도를 따라 움직임)
const simShowAt = f => ss(0.17, 0.24, f);
const SIM_F = {
  approach: p => 0.16 * p, firstPass: p => 0.16 + 0.3 * p, secondPass: p => 0.46 + 0.26 * p,
  bhPair: p => 0.72 + 0.18 * p, milkdromeda: p => 0.9 + 0.1 * p,
};
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TARGETS = {
  halo: p => ({ ...BASE, assemble: 0, diffuse: 1 - p, dm: 1, dmHalo: 0, alpha: 0.55 + 0.35 * p, size: 0.6, thick: 2, bar: 0, floc: 0.8 }),
  assemble: p => ({ ...BASE, assemble: 0, gather: p, dm: 0.85, dmHalo: 0, size: 0.6, thick: 2, bar: 0, floc: 0.8 }),
  settle: p => ({ ...BASE, gather: 1, assemble: p, dm: 0.55 - 0.3 * p, dmHalo: p, size: 0.62, thick: 2, bar: 0, floc: 0.8 - 0.3 * p }),
  // 젊은 원반은 팔이 흐릿하고(조각난 별 무리) 두껍다. 첫 근점(약 0.35) 뒤로 흔들려 더 부푼다.
  gse: p => ({ ...BASE, size: 0.62, thick: 1.6 + 1.5 * ss(0.32, 0.8, p), bar: 0, gse: 1, floc: 0.6, gas: 0.55, gasH: 0.16 + 0.14 * ss(0.32, 0.8, p), shalo: 0.35 + 0.4 * ss(0.3, 0.9, p) }),
  // 남은 기체가 얇은 판으로 가라앉아 새 별(파랑)을 만들고, 그 사이 궁수자리 왜소은하가 찢긴다
  thinDisk: p => ({ ...BASE, size: 0.62 + 0.38 * ss(0.1, 0.9, p), thick: 3.1 - 2.1 * ss(0.1, 0.9, p), bar: ss(0.4, 1, p), gse: 0.55, sgr: 1, floc: 0.6 * (1 - ss(0.2, 0.9, p)), gas: 1 - 0.5 * ss(0.75, 1, p), gasH: 0.3 - 0.28 * ss(0, 0.6, p), shalo: 0.75 }),
  spiral: () => ({ ...BASE }),
  sunOrbit: () => ({ ...BASE, sun: 1 }),
  rotation: () => ({ ...BASE, tracer: 1, dm: 0.3, shalo: 0.3 }),
  core: () => ({ ...BASE, alpha: 0.35, zoom: 5, core: 1 }),
  shadow: () => ({ ...BASE, alpha: 0.2, zoom: 5, core: 0.2, eht: 1 }),
  bubbles: () => ({ ...BASE, alpha: 0.9, bubbles: 1, tilt: -0.42 }),
  // 퀘이사의 전성기(100억 년도 더 전)의 은하: 아직 작고 두껍고 막대가 없다
  quasar: () => ({ ...BASE, alpha: 0.55, quasar: 1, size: 0.7, thick: 2, bar: 0, floc: 0.6 }),
  quiet: p => ({ ...BASE, alpha: 0.85, quasar: 0.7 * (1 - ss(0, 0.8, p)), out: 1, sf: 1 - 0.8 * p, size: 0.7, thick: 2, bar: 0, floc: 0.6 }),
  approach: p => ({ ...BASE, sim: 1, andro: 1, zoom: 1 - 0.7 * ss(0, 0.4, p) }),
  firstPass: () => ({ ...BASE, sim: 1, andro: 1, zoom: 0.3 }),
  secondPass: () => ({ ...BASE, sim: 1, andro: 1, zoom: 0.34 }),
  bhPair: p => ({ ...BASE, sim: 1, andro: 1, zoom: 0.4, bh: ss(0.05, 0.2, p) * (1 - ss(0.9, 1, p)), bhZoom: 1 + 9 * ss(0.02, 0.22, p) * (1 - ss(0.82, 1, p)) }),
  milkdromeda: () => ({ ...BASE, sim: 1, andro: 1, zoom: 0.4 }),
};

const vertex = /* glsl */ `
  attribute vec3 aDisk;   // r, angle0, height
  attribute vec3 aClump;  // 덩어리 안에서의 자리(중심 기준)
  attribute vec3 aCC;     // 덩어리 중심
  attribute vec3 aPC;     // 덩어리가 먼저 합쳐질 무리의 중심
  attribute vec3 aBarP;   // 막대 안의 자리(막대 좌표). 막대가 아닌 입자는 0
  attribute float aRand;
  uniform float uMul; // 점 크기 배율(옅은 빛 번짐용 큰 점)
  uniform float uPat, uPix, uAssemble, uGather, uDiffuse, uSize, uThick, uBar, uSF, uTime, uFloc;
  varying vec3 vColor;
  varying float vA;
  void main() {
    float r = aDisk.x * uSize;
    // uFloc: 팔을 흐트려 조각난(젊은) 원반으로. 각자 조금씩만 밀어 이어지게 바뀐다
    float ang = aDisk.y + uPat + uFloc * (fract(aRand * 37.0) - 0.5) * 2.6;
    // 두께: 바깥으로 갈수록 조금 부풀고(플레어), 팽대부는 거의 둥글다
    // (예전엔 가운데 두께가 uThick에 그대로 곱해져, 두꺼운 원반에서 팽대부가 세로 막대처럼 솟았다)
    float thick = (0.018 + 0.014 * aDisk.x) * uThick + 0.05 * exp(-aDisk.x * 6.0) * uSize * (0.8 + 0.2 * uThick);
    vec3 disk = vec3(cos(ang) * r, aDisk.z * thick, sin(ang) * r);
    // 막대: 팽대부 입자 일부가 길쭉한 막대 꼴로 무늬와 함께 돈다
    float isBar = dot(aBarP, aBarP) > 0.0 ? 1.0 : 0.0;
    vec3 bp = aBarP * uSize;
    vec3 barPos = vec3(cos(uPat) * bp.x - sin(uPat) * bp.z, bp.y, sin(uPat) * bp.x + cos(uPat) * bp.z);
    disk = mix(disk, barPos, isBar * uBar);
    float s1 = smoothstep(0.0, 0.55, uGather), s2 = smoothstep(0.45, 1.0, uGather);
    vec3 cc = mix(mix(aCC, aPC, s1), aPC * 0.25, s2);
    vec3 jit = vec3(sin(uTime * 0.7 + aRand * 30.0), cos(uTime * 0.6 + aRand * 20.0), sin(uTime * 0.5 + aRand * 10.0)) * 0.03;
    vec3 clump = cc + aClump * (1.0 + 3.5 * uDiffuse) + jit;
    vec3 p = mix(clump, disk, uAssemble);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uMul * uPix * (1.6 + 2.6 * aRand * aRand) * (4.0 / -mv.z), 160.0);
    vec3 bulge = vec3(1.0, 0.82, 0.58);
    vec3 arm = mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.95, 0.85), aRand);
    arm = mix(arm, vec3(1.0, 0.55, 0.7), step(0.93, aRand) * uSF);
    vColor = mix(arm, bulge, smoothstep(0.42, 0.12, aDisk.x));
    // 흩어진 기체는 푸르스름하고 어둡다
    vColor = mix(vColor, vec3(0.55, 0.7, 1.0), uDiffuse * 0.7);
    vA = 1.0 - 0.6 * uDiffuse;
  }`;
const fragment = /* glsl */ `
  uniform float uAlpha;
  varying vec3 vColor;
  varying float vA;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor, a * uAlpha * vA * 0.75);
  }`;

// 충돌 계산 입자: 위치는 CPU가 매 프레임 넣는다. 끝에는 타원은하 자리(aSph)로 서서히 섞여 매끈해진다.
const simVertex = /* glsl */ `
  attribute vec3 color;
  attribute float aRand;
  attribute vec3 aSph;
  uniform float uPix, uBlob, uBurst, uTime, uMul;
  varying vec3 vColor;
  void main() {
    float sa = uTime * 0.05 + aRand * 6.2831;
    vec3 sph = vec3(aSph.x * cos(sa) - aSph.z * sin(sa), aSph.y, aSph.x * sin(sa) + aSph.z * cos(sa));
    vec3 p = mix(position, sph, uBlob);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uMul * uPix * (1.6 + 2.6 * aRand * aRand) * (4.0 / -mv.z), 160.0);
    // 맞부딪칠 때 눌린 기체에서 별이 한꺼번에 태어남(푸른·분홍 반짝임)
    float burst = uBurst * step(0.84, aRand);
    vColor = mix(color, aRand > 0.93 ? vec3(1.6, 0.7, 1.1) : vec3(0.55, 0.9, 1.7), burst);
    // 별 탄생이 끝난 타원은하: 늙은 별의 노르스름한 빛
    vColor = mix(vColor, vec3(1.0, 0.74, 0.5), min(1.0, uBlob * 1.1));
  }`;
const simFragment = /* glsl */ `
  uniform float uAlpha;
  varying vec3 vColor;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor, a * uAlpha * 0.75);
  }`;

// 원반의 번진 빛: 낱별로 보이지 않는 수천억 별의 빛, 팔의 푸른 새 별, 분홍 성운(전리 수소), 팔 안쪽을 따라 난 먼지 띠.
// 점으로 찍은 나선팔과 같은 식(로그 나선, 무늬 각도 uPat)을 써서 팔 위치가 맞는다. 얇은 판 여러 장으로 두께를 낸다.
const lightVertex = "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
// 구름 무늬는 원반과 함께 돌 뿐 변하지 않으므로 한 장으로 구워 여러 판이 같이 쓴다(R: 구름, G: 별이 태어나는 매듭)
const cloudBake = `${NOISE_GLSL} vec4 bake(vec2 uv){ vec2 e = (uv - .5) * 3.6;
  return vec4(snoise(vec3(e * 5., 1.)) * .55 + snoise(vec3(e * 12., 4.)) * .3 + snoise(vec3(e * 27., 7.)) * .15, snoise(vec3(e * 16., 11.)), 0., 1.) * .5 + .5; }`;
const lightFragment = /* glsl */ `
  uniform float uPat, uSize, uBar, uFloc, uSF, uLight, uPitch, uLayer, uThick;
  uniform sampler2D uCloud;
  varying vec3 vP;
  void main() {
    float r = length(vP.xz) / uSize; if (r > 1.75) discard;
    float a = atan(vP.z, vP.x) - uPat;
    float ca = cos(a), sa = sin(a); vec2 e = vec2(ca, sa) * r;
    vec2 g = texture2D(uCloud, e / 3.6 + 0.5).rg * 2.0 - 1.0; float cloud = g.x;
    float ph = a - log(max(r, 0.3) / 0.3) * uPitch + cloud * 0.35;     // 0과 π에서 팔의 한가운데
    float wave = 0.5 + 0.5 * cos(2.0 * ph);
    float contrast = (1.0 - 0.85 * uFloc) * smoothstep(0.2, 0.42, r);
    float arm = mix(0.42, pow(wave, 2.6), contrast);
    float dust = contrast * smoothstep(0.55, 0.98, 0.5 + 0.5 * cos(2.0 * (ph + 0.38))) * (0.75 + 0.5 * cloud);  // 팔 안쪽 가장자리의 먼지
    float lay = exp(-uLayer * uLayer / (0.35 + 0.9 * (uThick - 1.0)));   // 판마다 옅어진다
    float body = exp(-r * 1.9) * smoothstep(1.72, 1.1, r);
    vec3 col = vec3(1.0, 0.8, 0.58) * body * 0.62 * lay;
    float gas = max(0.0, 0.62 + 0.75 * cloud);
    col += vec3(0.42, 0.62, 1.0) * arm * gas * exp(-r * 1.15) * smoothstep(1.65, 0.95, r) * smoothstep(0.12, 0.36, r) * 1.5 * (0.25 + 0.75 * uSF) * lay;
    float knot = smoothstep(0.42, 0.85, g.y) * smoothstep(0.35, 0.9, arm);
    col += vec3(1.0, 0.34, 0.5) * knot * smoothstep(1.4, 0.4, r) * smoothstep(0.25, 0.4, r) * 2.0 * uSF * step(abs(uLayer), 0.5);
    col *= 1.0 - 0.8 * clamp(dust, 0.0, 1.0);
    // 팽대부와 막대: 늙은 별의 노란 빛
    float barR = length(vec2(ca * r / 0.3, sa * r / 0.1)), bulge = exp(-r * r / 0.018);
    float bz = exp(-uLayer * uLayer * 0.5);
    col += vec3(1.0, 0.78, 0.48) * (bulge * 0.75 + uBar * exp(-barR * barR * 1.3) * 0.55) * bz;
    gl_FragColor = vec4(col * uLight, 0.0);
  }`;

// 사건의 지평선 망원경 영상: 화면을 마주 보는 판 위에 빛 고리와 그림자
const ehtVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float s = length((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    c.xy += position.xy * s;
    gl_Position = projectionMatrix * c;
  }`;
const ehtFragment = /* glsl */ `
  uniform float uA, uT;
  varying vec2 vUv;
  void main() {
    float r = length(vUv);
    float ang = atan(vUv.y, vUv.x);
    float ring = exp(-pow((r - 0.55) / 0.085, 2.0));
    float halo = exp(-pow((r - 0.58) / 0.22, 2.0)) * 0.18;
    float asym = 0.5 + 0.5 * cos(ang + 1.9);           // 다가오는 쪽이 밝다(도플러 증광)
    float knots = 0.72 + 0.28 * sin(3.0 * ang + uT * 0.35);
    float I = ring * (0.35 + 0.95 * asym) * knots + halo;
    float shadow = smoothstep(0.48, 0.3, r);
    vec3 col = mix(vec3(0.6, 0.14, 0.02), vec3(1.0, 0.86, 0.55), clamp(I * 1.2, 0.0, 1.0));
    float a = clamp(max(I * 1.4, shadow * 0.96), 0.0, 1.0) * smoothstep(1.0, 0.82, r) * uA;
    gl_FragColor = vec4(col * min(1.0, I * 1.6), a);
  }`;

// 페르미 거품: 가장자리가 밝은 반투명 껍질
const bubbleVertex = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec3 vL;
  void main() {
    vL = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const bubbleFragment = /* glsl */ `
  uniform float uA, uTime;
  varying vec3 vN; varying vec3 vV; varying vec3 vL;
  ${NOISE_GLSL}
  void main() {
    float mu = abs(dot(vN, vV)), f = 1.0 - mu;
    float n = snoise(vL * 2.6 + vec3(0.0, -uTime * 0.12, 0.0)) * 0.6 + snoise(vL * 6.5) * 0.4;
    gl_FragColor = vec4(mix(vec3(0.62, 0.4, 1.0), vec3(1.0, 0.5, 0.85), f), (pow(f, 2.2) * smoothstep(0.0, 0.3, mu) * 1.1 + 0.09) * (0.75 + 0.5 * n) * uA);
  }`;

function rng(seedStart) {
  let seed = seedStart;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 0.75;
  return { rnd, gauss };
}

// 원반 입자: 나선팔(로그 나선) + 팽대부, 그중 일부는 막대
function makeDisk(count, seedStart, arms, pitch, barShare) {
  const { rnd, gauss } = rng(seedStart);
  const disk = new Float32Array(count * 3);
  const barP = new Float32Array(count * 3);
  const rand = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let r, a, h;
    if (rnd() < 0.22) {
      r = Math.abs(gauss()) * 0.16; a = rnd() * Math.PI * 2; h = gauss();
      // 막대: 반길이 약 0.3(1만 광년), 폭은 그 1/3쯤, 위아래로 조금 부푼 상자 꼴
      if (rnd() < barShare) barP.set([gauss() * 0.15, gauss() * 0.035, gauss() * 0.05], i * 3);
    } else {
      r = 0.12 + rnd() ** 1.1 * 1.5;
      const arm = Math.floor(rnd() * Math.max(1, arms));
      const spread = rnd() < 0.3 ? 1.6 : 0.3; // 일부는 팔 사이에 흩어짐
      // 막대 끝(반지름 약 0.3)에서 팔이 시작된다. arms = 0이면 팔 없이 고르게(충돌 계산용: 팔은 조석력이 만든다)
      a = arms ? arm * Math.PI * 2 / arms + Math.log(Math.max(r, 0.3) / 0.3) * pitch + gauss() * spread * (0.45 + 0.25 * r) : rnd() * Math.PI * 2;
      h = gauss();
    }
    disk.set([r, a, h], i * 3);
    rand[i] = rnd();
  }
  return { disk, barP, rand, count };
}

export function createGalaxy(glowTexture) {
  const superLow = isSuperLowQuality();
  const count = superLow ? 6500 : COUNT;
  const group = new THREE.Group();
  const mwGroup = new THREE.Group();
  group.add(mwGroup);
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };
  const { rnd, gauss } = rng(77);

  // ── 우리 은하(원반 셰이더). 나선팔 감김 각 약 13° ──
  const pitch = 1 / Math.tan(13 * Math.PI / 180);
  const mwData = makeDisk(count, 2024, 2, pitch, 0.7);
  const centers = Array.from({ length: 30 }, () => new THREE.Vector3(rnd() * 2 - 1, (rnd() * 2 - 1) * 0.6, rnd() * 2 - 1).multiplyScalar(2.4));
  // 계층적 병합: 덩어리들은 먼저 가까운 무리(6개)로 모이고, 그 무리들이 다시 하나로 모인다
  const seeds = centers.slice(0, 6);
  const parents = centers.map(c => seeds.reduce((b, s) => (c.distanceTo(s) < c.distanceTo(b) ? s : b), seeds[0]).clone().multiplyScalar(0.75));
  const clump = new Float32Array(count * 3);
  const cc = new Float32Array(count * 3);
  const pc = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const ci = Math.floor(rnd() * centers.length);
    const c = centers[ci];
    cc.set([c.x, c.y, c.z], i * 3);
    pc.set([parents[ci].x, parents[ci].y, parents[ci].z], i * 3);
    clump.set([gauss() * 0.09, gauss() * 0.09, gauss() * 0.09], i * 3);
  }
  const gatherPath = (c, p, g, out) => {
    const s1 = ss(0, 0.55, g), s2 = ss(0.45, 1, g);
    return out.copy(c).lerp(p, s1).lerp(p.clone().multiplyScalar(0.25), s2);
  };
  const geo = keep(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.BufferAttribute(mwData.disk, 3));
  geo.setAttribute("aDisk", new THREE.BufferAttribute(mwData.disk, 3));
  geo.setAttribute("aClump", new THREE.BufferAttribute(clump, 3));
  geo.setAttribute("aCC", new THREE.BufferAttribute(cc, 3));
  geo.setAttribute("aPC", new THREE.BufferAttribute(pc, 3));
  geo.setAttribute("aBarP", new THREE.BufferAttribute(mwData.barP, 3));
  geo.setAttribute("aRand", new THREE.BufferAttribute(mwData.rand, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
  const U = {
    uPat: { value: 0 }, uPix: { value: 1 }, uAssemble: { value: 1 }, uGather: { value: 0 }, uDiffuse: { value: 0 },
    uSize: { value: 1 }, uThick: { value: 1 }, uFloc: { value: 0 }, uBar: { value: 1 }, uSF: { value: 1 }, uTime: { value: 0 }, uAlpha: { value: 1 }, uMul: { value: 1 },
  };
  const mwMat = keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const milky = new THREE.Points(geo, mwMat);
  mwGroup.add(milky);
  // 덩어리(원시 은하)의 번진 빛: 같은 입자 일부를 크고 옅은 점으로 한 번 더 그린다
  const fogPoints = (geometrySource, uniforms, start, n, vs, fs) => {
    const g = keep(new THREE.BufferGeometry());
    for (const name in geometrySource.attributes) g.setAttribute(name, geometrySource.attributes[name]);
    g.setDrawRange(start, n); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
    const pts = new THREE.Points(g, keep(new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    pts.visible = false;
    return pts;
  };
  const fogU = { ...U, uAlpha: { value: 0 }, uMul: { value: 13 } };
  const clumpFog = fogPoints(geo, fogU, 0, superLow ? 500 : 1500, vertex, fragment);
  mwGroup.add(clumpFog);
  // 원반의 번진 빛
  const lightGeo = keep(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2));
  const cloudSheet = keep(createBaked(cloudBake, 1024, 1024));
  const makeLight = (source, pitchValue) => {
    const g = new THREE.Group(), layers = superLow ? [0] : [-1, -0.5, 0, 0.5, 1], gain = { value: 0 };
    const meshes = layers.map(l => {
      const m = new THREE.Mesh(lightGeo, keep(new THREE.ShaderMaterial({
        uniforms: { uPat: source.uPat, uSize: source.uSize, uBar: source.uBar, uFloc: source.uFloc, uSF: source.uSF, uThick: source.uThick, uLight: gain, uPitch: { value: pitchValue }, uLayer: { value: l * 1.6 }, uCloud: { value: cloudSheet.texture } },
        vertexShader: lightVertex, fragmentShader: lightFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })));
      m.renderOrder = -1; g.add(m); return [m, l];
    });
    return { g, set(light, thick) { g.visible = light > 0.004; gain.value = light * (superLow ? 1.6 : 0.52); for (const [m, l] of meshes) m.position.y = l * 0.03 * thick; } };
  };
  const mwLight = makeLight(U, pitch);
  mwGroup.add(mwLight.g);
  // 안드로메다(원반 셰이더): 충돌 계산으로 바꿔 끼기 전까지 궤도를 따라 다가온다. 막대 없이 팔이 덜 감김(약 20°)
  const anGroup = new THREE.Group();
  anGroup.rotation.set(0.9, 0, 0.5);
  group.add(anGroup);
  const anShow = makeDisk(Math.round(count * 0.8), 31, 2, 1 / Math.tan(20 * Math.PI / 180), 0);
  const anGeo = keep(new THREE.BufferGeometry());
  const zeros = new Float32Array(anShow.count * 3);
  anGeo.setAttribute("position", new THREE.BufferAttribute(anShow.disk, 3));
  anGeo.setAttribute("aDisk", new THREE.BufferAttribute(anShow.disk, 3));
  for (const n of ["aClump", "aCC", "aPC", "aBarP"]) anGeo.setAttribute(n, new THREE.BufferAttribute(zeros, 3));
  anGeo.setAttribute("aRand", new THREE.BufferAttribute(anShow.rand, 1));
  anGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
  const U2 = Object.fromEntries(Object.entries(U).map(([k, v]) => [k, { value: v.value }]));
  U2.uBar.value = 0;
  const anMat = keep(new THREE.ShaderMaterial({ uniforms: U2, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const andro = new THREE.Points(anGeo, anMat);
  andro.visible = false;
  const anLight = makeLight(U2, 1 / Math.tan(20 * Math.PI / 180));
  anGroup.add(andro, anLight.g);

  const glowPoints = (n, size, color) => {
    const g = keep(new THREE.BufferGeometry());
    const p = new Float32Array(n * 3);
    g.setAttribute("position", new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
    const m = keep(new THREE.PointsMaterial({ map: glowTexture, size, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const pts = new THREE.Points(g, m);
    pts.visible = false;
    return { pts, p, g, m, n };
  };
  const sprite = color => new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ── 암흑 물질: 덩어리(헤일로) + 이어 주는 실(필라멘트) → 은하를 감싼 큰 헤일로 ──
  // 실제로는 보이지 않는다. 장면에서는 보랏빛으로 칠해 보여 준다.
  const dmN = superLow ? 2400 : 6000;
  const dm = glowPoints(dmN, 0.09, 0x8a6cff);
  const dmOff = new Float32Array(dmN * 3);
  const dmIdx = new Float32Array(dmN * 3); // 이 점이 붙은 덩어리 i, j와 그 사이 비율 t
  const dmHaloPos = new Float32Array(dmN * 3);
  const near = centers.map((c, i) => centers.map((d, j) => [c.distanceTo(d), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2).map(([, j]) => j));
  for (let i = 0; i < dmN; i++) {
    const ci = Math.floor(rnd() * centers.length);
    if (rnd() < 0.45) {
      const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(rnd() ** 2 * 0.32);
      dmIdx.set([ci, ci, 0], i * 3);
      dmOff.set([v.x, v.y, v.z], i * 3);
    } else {
      dmIdx.set([ci, near[ci][Math.floor(rnd() * 2)], rnd()], i * 3);
      dmOff.set([gauss() * 0.05, gauss() * 0.05, gauss() * 0.05], i * 3);
    }
    const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(0.2 + rnd() ** 0.7 * 2.8);
    dmHaloPos.set([v.x, v.y, v.z], i * 3);
  }
  const paths = centers.map(() => new THREE.Vector3());
  mwGroup.add(dm.pts);

  // ── 회전 곡선 표지별: 주황 = 실제(속도 일정), 파랑 = 보이는 물질만 있다면(케플러) ──
  const TR = [0.25, 0.4, 0.55, 0.7, 0.85, 1.0, 1.15, 1.3, 1.45];
  const trN = TR.length * 2;
  const trail = 14;
  const trGeo = keep(new THREE.BufferGeometry());
  const trPos = new Float32Array(trN * trail * 2 * 3);
  const trCol = new Float32Array(trN * trail * 2 * 3);
  trGeo.setAttribute("position", new THREE.BufferAttribute(trPos, 3).setUsage(THREE.DynamicDrawUsage));
  trGeo.setAttribute("color", new THREE.BufferAttribute(trCol, 3));
  trGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
  const cObs = new THREE.Color(0xfd7e14);
  const cKep = new THREE.Color(0x9fc4ff);
  for (let m = 0; m < trN; m++) {
    const c = m < TR.length ? cObs : cKep;
    for (let k = 0; k < trail * 2; k++) {
      const f = 1 - Math.floor(k / 2) / trail;
      trCol.set([c.r * f, c.g * f, c.b * f], (m * trail * 2 + k) * 3);
    }
  }
  const trMat = keep(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const trLines = new THREE.LineSegments(trGeo, trMat);
  const trDotsObs = glowPoints(TR.length, 0.11, 0xffa040);
  const trDotsKep = glowPoints(TR.length, 0.1, 0x9fc4ff);
  mwGroup.add(trLines, trDotsObs.pts, trDotsKep.pts);

  // ── 태양: 중심에서 약 2만 6천 광년(0.8), 두 큰 팔 사이의 오리온 팔 ──
  const R_SUN = 0.8;
  const sunPhase = Math.log(R_SUN / 0.3) * pitch + Math.PI / 2;
  const sunDot = sprite(0xffe08a);
  sunDot.scale.setScalar(0.09);
  const orbitPts = Array.from({ length: 129 }, (_, k) => { const a = k / 128 * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * R_SUN, 0, Math.sin(a) * R_SUN); });
  const orbitGeo = keep(new THREE.BufferGeometry().setFromPoints(orbitPts));
  const orbitMat = keep(new THREE.LineDashedMaterial({ color: 0xffd27a, dashSize: 0.03, gapSize: 0.03, transparent: true, opacity: 0, depthWrite: false }));
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.computeLineDistances();
  const sunTrailGeo = keep(new THREE.BufferGeometry());
  const sunTrail = new Float32Array(129 * 3);
  sunTrailGeo.setAttribute("position", new THREE.BufferAttribute(sunTrail, 3).setUsage(THREE.DynamicDrawUsage));
  sunTrailGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  const sunTrailMat = keep(new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false }));
  const sunTrailLine = new THREE.Line(sunTrailGeo, sunTrailMat);
  mwGroup.add(orbitLine, sunTrailLine, sunDot);

  // ── 가이아-엔켈라두스: 실제 중력 계산(gseSim). 비스듬히 떨어지며 다가오는 동안 바깥 별부터 벗겨지고,
  //    근점을 몇 번 지나며 다 풀려 길쭉한(소시지 꼴) 궤도로 헤일로에 퍼진다 ──
  const gseN = superLow ? 900 : 2200;
  const gse = glowPoints(gseN, 0.045, 0xffc888);
  const sims = keep(createSimService());
  const gseSim = sims.gse(gseN, 9, GSE);
  mwGroup.add(gse.pts);

  // ── 궁수자리 왜소은하: 작은 덩어리가 원반에 거의 수직인 궤도를 돌며 앞뒤로 꼬리가 자란다(gseSim, 다른 설정) ──
  const sgrN = superLow ? 700 : 1800;
  const sgr = glowPoints(sgrN, 0.075, 0xffb870);
  const sgrSim = sims.gse(sgrN, 5, SGR);
  mwGroup.add(sgr.pts);

  // ── 기체: 젊은 원반에선 두껍게 출렁이다가, 얇은 판으로 가라앉아 새 별을 만든다 ──
  const gasN = superLow ? 1000 : 2600;
  const gas = glowPoints(gasN, 0.05, 0x7fb0ff);
  const gasData = makeDisk(gasN, 31, 2, pitch, 0);
  mwGroup.add(gas.pts);

  // ── 별 헤일로: 오래된 별들이 원반 둘레에 둥글게(조금 납작하게) 퍼져 있다 ──
  const shN = superLow ? 700 : 1600;
  const shalo = glowPoints(shN, 0.035, 0xffb27a);
  for (let i = 0; i < shN; i++) {
    const rr = 0.35 + 2.2 * rnd() ** 2.2;
    const z = rnd() * 2 - 1, ph = rnd() * Math.PI * 2, sx = Math.sqrt(1 - z * z);
    shalo.p.set([sx * Math.cos(ph) * rr, z * rr * 0.8, sx * Math.sin(ph) * rr], i * 3);
  }
  shalo.g.attributes.position.needsUpdate = true;
  mwGroup.add(shalo.pts);

  // ── 중심: 블랙홀 그림자 + 빛 고리, 그 둘레를 도는 S-별(첫째가 이심률 0.88의 S2) ──
  const coreGroup = new THREE.Group();
  mwGroup.add(coreGroup);
  const ring = sprite(0xffb070);
  ring.scale.setScalar(0.07);
  const holeGeo = keep(new THREE.SphereGeometry(0.012, 24, 16));
  const holeMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0 }));
  const hole = new THREE.Mesh(holeGeo, holeMat);
  coreGroup.add(ring, hole);
  const ORBITS = Array.from({ length: 7 }, (_, i) => ({ a: 0.05 + i * 0.018, e: i === 0 ? 0.88 : 0.35 + (i % 3) * 0.2, tilt: [i * 0.7, i * 1.3, i * 0.4], E: i * 0.9 }));
  const sStars = ORBITS.map(o => {
    const g = new THREE.Group();
    g.rotation.set(...o.tilt);
    const pts = [];
    const b = o.a * Math.sqrt(1 - o.e * o.e);
    for (let k = 0; k <= 96; k++) { const E = k / 96 * Math.PI * 2; pts.push(new THREE.Vector3(o.a * (Math.cos(E) - o.e), 0, b * Math.sin(E))); }
    const line = new THREE.Line(keep(new THREE.BufferGeometry().setFromPoints(pts)), keep(new THREE.LineBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0, depthWrite: false })));
    const star = sprite(0xe8f0ff);
    star.scale.setScalar(0.014);
    g.add(line, star);
    coreGroup.add(g);
    return { ...o, b, line, star };
  });
  const ehtU = { uA: { value: 0 }, uT: { value: 0 } };
  const ehtMat = keep(new THREE.ShaderMaterial({ uniforms: ehtU, vertexShader: ehtVertex, fragmentShader: ehtFragment, transparent: true, depthWrite: false, depthTest: false }));
  const eht = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), ehtMat);
  eht.frustumCulled = false;
  eht.renderOrder = 5;
  coreGroup.add(eht);

  // ── 페르미 거품: 중심 위아래로 높이 약 2만 5천 광년(0.76) ──
  const bubU = { uA: { value: 0 }, uTime: { value: 0 } };
  const bubGeo = keep(new THREE.SphereGeometry(1, 48, 32));
  const bubMat = keep(new THREE.ShaderMaterial({ uniforms: bubU, vertexShader: bubbleVertex, fragmentShader: bubbleFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const bubUp = new THREE.Mesh(bubGeo, bubMat);
  const bubDown = new THREE.Mesh(bubGeo, bubMat);
  const flare = sprite(0xffe2c0);
  flare.scale.setScalar(0.4);
  mwGroup.add(bubUp, bubDown, flare);

  // ── 퀘이사: 밝은 중심 + 강착 원반 + 위아래로 뻗는 제트(물질 덩어리가 흘러감) ──
  const qGlow = sprite(0xfff1dc);
  const jetN = superLow ? 500 : 1400;
  const jet = glowPoints(jetN, 0.05, 0xa8ccff);
  const jetS = new Float32Array(jetN * 3);
  for (let i = 0; i < jetN; i++) jetS.set([rnd(), rnd() * Math.PI * 2, rnd()], i * 3);
  const accN = superLow ? 300 : 700;
  const acc = glowPoints(accN, 0.03, 0xffe6b8);
  const accS = new Float32Array(accN * 2);
  for (let i = 0; i < accN; i++) accS.set([0.015 + rnd() ** 0.7 * 0.08, rnd() * Math.PI * 2], i * 2);
  // 퀘이사 바람: 은하 기체를 밀어내는 뜨거운 껍질
  const outN = superLow ? 600 : 1600;
  const outflow = glowPoints(outN, 0.06, 0xff8a5a);
  const outD = new Float32Array(outN * 4);
  for (let i = 0; i < outN; i++) {
    const v = new THREE.Vector3(gauss(), gauss() * 1.6, gauss()).normalize();
    outD.set([v.x, v.y, v.z, 0.88 + rnd() * 0.14], i * 4);
  }
  mwGroup.add(qGlow, jet.pts, acc.pts, outflow.pts);

  // ── 충돌: 우리 은하 + 안드로메다를 제한 N체로 계산 ──
  const simGroup = new THREE.Group();
  group.add(simGroup);
  // 계산 속 원반도 나선팔을 갖되, 별마다 자기 각속도로 '미리 거꾸로 감아' 두어
  // 바꿔 끼는 순간(t = T_SWAP)에 원반 셰이더와 같은 나선 무늬가 되게 한다(그 뒤로는 차등 회전과 조석력이 모양을 바꾼다).
  const OMEGA_P = 0.05; // 셰이더 무늬의 회전 속도(계산 시간 단위당 라디안)
  const T_SWAP = 0.205 * MERGER.steps * MERGER.dt;
  const prewind = (data, radius, M, eps) => {
    const d = data.disk.slice();
    for (let i = 0; i < data.count; i++) {
      const r = d[i * 3] * radius;
      const w = Math.sqrt(M / (r * r + eps * eps) ** 1.5);
      d[i * 3 + 1] += (OMEGA_P - w) * T_SWAP;
    }
    return { ...data, disk: d };
  };
  const mwSimData = prewind(makeDisk(count, 2024, 2, pitch, 0), 1, MERGER.M1, MERGER.eps1);
  const anData = prewind({ ...anShow }, 1.25, MERGER.M2, MERGER.eps2);
  const anM3 = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.9, 0, 0.5))).elements;
  const idM3 = new THREE.Matrix3().elements;
  let sim = null;
  const makeSim = () => sims.merger([
    { disk: mwSimData.disk, radius: 1, rot: idM3 },
    { disk: anData.disk, radius: 1.25, rot: anM3 },
  ], MERGER);
  const simN = mwSimData.count + anData.count;
  const simGeo = keep(new THREE.BufferGeometry());
  const simPos = new Float32Array(simN * 3);
  const simCol = new Float32Array(simN * 3);
  const simRand = new Float32Array(simN);
  const simSph = new Float32Array(simN * 3);
  [mwSimData, anData].forEach((d, gi) => {
    const off = gi ? mwSimData.count : 0;
    for (let i = 0; i < d.count; i++) {
      const r = d.disk[i * 3];
      const q = d.rand[i];
      const bulge = Math.min(1, Math.max(0, (0.42 - r) / 0.3));
      const arm = q > 0.93 ? [1, 0.55, 0.7] : [0.42 + 0.4 * q, 0.62 + 0.26 * q, 1 - 0.1 * q];
      simCol.set([arm[0] + (1 - arm[0]) * bulge, arm[1] + (0.82 - arm[1]) * bulge, arm[2] + (0.58 - arm[2]) * bulge], (off + i) * 3);
      simRand[off + i] = q;
      // 밀크드로메다: 가운데로 진하게 모인 타원체
      const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(rnd() ** 2.2 * 2.6 + 0.02);
      simSph.set([v.x, v.y * 0.72, v.z * 0.88], (off + i) * 3);
    }
  });
  simGeo.setAttribute("position", new THREE.BufferAttribute(simPos, 3).setUsage(THREE.DynamicDrawUsage));
  simGeo.setAttribute("color", new THREE.BufferAttribute(simCol, 3));
  simGeo.setAttribute("aRand", new THREE.BufferAttribute(simRand, 1));
  simGeo.setAttribute("aSph", new THREE.BufferAttribute(simSph, 3));
  simGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
  const simU = { uPix: { value: 1 }, uBlob: { value: 0 }, uBurst: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 0 }, uMul: { value: 1 } };
  const simMat = keep(new THREE.ShaderMaterial({ uniforms: simU, vertexShader: simVertex, fragmentShader: simFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const simPts = new THREE.Points(simGeo, simMat);
  simPts.visible = false;
  // 조석 꼬리와 두 은하의 번진 빛
  const simFogU = { ...simU, uAlpha: { value: 0 }, uMul: { value: 12 } };
  const simFog = [fogPoints(simGeo, simFogU, 0, superLow ? 500 : 1500, simVertex, simFragment), fogPoints(simGeo, simFogU, mwSimData.count, superLow ? 500 : 1500, simVertex, simFragment)];
  simGroup.add(simPts, ...simFog);
  // 두 중심 블랙홀: 안드로메다 쪽이 약 35배 무겁다(약 1억 4천만 vs 400만 태양 질량)
  const bhGroup = new THREE.Group();
  group.add(bhGroup);
  const bhGeo = keep(new THREE.SphereGeometry(1, 24, 16));
  const bhMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false })); // 자리만 잡는 투명한 구. 깊이를 남기면 휘어진 빛(렌즈)의 한가운데를 가린다
  const bhA = new THREE.Mesh(bhGeo, bhMat);
  const bhB = new THREE.Mesh(bhGeo, bhMat);
  const bhC = new THREE.Mesh(bhGeo, bhMat);
  const glowA = sprite(0xffb070);
  const glowB = sprite(0xffb070);
  const glowC = sprite(0xffb070);
  const bhFlash = sprite(0xffffff);
  // 작은 블랙홀(궁수자리 A*)이 지나온 길
  const BH_TRAIL = 64;
  const bhTrailGeo = keep(new THREE.BufferGeometry());
  const bhTrail = new Float32Array(BH_TRAIL * 3);
  const bhTrailCol = new Float32Array(BH_TRAIL * 3);
  for (let i = 0; i < BH_TRAIL; i++) { const f = 1 - i / BH_TRAIL; bhTrailCol.set([f, 0.7 * f, 0.45 * f], i * 3); }
  bhTrailGeo.setAttribute("position", new THREE.BufferAttribute(bhTrail, 3).setUsage(THREE.DynamicDrawUsage));
  bhTrailGeo.setAttribute("color", new THREE.BufferAttribute(bhTrailCol, 3));
  bhTrailGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  const bhTrailMat = keep(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const bhTrailLine = new THREE.Line(bhTrailGeo, bhTrailMat);
  bhGroup.add(bhTrailLine, glowA, glowB, glowC, bhA, bhB, bhC, bhFlash);
  // 가까이서 본 두 블랙홀과 합쳐진 블랙홀: 휘어진 빛까지 그린다
  const lensA = createLensedHole(), lensB = createLensedHole(), lensC = createLensedHole();
  disposables.push(lensA, lensB, lensC);
  bhGroup.add(lensA.group, lensB.group, lensC.group);
  bhGroup.visible = false;

  const cur = { ...BASE };
  let lastMode = null;
  let pat = 0;
  let lastP = 0;
  let simFrac = 0;
  let wasSim = false;
  let patOff = 0;

  function updateSim(f, time) {
    const frac = sim.seek(f * MERGER.steps);
    const { pos, vel, c } = sim.live;
    const k = frac * MERGER.dt;
    for (let i = 0; i < simN * 3; i++) simPos[i] = pos[i] + vel[i] * k;
    simGeo.attributes.position.needsUpdate = true;
    const d = Math.hypot(c[6] - c[0], c[7] - c[1], c[8] - c[2]);
    // 첫 장면: 우리 은하를 화면 가운데 두고 출발해, 점점 질량 중심으로 옮긴다
    const follow = 1 - ss(0, 0.2, f);
    const z = cur.zoom * cur.bhZoom;
    simGroup.scale.setScalar(z);
    simGroup.position.set(-c[0] * follow * z, -c[1] * follow * z, -c[2] * follow * z);
    // 원반 셰이더의 두 은하도 계산 속 중심 자리에 두고, 바꿔 끼는 때에 서서히 넘긴다
    mwGroup.position.set(c[0] * z, c[1] * z, c[2] * z).add(simGroup.position);
    anGroup.position.set(c[6] * z, c[7] * z, c[8] * z).add(simGroup.position);
    anGroup.scale.setScalar(z * 1.25);
    simU.uBurst.value = ss(0.42, 0.55, f) * (1 - ss(0.66, 0.8, f)) * (0.6 + 0.4 * Math.exp(-d * d * 2));
    simU.uBlob.value = ss(0.86, 1, f) * 0.85;
    simU.uTime.value = time;
  }

  return {
    group,
    ready: Promise.all([gseSim.ready, sgrSim.ready]),
    update({ mode, p = 0 }, time, dt, pixelRatio, height, camera) {
      const tgt = (TARGETS[mode] ?? TARGETS.spiral)(p);
      if (mode !== lastMode && (mode === "halo" || lastMode === null)) Object.assign(cur, tgt);
      const dp = mode === lastMode ? p - lastP : 0;
      lastMode = mode;
      lastP = p;
      const k = 1 - Math.exp(-dt * 1.6);
      for (const key in tgt) cur[key] += (tgt[key] - cur[key]) * k;
      // 충돌 계산은 미리 조금씩(프레임당 몇 ms) 해 둔다
      if (!sim) sim = makeSim();
      if (!sim.remote && !sim.done()) sim.computeAhead(SIM_F[mode] ? 10 : 3);

      // 나선 무늬: 평소엔 천천히, 태양 공전 장면에선 한 박자 동안 거의 한 바퀴
      pat += dt * 0.03 + (mode === "sunOrbit" ? dp * Math.PI * 2 * 0.92 : 0);
      const px = pixelRatio * (superLow ? 1.18 : 1);
      U.uPat.value = pat; U.uPix.value = px; U.uTime.value = time;
      U.uAssemble.value = cur.assemble; U.uGather.value = cur.gather; U.uDiffuse.value = cur.diffuse;
      U.uSize.value = cur.size; U.uThick.value = cur.thick; U.uFloc.value = cur.floc; U.uBar.value = cur.bar; U.uSF.value = cur.sf;
      if (SIM_F[mode]) simFrac = SIM_F[mode](p);
      const swap = cur.sim > 0.01 ? simShowAt(simFrac) : 0;
      U.uAlpha.value = cur.alpha * (1 - swap * cur.sim);
      // 충돌 장면: 두 원반 무늬의 각도를 계산 시간에 묶는다(바꿔 끼는 순간 무늬가 맞도록). 들어올 때의 차이는 서서히 줄인다.
      if (SIM_F[mode]) {
        const target = OMEGA_P * simFrac * MERGER.steps * MERGER.dt;
        if (!wasSim) patOff = Math.atan2(Math.sin(pat - target), Math.cos(pat - target));
        patOff *= Math.exp(-dt * 1.2);
        U.uPat.value = target + patOff;
        U2.uPat.value = target;
      } else U2.uPat.value = pat;
      wasSim = !!SIM_F[mode];
      U2.uPix.value = px; U2.uTime.value = time;
      U2.uAlpha.value = cur.andro * (1 - swap);
      andro.visible = anGroup.visible = U2.uAlpha.value > 0.01;
      milky.visible = U.uAlpha.value > 0.01;
      const near = 1 - ss(1.3, 3, cur.zoom); // 중심을 확대할 때는 번진 빛을 끈다
      mwLight.set(U.uAlpha.value * cur.assemble ** 2 * near, cur.thick);
      anLight.set(U2.uAlpha.value, 1);
      // 멀리서 볼수록 점들이 겹쳐 하얗게 타므로, 줄어든 만큼 점을 옅게 해 별빛의 색을 지킨다
      const dens = Math.min(1, Math.max(0.3, cur.zoom * cur.bhZoom)) ** 0.75;
      U.uAlpha.value *= dens; U2.uAlpha.value *= dens;
      fogU.uAlpha.value = 0.04 * cur.alpha * (1 - cur.assemble) * near; clumpFog.visible = fogU.uAlpha.value > 0.003;
      mwGroup.scale.setScalar(cur.zoom);
      mwGroup.rotation.x = cur.tilt;

      // 암흑 물질
      dm.pts.visible = cur.dm > 0.01;
      if (dm.pts.visible) {
        for (let c = 0; c < centers.length; c++) gatherPath(centers[c], parents[c], cur.gather, paths[c]);
        const h = cur.dmHalo;
        for (let i = 0; i < dmN; i++) {
          const a = paths[dmIdx[i * 3]], b = paths[dmIdx[i * 3 + 1]], t = dmIdx[i * 3 + 2];
          for (let k = 0; k < 3; k++) {
            const q = a.getComponent(k) + (b.getComponent(k) - a.getComponent(k)) * t + dmOff[i * 3 + k] * (1 - 0.4 * cur.gather);
            dm.p[i * 3 + k] = q + (dmHaloPos[i * 3 + k] - q) * h;
          }
        }
        dm.g.attributes.position.needsUpdate = true;
        dm.m.opacity = 0.22 * cur.dm;
      }

      // 회전 곡선 표지별: 이 박자가 시작될 때 한 줄로 서 있다가 퍼진다
      trLines.visible = trDotsObs.pts.visible = trDotsKep.pts.visible = cur.tracer > 0.01;
      if (trLines.visible) {
        // 한 줄로 서서 출발해 박자 내내 계속 돈다: 안쪽은 금세 앞서고, 바깥 주황은 파랑보다 계속 앞선다
        const tau = (mode === "rotation" ? p : 1) * 6;
        const fade = 1;
        TR.forEach((r, i) => {
          const wObs = 1 / r;
          const wKep = r < 0.4 ? 1 / r : Math.sqrt(0.4 / r) / r;
          [[wObs, trDotsObs, i], [wKep, trDotsKep, TR.length + i]].forEach(([w, dots, m]) => {
            const th = pat + w * tau;
            dots.p.set([Math.cos(th) * r, 0.01, Math.sin(th) * r], i * 3);
            const span = w * Math.min(tau, 0.5);
            for (let s = 0; s < trail; s++) {
              const a0 = th - span * s / trail;
              const a1 = th - span * (s + 1) / trail;
              trPos.set([Math.cos(a0) * r, 0.01, Math.sin(a0) * r, Math.cos(a1) * r, 0.01, Math.sin(a1) * r], (m * trail + s) * 6);
            }
          });
        });
        trDotsObs.g.attributes.position.needsUpdate = true;
        trDotsKep.g.attributes.position.needsUpdate = true;
        trGeo.attributes.position.needsUpdate = true;
        trMat.opacity = cur.tracer * fade;
        trDotsObs.m.opacity = cur.tracer * fade;
        trDotsKep.m.opacity = cur.tracer * fade * 0.9;
      }

      // 태양
      const sunVis = cur.sun > 0.01;
      sunDot.visible = orbitLine.visible = sunTrailLine.visible = sunVis;
      if (sunVis) {
        const sp = mode === "sunOrbit" ? p : 1;
        const th = pat + sunPhase + 0.35 * sp;
        sunDot.position.set(Math.cos(th) * R_SUN, 0.02, Math.sin(th) * R_SUN);
        sunDot.material.opacity = cur.sun;
        orbitMat.opacity = 0.35 * cur.sun;
        // 지나온 길: 박자가 시작된 곳부터 지금까지(한 바퀴 ≈ 2억 3천만 년)
        const n = Math.max(2, Math.round(sp * 128) + 1);
        const th0 = th - sp * (Math.PI * 2 * 0.92 + 0.35);
        for (let s = 0; s < n; s++) {
          const a = th0 + (th - th0) * s / (n - 1);
          sunTrail.set([Math.cos(a) * R_SUN, 0.02, Math.sin(a) * R_SUN], s * 3);
        }
        sunTrailGeo.setDrawRange(0, n);
        sunTrailGeo.attributes.position.needsUpdate = true;
        sunTrailMat.opacity = 0.85 * cur.sun;
      }

      // 가이아-엔켈라두스: 그 박자에 계산의 앞 55%, 얇은 원반 박자 동안 나머지(퍼진 별들이 계속 돈다)
      gse.pts.visible = cur.gse > 0.01 && !!gseSim.view;
      if (gse.pts.visible) {
        gseSim.view.at(mode === "gse" ? 0.55 * p : mode === "thinDisk" ? 0.55 + 0.45 * p : 1, gse.p);
        gse.g.attributes.position.needsUpdate = true;
        gse.m.opacity = 0.75 * cur.gse;
      }

      // 궁수자리 왜소은하: 덩어리 → 첫 근점에서 찢기기 시작 → 앞뒤로 긴 꼬리(중심 덩어리는 남음)
      sgr.pts.visible = cur.sgr > 0.01 && !!sgrSim.view;
      if (sgr.pts.visible) {
        sgrSim.view.at(mode === "thinDisk" ? p : 1, sgr.p);
        sgr.g.attributes.position.needsUpdate = true;
        sgr.m.opacity = 0.9 * cur.sgr;
      }

      // 기체 판: 무늬와 함께 돌고, 두께(gasH)가 줄며 가라앉는다
      gas.pts.visible = cur.gas > 0.01;
      if (gas.pts.visible) {
        const D = gasData.disk;
        for (let i = 0; i < gasN; i++) {
          const rr = D[i * 3] * cur.size, an = D[i * 3 + 1] + pat + cur.floc * (gasData.rand[i] - 0.5) * 2.6;
          gas.p[i * 3] = Math.cos(an) * rr;
          gas.p[i * 3 + 1] = D[i * 3 + 2] * cur.gasH * (0.5 + 0.5 * D[i * 3]);
          gas.p[i * 3 + 2] = Math.sin(an) * rr;
        }
        gas.g.attributes.position.needsUpdate = true;
        gas.m.opacity = 0.32 * cur.gas;
      }

      shalo.pts.visible = cur.shalo > 0.01;
      if (shalo.pts.visible) {
        shalo.pts.rotation.y = pat * 0.15;
        shalo.m.opacity = 0.4 * cur.shalo;
      }

      // 중심 확대: S-별과 블랙홀, 사건의 지평선 망원경 영상
      coreGroup.visible = cur.core > 0.02 || cur.eht > 0.02;
      ring.material.opacity = 0.9 * cur.core;
      holeMat.opacity = cur.core;
      hole.visible = cur.core > 0.02; // 다 옅어진 뒤에도 깊이만 남아 뒤의 것을 가리지 않게
      for (const s of sStars) {
        // 케플러 방정식을 풀지 않고 이심 근점 이각을 직접 진행: 근점 근처에서 빨라진다
        s.E += dt * 1.6 * (0.06 / s.a) ** 1.5 / (1 - s.e * Math.cos(s.E));
        s.star.position.set(s.a * (Math.cos(s.E) - s.e), 0, s.b * Math.sin(s.E));
        s.star.material.opacity = cur.core;
        s.line.material.opacity = 0.35 * cur.core;
      }
      eht.visible = cur.eht > 0.01;
      ehtU.uA.value = cur.eht; ehtU.uT.value = time;
      eht.scale.setScalar(0.02 + 0.13 * cur.eht);

      // 페르미 거품: 박자 처음에 중심이 번쩍이고, 거품이 부풀어 오른다
      const bp = mode === "bubbles" ? p : 1;
      const inflate = 0.12 + 0.88 * ss(0, 0.65, bp);
      bubUp.visible = bubDown.visible = cur.bubbles > 0.01;
      bubU.uA.value = cur.bubbles; bubU.uTime.value = time;
      bubUp.scale.set(0.3 * inflate, 0.38 * inflate, 0.3 * inflate);
      bubDown.scale.copy(bubUp.scale);
      bubUp.position.set(0, 0.38 * inflate, 0);
      bubDown.position.set(0, -0.38 * inflate, 0);
      flare.material.opacity = cur.bubbles * (1 - ss(0, 0.3, bp)) * 0.9;
      flare.visible = flare.material.opacity > 0.01;

      // 퀘이사
      const flick = 0.9 + 0.1 * Math.sin(time * 9) * Math.sin(time * 3.3);
      qGlow.material.opacity = Math.min(1, cur.quasar * flick);
      qGlow.scale.setScalar(0.05 + 1.4 * cur.quasar);
      qGlow.visible = cur.quasar > 0.01;
      jet.pts.visible = acc.pts.visible = cur.quasar > 0.02;
      if (jet.pts.visible) {
        for (let i = 0; i < jetN; i++) {
          const s = (jetS[i * 3] + time * 0.22) % 1;
          const side = i % 2 ? 1 : -1;
          const rr = (0.006 + 0.05 * s) * jetS[i * 3 + 2];
          jet.p[i * 3] = Math.cos(jetS[i * 3 + 1]) * rr; jet.p[i * 3 + 1] = side * s * 2.4; jet.p[i * 3 + 2] = Math.sin(jetS[i * 3 + 1]) * rr;
        }
        jet.g.attributes.position.needsUpdate = true;
        jet.m.opacity = 0.55 * cur.quasar;
        for (let i = 0; i < accN; i++) {
          const r = accS[i * 2];
          const a = accS[i * 2 + 1] + time * 1.2 * (0.03 / r) ** 1.5;
          acc.p[i * 3] = Math.cos(a) * r; acc.p[i * 3 + 1] = 0; acc.p[i * 3 + 2] = Math.sin(a) * r;
        }
        acc.g.attributes.position.needsUpdate = true;
        acc.m.opacity = 0.9 * cur.quasar;
      }
      // 퀘이사 바람
      outflow.pts.visible = cur.out > 0.01 && mode === "quiet";
      if (outflow.pts.visible) {
        for (let i = 0; i < outN; i++) {
          const R = 0.05 + p * 2.2 * outD[i * 4 + 3];
          outflow.p[i * 3] = outD[i * 4] * R; outflow.p[i * 3 + 1] = outD[i * 4 + 1] * R * 0.6; outflow.p[i * 3 + 2] = outD[i * 4 + 2] * R;
        }
        outflow.g.attributes.position.needsUpdate = true;
        outflow.m.opacity = 0.75 * cur.out * (1 - ss(0.55, 1, p));
      }

      // 충돌
      const inSim = cur.sim > 0.01;
      simPts.visible = inSim && swap > 0.01;
      for (const f of simFog) f.visible = simPts.visible;
      if (inSim) {
        updateSim(simFrac, time);
        simU.uPix.value = px;
        simU.uAlpha.value = cur.sim * swap * (dens + (1 - dens) * 0.5 * simU.uBlob.value);
        simFogU.uAlpha.value = 0.045 * cur.sim * swap * (1 - 0.7 * cur.bh);
      } else mwGroup.position.set(0, 0, 0);
      bhGroup.visible = cur.bh > 0.01;
      if (bhGroup.visible) {
        bhGroup.position.copy(simGroup.position);
        // 두 블랙홀의 나선 접근: 간격⁴이 시간에 따라 줄고, 각속도 ∝ 간격^-1.5
        const bp2 = mode === "bhPair" ? p : 1;
        const T = 0.7;
        const tau = Math.min(1, bp2 / T);
        const orbit = t => {
          const tt = Math.min(1, Math.max(0, t));
          return [0.32 * (1 - tt) ** 0.25, 34 * T * 1.6 * (1 - (1 - tt) ** 0.625)];
        };
        const [sep, phase] = orbit(tau);
        const q = 1 / 36; // 우리 은하 블랙홀의 질량 몫
        const merged = bp2 >= T;
        const sA = 0.018, sB = 0.04; // 크기는 보이게 키운 것(실제 지평선은 이 축척에서 점보다 작다)
        for (let i = 0; i < BH_TRAIL; i++) {
          const [s2, ph2] = orbit(tau - i * 0.004);
          bhTrail.set([Math.cos(ph2) * s2 * (1 - q), 0, Math.sin(ph2) * s2 * (1 - q)], i * 3);
        }
        bhTrailGeo.attributes.position.needsUpdate = true;
        bhTrailMat.opacity = merged ? 0 : 0.8 * cur.bh;
        bhA.visible = bhB.visible = glowA.visible = glowB.visible = !merged;
        bhC.visible = glowC.visible = merged;
        bhA.position.set(Math.cos(phase) * sep * (1 - q), 0, Math.sin(phase) * sep * (1 - q));
        bhB.position.set(-Math.cos(phase) * sep * q, 0, -Math.sin(phase) * sep * q);
        bhA.scale.setScalar(sA); bhB.scale.setScalar(sB);
        glowA.position.copy(bhA.position); glowB.position.copy(bhB.position);
        glowA.scale.setScalar(sA * 8); glowB.scale.setScalar(sB * 6);
        const grow = merged ? Math.min(1, (bp2 - T) / 0.06) : 0;
        bhC.scale.setScalar(Math.max(0.001, sB * 1.08 * grow));
        glowC.scale.setScalar(Math.max(0.001, sB * 6.5 * grow));
        bhMat.opacity = 0;
        for (const [lens, at, size, on] of [[lensA, bhA, sA, !merged], [lensB, bhB, sB, !merged], [lensC, bhC, sB * 1.08 * grow, merged && grow > 0.05]]) {
          lens.group.visible = on && cur.bh > 0.3 && !!camera;
          lens.group.position.copy(at.position);
          if (lens.group.visible) lens.update(time, size * 0.65, camera);
        }
        glowA.material.opacity = glowB.material.opacity = glowC.material.opacity = 0.35 * cur.bh;
        const fl = merged ? Math.exp(-(bp2 - T) * 30) : 0;
        bhFlash.material.opacity = fl * cur.bh;
        bhFlash.scale.setScalar(0.15 + 1.2 * (1 - fl));
        bhFlash.visible = fl > 0.01;
      }
      group.rotation.y = time * 0.01;
    },
    reset() { lastMode = null; },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
