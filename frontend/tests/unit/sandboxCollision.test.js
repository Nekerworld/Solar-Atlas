import { expect, it } from "vitest";
import { circularSpeed, LIMIT, makeBody } from "../../src/data/sandbox/presets";
import { createPhysics, diagnostics } from "../../src/scene/sandbox/physics";

function impact(offset = 0) {
  return [
    makeBody(1, "moon", [-0.005, offset, 0], [80, 0, 0]),
    makeBody(2, "moon", [0.006, 0, 0], [-70, 0, 0]),
  ];
}

it("resolves swept bounce with conserved momentum and separates stationary overlaps", () => {
  for (const initial of [impact(), impact(1.5e-5), [makeBody(1, "moon"), makeBody(2, "moon")]]) {
    const physics = createPhysics(initial);
    const before = diagnostics(initial);
    expect(physics.step("bounce").some(event => event.type === "반발")).toBe(true);
    expect(physics.bodies).toHaveLength(2);
    diagnostics(physics.bodies).momentum.forEach((value, i) => expect(value).toBeCloseTo(before.momentum[i], 14));
  }
});

it("keeps fast flybys intact and conserves mass and momentum in seeded fragmentation", () => {
  const almost = createPhysics(impact(0.00015));
  expect(almost.step("fragment")).toEqual([]);
  const initial = impact();
  const a = createPhysics(initial);
  const b = createPhysics(initial);
  expect(a.step("fragment").some(event => event.type === "파편화")).toBe(true);
  b.step("fragment");
  expect(a.bodies).toEqual(b.bodies);
  const before = diagnostics(initial);
  const after = diagnostics(a.bodies);
  expect(after.mass).toBeCloseTo(before.mass, 15);
  after.momentum.forEach((value, i) => expect(value).toBeCloseTo(before.momentum[i], 14));
  for (let i = 0; i < 32; i++) expect(a.step("fragment")).not.toBeNull();
});

it("limits debris and handles separate impacts in the same fixed step", () => {
  const initial = [...impact(), ...impact().map(body => ({
    ...body, id: body.id + 2, position: [body.position[0], 1, 0],
  }))];
  expect(createPhysics(initial).step("fragment").filter(event => event.type === "파편화")).toHaveLength(2);
  const full = [...impact(), ...Array.from({ length: LIMIT - 2 }, (_, i) =>
    makeBody(i + 3, "moon", [1 + i % 16, 2, Math.floor(i / 16)], [0, 0, 0], { mass: 1e-13 }))];
  const physics = createPhysics(full);
  expect(physics.step("fragment")[0].fragmentIds).toHaveLength(1);
  expect(physics.bodies).toHaveLength(LIMIT);
  expect(diagnostics(physics.bodies).mass).toBeCloseTo(diagnostics(full).mass, 15);
});

it("requires sustained tidal exposure and turns the satellite into a ring once", () => {
  const primary = makeBody(1, "planet", [0, 0, 0], [0, 0, 0], { mass: 1e-5, radius: 0.001 });
  const satellite = makeBody(2, "moon", [0.01, 0, 0], [0, 0, circularSpeed(primary.mass, 0.01)],
    { mass: 1e-8, radius: 0.001 });
  const physics = createPhysics([primary, satellite], { physicsSettings: { tidalBreakup: true } });
  const events = Array.from({ length: 64 }, () => physics.step("pass"));
  expect(events.slice(0, 15).flat()).toEqual([]);
  // 다 늘어난 위성은 한 번만 부서져 주천체의 고리가 된다(질량은 주천체에 더해 중력을 보존)
  expect(events.flat().filter(event => event.type === "고리 형성")).toHaveLength(1);
  expect(physics.bodies).toHaveLength(1);
  expect(physics.bodies[0].ring).toBeTruthy();
  expect(physics.bodies[0].mass).toBeCloseTo(primary.mass + satellite.mass, 15);
});
