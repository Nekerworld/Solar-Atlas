import {
  AdditiveBlending, AmbientLight, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, Mesh, PerspectiveCamera,
  Scene, ShaderMaterial, Vector3,
} from "three";
import { GLTFLoader } from "three-stdlib";
import { assetUrl } from "../../assetUrl";
import { buildShipModel } from "./shipModel";
import { CABIN_VIEW, FLIGHT_VIEW, configureShipLayers, mountShipCockpit } from "./shipLayers";

// 3인칭 외형: 블렌더 함선(glb)을 따로 그린다(단위 m). 함선의 Cam_Cockpit(조종사 눈)이 장면 원점에 오고,
// 세계 장면 카메라(km)와 같은 자세·위치를 쓰므로 두 장면이 겹쳐 보인다.
// 블렌더 이름 규칙은 scripts/blender/build_ships.py 머리말 참고.
const MODEL = (id) => `/assets/models/odyssey/ships/${id}.glb`;
const EYE_FALLBACK = { sparrow: [0, 3.05, -2.2], tundra: [0, 3.35, -9.6], orbiter: [0, 4.75, -5.3] };
const CHASE = {
  sparrow: { offset: [0, 5, 22], target: [0, -.75, 4] },
  tundra: { offset: [0, 8.5, 35], target: [0, -.75, 8] },
  orbiter: { offset: [0, 7.3, 29], target: [0, -1.1, 4] },
};

export function createShipExterior(cockpit = null) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(65, 1, 0.03, 400);
  scene.add(new AmbientLight(0x8fa3b8, 0.45));
  const sun = new DirectionalLight(0xfff4e6, 1.6);
  scene.children[0].layers.enable(CABIN_VIEW);
  sun.layers.enable(CABIN_VIEW);
  scene.add(sun, sun.target);
  const pivot = new Group(); // 자세(attitude)로 돌리는 묶음. 원점 = 조종사 눈
  scene.add(pivot);

  // 불꽃 셰이더: 노즐(t=0)에서 끝(t=1)으로 갈수록 흰빛 → 본색 → 짙은 색으로 식고 옅어진다.
  // 가장자리는 시선과 면이 비스듬할수록 옅게(부피감), 길이 방향 잔물결로 일렁이고, 부스트 때 충격파 마디(다이아몬드)가 생긴다.
  const PLUME_VERTEX = `
    varying float vT; varying float vRim;
    void main() {
      vT = clamp(-position.y, 0.0, 1.0);
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      vRim = abs(dot(n, normalize(-view.xyz)));
      gl_Position = projectionMatrix * view;
    }`;
  const PLUME_FRAGMENT = `
    uniform vec3 uHot; uniform vec3 uMid; uniform vec3 uCool;
    uniform float uPower; uniform float uTime; uniform float uShock; uniform float uOpacity; uniform float uSeed;
    varying float vT; varying float vRim;
    void main() {
      float t = vT;
      vec3 color = t < 0.25 ? mix(uHot, uMid, t / 0.25) : mix(uMid, uCool, clamp((t - 0.25) / 0.75, 0.0, 1.0));
      float flicker = 0.85 + 0.15 * sin(t * 23.0 - uTime * 38.0 + uSeed) * sin(t * 9.0 - uTime * 17.0 + uSeed * 2.0);
      float shock = 1.0 + uShock * 0.9 * pow(max(0.0, sin(t * 28.0 - 1.2)), 6.0) * (1.0 - t);
      float fade = pow(1.0 - t, 1.6) * smoothstep(0.0, 0.04, t + 0.02);
      float edge = pow(vRim, 1.4);
      float a = uOpacity * fade * edge * flicker * shock;
      gl_FragColor = vec4(color * shock * (0.6 + uPower * 0.5), a);
    }`;
  const plumeMaterial = (hot, mid, cool, seed) => new ShaderMaterial({
    uniforms: { uHot: { value: new Color(hot) }, uMid: { value: new Color(mid) }, uCool: { value: new Color(cool) },
      uPower: { value: 0 }, uTime: { value: 0 }, uShock: { value: 0 }, uOpacity: { value: 0 }, uSeed: { value: seed } },
    vertexShader: PLUME_VERTEX, fragmentShader: PLUME_FRAGMENT,
    transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
  });
  // 노즐(y=0, 반지름 1)에서 -y로 길이 1만큼 좁아지는 관(끝 반지름 tip). 세로로 잘게 나눠 셰이더 그라데이션이 매끈하다
  const plumeGeometry = (tip) => { const g = new CylinderGeometry(1, tip, 1, 28, 24, true); g.translate(0, -0.5, 0); return g; };
  let current = null; // { id, root, eye, gear[], mains[], vtols[], navL, navR, scanner, glows[], plumes[], chase }
  let loading = "";
  const cache = new Map();
  let gearOut = 1;

  function prepare(id, root, fromGlb) {
    const ship = { id, root, eye: new Vector3(...(EYE_FALLBACK[id] ?? EYE_FALLBACK.sparrow)), gear: [], mains: [], vtols: [], nav: [], scanner: null, glows: [], plumes: [], disposables: [] };
    root.updateMatrixWorld(true);
    root.traverse((child) => {
      const name = child.name || "";
      if (name === "Cam_Cockpit") child.getWorldPosition(ship.eye);
      else if (/^Gear_[A-Za-z]+$/.test(name)) ship.gear.push(child);
      else if (name === "Scanner") ship.scanner = child;
      else if (name.startsWith("Glow_Nav")) ship.nav.push(child);
      else if (name.startsWith("Glow_Main")) ship.mains.push(child);
      else if (name.startsWith("Glow_Vtol")) ship.vtols.push(child);
      else if (name.startsWith("Glow_")) ship.glows.push(child);
      if (child.material && name.startsWith("Glow_")) child.material = child.material.clone(); // 밝기를 따로 조절
      if (child.geometry) ship.disposables.push(child.geometry);
      if (child.material) ship.disposables.push(child.material);
    });
    // 불꽃: Exhaust_* 점에서 뒤(주 엔진) 또는 아래(수직)로 뻗는 원뿔
    const exhausts = [];
    root.traverse((child) => { if (/^Exhaust_(Main|Vtol)/.test(child.name)) exhausts.push(child); });
    for (const point of exhausts) {
      const vtol = point.name.includes("Vtol");
      const radius = vtol ? 0.55 : 0.42;
      const plume = new Group();
      plume.userData.vtol = vtol;
      // 바깥 겉불꽃(길고 옅다)과 안쪽 속불꽃(짧고 뜨겁다) 두 겹
      const seed = Math.random() * 10;
      const outerGeometry = plumeGeometry(0.35);
      const innerGeometry = plumeGeometry(0.15);
      const outer = new Mesh(outerGeometry, vtol ? plumeMaterial(0xffe2b0, 0xff8a3a, 0x8a2a10, seed) : plumeMaterial(0xe8f6ff, 0x5fb8ff, 0x1a3cff, seed));
      const inner = new Mesh(innerGeometry, vtol ? plumeMaterial(0xffffff, 0xffd27a, 0xff7a2a, seed + 3) : plumeMaterial(0xffffff, 0xcfeeff, 0x6fa8ff, seed + 3));
      inner.scale.set(0.55, 0.45, 0.55);
      outer.renderOrder = inner.renderOrder = 2;
      plume.add(outer, inner);
      plume.userData.layers = [outer, inner];
      plume.userData.radius = radius;
      // 주 엔진은 +z(뒤)로, 수직은 -y(아래)로
      if (!vtol) plume.rotation.x = -Math.PI / 2;
      point.add(plume);
      ship.plumes.push(plume);
      ship.disposables.push(outerGeometry, innerGeometry, outer.material, inner.material);
    }
    configureShipLayers(root);
    root.position.copy(ship.eye).multiplyScalar(-1);
    const chase = CHASE[id] ?? CHASE.sparrow;
    ship.chase = new Vector3(...chase.offset);
    ship.chaseTarget = new Vector3(...chase.target);
    ship.fromGlb = fromGlb;
    return ship;
  }

  function show(ship) {
    if (current?.root) pivot.remove(current.root);
    current = ship;
    pivot.add(ship.root);
    if (cockpit) mountShipCockpit(pivot, cockpit.rig, ship.id);
  }

  function setShip(id) {
    if (current?.id === id && current.fromGlb) return;
    if (cache.has(id)) { show(cache.get(id)); return; }
    // 불러오는 동안은 원시 도형 모델로 대신한다
    const temporary = prepare(id, buildShipModel(id), false);
    show(temporary);
    if (loading === id) return;
    loading = id;
    new GLTFLoader().load(assetUrl(MODEL(id)), (gltf) => {
      loading = "";
      if (disposed) return;
      const ship = prepare(id, gltf.scene, true);
      cache.set(id, ship);
      temporary.root.userData.dispose?.();
      if (current === temporary) show(ship);
    }, undefined, () => { loading = ""; });
  }

  let disposed = false;
  return {
    setShip,
    get camera() { return camera; },
    get eyeHeight() { return current?.eye.y ?? 6; },
    get chase() { return current?.chase; },
    get chaseTarget() { return current?.chaseTarget; },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },
    // pose: 카메라 자세(쿼터니언), offset: 눈 기준 카메라 위치(m, 세계 축). flags는 애니메이션용 상태
    render(renderer, attitude, cameraQuaternion, offset, flags, dt) {
      if (!current) return;
      if (flags.cabin) pivot.quaternion.identity();
      else pivot.quaternion.copy(attitude);
      camera.layers.set(flags.cabin ? CABIN_VIEW : FLIGHT_VIEW);
      camera.quaternion.copy(cameraQuaternion);
      camera.position.copy(offset);
      sun.position.copy(flags.sunDirection).multiplyScalar(50);
      // 착륙 다리: 착륙 준비·착륙 중이면 펼치고, 아니면 접는다
      gearOut += ((flags.gear ? 1 : 0) - gearOut) * Math.min(1, dt * 3);
      for (const gear of current.gear) { gear.scale.y = Math.max(0.04, gearOut); gear.visible = gearOut > 0.05; }
      const thrust = Math.max(0, flags.thrust);
      const mainPower = Math.min(1.6, 0.15 + thrust * 0.7 + (flags.boost ? 0.8 : 0));
      const vtolPower = flags.vtol ? 1 : 0;
      const glowLevel = (glow, level) => { if ("emissiveIntensity" in glow.material) glow.material.emissiveIntensity = level; };
      for (const glow of current.mains) glowLevel(glow, 0.3 + mainPower);
      for (const glow of current.vtols) glowLevel(glow, 0.2 + vtolPower * 1.5);
      const flicker = 0.9 + Math.sin(flags.time * 47) * 0.06 + Math.sin(flags.time * 31) * 0.04;
      for (const plume of current.plumes) {
        const power = plume.userData.vtol ? vtolPower : mainPower;
        plume.visible = power > 0.05;
        const length = (plume.userData.vtol ? 2.4 : 1.2 + mainPower * 3.2) * flicker;
        const width = plume.userData.radius * (0.75 + power * 0.25);
        plume.scale.set(width, length, width);
        for (const layer of plume.userData.layers) {
          const u = layer.material.uniforms;
          u.uPower.value = power;
          u.uTime.value = flags.time;
          u.uShock.value = !plume.userData.vtol && flags.boost ? 1 : 0;
          u.uOpacity.value = Math.min(1.1, power * 0.9);
        }
      }
      const blink = (flags.time % 1.4) < 0.12;
      for (const nav of current.nav) nav.visible = blink || flags.time % 1.4 > 0.7 && (flags.time % 1.4) < 0.76;
      if (current.scanner) current.scanner.rotation.y += dt * (flags.scanning ? 6 : 0.6);
      for (const glow of current.glows) glowLevel(glow, 0.6 + flags.warp * 2);
      renderer.clearDepth();
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      for (const ship of new Set([...cache.values(), current].filter(Boolean))) {
        ship.root.userData.dispose?.();
        ship.disposables.forEach((item) => item.dispose?.());
      }
    },
  };
}
