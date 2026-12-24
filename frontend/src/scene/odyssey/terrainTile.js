import {
  BufferAttribute, BufferGeometry, Color, Data3DTexture, LinearFilter, RedFormat, DodecahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshPhongMaterial,
  Quaternion, RepeatWrapping, Vector3,
} from "three";
import { assetUrl } from "../../assetUrl";
import { isLowQuality, isSuperLowQuality } from "../../data/preferences";
import { createHeightField } from "./terrain/planetNoise";
import { GRID, directionFace, faceDirection, patchBounds } from "./terrain/cubeSphere";

// 천체 표면: 큐브스피어 쿼드트리 지형. 기체에 가까운 곳일수록 패치를 잘게 쪼개(가장 잘게 칸 약 2 m)
// 공전 높이부터 지면까지 끊김 없이 그린다. 패치 메시는 Web Worker가 만들고,
// 높이는 terrain/planetNoise.js의 같은 함수로 비행(착륙·충돌·고도계)도 잰다.
// 지면 높이는 "지금 그려진 삼각형"의 높이를 그대로 돌려주므로 착륙한 기체가 지형을 뚫고 보이지 않는다.
const GAS_GIANTS = new Set(["Jupiter", "Saturn", "Uranus", "Neptune"]);
export const hasSolidSurface = (body) => !body.isLight && !GAS_GIANTS.has(body.name) && !body.modelSrc;

// 패치 크기의 몇 배 거리 안이면 쪼갤지. 초저사양·낮음 품질은 덜 쪼개 삼각형·드로 콜을 줄인다(VRAM 2GB 저사양 GPU)
const lowQuality = () => isLowQuality();
const splitFactor = () => (isSuperLowQuality() ? 0.5 : (lowQuality() ? 0.8 : 1.3));
const MERGE_RATIO = 1.5; // 쪼갠 거리의 이 배수보다 멀어지면 자식 패치를 버린다
const MAX_IN_FLIGHT = 6;
// 디버그 모드에서 바꾸는 값(성능 비교용). 기본값이 실제 게임 설정이다.
export const terrainDebug = { visible: true, rocks: true, detail: true, rockRange: 300 };
const detailUniform = { value: 1 };
// 가장 잘게 쪼갠 패치의 격자 한 칸(m). 낮음 품질은 8 m, 초저사양은 16 m로 덜 쪼갠다
const finestCell = () => (isSuperLowQuality() ? 16 : (lowQuality() ? 8 : 2));
const QUARTER = Math.PI / 4;

// 실제 고도 자료(저해상도, int16 미터, 행 0 = 북, 열 0 = 서경 180°). 만드는 방법은 scripts/heightmaps/README.md 참고
const HEIGHTMAPS = { Earth: "earth", Mars: "mars", Moon: "moon" };
let heightmapMeta = null;
const heightmaps = new Map();
function loadHeightmap(body) {
  const key = HEIGHTMAPS[body.name];
  if (!key) return null;
  if (!heightmaps.has(key)) {
    heightmaps.set(key, (async () => {
      heightmapMeta ??= fetch(assetUrl("/assets/heightmaps/heightmaps.json")).then(response => response.json());
      const meta = (await heightmapMeta)[key];
      const buffer = await fetch(assetUrl(`/assets/heightmaps/${key}.bin`)).then(response => response.arrayBuffer());
      return { width: meta.width, height: meta.height, min: meta.min, max: meta.max, data: new Int16Array(buffer) };
    })().catch((error) => {
      console.warn(`Odyssey heightmap could not load: ${key}`, error);
      return null;
    }));
  }
  return heightmaps.get(key);
}

// ---------------------------------------------------------------- 공용 워커
let worker = null;
const listeners = new Map();
function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./terrain/terrain.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => listeners.get(data.key)?.(data);
  }
  return worker;
}

// ---------------------------------------------------------------- 표면 질감 (재질)
// 가까이서 텍스처가 늘어져 보이지 않게 여러 크기의 밝기 무늬를 겹친다. 무늬 좌표는 정점의 surface 속성(반경 1 단위 절대 위치).
const DETAIL_GLSL = /* glsl */ `
varying vec3 vSurface;
uniform float uRadiusKm;
uniform highp sampler3D uNoise3;
uniform float uDetail;
// 값 잡음: 미리 만든 32³ 난수 3D 텍스처를 하드웨어 삼선형 보간으로 한 번만 읽는다(해시 8번 계산보다 훨씬 싸다)
float dNoise(vec3 x) {
  return texture(uNoise3, x * (1.0 / 32.0)).r;
}
// 성능: 화면 한 칸 크기(km)를 한 번만 재고, 화면에서 잘아져 안 보이는 옥타브부터는 반복을 끝낸다.
// 화면보다 훨씬 큰 옥타브(한 무늬가 수천 칸 이상)도 거의 평평하므로 건너뛴다. 한 화소에 많아야 4옥타브.
float surfaceDetail(out float patches) {
  vec3 base = vSurface * uRadiusKm; // km
  float pixel = max(length(fwidth(base)), 1e-6);
  float sum = 0.0;
  float amp = 0.5;
  float size = 12.0; // km
  float done = 0.0;
  patches = 0.5;
  for (int i = 0; i < 8; i++) {
    float visible = clamp(1.5 - pixel / size * 2.0, 0.0, 1.0);
    if (visible <= 0.0 || done >= 4.0) break;
    if (size < pixel * 3000.0) {
      vec3 q = base / size;
      sum += (dNoise(q + float(i) * 13.7) - 0.5) * amp * visible;
      if (i == 1) patches = dNoise(q * 0.37 + 5.1) * visible + 0.5 * (1.0 - visible);
      done += 1.0;
    }
    amp *= 0.62;
    size *= 0.38;
  }
  return sum;
}
`;
let noise3 = null;
function noiseTexture() {
  if (noise3) return noise3;
  const size = 32;
  const data = new Uint8Array(size * size * size);
  let seed = 9781;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    data[i] = seed >>> 24;
  }
  noise3 = new Data3DTexture(data, size, size, size);
  noise3.format = RedFormat;
  noise3.minFilter = LinearFilter;
  noise3.magFilter = LinearFilter;
  noise3.wrapS = noise3.wrapT = noise3.wrapR = RepeatWrapping;
  noise3.unpackAlignment = 1;
  noise3.needsUpdate = true;
  return noise3;
}
function terrainMaterial(source, radiusKm) {
  const material = new MeshPhongMaterial({ color: source.color, map: source.map, shininess: 3, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRadiusKm = { value: radiusKm };
    shader.uniforms.uNoise3 = { value: noiseTexture() };
    shader.uniforms.uDetail = detailUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surface;\nvarying vec3 vSurface;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = surface;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${DETAIL_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  if (uDetail > 0.5) {
    float patches;
    float detail = surfaceDetail(patches);
    vec3 base = diffuseColor.rgb;
    base *= 1.0 + detail * 0.9;
    base = mix(base, base * vec3(0.82, 0.78, 0.74), smoothstep(0.55, 0.8, patches) * 0.5);
    base = mix(base, base * vec3(1.08, 1.06, 1.0), smoothstep(0.45, 0.2, patches) * 0.35);
    diffuseColor.rgb = clamp(base, 0.0, 1.0);
  }`);
  };
  material.customProgramCacheKey = () => "planet-terrain";
  return material;
}

const rockGeometry = new DodecahedronGeometry(1, 0);
const rockMatrix = new Matrix4();
const rockQuat = new Quaternion();
const rockSpin = new Quaternion();
const rockUp = new Vector3();
const rockPos = new Vector3();
const rockScale = new Vector3();
const Y_AXIS = new Vector3(0, 1, 0);

export function createTerrain(body, getTexture) {
  const key = body.name;
  const R = body.radius * 1000;
  const textured = Boolean(body.textureSrc);
  // 초저사양은 패치 격자를 16×16으로 줄이고, 근거리 바위 InstancedMesh 드로콜(약 288개)을 끈다.
  const patchGrid = isSuperLowQuality() ? 16 : GRID;
  const rocksEnabled = !isSuperLowQuality();
  let version = 1;
  let field = createHeightField(body, null);
  // 격자 칸 수(16)와 최소 칸 크기(16m)에 맞춰 불필요한 깊은 분할 단계를 줄인다.
  const maxLevel = Math.min(20, Math.max(2, Math.ceil(Math.log2((Math.PI / 2) * R / (patchGrid * finestCell())))));
  let material = null;
  let rockMaterial = null;
  let disposed = false;
  const nodes = new Map();
  let parentMesh = null;
  let requestId = 0;
  const inFlight = new Map();
  // 디버그 지표: 이번 프레임에 그린 패치·바위, 누적 생성 수와 평균 생성 시간(워커)·올리는 시간(메인)
  const stats = { drawn: 0, rocks: 0, deepest: 0, built: 0, buildMs: 0, uploadMs: 0, updateMs: 0, groundCalls: 0 };

  function sendBody(heightmap) {
    getWorker().postMessage({ type: "body", key, version, textured, heightmap, grid: patchGrid, rocks: rocksEnabled, body: { name: body.name, radius: body.radius, category: body.category } });
  }
  // 도착한 패치는 바로 올리지 않고 줄에 세워 두었다가 프레임마다 시간 예산만큼만 올린다
  const arrived = [];
  listeners.set(key, (data) => arrived.push(data));
  sendBody(null);
  loadHeightmap(body)?.then((map) => {
    if (!map || disposed) return;
    version++;
    field = createHeightField(body, map);
    sendBody(map);
    for (const node of [...nodes.values()]) if (node.level > 0) dropNode(node); else resetNode(node);
    inFlight.clear();
  });

  const dir = [0, 0, 0];
  function makeNode(face, level, ix, iy) {
    const { u0, v0, size } = patchBounds(level, ix, iy);
    faceDirection(face, u0 + size / 2, v0 + size / 2, dir);
    const node = {
      key: `${face}/${level}/${ix}/${iy}`, face, level, ix, iy, u0, v0, size,
      center: new Vector3(dir[0], dir[1], dir[2]),
      angle: size * QUARTER * 0.75, // 중심에서 모서리까지 각도(대략)
      sizeMetres: size * QUARTER * R,
      mesh: null, state: "none", children: null, cellMetres: 0, grid: patchGrid, rocks: null,
      minH: 0, maxH: 30000, // 패치 높이 범위(m): 만들기 전에는 넉넉하게, 만든 뒤에는 실제 값
    };
    nodes.set(node.key, node);
    return node;
  }
  const roots = [0, 1, 2, 3, 4, 5].map((face) => makeNode(face, 0, 0, 0));

  function resetNode(node) {
    if (node.mesh) {
      node.mesh.geometry.dispose();
      node.mesh.userData.rocks?.dispose();
      node.mesh.removeFromParent();
      node.mesh = null;
    }
    node.state = "none";
    if (node.children) node.children.forEach(dropNode);
    node.children = null;
  }
  function dropNode(node) {
    resetNode(node);
    nodes.delete(node.key);
  }

  function onPatch({ version: v, id, patch }) {
    const node = inFlight.get(id);
    inFlight.delete(id);
    if (disposed || v !== version || !node || !nodes.has(node.key) || node.state !== "pending") return;
    const uploadStart = performance.now();
    stats.built++;
    stats.buildMs += ((patch.buildMs ?? 0) - stats.buildMs) * 0.1;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(patch.position, 3));
    geometry.setAttribute("normal", new BufferAttribute(patch.normal, 3));
    geometry.setAttribute("uv", new BufferAttribute(patch.uv, 2));
    geometry.setAttribute("color", new BufferAttribute(patch.color, 3));
    geometry.setAttribute("surface", new BufferAttribute(patch.surface, 3));
    // 워커가 넘긴 배열을 복사 없이 그대로 쓴다(복사하면 패치마다 쓰레기가 생겨 GC 끊김)
    geometry.setIndex(new BufferAttribute(patch.index, 1));
    geometry.computeBoundingSphere();
    material ??= terrainMaterial(parentMesh.material, body.radius);
    const mesh = new Mesh(geometry, material);
    mesh.name = `${body.name} terrain ${node.key}`;
    mesh.position.set(...patch.origin);
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    if (rocksEnabled && patch.rocks?.length) {
      rockMaterial ??= new MeshPhongMaterial({ color: new Color(field.preset.colors.rock).lerp(new Color(0x9a9288), 0.35), flatShading: true, shininess: 2 });
      const count = patch.rocks.length / 6;
      const rocks = new InstancedMesh(rockGeometry, rockMaterial, count);
      rocks.frustumCulled = false;
      const origin = mesh.position;
      for (let r = 0; r < count; r++) {
        const o = r * 6;
        rockPos.set(patch.rocks[o], patch.rocks[o + 1], patch.rocks[o + 2]);
        rockUp.copy(rockPos).add(origin).normalize();
        rockQuat.setFromUnitVectors(Y_AXIS, rockUp).multiply(rockSpin.setFromAxisAngle(Y_AXIS, patch.rocks[o + 4]));
        const s = patch.rocks[o + 3];
        const squash = 0.45 + patch.rocks[o + 5] * 0.4;
        rockScale.set(s, s * squash, s * (0.7 + patch.rocks[o + 5] * 0.3));
        rockMatrix.compose(rockPos, rockQuat, rockScale);
        rocks.setMatrixAt(r, rockMatrix);
      }
      rocks.visible = false;
      mesh.add(rocks);
      mesh.userData.rocks = rocks;
    }
    parentMesh.add(mesh);
    node.mesh = mesh;
    stats.uploadMs += (performance.now() - uploadStart - stats.uploadMs) * 0.1;
    node.cellMetres = patch.cellMetres;
    node.grid = patch.grid ?? patchGrid;
    node.minH = patch.minH;
    node.maxH = patch.maxH;
    node.state = "ready";
  }

  // ---------------------------------------------------------------- 매 프레임: 어떤 패치를 그릴지 고른다
  const wanted = [];
  const shipDir = new Vector3();
  const inverse = new Quaternion();
  let shipRadius = 0;
  let groundUnderShip = 0; // 기체 아래 지면 높이(m): 쪼갤 거리를 지면 기준으로 잰다
  let horizonAngle = 0;
  let drawnCount = 0;
  const drawnNodes = [];

  function request(node, priority) {
    if (node.state === "none") wanted.push([priority, node]);
  }
  function culled(node) {
    if (node.level === 0) return false;
    // 기체에서 보이는 지평선 + 패치의 가장 높은 곳이 그 너머에서 솟아 보이는 각도
    const base = R + Math.min(groundUnderShip, node.minH);
    const rise = Math.acos(Math.min(1, base / (R + Math.max(node.maxH, base - R + 1))));
    const horizon = Math.acos(Math.min(1, base / Math.max(base + 1, shipRadius)));
    return shipDir.angleTo(node.center) - node.angle > horizon + rise;
  }
  function nearestDistance(node) {
    const angle = Math.max(0, shipDir.angleTo(node.center) - node.angle);
    const r = R + groundUnderShip;
    return Math.sqrt(Math.max(0, shipRadius * shipRadius + r * r - 2 * shipRadius * r * Math.cos(angle)));
  }
  function ensureChildren(node) {
    if (node.children) return node.children;
    const l = node.level + 1, x = node.ix * 2, y = node.iy * 2;
    const made = [makeNode(node.face, l, x, y), makeNode(node.face, l, x + 1, y), makeNode(node.face, l, x, y + 1), makeNode(node.face, l, x + 1, y + 1)];
    // 아직 안 만든 자식은 부모의 높이 범위를 빌려 쓴다
    for (const child of made) { child.minH = node.minH; child.maxH = node.maxH; }
    node.children = made;
    return made;
  }
  function draw(node, distance = nearestDistance(node)) {
    if (node.state === "ready") {
      node.mesh.visible = true;
      // 바위는 가까운(300 m 안) 패치에서만 그린다: 패치마다 그리기 호출이 하나씩 늘기 때문
      const rocks = node.mesh.userData.rocks;
      if (rocks) rocks.visible = rocksEnabled && terrainDebug.rocks && distance < terrainDebug.rockRange * (lowQuality() ? 0.5 : 1);
      if (rocks?.visible) stats.rocks += rocks.count;
      node.drawn = true;
      drawnNodes.push(node);
      drawnCount++;
      stats.deepest = Math.max(stats.deepest, node.level);
      return true;
    }
    request(node, node.level);
    return false;
  }
  function visit(node) {
    const distance = nearestDistance(node);
    const split = node.level < maxLevel && distance < node.sizeMetres * splitFactor();
    if (split) {
      const children = ensureChildren(node);
      let ready = true;
      for (const child of children) {
        if (culled(child)) continue;
        if (child.state !== "ready") { ready = false; request(child, child.level - 0.5); }
      }
      if (ready) {
        for (const child of children) if (!culled(child)) visit(child);
        return;
      }
      // 자식이 다 준비되기 전에는 자기 패치를 그린다(틈이 생기지 않게)
      draw(node);
      return;
    }
    if (node.children && distance > node.sizeMetres * splitFactor() * MERGE_RATIO) {
      node.children.forEach(dropNode);
      node.children = null;
    }
    draw(node, distance);
  }

  function flush() {
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [, node] of wanted) {
      if (inFlight.size >= MAX_IN_FLIGHT) break;
      if (node.state !== "none") continue;
      node.state = "pending";
      const id = ++requestId;
      inFlight.set(id, node);
      getWorker().postMessage({ type: "patch", key, version, id, patch: { face: node.face, level: node.level, ix: node.ix, iy: node.iy } });
    }
    wanted.length = 0;
  }

  // ---------------------------------------------------------------- 지면 높이: 그려진 패치의 삼각형을 그대로
  const cache = { x: NaN, y: NaN, z: NaN, version: 0, cell: 0, value: 0 };
  const corner = [0, 0, 0];
  function drawnNodeAt(face, u, v) {
    let node = roots[face];
    let found = node.drawn ? node : null;
    while (node.children) {
      const half = node.size / 2;
      const i = u >= node.u0 + half ? 1 : 0, j = v >= node.v0 + half ? 1 : 0;
      node = node.children[j * 2 + i];
      if (node.drawn) found = node;
    }
    return found;
  }
  function surfaceHeight(x, y, z) {
    const { face, u, v } = directionFace(x, y, z);
    const node = drawnNodeAt(face, u, v);
    if (!node) return field.heightAt(x, y, z, 30);
    const cell = node.cellMetres;
    // 물리 지면 높이 보간도 해당 노드가 실제 생성된 격자 크기(16 또는 32)와 일치시킨다.
    const grid = node.grid || patchGrid;
    if (cache.x === x && cache.y === y && cache.z === z && cache.version === version && cache.cell === cell) return cache.value;
    const fx0 = (u - node.u0) / node.size * grid, fy0 = (v - node.v0) / node.size * grid;
    const i = Math.min(grid - 1, Math.max(0, Math.floor(fx0))), j = Math.min(grid - 1, Math.max(0, Math.floor(fy0)));
    const fx = Math.min(1, Math.max(0, fx0 - i)), fy = Math.min(1, Math.max(0, fy0 - j));
    const at = (ci, cj) => {
      faceDirection(face, node.u0 + ci / grid * node.size, node.v0 + cj / grid * node.size, corner);
      return field.heightAt(corner[0], corner[1], corner[2], cell);
    };
    // 패치 삼각형 분할(a,b,c / b,e,c)과 같게 보간
    let h;
    if (fx + fy <= 1) {
      const a = at(i, j);
      h = a + (at(i + 1, j) - a) * fx + (at(i, j + 1) - a) * fy;
    } else {
      const e = at(i + 1, j + 1);
      h = e + (at(i, j + 1) - e) * (1 - fx) + (at(i + 1, j) - e) * (1 - fy);
    }
    Object.assign(cache, { x, y, z, version, cell, value: h });
    return h;
  }

  const local = new Vector3();
  if (import.meta.env.DEV) (window.__terrains ??= {})[key] = { nodes, roots, inFlight, get shipDir() { return shipDir; }, get shipRadius() { return shipRadius; }, get ground() { return groundUnderShip; }, maxLevel, nearestDistance };
  return {
    // shipOffset: 천체 중심에서 기체까지(km, 비행 좌표). parent: 천체 메시(반경으로 확대된 단위 구)
    update(parent, shipOffset) {
      parentMesh = parent;
      // 한 프레임에 패치 2장(초저사양은 1장, 또는 2 ms)까지만: 한꺼번에 GPU로 올라가면 프레임이 튄다
      const budgetStart = performance.now();
      // 초저사양에서는 프레임당 패치 업로드 상한을 1장으로 제한해 D3D11 지형 버퍼 스파이크를 줄인다.
      const maxUploads = isSuperLowQuality() ? 1 : 2;
      for (let n = 0; arrived.length && n < maxUploads && performance.now() - budgetStart < 2; n++) onPatch(arrived.shift());
      if (material) {
        // 표면 텍스처가 나중에 들어오면 지형 재질에도 넘긴다
        const map = parent.material.map;
        if (material.map !== map) {
          material.map = map;
          material.color.copy(parent.material.color);
          material.needsUpdate = true;
        }
        if (map && map.wrapS !== RepeatWrapping) {
          map.wrapS = RepeatWrapping;
          map.needsUpdate = true;
        }
      }
      for (const node of drawnNodes) {
        node.drawn = false;
        if (node.mesh) node.mesh.visible = false;
      }
      drawnNodes.length = 0;
      const altitude = shipOffset.length() - body.radius;
      if (altitude > body.radius * 0.6) {
        drawnCount = 0;
        stats.drawn = 0;
        stats.rocks = 0;
        // 멀어지면 잘게 쪼갠 패치를 버린다(맨 위 6장만 남김)
        for (const root of roots) if (root.children) { root.children.forEach(dropNode); root.children = null; }
        return;
      }
      inverse.copy(parent.quaternion).invert();
      shipDir.copy(shipOffset).applyQuaternion(inverse).normalize();
      shipRadius = shipOffset.length() * 1000;
      groundUnderShip = field.heightAt(shipDir.x, shipDir.y, shipDir.z, 50);
      horizonAngle = Math.acos(Math.min(1, (R + groundUnderShip) / Math.max(R + groundUnderShip + 1, shipRadius)));
      drawnCount = 0;
      stats.rocks = 0;
      stats.deepest = 0;
      detailUniform.value = terrainDebug.detail && !lowQuality() ? 1 : 0;
      if (!terrainDebug.visible) { stats.drawn = 0; return; }
      const start = performance.now();
      for (const root of roots) visit(root);
      flush();
      stats.drawn = drawnCount;
      stats.updateMs += (performance.now() - start - stats.updateMs) * 0.1;
    },
    // 기체 바로 아래 지면 높이(km). 그려진 지형 삼각형과 같은 값이라 착륙·충돌 바닥으로 쓴다.
    groundHeight(parent, shipOffset) {
      stats.groundCalls++;
      inverse.copy(parent.quaternion).invert();
      local.copy(shipOffset).applyQuaternion(inverse).normalize();
      return surfaceHeight(local.x, local.y, local.z) / 1000;
    },
    get drawnPatches() { return drawnCount; },
    readStats() {
      const out = { ...stats, nodes: nodes.size, inFlight: inFlight.size, maxLevel };
      stats.groundCalls = 0;
      return out;
    },
    dispose() {
      disposed = true;
      listeners.delete(key);
      // 워커 내부의 높이장 캐시도 함께 지워 RAM 잔류를 막는다.
      if (worker) worker.postMessage({ type: "dispose", key });
      for (const node of [...nodes.values()]) dropNode(node);
      material?.dispose();
      rockMaterial?.dispose();
      void getTexture;
    },
  };
}
