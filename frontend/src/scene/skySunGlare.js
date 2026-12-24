// 위성 지표에서 모행성이 태양 가까이 있을 때: 엔진은 태양 눈부심을 화면 전체에 더하므로 모행성 원반까지 밝아지고,
// 그 위에 모행성 대기 색이 입혀져 밤 쪽이 주황색으로 빛나 보인다. 눈부심에서 모행성 원반을 도려내 어두운 밤 쪽으로 남긴다.
// 실제 눈·카메라의 눈부심은 원반 위에도 번지지만, 행성을 알아볼 수 있게 어둡게 두기로 했다(사용자 결정, 2026-12-24).

const MARKER = "atlasGlareOccluder";
const ANCHOR = "float centreDeg = angleDeg(dir, uSunDir);";

/**
 * 엔진 눈부심 조각 셰이더에 원반 가림을 넣는다. 넣을 자리가 없으면 null.
 *
 * @param {string} source
 * @returns {string|null}
 */
export function occludedGlareShader(source) {
  if (typeof source !== "string" || source.includes(MARKER) || !source.includes(ANCHOR) || !source.includes("void main() {")) return null;
  return source
    .replace("void main() {", `uniform vec4 ${MARKER}; // 시점 좌표 방향, 각반지름(도, 0이면 없음)\nvoid main() {`)
    .replace(ANCHOR, `if (${MARKER}.w > 0.0 && angleDeg(dir, ${MARKER}.xyz) < ${MARKER}.w) discard;\n  ${ANCHOR}`);
}

/** 거리와 반지름(같은 단위)으로 구한 구의 각반지름(도). 구 안이거나 값이 없으면 0 */
export function angularRadiusDeg(radius, distance) {
  return radius > 0 && distance > radius ? Math.asin(radius / distance) * 180 / Math.PI : 0;
}

/** @param {object} three 엔진의 three 모듈 */
export function createGlareOccluder(three) {
  const uniform = { value: new three.Vector4() };
  const center = new three.Vector3();
  const eye = new three.Vector3();
  let patched = false;
  let age = 0;

  function patch(scene) {
    scene.traverse((child) => {
      if (patched || child.name !== "sun glare" || !child.material?.uniforms) return;
      const shader = occludedGlareShader(child.material.fragmentShader);
      patched = true;
      if (!shader) return;
      child.material.uniforms[MARKER] = uniform;
      child.material.fragmentShader = shader;
      child.material.needsUpdate = true;
    });
  }

  return {
    /** @param {{scene: object, objects: object, body: string, camera: object, active: boolean}} options */
    update({ scene, objects, body, camera, active }) {
      const parentName = objects?.[body]?.props?.parent?.name ?? objects?.[body]?.props?.parent;
      const parent = active && parentName && parentName !== "sun" ? objects[parentName] : null;
      if (!parent) { uniform.value.set(0, 0, 0, 0); return; }
      // 눈부심 메시는 늦게 만들어질 수 있으므로 찾을 때까지 가끔 다시 본다
      if (!patched && age++ % 60 === 0) patch(scene);
      parent.getWorldPosition(center).sub(camera.getWorldPosition(eye));
      const radius = angularRadiusDeg(parent.props?.radius?.scalar, center.length());
      center.transformDirection(camera.matrixWorldInverse);
      uniform.value.set(center.x, center.y, center.z, radius);
    },
  };
}
