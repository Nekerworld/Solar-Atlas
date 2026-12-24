import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { orionSolarDeployment } from "../../data/chronicle/flightHardware";
import { jdOf } from "../../utils/missionClock";

const DAY = 86400;
const cache = new WeakMap();
const solarWings = new WeakMap();
const NURI2 = ["2022-06-29", "2022-07-01", "2022-07-03", "2022-07-05"].map(jdOf);
// Public flight data gives the first separation and the nominal 20-second spacing.
// Slot 2 corresponds to DASOL, which remained in its dispenser.
const NURI3 = [803, 823, Infinity, 863, 883, 903, 923];
const PSLV_PASSENGERS = [
  "ins_1a", "ins_1b", "al_farabi_1", "bgusat", "dido_2", "nayif_1", "peass",
  ...Array.from({ length: 88 }, (_, i) => "flock_3p_" + String(i + 1).padStart(2, "0")),
  ...Array.from({ length: 8 }, (_, i) => "lemur_2_" + String(i + 1).padStart(2, "0")),
];

function track(root, name, at, index, dateBased = false) {
  const node = root.getObjectByName(name);
  if (!node) return null;
  const az = index * 2.3999632297;
  return {
    node, at, dateBased, rest: node.position.clone(),
    direction: new Vector3(Math.cos(az), 0.24 + index % 4 * 0.19, Math.sin(az)).normalize(),
  };
}

function manifestFor(root, mission) {
  if (mission === "nuri-2") {
    return NURI2.map((at, i) => track(root, "cubesat_" + i, at, i, true));
  }
  if (mission === "nuri-3") {
    return [track(root, "nextsat_2", 783, 0), ...NURI3.map((at, i) => track(root, "cubesat_" + i, at, i+1))];
  }
  if (mission === "c30-companions") {
    return ["lapan_a2", "nls14_ev9", "lemur_c30_1", "lemur_c30_2", "lemur_c30_3", "lemur_c30_4"]
      .map((name, index) => track(root, name, jdOf("2015-09-28 04:53:02") + index * 8 / DAY, index, true));
  }
  if (mission === "pslv-c37") {
    // ISRO confirms Cartosat first, INS units next, and all releases within 12 min.
    // The remaining co-passengers are distributed through that interval for playback.
    return [track(root, "cartosat_2d", 1008, 0), ...PSLV_PASSENGERS.map((name, i) =>
      track(root, name, i < 2 ? 1015 + i * 8 : 1032 + (i - 2) * 6.8, i+1))];
  }
  return [];
}

function createOrionWingRigs(root) {
  const arrays = Array.from({ length: 4 }, (_, index) => root.getObjectByName("array_" + index)).filter(Boolean);
  if (!arrays.length) return [];

  // The deployed GLB uses one continuous wing. Three linked panels reproduce
  // the folded package and hinge motion before handing off to the detailed wing.
  const length = 6.55 / 3;
  const frameGeometry = new BoxGeometry(2.09, length - .014, .037);
  const cellsGeometry = new BoxGeometry(2.01, length - .075, .008);
  const frameMaterial = new MeshStandardMaterial({ color: 0x8c969f, metalness: .42, roughness: .55 });
  const cellsMaterial = new MeshStandardMaterial({ color: 0x263653, metalness: .22, roughness: .5 });
  const spanAxis = new Vector3(0, 1, 0);

  return arrays.map(authored => {
    const rig = new Group();
    rig.name = authored.name + "_deployment";
    authored.parent.add(rig);
    let joint = rig;
    const hinges = [];
    for (let i = 0; i < 3; i++) {
      const frame = new Mesh(frameGeometry, frameMaterial);
      frame.name = "Solar array panel " + (i + 1);
      frame.position.y = length / 2;
      const cells = new Mesh(cellsGeometry, cellsMaterial);
      cells.position.z = .021;
      frame.add(cells);
      joint.add(frame);
      if (i === 2) break;
      const hinge = new Group();
      hinge.position.set(0, length, i === 0 ? .027 : -.027);
      joint.add(hinge);
      hinges.push(hinge);
      joint = hinge;
    }
    const extended = authored.quaternion.clone();
    const folded = new Quaternion().setFromUnitVectors(spanAxis.clone().applyQuaternion(extended), spanAxis)
      .multiply(extended);
    const outward = new Vector3(authored.position.x, 0, authored.position.z).normalize();
    return { authored, rig, hinges, extended, folded, outward };
  });
}

function updateOrionWings(root, age, { start, end }) {
  let wings = solarWings.get(root);
  if (!wings) {
    wings = createOrionWingRigs(root);
    solarWings.set(root, wings);
  }
  const progress = MathUtils.clamp((age - start) / (end - start), 0, 1);
  const swing = MathUtils.smoothstep(progress, 0, .55);
  const unfold = MathUtils.smoothstep(progress, .26, 1);
  for (const { authored, rig, hinges, extended, folded, outward } of wings) {
    authored.visible = progress >= 1;
    rig.visible = !authored.visible;
    rig.position.copy(authored.position).addScaledVector(outward, .31 * (1 - swing));
    rig.quaternion.copy(folded).slerp(extended, swing);
    for (const [i, hinge] of hinges.entries()) {
      hinge.rotation.x = (i === 0 ? 1 : -1) * (Math.PI - .035) * (1 - unfold);
    }
  }
}

export function updatePayloadDeployment(root, mission, age, jd) {
  const orion = orionSolarDeployment[mission];
  if (orion) {
    updateOrionWings(root, age, orion);
    return;
  }
  let manifest = cache.get(root);
  if (!manifest) {
    manifest = manifestFor(root, mission).filter(Boolean);
    cache.set(root, manifest);
  }
  for (const { node, at, dateBased, rest, direction } of manifest) {
    const elapsed = (dateBased ? (jd - at) * DAY : age - at);
    const reach = dateBased ? 2.5 : mission === "pslv-c37" ? 8 : 5;
    const displacement = Math.min(reach, Math.max(0,elapsed) * 0.28);
    node.position.copy(rest).addScaledVector(direction,displacement);
    if (dateBased) node.visible = elapsed < 600;
  }
}
