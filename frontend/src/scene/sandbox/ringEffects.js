import * as THREE from "three";

// 로슈 붕괴로 생긴 고리: 부서진 순간의 짧은 호에서 시작한 파편이 케플러 속도(안쪽이 빠름)로 돌며
// 저절로 늘어나 한 바퀴를 감고, 다 퍼지면 반투명한 고리 원반으로 자리 잡는다.
// 모든 움직임은 시뮬레이션 시간(age)으로 계산하므로 일시정지·배속·되감기와 맞물린다.
const G = 4 * Math.PI ** 2;

const VERTEX = `
  attribute float radius;   // 주천체 반지름 단위
  attribute float phase;    // 부서진 지점 기준 시작 각도
  attribute float lift;     // 고리면 위아래 두께
  attribute float grain;    // 크기·밝기 변화
  uniform float age;        // 년
  uniform float omega;      // 반지름 1에서의 각속도(rad/년)
  uniform float center;     // 부서진 거리
  uniform float scale;      // 화면에 그리는 주천체 반지름(월드)
  uniform float pixel;
  varying float vGrain;
  void main() {
    float w = omega * pow(radius, -1.5);
    // 처음 1/4바퀴 동안 부서진 지점에서 제 궤도 반지름으로 흩어진다
    float spread = smoothstep(0.0, 1.57, omega * pow(center, -1.5) * age);
    float r = mix(center, radius, spread);
    float angle = phase * mix(0.15, 1.0, spread) + w * age;
    vec3 p = vec3(cos(angle) * r, lift * spread, -sin(angle) * r) * scale;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vGrain = grain;
    gl_PointSize = max(1.0, (0.5 + grain) * pixel * scale * 0.035 / -mv.z);
  }`;

const FRAGMENT = `
  uniform vec3 color;
  uniform float opacity;
  uniform float heat;
  varying float vGrain;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    vec3 base = color * (0.55 + vGrain * 0.7);
    vec3 hot = vec3(1.0, 0.62, 0.28);
    gl_FragColor = vec4(mix(base, hot, heat * (0.4 + 0.6 * vGrain)), (1.0 - smoothstep(0.05, 0.25, d)) * opacity);
  }`;

function seeded(seed) {
  let value = seed % 2147483647 || 1;
  return () => (value = value * 16807 % 2147483647) / 2147483647;
}

// 토성 고리의 실제 구성(토성 반지름 단위 바깥 경계, 불투명도): C 고리 · B 고리 · 카시니 간극 · A 고리 · 엥케 간극
const SATURN_BANDS = [[1.58, 0.22], [2.02, 0.95], [2.1, 0.06], [2.29, 0.72], [2.3, 0.1], [9, 0.66]];

function bandTexture(random, { color, inner, outer, profile }) {
  const canvas = document.createElement("canvas");
  const width = profile ? 1024 : 256;
  canvas.width = width;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  const tint = new THREE.Color(color);
  // 가운데가 진하고 가장자리로 옅어지는 띠 + 무작위 간극
  const bands = Array.from({ length: 9 }, () => [random(), 0.02 + random() * 0.05]);
  for (let x = 0; x < width; x++) {
    const t = x / (width - 1);
    let a;
    if (profile === "saturn") {
      const radius = inner + (outer - inner) * t;
      a = SATURN_BANDS.find(([edge]) => radius <= edge)[1] * (0.86 + 0.14 * Math.sin(x * 0.31) * Math.sin(x * 0.047));
      a *= Math.min(1, t * 40, (1 - t) * 60);
    } else a = Math.sin(Math.PI * t) ** 0.7 * (0.55 + 0.45 * Math.sin(x * 0.9 + random() * 0.3) * Math.sin(x * 0.13));
    for (const [at, width] of bands) if (!profile && Math.abs(t - at) < width) a *= 0.25;
    const shade = 0.75 + random() * 0.35;
    ctx.fillStyle = `rgba(${Math.round(tint.r * 255 * shade)},${Math.round(tint.g * 255 * shade)},${Math.round(tint.b * 255 * shade)},${Math.max(0, a).toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 1);
  }
  // 이 장면은 색을 변환하지 않고 그대로 내보낸다(outputEncoding 없음). sRGB로 풀면 고리만 거뭇하게 나온다
  return new THREE.CanvasTexture(canvas);
}

function diskGeometry(inner, outer) {
  const geometry = new THREE.RingGeometry(inner, outer, 192, 1);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (outer - inner), 0.5);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

export function createRing(ring, quality = "high") {
  const random = seeded(Math.round(ring.born * 1e6 + ring.center * 1e4) + 7);
  // 파괴 고리 입자 수를 super-low 1,000 · low 2,500 · high 9,000으로 차등 적용한다.
  const count = quality === "super-low" ? 1000 : (quality === "low" ? 2500 : 9000);
  const radius = new Float32Array(count);
  const phase = new Float32Array(count);
  const lift = new Float32Array(count);
  const grain = new Float32Array(count);
  const width = ring.outer - ring.inner;
  for (let i = 0; i < count; i++) {
    // 부서진 거리 근처에 몰리고 가장자리로 갈수록 드물게
    const u = (random() + random() + random()) / 3;
    radius[i] = ring.inner + width * u;
    phase[i] = (random() - 0.5) * 0.9;
    lift[i] = (random() - 0.5) * width * 0.04;
    grain[i] = random() ** 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("radius", new THREE.BufferAttribute(radius, 1));
  geometry.setAttribute("phase", new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute("lift", new THREE.BufferAttribute(lift, 1));
  geometry.setAttribute("grain", new THREE.BufferAttribute(grain, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      age: { value: 0 }, omega: { value: 1 }, center: { value: ring.center }, scale: { value: 1 }, pixel: { value: 600 },
      color: { value: new THREE.Color(ring.color) }, opacity: { value: 1 }, heat: { value: 0 },
    },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const texture = bandTexture(random, ring);
  texture.anisotropy = 4;
  const disk = new THREE.Mesh(diskGeometry(ring.inner, ring.outer), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  }));
  // 고리에 지는 행성 그림자: 고리 위 점에서 항성 쪽으로 갈 때 행성(반지름 1)에 막히면 어둡다
  const sun = { value: new THREE.Vector3() };
  disk.material.onBeforeCompile = shader => {
    shader.uniforms.ringSun = sun;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRing;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRing = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRing;\nuniform vec3 ringSun;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float ringAlong = dot(vRing, ringSun);
        float ringMiss = length(vRing - ringSun * ringAlong);
        diffuseColor.rgb *= 1.55 * mix(1.0, 0.07 + 0.93 * smoothstep(0.96, 1.03, ringMiss), step(ringAlong, 0.0));`);
  };
  disk.material.customProgramCacheKey = () => "sandbox-ring-disk";
  const turn = new THREE.Quaternion();
  const group = new THREE.Group();
  group.add(disk, points);
  const basis = new THREE.Matrix4();
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  return {
    group, texture, key: `${ring.born}:${ring.inner}:${ring.outer}`,
    // 항성 방향(월드 단위 벡터)을 고리 좌표로 바꿔 둔다. 항성이 없으면 0벡터라 그림자가 지지 않는다
    light(direction) {
      if (direction) sun.value.copy(direction).applyQuaternion(turn.copy(group.quaternion).invert());
      else sun.value.set(0, 0, 0);
    },
    // body: 고리를 가진 주천체, displayRadius: 화면에 그리는 주천체 반지름, time: 지금 시뮬레이션 시각(년)
    update(body, mesh, time, height) {
      const data = body.ring;
      group.position.copy(mesh.position);
      y.fromArray(data.normal).normalize();
      x.fromArray(data.start ?? [1, 0, 0]);
      x.addScaledVector(y, -x.dot(y));
      if (x.lengthSq() < 1e-12) x.set(1, 0, 0).addScaledVector(y, -y.x);
      x.normalize();
      z.crossVectors(x, y);
      basis.makeBasis(x, y, z);
      group.quaternion.setFromRotationMatrix(basis);
      const scale = mesh.scale.x;
      disk.scale.setScalar(scale);
      const age = Math.max(0, time - data.born);
      const omega = Math.sqrt(G * body.mass / body.radius ** 3);
      const u = material.uniforms;
      u.age.value = age;
      u.omega.value = omega;
      u.scale.value = scale;
      u.pixel.value = height;
      // 몇 바퀴 돌았나: 3~10바퀴 사이에 원반이 차오르고 입자는 옅어진다
      const orbits = omega * data.center ** -1.5 * age / (2 * Math.PI);
      const formed = THREE.MathUtils.smoothstep(orbits, 2.5, 10);
      disk.material.opacity = 0.85 * formed;
      // 부서진 파편은 고리가 자리 잡은 뒤 수십 바퀴에 걸쳐 고운 원반에 섞여 사라진다
      u.opacity.value = (1 - 0.8 * formed) * (1 - THREE.MathUtils.smoothstep(orbits, 15, 60));
      u.heat.value = Math.max(0, 1 - orbits / 1.5);
      // 다 퍼진 오래된 고리는 원반만 그린다(각도가 커지면 float32 정밀도가 모자라 입자가 떨린다)
      points.visible = u.opacity.value > 0.02 && omega * age < 1e5;
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      disk.geometry.dispose();
      disk.material.dispose();
      texture.dispose();
    },
  };
}
