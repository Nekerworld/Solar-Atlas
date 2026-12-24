import { readFileSync } from "node:fs";
import { Group } from "three";
import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { VISITS } from "../../src/data/chronicle/visits";
import { bakedMissionModels, launcherLayout } from "../../src/scene/chronicle/bakedMissionAssets";
import { chronicleAssets } from "../../src/scene/chronicle/modelAssets";
import { buildPadRig, padRigOf, padRigs, rigValue } from "../../src/scene/chronicle/padRigs";

function nodeNames(key) {
  const buffer = readFileSync(new URL(`../../public/assets/models/chronicle/${chronicleAssets[key]}`, import.meta.url));
  const json = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString("utf8"));
  return new Set(json.nodes.map(node => (node.name ?? "").replace(/\s/g, "_").replace(/[[\]\.:/]/g, "")));
}

describe("발사대 가동부", () => {
  it.each(Object.keys(padRigs))("%s: 움직이거나 숨길 노드가 GLB에 있다", key => {
    const names = nodeNames(key);
    const rigs = [padRigs[key], ...missions.filter(m => bakedMissionModels(m.id).pad === key).map(m => padRigOf(key, m.id))];
    for (const rig of rigs) for (const name of [...rig.moves.map(move => move.node), ...(rig.hide ?? [])]) expect(names.has(name), name).toBe(true);
    for (const { keys } of rigs.flatMap(rig => rig.moves)) expect(keys.map(([age]) => age)).toEqual(keys.map(([age]) => age).toSorted((a, b) => a - b));
  });

  it("시각만으로 자세가 정해져 되감아도 같다", () => {
    expect(rigValue([[-10, 0], [0, 20]], -20)).toBe(0);
    expect(rigValue([[-10, 0], [0, 20]], -5)).toBe(10);
    expect(rigValue([[-10, 0], [0, 20]], 30)).toBe(20);
    const model = new Group(), arm = new Group();
    arm.name = "service_arm_0";
    arm.rotation.y = 0.3;
    model.add(arm);
    const rig = buildPadRig(model, "vandenberg_slc3e");
    rig(100);
    expect(arm.rotation.y).toBeCloseTo(0.3 - Math.PI / 2);
    rig(-100);
    expect(arm.rotation.y).toBeCloseTo(0.3);
  });
});

const flights = Object.entries(VISITS).flatMap(([mission, visits]) => Object.entries(visits).filter(([, visit]) => visit.launch).map(([id, visit]) => [`${mission}/${id}`, visit]));
describe("방문선 발사", () => {
  it.each(flights)("%s: 로켓·발사대·탑재체 모형이 있다", (_, visit) => {
    const { launch } = visit;
    for (const key of [launch.model, launch.pad, visit.craft, visit.payload === "node" ? null : visit.payload].filter(Boolean)) expect(chronicleAssets[key], key).toBeTruthy();
    if (launch.rocket === "shuttle") return;
    const layout = launcherLayout(launch.model === "proton_k" ? "iss" : null, launch.model, launch.stages.length);
    const names = nodeNames(launch.model);
    expect(layout.groups).toHaveLength(launch.stages.length);
    for (const group of layout.groups) expect(group.some(name => names.has(name))).toBe(true);
  });
});
