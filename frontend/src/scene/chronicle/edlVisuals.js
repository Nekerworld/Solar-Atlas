// 화성 착륙 장비 연출: 착륙까지 남은 시간(초)만으로 자세를 정해 되감기·건너뛰기를 해도 같은 장면이 나온다.
// 에어백 방식(MER·패스파인더): 진입체 → 낙하산 → 방열판 분리 → 굴레로 착륙선 내림 → 에어백 → 줄 끊기 → 튕김 → 바람 빼기
import * as THREE from "three";
import { createEntryHeat, setEntryHeat } from "./entryHeat";

export const AIRBAG_TIMES = { glowIn: -396, glowPeak: -335, glowOut: -232, chute: -120, shield: -100, lower: -88, lowered: -78, inflate: -8, rockets: -6, cut: -3, deflate: 600, flat: 660 };
const BRIDLE = 20; // m
const MARS_G = 3.71;
const { smoothstep } = THREE.MathUtils;
export const MARS_HEAT = [AIRBAG_TIMES.glowIn, AIRBAG_TIMES.glowPeak, AIRBAG_TIMES.glowOut];

// 첫 튕김 14 m에서 시작해 잦아든다: [시작 초, 지속 초, 높이 m]
const BOUNCES = [];
{
  let at = 0;
  for (let height = 14; height > 0.12; height *= 0.7) {
    const span = 2 * Math.sqrt(2 * height / MARS_G);
    BOUNCES.push([at, span, height]);
    at += span;
  }
}
export const BOUNCE_END = BOUNCES.at(-1)[0] + BOUNCES.at(-1)[1];

export function bounceHeight(t) {
  const hop = BOUNCES.find(([at, span]) => t >= at && t < at + span);
  if (!hop) return 0;
  const x = (t - hop[0]) / hop[1];
  return 4 * hop[2] * x * (1 - x);
}

const MARS_GLOW = t => smoothstep(t, MARS_HEAT[0], MARS_HEAT[1]) * (1 - smoothstep(t, MARS_HEAT[1], MARS_HEAT[2]));

/** 착륙 기준 t초의 상태값. 길이는 m, 각은 라디안 */
export function airbagPose(t) {
  const T = AIRBAG_TIMES;
  const lowered = smoothstep(t, T.lower, T.lowered);
  const freed = Math.max(0, t - T.cut);
  const flat = smoothstep(t, T.deflate, T.flat);
  const chute = t < T.chute ? 0 : 0.12 + 0.88 * smoothstep(t, T.chute, T.chute + 2.5);
  const falling = Math.max(0, t - T.shield);
  const roll = Math.min(1, Math.max(0, t) / BOUNCE_END);
  return {
    glow: MARS_GLOW(t),
    chute,
    upper: { visible: freed < 9, rise: lowered * BRIDLE + freed * 26, drift: freed * 5 },
    bridle: freed > 0 ? 0 : lowered,
    rockets: t >= T.rockets && t < T.cut + 0.6,
    shield: { visible: falling < 9, drop: 6 * falling + 0.6 * falling ** 2, tumble: falling * 0.5 },
    lander: t >= T.lower,
    bags: smoothstep(t, T.inflate, T.inflate + 1.2),
    squash: 1 - flat * 0.68,
    hop: bounceHeight(t),
    // 정확히 두 바퀴를 굴러 똑바로 선다
    spin: -4 * Math.PI * (1 - (1 - roll) ** 2),
    settle: smoothstep(t, T.cut, 0),
    size: THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.9, 17, smoothstep(t, T.chute, T.chute + 4)), 3.6 + 10.5 * (1 - roll) ** 2, smoothstep(t, T.cut, T.cut + 5)), // 튕김 높이도 같은 비율로 준다
  };
}

/** 진입 껍질(names)에 진입열을 두른다. 바람은 모형의 아래(-Y)에서 불어온다. names가 없으면 모형 전체 */
export function addEntryHeat(root, names, palette) {
  const parts = names?.map(name => root.getObjectByName(name)).filter(Boolean);
  const accept = parts && (mesh => { for (let node = mesh; node; node = node.parent) if (parts.includes(node)) return true; return false; });
  const heat = createEntryHeat(root, { windward: new THREE.Vector3(0, -1, 0), palette, accept, tail: 2.1, shock: 1.35, glow: 8 });
  heat.name = "edl_heat";
  return heat;
}
/** curve: 초를 넣으면 불꽃 세기(0~1)를 돌려주는 함수. 표면은 불꽃보다 천천히 식고 그을린 자국이 남는다 */
export function poseEntryHeat(root, curve, t) {
  const heat = root.getObjectByName("edl_heat");
  const strength = curve(t);
  const skin = Math.max(strength, curve(t - 12) * 0.8, curve(t - 30) * 0.45);
  let char = 0;
  for (let back = 0; back <= 1; back += 0.25) char = Math.max(char, curve(t - back * 160));
  setEntryHeat(heat, strength, skin * 0.8, char * 0.9);
}
export const heatCurve = ([from, peak, to]) => t => smoothstep(t, from, peak) * (1 - smoothstep(t, peak, to));

function rocketFlames(top) {
  const flames = new THREE.Group();
  flames.name = "edl_rockets";
  const material = new THREE.MeshBasicMaterial({ color: "#ffcf8f", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const geometry = new THREE.ConeGeometry(0.16, 3.2, 14, 1, true);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    const flame = new THREE.Mesh(geometry, material);
    flame.position.set(Math.cos(a) * 0.75, top - 1.7, Math.sin(a) * 0.75);
    flame.rotation.x = Math.PI;
    flames.add(flame);
  }
  flames.visible = false;
  return flames;
}

export const boundsOf = node => new THREE.Box3().setFromObject(node);

/** 접힌 채(크기 0) 저장된 부품을 펴 둔다. 크기 0인 채로 attach하면 회전값이 NaN이 되어 영영 보이지 않는다 */
export function unfoldEntryParts(model) {
  model.traverse(node => { if (!node.scale.x || !node.scale.y || !node.scale.z) node.scale.setScalar(1); });
  model.updateMatrixWorld(true);
  return model;
}

/** 부품을 '위쪽(뒷덮개·낙하산·굴레)'과 '아래쪽(착륙선·에어백)' 묶음으로 다시 엮는다 */
export function rigAirbagEntry(model) {
  const pick = name => model.getObjectByName(name);
  unfoldEntryParts(model);
  const bags = boundsOf(pick("airbags"));
  const shell = boundsOf(pick("backshell"));
  const center = bags.getCenter(new THREE.Vector3());
  const root = new THREE.Group();
  root.name = "edl_airbag";
  const upper = new THREE.Group();
  upper.name = "edl_upper";
  const lower = new THREE.Group();
  lower.name = "edl_lander";
  lower.position.copy(center);
  root.add(upper, lower);
  root.updateMatrixWorld(true);
  for (const name of ["backshell", "chute", "bridle"]) upper.attach(pick(name));
  for (const name of ["lander", "airbags_deflated", "airbags"]) if (pick(name)) lower.attach(pick(name));
  root.attach(pick("heatshield"));
  addEntryHeat(root, ["heatshield", "backshell"], "mars");
  upper.add(rocketFlames(shell.min.y));
  root.userData.edl = { center: center.toArray(), lift: center.y - bags.min.y, shield: root.getObjectByName("heatshield").position.toArray() };
  poseAirbagEntry(root, -600);
  return root;
}

export function poseAirbagEntry(root, t) {
  const pose = airbagPose(t);
  const node = name => root.getObjectByName(name);
  const { center, lift, shield: rest } = root.userData.edl;
  const show = (name, on, scale = 1) => {
    const part = node(name);
    if (!part) return;
    part.visible = on;
    if (on) part.scale.setScalar(scale);
  };
  const upper = node("edl_upper");
  upper.visible = pose.upper.visible;
  upper.position.set(pose.upper.drift, pose.upper.rise, 0);
  show("chute", pose.chute > 0, Math.max(0.01, pose.chute));
  show("bridle", pose.bridle > 0.01);
  if (pose.bridle > 0.01) node("bridle").scale.y = pose.bridle;
  node("edl_rockets").visible = pose.rockets;
  const shield = node("heatshield");
  shield.visible = pose.shield.visible;
  shield.position.fromArray(rest);
  shield.position.y -= pose.shield.drop;
  shield.rotation.set(pose.shield.tumble, 0, pose.shield.tumble * 0.4);
  const lower = node("edl_lander");
  lower.visible = pose.lander;
  lower.position.fromArray(center);
  lower.position.y = THREE.MathUtils.lerp(center[1], lift * pose.squash, pose.settle) + pose.hop;
  lower.rotation.z = pose.spin;
  show("airbags", pose.bags > 0, Math.max(0.02, pose.bags));
  if (pose.bags > 0) node("airbags").scale.y = Math.max(0.02, pose.bags) * pose.squash;
  show("airbags_deflated", pose.bags < 0.6);
  poseEntryHeat(root, MARS_GLOW, t);
  root.userData.size = pose.size;
}

// 스카이크레인 방식(큐리오시티·퍼서비어런스): 진입체 → 낙하산 → 방열판 분리 → 하강단 역추진 → 줄로 내림 → 하강단 이탈
export const CRANE_TIMES = { chute: -140, shield: -118, release: -50, rope: -18, roped: -11, away: 1.2 };
const STOWED = 3; // 하강단이 로버 위에 접혀 있을 때 낮아지는 높이(m)

export function cranePose(t) {
  const T = CRANE_TIMES;
  const falling = Math.max(0, t - T.shield);
  const freed = Math.max(0, t - T.release);
  const away = Math.max(0, t - T.away);
  const roped = smoothstep(t, T.rope, T.roped);
  const phase = (from, to, at, sec) => THREE.MathUtils.lerp(from, to, smoothstep(t, at, at + sec));
  return {
    glow: MARS_GLOW(t),
    chute: t < T.chute ? 0 : 0.12 + 0.88 * smoothstep(t, T.chute, T.chute + 2.5),
    upper: { visible: freed < 9, rise: freed * 14 + freed ** 2 * 1.5, drift: freed * 3 },
    shield: { visible: falling < 9, drop: 6 * falling + 0.6 * falling ** 2, tumble: falling * 0.4 },
    craft: t >= T.shield,
    burning: t >= T.release && away < 9,
    stow: STOWED * (1 - roped),
    stage: { visible: t >= T.shield && away < 9, rise: 9 * away + 5 * away ** 2, drift: 3 * away + 4 * away ** 2 },
    size: t < T.release ? phase(2.9, 9, T.chute, 4) : t < 2 ? phase(9, 4.4, T.release, 5) : phase(4.4, 2.6, 6, 4),
  };
}

export function rigSkycrane(model) {
  const pick = name => model.getObjectByName(name);
  const upper = new THREE.Group();
  upper.name = "edl_upper";
  const canopy = new THREE.Group(); // 원점 = 줄이 모이는 점
  canopy.name = "edl_canopy";
  canopy.position.set(0, 2.5, 0);
  const chute = pick("chute");
  chute.position.y -= 6.21;
  const shell = pick("aeroshell_back");
  shell.position.set(0, 0.9, 0);
  const root = chute.parent;
  canopy.add(chute);
  upper.add(shell, canopy);
  root.add(upper);
  pick("heatshield").position.set(0, 0.13, 0);
  pick("cruise_stage").visible = false;
  addEntryHeat(root, ["heatshield", "aeroshell_back"], "mars");
  const flames = new THREE.Group();
  flames.name = "edl_rockets";
  const material = new THREE.MeshBasicMaterial({ color: "#ffd9a6", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const geometry = new THREE.ConeGeometry(0.2, 2.6, 14, 1, true);
  const stage = pick("descent_stage");
  for (const [x, z] of [[1, -1], [-1, -1], [-1, 1], [1, 1]]) {
    const flame = new THREE.Mesh(geometry, material);
    flame.position.set(x * 1.3, 4.22 - 1.25 - stage.position.y, z * 1.3);
    flame.rotation.set(Math.PI + z * 0.12, 0, x * 0.12);
    flames.add(flame);
  }
  stage.add(flames);
  model.userData.edl = { stage: stage.position.y };
  return model;
}

export function poseSkycrane(root, t) {
  const pose = cranePose(t);
  const node = name => root.getObjectByName(name);
  const upper = node("edl_upper");
  upper.visible = pose.upper.visible;
  upper.position.set(pose.upper.drift, pose.upper.rise, 0);
  const canopy = node("edl_canopy");
  canopy.visible = pose.chute > 0;
  const open = Math.max(0.01, pose.chute);
  canopy.scale.set(open, 1.9 * open, open);
  const shield = node("heatshield");
  shield.visible = pose.shield.visible;
  shield.position.y = 0.13 - pose.shield.drop;
  shield.rotation.x = pose.shield.tumble;
  node("rover_assembly").visible = pose.craft;
  const stage = node("descent_stage");
  stage.visible = pose.stage.visible;
  stage.position.set(pose.stage.drift, root.userData.edl.stage - pose.stow + pose.stage.rise, 0);
  stage.rotation.z = -Math.min(0.5, pose.stage.drift * 0.03);
  node("edl_rockets").visible = pose.burning;
  // 줄: 로버 쪽 끝(0.86 m)을 붙인 채 길이만 바꾼다. 줄을 끊은 뒤에는 하강단과 함께 떠난다
  const bridle = node("bridle");
  const length = (3.92 - pose.stow) / 3.92;
  bridle.visible = pose.stage.visible;
  bridle.scale.y = Math.max(0.05, length);
  bridle.position.set(pose.stage.drift, 0.86 * (1 - length) + pose.stage.rise, 0);
  poseEntryHeat(root, MARS_GLOW, t);
  root.userData.size = pose.size;
}
