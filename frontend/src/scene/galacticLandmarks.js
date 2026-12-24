import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Points, PointsMaterial,
  Sprite, SpriteMaterial, Vector3,
} from "three";
import { clusterById, clusters, equatorialPosition, nebulae } from "../data/universeCatalog";
import { galacticArmPosition, galacticToRenderPosition, GALACTIC_CENTER, GALACTIC_NORTH, ORION_ARM_ID } from "./milkyWay";

export { ORION_ARM_ID };
export const ANDROMEDA_ID = "galaxy:m31";
const entry = (id, displayName, kind, position, radius) => ({ id, displayName, kind, position, radius });
const observed = (id, name, kind, ra, dec, distance, radius) =>
  entry(id, name, kind, new Vector3(...equatorialPosition(ra, dec, distance)), radius);

const chiPerseiId = "cluster:ngc-884";
const doubleClusterIds = ["cluster:ngc-869", chiPerseiId];
// 성단 목록은 백엔드 카탈로그에서 온다: 아직(또는 끝내) 못 받았으면 이중성단 표지만 빼고 나머지는 그대로 만든다
const doubleClusterReady = doubleClusterIds.every(id => clusterById.get(id)?.positionPc);
const [h, chi] = doubleClusterReady
  ? doubleClusterIds.map(id => new Vector3(...clusterById.get(id).positionPc))
  : [new Vector3(), new Vector3()];
export const DOUBLE_CLUSTER_ID = "cluster:double";
export const doubleClusterSeparation = h.distanceTo(chi);
export const doubleClusterSplitDistance = doubleClusterSeparation * 8;

export function resolveDoubleClusterSelection(selectedId, distance) {
  return selectedId === DOUBLE_CLUSTER_ID && distance <= doubleClusterSplitDistance ? chiPerseiId : selectedId;
}

export const galacticLandmarks = [
  entry(ORION_ARM_ID, "오리온자리–백조자리 팔", "arm", galacticArmPosition(null, 0)),
  entry("arm:perseus", "페르세우스자리 팔", "arm", galacticArmPosition(2, 3.35)),
  entry("arm:sagittarius", "궁수자리–용골자리 팔", "arm", galacticArmPosition(3, 2.35)),
  entry("arm:scutum", "방패자리–센타우루스자리 팔", "arm", galacticArmPosition(0, 2.62)),
  entry("arm:norma", "직각자자리 팔", "arm", galacticArmPosition(1, 0.75)),
  // 세부 팔: 주요 팔 모형 위의 한 점이 아니라 문헌의 은경(l)·태양에서의 거리(pc)로 이름표 자리를 잡는다(대략값).
  // highlightArm: 마우스를 올렸을 때 함께 강조할 주요 팔(백조자리 팔은 직각자자리 팔의 연장)
  { ...entry("arm:outer", "백조자리 팔", "arm", galacticToRenderPosition(130, 0, 6500)), detailArm: true, highlightArm: "arm:norma" },
  entry("galaxy:milky-way", "우리은하", "milky-way", GALACTIC_CENTER),
  entry("black-hole:sgr-a", "궁수자리 A*", "black-hole", GALACTIC_CENTER),
  ...(doubleClusterReady ? [{
    ...entry(DOUBLE_CLUSTER_ID, "이중성단", "cluster", h.clone().lerp(chi, 0.5), doubleClusterSeparation),
    parentId: "galaxy:milky-way", labelTier: "main", labelGroup: DOUBLE_CLUSTER_ID, clusterPair: doubleClusterIds, orbitTargetId: chiPerseiId,
  }] : []),
  ...nebulae.map(nebula => ({ ...nebula, position: new Vector3(...nebula.positionPc) })),
  ...clusters.map(cluster => ({
    ...cluster, position: new Vector3(...cluster.positionPc),
    ...(doubleClusterIds.includes(cluster.id) && { labelGroup: DOUBLE_CLUSTER_ID }),
  })),
  observed("galaxy:lmc", "대마젤란은하", "irregular", 80.89, -69.76, 50000, 4800),
  observed("galaxy:smc", "소마젤란은하", "irregular", 13.19, -72.83, 62000, 2500),
  observed(ANDROMEDA_ID, "안드로메다은하 (M31)", "spiral", 10.685, 41.269, 780000, 52000),
  observed("galaxy:m33", "삼각형자리은하 (M33)", "spiral", 23.462, 30.661, 850000, 18500),
];

export function landmarkVisible(object, distance, level) {
  if (object.kind === "arm") return level === "local-arm" || level === "galaxy";
  if (object.kind === "milky-way") return level !== "nearby";
  if (object.kind === "cluster") return distance >= clusterOverviewMinimum(object) && distance <= 75000;
  if (object.kind === "nebula") return distance < 18000;
  if (object.kind === "black-hole") return distance >= 1800 && distance <= 75000;
  return distance >= 55000 && (object.kind !== "spiral" || level === "local-group");
}

export function clusterOverviewMinimum(object) {
  if (object.labelGroup === DOUBLE_CLUSTER_ID) return object.clusterPair ? 0 : object.radius;
  return object.distancePc < 250 ? 5 : 250;
}

function makeObjectPoints(object, texture, seed) {
  const positions = [];
  const { kind, radius, position } = object;
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const extent = new Vector3();
  const xAxis = new Vector3(1, 0, 0);
  const orientation = next() * Math.PI;
  const count = kind === "spiral" ? 2300 : 1000;
  for (let i = 0; i < count; i++) {
    const r = next() ** 0.8 * radius;
    const angle = next() * Math.PI * 2;
    const spiral = kind === "spiral" && i % 4 !== 0;
    const theta = spiral ? (i % 2) * Math.PI + 6.6 * r / radius + (next() - 0.5) * 0.75 : angle;
    extent.set(Math.cos(theta) * r, (next() - 0.5) * radius * 0.11,
      Math.sin(theta) * r * (kind === "irregular" ? 0.63 : 1));
    extent.applyAxisAngle(GALACTIC_NORTH, orientation);
    if (kind === "spiral") extent.applyAxisAngle(xAxis, object.id === ANDROMEDA_ID ? 0.9 : 0.4);
    extent.add(position);
    positions.push(extent.x, extent.y, extent.z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return new Points(geometry, new PointsMaterial({
    map: texture, color: object.id === ANDROMEDA_ID ? 0xc5cfff : 0x91bcff,
    size: 4, sizeAttenuation: false, transparent: true,
    opacity: 0.42, depthWrite: false, blending: AdditiveBlending,
  }));
}

export function createClusterModels(texture, scene) {
  return galacticLandmarks.filter(object => object.kind === "cluster" && !object.clusterPair).map(object => {
    const geometry = new BufferGeometry();
    // In the wide view, sample the same footprint without stacking thousands of sprites.
    const stride = Math.ceil(object.members.length / 768);
    const members = stride === 1 ? object.members : object.members.filter((_, index) => index % stride === 0);
    const positions = members.flatMap(member => member.positionPc);
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    const model = new Points(geometry, new PointsMaterial({
      map: texture, color: 0xd5b6ff, size: 2, sizeAttenuation: false,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    }));
    model.userData.members = members;
    scene.add(model);
    return { object, model };
  });
}

export function createLandmarkModels(texture, scene) {
  return galacticLandmarks.filter(object => object.kind !== "cluster" && object.kind !== "nebula" &&
    (object.radius || object.kind === "black-hole")).map((object, index) => {
    if (object.kind !== "black-hole") {
      const model = makeObjectPoints(object, texture, 5312 + index);
      scene.add(model);
      return { object, model };
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const context = canvas.getContext("2d");
    const ring = context.createRadialGradient(48, 48, 0, 48, 48, 48);
    ring.addColorStop(0, "#050203");
    ring.addColorStop(0.26, "#050203");
    ring.addColorStop(0.36, "#ffaf64");
    ring.addColorStop(0.44, "#e8782490");
    ring.addColorStop(0.75, "#ed5b2815");
    ring.addColorStop(1, "#ed5b2800");
    context.fillStyle = ring;
    context.fillRect(0, 0, 96, 96);
    // Screen-readable visualization of the center, not the physical event horizon.
    const model = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false }));
    model.scale.set(0.029, 0.022, 1);
    model.material.sizeAttenuation = false;
    model.position.copy(GALACTIC_CENTER);
    model.renderOrder = 10;
    scene.add(model);
    return { object, model };
  });
}
