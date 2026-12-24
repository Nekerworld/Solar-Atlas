import { describe, expect, it } from "vitest";
import { atmosphereVeilColor, groundTransmittance, hasThickAtmosphere } from "../../src/scene/skyAtmosphereVeil";

describe("두꺼운 대기 막", () => {
  it("금성과 타이탄만 하늘을 가린다", () => {
    expect(hasThickAtmosphere("venus")).toBe(true);
    expect(hasThickAtmosphere("titan")).toBe(true);
    for (const body of ["earth", "mars", "moon", "triton", "pluto", undefined]) expect(hasThickAtmosphere(body)).toBe(false);
    expect(atmosphereVeilColor("mars", 30)).toBeNull();
  });

  it("해가 높을수록 밝고, 밤에는 거의 깜깜하다", () => {
    const brightness = (body, altitude) => atmosphereVeilColor(body, altitude).color.reduce((a, b) => a + b, 0);
    for (const body of ["venus", "titan"]) {
      expect(brightness(body, -30)).toBeLessThan(0.03);
      expect(brightness(body, -6)).toBeGreaterThan(brightness(body, -30));
      expect(brightness(body, 0)).toBeLessThan(brightness(body, 10));
      expect(brightness(body, 10)).toBeLessThan(brightness(body, 60));
      expect(atmosphereVeilColor(body, -30).glow).toBe(0);
    }
    // 타이탄 지표는 금성보다 어둡다
    expect(brightness("titan", 60)).toBeLessThan(brightness("venus", 60));
    const [r, g, b] = atmosphereVeilColor("venus", 60).color;
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
  });

  it("땅은 가까울수록 또렷하고, 먼 곳과 높은 곳에서는 안개에 가린다", () => {
    for (const body of ["venus", "titan"]) {
      // 지표에서 발밑은 거의 그대로 보인다
      expect(groundTransmittance(body, 2, 1)).toBeGreaterThan(0.98);
      // 지평선 쪽(먼 곳)일수록 흐리다
      expect(groundTransmittance(body, 2, 0.1)).toBeLessThan(groundTransmittance(body, 2, 0.5));
      expect(groundTransmittance(body, 2, 0.002)).toBeLessThan(0.05);
      // 높이 올라갈수록 같은 방향의 땅이 흐려지고, 9 km에서 내려다본 땅은 희미하다
      expect(groundTransmittance(body, 1000, 1)).toBeLessThan(groundTransmittance(body, 2, 1));
      expect(groundTransmittance(body, 9000, 1)).toBeLessThan(groundTransmittance(body, 1000, 1));
      expect(groundTransmittance(body, 9000, 1)).toBeLessThan(0.2);
      expect(groundTransmittance(body, 9000, 1)).toBeGreaterThan(0.02);
    }
    expect(groundTransmittance("mars", 9000, 0.01)).toBe(1);
  });

  it("땅에 닿는 빛은 한낮에 가장 밝고 밤에는 거의 없다", () => {
    expect(atmosphereVeilColor("venus", 60).ground).toBeCloseTo(0.6);
    expect(atmosphereVeilColor("titan", 60).ground).toBeCloseTo(0.45);
    expect(atmosphereVeilColor("venus", -30).ground).toBeLessThan(0.05);
  });
});
