import { readFileSync } from "node:fs";
import { Group } from "three";
import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { flightHardware } from "../../src/data/chronicle/flightHardware";
import { bakedMissionModels, launcherLayout } from "../../src/scene/chronicle/bakedMissionAssets";
import { chronicleAssets } from "../../src/scene/chronicle/modelAssets";
import { hangarLauncherOf } from "../../src/scene/chronicle/hangarLauncherAssets";
import { falconRecoveryRig } from "../../src/scene/chronicle/falconRecoveryRig";
import { predictConic } from "../../src/scene/chronicle/conic";

// GLB의 JSON 청크에서 노드 이름만 읽는다
function nodeNames(key) {
  const buffer = readFileSync(new URL(`../../public/assets/models/chronicle/${chronicleAssets[key]}`, import.meta.url));
  const length = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.subarray(20, 20 + length).toString("utf8"));
  // GLTFLoader와 같은 규칙(공백 → 밑줄, 예약 문자 제거)으로 이름을 맞춘다
  return new Set(json.nodes.map(node => node.name.replace(/\s/g, "_").replace(/[[\]\.:/]/g, "")));
}

it("deploys Falcon Heavy side-core appendages after GLTFLoader removes Blender suffix punctuation", () => {
  const names = [...nodeNames("falcon_heavy")].filter(name => /^(leg|gridfin)_[0-3]00[12]$/.test(name));
  expect(names).toHaveLength(16);
  const model = new Group();
  for (const name of names) {
    const node = new Group();
    node.name = name;
    model.add(node);
  }
  const rig = falconRecoveryRig(model);
  rig(120, 3);
  for (const name of names) {
    const node = model.getObjectByName(name);
    expect((name.startsWith("leg") ? node : node.parent).quaternion.w).toBeLessThan(0.9);
  }
  rig();
  for (const node of model.children) expect(node.quaternion.w).toBe(1);
});

const launched = missions.filter(m => m.stage?.launch && bakedMissionModels(m.id).launcher && !flightHardware[m.id]);

describe("발사체 GLB 매핑", () => {
  it.each(launched.map(m => [m.id, m]))("%s: 재생 단마다 GLB 노드가 있다", (id, mission) => {
    const { launcher } = bakedMissionModels(id);
    const total = mission.stage.launch.stages.length;
    const layout = launcherLayout(id, launcher, total);
    const names = nodeNames(launcher);
    expect(layout.groups).toHaveLength(total);
    for (const name of [...layout.groups.flat(), ...layout.jettison.filter(j => !j.optional).flatMap(j => j.nodes), ...layout.payload]) expect(names.has(name), name).toBe(true);
    // 부스터는 단 묶음, 따로 떨어지는 부품, 숨김 중 한 곳에만 속한다
    const owners = [...layout.groups.flat(), ...layout.jettison.filter(j => !j.optional).flatMap(j => j.nodes), ...layout.hide];
    expect(new Set(owners).size).toBe(owners.length);
    // 단과 따로 떨어지는 부품은 그 단이 분리되기 전에 떨어진다
    const lastSep = Math.max(...mission.stage.launch.stages.map(s => s.separateSec ?? 0));
    for (const { sec } of layout.jettison.filter(j => j.sec !== undefined)) expect(sec).toBeLessThan(lastSep || Infinity);
  });

  // 단 수나 노드가 맞지 않으면 화면에 모형 대신 임시 로켓이 나온다
  const hangar = missions.filter(m => m.stage?.launch && !bakedMissionModels(m.id).launcher && !flightHardware[m.id] && hangarLauncherOf(m.id));
  it.each(hangar.map(m => [m.id, m]))("%s: 격납고 모형의 단 수와 노드가 비행 자료와 맞는다", (id, mission) => {
    const { model } = hangarLauncherOf(id);
    const layout = launcherLayout(id, model, mission.stage.launch.stages.length);
    expect(layout.groups).toHaveLength(mission.stage.launch.stages.length);
    const names = nodeNames(model);
    for (const name of layout.groups.flat()) expect(names.has(name), name).toBe(true);
  });

  it.each(["iss", "mir", "salyut-1"])("%s: 3단 위에 페어링을 놓고 1단에 바깥 탱크를 고정한다", id => {
    const { launcher } = bakedMissionModels(id);
    const layout = launcherLayout(id, launcher, 3);
    expect(launcher).toBe("proton_k_station");
    expect(nodeNames(launcher).has("stage4")).toBe(false);
    expect(layout.groups[0]).toEqual(expect.arrayContaining(["stage1", "booster_0", "booster_5"]));
  });

  it("4단 프로톤-K는 GLB에 있는 페어링 위치를 사용한다", () => {
    const layout = launcherLayout("luna-16", "proton_k", 4);
    expect(layout.groups).toHaveLength(4);
  });
});

describe("예측 궤도", () => {
  const mu = 398600.4418e-9;
  it("원궤도는 한 바퀴 닫힌 곡선이고 주기가 맞다", () => {
    const r = 6.971;
    const conic = predictConic([r, 0, 0], [0, Math.sqrt(mu / r), 0], mu, { minR: 6.371, maxR: 924 });
    expect(conic.closed).toBe(true);
    expect(conic.period / 60).toBeCloseTo(96.5, 0);
    for (const p of conic.points) expect(Math.hypot(...p)).toBeCloseTo(r, 3);
  });
  it("탈출 속도를 넘으면 중력권 경계에서 끝난다", () => {
    const conic = predictConic([6.971, 0, 0], [0, 12e-3, 0], mu, { minR: 6.371, maxR: 924 });
    expect(conic.end).toBe("escape");
    expect(Math.hypot(...conic.endPoint)).toBeCloseTo(924, 1);
  });
  it("준궤도 비행은 지표면에서 끝난다", () => {
    const conic = predictConic([6.5, 0, 0], [0.002, 0.003, 0], mu, { minR: 6.371, maxR: 924 });
    expect(conic.end).toBe("impact");
    expect(Math.hypot(...conic.endPoint)).toBeCloseTo(6.371, 3);
  });
});

import { VISITS, visitDistance } from "../../src/data/chronicle/visits";

describe("궤도 방문 장면", () => {
  it.each(Object.entries(VISITS))("%s: 방문 챕터가 발사 무대 챕터에 있다", (id, visits) => {
    const mission = missions.find(m => m.id === id);
    expect(mission?.stage?.launch).toBeTruthy();
    for (const chapterId of Object.keys(visits)) {
      const chapter = mission.stage.chapters.find(c => c.id === chapterId);
      expect(chapter?.engine, chapterId).toBe("launch");
    }
  });
  it("도착은 멀리서 시작해 붙고, 셔틀은 모듈을 두고 떠난다", () => {
    const visit = { vehicle: "shuttle", module: "unity", depart: true };
    expect(visitDistance(visit, 0).module).toBeGreaterThan(100);
    expect(visitDistance(visit, 0.7)).toEqual({ module: 0, vehicle: 0 });
    expect(visitDistance(visit, 1).module).toBe(0);
    expect(visitDistance(visit, 1).vehicle).toBeGreaterThan(100);
    expect(visitDistance({ mode: "undock" }, 0.1).vehicle).toBe(0);
  });
});
