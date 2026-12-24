import { describe, expect, it } from "vitest";
import { NIGHT_STAR_LIMIT, nightStarBoost, nightStarFactor } from "../../src/scene/atlasSky";

describe("밤하늘 별 밝히기", () => {
  it("태양 고도 -10° 위에서는 끄고 -16° 아래에서는 다 켠다", () => {
    expect(nightStarFactor(29)).toBe(0);
    expect(nightStarFactor(-10)).toBe(0);
    expect(nightStarFactor(-13)).toBeGreaterThan(0);
    expect(nightStarFactor(-13)).toBeLessThan(1);
    expect(nightStarFactor(-16)).toBe(1);
    expect(nightStarFactor(-66)).toBe(1);
  });

  it("깊은 밤에는 한계 등급을 목표까지 올린다(10배마다 2.5등급)", () => {
    const { boost, mags } = nightStarBoost(-3.65, 1);
    expect(mags).toBeCloseTo(NIGHT_STAR_LIMIT + 3.65, 6);
    expect(boost).toBeCloseTo(10 ** (mags / 2.5), 6);
  });

  it("배율 상한(10만 배)을 넘지 않는다", () => {
    const { boost, mags } = nightStarBoost(-20, 1);
    expect(boost).toBeCloseTo(1e5, 3);
    expect(mags).toBeCloseTo(12.5, 6);
  });

  it("낮, 이미 충분히 밝은 노출, 잘못된 값에서는 1배", () => {
    expect(nightStarBoost(-3.65, 0)).toEqual({ boost: 1, mags: 0 });
    expect(nightStarBoost(NIGHT_STAR_LIMIT + 1, 1).boost).toBe(1);
    expect(nightStarBoost(NaN, 1)).toEqual({ boost: 1, mags: 0 });
  });
});
