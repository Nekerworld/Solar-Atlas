// 고리 행성의 뒤쪽 고리가 행성 원반 위에 비쳐 보이는 문제를 막는다.
// 천구 카메라는 near 0.3 m, far 약 3×10²¹ m라 토성 거리(10⁹~10¹² m)에서는 깊이 버퍼가 행성 앞면과 그 뒤 고리를
// 가르지 못한다. 그래서 행성 뒤를 지나는 고리가 원반 위에 그려지고, 그중 행성 그림자에 든 부분은 검은 띠로 보였다.
// 고리 셰이더에서 시선이 행성 구를 먼저 지나는 조각을 버린다(엔진 행성 메시는 반지름 uPlanetRadius인 구다).

const MARKER = "atlasRingOcclusion";
const ANCHOR = "if (opacity < 0.01) discard;";

export const RING_OCCLUSION_GLSL = `
  {
    // 카메라에서 이 고리 조각까지의 시선이 행성 구를 먼저 지나면 행성 뒤라서 보이지 않는다
    vec3 atlasRay = vWorldPos - cameraPosition;
    float atlasLength = length(atlasRay);
    atlasRay /= atlasLength;
    vec3 atlasFromCenter = cameraPosition - uPlanetCenter;
    float atlasB = dot(atlasFromCenter, atlasRay);
    float atlasC = dot(atlasFromCenter, atlasFromCenter) - uPlanetRadius * uPlanetRadius;
    float atlasH = atlasB * atlasB - atlasC;
    if (atlasH > 0.0) {
      float atlasNear = -atlasB - sqrt(atlasH);
      if (atlasNear > 0.0 && atlasNear < atlasLength) discard;
    }
  }`;

/**
 * 엔진 고리 조각 셰이더에 행성 가림 검사를 넣는다. 넣을 자리가 없으면 null.
 *
 * @param {string} source 고리 ShaderMaterial의 fragmentShader
 * @returns {string|null}
 */
export function occludedRingShader(source) {
  if (typeof source !== "string" || source.includes(MARKER) || !source.includes(ANCHOR)) return null;
  return source.replace(ANCHOR, `${ANCHOR}\n  // ${MARKER}${RING_OCCLUSION_GLSL}`);
}

/** 엔진 고리 재질인지: 행성 중심·반지름과 고리 안팎 반지름 유니폼이 있다 */
export function isEngineRingMaterial(material) {
  const uniforms = material?.uniforms;
  return Boolean(uniforms?.uPlanetCenter && uniforms?.uPlanetRadius && uniforms?.uInnerRadius && uniforms?.uOuterRadius
    && typeof material.fragmentShader === "string");
}

/**
 * 고리가 있는 천체마다 엔진 고리 재질에 가림 검사를 넣는다. 이미 넣은 재질은 건너뛴다.
 *
 * @param {Record<string, object>} objects 엔진의 scene.objects
 * @returns {number} 이번에 고친 재질 수
 */
export function occludeRingsBehindPlanets(objects) {
  let patched = 0;
  for (const body of Object.values(objects ?? {})) {
    if (!body?.props?.rings || typeof body.traverse !== "function") continue;
    body.traverse((child) => {
      const material = child.material;
      if (!isEngineRingMaterial(material) || material.userData?.[MARKER]) return;
      const shader = occludedRingShader(material.fragmentShader);
      material.userData ??= {};
      material.userData[MARKER] = true;
      if (!shader) return;
      material.fragmentShader = shader;
      material.needsUpdate = true;
      patched += 1;
    });
  }
  return patched;
}
