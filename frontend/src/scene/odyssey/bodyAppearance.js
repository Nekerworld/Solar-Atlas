import { DoubleSide, EquirectangularReflectionMapping, Group, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, sRGBEncoding, Texture, Vector3 } from "three";
import { DRACOLoader, GLTFLoader } from "three-stdlib";
import { assetUrl } from "../../assetUrl";
import { fillTexture } from "../textureBitmaps";
import { isSuperLowQuality, textureMaxWidth } from "../../data/preferences";
import { SpacecraftModel } from "../spacecraftModel";

// 오디세이 비행 화면과 지도가 함께 쓰는 천체 겉모습: 유니버스와 같은 표면 텍스처, 구형이 아닌 천체의 실제 모형, 자전.
const textures = new Map();
const templates = new Map();
let modelLoader = null;

export function bodyTexture(src, { background = false } = {}) {
  if (!src) return null;
  const key = `${src}|${background}`;
  if (!textures.has(key)) {
    const texture = new Texture();
    // 초저사양은 배경도 1K로 제한하고, 낮음은 2K(배경 4K), 그 외 4K를 쓴다
    fillTexture(texture, src, null, background ? (isSuperLowQuality() ? 1024 : 4096) : Math.min(4096, textureMaxWidth()));
    texture.encoding = sRGBEncoding;
    if (background) texture.mapping = EquirectangularReflectionMapping;
    textures.set(key, texture);
  }
  return textures.get(key);
}

function loadTemplate(src) {
  if (!templates.has(src)) {
    if (!modelLoader) {
      const draco = new DRACOLoader().setDecoderPath(assetUrl("/assets/models/draco/"));
      draco.setWorkerLimit(1);
      modelLoader = new GLTFLoader().setDRACOLoader(draco);
    }
    templates.set(src, modelLoader.loadAsync(assetUrl(src)).then(({ scene }) => scene).catch((error) => {
      console.warn(`Odyssey body model could not load: ${src}; keeping the sphere.`, error);
      return null;
    }));
  }
  return templates.get(src);
}

// 구형 메시(반경으로 크기를 맞춘 단위 구)에 실제 모형을 붙인다. 모형이 뜨면 구는 숨긴다.
export function attachBodyModel(mesh, body, isDisposed = () => false) {
  if (!body.modelSrc) return;
  loadTemplate(body.modelSrc).then((template) => {
    if (!template || isDisposed()) return;
    try {
      const model = new SpacecraftModel(template, body.name, { natural: body.modelKind === "natural" });
      mesh.add(model.group);
      mesh.material.visible = false;
      mesh.userData.bodyModel = model;
    } catch (error) {
      console.warn(`Odyssey body model is unusable: ${body.name}`, error);
    }
  });
}

// 토성처럼 텍스처 고리가 있는 천체(body.ring)의 고리. 반경 1 단위(행성 반경 기준)로 만들고, 적도면(로컬 XZ)에 눕힌다.
// 유니버스와 같은 고리 반경·텍스처·UV 배치를 쓴다.
export function createTexturedRing(body) {
  const ring = body.ring;
  if (!ring) return null;
  const geometry = new RingGeometry(ring.innerRadius * 2 / body.radius, ring.outerRadius * 2 / body.radius, 256, 4);
  const texture = bodyTexture(ring.textureSrc);
  if (texture) {
    const uvs = geometry.attributes.uv.array;
    const { phiSegments, thetaSegments } = geometry.parameters;
    let c = 0;
    for (let j = 0; j <= phiSegments; j++) {
      for (let i = 0; i <= thetaSegments; i++) {
        uvs[c++] = j / phiSegments;
        uvs[c++] = i / thetaSegments;
      }
    }
  }
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    map: texture, color: texture ? 0xffffff : ring.color, transparent: true, side: DoubleSide, depthWrite: false,
  }));
  mesh.rotation.x = Math.PI / 2;
  const group = new Group();
  group.add(mesh);
  group.userData.outerRadius = ring.outerRadius * 2;
  group.userData.dispose = () => {
    geometry.dispose();
    mesh.material.dispose();
  };
  return group;
}

const SPIN_AXIS = new Vector3(0, 1, 0);
const spin = new Quaternion();
// 자전: 유니버스 데이터의 자전 주기(시간, 음수는 역행)로 실제 속도로 돈다. 공전은 하지 않는다.
export function applySpin(mesh, base, body, seconds) {
  const period = body.rotationPeriod;
  if (!period) {
    mesh.quaternion.copy(base);
    return;
  }
  spin.setFromAxisAngle(SPIN_AXIS, (2 * Math.PI * seconds) / (period * 3600));
  mesh.quaternion.copy(base).multiply(spin);
}

// 오디세이 종료 시 캐시해 둔 천체 표면 텍스처와 GLTF 템플릿을 즉시 해제한다(super-low VRAM/RAM 회수).
export function clearOdysseyBodyCache() {
  for (const texture of textures.values()) texture.dispose();
  textures.clear();
  templates.clear();
}
