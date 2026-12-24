import { describe, expect, it } from "vitest";
import {
  GROUND_STYLES, GROUND_TEXTURE_SIZE, continuousU, generateGroundLayers, generateGroundTexture, groundStyle,
  hasGroundTexture, seamWidth,
} from "../../src/scene/skyGroundTexture";

describe("지표 텍스처", () => {
  it("지구만 빼고 모든 관측 천체에 입힌다", () => {
    expect(hasGroundTexture("earth")).toBe(false);
    expect(hasGroundTexture(undefined)).toBe(false);
    for (const body of ["moon", "mars", "venus", "titan", "io", "europa", "pluto", "phobos", "nix"]) {
      expect(hasGroundTexture(body)).toBe(true);
    }
  });

  it("천체 성격에 맞는 지표를 고르고, 모르는 천체는 레골리스로 둔다", () => {
    expect(groundStyle("moon")).toBe("regolith");
    expect(groundStyle("mars")).toBe("dust");
    expect(groundStyle("venus")).toBe("basalt");
    expect(groundStyle("titan")).toBe("pebble");
    expect(groundStyle("io")).toBe("sulfur");
    expect(groundStyle("europa")).toBe("ice");
    expect(groundStyle("nix")).toBe("regolith");
    for (const body of ["moon", "mars", "venus", "titan", "io", "europa", "nix"]) {
      expect(GROUND_STYLES).toContain(groundStyle(body));
    }
  });

  it("작은 한 채널 텍스처: 평균 밝기는 그대로(128), 무늬는 뚜렷하다", () => {
    for (const style of GROUND_STYLES) {
      const texture = generateGroundTexture(style, 64);
      expect(texture).toHaveLength(64 * 64);
      const mean = texture.reduce((a, b) => a + b, 0) / texture.length;
      expect(Math.abs(mean - 128)).toBeLessThan(4);
      const spread = Math.sqrt(texture.reduce((a, b) => a + (b - mean) ** 2, 0) / texture.length);
      expect(spread).toBeGreaterThan(25);
    }
    expect(GROUND_TEXTURE_SIZE ** 2).toBeLessThanOrEqual(256 * 256);
  });

  it("같은 성격이면 늘 같은 텍스처, 성격마다 다르다", () => {
    expect(generateGroundTexture("dust", 32)).toEqual(generateGroundTexture("dust", 32));
    expect(generateGroundTexture("dust", 32)).not.toEqual(generateGroundTexture("ice", 32));
  });

  it("반복 경계가 이어진다(왼쪽·오른쪽 끝 차이가 이웃 칸 차이 수준)", () => {
    const size = 64;
    const texture = generateGroundTexture("regolith", size);
    let seam = 0, inner = 0;
    for (let y = 0; y < size; y++) {
      seam += Math.abs(texture[y * size] - texture[y * size + size - 1]);
      inner += Math.abs(texture[y * size + 1] - texture[y * size]);
    }
    expect(seam).toBeLessThan(inner * 2);
  });

  it("무늬 없는 얼룩 겹을 따로 만든다(크레이터가 두 크기로 겹쳐 찍히지 않게)", () => {
    const { features, plain } = generateGroundLayers("regolith", 64);
    expect(features).toEqual(generateGroundTexture("regolith", 64));
    expect(plain).toHaveLength(64 * 64);
    expect(plain).not.toEqual(features);
    const mean = plain.reduce((sum, v) => sum + v, 0) / plain.length;
    expect(Math.abs(mean - 128)).toBeLessThan(4);
  });

  it("지도 이음매를 건너는 u를 관측 지점 u 둘레로 잇는다", () => {
    expect(continuousU(0.002, 0.998)).toBeCloseTo(1.002, 10);
    expect(continuousU(0.997, 0.001)).toBeCloseTo(-0.003, 10);
    expect(continuousU(0.4, 0.5)).toBe(0.4);
  });

  it("이음매 색 맞춤 너비는 관측 지점 둘레 12 km에 해당한다", () => {
    const radius = 1821600;
    expect(seamWidth(radius, 0) * 2 * Math.PI * radius).toBeCloseTo(12000, 3);
    expect(seamWidth(radius, 60)).toBeCloseTo(seamWidth(radius, 0) * 2, 6);
    expect(seamWidth(5000, 0)).toBe(0.25);
  });
});
