// 지상 천구에서 성운 쪽으로 확대하면 유니버스의 3D 성운 모형(굽힌 볼륨)을 그 자리에 띄운다.
//
// 오리온 분자운 복합체는 atlasSky.js의 오리온 미리보기가 따로 그린다. 나머지 모형 성운은 여기서 다룬다.
// - 모형은 관측자에서 성운 거리(pc)만큼 떨어진 실제 방향에 실제 크기로 놓는다(천구 단위 1 = 1 pc, 묶음 배율 = 1 pc).
// - 좌표는 J2000이라, 천구 이름표처럼 엔진의 세차 회전(scene.stellarFrame)을 묶음에 그대로 입힌다.
// - 시야가 성운의 각지름에 견줄 만큼 좁아질 때만 불러와 보이고, 시야 밖으로 나가면 숨긴다.
// - 한 번에 MAX_LOADED개까지만 메모리에 두고, 오래 안 본 것부터 내린다.

import { CRAB_NEBULA_ID, nebulae } from "../data/universeCatalog";
import { isLowQuality, isSuperLowQuality } from "../data/preferences";
import { equatorialToScene } from "../utils/ephemerisInterp";
import { createSkyNebulaVolume, disposeBakedOrionVolume } from "./bakedOrionVolume";

const DEG = Math.PI / 180;
const MAX_LOADED = 6;
// 지상에서 성운은 아주 희미한 얼룩으로만 보인다(피드백: 매우 흐리게). 오리온 미리보기와 같은 값.
export const SKY_NEBULA_OPACITY = 0.12;
// 성운 각지름이 시야의 이 비율(4%)을 넘으면 나타나기 시작해 15%에서 다 보인다.
const REVEAL_START = 0.04;
const REVEAL_FULL = 0.15;
const ORION_COMPLEX_ID = "nebula:orion-complex";

/** 모형이 있는 성운(오리온 복합체 제외). */
export const SKY_MODEL_NEBULAE = nebulae.filter((nebula) =>
  nebula.id !== ORION_COMPLEX_ID && (nebula.bakedVolume || nebula.id === CRAB_NEBULA_ID)
  && Number.isFinite(nebula.raDeg) && Number.isFinite(nebula.decDeg) && nebula.distancePc > 0);

/** 성운의 겉보기 반지름(도). */
export function nebulaAngularRadius(nebula) {
  const half = Array.isArray(nebula.halfExtentPc) ? Math.max(...nebula.halfExtentPc) : Number(nebula.radius) || 0;
  return Math.atan(half / nebula.distancePc) / DEG;
}

/** 시야(도)에 대한 모형의 드러남 정도(0~1). */
export function nebulaReveal(radiusDeg, fovDeg) {
  if (!(fovDeg > 0)) return 0;
  const t = Math.min(1, Math.max(0, ((2 * radiusDeg / fovDeg) - REVEAL_START) / (REVEAL_FULL - REVEAL_START)));
  return t * t * (3 - 2 * t);
}

/**
 * @param {object} three 천구 엔진의 three
 * @param {object} scene 천구 엔진의 장면
 * @param {number} parsecMeters 천구 단위(m)로 본 1 pc
 * @param {object} [stellarFrame] 엔진의 세차 회전(J2000 → 그날의 좌표)
 */
export function createSkyNebulae(three, scene, parsecMeters, stellarFrame) {
  const group = new three.Group();
  group.scale.setScalar(parsecMeters);
  scene.add(group);
  const north = new three.Vector3(...equatorialToScene(0, 90));
  const sight = new three.Vector3();
  const cameraPosition = new three.Vector3();
  const worldDirection = new three.Vector3();
  const entries = SKY_MODEL_NEBULAE.map((system) => ({
    system,
    direction: new three.Vector3(...equatorialToScene(system.raDeg, system.decDeg)),
    radiusDeg: nebulaAngularRadius(system),
    mesh: null,
    lastSeen: 0,
  }));
  let frame = 0;

  // 실행 중 품질 전환도 즉시 반영되도록 매 프레임 참조하는 동적 레이마칭 샘플 수 (super-low 16 · low 28 · 기본 48)
  const sampleCount = () => (isSuperLowQuality() ? 16 : isLowQuality() ? 28 : 48);

  function load(entry) {
    const { system } = entry;
    const mesh = createSkyNebulaVolume(three, system, system.id === CRAB_NEBULA_ID);
    if (!mesh) return null;
    const towardObserver = entry.direction.clone().negate();
    const right = new three.Vector3().crossVectors(north, towardObserver).normalize();
    const up = new three.Vector3().crossVectors(towardObserver, right);
    mesh.quaternion.setFromRotationMatrix(new three.Matrix4().makeBasis(right, up, towardObserver));
    mesh.rotateZ((system.positionAngleDeg ?? 0) * DEG);
    mesh.position.copy(entry.direction).multiplyScalar(system.distancePc);
    mesh.material.uniforms.uSampleCount.value = sampleCount();
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }

  function evict() {
    const loaded = entries.filter((entry) => entry.mesh);
    if (loaded.length <= MAX_LOADED) return;
    loaded.sort((a, b) => a.lastSeen - b.lastSeen);
    for (const entry of loaded.slice(0, loaded.length - MAX_LOADED)) {
      if (entry.lastSeen === frame) continue;
      disposeBakedOrionVolume(entry.mesh);
      entry.mesh = null;
    }
  }

  return {
    entries,
    /**
     * @param {{camera: object, visible: boolean, hidden: (id: string) => boolean}} options
     */
    update({ camera, visible, hidden }) {
      frame += 1;
      if (stellarFrame) group.quaternion.copy(stellarFrame.quaternion);
      const fov = camera.fov;
      camera.getWorldDirection(sight);
      camera.getWorldPosition(cameraPosition);
      for (const entry of entries) {
        worldDirection.copy(entry.direction).applyQuaternion(group.quaternion);
        const away = Math.acos(Math.min(1, Math.max(-1, sight.dot(worldDirection)))) / DEG;
        const reveal = visible && !hidden(entry.system.id) && away < (fov * 0.75) + entry.radiusDeg
          ? nebulaReveal(entry.radiusDeg, fov) : 0;
        if (reveal > 0 && !entry.mesh) entry.mesh = load(entry);
        const { mesh } = entry;
        if (!mesh) continue;
        mesh.visible = reveal > 0 && Boolean(mesh.userData.ready);
        if (reveal > 0) entry.lastSeen = frame;
        if (!mesh.visible) continue;
        const { uniforms } = mesh.material;
        uniforms.uSampleCount.value = sampleCount();
        uniforms.uOpacity.value = SKY_NEBULA_OPACITY * reveal;
        mesh.worldToLocal(uniforms.uCamera.value.copy(cameraPosition));
      }
      if (frame % 60 === 0) evict();
    },
    dispose() {
      for (const entry of entries) {
        if (entry.mesh) disposeBakedOrionVolume(entry.mesh);
        entry.mesh = null;
      }
      group.removeFromParent();
    },
  };
}
