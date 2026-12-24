import { expect, it } from "vitest";
import { makeBody, presets } from "../../src/data/sandbox/presets";
import { createPhysics } from "../../src/scene/sandbox/physics";
import { predictPlacement } from "../../src/scene/sandbox/prediction";

it("matches playback without changing the scene or the draft", () => {
  const initial = presets.system.create();
  const original = structuredClone(initial);
  const candidate = makeBody(null, "planet", [1.4, 0, 0], [0, 0, 5]);
  const prediction = predictPlacement(initial, candidate, 1, "merge", 32, Infinity);
  expect(initial).toEqual(original);
  expect(candidate.id).toBeNull();
  const playback = createPhysics(initial);
  expect(playback.edit(candidate)).toBe("");
  for (let step = 0; step < prediction.steps; step++) playback.step("merge");
  expect(prediction.paths[0].at(-1)).toEqual(candidate.position);
  expect(prediction.paths[1].at(-1)).toEqual(playback.bodies[0].position);
});

it("marks swept contact before the merged body reaches its final position", () => {
  const candidate = makeBody(null, "planet", [-0.01, 0, 0], [95, 0, 0]);
  const target = makeBody(1, "planet", [0, 0, 0]);
  const result = predictPlacement([target], candidate, target.id, "merge", 32, Infinity);
  expect(result.steps).toBe(1);
  expect(result.collision[0]).toBeCloseTo(-candidate.radius, 6);
});
