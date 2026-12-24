// 근접 착륙 장면: 실제 모형을 착륙지(활주로·바다·초원)에 실제 크기로 놓고 접지 시각 기준으로 움직인다.
// - runway: 우주왕복선 활공 → 플레어 → 기어 전개 → 주바퀴·앞바퀴 접지 → (드래그 슈트) → 활주
// - chute: 드로그 → 리핑된 주 낙하산 → 완전 전개 → 착수(물보라) / 착지(역추진 연기)
// - ship: 스타십 배 깔고 낙하 → 플립·착수 점화 → 착수 → 옆으로 쓰러짐
import * as THREE from "three";
import { jdOf } from "../../utils/missionClock";
import { copyParts, loadChronicleModel, shuttleGearNodes, setShuttleGearVisible } from "./modelAssets";
import { dressShuttle } from "./shuttleVisuals";
import { buildRecoveryOcean, buildSeaField } from "./recoveryOcean";
import { buildGroundField, launchGroundMaterial } from "./launchGround";
import { siteAt } from "./paths";
import { M, V, toV } from "./stageShared";
import { touchdownLead, touchdownWindow } from "../../data/chronicle/touchdowns";

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// 지면·바다 좌표(m): x 왼쪽, y 위, z 진행 방향. 모형(+Y 기수, -Z 배)을 수평 비행 자세로 눕히는 회전
const LIE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(-1, 0, 0), V().set(0, 0, 1), V().set(0, 1, 0)));
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

// Replace the faceted drogue fabric while retaining the baked suspension lines.
function shapeApolloDrogue(chute, index) {
  const fabric = chute?.getObjectByName(`drogue_${index}_fabric`);
  if (!fabric) return;
  const bounds = new THREE.Box3();
  fabric.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    bounds.union(mesh.geometry.boundingBox);
  });
  if (bounds.isEmpty()) return;
  const center = bounds.getCenter(V());
  const radius = (bounds.max.x - bounds.min.x) / 2;
  const rim = bounds.min.y;
  const rise = bounds.max.y - rim;
  const segments = 96;
  const vertices = [];
  const faces = [[], []];
  const geometry = new THREE.BufferGeometry();
  // Narrow slots and a small apex vent distinguish the ringsail from the main chutes.
  for (const [start, end] of [[0.06, 0.32], [0.35, 0.60], [0.63, 0.82], [0.85, 1]]) {
    const base = vertices.length / 3;
    for (let row = 0; row <= 6; row++) {
      const arc = lerp(start, end, row / 6);
      const angle = arc * Math.PI / 2;
      for (let i = 0; i <= segments; i++) {
        const azimuth = 2 * Math.PI * i / segments;
        const scallop = 1 - 0.025 * Math.sin(azimuth * 8) ** 2 * arc;
        const r = radius * Math.sin(angle) * scallop;
        vertices.push(center.x + r * Math.cos(azimuth), rim + rise * Math.cos(angle), center.z + r * Math.sin(azimuth));
      }
    }
    for (let row = 0; row < 6; row++) {
      for (let i = 0; i < segments; i++) {
        const a = base + row * (segments + 1) + i;
        const b = a + segments + 1;
        faces[Math.floor(i / 6) % 2].push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(faces.flat());
  geometry.addGroup(0, faces[0].length, 0);
  geometry.addGroup(faces[0].length, faces[1].length, 1);
  geometry.computeVertexNormals();
  const materials = [0xe47037, 0xe9e4d7].map(color => new THREE.MeshStandardMaterial({
    color, roughness: 0.95, side: THREE.DoubleSide,
  }));
  fabric.visible = false;
  chute.add(new THREE.Mesh(geometry, materials));
}

// GLTFLoader가 이름의 공백을 밑줄로 바꾸므로 밑줄로 적는다
const CAPSULES = {
  vostok: { key: "vostok_3ka", node: "Spherical_return_capsule" },
  voskhod: { key: "voskhod_3kd", node: "Spherical_return_capsule" },
  mercury: { key: "mercury_redstone", node: "mercury_capsule", hide: /scape/i },
  gemini: { key: "gemini4Capsule", node: "capsule" },
  dragon: { key: "crew_dragon", node: "capsule" },
  orion: { key: "orion_esm", node: "cm" },
  shenzhou: { key: "shenzhou_5", node: "descent_module" },
  soyuz: { key: "soyuz_tma_12", node: "descent_module" },
};

// ── 입자(물보라·연기·불빛): 크기는 m, 화면 크기는 원근에 맞춘다
function particles(count, spawn, { color, additive = false } = {}) {
  let seed = 7 + count;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const items = Array.from({ length: count }, () => spawn(rnd));
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { pxScale: { value: 500 }, color: { value: new THREE.Color(color) }, light: { value: 1 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float size;
      attribute float alpha;
      uniform float pxScale;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float s = length(mat3(modelViewMatrix) * vec3(size, 0.0, 0.0));
        gl_PointSize = min(900.0, s * pxScale / max(1e-12, -mv.z));
        vA = alpha;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 color;
      uniform float light;
      varying float vA;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float r = dot(c, c);
        if (r > 1.0 || vA <= 0.0) discard;
        float a = vA * (1.0 - r) * (1.0 - r);
        gl_FragColor = vec4(color * light, a);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 3;
  return {
    points,
    update(time, pxScale, light = 1) {
      let any = false;
      for (let i = 0; i < count; i++) {
        const p = items[i];
        const age = time - p.birth;
        if (age < 0 || age > p.life) { alphas[i] = 0; continue; }
        any = true;
        const k = p.drag ? (1 - Math.exp(-p.drag * age)) / p.drag : age;
        positions[i * 3] = p.x + p.vx * k;
        positions[i * 3 + 1] = Math.max(p.floor ?? -1e9, p.y + p.vy * k - 0.5 * (p.g ?? 0) * age * age);
        positions[i * 3 + 2] = p.z + p.vz * k;
        const f = age / p.life;
        sizes[i] = lerp(p.s0, p.s1, Math.sqrt(f));
        alphas[i] = p.a * Math.min(1, age / (p.fadeIn ?? 0.25)) * (1 - f) ** 1.4;
      }
      points.visible = any;
      if (!any) return;
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
      geometry.attributes.alpha.needsUpdate = true;
      material.uniforms.pxScale.value = pxScale;
      material.uniforms.light.value = light;
    },
  };
}

// 착수 물보라: 접지 순간 사방으로 튀었다가 떨어진다
function spray(scale, count = 220) {
  return particles(count, rnd => {
    const a = rnd() * Math.PI * 2;
    const out = (1 + rnd() * 3) * scale;
    return { birth: rnd() * 0.2, life: 0.9 + rnd() * 1.2, x: Math.cos(a) * scale, y: 0.2, z: Math.sin(a) * scale,
      vx: Math.cos(a) * out, vy: (2.5 + rnd() * 5) * Math.sqrt(scale), vz: Math.sin(a) * out, g: 9.8, floor: 0,
      s0: (0.15 + rnd() * 0.25) * scale, s1: (0.35 + rnd() * 0.5) * scale, a: 0.6 + rnd() * 0.3, fadeIn: 0.05 };
  }, { color: "#eef4f8" });
}

// 역추진 연기: 지면(바다)에 부딪혀 고리 모양으로 퍼지며 천천히 피어오른다
function smoke(scale, color, count = 420) {
  return particles(count, rnd => {
    const a = rnd() * Math.PI * 2;
    const out = (5 + rnd() * 12) * scale;
    return { birth: rnd() ** 2 * 0.7, life: 5 + rnd() * 6, x: Math.cos(a) * scale, y: 0.4 * scale + rnd() * scale, z: Math.sin(a) * scale,
      vx: Math.cos(a) * out, vy: (0.3 + rnd() * 1.6) * scale, vz: Math.sin(a) * out, drag: 0.9 + rnd() * 0.6,
      s0: (1.5 + rnd()) * scale, s1: (6 + rnd() * 7) * scale, a: 0.6 + rnd() * 0.3, fadeIn: 0.12 };
  }, { color });
}

// 타이어 접지 연기: 바퀴가 활주로에 닿는 순간 고무가 타며 생기는 작은 흰 연기(제자리에 남고 기체는 앞으로 지나간다)
function tireSmoke(scale = 1) {
  return particles(70, rnd => {
    const a = rnd() * Math.PI * 2;
    return { birth: rnd() ** 2 * 0.35, life: 1.4 + rnd() * 1.8, x: (rnd() - 0.5) * 0.6 * scale, y: 0.3 * scale, z: (rnd() - 0.5) * 1.2 * scale,
      vx: Math.cos(a) * (0.6 + rnd()) * scale, vy: (0.4 + rnd() * 0.9) * scale, vz: Math.sin(a) * (0.6 + rnd()) * scale - 2.5 * scale, drag: 1.4 + rnd(),
      s0: (0.5 + rnd() * 0.4) * scale, s1: (2.2 + rnd() * 1.6) * scale, a: 0.45 + rnd() * 0.25, fadeIn: 0.05 };
  }, { color: "#e7e4de" });
}

// 역추진 불빛: 아주 짧게 번쩍인다
function flash(scale) {
  return particles(40, rnd => ({ birth: rnd() * 0.5, life: 0.25 + rnd() * 0.3, x: (rnd() - 0.5) * scale, y: (rnd() * 0.5 + 0.1) * scale, z: (rnd() - 0.5) * scale,
    vx: (rnd() - 0.5) * 6 * scale, vy: -rnd() * 2, vz: (rnd() - 0.5) * 6 * scale, s0: 0.8 * scale, s1: 2.2 * scale, a: 0.9, fadeIn: 0.03 }), { color: "#ffb46a", additive: true });
}

// 하강 속도 표(접지 기준 t초 → 고도 m): v(t)를 접지 시각부터 거꾸로 적분한다
function heightTable(lead, speedAt) {
  const dt = 0.05;
  const n = Math.ceil(lead / dt) + 2;
  const h = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const t = -i * dt;
    h[i] = h[i - 1] + speedAt(t + dt / 2) * dt;
  }
  return t => {
    if (t >= 0) return 0;
    const x = Math.min(n - 1.001, -t / dt);
    const i = Math.floor(x);
    return lerp(h[i], h[i + 1], x - i);
  };
}

function articulate(root, names) {
  const map = {};
  for (const name of names) {
    const node = root.getObjectByName(name);
    if (node) map[name] = { node, rest: node.quaternion.clone() };
  }
  return (name, axis, deg) => {
    const part = map[name];
    if (!part) return;
    part.node.quaternion.copy(part.rest).multiply(new THREE.Quaternion().setFromAxisAngle(V().fromArray(axis).normalize(), THREE.MathUtils.degToRad(deg)));
  };
}

function createRunwayShadow() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1;
      const v = (y + 0.5) / size * 2 - 1;
      const body = Math.hypot(u / 0.20, v / 0.88);
      const wing = Math.abs(u) / 0.88 + Math.abs(v + 0.23) / 0.47;
      const alpha = 1 - smooth(Math.min(body, wing), 0.60, 1.03);
      pixels.set([255, 255, 255, Math.round(255 * alpha)], (y * size + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map, color: 0x24201c, transparent: true, opacity: 0, depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 44), material);
  shadow.name = "shuttle-runway-contact-shadow";
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

const HORNET_YAW = -1.15; // 뱃머리가 사령선 쪽으로 비스듬히 향하는 각도(라디안)

export function buildTouchdown(spec, install) {
  const holder = new THREE.Group();
  holder.name = "touchdown";
  holder.scale.setScalar(M);
  holder.visible = false;
  const vehicle = new THREE.Group();
  holder.add(vehicle);
  const event = jdOf(spec.at);
  const lead = Math.max(touchdownLead(spec), -(spec.descent?.from ?? 0) + 4);
  const span = touchdownWindow(spec);
  const sea = !!spec.sea;
  const ocean = sea ? buildRecoveryOcean(0, null) : null;
  if (ocean) holder.add(ocean.mesh);
  // 땅에 내리는 장면: 흐릿한 위성 사진 대신 그 지역 색의 평지를 깐다(먼 장면에 따로 넣는다)
  // 바다에서는 물결 판 너머를 수평선까지 먼 바다로 잇는다
  const field = sea ? buildSeaField() : buildGroundField(launchGroundMaterial(spec.site));
  field.scale.setScalar(M);
  field.visible = false;
  const runwayShadow = spec.kind === "runway" ? createRunwayShadow() : null;
  if (runwayShadow) holder.add(runwayShadow);
  const effects = [];
  const addEffect = (system, at, origin = null) => {
    if (origin) system.points.position.copy(origin);
    holder.add(system.points);
    effects.push({ system, at });
    return system;
  };
  const state = { t: -Infinity, height: 0, speed: 0, climb: 0, firing: false, nose: V().set(0, 1, 0), loaded: false };
  const pose = { target: V(), dist: 60, dir: V().set(0.8, 0.2, 0.5).normalize() };
  let animate = () => {};

  // ── 우주왕복선
  if (spec.kind === "runway") {
    install(loadChronicleModel(spec.ground === "ksc" ? "kscSlf" : "edwardsRunway"), model => holder.add(model));
    // 외부 활공(-19°, 약 155 m/s) → 예비 플레어 → 내부 활공(-1.5°) → 최종 플레어, 접지 약 102 m/s(시속 370km)
    const gamma = t => THREE.MathUtils.degToRad(t < -30 ? -19 : t < -14 ? lerp(-19, -1.5, smooth(t, -30, -14)) : lerp(-1.5, -0.3, smooth(t, -14, 0)));
    const speedAt = t => (t < -30 ? 155 : lerp(155, 102, clamp01((t + 30) / 30)));
    const height = heightTable(lead, t => speedAt(t) * Math.sin(-gamma(t)));
    // 진행 거리: 접지점은 진입 끝에서 약 700 m
    const along = heightTable(lead, t => speedAt(t) * Math.cos(gamma(t)));
    // 드래그 슈트: 기록상 1992년(STS-49) 이후에만 썼지만, 모든 셔틀 착륙에서 보이도록 기본으로 편다(chute: false로 끌 수 있음)
    const useChute = spec.chute !== false;
    const rollDecel = t => (useChute && t > 4 ? 3.4 : 2.4);
    const roll = t => {
      // 접지 뒤 활주: 감속도를 적분(드래그 슈트가 펴지면 더 빨리 선다)
      let v = 102; let s = 0; const dt = 0.1;
      for (let x = 0; x < t; x += dt) { const step = Math.min(dt, t - x); const nv = Math.max(0, v - rollDecel(x) * step); s += (v + nv) / 2 * step; v = nv; }
      return { s, v };
    };
    // Orbiter-local +Y points forward and -Z points toward the runway in the landing pose.
    // Anchor pitch at the main tires so they stay on the runway while the nose lowers.
    const mainContact = V().set(0, 12.04, -3.98);
    const parts = [...shuttleGearNodes, "gear_door_nose_L", "gear_door_nose_R", "gear_door_main_L", "gear_door_main_R",
      "body_flap", "elevon_L_hinge", "elevon_R_hinge", "rudder_L_hinge", "rudder_R_hinge",
      "wheel_nose_L", "wheel_nose_R", "wheel_main_L0", "wheel_main_L1", "wheel_main_R0", "wheel_main_R1"];
    let set = () => {};
    let chute = null;
    let stowed = null;
    let landingOrbiter = null;
    install(loadChronicleModel(spec.vehicle), model => {
      dressShuttle(model, spec.at);
      const orbiter = model.getObjectByName("orbiter").clone();
      orbiter.position.set(0, 0, 0);
      vehicle.add(orbiter);
      landingOrbiter = orbiter;
      const mainGear = orbiter.getObjectByName("gear_main_L");
      const mainWheel = mainGear?.getObjectByName("wheel_main_L0");
      if (mainWheel) {
        const extended = mainGear.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, Math.PI / 2));
        mainContact.y = mainWheel.position.clone().applyQuaternion(extended).add(mainGear.position).y;
      }
      set = articulate(orbiter, parts);
      chute = orbiter.getObjectByName("drag_chute");
      stowed = orbiter.getObjectByName("drag_chute_stowed");
      if (stowed && !stowed.visible) stowed = null; // 드래그슈트가 없던 시절의 비행
      state.loaded = true;
    });
    // 주바퀴(좌우, t=0)와 앞바퀴(기수가 내려와 닿는 t≈11초) 접지 연기
    for (const side of [-1, 1]) addEffect(tireSmoke(1), 0, V().set(side * 3.4, 0, 700));
    addEffect(tireSmoke(0.7), 11, V().set(0, 0, 700 + roll(11).s + 20.6));
    const q = new THREE.Quaternion();
    animate = t => {
      const air = t < 0;
      const r = air ? null : roll(t);
      state.speed = air ? speedAt(t) : r.v;
      state.height = height(t);
      state.climb = air ? -speedAt(t) * Math.sin(-gamma(t)) : 0;
      const z = 700 + (air ? -along(t) : r.s);
      // 기수 각: 비행 경로각 + 받음각 약 8°, 접지 뒤 6~12초에 앞바퀴를 내린다
      const theta = air ? THREE.MathUtils.radToDeg(gamma(t)) + 8 : lerp(7.7, 0, smooth(t, 6, 12));
      q.setFromAxisAngle(X_AXIS, -THREE.MathUtils.degToRad(theta)).multiply(LIE);
      vehicle.quaternion.copy(q);
      vehicle.position.set(0, state.height, z).sub(mainContact.clone().applyQuaternion(q));
      state.nose.set(0, Math.sin(THREE.MathUtils.degToRad(theta)), Math.cos(THREE.MathUtils.degToRad(theta)));
      // 기어: 접지 15초 전 문이 열리고 4초에 걸쳐 내려온다
      const door = smooth(t, -15, -14);
      const gear = smooth(t, -14.6, -11);
      setShuttleGearVisible(landingOrbiter, door > 0);
      for (const name of shuttleGearNodes) set(name, [1, 0, 0], 90 * gear);
      set("gear_door_nose_L", [0, 1, 0], 88 * door); set("gear_door_main_L", [0, 1, 0], 88 * door);
      set("gear_door_nose_R", [0, 1, 0], -88 * door); set("gear_door_main_R", [0, 1, 0], -88 * door);
      set("body_flap", [1, 0, 0], 22 * lerp(0.35, 0.55, smooth(t, -30, -5)));
      const elevon = air ? lerp(8, 2, smooth(t, -30, 0)) : lerp(2, -8, smooth(t, 6, 12));
      set("elevon_L_hinge", [-0.999317, 0.036959, 0], elevon); set("elevon_R_hinge", [0.999317, 0.036959, 0], elevon);
      // 스피드브레이크(방향타 두 쪽 벌림): 접근 중 일부, 플레어에서 닫고, 앞바퀴 접지 뒤 활짝
      const brake = air ? lerp(0.55, 0.15, smooth(t, -20, -4)) : lerp(0.15, 1, smooth(t, 11, 14));
      set("rudder_L_hinge", [0, -0.378, 0.926], -45 * brake); set("rudder_R_hinge", [0, -0.378, 0.926], 45 * brake);
      // 바퀴: 굴러간 거리 / 반지름
      const rolled = air ? 0 : r.s;
      const noseRolled = air ? 0 : Math.max(0, r.s - roll(Math.min(t, 11)).s);
      for (const name of ["wheel_main_L0", "wheel_main_L1", "wheel_main_R0", "wheel_main_R1"]) set(name, [1, 0, 0], THREE.MathUtils.radToDeg(rolled / 0.57));
      for (const name of ["wheel_nose_L", "wheel_nose_R"]) set(name, [1, 0, 0], THREE.MathUtils.radToDeg(noseRolled / 0.43));
      if (chute) {
        // 드래그 슈트: 주바퀴 접지 3초 뒤 펴지고, 시속 110km 아래에서 떼어 낸다
        const cut = 32;
        const open = useChute ? smooth(t, 3, 5) * (1 - smooth(t, cut, cut + 1.5)) : 0;
        chute.scale.set(Math.max(1e-4, open), Math.max(1e-4, Math.min(1, open * 1.4)), Math.max(1e-4, open));
        chute.visible = open > 0.001;
        if (stowed) stowed.visible = !(useChute && t > 3);
      }
      // 모형 좌표의 기체 중앙(기수~꼬리 y 8.1~45.3 m의 가운데)을 본다
      pose.target.copy(vehicle.position).add(V().set(0, 26.7, 1.5).applyQuaternion(q));
      pose.dir.set(0.72, 0.2, -0.66).normalize();
      pose.dist = 78;
    };
  }

  // ── 낙하산 캡슐
  if (spec.kind === "chute") {
    const real = spec.descent;
    const DROGUE = real?.drogue ?? -108, MAIN = real?.main ?? -95, FULL = real ? MAIN + real.reef : -88;
    const vMain = spec.speed ?? 8;
    const speedAt = t => {
      if (real) {
        // 낙하산이 하나씩 펴질 때마다 그 낙하산의 종단 속도로 빠르게 줄어든다
        const [free, drogue, reefed] = real.fall;
        if (t < DROGUE) return free;
        if (t < MAIN) return drogue + (free - drogue) * Math.exp((DROGUE - t) / 1.9);
        if (t < FULL) return reefed + (drogue - reefed) * Math.exp((MAIN - t) / 1.5);
        return vMain + (reefed - vMain) * Math.exp(FULL - t);
      }
      let v = t < MAIN ? 55 : t < FULL ? lerp(55, 20, (t - MAIN) / (FULL - MAIN)) : lerp(20, vMain, smooth(t, FULL, FULL + 5));
      if (spec.retro && t > -0.8) v = lerp(v, 1.8, (t + 0.8) / 0.8);
      return v;
    };
    const height = heightTable(lead, speedAt);
    const capsule = new THREE.Group();
    vehicle.add(capsule);
    let top = 3;
    let width = 3;
    const chutes = [];
    let apollo = null;
    const setChute = (node, open, reefed) => {
      const w = Math.max(1e-4, open * (reefed ? 0.32 : 1));
      node.scale.set(w, Math.max(1e-4, open * (reefed ? 0.92 : 1)), w);
      node.visible = open > 0.001;
    };
    if (spec.vehicle === "apollo") {
      install(loadChronicleModel("apolloCmRecovery"), model => {
        const cm = model.getObjectByName("cm");
        const box = new THREE.Box3().setFromObject(cm);
        model.position.y = -box.min.y;
        top = 7.3 - box.min.y;
        width = box.max.x - box.min.x;
        const probe = model.getObjectByName("docking_probe");
        if (probe) probe.visible = false;
        const get = name => model.getObjectByName(name);
        apollo = { apex: get("apex_cover"), drogues: [get("drogue_0"), get("drogue_1")], mains: [0, 1, 2].map(i => [get(`main_${i}_reefed`), get(`main_${i}`)]),
          bags: [0, 1, 2].map(i => get(`uprighting_bag_${i}`)), collar: get("flotation_collar") };
        apollo.drogues.forEach(shapeApolloDrogue);
        // 카메라에서 주 낙하산 세 개가 서로 가리지 않게 묶음을 돌린다
        apollo.mains.flat().forEach(node => { if (node) node.rotation.y = -0.54; });
        capsule.add(model);
        state.loaded = true;
      });
    } else {
      const def = CAPSULES[spec.vehicle];
      install(Promise.all([loadChronicleModel(def.key), loadChronicleModel(spec.kit ?? "capsuleChutes")]), ([model, kit]) => {
        const source = model.getObjectByName(def.node);
        const box = new THREE.Box3().setFromObject(source);
        const center = box.getCenter(V());
        const part = copyParts(model, [def.node], V().set(center.x, box.min.y, center.z));
        if (def.hide) part.traverse(node => { if (def.hide.test(node.name)) node.visible = false; });
        capsule.add(part);
        top = box.max.y - box.min.y;
        width = box.max.x - box.min.x;
        for (const [role, item] of [["drogue", spec.drogue], ["main", spec.main]]) {
          if (!item) continue;
          for (let i = 0; i < item.count; i++) {
            const node = kit.getObjectByName(item.name).clone();
            const holderNode = new THREE.Group();
            holderNode.position.y = top;
            // 여러 개면 서로 밀어내며 벌어진다
            if (item.count > 1) {
              const az = (i / item.count) * Math.PI * 2 + Math.PI / 4;
              holderNode.quaternion.setFromAxisAngle(V().set(Math.cos(az), 0, Math.sin(az)), role === "main" ? 0.24 : 0.16);
            }
            holderNode.add(node);
            capsule.add(holderNode);
            chutes.push({ role, node, holder: holderNode });
          }
        }
        state.loaded = true;
      });
    }
    // 바다: 물보라(접지), 지면: 역추진 먼지 · 바다 역추진은 하얀 김
    const scale = spec.vehicle === "dragon" || spec.vehicle === "orion" || spec.vehicle === "apollo" ? 1.3 : 1;
    if (sea) addEffect(spray(scale), 0);
    if (spec.retro) {
      addEffect(smoke(scale * (spec.vehicle === "soyuz" || spec.vehicle === "shenzhou" ? 0.75 : 1.1), sea ? "#e6ebef" : "#d6cdbd"), -0.75);
      addEffect(flash(scale * 1.5), -0.8);
    }
    // 항공모함 호넷: 카메라가 보는 쪽 바다에서 뱃머리(-Z)를 비스듬히 두고 다가온다
    let hornet = null;
    if (spec.ship === "hornet") install(loadChronicleModel("ussHornet"), model => {
      hornet = model;
      holder.add(model);
    });
    animate = t => {
      state.height = height(t);
      state.speed = t < 0 ? speedAt(t) : 0;
      state.climb = -state.speed;
      state.firing = !!spec.retro && t > -0.8 && t < 0.05;
      const after = Math.max(0, t);
      // 매달린 흔들림, 착수 뒤에는 파도에 흔들린다
      const swing = t < 0 ? 0.05 * Math.sin(t * 0.9) * smooth(t, FULL, FULL + 6) : 0;
      const bob = sea && t >= 0 ? -0.35 * top + 0.25 * Math.sin(after * 1.3) * smooth(after, 0, 2) : 0;
      vehicle.position.set(0, state.height + bob, t < 0 ? 0.6 * t : 0);
      vehicle.rotation.set(swing + (sea && t > 0 ? 0.06 * Math.sin(after * 1.1) : 0), 0, sea && t > 0 ? 0.05 * Math.sin(after * 0.8 + 1) : 0);
      state.nose.set(0, 1, 0);
      // 낙하산: 접지 뒤 끊어져 쓰러지며 사그라든다
      const release = smooth(t, 0.8, 7);
      const reefOpen = smooth(t, MAIN, MAIN + 1.6);
      const fullOpen = smooth(t, FULL, FULL + 3);
      const drogueOpen = smooth(t, DROGUE, DROGUE + 1.4) * (1 - smooth(t, MAIN, MAIN + 0.6));
      const mainOpen = reefOpen * (1 - smooth(t, 3, 9));
      if (apollo) {
        if (apollo.apex) apollo.apex.visible = t < DROGUE;
        apollo.drogues.forEach(node => node && setChute(node, drogueOpen));
        apollo.mains.forEach(([reef, full], i) => {
          const tilt = release * (1.2 + 0.2 * i);
          for (const node of [reef, full]) if (node) node.rotation.z = (i ? -1 : 1) * tilt;
          if (reef) setChute(reef, mainOpen * (1 - fullOpen));
          if (full) setChute(full, mainOpen * fullOpen);
        });
        apollo.bags.forEach(node => node && (node.scale.setScalar(Math.max(1e-4, smooth(t, 10, 16))), node.visible = t > 10));
        if (apollo.collar) { apollo.collar.scale.setScalar(Math.max(1e-4, smooth(t, 30, 36))); apollo.collar.visible = t > 30; }
      }
      for (const { role, node, holder: h } of chutes) {
        if (role === "drogue") setChute(node, drogueOpen);
        else {
          setChute(node, mainOpen, fullOpen < 0.5);
          if (fullOpen >= 0.5) node.scale.set(Math.max(1e-4, mainOpen * lerp(0.32, 1, fullOpen)), Math.max(1e-4, mainOpen), Math.max(1e-4, mainOpen * lerp(0.32, 1, fullOpen)));
          h.rotation.z = release * 1.3;
        }
      }
      const canopy = t < MAIN ? 24 : 40 + width * 3;
      const look = smooth(t, -6, 3);
      pose.target.copy(vehicle.position).add(V().set(0, lerp(top + canopy * 0.42, top * 0.5, look), 0));
      pose.dir.set(0.86, lerp(0.12, 0.3, look), 0.48).normalize();
      pose.dist = lerp(canopy * 2.3 + 12, 12 + width * 4.5, look);
      if (spec.ship === "hornet") {
        // 착수한 뒤 시점을 낮추어 사령선 너머로 다가오는 배가 함께 보이게 한다
        const low = smooth(t, 5, 14);
        pose.dir.set(0.86, lerp(lerp(0.12, 0.3, look), 0.1, low), 0.48).normalize();
        pose.target.y += 1.6 * low;
        if (hornet) {
          const ahead = 8 * Math.max(-60, t);
          hornet.rotation.y = HORNET_YAW;
          hornet.position.set(-640 - Math.sin(HORNET_YAW) * ahead, 0, -250 - Math.cos(HORNET_YAW) * ahead);
        }
      }
    };
  }

  // ── 스타십
  if (spec.kind === "ship") {
    const FLIP = -11;
    // 배를 깔고 약 90 m/s로 떨어지다 플립 뒤 일정 감속으로 수면 위에서 멈춘다
    const height = t => (t >= 0 ? 0 : t > FLIP ? 500 / 121 * t * t : 500 + 91 * (FLIP - t));
    const speed = t => (t >= 0 ? 0 : t > FLIP ? -1000 / 121 * t : 91);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(3.2, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffb36b", transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.rotation.x = Math.PI;
    flame.visible = false;
    const ship = new THREE.Group();
    vehicle.add(ship);
    let flaps = null;
    install(loadChronicleModel("ift5_starship_superheavy"), model => {
      const part = copyParts(model, ["stage2"], V().set(0, 72.1, 0));
      ship.add(part);
      flaps = [0, 1, 2, 3].map(i => part.getObjectByName("flap_" + i)).filter(Boolean).map(node => ({ node, rest: node.quaternion.clone() }));
      state.loaded = true;
    });
    flame.position.set(0, -13, 0);
    ship.add(flame);
    addEffect(smoke(4, "#e8edf0", 380), -2.5);
    addEffect(spray(3.2), 0.2);
    addEffect(spray(4.5, 300), 8.6, V().set(0, 0, 25));
    const center = V().set(0, 24.5, 0);
    const q = new THREE.Quaternion();
    animate = t => {
      state.height = height(t);
      state.speed = speed(t);
      state.climb = -state.speed;
      state.firing = t > FLIP - 0.5 && t < 0.4;
      // 기수 각: 0(수평) → 플립 → 90(수직) → 접수 뒤 쓰러짐
      let theta = 90 * smooth(t, FLIP, FLIP + 4.5) * (1 - smooth(t, 2, 9));
      if (t > 9) theta = -2;
      const rad = THREE.MathUtils.degToRad(theta);
      q.setFromAxisAngle(X_AXIS, -rad).multiply(LIE);
      vehicle.quaternion.copy(q);
      const sink = t > 0 ? -lerp(0, 6, smooth(t, 0, 10)) : 0;
      // 수직일 땐 엔진 바닥, 누워 있을 땐 선체 중심이 고도 기준. 접수 뒤에는 바닥을 축으로 쓰러진다
      const base = V().set(0, state.height + sink, t < FLIP ? 7 * (t - FLIP) : 0);
      vehicle.position.copy(base).sub(center.clone().applyQuaternion(q).multiplyScalar(t > 2 ? 0 : 1 - Math.sin(rad)));
      state.nose.set(0, Math.sin(rad), Math.cos(rad));
      flame.visible = state.firing;
      if (flame.visible) flame.scale.set(1, 0.85 + Math.random() * 0.3, 1);
      flaps?.forEach(({ node, rest }, i) => {
        const deg = t < FLIP + 4 ? (i < 2 ? 20 : -15) * Math.sin(t * 0.7 + i) : 0;
        node.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, THREE.MathUtils.degToRad(deg)));
      });
      pose.target.copy(vehicle.position).add(V().set(0, 24, 0).applyQuaternion(q));
      pose.dir.set(0.9, 0.12, 0.42).normalize();
      pose.dist = 175;
    };
  }

  const up = V();
  const north = V();
  const east = V();
  const basis = new THREE.Matrix4();
  const heading = THREE.MathUtils.degToRad(spec.heading ?? 0);
  return {
    holder,
    spec,
    state,
    startJd: event - lead / 86400,
    endJd: event + span / 86400,
    position: V(),
    contains(chapter) { return chapter?.view === "touchdown"; },
    update(jd, camera, sun, pxScale) {
      const t = (jd - event) * 86400;
      state.t = t;
      const surface = toV(siteAt(spec.site[0], spec.site[1], jd));
      up.copy(surface).normalize();
      east.crossVectors(V().set(0, 1, 0), up).normalize();
      north.crossVectors(up, east).normalize();
      const forward = V().copy(north).multiplyScalar(Math.cos(heading)).addScaledVector(east, Math.sin(heading));
      const left = V().crossVectors(up, forward);
      basis.makeBasis(left, up, forward);
      holder.position.copy(surface);
      holder.quaternion.setFromRotationMatrix(basis);
      holder.visible = true;
      field.position.copy(surface);
      field.quaternion.setFromUnitVectors(Z_AXIS, up);
      const near = 1 - smooth(camera.position.distanceTo(surface), 0.004, 0.012);
      field.visible = near > 0;
      if (sea) {
        const { opacity, localSun, eyeHeight } = field.material.uniforms;
        opacity.value = near;
        localSun.value.set(0, 0, sun.dot(up));
        eyeHeight.value = Math.max(1, camera.position.clone().sub(surface).dot(up) / M);
      } else field.material.opacity = near;
      animate(t);
      // 근접 장면은 렌더링 때만 따로 배율을 주므로, 장면 좌표는 부모를 뺀 holder 행렬로 구한다
      holder.updateMatrix();
      this.position.copy(vehicle.position).applyMatrix4(holder.matrix);
      const daylight = clamp01(sun.dot(up) * 4 + 0.35);
      if (runwayShadow) {
        const lift = state.height + 2.1;
        const elevation = Math.max(0.22, sun.dot(up));
        const offset = Math.min(95, lift / elevation);
        runwayShadow.position.set(
          vehicle.position.x - sun.dot(left) * offset, 0.085,
          vehicle.position.z + 17.8 - sun.dot(forward) * offset,
        );
        runwayShadow.scale.setScalar(1 + Math.min(0.85, state.height / 95));
        runwayShadow.material.opacity = daylight * 0.45 * Math.exp(-state.height / 38);
        runwayShadow.visible = runwayShadow.material.opacity > 0.01;
      }
      for (const { system, at } of effects) system.update(t - at, pxScale, 0.35 + 0.65 * daylight);
      ocean?.update(holder, camera.position, sun, t);
    },
    field,
    hide() { holder.visible = false; field.visible = false; },
    view() {
      const target = pose.target.clone().applyMatrix4(holder.matrix);
      const dir = pose.dir.clone().applyQuaternion(holder.quaternion).normalize();
      return { target, dist: pose.dist * M, dir, up: up.clone(), lock: true, fov: 40 };
    },
    noseWorld() { return state.nose.clone().applyQuaternion(holder.quaternion).normalize(); },
    upWorld() { return up.clone(); },
  };
}
