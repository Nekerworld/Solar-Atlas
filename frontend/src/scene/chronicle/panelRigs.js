import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";

/** Angles are relative to the deployed GLB orientation, around the hinge's local axis. */
export function createPanelRigs(model, spec) {
  return spec.flatMap(({ name, axis, foldedAngle }) => {
    const node = model.getObjectByName(name);
    return node ? [{ node, rest: node.quaternion.clone(), axis: new Vector3(...axis).normalize(), foldedAngle }] : [];
  });
}

const rotation = new Quaternion();
export function posePanelRigs(rigs, progress) {
  const fold = 1 - MathUtils.clamp(progress, 0, 1);
  for (const { node, rest, axis, foldedAngle } of rigs) {
    node.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(axis, foldedAngle * fold));
  }
}

// 발사 때 접혀 있는 전지판(array_0, array_1_0 …): 접는 경첩이 없는 모형은 길이 방향으로 늘여 편다
export function solarArrays(root) {
  const found = [];
  const visit = node => {
    if (/^array_[\d_]+$/.test(node.name)) {
      const reach = [0, 0, 0];
      const toNode = new Matrix4();
      node.updateWorldMatrix(true, true);
      node.traverse(mesh => {
        const p = mesh.isMesh && mesh.geometry.attributes.position;
        if (!p) return;
        toNode.copy(node.matrixWorld).invert().multiply(mesh.matrixWorld);
        const at = new Vector3();
        for (let i = 0; i < p.count; i++) at.fromBufferAttribute(p, i).applyMatrix4(toNode).toArray().forEach((v, k) => { reach[k] = Math.max(reach[k], Math.abs(v)); });
      });
      found.push({ node, axis: "xyz"[reach.indexOf(Math.max(...reach))], rest: node.scale.clone() });
    } else node.children.forEach(visit);
  };
  visit(root);
  return found;
}

export function extendArrays(arrays, open) {
  for (const { node, axis, rest } of arrays) {
    node.visible = open > 0;
    node.scale[axis] = rest[axis] * Math.max(0.001, open);
  }
}
