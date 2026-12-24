import { assetUrl } from "../assetUrl";
import { Box3, BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, PMREMGenerator, Sphere, Vector3 } from "three";
import { DRACOLoader, GLTFLoader, RoomEnvironment, mergeBufferGeometries } from "three-stdlib";
import { isLowQuality } from "../data/preferences";

// Procedural studio reflections for spacecraft only. No HDR download and no
// change to the star background or planetary lighting.
export function createSpacecraftEnvironment(renderer) {
  const generator = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  try { return generator.fromScene(room, .04); }
  finally {
    generator.dispose();
    const geometry = new Set(), materials = new Set();
    room.traverse(node => {
      if (node.isMesh) {
        geometry.add(node.geometry);
        for (const value of Array.isArray(node.material) ? node.material : [node.material]) materials.add(value);
      }
    });
    geometry.forEach(value=>value.dispose());
    materials.forEach(value=>value.dispose());
  }
}

export function applySpacecraftEnvironment(root, texture) {
  root.traverse(node => {
    if (!node.userData.spacecraftModel || !node.isMesh) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial) {
        material.envMap = texture;
        material.envMapIntensity = .8;
        material.needsUpdate = true;
      }
    }
  });
}

// Hubble (B) contains 1308 untextured static meshes sharing a default material.
// Bake their transforms once and merge compatible geometry by material. This
// does not touch the original GLB, nor other spacecraft's editable part names.
export function batchStaticModel(scene) {
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  let unsupported = false;
  scene.traverse(node => {
    if (!node.isMesh) return;
    if (node.isSkinnedMesh || Array.isArray(node.material) || Object.keys(node.geometry.morphAttributes).length) {
      unsupported = true;
      return;
    }
    const key = node.material.uuid + ':' + Object.keys(node.geometry.attributes).sort().join(',') + ':' + !!node.geometry.index;
    if (!buckets.has(key)) buckets.set(key, {material:node.material, nodes:[]});
    buckets.get(key).nodes.push(node);
  });
  if (unsupported || !buckets.size) return scene;
  const merged = new Group();
  for (const {material,nodes} of buckets.values()) {
    const geometries = nodes.map(node => node.geometry.clone().applyMatrix4(node.matrixWorld));
    const geometry = mergeBufferGeometries(geometries,false);
    geometries.forEach(value=>value.dispose());
    if (!geometry) {
      merged.traverse(node=>{ if(node.isMesh) node.geometry.dispose(); });
      return scene;
    }
    merged.add(new Mesh(geometry,material));
  }
  const originals = new Set();
  scene.traverse(node=>{ if(node.isMesh) originals.add(node.geometry); });
  originals.forEach(value=>value.dispose());
  return merged;
}

export async function loadSpacecraftTemplates(data, manager) {
  const paths = new Set();
  function visit(body) {
    if (body.modelSrc) paths.add(body.modelSrc);
    body.satellites.forEach(visit);
  }
  visit(data);
  const templates = new Map();
  if (!paths.size) return templates;
  const draco = new DRACOLoader(manager).setDecoderPath(assetUrl("/assets/models/draco/"));
  draco.setWorkerLimit(1);
  const loader = new GLTFLoader(manager).setDRACOLoader(draco);
  try {
    await Promise.all([...paths].map(async path => {
      try {
        const { scene } = await loader.loadAsync(assetUrl(path));
        templates.set(path, scene);
      } catch (error) {
        console.warn(`3D model could not load: ${path}; keeping its marker.`, error);
      }
    }));
  } finally { draco.dispose(); }
  return templates;
}

export function disposeSpacecraftTemplates(templates) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  for (const template of templates.values()) template.traverse(node => {
    if (!node.isMesh) return;
    geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material);
      Object.values(material).forEach(value => { if (value?.isTexture) textures.add(value); });
    }
  });
  for (const template of templates.values()) {
    for (const geometry of proxyCache.get(template)?.values() ?? []) geometries.add(geometry);
    proxyCache.delete(template);
  }
  geometries.forEach(value => value.dispose());
  materials.forEach(value => value.dispose());
  textures.forEach(value => value.dispose());
  templates.clear();
}


// ── 화면 크기 LOD: 모델이 작게 보일 때는 격자 군집으로 줄인 단일 메시(드로우콜 1회)로 대신 그린다.
// 정점을 GRID³ 칸에 모으고 같은 칸끼리 합쳐 삼각형 수를 수천 개 이하로 줄인다.
// 템플릿마다 한 번만 만들고, 색은 재질 색(텍스처가 있으면 평균 색)을 정점 색으로 굽는다.
const PROXY_GRID = 40;
const proxyCache = new WeakMap();
const meanColorCache = new WeakMap();

function meanTextureColor(texture) {
  const image = texture?.image;
  if (!image?.width) return null;
  if (meanColorCache.has(image)) return meanColorCache.get(image);
  let color = null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 4;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, 4, 4);
    const data = context.getImageData(0, 0, 4, 4).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
    color = new Color().setRGB(r / 4080, g / 4080, b / 4080).convertSRGBToLinear();
  } catch { color = null; }
  meanColorCache.set(image, color);
  return color;
}

function distantProxyGeometry(template) {
  let levels = proxyCache.get(template);
  if (!levels) proxyCache.set(template, levels = new Map());
  if (levels.has("distant")) return levels.get("distant");
  template.updateMatrixWorld(true);
  const box = new Box3().setFromObject(template);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const tint = new Color(0, 0, 0);
  let samples = 0;
  template.traverse(node => {
    if (!node.isMesh || samples >= 4) return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    const mean = !isLowQuality() && material?.map ? meanTextureColor(material.map) : null;
    const c = mean?.clone() ?? new Color(0.75, 0.75, 0.75);
    if (material?.color) c.multiply(material.color);
    tint.add(c);
    samples++;
  });
  if (samples > 0) tint.multiplyScalar(1 / samples);
  else tint.setRGB(0.75, 0.75, 0.75);
  const geometry = new IcosahedronGeometry(1, 0);
  geometry.scale(Math.max(1e-6, size.x / 2), Math.max(1e-6, size.y / 2), Math.max(1e-6, size.z / 2));
  geometry.translate(center.x, center.y, center.z);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  levels.set("distant", geometry);
  return geometry;
}

function proxyGeometry(template, grid) {
  if (grid <= FAR_GRID || isLowQuality()) return distantProxyGeometry(template);
  let levels = proxyCache.get(template);
  if (!levels) proxyCache.set(template, levels = new Map());
  if (levels.has(grid)) return levels.get(grid);
  template.updateMatrixWorld(true);
  const box = new Box3().setFromObject(template);
  const size = box.getSize(new Vector3());
  const cell = Math.max(size.x, size.y, size.z) / grid || 1;
  const cells = new Map();
  const sums = [];
  const triangles = [];
  const seen = new Set();
  const point = new Vector3();
  template.traverse(node => {
    if (!node.isMesh || !node.geometry.attributes.position) return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    const tint = (material?.map && meanTextureColor(material.map))?.clone() ?? new Color(1, 1, 1);
    if (material?.color) tint.multiply(material.color);
    const position = node.geometry.attributes.position;
    const index = node.geometry.index;
    const ids = new Int32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      const key = Math.floor((point.x - box.min.x) / cell) + Math.floor((point.y - box.min.y) / cell) * 4096
        + Math.floor((point.z - box.min.z) / cell) * 16777216;
      let id = cells.get(key);
      if (id === undefined) {
        id = sums.length / 7;
        cells.set(key, id);
        sums.push(0, 0, 0, 0, 0, 0, 0);
      }
      const o = id * 7;
      sums[o] += point.x; sums[o + 1] += point.y; sums[o + 2] += point.z;
      sums[o + 3] += tint.r; sums[o + 4] += tint.g; sums[o + 5] += tint.b; sums[o + 6]++;
      ids[i] = id;
    }
    const count = index ? index.count : position.count;
    const triCount = Math.floor(count / 3);
    const stride = Math.max(1, Math.ceil(triCount / 8000)) * 3;
    for (let i = 0; i + 2 < count; i += stride) {
      const a = ids[index ? index.getX(i) : i], b = ids[index ? index.getX(i + 1) : i + 1], c = ids[index ? index.getX(i + 2) : i + 2];
      if (a === b || b === c || a === c) continue;
      // 같은 세 칸을 잇는 삼각형은 한 번만(방향은 유지)
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), mid = a + b + c - lo - hi;
      const key = lo * 1e10 + mid * 1e5 + hi;
      if (seen.has(key)) continue;
      seen.add(key);
      triangles.push(a, b, c);
    }
  });
  const vertices = sums.length / 7;
  const positions = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 3);
  for (let v = 0; v < vertices; v++) {
    const o = v * 7, n = sums[o + 6];
    positions.set([sums[o] / n, sums[o + 1] / n, sums[o + 2] / n], v * 3);
    colors.set([sums[o + 3] / n, sums[o + 4] / n, sums[o + 5] / n], v * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  levels.set(grid, geometry);
  return geometry;
}

// 화면상 반지름(px) 기준 단계: 이 아래는 근사 메시, 아주 작으면 아예 그리지 않는다(라벨은 남는다)
const FULL_ENTER_PX = 90, FULL_LEAVE_PX = 70, HIDE_PX = 0.6;
const FAR_GRID = 18, DETAIL_ENTER_PX = 25, DETAIL_LEAVE_PX = 18;

export class SpacecraftModel {
  group = new Group();
  meshes = [];
  materials = [];
  constructor(template, bodyName, { natural = false, distantLod = false } = {}) {
    const model = template.clone(true);
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model);
    const size = box.getSize(new Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(longest) || longest <= 0) throw new Error("Empty spacecraft model bounds");
    const center = box.getCenter(new Vector3());
    const normalized = new Group();
    model.position.sub(center);
    normalized.add(model);
    // Natural-body catalog radii are volume-equivalent; spacecraft radii
    // remain half the longest dimension. Preserve each scientific silhouette.
    const referenceRadius = natural
      ? template.userData.naturalRadius || Math.cbrt(size.x * size.y * size.z) / 2
      : longest / 2;
    if (!Number.isFinite(referenceRadius) || referenceRadius <= 0) throw new Error("Invalid model radius");
    normalized.scale.setScalar(1 / referenceRadius);
    this.group.add(normalized);
    this.model = model;
    this.template = template;
    this.distantLod = distantLod;
    this.proxy = new Mesh(new BufferGeometry(), new MeshStandardMaterial({
      vertexColors: true, roughness: natural ? .95 : .55, metalness: natural ? 0 : .35, side: 2,
    }));
    this.emptyGeometry = this.proxy.geometry;
    this.proxy.position.copy(model.position);
    this.proxy.userData.bodyName = bodyName;
    this.proxy.visible = false;
    normalized.add(this.proxy);
    this.lod = "full";
    // Focus/labels enclose the entire model in either display mode.
    this.radiusFactor = box.getBoundingSphere(new Sphere()).radius / referenceRadius;
    const materialCopies = new Map();
    model.traverse(node => {
      if (!node.isMesh) return;
      node.userData.bodyName = bodyName;
      node.userData.spacecraftModel = !natural;
      const convert = source => {
        // Preserve the complete glTF material: base color, normal/AO maps,
        // metallic/roughness maps, alpha, double-sidedness and UV transforms.
        if (materialCopies.has(source)) return materialCopies.get(source);
        const material = source.clone();
        materialCopies.set(source,material);
        this.materials.push(material);
        return material;
      };
      node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
      this.meshes.push(node);
    });
  }
  resize(radius) { this.group.scale.setScalar(radius); }
  // pixelRadius: 모델 외접구의 화면상 반지름(px)
  updateLod(pixelRadius) {
    const lod = pixelRadius < HIDE_PX ? "hidden"
      : pixelRadius >= FULL_ENTER_PX || (this.lod === "full" && pixelRadius >= FULL_LEAVE_PX) ? "full"
        : this.distantLod && pixelRadius < (this.lod === "proxy" ? DETAIL_LEAVE_PX : DETAIL_ENTER_PX) ? "distant" : "proxy";
    if (lod === this.lod) return;
    this.lod = lod;
    this.model.visible = lod === "full";
    this.proxy.visible = lod === "proxy" || lod === "distant";
    if (this.proxy.visible) this.proxy.geometry = proxyGeometry(this.template, lod === "distant" || pixelRadius < DETAIL_ENTER_PX ? FAR_GRID : PROXY_GRID);
  }
  pickables() {
    return this.lod === "full" ? this.meshes : this.proxy.visible ? [this.proxy] : [];
  }
  dispose() {
    this.group.removeFromParent();
    this.emptyGeometry.dispose();
    this.proxy.material.dispose();
    this.materials.forEach(material => material.dispose());
    // Geometry/textures belong to the shared templates, released by SolarScene.
  }
}
