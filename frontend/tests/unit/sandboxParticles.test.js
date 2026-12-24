import { describe, expect, it } from "vitest";
import { cardsFor, SHELF_CATEGORIES } from "../../src/data/sandbox/cards";
import { G, makeBody, presets, STEP } from "../../src/data/sandbox/presets";
import { cloudPeriod, cloudSpeed, createCloud, createDebris, validCloud } from "../../src/scene/sandbox/clouds";
import { createPhysics, diagnostics, MAX_LEAP } from "../../src/scene/sandbox/physics";
import { readSnapshot } from "../../src/scene/sandbox/snapshot";

const settings = { physicsSettings: { gravity: "direct", tidalBreakup: true } };
const advance = (physics, steps, mode = "merge") => {
  const events = [];
  let leaps = 0;
  for (let done = 0; done < steps; leaps++) {
    const result = physics.leap(mode, steps - done);
    done += result.count;
    events.push(...result.events);
  }
  return { events, leaps };
};

describe("빠른 배속의 큰 걸음", () => {
  it("태양계를 32스텝씩 건너도 에너지와 궤도를 지킨다", () => {
    const slow = createPhysics(presets.solar.create(), settings);
    const fast = createPhysics(presets.solar.create(), settings);
    const before = diagnostics(fast.bodies).energy;
    const steps = 4096 * 2;
    for (let i = 0; i < steps; i++) slow.step("merge");
    expect(advance(fast, steps).leaps).toBe(steps / MAX_LEAP);
    expect(Math.abs(diagnostics(fast.bodies).energy / before - 1)).toBeLessThan(1e-7);
    const earth = physics => physics.bodies.find(body => body.name === "지구").position;
    expect(Math.hypot(...earth(slow).map((value, axis) => value - earth(fast)[axis]))).toBeLessThan(1e-4);
  });
  it("부딪힐 만큼 가까워지면 기본 스텝으로 돌아와 충돌을 놓치지 않는다", () => {
    const scene = () => [makeBody(1, "planet", [-0.5, 0, 0], [1, 0, 0], { radius: 1e-4 }), makeBody(2, "planet", [0.5, 0, 0], [-1, 0, 0], { radius: 1e-4 })];
    const { events, leaps } = advance(createPhysics(scene(), settings), 4096);
    expect(events.filter(event => event.impact)).toHaveLength(1);
    expect(leaps).toBeLessThan(1024);
  });
  it("한 묶음의 크기가 달라도 같은 결과를 낸다", () => {
    const one = createPhysics(presets.threeBody.create(), settings);
    const two = createPhysics(presets.threeBody.create(), settings);
    advance(one, 2048);
    for (let i = 0; i < 64; i++) advance(two, MAX_LEAP);
    expect(two.bodies).toEqual(one.bodies);
  });
});

describe("입자 구름", () => {
  const clouds = [...Object.values(presets).flatMap(preset => preset.create()), ...cardsFor("모두")].filter(body => body.cloud);
  it("시나리오와 카드의 구름은 저장 형식에 맞는다", () => {
    expect(clouds.length).toBeGreaterThan(6);
    for (const body of clouds) expect(validCloud(body.cloud), body.name).toBe(true);
    expect(SHELF_CATEGORIES).toContain("은하");
    expect(cardsFor("은하")).toHaveLength(3);
    const galaxy = presets.galaxy.create();
    const raw = { version: 2, scenarioId: "galaxy", bodies: galaxy, elapsedYears: 0, changed: false, nextBodyId: 3, randomSeed: 1,
      physicsSettings: { collision: "merge", gravity: "direct", tidalBreakup: true } };
    expect(readSnapshot(JSON.parse(JSON.stringify(raw))).bodies).toEqual(galaxy);
    raw.bodies = [{ ...galaxy[0], cloud: { ...galaxy[0].cloud, outer: Infinity } }];
    expect(() => readSnapshot(raw)).toThrow();
  });
  it("같은 씨앗이면 같은 배치이고, 원반은 normal 둘레를 원궤도로 돈다", () => {
    const body = { mass: 1 };
    const cloud = { type: "ring", inner: 0.5, outer: 1, thickness: 0.001, normal: [0.3, 0.8, -0.2], seed: 3 };
    const { position: p, velocity: v } = createCloud(cloud, body, 400);
    expect(createCloud(cloud, body, 400).position).toEqual(p);
    const length = Math.hypot(...cloud.normal);
    for (let i = 0; i < 400; i++) {
      const [x, y, z] = p.subarray(i * 4), [vx, vy, vz] = v.subarray(i * 4);
      const r = Math.hypot(x, y, z);
      expect(r).toBeGreaterThan(0.49);
      expect(r).toBeLessThan(1.01);
      expect(Math.hypot(vx, vy, vz) / cloudSpeed(1, 0, r)).toBeCloseTo(1, 1);
      const spin = [y * vz - z * vy, z * vx - x * vz, x * vy - y * vx];
      expect(spin.reduce((sum, value, axis) => sum + value * cloud.normal[axis], 0) / Math.hypot(...spin) / length).toBeGreaterThan(0.99);
    }
    expect(cloudPeriod(1, 0, 1)).toBeCloseTo(1);
  });
  it("스치는 충돌은 궤도에 남는 파편을 만들고, 정면충돌 파편은 거의 다시 떨어진다", () => {
    const mass = 3.4e-6, radius = 4.5e-5, count = 1500;
    const orbiting = relative => {
      const { position: p, velocity: v } = createDebris({ mass, radius, direction: [1, 0, 0], relative, ratio: 0.13, seed: 9 }, count);
      let left = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.hypot(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
        const speed2 = v[i * 4] ** 2 + v[i * 4 + 1] ** 2 + v[i * 4 + 2] ** 2;
        const h2 = r * r * speed2 - (p[i * 4] * v[i * 4] + p[i * 4 + 1] * v[i * 4 + 1] + p[i * 4 + 2] * v[i * 4 + 2]) ** 2;
        const energy = speed2 / 2 - G * mass / r;
        const e = Math.sqrt(Math.max(0, 1 + 2 * energy * h2 / (G * mass) ** 2));
        if (energy < 0 && h2 / (G * mass) / (1 + e) > radius) left++;
      }
      return left / count;
    };
    expect(orbiting([0, 0, 2.4])).toBeGreaterThan(0.3);
    expect(orbiting([-2.4, 0, 0])).toBeLessThan(0.08);
  });
});

describe("은하", () => {
  it("헤일로 마찰로 결국 합쳐지고, 운동량은 지킨다", () => {
    const physics = createPhysics(presets.galaxy.create(), settings);
    const events = [];
    for (let i = 0; i < 6 / STEP && physics.bodies.length > 1; i++) events.push(...physics.step("merge"));
    expect(physics.bodies).toHaveLength(1);
    expect(events[0].oldIds.sort()).toEqual([1, 2]);
    expect(physics.bodies[0].cloud).toBeTruthy();
    expect(physics.bodies[0].halo).toBeGreaterThan(0.45);
    expect(Math.hypot(...diagnostics(physics.bodies).momentum)).toBeLessThan(1e-8);
  });
});
