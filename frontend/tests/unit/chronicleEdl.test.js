import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRBAG_TIMES as T, BOUNCE_END, airbagPose, bounceHeight, cranePose, poseAirbagEntry, rigAirbagEntry } from "../../src/scene/chronicle/edlVisuals";

import { DESCENT_KITS, descentPose } from "../../src/scene/chronicle/descentKits";

describe("화성 에어백 착륙 연출", () => {
  it("진입 순서대로 장비가 나타나고 사라진다", () => {
    expect(airbagPose(-420)).toMatchObject({ chute: 0, bridle: 0, bags: 0, lander: false });
    expect(airbagPose(T.glowPeak).glow).toBeGreaterThan(0.9);
    expect(airbagPose(T.glowOut).glow).toBe(0);
    expect(airbagPose(T.shield + 20).shield.visible).toBe(false);
    expect(airbagPose(-40)).toMatchObject({ chute: 1, bridle: 1, lander: true, rockets: false });
    expect(airbagPose(-4)).toMatchObject({ bags: 1, rockets: true });
    expect(airbagPose(0).upper.visible).toBe(true);
    expect(airbagPose(20).upper.visible).toBe(false);
  });
  it("튕김은 땅 아래로 가지 않고 점점 낮아져 멈춘다", () => {
    let first = 0, later = 0;
    for (let t = 0; t < BOUNCE_END + 5; t += 0.1) {
      const h = bounceHeight(t);
      expect(h).toBeGreaterThanOrEqual(0);
      if (t < 5) first = Math.max(first, h); else if (t > 15) later = Math.max(later, h);
    }
    expect(first).toBeGreaterThan(13);
    expect(later).toBeLessThan(first / 2);
    expect(bounceHeight(BOUNCE_END + 1)).toBe(0);
    expect(Math.cos(airbagPose(BOUNCE_END + 1).spin)).toBeCloseTo(1);
  });
  it("스카이크레인은 로버를 내려놓은 뒤에만 떠난다", () => {
    expect(cranePose(-200)).toMatchObject({ craft: false, chute: 0, burning: false });
    expect(cranePose(-80)).toMatchObject({ craft: true, chute: 1, burning: false });
    expect(cranePose(-30)).toMatchObject({ burning: true, stow: 3 });
    expect(cranePose(0).stow).toBe(0);
    expect(cranePose(0).stage).toMatchObject({ visible: true, rise: 0, drift: 0 });
    expect(cranePose(5).stage.rise).toBeGreaterThan(50);
    expect(cranePose(1e6)).toMatchObject({ craft: true, burning: false, stage: { visible: false }, upper: { visible: false }, shield: { visible: false } });
  });

  it("크기 0으로 접어 저장한 낙하산과 에어백도 펴진다", () => {
    const model = new Group();
    for (const [name, y] of [["backshell", 1], ["chute", 2], ["bridle", 1.5], ["lander", 0.6], ["airbags", 0.6], ["airbags_deflated", 0.6], ["heatshield", 0]]) {
      const node = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
      node.name = name;
      node.position.y = y;
      if (["chute", "bridle", "airbags"].includes(name)) node.scale.setScalar(0);
      model.add(node);
    }
    const root = rigAirbagEntry(model);
    const boxAt = (name, t) => {
      poseAirbagEntry(root, t);
      root.updateMatrixWorld(true);
      return new Box3().setFromObject(root.getObjectByName(name));
    };
    expect(boxAt("chute", -60).getSize(new Vector3()).x).toBeCloseTo(1);
    expect(boxAt("airbags", 0).getSize(new Vector3()).y).toBeCloseTo(1);
  });

  it.each(Object.entries(DESCENT_KITS))("%s: 낙하산을 편 채 껍질을 버리고, 착륙선만 땅에 남는다", (key, kit) => {
    const { chute, shield, release } = kit.times;
    expect(Math.max(chute, shield)).toBeLessThan(release);
    expect(release).toBeLessThan(0);
    expect(descentPose(kit, Math.min(chute, shield) - 1)).toMatchObject({ chute: 0, burning: false, bottom: { visible: true } });
    expect(descentPose(kit, release - 0.1)).toMatchObject({ upper: { visible: true, rise: 0 } });
    expect(descentPose(kit, release - 0.1).chute).toBe(1);
    expect(descentPose(kit, 200)).toMatchObject({ craft: true, stowed: !kit.stowed && kit.craftFrom === undefined ? expect.anything() : false, burning: false, upper: { visible: false }, bottom: { visible: false }, lift: 0 });
  });
});
