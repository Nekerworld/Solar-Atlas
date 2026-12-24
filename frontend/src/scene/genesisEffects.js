import * as THREE from "three";
import { createBaked, sharedBake } from "./genesisBake";

// Ashima 3D simplex noise (MIT)
export const NOISE_GLSL = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float a=0.5;float s=0.0;for(int i=0;i<4;i++){s+=a*snoise(p);p*=2.03;a*=0.5;}return s;}
`;

// 단계별 표면 특성: 쌀알무늬 크기(cells), 대비(contrast), 맥동(pulse, 지금은 쓰지 않아 0), 흑점(spots), 주변 먼지/바람(haze)
export function surfaceLook(state) {
  const key = state.stage.key;
  const t = state.temperature;
  const r = state.radius;
  const look = { wind: 0, windColor: [0.6, 0.75, 1], windSpeed: 1, corona: 0, flare: 0, cells: 9, contrast: 0.16, pulse: 0, pulseRate: 0, spots: 0, haze: 0, hazeColor: [1, 0.55, 0.3], flow: 0.05, limb: 0.6 };
  if (t > 9000) Object.assign(look, { cells: 6, contrast: 0.06, limb: 0.35, flow: 0.12 });
  if (key === "main" && state.mass < 0.5) Object.assign(look, { spots: 0.55, contrast: 0.12 });
  // 코로나와 플레어: 태양 같은 별은 빛줄기, 적색왜성은 잦고 큰 플레어, 뜨거운 별은 고른 빛줄기
  if (key === "main" || key === "blueDwarf") Object.assign(look, state.mass < 0.5 ? { corona: 0.35, flare: key === "main" ? 1 : 0.15 } : state.mass < 2 ? { corona: 0.75, flare: 0.4 } : { corona: 0.6 });
  if (["subgiant"].includes(key)) Object.assign(look, { cells: 6, contrast: 0.22 });
  if (["redGiant", "heliumFlash", "horizontalBranch", "blueLoop"].includes(key)) Object.assign(look, { cells: 3.2, contrast: 0.36, flow: 0.03, haze: key === "redGiant" ? 0 : 0.1 });
  // 거성의 느린 바람: 표면에서 먼지가 천천히 떠난다
  if (key === "agb") Object.assign(look, { cells: 2.2, contrast: 0.5, flow: 0.025, haze: 0, hazeColor: [0.9, 0.45, 0.25], wind: 0.45, windColor: [1, 0.5, 0.28], windSpeed: 0.35 });
  if (key === "redSupergiant") Object.assign(look, { cells: 1.7, contrast: 0.58, flow: 0.02, haze: 0, hazeColor: [1, 0.42, 0.22], wind: 0.35, windColor: [1, 0.42, 0.24], windSpeed: 0.3 });
  if (key === "lbv") Object.assign(look, { cells: 3, contrast: 0.2, haze: 0, hazeColor: [0.95, 0.55, 0.4] });
  // 볼프-레이에: 껍질(대기처럼 보임) 대신 표면에서 사방으로 뻗어 나가는 항성풍 줄기
  if (key === "wolfRayet") Object.assign(look, { cells: 7, contrast: 0.08, haze: 0, wind: 1, flow: 0.2 });
  if (key === "blueSupergiant") Object.assign(look, { haze: 0.2, hazeColor: [0.6, 0.75, 1] });
  // 중성자별: 자전이 보이도록 은은한 얼룩(뜨거운 자극 부근·지각 무늬)
  if (key === "neutronStar") Object.assign(look, { cells: 2.2, contrast: 0.09, spots: 0.18, flow: 0, limb: 0.35 });
  // 백색왜성: 돌릴 때 회전이 보이도록 아주 옅은 대기 얼룩
  if (key === "whiteDwarf" || key === "heliumWhiteDwarf") Object.assign(look, { cells: 3.5, contrast: 0.035, limb: 0.3, flow: 0.01 });
  if (key === "protostar") Object.assign(look, { spots: 0.35, contrast: 0.25, cells: 4 });
  // 주계열 전 수축 → 주계열: 표면 무늬를 단계 끝까지 서서히 주계열 모습으로 옮긴다(경계에서 튀지 않게)
  if (key === "preMain") {
    const k = Math.min(1, Math.max(0, state.fraction ?? 0));
    Object.assign(look, { spots: look.spots + (0.35 - look.spots) * (1 - k), contrast: look.contrast + (0.25 - look.contrast) * (1 - k), cells: look.cells + (4 - look.cells) * (1 - k) });
  }
  if (key === "planetaryNebula") Object.assign(look, { cells: 0, contrast: 0, limb: 0.25 });
  if (r > 300) look.cells *= 0.8;
  return look;
}

export const starVertex = `
  uniform float pulse;
  uniform float time;
  uniform float pulseRate;
  uniform vec3 lobeDir;
  uniform float lobeLen;
  uniform vec4 lobeShape; // 로슈 엽 반지름 비(부피 반지름 기준): 앞(L1)·뒤·옆(궤도면)·극
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  #include <clipping_planes_pars_vertex>
  void main() {
    vLocal = position;
    vec3 p = position * (1.0 + pulse * sin(time * pulseRate * 6.2831));
    // 로슈 엽을 채운 별: L1 쪽으로 뾰족하게 늘어난 물방울 모양(끝이 L1에 닿는다)
    // 로슈 엽을 채운 별: 실제 등퍼텐셜면처럼 대부분 둥글고, L1 근처만 뾰족하다
    vec3 nd = normalize(position);
    float d = dot(nd, lobeDir);
    float base = mix(lobeShape.z, lobeShape.w, nd.y * nd.y);
    float rr = d > 0.0 ? mix(base, lobeShape.x, pow(d, 9.0)) : mix(base, lobeShape.y, d * d);
    p *= mix(1.0, rr, lobeLen);
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    vView = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;

export const starFragment = `
  uniform vec3 tint;
  uniform float time;
  uniform float cells;
  uniform float contrast;
  uniform float spots;
  uniform float flow;
  uniform float limbStrength;
  uniform float whiten;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  #include <clipping_planes_pars_fragment>
  ${NOISE_GLSL}
  void main() {
    #include <clipping_planes_fragment>
    float mu = max(dot(normalize(vNormal), normalize(vView)), 0.0);
    float limb = mix(1.0, 0.35 + 0.65 * pow(mu, 0.6), limbStrength);
    vec3 p = normalize(vLocal);
    float g = 0.0;
    if (cells > 0.0) {
      // 쌀알무늬: 밝은 세포와 어두운 경계(절댓값 잡음의 능선)
      float n1 = snoise(p * cells + vec3(0.0, time * flow, 0.0));
      float n2 = snoise(p * cells * 2.3 - vec3(time * flow * 1.4));
      float ridge = 1.0 - abs(n1);
      g = (ridge * ridge - 0.55) * 1.4 + n2 * 0.35;
    }
    float s = 0.0;
    if (spots > 0.0) s = smoothstep(0.45, 0.75, snoise(p * 2.6 + vec3(time * 0.01))) * spots;
    vec3 base = mix(tint * 0.62, mix(tint, vec3(1.0), whiten), pow(mu, 1.3)) * 0.9;
    vec3 col = base * (1.0 + g * contrast) * (1.0 - s * 0.6);
    col *= limb;
    gl_FragColor = vec4(col, 1.0);
  }`;

// 바깥 먼지·항성풍 껍질(뒷면 가산 + 가장자리 강조)
export function createHaze(geometry) {
  const material = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
      void main(){ vLocal=position; vNormal=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vView=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `
      uniform vec3 color; uniform float strength; uniform float time;
      varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
      ${NOISE_GLSL}
      void main(){
        float mu = abs(dot(normalize(vNormal), normalize(vView)));
        float rim = pow(1.0 - mu, 2.2);
        float n = 0.6 + 0.4 * fbm(normalize(vLocal) * 3.0 + vec3(time * 0.02));
        gl_FragColor = vec4(color * rim * n * strength, 1.0);
      }`,
    ...ADD_ONLY, transparent: true, depthWrite: false, side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  return mesh;
}

// 껍질형 성운(행성상 성운, 초신성 잔해). 가장자리가 밝은 고리처럼 보인다.
export function createShell(geometry, kind) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      inner: { value: new THREE.Color(kind === "planetary" ? "#6fe3d4" : "#9fd0ff") },
      outer: { value: new THREE.Color(kind === "planetary" ? "#ff6f7d" : "#ff8a4a") },
      opacity: { value: 0 }, time: { value: 0 }, seed: { value: kind === "planetary" ? 1.7 : 7.3 },
      filaments: { value: kind === "planetary" ? 0.35 : 1 },
      bipolar: { value: kind === "planetary" ? 0.35 : 0 },
    },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
      void main(){ vLocal=position; vNormal=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vView=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `
      uniform vec3 inner; uniform vec3 outer; uniform float opacity; uniform float time; uniform float seed;
      uniform float filaments; uniform float bipolar;
      varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
      ${NOISE_GLSL}
      void main(){
        float mu = abs(dot(normalize(vNormal), normalize(vView)));
        vec3 p = normalize(vLocal);
        float shell = pow(1.0 - mu, 2.4);
        float lobes = 1.0 - bipolar * (1.0 - abs(p.y)) * 0.8;
        float n = fbm(p * 4.0 + seed + vec3(time * 0.01));
        float fil = mix(1.0, smoothstep(-0.1, 0.5, n) * 1.6, filaments);
        vec3 col = mix(inner, outer, smoothstep(0.25, 0.9, shell + n * 0.2));
        float a = (shell * 0.95 + (1.0 - shell) * 0.035) * fil * lobes * opacity;
        gl_FragColor = vec4(col * a, 1.0);
      }`,
    ...ADD_ONLY, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  return mesh;
}

// 항성풍 줄기: 표면에서 나와 바깥으로 흘러가며 옅어지는 짧은 빛줄기들(반지름 1 기준)
export function createWind(count = 900) {
  const dir = [], phase = [], end = [];
  let seed = 9137;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, q = Math.sqrt(1 - z * z);
    const d = [q * Math.cos(a), q * Math.sin(a), z];
    const ph = rnd(), sp = 0.7 + rnd() * 0.6;
    for (const e of [0, 1]) { dir.push(...d); phase.push(ph, sp); end.push(e); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(dir, 3));
  geometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(phase, 2));
  geometry.setAttribute("aEnd", new THREE.Float32BufferAttribute(end, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.6, 0.75, 1) }, uStrength: { value: 1 } },
    vertexShader: `attribute vec2 aPhase; attribute float aEnd; uniform float uTime; varying float vA;
      void main(){ float u = fract(uTime * 0.12 * aPhase.y + aPhase.x);
        float r = 1.02 + u * 1.9 + aEnd * (0.06 + 0.3 * u);
        vA = pow(1.0 - u, 1.6) * smoothstep(0.0, 0.08, u) * mix(0.0, 1.0, aEnd); // 바깥 끝(머리)이 밝고 안쪽 꼬리가 옅다 = 별에서 나가는 방향
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position * r, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uStrength * 0.55, 0.0); }`,
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, material, dispose() { geometry.dispose(); material.dispose(); } };
}

// 펄서: 자기축(자전축에서 기울어짐)을 따라 뻗는 두 줄기 빔과, 자극을 잇는 은은한 쌍극자 자기장선.
// 투명 캔버스 위라 덧셈만 하는 혼합(알파는 건드리지 않음)으로 그려야, 흐려질 때 검게 남지 않고 그대로 사라진다
const ADD_ONLY = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export function createPulsar(starRadius = 1 / 14) {
  const group = new THREE.Group();
  const beamGeometry = new THREE.ConeGeometry(0.22, 2.4, 24, 1, true);
  beamGeometry.translate(0, -1.2, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 1 } },
    vertexShader: `varying float vY; void main(){ vY = -position.y / 2.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float opacity; varying float vY; void main(){ float a = (1.0 - vY) * (1.0 - vY) * 0.5 * opacity; gl_FragColor = vec4(vec3(0.6,0.8,1.0) * a, 1.0); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD_ONLY,
  });
  const up = new THREE.Mesh(beamGeometry, material);
  const down = new THREE.Mesh(beamGeometry, material);
  up.rotation.x = Math.PI;
  const axis = new THREE.Group();
  axis.add(up, down);
  // 자기장선: r = L·sin²θ (θ는 자기축에서 잰 각). 표면에서 나와 반대 자극으로 들어간다
  const pos = [], fade = [];
  const SEG = 64;
  for (const L of [3.2, 5.2]) {
    const L0 = L * starRadius;
    const th0 = Math.asin(Math.sqrt(Math.min(1, 1.02 / L)));
    for (let k = 0; k < 6; k++) {
      const ph = (k / 6) * Math.PI * 2 + (L > 4 ? Math.PI / 6 : 0);
      for (let i = 0; i < SEG; i++) {
        for (const j of [i, i + 1]) {
          const th = th0 + (Math.PI - 2 * th0) * (j / SEG);
          const r = L0 * Math.sin(th) ** 2;
          pos.push(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph));
          fade.push(1 - 0.65 * (r / L0));
        }
      }
    }
  }
  const fieldGeometry = new THREE.BufferGeometry();
  fieldGeometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  fieldGeometry.setAttribute("aFade", new THREE.Float32BufferAttribute(fade, 1));
  const fieldMaterial = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 1 } },
    vertexShader: `attribute float aFade; varying float vF; void main(){ vF = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float opacity; varying float vF; void main(){ gl_FragColor = vec4(vec3(0.55,0.75,1.0) * 0.32 * vF * opacity, 1.0); }`,
    transparent: true, depthWrite: false, ...ADD_ONLY,
  });
  const field = new THREE.LineSegments(fieldGeometry, fieldMaterial);
  field.frustumCulled = false;
  axis.add(field);
  axis.rotation.z = 0.5;
  group.add(axis);
  return {
    group, material, fieldMaterial,
    setOpacity(beam, fieldOp = beam) { material.uniforms.opacity.value = beam; fieldMaterial.uniforms.opacity.value = fieldOp; },
    update(time, size) { group.rotation.y = time * 3.2; group.scale.setScalar(size); },
    dispose() { beamGeometry.dispose(); material.dispose(); fieldGeometry.dispose(); fieldMaterial.dispose(); },
  };
}

// 태양 크기 비교용 점선 원(카메라를 향함)
export function createReferenceRing() {
  const points = Array.from({ length: 129 }, (_, i) => {
    const a = i / 128 * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
  });
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineDashedMaterial({ color: 0xffc38f, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.55, depthTest: false });
  const line = new THREE.Line(geometry, material);
  line.computeLineDistances();
  line.renderOrder = 5;
  return { line, dispose() { geometry.dispose(); material.dispose(); } };
}

// 별의 탄생: 분자운 붕괴 → 회전 원반 → 고리와 미행성. 위치는 정점 셰이더에서 계산(GPU 입자).
export function createNursery(count = 14000) {
  const seeds = new Float32Array(count * 4);
  let s = 9127;
  const rand = () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, collapse: { value: 0 }, envelope: { value: 0 }, rings: { value: 0 }, fade: { value: 1 },
      cloudRadius: { value: 7 }, inner: { value: 0.6 }, outer: { value: 3 }, pixel: { value: 1 }, scale: { value: 1 }, // scale: 장면을 통째로 줄여 쓸 때 점 크기도 함께 줄인다
    },
    vertexShader: `
      attribute vec4 seed;
      uniform float time; uniform float collapse; uniform float envelope; uniform float rings; uniform float fade;
      uniform float cloudRadius; uniform float inner; uniform float outer; uniform float pixel; uniform float scale;
      varying vec3 vColor; varying float vAlpha;
      const float TAU = 6.2831853;
      void main() {
        // 분자운: 난류가 있는 덩어리진 구름
        float th = seed.x * TAU; float ph = acos(seed.y * 2.0 - 1.0);
        vec3 dir = vec3(sin(ph) * cos(th), cos(ph), sin(ph) * sin(th));
        float rc = cloudRadius * pow(seed.z, 0.5);
        vec3 turb = vec3(sin(dir.y * 7.0 + seed.w * 6.0), sin(dir.z * 6.0 + seed.x * 5.0), sin(dir.x * 8.0 + seed.z * 4.0)) * 0.18 * rc;
        vec3 cloud = dir * rc + turb;
        // 원반: 케플러 회전, 안쪽이 빠르다
        float u = pow(seed.z, 0.75);
        float rd = mix(inner, outer, u);
        float ring = floor(log(rd / inner) / log(1.55) + 0.5);
        float rr = inner * pow(1.55, ring);
        rd = mix(rd, rr + (seed.w - 0.5) * 0.08 * rr, rings * 0.75);
        float omega = 0.9 / pow(rd / inner, 1.5);
        float ang = th + time * omega;
        float clump = rings * smoothstep(0.55, 1.0, sin(th * 3.0 + ring * 1.7) * 0.5 + 0.5);
        ang = mix(ang, ang - (fract(th * 0.477) - 0.5) * 0.9, clump);
        float h = (seed.w - 0.5) * 0.18 * rd * (1.0 - rings * 0.7);
        vec3 disk = vec3(cos(ang) * rd, h, sin(ang) * rd);
        // 붕괴: 바깥부터 늦게 떨어져 회전하며 납작해진다
        float c = smoothstep(seed.z * 0.55, seed.z * 0.55 + 0.45, collapse);
        float spin = c * (1.0 - c) * 3.0;
        vec3 mid = mix(cloud, disk, c);
        mid.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * mid.xz;
        vec3 p = mid;
        // 원시별의 먼지 껍질(포락선)
        float envMask = step(0.82, seed.y);
        p = mix(p, dir * (inner * 1.2 + seed.z * outer * 0.55), envMask * envelope);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float radial = clamp(length(p.xz) / outer, 0.0, 1.0);
        vec3 hot = vec3(1.0, 0.82, 0.55); vec3 dust = vec3(0.55, 0.36, 0.42); vec3 cold = vec3(0.42, 0.33, 0.55);
        vColor = mix(mix(cold, dust, c), mix(hot, dust, smoothstep(0.0, 0.6, radial)), c);
        vColor = mix(vColor, vec3(0.85, 0.5, 0.32), envMask * envelope);
        vAlpha = fade * mix(0.7, 0.85, c) * (1.0 - envMask * (1.0 - envelope) * c) * (0.6 + clump * 0.8);
        gl_PointSize = clamp((1.6 + clump * 2.2) * pixel * scale * 38.0 / -mv.z, 1.2, 7.0 * pixel);
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d));
        gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
      }`,
    ...ADD_ONLY, transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1;
  return { points, uniforms: material.uniforms, dispose() { geometry.dispose(); material.dispose(); } };
}

// 뭉게구름 조각 그림: 4×4칸에 서로 다른 조각 16장을 구워 둔다. 점마다 한 장을 골라 돌려 붙인다
const mistSheet = sharedBake(() => createBaked(`${NOISE_GLSL}
  vec4 bake(vec2 uv){ vec2 t = floor(uv * 4.), q = (fract(uv * 4.) - .5) * 2.; float d = length(q); vec2 s = fract(sin(vec2(dot(t, vec2(12.99, 78.23)), dot(t, vec2(39.35, 11.14)))) * 43758.55) * 30.;
    float n = snoise(vec3(q * 1.7 + s, 0.)) * .6 + snoise(vec3(q * 4.1 - s, 2.)) * .3;
    return vec4(pow(max(0., 1. - d), 1.4) * smoothstep(-.35, .75, n)); }`, 1024, 1024));

// 분자운의 옅은 가스: 얼룩진 큰 점들을 겹쳐 구름처럼 보이게 한다. 붕괴하면 안쪽으로 모이며 사라진다
export function createCloudMist({ seed = 41, count = 260, colors = ["#5d4a8c", "#b5604e"] } = {}) {
  const at = new Float32Array(count * 3), par = new Float32Array(count * 3);
  let s = seed * 9176 + 13;
  const rand = () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
  // 덩어리 몇 개를 중심으로 모아 둔다(고른 공이 아니라 뭉게구름)
  const lumps = Array.from({ length: 9 }, () => { const z = rand() * 2 - 1, a = rand() * Math.PI * 2, q = Math.sqrt(1 - z * z), r = 0.25 + rand() * 0.5; return [q * Math.cos(a) * r, z * r * 0.75, q * Math.sin(a) * r]; });
  for (let i = 0; i < count; i++) {
    const l = lumps[Math.floor(rand() * lumps.length)], z = rand() * 2 - 1, a = rand() * Math.PI * 2, q = Math.sqrt(1 - z * z), r = 0.42 * Math.cbrt(rand());
    at.set([l[0] + q * Math.cos(a) * r, l[1] + z * r * 0.8, l[2] + q * Math.sin(a) * r], i * 3);
    par.set([rand(), rand(), rand()], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geometry.setAttribute("aS", new THREE.BufferAttribute(par, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const uniforms = { time: { value: 0 }, pixel: { value: 1 }, scale: { value: 1 }, collapse: { value: 0 }, fade: { value: 0 }, radius: { value: 7 },
    cA: { value: new THREE.Color(colors[0]) }, cB: { value: new THREE.Color(colors[1]) }, sheet: { value: null } };
  const sheet = mistSheet();
  uniforms.sheet.value = sheet.texture;
  const material = new THREE.ShaderMaterial({
    uniforms, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aS; uniform float time, pixel, scale, collapse, fade, radius; uniform vec3 cA, cB; varying vec3 vC; varying float vA; varying vec4 vS;
      void main(){
        float c = smoothstep(aS.z * .5, aS.z * .5 + .5, collapse);
        vec3 p = position * radius * mix(1., .1, c); p.y *= mix(1., .3, c);
        p += radius * .012 * sin(time * .12 + aS * 20.);
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = min(radius * scale * (.3 + .5 * aS.x) * mix(1., .35, c) * pixel * 912. / max(.3, -mv.z), 480.);
        vC = mix(cA, cB, smoothstep(.2, .9, aS.y + (.35 - length(position)) * .5)); vA = fade * (1. - smoothstep(.55, 1., c)) * (.15 + .16 * aS.y) * smoothstep(.2, 1.2, -mv.z);
        float t = floor(fract(aS.x * 57.3) * 16.), r = aS.y * 91.; vS = vec4(mod(t, 4.), floor(t / 4.), cos(r), sin(r)); }`,
    fragmentShader: `uniform sampler2D sheet; varying vec3 vC; varying float vA; varying vec4 vS;
      void main(){ vec2 q = (gl_PointCoord - .5) * 2.; float d = length(q); if (d > 1.) discard;
        q = mat2(vS.z, vS.w, -vS.w, vS.z) * q;
        gl_FragColor = vec4(vC, texture2D(sheet, (vS.xy + q * .496 + .5) / 4.).r * vA); }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, uniforms, update(o) { for (const k in o) uniforms[k].value = o[k]; }, dispose() { geometry.dispose(); material.dispose(); sheet.dispose(); } };
}

// 원시별 쌍극 제트
export function createJets() {
  const geometry = new THREE.CylinderGeometry(0.02, 0.12, 2, 16, 1, true);
  geometry.translate(0, 1, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying float vY; void main(){ vY = position.y / 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float opacity; uniform float time; varying float vY;
      void main(){ float knots = 0.6 + 0.4 * sin(vY * 30.0 - time * 6.0); float a = (1.0 - vY) * knots * opacity * 0.55; gl_FragColor = vec4(vec3(1.0, 0.72, 0.5) * a, 1.0); }`,
    ...ADD_ONLY, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const up = new THREE.Mesh(geometry, material);
  const down = new THREE.Mesh(geometry, material);
  down.rotation.x = Math.PI;
  const group = new THREE.Group();
  group.add(up, down);
  return { group, material, dispose() { geometry.dispose(); material.dispose(); } };
}
