// 지상·저고도 장면의 하늘: 천정과 지평선 색이 다르고, 해 뜰 녘과 질 녘에는 태양 쪽 지평선만 붉게 물든다.
import * as THREE from "three";

const DAY_ZENITH = new THREE.Color("#2f66b5");
const DAY_HORIZON = new THREE.Color("#b9d0e6");
const NIGHT_ZENITH = new THREE.Color("#02040a");
const NIGHT_HORIZON = new THREE.Color("#0a101c");
const DUSK_HORIZON = new THREE.Color("#e08a54");
const DUSK_ZENITH = new THREE.Color("#2b3a63");

// 발사장 지면이 멀어질수록 섞일 지평선 색과 그 세기(지면 재질과 함께 쓴다)
export const horizonHaze = { color: { value: new THREE.Color() }, amount: { value: 0 } };

const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);

// earthRadius·top은 장면 단위(1 = 1000km). top보다 높으면 하늘을 그리지 않는다
export function createSkyDome({ earthRadius, top = 0.1 }) {
  const uniforms = {
    uUp: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Vector3(1, 0, 0) },
    uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    uDip: { value: 0 }, uAir: { value: 1 }, uDay: { value: 0 },
    uFall: { value: 4.5 }, uOverhead: { value: 1 }, uLimb: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false,
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform vec3 uUp, uSun, uZenith, uHorizon, uGlow;
      uniform float uDip, uAir, uDay, uFall, uOverhead, uLimb;
      void main() {
        vec3 dir = normalize(vDir);
        float height = max(0.0, dot(dir, uUp) + uDip);
        vec3 side = dir - uUp * dot(dir, uUp), sunSide = uSun - uUp * dot(uSun, uUp);
        float toward = 0.5 + 0.5 * dot(side, sunSide) / max(1e-4, length(side) * length(sunSide));
        vec3 color = mix(uZenith * uOverhead, uHorizon, exp(-height * uFall));
        // 높은 곳에서 본 공기층: 지평선 바로 위만 희고, 그 위는 푸른 띠가 되어 검은 우주로 이어진다
        vec3 limb = uZenith * (uOverhead + 1.5 * exp(-height * uFall * 0.8)) + uHorizon * 0.8 * exp(-height * uFall * 3.2);
        color = mix(color, limb, uLimb);
        color += uGlow * (0.12 + 0.88 * toward * toward * toward) * exp(-height * (uFall + 1.5));
        color += vec3(1.0, 0.86, 0.66) * uDay * uOverhead * (0.22 * pow(max(0.0, dot(dir, uSun)), 24.0));
        // 넓은 그라데이션에 띠가 보이지 않게 아주 약하게 흩뜨린다
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor = vec4(max(vec3(0.0), color * uAir + grain * 0.0012), 1.0);
        #include <encodings_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.visible = false;

  // 카메라 위치(지구 중심 기준)와 태양 방향으로 하늘을 맞춘다. 별을 가리는 정도(0~1)를 돌려준다
  // thin: 고도 수십 km에서는 머리 위가 캄캄하고 지평선에만 얇은 공기층이 빛난다(대기권 진입 장면)
  function update(position, sun, thin = false) {
    const radius = position.length();
    const height = radius - earthRadius;
    const ceiling = thin ? 0.3 : top;
    mesh.visible = height <= ceiling;
    if (!mesh.visible) { horizonHaze.amount.value = 0; return 0; }
    const up = uniforms.uUp.value.copy(position).divideScalar(radius);
    uniforms.uSun.value.copy(sun).normalize();
    const elevation = up.dot(uniforms.uSun.value);
    const day = smooth(elevation, -0.1, 0.22);
    const dusk = Math.exp(-((elevation / 0.11) ** 2));
    const air = 1 - Math.min(1, Math.max(0, height / ceiling)) ** (thin ? 2 : 0.7);
    const overhead = thin ? Math.exp(-Math.max(0, height) / 0.013) : 1;
    uniforms.uOverhead.value = overhead;
    uniforms.uLimb.value = thin ? smooth(height, 0.012, 0.045) : 0;
    uniforms.uFall.value = thin ? 4.5 + 22 * smooth(height, 0.012, 0.06) : 4.5;
    uniforms.uZenith.value.copy(NIGHT_ZENITH).lerp(DAY_ZENITH, day).lerp(DUSK_ZENITH, dusk * 0.45);
    uniforms.uHorizon.value.copy(NIGHT_HORIZON).lerp(DAY_HORIZON, day);
    uniforms.uGlow.value.copy(DUSK_HORIZON).multiplyScalar(dusk * 0.6);
    uniforms.uDip.value = Math.sqrt(Math.max(0, 2 * height / earthRadius));
    uniforms.uAir.value = air;
    uniforms.uDay.value = day;
    horizonHaze.color.value.copy(uniforms.uGlow.value).multiplyScalar(0.3).add(uniforms.uHorizon.value).multiplyScalar(air);
    horizonHaze.amount.value = Math.exp(-Math.max(0, height) / 0.004);
    return day * air * overhead;
  }
  return { mesh, update };
}
