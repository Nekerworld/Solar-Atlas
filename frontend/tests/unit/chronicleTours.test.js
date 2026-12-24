import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { TOURS, tourNext } from "../../src/data/chronicle/tours";

describe("chronicle tours", () => {
  const ids = new Set(missions.map(m => m.id));
  it.each(TOURS.map(t => t.id))("%s lists known missions in time order with a bridge for each step", id => {
    const tour = TOURS.find(t => t.id === id);
    for (const m of tour.missions) expect(ids.has(m), `${id}:${m}`).toBe(true);
    const dates = tour.missions.map(m => missions.find(x => x.id === m).timelineDate);
    dates.forEach((d, i) => i && expect(d >= dates[i - 1], `${id}:${tour.missions[i]}`).toBe(true));
    for (const m of tour.missions.slice(0, -1)) expect(tour.bridges[m], `${id}:${m}`).toBeTruthy();
    expect(Object.keys(tour.bridges).every(m => tour.missions.includes(m))).toBe(true);
  });
  it("finds the next mission within the chosen tour", () => {
    expect(tourNext("apollo-11", "moon-race").missionId).toBe("apollo-13");
    expect(tourNext("danuri", "korea").missionId).toBe("nuri-3");
    expect(tourNext("artemis-2", "moon-race")).toBeNull();
    expect(tourNext("sputnik-1")).toBeNull();
  });
});

describe("baked trajectories", () => {
  it("every stage.data mission has a baked file", async () => {
    const { existsSync } = await import("node:fs");
    for (const m of missions.filter(x => x.stage?.data)) {
      expect(existsSync(`public/data/chronicle/missions/${m.stage.data}.v1.json`), m.id).toBe(true);
    }
  });
});
