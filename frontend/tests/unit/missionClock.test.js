import { describe, expect, it } from "vitest";
import { createChapterClock, jdOf, moonPosition, planetPosition, sampleTrack } from "../../src/utils/missionClock";

describe("mission clock", () => {
  it("parses UTC strings to Julian days", () => {
    expect(jdOf("2000-01-01 12:00")).toBeCloseTo(2451545, 6);
    expect(jdOf("1969-07-20 20:17:40") - jdOf("1969-07-20 20:17")).toBeCloseTo(40 / 86400, 9);
  });

  it("maps weighted chapters to time and back", () => {
    const clock = createChapterClock([
      { id: "a", start: "2000-01-01" },
      { id: "b", start: "2000-01-11", weight: 2, until: "2000-01-12" },
      { id: "c", start: "2010-01-01" },
    ], jdOf("2020-01-01"));
    expect(clock.total).toBe(4);
    expect(clock.uToJd(0.5)).toBeCloseTo(jdOf("2000-01-06"), 6);
    expect(clock.uToJd(2)).toBeCloseTo(jdOf("2000-01-11 12:00"), 6);
    expect(clock.jdToU(jdOf("2015-01-01"))).toBeCloseTo(3.5, 1);
    expect(clock.chapterAtU(3.9).id).toBe("c");
  });

  it("interpolates tracks and gives plausible ephemerides", () => {
    const track = [[0, 0, 0, 0], [2, 2, 4, 6]];
    expect(sampleTrack(track, 1)).toEqual([1, 2, 3]);
    expect(sampleTrack(track, 5, [0, 0, 0], false)).toBeNull();
    const earth = planetPosition("Earth", jdOf("2020-01-01"));
    expect(Math.hypot(...earth)).toBeCloseTo(0.983, 2);
    const moon = moonPosition(jdOf("2020-01-01"));
    expect(Math.hypot(...moon)).toBeGreaterThan(355);
    expect(Math.hypot(...moon)).toBeLessThan(407);
  });
});
