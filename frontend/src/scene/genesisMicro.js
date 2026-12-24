import * as THREE from "three";
import { isSuperLowQuality } from "../data/preferences";

// '우주의 시작' 미시 세계 장면. 같은 입자들이 장면 모드에 따라 조립된다:
//   quarkSoup     색 쿼크(빨·초·파)와 반쿼크가 뒤엉켜 날고, 가까운 것끼리 글루온 선이 번쩍인다
//   annihilation  쿼크와 반쿼크가 짝지어 만나 빛으로 사라지고, 남은 쿼크만 남는다
//   hadron        쿼크가 셋씩 묶여 양성자(주황 빛무리)·중성자(파랑 빛무리)가 된다
//   neutronFreeze 양성자와 중성자가 서로 바뀌다가 멈추고, 중성자가 양성자 7개에 1개꼴로 남는다
//   nuclei        중성자가 양성자와 붙어 중수소, 중수소 둘이 붙어 헬륨이 된다(번쩍)
//   nucleoEnd     수소 원자핵(양성자, 주황)과 헬륨 원자핵(금빛 테두리)이 3 : 1(질량)로 남는다
//   plasmaFog     자유 전자 사이에서 빛(짧은 선)이 이리저리 튕기며 갇힌다
//   recombine     전자가 원자핵에 붙잡혀 원자가 되고, 빛이 곧게 빠져나간다
// 위치는 비트 진행 p와 시간으로 계산하고, 모드가 바뀔 때만 부드럽게 따라간다.
export const MICRO_MODES = new Set(["quarkSoup", "annihilation", "hadron", "neutronFreeze", "nuclei", "nucleoEnd", "plasmaFog", "recombine"]);

const NH = 48; // 양성자+중성자. 마지막에 헬륨 3개(12개) : 수소 36개 → 헬륨 질량 25%
const NQ = NH * 3;
const NA = 36; // 반쿼크와 그 짝이 될 남는 쿼크
const NE = 42; // 전자: 수소 36 + 헬륨 3×2
const NF = 48; // 번쩍임
const I_Q = 0, I_A = NQ, I_X = NQ + NA, I_H = NQ + 2 * NA, I_E = I_H + NH, I_F = I_E + NE, NP = I_F + NF;
const NPH = 70; // 빛알
const NG = 360; // 글루온 선
const R = 1.35;

const COLOR = [[1, 0.32, 0.3], [0.3, 1, 0.45], [0.35, 0.55, 1]];
const ANTI = [[0.3, 0.95, 1], [1, 0.4, 1], [1, 0.95, 0.35]];
const PROTON = [1, 0.55, 0.32];
const NEUTRON = [0.42, 0.62, 1];
const HEL = [1, 0.8, 0.42];
const ELECTRON = [0.55, 0.95, 1];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const vertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPix, uVis, uFog;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPix * 950.0 / -mv.z;
    vColor = aColor;
    vAlpha = aAlpha * uVis * exp(-uFog * max(0.0, -mv.z - 3.0)); // 안개: 멀수록 묻힌다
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

export function createMicro() {
  const group = new THREE.Group();
  let seed = 4141;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const rv = () => new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);

  // 양성자·중성자의 자리: 서로 너무 붙지 않게
  const homes = [];
  while (homes.length < NH) {
    const v = rv().multiplyScalar(R * 0.92);
    if (v.length() > R * 0.92) continue;
    if (homes.every(h => h.distanceTo(v) > 0.3) || homes.length > 0 && rnd() < 0.002) homes.push(v);
  }
  // 하드론마다 쿼크 셋이 도는 면
  const axes = homes.map(() => rv().normalize());
  const spins = homes.map(() => 0.8 + rnd() * 1.4);
  const basis = axes.map(a => {
    const u = new THREE.Vector3(1, 0, 0).cross(a);
    if (u.lengthSq() < 0.01) u.set(0, 1, 0).cross(a);
    u.normalize();
    return [u, a.clone().cross(u).normalize()];
  });
  // 자유롭게 나는 입자(쿼크·반쿼크·전자)의 리사주 궤도
  const liss = Array.from({ length: NP }, () => ({
    f: [0.5 + rnd() * 1.3, 0.5 + rnd() * 1.3, 0.5 + rnd() * 1.3],
    ph: [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28],
  }));
  const free = (i, t, r, speed) => {
    const l = liss[i];
    // 공 모양 안을 고르게: 반지름은 세제곱근, 방향은 두 각도로
    const tri = x => Math.asin(Math.sin(x)) / Math.PI + 0.5; // 0–1을 고르게 오가는 삼각파
    const rr = r * Math.cbrt(0.04 + 0.96 * tri(l.f[0] * t * speed * 0.6 + l.ph[0]));
    const th = l.f[1] * t * speed * 0.5 + l.ph[1];
    const z = 2 * tri(l.f[2] * t * speed * 0.4 + l.ph[2]) - 1;
    const q = Math.sqrt(1 - z * z);
    return [Math.cos(th) * q * rr, z * rr, Math.sin(th) * q * rr];
  };

  // 처음엔 반반, 얼어붙은 뒤 중성자 6개만 남는다. 남은 중성자는 가까운 양성자와 중수소, 중수소 둘이 헬륨
  const startN = homes.map((_, h) => h % 2 === 1);
  const used = new Set();
  const keepN = [];
  for (let h = 1; keepN.length < 6; h += 8) { keepN.push(h); used.add(h); }
  const partner = {};
  for (const n of keepN) {
    let best = -1, d = Infinity;
    homes.forEach((p, h) => { if (!used.has(h) && !keepN.includes(h)) { const k = p.distanceTo(homes[n]); if (k < d) { d = k; best = h; } } });
    partner[n] = best; used.add(best);
  }
  const deut = keepN.map(n => ({ n, p: partner[n], at: homes[n].clone().add(homes[partner[n]]).multiplyScalar(0.5) }));
  const heli = [];
  const left = [...deut];
  while (left.length) {
    const a = left.shift();
    let bi = 0, d = Infinity;
    left.forEach((b, i) => { const k = a.at.distanceTo(b.at); if (k < d) { d = k; bi = i; } });
    const b = left.splice(bi, 1)[0];
    heli.push({ parts: [a.p, a.n, b.p, b.n], at: a.at.clone().add(b.at).multiplyScalar(0.5) });
  }
  const finalN = h => keepN.includes(h);
  const flipAt = homes.map((_, h) => (startN[h] && !finalN(h) ? 0.38 + rnd() * 0.5 : -1));
  const oscPh = homes.map(() => rnd() * 10);
  // 헬륨 안 네 핵자의 자리(정사면체)와 중수소 안 두 핵자의 자리
  const TET = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(v => new THREE.Vector3(...v).normalize().multiplyScalar(0.085));
  const heOf = {}, heSlot = {}, dOf = {};
  heli.forEach((he, k) => he.parts.forEach((h, j) => { heOf[h] = k; heSlot[h] = j; }));
  deut.forEach((d, k) => { dOf[d.n] = { k, s: 1 }; dOf[d.p] = { k, s: -1 }; });
  const hydrogen = homes.map((_, h) => h).filter(h => heOf[h] === undefined);
  // 전자의 짝: 수소마다 하나, 헬륨마다 둘
  const eHome = [...hydrogen.map(h => ({ h })), ...heli.flatMap((_, k) => [{ he: k, ph: 0 }, { he: k, ph: Math.PI }])];
  const eCapture = eHome.map((_, j) => 0.08 + 0.6 * ((j * 7) % NE) / NE);
  const annAt = Array.from({ length: NA }, (_, k) => 0.08 + 0.78 * ((k * 11) % NA) / NA);

  // 점(쿼크·핵자·전자·번쩍임) 버퍼
  const pos = new Float32Array(NP * 3), col = new Float32Array(NP * 3), size = new Float32Array(NP), alpha = new Float32Array(NP);
  const goal = { pos: new Float32Array(NP * 3), col: new Float32Array(NP * 3), size: new Float32Array(NP), alpha: new Float32Array(NP) };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const uniforms = { uPix: { value: 1 }, uVis: { value: 0 }, uFog: { value: 0 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  group.add(points);

  // 선(글루온·빛알): 덧셈 혼합이라 어두운 색 = 안 보임
  const NL = NG + NPH;
  const lpos = new Float32Array(NL * 6), lcol = new Float32Array(NL * 6);
  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute("position", new THREE.BufferAttribute(lpos, 3));
  lgeo.setAttribute("color", new THREE.BufferAttribute(lcol, 3));
  lgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  // 캔버스가 투명이라 알파도 밝기만큼만 쓴다(검은 선이 비쳐 보이지 않게)
  const lineMat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec3 color; varying vec3 vC; void main() { vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vC; void main() { float a = max(vC.r, max(vC.g, vC.b)); gl_FragColor = vec4(vC, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(lgeo, lineMat);
  group.add(lines);

  // 뜨거운 바다: 화면을 가득 채워 빠르게 엇갈려 나는 빛과 가벼운 입자들(이름 없는 배경)
  const NB = isSuperLowQuality() ? 900 : 2600;
  const seaP = new Float32Array(NB * 3), seaD = new Float32Array(NB * 4), seaC = new Float32Array(NB * 3);
  for (let i = 0; i < NB; i++) {
    seaP.set([(rnd() * 2 - 1) * 4.4, (rnd() * 2 - 1) * 2.8, (rnd() * 2 - 1) * 3.6], i * 3);
    const d = rv().normalize(); seaD.set([d.x, d.y, d.z, 0.4 + rnd()], i * 4);
    const w = rnd(); seaC.set(w < 0.6 ? [1, 0.86, 0.62] : w < 0.75 ? [1, 0.45, 0.4] : w < 0.88 ? [0.5, 1, 0.6] : [0.5, 0.65, 1], i * 3);
  }
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute("position", new THREE.BufferAttribute(seaP, 3));
  seaGeo.setAttribute("aD", new THREE.BufferAttribute(seaD, 4));
  seaGeo.setAttribute("aColor", new THREE.BufferAttribute(seaC, 3));
  const seaU = { uTime: { value: 0 }, uVis: { value: 0 }, uPix: { value: 1 } };
  const sea = new THREE.Points(seaGeo, new THREE.ShaderMaterial({
    uniforms: seaU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aD; attribute vec3 aColor; uniform float uTime, uVis, uPix; varying vec3 vC; varying float vA;
      void main(){ vec3 b = vec3(8.8, 5.6, 7.2); vec3 p = mod(position + aD.xyz * uTime * aD.w + b * .5, b) - b * .5;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPix * (4. + 7. * aD.w * aD.w) * 4. / max(.5, -mv.z);
        vC = aColor; vA = uVis * (.35 + .4 * aD.w) * smoothstep(.3, 1.4, -mv.z); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(vC, a * a * vA); }`,
  }));
  sea.frustumCulled = false;
  group.add(sea);
  let seaTime = 0;

  // 빛알: 직접 움직이는 상태
  const ph = Array.from({ length: NPH }, () => ({ p: rv().multiplyScalar(R), d: rv().normalize(), next: rnd() * 0.4 }));
  const resetPhotons = () => { for (const o of ph) { o.p = rv().multiplyScalar(R); o.d = rv().normalize(); o.next = rnd() * 0.4; } };

  let vis = 0;
  let lastMode = null;
  let photonVis = 0;
  let seaVis = 0;

  const set = (i, p, c, s, a) => {
    goal.pos[i * 3] = p[0]; goal.pos[i * 3 + 1] = p[1]; goal.pos[i * 3 + 2] = p[2];
    goal.col[i * 3] = c[0]; goal.col[i * 3 + 1] = c[1]; goal.col[i * 3 + 2] = c[2];
    goal.size[i] = s; goal.alpha[i] = a;
  };
  const drift = (h, t) => [Math.sin(t * 0.4 + h) * 0.025, Math.cos(t * 0.33 + h * 1.7) * 0.025, Math.sin(t * 0.29 + h * 2.3) * 0.025];

  // 핵자 중심: 모드와 p에 따라 제자리 → 중수소 → 헬륨
  function nucleonCenter(h, mode, p, t) {
    const dr = drift(h, t);
    const home = homes[h];
    let c = [home.x, home.y, home.z];
    const fuse = mode === "nuclei" ? p : ["nucleoEnd", "plasmaFog", "recombine"].includes(mode) ? 1 : 0;
    if (fuse > 0 && dOf[h]) {
      const d = deut[dOf[h].k];
      const off = new THREE.Vector3(...[0.075, 0, 0]).multiplyScalar(dOf[h].s);
      const dPos = d.at.clone().add(off);
      const he = heli[heOf[h]];
      const hePos = he.at.clone().add(TET[heSlot[h]]);
      const a = smooth(0.08, 0.4, fuse), b = smooth(0.5, 0.85, fuse);
      const v = home.clone().lerp(dPos, a).lerp(hePos, b);
      c = [v.x, v.y, v.z];
    }
    return [c[0] + dr[0], c[1] + dr[1], c[2] + dr[2]];
  }
  function isNeutron(h, mode, p, t) {
    if (mode === "quarkSoup" || mode === "annihilation" || mode === "hadron") return startN[h];
    if (mode === "neutronFreeze") {
      if (p < 0.35) return ((Math.floor(t * 1.3 + oscPh[h]) % 2) === 0) ? startN[h] : !startN[h];
      if (finalN(h)) return true;
      return startN[h] && p < flipAt[h];
    }
    return finalN(h);
  }

  function compute(mode, p, t) {
    const soupish = mode === "quarkSoup" || mode === "annihilation";
    const bindT = h => (mode === "hadron" ? smooth(0.05 + (h % 8) * 0.07, 0.35 + (h % 8) * 0.07, p) : soupish ? 0 : 1);
    const nucleonStage = ["nuclei", "nucleoEnd", "plasmaFog", "recombine"].includes(mode);
    const late = ["nucleoEnd", "plasmaFog", "recombine"].includes(mode);
    const elemT = mode === "nucleoEnd" ? smooth(0.1, 0.6, p) : (mode === "plasmaFog" || mode === "recombine") ? 1 : 0;
    let flash = 0;
    const addFlash = (at, a, c = [1, 0.95, 0.85], s = 0.5) => { if (flash < NF && a > 0.01) set(I_F + flash++, at, c, s, a); };

    // 핵자와 그 속 쿼크
    for (let h = 0; h < NH; h++) {
      const c = nucleonCenter(h, mode, p, t);
      const n = isNeutron(h, mode, p, t);
      const b = bindT(h);
      let hc = n ? NEUTRON : PROTON;
      // 수소는 양성자 하나(주황 그대로), 헬륨은 양성자 둘 + 중성자 둘. 헬륨 둘레에는 금빛 테두리를 두른다
      if (elemT > 0 && heOf[h] !== undefined) hc = mix3(hc, HEL, elemT * 0.35);
      const haloA = soupish ? 0 : nucleonStage ? 0.85 : b * 0.6;
      set(I_H + h, c, hc, nucleonStage ? 0.24 : 0.34, haloA);
      // 바뀌는 순간 약한 힘의 작은 번쩍임
      if (mode === "neutronFreeze" && flipAt[h] > 0) addFlash(c, Math.exp(-Math.abs(p - flipAt[h]) * 60) * 0.6, [0.8, 0.9, 1], 0.3);
      const [u, v] = basis[h];
      const ang = t * spins[h];
      const rad = nucleonStage ? 0.045 : 0.075;
      for (let j = 0; j < 3; j++) {
        const i = I_Q + h * 3 + j;
        const a = ang + (j * Math.PI * 2) / 3;
        const bound = [c[0] + (u.x * Math.cos(a) + v.x * Math.sin(a)) * rad, c[1] + (u.y * Math.cos(a) + v.y * Math.sin(a)) * rad, c[2] + (u.z * Math.cos(a) + v.z * Math.sin(a)) * rad];
        const f = free(i, t, R, 1.6);
        const q = [f[0] + (bound[0] - f[0]) * b, f[1] + (bound[1] - f[1]) * b, f[2] + (bound[2] - f[2]) * b];
        // 색 전하: 묶인 쿼크끼리 글루온을 주고받으며 색이 돈다(셋이 늘 빨·초·파 하나씩)
        const ci = (j + Math.floor(t * 2.2 + h * 0.37)) % 3;
        const qa = late ? 0.18 : nucleonStage ? 0.45 : 1;
        set(i, q, COLOR[ci], nucleonStage ? 0.06 : 0.095, qa);
      }
    }
    // 반쿼크와 그 짝
    for (let k = 0; k < NA; k++) {
      const ia = I_A + k, ix = I_X + k;
      const fa = free(ia, t, R, 1.6), fx = free(ix, t, R, 1.6);
      let aa = mode === "quarkSoup" ? 1 : 0;
      if (mode === "annihilation") {
        const tk = annAt[k];
        const meet = smooth(tk - 0.1, tk, p);
        const mid = [(fa[0] + fx[0]) / 2, (fa[1] + fx[1]) / 2, (fa[2] + fx[2]) / 2];
        for (let m = 0; m < 3; m++) { fa[m] += (mid[m] - fa[m]) * meet; fx[m] += (mid[m] - fx[m]) * meet; }
        aa = p < tk ? 1 : 0;
        addFlash(mid, p >= tk ? Math.exp(-(p - tk) * 28) : 0, [1, 0.96, 0.85], 0.5);
      }
      set(ia, fa, ANTI[k % 3], 0.095, aa * 0.9);
      set(ix, fx, COLOR[(k + 1) % 3], 0.095, aa);
    }
    if (elemT > 0) for (const he of heli) addFlash([he.at.x, he.at.y, he.at.z], 0.5 * elemT, HEL, 0.62);
    // 원자핵이 만들어지는 번쩍임
    if (mode === "nuclei") {
      for (const d of deut) addFlash([d.at.x, d.at.y, d.at.z], Math.exp(-Math.abs(p - 0.4) * 30) * 0.8);
      for (const he of heli) addFlash([he.at.x, he.at.y, he.at.z], Math.exp(-Math.abs(p - 0.85) * 30), [1, 0.9, 0.6], 0.75);
    }
    // 전자
    const electrons = mode === "plasmaFog" || mode === "recombine";
    for (let j = 0; j < NE; j++) {
      const i = I_E + j;
      const f = free(i, t, R * 1.05, 2.6);
      let q = f;
      if (mode === "recombine") {
        const home = eHome[j];
        const c = home.h !== undefined ? nucleonCenter(home.h, mode, 1, t) : [heli[home.he].at.x, heli[home.he].at.y, heli[home.he].at.z];
        const a = t * 3.2 + j + (home.ph ?? 0);
        const orbit = [c[0] + Math.cos(a) * 0.16, c[1] + Math.sin(a) * 0.16 * 0.6, c[2] + Math.sin(a) * 0.16 * 0.8];
        const k = smooth(eCapture[j] - 0.08, eCapture[j], p);
        q = [f[0] + (orbit[0] - f[0]) * k, f[1] + (orbit[1] - f[1]) * k, f[2] + (orbit[2] - f[2]) * k];
      }
      set(i, q, ELECTRON, 0.06, electrons ? 1 : 0);
    }
    for (let i = flash; i < NF; i++) set(I_F + i, [0, 0, 0], [0, 0, 0], 0.01, 0);
  }

  function writeLines(mode, p, t, dt) {
    let n = 0;
    const seg = (a, b, c) => {
      if (n >= NL) return;
      lpos.set(a, n * 6); lpos.set(b, n * 6 + 3);
      lcol.set(c, n * 6); lcol.set(c, n * 6 + 3);
      n++;
    };
    const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    // 글루온: 수프에서는 가까운 쿼크끼리, 묶인 뒤에는 하드론 안 세 쿼크끼리
    const soupish = mode === "quarkSoup" || mode === "annihilation";
    if (soupish) {
      const live = [];
      for (let i = 0; i < I_H; i++) if (alpha[i] > 0.2) live.push(i);
      for (let a = 0; a < live.length && n < NG; a++) {
        const i = live[a], pi = P(i);
        for (let b = a + 1; b < live.length; b++) {
          const j = live[b], pj = P(j);
          const d = Math.hypot(pi[0] - pj[0], pi[1] - pj[1], pi[2] - pj[2]);
          if (d > 0.3) continue;
          const fl = 0.35 + 0.65 * Math.max(0, Math.sin(t * 7 + i * 1.7 + j * 0.9));
          const w = (1 - d / 0.3) * 0.7 * fl * vis;
          seg(pi, pj, [w, w * 0.95, w]);
          if (n >= NG) break;
        }
      }
    } else {
      const late = ["nucleoEnd", "plasmaFog", "recombine"].includes(mode);
      for (let h = 0; h < NH && n < NG; h++) {
        const b = Math.min(alpha[I_Q + h * 3], 1);
        const w = b * (late ? 0.12 : 0.42) * (0.75 + 0.25 * Math.sin(t * 6 + h)) * vis;
        for (let j = 0; j < 3; j++) seg(P(I_Q + h * 3 + j), P(I_Q + h * 3 + ((j + 1) % 3)), [w, w, w]);
      }
    }
    while (n < NG) seg([0, 0, 0], [0, 0, 0], [0, 0, 0]);
    // 빛알: 안개 속에서는 자유 전자에 튕기고, 원자가 되면 곧게 빠져나간다
    const captured = mode === "recombine" ? smooth(0.1, 0.7, p) : 0;
    for (const o of ph) {
      o.p.addScaledVector(o.d, 1.1 * dt);
      o.next -= dt;
      const trapped = 1 - captured;
      if (o.next <= 0) {
        o.next = 0.12 + rnd() * 0.35;
        if (rnd() < trapped) o.d = rv().normalize();
      }
      if (o.p.length() > R * 1.15 && trapped > 0.45) { o.p.setLength(R * 1.1); o.d = o.p.clone().negate().add(rv().multiplyScalar(0.8)).normalize(); }
      const out = smooth(R * 1.2, R * 2.6, o.p.length());
      const w = photonVis * (1 - out) * 0.9 * vis;
      seg([o.p.x, o.p.y, o.p.z], [o.p.x - o.d.x * 0.14, o.p.y - o.d.y * 0.14, o.p.z - o.d.z * 0.14], [w, w * 0.88, w * 0.62]);
    }
    lgeo.attributes.position.needsUpdate = true;
    lgeo.attributes.color.needsUpdate = true;
  }

  return {
    group,
    // active: 미시 장면을 보일지. 아니면 서서히 사라진다
    update({ mode, p = 0, active }, time, dt, pixelRatio) {
      p = Math.min(1, Math.max(0, p));
      vis += ((active ? 1 : 0) - vis) * (1 - Math.exp(-dt * 2.2));
      group.visible = vis > 0.003;
      uniforms.uVis.value = vis;
      uniforms.uPix.value = pixelRatio;
      // 다가가는 느낌: 나타날 때 커지고, 사라질 때 작아진다
      group.scale.setScalar(0.35 + 0.65 * vis);
      if (!group.visible) { lastMode = null; return; }
      const m = active ? mode : lastMode ?? "recombine";
      if (m === "plasmaFog" && lastMode !== "plasmaFog" && lastMode !== "recombine") resetPhotons();
      compute(m, p, time);
      const snap = lastMode === null;
      const k = snap ? 1 : 1 - Math.exp(-dt * 7);
      for (let i = 0; i < NP * 3; i++) { pos[i] += (goal.pos[i] - pos[i]) * k; col[i] += (goal.col[i] - col[i]) * k; }
      for (let i = 0; i < NP; i++) { size[i] += (goal.size[i] - size[i]) * k; alpha[i] += (goal.alpha[i] - alpha[i]) * k; }
      // 번쩍임은 바로
      for (let i = I_F; i < NP; i++) { alpha[i] = goal.alpha[i]; size[i] = goal.size[i]; for (let c = 0; c < 3; c++) { pos[i * 3 + c] = goal.pos[i * 3 + c]; col[i * 3 + c] = goal.col[i * 3 + c]; } }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aColor.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
      const wantPh = m === "plasmaFog" ? 1 : m === "recombine" ? 1 : 0;
      const wantSea = { quarkSoup: 1, annihilation: 0.95 - 0.5 * p, hadron: 0.36, neutronFreeze: 0.24, nuclei: 0.16, nucleoEnd: 0.08, plasmaFog: 0.5, recombine: 0.5 * (1 - smooth(0.1, 0.7, p)) }[m] ?? 0;
      const wantFog = m === "plasmaFog" ? 1.5 : m === "recombine" ? 1.5 * (1 - smooth(0.1, 0.7, p)) : 0;
      const kk = 1 - Math.exp(-dt * 3);
      photonVis += (wantPh - photonVis) * (snap ? 1 : kk);
      seaVis += (wantSea - seaVis) * (snap ? 1 : kk);
      uniforms.uFog.value += (wantFog - uniforms.uFog.value) * (snap ? 1 : kk);
      seaTime += dt * (m === "quarkSoup" || m === "annihilation" ? 1.5 : m === "plasmaFog" ? 0.9 : 0.6);
      seaU.uTime.value = seaTime; seaU.uVis.value = seaVis * vis; seaU.uPix.value = pixelRatio;
      sea.visible = seaVis > 0.004;
      writeLines(m, p, time, dt);
      group.rotation.y = time * 0.05;
      lastMode = m;
    },
    reset() { lastMode = null; vis = 0; },
    dispose() { geometry.dispose(); points.material.dispose(); lgeo.dispose(); lineMat.dispose(); seaGeo.dispose(); sea.material.dispose(); },
  };
}
