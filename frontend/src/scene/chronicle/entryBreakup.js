// 대기권에서 부서지는 기체: 모형을 불규칙한 조각으로 쪼개 약한 바깥 부품부터 뜯겨 나가게 하고,
// 떨어진 조각마다 뒤로 밀리며 도는 자리를 부서진 뒤 흐른 시간만으로 정한다(되감아도 같은 모습).
import * as THREE from "three";
import { HEAT_PALETTES, NOISE, additive } from "./entryHeat";

export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const STRIDE = 14; // 위치 3, 법선 3, uv 2, 구운 위치(ehPosition) 3, 색 3
const vector = new THREE.Vector3();
const read = (attribute, i, k) => {
  const value = attribute.array[(attribute.isInterleavedBufferAttribute ? attribute.data.stride * i + attribute.offset : attribute.itemSize * i) + k];
  if (!attribute.normalized) return value;
  const { constructor } = attribute.array;
  return constructor === Int8Array ? Math.max(-1, value / 127) : constructor === Uint8Array ? value / 255 : constructor === Int16Array ? Math.max(-1, value / 32767) : value / 65535;
};

function readVertex(mesh, matrix, normals, i) {
  const { position, normal, uv, ehPosition, color } = mesh.geometry.attributes;
  const out = new Float32Array(STRIDE);
  vector.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray(out, 0);
  if (normal) vector.set(read(normal, i, 0), read(normal, i, 1), read(normal, i, 2)).applyMatrix3(normals).normalize().toArray(out, 3);
  if (uv) { out[6] = read(uv, i, 0); out[7] = read(uv, i, 1); }
  if (ehPosition) for (let k = 0; k < 3; k++) out[8 + k] = read(ehPosition, i, k);
  for (let k = 0; k < 3; k++) out[11 + k] = color ? read(color, i, k) : 1;
  return out;
}
const middle = (a, b) => a.map((value, i) => (value + b[i]) / 2);
const gap = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** 상자를 칸으로 나누고 칸마다 흩어 놓은 씨앗. 가장 가까운 씨앗이 조각을 정해 가장자리가 삐죽삐죽하다 */
function seeds(box, cell, rnd) {
  const size = box.getSize(new THREE.Vector3());
  const n = ["x", "y", "z"].map(axis => Math.max(1, Math.round(size[axis] / cell)));
  const list = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    list.push(new THREE.Vector3(
      box.min.x + size.x * (i + 0.5 + (n[0] > 1 ? (rnd() - 0.5) * 0.7 : 0)) / n[0],
      box.min.y + size.y * (j + 0.5 + (n[1] > 1 ? (rnd() - 0.5) * 0.7 : 0)) / n[1],
      box.min.z + size.z * (k + 0.5 + (n[2] > 1 ? (rnd() - 0.5) * 0.7 : 0)) / n[2]));
  }
  return list;
}

/**
 * root의 보이는 메시를 조각으로 나눈다. weak: 먼저 뜯기는 바깥 부품(전지판 등)을 고르는 이름.
 * cell: 조각 크기(m)를 직접 정할 때, accept: 조각낼 메시를 고를 때.
 * 돌려주는 조각: { group(원점이 조각의 가운데), center(root 좌표), radius, panel: 뜯기는 부품의 번호(본체는 -1) }
 */
export function shatter(root, { weak, size, seed = 7, cell: fixed = 0, accept = () => true }) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const rnd = randomFrom(seed);
  const parts = new Map(); // 바깥 부품(없으면 본체) → 메시
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position || !accept(mesh)) return;
    if ([mesh.material].flat()[0]?.blending !== THREE.NormalBlending) return;
    let owner = null;
    for (let node = mesh; node && node !== root; node = node.parent) if (weak.test(node.name)) owner = node;
    if (!parts.has(owner)) parts.set(owner, []);
    parts.get(owner).push(mesh);
  });
  const pieces = [];
  const panels = [];
  for (const [owner, meshes] of parts) {
    const box = new THREE.Box3();
    const matrices = meshes.map(mesh => {
      const matrix = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
      return matrix;
    });
    const extent = box.getSize(new THREE.Vector3());
    const longest = Math.max(extent.x, extent.y, extent.z);
    const cell = fixed || (owner ? Math.max(size * 0.07, longest / 6) : Math.max(size * 0.05, longest / 5));
    const centers = seeds(box, cell, rnd);
    const buckets = centers.map(() => new Map()); // 조각 → 재질 → 정점
    const put = (material, a, b, c, depth) => {
      const ab = gap(a, b), bc = gap(b, c), ca = gap(c, a);
      const most = Math.max(ab, bc, ca);
      if (depth < 9 && most > (cell * 0.45) ** 2) {
        // 판 하나가 삼각형 두 개뿐인 전지판도 조각낼 수 있게 긴 변을 거듭 나눈다
        const [p, q, r] = most === ab ? [a, b, c] : most === bc ? [b, c, a] : [c, a, b];
        const m = middle(p, q);
        put(material, p, m, r, depth + 1);
        put(material, m, q, r, depth + 1);
        return;
      }
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      let best = 0, near = Infinity;
      centers.forEach((s, i) => { const d = (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2; if (d < near) { near = d; best = i; } });
      const bucket = buckets[best];
      if (!bucket.has(material)) bucket.set(material, []);
      bucket.get(material).push(a, b, c);
    };
    meshes.forEach((mesh, m) => {
      const { geometry } = mesh;
      const normals = new THREE.Matrix3().getNormalMatrix(matrices[m]);
      const cache = new Map();
      const at = i => { if (!cache.has(i)) cache.set(i, readVertex(mesh, matrices[m], normals, i)); return cache.get(i); };
      const order = geometry.index;
      const total = order ? order.count : geometry.attributes.position.count;
      const groups = Array.isArray(mesh.material) && geometry.groups.length ? geometry.groups : [{ start: 0, count: total, materialIndex: 0 }];
      for (const { start, count, materialIndex } of groups) {
        const material = Array.isArray(mesh.material) ? mesh.material[materialIndex] : mesh.material;
        for (let i = start; i + 2 < start + count; i += 3) {
          put(material, ...[i, i + 1, i + 2].map(k => at(order ? order.getX(k) : k)), 0);
        }
      }
    });
    const panel = owner ? panels.length : -1;
    if (owner) panels.push({ box });
    for (const bucket of buckets) {
      if (!bucket.size) continue;
      const bounds = new THREE.Box3();
      for (const list of bucket.values()) for (const v of list) bounds.expandByPoint(vector.fromArray(v));
      const center = bounds.getCenter(new THREE.Vector3());
      const group = new THREE.Group();
      for (const [material, list] of bucket) {
        const geometry = new THREE.BufferGeometry();
        const put = (name, offset, width) => {
          const data = new Float32Array(list.length * width);
          list.forEach((v, i) => { for (let k = 0; k < width; k++) data[i * width + k] = v[offset + k] - (name === "position" ? center.getComponent(k) : 0); });
          geometry.setAttribute(name, new THREE.BufferAttribute(data, width));
        };
        put("position", 0, 3); put("normal", 3, 3); put("uv", 6, 2); put("ehPosition", 8, 3);
        if (material.vertexColors) put("color", 11, 3);
        if (material.aoMap || material.lightMap) put("uv2", 6, 2);
        material.side = THREE.DoubleSide; // 찢어진 껍데기의 안쪽도 보인다(재질은 진입 장면만 쓰는 복제본이다)
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        group.add(mesh);
      }
      group.position.copy(center);
      pieces.push({ group, center, radius: bounds.getSize(new THREE.Vector3()).length() / 2, panel });
    }
  }
  return { pieces, panels };
}

/** 저마다 꼬리를 끄는 불덩이 다발. put(머리 위치, 굵기, 꼬리 길이, 세기)로 놓는다. flow는 꼬리가 흘러가는 방향 */
export function createStreaks(count, palette = "orbital") {
  const [cTail, cMid, cHot, cCore] = (HEAT_PALETTES[palette] ?? HEAT_PALETTES.orbital).map(color => new THREE.Color(color));
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const head = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const shape = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); // 굵기, 길이, 세기
  geometry.setAttribute("head", head);
  geometry.setAttribute("shape", shape);
  geometry.instanceCount = 0;
  const flow = new THREE.Vector3(0, 0, -1);
  const time = { value: 0 };
  const mesh = new THREE.Mesh(geometry, additive({ flow: { value: flow }, time, cTail: { value: cTail }, cMid: { value: cMid }, cHot: { value: cHot }, cCore: { value: cCore } }, `
    attribute vec3 head; attribute vec3 shape; uniform vec3 flow; varying vec2 vQ; varying float vHeat; varying float vLong; varying float vSeed;
    void main(){
      vec4 h = modelViewMatrix * vec4(head, 1.0);
      vec4 t = modelViewMatrix * vec4(head + flow * shape.y, 1.0);
      vec3 along = normalize(t.xyz - h.xyz);
      vec3 across = normalize(cross(along, normalize(h.xyz)));
      float wide = shape.x * length(modelViewMatrix[0].xyz);
      vec4 mv = mix(h, t, position.y);
      mv.xyz += across * position.x * wide * (1.0 - 0.55 * position.y) - along * wide * (1.0 - position.y);
      vQ = position.xy; vLong = shape.y / shape.x + 1.0; vHeat = shape.z; vSeed = float(gl_InstanceID) * 7.3;
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`, `
    uniform float time; varying vec2 vQ; varying float vHeat; varying float vLong; varying float vSeed;
    ${NOISE}
    void main(){
      #include <logdepthbuf_fragment>
      // 너덜너덜한 머리와 결이 있는 불꽃: 무늬가 뒤로 흘러간다
      float d = vQ.y * vLong;
      float grain = ehNoise(vec3(vQ.x * 2.6 + vSeed, d * 0.55 - time * 5.0, vSeed));
      float lines = ehNoise(vec3(vQ.x * 6.0 + vSeed, d * 0.12 - time * 2.2, vSeed + 4.0));
      float nose = min(0.0, d - 1.0) * (0.85 + 0.5 * grain);
      float x = vQ.x * (0.8 + 0.45 * grain);
      float edge = max(0.0, 1.0 - x * x - nose * nose);
      float a = vHeat * edge * edge * (0.95 * exp(-max(0.0, d - 0.6) * 0.7) + 0.7 * pow(max(0.0, 1.0 - vQ.y), 2.4) * (0.35 + 1.1 * lines));
      gl_FragColor = vec4(ehRamp(0.25 + 0.7 * pow(max(0.0, 1.0 - vQ.y), 3.0)) * a * 1.4, min(1.0, a * 0.6));
    }`));
  mesh.name = "entry_streaks";
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  let used = 0;
  mesh.flow = flow;
  mesh.begin = () => { used = 0; time.value = performance.now() / 1000 % 1000; };
  mesh.put = (at, wide, long, heat) => {
    if (used >= count || heat < 0.005) return;
    head.setXYZ(used, at.x, at.y, at.z);
    shape.setXYZ(used++, wide, long, heat);
  };
  mesh.end = () => {
    geometry.instanceCount = used;
    mesh.visible = used > 0;
    head.needsUpdate = shape.needsUpdate = true;
  };
  return mesh;
}

const SEGMENTS = 56;
/**
 * 불덩이가 지나간 자리에 남는 연기 자취. 머리 가까이는 곧고, 멀어질수록 바람에 밀려 구불구불해진다.
 * put(머리 위치, 굵기, 길이, 진하기, 씨앗), wave: 구불거리는 정도, lit: 햇빛을 받은 정도(0이면 어두운 하늘 앞의 옅은 연기)
 */
export function createSmoke(count) {
  const geometry = new THREE.InstancedBufferGeometry();
  const strip = [], order = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    strip.push(-1, i / SEGMENTS, 0, 1, i / SEGMENTS, 0);
    if (i < SEGMENTS) order.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(strip, 3));
  geometry.setIndex(order);
  const head = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const shape = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); // 굵기, 길이, 진하기, 씨앗
  geometry.setAttribute("head", head);
  geometry.setAttribute("shape", shape);
  geometry.instanceCount = 0;
  const flow = new THREE.Vector3(0, 0, -1);
  const uniforms = { flow: { value: flow }, wave: { value: 0 }, lit: { value: 0 }, drift: { value: 0 } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `#include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec3 head; attribute vec4 shape; uniform vec3 flow; uniform float wave; uniform float drift;
    varying vec2 vQ; varying float vAlpha; varying float vAt; varying float vSeed;
    // 자취는 공기 중에 멈춰 있고 머리가 나아간다: 무늬를 머리가 지나온 거리로 센다
    float bend(float at){ return sin(at * 1.9 + shape.w) + 0.55 * sin(at * 4.7 + shape.w * 2.3) + 0.3 * sin(at * 9.1 + shape.w * 5.1); }
    void main(){
      float y = position.y;
      vec4 h = modelViewMatrix * vec4(head, 1.0);
      vec4 t = modelViewMatrix * vec4(head + flow * shape.y, 1.0);
      vec3 along = normalize(t.xyz - h.xyz);
      vec3 across = normalize(cross(along, normalize(h.xyz)));
      float k = length(modelViewMatrix[0].xyz);
      vAt = y * 9.0 - drift;
      float wide = shape.x * (0.45 + 1.1 * sqrt(y) + 0.8 * y);
      vec4 mv = mix(h, t, y);
      mv.xyz += across * k * (position.x * wide + bend(vAt) * wave * shape.y * 0.008 * smoothstep(0.03, 0.5, y));
      vQ = position.xy; vAlpha = shape.z; vSeed = shape.w;
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `#include <common>
    #include <logdepthbuf_pars_fragment>
    uniform float lit; varying vec2 vQ; varying float vAlpha; varying float vAt; varying float vSeed;
    ${NOISE}
    void main(){
      #include <logdepthbuf_fragment>
      float puff = ehNoise(vec3(vQ.x * 1.6 + vSeed, vAt * 5.0, vSeed));
      float fine = ehNoise(vec3(vQ.x * 4.0, vAt * 14.0, vSeed + 9.0));
      float edge = max(0.0, 1.0 - vQ.x * vQ.x * (0.8 + 0.7 * puff));
      float fade = smoothstep(0.0, 0.05, vQ.y) * pow(max(0.0, 1.0 - vQ.y), 0.9);
      float a = vAlpha * edge * fade * (0.35 + 0.75 * puff) * (0.7 + 0.5 * fine);
      vec3 warm = mix(vec3(0.95, 0.62, 0.32), vec3(0.86, 0.85, 0.81), smoothstep(0.02, 0.2, vQ.y));
      vec3 color = mix(mix(vec3(0.5, 0.28, 0.14), vec3(0.3, 0.32, 0.29), smoothstep(0.05, 0.35, vQ.y)), warm, lit);
      gl_FragColor = vec4(color * (0.8 + 0.3 * fine), min(1.0, a));
    }` }));
  mesh.name = "entry_smoke";
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  let used = 0;
  mesh.flow = flow;
  mesh.begin = (wave, lit, drift) => { used = 0; uniforms.wave.value = wave; uniforms.lit.value = lit; uniforms.drift.value = drift; };
  mesh.put = (at, wide, long, alpha, seed) => {
    if (used >= count || alpha < 0.005) return;
    head.setXYZ(used, at.x, at.y, at.z);
    shape.setXYZW(used++, wide, long, alpha, seed);
  };
  mesh.end = () => {
    geometry.instanceCount = used;
    mesh.visible = used > 0;
    head.needsUpdate = shape.needsUpdate = true;
  };
  return mesh;
}

/** 떨어진 지 s초 된 조각이 기체에서 밀려난 거리(진행 방향 +Z). light: 가벼울수록 빨리 뒤처진다, bloom: 시간이 갈수록 옆으로 벌어지는 정도 */
export function lag(out, size, s, light, spread, bloom = 0) {
  const side = size * (0.007 * s ** 0.92 + bloom * s * s);
  return out.set(spread.x * side, spread.y * side, -size * (0.007 * s + 0.0008 * light * s * s) + spread.z * side * 0.4);
}

// 컬럼비아가 부서진 차례: [본체가 갈라지는 때 기준 시작(초), 걸린 시간]. 다친 왼쪽 날개에서 시작해 위쪽 부품, 오른쪽 날개, 동체로 번진다.
// 사고조사 보고서가 밝힌 것은 순서의 큰 흐름과 본체가 갈라진 시각이고, 부품마다의 초는 그 사이를 메운 근사값이다
const ORBITER_ORDER = { leftWing: [-31, 26], leftPod: [-20, 9], tail: [-16, 11], doors: [-13, 13], rightPod: [-8, 9], rightWing: [-7, 15], hull: [-3, 27] };
/** 왕복선 조각(기체 좌표: -X 왼쪽, +Y 기수, +Z 등쪽)마다 떨어지는 때를 정한다. wound: 왼쪽 날개의 다친 자리 */
export function orderOrbiter(pieces, breakAt, wound, seed = 107) {
  const rnd = randomFrom(seed);
  for (const piece of pieces) {
    const { x, y, z } = piece.center;
    const [part, order] = piece.panel >= 0 ? ["doors", rnd()]
      : z > 2.9 ? ["tail", (12.6 - z) / 9.7]
      : x < -2.6 && z < 1.2 ? ["leftWing", piece.center.distanceTo(wound) / 15]
      : x > 2.6 && z < 1.2 ? ["rightWing", (11.9 - x) / 9.3]
      : y < -11.2 && z > 0.6 ? [x < 0 ? "leftPod" : "rightPod", rnd()]
      : ["hull", Math.abs(y + 2) / 19];
    const [start, span] = ORBITER_ORDER[part];
    piece.at = breakAt + start + span * (0.82 * Math.min(1, Math.max(0, order)) + 0.18 * rnd()) + (piece.frame ? 1.5 : 0);
  }
  return { first: Math.min(...pieces.map(piece => piece.at)), last: Math.max(...pieces.map(piece => piece.at)) };
}

const HEROES = 18; // 끝까지 불덩이로 남는 큰 조각
const WEAK_LEAD = 118, WEAK_SPAN = 84, HULL_LEAD = 14, HULL_SPAN = 44;
/**
 * 조각마다 떨어지는 때를 정한다. 바깥 부품은 끝에서부터 뿌리 쪽으로, 본체는 양 끝에서 가운데로 부서진다.
 * 시각은 본체가 부서지기 시작하는 때(breakAt) 기준의 초
 */
export function planBreakup(pieces, panels, breakAt, seed = 3) {
  const rnd = randomFrom(seed);
  const hull = pieces.filter(piece => piece.panel < 0);
  const core = hull.reduce((sum, piece) => sum.add(piece.center), new THREE.Vector3()).divideScalar(Math.max(1, hull.length));
  panels.forEach((panel, i) => {
    // 뿌리: 본체에 가장 가까운 점, 바깥쪽: 뿌리에서 부품 가운데로 가는 방향
    panel.root = panel.box.clampPoint(core, new THREE.Vector3());
    panel.outward = panel.box.getCenter(new THREE.Vector3()).sub(panel.root).normalize();
    panel.start = breakAt - WEAK_LEAD + WEAK_SPAN * 0.42 * (panels.length > 1 ? i / (panels.length - 1) : 0);
    const own = pieces.filter(piece => piece.panel === i).sort((a, b) => b.center.distanceTo(panel.root) - a.center.distanceTo(panel.root));
    own.forEach((piece, k) => { piece.at = panel.start + WEAK_SPAN * 0.58 * (k + rnd() * 0.8) / own.length; });
    panel.end = Math.max(...own.map(piece => piece.at));
  });
  hull.sort((a, b) => b.center.distanceTo(core) + rnd() * b.radius - a.center.distanceTo(core) - rnd() * a.radius)
    .forEach((piece, k) => { piece.at = breakAt - HULL_LEAD + HULL_SPAN * (k + rnd() * 0.6) / hull.length; });
  const biggest = Math.max(...pieces.map(piece => piece.radius));
  for (const piece of pieces) {
    const away = piece.center.clone().sub(core).normalize();
    Object.assign(piece, {
      spread: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2).addScaledVector(away, 0.6),
      axis: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
      rate: (0.05 + 0.11 * rnd()) * (rnd() < 0.5 ? -1 : 1),
      light: piece.panel < 0 ? 0.75 + 0.7 * (1 - piece.radius / biggest) + 0.3 * rnd() : 1.4 + 0.8 * rnd(),
      life: (piece.panel < 0 ? 85 : 55) + 45 * rnd(),
      // 떨어지는 순간과 그 뒤에 흩뿌리는 잔해: [떨어지고 몇 초 뒤, 굵기, 수명, 가벼움, 퍼지는 방향]
      crumbs: Array.from({ length: 6 }, (_, i) => ({ after: i < 4 ? rnd() * 3 : rnd() * 40, wide: 0.12 + 0.3 * rnd() * rnd(), life: 22 + 34 * rnd(), light: 2 + 1.6 * rnd(),
        spread: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(4) })),
    });
  }
  // 큰 조각은 끝까지 타며 연기 자취를 남긴다. 넓은 하늘에 고르게 흩어지도록 방향을 차례로 돌린다
  const heroes = [...hull].sort((a, b) => b.radius - a.radius).slice(0, HEROES);
  heroes.forEach((piece, i) => {
    const turn = i * 2.39996, far = 0.25 + 0.95 * Math.sqrt((i + 0.5) / heroes.length);
    piece.spread.set(Math.cos(turn) * far, Math.sin(turn) * far * 0.8, rnd() - 0.5);
    piece.light = 0.45 + 0.5 * rnd();
    piece.life = Infinity;
    piece.hero = i + 1;
  });
  const last = Math.max(...pieces.map(piece => piece.at));
  return { core, heroes, first: Math.min(...pieces.map(piece => piece.at)), last };
}
