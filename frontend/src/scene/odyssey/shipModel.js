import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry } from "three";
import { NAV_COLORS, expandParts, shipById } from "./shipDesigns";

// shipDesigns의 부품으로 임시 3D 모델을 만든다(블렌더 모델이 나오기 전까지).
// 부품 이름(name)은 블렌더 이름 규칙과 같아서 나중에 glb로 바꿔도 코드는 그대로 쓴다.
const D = Math.PI / 180;

export function buildShipModel(id) {
  const ship = shipById(id);
  const group = new Group();
  group.name = ship.id;
  const materials = new Map();
  const material = (key) => {
    if (materials.has(key)) return materials.get(key);
    const color = ship.palette[key] ?? NAV_COLORS[key] ?? 0xffffff;
    const glowing = key === "glow" || key === "navR" || key === "navG";
    const made = glowing
      ? new MeshBasicMaterial({ color })
      : new MeshStandardMaterial({ color, metalness: key === "metal" ? 0.7 : 0.35, roughness: key === "glass" ? 0.15 : 0.6 });
    materials.set(key, made);
    return made;
  };
  for (const part of expandParts(ship)) {
    let geometry;
    if (part.type === "box") geometry = new BoxGeometry(...part.s);
    else if (part.type === "sphere") geometry = new SphereGeometry(1, 24, 16);
    else geometry = new CylinderGeometry(part.r, part.r2 ?? part.r, part.l, 32);
    const mesh = new Mesh(geometry, material(part.m));
    if (part.type === "sphere") mesh.scale.set(...part.s);
    if (part.type === "cyl") {
      // CylinderGeometry는 y축, 위(+y)가 radiusTop. r(+축 쪽)·r2(-축 쪽)에 맞춰 돌린다.
      geometry.dispose();
      const top = part.r, bottom = part.r2 ?? part.r;
      mesh.geometry = new CylinderGeometry(top, bottom, part.l, 32);
      if (part.axis === "z") mesh.geometry.rotateX(Math.PI / 2); // +y → +z
      else if (part.axis === "x") mesh.geometry.rotateZ(-Math.PI / 2); // +y → +x
    }
    if (part.rot) mesh.rotation.set(part.rot[0] * D, part.rot[1] * D, part.rot[2] * D, "XYZ");
    mesh.position.set(...part.p);
    if (part.name) mesh.name = part.name;
    group.add(mesh);
  }
  group.userData.dispose = () => {
    group.traverse((child) => child.geometry?.dispose());
    materials.forEach((made) => made.dispose());
  };
  return group;
}
