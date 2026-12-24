import { Group, MathUtils, Vector3 } from "three";

// The Falcon GLBs store each folded appendage in its own local frame.
// +X points out of the cylinder. Fins hinge at the top edge; legs hinge at the root.
export function falconRecoveryRig(model) {
  const fins = [];
  const legs = [];
  const finNodes = [];
  model.traverse(node => {
    // GLTFLoader strips the dot from Blender's .001/.002 suffixes.
    if (/^leg_[0-3](?:\.?\d{3})?$/.test(node.name)) legs.push({ node, folded: node.quaternion.clone() });
    if (/^gridfin_[0-3](?:\.?\d{3})?$/.test(node.name)) finNodes.push(node);
  });
  for (const fin of finNodes) {
    const pivot = new Group();
    const offset = new Vector3(0, 0.57, 0);
    pivot.position.copy(offset).applyQuaternion(fin.quaternion).add(fin.position);
    pivot.quaternion.copy(fin.quaternion);
    fin.parent.add(pivot);
    pivot.add(fin);
    fin.position.copy(offset).negate();
    fin.quaternion.identity();
    fins.push({ node: pivot, folded: pivot.quaternion.clone() });
  }
  return (sinceSeparation = 0, untilTouchdown = Infinity) => {
    const finAngle = MathUtils.smootherstep(sinceSeparation, 28, 34) * Math.PI / 2;
    const legAngle = -MathUtils.smootherstep(-untilTouchdown, -9, -2) * MathUtils.degToRad(96.7);
    for (const { node, folded } of fins) { node.quaternion.copy(folded); node.rotateZ(finAngle); }
    for (const { node, folded } of legs) { node.quaternion.copy(folded); node.rotateZ(legAngle); }
  };
}
