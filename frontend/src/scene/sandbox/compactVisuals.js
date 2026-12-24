import * as THREE from "three";
import { CometTail, cometActivity } from "../cometTail";
import { createMagnetosphere, createNeutronSurface, neutronStarStyle } from "../compactStarModel";
import { createLensedHole } from "../genesisStarFx";
import { BACKDROP_GLSL } from "./skyDome";

// 블랙홀·펄서·혜성의 겉모습. 유니버스와 제네시스에서 쓰는 모델을 샌드박스 천체 크기에 맞춰 얹는다.

// 블랙홀: 휘어진 빛의 경로를 따라가 그린 그림자·원반·뒤쪽 하늘. 원반은 보기 위한 연출이다(물질이 없는 블랙홀은 실제로 어둡다)
// 멀리서는 원반만 얹고, 가까이서(지평선 반지름 12픽셀부터) 뒤 풍경을 휜다. 휜 풍경은 장면을 먼저 그린 사본에서 읽는다
export const LENS_LAYER = 1;
const NO_SCENE = new THREE.Texture();
export function createHoleVisual(sky) {
  const lens = { holeScene: { value: NO_SCENE }, holeLens: { value: 0 }, holeHasScene: { value: 0 }, holeProjection: { value: new THREE.Matrix4() } };
  const hole = createLensedHole({ sky: { glsl: BACKDROP_GLSL, uniforms: { ...sky.uniforms, ...lens } } });
  return {
    group: hole.group,
    lensing: () => hole.group.visible && lens.holeLens.value > 0,
    update({ mesh, camera, time, pixels, scene }) {
      lens.holeLens.value = THREE.MathUtils.smoothstep(pixels, 12, 30);
      const layered = Boolean(scene) && lens.holeLens.value > 0;
      lens.holeHasScene.value = layered ? 1 : 0;
      lens.holeScene.value = layered ? scene : NO_SCENE;
      lens.holeProjection.value.copy(camera.projectionMatrix);
      hole.group.traverse(object => object.layers.set(layered ? LENS_LAYER : 0));
      hole.group.position.copy(mesh.position);
      hole.update(time, mesh.scale.x * 2, camera); // 모델은 사건의 지평선을 0.5로 둔다
    },
    dispose() {
      hole.group.removeFromParent();
      hole.dispose();
    },
  };
}

// 펄서: 자기력선과 두 줄기 빛이 자전축에서 기울어진 채 함께 돈다
export function createPulsarVisual(body, mesh) {
  const record = { name: `${body.name}${body.id}`, type: "neutron-star", tags: ["pulsar"], field: 1e12, period: 0.1 };
  const style = neutronStarStyle(record);
  mesh.material.dispose();
  mesh.material = createNeutronSurface(style);
  const group = new THREE.Group();
  const model = createMagnetosphere(record, 1, style);
  group.add(model);
  let spin = 0;
  return {
    group,
    update({ camera, time, dt, reduceMotion }) {
      if (!reduceMotion) spin = (spin + dt * 1.6) % (Math.PI * 2);
      group.position.copy(mesh.position);
      group.scale.setScalar(mesh.scale.x);
      group.rotation.y = spin;
      mesh.rotation.y = spin;
      model.userData.effectPhase.value = time * 2;
      mesh.material.uniforms.time.value = time;
      void camera;
    },
    dispose() {
      group.removeFromParent();
      const materials = new Set();
      group.traverse(object => {
        object.geometry?.dispose();
        if (object.material) materials.add(object.material);
      });
      materials.forEach(material => material.dispose());
    },
  };
}

// 소행성은 혜성으로 분류되어 있어도 꼬리가 없다
const TAILLESS = new Set(["베스타", "베누", "아포피스"]);
export const hasTail = body => body.kind === "comet" && !TAILLESS.has(body.name);

// 혜성: 별 반대쪽으로 곧게 뻗는 푸른 이온 꼬리와, 지나온 길 쪽으로 휘는 노란 먼지 꼬리
export function createCometVisual() {
  const holder = new THREE.Group();
  const tail = new CometTail(holder, holder);
  tail.group.visible = true;
  let level = 0;
  return {
    group: holder,
    // sun: 빛을 내는 천체까지의 방향(단위)과 거리(AU), perPixel: 혜성 자리에서 1픽셀의 크기(AU)
    update({ mesh, camera, body, sun, perPixel, dt, reduceMotion }) {
      const target = sun ? cometActivity(sun.distance) : 0;
      level += (target - level) * (reduceMotion ? 1 : 1 - Math.exp(-dt / 0.3));
      tail.group.visible = level > 0.004;
      if (!tail.group.visible) return;
      if (!reduceMotion) tail.elapsed += dt;
      holder.position.copy(mesh.position);
      tail.antiSun.copy(sun?.direction ?? tail.antiSun).negate();
      tail.cameraLocal.copy(camera.position).sub(mesh.position);
      tail.cameraUp.copy(camera.up);
      tail.backward.fromArray(body.velocity).negate();
      tail.backward.addScaledVector(tail.antiSun, -tail.backward.dot(tail.antiSun));
      if (tail.backward.lengthSq() > 1e-16) tail.backward.normalize();
      // 실제 꼬리 길이(1 AU에서 약 0.17 AU)를 쓰되, 멀리서도 보이게 화면 90픽셀 안팎은 지킨다
      const strength = level ** 0.55;
      const length = Math.max(0.25, perPixel * 130) * strength;
      const nucleus = mesh.scale.x;
      tail.updateRibbon(tail.dust, length * 0.72, length * 0.28, nucleus, Math.min(1, strength * 0.9));
      tail.updateRibbon(tail.ion, length, 0, nucleus, Math.min(1, strength * 1.2));
      tail.coma.scale.setScalar(Math.max(nucleus * 5, perPixel * 26 * strength));
      tail.coma.material.opacity = Math.min(0.9, strength);
    },
    dispose() {
      tail.dispose();
      holder.removeFromParent();
    },
  };
}
