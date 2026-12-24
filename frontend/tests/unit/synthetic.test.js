import { describe, expect, it } from "vitest";
import { buildSyntheticDeep, buildSyntheticWindow } from "../../src/scene/chronicle/synthetic";

describe("synthetic trajectories", () => {
  it("builds a transfer that starts at Earth and ends at Mars", () => {
    const d = buildSyntheticDeep({ synthetic: { legs: [{ from: "Earth", depart: "1975-08-20 21:22", to: "Mars", arrive: "1976-06-19 16:00" }], end: "1976-07-25" } });
    const first = d.craft[0];
    expect(Math.hypot(first[1], first[2])).toBeCloseTo(1.01, 1);
    const arrive = d.craft.find(p => p[0] >= 304);
    expect(Math.hypot(arrive[1], arrive[2])).toBeGreaterThan(1.38);
    for (let i = 1; i < d.craft.length; i++) expect(d.craft[i][0]).toBeGreaterThanOrEqual(d.craft[i - 1][0]);
  });
  it("lands on the surface", () => {
    const w = buildSyntheticWindow({ id: "m", kind: "landing", target: "Mars", at: "1976-07-20 11:53", site: [22.48, -49.97], entryKm: 125 }, 2442645);
    const p = w.craft.at(-1);
    expect(Math.hypot(p[1], p[2], p[3])).toBeCloseTo(3390, 0);
  });
});
