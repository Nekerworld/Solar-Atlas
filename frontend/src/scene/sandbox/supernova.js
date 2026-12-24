import * as THREE from "three";

// 초신성: 별이 안으로 꺼진 뒤 터지고, 충격파가 앞서 나가며, 잔해가 가닥진 성운으로 퍼져 식는다.
// 실제로는 잔해가 수천 년에 걸쳐 수 광년까지 퍼진다. 여기서는 장면 크기까지만 퍼지게 줄여 보여 준다.
// 시간은 재생 중에만 흐른다(일시정지하면 폭발도 멈춘다).
const COLLAPSE = 0.45;
const FADE_START = 38;
const LIFE = 62;
const POOL = 2;
const ADD_ONLY = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const smooth = THREE.MathUtils.smoothstep;

// 이어 붙는 3차원 잡음(두 옥타브). 셰이더에서 한 번 읽는 값이 fbm 계산을 대신해 화면을 가득 채워도 가볍다
const SIZE = 48;
function noiseVolume() {
  let seed = 90210;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const total = new Float32Array(SIZE ** 3);
  for (const [cells, weight] of [[6, 0.62], [16, 0.38]]) {
    const lattice = Float32Array.from({ length: cells ** 3 }, random);
    const axis = Array.from({ length: SIZE }, (_, i) => {
      const at = i / SIZE * cells, a = Math.floor(at), f = at - a;
      return [a, (a + 1) % cells, f * f * (3 - 2 * f)];
    });
    const at = (x, y, z) => lattice[x + cells * (y + cells * z)];
    for (let z = 0, n = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, n++) {
      const [x0, x1, fx] = axis[x], [y0, y1, fy] = axis[y], [z0, z1, fz] = axis[z];
      const low = (at(x0, y0, z0) * (1 - fx) + at(x1, y0, z0) * fx) * (1 - fy) + (at(x0, y1, z0) * (1 - fx) + at(x1, y1, z0) * fx) * fy;
      const high = (at(x0, y0, z1) * (1 - fx) + at(x1, y0, z1) * fx) * (1 - fy) + (at(x0, y1, z1) * (1 - fx) + at(x1, y1, z1) * fx) * fy;
      total[n] += weight * (low * (1 - fz) + high * fz);
    }
  }
  const texture = new THREE.Data3DTexture(Uint8Array.from(total, value => value * 255), SIZE, SIZE, SIZE);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = `
  varying vec3 vP, vO;
  void main() {
    vP = position;
    vO = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
// 단위 구 안을 카메라에서부터 훑으며 빛을 더한다. 카메라가 잔해 속에 있어도 그려진다
const FRAGMENT = `
  precision highp sampler3D;
  uniform sampler3D volume;
  uniform float age, gain, seed;
  varying vec3 vP, vO;
  float n3(vec3 p) { return texture(volume, p).r; }
  void main() {
    vec3 rd = normalize(vP - vO);
    float b = dot(vO, rd), disc = b * b - dot(vO, vO) + 1.0;
    if (disc <= 0.0 || gain <= 0.0) discard;
    float near = max(0.0, -b - sqrt(disc)), far = -b + sqrt(disc);
    if (far <= near) discard;
    float dt = (far - near) / float(STEPS);
    float t = near + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 sum = vec3(0.0);
    for (int i = 0; i < STEPS; i++, t += dt) {
      vec3 p = vO + rd * t;
      float r = length(p);
      if (r > 1.0) continue;
      vec3 d = p / max(r, 0.001);
      float big = n3(d * 0.21 + seed), mid = n3(d * 0.55 + seed * 1.7 + r * 0.12);
      // 껍질은 방향마다 앞서거나 뒤처지고, 손가락처럼 안쪽으로 늘어진 가닥이 달린다
      float shell = 0.80 + (big - 0.5) * 0.42;
      float off = (r - shell) / (r > shell ? 0.05 : 0.17);
      float body = exp(-off * off);
      float thread = 1.0 - abs(2.0 * n3(p * 0.62 + mid * 0.45 + seed) - 1.0);
      thread = pow(thread, mix(3.0, 9.0, smoothstep(0.0, 0.5, age)));
      float wisps = body * (0.05 + 2.3 * thread);
      float glow = exp(-r * r * 5.0) * (0.55 + 0.9 * mid);
      // 바깥은 붉은 수소, 가운데는 금빛, 안쪽은 청록 산소. 갓 터졌을 때는 전부 희고 뜨겁다
      vec3 cool = mix(vec3(0.16, 0.62, 0.78), vec3(1.0, 0.66, 0.28), smoothstep(-1.3, -0.1, off + (mid - 0.5) * 2.0));
      cool = mix(cool, vec3(1.0, 0.2, 0.16), smoothstep(-0.15, 0.9, off + (big - 0.5)));
      vec3 hot = mix(vec3(1.0, 0.86, 0.62), vec3(0.8, 0.9, 1.0), glow);
      vec3 color = mix(hot, cool, smoothstep(0.02, 0.3, age));
      sum += (color * wisps * 1.9 + mix(hot, vec3(0.2, 0.34, 0.72), smoothstep(0.05, 0.4, age)) * glow * 0.55) * dt;
    }
    gl_FragColor = vec4(min(sum * gain, vec3(6.0)), 0.0);
  }`;
// 앞서 달리는 충격파: 가장자리만 밝은 얇은 거품
const SHOCK_VERTEX = `
  varying vec3 vN, vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const SHOCK_FRAGMENT = `
  uniform vec3 color;
  uniform float opacity;
  varying vec3 vN, vV;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 5.0);
    gl_FragColor = vec4(color * (rim + 0.015) * opacity, 0.0);
  }`;

// 화면을 보는 빛 번짐. 그림 파일 대신 식으로 그려, 아주 밝고 크게 키워도 계단이 지지 않는다
const GLOW_VERTEX = `
  varying vec2 vAt;
  void main() {
    vAt = position.xy * 2.0;
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    center.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
    gl_Position = projectionMatrix * center;
  }`;
const GLOW_FRAGMENT = `
  uniform vec3 color;
  varying vec2 vAt;
  void main() {
    float d = dot(vAt, vAt);
    gl_FragColor = vec4(color * (exp(-d * 26.0) + 0.16 * exp(-d * 5.0)) * (1.0 - smoothstep(0.55, 1.0, d)), 0.0);
  }`;

export function createSupernovae(scene, quality) {
  let volume = null;
  const geometry = new THREE.SphereGeometry(1, 48, 32);
  const shockGeometry = new THREE.SphereGeometry(1, 96, 64);
  const quad = new THREE.PlaneGeometry(1, 1);
  const slots = [];
  let warmFrames = 0;

  function glow() {
    const item = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT, depthTest: false, ...ADD_ONLY }));
    item.visible = item.frustumCulled = false;
    item.renderOrder = 3;
    scene.add(item);
    return item;
  }
  function makeSlot() {
    volume ??= noiseVolume();
    const cloud = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      defines: { STEPS: quality === "super-low" ? 12 : quality === "low" ? 20 : quality === "balanced" ? 34 : 52 },
      uniforms: { volume: { value: volume }, age: { value: 0 }, gain: { value: 0 }, seed: { value: 0 } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.BackSide, ...ADD_ONLY,
    }));
    const shock = new THREE.Mesh(shockGeometry, new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(0.75, 0.88, 1) }, opacity: { value: 0 } },
      vertexShader: SHOCK_VERTEX, fragmentShader: SHOCK_FRAGMENT, side: THREE.DoubleSide, ...ADD_ONLY,
    }));
    cloud.frustumCulled = shock.frustumCulled = false;
    cloud.renderOrder = shock.renderOrder = 2;
    cloud.visible = shock.visible = false;
    scene.add(cloud, shock);
    const slot = { cloud, shock, ember: glow(), flash: glow(), streak: glow(), active: false, time: 0, warm: false };
    slots.push(slot);
    return slot;
  }
  const parts = slot => [slot.cloud, slot.shock, slot.ember, slot.flash, slot.streak];
  function stop(slot) {
    slot.active = false;
    for (const part of parts(slot)) part.visible = false;
  }

  return {
    // 무거운 별이 장면에 있으면 미리 셰이더를 준비해, 터지는 순간 화면이 멈추지 않게 한다
    warm() {
      if (warmFrames >= 3) return;
      const slot = slots[0] ?? makeSlot();
      if (!slot.active) {
        slot.warm = warmFrames < 2;
        slot.cloud.visible = slot.shock.visible = slot.warm;
        slot.cloud.scale.setScalar(1e-3);
        slot.shock.scale.setScalar(1e-3);
      }
      warmFrames++;
    },
    // position: 장면 좌표, radius: 터지기 직전 별의 반지름, reach: 잔해가 퍼질 크기
    spawn({ id, position, radius, reach }) {
      const slot = slots.find(item => !item.active) ?? (slots.length < POOL ? makeSlot()
        : slots.reduce((old, item) => (item.time > old.time ? item : old)));
      Object.assign(slot, { active: true, warm: false, time: 0, id, radius, reach });
      slot.cloud.material.uniforms.seed.value = Math.random();
      for (const part of parts(slot)) part.position.copy(position);
    },
    // 별이 꺼지는 동안에는 새로 생긴 중성자별·블랙홀을 감춘다
    hides(id) { return slots.some(slot => slot.active && slot.id === id && slot.time < COLLAPSE); },
    // 폭발 빛: 주변 행성 표면을 비추는 세기(0~1)와 위치
    light() {
      let best = null;
      for (const slot of slots) {
        if (!slot.active || slot.time < COLLAPSE) continue;
        const level = Math.exp(-(slot.time - COLLAPSE) * 0.55);
        if (level > 0.02 && (!best || level > best.level)) best = { position: slot.cloud.position, level };
      }
      return best;
    },
    shift(offset) { for (const slot of slots) for (const part of parts(slot)) part.position.sub(offset); },
    update(camera, dt, calm) {
      for (const slot of slots) {
        if (!slot.active) continue;
        if (calm && slot.time < COLLAPSE) slot.time = COLLAPSE;
        slot.time += dt;
        const t = slot.time - COLLAPSE;
        if (t > LIFE) {
          stop(slot);
          continue;
        }
        const { cloud, shock, ember, flash, streak, radius, reach } = slot;
        const distance = camera.isOrthographicCamera ? reach : camera.position.distanceTo(cloud.position);
        // 1) 핵이 무너져 별이 안으로 꺼진다
        const fall = Math.min(1, slot.time / COLLAPSE);
        ember.visible = t < 0;
        ember.scale.setScalar(Math.max(radius, distance * 0.006) * 9 * (1 - 0.92 * fall ** 3));
        ember.material.uniforms.color.value.setRGB(1 + 2 * fall, 0.55 + 2.2 * fall, 0.3 + 2.6 * fall);
        if (t < 0) continue;
        // 2) 섬광: 순식간에 밝아졌다가 천천히 스러진다
        const burst = calm ? 0 : Math.min(1, t * 9) * Math.exp(-t * 1.25);
        flash.visible = streak.visible = burst > 0.004;
        const base = Math.max(radius * 4, distance * 0.42);
        flash.scale.setScalar(base * (2 + 5 * burst));
        flash.material.uniforms.color.value.setRGB(3.9 * burst, 4.1 * burst, 4.4 * burst);
        streak.scale.set(base * 8 * (0.25 + burst), base * 0.09, 1);
        streak.material.uniforms.color.value.setRGB(1.6 * burst, 2 * burst, 2.7 * burst);
        // 3) 충격파와 잔해
        const grow = 1 - Math.exp(-t / 3.2);
        const size = calm ? reach : Math.max(radius, reach * (grow + t * 0.006));
        const fade = 1 - smooth(t, FADE_START, LIFE);
        cloud.visible = true;
        cloud.scale.setScalar(size);
        const u = cloud.material.uniforms;
        u.age.value = calm ? 1 : Math.min(1, t / 11);
        u.gain.value = (calm ? 0.7 * smooth(t, 0, 3) : Math.min(1, t * 4) * (0.7 + 1.5 * Math.exp(-t * 0.5))) * fade;
        const front = 1 - Math.exp(-t / 1.5);
        shock.visible = !calm && t < 9;
        shock.scale.setScalar(Math.max(radius, reach * 1.9 * front));
        shock.material.uniforms.opacity.value = 0.55 * Math.exp(-t * 0.55);
      }
    },
    clear() { slots.forEach(stop); },
    dispose() {
      for (const slot of slots) for (const part of parts(slot)) {
        part.removeFromParent();
        part.material.dispose();
      }
      slots.length = 0;
      geometry.dispose();
      shockGeometry.dispose();
      quad.dispose();
      volume?.dispose();
    },
  };
}
