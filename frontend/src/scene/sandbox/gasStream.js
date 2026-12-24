import * as THREE from "three";

// 가스 행성의 로슈 엽 넘침 연출.
// - 강착 원반: 주천체 둘레의 매끈한 셰이더 원반. 안쪽은 희고 뜨겁게, 바깥은 넘어온 가스 색으로 옅어지며
//   안쪽이 빨리 도는 나선 무늬가 흐른다(무늬가 시간이 갈수록 실처럼 감기지 않게 두 겹을 엇갈려 섞는다).
// - 가스 줄기: 위성의 L1에서 굵게 나와 가늘어지며 휘어, 원반 가장자리에 원반 회전 방향으로 접하며 스며든다.
//   줄기 끝은 페이드되고, 닿는 자리(핫스폿)는 원반 쪽에서 밝게 빛나 두 부분이 이어져 보인다.
// 시간은 재생 중에만 흐른다(일시정지하면 원반과 줄기 모두 멈춘다).

const DISK_VERTEX = `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const DISK_FRAGMENT = `
  uniform float time;
  uniform float inner;
  uniform float outer;
  uniform float level;
  uniform float hitAngle;
  uniform vec3 gasColor;
  varying vec2 vP;
  float pattern(float r, float phi, float t) {
    // 반지름마다 다른 각속도(케플러: r^-1.5)로 도는 나선 + 가는 띠
    float s = phi + t * pow(r / inner, -1.5);
    float spiral = sin(s * 3.0 - log(r) * 10.0) * 0.5 + 0.5;
    float lanes = sin(r * 38.0 / outer + sin(s * 2.0) * 1.2) * 0.5 + 0.5;
    return mix(spiral, lanes, 0.45);
  }
  void main() {
    float r = length(vP);
    float phi = atan(-vP.y, vP.x);
    // 두 겹을 반 주기 엇갈려 섞어, 무늬가 끝없이 감기지 않게 한다
    float period = 6.0;
    float t1 = mod(time, period);
    float t2 = mod(time + period * 0.5, period);
    float w = abs(1.0 - 2.0 * t1 / period);
    float p = mix(pattern(r, phi, t1), pattern(r, phi, t2), 1.0 - w);
    float x = clamp((r - inner) / (outer - inner), 0.0, 1.0);
    // 안쪽 흰빛 → 푸른 열기 → 바깥 가스 색
    vec3 hot = mix(vec3(1.0, 0.97, 0.92), vec3(0.62, 0.82, 1.0), smoothstep(0.0, 0.35, x));
    vec3 color = mix(hot, gasColor, smoothstep(0.25, 0.85, x));
    // 줄기가 닿는 가장자리의 밝은 자리
    float dphi = atan(sin(phi - hitAngle), cos(phi - hitAngle));
    float spot = exp(-dphi * dphi / 0.18) * exp(-pow((x - 0.88) / 0.12, 2.0));
    color += vec3(1.0, 0.9, 0.75) * spot * 0.6;
    float edge = smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.7, 1.0, x));
    float alpha = edge * (0.35 + 0.65 * p) * (1.0 - x * 0.45) + spot * 0.5;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0) * level * 0.9);
  }`;

const STREAM_VERTEX = `
  attribute float seed;
  attribute vec2 jitter;
  uniform float time;
  uniform vec3 p0; uniform vec3 p1; uniform vec3 p2; uniform vec3 p3;
  uniform float widthStart;
  uniform float widthEnd;
  uniform float pixel;
  varying float vU;
  vec3 bezier(float u) {
    float v = 1.0 - u;
    return v * v * v * p0 + 3.0 * v * v * u * p1 + 3.0 * v * u * u * p2 + u * u * u * p3;
  }
  void main() {
    float u = fract(seed + time * 0.18);
    vec3 p = bezier(u);
    // 진행 방향에 수직인 두 축으로 퍼뜨려 굵기를 만든다(L1에서 굵고 원반 쪽으로 가늘게)
    vec3 dir = normalize(bezier(min(u + 0.01, 1.0)) - bezier(max(u - 0.01, 0.0)));
    vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)) + vec3(1e-5));
    vec3 up = cross(side, dir);
    float width = mix(widthStart, widthEnd, smoothstep(0.0, 0.7, u));
    p += (side * jitter.x + up * jitter.y * 0.45) * width;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vU = u;
    gl_PointSize = clamp(pixel * width * 0.9 / -mv.z, 1.5, 48.0);
  }`;

const STREAM_FRAGMENT = `
  uniform vec3 gasColor;
  uniform float level;
  uniform float fadeStart;
  uniform float opacity;
  uniform float warm;
  varying float vU;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    // L1에서 서서히 나타나고, 원반에 닿으며 사라진다
    float fade = smoothstep(0.0, 0.08, vU) * (1.0 - smoothstep(fadeStart, 1.0, vU));
    vec3 color = mix(gasColor * 1.1, vec3(1.0, 0.92, 0.82), smoothstep(0.55, 1.0, vU) * warm);
    gl_FragColor = vec4(color, (1.0 - smoothstep(0.0, 0.25, d)) * fade * level * opacity);
  }`;

export function createGasStream(colorValue, quality = "high") {
  const gasColor = new THREE.Color(colorValue ?? "#9fd8ee").lerp(new THREE.Color(0xffffff), 0.15);
  // 줄기 하나(점 입자를 베지어 곡선 위로 흘림). fadeStart: 끝 페이드 시작 위치, warm: 끝으로 갈수록 데워지는 정도
  function makeStream(count, opacity, fadeStart, warm) {
    const seeds = new Float32Array(count);
    const jitter = new Float32Array(count * 2);
    const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    for (let i = 0; i < count; i++) {
      seeds[i] = Math.random();
      jitter.set([g(), g()], i * 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute("jitter", new THREE.BufferAttribute(jitter, 2));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 }, level: { value: 0 }, pixel: { value: 1000 }, gasColor: { value: gasColor },
        p0: { value: new THREE.Vector3() }, p1: { value: new THREE.Vector3() }, p2: { value: new THREE.Vector3() }, p3: { value: new THREE.Vector3() },
        widthStart: { value: 1 }, widthEnd: { value: 0.2 },
        fadeStart: { value: fadeStart }, opacity: { value: opacity }, warm: { value: warm },
      },
      vertexShader: STREAM_VERTEX, fragmentShader: STREAM_FRAGMENT, transparent: true, depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 2;
    return { points, geometry, material };
  }
  // 기체 유입·유출 스트림 입자 수를 super-low(700/240)까지 낮춰 알파 블렌딩 비용을 줄인다.
  const superLow = quality === "super-low";
  const low = quality === "low" || superLow;
  const inflow = makeStream(superLow ? 700 : (low ? 1400 : 4000), 0.16, 0.72, 0.5);
  // L2 유출: 위성 바깥쪽 L2로 새어 나간 가스가 공전에 뒤처지며 바깥으로 흩어진다(넘침의 일부만, 옅게)
  const outflow = makeStream(superLow ? 240 : (low ? 500 : 1500), 0.1, 0.35, 0);
  const streamMaterial = inflow.material;
  const diskGeometry = new THREE.RingGeometry(1, 3, 160, 24).rotateX(-Math.PI / 2);
  const diskMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, inner: { value: 1 }, outer: { value: 3 }, level: { value: 0 }, hitAngle: { value: 0.9 }, gasColor: { value: gasColor } },
    vertexShader: DISK_VERTEX, fragmentShader: DISK_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const disk = new THREE.Mesh(diskGeometry, diskMaterial);
  disk.renderOrder = 1;

  const group = new THREE.Group();
  group.add(disk, inflow.points, outflow.points);
  let clock = 0;
  let level = 0;
  let diskLevel = 0;
  const toPrimary = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const x = new THREE.Vector3();
  const z = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  return {
    group,
    // 위치는 장면 좌표(Vector3), 반지름은 화면에 그리는 크기, velocity: 위성의 주천체 기준 상대 속도
    // dt: 재생 중일 때만 0보다 크다(일시정지하면 0 → 원반·줄기 정지)
    update({ satellitePosition, satelliteRadius, primaryPosition, primaryRadius, velocity, intensity, height, dt }) {
      clock += dt;
      level += (intensity - level) * Math.min(1, dt * 1.5);
      // 원반은 흐름이 생기면 서서히 차오르고, 멎으면 더 천천히 사라진다
      diskLevel += ((level > 0.02 ? 1 : 0) - diskLevel) * Math.min(1, dt * (level > 0.02 ? 0.5 : 0.25));
      group.position.copy(primaryPosition);
      toPrimary.copy(primaryPosition).sub(satellitePosition);
      const distance = toPrimary.length() || 1;
      toPrimary.divideScalar(distance);
      tangent.copy(velocity).addScaledVector(toPrimary, -velocity.dot(toPrimary));
      if (tangent.lengthSq() < 1e-20) tangent.set(0, 0, 1).addScaledVector(toPrimary, -toPrimary.z);
      tangent.normalize();
      normal.crossVectors(tangent, toPrimary).normalize();
      // 원반 좌표: X는 주천체→위성, Y는 공전 법선(공전 방향 = 이 축 기준 반시계)
      x.copy(toPrimary).negate();
      z.crossVectors(x, normal);
      basis.makeBasis(x, normal, z);
      group.quaternion.setFromRotationMatrix(basis);

      const inner = primaryRadius * 1.12;
      const outer = Math.max(primaryRadius * 1.6, Math.min(distance - satelliteRadius * 1.4, primaryRadius * 2.6));
      disk.scale.set(1, 1, 1);
      // RingGeometry(1, 3)을 inner~outer에 맞춘다(지름 방향만 늘리고 줄이는 대신 균일 배율 + 셰이더 경계)
      disk.scale.setScalar(outer / 3);
      const u = diskMaterial.uniforms;
      u.time.value = clock * 0.8;
      u.inner.value = inner / (outer / 3);
      u.outer.value = 3;
      u.level.value = diskLevel;
      // 줄기가 닿는 자리: 위성 방향에서 공전 방향으로 약 70° 앞
      const hit = 1.2;
      u.hitAngle.value = hit;

      // 원반 좌표계에서 줄기(3차 베지어): L1 → 주천체 쪽으로 파고들다 → 원반 가장자리에 회전 방향으로 접하며 합류
      const s = streamMaterial.uniforms;
      const rim = outer * 0.9;
      s.p0.value.set(distance - satelliteRadius * 1.02, 0, 0);
      s.p1.value.set(distance - satelliteRadius * 1.02 - (distance - rim) * 0.55, 0, 0);
      s.p3.value.set(Math.cos(hit) * rim, 0, -Math.sin(hit) * rim);
      // 가장자리 접선(공전 방향)의 반대쪽에서 들어오게
      s.p2.value.set(Math.cos(hit) * rim + Math.sin(hit) * rim * 0.75, 0, -Math.sin(hit) * rim + Math.cos(hit) * rim * 0.75);
      s.widthStart.value = satelliteRadius * 0.42;
      s.widthEnd.value = primaryRadius * 0.12;
      s.time.value = clock;
      s.pixel.value = height * 1.2;
      s.level.value = level;
      // L2 유출 곡선: L2 → 바깥으로 → 공전 반대(뒤처지는) 쪽으로 휘며 흩어짐. 원반 좌표에서 공전 방향은 -Z
      const o = outflow.material.uniforms;
      const l2 = distance + satelliteRadius * 1.02;
      o.p0.value.set(l2, 0, 0);
      o.p1.value.set(l2 + distance * 0.18, 0, distance * 0.02);
      o.p2.value.set(l2 + distance * 0.32, 0, distance * 0.22);
      o.p3.value.set(l2 + distance * 0.3, 0, distance * 0.6);
      o.widthStart.value = satelliteRadius * 0.3;
      o.widthEnd.value = Math.max(satelliteRadius * 1.6, distance * 0.06);
      o.time.value = clock * 0.7;
      o.pixel.value = height * 1.2;
      o.level.value = level;
      group.visible = level > 0.005 || diskLevel > 0.005;
      return Math.max(level, diskLevel);
    },
    dispose() {
      group.removeFromParent();
      for (const item of [inflow, outflow]) {
        item.geometry.dispose();
        item.material.dispose();
      }
      diskGeometry.dispose();
      diskMaterial.dispose();
    },
  };
}
