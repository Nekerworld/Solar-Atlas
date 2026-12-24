
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { DRACOLoader, GLTFLoader } from "three-stdlib";
import { applyShuttleMarkings } from "./shuttleVisuals";
import { assetUrl } from "../../assetUrl";
import { bakedAssets } from "./bakedMissionAssets";
import { hangarAssets } from "./hangarLauncherAssets";

const directory = "/assets/models/chronicle/";
export const chronicleAssets = {
  ...bakedAssets,
  ...hangarAssets,
  lz1Recovery: "library/falcon/lz1_recovery.glb",
  lz2Recovery: "library/falcon/lz2_recovery.glb",
  ocislyRecovery: "library/falcon/ocisly_recovery.glb",
  jrtiRecovery: "library/falcon/jrti_recovery.glb",
  mechazillaRecovery: "library/starship/mechazilla_recovery.glb",
  superHeavyRecovery: "library/starship/ift5_starship_superheavy_recovery.glb",
  saturn: "launchers/saturn-v.glb",
  discovery: "launchers/shuttle-discovery.glb",
  columbiaSts1: "library/new_missions/columbia_sts1.glb",
  atlantis: "launchers/shuttle-atlantis.glb",
  endeavour: "launchers/shuttle-endeavour.glb",
  challenger: "launchers/shuttle-challenger.glb",
  csm: "spacecraft/apollo-csm.glb",
  lm: "landers/apollo-lm.glb",
  saturnPad: "ground/lc39a-lut.glb",
  shuttlePad: "ground/lc39b-shuttle.glb",
  hubble: "probes/hubble-sts31-stowed.glb",
  ius: "spacecraft/ius-19.glb",
  iss: "stations/iss-assembly.glb",
  skylabSaturn: "launchers/skylab-sa513.glb",
  skylabLoss: "stations/skylab-orbit-loss.glb",
  skylabParasol: "stations/skylab-orbit-parasol.glb",
  skylabDeployed: "stations/skylab-orbit-deployed.glb",
  arianeWebb: "launchers/ariane5-va256.glb",
  webbStowed: "probes/webb-launch-stowed.glb",
  webbDeployed: "probes/webb-orbit-deployed.glb",
  lvm3m4: "launchers/lvm3-m4.glb",
  atlas411: "launchers/atlas-v-411.glb",
  atlas541: "launchers/atlas-v-541.glb",
  atlas551: "launchers/atlas-v-551.glb",
  titanVoyager: "launchers/titan-iiie-voyager.glb",
  voyagerStowed: "probes/voyager-launch-stowed.glb",
  marsCruise: "probes/msl-mars2020-cruise.glb",
  apolloCmRecovery: "spacecraft/apollo-cm-recovery.glb",
  capsuleChutes: "library/recovery/capsule_parachutes.glb",
  soyuzChutes: "library/recovery/capsule_parachutes_2.glb",
  saturn_ib_skylab: "launchers/saturn-ib-skylab.glb",
  atlas_agena_gatv: "library/early_missions/atlas_slv3_agena_gatv.glb",
  mengtian: "library/payloads/mengtian.glb",
  soyuz_tm: "library/iss_additional/soyuz_tm.glb",
  soyuz_7k_oks: "library/payloads/soyuz_7k_oks.glb",
  progress_m: "library/iss_additional/progress_m.glb",
  lc39b_saturn_ib: "ground/lc39b-saturn-ib.glb",
  baikonur_proton: "ground/baikonur_proton.glb",
  cape_lc5: "ground/cape_lc5.glb",
  cape_lc12: "ground/cape_lc12.glb",
  cape_lc26: "ground/cape_lc26.glb",
  cape_lc36: "ground/cape_lc36.glb",
  cape_lc41_titan: "ground/cape_lc41_titan.glb",
  cape_slc17: "ground/cape_slc17.glb",
  cape_slc37_delta4: "ground/cape_slc37_delta4.glb",
  cape_slc40_falcon: "ground/cape_slc40_falcon.glb",
  cape_slc40_titan: "ground/cape_slc40_titan.glb",
  hammaguir_brigitte: "ground/hammaguir_brigitte.glb",
  jiuquan_dfh1: "ground/jiuquan_dfh1.glb",
  kagoshima_lambda: "ground/kagoshima_lambda.glb",
  kapustin_yar_107: "ground/kapustin_yar_107.glb",
  kourou_ela1: "ground/kourou_ela1.glb",
  ksc_lc39a_falcon: "ground/ksc_lc39a_falcon.glb",
  launch_site_one: "ground/launch_site_one.glb",
  mahia_lc1: "ground/mahia_lc1.glb",
  omelek: "ground/omelek.glb",
  palmachim_shavit: "ground/palmachim_shavit.glb",
  peenemunde_p7: "ground/peenemunde_p7.glb",
  semnan_safir: "ground/semnan_safir.glb",
  sohae: "ground/sohae.glb",
  sriharikota_slv: "ground/sriharikota_slv.glb",
  uchinoura_m3s2: "ground/uchinoura_m3s2.glb",
  vandenberg_576e: "ground/vandenberg_576e.glb",
  vandenberg_slc3e: "ground/vandenberg_slc3e.glb",
  vandenberg_slc4e: "ground/vandenberg_slc4e.glb",
  woomera_lc5b: "ground/woomera_lc5b.glb",
  gemini4Capsule: "library/new_missions/gemini_4_capsule.glb",
  edwardsRunway: "ground/edwards-runway-23.glb",
  kscSlf: "ground/ksc-slf-15.glb",
  ussHornet: "ground/uss-hornet.glb",
  tiangong_complete: "../community/tiangong/scene.gltf",
};

// 선체 위에 겹쳐 붙인 덧판(우주왕복선 하단 방열타일 등)은 선체와 같은 면에 있어 깊이 싸움으로 깜빡인다.
// 무대는 로그 깊이 버퍼를 써서 polygonOffset이 듣지 않으므로, 덧판 정점을 법선 방향으로 4cm 띄운다.
const OVERLAY = /thermal-protection|underside|heat[ _]shield|leading[ _]TPS|black[ _]thermal[ _]surround|foam[ _]seam/i;
function liftOverlays(root, lift = 0.04) {
  root.traverse(mesh => {
    if (!mesh.isMesh || !OVERLAY.test(mesh.name + " " + (mesh.parent?.name ?? "")) || mesh.geometry.userData.lifted) return;
    const geometry = mesh.geometry.clone();
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    if (!normal) return;
    // 노드 크기(scale)가 있으면 4cm가 되도록 나눈다
    const scale = new Vector3();
    mesh.getWorldScale(scale);
    const d = lift / Math.max(1e-6, (scale.x + scale.y + scale.z) / 3);
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, position.getX(i) + normal.getX(i) * d, position.getY(i) + normal.getY(i) * d, position.getZ(i) + normal.getZ(i) * d);
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
    geometry.userData.lifted = true;
    mesh.geometry = geometry;
  });
}

export const shuttleGearNodes = ["gear_nose", "gear_main_L", "gear_main_R"];

export function setShuttleGearVisible(orbiter, visible) {
  if (!orbiter) return;
  for (const name of shuttleGearNodes) {
    const gear = orbiter.getObjectByName(name);
    if (gear) gear.visible = visible;
  }
}

export async function loadChronicleModel(key) {
  if (!Object.hasOwn(chronicleAssets, key)) throw new Error("Unknown Chronicle model: " + key);
  const draco = new DRACOLoader().setDecoderPath(assetUrl("/assets/models/draco/"));
  try {
    const { scene } = await new GLTFLoader().setDRACOLoader(draco).loadAsync(assetUrl(directory + chronicleAssets[key]));
    scene.name = "chronicle-model:" + key;
    // 착륙선 파일은 발바닥이 0이고, 무대의 결합·착륙 위치는 하강단 위쪽을 0으로 잰다
    if (key === "lm") scene.children[0].position.y = 0;
    const orbiter = scene.getObjectByName("orbiter");
    setShuttleGearVisible(orbiter, false);
    // 방향타가 맞춰져 나온 모형은 이름과 타일도 파일에 들어 있어 아래 보정이 필요 없다
    const finished = orbiter?.getObjectByName("split_rudder_skin_l");
    if (orbiter && !finished) {
      const name = /discovery/i.test(key) ? "Discovery" : /atlantis/i.test(key) ? "Atlantis" : /columbia/i.test(key) ? "Columbia" : /challenger/i.test(key) ? "Challenger" : null;
      if (name) await applyShuttleMarkings(orbiter, name).catch(error => console.warn("Shuttle decals unavailable", error));
    }
    if (!finished) liftOverlays(scene);
    scene.updateMatrixWorld(true);
    return scene;
  } finally {
    draco.dispose();
  }
}

const STAGE3_TOP = 40.7; // 정거장용 프로톤 3단 윗면의 높이와 지름(m)
const STAGE3_DIAMETER = 4.1;
/** 정거장 본체를 실은 로켓: 공용 페어링을 짧은 앞쪽 페어링으로 바꾸고 3단 위에 고정 어댑터를 단다. */
export async function loadLauncherModel(key, shroud) {
  if (!shroud) return loadChronicleModel(key);
  const [rocket, cover] = await Promise.all([loadChronicleModel(key), loadChronicleModel(shroud.fairing)]);
  for (const name of ["fairing_L", "fairing_R"]) {
    const old = rocket.getObjectByName(name);
    const shell = cover.getObjectByName(name);
    if (!old || !shell) throw new Error("Missing station shroud node: " + name);
    const parent = old.parent;
    old.removeFromParent();
    parent.attach(shell);
  }
  const [height, top] = shroud.collar;
  const collar = new Mesh(new CylinderGeometry(top / 2, STAGE3_DIAMETER / 2, height, 64, 1, true), new MeshStandardMaterial({ color: "#8d9296", roughness: 0.7, metalness: 0.2, side: DoubleSide }));
  collar.name = "station_collar";
  collar.position.y = STAGE3_TOP + height / 2;
  collar.updateMatrixWorld(true);
  rocket.updateMatrixWorld(true);
  rocket.getObjectByName("stage3").attach(collar);
  rocket.updateMatrixWorld(true);
  return rocket;
}

export async function loadISSChronology() {
  const response = await fetch(assetUrl(directory + "stations/iss-assembly.json"));
  if (!response.ok) throw new Error("ISS chronology: HTTP " + response.status);
  return response.json();
}

// Preserve the authored metre coordinates even when a node is taken out of its launch stack.
export function copyParts(model, names, offset = new Vector3()) {
  const result = new Group();
  for (const name of names) {
    const source = model.getObjectByName(name);
    if (!source) throw new Error("Missing Chronicle model node: " + name);
    const part = source.clone();
    source.matrixWorld.decompose(part.position, part.quaternion, part.scale);
    part.position.sub(offset);
    result.add(part);
  }
  return result;
}

export function mountVisual(holder, visual, keep = []) {
  for (const child of holder.children) {
    if (!keep.includes(child)) child.visible = false;
  }
  holder.add(visual);
  return visual;
}

export function prepareISS(model, chronology) {
  const first = chronology[0];
  const byName = new Map();
  model.traverse(node => byName.set(node.name, node));
  let current = null;
  return date => {
    const state = chronology.findLast(item => item.date <= date) ?? first;
    if (state === current) return;
    current = state;
    for (const [name, [visible, position, rotation, scale]] of Object.entries(state.nodes)) {
      const node = byName.get(name);
      if (!node) continue;
      node.visible = visible;
      node.position.fromArray(position);
      node.quaternion.fromArray(rotation);
      node.scale.fromArray(scale);
    }
  };
}

