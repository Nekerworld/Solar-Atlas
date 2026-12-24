import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { makeBody, presets, STEP } from "../../src/data/sandbox/presets";
import { createDirector } from "../../src/scene/sandbox/director";
import { createPhysics } from "../../src/scene/sandbox/physics";
import { airOf, easeClimate, surfaceKind } from "../../src/scene/sandbox/planetSurface";
import { defaultThermal, validThermal } from "../../src/scene/sandbox/thermal";

const settle = (distance, extra = {}) => {
  const physics = createPhysics([makeBody(1, "star", undefined, undefined, { name: "태양" }),
    makeBody(2, "planet", [distance, 0, 0], [0, 0, 6.28 / Math.sqrt(distance)], { name: "지구", ...extra })]);
  for (let i = 0; i < 1 / STEP; i++) physics.step("pass");
  return physics.bodies[1].thermal;
};

describe("살아 있는 행성", () => {
  it("지구는 제자리에서 실제 기후를, 가까우면 수증기를, 멀면 얼음을 갖는다", () => {
    const home = settle(1);
    expect(home.temperature).toBeGreaterThan(284);
    expect(home.temperature).toBeLessThan(293);
    expect(home.phase).toBe("water");
    expect(settle(0.5).phase).toBe("vapor");
    expect(settle(1.6).phase).toBe("ice");
  });
  it("금성은 온실 효과로 700 K를 넘고, 그 값은 저장할 수 있다", () => {
    const physics = createPhysics(presets.solar.create());
    const venus = physics.bodies.find(body => body.name === "금성").thermal;
    expect(venus.temperature).toBeGreaterThan(700);
    expect(validThermal(venus)).toBe(true);
  });
  it("예전에 기본값으로 저장한 지구는 바로잡고, 사용자가 바꾼 값은 지킨다", () => {
    const old = { ...defaultThermal, temperature: 254, equilibrium: 254, flux: 1361, phase: "dry" };
    expect(settle(1, { thermal: old }).water).toBe(0.7);
    const state = { step: 640 };
    const load = thermal => createPhysics([makeBody(1, "star"), makeBody(2, "planet", [1, 0, 0], undefined, { name: "지구", thermal })], state).bodies[1].thermal;
    expect(load(old).temperature).toBeGreaterThan(280);
    expect(load({ ...old, albedo: 0.5 })).toMatchObject({ albedo: 0.5, water: 0, temperature: 254 });
  });
  it("초신성은 살아남은 행성의 표면을 녹인다", () => {
    const physics = createPhysics(presets.massiveDeath.create());
    let events = [];
    for (let i = 0; i < 12 / STEP && !events.some(event => event.explosion); i++) events = physics.step("pass");
    expect(events.some(event => event.explosion)).toBe(true);
    for (const body of physics.bodies.slice(1)) expect(body.thermal.temperature, body.name).toBeGreaterThan(1500);
  });
  it("물이 있는 행성은 다 얼 때까지 같은 표면을 쓰고, 화면 기후는 실제 값을 늦게 따라간다", () => {
    const planet = { kind: "planet", mass: 3e-6, radius: 4.26e-5, color: "#88aacc" };
    const at = (temperature, phase) => surfaceKind({ ...planet, thermal: { water: 0.5, phase, temperature } }, false);
    expect([at(180, "ice"), at(250, "ice"), at(300, "water"), at(500, "vapor")]).toEqual(["ice", "ocean", "ocean", "ocean"]);
    const climate = easeClimate(null, { temperature: 288, water: 0.7 }, 0);
    easeClimate(climate, { temperature: 1200, water: 0.7 }, 0.1);
    expect(climate.temperature).toBeGreaterThan(288);
    expect(climate.temperature).toBeLessThan(400);
    expect(airOf({ ...planet, name: "지구", thermal: { water: 0.7 } }, "map", 1800)[0]).not.toBe(0x6db4ff);
  });
});

describe("연출 카메라", () => {
  const start = (director, now, id = 7, distance = 0.1) => director.start({ id, at: [1, 0, 0], distance, hold: 2,
    target: new THREE.Vector3(), offset: new THREE.Vector3(0, 3, 4), now });
  const locate = () => [1, 0, 0];
  it("다가갔다가 원래 시점으로 정확히 돌아온다", () => {
    const director = createDirector();
    expect(start(director, 0)).toBe(true);
    let shot;
    for (let now = 0; now <= 3000; now += 16) shot = director.update(now, locate);
    expect(shot.target.x).toBeCloseTo(1);
    expect(shot.offset.length()).toBeCloseTo(0.1, 2);
    for (let now = 3000; director.active(); now += 16) shot = director.update(now, locate);
    expect(shot.target.length()).toBeCloseTo(0);
    expect(shot.offset.distanceTo(new THREE.Vector3(0, 3, 4))).toBeCloseTo(0);
  });
  it("사용자가 시점을 잡으면 멈추고 한동안 나서지 않는다", () => {
    const director = createDirector();
    start(director, 0);
    director.update(500, locate);
    expect(director.release(500)).toBe(7);
    expect(director.active()).toBe(false);
    expect(start(director, 2000)).toBe(false);
    expect(start(director, 6000)).toBe(true);
  });
  it("비추는 동안 다른 사건으로 튀지 않는다", () => {
    const director = createDirector();
    start(director, 0);
    expect(start(director, 100, 8)).toBe(false);
    expect(start(director, 100, 7, 5)).toBe(true);
  });
});
