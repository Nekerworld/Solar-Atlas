import * as THREE from "three";
import { isSuperLowQuality } from "../data/preferences";
import { NOISE_GLSL, createCloudMist, createNursery } from "./genesisEffects";

// '우주의 시작'의 부분 장면들. genesisCosmos.js가 모드에 맞춰 세기를 정해 준다.
//   createSpaceSheet  급팽창·양자 요동: 끝없는 공간 격자(중심이 없다)와 그 위에 늘어나는 잔물결
//   createLightWaves  우주배경복사: 우주와 함께 파장이 늘어나는 빛
//   createWeb         암흑시대 → 암흑물질 그물 → 식는 구름 → 붕괴 → 첫 별 → 재이온화 거품
//   createMolecules   수소화헬륨 이온과 수소 분자가 생기는 순간
//   createBirthplace  별 이야기의 머리말: 성운들 사이에서 분자운 하나로 다가간다

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const BIG = new THREE.Sphere(new THREE.Vector3(), 1e4);

function rng(start) {
  let seed = start;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 0.75;
  const dir = () => { const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, q = Math.sqrt(1 - z * z); return new THREE.Vector3(q * Math.cos(a), z, q * Math.sin(a)); };
  return { rnd, gauss, dir };
}
function pointsOf(attrs, count, uniforms, vertexShader, fragmentShader, blend = ADD) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  for (const [k, [arr, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(arr, n));
  g.boundingSphere = BIG;
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...blend }));
  p.frustumCulled = false;
  return p;
}
const SOFT = `varying vec3 vC; varying float vA;
  void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(vC, a * a * vA); }`;

// ── 급팽창과 양자 요동 ──
export function createSpaceSheet() {
  const group = new THREE.Group();
  const low = isSuperLowQuality();
  const u = {
    uZoom: { value: 0 }, uStretch: { value: 0.15 }, uBump: { value: 0 }, uBoil: { value: 0 }, uHeat: { value: 1 }, uVis: { value: 0 }, uContrast: { value: 0 },
  };
  const geo = new THREE.PlaneGeometry(30, 30, low ? 110 : 220, low ? 110 : 220);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: u, ...ADD, side: THREE.DoubleSide,
    vertexShader: `uniform float uStretch, uBump, uBoil; varying vec2 vX; varying float vH; varying float vD;
      ${NOISE_GLSL}
      void main(){
        vec2 q = position.xz / uStretch;
        float h = snoise(vec3(q, uBoil)) * .62 + snoise(vec3(q * 2.17 + 7., uBoil * 1.4)) * .27 + snoise(vec3(q * 4.6 - 3., uBoil * 1.9)) * .11;
        vec3 p = position; p.y += h * uBump;
        vX = position.xz; vH = h;
        vec4 mv = modelViewMatrix * vec4(p, 1.); vD = -mv.z;
        gl_Position = projectionMatrix * mv; }`,
    // 격자 눈금은 네 배마다 되풀이되어, 아무리 커져도 끝이나 중심이 보이지 않는다
    fragmentShader: `uniform float uZoom, uHeat, uVis, uContrast; varying vec2 vX; varying float vH; varying float vD;
      float grid(vec2 x, float c){ vec2 w = fwidth(x); vec2 g = abs(fract(x / c - .5) - .5) * c;
        vec2 l = 1. - smoothstep(vec2(0.), w * 1.5, g); float fade = 1. - smoothstep(.12, .45, max(w.x, w.y) / c); return max(l.x, l.y) * fade; }
      void main(){
        float f = fract(uZoom), c = .32 * pow(4., f);
        float l = grid(vX, c) + grid(vX, c * .25) * f * .8 + grid(vX, c * 4.) * (1. - f);
        vec3 plain = mix(vec3(1., .5, .2), vec3(1., .9, .74), uHeat);
        float k = smoothstep(-.55, .55, vH);
        vec3 dens = mix(vec3(.16, .34, .95), vec3(1., .62, .26), k);
        vec3 col = mix(plain, dens, uContrast);
        float fill = mix(.035, .02 + .30 * k * k, uContrast);
        float a = (l * .42 * mix(1., .35 + k, uContrast) + fill) * exp(-vD * .13) * smoothstep(15., 9., max(abs(vX.x), abs(vX.y))) * uVis;
        gl_FragColor = vec4(col, min(1., a * 1.5)); }`,
  });
  const sheet = new THREE.Mesh(geo, mat);
  sheet.position.set(0, -0.85, -4.5);
  // 위쪽에도 같은 격자를 뒤집어 둔다: 바닥이 아니라 공간의 단면으로 보이게
  const roof = new THREE.Mesh(geo, mat);
  roof.scale.y = -1; roof.position.set(3.1, 2.9, -5.2);
  group.add(sheet, roof);
  // 공간을 채운 뜨거운 입자: 서로가 서로에게서 멀어진다(가까이서 새로 나타나고 멀리서 사라져 가장자리가 없다)
  const N = low ? 1500 : 4200;
  const { rnd, dir } = rng(5150);
  const a = new Float32Array(N * 3), b = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const v = dir().multiplyScalar(9 * Math.cbrt(rnd())); a.set([v.x, v.y, v.z], i * 3); b.set([rnd(), rnd()], i * 2); }
  const pu = { uZoom: u.uZoom, uVis: { value: 0 }, uPix: { value: 1 }, uTime: { value: 0 }, uHeat: u.uHeat };
  const pts = pointsOf({ aP: [a, 3], aR: [b, 2] }, N, pu, `attribute vec3 aP; attribute vec2 aR; uniform float uZoom, uVis, uPix, uTime, uHeat; varying vec3 vC; varying float vA;
    void main(){ float f = fract(aR.x + uZoom * .62); vec3 p = aP * pow(4., f - 1.) + .03 * sin(uTime * (2. + aR.y * 3.) + aP.zxy * 9.);
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = uPix * (3. + 8. * aR.y * aR.y) * 3. / max(.5, -mv.z);
      vC = mix(vec3(1., .55, .25), vec3(1., .93, .8), uHeat * (.4 + .6 * aR.y)); vA = smoothstep(0., .2, f) * (1. - smoothstep(.75, 1., f)) * uVis * smoothstep(.3, 1.2, -mv.z); }`, SOFT);
  group.add(pts);
  let boil = 0;
  return {
    group,
    // s: { vis, zoom, stretch, bump, boil, heat, contrast }
    update(s, time, dt, pix) {
      group.visible = s.vis > 0.004;
      if (!group.visible) return;
      boil += dt * s.boil;
      u.uZoom.value = s.zoom; u.uStretch.value = s.stretch; u.uBump.value = s.bump; u.uBoil.value = boil; u.uHeat.value = s.heat; u.uContrast.value = s.contrast; u.uVis.value = s.vis;
      pu.uVis.value = s.vis * (1 - 0.55 * s.contrast); pu.uPix.value = pix; pu.uTime.value = time;
    },
    dispose() { geo.dispose(); mat.dispose(); pts.geometry.dispose(); pts.material.dispose(); },
  };
}

// ── 우주와 함께 늘어나는 빛 ──
export function createLightWaves() {
  const N = 9, SEG = 420;
  const pos = [], par = [];
  const { rnd } = rng(99);
  for (let k = 0; k < N; k++) {
    const y = -0.95 + 2.5 * (k + 0.5) / N, z = -1.6 + rnd() * 3, ph = rnd() * 6.28, sp = 0.8 + rnd() * 0.5;
    // 선 굵기는 1px뿐이라 살짝 어긋난 네 줄을 겹쳐 굵어 보이게 한다
    for (const d of [-0.006, -0.002, 0.002, 0.006]) for (let i = 0; i < SEG; i++) for (const e of [i, i + 1]) { pos.push(-6 + 12 * e / SEG, y + d, z); par.push(ph, sp); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aW", new THREE.Float32BufferAttribute(par, 2));
  g.boundingSphere = BIG;
  const u = { uTime: { value: 0 }, uP: { value: 0 }, uVis: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, ...ADD,
    vertexShader: `attribute vec2 aW; uniform float uTime, uP; varying float vX;
      void main(){ vec3 p = position; float k = 30. * pow(.055, uP); // 파장이 약 18배로 늘어난다(실제로는 약 1,100배)
        p.y += .08 * sin(k * (p.x - uTime * .55 * aW.y) + aW.x); vX = p.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float uP, uVis; varying float vX;
      void main(){ vec3 c = mix(vec3(1., .72, .4), vec3(1., .22, .1), smoothstep(0., .45, uP)); c = mix(c, vec3(.55, .45, .85), smoothstep(.5, .95, uP)); // 주황빛 → 붉은빛 → 눈에 안 보이는 전파
        gl_FragColor = vec4(c, uVis * mix(.75, .3, uP) * smoothstep(5.5, 2., abs(vX))); }`,
  });
  const lines = new THREE.LineSegments(g, m);
  lines.frustumCulled = false;
  return {
    group: lines,
    update(vis, p, time) { lines.visible = vis > 0.004; u.uVis.value = vis; u.uP.value = p; u.uTime.value = time; },
    dispose() { g.dispose(); m.dispose(); },
  };
}

// ── 암흑시대부터 재이온화까지 ──
const NODES = 46;
export function createWeb() {
  const low = isSuperLowQuality();
  const group = new THREE.Group();   // 우주 규모(그물·별·거품)
  const near = new THREE.Group();    // 가운데 구름 하나를 가까이서 본 모습
  const root = new THREE.Group();
  root.add(group, near);
  const { rnd, gauss, dir } = rng(31415);
  // 그물의 매듭: 0번은 원점(마지막에 다가갈 구름). 서로 너무 붙지 않게
  const nodes = [new THREE.Vector3()];
  while (nodes.length < NODES) {
    const v = new THREE.Vector3((rnd() * 2 - 1) * 3.2, (rnd() * 2 - 1) * 2.0, (rnd() * 2 - 1) * 2.6);
    if (nodes.every(n => n.distanceTo(v) > 0.68)) nodes.push(v);
  }
  const edges = [];
  nodes.forEach((n, i) => {
    nodes.map((m, j) => [n.distanceTo(m), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, i === 0 ? 5 : 3)
      .forEach(([, j]) => { if (!edges.some(e => (e[0] === j && e[1] === i) || (e[0] === i && e[1] === j))) edges.push([i, j]); });
  });
  const weight = nodes.map((_, i) => (i === 0 ? 1.6 : 0.5 + rnd()));

  // 암흑물질(보라)과 기체(하늘색): 처음엔 고르게 흩어져 있다가 그물로 모인다. 기체는 줄기를 따라 매듭으로 흘러든다
  const NW = low ? 8000 : 30000;
  const start = new Float32Array(NW * 3), A = new Float32Array(NW * 3), B = new Float32Array(NW * 3), off = new Float32Array(NW * 3), seed = new Float32Array(NW * 4);
  const arc = new THREE.Vector3();
  for (let i = 0; i < NW; i++) {
    const gas = rnd() < 0.36 ? 1 : 0;
    const e = edges[Math.floor(rnd() * edges.length)];
    const flip = rnd() < 0.5;
    const a = nodes[flip ? e[0] : e[1]], b = nodes[flip ? e[1] : e[0]];
    let o;
    const kind = rnd();
    if (kind < 0.34) { // 매듭 둘레의 헤일로
      const r = 0.42 * weight[nodes.indexOf(a)] * rnd() ** 2.2;
      o = dir().multiplyScalar(r); A.set([a.x, a.y, a.z], i * 3); B.set([a.x, a.y, a.z], i * 3);
    } else { // 줄기: a(매듭) ↔ 가운데
      o = dir().multiplyScalar((gas ? 0.028 : 0.055) * Math.abs(gauss()) * (kind > 0.92 ? 6 : 1));
      A.set([a.x, a.y, a.z], i * 3);
      arc.copy(a).add(b).multiplyScalar(0.5); B.set([arc.x, arc.y, arc.z], i * 3);
    }
    off.set([o.x, o.y, o.z], i * 3);
    const t = rnd();
    const s = a.clone().lerp(new THREE.Vector3(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]), t);
    const spread = gas ? 1.5 : 1.15;
    start.set([s.x + gauss() * spread, s.y + gauss() * spread, s.z + gauss() * spread], i * 3);
    seed.set([t, rnd(), gas, rnd()], i * 4);
  }
  const wu = { uForm: { value: 0 }, uGas: { value: 0 }, uTime: { value: 0 }, uDM: { value: 0 }, uGasVis: { value: 0 }, uPix: { value: 1 }, uIon: { value: 0 } };
  const web = pointsOf({ aStart: [start, 3], aA: [A, 3], aB: [B, 3], aOff: [off, 3], aS: [seed, 4] }, NW, wu, `
    attribute vec3 aStart, aA, aB, aOff; attribute vec4 aS; uniform float uForm, uGas, uTime, uDM, uGasVis, uPix, uIon; varying vec3 vC; varying float vA;
    void main(){
      float gas = aS.z;
      float t = mix(aS.x, 1. - fract(aS.x + uTime * .035 * (.6 + aS.y)), gas);    // 기체는 매듭 쪽으로 흐른다
      vec3 web = mix(aA, aB, t) + aOff * mix(1., .45 + .9 * t, gas) + .015 * sin(uTime * .5 + aS.y * 40. + aOff.yzx * 30.);
      float k = gas > .5 ? uGas : uForm; k = smoothstep(aS.w * .35, .65 + aS.w * .35, k);
      vec3 p = mix(aStart, web, k);
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = uPix * (gas > .5 ? 3. : 4.) * (.7 + aS.w) * 4.2 / max(.4, -mv.z);
      float edge = gas > .5 ? smoothstep(0., .12, t) * smoothstep(1., .85, t) + step(distance(aA, aB), .001) : 1.;
      vC = gas > .5 ? mix(vec3(.42, .72, 1.), vec3(.6, .5, 1.), uIon * .4) : vec3(.52, .3, 1.);
      vA = (gas > .5 ? uGasVis : uDM * .85) * min(1., edge) * (.35 + .65 * k) * smoothstep(.2, 1.4, -mv.z); }`, SOFT);
  group.add(web);

  // 공간을 채운 중성 수소 안개. 재이온화 때 가까운 별의 거품이 닿으면 푸른빛으로 바뀌며 투명해진다
  const starNodes = nodes.slice(0, 26);
  const delay = starNodes.map((_, i) => (i === 0 ? 0 : 0.08 + 0.3 * rnd()));
  const REACH = 2.9;
  const NM = low ? 1400 : 3600;
  const mp = new Float32Array(NM * 3), ms = new Float32Array(NM * 3);
  for (let i = 0; i < NM; i++) {
    const v = new THREE.Vector3((rnd() * 2 - 1) * 5.6, (rnd() * 2 - 1) * 3.4, (rnd() * 2 - 1) * 5);
    mp.set([v.x, v.y, v.z], i * 3);
    ms.set([rnd(), rnd(), Math.min(1, Math.min(...starNodes.map((n, k) => delay[k] + n.distanceTo(v) / REACH)))], i * 3);
  }
  const mu = { uTime: { value: 0 }, uPix: { value: 1 }, uVis: { value: 0 }, uIon: { value: 0 }, uTint: { value: new THREE.Color(0.4, 0.5, 0.75) } };
  const mist = pointsOf({ aP: [mp, 3], aM: [ms, 3] }, NM, mu, `
    attribute vec3 aP, aM; uniform float uTime, uPix, uVis, uIon; uniform vec3 uTint; varying vec3 vC; varying float vA;
    void main(){ vec3 p = aP + .12 * sin(uTime * .16 + aM.x * 40. + aP.yzx * 1.3);
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = min(uPix * (46. + 74. * aM.x) * 4. / max(.8, -mv.z), 260.);
      float ion = smoothstep(aM.z - .02, aM.z + .05, uIon), front = exp(-pow((uIon - aM.z) / .05, 2.)) * step(.001, uIon);
      vC = mix(uTint, vec3(.2, .36, .9), ion) + vec3(.4, .45, 1.) * front;
      vA = uVis * (.07 + .08 * aM.y) * (mix(1., .3, ion) + front * .5) * smoothstep(.6, 2.2, -mv.z); }`, SOFT);
  group.add(mist);

  // 첫 별들: 매듭마다 하나씩, 차례로 켜진다
  const sp = new Float32Array(starNodes.length * 3), sg = new Float32Array(starNodes.length * 3);
  starNodes.forEach((n, i) => { sp.set([n.x, n.y, n.z], i * 3); sg.set([i === 0 ? 0.02 : 0.3 + 0.62 * rnd(), rnd(), i === 0 ? 1.25 : 0.7 + 0.5 * rnd()], i * 3); });
  const su = { uOn: { value: 0 }, uTime: { value: 0 }, uPix: { value: 1 }, uVis: { value: 1 } };
  const starsP = pointsOf({ aP: [sp, 3], aG: [sg, 3] }, starNodes.length, su, `
    attribute vec3 aP, aG; uniform float uOn, uTime, uPix, uVis; varying float vA; varying float vF;
    void main(){ float on = smoothstep(aG.x, aG.x + .04, uOn), f = exp(-pow((uOn - aG.x - .03) / .035, 2.));
      vec4 mv = modelViewMatrix * vec4(aP, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = min(uPix * 210. * aG.z * (1. + 1.6 * f) * 4. / max(.8, -mv.z), 900.);
      vF = f; vA = on * uVis * (.92 + .08 * sin(uTime * 2. + aG.y * 30.)); }`, `
    varying float vA; varying float vF;
    void main(){ vec2 c = (gl_PointCoord - .5) * 2.; float d = length(c); if (d > 1.) discard;
      float core = smoothstep(.09, .03, d), halo = exp(-d * 7.) * 1.1 + exp(-d * 2.8) * .18 * (1. - d);
      float ray = (exp(-abs(c.x) * 60.) * exp(-abs(c.y) * 5.) + exp(-abs(c.y) * 60.) * exp(-abs(c.x) * 5.)) * .5 * (1. - d);
      vec3 col = mix(vec3(.5, .68, 1.), vec3(1.), core + vF * .5);
      gl_FragColor = vec4(col, clamp(core + halo + ray, 0., 1.) * vA); }`);
  starsP.renderOrder = 4;
  group.add(starsP);

  // 재이온화 거품: 별마다 부풀어 오르다 서로 겹친다
  const bubble = new THREE.InstancedBufferGeometry();
  const sphere = new THREE.SphereGeometry(1, low ? 28 : 72, low ? 18 : 46);
  bubble.index = sphere.index; bubble.setAttribute("position", sphere.attributes.position); bubble.setAttribute("normal", sphere.attributes.normal);
  bubble.setAttribute("aC", new THREE.InstancedBufferAttribute(sp, 3));
  bubble.setAttribute("aD", new THREE.InstancedBufferAttribute(new Float32Array(delay), 1));
  bubble.instanceCount = starNodes.length;
  const bu = { uIon: { value: 0 }, uTime: { value: 0 }, uVis: { value: 1 }, uB: { value: starNodes.map((n, i) => new THREE.Vector4(n.x, n.y, n.z, delay[i])) } };
  const bubbles = new THREE.Mesh(bubble, new THREE.ShaderMaterial({
    uniforms: bu, ...ADD, side: THREE.FrontSide,
    vertexShader: `attribute vec3 aC; attribute float aD; uniform float uIon; varying vec3 vN, vV, vP; varying float vR; ${NOISE_GLSL}
      void main(){ float r = max(0., uIon - aD) * ${REACH.toFixed(2)}; vR = r; r *= 1. + .1 * snoise(position * 1.7 + aC); vP = aC + position * r; vec4 mv = modelViewMatrix * vec4(vP, 1.);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uIon, uTime, uVis; uniform vec4 uB[${starNodes.length}]; varying vec3 vN, vV, vP; varying float vR; ${NOISE_GLSL}
      void main(){ if (vR < .02) discard; float f = 1. - abs(dot(normalize(vN), normalize(vV)));
        // 다른 거품에 잠긴 면은 사라진다: 거품들이 하나로 합쳐진다
        float open = 1.; for (int i = 0; i < ${starNodes.length}; i++) { float d = distance(vP, uB[i].xyz) - max(0., uIon - uB[i].w) * ${REACH.toFixed(2)}; open *= smoothstep(-.34, -.1, d); }
        float n = .7 + .3 * snoise(vP * 3. + uTime * .05);
        float a = (pow(f, 2.2) * .5 + .05) * n * open * uVis * (1. - .7 * smoothstep(.6, 1., uIon));
        gl_FragColor = vec4(mix(vec3(.35, .5, 1.), vec3(.72, .6, 1.), f), a); }`,
  }));
  bubbles.frustumCulled = false;
  group.add(bubbles);

  // 가까이서 본 구름: 반지름과 온도가 바뀐다. 붕괴할 때는 안쪽부터 떨어지며 돈다
  const NC = low ? 3500 : 11000;
  const cd = new Float32Array(NC * 3), cs = new Float32Array(NC * 3);
  for (let i = 0; i < NC; i++) { const v = dir(); cd.set([v.x, v.y, v.z], i * 3); cs.set([rnd(), rnd(), rnd()], i * 3); }
  const cu = { uTime: { value: 0 }, uPix: { value: 1 }, uVis: { value: 0 }, uR: { value: 1 }, uT: { value: 0 }, uFall: { value: 0 }, uBlow: { value: 0 }, uSpin: { value: 0 } };
  const cloud = pointsOf({ aD: [cd, 3], aS: [cs, 3] }, NC, cu, `
    attribute vec3 aD, aS; uniform float uTime, uPix, uVis, uR, uT, uFall, uBlow, uSpin; varying vec3 vC; varying float vA;
    ${NOISE_GLSL}
    void main(){
      float r0 = pow(aS.x, .62);
      vec3 n = aD * r0;
      float lump = snoise(n * 2.1 + 3.) * .5 + snoise(n * 4.7) * .25;
      float r = r0 * (1. + .34 * lump);
      float k = smoothstep(aS.x * .8, aS.x * .8 + .5, uFall * 1.3);               // 안쪽부터 무너진다
      r = mix(r, .06 + .46 * r0 * r0, k);
      r += uBlow * (.7 + 1.6 * aS.y);                                          // 별빛에 밀려난다
      vec3 p = aD * r * uR; p.y *= mix(.86, .5, k);
      float a = uSpin * (.25 + k * .22 / (.12 + r)); p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
      p += .02 * sin(uTime * .7 + aS.yzx * 40.) * (1. + 2.2 * uT);
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      float puff = step(.86, aS.z);
      gl_PointSize = min(uPix * mix(2.2 + 2. * aS.y, 60. + 60. * aS.y, puff) * uR * 4. / max(.8, -mv.z), 300.);
      float hot = clamp(uT + k * .75 * (1. - smoothstep(.05, .5, r)) , 0., 1.);
      vC = mix(vec3(.34, .56, 1.), vec3(1., .46, .2), smoothstep(.15, .85, hot + lump * .25));
      vC = mix(vC, vec3(1., .42, .16), k * (1. - smoothstep(.05, .34, r)));
      vA = uVis * mix(.62, .05, puff) * mix(1., .16, k) * (1. - .55 * min(1., uBlow)) * (.55 + .6 * max(0., lump + .3)); }`, SOFT);
  near.add(cloud);
  // 구름이 내보내는 적외선: 수소 분자가 열을 빛으로 바꿔 버린다
  const NL = 420;
  const ld = [], lp = [], le = [];
  for (let i = 0; i < NL; i++) { const v = dir(), ph = rnd(), s = 0.6 + rnd() * 0.8; for (const e of [0, 1]) { ld.push(v.x, v.y, v.z); lp.push(ph, s); le.push(e); } }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(ld, 3)); lg.setAttribute("aPh", new THREE.Float32BufferAttribute(lp, 2)); lg.setAttribute("aE", new THREE.Float32BufferAttribute(le, 1));
  lg.boundingSphere = BIG;
  const lu = { uTime: { value: 0 }, uVis: { value: 0 }, uR: { value: 1 }, uCol: { value: new THREE.Color(1, 0.38, 0.22) } };
  const rays = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
    uniforms: lu, ...ADD,
    vertexShader: `attribute vec2 aPh; attribute float aE; uniform float uTime, uR; varying float vA;
      void main(){ float f = fract(uTime * .16 * aPh.y + aPh.x); float r = uR * (.35 + f * 2.6) + aE * .16;
        vA = smoothstep(0., .15, f) * (1. - f) * mix(.1, 1., aE); gl_Position = projectionMatrix * modelViewMatrix * vec4(position * r, 1.); }`,
    fragmentShader: `uniform float uVis; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * uVis); }`,
  }));
  rays.frustumCulled = false;
  near.add(rays);
  // 붕괴하는 중심의 어두운 붉은 빛(아직 별이 아니다)
  const eu = { uA: { value: 0 }, uCol: { value: new THREE.Color(1, 0.4, 0.16) } };
  const ember = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: eu, ...ADD, vertexShader: `varying vec2 vU; void main(){ vU = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * length(modelViewMatrix[0].xyz); gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float uA; uniform vec3 uCol; varying vec2 vU; void main(){ float d = length(vU); gl_FragColor = vec4(mix(uCol, vec3(1., .85, .6), exp(-d * 9.)), (exp(-d * 5.) * 1.1) * uA * smoothstep(1., .7, d)); }`,
  }));
  near.add(ember);

  let spin = 0;
  return {
    group: root, nodes,
    // s: { dm, form, gas, gasVis, mist, tint, zoom, cloud, cloudR, temp, fall, blow, rays, ember, stars, starVis, ion }
    update(s, time, dt, pix) {
      const any = s.dm + s.gasVis + s.mist + s.cloud + s.starVis;
      root.visible = any > 0.01;
      if (!root.visible) return;
      group.scale.setScalar(s.zoom);
      group.rotation.y = time * 0.014;
      wu.uForm.value = s.form; wu.uGas.value = s.gas; wu.uTime.value = time; wu.uDM.value = s.dm; wu.uGasVis.value = s.gasVis; wu.uPix.value = pix * Math.sqrt(s.zoom); wu.uIon.value = s.ion;
      web.visible = s.dm + s.gasVis > 0.01;
      mu.uTime.value = time; mu.uPix.value = pix; mu.uVis.value = s.mist; mu.uIon.value = s.ion; mu.uTint.value.setRGB(...s.tint);
      mist.visible = s.mist > 0.01;
      su.uOn.value = s.stars; su.uTime.value = time; su.uPix.value = pix; su.uVis.value = s.starVis; starsP.visible = s.starVis > 0.01;
      bu.uIon.value = s.ion; bu.uTime.value = time; bu.uVis.value = s.starVis; bubbles.visible = s.ion > 0.001 && s.starVis > 0.01;
      near.visible = s.cloud > 0.005 || s.ember > 0.005;
      if (near.visible) {
        spin += dt * (0.12 + 0.5 * s.fall);
        cu.uTime.value = time; cu.uPix.value = pix; cu.uVis.value = s.cloud; cu.uR.value = s.cloudR; cu.uT.value = s.temp; cu.uFall.value = s.fall; cu.uBlow.value = s.blow; cu.uSpin.value = spin;
        lu.uTime.value = time; lu.uVis.value = s.rays * s.cloud; lu.uR.value = s.cloudR; rays.visible = lu.uVis.value > 0.01;
        eu.uA.value = s.ember; ember.visible = s.ember > 0.005; ember.scale.setScalar(0.5 + 0.9 * s.ember);
      }
    },
    dispose() { for (const o of [web, mist, starsP, cloud, rays, ember, bubbles]) { o.geometry.dispose(); o.material.dispose(); } sphere.dispose(); },
  };
}

// ── 첫 분자 ──
function label(text, color) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 96;
  const g = c.getContext("2d");
  if (g) { g.font = "600 52px 'IBM Plex Sans KR', sans-serif"; g.textAlign = "center"; g.fillStyle = color; g.fillText(text, 128, 62); }
  const t = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
  s.scale.set(0.56, 0.21, 1); s.renderOrder = 12;
  return s;
}
export function createMolecules() {
  const group = new THREE.Group();
  const { rnd, gauss } = rng(2718);
  const H = [1, 0.6, 0.38], HE = [1, 0.84, 0.42], CLOUD = [0.42, 0.72, 1];
  // 원자: 원자핵(밝은 알) + 전자구름. ion이면 전자가 없는 양성자
  const atoms = [], pairs = [];
  const add = (el, home, ion = false) => (atoms.push({ el, home, ion, f: [0.2 + rnd() * 0.3, 0.2 + rnd() * 0.3, 0.2 + rnd() * 0.3], ph: [rnd() * 6, rnd() * 6, rnd() * 6] }), atoms.length - 1);
  const pair = (a, b, at, t, hero, kind) => pairs.push({ a, b, at, t, hero, kind, ax: rnd() * 6, sp: 0.5 + rnd() * 0.5 });
  const spot = () => new THREE.Vector3((rnd() * 2 - 1) * 2.7, (rnd() * 2 - 1) * 1.45 + 0.2, -0.4 - rnd() * 3);
  const around = (c, d) => c.clone().add(new THREE.Vector3(gauss(), gauss(), gauss() * 0.5).setLength(d));
  const heroA = new THREE.Vector3(-0.72, 0.3, 0.9), heroB = new THREE.Vector3(0.78, 0.3, 0.9);
  pair(add("He", heroA.clone().add(new THREE.Vector3(-0.62, 0.22, 0))), add("H", heroA.clone().add(new THREE.Vector3(0.7, -0.3, 0)), true), heroA, 0.26, true, "HeH");
  for (let i = 0; i < 4; i++) { const c = spot(); pair(add("He", around(c, 0.5)), add("H", around(c, 0.6), true), c, 0.18 + 0.07 * i, false, "HeH"); }
  pair(add("H", heroB.clone().add(new THREE.Vector3(-0.6, -0.28, 0))), add("H", heroB.clone().add(new THREE.Vector3(0.66, 0.26, 0))), heroB, 0.68, true, "H2");
  for (let i = 0; i < 9; i++) { const c = spot(); pair(add("H", around(c, 0.5)), add("H", around(c, 0.55)), c, 0.56 + 0.04 * i, false, "H2"); }
  for (let i = 0; i < 46; i++) add(rnd() < 0.1 ? "He" : "H", spot());
  const N = atoms.length, NF = pairs.length;
  const T = N + NF * 2; // 원자 + 결합 전자구름 + 번쩍임
  const pos = new Float32Array(T * 3), col = new Float32Array(T * 3), par = new Float32Array(T * 3); // 크기, 알파, 종류(0 원자 1 구름 2 고리)
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aC", new THREE.BufferAttribute(col, 3)); g.setAttribute("aP", new THREE.BufferAttribute(par, 3));
  g.boundingSphere = BIG;
  const u = { uPix: { value: 1 }, uVis: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, ...ADD,
    vertexShader: `attribute vec3 aC, aP; uniform float uPix, uVis; varying vec3 vC; varying float vA, vK;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = aP.x * uPix * 950. / -mv.z; vC = aC; vA = aP.y * uVis; vK = aP.z; }`,
    fragmentShader: `varying vec3 vC; varying float vA, vK;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard;
        vec3 cl = vec3(${CLOUD.join(",")});
        if (vK > 1.5) { float r = exp(-pow((d - .8) / .1, 2.)); gl_FragColor = vec4(vC, r * vA * smoothstep(1., .92, d)); return; }
        float cloud = (.16 * (1. - d) + .30 * exp(-pow((d - .72) / .2, 2.))) * smoothstep(1., .86, d);
        if (vK > .5) { gl_FragColor = vec4(cl, (.30 * (1. - d * d)) * vA); return; }
        float core = smoothstep(.2, .12, d) + exp(-d * 9.) * .5;
        gl_FragColor = vec4(mix(cl, vC, clamp(core * 1.6, 0., 1.)), min(1., core + cloud) * vA); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  const la = label("HeH⁺", "#ffe2a8"), lb = label("H₂", "#cfe4ff");
  group.add(pts, la, lb);
  const at = new THREE.Vector3(), w = new THREE.Vector3();
  const wander = (o, t, out) => out.set(o.home.x + Math.sin(t * o.f[0] + o.ph[0]) * 0.16, o.home.y + Math.sin(t * o.f[1] + o.ph[1]) * 0.12, o.home.z + Math.sin(t * o.f[2] + o.ph[2]) * 0.12);
  const put = (i, p, c, s, a, k) => { pos.set([p.x, p.y, p.z], i * 3); col.set(c, i * 3); par.set([s, a, k], i * 3); };
  let vis = 0;
  return {
    group,
    update(active, p, time, dt, pix, snap) {
      vis += ((active ? 1 : 0) - vis) * (snap ? 1 : 1 - Math.exp(-dt * 2.2));
      group.visible = vis > 0.004;
      if (!group.visible) return;
      if (!active) p = 1;
      u.uPix.value = pix; u.uVis.value = vis;
      for (let i = 0; i < N; i++) {
        const o = atoms[i];
        put(i, wander(o, time, w), o.el === "He" ? HE : H, o.ion ? 0.075 : o.el === "He" ? 0.2 : 0.23, o.ion ? 1 : 0.62, 0);
      }
      pairs.forEach((q, k) => {
        const A = atoms[q.a], B = atoms[q.b];
        const come = smooth(q.t - 0.2, q.t, p), age = p - q.t;
        const len = (q.kind === "HeH" ? 0.075 : 0.08) * (q.hero ? 1.5 : 1) * (1 + 0.12 * Math.sin(time * 9 + k) * Math.exp(-Math.max(0, age) * 14));
        const an = q.ax + time * q.sp;
        const dx = Math.cos(an) * len, dy = Math.sin(an) * len * 0.8;
        const big = q.hero ? 1.55 : 1, bright = q.hero ? 1 : 0.75;
        wander(A, time, w).lerp(at.copy(q.at).add({ x: dx, y: dy, z: 0 }), come);
        put(q.a, w, A.el === "He" ? HE : H, 0.21 * big, bright, 0);
        wander(B, time, w).lerp(at.copy(q.at).add({ x: -dx, y: -dy, z: 0 }), come);
        const cloaked = B.ion ? smooth(0, 0.03, age) : 1; // 양성자는 헬륨의 전자구름을 나눠 가진다
        put(q.b, w, H, (B.ion ? 0.08 + 0.12 * cloaked : 0.21) * big, bright, 0);
        put(N + k, q.at, CLOUD, 0.42 * big, 0.9 * smooth(0, 0.03, age), 1);
        // 결합하며 남는 에너지를 빛으로 내보낸다
        const f = age > 0 ? Math.exp(-age * 16) : 0;
        put(N + NF + k, q.at, [1, 0.92, 0.7], (0.3 + 1.5 * (1 - f)) * big, f * 0.9, 2);
      });
      g.attributes.position.needsUpdate = g.attributes.aC.needsUpdate = g.attributes.aP.needsUpdate = true;
      la.position.copy(heroA).add({ x: 0, y: 0.46, z: 0 }); lb.position.copy(heroB).add({ x: 0, y: 0.46, z: 0 });
      la.material.opacity = vis * smooth(0.27, 0.32, p); lb.material.opacity = vis * smooth(0.69, 0.74, p);
    },
    dispose() { g.dispose(); m.dispose(); for (const s of [la, lb]) { s.material.map.dispose(); s.material.dispose(); } },
  };
}

// ── 별이 태어날 분자운으로 다가가기 ──
// 끝 모습은 이어지는 별 장면의 분자운(genesisScene, 반지름 7을 거리 29.4에서 봄)과 같은 크기라 이어 보인다
const CLOUD_R = 7, END_SCALE = 4.295 / 29.4;
export function createBirthplace() {
  const group = new THREE.Group();
  const nursery = createNursery();
  const mist = createCloudMist();
  group.add(mist.points, nursery.points);
  const { rnd, gauss } = rng(8080);
  // 둘레의 다른 성운과 이미 태어난 별들
  const TINT = [["#7d4a86", "#c2564e"], ["#3f5f9e", "#8a4f9c"], ["#a8503f", "#d98a4a"], ["#4a6fae", "#4f8f9e"], ["#8a4a6a", "#b86a50"]];
  const far = TINT.map(([a, b], i) => {
    const m = createCloudMist({ seed: 300 + i * 77, count: 240, colors: [a, b] });
    const an = (i / TINT.length) * Math.PI * 2 + 0.5;
    m.points.position.set(Math.cos(an) * (17 + 6 * rnd()), (rnd() - 0.4) * 9, Math.sin(an) * (13 + 6 * rnd()) - 6);
    m.points.scale.set(1 + rnd() * 0.7, 0.7 + rnd() * 0.4, 1);
    group.add(m.points);
    return m;
  });
  const NS = 70, sp = new Float32Array(NS * 3), sa = new Float32Array(NS * 4);
  for (let i = 0; i < NS; i++) {
    const v = new THREE.Vector3(gauss() * 24, gauss() * 13, gauss() * 20 - 8);
    if (v.length() < 11) v.setLength(11 + rnd() * 6);
    const hot = rnd() < 0.6;
    sp.set([v.x, v.y, v.z], i * 3); sa.set([hot ? 0.65 : 1, hot ? 0.8 : 0.72, hot ? 1 : 0.45, 0.4 + rnd() ** 3 * 1.6], i * 4);
  }
  const su = { uPix: { value: 1 }, uVis: { value: 0 }, uTime: { value: 0 } };
  const stars = pointsOf({ aP: [sp, 3], aS: [sa, 4] }, NS, su, `attribute vec3 aP; attribute vec4 aS; uniform float uPix, uVis, uTime; varying vec3 vC; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(aP, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(uPix * 34. * aS.w * 4. / max(.6, -mv.z), 150.);
      vC = aS.rgb; vA = uVis * smoothstep(.3, 1.4, -mv.z) * (.85 + .15 * sin(uTime * 1.7 + aP.x * 5.)); }`,
    `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard;
      gl_FragColor = vec4(mix(vC, vec3(1.), smoothstep(.12, .03, d)), (smoothstep(.12, .04, d) + exp(-d * 6.) * .7 * (1. - d)) * vA); }`);
  group.add(stars);
  const nu = nursery.uniforms;
  nu.cloudRadius.value = CLOUD_R; nu.inner.value = 0.62; nu.outer.value = 3.4; nu.collapse.value = 0;
  let vis = 0;
  return {
    group,
    update(active, p, time, dt, pix, height, snap) {
      vis += ((active ? 1 : 0) - vis) * (snap ? 1 : 1 - Math.exp(-dt * 2));
      group.visible = vis > 0.004;
      if (!group.visible) return;
      const z = active ? smooth(0.08, 0.96, p) : 1;
      const k = 0.3 * (1 / 0.3) ** z; // 지수로 다가간다(일정한 빠르기로 커 보이게)
      const s = END_SCALE * k;
      group.scale.setScalar(s);
      group.rotation.y = (1 - z) * 0.5;
      const px = pix * height / 700;
      nu.time.value = time; nu.fade.value = vis; nu.pixel.value = px; nu.scale.value = s;
      mist.update({ time, pixel: px, scale: s, collapse: 0, fade: vis, radius: CLOUD_R });
      for (const m of far) m.update({ time, pixel: px, scale: s, collapse: 0, fade: vis * 0.8, radius: CLOUD_R });
      su.uPix.value = pix; su.uVis.value = vis; su.uTime.value = time;
    },
    dispose() { nursery.dispose(); mist.dispose(); far.forEach(m => m.dispose()); stars.geometry.dispose(); stars.material.dispose(); },
  };
}
