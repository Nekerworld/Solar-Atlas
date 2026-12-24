import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { missions } from "../../src/data/chronicle/catalog";
import { CHALLENGER, CLIMBS, COLUMBIA_FOAM, accidentBlasts, accidentSlow } from "../../src/data/chronicle/accidents";
import { ENTRIES, entryTrack } from "../../src/data/chronicle/entries";
import { EARTH_R, buildLaunchPlan } from "../../src/scene/chronicle/paths";
import { encounterSpeedCap } from "../../src/scene/chronicle/encounterSpeed";
import { isMapView } from "../../src/scene/chronicle/stageShared";
import { jdOf } from "../../src/utils/missionClock";

const load = vi.hoisted(() => ({ model: null }));
vi.mock("../../src/scene/chronicle/modelAssets", async original => ({ ...await original(), loadChronicleModel: async () => load.model() }));

const mission = id => missions.find(m => m.id === id);
const climb = id => {
  const plan = buildLaunchPlan(mission(id).stage, id);
  return sec => (Math.hypot(...plan.craft(plan.t0 + sec / 86400)) - EARTH_R) * 1000; // km
};

describe("발사 도중의 사고", () => {
  it("사고 순간의 고도가 보고서와 맞는다", () => {
    expect(climb("sts-51l-challenger")(CHALLENGER.breakup)).toBeCloseTo(14.0, 0);
    expect(climb("sts-107-columbia")(COLUMBIA_FOAM.hit)).toBeCloseTo(20.1, 0);
  });
  it.each(Object.keys(CLIMBS))("%s: 발사대에서 튀어 오르지 않고 멈춘 상태에서 가속한다", id => {
    const height = climb(id);
    const speed = sec => (height(sec + 0.05) - height(sec - 0.05)) * 1e4; // m/s
    expect(speed(0.25)).toBeLessThan(2.5);
    let last = 0;
    for (let sec = 0.25; sec < 40; sec += 0.25) {
      expect(speed(sec)).toBeGreaterThan(last);
      expect(speed(sec) - last).toBeLessThan(4); // 0.25초에 4 m/s(중력의 1.6배)를 넘게 빨라지지 않는다
      last = speed(sec);
    }
  });
  it("사고 순간만 느려지고 폭발음은 분해와 부스터 폭파 때 한 번씩 난다", () => {
    const { chapters } = mission("sts-51l-challenger").stage;
    const at = sec => jdOf(CHALLENGER.liftoff) + sec / 86400;
    const window = accidentSlow("sts-51l-challenger", chapters.find(c => c.id === "breakup"));
    expect(encounterSpeedCap(window, at(73.2))).toBeCloseTo(0.3, 5);
    expect(encounterSpeedCap(window, at(90))).toBeGreaterThan(1);
    expect(accidentSlow("sts-51l-challenger", chapters.find(c => c.id === "pad"))).toBeNull();
    expect(accidentSlow("apollo-11", chapters.find(c => c.id === "breakup"))).toBeNull();
    expect(accidentBlasts("sts-51l-challenger").map(b => [Math.round((b.jd - at(0)) * 86400), !!b.far])).toEqual([[73, false], [110, true]]);
    expect(accidentBlasts("apollo-11")).toEqual([]);
  });
});

describe("단열재 충돌 챕터", () => {
  it("충돌 직전에 시작해, 다음 이벤트로 넘기면 부스터 분리보다 먼저 멈춘다", () => {
    const { chapters, launch } = mission("sts-107-columbia").stage;
    const foam = chapters.find(c => c.id === "foam"), climb = chapters.find(c => c.id === "climb");
    const sec = c => (jdOf(c.start) - jdOf(COLUMBIA_FOAM.liftoff)) * 86400;
    expect(sec(foam)).toBeLessThan(COLUMBIA_FOAM.shed);
    expect(sec(foam)).toBeGreaterThan(COLUMBIA_FOAM.shed - 10);
    expect(sec(climb)).toBeGreaterThan(COLUMBIA_FOAM.hit);
    expect(sec(climb)).toBeLessThan(launch.stages[0].separateSec);
  });
});

describe("진입 불꽃의 밝기", () => {
  it("부서지지 않는 왕복선도 가장 뜨거울 때 불꽃이 켜진다", async () => {
    const { buildEntry } = await import("../../src/scene/chronicle/entryScene");
    load.model = () => {
      const root = new THREE.Group(), orbiter = new THREE.Group();
      orbiter.name = "orbiter";
      orbiter.add(new THREE.Mesh(new THREE.BoxGeometry(8, 36, 6), new THREE.MeshStandardMaterial()));
      root.add(orbiter);
      return root;
    };
    const spec = ENTRIES["sts-1"];
    let done;
    const scene = buildEntry(spec, (promise, build) => { done = promise.then(build); });
    await done;
    const { peakAt } = entryTrack(spec.profile);
    scene.update(jdOf(spec.event.at) + (spec.event.offset + peakAt) / 86400, new THREE.Vector3(1, 0, 0));
    let sheath;
    scene.holder.traverse(node => { if (node.name === "entry_heat") sheath = node; });
    expect(sheath.visible).toBe(true);
    expect(sheath.children[0].material.uniforms.heat.value).toBeGreaterThan(0.8);
  });
});

describe("궤도선과 밝은 점", () => {
  it("모형을 가까이 보는 챕터에서는 감추고 지도 챕터에서만 보인다", () => {
    expect(isMapView({ dist: 0.0001 }, "geo", { view: "craft" })).toBe(false); // 달 전이 점화처럼 기체 곁
    expect(isMapView({ dist: 20 }, "geo", { view: "globe" })).toBe(true); // 지구 전체
    expect(isMapView({ dist: 20, follow: true }, "geo", { view: "ascent" })).toBe(false);
    expect(isMapView({ dist: 1, probe: true }, "helio", { view: "craft" })).toBe(false);
    expect(isMapView({ dist: 1 }, "helio", { view: "system" })).toBe(true);
    expect(isMapView({ dist: 0.1, icon: true }, "geo", { view: "moon" })).toBe(true); // 아이콘으로 그리는 지도
  });
});

describe("컬럼비아의 분해", () => {
  it("날개부터 뜯겨 나가고, 되감으면 온전한 모습으로 돌아온다", async () => {
    const { buildEntry } = await import("../../src/scene/chronicle/entryScene");
    const part = (name, size, at) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size, 4, 4, 1), new THREE.MeshStandardMaterial());
      mesh.name = name;
      mesh.position.set(at[0], at[1] + 20, at[2]);
      return mesh;
    };
    load.model = () => {
      const root = new THREE.Group(), orbiter = new THREE.Group();
      orbiter.name = "orbiter";
      orbiter.add(part("fuselage", [4.6, 34, 4.4], [0, 0, 0]), part("Double-delta_wing", [9.5, 16, 0.6], [-7, -5.6, -0.4]), part("Double-delta_wing", [9.5, 16, 0.6], [7, -5.6, -0.4]), part("tail", [0.5, 7, 9], [0, -15, 7.6]));
      root.add(orbiter);
      return root;
    };
    let done;
    const scene = buildEntry(ENTRIES["sts-107-columbia"], (promise, build) => { done = promise.then(build); });
    await done;
    const start = jdOf("2003-02-01 13:44:09");
    const spots = () => {
      const list = [];
      scene.holder.traverseVisible(node => { if (node.isMesh && node.material.isMeshStandardMaterial) list.push(node.getWorldPosition(new THREE.Vector3()).sub(scene.holder.position).length() * 1e6); });
      return list.sort((a, b) => a - b);
    };
    const at = t => { scene.update(start + t / 86400, new THREE.Vector3(1, 0, 0)); scene.holder.updateMatrixWorld(true); return spots(); };
    const whole = at(920);
    expect(Math.max(...whole)).toBeLessThan(20);
    const early = at(955); // 왼쪽 날개 조각이 먼저 떨어진다
    expect(Math.max(...early)).toBeGreaterThan(Math.max(...whole) + 2);
    expect(scene.state.broken).toBe(false);
    const after = at(1010);
    expect(scene.state.broken).toBe(true);
    expect(after.filter(d => d > 20).length).toBeGreaterThan(20); // 본체도 조각으로 흩어진다
    expect(after.every(Number.isFinite)).toBe(true);
    const back = at(920);
    expect(back.length).toBe(whole.length);
    back.forEach((d, i) => expect(d).toBeCloseTo(whole[i], 3));
  });
});
