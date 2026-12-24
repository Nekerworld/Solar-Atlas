import { describe, expect, it } from "vitest";
import { airOf, surfaceKind } from "../../src/scene/sandbox/planetSurface";
import { hasTail } from "../../src/scene/sandbox/compactVisuals";

const EARTH = 3.003e-6;
const planet = { kind: "planet", mass: EARTH, radius: 4.26e-5, color: "#88aacc" };

describe("샌드박스 천체 겉모습", () => {
  it("표면 종류를 지도·크기·밀도·물 상태로 고른다", () => {
    expect(surfaceKind(planet, true)).toBe("map");
    expect(surfaceKind(planet, false)).toBe("rock");
    expect(surfaceKind({ ...planet, thermal: { water: 0.5, phase: "water" } }, false)).toBe("ocean");
    expect(surfaceKind({ ...planet, thermal: { water: 0.5, phase: "ice" } }, false)).toBe("ice");
    expect(surfaceKind({ ...planet, thermal: { water: 0, phase: "ice" } }, false)).toBe("rock");
    expect(surfaceKind({ ...planet, mass: 318 * EARTH, radius: 4.67e-4 }, false)).toBe("gas");
    expect(surfaceKind({ kind: "comet", mass: 1e-16, radius: 4e-8 }, false)).toBe("asteroid");
  });
  it("대기는 온실 계수를 따르고, 알려진 천체는 정해 둔 색을 쓴다", () => {
    expect(airOf({ ...planet, thermal: { greenhouse: 0 } }, "rock")[1]).toBe(0);
    expect(airOf({ ...planet, thermal: { greenhouse: 1 } }, "rock")[1]).toBeGreaterThan(0.3);
    expect(airOf({ ...planet, name: "지구" }, "map")[0]).toBe(0x6db4ff);
  });
  it("소행성에는 혜성 꼬리를 달지 않는다", () => {
    expect(hasTail({ kind: "comet", name: "핼리 혜성" })).toBe(true);
    for (const name of ["베스타", "베누", "아포피스"]) expect(hasTail({ kind: "comet", name })).toBe(false);
  });
});
