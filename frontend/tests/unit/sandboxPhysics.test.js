import { describe, expect, it } from "vitest";
import { LIMIT, makeBody, presets, STEP } from "../../src/data/sandbox/presets";
import { createPhysics, diagnostics } from "../../src/scene/sandbox/physics";

describe("Sandbox physics", () => {
  it("keeps one body at constant velocity and advances an empty scene", () => {
    const engine = createPhysics([makeBody(1, "planet", [0, 0, 0], [0, 2, 0])]);
    expect(engine.step("merge")).toEqual([]);
    expect(engine.bodies[0].position).toEqual([0, 2 * STEP, 0]);
    expect(engine.bodies[0].velocity).toEqual([0, 2, 0]);
    expect(createPhysics([]).step("merge")).toEqual([]);
  });

  it.each([false, true])("matches direct gravity for a close tree leaf with particle=%s", particle => {
    const bodies = [makeBody(1, "planet"), makeBody(2, "moon", [0.0002, 0, 0], [0, 0, 0], { particle })];
    const direct = createPhysics(bodies);
    const tree = createPhysics(bodies, { physicsSettings: { gravity: "tree" } });
    expect(tree.accelerationOf(1)[0] / direct.accelerationOf(1)[0]).toBeCloseTo(1, 12);
  });

  it("retains binary radius and energy over 10 periods", () => {
    const engine = createPhysics(presets.binary.create());
    const initial = diagnostics(engine.bodies);
    const body = engine.bodies[0];
    const radius = Math.hypot(...body.position);
    let maxDrift = 0;
    for (let i = 0; i < Math.ceil(10 / Math.sqrt(1.6) / STEP); i++) {
      engine.step("merge");
      maxDrift = Math.max(maxDrift, Math.abs(Math.hypot(...body.position) / radius - 1));
    }
    const final = diagnostics(engine.bodies);
    expect(maxDrift).toBeLessThan(0.002);
    expect(Math.abs(final.energy / initial.energy - 1)).toBeLessThan(0.001);
    expect(Math.hypot(...final.momentum)).toBeLessThan(1e-9);
  });

  it("detects a collision even if bodies pass through in one step", () => {
    const initial = [
      makeBody(1, "planet", [-0.004, 0, 0], [60, 0, 0]),
      makeBody(2, "planet", [0.004, 0, 0], [-60, 0, 0]),
    ];
    const engine = createPhysics(initial);
    expect(engine.step("merge")[0].oldIds).toEqual([1, 2]);
    expect(engine.bodies).toHaveLength(1);
    expect(engine.bodies[0].id).toBe(3);
    expect(diagnostics(engine.bodies).mass).toBe(diagnostics(initial).mass);
    expect(diagnostics(engine.bodies).momentum).toEqual([0, 0, 0]);
    const passing = createPhysics(initial);
    expect(passing.step("pass")).toEqual([]);
    expect(passing.bodies).toHaveLength(2);
  });

  it("rejects overlapping drafts and respects the body cap", () => {
    const engine = createPhysics(presets.system.create());
    expect(engine.edit(makeBody(null, "planet", [...engine.bodies[0].position]))).toMatch(/겹치지/);
    expect(engine.bodies).toHaveLength(3);
    for (let i = 3; i < LIMIT; i++) expect(engine.edit(makeBody(null, "planet", [i % 16, 2, Math.floor(i / 16)]))).toBe("");
    expect(engine.edit(makeBody(null, "planet", [40, 0, 0]))).toContain(String(LIMIT));
  });
});

