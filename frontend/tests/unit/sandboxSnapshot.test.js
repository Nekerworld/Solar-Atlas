import { expect, it } from "vitest";
import { presets } from "../../src/data/sandbox/presets";
import { readSnapshot } from "../../src/scene/sandbox/snapshot";

it("upgrades a v1 SQLite slot and round-trips the v2 state", () => {
  const old = { version: 1, preset: "system", bodies: presets.system.create(), elapsed: 0.25, collision: "merge", changed: true };
  const upgraded = readSnapshot(old);
  expect(upgraded).toMatchObject({ version: 2, scenarioId: "system", elapsedYears: 0.25, nextBodyId: 4 });
  expect(readSnapshot(JSON.parse(JSON.stringify(upgraded)))).toEqual(upgraded);
});

it("rejects duplicate IDs, malformed vectors, and unsupported versions", () => {
  const bodies = presets.system.create();
  const old = { version: 1, preset: "system", bodies, elapsed: 0, collision: "merge", changed: false };
  expect(() => readSnapshot({ ...old, version: 3 })).toThrow();
  expect(() => readSnapshot({ ...old, bodies: [bodies[0], bodies[0]] })).toThrow();
  expect(() => readSnapshot({ ...old, bodies: [{ ...bodies[0], position: [0, 0] }] })).toThrow();
});
