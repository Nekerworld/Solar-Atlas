import { SHUTTLE_BAY_OPEN } from "./shuttleVisuals";
import { Box3, Group, Vector3 } from "three";
import { jdOf } from "../../utils/missionClock";
import { loadChronicleModel } from "./modelAssets";
import { DESCENT_KITS, ENTRY_CAPSULES, poseDescentKit, poseEntryCapsule, rigDescentKit, rigEntryCapsule } from "./descentKits";
import { AIRBAG_TIMES, CRANE_TIMES, poseAirbagEntry, poseSkycrane, rigAirbagEntry, rigSkycrane, unfoldEntryParts } from "./edlVisuals";

const SKYCRANE = new Set(["curiosity_edl", "perseverance_edl"]);
// 에어백 착륙 장비: 두 번째 값은 뒷덮개·방열판을 가져올 기존 모형(가로로 4 m 옮겨 전시돼 있다)
const AIRBAG_KITS = { mer_edl: null, pathfinder_edl: "mars_pathfinder_sojourner" };

async function loadAirbagEntry(key) {
  const [kit, craft] = await Promise.all([key, AIRBAG_KITS[key]].map(name => name && loadChronicleModel(name)));
  if (!craft) return rigAirbagEntry(kit);
  const model = new Group();
  model.add(kit, craft);
  unfoldEntryParts(model);
  const parts = ["backshell", "heatshield"].map(name => craft.getObjectByName(name));
  for (const part of [...parts, kit.getObjectByName("chute"), kit.getObjectByName("bridle")]) {
    model.attach(part);
    part.position.x -= 4;
  }
  craft.removeFromParent();
  return rigAirbagEntry(model);
}

async function loadDescentKit(key) {
  const kit = DESCENT_KITS[key];
  const [base, craft, chute] = await Promise.all([kit.base, kit.craft, kit.chute?.[0]].map(name => name && loadChronicleModel(name)));
  if (kit.craft === "tianwen_1_surface") {
    craft.getObjectByName("zhurong_disembarked").position.set(0, 1.02, 0);
    craft.getObjectByName("rover_ramps").visible = false;
  }
  return rigDescentKit(kit, base, craft, chute);
}

// 가늘고 긴 안테나까지 크기에 넣으면 본체가 화면에서 작아진다
const WHIPS = {
  cassini_huygens: /^rpws_antenna_/,
  ulysses: /^(wire_boom_\d|axial_boom)$/,
  juventas: /^radar_\d$/,
  parker_solar_probe: /^(fields_antenna_\d|magnetometer_boom)$/,
};

export function modelSize(model, whips) {
  const box = new Box3();
  model.updateWorldMatrix(true, true);
  const grow = node => {
    if (whips?.test(node.name)) return;
    if (node.isMesh) box.union(new Box3().setFromBufferAttribute(node.geometry.attributes.position).applyMatrix4(node.matrixWorld));
    node.children.forEach(grow);
  };
  if (whips) grow(model); else box.setFromObject(model);
  return Math.max(0.05, box.getSize(new Vector3()).length() / 2); // 큐브위성과 소형 로봇은 1 m보다 작다
}

export async function withChapterModels(basePromise, chapters) {
  const base = await basePromise;
  const keys = [...new Set(Object.values(chapters))];
  if (!keys.length) return base;
  const group = new Group();
  group.name = "chronicle-chapter-visuals";
  group.add(base);
  group.userData = { size: base.userData.size, chapters };
  await Promise.all(keys.map(async key => {
    try {
      const [asset, node] = key.split("#");
      const model = asset === "ulysses-stack" ? await loadUlyssesStack()
        : Object.hasOwn(AIRBAG_KITS, asset) ? await loadAirbagEntry(asset)
          : Object.hasOwn(DESCENT_KITS, asset) ? await loadDescentKit(asset)
            : Object.hasOwn(ENTRY_CAPSULES, asset) ? rigEntryCapsule(ENTRY_CAPSULES[asset], await loadChronicleModel(ENTRY_CAPSULES[asset].base)) : await loadChronicleModel(asset);
      const variant = node ? model.getObjectByName(node) : model;
      if (!variant) throw new Error(`Node ${node} missing from ${asset}`);
      if (node) {
        variant.removeFromParent();
        if (key === "bepicolombo#mpo") {
          const antenna = model.getObjectByName("mpo_hga");
          antenna.position.sub(variant.position);
          variant.add(antenna);
        }
        variant.position.set(0, 0, 0);
        variant.name = `chronicle-model:${node}`;
        variant.updateMatrixWorld(true);
      }
      variant.userData.modelKey = key;
      variant.userData.size = modelSize(variant, WHIPS[key]);
      if (SKYCRANE.has(key)) {
        rigSkycrane(variant);
        if (variant.getObjectByName("ingenuity")) variant.getObjectByName("ingenuity").visible = false;
      }
      variant.visible = false;
      group.add(variant);
    } catch (error) {
      console.warn("Chronicle chapter model unavailable", key, error);
    }
  }));
  return group;
}

export function selectChapterModel(holder, chapter, jd) {
  const group = holder.getObjectByName("chronicle-chapter-visuals");
  if (!group) return null;
  const key = group.userData.chapters[chapter];
  const chosen = group.children.find(child => child.userData.modelKey === key) ?? group.children[0];
  for (const child of group.children) child.visible = child === chosen;
  const landingAge = (jd - (holder.userData.landingJd ?? jd)) * 86400;
  const airbags = Object.hasOwn(AIRBAG_KITS, chosen.userData.modelKey ?? "");
  const crane = SKYCRANE.has(chosen.userData.modelKey);
  const descent = DESCENT_KITS[chosen.userData.modelKey];
  const capsule = ENTRY_CAPSULES[chosen.userData.modelKey];
  if (descent) poseDescentKit(descent, chosen, landingAge);
  if (capsule) poseEntryCapsule(capsule, chosen, landingAge);
  holder.userData.uprightFrom = descent ? descent.times.chute : capsule ? capsule.upright : airbags ? AIRBAG_TIMES.chute : crane ? CRANE_TIMES.chute : null;
  holder.userData.entryScene = airbags || !!descent || !!capsule || (crane && chapter === "edl");
  if (airbags) poseAirbagEntry(chosen, landingAge);
  if (crane) {
    const helicopter = chapter === "drop" || chapter === "flight";
    poseSkycrane(chosen, chapter === "edl" ? landingAge : 1e6);
    const rover = chosen.getObjectByName("rover_assembly");
    if (rover && helicopter) rover.visible = false; // 방열판을 버리기 전에는 poseSkycrane이 숨긴다
    const drone = chosen.getObjectByName("ingenuity");
    if (drone) {
      drone.visible = helicopter;
      if (helicopter) drone.position.set(0, 0, 0);
    }
    if (chapter !== "edl") chosen.userData.size = helicopter ? 0.9 : 2.4;
  }
  if (chosen.userData.modelKey === "tianwen_1_surface") {
    const onDeck = chapter === "touchdown";
    chosen.getObjectByName("zhurong_disembarked").position.set(onDeck ? 0 : 1.13, onDeck ? 1.02 : 0, onDeck ? 0 : 4.08);
    chosen.getObjectByName("rover_ramps").visible = !onDeck;
  }
  if (chosen.userData.modelKey === "bepicolombo" && ["mtm-release", "mercury-arrival"].includes(chapter)) {
    const transfer = chosen.getObjectByName("mtm");
    if (transfer) transfer.visible = false;
  }
  if (chosen.userData.modelKey === "mio_mercury_orbiter") {
    chosen.getObjectByName("science_booms").visible = chapter === "mio-science";
    chosen.userData.size = chapter === "mio-science" ? 5 : 1.4;
    chosen.rotation.y = ((jd - Math.floor(jd)) * 86400 % 4) * Math.PI / 2;
  }
  if (chosen.userData.modelKey === "ulysses-stack") {
    const deploy = chapter === "bay-release";
    const orbiter = chosen.getObjectByName("orbiter");
    const stack = chosen.getObjectByName("ulysses-escape-stack");
    orbiter.visible = deploy;
    const elapsed = Math.max(0, (jd - jdOf("1990-10-06 17:48")) * 86400);
    stack.position.z = deploy ? Math.min(28, elapsed * 0.22) : 0;
    chosen.userData.size = deploy ? 12 : 4.6;
    chosen.getObjectByName("ius_stage_1").visible = ["bay-release", "ius-1"].includes(chapter);
    chosen.getObjectByName("ius_stage_2").visible = chapter !== "pam-s";
  }
  if (chosen.userData.modelKey === "hiia_f17_companions" && chapter === "f17-jpod") {
    const seconds = Math.max(0, (jd - jdOf("2010-05-20 22:10:31")) * 86400);
    for (const [index, name] of ["negai", "waseda_sat2", "ksat"].entries()) {
      const craft = chosen.getObjectByName(name);
      if (!craft) continue;
      craft.userData.stowed ??= craft.position.clone();
      craft.position.copy(craft.userData.stowed);
      craft.position.x -= Math.min(1.4, seconds * 0.045) * (0.65 + index * 0.25);
    }
  }
  if (chapter === "secondary-deploy") updateOrionSecondary(chosen, jd);
  return chosen;
}

async function loadUlyssesStack() {
  const [shuttle, payload] = await Promise.all(
    ["hangar-discovery_sts41", "ulysses_stowed"].map(loadChronicleModel),
  );
  const stages = shuttle.getObjectByName("STS41_IUS_and_PAMS_stowed");
  const orbiter = shuttle.getObjectByName("orbiter");
  orbiter.removeFromParent();
  orbiter.position.copy(stages.position).negate();
  orbiter.getObjectByName("bay_door_L").rotation.y = -SHUTTLE_BAY_OPEN;
  orbiter.getObjectByName("bay_door_R").rotation.y = SHUTTLE_BAY_OPEN;
  stages.removeFromParent();
  stages.position.set(0, 0, 0);
  stages.quaternion.identity();
  stages.updateMatrixWorld(true);
  const motorBox = new Box3().setFromObject(stages);
  const payloadBox = new Box3().setFromObject(payload);
  payload.position.y += motorBox.max.y - payloadBox.min.y;
  const stack = new Group();
  stack.name = "ulysses-escape-stack";
  stack.add(stages, payload);
  const group = new Group();
  group.add(orbiter, stack);
  return group;
}

function updateOrionSecondary(model, jd) {
  const first = model.userData.modelKey === "artemis_1_secondary";
  const epoch = jdOf(first ? "2022-11-16 06:47" : "2026-04-01 22:35");
  const releases = first
    ? { omotenashi: 220, lunar_icecube: 220, equuleus: 220, biosentinel: 220, argomoon: 220,
        nea_scout: 310, lunah_map: 333, lunir: 363, team_miles: 423, cusp: 483 }
    : { atenea: 304, k_rad_cube: 305, space_weather_cubesat_1: 306, tacheles: 307 };
  for (const [name, minute] of Object.entries(releases)) {
    const actual = model.getObjectByName(name + "_flight");
    if (!actual) continue;
    const seconds = (jd - epoch) * 86400 - minute * 60;
    actual.position.z = 0.215 + Math.min(3, Math.max(0, seconds) * 0.35);
    actual.visible = seconds >= 0;
  }
}

export async function loadBakedProbe(key) {
  const model = await loadChronicleModel(key);
  if (key === "osiris_rex_stowed") {
    // 비행 중: 팔은 접은 채 전지판을 펴고, 고이득 안테나 덮개는 없다
    for (const name of ["array_0", "array_1", "array_0_roll", "array_1_roll"]) model.getObjectByName(name).quaternion.identity();
    model.getObjectByName("hga_cover").visible = false;
  }
  model.userData.size = modelSize(model, WHIPS[key]);
  return model;
}

export async function loadHerschelPlanck() {
  const [sylda, herschel, planck] = await Promise.all(
    ["herschel_planck_sylda", "herschel", "planck"].map(loadChronicleModel),
  );
  const upper = sylda.getObjectByName("upper_payload").getWorldPosition(new Vector3());
  const lower = sylda.getObjectByName("lower_payload").getWorldPosition(new Vector3());
  const stack = new Group();
  stack.name = "chronicle-model:herschel_planck";
  herschel.position.copy(upper);
  planck.position.copy(lower);
  stack.add(sylda, herschel, planck);
  stack.userData.assembly = { herschel, planck, sylda, upper, lower };
  return stack;
}

const WENTIAN_FORWARD_DOCK = jdOf("2022-07-24 19:13");
const MENGTIAN_FORWARD_DOCK = jdOf("2022-10-31 20:27");
const WENTIAN_SIDE_DOCK = jdOf("2022-09-30 04:44");
const MENGTIAN_SIDE_DOCK = jdOf("2022-11-03 01:32");

export async function loadTiangongAssembly() {
  const [tianhe, wentian, mengtian, complete] = await Promise.all([
    loadChronicleModel("tianhe"),
    loadChronicleModel("wentian"),
    loadChronicleModel("mengtian"),
    loadChronicleModel("tiangong_complete").catch(error => {
      console.warn("Chronicle Tiangong complete model unavailable", error);
      return null;
    }),
  ]);
  const root = new Group();
  root.name = "chronicle-tiangong-assembly";
  const forwardPort = tianhe.getObjectByName("port_forward").getWorldPosition(new Vector3());
  const sidePort = tianhe.getObjectByName("port_starboard").getWorldPosition(new Vector3());
  mengtian.position.copy(forwardPort);
  root.add(tianhe, wentian, mengtian);
  if (complete) {
    const bounds = new Box3().setFromObject(complete);
    const size = bounds.getSize(new Vector3());
    const span = Math.max(size.x, size.y, size.z);
    complete.scale.multiplyScalar(55 / span);
    complete.position.copy(bounds.getCenter(new Vector3())).multiplyScalar(-55 / span);
    complete.position.y += 8;
    root.add(complete);
  }
  root.userData.modules = { tianhe, wentian, mengtian, complete, forwardPort, sidePort };
  return root;
}

export function updateTiangongAssembly(root, jd, free) {
  const { tianhe, wentian, mengtian, complete, forwardPort, sidePort } = root.userData.modules;
  const assembled = !!complete && jd >= MENGTIAN_SIDE_DOCK;
  tianhe.visible = !assembled;
  for (const key of ["array_0", "array_1"]) tianhe.getObjectByName(key).visible = free;
  wentian.visible = !assembled && jd >= WENTIAN_FORWARD_DOCK;
  if (wentian.visible) {
    const transposed = jd >= WENTIAN_SIDE_DOCK;
    wentian.position.copy(transposed ? sidePort : forwardPort);
    wentian.rotation.z = transposed ? -Math.PI / 2 : 0;
  }
  // 멍톈은 앞쪽 포트에 먼저 붙었다가 사흘 뒤 옆 포트로 옮겨 갔다
  mengtian.visible = !assembled && jd >= MENGTIAN_FORWARD_DOCK;
  if (complete) complete.visible = assembled;
}

export async function loadMirAssembly() {
  const parts = [
    ["mir_core", [0, -7, 0], [0, 1, 0], "1960-01-01"],
    ["kvant", [0, -7, 0], [0, -1, 0], "1987-04-12"],
    ["kvant2", [0, 5.68, -1.25], [0, 0, -1], "1989-12-06"],
    ["kristall", [1.22, 5.68, 0], [1, 0, 0], "1990-06-10"],
    ["spektr", [-1.22, 5.68, 0], [-1, 0, 0], "1995-06-01"],
    ["docking_module", [13.12, 5.68, 0], [1, 0, 0], "1995-11-15"],
    ["priroda", [0, 5.68, 1.25], [0, 0, 1], "1996-04-26"],
    ["spektr_damaged", [-1.22, 5.68, 0], [-1, 0, 0], "1997-06-25"],
  ];
  const root = new Group();
  root.name = "chronicle-mir-assembly";
  await Promise.all(parts.map(async ([key, position, direction, installed]) => {
    const child = await loadChronicleModel(key);
    child.position.fromArray(position);
    child.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...direction));
    child.userData = { key, installed };
    root.add(child);
  }));
  return root;
}

export function updateMirAssembly(root, date) {
  for (const part of root.children) {
    part.visible = part.userData.installed <= date &&
      (part.userData.key !== "spektr" || date < "1997-06-25");
  }
}
