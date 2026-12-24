// 위성 지표의 행성 반사광(지구조·토성조 …): 위성에 서 있으면 모행성이 햇빛을 되비춰 밤에도 땅이 희미하게 보인다.
// 모행성 중심에 점광원 하나를 두고 세기를 '모행성에 닿는 햇빛 × 반사율 × 반경² × 위상 함수'로 맞춘다.
// 점광원은 거리 제곱으로 줄어들므로(decay 2) 위성에 닿는 빛은 E☉ · p · (R/d)² · Φ(α)가 된다.
// 모행성 겉면은 광원이 안쪽에 있어 빛을 받지 않는다(N·L < 0).

/**
 * 램버트 구의 위상 함수: 정면(α = 0)에서 1, 뒤(α = π)에서 0.
 *
 * @param {number} alpha 모행성에서 본 태양과 위성 사이 각(라디안)
 */
export function lambertPhase(alpha) {
  const a = Math.min(Math.PI, Math.max(0, alpha));
  return (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI;
}

/**
 * 모행성 중심에 둘 점광원 세기. 위성에서 받는 조도 = 반환값 / d²(위성–모행성 거리).
 *
 * @param {{sunIntensity: number, sunPosition: number[], parentPosition: number[], moonPosition: number[],
 *   parentRadius: number, albedo: number}} input 위치는 같은 단위(m)의 [x, y, z]
 */
export function planetshineIntensity({ sunIntensity, sunPosition, parentPosition, moonPosition, parentRadius, albedo }) {
  const toSun = sunPosition.map((v, i) => v - parentPosition[i]);
  const toMoon = moonPosition.map((v, i) => v - parentPosition[i]);
  const length = (v) => Math.hypot(...v);
  const sunDistance = length(toSun);
  const moonDistance = length(toMoon);
  if (!(sunDistance > 0) || !(moonDistance > 0) || !(parentRadius > 0)) return 0;
  const cosine = toSun.reduce((sum, v, i) => sum + v * toMoon[i], 0) / (sunDistance * moonDistance);
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosine)));
  const sunlight = sunIntensity / (sunDistance * sunDistance);
  return sunlight * Math.max(0, albedo) * parentRadius * parentRadius * lambertPhase(alpha);
}

/**
 * 눈의 암순응 보정. 엔진 노출은 밤에도 햇빛 기준이고 어두운 쪽을 눌러 그리므로, 햇빛의 1/10000(달의 지구조)인
 * 빛은 화면에서 검정이다. 실제로 어둠에 익은 눈은 그 땅을 본다.
 * 반사광이 그 자리 햇빛의 6%보다 약하면 6%까지(최대 1000배) 올린다. 달 자정(보름 지구)에서 땅이 희미하게
 * 드러나는 정도로 맞췄다(300배는 검정, 600배는 희미, 1500배는 회색이었다). 토성 곁 미마스(약 4.6%)는 거의 그대로다.
 */
export const PLANETSHINE_MIN_RATIO = 0.06;
export const PLANETSHINE_MAX_GAIN = 1000;
export function planetshineAdaptation(ratio) {
  if (!(ratio > 0)) return 1;
  return Math.min(PLANETSHINE_MAX_GAIN, Math.max(1, PLANETSHINE_MIN_RATIO / ratio));
}

/** 반사율 자료가 없거나 이상할 때(1 이상) 쓰는 값 */
const DEFAULT_ALBEDO = 0.3;

/**
 * @param {object} three 엔진의 three 모듈
 * @param {object} scene 엔진의 장면
 */
export function createPlanetshine(three, scene) {
  const light = new three.PointLight(0xffffff, 0, 0, 2);
  light.name = "atlas-planetshine";
  // 늘 장면에 두고 세기만 바꾼다: 빛을 넣고 빼면 모든 재질이 다시 컴파일된다
  scene.add(light);
  const sunPosition = new three.Vector3();
  const parentPosition = new three.Vector3();
  const moonPosition = new three.Vector3();

  function sunLight(sun) {
    let found = null;
    sun?.traverse?.((child) => {
      if (!found && child.isPointLight && child !== light) found = child;
    });
    return found;
  }

  return {
    light,
    /**
     * @param {{objects: object, body: string, active: boolean}} options
     */
    update({ objects, body, active }) {
      const moon = objects?.[body];
      const parentName = moon?.props?.parent?.name ?? moon?.props?.parent;
      const parent = parentName && parentName !== "sun" ? objects[parentName] : null;
      const sun = sunLight(objects?.sun);
      if (!active || !parent || !sun || !(parent.props?.radius?.scalar > 0)) {
        light.intensity = 0;
        return;
      }
      sun.getWorldPosition(sunPosition);
      parent.getWorldPosition(parentPosition);
      moon.getWorldPosition(moonPosition);
      const albedo = parent.props.albedo > 0 && parent.props.albedo < 1 ? parent.props.albedo : DEFAULT_ALBEDO;
      light.position.copy(parentPosition);
      const intensity = planetshineIntensity({
        sunIntensity: sun.intensity, sunPosition: sunPosition.toArray(), parentPosition: parentPosition.toArray(),
        moonPosition: moonPosition.toArray(), parentRadius: parent.props.radius.scalar, albedo,
      });
      // 위성 자리의 햇빛 대비 반사광 비율로 암순응 보정을 정한다
      const ratio = (intensity / moonPosition.distanceToSquared(parentPosition))
        / (sun.intensity / moonPosition.distanceToSquared(sunPosition));
      light.intensity = intensity * planetshineAdaptation(ratio);
      light.updateMatrixWorld();
    },
    dispose() {
      light.removeFromParent();
      light.dispose?.();
    },
  };
}
