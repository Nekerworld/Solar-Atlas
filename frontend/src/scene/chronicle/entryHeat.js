// 대기권 진입열: 기체 앞에 눌린 공기가 달아올라 생기는 플라스마를 모형의 실제 형상에서 만들어 낸다.
//  - 막(sheath): 기체 표면을 겹겹이 뒤로 밀어낸 껍질. 바람받이 면과 어깨에서 벗겨져 뒤로 흐르는 불꽃이 된다
//  - 충격파(shock)·꼬리(wake)·불티(sparks)·번짐(halo): 바람 방향에 맞춰 놓는 공통 형상
//  - 표면(skin): 원래 재질의 발광에 더해 바람받이 면이 달아오른다
// 모형을 복제(clone)해도 재질과 유니폼을 함께 쓰므로, 값은 setEntryHeat로 한 번만 바꾸면 된다.
import * as THREE from "three";
import { isLowQuality } from "../../data/preferences";

// 꼬리 → 중간 → 뜨거운 곳 → 가장 뜨거운 곳
export const HEAT_PALETTES = {
  orbital: ["#a31c08", "#ff4d10", "#ffa62e", "#fff0bd"],  // 지구 저궤도 귀환: 주황
  burnup: ["#6b2508", "#e0641a", "#ffb256", "#fff0cf"],  // 부서지며 타는 위성: 금속이 섞인 호박색
  lunar: ["#a82a16", "#ff6a26", "#ffcf70", "#fffbee"],    // 달·행성에서 돌아온 빠른 귀환: 더 희다
  starship: ["#6d2478", "#ee4f86", "#ffa878", "#fff1e4"], // 스타십 중계 화면의 분홍·보라
  mars: ["#9a3018", "#ff6b2c", "#ffbd70", "#fff1da"],
  venus: ["#b04212", "#ff8f30", "#ffdb80", "#ffffff"],
  jupiter: ["#4a49b8", "#8fa6ff", "#dfe9ff", "#ffffff"],  // 수소·헬륨: 푸른 흰빛
  titan: ["#4f38a0", "#a275de", "#ffc59c", "#fff4e8"],    // 질소·메탄: 사이안 분자의 보랏빛
};

export const NOISE = `
float ehHash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ehNoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ehHash(i), ehHash(i + vec3(1,0,0)), f.x), mix(ehHash(i + vec3(0,1,0)), ehHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(ehHash(i + vec3(0,0,1)), ehHash(i + vec3(1,0,1)), f.x), mix(ehHash(i + vec3(0,1,1)), ehHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const RAMP = `
uniform vec3 cTail; uniform vec3 cMid; uniform vec3 cHot; uniform vec3 cCore;
vec3 ehRamp(float t){ return t < 0.4 ? mix(cTail, cMid, max(t, 0.0) / 0.4) : t < 0.75 ? mix(cMid, cHot, (t - 0.4) / 0.35) : mix(cHot, cCore, min(1.0, (t - 0.75) / 0.25)); }
`;
const VERT_HEAD = "#include <common>\n#include <logdepthbuf_pars_vertex>\n";
const FRAG_HEAD = "#include <common>\n#include <logdepthbuf_pars_fragment>\n";

// ── 형상 굽기: 보이는 메시를 한 덩어리로 모으고 격자로 솎는다(겹겹이 그려도 가볍게)
const vertex = new THREE.Vector3();
export function bakeShell(root, windward, resolution = 64, accept = () => true) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const matrix = new THREE.Matrix4();
  const meshes = [];
  const box = new THREE.Box3();
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position || !accept(mesh)) return;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (material?.blending === THREE.AdditiveBlending) return;
    meshes.push(mesh);
    mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox.clone().applyMatrix4(matrix.multiplyMatrices(inverse, mesh.matrixWorld)));
  });
  const size = box.isEmpty() ? new THREE.Vector3(1, 1, 1) : box.getSize(new THREE.Vector3());
  const cell = Math.max(size.x, size.y, size.z) / resolution;
  const cells = new Map();
  const position = [];
  const normal = [];
  const count = [];
  const index = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const slot = (p, side) => {
    const key = `${Math.round((p.x - box.min.x) / cell)},${Math.round((p.y - box.min.y) / cell)},${Math.round((p.z - box.min.z) / cell)},${side}`;
    let i = cells.get(key);
    if (i === undefined) {
      i = count.length;
      cells.set(key, i);
      count.push(0); position.push(0, 0, 0); normal.push(0, 0, 0);
    }
    return i;
  };
  const add = (i, p, area) => {
    count[i]++;
    position[i * 3] += p.x; position[i * 3 + 1] += p.y; position[i * 3 + 2] += p.z;
    normal[i * 3] += area.x; normal[i * 3 + 1] += area.y; normal[i * 3 + 2] += area.z;
  };
  for (const mesh of meshes) {
    matrix.multiplyMatrices(inverse, mesh.matrixWorld);
    const { position: source } = mesh.geometry.attributes;
    const order = mesh.geometry.index;
    const total = order ? order.count : source.count;
    const at = (i, out) => out.fromBufferAttribute(source, order ? order.getX(i) : i).applyMatrix4(matrix);
    for (let i = 0; i + 2 < total; i += 3) {
      at(i, a); at(i + 1, b); at(i + 2, c);
      n.crossVectors(vertex.subVectors(b, a), c.clone().sub(a));
      // 얇은 날개의 위아래 면이 한 칸에 합쳐져 법선이 지워지지 않게 바람받이/그늘로 나눈다
      const side = n.dot(windward) >= 0 ? 1 : 0;
      const ia = slot(a, side), ib = slot(b, side), ic = slot(c, side);
      add(ia, a, n); add(ib, b, n); add(ic, c, n);
      if (ia !== ib && ib !== ic && ia !== ic) index.push(ia, ib, ic);
    }
  }
  for (let i = 0; i < count.length; i++) {
    const k = 1 / count[i];
    position[i * 3] *= k; position[i * 3 + 1] *= k; position[i * 3 + 2] *= k;
    vertex.set(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]);
    if (vertex.lengthSq() < 1e-20) vertex.copy(windward);
    vertex.normalize().toArray(normal, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return { geometry, box, size };
}

export function additive(uniforms, vertexShader, fragmentShader, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT_HEAD + vertexShader, fragmentShader: FRAG_HEAD + RAMP + fragmentShader,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    // 빛을 더하면서 뒤를 조금 가린다: 파란 하늘 위에서도 주황이 분홍으로 바뀌지 않는다
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...extra });
}

function sheathMesh(shell, uniforms, layers, glow) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = shell.index;
  geometry.attributes.position = shell.attributes.position;
  geometry.attributes.normal = shell.attributes.normal;
  geometry.setAttribute("layer", new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => (i + 0.35) / layers), 1));
  geometry.instanceCount = layers;
  const mesh = new THREE.Mesh(geometry, additive({ ...uniforms, gain: { value: glow / layers } }, `
    ${NOISE}
    attribute float layer;
    uniform vec3 wind; uniform float size; uniform float heat; uniform float time; uniform float tail;
    varying float vS; varying float vBorn; varying float vW; varying vec3 vP; varying vec3 vN; varying vec3 vView;
    void main(){
      vec3 n = normalize(normal);
      float w = dot(n, wind);
      // 층이 끊임없이 뒤로 흘러가 겹친 자국(띠)이 보이지 않는다
      float s = fract(layer + time * 0.7 + 0.05 * ehNoise(position / size * 9.0));
      vBorn = smoothstep(0.0, 0.07, s);
      vec3 q = position / size;
      vec3 across = q - wind * dot(q, wind);
      // 자리마다 다른 길이로 늘어나 막이 아니라 갈라진 불꽃 줄기로 보인다
      float reach = 0.35 + 1.15 * ehNoise(across * 13.0 + wind * time * 2.6);
      float drift = tail * size * (0.16 * s + 1.0 * s * s) * reach * (0.45 + 0.55 * heat);
      vec3 side = n - wind * w;
      vec3 wave = vec3(ehNoise(q * 5.0 + time * 3.1), ehNoise(q * 5.0 + 17.0 + time * 2.7), ehNoise(q * 5.0 + 31.0 - time * 2.9)) - 0.5;
      vec3 p = position + n * size * 0.010 + wind * max(w, 0.0) * size * 0.028 * (1.0 - s) + side * size * (0.02 + 0.07 * s) + wave * size * 0.09 * s - wind * drift;
      vS = s; vW = w; vP = q;
      vN = normalMatrix * n;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`, `
    ${NOISE}
    uniform vec3 wind; uniform float heat; uniform float time; uniform float gain;
    varying float vS; varying float vBorn; varying float vW; varying vec3 vP; varying vec3 vN; varying vec3 vView;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 across = vP - wind * dot(vP, wind);
      float streak = ehNoise(across * 34.0 + wind * (dot(vP, wind) * 5.0 + vS * 4.0 + time * 7.0));
      streak = mix(0.55, 0.06 + 2.1 * streak * streak * streak, min(1.0, 0.3 + 1.6 * vS));
      float born = smoothstep(-0.7, 0.3, vW);
      float fade = pow(1.0 - vS, 2.0) * mix(1.0, 0.34, smoothstep(0.02, 0.3, vS));
      // 기체에 붙은 안쪽 막은 옆에서 볼수록 두껍다: 윤곽을 따라 밝은 테두리가 선다
      float rim = pow(1.0 - abs(dot(normalize(vN), vView)), 1.6);
      float a = heat * born * fade * mix(streak * (0.35 + 1.5 * rim), streak, smoothstep(0.0, 0.45, vS)) * gain * vBorn;
      float t = heat * (1.02 - 0.72 * vS) * (0.55 + 0.45 * smoothstep(-0.4, 0.9, vW));
      gl_FragColor = vec4(ehRamp(t) * a, min(1.0, a * 0.42));
    }`));
  mesh.name = "entry_sheath";
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

// 바람 축이 +Y(앞), 반지름 1인 공통 형상. 뒤쪽은 -Y
function lathe(rows, segments) {
  return new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), segments);
}
function shockGeometry() {
  // 앞에 떨어져 선 둥근 충격파가 어깨를 감싸고 뒤로 벌어진다
  const rows = [];
  for (let i = 0; i <= 40; i++) {
    const x = 5.4 * (i / 40) ** 2;
    rows.push([1.18 * Math.tanh(2.3 * Math.sqrt(x)) + 0.15 * x, 0.17 - x]);
  }
  return lathe(rows, 72);
}
function wakeGeometry() {
  const rows = [];
  for (let i = 0; i <= 36; i++) {
    const x = (i / 36) ** 1.6;
    rows.push([0.86 - 0.3 * Math.sin(Math.min(1, x * 5) * Math.PI / 2) + 0.62 * x, -0.25 - 13 * x]);
  }
  return lathe(rows, 48);
}
const FLOW_VERT = `
  varying vec3 vN; varying vec3 vView; varying vec3 vP; varying float vU;
  void main(){
    vU = uv.y; vP = position; vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }`;

function flowMeshes(uniforms, { sparks }) {
  const group = new THREE.Group();
  group.name = "entry_flow";
  const shock = new THREE.Mesh(shockGeometry(), additive({ ...uniforms }, FLOW_VERT, `
    ${NOISE}
    uniform float heat; uniform float time; uniform float shock;
    varying vec3 vN; varying vec3 vView; varying vec3 vP; varying float vU;
    void main(){
      #include <logdepthbuf_fragment>
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.2);
      float back = max(0.0, 0.17 - vP.y);
      float ang = atan(vP.x, vP.z);
      float streak = ehNoise(vec3(cos(ang) * 7.0, sin(ang) * 7.0, back * 1.6 - time * 6.0));
      float front = exp(-back * 0.95);
      float a = heat * shock * (rim * (0.30 + 0.95 * front) + 0.20 * exp(-back * 2.6)) * mix(1.0, 0.35 + 1.1 * streak, smoothstep(0.1, 1.2, back));
      a *= 1.0 - smoothstep(2.6, 5.4, back);
      float t = heat * (0.30 + 0.72 * front) * (0.75 + 0.3 * streak);
      gl_FragColor = vec4(ehRamp(t) * a, min(1.0, a * 0.55));
    }`));
  shock.name = "entry_shock";
  const wake = new THREE.Mesh(wakeGeometry(), additive({ ...uniforms }, FLOW_VERT, `
    ${NOISE}
    uniform float heat; uniform float time; uniform float tail;
    varying vec3 vN; varying vec3 vView; varying vec3 vP; varying float vU;
    void main(){
      #include <logdepthbuf_fragment>
      float thick = pow(abs(dot(normalize(vN), normalize(vView))), 1.7);
      float back = -0.25 - vP.y;
      float ang = atan(vP.x, vP.z);
      vec3 ring = vec3(cos(ang), sin(ang), 0.0);
      float streak = ehNoise(ring * 5.0 + vec3(0.0, 0.0, back * 0.8 - time * 5.0)) * 0.6 + ehNoise(ring * 13.0 + vec3(3.0, 1.0, back * 1.3 - time * 9.0)) * 0.55;
      float fade = exp(-back * 0.34) * smoothstep(0.0, 0.5, back) * (1.0 - smoothstep(8.0, 13.0, back));
      float a = heat * tail * 0.34 * thick * fade * streak * streak * 1.8;
      float t = heat * (0.12 + 0.62 * exp(-back * 0.45)) * (0.5 + 0.7 * streak);
      gl_FragColor = vec4(ehRamp(t) * a, min(1.0, a * 0.55));
    }`));
  wake.name = "entry_wake";
  // 번짐: 기체 뒤에서 새어 나오는 빛. 기체가 앞을 가려 가장자리만 밝아진다
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), additive({ ...uniforms }, `
    uniform float haloSize; varying vec2 vQ;
    void main(){
      vQ = position.xy;
      vec4 mv = modelViewMatrix * vec4(0.0, 0.08, 0.0, 1.0);
      float s = length(modelViewMatrix[0].xyz);
      mv.xy += position.xy * s * haloSize;
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`, `
    uniform float heat; varying vec2 vQ;
    void main(){
      #include <logdepthbuf_fragment>
      float r = length(vQ);
      if (r > 1.0) discard;
      float a = heat * heat * (0.42 * exp(-r * r * 9.0) + 0.13 * (1.0 - r) * (1.0 - r));
      gl_FragColor = vec4(ehRamp(0.38 + 0.42 * exp(-r * r * 7.0)) * a, a * 0.4);
    }`));
  halo.name = "entry_halo";
  halo.frustumCulled = false;

  const count = sparks;
  const seeds = new Float32Array(count * 4);
  let seed = 11;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count * 4; i++) seeds[i] = rnd();
  const dots = new THREE.BufferGeometry();
  dots.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  dots.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  const embers = new THREE.Points(dots, additive({ ...uniforms }, `
    attribute vec4 seed; uniform float time; uniform float heat; uniform float viewport; uniform float ember;
    varying float vA; varying float vT;
    void main(){
      float life = fract(seed.w + time * (0.55 + 0.7 * seed.z));
      float ang = seed.x * 6.2832;
      float r = (0.55 + 0.5 * sqrt(seed.y)) * (1.0 + 0.55 * life);
      vec3 p = vec3(cos(ang) * r, -0.5 - life * life * 15.0 - life * 1.5, sin(ang) * r);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float s = length(modelViewMatrix[0].xyz) * (0.007 + 0.02 * seed.z * seed.z * seed.z);
      gl_PointSize = clamp(s * projectionMatrix[1][1] * viewport * 0.5 / max(1e-9, -mv.z), 1.2, 9.0);
      vT = 1.0 - life; vA = heat * ember * smoothstep(0.0, 0.05, life) * (1.0 - life) * step(0.25, heat + seed.y * 0.4);
      #include <logdepthbuf_vertex>
    }`, `
    varying float vA; varying float vT;
    void main(){
      #include <logdepthbuf_fragment>
      vec2 c = gl_PointCoord * 2.0 - 1.0; float r = dot(c, c);
      if (r > 1.0) discard;
      float a = vA * (1.0 - r);
      gl_FragColor = vec4(ehRamp(0.35 + 0.6 * vT) * a * 1.5, a * 0.5);
    }`));
  embers.name = "entry_embers";
  embers.frustumCulled = false;
  group.add(halo, wake, shock, embers);
  for (const child of group.children) child.renderOrder = 3;
  return group;
}

// ── 표면이 달아오르는 빛: 원래 재질의 발광에 더한다
function heatSkin(root, uniforms, accept = () => true) {
  // 같은 파일에서 나온 다른 부품과 재질을 나눠 쓰지 않도록 복제한 뒤 고친다
  const patched = new Map();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const size = uniforms.size.value;
  // 기체 좌표를 정점에 구워 둔다: 장면이 1e-6배라 셰이더 안에서 월드 좌표로 구하면 정밀도가 모자란다
  const bakePosition = mesh => {
    const source = mesh.geometry.attributes.position;
    const geometry = new THREE.BufferGeometry();
    geometry.copy(mesh.geometry);
    const matrix = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    const data = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++) vertex.fromBufferAttribute(source, i).applyMatrix4(matrix).divideScalar(size).toArray(data, i * 3);
    geometry.setAttribute("ehPosition", new THREE.BufferAttribute(data, 3));
    mesh.geometry = geometry;
  };
  const patch = source => {
    if (!source?.isMeshStandardMaterial) return source;
    if (patched.has(source)) return patched.get(source);
    const material = source.clone();
    patched.set(source, material);
    const previous = source.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous?.call(material, shader, renderer);
      Object.assign(shader.uniforms, { ehSkin: uniforms.skin, ehWind: uniforms.windWorld, ehMid: uniforms.skinMid, ehHot: uniforms.skinHot, ehFlow: uniforms.wind, ehFront: uniforms.front, ehChar: uniforms.char });
      shader.vertexShader = `attribute vec3 ehPosition; varying vec3 vEh;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvEh = ehPosition;");
      shader.fragmentShader = `uniform float ehSkin; uniform vec3 ehWind; uniform vec3 ehMid; uniform vec3 ehHot; uniform vec3 ehFlow; uniform float ehFront; uniform float ehChar; varying vec3 vEh;\n${NOISE}\n${shader.fragmentShader}`
        // 열을 받은 자리는 그을린다: 어둡고 거칠어진다
        .replace("#include <color_fragment>", `#include <color_fragment>
        float ehBurn = ehChar * (0.45 + 0.55 * ehNoise(vEh * 9.0 - ehFlow * dot(vEh, ehFlow) * 6.0));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.30, 0.26, 0.23), ehBurn);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, ehBurn);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - 0.8 * ehBurn;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        if (ehSkin > 0.001) {
          float ehFace = dot(normalize(normal), normalize((viewMatrix * vec4(ehWind, 0.0)).xyz));
          // 바람을 먼저 맞는 앞코와 앞전이 가장 뜨겁고, 뒤로 갈수록 식는다
          float ehLead = exp(-max(0.0, ehFront - dot(vEh, ehFlow)) * 3.2);
          float ehMottle = 0.72 + 0.5 * ehNoise(vEh * 26.0) * ehNoise(vEh * 7.0 + 4.0);
          float ehGlow = ehSkin * smoothstep(-0.5, 0.9, ehFace) * mix(0.42, 1.12, ehLead) * ehMottle;
          totalEmissiveRadiance += (ehMid * ehGlow * 0.85 + ehHot * pow(ehGlow, 2.5) * 1.9) * (0.55 + 0.45 * smoothstep(0.0, 0.5, dot(diffuseColor.rgb, vec3(0.333))));
        }`);
    };
    const key = source.customProgramCacheKey.call(source);
    material.customProgramCacheKey = () => `${key}|entryHeat`;
    return material;
  };
  root.traverse(mesh => {
    if (!mesh.isMesh || !accept(mesh)) return;
    if ([mesh.material].flat().some(item => item?.isMeshStandardMaterial)) bakePosition(mesh);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(patch) : patch(mesh.material);
  });
}

const linear = color => new THREE.Color(color).convertSRGBToLinear();

/**
 * root(모형)에 진입열을 붙인다. root의 지금 보이는 메시가 불꽃의 형상이 된다.
 * windward: root 좌표에서 바람을 맞는 쪽(진행 방향), accept: 형상에 쓸 메시 고르기
 */
export function createEntryHeat(root, { windward = new THREE.Vector3(0, -1, 0), palette = "orbital", tail = 1.5, shock = 1, sparks = 90, ember = 1, halo = 3.2, glow = 5.5, layers = isLowQuality() ? 9 : 20, accept, skin = true } = {}) {
  const shell = bakeShell(root, windward, isLowQuality() ? 40 : 64, accept);
  const colors = HEAT_PALETTES[palette] ?? HEAT_PALETTES.orbital;
  const [cTail, cMid, cHot, cCore] = colors.map(color => new THREE.Color(color));
  const size = Math.max(shell.size.x, shell.size.y, shell.size.z);
  const uniforms = {
    front: { value: 0 }, char: { value: 0 }, heat: { value: 0 }, skin: { value: 0 }, time: { value: 0 }, wind: { value: windward.clone().normalize() }, windWorld: { value: windward.clone() },
    size: { value: size }, tail: { value: tail }, shock: { value: shock }, ember: { value: ember }, haloSize: { value: halo }, viewport: { value: 1000 },
    cTail: { value: cTail }, cMid: { value: cMid }, cHot: { value: cHot }, cCore: { value: cCore },
    skinMid: { value: linear(colors[1]) }, skinHot: { value: linear(colors[2]) },
  };
  const group = new THREE.Group();
  group.name = "entry_heat";
  group.add(sheathMesh(shell.geometry, uniforms, layers, glow));
  const flow = flowMeshes(uniforms, { sparks });
  group.add(flow);
  if (skin) heatSkin(root, uniforms, accept);
  root.add(group);
  group.userData.shell = { box: shell.box.clone(), size };
  group.visible = false;
  // 유니폼은 userData에 두면 clone 때 JSON으로 복사돼 끊긴다: 재질에서 다시 찾는다
  aimEntryHeat(group, windward);
  return group;
}

const uniformsOf = group => group.children[0].material.uniforms;
const flowX = new THREE.Vector3(), flowZ = new THREE.Vector3(), corner = new THREE.Vector3(), wind = new THREE.Vector3();
const basis = new THREE.Matrix4();

/** 바람 방향(모형 좌표)이 바뀌면 충격파와 꼬리를 그쪽으로 돌리고 폭을 다시 잰다 */
export function aimEntryHeat(group, windward) {
  const { box } = group.userData.shell;
  wind.copy(windward).normalize();
  uniformsOf(group).wind.value.copy(wind);
  flowX.set(1, 0, 0).addScaledVector(wind, -wind.x);
  if (flowX.lengthSq() < 0.05) flowX.set(0, 0, 1).addScaledVector(wind, -wind.z);
  flowX.normalize();
  flowZ.crossVectors(flowX, wind);
  const { min, max } = box;
  let front = -Infinity, back = Infinity;
  const x = [Infinity, -Infinity], z = [Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
    const f = corner.dot(wind);
    front = Math.max(front, f); back = Math.min(back, f);
    x[0] = Math.min(x[0], corner.dot(flowX)); x[1] = Math.max(x[1], corner.dot(flowX));
    z[0] = Math.min(z[0], corner.dot(flowZ)); z[1] = Math.max(z[1], corner.dot(flowZ));
  }
  const flow = group.getObjectByName("entry_flow");
  const rx = Math.max(1e-3, (x[1] - x[0]) / 2), rz = Math.max(1e-3, (z[1] - z[0]) / 2);
  const depth = front - back;
  basis.makeBasis(flowX, wind, flowZ);
  flow.quaternion.setFromRotationMatrix(basis);
  // 상자의 모서리는 실제 형상보다 앞서므로, 긴 기체를 비스듬히 세웠을 때는 그만큼 안쪽에 둔다
  const lead = front - Math.max(0, depth - Math.min(rx, rz)) * (group.userData.slant ?? 0.18);
  flow.position.copy(wind).multiplyScalar(lead).addScaledVector(flowX, (x[0] + x[1]) / 2).addScaledVector(flowZ, (z[0] + z[1]) / 2);
  uniformsOf(group).front.value = lead / group.userData.shell.size;
  flow.scale.set(rx, Math.sqrt(rx * rz), rz);
}

let clock = 0, clockAt = 0;
const quaternion = new THREE.Quaternion();
/** heat: 불꽃 세기(0~1), skin: 표면이 달아오른 정도(불꽃보다 천천히 식는다), char: 그을린 정도 */
export function setEntryHeat(group, heat, skin = heat, char = 0) {
  group.visible = heat > 0.004;
  const uniforms = uniformsOf(group);
  const now = performance.now();
  // Node로 돌리는 시험에는 창이 없다
  if (typeof window !== "undefined") uniforms.viewport.value = window.innerHeight * Math.min(2, window.devicePixelRatio || 1);
  if (now - clockAt > 2) {
    // 재생을 멈춰도 불꽃은 계속 일렁인다(기체의 위치와 시각만 멈춘다)
    clock = (clock + Math.min(0.1, (now - clockAt) / 1000)) % 600;
    clockAt = now;
  }
  uniforms.heat.value = heat;
  uniforms.skin.value = skin;
  uniforms.char.value = char;
  uniforms.time.value = clock;
  if (!group.parent) return;
  group.parent.getWorldQuaternion(quaternion);
  uniforms.windWorld.value.copy(uniforms.wind.value).applyQuaternion(quaternion).normalize();
}

// ── 부서진 조각: 저마다 꼬리를 끄는 불덩이. 부서진 뒤 흐른 시간(초)만으로 자리가 정해진다
export function createDebris(count, scale, palette = "orbital") {
  const [cTail, cMid, cHot, cCore] = (HEAT_PALETTES[palette] ?? HEAT_PALETTES.orbital).map(color => new THREE.Color(color));
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  let seed = 29;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const uniforms = { heat: { value: 0 }, age: { value: 0 }, scale: { value: scale }, time: { value: 0 },
    cTail: { value: cTail }, cMid: { value: cMid }, cHot: { value: cHot }, cCore: { value: cCore } };
  // 바람 축: +Y가 진행 방향
  const mesh = new THREE.Mesh(geometry, additive(uniforms, `
    attribute vec4 seed; uniform float age; uniform float scale; varying vec2 vQ; varying float vHeat; varying float vBig; varying float vLong;
    void main(){
      float big = seed.w * seed.w;
      float life = 0.35 + 0.65 * big;
      float burnt = clamp(age / (90.0 * life), 0.0, 1.0);
      float ang = seed.x * 6.2832;
      float out1 = scale * (0.12 + 0.5 * seed.y) + scale * 0.05 * (0.3 + seed.y) * pow(age, 0.85);
      vec3 head = vec3(cos(ang) * out1, 0.0, sin(ang) * out1);
      head.y = scale * (seed.z - 0.5) * 0.6 - scale * 0.085 * (1.15 - big) * pow(age, 1.12);
      float len = scale * (0.35 + 1.5 * big) * (1.0 - 0.6 * burnt);
      float wide = scale * (0.018 + 0.055 * big) * (1.0 - 0.7 * burnt);
      vec4 h = modelViewMatrix * vec4(head, 1.0);
      vec4 t = modelViewMatrix * vec4(head - vec3(0.0, len, 0.0), 1.0);
      vec3 along = normalize(t.xyz - h.xyz);
      vec3 across = normalize(cross(along, normalize(h.xyz)));
      float k = length(modelViewMatrix[0].xyz);
      vec4 mv = mix(h, t, position.y);
      mv.xyz += across * position.x * wide * k * (1.0 - 0.55 * position.y) - along * wide * k * (1.0 - position.y);
      vQ = position.xy; vBig = big; vLong = len / wide + 1.0; vHeat = (1.0 - burnt * burnt) * step(0.0, age);
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`, `
    uniform float heat; varying vec2 vQ; varying float vHeat; varying float vBig; varying float vLong;
    void main(){
      #include <logdepthbuf_fragment>
      // 머리는 둥글게: 폭을 1로 본 거리로 앞쪽 끝을 깎는다
      float nose = min(0.0, vQ.y * vLong - 1.0);
      float edge = max(0.0, 1.0 - vQ.x * vQ.x - nose * nose);
      float head = exp(-vQ.y * 14.0);
      float a = heat * vHeat * edge * edge * (0.85 * head + 0.55 * pow(max(0.0, 1.0 - vQ.y), 2.4));
      gl_FragColor = vec4(ehRamp(0.25 + 0.7 * pow(max(0.0, 1.0 - vQ.y), 3.0)) * a * 1.4, min(1.0, a * 0.6));
    }`));
  mesh.name = "entry_debris";
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  mesh.set = (heat, age) => {
    mesh.visible = heat > 0.004 && age >= 0;
    uniforms.heat.value = heat;
    uniforms.age.value = Math.max(0, age);
  };
  return mesh;
}
