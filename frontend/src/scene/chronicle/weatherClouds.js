// 크로니클 구름
// 1) 구름 껍질: 궤도·지구본 시점용. 지구 구름 지도를 지표 10km 위 구면에 입히고, 카메라가 낮아지면 사라진다
// 2) 근접 구름장: 발사장·착륙지 둘레 수십 km에 흩어진 입체 구름(입자 덩어리). 지상·저고도 장면용
import * as THREE from "three";
import { EARTH_R } from "./paths";
import { LOG_DEPTH_V, M } from "./stageShared";

const SHELL_ALT = 0.01; // 10 km (장면 단위 1 = 1000 km)

export function buildCloudShell(texture) {
  const map = texture("assets/4k_earth_clouds.jpg", false);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clouds: { value: map }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, opacity: { value: 1 } },
    vertexShader: `${LOG_DEPTH_V}
      varying vec2 vUv; varying vec3 vN;
      void main() {
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform sampler2D clouds; uniform vec3 sunDir; uniform float opacity;
      varying vec2 vUv; varying vec3 vN;
      void main() {
        #include <logdepthbuf_fragment>
        float a = texture2D(clouds, vUv).r;
        a = smoothstep(0.12, 0.85, a) * opacity;
        if (a < 0.004) discard;
        float d = dot(normalize(vN), sunDir);
        float lit = smoothstep(-0.1, 0.25, d);
        // 해 질 녘에는 붉게, 밤에는 아주 어둡게
        vec3 dusk = vec3(1.0, 0.62, 0.42);
        vec3 color = mix(vec3(0.025, 0.03, 0.045), mix(dusk, vec3(1.0), smoothstep(0.05, 0.35, d)), lit);
        gl_FragColor = vec4(color, a * 0.92);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R + SHELL_ALT, 256, 160), material);
  mesh.name = "cloud shell";
  mesh.renderOrder = -4; // 연기·배기 구름(-2·-1)보다 먼저 그린다
  return {
    mesh,
    // cameraAlt: 카메라 고도(장면 단위). 구름층(10km) 근처·아래에서는 근접 구름장에 맡기고 사라진다
    update(sun, cameraAlt) {
      material.uniforms.sunDir.value.copy(sun);
      const fade = THREE.MathUtils.smoothstep(cameraAlt, 0.02, 0.07);
      material.uniforms.opacity.value = fade;
      mesh.visible = fade > 0.002;
    },
  };
}

// ── 근접 구름장: 미션마다 같은 모양이 나오도록 시드로 만든다(m 단위, y = 위)
export function buildCloudField(seed, { radius = 32000, cover = 0.35 } = {}) {
  let state = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const puffs = [];
  const count = Math.round(40 + cover * 90);
  for (let c = 0; c < count; c++) {
    // 발사·착륙 지점 바로 위는 조금 비워 둔다(장면의 주인공을 가리지 않게)
    const r = radius * Math.sqrt(0.004 + rnd() * 0.996);
    const angle = rnd() * Math.PI * 2;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const base = 1100 + rnd() * 1600;
    const width = 700 + rnd() ** 1.5 * 2600;
    const tall = width * (0.28 + rnd() * 0.3);
    const n = 10 + Math.round(width / 160);
    for (let i = 0; i < n; i++) {
      // 바닥은 평평하고 위로 부풀어 오른 적운 모양
      const u = rnd() * Math.PI * 2;
      const spread = Math.sqrt(rnd());
      const lift = rnd() ** 1.4;
      const shrink = 1 - lift * 0.55;
      puffs.push({
        x: cx + Math.cos(u) * spread * width * 0.5 * shrink,
        y: base + lift * tall,
        z: cz + Math.sin(u) * spread * width * 0.5 * shrink * (0.6 + rnd() * 0.5),
        size: width * (0.28 + rnd() * 0.22) * (1 - lift * 0.3),
        lift,
        edge: 1 - THREE.MathUtils.smoothstep(r, radius * 0.7, radius),
        seed: rnd() * 100,
      });
    }
  }
  const total = puffs.length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(puffs.flatMap(p => [p.x, p.y, p.z])), 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(Float32Array.from(puffs, p => p.size), 1));
  geometry.setAttribute("lift", new THREE.BufferAttribute(Float32Array.from(puffs, p => p.lift), 1));
  geometry.setAttribute("edge", new THREE.BufferAttribute(Float32Array.from(puffs, p => p.edge), 1));
  geometry.setAttribute("seed", new THREE.BufferAttribute(Float32Array.from(puffs, p => p.seed), 1));
  const order = new Uint32Array(total).map((_, i) => i);
  geometry.setIndex(new THREE.BufferAttribute(order, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { pxScale: { value: 500 }, maxPx: { value: 600 }, sunUp: { value: 1 }, sunSide: { value: new THREE.Vector3() }, opacity: { value: 1 } },
    vertexShader: `${LOG_DEPTH_V}
      attribute float size; attribute float lift; attribute float edge; attribute float seed;
      uniform float pxScale; uniform float maxPx; uniform float opacity;
      varying float vLift; varying float vA; varying float vSeed;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float s = length(mat3(modelViewMatrix) * vec3(size, 0.0, 0.0));
        float depth = max(1e-12, -mv.z);
        float px = s * pxScale / depth;
        // 카메라가 구름 속에 들어가면 화면을 덮지 않도록 가까운 덩어리는 흐리게.
        // 화면을 크게 덮는 덩어리는 픽셀 채우기 비용이 커서(고해상도에서 프레임 튐) 미리 지운다
        float near = smoothstep(0.6, 2.2, depth / s) * (1.0 - smoothstep(maxPx * 0.6, maxPx, px));
        vA = edge * near * opacity;
        gl_PointSize = vA <= 0.002 ? 0.0 : min(maxPx, px);
        vLift = lift; vSeed = seed;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float sunUp;
      varying float vLift; varying float vA; varying float vSeed;
      float h2(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 q) {
        vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        #include <logdepthbuf_fragment>
        if (vA <= 0.002) discard;
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float n = vnoise(c * 2.6 + vSeed) * 0.6 + vnoise(c * 5.3 + vSeed * 1.7) * 0.4;
        float r = length(c) + (n - 0.5) * 0.45;
        float a = smoothstep(1.0, 0.25, r) * vA * 0.62;
        if (a < 0.003) discard;
        // 윗면은 햇빛에 밝고 아랫면은 그늘져 회색, 화면 위쪽(-y) 가장자리가 조금 더 밝다
        float day = smoothstep(-0.08, 0.2, sunUp);
        float dusk = 1.0 - smoothstep(0.05, 0.3, sunUp);
        float shade = mix(0.62, 1.0, vLift) * mix(0.82, 1.06, smoothstep(0.4, -0.6, c.y));
        vec3 lit = mix(vec3(1.0), vec3(1.0, 0.7, 0.5), dusk * day) * shade;
        vec3 color = mix(vec3(0.035, 0.04, 0.055), lit, day);
        gl_FragColor = vec4(color, a);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -3; // 연기가 구름에 덮이지 않게 먼저 그린다
  const group = new THREE.Group();
  group.scale.setScalar(M);
  group.add(points);
  group.visible = false;
  const local = new THREE.Vector3();
  const depth = new Float32Array(total);
  let sortedAt = -Infinity;
  return {
    group,
    // eyeLocal: 카메라 위치(이 구름장 좌표, m), sunUp: 해의 고도 사인값
    update(eyeLocal, sunUp, pxScale, opacity = 1) {
      material.uniforms.pxScale.value = pxScale;
      material.uniforms.maxPx.value = Math.max(240, pxScale * 0.35); // 화면 높이의 약 40%(시야각 45° 기준)
      material.uniforms.sunUp.value = sunUp;
      material.uniforms.opacity.value = opacity;
      // 뒤쪽부터 그리도록 카메라 거리로 정렬(카메라가 조금 움직였을 때만)
      if (local.distanceToSquared(eyeLocal) > 400 * 400 || (performance.now() - sortedAt > 3000 && local.distanceToSquared(eyeLocal) > 1)) {
        local.copy(eyeLocal);
        sortedAt = performance.now();
        for (let i = 0; i < total; i++) {
          const p = puffs[i];
          depth[i] = (p.x - local.x) ** 2 + (p.y - local.y) ** 2 + (p.z - local.z) ** 2;
        }
        order.sort((a, b) => depth[b] - depth[a]);
        geometry.index.needsUpdate = true;
      }
    },
  };
}
