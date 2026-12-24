// 낙하산·역추진 착륙 장비: 진입 껍질 → 낙하산 → 껍질 분리 → 착륙선 분리(역추진) → 착지.
// 착륙까지 남은 시간(초)만으로 자세를 정한다. 시각은 각 임무 기록의 순서에 맞춘 근사값이다
import * as THREE from "three";
import { MARS_HEAT, addEntryHeat, boundsOf, heatCurve, poseEntryHeat, unfoldEntryParts } from "./edlVisuals";

const { smoothstep, lerp } = THREE.MathUtils;
const MARS_GLOW = MARS_HEAT;
// upper: 분리 뒤 위로 떠나는 부품, bottom: 아래로 떨어지는 껍질, stowed: 껍질 안에 접힌 착륙선, hide: 이 장면에 없는 부품
const POWERED = { upper: ["backshell", "chute", "bridle"], bottom: "heatshield", stowed: ["lander_stowed"], hide: ["cruise_stage", "bioshield_cap", "bioshield_base"] };
const VENERA = {
  upper: ["chute"], bottom: "shell_bottom", top: "shell_top", hide: ["lander"],
  // 불꽃은 1분 안에 끝난다. 고도 65 km에서 껍질을 열고 48 km에서 낙하산을 버린 뒤, 짙은 공기 속을 그냥 떨어진다
  palette: "venus", times: { glow: [-2094, -2077, -2046], shield: -2026, chute: -2020, release: -1306 },
};

export const DESCENT_KITS = {
  viking_edl: { ...POWERED, base: "viking_edl", craft: "viking_lander", times: { glow: MARS_GLOW, chute: -112, shield: -105, release: -57 }, flames: { count: 3, radius: 1.05, y: 0.3, length: 1.6, width: 0.2 } },
  phoenix_edl: { ...POWERED, base: "phoenix_edl", craft: "phoenix", times: { glow: MARS_GLOW, chute: -175, shield: -160, release: -40 }, flames: { count: 4, radius: 0.62, y: 0.5, length: 1.3, width: 0.16 }, fold: ["array_0", "array_1"] },
  insight_edl: { ...POWERED, base: "insight_edl", craft: "insight", times: { glow: MARS_GLOW, chute: -165, shield: -150, release: -45 }, flames: { count: 4, radius: 0.62, y: 0.5, length: 1.3, width: 0.16 }, fold: ["array_0", "array_1"] },
  tianwen_1_edl: { base: "tianwen_1_entry", chute: ["tianwen_1_chute", 1.9201], craft: "tianwen_1_surface", upper: ["backshell", "chute"], bottom: "heatshield", hide: [], craftFrom: -85, times: { glow: MARS_GLOW, chute: -190, shield: -165, release: -85 }, flames: { count: 1, radius: 0, y: 0.35, length: 2.4, width: 0.34 } },
  venera_9_descent: { ...VENERA, base: "venera_9_descent", craft: "venera_9_lander" },
  venera_13_descent: { ...VENERA, base: "venera_13_descent", craft: "venera_13" },
  // 베가의 착륙선은 베네라와 같은 공 모양 껍질에 들어 있었다
  vega_1_descent: { ...VENERA, base: "venera_13_descent", craft: "vega_1_lander" },
  // 마르스 3호: 낙하산에 매달린 역추진 로켓이 착지 직전에 켜지고, 낙하산을 끌고 떠난 뒤 꽃잎이 열린다
  mars_3_descent: { base: "mars_3_descent", craft: "mars_3_lander", upper: ["retrorocket", "chute", "shell_top"], bottom: "shell_bottom", stowed: ["lander"], hide: [], craftFrom: 62, petals: [20, 60],
    times: { glow: MARS_GLOW, chute: -150, shield: -120, release: -1 }, flames: { count: 3, radius: 0.34, y: 1.2, length: 1.5, width: 0.1, from: -4, on: "retrorocket" } },
};

/** 착륙 기준 t초의 상태값. 길이는 m, 각은 라디안 */
export function descentPose(kit, t) {
  const T = kit.times;
  const falling = Math.max(0, t - T.shield);
  const freed = Math.max(0, t - T.release);
  const craftFrom = kit.craftFrom ?? (kit.stowed ? T.release : -Infinity);
  return {
    glow: heatCurve(T.glow)(t),
    chute: t < T.chute ? 0 : 0.12 + 0.88 * smoothstep(t, T.chute, T.chute + 2.5),
    bottom: { visible: falling < 9, drop: 6 * falling + 0.6 * falling ** 2, tumble: falling * 0.4 },
    top: { visible: falling < 5, rise: 9 * falling + 2 * falling ** 2, drift: 4 * falling },
    upper: { visible: freed < 9, rise: freed * 14 + freed ** 2 * 1.5, drift: freed * 3 },
    craft: t >= craftFrom,
    stowed: t < craftFrom,
    lift: 1 - smoothstep(t, T.release, T.release + 6),
    burning: !!kit.flames && t >= (kit.flames.from ?? T.release) && t < (kit.flames.on ? T.release + 1.5 : 0),
    unfold: 0.04 + 0.96 * smoothstep(t, 60, 110),
    petals: kit.petals ? smoothstep(t, ...kit.petals) : 0,
    wide: smoothstep(t, T.chute, T.chute + 4) * (1 - smoothstep(t, T.release, T.release + 5)),
    landed: smoothstep(t, T.release, T.release + 5),
  };
}

function flameRing({ count, radius, y, length, width }) {
  const ring = new THREE.Group();
  ring.name = "descent_flames";
  const material = new THREE.MeshBasicMaterial({ color: "#ffd9a6", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const geometry = new THREE.ConeGeometry(width, length, 14, 1, true);
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) * Math.PI * 2 / count;
    const flame = new THREE.Mesh(geometry, material);
    flame.position.set(Math.cos(a) * radius, y - length / 2, Math.sin(a) * radius);
    flame.rotation.x = Math.PI;
    ring.add(flame);
  }
  return ring;
}

export function rigDescentKit(kit, base, craft, chute) {
  const root = new THREE.Group();
  root.name = "descent_kit";
  const gear = new THREE.Group();
  gear.add(base);
  if (chute) {
    chute.position.y = kit.chute[1];
    gear.add(chute);
  }
  unfoldEntryParts(gear);
  root.add(gear);
  const pick = name => gear.getObjectByName(name);
  for (const name of kit.hide) if (pick(name)) pick(name).visible = false;
  const chuteTop = boundsOf(pick("chute")).max.y;
  const bottom = boundsOf(pick(kit.bottom));
  const upper = new THREE.Group();
  upper.name = "descent_upper";
  gear.add(upper);
  for (const name of kit.upper) if (pick(name)) upper.attach(pick(name));
  addEntryHeat(gear, [kit.bottom, kit.top, ...kit.upper.filter(name => /shell/.test(name))].filter(Boolean), kit.palette ?? "mars");

  const holder = new THREE.Group();
  holder.name = "descent_craft";
  holder.add(craft);
  root.add(holder);
  const craftBox = boundsOf(craft);
  craft.position.y -= craftBox.min.y;
  const lift = kit.stowed && kit.craftFrom === undefined ? Math.max(0, boundsOf(pick(kit.stowed[0])).min.y - 0.3) : 0;
  if (kit.flames) (kit.flames.on ? upper : holder).add(flameRing(kit.flames));
  const at = name => pick(name).position.toArray();
  root.userData.descent = {
    lift, bottom: at(kit.bottom), top: kit.top && at(kit.top),
    entrySize: Math.max(1.6, (bottom.max.x - bottom.min.x) * 0.75), chuteSize: chuteTop * 0.58,
    craftSize: craftBox.getSize(new THREE.Vector3()).length() * 0.62,
  };
  poseDescentKit(kit, root, -1e5);
  return root;
}

const UP = new THREE.Vector3(0, 1, 0);
const radial = new THREE.Vector3();

export function poseDescentKit(kit, root, t) {
  const pose = descentPose(kit, t);
  const rest = root.userData.descent;
  const node = name => root.getObjectByName(name);
  const upper = node("descent_upper");
  upper.visible = pose.upper.visible;
  upper.position.set(pose.upper.drift, pose.upper.rise, 0);
  const chute = node("chute");
  chute.visible = pose.chute > 0;
  chute.scale.setScalar(Math.max(0.01, pose.chute));
  if (node("bridle")) node("bridle").visible = pose.chute > 0;
  const bottom = node(kit.bottom);
  bottom.visible = pose.bottom.visible;
  bottom.position.fromArray(rest.bottom);
  bottom.position.y -= pose.bottom.drop;
  bottom.rotation.x = pose.bottom.tumble;
  if (kit.top) {
    const top = node(kit.top);
    top.visible = pose.top.visible;
    top.position.fromArray(rest.top);
    top.position.x += pose.top.drift;
    top.position.y += pose.top.rise;
    top.rotation.z = -pose.top.drift * 0.08;
  }
  for (const name of kit.stowed ?? []) node(name).visible = pose.stowed;
  if (kit.petals) for (let i = 0; i < 4; i++) {
    const petal = node(`petal_${i}`);
    radial.copy(petal.position).setY(0).normalize();
    petal.quaternion.setFromAxisAngle(radial.crossVectors(UP, radial), pose.petals * 100 * Math.PI / 180);
  }
  const holder = node("descent_craft");
  holder.visible = pose.craft;
  holder.position.y = rest.lift * pose.lift;
  for (const name of kit.fold ?? []) holder.getObjectByName(name)?.scale.set(pose.unfold, 1, pose.unfold);
  const flames = node("descent_flames");
  if (flames) flames.visible = pose.burning;
  poseEntryHeat(root, heatCurve(kit.times.glow), t);
  root.userData.size = lerp(lerp(rest.entrySize, rest.craftSize, pose.landed), rest.chuteSize, pose.wide);
}

// 낙하산을 펴기 전까지만 보여 주는 진입 캡슐: 큰 모형에서 캡슐만 꺼내 진입열을 두른다
export const ENTRY_CAPSULES = {
  venera_7_capsule: { base: "venera_7", node: "entry_capsule", palette: "venus", glow: VENERA.times.glow, upright: -2020 },
  huygens_capsule: { base: "cassini_huygens", node: "huygens", palette: "titan", glow: [-215, -172, -138], upright: -96 },
  galileo_capsule: { base: "galileo_entry", palette: "jupiter", glow: [-226, -186, -158], upright: -68 },
};
export function rigEntryCapsule(spec, base) {
  const part = spec.node ? base.getObjectByName(spec.node) : base;
  part.removeFromParent();
  part.position.set(0, 0, 0);
  part.quaternion.identity();
  const root = new THREE.Group();
  root.name = "entry_capsule_rig";
  root.add(part);
  const box = boundsOf(part);
  part.position.sub(box.getCenter(new THREE.Vector3()));
  addEntryHeat(root, null, spec.palette);
  root.userData.capsuleSize = box.getSize(new THREE.Vector3()).length() * 0.6;
  return root;
}
export function poseEntryCapsule(spec, root, t) {
  poseEntryHeat(root, heatCurve(spec.glow), t);
  root.userData.size = root.userData.capsuleSize;
}
