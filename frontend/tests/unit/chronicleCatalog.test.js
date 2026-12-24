import { describe, expect, it } from "vitest";
import { missions, missionCountries } from "../../src/data/chronicle/catalog";

describe("chronicle catalog", () => {
  it("has unique ids, known countries and a stage for each mission", () => {
    expect(new Set(missions.map(m => m.id)).size).toBe(missions.length);
    expect(missions.length).toBeGreaterThanOrEqual(50);
    for (const m of missions) {
      for (const c of m.countries) expect(missionCountries[c], `${m.id}:${c}`).toBeTruthy();
      expect(m.stage, m.id).toBeTruthy();
      const chapters = m.stage.chapters;
      if (m.id !== "apollo-11") {
        expect(chapters.length, m.id).toBeGreaterThan(0);
        for (let i = 1; i < chapters.length; i++) if (!chapters[i].rewind) expect(chapters[i].start >= chapters[i - 1].start, `${m.id}/${chapters[i].id}`).toBe(true);
        for (const ch of chapters) expect(["deep", "launch", "cislunar"]).toContain(ch.engine);
      }
    }
  });
});
