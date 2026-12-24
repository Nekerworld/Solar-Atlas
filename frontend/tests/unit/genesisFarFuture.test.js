import { describe, expect, it } from "vitest";
import { PRESETS, buildTrack } from "../../src/utils/stellarTrack";
import { buildFarFuture, hawkingText } from "../../src/data/genesis/farFuture";

const far = (mass, name = "별") => buildFarFuture({ track: buildTrack(mass), preset: { name } });

describe("genesis far future", () => {
  it("white dwarfs cool, turn to iron by tunneling, and light ones collapse to neutron stars", () => {
    const ch = far(1, "태양");
    expect(ch.map(c => c.id)).toEqual(["far-blackDwarf", "far-ironStar", "far-limit", "far-collapse", "far-collapseBh", "far-hawking"]);
    const modes = ch.flatMap(c => c.beats.map(b => b.sceneMode));
    expect(modes).toContain("tunnel");
    expect(modes).toContain("capture");
    expect(modes).toContain("collapse");
    expect(modes.at(-1)).toBe("hawking");
    expect(ch.flatMap(c => c.beats.map(b => b.text)).join(" ")).toContain("태양이 남긴");
  });
  it("neutron stars collapse to black holes that evaporate; black holes only evaporate", () => {
    expect(far(15).map(c => c.id)).toEqual(["far-coldNeutron", "far-collapse", "far-hawking"]);
    expect(far(40).map(c => c.id)).toEqual(["far-hawking"]);
  });
  it("evaporation time follows the remnant mass", () => {
    expect(hawkingText(1)).toBe("2×10⁶⁷년");
    expect(hawkingText(0.55)).toBe("3×10⁶⁶년");
    const last = p => buildFarFuture({ track: buildTrack(p.mass, p.z), preset: p }).at(-1).beats.at(-1).age;
    const by = Object.fromEntries(PRESETS.map(p => [p.id, last(p)]));
    expect(by.proxima).toContain("10⁶⁴년");
    expect(by.sun).toContain("10⁶⁶년");
    expect(by.betelgeuse).toContain("10⁶⁷년");
    expect(by["eta-carinae"]).toContain("10⁷⁰년");
  });
  it("every preset story gets far-future chapters that stay at the end of the track", () => {
    for (const p of PRESETS) {
      const t = buildTrack(p.mass, p.z);
      const ch = buildFarFuture({ track: t, preset: p });
      expect(ch.length).toBeGreaterThan(0);
      for (const c of ch) {
        expect(c.offTrack).toBe(true);
        expect(c.start).toBe(t.total);
        for (const b of c.beats) { expect(b.sceneMode).toBeTruthy(); expect(b.when).toBeTruthy(); expect(b.text.length).toBeGreaterThan(10); }
      }
    }
  });
});
