import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Group, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { createPanelRigs, posePanelRigs } from "../../src/scene/chronicle/panelRigs";

it("keeps Webb's array at the root hinge and interpolates both forward and backward", () => {
  const binary = readFileSync(fileURLToPath(new URL("../../public/assets/models/chronicle/probes/webb-orbit-deployed.glb", import.meta.url)));
  const gltf = JSON.parse(binary.toString("utf8", 20, 20 + binary.readUInt32LE(12)));
  const hinge = gltf.nodes.find(node => node.name === "solar_panel_C");
  expect(hinge).toBeDefined();
  expect(hinge.translation ?? [0, 0, 0]).toEqual([0, 0, 0]);
  const blanket = gltf.nodes[hinge.children.find(index => gltf.nodes[index].name === "Photovoltaic blanket")];
  const position = gltf.accessors[gltf.meshes[blanket.mesh].primitives[0].attributes.POSITION];
  expect(Math.abs(position.min[1] + blanket.translation[1])).toBeLessThan(.1);
  const root = new Group();
  const panel = new Group();
  panel.name = hinge.name;
  const extended = new Quaternion().fromArray(hinge.rotation).normalize();
  panel.quaternion.copy(extended);
  root.add(panel);
  const spec = [{ name: panel.name, axis: [1, 0, 0], foldedAngle: Math.PI / 2 }];
  const rigs = createPanelRigs(root, spec);
  for (const progress of [0, .5, 1, .5, 0]) {
    posePanelRigs(rigs, progress);
    expect(panel.quaternion.angleTo(extended)).toBeCloseTo((1 - progress) * Math.PI / 2, 6);
  }
  expect(new Vector3(0, 1, 0).applyQuaternion(panel.quaternion).y).toBeCloseTo(-1, 6);
});
