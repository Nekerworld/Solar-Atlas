// 발사 구름: 상승 비행운(배기 연기 기둥)과 음속 돌파 때의 응결 원뿔(베이퍼 콘).
// 모두 발사 후 경과 시각(age)만으로 정해져 되감기·건너뛰기를 해도 같은 모습이 된다.
import * as THREE from "three";
import { pointGround } from "./plumeStyles";

// 추진제별 배기 연기: 굵기(m), 진하기. 고체는 짙은 흰 기둥, 수소는 거의 없음
const TRAIL = {
  solid: { width: 22, density: 0.5, color: "#eeebe4" },
  kerolox: { width: 10, density: 0.16, color: "#c9c4bb" },
  hydroloxAblative: { width: 9, density: 0.14, color: "#e2ddd4" },
  hypergolic: { width: 9, density: 0.13, color: "#c9a98f" },
  methalox: { width: 12, density: 0.12, color: "#e4e2de" },
  alcohol: { width: 6, density: 0.1, color: "#d8d2c8" },
  hydrolox: { width: 6, density: 0.05, color: "#f2f2f0" },
  peroxide: { width: 4, density: 0.04, color: "#f2f2f0" },
};

const puffVertex = `#include <common>
  #include <logdepthbuf_pars_vertex>
  ${pointGround.vertex}
  attribute float size; attribute float alpha; attribute vec3 color;
  uniform float unit; uniform float pxScale;
  varying float vA; varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // 부모 그룹의 추가 배율(가까운 무대 확대)까지 반영해야 화면 크기가 맞다
    gl_PointSize = min(1800.0, length(mat3(modelViewMatrix) * vec3(size * unit, 0.0, 0.0)) * pxScale / max(1e-12, -mv.z));
    setPointGround(mv, gl_PointSize);
    vA = alpha; vC = color;
    #include <logdepthbuf_vertex>
  }`;
const puffFragment = `#include <common>
  #include <logdepthbuf_pars_fragment>
  varying float vA; varying vec3 vC;
  ${pointGround.fragment}
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    float a = (1.0 - smoothstep(0.2, 1.0, d)) * vA * groundPointAlpha(); // 가장자리 끝(edge0 < edge1 이어야 GPU마다 같은 결과)
    if (a < 0.003) discard;
    // 위쪽(햇빛)은 밝고 아래쪽은 그늘
    gl_FragColor = vec4(vC * (0.78 + 0.32 * (0.5 - p.y)), a);
  }`;

const EARTH_SPIN = 2 * Math.PI / 86164.1; // rad/s, 장면 +Y축 둘레

/**
 * 상승 비행운. craftAt(sec): 발사 후 sec초의 기체 위치(장면 좌표, 관성계).
 * emitters(sec): 그 순간 타고 있는 추진제 이름 배열(대기 중 1단·부스터).
 */
export function buildContrail({ craftAt, emitters, altitudeAt, maxSec = 200, step = 0.5 }) {
  const count = Math.ceil(maxSec / step);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { unit: { value: 1 }, pxScale: { value: 500 }, ...pointGround.uniforms },
    vertexShader: puffVertex, fragmentShader: puffFragment, transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -2;

  // 방출 지점은 고정이라 미리 구해 둔다(지구 고정 좌표로 바꾸기 위해 방출 시각도 함께)
  const samples = Array.from({ length: count }, (_, i) => {
    const sec = i * step;
    const style = emitters(sec);
    const alt = altitudeAt(sec);
    const trail = style.map(name => TRAIL[name] ?? TRAIL.kerolox);
    const width = Math.max(0, ...trail.map(t => t.width));
    const density = trail.reduce((sum, t) => sum + t.density, 0);
    const color = new THREE.Color(trail.sort((a, b) => b.density - a.density)[0]?.color ?? "#ddd");
    // 대기가 옅어지면(약 20~45 km) 연기가 사라진다
    const air = 1 - THREE.MathUtils.smoothstep(alt, 20, 45);
    const pos = craftAt(sec);
    // 이륙 직후처럼 느릴 때는 입자가 한자리에 겹친다. 간격이 굵기보다 좁은 만큼 옅게 해 덩어리지지 않게 한다
    const travelled = pos.distanceTo(craftAt(sec + step)) * 1e6;
    const spread = Math.min(1, travelled / Math.max(1, width * 2));
    return { sec, pos, alt, width, density: Math.min(0.6, density) * air * spread, color, jitter: Math.sin(i * 12.9898) * 0.5 };
  });
  const rotated = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);

  return {
    points,
    /** age: 발사 후 초, origin: 이 점들을 기준으로 둘 장면 좌표(발사대), unit: 1 m의 장면 길이, elevation: 발사장 태양 고도의 사인값 */
    update(age, origin, unit, pxScale, elevation = 1) {
      material.uniforms.unit.value = unit;
      material.uniforms.pxScale.value = pxScale;
      points.position.copy(origin);
      for (let i = 0; i < count; i++) {
        const s = samples[i];
        const old = age - s.sec;
        if (old < 0.4 || s.density <= 0.001) { alphas[i] = 0; continue; }
        // 공기와 함께 지구를 따라 돈다: 방출 뒤 흐른 시간만큼 회전
        rotated.copy(s.pos).applyAxisAngle(axis, EARTH_SPIN * old).sub(origin);
        // 바람에 조금씩 밀려 흐트러진다
        rotated.x += (s.jitter * 0.6 + 0.4) * old * 2.5 * unit;
        positions[i * 3] = rotated.x;
        positions[i * 3 + 1] = rotated.y;
        positions[i * 3 + 2] = rotated.z;
        // 퍼지며 커지고, 수 분에 걸쳐 옅어진다
        sizes[i] = (s.width * (1.2 + Math.sqrt(old) * 0.9) + old * 0.6) * 2.2;
        alphas[i] = s.density * Math.min(1, (old - 0.4) / 1.5) * Math.exp(-old / 160);
        // 땅은 밤이어도 높은 곳의 연기는 먼저 해를 받는다. 어두울 때는 갓 나온 연기만 불꽃에 비친다
        const lit = THREE.MathUtils.smoothstep(elevation + Math.sqrt(2 * Math.max(0, s.alt) / 6371), -0.08, 0.05);
        const flame = (1 - lit) * Math.exp(-old / 2.5);
        const shade = 0.07 + 0.93 * lit;
        colors[i * 3] = s.color.r * (shade + flame * 0.95);
        colors[i * 3 + 1] = s.color.g * (shade + flame * 0.62);
        colors[i * 3 + 2] = s.color.b * (shade + flame * 0.34);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
      geometry.attributes.alpha.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}

/** 음속 돌파 응결 원뿔: 기체를 감싸는 흰 원뿔 막. 원점 = 원뿔 꼭대기(앞쪽), -Y로 벌어진다 */
export function buildVaporCone() {
  const geometry = new THREE.CylinderGeometry(1, 2.4, 1, 40, 6, true).translate(0, -0.5, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying float vAlong; varying float vRim; varying float vAngle;
      void main() {
        vAlong = -position.y;
        vAngle = atan(position.z, position.x);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vRim = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uAlpha; uniform float uTime;
      varying float vAlong; varying float vRim; varying float vAngle;
      void main() {
        #include <logdepthbuf_fragment>
        // 앞쪽 가장자리는 또렷하고 뒤로 갈수록 흐려지는 막, 결이 조금 있다
        float streak = 0.75 + 0.25 * sin(vAngle * 23.0 + uTime * 3.0) * sin(vAngle * 7.0 - uTime);
        float a = uAlpha * smoothstep(0.0, 0.08, vAlong) * pow(1.0 - vAlong, 1.8) * (1.0 - vRim * 0.55) * streak;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vec3(0.95, 0.96, 0.98), a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    /**
     * groundSpeed: 지면 기준 속도(m/s), altKm: 고도.
     * 마하 약 0.93~1.12 구간(대략 T+40~60초)에서 몇 초 동안만 나타난다.
     */
    update(groundSpeed, altKm, seconds) {
      const sound = Math.max(295, 340 - 4 * altKm);
      const mach = groundSpeed / sound;
      const show = altKm < 16 ? Math.min(THREE.MathUtils.smoothstep(mach, 0.9, 0.97), 1 - THREE.MathUtils.smoothstep(mach, 1.06, 1.14)) : 0;
      material.uniforms.uAlpha.value = show * 0.65;
      material.uniforms.uTime.value = seconds;
      mesh.visible = show > 0.01;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
