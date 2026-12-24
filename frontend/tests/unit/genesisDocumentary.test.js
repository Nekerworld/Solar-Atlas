import { describe, expect, it } from "vitest";
import { PRESETS, buildTrack, presentAgeOf, sampleTrack } from "../../src/utils/stellarTrack";
import { buildChapters, chapterAt } from "../../src/data/genesis/documentary";
import { coreTemperature, maxCoreTemperature } from "../../src/utils/stellarExtras";

describe("genesis documentary", () => {
  it("builds ordered chapters for every mass, ending with the remnant chapter (no finale)", () => {
    for (const m of [0.3, 1, 3, 15, 30]) {
      const t = buildTrack(m);
      const ch = buildChapters(t, { name: "별" });
      expect(["wd", "ns", "bh"]).toContain(ch.at(-1).id);
      expect(ch.some(c => c.finale || c.beats.some(b => b.viz === "hr"))).toBe(false);
      for (let i = 1; i < ch.length; i++) expect(ch[i].start).toBeGreaterThanOrEqual(ch[i - 1].start);
      for (const c of ch) {
        expect(c.beats.length).toBeGreaterThan(0);
        expect(c.end).toBeGreaterThanOrEqual(c.start);
        for (const b of c.beats) expect(["star", "interior", "system"]).toContain(b.view);
      }
      // 보기가 한 가지만 쓰이지 않는다
      expect(new Set(ch.flatMap(c => c.beats.map(b => b.view))).size).toBeGreaterThan(1);
    }
  });
  it("maps ages to chapters", () => {
    const t = buildTrack(1);
    const ch = buildChapters(t, { name: "태양", planets: true });
    expect(ch[chapterAt(ch, t.zamsAge + 1e9)].id).toBe("main");
    expect(ch.some(c => c.beats.some(b => b.view === "system"))).toBe(true);
  });
  it("eta carinae matches the observed present mass and brightness", () => {
    const p = PRESETS.find(x => x.id === "eta-carinae");
    const t = buildTrack(p.mass, p.z);
    const now = sampleTrack(t, presentAgeOf(t, p));
    expect(now.m).toBeGreaterThan(90);
    expect(now.m).toBeLessThan(130);
    expect(now.l).toBeGreaterThan(4e6);
    expect(now.l).toBeLessThan(6e6);
    expect(t.msYears).toBeLessThan(3e6);
  });
  it("heavier stars never live longer or shine dimmer across the 40 M☉ join", () => {
    let prev = buildTrack(30);
    for (const m of [39, 40, 41, 60, 100, 150]) {
      const t = buildTrack(m);
      expect(t.msYears).toBeLessThan(prev.msYears);
      expect(t.lz).toBeGreaterThan(prev.lz);
      expect(t.remnant.mass).toBeGreaterThanOrEqual(prev.remnant.mass);
      prev = t;
    }
  });
  it("core temperature crosses hydrogen ignition at the main sequence and heavy stars reach silicon", () => {
    const t = buildTrack(1);
    const main = t.stages.find(s => s.key === "main");
    expect(coreTemperature(t, sampleTrack(t, main.start + main.duration * 0.5))).toBeGreaterThan(1e7);
    expect(maxCoreTemperature(15)).toBeGreaterThan(2.7e9);
    expect(maxCoreTemperature(1)).toBeLessThan(6e8);
  });
});
