// 월식: 엔진은 달에 지는 지구 그림자를 그리지 않으므로 달 재질에 직접 넣는다.
// 본그림자·반그림자의 크기는 태양·지구·달의 실제 위치와 반지름으로 구한다. 월식이 아닐 때는 세기 0으로 두어 비용이 거의 없다.

const MARKER = "atlasLunarEclipse";
const OUTPUTS = ["#include <opaque_fragment>", "#include <output_fragment>"];
/** 지구 대기가 그림자를 조금 키운다(월식 예보에서 쓰는 약 1~2%) */
const ATMOSPHERE = 1.015;

/**
 * 지구 그림자와 달의 위치 관계. 벡터는 모두 같은 단위(m)의 [x, y, z].
 *
 * @returns {{umbra: number, penumbra: number, offset: number, axis: number[], covered: number}|null}
 *   offset은 그림자 축에서 달 중심까지의 거리, covered는 본그림자가 달을 덮은 정도(0~1). 달이 그림자 밖이면 null
 */
export function lunarShadow({ sun, earth, moon, sunRadius, earthRadius, moonRadius }) {
  const toEarth = earth.map((v, i) => v - sun[i]);
  const toMoon = moon.map((v, i) => v - earth[i]);
  const distance = Math.hypot(...toEarth);
  if (!(distance > 0) || !(sunRadius > 0) || !(earthRadius > 0) || !(moonRadius > 0)) return null;
  const axis = toEarth.map((v) => v / distance);
  const along = toMoon.reduce((sum, v, i) => sum + v * axis[i], 0);
  if (along <= 0) return null; // 달이 태양 쪽에 있다
  const offset = Math.hypot(...toMoon.map((v, i) => v - along * axis[i]));
  const radius = earthRadius * ATMOSPHERE;
  const umbra = radius - along * (sunRadius - earthRadius) / distance;
  const penumbra = radius + along * (sunRadius + earthRadius) / distance;
  if (offset > penumbra + moonRadius) return null;
  const covered = Math.min(1, Math.max(0, (umbra + moonRadius - offset) / (2 * moonRadius)));
  return { umbra, penumbra, offset, axis, covered };
}

// 달 표면의 점마다 그림자 축까지의 거리로 밝기를 정한다. 본그림자 안은 지구 대기를 지나온 붉은빛만 남고 가장자리가 조금 더 밝다.
// 실제로는 햇빛의 1만분의 1 정도지만, 달이 다 가려지면 눈이 어둠에 익어 붉게 보이므로 덮인 정도(atlasEclipse.w)만큼 올린다.
const SHADE = `
  if (atlasEclipse.x > 0.0) {
    vec3 atlasPoint = atlasShadowOffset - vViewPosition - atlasMoonView;
    float atlasAway = length(atlasPoint - atlasShadowAxis * dot(atlasPoint, atlasShadowAxis));
    float atlasSunlit = pow(smoothstep(atlasEclipse.x, atlasEclipse.y, atlasAway), 0.45);
    float atlasRim = clamp(atlasAway / atlasEclipse.x, 0.0, 1.0);
    vec3 atlasRed = mix(vec3(0.42, 0.10, 0.035), vec3(0.85, 0.34, 0.16), atlasRim * atlasRim * atlasRim);
    outgoingLight *= mix(atlasRed * mix(0.05, 1.4, atlasEclipse.w * atlasEclipse.w), vec3(1.0), atlasSunlit);
  }
`;

/** 엔진 달 재질의 조각 셰이더에 그림자를 넣는다. 넣을 자리가 없으면 null */
export function eclipsedShader(source) {
  const output = OUTPUTS.find((chunk) => source?.includes(chunk));
  if (!output || !source.includes("vViewPosition") || source.includes(MARKER)) return null;
  return `// ${MARKER}\nuniform vec4 atlasEclipse;\nuniform vec3 atlasShadowOffset;\nuniform vec3 atlasShadowAxis;\nuniform vec3 atlasMoonView;\n${
    source.replace(output, `${SHADE}\n  ${output}`)}`;
}

export function createLunarEclipse(three) {
  const uniforms = {
    atlasEclipse: { value: new three.Vector4() }, // 본그림자 반지름, 반그림자 반지름, (안 씀), 덮인 정도
    atlasShadowOffset: { value: new three.Vector3() }, // 그림자 축에서 달 중심으로(시점 좌표)
    atlasShadowAxis: { value: new three.Vector3() },
    atlasMoonView: { value: new three.Vector3() },
  };
  const position = new three.Vector3();
  const world = (object) => object.getWorldPosition(position).toArray();
  let age = 0;

  function patch(moon) {
    moon.traverse((child) => {
      const material = child.material;
      if (!child.isMesh || !material?.isMeshStandardMaterial || material.userData[MARKER]) return;
      material.userData[MARKER] = true;
      const compile = material.onBeforeCompile;
      const key = material.customProgramCacheKey?.bind(material);
      material.onBeforeCompile = function (shader, renderer) {
        compile?.call(this, shader, renderer);
        const source = eclipsedShader(shader.fragmentShader);
        if (!source) return;
        shader.fragmentShader = source;
        Object.assign(shader.uniforms, uniforms);
      };
      material.customProgramCacheKey = () => `${key?.() ?? ""}|${MARKER}`;
      material.needsUpdate = true;
    });
  }

  return {
    update({ objects, camera, active }) {
      const { sun, earth, moon } = objects ?? {};
      const state = active && sun && earth && moon ? lunarShadow({
        sun: world(sun), earth: world(earth), moon: world(moon),
        sunRadius: sun.props?.radius?.scalar, earthRadius: earth.props?.radius?.scalar, moonRadius: moon.props?.radius?.scalar,
      }) : null;
      if (!state) { uniforms.atlasEclipse.value.set(0, 0, 0, 0); age = 0; return; }
      // 달 메시는 가까이 볼 때 늦게 만들어지므로 식이 진행되는 동안 가끔 다시 찾는다
      if (age % 60 === 0) patch(moon);
      age += 1;
      uniforms.atlasEclipse.value.set(state.umbra, state.penumbra, 0, state.covered);
      uniforms.atlasShadowAxis.value.fromArray(state.axis).transformDirection(camera.matrixWorldInverse);
      const earthAt = world(earth);
      const moonAt = world(moon);
      const toMoon = moonAt.map((v, i) => v - earthAt[i]);
      const along = toMoon.reduce((sum, v, i) => sum + v * state.axis[i], 0);
      const offset = uniforms.atlasShadowOffset.value.fromArray(toMoon.map((v, i) => v - along * state.axis[i]));
      const length = offset.length();
      if (length > 0) offset.transformDirection(camera.matrixWorldInverse).multiplyScalar(length);
      uniforms.atlasMoonView.value.fromArray(moonAt).applyMatrix4(camera.matrixWorldInverse);
    },
  };
}
