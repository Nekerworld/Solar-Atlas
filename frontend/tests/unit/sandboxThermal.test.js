import { expect, it } from "vitest";
import { presets, STEP } from "../../src/data/sandbox/presets";
import { createPhysics } from "../../src/scene/sandbox/physics";
import { readSnapshot } from "../../src/scene/sandbox/snapshot";
import { defaultThermal, equilibriumTemperature, materialRadius, normalizedComposition, updateThermal } from "../../src/scene/sandbox/thermal";

it("sums multiple stars and cools with greater distance or albedo", () => {
  const [sun, body] = presets.marsClimate.create();
  const base = equilibriumTemperature(body, [sun]);
  expect(equilibriumTemperature(body, [sun, sun]).flux).toBeCloseTo(base.flux * 2);
  expect(equilibriumTemperature({ ...body, position: [2, 0, 0] }, [sun]).equilibrium).toBeLessThan(base.equilibrium);
  expect(equilibriumTemperature({ ...body, thermal: { albedo: 0.8 } }, [sun]).equilibrium).toBeLessThan(base.equilibrium);
  body.thermal = { ...defaultThermal, temperature: 1000 };
  updateThermal([sun, body], 1e5);
  expect(body.thermal.temperature).toBeCloseTo(base.equilibrium);
});

it("keeps edited water and the thermal update schedule on restore", () => {
  const physics = createPhysics(presets.marsClimate.create());
  const mars = structuredClone(physics.bodies[1]);
  mars.thermal.water = 0.6;
  expect(physics.edit(mars)).toBe("");
  for (let i = 0; i < 19; i++) physics.step("merge");
  const saved = readSnapshot(JSON.parse(JSON.stringify({
    version: 2, scenarioId: "marsClimate", physicsSettings: { collision: "merge" }, bodies: physics.bodies,
    nextBodyId: physics.nextBodyId, randomSeed: physics.randomSeed, elapsedYears: 19 * STEP,
  })));
  const restored = createPhysics(saved.bodies, saved);
  for (let i = 0; i < 32; i++) {
    physics.step("merge");
    restored.step("merge");
  }
  expect(restored.bodies).toEqual(physics.bodies);
  expect(restored.bodies[1].thermal.water).toBe(0.6);
});

it("derives a larger radius at the same mass for lower density", () => {
  const rock = normalizedComposition({ mode: "density", rock: 8, iron: 0, ice: 0 });
  const ice = normalizedComposition({ mode: "density", rock: 0, iron: 0, ice: 4 });
  expect(rock.rock).toBe(1);
  expect(materialRadius(3e-6, ice)).toBeGreaterThan(materialRadius(3e-6, rock));
});
