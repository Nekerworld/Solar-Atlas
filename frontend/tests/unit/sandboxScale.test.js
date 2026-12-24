import { expect, it } from "vitest";
import { makeBody, presets } from "../../src/data/sandbox/presets";
import { createPhysics } from "../../src/scene/sandbox/physics";
import { genesisTrack, sampleStellar } from "../../src/scene/sandbox/stellar";

it("interpolates the documented solar track and records its remnant once", () => {
  expect(sampleStellar(-1)).toBeNull();
  expect(sampleStellar(0, 2)).toBeNull();
  expect(sampleStellar(3).luminosity).toBeGreaterThan(1);
  expect(sampleStellar(genesisTrack.maxGyr)).toMatchObject({ mass: 0.53, luminosity: null, remnant: "백색왜성" });
  const bodies = presets.stellarEvolution.create();
  bodies[0].stellar.ageGyr = 7.529;
  const physics = createPhysics(bodies);
  const events = Array.from({ length: 65 }, () => physics.step("pass")).flat();
  expect(events.filter(event => event.type === "백색왜성")).toHaveLength(1);
  expect(physics.bodies[0].mass).toBe(0.53);
});

it("captures a swept black-hole contact in the collision model", () => {
  const bodies = [makeBody(1, "blackHole", [0, 0, 0], [0, 0, 0], { radius: 0.001 }),
    makeBody(2, "comet", [-0.01, 0, 0], [95, 0, 0])];
  const physics = createPhysics(bodies);
  expect(physics.step("merge")[0]).toMatchObject({ type: "포획", oldIds: [1, 2] });
  expect(physics.bodies).toHaveLength(1);
});

it("compares direct and Barnes–Hut acceleration on the large presets", () => {
  for (const initial of [presets.ring.create(), presets.galaxy.create()]) {
    const direct = createPhysics(initial);
    const tree = createPhysics(initial, { physicsSettings: { gravity: "tree" } });
    let maximumError = 0;
    for (const { id } of initial) {
      const reference = direct.accelerationOf(id);
      const estimated = tree.accelerationOf(id);
      const error = Math.hypot(...reference.map((value, axis) => value - estimated[axis])) / Math.max(1e-8, Math.hypot(...reference));
      maximumError = Math.max(maximumError, error);
    }
    expect(maximumError).toBeLessThan(0.025);
  }
});
