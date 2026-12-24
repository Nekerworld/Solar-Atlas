import { describe, expect, it } from "vitest";
import {
  PLANETSHINE_MAX_GAIN, PLANETSHINE_MIN_RATIO, lambertPhase, planetshineAdaptation, planetshineIntensity,
} from "../../src/scene/skyPlanetshine";

describe("위성 지표의 행성 반사광", () => {
  it("램버트 위상: 보름 1, 반달 1/π, 그믐 0", () => {
    expect(lambertPhase(0)).toBeCloseTo(1);
    expect(lambertPhase(Math.PI / 2)).toBeCloseTo(1 / Math.PI);
    expect(lambertPhase(Math.PI)).toBeCloseTo(0);
  });

  it("위성 조도 = 모행성 자리 햇빛 × 반사율 × (R/d)² × 위상", () => {
    const sunIntensity = 1e27, AU = 1.496e11;
    // 태양–모행성–위성이 일직선(모행성에서 본 위성 = 보름)
    const input = {
      sunIntensity, sunPosition: [0, 0, 0], parentPosition: [AU, 0, 0], moonPosition: [AU - 3.844e8, 0, 0],
      parentRadius: 6.371e6, albedo: 0.434,
    };
    const atMoon = planetshineIntensity(input) / 3.844e8 ** 2;
    const sunlight = sunIntensity / AU ** 2;
    expect(atMoon / sunlight).toBeCloseTo(0.434 * (6.371e6 / 3.844e8) ** 2, 8);
    // 위성이 모행성 뒤(햇빛 반대편이 아닌 낮 쪽 너머)면 모행성의 밤 쪽을 보아 반사광이 없다
    expect(planetshineIntensity({ ...input, moonPosition: [AU + 3.844e8, 0, 0] }) / planetshineIntensity(input)).toBeLessThan(1e-12);
  });

  it("어두운 반사광만 암순응으로 올리고, 충분히 밝으면 그대로 둔다", () => {
    expect(planetshineAdaptation(1e-4)).toBe(Math.min(PLANETSHINE_MAX_GAIN, PLANETSHINE_MIN_RATIO / 1e-4));
    expect(planetshineAdaptation(1e-7)).toBe(PLANETSHINE_MAX_GAIN);
    expect(planetshineAdaptation(0.2)).toBe(1);
    expect(planetshineAdaptation(0)).toBe(1);
  });
});
