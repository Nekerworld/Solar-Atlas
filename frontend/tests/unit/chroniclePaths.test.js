import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { buildCislunarPlan, buildLaunchPlan, EARTH_R, moonScene, samplePlan, vec } from "../../src/scene/chronicle/paths";
import { jdOf, parseDuration } from "../../src/utils/missionClock";

const finite = p => p.every(Number.isFinite);

describe("chronicle geocentric paths", () => {
  it.each(["falcon9-landing", "falcon-heavy-demo", "crew-dragon-demo2", "starship-ift5"])(
    "%s flips its recovery boosters before the first restart", id => {
      const { stage } = missions.find(m => m.id === id);
      const { spent } = buildLaunchPlan(stage);
      const first = spent[0];
      const focus = stage.chapters.find(chapter => chapter.id === "boostback");
      expect((jdOf(focus.start) - first.at) * 86400 - parseDuration(focus.lead) * 86400).toBeCloseTo(2, 2);
      const boosters = first.items.filter(item => item.pose);
      expect(boosters).toHaveLength(id === "falcon-heavy-demo" ? 2 : 1);
      for (const { path, pose, land } of boosters) {
        const sample = seconds => pose(first.at + seconds / 86400);
        const separated = sample(0);
        const flipped = sample(26);
        expect(separated.firing).toBe(false);
        expect(vec.dot(separated.nose, flipped.nose)).toBeLessThan(-0.8);
        expect(flipped.firing).toBe(id !== "crew-dragon-demo2");
        expect(pose(land - 10 / 86400).firing).toBe(true);
        expect(pose(land).firing).toBe(false);
        expect(vec.dot(pose(land).nose, vec.norm(path(land)))).toBeCloseTo(1);
      }
    },
  );
  it("every launch plan starts on the pad and stays finite and continuous", () => {
    for (const m of missions.filter(m => m.stage?.launch)) {
      const plan = buildLaunchPlan(m.stage);
      const start = plan.craft(plan.t0);
      expect(vec.len(start), m.id).toBeCloseTo(EARTH_R, 2);
      const samples = samplePlan(plan);
      for (const s of samples) expect(finite(s), m.id).toBe(true);
      for (const s of samples) expect(vec.len(s.slice(1)), m.id).toBeGreaterThan(EARTH_R - 0.01);
    }
  });
  it("orbit insertion reaches the requested perigee", () => {
    const plan = buildLaunchPlan(missions.find(m => m.id === "sputnik-1").stage);
    const r = vec.len(plan.craft(plan.insertJd + 1e-4)) - EARTH_R;
    expect(r).toBeGreaterThan(0.2);
    expect(r).toBeLessThan(0.25);
  });
  it("cislunar plans reach the Moon and stay continuous", () => {
    for (const m of missions.filter(m => m.stage?.cislunar)) {
      const plan = buildCislunarPlan(m.stage);
      const samples = samplePlan(plan);
      let closest = Infinity;
      for (const s of samples) {
        expect(finite(s), m.id).toBe(true);
        closest = Math.min(closest, vec.len(vec.sub(s.slice(1), moonScene(s[0]))));
      }
      expect(closest, m.id).toBeLessThan(25);
      // 큰 순간 이동이 없어야 한다(구간 경계 연속성): 1분 간격 위치 차이 < 2000 km
      for (const ph of plan.phases) {
        const a = plan.craft(ph.from - 1 / 1440);
        const b = plan.craft(ph.from + 1 / 1440);
        expect(vec.len(vec.sub(a, b)), `${m.id}:${ph.kind}`).toBeLessThan(2);
      }
    }
  });
  it("keeps Apollo 11 position and velocity continuous at TLI ignition and cutoff", () => {
    const { stage } = missions.find(m => m.id === "apollo-11");
    const plan = buildCislunarPlan(stage);
    const step = 0.25 / 86400;
    for (const event of [stage.cislunar.tli, stage.cislunar.tliCutoff]) {
      const jd = jdOf(event);
      const before = vec.sub(plan.craft(jd), plan.craft(jd - step));
      const after = vec.sub(plan.craft(jd + step), plan.craft(jd));
      expect(vec.len(vec.sub(after, before)) * 4000).toBeLessThan(0.1);
    }
    expect(vec.len(plan.craft(jdOf(stage.cislunar.tliCutoff)))).toBeGreaterThan(vec.len(plan.craft(jdOf(stage.cislunar.tli))));
  });
  it.each(["juno", "perseverance", "osiris-rex"])("%s reaches its published departure energy", id => {
    const { stage } = missions.find(m => m.id === id);
    const plan = buildLaunchPlan(stage);
    const { cutoffSec, c3 } = stage.launch.injection;
    const jd = plan.t0 + cutoffSec / 86400;
    const speed = vec.len(vec.sub(plan.craft(jd + 1 / 86400), plan.craft(jd - 1 / 86400))) * 500;
    const radius = vec.len(plan.craft(jd)) * 1000;
    expect(Math.abs(speed ** 2 - 2 * 398600 / radius - c3)).toBeLessThan(0.2);
  });
  it("Apollo 17 lander sits on the surface between landing and ascent", () => {
    const plan = buildCislunarPlan(missions.find(m => m.id === "apollo-17").stage);
    const jd = jdOf("1972-12-12 12:00");
    expect(vec.len(vec.sub(plan.lander(jd), moonScene(jd)))).toBeCloseTo(1.737, 2);
  });
});
