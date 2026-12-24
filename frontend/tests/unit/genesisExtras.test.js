import { describe, expect, it } from "vitest";
import { STAGE_INFO, buildTrack, sampleTrack } from "../../src/utils/stellarTrack";
import { interiorOf } from "../../src/utils/stellarInterior";
import { earthEvents, energyFlow, habitableZone, lightCurve, neutrinoOf, planetClimate, pulsationOf } from "../../src/utils/stellarExtras";
import { BINARY_SCENARIOS, binaryFrame } from "../../src/data/genesis/binaries";

const at = (track, key, f = 0.5) => {
  const s = track.stages.find(x => x.key === key);
  return sampleTrack(track, s.start + s.duration * f);
};

describe("genesis extras", () => {
  it("covers every stage of every mass without throwing", () => {
    for (const m of [0.15, 1, 3, 15, 35]) {
      const track = buildTrack(m);
      for (const st of track.stages) {
        for (const f of [0.01, 0.5, 0.99]) {
          const s = sampleTrack(track, st.start + st.duration * f);
          const inside = interiorOf(track, s);
          expect(energyFlow(track, s, inside).text.length, st.key).toBeGreaterThan(0);
          const nu = neutrinoOf(track, s, inside);
          expect(nu.share).toBeGreaterThanOrEqual(0);
          expect(nu.share).toBeLessThanOrEqual(1);
          pulsationOf(s);
        }
      }
    }
    expect(Object.keys(STAGE_INFO).length).toBeGreaterThan(10);
  });

  it("matches textbook anchors", () => {
    const sun = buildTrack(1);
    const now = at(sun, "main", 0.5);
    const flow = energyFlow(sun, now, interiorOf(sun, now));
    expect(flow.radYears).toBeGreaterThan(5e4);
    expect(flow.hook).toBeTruthy();
    expect(neutrinoOf(sun, now, interiorOf(sun, now)).ratio).toBeCloseTo(0.023, 3);
    const hz = habitableZone(1);
    expect(hz.inner).toBeLessThan(1);
    expect(hz.outer).toBeGreaterThan(1.5);
    expect(planetClimate(1, 1).status).toBe("habitable");
    expect(planetClimate(2, 1).status).toBe("runaway");
    const ev = earthEvents(sun);
    expect(ev[0].name).toContain("바다");
    const yearsFromNow = (ev[0].age - sun.zamsAge) / 1e9 - 4.57;
    expect(yearsFromNow).toBeGreaterThan(0.2);
    expect(yearsFromNow).toBeLessThan(3);
    expect(lightCurve("saw", 0.18)).toBeCloseTo(1, 5);
    const ceph = pulsationOf({ stage: { key: "blueLoop" }, l: 2000, t: 5800, r: 40 });
    expect(ceph.type).toBe("cepheid");
    expect(ceph.periodDays).toBeGreaterThan(2);
    expect(ceph.periodDays).toBeLessThan(10);
  });

  it("interpolates every binary scenario", () => {
    for (const sc of BINARY_SCENARIOS) {
      for (let i = 0; i < sc.steps.length; i++) {
        for (const k of [0, 0.5, 1]) {
          const f = binaryFrame(sc, Math.max(0, i - 1), i, k, 1, 3);
          expect(f.sep).toBeGreaterThan(0);
          expect(f.a.radius).toBeGreaterThan(0);
          expect(f.b.mass).toBeGreaterThan(0);
        }
      }
    }
  });
});
