import * as THREE from "three";
import { loadChronicleModel, loadISSChronology, prepareISS } from "./modelAssets";

// 정거장 모형 좌표: +Y가 비행 방향, +Z가 지구 쪽이다(m)
const DOCKINGS = {
  // PMA-2 끝에 붙은 IDA-2 어댑터가 연대표 모형에는 없어 그 두께만큼 띄운다
  "crew-dragon-demo2": { date: "2020-05-31", port: "port_docking003", out: [0, 1, 0], adapter: 0.4 },
  "soyuz-tma-12": { date: "2008-04-10", port: "port_nadir002", out: [0, 0, 1], pirs: true },
};
export const hasStationDocking = id => Object.hasOwn(DOCKINGS, id);

// 연대표 모형에 없는 피르스 도킹 모듈: 길이 4.9 m, 최대 지름 2.55 m
const PIRS_LENGTH = 4.9;
function buildPirs() {
  const profile = [[0, 0], [0.7, 0], [0.7, 0.35], [1.1, 0.75], [1.275, 1.15], [1.275, 3.55], [1.05, 4.05], [0.75, 4.45], [0.72, PIRS_LENGTH], [0, PIRS_LENGTH]];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40),
    new THREE.MeshStandardMaterial({ color: "#b9b7ab", roughness: 0.82, metalness: 0.05 }),
  );
  const pirs = new THREE.Group();
  pirs.name = "pirs";
  pirs.add(body);
  for (const side of [1, -1]) {
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 32), new THREE.MeshStandardMaterial({ color: "#6d6f6c", roughness: 0.7 }));
    hatch.rotation.z = Math.PI / 2;
    hatch.position.set(side * 1.28, 2.35, 0);
    pirs.add(hatch);
  }
  return pirs;
}

/** 도킹 날짜의 ISS와, 우주선이 닿는 지점(정거장 좌표)·바깥 방향. */
export async function loadDockingStation(id) {
  const { date, port, out, adapter = 0, pirs } = DOCKINGS[id];
  const [model, chronology] = await Promise.all([loadChronicleModel("iss"), loadISSChronology()]);
  prepareISS(model, chronology)(date);
  model.updateMatrixWorld(true);
  const outward = new THREE.Vector3(...out);
  const contact = model.getObjectByName(port).getWorldPosition(new THREE.Vector3());
  if (pirs) {
    const module = buildPirs();
    module.position.copy(contact);
    module.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outward);
    model.add(module);
    contact.addScaledVector(outward, PIRS_LENGTH);
  }
  return { model, contact: contact.addScaledVector(outward, adapter), outward };
}

/** 비행 방향과 천정으로 정거장 자세를 세운다. */
export function stationAttitude(forward, up) {
  const y = forward.clone().normalize();
  const z = up.clone().negate().addScaledVector(y, up.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
}

/** 우주선 원점에서 도킹 면까지의 거리(m). */
export function dockingFace(craft, fallback) {
  const node = craft?.getObjectByName("port_dock") ?? craft?.getObjectByName("dock");
  if (!node) return fallback;
  let y = 0;
  for (let at = node; at && at !== craft; at = at.parent) y += at.position.y;
  return y;
}
