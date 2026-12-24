import * as THREE from "three";
import { isSuperLowQuality, textureMaxWidth } from "../data/preferences";
import { createPlanetTextures, saturnRingMaterial } from "./genesisPlanetTextures";
import { fillTexture } from "./textureBitmaps";
import { NOISE_GLSL, createCloudMist } from "./genesisEffects";

// '태양계의 탄생' 3D 장면.
//   collapse  돌던 구름이 납작한 원반으로      dust     원반 속 먼지가 케플러 회전
//   snowline  눈 선 안쪽(암석)·바깥(얼음)으로 갈림
//   grow      미행성 → 폭주 성장한 원시행성 → 거대 충돌로 암석 행성 넷(+ 지구 궤도 L4의 테이아)
//   giants    목성·토성이 먼저 커지고 기체가 걷힘(토성 고리는 아직 없다)
//   migrate   거대 행성 재배치(니스 모형): 촘촘하던 넷이 미행성을 튕기며 퍼지고, 해왕성이 천왕성 바깥으로 튕겨 나간다
//   impact    지구에 테이아가 부딪침          moon     파편 고리가 뭉쳐 달이 됨      recede   달이 멀어짐
//   rings     토성 근접: 얼음 위성이 로슈 한계 안에서 부서져 고리가 됨(가설)
// 공전 각도는 매 프레임 더해 간다(반지름이 바뀔 때 "시작각 + 각속도 × 시각"으로 다시 계산하면 위치가 튀어 거꾸로 도는 것처럼 보인다).
//   today     행성 궤도 + 남은 미행성(소행성대·카이퍼대)
// 거리는 보기 좋게 압축했다(실제 비율 아님): 거대 행성은 r ≈ 1.55 + 0.72·ln(a / 5.2 AU).
// r0: 재배치 전 자리(니스 모형의 대표 초기 배치 목성 5.45 · 토성 8.2 · 해왕성 11.5 · 천왕성 14.2 AU).
const COUNT = 12000;
const SNOW_R = 1.3;
const PLANETS = [
  { n: "수성", r: 0.45, s: 0.018, rocky: true, tilt: 0.0, spin: 0.2 },
  { n: "금성", r: 0.62, s: 0.03, rocky: true, tilt: 3.1, spin: -0.1 },
  { n: "지구", r: 0.78, s: 0.032, rocky: true, tilt: 0.41, spin: 1.2 },
  { n: "화성", r: 0.98, s: 0.022, rocky: true, tilt: 0.44, spin: 1.1 },
  { n: "목성", r: 1.55, r0: 1.584, s: 0.09, giant: true, tilt: 0.05, spin: 2.4 },
  { n: "토성", r: 1.95, r0: 1.878, s: 0.075, giant: true, tilt: 0.47, spin: 2.2, ring: true },
  { n: "천왕성", r: 2.4, r0: 2.27, s: 0.045, tilt: 1.71, spin: 1.4 },
  { n: "해왕성", r: 2.8, r0: 2.12, s: 0.044, tilt: 0.49, spin: 1.5, flung: true },
  // 테이아: 지구와 같은 궤도의 60° 앞(L4)에서 함께 자랐다는 가설(Belbruno·Gott 2005)을 따른다
  { n: "테이아", r: 0.78, s: 0.02, rocky: true, theia: true, tilt: 0.3, spin: 0.9, a0: 2 * 1.7 + Math.PI / 3 },
];
// 달 장 처음: 충돌 열이 남은 지표 백열이 잦아든다
const moonModeGlow = (mode, p) => mode === "moon" ? 0.5 * (1 - Math.min(1, Math.max(0, p / 0.3))) : 0;
const smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
// 재배치 진행(장 진행 cp 기준): 첫 장면은 느린 표류, 둘째는 불안정(해왕성이 천왕성을 넘어 튕겨 나감), 셋째는 자리 잡기
const migPhase = cp => cp < 0.33 ? 0.12 * cp / 0.33 : cp < 0.66 ? 0.12 + 0.76 * smooth((cp - 0.33) / 0.33) : 0.88 + 0.12 * smooth((cp - 0.66) / 0.34);
// 불안정의 세기(이심률): 둘째 장면 한가운데에서 가장 크다
const instability = cp => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (cp - 0.3) / 0.45))));
const BASE = { flat: 1, gas: 1, snow: 1, line: 0, rocky: 0, giant: 0, outer: 0, orbit: 0, belt: 0, sun: 1, earth: 0, mig: 0, inst: 0, theia: 0, grow: 0, ring: 0, saturn: 0, gvol: 1, ggrow: 0, cloud: 0, zoom: 0.64 };
const T = o => ({ ...BASE, ...o });
// 장 진행(cp)을 쓰는 모드: 여러 장면에 걸친 한 흐름
const CHAPTER_MODES = new Set(["grow", "giants", "migrate", "rings"]);
const TARGETS = {
  collapse: p => T({ flat: smooth((p - 0.12) / 0.75), snow: 0, sun: 0.25 + 0.75 * smooth((p - 0.2) / 0.7), gvol: smooth((p - 0.45) / 0.5), cloud: 1, zoom: 0.92 }),
  dust: () => T({ snow: 0, zoom: 1.05 }),
  snowline: p => T({ line: 1, giant: 0.25 * p, zoom: 0.9 }),
  // 원시행성은 장 끝에서 행성(테이아 포함)으로 넘겨준다
  grow: cp => T({ zoom: 1.4, line: 0.3, grow: 1, giant: 0.25 + 0.35 * cp, rocky: smooth((cp - 0.9) / 0.1), theia: smooth((cp - 0.9) / 0.1) }),
  // 얼음 핵이 지구 10배쯤 자라면 주변 기체를 끌어당겨 부풀고, 원반의 기체는 행성에 먹히며 걷힌다
  giants: cp => T({ zoom: 0.68, gas: 1 - 0.8 * smooth((cp - 0.3) / 0.6), line: 0.4, rocky: 1, theia: 1, giant: 1, outer: smooth(cp / 0.5), belt: 0.4, gvol: 1 - smooth((cp - 0.35) / 0.6), ggrow: smooth((cp - 0.15) / 0.55) }),
  migrate: cp => T({ zoom: 0.64, gas: 0.15, gvol: 0, ggrow: 1, rocky: 1, theia: 1, giant: 1, outer: 1, orbit: 0.6, belt: 0.9, mig: migPhase(cp), inst: instability(cp) }),
  impact: () => T({ gas: 0.2, gvol: 0, ggrow: 1, rocky: 1, giant: 1, outer: 1, belt: 0.4, earth: 1, mig: 1 }),
  moon: () => T({ gas: 0.2, gvol: 0, ggrow: 1, rocky: 1, giant: 1, outer: 1, belt: 0.4, earth: 1, mig: 1 }),
  recede: () => T({ gas: 0.2, gvol: 0, ggrow: 1, rocky: 1, giant: 1, outer: 1, belt: 0.4, earth: 1, mig: 1 }),
  rings: () => T({ gas: 0, gvol: 0, ggrow: 1, rocky: 1, giant: 1, outer: 1, belt: 1, mig: 1, saturn: 1 }),
  today: () => T({ zoom: 0.62, gas: 0, gvol: 0, ggrow: 1, rocky: 1, giant: 1, outer: 1, orbit: 1, belt: 1, mig: 1, ring: 1 }),
};

const vertex = /* glsl */ `
  attribute vec3 aSphere;
  attribute vec3 aOrbit; // r, angle0, height
  attribute float aBelt;  // 1 = 소행성대·카이퍼대에 남는 알갱이
  uniform float uFlat, uTime, uPix, uSnow, uGas, uBelt, uMig, uInst;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float r = aOrbit.x;
    // 카이퍼대 알갱이: 재배치 전에는 거대 행성 바로 바깥의 두꺼운 미행성대(15~30 AU)였다가 해왕성에 밀려 지금 자리로.
    // 불안정 때는 이리저리 흩어진다
    if (aBelt > 0.5 && r > 2.9) {
      float prim = 2.34 + (r - 2.95) / 0.4 * 0.47;
      r = mix(prim, r, uMig) + uInst * aOrbit.z * 0.35;
    }
    // 재배치 때 미행성의 절반 가까이는 안쪽으로 쏟아지거나 밖으로 튕겨 나가 사라진다
    float lost = aBelt > 0.5 && aOrbit.x > 2.9 ? step(0.55, fract(aOrbit.y * 7.31)) : 0.0;
    float inward = step(0.5, fract(aOrbit.y * 3.17));
    r *= mix(1.0, mix(1.0 + 0.9 * uMig, 1.0 - 0.72 * uMig, inward), lost);
    float ang = aOrbit.y + uTime * 0.35 * pow(aOrbit.x, -1.5); // 각속도는 원래 반지름 기준(이동 중 역주행 방지)
    vec3 disk = vec3(cos(ang) * r, aOrbit.z * (0.04 + 0.05 * r), sin(ang) * r);
    vec3 p = mix(aSphere, disk, uFlat);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPix * (aBelt > 0.5 ? mix(3.4, 6.2, uBelt) : 4.6) * min(3.0 / -mv.z, 1.15);
    vec3 dust = mix(vec3(0.95, 0.72, 0.5), vec3(0.75, 0.6, 0.55), smoothstep(0.3, 2.5, r));
    vec3 rock = vec3(1.0, 0.62, 0.35);
    vec3 ice = vec3(0.62, 0.82, 1.0);
    vec3 split = r < ${SNOW_R.toFixed(2)} ? rock : ice;
    vColor = mix(dust, split, uSnow);
    if (aBelt > 0.5) vColor = mix(vColor, aOrbit.x > 2.0 ? vec3(0.75, 0.9, 1.0) : vec3(1.0, 0.78, 0.55), uBelt);
    vAlpha = (aBelt > 0.5 ? max(uGas, uBelt) : uGas) * (1.0 - lost * smoothstep(0.55, 1.0, uMig));
  }`;
const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor, a * vAlpha * 0.9);
  }`;

// depthWrite를 끄지 않으면 투명도 0인 선도 깊이를 남겨, 뒤에 그리는 기체가 선 모양으로 까맣게 뚫린다
function ringLine(r, color, opacity, dashed = false) {
  const pts = [];
  for (let i = 0; i <= 160; i++) { const a = i / 160 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.05, gapSize: 0.04, transparent: true, opacity, depthWrite: false }) : new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const line = new THREE.Line(g, m);
  if (dashed) line.computeLineDistances();
  return line;
}

export function createDisk(glowTexture) {
  // super-low에서는 원반 입자를 5,000개로 줄인다.
  const superLow = isSuperLowQuality();
  const count = superLow ? 5000 : COUNT;
  const group = new THREE.Group();
  const diskGroup = new THREE.Group();
  const earthGroup = new THREE.Group();
  const saturnGroup = new THREE.Group();
  group.add(diskGroup, earthGroup, saturnGroup);
  let seed = 4567;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 0.75;

  // 원반 알갱이
  const sphere = new Float32Array(count * 3);
  const orbit = new Float32Array(count * 3);
  const belt = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(gauss(), gauss(), gauss()).multiplyScalar(1.1);
    sphere.set([v.x, v.y, v.z], i * 3);
    let r = 0.28 + (rnd() ** 1.4) * 3.1;
    const kind = rnd();
    if (kind < 0.08) r = 1.08 + rnd() * 0.22; // 소행성대
    else if (kind < 0.26) r = 2.95 + rnd() * 0.4; // 카이퍼대
    orbit.set([r, rnd() * Math.PI * 2, gauss()], i * 3);
    belt[i] = kind < 0.26 ? 1 : 0;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(sphere, 3));
  geometry.setAttribute("aSphere", new THREE.BufferAttribute(sphere, 3));
  geometry.setAttribute("aOrbit", new THREE.BufferAttribute(orbit, 3));
  geometry.setAttribute("aBelt", new THREE.BufferAttribute(belt, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const u = { uFlat: { value: 0 }, uTime: { value: 0 }, uPix: { value: 1 }, uSnow: { value: 0 }, uGas: { value: 1 }, uBelt: { value: 0 }, uMig: { value: 0 }, uInst: { value: 0 } };
  const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  diskGroup.add(dust);

  // 무너지기 전의 기체 구름
  const mist = createCloudMist({ seed: 23, count: superLow ? 120 : 240, colors: ["#5a5088", "#c98256"] });
  diskGroup.add(mist.points);

  // 원시 태양
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffc070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sunCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 32, 16), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: "varying vec3 vN, vV, vP; void main(){ vP = normalize(position); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform float uTime; varying vec3 vN, vV, vP; ${NOISE_GLSL}
      void main(){ float mu = max(dot(normalize(vN), normalize(vV)), 0.0); float g = 1.0 - abs(snoise(vP * 7.0 + uTime * 0.06)); float s = smoothstep(0.5, 0.8, snoise(vP * 2.4 + 3.0));
        vec3 c = mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.93, 0.74), pow(mu, 0.7)); gl_FragColor = vec4(c * (0.86 + 0.2 * g * g) * (1.0 - 0.3 * s), 1.0); }`,
  }));
  diskGroup.add(sunGlow, sunCore);

  // 눈 선
  const snowLine = ringLine(SNOW_R, 0x9fd0ff, 0, true);
  diskGroup.add(snowLine);

  // 기체 볼륨: 눈 선 바깥 원반을 채운 수소·헬륨. 거대 행성 둘레는 기체를 끌어 먹어 비어 간다(틈)
  const GIANT_N = 4;
  const gasU = { uTime: { value: 0 }, uOp: { value: 0 }, uGrab: { value: 0 }, uSplit: { value: 0 }, uP: { value: Array.from({ length: GIANT_N }, () => new THREE.Vector3()) } };
  const gasMat = new THREE.ShaderMaterial({
    uniforms: gasU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uTime, uOp, uGrab, uSplit; uniform vec3 uP[${GIANT_N}]; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float swirl(vec2 q, float r, float a0, float turn, float seed){ float a = a0 + turn * pow(max(r, .22), -1.5);
        vec2 e = vec2(cos(a), sin(a)); return n(e * r * 3. + seed) * .4 + n(e * 2.6 + r * vec2(7., -5.) + seed) * .35 + n(e * r * 9. + seed) * .25; }
      void main(){
        vec2 q = vW.xy; float r = length(q), a0 = atan(q.y, q.x);
        // 안쪽일수록 빨리 도는 무늬. 한없이 감기지 않게 두 겹을 번갈아 되감는다
        float f = 0.;
        for (int j = 0; j < 2; j++) { float ph = fract(uTime * .045 + .5 * float(j)); f += (1. - abs(2. * ph - 1.)) * swirl(q, r, a0, (ph - .5) * 2.4, 11. * float(j)); }
        float band = smoothstep(.13, .3, r) * (1. - smoothstep(2.3, 3.15, r));
        float lanes = .8 + .2 * sin(r * 19. + 1.5 * sin(r * 5.));               // 동심 고리 무늬(전파망원경이 본 원시행성계 원반)
        float gap = 1.;
        for (int i = 0; i < ${GIANT_N}; i++) {
          vec2 d = q - uP[i].xy; float rr = abs(r - length(uP[i].xy));
          gap *= 1. - uGrab * uP[i].z * (.85 * exp(-rr * rr / .03));           // 궤도를 따라 파인 틈
          gap += uGrab * uP[i].z * 1.4 * exp(-dot(d, d) / .012);               // 행성으로 빨려 드는 밝은 덩어리
        }
        // 색: 태양 곁은 달아오른 주황, 바깥은 차가운 푸른빛. 눈 선 장에서는 경계가 뚜렷해진다
        float cold = mix(smoothstep(.5, 2.2, r), smoothstep(${(SNOW_R - 0.07).toFixed(2)}, ${(SNOW_R + 0.07).toFixed(2)}, r), uSplit);
        vec3 col = mix(mix(vec3(1., .72, .4), vec3(.8, .4, .24), smoothstep(.2, 1.1, r)), vec3(.46, .64, 1.), cold);
        float front = uSplit * exp(-pow((r - ${SNOW_R.toFixed(2)}) / .035, 2.));   // 얼음이 맺히기 시작하는 경계의 빛
        float bright = mix(1.5, .95, smoothstep(.2, 1.4, r));
        gl_FragColor = vec4(col * (.45 + 1.1 * f) + vec3(.6, .85, 1.) * front, band * uOp * (.17 * bright * (.35 + 1.1 * f) * lanes * gap + .13 * front));
      }`,
  });
  const gasVol = [];
  for (const y of [-0.025, 0, 0.025]) { // 얇은 층을 겹쳐 두께가 있는 기체로
    const m = new THREE.Mesh(new THREE.RingGeometry(0.12, 3.2, 128, 1), gasMat);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 2;
    diskGroup.add(m); gasVol.push(m);
  }

  // 행성과 궤도: 무늬 텍스처 + 태양 쪽에서 비추는 빛(밤 쪽은 어둡게)
  const textures = createPlanetTextures();
  const sunLight = new THREE.PointLight(0xfff1dc, 1.6, 0, 0);
  const ambient = new THREE.AmbientLight(0xffffff, 0.28);
  diskGroup.add(sunLight, ambient);
  const sphereGeo = new THREE.SphereGeometry(1, 48, 24);
  const ringGeo = new THREE.RingGeometry(1.25, 2.3, 96);
  const planets = PLANETS.map((pl, i) => {
    const holder = new THREE.Group(); // 자전축 기울기
    holder.rotation.z = pl.tilt;
    const mesh = new THREE.Mesh(sphereGeo, new THREE.MeshLambertMaterial({ map: textures.get(pl.n), transparent: true, opacity: 0 }));
    holder.add(mesh);
    let ring = null;
    if (pl.ring) {
      ring = new THREE.Mesh(ringGeo, saturnRingMaterial(THREE.MeshBasicMaterial, { color: 0xd8d2c8 }));
      ring.rotation.x = -Math.PI / 2;
      holder.add(ring);
    }
    const line = ringLine(pl.r, 0xffffff, 0);
    diskGroup.add(holder, line);
    return { ...pl, holder, mesh, ring, line, ang: pl.a0 ?? i * 1.7 };
  });

  // 지구–테이아–달
  // 녹은 원시 지구·갓 뭉친 달은 스스로 빛나는 용암 무늬이고, 위에 겹친 식은 무늬가 서서히 짙어지며 식는다
  const earthGeo = new THREE.SphereGeometry(0.42, 64, 32);
  // 녹은 무늬와 식은 무늬를 한 셰이더에서 섞는다(두 구를 겹쳐 두면 같은 깊이를 다퉈 깜빡인다)
  // litHot·litCool: 스스로 빛나지 않는 무늬는 태양 쪽(왼쪽 위)만 밝다
  const blendMat = (hot, cool, litHot = 0, litCool = 1) => new THREE.ShaderMaterial({
    uniforms: { uHot: { value: hot }, uCool: { value: cool }, uMix: { value: 0 }, uGain: { value: 1 }, uLit: { value: new THREE.Vector2(litHot, litCool) } },
    vertexShader: "varying vec2 vUv; varying vec3 vNw; void main(){ vUv = uv; vNw = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D uHot, uCool; uniform float uMix, uGain; uniform vec2 uLit; varying vec2 vUv; varying vec3 vNw;
      void main(){ vec4 h = texture2D(uHot, vUv), c = texture2D(uCool, vUv); float l = 0.2 + 1.05 * smoothstep(-0.15, 0.9, dot(normalize(vNw), normalize(vec3(-0.55, 0.4, 0.75))));
        h.rgb *= mix(1.0, l, uLit.x); c.rgb *= mix(1.0, l, uLit.y) * uGain; gl_FragColor = vec4(mix(h, c, uMix).rgb, 1.0); }`,
  });
  // 다 식은 지구는 유니버스에서 쓰는 실제 지구 사진(낮 면)으로
  // 화면에 보이는 지구는 지름 수백 픽셀이라 4K면 충분하다. 디코딩은 워커에서 한다(8K 원본을 그대로 올리면 화면이 멈춘다)
  const earthPhoto = new THREE.Texture();
  const earthReady = fillTexture(earthPhoto, "assets/8k_earth_daymap.jpg", null, Math.min(4096, textureMaxWidth()));
  // 이 캔버스는 색 변환 없이 그대로 내보내므로, 사진도 변환하지 않아야 어둡게 가라앉지 않는다
  const earth = new THREE.Mesh(earthGeo, blendMat(textures.get("용암"), earthPhoto));
  const earthCool = { set: v => { earth.material.uniforms.uMix.value = v; } };
  const theia = new THREE.Mesh(new THREE.SphereGeometry(0.2, 48, 24), new THREE.MeshBasicMaterial({ map: textures.get("테이아") }));
  const moonGeo = new THREE.SphereGeometry(0.12, 48, 24);
  const moon = new THREE.Mesh(moonGeo, blendMat(textures.get("용암"), textures.get("달")));
  moon.material.uniforms.uGain.value = 1.9; // 실제 달 표면은 어둡지만(반사율 약 0.12) 화면에서는 알아보게 밝힌다
  const moonCool = { set: v => { moon.material.uniforms.uMix.value = v; } };
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  // 충돌 파편: 부딪친 자리의 짧은 호에서 튀어 나가, 안쪽이 빠른 케플러 회전으로 저절로 늘어나 지구를 감는 고리가 된다(샌드박스 로슈 고리와 같은 방식).
  // 로슈 한계(지구 반지름의 약 2.9배) 바깥의 파편이 뭉쳐 달이 되고, 안쪽 파편은 지구로 떨어진다.
  const DEB = superLow ? 1000 : 2400;
  const EARTH_R = 0.42, ROCHE = EARTH_R * 2.9;
  const HIT = new THREE.Vector3(0.35, 0.05, 0.12);
  const HIT_ANG = Math.atan2(HIT.z, HIT.x);
  const debris = new Float32Array(DEB * 3); // 고리 반지름, 호 안 위치(-1~1), 두께
  for (let i = 0; i < DEB; i++) debris.set([EARTH_R * (1.35 + rnd() ** 0.8 * 2.6), rnd() * 2 - 1, gauss() * 0.05], i * 3);
  const debGeo = new THREE.BufferGeometry();
  debGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DEB * 3), 3));
  const debMat = new THREE.PointsMaterial({ color: 0xffb27a, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const debPoints = new THREE.Points(debGeo, debMat);
  earthGroup.add(earth, theia, moon, flash, debPoints);
  const HOT = new THREE.Color(0xffb27a), COOL = new THREE.Color(0x8f8478);

  // 충돌 순간(참고: 거대 충돌 상상도): 맞닿은 자리에서 백열이 지표로 번지고, 빛나는 파편이 부채꼴로 뿜어지고, 주황 불덩이 구름이 부푼다
  const HIT_DIR = HIT.clone().normalize();
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uDir: { value: HIT_DIR }, uSpread: { value: 0 }, uAmount: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uDir; uniform float uSpread, uAmount, uTime; varying vec3 vN; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float d = 1.0 - dot(vN, uDir);              // 0 충돌점 ~ 2 반대편
        float n = n3(vP * 18.0 + uTime * 0.6) * 0.6 + n3(vP * 42.0 - uTime) * 0.4;
        float edge = uSpread * 1.6;
        float cap = smoothstep(edge, edge * 0.55, d + (n - 0.5) * 0.35);
        float core = smoothstep(edge * 0.45, 0.0, d);
        vec3 c = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.55), n) * cap + vec3(1.0, 0.97, 0.85) * core;
        gl_FragColor = vec4(c * uAmount, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const glowCap = new THREE.Mesh(earthGeo, glowMat);
  glowCap.scale.setScalar(1.006);
  const EJ = superLow ? 500 : 1600;
  const ejecta = new Float32Array(EJ * 4); // 방향(x,y,z), 속도
  const up = HIT_DIR, side = new THREE.Vector3(0, 1, 0).cross(up).normalize(), lift = up.clone().cross(side);
  for (let i = 0; i < EJ; i++) {
    // 비스듬한 충돌: 바깥(충돌점 법선)과 테이아가 오던 쪽 반대로 기운 부채꼴
    const a = (rnd() - 0.5) * 2.2, b = gauss() * 0.25;
    const dir = up.clone().multiplyScalar(Math.cos(a) * 0.9 + 0.2).addScaledVector(side, Math.sin(a)).addScaledVector(lift, b).normalize();
    ejecta.set([dir.x, dir.y, dir.z, 0.25 + rnd() ** 2 * 1.6], i * 4);
  }
  const ejGeo = new THREE.BufferGeometry();
  ejGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(EJ * 3), 3));
  const ejMat = new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.03, sizeAttenuation: true, map: glowTexture, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const ejPoints = new THREE.Points(ejGeo, ejMat);
  const plumes = Array.from({ length: 7 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: i < 2 ? 0xfff0c8 : 0xff8a3a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.userData = { off: new THREE.Vector3(gauss() * 0.12, gauss() * 0.12, gauss() * 0.12), grow: 0.8 + rnd() * 0.9 };
    return sp;
  });
  earth.add(glowCap);
  // 식은 지구를 감싸는 푸른 대기 테두리
  const air = new THREE.Mesh(earthGeo, new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN, vV, vW; void main(){ vN = normalize(normalMatrix * normal); vW = mat3(modelMatrix) * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float uA; varying vec3 vN, vV, vW; void main(){ float r = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.4); float l = smoothstep(-0.3, 0.8, dot(normalize(vW), normalize(vec3(-0.55, 0.4, 0.75)))); gl_FragColor = vec4(vec3(0.35, 0.62, 1.0), r * l * uA); }",
  }));
  air.scale.setScalar(1.025);
  earth.add(air);
  // 충돌 뒤 지구를 두른 뜨거운 파편 고리의 빛(안쪽은 하얗게, 바깥은 붉게)
  const hotU = { uA: { value: 0 }, uTime: { value: 0 } };
  const hotRing = new THREE.Mesh(new THREE.RingGeometry(EARTH_R * 1.15, ROCHE * 1.25, 128, 1), new THREE.ShaderMaterial({
    uniforms: hotU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uA, uTime; varying vec2 vP; ${NOISE_GLSL}
      void main(){ float r = length(vP), u = (r - ${(EARTH_R * 1.15).toFixed(3)}) / ${(ROCHE * 1.25 - EARTH_R * 1.15).toFixed(3)}, a = atan(vP.y, vP.x) + uTime * 0.35;
        float n = snoise(vec3(cos(a) * 2.0, sin(a) * 2.0, r * 7.0)) * 0.5 + snoise(vec3(cos(a) * 5.0, sin(a) * 5.0, r * 19.0)) * 0.5;
        gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.5), vec3(0.95, 0.3, 0.1), smoothstep(0.0, 0.7, u)), uA * (0.4 + 0.35 * n) * smoothstep(0.0, 0.08, u) * pow(1.0 - u, 0.8)); }`,
  }));
  hotRing.rotation.x = -Math.PI / 2;
  earthGroup.add(hotRing);
  earthGroup.position.y = 0.24; // 달이 앞으로 돌아올 때 자막 뒤로 숨지 않게 조금 올린다
  earthGroup.add(ejPoints, ...plumes);
  let hitTime = null; // 파편이 튀어 나간 시각(장면 시간)
  let moonAng = HIT_ANG;
  const debAng = new Float32Array(DEB); // 파편마다 더해 가는 공전 각도
  const moonOrbit = ringLine(1, 0xcfd6e0, 0, true);
  earthGroup.add(moonOrbit);

  // 성장 장: 미행성 → 원시행성 → 행성. 미행성은 저마다 정해진 때(e.at)에 제 원시행성에 부딪쳐 합쳐지고,
  // 원시행성은 저마다 정해진 때(m.at)에 그 행성의 씨앗(seed)이 된 원시행성에 부딪쳐 합쳐진다. 부딪힐 때마다 짧은 섬광과 파편이 인다
  const EMB = superLow ? 70 : 150, MID = 22;
  const embMat = new THREE.MeshLambertMaterial({ color: 0xd9a27a, emissive: 0x8a4a22, transparent: true, opacity: 0 }); // 원반 먼지 위에서도 보이게 밝게
  const embryos = new THREE.InstancedMesh(sphereGeo, embMat, EMB + MID);
  embryos.frustumCulled = false;
  diskGroup.add(embryos);
  const envelopes = Array.from({ length: GIANT_N }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0x9fc0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    diskGroup.add(sp); return sp;
  });
  const ROCKY_FINAL = planets.map((pl, i) => ({ pl, i })).filter(({ pl }) => pl.rocky && !pl.theia);
  const theiaIndex = planets.findIndex(pl => pl.theia);
  const mids = Array.from({ length: MID }, (_, k) => {
    const rm = 0.38 + (k + 0.5) / MID * 0.72;
    const near = ROCKY_FINAL.reduce((a, b) => Math.abs(b.pl.r - rm) < Math.abs(a.pl.r - rm) ? b : a);
    return { r: rm, a: rnd() * Math.PI * 2, final: rm > 1.05 ? -1 : near.i, at: 0.72 + 0.17 * ((k * 7) % MID) / MID, d: 0, size: 0.008, hit: false, pos: new THREE.Vector3() };
  });
  // 지구 궤도 근처 원시행성 하나는 테이아가 된다
  mids.reduce((a, b) => Math.abs(b.r - 0.8) < Math.abs(a.r - 0.8) && b.final === ROCKY_FINAL.find(f => f.pl.n === "지구").i ? b : a).final = theiaIndex;
  const embData = Array.from({ length: EMB }, () => {
    const er = 0.36 + rnd() * 0.76;
    const m = Math.min(MID - 1, Math.max(0, Math.floor((er - 0.38) / 0.72 * MID)));
    return { r: er, a: rnd() * Math.PI * 2, m, at: 0.34 + 0.28 * rnd(), d: 0, hit: false };
  });
  // 행성마다 제 궤도에 가장 가까운 원시행성이 씨앗이 된다
  planets.forEach((pl, i) => {
    const own = mids.filter(m => m.final === i);
    if (!own.length) return;
    const seed = own.reduce((a, b) => Math.abs(b.r - pl.r) < Math.abs(a.r - pl.r) ? b : a);
    seed.isSeed = true;
    for (const m of own) m.seed = seed;
  });
  const embM = new THREE.Matrix4(), embQ = new THREE.Quaternion(), embS = new THREE.Vector3(), embP = new THREE.Vector3();
  const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
  // 궤도를 따라(극좌표로) 목표에 다가간다. 도는 방향이 중간에 뒤집히지 않도록 각도 차이를 이어서 센다
  const chase = (o, target, k, out) => {
    const gap = wrapPi(Math.atan2(target.z, target.x) - o.a);
    o.d = k > 0 ? o.d + wrapPi(gap - o.d) : gap;
    const r = o.r + (Math.hypot(target.x, target.z) - o.r) * k, a = o.a + o.d * k;
    return out.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  };
  // 원시행성 충돌: 섬광 하나와 파편 몇 개가 튀었다가 사라진다(지구–테이아 충돌과 달리 단순하게)
  const HITS = 18, BITS = superLow ? 6 : 12, HIT_LIFE = 1.1;
  const hits = Array.from({ length: HITS }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })); // 부딪힌 천체에 가리지 않게
    sp.visible = false;
    diskGroup.add(sp);
    return { sp, age: HIT_LIFE, size: 0, r: 1, a: 0, dirs: Array.from({ length: BITS }, () => new THREE.Vector3(gauss(), gauss() * 0.6 + 0.3, gauss()).normalize().multiplyScalar(0.5 + 0.7 * rnd())) };
  });
  const bitGeo = new THREE.BufferGeometry();
  bitGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(HITS * BITS * 3), 3));
  bitGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(HITS * BITS * 3), 3));
  const bitMat = new THREE.PointsMaterial({ size: 3.2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const bits = new THREE.Points(bitGeo, bitMat);
  bits.frustumCulled = false; bits.visible = false;
  diskGroup.add(bits);
  let nextHit = 0, lastGrow = 0;
  const strike = (at, size) => {
    const h = hits[nextHit++ % HITS];
    h.age = 0; h.size = size; h.r = Math.hypot(at.x, at.z); h.a = Math.atan2(at.z, at.x);
  };
  const updateHits = (dt, fade) => {
    let any = false;
    const pos = bitGeo.attributes.position.array, col = bitGeo.attributes.color.array;
    hits.forEach((h, i) => {
      h.age += dt; h.a += dt * 0.35 * h.r ** -1.5; // 부딪힌 천체와 함께 궤도를 돈다
      const u = Math.min(1, h.age / HIT_LIFE), live = u < 1 && fade > 0.01;
      h.sp.visible = live; any = any || live;
      const x0 = Math.cos(h.a) * h.r, z0 = Math.sin(h.a) * h.r, glow = live ? (1 - u) ** 2 * fade : 0;
      h.sp.position.set(x0, 0, z0);
      h.sp.scale.setScalar(h.size * (5 + 5 * Math.sqrt(u)));
      h.sp.material.opacity = Math.min(1, h.age / 0.05) * glow;
      for (let j = 0; j < BITS; j++) {
        const o = (i * BITS + j) * 3, d = h.dirs[j], far = h.size * (1 + 5 * (1 - (1 - u) ** 2)), spark = live ? (1 - u) ** 1.2 * fade : 0;
        pos[o] = x0 + d.x * far; pos[o + 1] = d.y * far; pos[o + 2] = z0 + d.z * far;
        col[o] = spark; col[o + 1] = spark * 0.82; col[o + 2] = spark * 0.55;
      }
    });
    bits.visible = any;
    if (any) { bitGeo.attributes.position.needsUpdate = true; bitGeo.attributes.color.needsUpdate = true; }
  };

  // 토성 근접: 얼음 위성이 로슈 한계(토성 반지름 약 2.4배) 안에서 늘어나 부서지고, 조각이 고리로 퍼진다
  const SAT_R = 0.45, SAT_ROCHE = SAT_R * 2.4;
  const satHolder = new THREE.Group();
  satHolder.rotation.z = 0.35;
  saturnGroup.add(satHolder);
  const saturn = new THREE.Mesh(new THREE.SphereGeometry(SAT_R, 64, 32), new THREE.MeshLambertMaterial({ map: textures.get("토성") }));
  const satSun = new THREE.DirectionalLight(0xfff1dc, 0.95), satAmb = new THREE.AmbientLight(0xffffff, 0.3);
  satSun.position.set(-2.2, 1.6, 3);
  saturnGroup.add(satSun, satAmb);
  saturnGroup.position.y = 0.22;
  const satRing = new THREE.Mesh(new THREE.RingGeometry(SAT_R * 1.25, SAT_R * 2.3, 256), saturnRingMaterial(THREE.MeshBasicMaterial));
  satRing.rotation.x = -Math.PI / 2;
  const icyMoon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 32, 16), blendMat(textures.get("달"), textures.get("용암"), 1, 0)); // 당겨질수록 달아올라 녹은 무늬로
  const RD = superLow ? 900 : 2200;
  const ringDeb = new Float32Array(RD * 3);
  for (let i = 0; i < RD; i++) ringDeb.set([SAT_R * (1.25 + rnd() * 1.05), rnd() * 2 - 1, gauss() * 0.01], i * 3);
  const ringDebAng = new Float32Array(RD);
  const rdGeo = new THREE.BufferGeometry();
  rdGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RD * 3), 3));
  const rdMat = new THREE.PointsMaterial({ color: 0xe8efff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const rdPoints = new THREE.Points(rdGeo, rdMat);
  const rocheLine = ringLine(SAT_ROCHE, 0xff8a8a, 0, true);
  satHolder.add(saturn, satRing, icyMoon, rdPoints, rocheLine);
  let icyAng = 0, breakTime = null, breakR = SAT_ROCHE * 0.9;

  const cur = { ...TARGETS.collapse(0) };
  let lastMode = null;
  let modeTime = 0;

  return {
    group,
    ready: earthReady,
    camera: [0, 1.9, 3.6],
    update({ mode, p = 0, cp = p }, time, dt, pixelRatio, height = 900) {
      const t = (TARGETS[mode] ?? TARGETS.collapse)(Math.min(1, Math.max(0, CHAPTER_MODES.has(mode) ? cp : p)));
      const snap = lastMode === null;
      const k = snap ? 1 : 1 - Math.exp(-dt * 1.6);
      for (const key in t) cur[key] += (t[key] - cur[key]) * k;
      if (mode !== lastMode) modeTime = 0;
      modeTime += dt;
      lastMode = mode;

      // 줄어든 입자 밀도를 보완하기 위해 점 크기를 1.18배 키운다.
      u.uFlat.value = cur.flat; u.uTime.value = time; u.uPix.value = pixelRatio * (superLow ? 1.18 : 1);
      u.uMig.value = cur.mig; u.uInst.value = cur.inst;
      const close = Math.max(cur.earth, cur.saturn); // 근접 장면(지구·토성)으로 넘어간 정도
      const far = 1 - close;
      u.uSnow.value = cur.snow; u.uGas.value = cur.gas * far; u.uBelt.value = cur.belt * far;
      // 원반 ↔ 지구 근접: 전환 값이 몇 초에 걸쳐 바뀌는 동안 불투명한 지구가 원반 장면에 겹쳐 남지 않게, 가운데에서 한쪽만 보인다.
      // 원반은 (1 - earth)로 옅어지다 꺼지고, 지구는 그 뒤에 작은 점에서 커지며 나타난다
      diskGroup.visible = close < 0.5;
      diskGroup.scale.setScalar(cur.zoom);
      mist.points.visible = cur.cloud > 0.01 && far > 0.01;
      if (mist.points.visible) mist.update({ time, pixel: pixelRatio * height / 700, scale: cur.zoom, collapse: cur.flat, fade: cur.cloud * far * 1.1, radius: 1.75 });
      sunCore.material.uniforms.uTime.value = time;
      sunCore.scale.setScalar(0.35 + 0.65 * cur.sun);
      sunGlow.material.opacity = cur.sun * far;
      sunGlow.scale.setScalar(0.9 + 0.25 * Math.sin(time * 1.3) * 0.1);
      sunCore.visible = close < 0.5;
      snowLine.material.opacity = 0.8 * cur.line * far;
      gasU.uTime.value = time; gasU.uOp.value = cur.gvol * far; gasU.uGrab.value = cur.ggrow; gasU.uSplit.value = Math.min(1, cur.line * 1.6) * cur.snow;
      for (const m of gasVol) m.visible = cur.gvol > 0.01 && diskGroup.visible;
      let gi = 0;
      // 멀리서 볼 때는 행성을 조금 키워 알아보게 한다
      const bodyScale = cur.zoom < 1 ? cur.zoom ** -0.9 : 1;
      for (const pl of planets) {
        const show = pl.theia ? cur.theia : pl.giant ? cur.giant : pl.rocky ? cur.rocky : cur.outer;
        // 재배치: 처음 자리 r0 → 지금 자리 r. 해왕성은 불안정 때 크게 흔들리며(이심률) 바깥으로 튕겨 나간다
        const r = pl.r0 == null ? pl.r : pl.r0 + (pl.r - pl.r0) * smooth(cur.mig);
        const e = pl.r0 == null ? 0 : cur.inst * (pl.flung ? 0.22 : pl.giant ? 0.03 : 0.1);
        pl.ang += dt * 0.35 * r ** -1.5;
        pl.holder.position.set(Math.cos(pl.ang) * r * (1 + e), 0, Math.sin(pl.ang) * r * (1 - e));
        // 거대·얼음 행성은 처음엔 얼음·암석 핵(작다). 기체를 붙잡으며 부푼다
        const outerBody = pl.giant || (!pl.rocky && !pl.theia);
        const core = outerBody ? 0.35 + 0.65 * cur.ggrow : 1;
        pl.holder.scale.setScalar(pl.s * core * Math.max(0.05, show) * bodyScale);
        if (outerBody && gi < GIANT_N) {
          // 기체를 끌어들이는 동안 둘레에 기체 덮개가 빛난다
          const acc = cur.ggrow * (1 - cur.ggrow) * 4 * cur.gvol;
          gasU.uP.value[gi].set(pl.holder.position.x, -pl.holder.position.z, show * (pl.giant ? 1 : 0.45));
          const env = envelopes[gi++];
          env.position.copy(pl.holder.position);
          env.scale.setScalar(pl.s * (3 + 5 * acc) * bodyScale);
          env.material.opacity = 0.55 * acc * show * far;
        }
        pl.mesh.rotation.y += dt * pl.spin;
        const alpha = Math.min(1, show * 1.2) * far;
        pl.mesh.material.opacity = alpha;
        pl.mesh.material.transparent = alpha < 0.999;
        pl.mesh.visible = alpha > 0.01; // 아직 없는 행성이 기체를 가리지 않게
        if (pl.ring) { pl.ring.material.opacity = alpha * 0.9 * cur.ring; pl.ring.visible = cur.ring > 0.01; } // 고리는 고리 장 이후에만
        pl.line.scale.set(r * (1 + e) / pl.r, 1, r * (1 - e) / pl.r);
        // 궤도선은 행성이 자리 잡은 뒤(재배치·오늘)에만 보인다
        pl.line.material.opacity = 0.18 * cur.orbit * Math.min(1, show);
        pl.line.visible = pl.line.material.opacity > 0.004;
      }

      for (; gi < GIANT_N; gi++) gasU.uP.value[gi].z = 0;

      // 성장 장의 미행성·원시행성
      embryos.visible = cur.grow > 0.01 && diskGroup.visible;
      if (embryos.visible) {
        const g = mode === "grow" ? cp : 1;
        // 앞으로 흘러갈 때만 충돌 효과를 낸다(진행 막대로 건너뛰면 한꺼번에 터지지 않게)
        const flowing = mode === "grow" && g > lastGrow && g - lastGrow < 0.02;
        lastGrow = g;
        const ease = 1 - Math.exp(-dt * 5);
        embMat.opacity = Math.min(1, cur.grow * 2 * (1 - cur.rocky)) * far;
        // 원시행성: 씨앗은 제 행성의 자리로 옮겨 가고, 나머지는 씨앗에 부딪친다
        for (const m of mids) { m.a += dt * 0.35 * m.r ** -1.5; m.got = 0; m.own = 0; }
        for (const m of mids) if (m.isSeed) chase(m, planets[m.final].holder.position, smooth((g - 0.68) / 0.2), m.pos);
        for (const m of mids) {
          if (m.isSeed) continue;
          const k = smooth((g - m.at + 0.12) / 0.12);
          if (m.seed) {
            chase(m, m.seed.pos, k, m.pos);
            m.seed.own++;
            if (g >= m.at) m.seed.got++;
            if (g >= m.at && !m.hit && flowing) strike(m.seed.pos, 0.03);
          } else m.pos.set(Math.cos(m.a) * (m.r + 0.9 * k), 0, Math.sin(m.a) * (m.r + 0.9 * k)); // 튕겨 나간 원시행성
          m.hit = g >= m.at;
        }
        for (let i = 0; i < EMB; i++) {
          const e = embData[i], m = mids[e.m];
          e.a += dt * 0.35 * e.r ** -1.5;
          chase(e, m.pos, smooth((g - e.at + 0.09) / 0.09), embP);
          const gone = g >= e.at;
          if (gone) m.mass = (m.mass || 1) + 1;
          if (gone && !e.hit && flowing) strike(m.pos, 0.014);
          e.hit = gone;
          embS.setScalar(gone ? 1e-4 : 0.011 * (0.5 + 0.5 * smooth(g / 0.25)));
          embM.compose(embP, embQ, embS);
          embryos.setMatrixAt(i, embM);
        }
        mids.forEach((m, i) => {
          let size = 0.011 * Math.cbrt(m.mass || 1);
          m.mass = 1;
          if (m.isSeed) size += (planets[m.final].s - size) * (m.own ? m.got / m.own : smooth((g - 0.7) / 0.2));
          else if (g >= m.at) size = 1e-4;
          m.size += (size - m.size) * (m.hit && !m.isSeed ? 1 : ease);
          embS.setScalar(m.size);
          embM.compose(m.pos, embQ, embS);
          embryos.setMatrixAt(EMB + i, embM);
        });
        embryos.instanceMatrix.needsUpdate = true;
      }
      updateHits(dt, embryos.visible ? far : 0);

      // 지구 근접 장면
      earthGroup.visible = cur.earth >= 0.5;
      const recede = mode === "recede" ? smooth(p / 0.85) : 0;
      // 달이 멀어질수록 화면을 물려(축소해) 지구와 달을 함께 보여 준다
      earthGroup.scale.setScalar(Math.max(0.001, smooth((cur.earth - 0.5) / 0.45)) / (1 + 1.25 * recede));
      earthGroup.rotation.x = -0.24 * recede; // 물러날수록 옆에서 비스듬히 본다(달이 화면 아래로 빠지지 않게)
      if (earthGroup.visible) {
        const impact = mode === "impact";
        const approach = impact ? smooth((p - 0.15) / 0.45) : 1; // 0: 다가오는 중 → 1: 맞닿음
        // 맞닿은 뒤 테이아는 한순간에 사라지지 않고 찌그러지며 지구 속으로 섞여 든다
        const merge = impact ? smooth((p - 0.6) / 0.16) : 1;
        theia.visible = impact && merge < 0.999;
        theia.position.set(1.6 - 1.05 * approach, 0.12 - 0.05 * approach, 0.9 - 0.7 * approach).lerp(HIT, merge * 0.8);
        theia.scale.set(1 - merge * 0.85, (1 - merge * 0.85) * (1 - merge * 0.4), 1 - merge * 0.85);
        theia.lookAt(HIT.x * 2, HIT.y * 2, HIT.z * 2);
        flash.material.opacity = impact ? Math.max(0, 1 - Math.abs(p - 0.63) * 4) : 0;
        flash.position.copy(HIT);
        flash.scale.setScalar(1.6 + 2.2 * (impact ? smooth((p - 0.57) / 0.1) : 0));
        // 충돌로 번지는 백열(지구는 충돌 내내 녹은 용암 상태)
        const blast = impact ? smooth((p - 0.57) / 0.33) : 0;
        glowMat.uniforms.uSpread.value = blast;
        glowMat.uniforms.uAmount.value = impact ? smooth((p - 0.56) / 0.05) * (1 - 0.5 * smooth((p - 0.85) / 0.15)) : moonModeGlow(mode, p);
        glowMat.uniforms.uTime.value = time;
        glowCap.visible = glowMat.uniforms.uAmount.value > 0.01;
        // 뿜어져 나오는 빛나는 파편: 백열(흰빛) → 주황으로 식으며 흩어진다
        const burst = impact ? Math.max(0, (p - 0.58) / 0.42) : 0;
        const ejPos = ejGeo.attributes.position.array;
        for (let i = 0; i < EJ; i++) {
          const v = ejecta[i * 4 + 3], d = v * (1 - Math.exp(-burst * 3.2)) * 1.4;
          ejPos[i * 3] = HIT.x + ejecta[i * 4] * d; ejPos[i * 3 + 1] = HIT.y + ejecta[i * 4 + 1] * d; ejPos[i * 3 + 2] = HIT.z + ejecta[i * 4 + 2] * d;
        }
        ejGeo.attributes.position.needsUpdate = true;
        ejMat.opacity = burst > 0 ? Math.min(1, burst * 12) * (1 - smooth((burst - 0.45) / 0.55)) : 0;
        ejMat.color.setRGB(1, 0.95 - 0.4 * burst, 0.75 - 0.6 * burst);
        ejMat.size = 0.03 + 0.03 * (1 - burst);
        // 불덩이 구름
        for (const sp of plumes) {
          const g = sp.userData.grow * burst;
          sp.position.copy(HIT).addScaledVector(HIT_DIR, 0.15 + g * 0.35).add(sp.userData.off);
          sp.scale.setScalar(0.3 + g * 1.6);
          sp.material.opacity = burst > 0 ? 0.55 * Math.min(1, burst * 8) * (1 - smooth((burst - 0.3) / 0.7)) : 0;
        }
        if (impact) earth.rotation.y = 0; // 충돌점이 미끄러지지 않게 충돌 동안은 자전을 멈춘다
        else earth.rotation.y += dt * 0.3;

        // 파편이 튀어 나간 시각: 충돌을 지나면 기록하고, 달 장으로 바로 왔으면 이미 고리가 된 것으로 본다
        if (impact && p < 0.6) hitTime = null;
        else if (hitTime == null) {
          hitTime = impact ? time : time - 30;
          moonAng = HIT_ANG; debAng.fill(impact ? 0 : 20);
        }
        const age = hitTime == null ? 0 : time - hitTime;
        const wrap = smooth(age / 4); // 호 → 한 바퀴 고리

        // 달 장: 고리가 식으며 로슈 한계 바깥에서 뭉쳐 달이 되고, 녹은 달이 식으며 멀어진다. 지구도 식는다
        // 달 장은 고리 → 달까지, 후퇴 장면에서 식기를 마치며 멀어진다
        const ringMode = mode === "moon", recMode = mode === "recede";
        const moonMode = ringMode || recMode;
        const form = ringMode ? smooth((p - 0.15) / 0.45) : recMode ? 1 : 0;
        const fall = ringMode ? smooth((p - 0.25) / 0.5) : recMode ? 1 : 0;
        const cool = ringMode ? 0.55 * smooth((p - 0.55) / 0.45) : recMode ? 0.55 + 0.45 * smooth(p / 0.5) : 0;
        const moonR = ROCHE * 1.05 + 2.7 * recede;
        moonAng += dt * 0.8 * moonR ** -1.5;
        moon.visible = moonMode && form > 0.12;
        moon.position.set(Math.cos(moonAng) * moonR, 0, Math.sin(moonAng) * moonR);
        moon.scale.setScalar(Math.max(0.05, smooth((form - 0.1) / 0.75)) * (1 + 0.7 * recede));
        moon.rotation.y += dt * 0.2;
        moonCool.set(cool);
        earthCool.set(ringMode ? 0.35 * smooth((p - 0.6) / 0.4) : recMode ? 0.35 + 0.65 * smooth(p / 0.6) : 0);
        moonOrbit.scale.setScalar(moonR);
        moonOrbit.material.opacity = moonMode ? 0.12 * form + 0.4 * recede : 0;
        air.material.uniforms.uA.value = 1.1 * (recMode ? smooth((p - 0.1) / 0.5) : 0);
        air.visible = air.material.uniforms.uA.value > 0.01;
        hotU.uTime.value = time;
        hotU.uA.value = hitTime == null || recMode ? 0 : 1.7 * smooth((age - 1) / 4) * (ringMode ? 1 - smooth((p - 0.2) / 0.45) : 1);
        hotRing.visible = hotU.uA.value > 0.01;

        const pos = debGeo.attributes.position.array;
        for (let i = 0; i < DEB; i++) {
          const rT = debris[i * 3], arc = debris[i * 3 + 1];
          let r = EARTH_R + (rT - EARTH_R) * smooth(age / 1.2); // 지표에서 제 궤도로 튀어 나감
          const outside = rT > ROCHE;
          if (!outside) r += (EARTH_R * 0.9 - r) * fall; // 로슈 한계 안쪽은 지구로 떨어진다
          debAng[i] += dt * 0.8 * r ** -1.5;
          const a = HIT_ANG + arc * (0.25 + Math.PI * wrap) + debAng[i];
          let x = Math.cos(a) * r, y = debris[i * 3 + 2] * smooth(age / 1.2), z = Math.sin(a) * r;
          if (outside) { const k = form * form; x += (moon.position.x - x) * k; y *= 1 - k; z += (moon.position.z - z) * k; }
          pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        }
        debGeo.attributes.position.needsUpdate = true;
        debMat.color.copy(HOT).lerp(COOL, moonMode ? smooth(p / 0.7) : 0);
        debMat.opacity = hitTime == null || recMode ? 0 : 0.85 * Math.min(1, age * 2) * (ringMode ? 1 - smooth((p - 0.45) / 0.35) : 1);
      }

      // 토성 근접 장면(고리 장)
      saturnGroup.visible = cur.saturn >= 0.5;
      saturnGroup.scale.setScalar(Math.max(0.001, smooth((cur.saturn - 0.5) / 0.45)));
      if (saturnGroup.visible) {
        const c = mode === "rings" ? cp : 1;
        saturn.rotation.y += dt * 0.5;
        // 1: 바깥에서 도는 얼음 위성 → 2: 안쪽으로 다가와 로슈 한계 안에서 늘어남 → 3: 부서진 조각이 고리로 퍼짐
        const icyR = SAT_R * 3.4 + (SAT_ROCHE * 0.86 - SAT_R * 3.4) * smooth((c - 0.3) / 0.3);
        icyAng += dt * 0.8 * icyR ** -1.5;
        const stretch = smooth((c - 0.5) / 0.12);
        // 늘어남에 따라 녹은 무늬로 바뀌고, 표면에서 조각이 떨어져 나오며 위성이 점점 줄어든다
        const shed = smooth((c - 0.58) / 0.12);
        icyMoon.material.uniforms.uMix.value = smooth((c - 0.45) / 0.15);
        if (c < 0.58) breakTime = null;
        else if (breakTime == null) { breakTime = c < 0.66 ? time : time - 30; breakR = icyR; ringDebAng.fill(0); }
        icyMoon.visible = shed < 0.98;
        icyMoon.position.set(Math.cos(icyAng) * icyR, 0, Math.sin(icyAng) * icyR);
        icyMoon.rotation.set(0, -icyAng, 0); // 조석력은 토성을 잇는 방향으로 당기므로 지름 방향(토성 쪽)으로 길쭉해진다
        const left = 1 - shed;
        icyMoon.scale.set((1 + 2.2 * stretch) * left, (1 - 0.35 * stretch) * left, (1 - 0.35 * stretch) * left);
        rocheLine.material.opacity = 0.55 * smooth((c - 0.3) / 0.1) * (1 - smooth((c - 0.85) / 0.15));
        const age = breakTime == null ? 0 : time - breakTime;
        const wrap = smooth(age / 5);
        const pos = rdGeo.attributes.position.array;
        for (let i = 0; i < RD; i++) {
          const rT = ringDeb[i * 3], arc = ringDeb[i * 3 + 1];
          const rr = breakR + (rT - breakR) * smooth(age / 3);
          ringDebAng[i] += dt * 0.8 * rr ** -1.5;
          const a = icyAng + arc * (0.12 + Math.PI * wrap) + ringDebAng[i];
          pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = ringDeb[i * 3 + 2] * smooth(age / 3); pos[i * 3 + 2] = Math.sin(a) * rr;
        }
        rdGeo.attributes.position.needsUpdate = true;
        const ringOn = smooth((c - 0.78) / 0.2);
        rdMat.opacity = breakTime == null ? 0 : 0.9 * Math.min(1, 0.15 + shed) * (1 - 0.8 * ringOn);
        satRing.material.opacity = 0.95 * ringOn;
      }
      group.rotation.y = 0;
    },
    reset() { lastMode = null; hitTime = null; breakTime = null; },
    dispose() {
      geometry.dispose(); dust.material.dispose(); sunGlow.material.dispose(); sunCore.geometry.dispose(); sunCore.material.dispose();
      snowLine.geometry.dispose(); snowLine.material.dispose();
      for (const m of gasVol) m.geometry.dispose(); gasMat.dispose(); for (const e of envelopes) e.material.dispose(); sphereGeo.dispose(); ringGeo.dispose();
      for (const pl of planets) { pl.mesh.material.dispose(); pl.ring?.material.dispose(); pl.line.geometry.dispose(); pl.line.material.dispose(); }
      textures.dispose();
      earthGeo.dispose(); moonGeo.dispose(); theia.geometry.dispose();
      for (const m of [earth, theia, moon]) m.material.dispose();
      earthPhoto.dispose();
      glowMat.dispose(); ejGeo.dispose(); ejMat.dispose(); for (const sp of plumes) sp.material.dispose();
      mist.dispose(); air.material.dispose(); hotRing.geometry.dispose(); hotRing.material.dispose();
      flash.material.dispose(); debGeo.dispose(); debMat.dispose();
      moonOrbit.geometry.dispose(); moonOrbit.material.dispose(); embMat.dispose(); embryos.dispose();
      bitGeo.dispose(); bitMat.dispose(); for (const h of hits) h.sp.material.dispose();
      saturn.geometry.dispose(); saturn.material.dispose(); satRing.geometry.dispose(); satRing.material.dispose();
      icyMoon.geometry.dispose(); icyMoon.material.dispose(); rdGeo.dispose(); rdMat.dispose(); rocheLine.geometry.dispose(); rocheLine.material.dispose();
    },
  };
}
