import * as THREE from "three";
import { isSuperLowQuality } from "../data/preferences";
import { NOISE_GLSL } from "./genesisEffects";
import { createBaked } from "./genesisBake";
import { nucleonFragment, nucleonVertex, packNucleons } from "./genesisFar";

// '우주의 끝'의 부품들. genesisFate.js가 모드에 맞춰 세기(w)와 값을 정해 준다.
//   createGrid      네 배마다 되풀이되는 공간 격자(끝도 중심도 없다)   createField    저마다 다르게 기운 은하 수백 개
//   createHome      별 하나하나가 켜지고 꺼지는 은하 하나               createSun      가까이서 본 별(적색왜성 → 백색왜성, 끓어오르는 별)
//   createBodies    식어 가는 별의 잔해들                              createHoles    블랙홀과 호킹 복사
//   createSoup      우주를 채운 입자                                   createSky      하늘 전체의 빛(온도)
//   createSystem    행성계 / createShatter  부서지는 행성 / createAtom  찢어지는 원자
// 캔버스가 투명하므로 빛은 색만 더하고 알파는 건드리지 않는다. 빛을 가려야 하는 것(별·행성·블랙홀)만 알파를 쓴다.
export const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
// 빛무리 그림은 알파에 모양이 들어 있어 알파를 곱해 더한다
const GLOW = { ...ADD, blendSrc: THREE.SrcAlphaFactor };
const BIG = new THREE.Sphere(new THREE.Vector3(), 1e4);
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, k) => a + (b - a) * k;
const VIS = 0.004;

function rng(start) {
  let seed = start;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 0.75;
  const dir = () => { const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, q = Math.sqrt(1 - z * z); return new THREE.Vector3(q * Math.cos(a), z, q * Math.sin(a)); };
  return { rnd, gauss, dir };
}
function pointsOf(attrs, count, uniforms, vertexShader, fragmentShader = SOFT) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  for (const [k, [arr, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(arr, n));
  g.boundingSphere = BIG;
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...ADD }));
  p.frustumCulled = false;
  return p;
}
const SOFT = `varying vec3 vC; varying float vA;
  void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(vC * a * a * vA, 0.); }`;
const setAll = (u, s) => { for (const k in s) if (u[k]) { if (Array.isArray(s[k])) u[k].value.set(...s[k]); else u[k].value = s[k]; } };
const col3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });

// ── 공간 격자 ── zoom이 1 늘 때마다 공간이 네 배로 늘어난다
export function createGrid() {
  const u = { uZoom: { value: 0 }, w: { value: 0 }, col: col3(0.4, 0.6, 1) };
  const geo = new THREE.PlaneGeometry(34, 34).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ uniforms: u, ...ADD, side: THREE.DoubleSide, extensions: { derivatives: true },
    vertexShader: "varying vec2 vX; varying float vD; void main(){ vX = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform float uZoom, w; uniform vec3 col; varying vec2 vX; varying float vD;
      float grid(vec2 x, float c){ vec2 f = fwidth(x); vec2 g = abs(fract(x / c - .5) - .5) * c;
        vec2 l = 1. - smoothstep(vec2(0.), f * 1.5, g); return max(l.x, l.y) * (1. - smoothstep(.12, .45, max(f.x, f.y) / c)); }
      void main(){ float f = fract(uZoom), c = .34 * pow(4., f);
        float l = grid(vX, c) + grid(vX, c * .25) * f * .8 + grid(vX, c * 4.) * (1. - f);
        gl_FragColor = vec4(col * l * .34 * exp(-vD * .15) * smoothstep(17., 8., length(vX)) * w, 0.); }` });
  const floor = new THREE.Mesh(geo, mat), roof = new THREE.Mesh(geo, mat);
  floor.position.set(0, -1.7, -3); roof.position.set(3, 3.4, -4);
  const group = new THREE.Group(); group.add(floor, roof);
  return { group, update(s) { group.visible = s.w > VIS; setAll(u, { uZoom: s.zoom + 100, w: s.w, col: s.col }); }, dispose() { geo.dispose(); mat.dispose(); } };
}

// ── 은하 수백 개 ── 좌표에 scale을 곱해 공간의 팽창·수축을 나타낸다(은하 자체의 크기는 그대로다)
// 나선 은하 그림 16장(4×4칸). 밝기 범위가 넓어 제곱근으로 담는다
const GALAXY_SHEET = `${NOISE_GLSL}
  vec4 bake(vec2 uv){ vec2 t = floor(uv * 4.), p = (fract(uv * 4.) - .5) * 2.; float r = length(p), s = (t.x + t.y * 4.) * 3.17 + .6, a = atan(p.y, p.x);
    float n = snoise(vec3(p * 4.5, s)) * .5 + .5, core = exp(-r * r * 26.);
    float arm = pow(.5 + .5 * cos(2. * (a - log(r + .05) * 2.5) + s), 2.2) * smoothstep(.06, .26, r);
    vec3 c = vec3(1., .83, .6) * core * 1.25 + vec3(.5, .7, 1.) * arm * exp(-r * 2.9) * (.45 + 1.2 * n) * 1.5 + vec3(.85, .8, .8) * exp(-r * 4.) * .4;
    return vec4(sqrt(c * smoothstep(1., .55, r) / 2.6), 1.); }`;
export const SN_HOSTS = [[-1.75, 0.95, -0.6], [1.95, 0.55, -1.2]];
export function createField() {
  const N = isSuperLowQuality() ? 700 : 2600;
  const { rnd, dir } = rng(1998);
  const base = new THREE.PlaneGeometry(2, 2);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute("position", base.attributes.position);
  const P = new Float32Array(N * 3), A = new Float32Array(N * 3), B = new Float32Array(N * 3), S = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const host = SN_HOSTS[i];
    const p = host ? new THREE.Vector3(...host) : dir().multiplyScalar(1.5 + 33 * rnd() ** 0.8);
    const n = dir(), a = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), b = new THREE.Vector3().crossVectors(n, a);
    const ell = !host && rnd() < 0.3, squash = ell ? 0.65 + 0.35 * rnd() : 1;
    P.set([p.x, p.y, p.z], i * 3); A.set([a.x, a.y, a.z], i * 3); B.set([b.x * squash, b.y * squash, b.z * squash], i * 3);
    S.set([host ? 0.3 : 0.13 + 0.24 * rnd() ** 2, rnd() * 50, ell ? 1 : 0, rnd() < 0.5 ? 1 : -1], i * 4);
  }
  for (const [k, arr, n] of [["aP", P, 3], ["aA", A, 3], ["aB", B, 3], ["aS", S, 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, n));
  g.instanceCount = N; g.boundingSphere = BIG;
  const sheet = createBaked(GALAXY_SHEET, 1024, 1024);
  const u = { w: { value: 0 }, scale: { value: 1 }, red: { value: 0 }, blue: { value: 0 }, dim: { value: 0 }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: { ...u, uSheet: { value: sheet.texture } }, ...ADD, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aP, aA, aB; attribute vec4 aS; uniform float scale, w, dim, uTime; varying vec2 vU; varying vec4 vS; varying float vA, vR;
      void main(){ vec3 c = aP * scale; float r = length(c); float t = uTime * .02 * aS.w; vec2 q = mat2(cos(t), sin(t), -sin(t), cos(t)) * position.xy;
        vec4 mv = modelViewMatrix * vec4(c + (aA * q.x + aB * q.y) * aS.x, 1.); vec4 mc = modelViewMatrix * vec4(c, 1.);
        gl_Position = projectionMatrix * mv; vU = position.xy; vS = aS; vR = r;
        vA = w * smoothstep(1.6, 3.6, -mc.z) * (1. - smoothstep(9., 15., r)) * (1. - dim * smoothstep(1.2, 7., r)); vec4 pc = projectionMatrix * mc; pc.xy /= pc.w; vA *= 1. - .84 * smoothstep(-.4, -.62, pc.y) * smoothstep(.75, .5, abs(pc.x)); // 자막 자리에서는 옅게
        if (vA < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `uniform float red, blue; uniform sampler2D uSheet; varying vec2 vU; varying vec4 vS; varying float vA, vR;
      void main(){ float r = length(vU); if (r > 1.) discard; float core = exp(-r * r * 26.);
        float k = floor(mod(vS.y * 7.3, 16.)); vec2 q = vec2(vU.x, vU.y * vS.w);
        vec3 spiral = texture2D(uSheet, (vec2(mod(k, 4.), floor(k / 4.)) + q * .496 + .5) / 4.).rgb; spiral *= spiral * 2.6;
        vec3 smoothBall = vec3(1., .78, .54) * (core * 1.1 + exp(-r * 5.) * .75);
        vec3 c = mix(spiral, smoothBall * smoothstep(1., .55, r), vS.z);
        float l = dot(c, vec3(.35, .45, .2)), rs = clamp(red * (.35 + vR * .16), 0., 1.);
        c = mix(c, vec3(1.25, .3, .12) * l, rs); c = mix(c, vec3(.72, .86, 1.2) * l, blue);
        gl_FragColor = vec4(c * vA, 0.); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  return { group: mesh, update(s, time) { mesh.visible = s.w > VIS; setAll(u, { ...s, uTime: time }); }, dispose() { base.dispose(); g.dispose(); mat.dispose(); sheet.dispose(); } };
}

// ── 은하 하나 ── out: 무거운 별부터 꺼진 비율, eject: 별들이 튕겨 나가는 정도, rip: 바깥부터 풀려나는 정도, ell: 원반 → 둥근 은하
export function createHome(glowTexture) {
  const low = isSuperLowQuality(), N = low ? 5000 : 15000, FOG = low ? 300 : 900;
  const { rnd, gauss, dir } = rng(4004);
  const D = new Float32Array(N * 3), E = new Float32Array(N * 3), R = new Float32Array(N * 4), V = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const bulge = rnd() < 0.24;
    const r = bulge ? Math.abs(gauss()) * 0.16 : 0.1 + rnd() ** 1.15 * 0.95;
    const arm = Math.floor(rnd() * 2) * Math.PI, a = bulge ? rnd() * 6.283 : arm + Math.log(Math.max(r, 0.12) / 0.12) * 2.9 + gauss() * (rnd() < 0.3 ? 1.5 : 0.34);
    D.set([r, a, gauss() * (bulge ? 0.07 * Math.exp(-r * 4) + 0.01 : 0.014)], i * 3);
    const e = dir().multiplyScalar(0.008 + 1.15 * rnd() ** 1.75); E.set([e.x, e.y * 0.74, e.z], i * 3);
    R.set([rnd(), rnd(), rnd(), rnd()], i * 4); const v = dir(); V.set([v.x, v.y, v.z], i * 3);
  }
  const u = { w: { value: 0 }, size: { value: 1 }, ell: { value: 0 }, out: { value: 0 }, cold: { value: 0 }, eject: { value: 0 }, rip: { value: 0 }, warm: { value: 0 }, uTime: { value: 0 }, uPix: { value: 1 }, uMul: { value: 1 }, uGain: { value: 1 } };
  const vs = `attribute vec3 aD, aE, aV; attribute vec4 aR; uniform float w, size, ell, out_, cold, eject, rip, warm, uTime, uPix, uMul, uGain; varying vec3 vC; varying float vA;
    void main(){ float a = aD.y - uTime * .05, s = uTime * .03 + aR.w * 6.283;
      vec3 disk = vec3(cos(a) * aD.x, aD.z, sin(a) * aD.x);
      vec3 ball = vec3(aE.x * cos(s) - aE.z * sin(s), aE.y, aE.x * sin(s) + aE.z * cos(s));
      vec3 p = mix(disk, ball, ell); float r = length(p), vis = 1.;
      // 스쳐 지나가는 만남이 쌓여 대부분은 밖으로, 일부는 안으로
      float k = clamp((eject - aR.y * .82) / .18, 0., 1.);
      if (aR.x < .86) { p += normalize(normalize(p + 1e-4) + aV * .7) * (.35 * k + k * k) * 3.4; vis *= 1. + .9 * k - 1.55 * smoothstep(.7, 1., k); }
      else { float c = cos(k * 5.), q = sin(k * 5.); p.xz = mat2(c, q, -q, c) * p.xz; p *= 1. - .97 * k * k; vis *= 1. - smoothstep(.86, 1., k); }
      // 바깥쪽 별부터 팽창에 휩쓸린다
      float e = max(0., rip * 1.75 - (1. - min(r, 1.)) * .75 - aR.y * .12); p *= 1. + 7. * e * e * e; vis *= 1. - smoothstep(.75, 1.35, e);
      vec4 mv = modelViewMatrix * vec4(p * size, 1.); gl_Position = projectionMatrix * mv;
      // 질량 순위 m: 무거운 별(1)부터 꺼진다. 꺼지기 직전 잠깐 붉게 부풀고, 그 뒤엔 식어 가는 잔해만 남는다
      float m = aR.z, T = 1.04 - out_ * 1.08, dead = smoothstep(T - .03, T + .03, m), giant = exp(-pow((m - T + .035) / .025, 2.)) * step(.001, out_) * step(.22, m);
      vec3 c = m > .8 ? vec3(.62, .77, 1.) : m > .45 ? vec3(1., .92, .78) : m > .22 ? vec3(1., .74, .48) : vec3(1., .46, .26);
      c = mix(c, vec3(1., .8, .56), warm * .6); c = mix(c, vec3(1., .42, .2) * 1.7, giant);
      float shine = mix(m > .22 ? .6 + .55 * m : .66, 0., dead) * mix(.4, 1., smoothstep(.02, .32, r)) * (1. + 1.3 * rip);
      vC = c * shine + vec3(.5, .62, .85) * dead * cold * (.16 + .5 * aR.w * aR.w);
      vA = w * vis * uGain * smoothstep(.15, .9, -mv.z);
      gl_PointSize = min(150., uMul * uPix * (1.5 + 2.4 * aR.w * aR.w + 2.5 * giant + min(1.6, cold) * dead * aR.w) * 4. / max(.3, -mv.z)); }`.replaceAll("out_", "outp");
  u.outp = u.out;
  const attrs = { aD: [D, 3], aE: [E, 3], aR: [R, 4], aV: [V, 3] };
  const stars = pointsOf(attrs, N, u, vs);
  const fu = { ...u, uMul: { value: 15 }, uGain: { value: 0.05 } };
  const fog = pointsOf({}, 1, fu, vs);
  fog.geometry.dispose(); fog.geometry = stars.geometry.clone(); fog.geometry.setDrawRange(0, FOG); fog.geometry.boundingSphere = BIG;
  // 원반의 번진 빛과 별이 될 기체: 기체가 줄면 옅어진다
  const cloudSheet = createBaked(`${NOISE_GLSL} vec4 bake(vec2 uv){ vec2 e = (uv - .5) * 2.4; return vec4(snoise(vec3(e * 5., 2.)) * .6 + snoise(vec3(e * 12., 5.)) * .4, snoise(vec3(e * 15., 9.)), 0., 1.) * .5 + .5; }`, 512, 512);
  const lu = { w: { value: 0 }, gas: { value: 1 }, young: { value: 1 }, uTime: u.uTime, uSheet: { value: cloudSheet.texture } };
  const lightMat = new THREE.ShaderMaterial({ uniforms: lu, ...ADD, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float w, gas, young, uTime; uniform sampler2D uSheet; varying vec2 vP;
      void main(){ float r = length(vP); if (r > 1.15) discard; float a = atan(vP.y, vP.x) + uTime * .05; vec2 e = vec2(cos(a), sin(a)) * r;
        vec2 g = texture2D(uSheet, e / 2.4 + .5).rg * 2. - 1.; float n = g.x;
        float arm = pow(.5 + .5 * cos(2. * (a - log(max(r, .12) / .12) * 2.9 + n * .3)), 2.2) * smoothstep(.1, .3, r);
        vec3 c = vec3(1., .8, .56) * exp(-r * 5.) * .34 + vec3(.4, .6, 1.) * arm * max(0., .6 + n) * exp(-r * 1.7) * .75 * young;
        c += vec3(1., .32, .5) * smoothstep(.35, .8, g.y) * arm * exp(-r * 1.2) * gas;
        gl_FragColor = vec4(c * smoothstep(1.1, .7, r) * w, 0.); }` });
  // 별이 태어날 차가운 기체 구름: gas가 줄면 옅어져 사라진다
  const GN = low ? 60 : 170, GP = new Float32Array(GN * 3), GR = new Float32Array(GN * 2);
  for (let i = 0; i < GN; i++) { const v = dir().multiplyScalar(0.22 + 0.72 * rnd()); GP.set([v.x, v.y * 0.5, v.z], i * 3); GR.set([rnd(), rnd()], i * 2); }
  const gu = { w: { value: 0 }, size: u.size, uTime: u.uTime, uPix: u.uPix };
  const gasPts = pointsOf({ aP: [GP, 3], aR: [GR, 2] }, GN, gu, `attribute vec3 aP; attribute vec2 aR; uniform float w, size, uTime, uPix; varying vec3 vC; varying float vA;
    void main(){ float a = uTime * .03; vec3 p = vec3(aP.x * cos(a) - aP.z * sin(a), aP.y, aP.x * sin(a) + aP.z * cos(a)) * size; vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = min(420., uPix * size * (90. + 170. * aR.y) * 4. / max(.5, -mv.z)); vC = mix(vec3(.24, .42, 1.), vec3(1., .3, .46), step(.72, aR.x)); vA = w * .036 * smoothstep(0., .35, w * 1.6 - aR.y * .6); }`);
  const lightGeo = new THREE.PlaneGeometry(2.3, 2.3);
  const light = new THREE.Mesh(lightGeo, lightMat); light.rotation.x = Math.PI / 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffc890, ...GLOW }));
  const group = new THREE.Group(); group.add(light, gasPts, fog, stars, glow);
  return {
    group,
    update(s, time, pix) {
      group.visible = s.w > VIS; if (!group.visible) return;
      setAll(u, { ...s, uTime: time, uPix: pix });
      const lit = (1 - smooth(0, 0.85, s.out)) * (1 - smooth(0.1, 0.5, s.rip)) * (1 - smooth(0.02, 0.3, s.eject));
      light.visible = s.ell < 0.98 && lit > VIS; light.scale.setScalar(s.size);
      setAll(lu, { w: s.w * lit * (1 - smooth(0.1, 0.8, s.ell)), gas: 1 - s.out, young: 1 - smooth(0, 0.5, s.out) });
      gu.w.value = s.w * s.gas; gasPts.visible = gu.w.value > VIS; fu.uGain.value = 0.05 * lit; fog.visible = lit > VIS;
      glow.material.opacity = 1; glow.material.color.setRGB(1, 0.74, 0.48).multiplyScalar(0.24 * s.w * lit * (0.5 + 0.5 * s.ell)); glow.scale.setScalar(s.size * mix(0.6, 1.5, s.ell));
    },
    dispose() { stars.geometry.dispose(); stars.material.dispose(); fog.geometry.dispose(); fog.material.dispose(); lightGeo.dispose(); lightMat.dispose(); cloudSheet.dispose(); glow.material.dispose(); gasPts.geometry.dispose(); gasPts.material.dispose(); },
  };
}

// ── 가까이서 본 별 ── boil: 바깥층이 끓어올라 흩어지는 정도, calm: 표면 무늬가 사라진 정도(백색왜성)
export function createSun(glowTexture) {
  const u = { w: { value: 0 }, col: col3(1, 0.4, 0.2), boil: { value: 0 }, calm: { value: 0 }, spot: { value: 0 }, uTime: { value: 0 } };
  const geo = new THREE.SphereGeometry(1, 128, 88);
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true,
    vertexShader: `uniform float boil, uTime; varying vec3 vN, vV, vP; ${NOISE_GLSL}
      void main(){ vP = position; vec3 p = position * (1. + boil * (.07 * snoise(position * 1.6 + uTime * .16) + .035 * snoise(position * 4.7 - uTime * .22) + .016 * snoise(position * 11. + uTime * .3))); vec4 mv = modelViewMatrix * vec4(p, 1.);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float w, boil, calm, spot, uTime; uniform vec3 col; varying vec3 vN, vV, vP; ${NOISE_GLSL}
      void main(){ float mu = max(0., dot(normalize(vN), normalize(vV))); vec3 q = normalize(vP);
        float n = snoise(q * 3. + uTime * .05) * .34 + snoise(q * 11. - uTime * .09) * .33 + snoise(q * 27. + uTime * .12) * .33;
        float dark = smoothstep(.5, .8, snoise(q * 1.9 + 4.) + n * .2) * spot;
        vec3 c = col * (.3 + .84 * pow(mu, .6)) * (1. + n * mix(.24, .3, spot) * (1. - calm)) * (1. - .4 * dark);
        c += col * pow(1. - mu, 3.) * (.35 + .4 * boil); c = mix(c, vec3(1.), clamp((max(c.r, max(c.g, c.b)) - 1.) * .3, 0., .5));
        gl_FragColor = vec4(c, w); }` });
  const mesh = new THREE.Mesh(geo, mat);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW }));
  const N = isSuperLowQuality() ? 700 : 2600, { rnd, dir } = rng(616), V = new Float32Array(N * 3), R = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const v = dir(); V.set([v.x, v.y, v.z], i * 3); R.set([rnd(), rnd()], i * 2); }
  const wu = { w: { value: 0 }, radius: { value: 1 }, uTime: u.uTime, uPix: { value: 1 }, col: u.col };
  const wind = pointsOf({ aV: [V, 3], aR: [R, 2] }, N, wu, `attribute vec3 aV; attribute vec2 aR; uniform float w, radius, uTime, uPix; uniform vec3 col; varying vec3 vC; varying float vA; ${NOISE_GLSL}
    void main(){ float f = fract(aR.x + uTime * (.05 + .05 * aR.y)); vec3 q = normalize(aV + .22 * f * vec3(snoise(aV * 2. + uTime * .1), snoise(aV * 2. + 9.), snoise(aV * 2. + 17.)));
      vec4 mv = modelViewMatrix * vec4(q * radius * (.98 + f * 2.3), 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPix * (3. + 9. * f) * 4. / -mv.z;
      vC = mix(col, vec3(1., .55, .25), f); vA = w * .3 * smoothstep(0., .06, f) * pow(1. - f, 1.6); }`);
  const group = new THREE.Group(); group.add(mesh, glow, wind);
  return {
    group,
    update(s, time, pix) {
      group.visible = s.w > VIS; if (!group.visible) return;
      setAll(u, { w: Math.min(1, s.w), col: s.col, boil: s.boil, calm: s.calm, spot: s.spot * (1 - s.calm), uTime: time });
      mesh.scale.setScalar(s.radius); mesh.rotation.y = time * 0.04;
      glow.scale.setScalar(s.radius * 5.2); glow.material.color.setRGB(...s.col).multiplyScalar(s.w * s.glow);
      wind.visible = s.boil > 0.02; setAll(wu, { w: s.w * s.boil, radius: s.radius, uPix: pix });
    },
    dispose() { geo.dispose(); mat.dispose(); glow.material.dispose(); wind.geometry.dispose(); wind.material.dispose(); },
  };
}

// ── 별의 잔해 ── cool: 식어 어두워진 정도, hit: 갈색왜성 둘의 충돌(0–1)
export function createBodies(glowTexture) {
  const TYPES = { wd: { r: 0.06, hot: [0.95, 0.98, 1.08], old: [0.2, 0.15, 0.14] }, bd: { r: 0.1, hot: [0.4, 0.17, 0.19], old: [0.17, 0.09, 0.12] }, ns: { r: 0.02, hot: [0.8, 0.95, 1.2], old: [0.3, 0.36, 0.48] } };
  const { rnd, dir } = rng(77);
  const LIST = [["wd", -1.5, 0.75, 1.5], ["bd", 1.65, 0.65, 1.2], ["ns", -0.6, 1.05, 1.9], ["wd", 1.0, -0.62, 2.0], ["bd", -1.95, -0.35, 0.5], ["wd", 0.5, 1.2, 0.4]].map(([t, x, y, z]) => ({ t, p: new THREE.Vector3(x, y, z) }));
  for (let i = 0; i < (isSuperLowQuality() ? 18 : 46); i++) LIST.push({ t: i % 9 === 8 ? "ns" : i % 9 < 5 ? "wd" : "bd", p: dir().multiplyScalar(1.6 + 4.2 * rnd()) });
  for (const b of LIST) if (b.p.y < -0.55 && Math.abs(b.p.x) < 2.2) b.p.y *= -0.8; // 처음 화면의 자막 자리는 비워 둔다
  for (const b of LIST) { b.spin = rnd() * 6; b.k = 0.75 + rnd() * 0.5; b.v = dir().multiplyScalar(0.05); }
  const pairAt = LIST.length; LIST.push({ t: "bd", k: 1, spin: 0, pair: 1 }, { t: "bd", k: 0.92, spin: 2, pair: -1 });
  const geo = new THREE.SphereGeometry(1, 40, 26);
  const vis = { value: 0 };
  const mat = new THREE.ShaderMaterial({ uniforms: { w: vis }, transparent: true,
    vertexShader: nucleonVertex.replace("varying vec3 vC;", "varying vec3 vC; varying vec3 vP;").replace("vC = instanceColor;", "vC = instanceColor; vP = position;"),
    fragmentShader: `uniform float w; varying vec3 vN, vV, vC, vP; ${NOISE_GLSL}
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float d = max(dot(n, normalize(vec3(-.5, .6, .6))), 0.), rim = pow(1. - max(dot(n, v), 0.), 2.4);
        float band = snoise(vec3(vP.x * 1.2, vP.y * 6., vP.z * 1.2)) * .16;
        gl_FragColor = vec4(vC * (mix(.2, .95, smoothstep(.35, 1., max(vC.r, vC.b))) + .85 * d) * (1. + band) + (vC * .6 + vec3(.04, .06, .1)) * rim, w); }` });
  const mesh = new THREE.InstancedMesh(geo, mat, LIST.length); mesh.frustumCulled = false;
  const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < LIST.length; i++) mesh.setColorAt(i, c.setRGB(1, 1, 1));
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW }));
  const HIT = new THREE.Vector3(0.75, 0.42, 1.9);
  flash.position.copy(HIT); halo.position.copy(HIT);
  const group = new THREE.Group(); group.add(mesh, flash, halo);
  return {
    group,
    update(s, time) {
      group.visible = s.w > VIS; if (!group.visible) return;
      vis.value = Math.min(1, s.w);
      const join = smooth(0.55, 0.72, s.hit), born = smooth(0.62, 0.86, s.hit);
      LIST.forEach((b, i) => {
        const t = TYPES[b.t]; let r = t.r * b.k;
        if (b.pair) {
          const gap = mix(0.62, 0.0, join) + 0.04 * (1 - join), a = s.hit * 9; p.set(Math.cos(a) * gap, Math.sin(a) * gap * 0.35, Math.sin(a) * gap).multiplyScalar(b.pair * 0.6).add(HIT);
          if (b.pair < 0) r *= 1 - smooth(0.68, 0.76, s.hit); else r *= 1 + 0.32 * born;
        } else p.copy(b.p).addScaledVector(b.v, Math.sin(time * 0.05 + b.spin));
        e.set(0.3, time * 0.12 * b.k + b.spin, 0.2); m.compose(p, q.setFromEuler(e), sc.setScalar(Math.max(1e-4, r))); mesh.setMatrixAt(i, m);
        const k = Math.min(1, s.cool * (0.75 + 0.35 * b.k)); c.setRGB(mix(t.hot[0], t.old[0], k), mix(t.hot[1], t.old[1], k), mix(t.hot[2], t.old[2], k));
        if (i === pairAt) c.setRGB(mix(c.r, 1.25, born), mix(c.g, 0.42, born), mix(c.b, 0.18, born));
        mesh.setColorAt(i, c);
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      const f = Math.exp(-(((s.hit - 0.72) / 0.045) ** 2));
      flash.scale.setScalar(0.4 + 1.5 * f); flash.material.color.setRGB(1, 0.8, 0.6).multiplyScalar(f * s.w * 0.7); halo.scale.setScalar(0.9); halo.material.color.setRGB(1, 0.32, 0.14).multiplyScalar(born * s.w * 0.6);
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); flash.material.dispose(); halo.material.dispose(); },
  };
}

// ── 블랙홀 ── life: 증발 진행(작은 것부터 사라진다), feed: 떨어지는 천체가 남기는 빛
export function createHoles(glowTexture) {
  const HOLES = [{ p: [0, 0, 0], r: 0.4, end: 0.94 }, { p: [-1.9, 0.75, 0.4], r: 0.13, end: 0.42 }, { p: [1.75, 1.0, -0.4], r: 0.17, end: 0.56 }, { p: [2.1, -0.4, 0.7], r: 0.1, end: 0.3 }, { p: [-1.45, -0.62, 1.1], r: 0.2, end: 0.72 }, { p: [-3, 1.5, -2], r: 0.24, end: 0.8 }];
  const geo = new THREE.PlaneGeometry(2, 2), group = new THREE.Group();
  const items = HOLES.map((h, i) => {
    const u = { w: { value: 0 }, heat: { value: 0 }, feed: { value: 0 }, uTime: { value: i * 7 }, uR: { value: h.r } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "uniform float uR; varying vec2 vU; void main(){ vU = position.xy * 5.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * uR * 5.; gl_Position = projectionMatrix * c; }",
      fragmentShader: `uniform float w, heat, feed, uTime; varying vec2 vU; ${NOISE_GLSL}
        void main(){ float r = length(vU), a = atan(vU.y, vU.x), dark = 1. - smoothstep(.97, 1.03, r);
          float n = snoise(vec3(vU / max(r, .3) * 1.7, r * .7 - uTime * .35)) * .5 + .5;
          vec3 hawk = mix(vec3(.42, .34, .95), mix(vec3(1., .6, .35), vec3(.9, .96, 1.), smoothstep(.5, 1., heat)), smoothstep(.1, .6, heat));
          float ring = exp(-pow((r - 1.09) / .055, 2.)), aura = exp(-(r - 1.) * mix(2.1, 1.2, heat)) * (.35 + .65 * n) * step(1., r) * smoothstep(5., 3., r);
          // 떨어지는 천체가 남긴 얇은 원반(납작하게 기울어 보인다)
          vec2 d = vec2(vU.x, vU.y * 3.1); float dr = length(d); float disk = smoothstep(1.35, 1.6, dr) * exp(-(dr - 1.5) * 1.1) * (.55 + .45 * sin(atan(d.y, d.x) * 3. - uTime * 2. + dr * 4.)); disk *= vU.y > 0. ? 1. - dark : 1.;
          vec3 c = hawk * (ring * (.55 + heat) + aura * (.2 + 1.1 * heat)) * (1. - dark) + vec3(1., .62, .3) * disk * feed;
          gl_FragColor = vec4(c * w, dark * w); }` });
    const m = new THREE.Mesh(geo, mat); m.position.set(...h.p); m.frustumCulled = false; m.renderOrder = 3; group.add(m);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW })); flash.position.set(...h.p); group.add(flash);
    return { h, u, m, flash };
  });
  const N = isSuperLowQuality() ? 240 : 900, { rnd, dir } = rng(31), V = new Float32Array(N * 3), R = new Float32Array(N * 3), O = new Float32Array(N * 3), I = new Float32Array(N);
  for (let i = 0; i < N; i++) { const v = dir(), k = rnd() < 0.5 ? 0 : 1 + Math.floor(rnd() * 5); V.set([v.x, v.y, v.z], i * 3); R.set([rnd(), rnd(), rnd()], i * 3); O.set(HOLES[k].p, i * 3); I[i] = k; }
  const pu = { w: { value: 0 }, uTime: { value: 0 }, uPix: { value: 1 }, uR: { value: new Float32Array(6) }, uH: { value: new Float32Array(6) } };
  const quanta = pointsOf({ aV: [V, 3], aR: [R, 3], aO: [O, 3], aI: [I, 1] }, N, pu, `attribute vec3 aV, aR, aO; attribute float aI; uniform float w, uTime, uPix, uR[6], uH[6]; varying vec3 vC; varying float vA;
    void main(){ int i = int(aI + .5); float R = 0., h = 0.; for (int k = 0; k < 6; k++) if (k == i) { R = uR[k]; h = uH[k]; }
      float f = fract(aR.x + uTime * (.07 + .07 * aR.y)); vec4 mv = modelViewMatrix * vec4(aO + aV * (R + f * (.5 + 1.2 * aR.z)), 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = uPix * (2.4 + 3.4 * h) * 4. / -mv.z; vC = mix(vec3(.55, .5, 1.), vec3(1., .86, .7), h);
      vA = w * step(aR.y, .25 + .75 * h) * step(.004, R) * smoothstep(0., .08, f) * (1. - f) * (.35 + 1.1 * h); }`);
  group.add(quanta);
  return {
    group,
    update(s, time, pix) {
      group.visible = s.w > VIS; if (!group.visible) return;
      items.forEach(({ h, u, m, flash }, i) => {
        // 가벼워질수록 빨라지는 증발: 반지름 ∝ (1 - t)^(1/3)
        const left = Math.max(0, 1 - s.life / h.end), r = h.r * Math.cbrt(left) * (i ? s.many : mix(0.55, 1, s.many)), heat = s.many * smooth(0.62, 0.02, left), since = s.life - h.end;
        m.visible = r > 0.004 && (i === 0 || s.many > 0.01);
        setAll(u, { w: Math.min(1, s.w), heat, feed: i ? 0 : s.feed, uTime: time + i * 7, uR: r });
        pu.uR.value[i] = r; pu.uH.value[i] = heat;
        const f = i && s.many < 0.5 ? 0 : Math.exp(-((since / 0.014) ** 2)) + 0.4 * (since > 0 ? Math.exp(-since / 0.03) : 0);
        flash.visible = f > 0.01; flash.scale.setScalar(h.r * (6 + 8 * f)); flash.material.color.setRGB(1, 0.95, 0.88).multiplyScalar(f * s.w);
      });
      setAll(pu, { w: s.w * s.many, uTime: time, uPix: pix });
    },
    dispose() { geo.dispose(); for (const { m, flash } of items) { m.material.dispose(); flash.material.dispose(); } quanta.geometry.dispose(); quanta.material.dispose(); },
  };
}

// ── 우주를 채운 입자 ── zoom이 늘면 서로 멀어지고 줄면 가까워진다. frac: 보이는 비율, diff: 온도 차이, rush: 움직임
export function createSoup() {
  const N = isSuperLowQuality() ? 1800 : 6000, { rnd, dir } = rng(5151), P = new Float32Array(N * 3), R = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const v = dir().multiplyScalar(8 * Math.cbrt(rnd())); P.set([v.x, v.y, v.z], i * 3); R.set([rnd(), rnd(), rnd()], i * 3); }
  const u = { w: { value: 0 }, zoom: { value: 0 }, frac: { value: 1 }, diff: { value: 0 }, rush: { value: 0 }, hot: { value: 0 }, uTime: { value: 0 }, uPix: { value: 1 } };
  const pts = pointsOf({ aP: [P, 3], aR: [R, 3] }, N, u, `attribute vec3 aP, aR; uniform float w, zoom, frac, diff, rush, hot, uTime, uPix; varying vec3 vC; varying float vA;
    void main(){ float f = fract(aR.x + zoom); vec3 p = aP * pow(4., f - .8) + rush * .1 * sin(uTime * (1.2 + aR.y * 3.) + aP.zxy * 9.);
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPix * (2.6 + 6. * aR.y * aR.y) * (1. + hot * 1.9) * 3. / max(.5, -mv.z);
      float side = smoothstep(-1.4, 1.4, p.x); vec3 even = vec3(.5, .56, .74);
      vec3 cold = mix(even, mix(vec3(.3, .5, 1.), vec3(1., .52, .24), side), diff); vec3 fire = mix(vec3(1., .5, .2), vec3(1., .94, .82), aR.y);
      vC = mix(cold, fire, hot); vA = w * step(aR.z, frac) * smoothstep(0., .18, f) * (1. - smoothstep(.78, 1., f)) * smoothstep(.3, 1.2, -mv.z);
      vec2 e = gl_Position.xy / gl_Position.w; vA *= 1. - .85 * smoothstep(-.48, -.66, e.y) * smoothstep(.75, .5, abs(e.x)); } // 자막 자리에서는 옅게`);
  return { group: pts, update(s, time, pix) { pts.visible = s.w > VIS; setAll(u, { ...s, uTime: time, uPix: pix }); }, dispose() { pts.geometry.dispose(); pts.material.dispose(); } };
}

// ── 하늘 전체의 빛 ── patch: 뜨거운 곳과 차가운 곳의 차이(0이면 온도가 모두 같다)
export function createSky() {
  const u = { w: { value: 0 }, col: col3(0.1, 0.12, 0.2), diff: { value: 0 }, flow: { value: 0 }, uTime: { value: 0 } };
  const geo = new THREE.SphereGeometry(60, 48, 32);
  const mat = new THREE.ShaderMaterial({ uniforms: u, ...ADD, side: THREE.BackSide, depthTest: false,
    vertexShader: "varying vec3 vP; varying vec4 vS; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); vS = gl_Position; }",
    fragmentShader: `uniform float w, diff, flow, uTime; uniform vec3 col; varying vec3 vP; varying vec4 vS; ${NOISE_GLSL}
      void main(){ vec3 q = normalize(vP); vec2 e = vS.xy / vS.w; float shade = (1. - .5 * smoothstep(.25, 1.45, length(e * vec2(1., 1.1)))) * mix(1., .42, smoothstep(.1, -.85, e.y)) * mix(1., .75, smoothstep(.2, 1., e.y)); float n = snoise(q * 1.7 + uTime * .012) * .65 + snoise(q * 4.1 - uTime * .02) * .35, g = snoise(q * 6. + uTime * .05 * flow) * .5 + snoise(q * 15. - uTime * .08 * flow) * .3;
        vec3 hotcold = mix(vec3(.04, .1, .3), vec3(.4, .15, .06), smoothstep(-.5, .5, n));
        gl_FragColor = vec4((mix(col, hotcold, diff)) * (1. + g * .13 * flow) * shade * w, 0.); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { group: mesh, update(s, time) { mesh.visible = s.w > VIS; setAll(u, { ...s, uTime: time }); }, dispose() { geo.dispose(); mat.dispose(); } };
}

// 별빛을 받는 행성(빛은 원점에서 온다, sun이면 고정된 방향)
const planetFragment = `uniform sampler2D map; uniform float w, uSide; uniform vec3 uL; varying vec2 vT; varying vec3 vN, vW, vV;
  void main(){ vec3 L = normalize(mix(-vW, uL, uSide)), n = normalize(vN); float d = dot(n, L);
    vec3 c = pow(texture2D(map, vT).rgb, vec3(1. / 2.2)) * (mix(.3, .07, uSide) + 1.05 * smoothstep(-.12, .9, d));
    c += vec3(.35, .55, 1.) * pow(1. - max(0., dot(n, normalize(vV))), 3.) * .35 * smoothstep(-.2, .6, d) * uSide; gl_FragColor = vec4(c, w); }`;
const planetVertex = "varying vec2 vT; varying vec3 vN, vW, vV; void main(){ vT = uv; vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vN = mat3(modelMatrix) * normal; vV = cameraPosition - wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";

// ── 행성계 ── p에 따라 바깥 행성부터 풀려난다. free: 풀려나는 시점(p)
const WORLDS = [["수성", 0.46, 0.022, 0.93, 1], ["금성", 0.64, 0.036, 0.86, 2.4], ["지구", 0.85, 0.038, 0.76, 0.5], ["화성", 1.08, 0.028, 0.64, 3.6], ["목성", 1.45, 0.1, 0.48, 5.3], ["토성", 1.86, 0.085, 0.35, 1.3], ["천왕성", 2.24, 0.056, 0.22, 4.1], ["해왕성", 2.6, 0.054, 0.12, 2.5]];
export const SYSTEM_WORLDS = WORLDS.map(w => w[0]);
export function createSystem(textures) {
  const group = new THREE.Group(), sphere = new THREE.SphereGeometry(1, 36, 24);
  const ringGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 200 }, (_, i) => new THREE.Vector3(Math.cos(i / 199 * 6.2832), 0, Math.sin(i / 199 * 6.2832))));
  const saturnGeo = new THREE.RingGeometry(1.35, 2.25, 72);
  const list = WORLDS.map(([name, r, size, free, a0]) => {
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, w: { value: 0 }, uSide: { value: 0 }, uL: col3(0, 0, 1) }, vertexShader: planetVertex, fragmentShader: planetFragment, transparent: true });
    const body = new THREE.Mesh(sphere, mat), orbit = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0x9db4e8, ...ADD }));
    body.scale.setScalar(size * 1.35); group.add(body, orbit);
    let ring = null;
    if (name === "토성") { ring = new THREE.Mesh(saturnGeo, new THREE.MeshBasicMaterial({ color: 0xcdb98c, transparent: true, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = 1.15; body.add(ring); }
    return { name, r, free, a0, mat, body, orbit, ring, om: 0.42 / r ** 1.5 };
  });
  return {
    group,
    update(s, time) {
      group.visible = s.w > VIS; if (!group.visible) return;
      group.scale.setScalar(1.18);
      for (const b of list) {
        b.mat.uniforms.map.value ??= textures.get(b.name);
        const k = Math.max(0, s.p - b.free) * 25, near = smooth(b.free - 0.14, b.free, s.p), a = b.a0 + b.om * Math.min(s.p, b.free) * 25;
        // 풀려나기 전에는 궤도가 조금씩 벌어지고, 풀려나면 접선 방향으로 날아가며 점점 빨라진다
        const r = b.r * (1 + 0.1 * near + 0.055 * k * k), t = b.r * b.om * k * (1 + 0.12 * k);
        b.body.position.set(Math.cos(a) * r - Math.sin(a) * t, 0, Math.sin(a) * r + Math.cos(a) * t);
        b.body.rotation.y = time * 0.3 + b.a0; b.mat.uniforms.w.value = Math.min(1, s.w);
        b.orbit.scale.setScalar(b.r * (1 + 0.1 * near + 0.05 * k)); b.orbit.material.color.setHex(0x9db4e8).multiplyScalar(0.34 * s.w * Math.max(0, 1 - k / 2.6));
        b.orbit.visible = k < 2.6; b.body.visible = r < 9; if (b.ring) b.ring.material.opacity = 0.8 * s.w;
      }
    },
    dispose() { sphere.dispose(); ringGeo.dispose(); saturnGeo.dispose(); for (const b of list) { b.mat.dispose(); b.orbit.material.dispose(); b.ring?.material.dispose(); } },
  };
}

// ── 부서지는 행성 ── crack: 갈라진 틈의 빛, burst: 조각이 흩어지는 정도
export function createShatter(textures, glowTexture) {
  const { rnd, dir } = rng(2003), low = isSuperLowQuality(), group = new THREE.Group();
  const ico = new THREE.IcosahedronGeometry(1, low ? 8 : 20), pos = ico.attributes.position.array, T = pos.length / 9;
  const seeds = Array.from({ length: low ? 34 : 72 }, dir), chunk = new Int32Array(T), key = (i) => `${Math.round(pos[i * 3] * 2e3)},${Math.round(pos[i * 3 + 1] * 2e3)},${Math.round(pos[i * 3 + 2] * 2e3)}`;
  const c = new THREE.Vector3(), edges = new Map();
  for (let f = 0; f < T; f++) {
    c.set(0, 0, 0); for (let v = 0; v < 3; v++) c.add(new THREE.Vector3(pos[f * 9 + v * 3], pos[f * 9 + v * 3 + 1], pos[f * 9 + v * 3 + 2]));
    c.normalize(); let best = -2; seeds.forEach((s, i) => { const d = s.dot(c); if (d > best) { best = d; chunk[f] = i; } });
    for (let v = 0; v < 3; v++) { const a = key(f * 3 + v), b = key(f * 3 + (v + 1) % 3), k = a < b ? `${a}|${b}` : `${b}|${a}`; (edges.get(k) ?? edges.set(k, []).get(k)).push([f, v]); }
  }
  const owners = new Map(), names = Array.from({ length: T * 3 }, (_, i) => key(i)), moved = new Map();
  names.forEach((k, i) => (owners.get(k) ?? owners.set(k, new Set()).get(k)).add(chunk[Math.floor(i / 3)]));
  names.forEach((k, i) => {
    if (!moved.has(k)) {
      const v = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), own = [...owners.get(k)].map(n => seeds[n]);
      if (own.length === 2) { const n = own[0].clone().sub(own[1]).normalize(); v.addScaledVector(n, -v.dot(n)); }
      else if (own.length > 2) { const n = own[0].clone().sub(own[1]).cross(own[0].clone().sub(own[2])); if (n.dot(v) < 0) n.negate(); v.copy(n); }
      v.normalize(); const q = v.clone(), a = 0.018; // 암석답게 살짝 굽은 금
      v.x += a * Math.sin(q.y * 17 + q.z * 9); v.y += a * Math.sin(q.z * 15 + q.x * 11); v.z += a * Math.sin(q.x * 19 + q.y * 7); moved.set(k, v.normalize());
    }
  });
  names.forEach((k, i) => { const v = moved.get(k); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; });
  // 조각: 바깥 지각 + 안쪽 면 + 조각 사이의 옆면(녹은 암석)
  const P = [], S = [], C = [], IN = 0.74;
  const put = (x, y, z, k, inner, edge) => { P.push(x, y, z); const s = seeds[k]; S.push(s.x, s.y, s.z); C.push(inner, edge, (k * 0.618) % 1); };
  const cross = new Set(); for (const list of edges.values()) if (list.length === 2 && chunk[list[0][0]] !== chunk[list[1][0]]) for (const [f, v] of list) { cross.add(names[f * 3 + v]); cross.add(names[f * 3 + (v + 1) % 3]); }
  for (let f = 0; f < T; f++) for (const [inner, order] of [[0, [0, 1, 2]], [1, [0, 2, 1]]]) for (const v of order) { const i = f * 3 + v, m = inner ? IN : 1; put(pos[i * 3] * m, pos[i * 3 + 1] * m, pos[i * 3 + 2] * m, chunk[f], inner, cross.has(names[i]) ? 1 : 0); }
  for (const list of edges.values()) if (list.length === 2 && chunk[list[0][0]] !== chunk[list[1][0]]) for (const [f, v] of list) {
    const i = (f * 3 + v) * 3, j = (f * 3 + (v + 1) % 3) * 3, k = chunk[f];
    for (const [q, m] of [[i, 1], [i, IN], [j, 1], [j, 1], [i, IN], [j, IN]]) put(pos[q] * m, pos[q + 1] * m, pos[q + 2] * m, k, m === 1 ? 0.4 : 1, 1);
  }
  ico.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("aS", new THREE.Float32BufferAttribute(S, 3)); geo.setAttribute("aC", new THREE.Float32BufferAttribute(C, 3)); geo.boundingSphere = BIG;
  const u = { map: { value: null }, w: { value: 0 }, crack: { value: 0 }, burst: { value: 0 }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aS, aC; uniform float crack, burst; varying vec3 vP, vN, vV; varying vec3 vK; varying vec4 vS;
      mat3 turn(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
      void main(){ vP = position; vK = aC; float go = .02 * crack + burst * burst * (1.6 + 3.2 * aC.z) + burst * .12; vec3 mid = aS * .87;
        mat3 R = turn(normalize(aS.zxy + vec3(.3, .1, -.2)), burst * burst * (3. + 5. * aC.z)); vec3 p = mid + R * (position - mid) * (1. - .25 * burst) + aS * go;
        vec4 wp = modelMatrix * vec4(p, 1.); vN = mat3(modelMatrix) * R * normalize(position); vV = cameraPosition - wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; vS = gl_Position; }`,
    fragmentShader: `uniform sampler2D map; uniform float w, crack, burst, uTime; varying vec3 vP, vN, vV, vK; varying vec4 vS; ${NOISE_GLSL}
      void main(){ vec3 q = normalize(vP), n = normalize(vN), L = normalize(vec3(-.55, .45, .75)); vec2 t = vec2(atan(q.z, -q.x) / 6.28318 + .5, .5 + asin(clamp(q.y, -1., 1.)) / 3.14159);
        float d = smoothstep(-.12, .9, dot(n, L)); vec3 land = pow(texture2D(map, t, -3.).rgb, vec3(1. / 2.2)) * (.08 + 1.05 * d);
        land += vec3(.35, .55, 1.) * pow(1. - abs(dot(n, normalize(vV))), 3.) * .4 * d * (1. - burst);
        float z = snoise(q * 9. + uTime * .1) * .5 + .5, cool = 1. - .72 * smoothstep(.25, 1., burst); vec3 lava = mix(vec3(.75, .12, .02), vec3(1., .72, .3), z * (1. - .6 * vK.x)) * cool * smoothstep(0., .3, crack);
        vec3 rock = vec3(.2, .15, .13) * (.4 + .6 * d);
        float line = smoothstep(.62, 1., vK.y + z * .12) * smoothstep(0., .6, crack);
        vec3 wall = mix(rock * 1.5, lava, smoothstep(.5, 1.1, vK.x + z * .2 - .1)); vec3 c = vK.x > .2 ? mix(wall, rock * 1.2 + lava * .12, smoothstep(.35, .95, burst)) : mix(land, lava, line * .92);
        vec2 e = vS.xy / vS.w; c *= 1. - .68 * smoothstep(-.5, -.66, e.y) * smoothstep(.75, .5, abs(e.x)); // 자막 자리에서는 어둡게
        gl_FragColor = vec4(c, w * (1. - smoothstep(.9, 1., burst))); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const N = low ? 900 : 3600, V = new Float32Array(N * 3), R = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const v = dir(); V.set([v.x, v.y, v.z], i * 3); R.set([rnd(), rnd(), rnd()], i * 3); }
  const du = { w: u.w, burst: u.burst, uPix: { value: 1 } };
  const dust = pointsOf({ aV: [V, 3], aR: [R, 3] }, N, du, `attribute vec3 aV, aR; uniform float w, burst, uPix; varying vec3 vC; varying float vA;
    void main(){ vec3 p = aV * (.55 + .4 * aR.x + burst * burst * (1. + 6. * aR.y) + burst * .3 * aR.z); vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = uPix * (2. + 5. * aR.z * aR.z) * 4. / max(.4, -mv.z); vC = mix(vec3(1., .6, .25), mix(vec3(.75, .2, .08), vec3(.4, .36, .36), aR.x), smoothstep(.15, .8, burst)); vA = w * smoothstep(.02, .2, burst) * (1. - smoothstep(.75, 1., burst)) * .8 * smoothstep(.2, 1., -mv.z); }`);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW }));
  group.add(mesh, dust, glow);
  return {
    group,
    update(s, time, pix) {
      group.visible = s.w > VIS; if (!group.visible) return;
      u.map.value ??= textures.get("지구"); setAll(u, { w: Math.min(1, s.w), crack: s.crack, burst: s.burst, uTime: time }); du.uPix.value = pix;
      group.scale.setScalar(s.size); mesh.rotation.y = 0.9 + s.p * 0.9; dust.rotation.y = mesh.rotation.y;
      const g = s.crack * (1 - smooth(0.2, 0.95, s.burst)); glow.scale.setScalar(3 + 3 * s.burst); glow.material.color.setRGB(1, 0.42, 0.16).multiplyScalar(0.5 * g * s.w); glow.visible = g > VIS;
    },
    dispose() { geo.dispose(); mat.dispose(); dust.geometry.dispose(); dust.material.dispose(); glow.material.dispose(); },
  };
}

// ── 찢어지는 원자 ── 탄소: 전자 여섯이 먼저 풀려나고, 끝에 원자핵도 흩어진다
export function createAtom(glowTexture) {
  const group = new THREE.Group(), RN = 0.075, NP = 6, NN = 6, core = packNucleons(NP + NN, RN, 1);
  const geo = new THREE.SphereGeometry(RN, 28, 18), op = { value: 0 };
  const mat = new THREE.ShaderMaterial({ uniforms: { uOp: op }, vertexShader: nucleonVertex, fragmentShader: nucleonFragment, transparent: true });
  const nuc = new THREE.InstancedMesh(geo, mat, NP + NN); nuc.frustumCulled = false;
  core.forEach((_, i) => nuc.setColorAt(i, new THREE.Color(i % 2 ? 0x6a9cff : 0xff8a4a)));
  const ringGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 161 }, (_, i) => new THREE.Vector3(Math.cos(i / 160 * 6.2832), Math.sin(i / 160 * 6.2832), 0)));
  const ORB = [[0.62, 1.2, 0, 0.3], [0.62, 1.2, 0, 0.3], [1.3, 1.05, 0.5, 0], [1.3, 1.25, -0.6, 0.9], [1.3, 0.75, 0.2, -0.9], [1.3, 1.5, 0.9, 1.7]];
  const electrons = ORB.map(([r, x, y, z], i) => {
    const pivot = new THREE.Group(); pivot.rotation.set(x, y, z); const ring = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ ...ADD })), dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW }));
    pivot.add(ring, dot); group.add(pivot); return { r, ring, dot, free: i < 2 ? 0.66 + i * 0.05 : 0.4 + (i - 2) * 0.055, a0: i * 2.1 + (i === 1 ? 1.04 : 0), om: i < 2 ? 1.5 : 0.8, first: i !== 1 };
  });
  const N = isSuperLowQuality() ? 900 : 3400, { rnd, dir, gauss } = rng(12), V = new Float32Array(N * 3), R = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const inner = rnd() < 0.3, v = dir().multiplyScalar((inner ? 0.62 : 1.3) * Math.max(0.2, 1 + gauss() * 0.22)); V.set([v.x, v.y, v.z], i * 3); R.set([rnd(), inner ? 1 : 0], i * 2); }
  const cu = { w: { value: 0 }, p: { value: 0 }, uPix: { value: 1 }, uTime: { value: 0 } };
  const cloud = pointsOf({ aV: [V, 3], aR: [R, 2] }, N, cu, `attribute vec3 aV; attribute vec2 aR; uniform float w, p, uPix, uTime; varying vec3 vC; varying float vA;
    void main(){ float k = smoothstep(mix(.34, .58, aR.y), mix(.66, .82, aR.y), p); float a = uTime * .25 * (.5 + aR.x); vec3 q = vec3(aV.x * cos(a) - aV.z * sin(a), aV.y, aV.x * sin(a) + aV.z * cos(a)) * (1. + 4.5 * k * k);
      vec4 mv = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPix * 3.4 * 4. / max(.4, -mv.z); vC = vec3(.42, .82, 1.); vA = w * .4 * (1. - k) * (.4 + .6 * aR.x); }`);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, ...GLOW }));
  group.add(nuc, cloud, glow);
  const m = new THREE.Matrix4(), DIRS = core.map(c => new THREE.Vector3(...c).add(new THREE.Vector3(0.01, 0.02, 0)).normalize());
  return {
    group,
    update(s, time, pix) {
      group.visible = s.w > VIS; if (!group.visible) return;
      const end = 1 - smooth(0.95, 1, s.p), part = smooth(0.82, 1, s.p), T = s.p * 29;
      op.value = Math.min(1, s.w) * end; const shake = 0.012 * smooth(0.62, 0.84, s.p);
      core.forEach((c, i) => { const d = DIRS[i], k = part * part * (2.2 + 2.6 * ((i * 0.618) % 1)), j = shake * Math.sin(time * 31 + i * 2.4); m.makeTranslation(c[0] + d.x * k + j, c[1] + d.y * k + j, c[2] + d.z * k); nuc.setMatrixAt(i, m); });
      nuc.instanceMatrix.needsUpdate = true; nuc.rotation.y = T * 0.12;
      for (const e of electrons) {
        const near = smooth(e.free - 0.2, e.free, s.p), k = Math.max(0, s.p - e.free) * 29, a = e.a0 + e.om * Math.min(s.p, e.free) * 29, r = e.r * (1 + 0.28 * near + 0.16 * k * k), t = e.r * e.om * 0.5 * k;
        e.dot.position.set(Math.cos(a) * r - Math.sin(a) * t, Math.sin(a) * r + Math.cos(a) * t, 0); e.dot.scale.setScalar(0.3); e.dot.material.color.setRGB(0.5, 0.95, 1).multiplyScalar(s.w * end * Math.max(0, 1 - k / 7));
        e.ring.visible = e.first && k < 2; e.ring.scale.setScalar(e.r * (1 + 0.28 * near + 0.1 * k)); e.ring.material.color.setRGB(0.35, 0.7, 0.9).multiplyScalar(0.36 * s.w * Math.max(0, 1 - k / 2));
      }
      setAll(cu, { w: s.w, p: s.p, uPix: pix, uTime: time }); glow.scale.setScalar(1.3); glow.material.color.setRGB(1, 0.62, 0.36).multiplyScalar(0.28 * s.w * end * (1 - part));
    },
    dispose() { geo.dispose(); mat.dispose(); nuc.dispose(); ringGeo.dispose(); for (const e of electrons) { e.ring.material.dispose(); e.dot.material.dispose(); } cloud.geometry.dispose(); cloud.material.dispose(); glow.material.dispose(); },
  };
}
