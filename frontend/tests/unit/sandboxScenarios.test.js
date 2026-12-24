import { expect, it } from "vitest";
import { cardsFor, SHELF_CATEGORIES, shelfCards } from "../../src/data/sandbox/cards";
import { guides, makeBody, presetRate, presets, presetView, STEP } from "../../src/data/sandbox/presets";
import { createPhysics, validateBody } from "../../src/scene/sandbox/physics";
import { orbitElements } from "../../src/scene/sandbox/orbit";

it("gives every scenario a speed the engine can use, a view and an existing focus", () => {
  for (const [id, preset] of Object.entries(presets)) {
    const bodies = preset.create();
    // 1년/s를 넘으면 계산이 따라오지 못하고, 1시간/s보다 느리면 아무 일도 없어 보인다
    expect(presetRate(id), id).toBeGreaterThanOrEqual(3600);
    expect(presetRate(id), id).toBeLessThanOrEqual(31557600);
    expect(presetView(id), id).toBeGreaterThan(0);
    if (preset.focus) expect(bodies.some(body => body.name === preset.focus), id).toBe(true);
    expect(guides[id]?.question, id).toBeTruthy();
  }
});

it("shows the merger within twenty seconds at its starting speed", () => {
  const physics = createPhysics(presets.collision.create());
  const seconds = STEP * 31557600 / presetRate("collision");
  let steps = 0;
  while (physics.bodies.length > 1 && steps * seconds < 20) { physics.step("merge"); steps++; }
  expect(physics.bodies).toHaveLength(1);
  // 녹은 표면으로 그려지는 동안 온도도 뜨거워야 한다
  expect(physics.bodies[0].thermal.temperature).toBeGreaterThan(1000);
});

it("can place every shelf card and leaves no category empty", () => {
  for (const card of shelfCards) expect(validateBody({ ...card, position: [1, 0, 0] }, []), card.name).toBe("");
  for (const category of SHELF_CATEGORIES.filter(name => name !== "내 개체")) {
    expect(cardsFor(category, []).length, category).toBeGreaterThan(0);
  }
});

it("cools a starless planet to the background temperature, not to zero", () => {
  const physics = createPhysics([makeBody(1, "planet")]);
  expect(physics.bodies[0].thermal.temperature).toBeCloseTo(2.725);
});

it("names the remnant after the star that made it", () => {
  const [star] = presets.massiveDeath.create();
  const physics = createPhysics([star]);
  for (let i = 0; i < 12 / STEP && physics.bodies[0].kind === "star"; i++) physics.step("pass");
  expect(physics.bodies[0]).toMatchObject({ kind: "pulsar", name: "청색 거성의 중성자별" });
});

it("bends the black-hole flyby without inventing energy", () => {
  const physics = createPhysics(presets.blackHole.create());
  const eccentricity = () => orbitElements(physics.bodies[1], physics.bodies[0]).e;
  const start = eccentricity();
  let nearest = Infinity;
  for (let i = 0; i < 80; i++) {
    physics.step("merge");
    nearest = Math.min(nearest, orbitElements(physics.bodies[1], physics.bodies[0]).distance);
  }
  expect(start).toBeGreaterThan(1);
  expect(nearest).toBeLessThan(0.12);
  expect(eccentricity()).toBeCloseTo(start, 1);
});
