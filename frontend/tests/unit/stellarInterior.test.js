import { describe, expect, it } from "vitest";
import { buildTrack, sampleTrack } from "../../src/utils/stellarTrack";
import { ELEMENTS, REACTIONS, SUPPORT, compositionBar, interiorOf } from "../../src/utils/stellarInterior";

const MASSES = [0.12, 0.3, 0.8, 1, 1.5, 3, 6, 12, 18, 30, 40, 150];

function everyStage(mass, fn) {
  const track = buildTrack(mass);
  for (const stage of track.stages) {
    for (const f of [0, 0.5, 0.9, 0.99, 1]) fn(sampleTrack(track, stage.start + stage.duration * f * 0.9999), track);
  }
}

describe("stellar interior model", () => {
  it("gives consistent layers, support and composition for every stage of every mass", () => {
    for (const mass of MASSES) {
      everyStage(mass, (state, track) => {
        const inside = interiorOf(track, state);
        expect(SUPPORT[inside.support], `${mass} ${state.stage.key}`).toBeTruthy();
        for (const r of inside.reactions) expect(REACTIONS[r]).toBeTruthy();
        if (inside.cloud || inside.collapse || inside.horizon) return;
        expect(inside.layers.length).toBeGreaterThan(0);
        let prev = 0;
        for (const l of inside.layers) {
          expect(ELEMENTS[l.el], l.label).toBeTruthy();
          expect(l.r).toBeGreaterThan(prev);
          prev = l.r;
        }
        expect(inside.layers.at(-1).r).toBe(1);
        const bar = compositionBar(inside.core);
        expect(bar.reduce((a, b) => a + b.frac, 0)).toBeCloseTo(1, 5);
      });
    }
  });

  it("follows the textbook milestones", () => {
    const sun = buildTrack(1);
    const at = (track, key, f = 0.5) => {
      const s = track.stages.find(x => x.key === key);
      return interiorOf(track, sampleTrack(track, s.start + s.duration * f));
    };
    expect(at(sun, "main").reactions).toContain("pp");
    expect(at(sun, "main", 0.05).core.H).toBeGreaterThan(at(sun, "main", 0.9).core.H);
    expect(at(sun, "redGiant").support).toBe("electron");
    expect(at(sun, "whiteDwarf").support).toBe("electron");
    expect(at(buildTrack(3), "main").reactions).toContain("cno");
    const big = buildTrack(18);
    expect(at(big, "redSupergiant", 0.999).ironCore).toBe(true);
    expect(at(big, "redSupergiant", 0.3).onion).toBeFalsy();
    expect(at(big, "neutronStar").support).toBe("neutron");
    expect(at(buildTrack(0.2), "main").layers).toHaveLength(1);
  });
});
