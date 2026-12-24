import * as THREE from "three";
import { isLowQuality, isSuperLowQuality } from "../data/preferences";
import { NOISE_GLSL } from "./genesisEffects";

// 별 이야기의 보조 효과: 코로나·플레어, 호문쿨루스 성운, 행성상 성운의 속 구조, 중력렌즈를 광선 추적한 블랙홀.
// 투명 캔버스 위에 그리므로 빛은 덧셈만 하고(알파는 그대로), 빛을 가리는 곳(블랙홀 그림자)만 알파를 1로 채운다.
const ADD_ONLY = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const makeRandom = start => { let s = start; return () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296); };

// 코로나: 항상 카메라를 향한 판에 그리되, 빛줄기의 위치는 별에 붙어 있다(카메라를 돌리면 함께 돈다)
export function createCorona() {
  const SPAN = 3.2; // 판의 반폭(별 반지름 단위)
  const uniforms = { uTime: { value: 0 }, uStrength: { value: 0 }, uFlare: { value: 0 }, uColor: { value: new THREE.Color() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() } };
  const material = new THREE.ShaderMaterial({
    uniforms, ...ADD_ONLY,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime, uStrength, uFlare; uniform vec3 uColor, uRight, uUp; varying vec2 vP; ${NOISE_GLSL}
      float h1(float x){ return fract(sin(x * 91.7) * 4375.5); }
      void main(){
        float r = length(vP); if (r < .97 || r > ${SPAN.toFixed(1)}) discard;
        vec2 e = vP / r; vec3 d = uRight * e.x + uUp * e.y;
        // 적도 쪽에 긴 빛줄기가 몰리고, 극 쪽은 짧고 가늘다
        float s = smoothstep(-.35, .85, snoise(d * 1.9 + uTime * .015)) * (1. - .55 * d.y * d.y);
        float fine = .62 + .38 * snoise(vec3(d * 13.) + vec3(0., 0., r * .35 - uTime * .05));
        float fall = exp(-(r - 1.) * mix(6.5, 1.7, s));
        vec3 col = uColor * fall * (.16 + .62 * s) * fine * uStrength;
        // 플레어·홍염: 가장자리에서 고리 모양으로 솟았다가 사그라든다
        for (int k = 0; k < 3; k++) {
          float fk = float(k), T = 5.5 + 2.3 * fk, slot = floor(uTime / T + fk * .37), u = fract(uTime / T + fk * .37);
          float th = h1(slot + fk * 17.) * 6.2832, size = .1 + .16 * h1(slot * 1.7 + fk);
          float env = smoothstep(0., .12, u) * (1. - smoothstep(.35, .95, u));
          float da = atan(sin(atan(e.y, e.x) - th), cos(atan(e.y, e.x) - th));
          vec2 q = vec2(da, (r - 1.) * .85);
          float ring = abs(length(q) - size * (.55 + .6 * u)) + .012 * snoise(vec3(q * 26., uTime * .4));
          col += vec3(1., .46, .3) * env * uFlare * (exp(-ring * ring * 5200.) * .9 + exp(-dot(q, q) * 70.) * .35);
        }
        gl_FragColor = vec4(col * smoothstep(${SPAN.toFixed(1)}, 2.2, r), 0.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SPAN * 2, SPAN * 2), material);
  mesh.renderOrder = 1;
  return {
    mesh,
    update({ strength, flare, color, radius }, time, camera) {
      mesh.visible = strength > 0.003 || flare > 0.003;
      if (!mesh.visible) return;
      mesh.scale.setScalar(radius);
      mesh.quaternion.copy(camera.quaternion);
      uniforms.uRight.value.set(1, 0, 0).applyQuaternion(camera.quaternion);
      uniforms.uUp.value.set(0, 1, 0).applyQuaternion(camera.quaternion);
      uniforms.uTime.value = time; uniforms.uStrength.value = strength; uniforms.uFlare.value = flare; uniforms.uColor.value.copy(color);
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}

// 호문쿨루스: 에타 카리나의 대분출이 남긴 아령 모양 성운. 두 개의 엽 + 적도면으로 튀어 나간 조각 + 바깥의 붉은 덩어리
export function createHomunculus() {
  const low = isSuperLowQuality();
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uGrow: { value: 0 } };
  const geo = new THREE.SphereGeometry(1, low ? 64 : 128, low ? 48 : 96);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const c = Math.abs(p.getY(i)), r = 0.05 + 0.95 * c ** 0.8;
    p.setXYZ(i, p.getX(i) * r * 1.12, p.getY(i) * r, p.getZ(i) * r * 1.12);
  }
  geo.computeVertexNormals();
  const lobes = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, ...ADD_ONLY, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN, vV, vP; ${NOISE_GLSL}
      void main(){ vP = position; float b = snoise(position * 7.) * .6 + snoise(position * 15.) * .4;
        vec3 p = position + normal * b * .03; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(p, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uOpacity; varying vec3 vN, vV, vP; ${NOISE_GLSL}
      void main(){ float mu = abs(dot(normalize(vN), normalize(vV)));
        // 표면은 꽃양배추처럼 울퉁불퉁한 먼지 덩어리와 그 사이의 검은 골
        float n = 1. - abs(snoise(vP * 6.5)), m = 1. - abs(snoise(vP * 14. + 4.)), f = snoise(vP * 30.);
        float cell = pow(n, 2.) * .62 + pow(m, 2.) * .38; float lane = mix(.3, 1., smoothstep(.12, .7, cell));
        float a = (.2 + .8 * pow(1. - mu, 1.5) * smoothstep(0., .22, mu)) * lane * (.85 + .25 * f);
        float r = length(vP);
        vec3 col = mix(vec3(1., .86, .72), vec3(.86, .52, .42), smoothstep(.25, 1., r));
        col = mix(col, vec3(.72, .66, 1.), .35 * smoothstep(.3, .8, snoise(vP * 3. + 9.)));
        gl_FragColor = vec4(col * a * uOpacity * mix(1.35, .72, r), 0.); }`,
  }));
  // 적도 치마: 별에서 곧게 뻗은 줄기들
  const skirt = new THREE.Mesh(new THREE.RingGeometry(0.06, 1, 128, 1), new THREE.ShaderMaterial({
    uniforms, ...ADD_ONLY, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float uOpacity; varying vec2 vP; ${NOISE_GLSL}
      void main(){ float r = length(vP); vec2 e = vP / r; float len = .45 + .5 * smoothstep(-.4, .7, snoise(vec3(e * 1.7, 3.)));
        float ray = smoothstep(.0, .9, snoise(vec3(e * 9., 1.)) * .6 + snoise(vec3(e * 21., r * 2.)) * .4 + .25);
        float a = ray * (1. - smoothstep(len * .6, len, r)) * smoothstep(.05, .16, r);
        gl_FragColor = vec4(mix(vec3(.75, .6, 1.), vec3(1., .5, .45), r) * a * uOpacity * .5, 0.); }`,
  }));
  skirt.rotation.x = -Math.PI / 2;
  // 더 빠르게 날아간 바깥 덩어리(질소가 많아 붉게 빛난다)
  const N = low ? 260 : 700, rnd = makeRandom(1843), pos = new Float32Array(N * 3), par = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const z = rnd() * 2 - 1, a = Math.floor(rnd() * 13) / 13 * 6.283 + (rnd() - 0.5) * 0.35, q = Math.sqrt(1 - z * z), r = 0.95 + 0.55 * rnd() ** 1.6;
    pos.set([q * Math.cos(a) * r, z * r * 0.95, q * Math.sin(a) * r], i * 3); par.set([rnd(), rnd()], i * 2);
  }
  const knotGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)).setAttribute("aR", new THREE.BufferAttribute(par, 2));
  const ku = { ...uniforms, uPix: { value: 1 } };
  const knots = new THREE.Points(knotGeo, new THREE.ShaderMaterial({
    uniforms: ku, ...ADD_ONLY,
    vertexShader: `attribute vec2 aR; uniform float uPix, uOpacity; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPix * (2. + 7. * aR.x * aR.x); vA = uOpacity * (.15 + .5 * aR.y); }`,
    fragmentShader: `varying float vA; void main(){ float d = 1. - length(gl_PointCoord - .5) * 2.; if (d < 0.) discard; gl_FragColor = vec4(vec3(1., .34, .26) * d * d * vA, 0.); }`,
  }));
  group.add(lobes, skirt, knots);
  group.rotation.set(0.5, 0, 0.62); // 축이 시선에서 비스듬하다
  group.visible = false;
  return {
    group,
    update({ size, opacity }, time, pix) {
      group.visible = opacity > 0.003 && size > 0.001;
      group.scale.setScalar(Math.max(size, 1e-4));
      uniforms.uTime.value = time; uniforms.uOpacity.value = opacity; ku.uPix.value = pix;
      skirt.scale.setScalar(0.72);
    },
    dispose() { for (const m of [lobes, skirt, knots]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

// 행성상 성운의 속 구조: 안쪽의 뜨거운 산소 거품(청록), 바깥의 옛 항성풍(옅은 붉은빛), 별빛에 깎이며 꼬리를 끄는 매듭들
export function createNebulaDetail() {
  const low = isSuperLowQuality();
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const shell = (radius, squash, color, edge, power, seed, gain) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, low ? 40 : 72, low ? 26 : 48), new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uC: { value: new THREE.Color(color) }, uE: { value: new THREE.Color(edge) } }, ...ADD_ONLY, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vN, vV, vP; ${NOISE_GLSL} void main(){ vP = normalize(position); vec3 p = position * (1. + .045 * snoise(vP * 2.2 + ${seed.toFixed(1)})); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(p, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uC, uE; varying vec3 vN, vV, vP; ${NOISE_GLSL}
        void main(){ float mu = abs(dot(normalize(vN), normalize(vV))), rim = pow(1. - mu, ${power.toFixed(1)}) * smoothstep(0., .32, mu) * 1.5;
          float n = snoise(vP * 3.4 + ${seed.toFixed(1)}) * .55 + snoise(vP * 8. + uTime * .01) * .3 + snoise(vP * 19.) * .15;
          float fil = smoothstep(-.35, .75, n); gl_FragColor = vec4(mix(uC, uE, rim) * (rim * .75 + .07) * ${gain.toFixed(2)} * (.3 + 1.1 * fil) * uOpacity, 0.); }`,
    }));
    m.scale.y = squash; group.add(m); return m;
  };
  const parts = [shell(0.6, 1.35, "#58e6da", "#a6fff0", 1.4, 3.1, 1), shell(0.82, 0.92, "#7ad98a", "#ffc27a", 1.9, 8.4, 0.8), shell(1.36, 0.96, "#7a3f8a", "#d0506a", 1.1, 15.7, 0.42)];
  parts[0].rotation.z = 0.5;
  const N = low ? 260 : 760, rnd = makeRandom(7293), pos = [], end = [];
  for (let i = 0; i < N; i++) {
    const a = rnd() * 6.2832, z = (rnd() * 2 - 1) * 0.75, q = Math.sqrt(1 - z * z), r = 0.6 + 0.16 * rnd(), len = 0.05 + 0.16 * rnd() ** 2, w = 0.4 + 0.6 * rnd();
    for (const e of [0, 1]) { const rr = r + len * e; pos.push(q * Math.cos(a) * rr, z * rr, q * Math.sin(a) * rr); end.push((1 - e) * w); }
  }
  const kGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("aE", new THREE.Float32BufferAttribute(end, 1));
  const knots = new THREE.LineSegments(kGeo, new THREE.ShaderMaterial({ uniforms, ...ADD_ONLY,
    vertexShader: "attribute float aE; varying float vE; void main(){ vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "uniform float uOpacity; varying float vE; void main(){ gl_FragColor = vec4(mix(vec3(.9, .3, .25), vec3(1., .82, .6), vE) * vE * uOpacity * .55, 0.); }" }));
  group.add(knots);
  group.visible = false;
  return {
    group,
    update({ size, opacity }, time) { group.visible = opacity > 0.003; group.scale.setScalar(size || 1); uniforms.uTime.value = time; uniforms.uOpacity.value = opacity; },
    dispose() { for (const m of [...parts, knots]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

// 블랙홀: 슈바르츠실트 시공간에서 빛의 경로를 거꾸로 따라가 그린다(길이 단위 = 사건의 지평선 반지름).
// 원반 뒤편이 위아래로 휘어 올라와 보이고, 다가오는 쪽이 더 밝으며, 뒤의 별빛은 고리로 늘어난다.
// sky({ uniforms, glsl })를 주면 만든 별 대신 실제 뒤 화면(backdrop 함수)을 휘어 보여 준다. holeLens가 0이면 휘지 않고 원반만 얹는다(샌드박스).
export function createLensedHole({ sky = null } = {}) {
  const steps = isSuperLowQuality() ? 44 : isLowQuality() ? 64 : 100, k = isSuperLowQuality() ? 0.2 : isLowQuality() ? 0.145 : 0.1;
  const REACH = 14, RS = 0.5; // RS: 그림자 반지름(2.6배)이 예전 검은 구보다 조금 크게 보이는 축척
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uScale: { value: 1 }, uAxis: { value: new THREE.Vector3(0, Math.cos(0.16), Math.sin(0.16)) }, ...sky?.uniforms };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform float uTime, uScale; uniform vec3 uCam, uCenter, uAxis; varying vec3 vW; ${NOISE_GLSL} ${sky?.glsl ?? ""}
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      vec3 stars(vec3 d){ vec3 c = vec3(0.); for (int l = 0; l < 2; l++) { vec3 q = d * (24. + 22. * float(l)), i = floor(q); float h = h3(i + float(l) * 9.); if (h > .93) { vec3 o = vec3(h3(i + 1.), h3(i + 2.), h3(i + 3.)) * .6 + .2; float s = length(q - i - o); c += mix(vec3(.7, .82, 1.), vec3(1., .85, .7), h3(i + 5.)) * smoothstep(.2, 0., s); } } return c; }
      vec4 disk(vec3 p, vec3 v){ float R = length(p); if (R < 3. || R > 11.) return vec4(0.);
        vec3 t = normalize(cross(uAxis, p)); vec3 ex = normalize(vec3(1., 0., 0.) - uAxis * uAxis.x), ez = cross(ex, uAxis);
        float a = atan(dot(p, ez), dot(p, ex)), w = 4.5 / pow(R, 1.5), tex = 0.;
        // 안쪽이 빠르게 도는 무늬. 한없이 감기지 않게 두 겹을 번갈아 되감는다
        for (int j = 0; j < 2; j++) { float ph = fract(uTime * .07 + .5 * float(j)); float b = a + w * (ph - .5) * 14.; tex += (1. - abs(2. * ph - 1.)) * (snoise(vec3(cos(b) * 2.2, sin(b) * 2.2, R * 1.6 + 7. * float(j))) * .6 + snoise(vec3(cos(b) * 5., sin(b) * 5., R * 4.2)) * .4); }
        float u = (R - 3.) / 8.; float dens = (.62 + .5 * tex) * smoothstep(0., .05, u) * pow(1. - u, 1.5);
        float beta = sqrt(.5 / (R - 1.)), g = sqrt(1. - 1.5 / R) / (1. + beta * dot(t, v)); // 다가오는 쪽은 밝고 희게, 멀어지는 쪽은 어둡고 붉게
        float heat = clamp((1. - u) * g, 0., 1.5);
        vec3 col = mix(vec3(.85, .2, .05), vec3(1., .58, .22), smoothstep(.1, .55, heat)); col = mix(col, vec3(1., .95, .88), smoothstep(.55, 1.15, heat));
        return vec4(col * max(0., dens) * g * g * g * 2.1, clamp(dens * 1.2, 0., .92)); }
      void main(){
        vec3 p = (uCam - uCenter) / uScale, v = normalize(vW - uCam);
        float b0 = dot(p, v), c0 = dot(p, p) - ${(REACH * REACH).toFixed(1)}, disc = b0 * b0 - c0; if (c0 > 0. && (disc < 0. || b0 > 0.)) discard;
        float impact = length(cross(p, v)); if (c0 > 0.) p += v * (-b0 - sqrt(disc));
        vec3 hv = cross(p, v); float h2 = dot(hv, hv); vec3 col = vec3(0.); float trans = 1.; bool fell = false; float side = dot(p, uAxis);
        for (int i = 0; i < ${steps}; i++) {
          float r2 = dot(p, p), r = sqrt(r2); if (r < 1.02 || (r < 1.42 && dot(p, v) < 0.)) { fell = true; break; } // 광자 구(1.5) 안으로 들어온 빛은 나오지 못한다
          if (r > ${REACH + 0.2} && dot(p, v) > 0.) break;
          float dt = max(.03, ${k.toFixed(3)} * r); vec3 prev = p;
          v += -1.5 * h2 * p / (r2 * r2 * r) * dt; p += v * dt;
          float s = dot(p, uAxis); if (s * side < 0.) { vec4 c = disk(mix(prev, p, side / (side - s)), normalize(v)); col += trans * c.rgb; trans *= 1. - c.a; } side = s; }
        if (length(p) < 1.6 && dot(p, v) < 0.) fell = true;
        float edge = 1. - smoothstep(8., 13., impact);
        ${sky ? `
        // 가장자리로 갈수록 휘어짐을 줄여 바깥 하늘과 이음매 없이 잇는다
        edge *= holeLens;
        if (!fell) col += trans * backdrop(normalize(mix(normalize(vW - uCam), normalize(v), edge)), uCam) * edge;
        float a = fell ? 1. : max(edge, 1. - trans);` : `
        if (!fell) col += trans * stars(normalize(v)) * .8 * edge;
        float a = fell ? 1. : (1. - trans) * .75;`}
        gl_FragColor = vec4(col, a); }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * REACH * RS, 2 * REACH * RS), material);
  mesh.frustumCulled = false;
  group.add(mesh);
  const parentTurn = new THREE.Quaternion();
  return {
    group,
    update(time, size, camera) {
      group.scale.setScalar(size);
      group.updateWorldMatrix(true, false);
      uniforms.uCenter.value.setFromMatrixPosition(group.matrixWorld);
      uniforms.uCam.value.copy(camera.position);
      uniforms.uScale.value = group.matrixWorld.getMaxScaleOnAxis() * RS;
      uniforms.uTime.value = time;
      mesh.quaternion.copy(group.getWorldQuaternion(parentTurn).invert()).multiply(camera.quaternion); // 부모가 돌고 있어도 카메라를 마주 본다
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}
