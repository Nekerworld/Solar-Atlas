// 소행성·혜성 핵의 실측(또는 관측 기반) 형상. 중심은 부피 중심, 크기는 부피 등가 반지름 = 1로 맞춘다
import * as THREE from "three";
import { DRACOLoader, GLTFLoader } from "three-stdlib";
import { assetUrl } from "../../assetUrl";

const FILES = { Bennu: "glb", Arrokoth: "glb", Vesta: "glb", Didymos: "glb", Dimorphos: "glb", Tempel1: "glb", Wild2: "glb", Dinkinesh: "glb", Selam: "glb", Donaldjohanson: "glb" };
const pathOf = name => assetUrl(`/assets/models/natural/${name}/scene.${FILES[name] ?? "gltf"}`);

// 닫힌 삼각형 메시의 부피와 부피 중심
export function volumeOf(geometry) {
  const p = geometry.attributes.position;
  const index = geometry.index;
  const count = index ? index.count : p.count;
  const [a, b, c, cross] = Array.from({ length: 4 }, () => new THREE.Vector3());
  const center = new THREE.Vector3();
  let volume = 0;
  for (let i = 0; i < count; i += 3) {
    const at = k => (index ? index.getX(i + k) : i + k);
    a.fromBufferAttribute(p, at(0));
    b.fromBufferAttribute(p, at(1));
    c.fromBufferAttribute(p, at(2));
    const v = a.dot(cross.crossVectors(b, c)) / 6;
    volume += v;
    center.addScaledVector(a.add(b).add(c), v / 4);
  }
  return { volume: Math.abs(volume), center: center.divideScalar(volume || 1) };
}

export function normalizeBody(geometry) {
  const { volume, center } = volumeOf(geometry);
  geometry.translate(-center.x, -center.y, -center.z);
  const s = 1 / Math.cbrt(volume * 3 / (4 * Math.PI));
  geometry.scale(s, s, s);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

// 가까이서 매끈한 회색 덩어리로 보이지 않게 표면 무늬를 세 방향에서 입힌다(좌표 = 천체 반지름)
export function addRegolith(material, texture) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  material.onBeforeCompile = shader => {
    shader.uniforms.regolith = { value: texture };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRock;\nvarying vec3 vRockNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = position;\nvRockNormal = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
uniform sampler2D regolith;
varying vec3 vRock;
varying vec3 vRockNormal;
float rockGrain(vec3 p, vec3 w) {
  return dot(w, vec3(texture2D(regolith, p.yz).g, texture2D(regolith, p.zx).g, texture2D(regolith, p.xy).g));
}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
vec3 rockWeight = pow(abs(normalize(vRockNormal)), vec3(4.0));
rockWeight /= rockWeight.x + rockWeight.y + rockWeight.z;
float grain = rockGrain(vRock * 0.7, rockWeight) * 0.45 + rockGrain(vRock * 3.1, rockWeight) * 0.35 + rockGrain(vRock * 17.0, rockWeight) * 0.2;
diffuseColor.rgb *= 0.55 + 0.9 * grain;`);
  };
  material.customProgramCacheKey = () => "chronicle-regolith";
  return material;
}

/** 형상 하나를 읽어 { geometry, material }로 돌려준다. color는 색 지도가 없는 형상에만 쓴다 */
export async function loadNaturalBody(name, { color = "#888", grain = null } = {}) {
  const draco = new DRACOLoader().setDecoderPath(assetUrl("/assets/models/draco/"));
  try {
    const { scene } = await new GLTFLoader().setDRACOLoader(draco).loadAsync(pathOf(name));
    scene.updateMatrixWorld(true);
    let mesh = null;
    scene.traverse(node => { if (node.isMesh && !mesh) mesh = node; });
    if (!mesh) throw new Error(`${name}: 형상 메시가 없음`);
    const geometry = normalizeBody(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    const source = [mesh.material].flat()[0];
    const colored = !!geometry.attributes.color;
    const material = new THREE.MeshStandardMaterial({
      map: source.map ?? null, normalMap: source.normalMap ?? null, vertexColors: colored,
      color: source.map || colored ? source.color : color, roughness: 0.96, metalness: 0,
    });
    if (grain) addRegolith(material, grain);
    return { geometry, material };
  } finally {
    draco.dispose();
  }
}
