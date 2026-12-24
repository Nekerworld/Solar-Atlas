import * as THREE from "three";
import { loadChronicleModel } from "./modelAssets";
import { buildProbe } from "./models";
import { loadLuna17, poseLuna17 } from "./luna17";

function addMesh(parent, name, geometry, color, x, y, z, metalness = .25) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, metalness, roughness: .62 }));
  mesh.name = name;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function surface(parent, name, rings, color) {
  return addMesh(parent, name, new THREE.LatheGeometry(rings.map(([r, h]) => new THREE.Vector2(r, h)), 64), color, 0, 0, 0);
}

// NASA Pathfinder launch press kit.
function pathfinderCruise() {
  const model = new THREE.Group();
  const radius = 1.325;
  const height = 1.88;
  const deck = 1.63;
  surface(model, "Entry heat shield", [[0, .22], [.68, .24], [1.21, .39], [radius, .51], [1.30, .58]], "#a66a46");
  surface(model, "Conical backshell", [[1.30, .53], [1.22, .68], [.61, deck], [.46, deck + .025]], "#d3d0c3");
  surface(model, "Launch interface", [[0, 0], [.49, 0], [.49, .11], [.80, .23]], "#666e75");
  const cruise = new THREE.Group();
  cruise.name = "cruise_stage";
  model.add(cruise);
  surface(cruise, "Cruise stage equipment ring", [[.50, deck-.02], [radius, deck-.02], [radius, deck+.13], [0, deck+.13]], "#817c6d");
  for (let i = 0; i < 24; i++) {
    const theta = i * Math.PI / 12;
    for (const [r, w] of [[.70, .135], [1.02, .215], [1.21, .235]]) {
      const cell = addMesh(cruise, "Cruise photovoltaic cells", new THREE.BoxGeometry(w, .008, .13), "#243d66",
        r * Math.sin(theta), deck + .136, r * Math.cos(theta));
      cell.rotation.y = theta;
    }
  }
  addMesh(cruise, "Cruise low gain antenna", new THREE.CylinderGeometry(.034, .062, height-deck-.125, 16),
    "#b9c2c7", .32, (height+deck+.125)*.5, -.28);
  return model;
}

// 접는 각도(°)는 각 모형의 SOURCE.json articulation 값이다
function foldLander(lander, { ramp, arrays = 0 }) {
  const turn = (name, x, z, degrees) => {
    const node = lander.getObjectByName(name);
    if (node) node.rotateOnAxis(new THREE.Vector3(x, 0, z), THREE.MathUtils.degToRad(degrees));
  };
  [[0, -1], [-1, 0], [0, 1], [1, 0]].forEach(([x, z], i) => turn("leg_" + i, x, z, -59.588));
  turn("ramp_hinge", 1, 0, ramp);
  turn("array_0", 0, -1, arrays);
  turn("array_1", 0, -1, -arrays);
  return lander;
}

async function chandrayaan() {
  const [propulsion, lander] = await Promise.all(["chandrayaan_3_propulsion", "vikram"].map(loadChronicleModel));
  const model = new THREE.Group();
  const wing = propulsion.getObjectByName("single_solar_wing");
  if (wing) wing.scale.y = .27;
  foldLander(lander, { ramp: -121.786 }).position.y = .77;
  model.add(propulsion, lander);
  return model;
}

async function luna17() {
  const model = await loadLuna17();
  poseLuna17(model, { legs: 1, ramps: 1, lid: false });
  addMesh(model.getObjectByName("luna_17_rover"), "Closed solar lid", new THREE.CylinderGeometry(.78, .78, .045, 48), "#686861", 0, 1.07, 0);
  return model;
}

// 발사 때는 순항단이 로켓 쪽(아래), 방열판이 위를 본다
async function merStack() {
  const kit = await loadChronicleModel("mer_edl");
  for (const name of ["airbags", "airbags_deflated", "chute", "bridle"]) kit.getObjectByName(name).removeFromParent();
  kit.rotation.x = Math.PI;
  const model = new THREE.Group();
  model.add(kit);
  return model;
}

// 우주에서 펴는 긴 안테나와 붐은 발사 때 접혀 있어 보이지 않는다
async function stowed(key, names, pose) {
  const model = await loadChronicleModel(key);
  for (const name of names) model.getObjectByName(name)?.removeFromParent();
  pose?.(model);
  return model;
}

// 파이어니어 10호: 지름 2.74 m 접시가 로켓 앞쪽(+Y)을 본다. 원자력 전지와 자력계의 긴 붐은 우주에서 펴므로 접시 밖으로 나간 부분을 뺀다
const PIONEER_DISH = 2.74;
async function pioneerStack() {
  const probe = await buildProbe("pioneer-10");
  const dish = probe.getObjectByName("AO_dish");
  if (!dish) return probe;
  probe.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(dish), middle = bounds.getCenter(new THREE.Vector3());
  const scale = PIONEER_DISH / (bounds.max.x - bounds.min.x), limit = PIONEER_DISH / 2 / scale * 1.03;
  const cut = [], corner = new THREE.Vector3();
  probe.traverse(mesh => {
    if (!mesh.isMesh || mesh === dish || !mesh.visible) return;
    const { index, attributes: { position } } = mesh.geometry;
    const at = i => (index ? index.getX(i) : i), kept = [];
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const inside = [0, 1, 2].every(k => {
        corner.fromBufferAttribute(position, at(i + k)).applyMatrix4(mesh.matrixWorld);
        return Math.hypot(corner.x - middle.x, corner.y - middle.y) < limit;
      });
      if (inside) kept.push(at(i), at(i + 1), at(i + 2));
    }
    mesh.geometry = mesh.geometry.clone().setIndex(kept);
    cut.push(mesh.geometry);
  });
  probe.position.set(-middle.x, -middle.y, 0);
  const upright = new THREE.Group(), model = new THREE.Group();
  upright.add(probe);
  upright.rotation.x = Math.PI / 2;
  upright.scale.setScalar(scale);
  model.add(upright);
  model.userData.dispose = () => { probe.userData.dispose?.(); for (const geometry of cut) geometry.dispose(); };
  return model;
}

const launchPayloads = {
  "cassini-huygens": () => stowed("cassini_huygens", ["rpws_antenna_0", "rpws_antenna_1", "rpws_antenna_2", "magnetometer_boom"]),
  parker: () => stowed("parker_solar_probe",
    ["fields_antenna_0", "fields_antenna_1", "fields_antenna_2", "fields_antenna_3", "magnetometer_boom"],
    model => { for (const name of ["array_0", "array_1"]) model.getObjectByName(name).rotateX(THREE.MathUtils.degToRad(70)); }),
  "naro-3": () => loadChronicleModel("stsat_2c"),
  "mars-pathfinder": pathfinderCruise,
  spirit: merStack,
  opportunity: merStack,
  "pioneer-10": pioneerStack,
  "lunokhod-1": luna17,
  "change-4": async () => foldLander(await loadChronicleModel("change_4"), { ramp: -127.133, arrays: 88 }),
  "chandrayaan-3": chandrayaan,
  "osiris-rex": () => loadChronicleModel("osiris_rex_stowed"),
};

export function hasLaunchPayload(missionId) {
  return Object.hasOwn(launchPayloads, missionId);
}

export function loadLaunchPayload(missionId) {
  if (!hasLaunchPayload(missionId)) return null;
  return Promise.resolve(launchPayloads[missionId]()).then(model => {
    const bounds = new THREE.Box3().setFromObject(model);
    model.position.y -= bounds.min.y;
    const aligned = new THREE.Group();
    aligned.name = "chronicle-launch-payload:" + missionId;
    aligned.add(model);
    aligned.userData.size = bounds.getSize(new THREE.Vector3()).length() / 2;
    if (model.userData.dispose) {
      aligned.userData.dispose = model.userData.dispose;
      delete model.userData.dispose;
    }
    return aligned;
  });
}

